import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import { courseZipName, gradedPdfName, safeFileNamePart, uniqueFileNames, zipFiles } from '../src/shared/zip/index';

describe('file names', () => {
  it('names PDFs "Course - Assessment - Graded.pdf"', () => {
    expect(gradedPdfName('MATH 135 - Fall 2026', 'W1')).toBe('MATH 135 - Fall 2026 - W1 - Graded.pdf');
    expect(courseZipName('CS 135')).toBe('CS 135 - Graded work.zip');
  });

  it('removes characters that are not allowed in file names', () => {
    expect(safeFileNamePart('A/B\\C:D*E?F"G<H>I|J')).toBe('A B C D E F G H I J');
    expect(safeFileNamePart('  ..Quiz 1..  ')).toBe('Quiz 1');
    expect(safeFileNamePart('tab\there\nnewline')).toBe('tab here newline');
    expect(gradedPdfName('', '???')).toBe('Course - Assessment - Graded.pdf');
    expect(safeFileNamePart('CON')).toBe('Untitled');
    expect(safeFileNamePart('x'.repeat(200)).length).toBe(80);
  });

  it('numbers repeated names, ignoring case', () => {
    expect(uniqueFileNames(['a.pdf', 'A.pdf', 'a.pdf', 'b.pdf', 'noext', 'noext'])).toEqual([
      'a.pdf',
      'A (2).pdf',
      'a (3).pdf',
      'b.pdf',
      'noext',
      'noext (2)',
    ]);
  });
});

describe('zipFiles', () => {
  it('packs several PDFs (and a text note) with unique names', async () => {
    const pdf1 = new Uint8Array([0x25, 0x50, 0x44, 0x46, 1, 2, 3]);
    const pdf2 = new Uint8Array([0x25, 0x50, 0x44, 0x46, 4, 5]);
    const zipped = await zipFiles([
      { name: 'C - W1 - Graded.pdf', bytes: pdf1 },
      { name: 'C - W1 - Graded.pdf', bytes: pdf2 },
      { name: 'Not included.txt', bytes: 'missing: W3\r\n' },
    ]);
    const zip = await JSZip.loadAsync(zipped);
    expect(Object.keys(zip.files).sort()).toEqual(['C - W1 - Graded (2).pdf', 'C - W1 - Graded.pdf', 'Not included.txt']);
    expect([...(await zip.file('C - W1 - Graded.pdf')!.async('uint8array'))]).toEqual([...pdf1]);
    expect([...(await zip.file('C - W1 - Graded (2).pdf')!.async('uint8array'))]).toEqual([...pdf2]);
    expect(await zip.file('Not included.txt')!.async('string')).toBe('missing: W3\r\n');
  });
});
