import { describe, expect, it } from 'vitest';
import { PDFDocument, PDFName, PDFDict, PDFRawStream } from 'pdf-lib';
import {
  PAGE_WIDTH,
  composeGradedPdf,
  coverLines,
  fitToFont,
  imageType,
  wrapText,
  type ComposeInput,
} from '../src/content/guard/compose';
import { MOCK_COURSE_NAME, MOCK_MIDTERM, MOCK_W1 } from './mocks/grades';

// Tiny real images (made with Pillow): a 24x32 JPEG, a 30x20 PNG and an 8x8 WebP.
const b64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const JPEG_24x32 = b64(
  '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAAgABgDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwD1CiiitjIKKKKACiiigAooooA//9k=',
);
const PNG_30x20 = b64(
  'iVBORw0KGgoAAAANSUhEUgAAAB4AAAAUCAIAAAAVyRqTAAAALElEQVR4nGPkqjjBQBvARCNzGUaNxgCjRqOBUaPRwKjRaGDUaDQwajQDKgAAvJkBcs+6AWgAAAAASUVORK5CYII=',
);
const WEBP_8x8 = b64('UklGRiQAAABXRUJQVlA4IBgAAAAwAQCdASoIAAgAAUAmJaQAA3AA/v0gUAA=');

const SAVED = new Date('2026-12-21T12:00:00Z');

function input(over: Partial<ComposeInput> = {}): ComposeInput {
  return {
    courseName: MOCK_COURSE_NAME,
    assessment: MOCK_W1,
    pages: [
      { bytes: JPEG_24x32, questionLabel: 'Q1(a)' },
      { bytes: PNG_30x20, questionLabel: 'Q1(b)' },
      { bytes: JPEG_24x32, questionLabel: 'Q2' },
      { bytes: JPEG_24x32, questionLabel: 'Q2' },
      { bytes: JPEG_24x32, questionLabel: 'Q3' },
    ],
    savedAt: SAVED,
    ...over,
  };
}

function imageCount(page: ReturnType<PDFDocument['getPage']>): number {
  const xobjects = page.node.Resources()?.lookup(PDFName.of('XObject'), PDFDict);
  return xobjects ? xobjects.keys().length : 0;
}

describe('coverLines', () => {
  it('has course, assessment, score with percent, and each question with its comments', () => {
    const text = coverLines(input(), 2).map((l) => l.text);
    expect(text[0]).toBe(MOCK_COURSE_NAME);
    expect(text[1]).toBe('W1');
    expect(text).toContain('Score: 27 / 30 (90%)');
    expect(text).toContain('Q2: 7 / 10   pages 4-5');
    expect(text).toContain('Q1(a): 5 / 5   page 2');
    expect(text).toContain('- Base case is fine, but the inductive step assumes P(k+1).');
    expect(text).toContain('- See the proof template from lecture 4.');
    expect(text).toContain('Q3: 10 / 10   page 6');
    expect(text.some((t) => t.startsWith('Marks released '))).toBe(true);
  });

  it('says "no mark" for a question with score null and handles decimals', () => {
    const a = { ...MOCK_MIDTERM, score: 48.5, outOf: 60 };
    const text = coverLines({ ...input(), assessment: a, pages: [] }, 2).map((l) => l.text);
    expect(text).toContain('Score: 48.5 / 60 (80.8%)');
    expect(text).toContain('Q4(b): no mark');
    expect(text).toContain('- Not attempted.');
    expect(text).toContain('No page images were found on the graded page.');
  });

  it('puts each line of a multi-line comment on its own line', () => {
    const a = { ...MOCK_W1, questions: [{ label: 'Q1', score: 1, outOf: 2, comments: ['first\n\nsecond'], pageRefs: [] }] };
    const text = coverLines({ ...input(), assessment: a }, 2).map((l) => l.text);
    expect(text).toContain('- first');
    expect(text).toContain('- second');
  });
});

describe('fitToFont / wrapText', () => {
  const latin1 = new Set(Array.from({ length: 256 }, (_, i) => i).filter((i) => i >= 32));
  it('keeps Latin-1, strips accents it cannot draw, and replaces the rest', () => {
    expect(fitToFont('Café ≤ x', latin1)).toBe('Café ? x');
    expect(fitToFont('Ł\tok', latin1)).toBe('? ok');
    expect(fitToFont('ő', latin1)).toBe('o');
  });
  it('wraps on spaces and breaks very long words', () => {
    const measure = (s: string) => s.length;
    expect(wrapText('aaa bbb ccc', 7, measure)).toEqual(['aaa bbb', 'ccc']);
    expect(wrapText('abcdefghij', 4, measure)).toEqual(['abcd', 'efgh', 'ij']);
    expect(wrapText('', 4, measure)).toEqual(['']);
  });
});

describe('imageType', () => {
  it('sniffs JPEG and PNG from the bytes', () => {
    expect(imageType(JPEG_24x32)).toBe('jpeg');
    expect(imageType(PNG_30x20)).toBe('png');
    expect(imageType(WEBP_8x8)).toBeNull();
  });
});

describe('composeGradedPdf', () => {
  it('makes a cover page then one page per image, letter width, image aspect ratio', async () => {
    const bytes = await composeGradedPdf(input());
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBe(6);
    expect(doc.getTitle()).toBe(`${MOCK_COURSE_NAME} - W1 - Graded`);
    expect(doc.getCreator()).toBe('Markwise');
    const cover = doc.getPage(0).getSize();
    expect(cover).toEqual({ width: 612, height: 792 });
    expect(imageCount(doc.getPage(0))).toBe(0);
    const jpegPage = doc.getPage(1).getSize();
    expect(jpegPage.width).toBe(PAGE_WIDTH);
    expect(jpegPage.height).toBeCloseTo((PAGE_WIDTH * 32) / 24);
    const pngPage = doc.getPage(2).getSize();
    expect(pngPage.height).toBeCloseTo((PAGE_WIDTH * 20) / 30);
    for (let i = 1; i < 6; i++) expect(imageCount(doc.getPage(i))).toBe(1);
  });

  it('spills a long cover onto more pages and numbers the scans after it', async () => {
    const many = Array.from({ length: 40 }, (_, i) => ({
      label: `Q${i + 1}`,
      score: 1,
      outOf: 2,
      comments: [`A fairly long grader comment number ${i + 1} that wraps over more than one line of the cover page text.`],
      pageRefs: [],
    }));
    const a = { ...MOCK_W1, questions: many };
    const pages = [{ bytes: JPEG_24x32, questionLabel: 'Q1' }];
    const doc = await PDFDocument.load(await composeGradedPdf({ ...input(), assessment: a, pages }));
    const coverPages = doc.getPageCount() - 1;
    expect(coverPages).toBeGreaterThan(1);
    expect(imageCount(doc.getPage(coverPages))).toBe(1);
    expect(coverLines({ ...input(), assessment: a, pages }, coverPages + 1).map((l) => l.text)).toContain(
      `Q1: 1 / 2   page ${coverPages + 1}`,
    );
  });

  it('draws text the standard font lacks without failing', async () => {
    const a = { ...MOCK_W1, title: 'Ñ ≥ 3 — “quoted” 😀', questions: [{ label: 'Q1', score: 1, outOf: 1, comments: ['∑ x² ≤ 𝜋'], pageRefs: [] }] };
    const doc = await PDFDocument.load(await composeGradedPdf({ ...input(), assessment: a }));
    expect(doc.getPageCount()).toBe(6);
  });

  it('draws grader marks over a page when given, and skips malformed ones', async () => {
    const plain = await composeGradedPdf(input({ pages: [{ bytes: JPEG_24x32, questionLabel: 'Q1' }] }));
    const marked = await composeGradedPdf(
      input({
        pages: [
          {
            bytes: JPEG_24x32,
            questionLabel: 'Q1',
            marks: [
              { kind: 'path', d: 'M269 1172 L283 1187 L311 1155.5', viewBoxWidth: 1000, colour: 'blue' },
              { kind: 'comment', xPercent: 48.9, yPercent: 77.6, text: '(c) (cond [true (+ 3 4)] [true (+ 5 6)])' },
              { kind: 'path', d: 'javascript:alert(1)', viewBoxWidth: 1000 },
              { kind: 'path', d: 'M0 0 L1 1', viewBoxWidth: 0 },
            ],
          },
        ],
      }),
    );
    const contentLength = async (bytes: Uint8Array) => {
      const doc = await PDFDocument.load(bytes);
      const page = doc.getPage(1);
      const contents = page.node.Contents();
      const streams = contents instanceof PDFRawStream ? [contents] : [];
      if (!streams.length && contents) {
        const arr = contents as unknown as { asArray(): unknown[] };
        for (const ref of arr.asArray()) streams.push(doc.context.lookup(ref as never) as PDFRawStream);
      }
      return streams.reduce((n, s) => n + s.getContents().length, 0);
    };
    expect(await contentLength(marked)).toBeGreaterThan(await contentLength(plain));
  });

  it('rejects images that are not JPEG or PNG', async () => {
    await expect(composeGradedPdf(input({ pages: [{ bytes: WEBP_8x8, questionLabel: 'Q1' }] }))).rejects.toThrow(/JPEG or PNG/);
  });
});
