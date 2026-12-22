// Reads a course's grading scheme from syllabus text: category names, weights and "drop lowest"
// rules. Pure text rules, on the student's computer; the result is always shown for review
// before it is saved (src/syllabus/).

import type { GradeCategory } from '../types';

export interface SyllabusScheme {
  categories: GradeCategory[];
  total: number;
  /** The syllabus line each category came from, for the review screen. */
  sources: string[];
}

export interface SyllabusResult {
  /** The scheme to prefill: the first one that adds up to 100%, else the closest. */
  best: SyllabusScheme | null;
  /** Every scheme found, in syllabus order (a syllabus can list "Scheme A / Scheme B"). */
  schemes: SyllabusScheme[];
  warnings: string[];
}

const NUMBER_WORDS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, single: 1, a: 1, an: 1,
};
const n = (w: string | undefined): number | null => {
  if (!w) return null;
  const k = w.toLowerCase();
  if (/^\d+$/.test(k)) return Number(k);
  return NUMBER_WORDS[k] ?? null;
};
const NUM = String.raw`(\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)`;

/** Words that make a line a graded component. */
export const COMPONENT =
  /\b(assignments?|homeworks?|hw|quiz(?:zes)?|midterms?|mid-terms?|tests?|exams?|examination|finals?|labs?|laboratory|tutorials?|participation|projects?|clickers?|iclickers?|problem sets?|psets?|presentations?|reports?|essays?|attendance|readings?|discussions?|papers?|portfolio|written|weekly|online|lecture|seminars?|journals?|reflections?|case stud(?:y|ies)|in-class|activities|activity|exercises?|worksheets?|modules?|checkpoints?|milestones?|proposal|poster|demo|bonus|engagement|mobius|crowdmark|learn|piazza|polls?)\b/i;

/** Lines about penalties, passing rules, cut-offs and the like: never a weight. */
const NOT_A_WEIGHT =
  /\b(late|penalt|deduct|per day|per hour|pass(?:ing)?\b|minimum|at least|must (?:achieve|obtain|get|score|earn)|grade of|cut-?off|curve|round|accommodat|extension|plagiar|weighted average of the (?:midterm|final) (?:and|exam) must|in order to|fail|or (?:more|higher|better|above)|average|above|below)/i;

const LETTER_GRADE = /^\s*(?:[A-DF][+-]?|[A-DF]\s*[+-])\s*[:\s]+\d/;
const RANGE = /\d\s*(?:-|–|to)\s*\d+(?:\.\d+)?\s*%/;
const PERCENT = /(\d{1,3}(?:\.\d+)?)\s*%/g;

/** Component words in a text, singular and lower case: "Quizzes and assignments" -> {quiz, assignment}. */
export function componentWords(text: string): Set<string> {
  const out = new Set<string>();
  // "your final grade/mark" is the course grade, not the final exam.
  text = text.replace(/\bfinal\s+(?:course\s+)?(?:grade|mark|average)s?\b/gi, ' ');
  for (const m of text.matchAll(new RegExp(COMPONENT.source, 'gi'))) {
    out.add(m[1]!.toLowerCase().replace(/zes$/, '').replace(/(?<!s)s$/, '').replace(/^mid-term/, 'midterm'));
  }
  return out;
}

/** "Assignments (best 8 of 10)" -> "Assignments". */
export function cleanName(raw: string): string {
  return raw
    .replace(/\([^)]*\)|\[[^\]]*\]/g, ' ')
    .replace(/^[\s•●▪◦\-–*·>]+/, '')
    .replace(/^\(?\d{1,2}[.)]\s+/, '')
    .replace(/[\s.:;,=_–-]+$/, '')
    .replace(/\s*[:=]\s*$/, '')
    .replace(/\s{2,}/g, ' ')
    .trim()
    .slice(0, 60);
}

/** How many of the lowest marks don't count, read from the text near a component. */
export function readDropLowest(text: string): number {
  const t = text.toLowerCase();
  let m = new RegExp(String.raw`best\s+${NUM}\s+(?:out\s+)?of\s+(?:the\s+)?${NUM}`).exec(t);
  if (m) {
    const best = n(m[1]);
    const of = n(m[2]);
    if (best !== null && of !== null && of > best) return of - best;
  }
  m = new RegExp(String.raw`(?:drop(?:s|ped|ping)?|discard(?:s|ed)?|ignore[sd]?|not count(?:ed)?|excluded?)\s+(?:the\s+|your\s+)?(?:${NUM}\s+)?lowest(?:\s+${NUM})?`).exec(t);
  if (m) return n(m[1]) ?? n(m[2]) ?? 1;
  m = new RegExp(String.raw`(?:the\s+)?lowest\s+(?:${NUM}\s+)?(?:[a-z-]+\s+){0,3}?(?:marks?\s+|scores?\s+|grades?\s+)?(?:will\s+be|is|are|gets?|get)\s+(?:dropped|discarded|ignored|excluded|not counted)`).exec(t);
  if (m) return n(m[1]) ?? 1;
  // "except for your lowest score, which will be dropped"
  m = new RegExp(String.raw`lowest\s+(?:${NUM}\s+)?[^.;]{0,50}?\b(?:will\s+be|is|are|gets?)\s+(?:dropped|discarded|ignored|excluded|not counted)`).exec(t);
  if (m) return n(m[1]) ?? 1;
  return 0;
}

interface Hit {
  name: string;
  weight: number;
  drop: number;
  line: string;
}

/** One weighted component from one line, or null. */
export function readLine(line: string, next = ''): Hit | null {
  const text = line.replace(/\s+/g, ' ').trim();
  if (text.length < 3 || text.length > 200) return null;
  if (NOT_A_WEIGHT.test(text) || LETTER_GRADE.test(text) || RANGE.test(text)) return null;
  const percents = [...text.matchAll(PERCENT)];
  if (percents.length === 0) return null;
  // "10 quizzes, 2% each, 20% total": the weight is the percent that isn't "each"/"per".
  const total = percents.filter((p) => !/^\s*(?:each|per|apiece|a piece)/i.test(text.slice(p.index! + p[0].length)));
  const chosen = total.length > 0 ? total[total.length - 1]! : null;
  if (!chosen) return null;
  const weight = Number(chosen[1]);
  if (!Number.isFinite(weight) || weight <= 0 || weight > 100) return null;

  // The name is read with bracketed notes removed: "Quizzes (10 × 2% each) 20%".
  const bare = text.replace(/\([^)]*\)|\[[^\]]*\]/g, ' ');
  const bareHits = [...bare.matchAll(PERCENT)];
  if (bareHits.length === 0) return null;
  const before = cleanName(bare.slice(0, bareHits[0]!.index!));
  const last = bareHits[bareHits.length - 1]!;
  const after = cleanName(bare.slice(last.index! + last[0].length).replace(/^\s*(?:of the (?:final )?(?:course )?grade|towards?|for|-|–|:)\s*/i, ''));
  const name = before.length >= 2 ? before : after;
  if (name.length < 2 || !COMPONENT.test(name) || /^\d/.test(name)) return null;
  if (name.split(' ').length > 8) return null; // a sentence, not a row of a grading table
  return { name, weight, drop: readDropLowest(`${text} ${next}`), line: text };
}

const sum = (cs: GradeCategory[]) => Math.round(cs.reduce((s, c) => s + c.weightPercent, 0) * 1000) / 1000;
const key = (name: string) => name.toLowerCase().replace(/s\b/g, '').replace(/[^a-z0-9]/g, '');

export function parseSyllabus(text: string): SyllabusResult {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const schemes: SyllabusScheme[] = [];
  let cur: SyllabusScheme = { categories: [], total: 0, sources: [] };
  const close = () => {
    if (cur.categories.length > 0) schemes.push({ ...cur, total: sum(cur.categories) });
    cur = { categories: [], total: 0, sources: [] };
  };

  lines.forEach((line, i) => {
    const hit = readLine(line, lines[i + 1] ?? '');
    if (!hit) return;
    // A name seen again starts the syllabus's next scheme ("Option 2: ...").
    if (cur.categories.some((c) => key(c.name) === key(hit.name))) close();
    cur.categories.push({ name: hit.name, weightPercent: hit.weight, dropLowest: hit.drop });
    cur.sources.push(hit.line);
  });
  close();

  const warnings: string[] = [];
  const full = schemes.filter((s) => Math.abs(s.total - 100) < 0.5);
  const best =
    full[0] ?? [...schemes].sort((a, b) => Math.abs(a.total - 100) - Math.abs(b.total - 100))[0] ?? null;
  if (!best) warnings.push("Couldn't find a grading scheme in this file. Fill in the weights yourself.");
  else {
    if (Math.abs(best.total - 100) >= 0.5) warnings.push(`The weights found add up to ${best.total}%, not 100%. Check them.`);
    if (schemes.length > 1)
      warnings.push(`This syllabus lists ${schemes.length} grading schemes. The ${full[0] === best ? 'first that adds up to 100%' : 'closest to 100%'} is filled in; pick another below if you want.`);
  }
  return { best, schemes, warnings };
}
