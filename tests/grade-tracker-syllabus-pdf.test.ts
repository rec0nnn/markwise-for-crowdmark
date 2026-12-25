// @vitest-environment node
// Syllabus import end to end on a real PDF: made with pdf-lib, read with the page's pdf.js code.
import { describe, expect, it } from 'vitest';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { pdfText } from '../src/syllabus/extract';
import { parseSyllabus } from '../src/shared/grades/syllabus';

async function syllabusPdf(): Promise<ArrayBuffer> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const page = doc.addPage([612, 792]);
  const rows: [string, string][] = [
    ['Grading', ''],
    ['Assignments (best 8 of 10)', '20%'],
    ['Quizzes', '10%'],
    ['Midterm', '25%'],
    ['Final exam', '45%'],
  ];
  rows.forEach(([name, pct], i) => {
    const y = 700 - i * 20;
    page.drawText(name, { x: 72, y, size: 11, font });
    if (pct) page.drawText(pct, { x: 400, y, size: 11, font }); // a table: separate text runs
  });
  const bytes = await doc.save();
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

describe('syllabus PDF', () => {
  it('reads a grading table into categories', async () => {
    const text = await pdfText(await syllabusPdf());
    expect(text.split('\n')).toContain('Midterm\t25%');
    expect(parseSyllabus(text).best?.categories).toEqual([
      { name: 'Assignments', weightPercent: 20, dropLowest: 2 },
      { name: 'Quizzes', weightPercent: 10, dropLowest: 0 },
      { name: 'Midterm', weightPercent: 25, dropLowest: 0 },
      { name: 'Final exam', weightPercent: 45, dropLowest: 0 },
    ]);
  }, 30_000);
});
