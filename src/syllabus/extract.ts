// Syllabus file -> plain text lines, on the student's computer (pdf.js, no network).

export interface TextItemLike {
  str: string;
  transform: number[];
  width?: number;
  height?: number;
  hasEOL?: boolean;
}

/** A gap wider than this many letter heights is a column, not a space. */
const COLUMN_GAP = 1.1;
/** A gap narrower than this many letter heights is inside a word ("1" "6" "%"). */
const LETTER_GAP = 0.08;
/** Text starting this far inside the text before it is from another column drawn over it. */
const OVERLAP = 0.5;

/**
 * Joins pdf.js text items into reading-order lines (same baseline = same line). Letters placed one by
 * one are joined into words, and a column gap becomes a tab.
 */
export function linesFromItems(items: TextItemLike[]): string[] {
  const placed = items
    .filter((i) => typeof i.str === 'string' && Array.isArray(i.transform))
    .map((i) => ({ str: i.str, x: i.transform[4] ?? 0, y: i.transform[5] ?? 0, width: i.width, height: i.height || Math.abs(i.transform[3] ?? 0) || 10 }))
    .filter((i) => i.str.trim() !== '');
  placed.sort((a, b) => (Math.abs(b.y - a.y) > 2 ? b.y - a.y : a.x - b.x));
  const lines: { y: number; text: string; end: number | null }[] = [];
  for (const p of placed) {
    const last = lines[lines.length - 1];
    const end = p.width === undefined ? null : p.x + p.width;
    if (last && Math.abs(last.y - p.y) <= 2) {
      const gap = last.end === null ? null : (p.x - last.end) / p.height;
      last.text += (gap === null ? ' ' : gap > COLUMN_GAP || gap < -OVERLAP ? '\t' : gap < LETTER_GAP ? '' : ' ') + p.str;
      last.end = end;
    } else lines.push({ y: p.y, text: p.str, end });
  }
  return lines.map((l) => l.text.replace(/\s*\t\s*/g, '\t').replace(/ +/g, ' ').trim()).filter(Boolean);
}

export const MAX_PAGES = 40;

export async function pdfText(data: ArrayBuffer): Promise<string> {
  // Loaded only when a PDF is picked, so the page opens fast.
  const { openPdf } = await import('../content/guard/pdf');
  const doc = await openPdf(data);
  try {
    const lines: string[] = [];
    for (let p = 1; p <= Math.min(doc.numPages, MAX_PAGES); p++) {
      const page = await doc.getPage(p);
      const content = await page.getTextContent();
      lines.push(...linesFromItems(content.items as TextItemLike[]));
    }
    return lines.join('\n');
  } finally {
    void doc.loadingTask.destroy();
  }
}

/** PDF or plain text. Word files aren't read: the page asks for a PDF or pasted text. */
export async function fileText(file: File): Promise<string> {
  const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
  if (isPdf) return pdfText(await file.arrayBuffer());
  if (file.type.startsWith('text/') || /\.(txt|md|csv)$/i.test(file.name)) return file.text();
  throw new Error('unsupported');
}
