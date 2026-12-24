// Automatic categories: guesses which of a course's grading categories an assessment belongs to.
// Pure. Owner: Agent C. The student's own choices always win (see `summarizeCourse` in calc.ts).
//
// Real Crowdmark titles (fixtures/api): "W3", "Midterm", "Fall 2026 MATH 137 Quiz 4",
// "Fall 2026 CS 135 Midterm". Categories come from the student or a syllabus/outline:
// "Weekly Assessments", "Quizzes", "Midterm Exam", "Final Exam", "Written Assignments", ...
//
// Order of evidence:
// 1. The student's own choices in this course: once "W3" is put in a category, "W4" follows it.
//    Topics don't matter: "Checkpoint 2: Derivatives" follows "Checkpoint 1: Limits".
// 2. Words: the category's name in the title, or the same kind of work (quiz, lab, midterm, ...).
// 3. Short codes: "W3" fits the one category with a word starting with W ("Weekly", "Written").
// 4. Recognised coursework that isn't a test or exam goes to the only category that isn't one either.
// A numbered category ("Midterm 2") only takes titles with that number, and isn't learned from.
// A tie gives no guess: the assessment stays uncounted until the student picks.

import type { GradeCategory } from '../types';

type Kind =
  | 'assignment'
  | 'quiz'
  | 'midterm'
  | 'final'
  | 'exam'
  | 'test'
  | 'lab'
  | 'tutorial'
  | 'project'
  | 'participation'
  | 'presentation'
  | 'report'
  | 'reading'
  | 'bonus';

const KIND_WORDS: [RegExp, Kind][] = [
  [/\bassign(?:ment)?s?\b|\basgn\w*|\bhomeworks?\b|\bhw\b|\bproblem sets?\b|\bp-?sets?\b|\bexercises?\b|\bworksheets?\b/, 'assignment'],
  [/\bquiz(?:zes)?\b/, 'quiz'],
  [/\bmid-?terms?\b|\bprelims?\b/, 'midterm'],
  [/\bfinals?\b/, 'final'],
  [/\bexam(?:ination)?s?\b/, 'exam'],
  [/\btests?\b/, 'test'],
  [/\blabs?\b|\blaborator(?:y|ies)\b/, 'lab'],
  [/\btut(?:orial)?s?\b/, 'tutorial'],
  [/\bprojects?\b|\bmilestones?\b|\bproposals?\b/, 'project'],
  [/\bparticipation\b|\bi?-?clickers?\b|\battendance\b|\bengagement\b|\bpolls?\b/, 'participation'],
  [/\bpresentations?\b|\bposters?\b|\bdemos?\b/, 'presentation'],
  [/\breports?\b|\bessays?\b|\bpapers?\b|\bwrite-?ups?\b/, 'report'],
  [/\breadings?\b|\breflections?\b|\bjournals?\b/, 'reading'],
  [/\bbonus\b/, 'bonus'],
];

/** Short codes before a number: "A2", "HW3", "Q4", "L1", "MT2". */
const CODE_KINDS: Record<string, Kind> = {
  a: 'assignment',
  as: 'assignment',
  hw: 'assignment',
  ps: 'assignment',
  q: 'quiz',
  l: 'lab',
  mt: 'midterm',
};

const EXAM_LIKE = new Set<Kind>(['midterm', 'final', 'exam', 'test']);

/** Kinds close enough to count: a "Test 1" belongs in "Midterm", a "Final Examination" in "Exams". */
const RELATED: Partial<Record<Kind, Kind[]>> = {
  test: ['midterm', 'exam'],
  midterm: ['test', 'exam'],
  exam: ['midterm', 'test', 'final'],
  final: ['exam'],
};

/** Words in category names that don't identify anything. */
const GENERIC = new Set(['exam', 'exams', 'examination', 'assessment', 'assessments', 'component', 'components', 'work', 'marks', 'grade', 'and', 'the', 'of', 'in', 'class']);

/** The title without term and course code: "Fall 2026 MATH 137 Quiz 4" -> "quiz 4". */
export function titleCore(title: string): string {
  return title
    .replace(/\b(?:fall|winter|spring|summer|autumn)\s*'?\d{2,4}\b/gi, ' ')
    .replace(/\b[A-Z]{2,6}\s?\d{3}[A-Z]?\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/**
 * "checkpoint 2: derivatives" -> "checkpoint 2". The part after the number stays when it has a
 * number of its own or says what kind of work it is ("week 3: quiz", "cs61a: checkpoint 3").
 */
function withoutTopic(core: string): string {
  const m = /^(.*?[a-z].*?\d[a-z]?)\s*(?:[:(,|–—]|-\s)(.+)$/.exec(core);
  return m && !/\d/.test(m[2]!) && kindsOf(m[2]!).size === 0 ? m[1]! : core;
}

/**
 * What stays the same across a series: "W3" -> "w", "Quiz 10" -> "quiz", "Midterm" -> "midterm",
 * "Checkpoint 2: Derivatives" -> "checkpoint".
 */
export function seriesKey(title: string): string {
  return withoutTopic(titleCore(title))
    .replace(/\d+[a-z]?\b/g, ' ')
    .replace(/[^a-z]+/g, ' ')
    .trim();
}

function kindsOf(text: string): Set<Kind> {
  const t = text.toLowerCase();
  const out = new Set<Kind>();
  for (const [re, kind] of KIND_WORDS) if (re.test(t)) out.add(kind);
  return out;
}

/** "W3" -> "w", "HW 2" -> "hw", "Q-4" -> "q"; null when the title isn't a short code. */
function codeOf(core: string): string | null {
  const m = /^([a-z]{1,3})\s*[-#.]?\s*\d{1,2}[a-z]?$/.exec(core);
  return m ? m[1]! : null;
}

/** Coursework names that say nothing about the kind of work: "W3", "WW3", "Week 3", "Coursework 1". */
const PLAIN_COURSEWORK = /^(?:ww?|cw)\s*[-#.]?\s*\d|\bweek(?:ly)?\b|\bcourse ?work\b/;

/** The number of a category that is one of a series ("Midterm 2" -> 2), or null. */
function categoryNumber(name: string): number | null {
  const m = /^\D*[a-z]\s*#?\s*(\d{1,2})(?:\s+(?:exam|examination|test))?$/i.exec(name.trim());
  return m ? Number(m[1]) : null;
}

const stem = (w: string) => w.replace(/zes$/, '').replace(/(?<![su])s$/, '');
const words = (s: string) => s.toLowerCase().split(/[^a-z]+/).filter(Boolean);

function score(core: string, titleKinds: Set<Kind>, code: string | null, category: GradeCategory): number {
  const name = category.name.toLowerCase();
  const catKinds = kindsOf(name);
  const titleWords = new Set(words(core).map(stem));
  const significant = words(name).filter((w) => !GENERIC.has(w)).map(stem);
  // "Final Exam" doesn't take "Midterm Exam", and the other way round.
  if ((titleKinds.has('final') && catKinds.has('midterm')) || (titleKinds.has('midterm') && catKinds.has('final'))) return 0;
  let s = 0;
  if (significant.length > 0 && significant.every((w) => titleWords.has(w))) s = Math.max(s, 6);
  if ([...titleKinds].some((k) => catKinds.has(k))) s = Math.max(s, 5);
  // A "Test 2" is closer to "Midterm" than to "Final Exam": the final only takes finals and plain exams.
  const finalOnly = catKinds.has('final') && !titleKinds.has('final') && !titleKinds.has('exam');
  if (!finalOnly && [...titleKinds].some((k) => (RELATED[k] ?? []).some((r) => catKinds.has(r)))) s = Math.max(s, 3);
  if (code) {
    const codeKind = CODE_KINDS[code];
    if (codeKind && catKinds.has(codeKind)) s = Math.max(s, 5);
    // "W3" -> "Weekly Assessments" / "Written Assignments", not "Final Exam".
    const examLike = [...catKinds].some((k) => EXAM_LIKE.has(k));
    if (!examLike && code.length === 1 && words(name).some((w) => w.startsWith(code))) s = Math.max(s, 4);
  }
  return s;
}

export interface CategoryExample {
  title: string;
  category: string;
}

/**
 * The category an assessment most likely belongs to, or null when nothing fits clearly.
 * `examples` are the student's own choices for other assessments of the same course.
 */
export function autoCategory(title: string, categories: GradeCategory[], examples: CategoryExample[] = []): string | null {
  const named = categories.filter((c) => c.name.trim() !== '');
  if (named.length === 0) return null;
  const core = titleCore(title);
  const numbers = new Set((core.match(/\d+/g) ?? []).map(Number));
  const possible = named.filter((c) => {
    const n = categoryNumber(c.name);
    return n === null || numbers.size === 0 || numbers.has(n);
  });
  if (possible.length === 0) return null;

  // 1. Same series as something the student already sorted.
  const key = seriesKey(title);
  if (key) {
    const teaches = new Set(named.filter((c) => categoryNumber(c.name) === null).map((c) => c.name));
    const picked = new Set(examples.filter((e) => teaches.has(e.category) && seriesKey(e.title) === key).map((e) => e.category));
    if (picked.size === 1) return [...picked][0]!;
  }

  // 2-3. Words and codes.
  const titleKinds = kindsOf(core);
  const code = codeOf(core);
  if (code && CODE_KINDS[code]) titleKinds.add(CODE_KINDS[code]!);
  const scored = possible
    .map((c) => ({ name: c.name, s: score(core, titleKinds, code, c) }))
    .sort((a, b) => b.s - a.s);
  const best = scored[0]!;
  if (best.s > 0) return scored[1] && scored[1].s === best.s ? null : best.name;

  // 4. Recognised coursework that isn't a test: the only category that isn't a test or exam, unless both say
  //    what they are and differ ("Quiz 3" doesn't go to "Assignments"; it does go to "Weekly Assessments").
  if (titleKinds.size === 0 && !PLAIN_COURSEWORK.test(core)) return null;
  if ([...titleKinds].some((k) => EXAM_LIKE.has(k))) return null;
  const coursework = possible.filter((c) => ![...kindsOf(c.name)].some((k) => EXAM_LIKE.has(k)));
  if (coursework.length !== 1) return null;
  const only = coursework[0]!;
  return titleKinds.size > 0 && kindsOf(only.name).size > 0 ? null : only.name;
}
