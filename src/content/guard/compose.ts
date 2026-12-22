// Builds the archive PDF for one graded assessment: a cover page (course, assessment, score and
// every grader comment, grouped by question), then one page per scanned page image.
// Owner: Agent D (Archive). Uses pdf-lib, so import it only from the lazily loaded Archive bundle
// (src/content/archive/entry.ts), never from a content-feature index.ts.
//
// Everything happens locally; the result is bytes for the student to save.

import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage, type RGB } from 'pdf-lib';
import type { GradedAssessment } from '../../shared/types';

/**
 * A grader mark drawn over a page image. Crowdmark draws these on top of the scan (they are not
 * part of the image), so a PDF of the images alone has no check marks. No parser returns marks
 * yet (see CONTRACT_CHANGES.md); compose draws them when given.
 */
export type PageMark =
  /** An SVG path in a viewBox `viewBoxWidth` units wide (Crowdmark uses 1000), y pointing down. */
  | { kind: 'path'; d: string; viewBoxWidth: number; colour?: string }
  /** A text comment whose top-left corner sits at x%/y% of the page. */
  | { kind: 'comment'; xPercent: number; yPercent: number; text: string; colour?: string };

export interface ComposePage {
  /** JPEG or PNG bytes (convert other formats before calling). */
  bytes: Uint8Array;
  /** Question label the page belongs to, e.g. "Q2" (from getGradedPageImages). */
  questionLabel: string;
  marks?: PageMark[];
}

export interface ComposeInput {
  /** Course name as shown to the student, e.g. "CS 135 - Fall 2026". */
  courseName: string;
  assessment: GradedAssessment;
  pages: ComposePage[];
  /** When the PDF was made (shown on the cover). */
  savedAt: Date;
}

/** Every scan page gets the width of a US Letter page; height follows the image's shape. */
export const PAGE_WIDTH = 612;
const LETTER_HEIGHT = 792;
const MARGIN = 54;
const TEXT_WIDTH = PAGE_WIDTH - 2 * MARGIN;
const FOOTER = 'Saved with Markwise from the student\'s own Crowdmark page. Not affiliated with Crowdmark.';

const COLOURS: Record<string, RGB> = {
  blue: rgb(0.13, 0.36, 0.85),
  red: rgb(0.82, 0.16, 0.16),
  green: rgb(0.11, 0.55, 0.24),
  black: rgb(0, 0, 0),
};
const markColour = (c?: string): RGB => (c && COLOURS[c]) || COLOURS.blue!;

// ---- Cover layout (pure, tested directly) ---------------------------------------------------

export interface CoverLine {
  text: string;
  size: number;
  bold?: boolean;
  /** Left indent in points. */
  indent?: number;
  /** Extra space before the line, in points. */
  gap?: number;
  muted?: boolean;
}

function formatPoints(n: number): string {
  return Number.isInteger(n) ? String(n) : String(Math.round(n * 100) / 100);
}

function percent(score: number, outOf: number): string {
  if (!(outOf > 0)) return '';
  return ` (${formatPoints(Math.round((score / outOf) * 1000) / 10)}%)`;
}

function formatDate(iso: string | Date): string {
  const d = typeof iso === 'string' ? new Date(iso) : iso;
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-CA', { year: 'numeric', month: 'long', day: 'numeric' });
}

function pageList(nums: number[]): string {
  if (nums.length === 0) return '';
  const parts: string[] = [];
  let start = nums[0]!;
  let prev = start;
  for (const n of [...nums.slice(1), Number.NaN]) {
    if (n === prev + 1) {
      prev = n;
      continue;
    }
    parts.push(start === prev ? `${start}` : `${start}-${prev}`);
    start = prev = n;
  }
  return `${nums.length === 1 ? 'page' : 'pages'} ${parts.join(', ')}`;
}

/**
 * The cover's lines, before wrapping. `firstScanPage` is the PDF page number of the first scan
 * (cover pages come first), so each question can say where its pages are.
 */
export function coverLines(input: Omit<ComposeInput, 'pages'> & { pages: Pick<ComposePage, 'questionLabel'>[] }, firstScanPage: number): CoverLine[] {
  const a = input.assessment;
  const lines: CoverLine[] = [
    { text: input.courseName, size: 12, muted: true },
    { text: a.title, size: 22, bold: true, gap: 4 },
    { text: `Score: ${formatPoints(a.score)} / ${formatPoints(a.outOf)}${percent(a.score, a.outOf)}`, size: 14, gap: 10 },
  ];
  const released = formatDate(a.returnedAt);
  if (released) lines.push({ text: `Marks released ${released}`, size: 10, muted: true, gap: 2 });
  lines.push({ text: `Saved ${formatDate(input.savedAt)}`, size: 10, muted: true });

  if (a.questions.length > 0) lines.push({ text: 'Questions and grader comments', size: 13, bold: true, gap: 18 });
  for (const q of a.questions) {
    const pdfPages = input.pages.flatMap((p, i) => (p.questionLabel === q.label ? [firstScanPage + i] : []));
    const where = pdfPages.length ? `   ${pageList(pdfPages)}` : '';
    const score = q.score === null ? 'no mark' : `${formatPoints(q.score)} / ${formatPoints(q.outOf)}`;
    lines.push({ text: `${q.label}: ${score}${where}`, size: 11, bold: true, gap: 8 });
    for (const c of q.comments) {
      for (const para of c.split(/\r?\n/).map((s) => s.trim()).filter(Boolean)) {
        lines.push({ text: `- ${para}`, size: 10, indent: 14, gap: 2 });
      }
    }
  }
  if (input.pages.length === 0) lines.push({ text: 'No page images were found on the graded page.', size: 10, muted: true, gap: 12 });
  return lines;
}

/** Replaces characters the standard PDF font can't draw (it covers Latin-1 plus a few). */
export function fitToFont(text: string, supported: ReadonlySet<number>): string {
  let out = '';
  for (const ch of text.normalize('NFC')) {
    const cp = ch.codePointAt(0)!;
    if (supported.has(cp)) out += ch;
    else if (ch === '\t') out += ' ';
    else if (/\s/.test(ch)) out += ' ';
    else {
      const plain = ch.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      out += plain && [...plain].every((c) => supported.has(c.codePointAt(0)!)) ? plain : '?';
    }
  }
  return out;
}

/** Splits text into lines no wider than `width` (breaks long words if needed). */
export function wrapText(text: string, width: number, measure: (s: string) => number): string[] {
  const words = text.split(/ +/).filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (let word of words) {
    while (measure(word) > width && word.length > 1) {
      // Break an over-long word (e.g. a URL) at the widest prefix that fits.
      let cut = word.length - 1;
      while (cut > 1 && measure(word.slice(0, cut)) > width) cut--;
      if (line) {
        lines.push(line);
        line = '';
      }
      lines.push(word.slice(0, cut));
      word = word.slice(cut);
    }
    const candidate = line ? `${line} ${word}` : word;
    if (measure(candidate) <= width) line = candidate;
    else {
      if (line) lines.push(line);
      line = word;
    }
  }
  if (line || lines.length === 0) lines.push(line);
  return lines;
}

// ---- PDF ------------------------------------------------------------------------------------

interface Fonts {
  regular: PDFFont;
  bold: PDFFont;
  supported: ReadonlySet<number>;
}

/** Draws the cover; returns how many pages it used. */
function drawCover(doc: PDFDocument, fonts: Fonts, lines: CoverLine[]): number {
  let page = doc.addPage([PAGE_WIDTH, LETTER_HEIGHT]);
  let pages = 1;
  let y = LETTER_HEIGHT - MARGIN;
  const footer = (p: PDFPage) =>
    p.drawText(fitToFont(FOOTER, fonts.supported), { x: MARGIN, y: MARGIN / 2, size: 8, font: fonts.regular, color: rgb(0.45, 0.45, 0.45) });
  footer(page);
  for (const l of lines) {
    const font = l.bold ? fonts.bold : fonts.regular;
    const indent = l.indent ?? 0;
    const text = fitToFont(l.text, fonts.supported);
    const wrapped = wrapText(text, TEXT_WIDTH - indent, (s) => font.widthOfTextAtSize(s, l.size));
    y -= l.gap ?? 0;
    wrapped.forEach((w, i) => {
      const lineHeight = l.size * 1.3;
      if (y - lineHeight < MARGIN) {
        page = doc.addPage([PAGE_WIDTH, LETTER_HEIGHT]);
        pages++;
        footer(page);
        y = LETTER_HEIGHT - MARGIN;
      }
      y -= lineHeight;
      // Continuation lines of a "- comment" line up under its text.
      const x = MARGIN + indent + (i > 0 && w && l.text.startsWith('- ') ? font.widthOfTextAtSize('- ', l.size) : 0);
      page.drawText(w, { x, y, size: l.size, font, color: l.muted ? rgb(0.4, 0.4, 0.4) : rgb(0.1, 0.1, 0.1) });
    });
  }
  return pages;
}

const isJpeg = (b: Uint8Array) => b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
const isPng = (b: Uint8Array) => b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47;

/** The image type compose can embed, from the file's first bytes. */
export function imageType(bytes: Uint8Array): 'jpeg' | 'png' | null {
  return isJpeg(bytes) ? 'jpeg' : isPng(bytes) ? 'png' : null;
}

function drawMarks(page: PDFPage, marks: PageMark[], fonts: Fonts): void {
  const { width, height } = page.getSize();
  for (const m of marks) {
    try {
      if (m.kind === 'path') {
        if (!(m.viewBoxWidth > 0) || !/^[\sMLHVCSQTAZmlhvcsqtaz0-9.,eE+-]*$/.test(m.d)) continue;
        page.drawSvgPath(m.d, { x: 0, y: height, scale: width / m.viewBoxWidth, borderColor: markColour(m.colour), borderWidth: 3 });
      } else {
        const size = 9;
        const boxWidth = Math.min(200, width * 0.4);
        const text = fitToFont(m.text, fonts.supported);
        const lines = wrapText(text, boxWidth - 8, (s) => fonts.regular.widthOfTextAtSize(s, size));
        const boxHeight = lines.length * size * 1.25 + 6;
        const x = Math.min(Math.max(0, (m.xPercent / 100) * width), width - boxWidth);
        const top = Math.min(Math.max(boxHeight, height - (m.yPercent / 100) * height), height);
        page.drawRectangle({ x, y: top - boxHeight, width: boxWidth, height: boxHeight, color: rgb(1, 0.98, 0.85), borderColor: markColour(m.colour), borderWidth: 0.75, opacity: 0.92 });
        lines.forEach((l, i) =>
          page.drawText(l, { x: x + 4, y: top - 3 - (i + 1) * size * 1.25 + 2, size, font: fonts.regular, color: markColour(m.colour) }),
        );
      }
    } catch {
      // A malformed mark is skipped; the page image is still there.
    }
  }
}

/** Builds the PDF. Throws if a page image is neither JPEG nor PNG or can't be read. */
export async function composeGradedPdf(input: ComposeInput): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const a = input.assessment;
  doc.setTitle(`${input.courseName} - ${a.title} - Graded`);
  doc.setCreator('Markwise');
  doc.setProducer('Markwise (pdf-lib)');
  doc.setCreationDate(input.savedAt);
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const fonts: Fonts = { regular, bold, supported: new Set(regular.getCharacterSet()) };

  // The cover lists PDF page numbers, which depend on how long the cover is: lay it out in a
  // scratch document until the length is stable.
  let coverPages = 1;
  for (let i = 0; i < 3; i++) {
    const scratch = await PDFDocument.create();
    const f: Fonts = { regular: await scratch.embedFont(StandardFonts.Helvetica), bold: await scratch.embedFont(StandardFonts.HelveticaBold), supported: fonts.supported };
    const n = drawCover(scratch, f, coverLines(input, coverPages + 1));
    if (n === coverPages) break;
    coverPages = n;
  }
  drawCover(doc, fonts, coverLines(input, coverPages + 1));

  for (const [i, p] of input.pages.entries()) {
    const type = imageType(p.bytes);
    if (!type) throw new Error(`page ${i + 1} is not a JPEG or PNG image`);
    const img = type === 'jpeg' ? await doc.embedJpg(p.bytes) : await doc.embedPng(p.bytes);
    const height = img.width > 0 ? (PAGE_WIDTH * img.height) / img.width : LETTER_HEIGHT;
    const page = doc.addPage([PAGE_WIDTH, height]);
    page.drawImage(img, { x: 0, y: 0, width: PAGE_WIDTH, height });
    if (p.marks?.length) drawMarks(page, p.marks, fonts);
  }
  return doc.save();
}
