// Syllabus file -> plain text lines, on the student's computer (pdf.js, no network).

export interface TextItemLike {
  str: string;
  transform: number[];
  hasEOL?: boolean;
}

/** Joins pdf.js text items into reading-order lines (same baseline = same line). */
export function linesFromItems(items: TextItemLike[]): string[] {
  const placed = items
    .filter((i) => typeof i.str === 'string' && Array.isArray(i.transform))
    .map((i) => ({ str: i.str, x: i.transform[4] ?? 0, y: i.transform[5] ?? 0 }));
  placed.sort((a, b) => (Math.abs(b.y - a.y) > 2 ? b.y - a.y : a.x - b.x));
  const lines: { y: number; parts: string[] }[] = [];
  for (const p of placed) {
    const last = lines[lines.length - 1];
    if (last && Math.abs(last.y - p.y) <= 2) last.parts.push(p.str);
    else lines.push({ y: p.y, parts: [p.str] });
  }
  return lines.map((l) => l.parts.join(' ').replace(/\s+/g, ' ').trim()).filter(Boolean);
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
