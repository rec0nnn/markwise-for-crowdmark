// Waterloo course outline (outline.uwaterloo.ca) -> text for the syllabus rules.
//
// The student pastes the link to their own course's outline. Markwise asks once for the optional
// permission to reach outline.uwaterloo.ca, fetches that one page with the student's own sign-in,
// and reads it on this computer. Nothing is crawled and nothing but the weights the student saves
// is kept. The outline page's structure isn't captured in fixtures/, so this reads the page as plain
// text (table rows become lines) instead of relying on its markup.

import type { GradeCategory } from '../shared/types';
import { cleanName, componentWords, parseSyllabus, readDropLowest, type SyllabusResult } from '../shared/grades/syllabus';

export const OUTLINE_ORIGIN = 'https://outline.uwaterloo.ca';
export const OUTLINE_PERMISSION = { origins: [`${OUTLINE_ORIGIN}/*`] };

/** Only https://outline.uwaterloo.ca/... links, without user info or another port. */
export function parseOutlineUrl(raw: string): URL | null {
  try {
    const u = new URL(raw.trim());
    if (u.protocol !== 'https:' || u.hostname !== 'outline.uwaterloo.ca' || u.port || u.username || u.password) return null;
    return u;
  } catch {
    return null;
  }
}

const BLOCK = new Set([
  'ADDRESS', 'ARTICLE', 'ASIDE', 'BLOCKQUOTE', 'BR', 'CAPTION', 'DD', 'DIV', 'DL', 'DT', 'FIGCAPTION', 'FIGURE',
  'FOOTER', 'FORM', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'HEADER', 'HR', 'LI', 'MAIN', 'NAV', 'OL', 'P', 'PRE',
  'SECTION', 'TABLE', 'TBODY', 'THEAD', 'TFOOT', 'TR', 'UL',
]);
const SKIP = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'SVG', 'IFRAME', 'OBJECT', 'BUTTON', 'SELECT', 'TEXTAREA']);

/** Visible text of an HTML page, one line per block; a table row's cells share one line. */
export function htmlToText(html: string): string {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const out: string[] = [];
  let line = '';
  const flush = () => {
    const t = line.replace(/\s+/g, ' ').trim();
    if (t) out.push(t);
    line = '';
  };
  const walk = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      line += node.textContent ?? '';
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const el = node as Element;
    if (SKIP.has(el.tagName) || el.getAttribute('aria-hidden') === 'true' || el.hasAttribute('hidden')) return;
    const block = BLOCK.has(el.tagName);
    if (block) flush();
    for (const child of el.childNodes) walk(child);
    if (el.tagName === 'TD' || el.tagName === 'TH') line += ' ';
    if (block) flush();
  };
  if (doc.body) walk(doc.body);
  flush();
  return out.join('\n');
}

/** Course codes in the outline's text, e.g. "MATH 135", most frequent first. */
export function courseCodes(text: string): string[] {
  const counts = new Map<string, number>();
  for (const m of text.matchAll(/\b([A-Z]{2,6})\s?(\d{3}[A-Z]?)\b/g)) {
    const code = `${m[1]} ${m[2]}`;
    counts.set(code, (counts.get(code) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([c]) => c);
}

/** The Markwise course whose name has the outline's course code (e.g. "MATH 135 - Fall 2026"). */
export function matchCourse(codes: string[], courses: { slug: string; name: string }[]): string | null {
  const norm = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '');
  for (const code of codes) {
    const hits = courses.filter((c) => norm(c.name).includes(norm(code)) || norm(c.slug).includes(norm(code)));
    if (hits.length === 1) return hits[0]!.slug;
  }
  return null;
}

export type OutlineError = 'bad-link' | 'no-permission' | 'signed-out' | 'not-found' | 'failed';

export class OutlineFetchError extends Error {
  constructor(readonly reason: OutlineError) {
    super(reason);
    this.name = 'OutlineFetchError';
  }
}

/**
 * Asks for the optional permission. Must be called straight from the click (Chrome only shows the
 * prompt during a user gesture). Resolves true if Markwise may read outline.uwaterloo.ca.
 */
export function requestOutlinePermission(): Promise<boolean> {
  return chrome.permissions.request(OUTLINE_PERMISSION).catch(() => false);
}

const looksSignedOut = (res: Response, html: string) => {
  const final = parseOutlineUrl(res.url);
  return !final || /\/(oidc|login|accounts)\b/i.test(final.pathname) || /duosecurity|Sign in with|Single Sign-On/i.test(html.slice(0, 20_000));
};

/** Fetches the outline page (HTML) with the student's own outline.uwaterloo.ca sign-in. */
export async function fetchOutlineHtml(raw: string, fetcher: typeof fetch = fetch): Promise<string> {
  const url = parseOutlineUrl(raw);
  if (!url) throw new OutlineFetchError('bad-link');
  if (!(await chrome.permissions.contains(OUTLINE_PERMISSION).catch(() => false))) throw new OutlineFetchError('no-permission');
  let res: Response;
  try {
    res = await fetcher(url.href, { credentials: 'include', redirect: 'follow', headers: { Accept: 'text/html' } });
  } catch {
    // A redirect to the sign-in host (no permission there) fails as a network error.
    throw new OutlineFetchError('signed-out');
  }
  if (res.status === 401 || res.status === 403) throw new OutlineFetchError('signed-out');
  if (res.status === 404) throw new OutlineFetchError('not-found');
  if (!res.ok) throw new OutlineFetchError('failed');
  const html = await res.text();
  if (looksSignedOut(res, html)) throw new OutlineFetchError('signed-out');
  return html;
}

/** The outline page as text lines (see htmlToText). */
export async function fetchOutlineText(raw: string, fetcher: typeof fetch = fetch): Promise<string> {
  return htmlToText(await fetchOutlineHtml(raw, fetcher));
}

export const OUTLINE_MESSAGES: Record<OutlineError, string> = {
  'bad-link': 'Paste a link that starts with https://outline.uwaterloo.ca/.',
  'no-permission': 'Markwise needs your OK to read outline.uwaterloo.ca. Click "Read outline" again and choose Allow.',
  'signed-out':
    "Couldn't open the outline: you seem to be signed out. Open the link in a tab, sign in, then come back and click Read outline again.",
  'not-found': "That outline wasn't found. Check the link.",
  failed: "Couldn't load the outline. Try again, or save it as PDF (Ctrl+P) and choose the PDF above.",
};

// ---- Structured outline pages ----
// Real outline pages (fixtures/outline/outline-math-137-reduced.html) list the grading scheme in a
// table whose header has a "Weight (%)" column holding bare numbers, and give rules like "best 9 of
// 10" in each component's own section (`div.html-block` with an h2/h3 such as "Quizzes (20%)").

const num = (s: string): number | null => {
  const m = /^\s*(\d{1,3}(?:\.\d+)?)\s*%?\s*$/.exec(s);
  if (!m) return null;
  const n = Number(m[1]);
  return n > 0 && n <= 100 ? n : null;
};

const cellText = (c: Element) => (c.textContent ?? '').replace(/\s+/g, ' ').trim();

/** Words that identify a component in headings: "Midterm Exam" -> ["midterm", "exam"]. */
const stems = (name: string) =>
  name
    .toLowerCase()
    .split(/[^a-z]+/)
    .filter((w) => w.length > 2 && !['the', 'and', 'exam', 'exams', 'test'].includes(w))
    .map((w) => w.replace(/zes$|s$/, ''));

/** The text of the section whose heading names this component (heading through the next heading). */
function sectionText(doc: Document, name: string): string {
  const keys = stems(name);
  if (!keys.length) return '';
  let out = '';
  for (const h of doc.querySelectorAll('h2, h3, h4')) {
    const title = (h.textContent ?? '').toLowerCase();
    if (!keys.some((k) => title.includes(k))) continue;
    let n = h.nextElementSibling;
    while (n && !/^H[1-4]$/.test(n.tagName)) {
      out += ` ${n.textContent ?? ''}`;
      n = n.nextElementSibling;
    }
  }
  return out.replace(/\s+/g, ' ');
}

const DROP_SENTENCE = /\blowest\b|\bbest\s+\w+\s+(?:out\s+)?of\b|\bdropped\b/i;

/**
 * Drop rules written elsewhere (e.g. under "Missed Work": "All quizzes and assignments will count
 * ... except for your lowest score, which will be dropped"): a sentence counts for a component
 * when the component words it names (quiz, assignment, ...) match exactly one row of the table.
 */
function withDropSentences(doc: Document, cats: GradeCategory[], rowWords: Set<string>[]): GradeCategory[] {
  const sentences = htmlToText(doc.documentElement.outerHTML)
    .split(/(?<=[.!?])\s+|\n/)
    .filter((s) => DROP_SENTENCE.test(s));
  const out = cats.map((c) => ({ ...c }));
  for (const s of sentences) {
    const drop = readDropLowest(s);
    if (!drop) continue;
    const words = componentWords(s);
    if (!words.size) continue;
    const hits = rowWords.map((w, i) => ([...words].some((x) => w.has(x)) ? i : -1)).filter((i) => i >= 0);
    if (hits.length === 1 && out[hits[0]!]!.dropLowest === 0) out[hits[0]!]!.dropLowest = drop;
  }
  return out;
}

/** Categories from tables with a "Weight" column, or null if the page has none. */
export function parseOutlineTables(doc: Document): GradeCategory[] | null {
  for (const table of doc.querySelectorAll('table')) {
    const head = table.tHead?.rows[0] ?? table.rows[0];
    if (!head) continue;
    const headers = [...head.cells].map(cellText);
    const wi = headers.findIndex((h) => /\bweight/i.test(h));
    if (wi < 0) continue;
    const ni = Math.max(0, headers.findIndex((h) => /component|activity|assessment|item|name/i.test(h)));
    const rows = table.tBodies.length ? [...table.tBodies].flatMap((b) => [...b.rows]) : [...table.rows].slice(1);
    const cats: GradeCategory[] = [];
    const rowWords: Set<string>[] = [];
    for (const row of rows) {
      const cells = [...row.cells];
      const rawName = cellText(cells[ni] ?? cells[0]!);
      const name = cleanName(rawName);
      const weight = num(cellText(cells[wi] ?? cells[cells.length - 1]!));
      if (!name || weight === null) continue;
      // "Written Assignments (Best 9 of 10)" in the cell, else the component's own section.
      const drop = readDropLowest(rawName) || readDropLowest(sectionText(doc, name));
      cats.push({ name, weightPercent: weight, dropLowest: drop });
      rowWords.push(componentWords(cells.map(cellText).join(' ')));
    }
    if (cats.length) return withDropSentences(doc, cats, rowWords);
  }
  return null;
}

/** Grading scheme from an outline page: its weights table if it has one, else the text rules. */
export function parseOutlineHtml(html: string): SyllabusResult {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const cats = parseOutlineTables(doc);
  if (!cats) return parseSyllabus(htmlToText(html));
  const total = Math.round(cats.reduce((s, c) => s + c.weightPercent, 0) * 1000) / 1000;
  const scheme = { categories: cats, total, sources: cats.map((c) => `${c.name}: ${c.weightPercent}%`) };
  const warnings = Math.abs(total - 100) >= 0.5 ? [`The weights in the outline add up to ${total}%, not 100%. Check them.`] : [];
  return { best: scheme, schemes: [scheme], warnings };
}
