// pdf.js setup for a content-script context: no worker file (runs the worker code on the main
// thread). pdf.js v6 uses no eval, which MV3 forbids.

import * as pdfjs from 'pdfjs-dist';
import * as pdfjsWorker from 'pdfjs-dist/build/pdf.worker.mjs';

(globalThis as unknown as { pdfjsWorker: unknown }).pdfjsWorker = pdfjsWorker;

export type PdfDocument = pdfjs.PDFDocumentProxy;
export type PdfPage = pdfjs.PDFPageProxy;

export async function openPdf(data: ArrayBuffer): Promise<PdfDocument> {
  return pdfjs.getDocument({
    data: new Uint8Array(data),
    disableFontFace: true,
    useSystemFonts: false,
    stopAtErrors: false,
  }).promise;
}

/** Renders a page so its longer side is `size` px (or at a given scale). */
export async function renderPage(
  page: PdfPage,
  opts: { size: number } | { scale: number },
): Promise<HTMLCanvasElement> {
  const base = page.getViewport({ scale: 1 });
  const scale = 'scale' in opts ? opts.scale : opts.size / Math.max(base.width, base.height);
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(viewport.width));
  canvas.height = Math.max(1, Math.round(viewport.height));
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvas, canvasContext: ctx, viewport }).promise;
  return canvas;
}
