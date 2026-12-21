// split.ts and rotate.ts against real PDFs made with pdf-lib. Each source page has a distinct
// width so the output pages can be traced back to their source.
import { describe, expect, it } from 'vitest';
import { degrees, PDFDocument } from 'pdf-lib';
import { splitPdf } from '../src/content/guard/split';
import { addRotation, normalizeRotation, rotatePage } from '../src/content/guard/rotate';

async function makePdf(pages: number, rotateFirstBy = 0): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  for (let i = 1; i <= pages; i++) {
    const p = doc.addPage([100 + i, 200]);
    p.drawText(`page ${i}`, { x: 10, y: 100, size: 12 });
    if (i === 1 && rotateFirstBy) p.setRotation(degrees(rotateFirstBy));
  }
  return doc.save();
}

async function describePdf(file: File): Promise<{ width: number; rotation: number }[]> {
  const doc = await PDFDocument.load(await file.arrayBuffer());
  return doc.getPages().map((p) => ({ width: p.getWidth(), rotation: p.getRotation().angle }));
}

describe('splitPdf', () => {
  it('makes one file per part with the chosen pages in order', async () => {
    const src = await makePdf(6);
    const files = await splitPdf(src, [
      { name: 'Q1.pdf', pages: [1, 2] },
      { name: 'Q2.pdf', pages: [3] },
      { name: 'Q3.pdf', pages: [6, 4] },
    ]);
    expect(files.map((f) => [f.name, f.type])).toEqual([
      ['Q1.pdf', 'application/pdf'],
      ['Q2.pdf', 'application/pdf'],
      ['Q3.pdf', 'application/pdf'],
    ]);
    expect((await describePdf(files[0]!)).map((p) => p.width)).toEqual([101, 102]);
    expect((await describePdf(files[1]!)).map((p) => p.width)).toEqual([103]);
    expect((await describePdf(files[2]!)).map((p) => p.width)).toEqual([106, 104]);
  });

  it('does not change the source bytes', async () => {
    const src = await makePdf(2);
    const copy = src.slice();
    await splitPdf(src, [{ name: 'Q1.pdf', pages: [2] }]);
    expect(src).toEqual(copy);
  });

  it('applies rotations per source page, on top of existing rotation', async () => {
    const src = await makePdf(3, 90);
    const [q1, q2] = await splitPdf(
      src,
      [
        { name: 'Q1.pdf', pages: [1, 2] },
        { name: 'Q2.pdf', pages: [3] },
      ],
      { 1: 90, 3: 180 },
    );
    expect((await describePdf(q1!)).map((p) => p.rotation)).toEqual([180, 0]);
    expect((await describePdf(q2!)).map((p) => p.rotation)).toEqual([180]);
  });

  it('throws on a page out of range', async () => {
    const src = await makePdf(2);
    await expect(splitPdf(src, [{ name: 'Q1.pdf', pages: [3] }])).rejects.toThrow(RangeError);
  });

  it('throws on bytes that are not a PDF', async () => {
    await expect(splitPdf(new TextEncoder().encode('not a pdf'), [{ name: 'Q1.pdf', pages: [1] }])).rejects.toThrow();
  });
});

describe('rotate', () => {
  it('normalizes angles to quarter turns', () => {
    expect([0, 90, 180, 270, 360, 450, -90, -180, 89, 44, NaN].map(normalizeRotation)).toEqual([
      0, 90, 180, 270, 0, 90, 270, 180, 90, 0, 0,
    ]);
  });

  it('adds rotations per page and drops full turns', () => {
    let r = addRotation({}, 2, 90);
    expect(r).toEqual({ 2: 90 });
    r = addRotation(r, 2, 180);
    expect(r).toEqual({ 2: 270 });
    r = addRotation(r, 2, 90);
    expect(r).toEqual({});
    expect(addRotation({ 1: 180 }, 3, 180)).toEqual({ 1: 180, 3: 180 });
  });

  it('turns a pdf-lib page clockwise', async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage();
    rotatePage(page, 90);
    expect(page.getRotation().angle).toBe(90);
    rotatePage(page, 180);
    expect(page.getRotation().angle).toBe(270);
    rotatePage(page, 90);
    expect(page.getRotation().angle).toBe(0);
    rotatePage(page, 0);
    expect(page.getRotation().angle).toBe(0);
  });
});
