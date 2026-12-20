// Fixes for files Crowdmark would reject. All local; nothing leaves the browser.

import { PDFDocument } from 'pdf-lib';
import { fileKind, fileProblems, MAX_IMAGE_BYTES } from './checks';
import { openPdf, renderPage } from './pdf';

/** Resolution and quality for the "compress PDF" fix (re-renders each page as a JPEG). */
const PDF_COMPRESS_DPI = 150;
const JPEG_QUALITY = 0.82;
/** Longest side for an oversized image after shrinking. */
const IMAGE_MAX_SIDE = 3500;

function renameExt(name: string, ext: string): string {
  return name.replace(/\.[^.]+$/, '') + ext;
}

function canvasToBlob(canvas: HTMLCanvasElement, quality = JPEG_QUALITY): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('encode failed'))), 'image/jpeg', quality),
  );
}

// ---- HEIC -> JPG via a sandboxed extension page (heic2any needs eval, which MV3 content
// scripts can't use; sandbox pages can). ----

let sandbox: Promise<HTMLIFrameElement> | null = null;
function heicSandbox(): Promise<HTMLIFrameElement> {
  sandbox ??= new Promise((resolve, reject) => {
    const frame = document.createElement('iframe');
    frame.src = chrome.runtime.getURL('sandbox/heic.html');
    frame.setAttribute('aria-hidden', 'true');
    frame.tabIndex = -1;
    frame.style.cssText = 'position:fixed;width:0;height:0;border:0;opacity:0;pointer-events:none';
    frame.addEventListener('load', () => resolve(frame), { once: true });
    frame.addEventListener('error', () => reject(new Error('sandbox failed to load')), { once: true });
    document.documentElement.append(frame);
  });
  return sandbox;
}

let nextId = 1;
export async function heicToJpeg(file: File): Promise<File[]> {
  const frame = await heicSandbox();
  const id = nextId++;
  const buffer = await file.arrayBuffer();
  const blobs = await new Promise<Blob[]>((resolve, reject) => {
    const timer = setTimeout(() => {
      window.removeEventListener('message', onMessage);
      reject(new Error('HEIC conversion timed out'));
    }, 60_000);
    function onMessage(e: MessageEvent) {
      if (e.source !== frame.contentWindow) return;
      const d = e.data as { markwiseHeic?: number; ok?: boolean; jpegs?: ArrayBuffer[]; error?: string };
      if (d?.markwiseHeic !== id) return;
      clearTimeout(timer);
      window.removeEventListener('message', onMessage);
      if (d.ok && d.jpegs) resolve(d.jpegs.map((b) => new Blob([b], { type: 'image/jpeg' })));
      else reject(new Error(d.error ?? 'HEIC conversion failed'));
    }
    window.addEventListener('message', onMessage);
    // Sandbox pages have an opaque origin, so '*' is the only possible target. The frame is ours.
    frame.contentWindow!.postMessage({ markwiseHeic: id, data: buffer }, '*', [buffer]);
  });
  return blobs.map(
    (b, i) =>
      new File([b], renameExt(file.name, blobs.length > 1 ? `-${i + 1}.jpg` : '.jpg'), {
        type: 'image/jpeg',
        lastModified: file.lastModified,
      }),
  );
}

// ---- Oversized images ----

export async function shrinkImage(file: File): Promise<File> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  try {
    const scale = Math.min(1, IMAGE_MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    let quality = JPEG_QUALITY;
    let blob = await canvasToBlob(canvas, quality);
    while (blob.size > MAX_IMAGE_BYTES && quality > 0.4) {
      quality -= 0.15;
      blob = await canvasToBlob(canvas, quality);
    }
    return new File([blob], renameExt(file.name, '.jpg'), { type: 'image/jpeg', lastModified: file.lastModified });
  } finally {
    bitmap.close();
  }
}

// ---- Oversized PDFs ----

export async function compressPdf(file: File): Promise<File> {
  const src = await openPdf(await file.arrayBuffer());
  try {
    const out = await PDFDocument.create();
    for (let n = 1; n <= src.numPages; n++) {
      const page = await src.getPage(n);
      const size = page.getViewport({ scale: 1 });
      const canvas = await renderPage(page, { scale: PDF_COMPRESS_DPI / 72 });
      const jpg = await out.embedJpg(new Uint8Array(await (await canvasToBlob(canvas)).arrayBuffer()));
      const p = out.addPage([size.width, size.height]);
      p.drawImage(jpg, { x: 0, y: 0, width: size.width, height: size.height });
      page.cleanup();
    }
    const bytes = await out.save();
    return new File([bytes as BlobPart], file.name, { type: 'application/pdf', lastModified: file.lastModified });
  } finally {
    void src.loadingTask.destroy();
  }
}

/** Applies every applicable fix. Files without problems pass through unchanged. */
export async function fixFiles(files: File[]): Promise<File[]> {
  const out: File[] = [];
  for (const f of files) {
    const problems = fileProblems(f);
    if (problems.includes('heic')) {
      for (const jpg of await heicToJpeg(f)) out.push(jpg.size > MAX_IMAGE_BYTES ? await shrinkImage(jpg) : jpg);
    } else if (problems.includes('image-too-large') && fileKind(f) === 'image') {
      out.push(await shrinkImage(f));
    } else if (problems.includes('pdf-too-large')) {
      // Re-rendering can make text-only PDFs bigger; never hand back a larger file.
      const small = await compressPdf(f);
      out.push(small.size < f.size ? small : f);
    } else {
      out.push(f);
    }
  }
  return out;
}

/**
 * Puts files into a file input the way a user would have chosen them.
 * Returns false if the browser refuses (caller falls back to downloading the files).
 */
export function setInputFiles(input: HTMLInputElement, files: File[]): boolean {
  try {
    const dt = new DataTransfer();
    for (const f of files) dt.items.add(f);
    input.files = dt.files;
    const got = input.files;
    return !!got && got.length === files.length && files.every((f, i) => got[i]?.name === f.name && got[i]?.size === f.size);
  } catch {
    return false;
  }
}

export function downloadFiles(files: File[]): void {
  for (const f of files) {
    const url = URL.createObjectURL(f);
    const a = document.createElement('a');
    a.href = url;
    a.download = f.name;
    a.style.display = 'none';
    document.documentElement.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }
}
