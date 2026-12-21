// Fetches the page images of a graded page, one at a time. Owner: Agent D.
//
// These are the same signed URLs the page has just displayed (the student's own scans on
// assets.crowdmark.com). Fetched with credentials omitted, never stored, used at once.
// A CORS fetch from the app.crowdmark.com origin returns the bytes (fixtures/NOTES.md); drawing
// the <img> onto a canvas would not work (no crossorigin attribute -> tainted canvas).

import { imageType } from '../guard/compose';
import type { GradedPageImage } from '../crowdmark/graded';

const IMAGE_TIMEOUT_MS = 30_000;
const MAX_IMAGE_BYTES = 25 * 1024 * 1024;

/** Only the student's page scans on Crowdmark's asset host. */
export function isPageImageUrl(url: string): boolean {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && u.hostname === 'assets.crowdmark.com' && /\/exam_pages\//.test(u.pathname);
  } catch {
    return false;
  }
}

export type Fetcher = (url: string, init: RequestInit) => Promise<Response>;
/** Turns an image of another format (e.g. WebP) into JPEG bytes. */
export type ToJpeg = (bytes: Uint8Array) => Promise<Uint8Array>;

/** Browser implementation: decode, draw on an OffscreenCanvas, encode as JPEG. */
export const canvasToJpeg: ToJpeg = async (bytes) => {
  const bitmap = await createImageBitmap(new Blob([bytes as BlobPart]));
  try {
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('no 2d context');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, bitmap.width, bitmap.height);
    ctx.drawImage(bitmap, 0, 0);
    const blob = await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.9 });
    return new Uint8Array(await blob.arrayBuffer());
  } finally {
    bitmap.close();
  }
};

export interface FetchImagesOptions {
  signal?: AbortSignal;
  fetcher?: Fetcher;
  toJpeg?: ToJpeg;
  onProgress?: (done: number, total: number) => void;
}

/** Bytes of every page image, in order (JPEG or PNG). Throws on the first failure. */
export async function fetchPageImages(images: GradedPageImage[], opts: FetchImagesOptions = {}): Promise<Uint8Array[]> {
  const fetcher = opts.fetcher ?? ((u, i) => fetch(u, i));
  const toJpeg = opts.toJpeg ?? canvasToJpeg;
  const out: Uint8Array[] = [];
  for (const [i, img] of images.entries()) {
    opts.signal?.throwIfAborted();
    if (!isPageImageUrl(img.url)) throw new Error(`page ${i + 1}: unexpected image address`);
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), IMAGE_TIMEOUT_MS);
    const onAbort = () => ctrl.abort();
    opts.signal?.addEventListener('abort', onAbort);
    try {
      const res = await fetcher(img.url, {
        mode: 'cors',
        credentials: 'omit',
        cache: 'force-cache',
        referrerPolicy: 'no-referrer',
        signal: ctrl.signal,
      });
      if (!res.ok) throw new Error(`page ${i + 1}: HTTP ${res.status}`);
      const bytes = new Uint8Array(await res.arrayBuffer());
      if (bytes.length === 0 || bytes.length > MAX_IMAGE_BYTES) throw new Error(`page ${i + 1}: bad size`);
      out.push(imageType(bytes) ? bytes : await toJpeg(bytes));
    } finally {
      clearTimeout(timer);
      opts.signal?.removeEventListener('abort', onAbort);
    }
    opts.onProgress?.(i + 1, images.length);
  }
  return out;
}
