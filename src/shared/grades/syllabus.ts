// Reads a course's grading scheme from syllabus text: category names, weights and "drop lowest"
// rules. Pure text rules, on the student's computer; the result is always shown for review
// before it is saved (src/syllabus/).
//
// Outlines mix weights with many other percents (late penalties, passing rules, letter grades), and
// every school lays them out differently. So: read every possible "name and weight" pair
// (syllabus-lines.ts), then keep the neighbouring ones that add up to 100%. When none do, the
// closest group is offered with a warning.

import type { GradeCategory } from '../types';
import { MENTIONS_DROP, readBestCount, readDropLowest } from './syllabus-drops';
import { BONUS, COMPONENT, cleanName, readEntries, syllabusLines, type Entry } from './syllabus-lines';

export { COMPONENT, cleanName, readDropLowest };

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

/** Component words in a text, singular and lower case: "Quizzes and assignments" -> {quiz, assignment}. */
export function componentWords(text: string): Set<string> {
  const out = new Set<string>();
  // "your final grade/mark" is the course grade, not the final exam.
  text = text.replace(/\bfinal\s+(?:course\s+)?(?:grade|mark|average)s?\b/gi, ' ');
  for (const m of text.matchAll(new RegExp(COMPONENT.source, 'gi'))) {
    out.add(m[1]!.toLowerCase().replace(/\s/g, '').replace(/zes$/, '').replace(/(?<!s)s$/, '').replace(/^mid-term/, 'midterm'));
  }
  return out;
}

/** One weighted component from one line, or null. */
export function readLine(line: string, next = ''): { name: string; weight: number; drop: number; line: string } | null {
  const e = readEntries(syllabusLines(line))[0];
  const weight = e?.weights[0];
  return e && weight ? { name: e.name, weight, drop: readDropLowest(`${line} ${next}`), line: e.text } : null;
}

const round = (x: number) => Math.round(x * 1000) / 1000;
const sum = (xs: number[]) => round(xs.reduce((s, x) => s + x, 0));
const is100 = (x: number) => Math.abs(x - 100) < 0.5;
const key = (name: string) => name.toLowerCase().replace(/s\b/g, '').replace(/[^a-z0-9]/g, '');

interface Group {
  entries: Entry[];
  column: number;
  weights: number[];
  score: number;
}

/** Each entry's weight in one scheme (column), or null if the "each" weights can't be settled. */
function weightsOf(entries: Entry[], column: number): number[] | null {
  const out: (number | null)[] = entries.map((e) => {
    const w = e.weights.length > 1 ? (e.weights[column] ?? 0) : e.weights[0]!;
    if (w !== null) return w;
    return e.count !== null && e.each !== null ? round(e.count * e.each) : null;
  });
  const unknown = out.flatMap((w, i) => (w === null ? [i] : []));
  if (unknown.length > 1) return null;
  if (unknown.length === 1) {
    // "midterm tests (10% each)": as many as it takes to reach 100%.
    const i = unknown[0]!;
    const each = entries[i]!.each!;
    const count = (100 - sum(out.filter((w): w is number => w !== null))) / each;
    if (Math.abs(count - Math.round(count)) > 1e-6 || count < 1 || count > 40) return null;
    out[i] = round(Math.round(count) * each);
  }
  return out as number[];
}

const nameIn = (e: Entry, column: number) => e.names?.[column] ?? e.name;
const HEADING = /\b(?:grad(?:e|es|ing)|evaluations?|assessments?|mark(?:s|ing)?|weights?|weighting|breakdown|scheme|components?)\b/i;

function scoreOf(entries: Entry[], weights: number[], column: number, lines: string[]): number {
  const n = entries.length;
  const known = entries.filter((e) => e.known).length;
  const first = entries[0]!.line;
  const last = entries[n - 1]!.line;
  const lead = lines.slice(Math.max(0, first - 5), first + 1).join(' ');
  let s = 4 * (known / n);
  if (entries.some((e) => /\b(?:final|exam|examination|midterm|test)\b/i.test(e.name))) s += 1.5;
  if (HEADING.test(lead)) s += 1;
  if (/\b(?:for example|suppose|e\.g\.|rubric)\b/i.test(lead)) s -= 1.5;
  s += Math.min(n, 6) * 0.15;
  s -= Math.min(2, Math.max(0, (last - first) / n - 3) * 0.12); // rows of one table sit together
  s -= 1.5 * (n - new Set(entries.map((e) => key(nameIn(e, column)))).size);
  s -= new Set(entries.map((e) => (e.form === 'row' && !e.tabular ? 'line' : e.form))).size - 1; // one table, one layout
  if (entries.every((e) => e.names || e.weights.length > 1)) s += 1;
  if (n > 2 && first === last) s += 1; // one sentence that lists the whole grade
  s -= entries.filter((e) => e.weights[0] === null && e.count === null).length * 0.3;
  s -= Math.min(2, weights.filter((w) => w < 1).length);
  return s;
}

/** Ways to look at the candidates; an outline's real scheme is a run of neighbours in one of them. */
function views(all: Entry[]): Entry[][] {
  const paired = new Set(all.filter((e) => e.names).map((e) => e.line));
  const entries = all.filter((e) => e.names || !paired.has(e.line));
  const base = entries.filter((e) => !BONUS.test(e.text));
  // "40% term mark, which consists of:" gives way to its parts.
  const parts = base.filter((e, i) => {
    if (!e.opensGroup) return true;
    let total = 0;
    for (const c of base.slice(i + 1, i + 13)) {
      total = round(total + (c.weights[0] ?? 0));
      if (Math.abs(total - (e.weights[0] ?? 0)) < 0.01) return false;
    }
    return true;
  });
  // The other way round: "Project 20%" followed by the rows that make it up.
  const wholes: Entry[] = [];
  for (let i = 0; i < parts.length; i++) {
    wholes.push(parts[i]!);
    const own = parts[i]!.weights[0] ?? 0;
    let total = 0;
    for (let k = i + 1; k < parts.length && k <= i + 6 && total < own; k++) {
      total = round(total + (parts[k]!.weights[0] ?? 0));
      if (total === own && k > i + 1) i = k;
    }
  }
  return [
    parts,
    parts.filter((e) => e.known),
    parts.filter((e) => e.form !== 'sentence'),
    parts.filter((e) => e.form === 'row'),
    parts.filter((e) => e.form === 'row' && e.known),
    parts.filter((e) => e.form === 'heading'),
    parts.filter((e) => e.form === 'heading' && e.known),
    parts.filter((e) => e.form === 'sentence' || e.form === 'list'),
    parts.filter((e) => e.tabular && e.form !== 'sentence'),
    wholes,
    ...(paired.size ? [all.filter((e) => !e.names)] : []),
    ...(base.length < entries.length ? [entries.filter((e) => e.form === 'row')] : []), // the bonus may be needed
  ];
}

const MAX_ROWS = 20;

/** Every run of neighbouring candidates that adds up to 100%, best first. */
function fullGroups(entries: Entry[], lines: string[]): Group[] {
  const out: Group[] = [];
  const seen = new Set<string>();
  for (const view of views(entries)) {
    for (let i = 0; i < view.length; i++) {
      const columns = Math.max(...view.slice(i, i + MAX_ROWS).map((e) => e.weights.length));
      for (let column = 0; column < columns; column++) {
        for (let j = i + 2; j <= Math.min(view.length, i + MAX_ROWS); j++) {
          const run = view.slice(i, j);
          if (column > 0 && !run.some((e) => e.weights.length > column)) continue;
          const weights = weightsOf(run, column);
          if (!weights) continue;
          const total = sum(weights);
          if (total > 100.5) break;
          if (!is100(total)) continue;
          const kept = run.filter((_, k) => weights[k]! > 0);
          const id = `${kept.some((e) => e.weights.length > 1) ? column : 0}:${kept.map((e) => `${e.line}/${e.name}`).join('|')}`;
          if (kept.length < 2 || !kept.some((e) => e.known) || seen.has(id)) continue;
          seen.add(id);
          const w = weights.filter((x) => x > 0);
          out.push({ entries: kept, column, weights: w, score: scoreOf(kept, w, column, lines) - column * 0.01 });
        }
      }
    }
  }
  return out.sort((a, b) => b.score - a.score || a.entries[0]!.line - b.entries[0]!.line);
}

/** The best group and the outline's other schemes: same kind of components, different weights. */
function pickSchemes(groups: Group[]): Group[] {
  const best = groups[0];
  if (!best) return [];
  const picked = [best];
  const same = (a: Group, b: Group) => a.weights.length === b.weights.length && a.weights.every((w, i) => w === b.weights[i]);
  const words = (g: Group) => new Set(g.entries.flatMap((e) => [...componentWords(nameIn(e, g.column))]));
  const bestWords = words(best);
  for (const g of groups.slice(1)) {
    if (g.score < best.score - 2 || picked.some((p) => same(p, g))) continue;
    const mine = [...words(g)];
    if (mine.filter((w) => bestWords.has(w)).length * 2 < mine.length) continue;
    const sharesLine = (p: Group) => g.entries.some((e) => p.entries.some((x) => x.line === e.line));
    const sameTable = (p: Group) => g.entries.every((e) => p.entries.includes(e)) || p.entries.every((e) => g.entries.includes(e));
    if (picked.some((p) => sharesLine(p) && !(sameTable(p) && g.entries.some((e) => e.weights.length > 1)))) continue;
    picked.push(g);
  }
  return picked.sort((a, b) => a.entries[0]!.line - b.entries[0]!.line || (a === best ? -1 : b === best ? 1 : 0));
}

/** No group adds up: the rows that sit together and come closest. */
function closestGroups(entries: Entry[]): Group[] {
  const rows = entries.filter((e) => e.known && !BONUS.test(e.text) && e.form !== 'sentence');
  const use = rows.length ? rows : entries.filter((e) => e.known);
  const runs: Entry[][] = [];
  for (const e of use) {
    const run = runs[runs.length - 1];
    if (run && e.line - run[run.length - 1]!.line <= 8 && !run.some((x) => key(x.name) === key(e.name))) run.push(e);
    else runs.push([e]);
  }
  return runs
    .map((run) => {
      const pairs = run.map((e) => ({ e, w: e.weights[0] ?? (e.count !== null && e.each !== null ? round(e.count * e.each) : e.each ?? 0) })).filter((p) => p.w > 0);
      const weights = pairs.map((p) => p.w);
      return { entries: pairs.map((p) => p.e), column: 0, weights, score: -Math.abs(sum(weights) - 100) };
    })
    .filter((g) => g.entries.length > 0);
}

/** Weights given as points or as plain numbers under a "Weight (%)" heading, rewritten as percents. */
function numbersAsPercents(lines: string[]): string[] | null {
  const ROW = /^(.*[a-z)].*?)[\s:.\t]+(\d{1,4}(?:\.\d+)?)\s*(points?|pts\.?|marks?)?$/i;
  const rows = lines.map((l) => (l.includes('%') ? null : ROW.exec(l)));
  /** The rows from here end in "TOTAL 100%". */
  const closed = (i: number) => {
    while (rows[i]) i++;
    return /^total\b.*\b100\s*%/i.test(lines[i] ?? '');
  };
  for (const unit of [true, false]) {
    const start = lines.findIndex((l, i) => !!rows[i] && COMPONENT.test(rows[i]![1]!) && (unit ? !!rows[i]![3] : closed(i) || lines.slice(Math.max(0, i - 3), i).some((h) => /\bweight|%|\bpercent/i.test(h))));
    if (start < 0) continue;
    const picked: number[] = [];
    let total = 0;
    for (let i = start; i < lines.length && i < start + MAX_ROWS; i++) {
      const m = rows[i];
      if (!m || (unit && !m[3])) break;
      if (/^\s*(?:course\s+|final\s+)?(?:total|sum)\b/i.test(m[1]!)) break;
      picked.push(i);
      total += Number(m[2]);
    }
    if (picked.length < 2 || total <= 0 || (!unit && !is100(total))) continue;
    return lines.map((l, i) => (picked.includes(i) ? `${rows[i]![1]}\t${round((Number(rows[i]![2]) / total) * 100)}%` : l));
  }
  return null;
}

/** Words that tie a "drop lowest" sentence to a component; "weekly" or "online" don't say which. */
const VAGUE = new Set(['online', 'weekly', 'written', 'lecture', 'learn', 'crowdmark', 'in-class', 'assessment', 'module', 'bonus', 'final']);
/** Lines as running text: wrapped words rejoined, and a table row ends like a sentence. */
const prose = (lines: string[]) =>
  lines
    .map((l) => (/\t.*%|%.*\t/.test(l) ? `. ${l}.` : /[%)]$/.test(l) ? `${l}.` : l))
    .join(' ')
    .replace(/\t/g, ' ')
    .replace(/(\w)- (?=[a-z])/g, '$1');
const topicWords = (text: string) => new Set([...componentWords(text)].filter((w) => !VAGUE.has(w)));

/** "In each grade category except for tests, ..." */
const EVERY = /\b(?:each|every|all)\s+(?:grade\s+|grading\s+)?categor(?:y|ies)\b(?:\s*,?\s*(?:except|other than|excluding)(?:\s+for)?\s+([^,.]+))?/i;
/** Usually one sitting, so a drop rule nearby is probably about something else. */
const SINGLE = /\b(?:final|midterm|exam|examination)\b/i;
/** "For tutorials and online homework, ..." */
const LISTED = /(?:^\W*|\s)(?:For|In)\s+[^,]*\band\b[^,]*,/;

function dropsFor(group: Group, all: Entry[], lines: string[]): { drops: number[]; unsure: string[] } {
  const names = group.entries.map((e) => topicWords(nameIn(e, group.column)));
  const drops = group.entries.map(() => 0);
  const unsure: string[] = [];
  const starts = [...new Set(all.filter((e) => e.form !== 'sentence').map((e) => e.line))].sort((a, b) => a - b);
  const sectionAt = (line: number) => {
    const next = starts.find((l) => l > line) ?? line + 25;
    return prose(lines.slice(line, Math.min(next, line + 25)));
  };
  /** Which components a sentence names; the most specific ones when several could match. */
  const namedIn = (s: string, fullOnly = false): number[] => {
    const words = topicWords(s);
    const hits = names.flatMap((ws, i) => (ws.size && [...ws].some((w) => words.has(w)) ? [i] : []));
    const full = hits.filter((i) => s.toLowerCase().includes(group.entries[i]!.name.toLowerCase().replace(/(?:zes|s)$/, '')));
    return full.length || fullOnly ? full : hits;
  };
  // "If 10 are given, the lowest is dropped" depends on something Markwise can't know.
  const isConditional = (s: string) => /^\W*if\b/i.test(s);
  const allSentences = (t: string) => t.split(/(?<=[.!?])\s+/).filter((s) => MENTIONS_DROP.test(s));
  const sentences = (t: string) => allSentences(t).filter((s) => !isConditional(s));
  const inList = (e: Entry) => group.entries.filter((x) => x.line === e.line).length > 1;

  // 1. On the component's own line, else in the text under its heading.
  group.entries.forEach((e, i) => {
    if (!inList(e)) {
      drops[i] = readDropLowest(lines[e.line]!.replace(/\t/g, ' ')) || readDropLowest(e.text);
      const best = readBestCount(e.text);
      const count = e.count;
      if (!drops[i] && best !== null) {
        if (count !== null && count > best) drops[i] = count - best;
        else if (count === null) unsure.push(`"${e.name}" counts the best ${best}, but not out of how many. Set how many to drop yourself.`);
      }
    }
    if (drops[i]) return;
    const sections = all.filter((x) => key(x.name) === key(e.name) && !inList(x)).map((x) => sectionAt(x.line));
    for (const s of sections.flatMap(sentences)) {
      if (EVERY.test(s) || LISTED.test(s)) continue; // names its components: step 2
      const others = namedIn(s, true);
      if (others.length ? !others.includes(i) : SINGLE.test(e.name)) continue;
      drops[i] = readDropLowest(s);
      if (drops[i]) return;
    }
  });

  // 2. Rules written elsewhere: "For tutorials and homework, your lowest two grades will be dropped."
  for (const s of sentences(prose(lines))) {
    const drop = readDropLowest(s);
    if (!drop) continue;
    const every = EVERY.exec(s);
    let targets: number[];
    if (every) {
      const except = topicWords(every[1] ?? '');
      targets = names.flatMap((ws, i) => ([...ws].some((w) => except.has(w)) || SINGLE.test(group.entries[i]!.name) ? [] : [i]));
    } else {
      targets = namedIn(s);
      if (targets.length > 1 && !LISTED.test(s)) continue;
    }
    for (const i of targets) if (!drops[i]) drops[i] = drop;
  }
  for (const s of allSentences(prose(lines)).filter((x) => isConditional(x) && readDropLowest(x) > 0)) {
    const [i, ...more] = namedIn(s);
    if (i === undefined || more.length || drops[i]) continue;
    const note = `"${group.entries[i]!.name}" may drop its lowest marks, depending on how many are given. Set that yourself.`;
    if (!unsure.includes(note)) unsure.push(note);
  }
  return { drops, unsure };
}

/** Category names must differ: "Midterm", "Midterm" -> "Midterm 1", "Midterm 2". */
function uniqueNames(names: string[]): string[] {
  const count = new Map<string, number>();
  for (const n of names) count.set(n.toLowerCase(), (count.get(n.toLowerCase()) ?? 0) + 1);
  const used = new Map<string, number>();
  return names.map((n) => {
    if (count.get(n.toLowerCase())! < 2) return n;
    const k = (used.get(n.toLowerCase()) ?? 0) + 1;
    used.set(n.toLowerCase(), k);
    return `${n} ${k}`;
  });
}

/** Another reading of the same lines that fits about as well, so the student should look closer. */
function rivalOf(chosen: Group, found: Group[], schemes: Group[]): boolean {
  const lines = new Set(chosen.entries.map((e) => e.line));
  const bag = (g: Group) => g.entries.map((e, i) => `${key(e.name)}=${g.weights[i]}`).sort().join();
  return found.some((g) => g.score > chosen.score - 0.75 && !schemes.includes(g) && g.column === chosen.column && bag(g) !== bag(chosen) && g.entries.some((e) => lines.has(e.line)));
}

export function parseSyllabus(text: string): SyllabusResult {
  let lines = syllabusLines(text);
  let entries = readEntries(lines);
  let found = fullGroups(entries, lines);
  let groups = pickSchemes(found);
  if (!groups.length) {
    const converted = numbersAsPercents(lines);
    if (converted) {
      const other = readEntries(converted);
      found = fullGroups(other, converted);
      const picked = pickSchemes(found);
      if (picked.length) [lines, entries, groups] = [converted, other, picked];
    }
  }
  if (!groups.length) groups = closestGroups(entries);

  const notes = new Map<Group, string[]>();
  const schemes = groups.map((g): SyllabusScheme => {
    const { drops, unsure } = dropsFor(g, entries, lines);
    notes.set(g, unsure);
    const names = uniqueNames(g.entries.map((e) => nameIn(e, g.column)));
    return {
      categories: g.entries.map((_, i) => ({ name: names[i]!, weightPercent: g.weights[i]!, dropLowest: drops[i]! })),
      total: sum(g.weights),
      sources: g.entries.map((e) => e.text),
    };
  });

  const warnings: string[] = [];
  const full = schemes.filter((s) => is100(s.total));
  const best = full[0] ?? [...schemes].sort((a, b) => Math.abs(a.total - 100) - Math.abs(b.total - 100))[0] ?? null;
  if (!best) warnings.push("Couldn't find a grading scheme in this file. Fill in the weights yourself.");
  else {
    if (!is100(best.total)) warnings.push(`The weights found add up to ${best.total}%, not 100%. Check them.`);
    if (schemes.length > 1)
      warnings.push(`This syllabus lists ${schemes.length} grading schemes. The ${full[0] === best ? 'first that adds up to 100%' : 'closest to 100%'} is filled in; pick another below if you want.`);
    const chosen = groups[schemes.indexOf(best)]!;
    warnings.push(...notes.get(chosen)!);
    chosen.entries.forEach((e, i) => {
      if (e.weights.length === 1 && e.weights[0] === null && e.count === null && e.each) warnings.push(`"${e.name}" is ${e.each}% each. Counted ${round(chosen.weights[i]! / e.each)} of them, to reach 100%. Check that.`);
    });
    if (rivalOf(chosen, found, groups)) warnings.push('More than one set of weights here adds up to 100%. Check these against your syllabus.');
    const bonus = entries.find((e) => BONUS.test(e.text) && e.form !== 'sentence');
    if (bonus && !chosen.entries.includes(bonus)) warnings.push(`Bonus marks ("${bonus.name}") are left out of the weights.`);
  }
  return { best, schemes, warnings };
}
