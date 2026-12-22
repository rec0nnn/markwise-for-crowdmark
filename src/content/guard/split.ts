// Splits one PDF into one file per question for Smart Upload (Agent B). pdf-lib only; no pdf.js,
// no DOM. Pages are copied as they are (no re-rendering), so text stays text and quality is kept.

import { PDFDocument } from 'pdf-lib';
import { rotatePage, type Rotations } from './rotate';

export interface SplitPart {
  /** File name, e.g. "Q1.pdf". */
  name: string;
  /** Source pages (1-based), in output order. */
  pages: readonly number[];
}

/**
 * Builds one PDF per part. `rotations` turns source pages clockwise before copying.
 * Throws if the source can't be read or a page is out of range (validate first).
 */
export async function splitPdf(
  source: ArrayBuffer | Uint8Array,
  parts: readonly SplitPart[],
  rotations: Rotations = {},
): Promise<File[]> {
  const src = await PDFDocument.load(source, { ignoreEncryption: true, updateMetadata: false });
  const count = src.getPageCount();
  const out: File[] = [];
  for (const part of parts) {
    for (const p of part.pages) {
      if (!Number.isInteger(p) || p < 1 || p > count) throw new RangeError(`${part.name}: page ${p} is not in 1-${count}`);
    }
    const doc = await PDFDocument.create();
    const copied = await doc.copyPages(
      src,
      part.pages.map((p) => p - 1),
    );
    copied.forEach((page, i) => {
      rotatePage(page, rotations[part.pages[i]!] ?? 0);
      doc.addPage(page);
    });
    const bytes = await doc.save();
    out.push(new File([bytes as BlobPart], part.name, { type: 'application/pdf' }));
  }
  return out;
}
