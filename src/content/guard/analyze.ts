// Looks inside the files a student picks (locally, never uploaded anywhere by Markwise) for
// blank and sideways/upside-down pages. Never throws: on any error it reports nothing.

import { fileKind, isBlank, orientationFromText, type TextRun } from './checks';
import type { Issue } from './types';
import { openPdf, renderPage } from './pdf';

/** Long side of the low-res render used for the blank check, and of thumbnails. */
const CHECK_SIZE = 200;
/** Don't spend forever on huge PDFs. */
const MAX_PAGES = 80;

function thumb(canvas: HTMLCanvasElement): string {
  return canvas.toDataURL('image/jpeg', 0.7);
}

function pixels(canvas: HTMLCanvasElement): Uint8ClampedArray {
  return canvas.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, canvas.width, canvas.height).data;
}

async function analyzePdf(file: File, question?: string): Promise<Issue[]> {
  const doc = await openPdf(await file.arrayBuffer());
  const issues: Issue[] = [];
  try {
    const pages = doc.numPages;
    for (let n = 1; n <= Math.min(pages, MAX_PAGES); n++) {
      const page = await doc.getPage(n);
      const canvas = await renderPage(page, { size: CHECK_SIZE });
      if (isBlank(pixels(canvas))) {
        issues.push({ kind: 'blank-page', file: file.name, page: n, pages, question, thumb: thumb(canvas) });
        continue;
      }
      // Rotation: only for pages with real text. Image-only scans are skipped in the MVP.
      const text = await page.getTextContent();
      const runs = text.items.filter((i): i is TextRun & typeof i => 'str' in i && 'transform' in i);
      const o = orientationFromText(runs, page.rotate);
      if (o === 'sideways' || o === 'upside-down') {
        issues.push({ kind: 'rotated-page', file: file.name, page: n, pages, orientation: o, question, thumb: thumb(canvas) });
      }
      page.cleanup();
    }
  } finally {
    void doc.loadingTask.destroy();
  }
  return issues;
}

async function analyzeImage(file: File, question?: string): Promise<Issue[]> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  try {
    const scale = CHECK_SIZE / Math.max(bitmap.width, bitmap.height);
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return isBlank(pixels(canvas))
      ? [{ kind: 'blank-page', file: file.name, page: 1, pages: 1, question, thumb: thumb(canvas) }]
      : [];
  } finally {
    bitmap.close();
  }
}

export async function analyzeFile(file: File, question?: string): Promise<Issue[]> {
  try {
    const kind = fileKind(file);
    if (kind === 'pdf') return await analyzePdf(file, question);
    if (kind === 'image') return await analyzeImage(file, question);
    return []; // HEIC can't be decoded here; 'other' isn't ours to judge
  } catch (err) {
    console.warn('[Markwise] could not check', file.name, err);
    return [];
  }
}

/** First-page thumbnail for any previewable file, for the pre-upload dialog. */
export async function previewThumb(file: File): Promise<string | undefined> {
  try {
    const kind = fileKind(file);
    if (kind === 'pdf') {
      const doc = await openPdf(await file.arrayBuffer());
      try {
        return thumb(await renderPage(await doc.getPage(1), { size: CHECK_SIZE }));
      } finally {
        void doc.loadingTask.destroy();
      }
    }
    if (kind === 'image') {
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image', resizeWidth: CHECK_SIZE });
      const canvas = document.createElement('canvas');
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      canvas.getContext('2d')!.drawImage(bitmap, 0, 0);
      bitmap.close();
      return thumb(canvas);
    }
  } catch {
    // no preview
  }
  return undefined;
}
