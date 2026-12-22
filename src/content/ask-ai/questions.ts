// Finds each question's text in an assignment's text (read from the assignment PDF the student
// chose). Pure. Crowdmark itself has no question text: its "body" field is just the label.
//
// Assignment PDFs number questions as "1.", "Q1", "Question 1" or "1)" and parts as "(a)", "a)"
// or "a.". Numbers are taken only in order (1, 2, 3, ...), which skips stray numbers in the text.

export interface ParsedLabel {
  num: number;
  sub: string | null;
}

/** "Q1(a)", "Q4b", "Question 3", "2" -> number and part. */
export function parseLabel(label: string): ParsedLabel | null {
  const m = /^\s*(?:q(?:uestion)?\.?\s*)?(\d{1,2})\s*(?:\(?\s*([a-z])\s*\)?)?\s*$/i.exec(label);
  if (!m) return null;
  return { num: Number(m[1]), sub: m[2] ? m[2].toLowerCase() : null };
}

const QUESTION_START = /^\s*(?:(?:q|question|problem|exercise)\s*\.?\s*(\d{1,2})\b\s*[.):]?|(\d{1,2})\s*[.):](?!\d))/i;
const PART_START = /^\s*(?:\(\s*([a-z])\s*\)|([a-z])\s*[.)](?![a-z]))\s*/i;

interface Block {
  key: number | string;
  start: number;
}

/** Splits lines into consecutive blocks whose keys follow `next` (1,2,3 or a,b,c). */
function chain(lines: string[], read: (line: string) => number | string | null, first: number | string, next: (k: number | string) => number | string): Block[] {
  const out: Block[] = [];
  let want = first;
  lines.forEach((line, i) => {
    const k = read(line);
    if (k !== null && k === want) {
      out.push({ key: k, start: i });
      want = next(k);
    }
  });
  return out;
}

const nextLetter = (k: number | string) => String.fromCharCode(String(k).charCodeAt(0) + 1);

export function splitQuestions(text: string, labels: string[], maxChars = 2500): Record<string, string> {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const questions = chain(
    lines,
    (l) => {
      const m = QUESTION_START.exec(l);
      return m ? Number(m[1] ?? m[2]) : null;
    },
    1,
    (k) => Number(k) + 1,
  );
  const body = (from: number, to: number) => lines.slice(from, to);
  const out: Record<string, string> = {};
  for (const label of labels) {
    const p = parseLabel(label);
    if (!p) continue;
    const qi = questions.findIndex((b) => b.key === p.num);
    if (qi < 0) continue;
    const qLines = body(questions[qi]!.start, questions[qi + 1]?.start ?? lines.length);
    let text: string[] = qLines;
    if (p.sub) {
      const parts = chain(
        qLines,
        (l) => {
          // The question's own first line ("1. (a) ...") may carry part (a).
          const stripped = l.replace(QUESTION_START, '');
          const m = PART_START.exec(stripped);
          return m ? (m[1] ?? m[2])!.toLowerCase() : null;
        },
        'a',
        nextLetter,
      );
      const pi = parts.findIndex((b) => b.key === p.sub);
      if (pi < 0) continue;
      const stem = qLines.slice(0, parts[0]!.start);
      // If part (a) starts on the question's own line, keep that line's question number out.
      const partLines = qLines.slice(parts[pi]!.start, parts[pi + 1]?.start ?? qLines.length);
      text = [...stem, ...partLines];
    }
    const joined = text.join('\n').trim();
    if (joined) out[label] = joined.length > maxChars ? `${joined.slice(0, maxChars - 1)}…` : joined;
  }
  return out;
}
