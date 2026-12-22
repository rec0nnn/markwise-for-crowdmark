// "Ask AI" lazy bundle (dist/ask-ai/ask-ai.js), loaded with loadLazyBundle('ask-ai') only when
// the student clicks a button: it fetches a question's page images and draws the grader's marks
// on them, and reads the assignment PDF's text (pdf.js). Never imported by the content script.

import { fetchPageImages } from '../archive/images';
import type { GradedPageImage, GradedPageMark } from '../crowdmark/graded';
import { pdfText } from '../../syllabus/extract';

/** Longest side of a page image handed to the chatbot. Large enough for handwriting. */
export const MAX_SIDE = 2000;

const COLOURS: Record<string, string> = { red: '#d92d20', blue: '#1f5fd1', green: '#12825a', black: '#111111' };
const colourOf = (c?: string) => (c && COLOURS[c]) || COLOURS.red!;
const SAFE_PATH = /^[\sMLHVCSQTAZmlhvcsqtaz0-9.,eE+-]*$/;

/** Wraps text to lines no wider than `width` pixels. */
function wrap(ctx: OffscreenCanvasRenderingContext2D, text: string, width: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width > width && line) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

/** One page image with the grader's marks drawn on it, as PNG. */
export async function drawPage(bytes: Uint8Array, marks: GradedPageMark[] = []): Promise<Blob> {
  const bitmap = await createImageBitmap(new Blob([bytes as BlobPart]));
  try {
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const w = Math.max(1, Math.round(bitmap.width * scale));
    const h = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = new OffscreenCanvas(w, h);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('no 2d context');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(bitmap, 0, 0, w, h);
    for (const m of marks) {
      try {
        if (m.kind === 'path') {
          if (!(m.viewBoxWidth > 0) || !SAFE_PATH.test(m.d)) continue;
          const k = w / m.viewBoxWidth;
          ctx.save();
          ctx.scale(k, k);
          ctx.strokeStyle = colourOf(m.colour);
          ctx.lineWidth = 3;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.stroke(new Path2D(m.d));
          ctx.restore();
        } else {
          const size = Math.max(12, Math.round(w * 0.016));
          ctx.font = `${size}px system-ui, sans-serif`;
          const boxW = Math.min(w * 0.45, size * 22);
          const lines = wrap(ctx, m.text, boxW - size * 0.6);
          const boxH = lines.length * size * 1.25 + size * 0.5;
          const x = Math.min(Math.max(0, (m.xPercent / 100) * w), w - boxW);
          const y = Math.min(Math.max(0, (m.yPercent / 100) * h), h - boxH);
          ctx.fillStyle = 'rgba(255, 250, 217, 0.94)';
          ctx.fillRect(x, y, boxW, boxH);
          ctx.strokeStyle = colourOf(m.colour);
          ctx.lineWidth = 1;
          ctx.strokeRect(x, y, boxW, boxH);
          ctx.fillStyle = colourOf(m.colour);
          lines.forEach((l, i) => ctx.fillText(l, x + size * 0.3, y + size * 0.25 + (i + 1) * size * 1.25 - size * 0.25));
        }
      } catch {
        // A malformed mark is skipped; the page is still there.
      }
    }
    return await canvas.convertToBlob({ type: 'image/png' });
  } finally {
    bitmap.close();
  }
}

/**
 * The pages of one question (1-based `pageRefs`, in the order of `images`), each with its marks,
 * as PNG. Image links are signed and short-lived: pass the ones the page shows now.
 */
export async function questionImages(
  images: GradedPageImage[],
  marks: GradedPageMark[][] | undefined,
  pageRefs: number[],
  signal?: AbortSignal,
): Promise<Blob[]> {
  const pages = pageRefs.filter((p) => Number.isInteger(p) && p >= 1 && p <= images.length);
  const bytes = await fetchPageImages(pages.map((p) => images[p - 1]!), { signal });
  const out: Blob[] = [];
  for (const [i, b] of bytes.entries()) out.push(await drawPage(b, marks?.[pages[i]! - 1]));
  return out;
}

/** Text of the assignment PDF, read on this computer. */
export async function assignmentText(file: File): Promise<string> {
  return pdfText(await file.arrayBuffer());
}

/** What loadLazyBundle('ask-ai') returns (this module's exports). */
export interface AskAiBundle {
  questionImages: typeof questionImages;
  assignmentText: typeof assignmentText;
}

