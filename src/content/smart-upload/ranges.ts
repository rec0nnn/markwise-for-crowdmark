// Page-range parsing and validation for Smart Upload. Pure: no DOM, no pdf.js. Pages are 1-based.
//
// Spec format, as the student types it:  "Q1: 1-2, Q2: 3, Q3: 4-6"
//   - entries are "<label>: <ranges>"; a range is "n" or "a-b" (also "a–b"), separated by commas
//   - entries may be separated by commas, semicolons or new lines
//   - a label with nothing after the colon is an empty question ("Q4:")

export interface RangeEntry {
  /** The label as typed, e.g. "Q1(a)". */
  label: string;
  /** Pages in the order typed, without duplicates. */
  pages: number[];
  /** Range text as typed (after the colon), trimmed. */
  text: string;
  /** Parts of the range text that aren't a page or range. */
  bad: string[];
}

export interface ParsedSpec {
  entries: RangeEntry[];
  /** Text before the first "label:" that isn't whitespace or separators (a typo, usually). */
  stray: string;
}

/** Parses "1-2, 5, 7–9" into pages. Reversed ranges ("4-2") count as 2,3,4. */
export function parseRange(text: string): { pages: number[]; bad: string[] } {
  const pages: number[] = [];
  const seen = new Set<number>();
  const bad: string[] = [];
  const add = (n: number) => {
    if (!seen.has(n)) {
      seen.add(n);
      pages.push(n);
    }
  };
  for (const raw of text.replace(/\s*[-–—]\s*/g, '-').split(/[,\s]+/)) {
    const part = raw.trim();
    if (!part) continue;
    const single = /^(\d+)$/.exec(part);
    const range = /^(\d+)-(\d+)$/.exec(part);
    if (single) {
      add(Number(single[1]));
    } else if (range) {
      const a = Number(range[1]);
      const b = Number(range[2]);
      const [lo, hi] = a <= b ? [a, b] : [b, a];
      if (hi - lo > 10_000) {
        bad.push(part);
        continue;
      }
      for (let n = lo; n <= hi; n++) add(n);
    } else {
      bad.push(part);
    }
  }
  return { pages, bad };
}

/** Pages as compact text: [1,2,3,5] -> "1-3, 5". Keeps the given order of runs. */
export function formatRange(pages: readonly number[]): string {
  const out: string[] = [];
  let i = 0;
  while (i < pages.length) {
    let j = i;
    while (j + 1 < pages.length && pages[j + 1] === pages[j]! + 1) j++;
    out.push(j > i ? `${pages[i]}-${pages[j]}` : `${pages[i]}`);
    i = j + 1;
  }
  return out.join(', ');
}

// A label is anything up to a colon that doesn't contain separators or digits-only ranges.
// "Q1:", "Q1(a):", "Question 2:", "2b:" are labels; "1-2" is not (no colon follows).
const LABEL_AT = /(^|[,;\n])\s*([^,;:\n]*?[^,;:\n\s])\s*:/g;

/** Parses the whole spec. Never throws. */
export function parseSpec(spec: string): ParsedSpec {
  const marks: { label: string; start: number; end: number }[] = [];
  for (const m of spec.matchAll(LABEL_AT)) {
    const start = m.index! + m[1]!.length;
    marks.push({ label: m[2]!.trim(), start, end: m.index! + m[0].length });
  }
  const stray = (marks.length ? spec.slice(0, marks[0]!.start) : spec).replace(/[\s,;]+/g, ' ').trim();
  const entries = marks.map((mk, i) => {
    const next = marks[i + 1]?.start ?? spec.length;
    const text = spec
      .slice(mk.end, next)
      .replace(/^[\s,;]+|[\s,;]+$/g, '')
      .trim();
    const { pages, bad } = parseRange(text);
    return { label: mk.label, pages, text, bad };
  });
  return { entries, stray };
}

export function formatSpec(entries: readonly { label: string; pages: readonly number[] }[]): string {
  return entries.map((e) => `${e.label}: ${formatRange(e.pages)}`.trimEnd()).join(', ');
}

/** The pre-filled guess: one page per question, in order. Extra questions start empty. */
export function defaultSpec(labels: readonly string[], pageCount: number): string {
  return formatSpec(labels.map((label, i) => ({ label, pages: i < pageCount ? [i + 1] : [] })));
}

/** Label comparison that ignores case, spaces and a leading "Q"/"Question": "q 1(A)" == "Q1(a)". */
export function labelKey(label: string): string {
  return label
    .toLowerCase()
    .replace(/\s+/g, '')
    .replace(/^(question|q)(?=\d)/, '');
}

export type Problem =
  | { kind: 'syntax'; label?: string; text: string }
  | { kind: 'empty'; label: string }
  | { kind: 'out-of-range'; label: string; pages: number[]; pageCount: number }
  | { kind: 'overlap'; page: number; labels: string[] }
  | { kind: 'duplicate-label'; label: string }
  | { kind: 'unknown-label'; label: string }
  | { kind: 'missing-question'; label: string }
  | { kind: 'unused'; pages: number[] };

export interface Validation {
  /** Block splitting. */
  errors: Problem[];
  /** Shown, but splitting may go ahead. */
  warnings: Problem[];
}

/**
 * Checks a parsed spec against the PDF's page count and (optionally) the question labels found
 * on the page. Errors: bad syntax, empty question, page out of range, the same page in two
 * questions, the same question twice, a question on the page with no entry. Warnings: pages
 * used by no question, a label that matches no question on the page (it will be downloaded).
 */
export function validate(parsed: ParsedSpec, pageCount: number, questionLabels?: readonly string[]): Validation {
  const errors: Problem[] = [];
  const warnings: Problem[] = [];
  if (parsed.stray) errors.push({ kind: 'syntax', text: parsed.stray });

  const owners = new Map<number, string[]>();
  const seenLabels = new Map<string, string>();
  for (const e of parsed.entries) {
    for (const b of e.bad) errors.push({ kind: 'syntax', label: e.label, text: b });
    const key = labelKey(e.label);
    if (seenLabels.has(key)) errors.push({ kind: 'duplicate-label', label: e.label });
    else seenLabels.set(key, e.label);
    if (e.pages.length === 0 && e.bad.length === 0) errors.push({ kind: 'empty', label: e.label });
    const outside = e.pages.filter((p) => p < 1 || p > pageCount);
    if (outside.length) errors.push({ kind: 'out-of-range', label: e.label, pages: outside, pageCount });
    for (const p of e.pages) {
      if (p < 1 || p > pageCount) continue;
      const list = owners.get(p) ?? [];
      list.push(e.label);
      owners.set(p, list);
    }
  }
  for (const [page, labels] of [...owners].sort((a, b) => a[0] - b[0])) {
    if (labels.length > 1) errors.push({ kind: 'overlap', page, labels });
  }

  if (questionLabels && questionLabels.length > 0) {
    const onPage = new Set(questionLabels.map(labelKey));
    for (const q of questionLabels) {
      if (!seenLabels.has(labelKey(q))) errors.push({ kind: 'missing-question', label: q });
    }
    for (const e of parsed.entries) {
      if (!onPage.has(labelKey(e.label))) warnings.push({ kind: 'unknown-label', label: e.label });
    }
  }

  const unused: number[] = [];
  for (let p = 1; p <= pageCount; p++) if (!owners.has(p)) unused.push(p);
  if (unused.length) warnings.push({ kind: 'unused', pages: unused });

  return { errors, warnings };
}

export function describeProblem(p: Problem): string {
  switch (p.kind) {
    case 'syntax':
      return p.label ? `${p.label}: "${p.text}" isn't a page or range (use e.g. 1-2, 5).` : `"${p.text}" has no question label (use e.g. Q1: 1-2).`;
    case 'empty':
      return `${p.label} has no pages.`;
    case 'out-of-range':
      return `${p.label}: page ${formatRange(p.pages)} doesn't exist (the PDF has ${p.pageCount} page${p.pageCount === 1 ? '' : 's'}).`;
    case 'overlap':
      return `Page ${p.page} is in ${p.labels.join(' and ')}.`;
    case 'duplicate-label':
      return `${p.label} is listed twice.`;
    case 'unknown-label':
      return `${p.label} isn't a question on this page. Its file will be downloaded instead.`;
    case 'missing-question':
      return `${p.label} has no pages. Add it, e.g. "${p.label}: 3".`;
    case 'unused':
      return `Page${p.pages.length === 1 ? '' : 's'} ${formatRange(p.pages)} ${p.pages.length === 1 ? 'is' : 'are'} not in any question.`;
  }
}

/** A safe file name for a question's part: "Q1(a)" -> "Q1(a).pdf". */
export function partFileName(label: string): string {
  const base = label.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '_').replace(/\s+/g, ' ').trim().slice(0, 80);
  return `${base || 'question'}.pdf`;
}
