// Writes .harness/test.pdf: p1 upright text, p2 blank, p3 text rotated 90deg, p4 upright text on
// a page with /Rotate 180 (shows upside down). Also .harness/blank.png.
import { writeFileSync } from 'node:fs';
import { PDFDocument, StandardFonts, degrees } from 'pdf-lib';
const doc = await PDFDocument.create();
const font = await doc.embedFont(StandardFonts.Helvetica);
const lines = ['Question 1. Prove that the square root of two is irrational.', 'Suppose sqrt(2) = p/q in lowest terms.', 'Then p^2 = 2q^2, so p is even, and so on.'];
const write = (p, rotate = 0) => lines.forEach((t, i) => p.drawText(t, { x: rotate ? 300 + i * 20 : 60, y: rotate ? 100 : 700 - i * 20, size: 14, font, rotate: degrees(rotate) }));
write(doc.addPage([612, 792]));
doc.addPage([612, 792]);
write(doc.addPage([612, 792]), 90);
const p4 = doc.addPage([612, 792]); write(p4); p4.setRotation(degrees(180));
writeFileSync('.harness/test.pdf', await doc.save());
// 1x1 white PNG
writeFileSync('.harness/blank.png', Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=', 'base64'));
console.log('test files written');
