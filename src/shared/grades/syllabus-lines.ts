// Finds every "component and its weight" candidate in syllabus text. It is deliberately generous:
// syllabus.ts keeps only the group of candidates that adds up to 100%. Pure text rules.

import { NUM, toNumber } from './syllabus-drops';

/** Words that make a line a graded component. */
export const COMPONENT =
  /\b(assignments?|home\s?works?|hw|quiz(?:zes)?|midterms?|mid-terms?|prelims?|tests?|exams?|examinations?|finals?|labs?|laborator(?:y|ies)|tutorials?|recitations?|workshops?|participation|projects?|clickers?|iclickers?|problem sets?|psets?|presentations?|reports?|essays?|attendance|readings?|discussions?|papers?|portfolio|written|weekly|online|lecture|seminars?|journals?|reflections?|case stud(?:y|ies)|in-class|activities|activity|exercises?|worksheets?|modules?|checkpoints?|milestones?|proposal|poster|demo|bonus|engagement|mobius|crowdmark|learn|piazza|polls?|course\s?work|term work|programming|webwork|webassign|surveys?|packets?|question sets?|assessments?|components?\s*#?\s*\d)\b/i;

/** Words about penalties, passing rules, cut-offs and the like: the percent next to them isn't a weight. */
const NOT_A_WEIGHT =
  /\b(late|penalt\w*|deduct\w*|lose[sn]?|per (?:day|hour|week)|(?<!double[- ])pass(?:ing)?\b|minimum|maximum|at (?:least|most)|less than|more than|fewer than|must (?:achieve|obtain|get|score|earn)|cut-?offs?|curved?|round(?:ed|ing)?|accommodat\w*|extensions?|plagiar\w*|in order to|fail\w*|or (?:more|higher|better|above|less)|averages?|above|below|correct\w*|complet(?:e|ed|ing)|answer\w*|extra|earn(?:ed)? back|missed|increase\w*|reduc\w*|transfer\w*|re-?weight\w*|shift\w*|students (?:who|must|attend)|of the (?:questions|points|class|students|material)|discount|combined)\b/i;

/** "a course mark of 50%" */
const GRADE_OF = /\b(?:grade|mark|score|average)s?\s+of\s*$/i;

const LETTER_GRADE = /(?:^|\s)(?:[A-DF][+-]|[A-DF](?!\d))\s*[:=]?\s*\(?\s*(?:≥|>=?|<)?\s*\d/;
const PERCENT = /(\d{1,3}(?:\.\d+)?|\.\d+)\s*%/g;
const TOTAL = /^(?:(?:course|final|overall|grand|your|the)\s+)*(?:total|sum|grade|mark)s?\b/i;
/** Not a component: "of their final grade", "To be scheduled", "Due Oct 4". */
const FILLER = /^(?:to be|tb[ad]|due|see)\b/i;
const NOT_A_NAME = /^(?:of|if|than|and|or|to|tb[ad]|due|see)\b|\b(?:final|course|overall)\s+(?:grade|mark)s?\b/i;
const SUBTOTAL = /^(?:(?:term|course|class)\s*(?:mark|work|grade)s?|examinations?|exams?|tests?|the)\b/i;
export const BONUS = /\bbonus\b|\bextra credit\b/i;

const MONTH = String.raw`(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)`;
const DATE = new RegExp(String.raw`[\s,(–-]+(?:(?:on\s+)?(?:mon|tues?|wed(?:nes)?|thur?s?|fri|sat(?:ur)?|sun)(?:day)?s?\b[\s,.]*(?:${MONTH}|\d|$)|${MONTH}\.?\s*\d|\d{4}-\d\d|\d{1,2}\s+${MONTH}\b(?!\.?\s*\d)|week\s+\d|tb[ad]\b|see\s|ongoing\b|on or before).*$`, 'i');

export type Form = 'row' | 'heading' | 'list' | 'sentence';

export interface Entry {
  name: string;
  /** One weight per grading scheme (columns); null when only `each` is known. */
  weights: (number | null)[];
  /** Weight of one item, from "2% each". */
  each: number | null;
  /** How many items, from "10 Assignments" or "Six quizzes". */
  count: number | null;
  /** Names in the other schemes' columns, when they differ from `name`. */
  names?: string[];
  /** The line is a table row: it has column gaps. */
  tabular: boolean;
  /** The name has a word used for graded work. */
  known: boolean;
  form: Form;
  /** Index into the lines passed to readEntries. */
  line: number;
  text: string;
  /** Introduces the entries it is made of ("40% term mark, which consists of:"). */
  opensGroup: boolean;
}

/** "Assignments (best 8 of 10)" -> "Assignments". */
export function cleanName(raw: string): string {
  return raw
    .replace(/\([^)]*\)|\[[^\]]*\]/g, ' ')
    .replace(/[([][^)\]]*$/, ' ')
    .replace(/\b(of)\s+(?:your|the)\s+/i, '$1 ')
    .replace(/^[\s•●▪◦○\-–—*·>|\\=:.,;)]+/, '')
    .replace(/^\(?(?:\d{1,2}(?:\.\d{1,2})*[.)]?|[a-z][.)])\s+(?=[a-z])(?!(?:x|×)\s)/i, (m) => (/[.)]/.test(m) ? '' : m))
    .replace(/[\s.:;,=_–—|\\*-]+$/, '')
    .replace(/\s{2,}/g, ' ')
    .trim()
    .slice(0, 60);
}

const LEADING = new RegExp(
  String.raw`^(?:(?:there\s+(?:will\s+be|are|is)|and|or|your|the|an?|all|for|on|our|each|plus|in-person)\s+|(?:${NUM.slice(1, -1)}|\d+(?:\.\d+)?)[\s-]+(?:hours?|minutes?|mins?)\s+|${NUM}\s+(?!\w*\s*%)(?=[a-z]))`,
  'i',
);

/** The component's name without counts, dates, notes or the rest of the sentence. */
export function componentName(raw: string): { name: string; count: number | null } {
  let s = cleanName(raw.replace(/[“”"]/g, ''));
  let count: number | null = null;
  const label = /^(?:grading|evaluation|marking|marks?|assessment|grade)(?:\s+(?:scheme|breakdown|summary))?\s*[:.]?\s+(.+)$/i.exec(s);
  if (label && COMPONENT.test(label[1]!)) s = label[1]!;
  for (let i = 0; i < 5; i++) {
    const m = LEADING.exec(s);
    if (!m) break;
    if (m[1]) count = toNumber(m[1]);
    s = s.slice(m[0].length);
  }
  // Notes after the name: "Term Test, taken in Week 8", "Quizzes: weekly online quizzes".
  const parts = s.split(/\s*[:;,]\s+|\s+[:;,]\s*|\s+[–—-]\s+|\.\s+/).filter(Boolean);
  const oneName = /^[^:;]+,\s+(?:and|&)\s/.test(s) && wordCount(s) <= 6 && COMPONENT.test(s.split(' ').pop()!); // "Reading, Writing, and Research Assignment"
  if (parts.length > 1 && !oneName) s = COMPONENT.test(parts[0]!) || !COMPONENT.test(s) ? parts[0]! : parts.find((p) => COMPONENT.test(p))!;
  const cut = (re: RegExp) => {
    const m = re.exec(s);
    if (m && m.index > 1 && COMPONENT.test(s.slice(0, m.index))) s = s.slice(0, m.index);
  };
  cut(/\s+(?:is|are|will|was|accounts?|counts?|contributes?|makes?|worth|total(?:l?ing|s)?|carr(?:y|ies)|constitutes?|comprises?|each|that|which)\b/i);
  cut(/\s+(?:in|at|on|via|from|during|throughout|using|with|by|due|held|taken|submitted|hosted)\s/i);
  cut(/\s+(?:best|top|highest)\s/i);
  cut(/\s+(?:in-person|online|tba|tbd)$/i);
  s = ` ${s}`.replace(DATE, '').trim();
  s = cleanName(s);
  return { name: s && s[0]!.toUpperCase() + s.slice(1), count };
}

interface Percent {
  value: number;
  start: number;
  end: number;
  each: boolean;
  inBrackets: boolean;
}

/** Every percent in the text that could be a weight, "18% x 2" already multiplied. */
function percentsIn(text: string): Percent[] {
  const out: Percent[] = [];
  for (const m of text.matchAll(PERCENT)) {
    const start = m.index!;
    let end = start + m[0].length;
    const before = text.slice(0, start);
    const after = text.slice(end);
    if (/\d\s*(?:-|–|to)\s*$/.test(before) || /^\s*(?:-|–|to)\s*\d+(?:\.\d+)?\s*%/.test(after) || /[<>≤≥]\s*$/.test(before)) continue; // a range
    let value = Number(m[1]);
    const times = /^\s*(?:x|×|\*)\s*(\d{1,2})\b/i.exec(after);
    if (times) {
      value *= Number(times[1]);
      end += times[0].length;
    }
    if (!Number.isFinite(value) || value > 100) continue;
    const each =
      !times &&
      (/^\s*(?:of\s+[\w\s]{0,30}|for\s+)?\s*(?:each|apiece|a piece|per\s+(?:item|assignment|homework|quiz|test|exam|midterm|lab|tutorial|report|project|presentation|exercise|module|chapter|activity))\b/i.test(after) ||
        /\beach\b[^.;,)%\t]{0,30}$/i.test(before.slice(-40)) ||
        /\d\s*(?:x|×|\*)\s*$/i.test(before));
    const open = before.lastIndexOf('(');
    out.push({ value, start, end, each, inBrackets: open > before.lastIndexOf(')') });
  }
  return out;
}

const letters = (s: string) => (s.match(/[a-z]/gi) ?? []).length;
const wordCount = (s: string) => s.split(/\s+/).filter(Boolean).length;

/** Reads like prose, not like a name in a table. */
const SENTENCE = /\b(?:is|are|will|was|were|you|your|we|they|if|when|must|should|may|can|this|that|have|has)\b/i;

/** Drops "of the final grade", "towards", "for" before a name that follows its percent. */
const afterPercent = (s: string) =>
  s.replace(/^[\s:=–—-]*(?:(?:of|towards?)\s+(?:the\s+|your\s+)?(?:(?:final|total|overall|course)\s+)*(?:grade|mark)s?\b[\s.,:]*)?(?:for\s+|towards?\s+)?/i, '');

function make(raw: string, form: Form, line: number, text: string, weights: (number | null)[], each: number | null): Entry | null {
  const { count, ...full } = componentName(raw);
  let { name } = full;
  // "Faculty wide expo at the end of the winter semester"
  if (text.includes('\t') && form === 'row' && !COMPONENT.test(name)) name = name.replace(/^(\S+\s+\S.*?)\s+(?:at|in|on|during|by|for)\s.*$/i, '$1');
  if (letters(name) < 2 || TOTAL.test(name) || NOT_A_NAME.test(name)) return null;
  const known = COMPONENT.test(name);
  if (wordCount(name) > (known ? 8 : 6)) return null;
  if (!known && (form === 'sentence' || SENTENCE.test(raw) || /^[a-z]/.test(cleanName(raw)))) return null;
  if (known && form !== 'sentence' && SENTENCE.test(name)) return null;
  return { name, weights, each, count, known, form, tabular: text.includes('\t'), line, text: text.replace(/\s+/g, ' ').trim(), opensGroup: false };
}

/** Several components in one run of text: "Tests: 35%. Labs: 40%." or "10% Quizzes, 20% Midterm". */
function readList(text: string, line: number): Entry[] {
  const ps = percentsIn(text);
  const main = ps.filter((p) => !p.each || !ps.some((q) => q !== p && !q.each && q.start > p.start && q.start - p.end < 12));
  if (main.length < 2) return [];
  const between = (i: number) => text.slice(i === 0 ? 0 : main[i - 1]!.end, main[i]?.start ?? text.length);
  const head = between(0).trim();
  // A stray word can come before the first weight or after the last one; the component words tell.
  const tail = text.slice(main[main.length - 1]!.end);
  const percentFirst =
    letters(head) < 2 || (!COMPONENT.test(head) && (/(?::|\b(?:on|of|by|follows))$/i.test(head) || COMPONENT.test(tail.split(/[.;]/)[0]!)));
  const out: Entry[] = [];
  main.forEach((p, i) => {
    let raw: string;
    if (percentFirst) raw = afterPercent(text.slice(p.end, main[i + 1]?.start ?? text.length)).trim().split(/[,;\t]|\.\s/)[0]!;
    else {
      raw = between(i).replace(/^[^(]*\)/, '').replace(/^\s*(?:each)?[\s).,;]*(?:and\s+)?/i, '').replace(/[\s(:–-]+$/, '');
      if (i === 0) raw = raw.replace(/^.*(?::|\b(?:based\s+on|consists?\s+of|combination\s+of|as\s+follows|formula|breakdown)\b)\s*/i, '');
    }
    if (NOT_A_WEIGHT.test(raw)) return;
    const e = make(raw, 'list', line, text, [p.each ? null : p.value], p.each ? p.value : null);
    if (e && wordCount(e.name) <= 6) out.push(e);
  });
  return out.length === main.length && out.filter((e) => e.known).length * 2 >= out.length ? out : [];
}

const LABEL = /^(?:grading|evaluation|marking|marks|assessment|grades?)(?:\s+(?:scheme|breakdown|summary))?:?$/i;
const BLANK_CELL = /^\s*(?:n\/?a|-|–|—)?\s*$/i;

/** One component on one line, in any column order, with one weight per scheme. */
function readRow(line: string, index: number): Entry | null {
  const text = line.replace(/\t/g, ' ');
  if (LETTER_GRADE.test(` ${text}`) && !COMPONENT.test(text)) return null;
  const ps = percentsIn(line);
  const totals = ps.filter((p) => !p.each);
  const outside = totals.filter((p) => !p.inBrackets);
  const used = outside.length ? outside : totals;
  const eachOnly = used.length === 0 && ps.length > 0;
  const first = used[0] ?? ps[0];
  if (!first) return null;

  const before = line.slice(0, first.start);
  const last = used[used.length - 1] ?? first;
  const after = line.slice(last.end);
  // Text between two weights: another scheme's column only when nothing else is written there.
  let columns: Percent[] = [first];
  let blank: (number | null)[] = [];
  if (!eachOnly && used.length > 1) {
    const gaps = used.slice(1).map((p, i) => line.slice(used[i]!.end, p.start).replace(/\([^)]*\)/g, ' '));
    const names = [before, ...gaps].map((g) => componentName(g).name.toLowerCase());
    if (gaps.every((g) => BLANK_CELL.test(g)) || names.every((n) => n && n === names[0])) columns = used;
    else if (/(?:total|=)\s*$/i.test(gaps[gaps.length - 1]!) || /^\s*(?:in\s+)?total\b/i.test(after)) columns = [last];
  }
  if (columns.length === 1 && /^\s*(?:n\/a)\b/i.test(line.slice(columns[0]!.end))) blank = [0];
  if (/\bn\/a\s*$/i.test(before)) blank = [];

  const cells = before.split('\t').map((c) => c.trim());
  const nameCells = cells.filter((c) => letters(c.replace(/\([^)]*\)/g, '')) >= 2);
  let raw = nameCells[0] ?? '';
  // A label in the margin: "Grading | Tutorial Work | 15%".
  if (nameCells[1] && (/:$/.test(raw) || LABEL.test(raw)) && !COMPONENT.test(raw.replace(LABEL, ''))) raw = nameCells[1];
  if (letters(cleanName(raw)) < 2 && /\($/.test(before.trim()) === false) {
    raw = afterPercent(after.split('\t').find((c) => letters(c) >= 2) ?? '');
  }
  const form: Form = columns[0]!.inBrackets ? 'heading' : 'row';
  const around = `${before} ${after.slice(0, 40)}`.replace(/\([^)]*\)?/g, ' ');
  if (NOT_A_WEIGHT.test(form === 'heading' ? raw : around) || GRADE_OF.test(before)) return null;
  // "Exams (in class) are ... 20%" is prose; a heading or row is short.
  if (SENTENCE.test(raw.replace(/\([^)]*\)/g, ' '))) return null;
  const e = make(raw, form, index, line, eachOnly ? [null] : [...columns.map((p) => p.value), ...blank], ps.find((p) => p.each)?.value ?? null);
  if (e) e.opensGroup = /\bcomponent$/i.test(e.name) || (SUBTOTAL.test(e.name) && /(?::|\bof|\bfollows)\s*$/i.test(line));
  return e;
}

/** Two tables side by side: "Test 1: | 25% | Best Test: | 30%". */
function readPair(line: string, index: number): Entry | null {
  const halves = /^([^\t%]+[:\t][^\t%]*?\d+(?:\.\d+)?\s*%)\t([^\t%]*[a-z][^\t%]*[\s:\t]\d+(?:\.\d+)?\s*%)$/i.exec(line);
  const left = halves && readRow(halves[1]!, index);
  const right = halves && readRow(halves[2]!, index);
  if (!left || !right || left.weights.length !== 1 || right.weights.length !== 1) return null;
  return { ...left, text: line.replace(/\s+/g, ' '), tabular: true, known: left.known && right.known, weights: [left.weights[0]!, right.weights[0]!], names: [left.name, right.name] };
}

const WORTH = /\b(?:(?:is|are|be)\s+)?(?:collectively\s+|together\s+)?(?:worth|accounts?\s+for|counts?\s+(?:for|as|towards?)|contributes?|makes?\s+up|constitutes?|comprises?|weighted(?:\s+at)?|totall?ing|totals?)\b[^.;%]{0,20}$/i;

/** "The average marks of the assignments" */
const AVERAGE_OF = /\b(?:the\s+|your\s+)?average\s+(?:(?:mark|grade|score)s?\s+)?(?:of|on|for|in)\s+/i;

/** "The final exam is worth 30% of the final grade." */
function readSentence(sentence: string, line: number): Entry | null {
  const ps = percentsIn(sentence);
  const first = ps[0];
  if (!first || NOT_A_WEIGHT.test(sentence.slice(0, first.end + 40).replace(AVERAGE_OF, '')) || GRADE_OF.test(sentence.slice(0, first.start))) return null;
  const subject = sentence.slice(0, first.start);
  const m = WORTH.exec(subject) ?? (first.inBrackets && /\bthere\s+(?:will\s+be|is|are)\b/i.test(subject) ? /\s*\($/.exec(subject) : null);
  if (!m) return null;
  const total = ps.find((p) => !p.each);
  const phrase = subject.slice(0, m.index).replace(AVERAGE_OF, '').replace(/^.*\b(?=there\s+(?:will\s+be|is|are)\b)/i, '').replace(/\([^)]*\)/g, ' ').replace(/,?\s*(?:each|which)\s*$/i, '');
  const e = make(phrase, 'sentence', line, sentence, [total ? total.value : null], ps.find((p) => p.each)?.value ?? null);
  return e && wordCount(e.name) <= 5 ? e : null;
}

/** How or when work is done; alone it doesn't say what the work is. */
const HOW = /\b(?:weekly|online|written|in-class|lecture)\b/gi;

const ONLY_PERCENT = /^\s*\(?\s*\d{1,3}(?:\.\d+)?\s*%\s*\)?\s*(?:\([^()]*\)\s*)?$/;
const HEADER_CELL = /^(?:components?|assessments?|items?|activity|evaluation|each|weight(?:ing)?|details?)$/i;
const cellsOf = (l: string) => l.split('\t').map((c) => c.trim());

/** Where the work is done, not what it is: often a second column's text. */
const PLATFORM = /^(?:webassign|webwork|online|crowdmark|learn|piazza|mobius)\b/i;

/** Name for a weight whose own line has none: the row's first cell, some lines up. */
function nameAbove(lines: string[], i: number): { raw: string; from: number } | null {
  const ok = (raw: string) => {
    const { name } = componentName(raw);
    return letters(name) >= 2 && wordCount(name) <= 6 && !TOTAL.test(name) && !SENTENCE.test(name) && !NOT_A_WEIGHT.test(name) && !/[.:]$/.test(raw.trim());
  };
  const cells = cellsOf(lines[i]!);
  if (ONLY_PERCENT.test(cells[0]!) && cells.length > 1) {
    // The left column wraps: "Online / Homework / (15%)".
    const parts: string[] = [];
    for (let k = i - 1; k >= 0 && k >= i - 3; k--) {
      const c = cellsOf(lines[k]!);
      if (c.length < 2 || wordCount(c[0]!) > 3 || percentsIn(lines[k]!).length || HEADER_CELL.test(c[0]!)) break;
      parts.unshift(c[0]!);
    }
    const below = cellsOf(lines[i + 1] ?? '');
    if (parts.length && !COMPONENT.test(parts.join(' ')) && below.length > 1 && !percentsIn(lines[i + 1]!).length && wordCount(below[0]!) <= 3 && COMPONENT.test(below[0]!)) parts.push(below[0]!);
    if (parts.length && ok(parts.join(' '))) return { raw: parts.join(' '), from: i - 1 };
  }
  const prev = lines[i - 1];
  if (prev !== undefined && (ONLY_PERCENT.test(lines[i]!) || (FILLER.test(cells[0]!) && COMPONENT.test(cellsOf(prev)[0]!)))) {
    const c = cellsOf(prev)[0]!;
    if (percentsIn(prev).every((p) => p.each) && ok(c.replace(/\d+(?:\.\d+)?\s*%.*$/, ''))) return { raw: c.replace(/\s*\d+(?:\.\d+)?\s*%.*$/, ''), from: i - 1 };
  }
  for (let k = i - 1; k >= 0 && k >= i - 6; k--) {
    const c = cellsOf(lines[k]!);
    if (percentsIn(lines[k]!).some((p) => !p.each)) break;
    if (c.length > 1 && COMPONENT.test(c[0]!) && !PLATFORM.test(c[0]!) && wordCount(c[0]!) <= 4 && ok(c[0]!)) return { raw: c[0]!, from: k };
  }
  return null;
}

/** Tidies the text into lines worth reading: no page numbers, stray superscripts or odd spaces. */
export function syllabusLines(text: string): string[] {
  return text
    .replace(/[\u200b-\u200d\ufeff\u00ad]/g, '')
    .replace(/[\u00a0\u2000-\u200a\u202f]/g, ' ')
    .replace(/(\d)[ ]*(?:percent|per cent)\b/gi, '$1%')
    .split(/\r?\n/)
    .map((l) => l.replace(/ *\t[ \t]*/g, '\t').replace(/ {2,}/g, ' ').trim())
    .filter((l) => /\w/.test(l) && !/^(?:\d{1,2}|(?:(?:st|nd|rd|th)\s*)+)$/.test(l));
}

/** Under "Component | Each | Weight", only the second percent on a line is the component's weight. */
function dropEachColumn(lines: string[]): void {
  lines.forEach((header, h) => {
    const cells = cellsOf(header).map((c) => c.toLowerCase());
    const each = cells.indexOf('each');
    if (each < 0 || !/^(?:weight|total)/.test(cells[each + 1] ?? '')) return;
    for (let i = h + 1; i < Math.min(lines.length, h + 30); i++) lines[i] = lines[i]!.replace(/(^|\t)\d+(?:\.\d+)?\s*%\t(?=\d+(?:\.\d+)?\s*%)/, '$1');
  });
}

/** Every candidate in the text, in reading order. */
export function readEntries(lines: string[]): Entry[] {
  const out: Entry[] = [];
  let skipSentencesUntil = -1;
  let listedUntil = -1;
  dropEachColumn(lines);
  lines.forEach((line, i) => {
    if (!percentsIn(line).length || i <= listedUntil) return;
    const pair = readPair(line, i);
    if (pair && pair.names![0] !== pair.names![1]) {
      // Side by side if the lines around it are too; otherwise two components of one scheme.
      if ([i - 1, i + 1, i - 2, i + 2].some((k) => lines[k] !== undefined && readPair(lines[k]!, k))) out.push(pair);
    }
    const list = readList(line, i);
    const row = readRow(line, i);
    // Side-by-side schemes repeat the name; a list has different ones.
    if (list.length > 1 && !(row && row.weights.length > 1) && new Set(list.map((e) => e.name)).size > 1) {
      out.push(...list);
      return;
    }
    if (row && row.each !== null && row.weights[0] === null && /=\s*$/.test(line) && lines[i + 1] && percentsIn(lines[i + 1]!).some((p) => !p.each)) {
      // "Quizzes, best 8 at 5% each =" and the total on the next line.
      const next = readRow(lines[i + 1]!, i + 1);
      if (next && /\band$/i.test(row.name)) row.name = `${row.name} ${next.name}`;
      row.weights = percentsIn(lines[i + 1]!).filter((p) => !p.each).map((p) => p.value);
      lines[i + 1] = '-';
      out.push(row);
      return;
    }
    if (row) {
      // A name wrapped in its cell: "Weekly Quercus | 5%" with "Review Quizzes | best 5 of 9" below.
      if (row.tabular && !COMPONENT.test(row.name.replace(HOW, '')) && row.form === 'row') {
        for (const below of lines.slice(i + 1, i + 3)) {
          const c = cellsOf(below);
          if (below.includes('%')) break;
          if (c.length < 2 || wordCount(c[0]!) > 3 || !COMPONENT.test(c[0]!)) continue;
          Object.assign(row, { name: componentName(`${row.name} ${c[0]!}`).name, known: true });
          break;
        }
      }
      out.push(row);
      return;
    }

    // A weight with no name on its line, unless it is the end of a sentence.
    const own = percentsIn(line).filter((p) => !p.each);
    const rest = line.replace(PERCENT, ' ').replace(/\bof\s+(?:the\s+|your\s+)?(?:final|course|total)\b[\s\w]{0,8}/i, ' ');
    const alone = ONLY_PERCENT.test(cellsOf(line)[0]!) || (line.includes('\t') && FILLER.test(line));
    if (own.length === 1 && (alone || !NOT_A_WEIGHT.test(rest))) {
      const above = alone || /%\s*of\s+(?:the\s+)?final\b/i.test(line) ? nameAbove(lines, i) : null;
      const e = above && make(above.raw, 'row', i, `${lines[above.from]} ${line}`, [own[0]!.value], null);
      if (e) {
        out.push(e);
        return;
      }
    }

    // Prose: this line with the ones around it, split into sentences.
    if (i <= skipSentencesUntil) return;
    let from = i;
    const isTitle = (k: number) => wordCount(lines[k]!) <= 6 && /^[A-Z]/.test(lines[k + 1]!);
    while (from > 0 && from > i - 3 && !/[.:!?]\s*$/.test(lines[from - 1]!) && !lines[from - 1]!.includes('%') && !isTitle(from - 1)) from--;
    let to = i;
    const isRow = (k: number) => (lines[k]!.includes('\t') || wordCount(lines[k]!) <= 8) && readRow(lines[k]!, k)?.form === 'row';
    while (to + 1 < lines.length && to < i + 4 && !/[.!?]\s*$/.test(lines[to]!) && !isRow(to + 1)) to++;
    const para = lines.slice(from, to + 1).join(' ').replace(/\t/g, ' ').replace(/(\w)- (?=[a-z])/g, '$1');
    const found: Entry[] = [];
    for (const s of para.split(/(?<=[.!?])\s+(?=[A-Z•(-])/)) {
      const inList = readList(s.replace(/\.\s*$/, ''), i);
      if (inList.length > 1) found.push(...inList);
      else {
        const e = readSentence(s, i);
        if (e) found.push(e);
      }
    }
    if (found.length) skipSentencesUntil = to;
    // The whole grade in one sentence: its later lines have nothing to add.
    if (found.length > 2 && found.every((e) => e.form === 'list') && Math.abs(found.reduce((s, e) => s + (e.weights[0] ?? 0), 0) - 100) < 0.5) listedUntil = to;
    out.push(...found);
  });
  return out;
}
