// Parsers for the student's own GRADED assessment pages and graded course listings.
// Owner: Agent A (grade data). See AGENTS.md and docs/crowdmark-structure.md ("Graded pages").
//
// Built from real captures only:
//   fixtures/assignment-graded.html + fixtures/api/student-result-w3.json   (at-home, MATH 135 W3)
//   fixtures/assessment-graded-proctored.html
//     + fixtures/api/student-result-cs135-midterm.json                     (proctored CS 135 Midterm)
//   fixtures/course.html, fixtures/course-cs-135.html                       (course pages)
//
// Two sources for one graded assessment, in order of preference:
//  1. The result JSON the page itself loads: GET /api/v1/student/results/<uuid>. It has every
//     question's points and maximum, comments tied to their question, page numbers and sizes, and
//     the release time. Markwise never requests it; main-world.iife.ts holds a copy and passes it
//     on only when the grades recorder asks, i.e. after the timed check.
//  2. The rendered page (DOM). Always available, but on proctored (scanned) pages it shows no
//     per-question maximum, and comments on a page shared by two questions are assigned by
//     their position on the page.
//
// Folder rules (./index.ts): never throw on the page, call reportParseFailure() and return null
// on unexpected input, never read other students' data, never make network requests.

import type { AssessmentId, GradedAssessment, QuestionResult } from '../../shared/types';
import { reportParseFailure } from './index';

/**
 * @deprecated The parsers are implemented and no longer throw. Kept so code written against the
 * stubs (other agents' branches) still compiles.
 */
export class NotImplementedError extends Error {
  constructor(what: string) {
    super(`${what} is not implemented yet`);
    this.name = 'NotImplementedError';
  }
}

/** One page image of a graded assessment, as shown on its graded page. */
export interface GradedPageImage {
  /**
   * Label of the question the page belongs to, e.g. "Q1(a)". When several questions start on
   * the same page this is the first of them (QuestionResult.pageRefs has the full mapping).
   * Empty for pages before the first question (e.g. a test's cover pages).
   */
  questionLabel: string;
  /** Image URL as on the page. Signed and short-lived: use it right away, never store it. */
  url: string;
  /** Natural size in px, from Crowdmark's page metadata (0 if unknown, e.g. DOM only). */
  width: number;
  height: number;
  /** True for a multiple-choice bubble sheet (`img.cm-multiple-choice__scan`). */
  multipleChoice?: boolean;
}

/** One multiple-choice question of a scanned test, as its row on the graded page shows it. */
export interface MultipleChoiceResult {
  /** The question's number on the bubble sheet, e.g. 4. */
  number: number;
  /** Points received for it. */
  points: number | null;
  /** Letters the student bubbled (empty if none). */
  response: string[];
  /** The correct letters from the answer key. */
  answer: string[];
  correct: boolean;
}

/**
 * A grader mark Crowdmark draws OVER a page image (it is not part of the image). Same shape as
 * `PageMark` in src/content/guard/compose.ts, declared here so this module stays free of pdf-lib.
 */
export type GradedPageMark =
  /** An SVG path in a viewBox `viewBoxWidth` units wide (Crowdmark uses 1000), y pointing down. */
  | { kind: 'path'; d: string; viewBoxWidth: number; colour?: string }
  /** A text comment whose top-left corner sits at x%/y% of the page. */
  | { kind: 'comment'; xPercent: number; yPercent: number; text: string; colour?: string };

/** One graded assessment linked from a course page. */
export interface GradedAssessmentLink {
  assessmentId: AssessmentId;
  /** Absolute URL of the assessment page. */
  url: string;
}

/** Where a parsed grade came from. JSON is complete; the DOM may lack some fields (see below). */
export type GradeSource = 'json' | 'dom';

export interface ParsedGrade {
  grade: GradedAssessment;
  source: GradeSource;
}

const ORIGIN = 'https://app.crowdmark.com';
const ASSESSMENT_PATH = /^\/student\/assessments\/([^/]+)\/?$/;
const COURSE_PATH = /^\/student\/courses\/([^/?#]+)\/?$/;
const RESULT_PATH = /^\/api\/v1\/student\/results\/[0-9a-f-]{36}$/i;

/** True for the URL of the result JSON a graded page loads (`/api/v1/student/results/<uuid>`). */
export function isStudentResultUrl(rawUrl: string): boolean {
  try {
    const url = new URL(rawUrl, ORIGIN);
    return url.origin === ORIGIN && RESULT_PATH.test(url.pathname);
  } catch {
    return false;
  }
}

/** The assessment slug (AssessmentId) of an assessment page URL, or null. */
export function assessmentIdFromUrl(rawUrl: string): AssessmentId | null {
  try {
    const url = new URL(rawUrl, ORIGIN);
    if (url.origin !== ORIGIN) return null;
    const m = ASSESSMENT_PATH.exec(url.pathname);
    return m ? decodeURIComponent(m[1]!) : null;
  } catch {
    return null;
  }
}

function assessmentUrl(id: AssessmentId): string {
  return `${ORIGIN}/student/assessments/${encodeURIComponent(id)}`;
}

/**
 * Reads the signed-in student's own result from a graded assessment page.
 *
 * Callers must only pass a page that the timed-assessment check has cleared
 * (the content-feature registry does this). Never reads other students' data.
 *
 * @param doc The rendered page (`document`, or a parsed fixture in tests).
 * @param url The page URL, `https://app.crowdmark.com/student/assessments/<slug>`; the slug
 *            becomes `assessmentId`.
 * @param result Optional: the body of the page's own `/api/v1/student/results/<uuid>` response.
 *            Used instead of the DOM when it parses and belongs to this assessment.
 * @returns The graded assessment, or null if the page is not a graded result page (yet) or can't
 *          be read (after calling reportParseFailure).
 *
 * From the DOM alone, `returnedAt` is the time of parsing, and on proctored pages each question's
 * `outOf` is 0 (unknown: the page shows only the points earned). The JSON has both.
 */
export function parseGradedAssessment(doc: Document, url: string, result?: unknown): GradedAssessment | null {
  return parseGradedPage(doc, url, result)?.grade ?? null;
}

/** Like parseGradedAssessment, and also says whether the JSON or the DOM was used. */
export function parseGradedPage(doc: Document, url: string, result?: unknown): ParsedGrade | null {
  if (!assessmentIdFromUrl(url)) return null;
  if (result !== undefined && result !== null) {
    const fromJson = parseStudentResult(result, url);
    if (fromJson) return { grade: fromJson, source: 'json' };
  }
  const fromDom = parseGradedDom(doc, url);
  return fromDom ? { grade: fromDom, source: 'dom' } : null;
}

/**
 * Lists the page images on a graded assessment page, in page order, each tagged with the
 * question it belongs to. Used by Archive (to build a PDF) and Study Tools (mistake notebook).
 * Position i in this list is page `i + 1` in QuestionResult.pageRefs.
 *
 * @param doc The rendered graded page.
 * @param result Optional result JSON (see parseGradedAssessment); supplies the page sizes.
 * @returns Page images in order; empty if none can be found.
 */
export function getGradedPageImages(doc: Document, result?: unknown): GradedPageImage[] {
  try {
    const sizes = result === undefined || result === null ? null : pageSizesFromResult(result);
    const out: GradedPageImage[] = [];
    let current = '';
    for (const container of doc.querySelectorAll('.cm-score .score-view__page-container')) {
      const labels = containerLabels(container);
      if (labels.length) current = labels[0]!.label;
      const src = pageImageSrc(container);
      if (!src) continue;
      const size = sizes?.get(imageKey(src)) ?? { width: 0, height: 0 };
      const mc = !!container.querySelector('img.cm-multiple-choice__scan');
      out.push({ questionLabel: current, url: src, width: size.width, height: size.height, ...(mc ? { multipleChoice: true } : {}) });
    }
    return out;
  } catch (err) {
    reportParseFailure('getGradedPageImages', err);
    return [];
  }
}

/**
 * The multiple-choice questions of a scanned test, one per row of the bubble sheet's overlay
 * (`fieldset.cm-multiple-choice__row`: legend "Question N", points received, and bubbles whose
 * input has `is-response` (bubbled) or `is-answer` (answer key)). Rows with no answer key are
 * unused rows on the sheet and are left out. From fixtures/assessment-graded-proctored.html.
 *
 * @returns In sheet order; empty if the page has no multiple-choice part.
 */
export function getMultipleChoiceResults(doc: Document): MultipleChoiceResult[] {
  try {
    const out: MultipleChoiceResult[] = [];
    for (const row of doc.querySelectorAll('.cm-score fieldset.cm-multiple-choice__row')) {
      const n = /(\d+)/.exec(row.querySelector('legend')?.textContent ?? '');
      if (!n) continue;
      const letters = (cls: string) =>
        [...row.querySelectorAll(`input.${cls}`)]
          .map((i) => i.closest('label')?.querySelector('.bubble-label__text')?.textContent?.trim() ?? '')
          .filter((l) => /^[A-Z]$/.test(l));
      const answer = letters('is-answer');
      if (!answer.length) continue;
      const pts = Number(row.querySelector('.question-points__points-received')?.textContent?.trim());
      out.push({
        number: Number(n[1]),
        points: Number.isFinite(pts) ? pts : null,
        response: letters('is-response'),
        answer,
        correct: row.classList.contains('is-correct'),
      });
    }
    return out;
  } catch (err) {
    reportParseFailure('getMultipleChoiceResults', err);
    return [];
  }
}

/**
 * The grader's marks on each page, one list per page in the same order as getGradedPageImages():
 * ink and ticks (`svg.freeform-annotations path`, skipping the `.delete-path` copies Crowdmark
 * keeps for its eraser) and text comments (`.comment-annotations .cm-comment`, positioned by
 * their `left`/`top` %). Used by Archive to draw them onto the PDF pages.
 *
 * @param doc The rendered graded page.
 * @returns One (possibly empty) list per page image; empty if none can be found.
 */
export function getGradedPageMarks(doc: Document): GradedPageMark[][] {
  try {
    const out: GradedPageMark[][] = [];
    for (const container of doc.querySelectorAll('.cm-score .score-view__page-container')) {
      if (!pageImageSrc(container)) continue;
      const marks: GradedPageMark[] = [];
      for (const svg of container.querySelectorAll('.score-view__page svg.freeform-annotations')) {
        const viewBox = (svg.getAttribute('viewBox') ?? '').trim().split(/[\s,]+/).map(Number);
        const viewBoxWidth = viewBox.length === 4 && viewBox[2]! > 0 ? viewBox[2]! : 0;
        if (!viewBoxWidth) continue;
        for (const path of svg.querySelectorAll('path')) {
          if (path.classList.contains('delete-path')) continue;
          const d = path.getAttribute('d')?.trim();
          if (!d) continue;
          const colour = [...path.classList].find((c) => c !== 'freeform-annotation');
          marks.push({ kind: 'path', d, viewBoxWidth, ...(colour ? { colour } : {}) });
        }
      }
      for (const comment of container.querySelectorAll('.comment-annotations .cm-comment')) {
        const text = (comment.querySelector('.processed-text')?.textContent ?? '').replace(/\s+/g, ' ').trim();
        const xPercent = stylePercent(comment, 'left');
        const yPercent = stylePercent(comment, 'top');
        if (text && xPercent >= 0 && yPercent >= 0) marks.push({ kind: 'comment', xPercent, yPercent, text });
      }
      out.push(marks);
    }
    return out;
  } catch (err) {
    reportParseFailure('getGradedPageMarks', err);
    return [];
  }
}

/**
 * Lists the graded assessments linked from a course page
 * (`/student/courses/<course-slug>`), so Archive can visit them one by one.
 * Includes only rows that show a released score (a percentage in the last, "Score", column).
 * The course page does not say whether an assessment is timed: whoever opens these links must
 * still run the timed check on each page.
 *
 * @param doc The rendered course page.
 * @returns One entry per graded assessment, in page order; empty if none.
 */
export function listCourseGradedAssessments(doc: Document): GradedAssessmentLink[] {
  try {
    const out: GradedAssessmentLink[] = [];
    const seen = new Set<string>();
    for (const row of doc.querySelectorAll('table.student-assessment-list__table tbody tr')) {
      const cells = row.querySelectorAll(':scope > td');
      if (cells.length < 2) continue;
      const href = cells[0]!.querySelector('a[href]')?.getAttribute('href');
      if (!href) continue;
      const id = assessmentIdFromUrl(new URL(href, ORIGIN).href);
      if (!id || seen.has(id)) continue;
      const score = (cells[cells.length - 1]!.textContent ?? '').trim();
      if (!/^\d+(\.\d+)?\s*%$/.test(score)) continue;
      seen.add(id);
      out.push({ assessmentId: id, url: assessmentUrl(id) });
    }
    return out;
  } catch (err) {
    reportParseFailure('listCourseGradedAssessments', err);
    return [];
  }
}

// ---------------------------------------------------------------------------------------------
// JSON: GET /api/v1/student/results/<uuid> (a JSON:API document; see docs/crowdmark-structure.md)
// ---------------------------------------------------------------------------------------------

interface ApiRecord {
  type: string;
  id: string;
  attributes?: Record<string, unknown>;
  relationships?: Record<string, { data?: unknown } | null | undefined>;
}

function isRecord(v: unknown): v is ApiRecord {
  return !!v && typeof v === 'object' && typeof (v as ApiRecord).type === 'string' && (v as ApiRecord).id != null;
}

function relId(rec: ApiRecord | undefined, name: string): string | null {
  const data = rec?.relationships?.[name]?.data as { id?: unknown } | null | undefined;
  return data && data.id != null ? String(data.id) : null;
}

function num(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v === 'string' && v.trim() !== '') {
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function str(v: unknown): string | null {
  return typeof v === 'string' ? v : null;
}

function asDocument(body: unknown): { data?: unknown; included?: unknown } | null {
  const doc = typeof body === 'string' ? (JSON.parse(body) as unknown) : body;
  return doc && typeof doc === 'object' ? (doc as { data?: unknown; included?: unknown }) : null;
}

/** Pages of a result document, sorted as the graded page shows them (by page number). */
function sortedPages(included: ApiRecord[]): ApiRecord[] {
  return included
    .filter((r) => r.type === 'exam-pages')
    .map((r) => ({ r, n: num(r.attributes?.number) ?? Number.MAX_SAFE_INTEGER }))
    .sort((a, b) => a.n - b.n)
    .map((x) => x.r);
}

/**
 * Parses the result JSON into a GradedAssessment. Returns null if it isn't a result document,
 * isn't for the assessment in `url`, or can't be read.
 */
export function parseStudentResult(body: unknown, url: string): GradedAssessment | null {
  const id = assessmentIdFromUrl(url);
  if (!id) return null;
  try {
    const doc = asDocument(body);
    const exam = doc?.data;
    if (!isRecord(exam) || exam.type !== 'exams' || !Array.isArray(doc!.included)) return null;
    const included = doc!.included.filter(isRecord);
    const master = included.find((r) => r.type === 'exam-masters' && r.id === relId(exam, 'exam-master'));
    if (!master || master.id !== id) return null; // another assessment's result

    const course = relId(master, 'course');
    const title = str(master.attributes?.title)?.trim();
    const score = num(exam.attributes?.['total-after-penalty']) ?? num(exam.attributes?.total);
    const outOf = num(master.attributes?.['total-points']);
    if (!course || !title || score === null || outOf === null) {
      reportParseFailure('parseStudentResult', 'missing course, title or totals');
      return null;
    }

    // Each page record's 1-based slot in display order. Crowdmark's own numbers only set the order:
    // they can start at 2 (a test's cover page isn't shown) or skip. Ownership is worked out over
    // every slot, then turned into picture positions (see shownAt) so blank pages shift nothing.
    const pages = sortedPages(included);
    const position = new Map(pages.map((p, i) => [p.id, i + 1]));
    // pageRefs count only pages with a picture, exactly as the graded page (and getGradedPageImages)
    // shows them. A page with no scan (an unanswered question, W1/W2-style) has no position.
    const shownAt = new Map<number, number>();
    pages.forEach((p, i) => {
      if (str(p.attributes?.url)) shownAt.set(i + 1, shownAt.size + 1);
    });
    // Scanned bubble sheets ("is-omr"). The MATH 137 Midterm links its multiple-choice question to
    // no page at all, so this is how that question gets its sheet.
    const omrPages = pages.map((p, i) => (p.attributes?.['is-omr'] === true ? i + 1 : null)).filter((n): n is number => n !== null);
    const toShown = (slots: number[]) => slots.map((s) => shownAt.get(s)).filter((n): n is number => n !== undefined);
    const pageByMasterPage = new Map<string, string>();
    for (const p of pages) {
      const mp = relId(p, 'exam-master-page');
      if (mp && !pageByMasterPage.has(mp)) pageByMasterPage.set(mp, p.id);
    }

    const byType = (type: string) => new Map(included.filter((r) => r.type === type).map((r) => [r.id, r]));
    const masterQuestions = byType('exam-master-questions');
    const evaluations = byType('evaluations');
    const mcGradings = byType('multiple-choice-grading');
    const examQuestions = byType('exam-questions');
    const comments = included.filter((r) => r.type === 'annotations' && r.attributes?.type === 'CommentAnnotation');

    const order = exam.relationships?.['exam-questions']?.data;
    const questionRecs = (Array.isArray(order) ? order.map((d) => String((d as { id?: unknown }).id)) : [...examQuestions.keys()])
      .map((q) => examQuestions.get(q))
      .filter((q): q is ApiRecord => !!q);

    // Where each question starts: an at-home question is anchored to its uploaded page; a
    // proctored one sits on a template ("exam-master") page, matched to the scanned page.
    const starts = questionRecs.map((q) => {
      const anchored = relId(q, 'anchored-to-exam-page');
      if (anchored && position.has(anchored)) return position.get(anchored)!;
      const mp = relId(masterQuestions.get(relId(q, 'exam-master-question') ?? ''), 'exam-master-page');
      const page = mp ? pageByMasterPage.get(mp) : undefined;
      return page ? position.get(page)! : null;
    });
    const startPages = [...new Set(starts.filter((s): s is number => s !== null))].sort((a, b) => a - b);

    const questions: QuestionResult[] = [];
    questionRecs.forEach((q, i) => {
      const label = str(q.attributes?.label)?.trim();
      if (!label) return;
      const max = num(masterQuestions.get(relId(q, 'exam-master-question') ?? '')?.attributes?.points) ?? 0;
      const evalId = q.attributes?.['primary-evaluation-id'];
      const evaluation = evalId != null ? evaluations.get(String(evalId)) : undefined;
      // Multiple choice also has a grading with per-bubble points; its evaluation has the total.
      const mc = evalId != null ? mcGradings.get(String(evalId)) : undefined;
      // "Page 15: Not graded" is listed as a zero-point question without an evaluation. Skip it.
      if (!evaluation && !mc && max === 0) return;
      const earned = evaluation ? num(evaluation.attributes?.points) : mc ? sumGrades(mc.attributes?.grades) : null;

      // A question owns its start page and the pages up to the next question's start page.
      const start = starts[i];
      const pageRefs: number[] = [];
      if (start != null) {
        const next = startPages.find((s) => s > start) ?? pages.length + 1;
        for (let p = start; p < next; p++) pageRefs.push(p);
      } else if (mc) pageRefs.push(...omrPages);
      const shown = toShown(pageRefs);

      const text = comments
        .filter((c) => relId(c, 'exam-question') === q.id)
        .map((c) => {
          const meta = (c.attributes?.metadata ?? {}) as Record<string, unknown>;
          return {
            page: position.get(relId(c, 'exam-page') ?? '') ?? 0,
            y: num(meta.y) ?? 0,
            text: (str(meta.text) ?? '').replace(/\s+/g, ' ').trim(),
          };
        })
        .filter((c) => c.text)
        .sort((a, b) => a.page - b.page || a.y - b.y)
        .map((c) => c.text);

      questions.push({ label, score: earned, outOf: max, comments: text, pageRefs: shown });
    });

    return {
      assessmentId: id,
      course,
      title,
      score,
      outOf,
      returnedAt: str(master.attributes?.['marks-sent-at']) ?? new Date().toISOString(),
      url: assessmentUrl(id),
      questions,
    };
  } catch (err) {
    reportParseFailure('parseStudentResult', err);
    return null;
  }
}

/** Total of a multiple-choice grading's `grades` ({"0": 0, "1": 2, "17": null, ...}). */
function sumGrades(grades: unknown): number | null {
  if (!grades || typeof grades !== 'object') return null;
  const values = Object.values(grades as Record<string, unknown>).map(num).filter((n): n is number => n !== null);
  return values.length ? values.reduce((a, b) => a + b, 0) : null;
}

function pageSizesFromResult(body: unknown): Map<string, { width: number; height: number }> | null {
  try {
    const doc = asDocument(body);
    if (!Array.isArray(doc?.included)) return null;
    const sizes = new Map<string, { width: number; height: number }>();
    for (const p of doc.included.filter(isRecord)) {
      const url = p.type === 'exam-pages' ? str(p.attributes?.url) : null;
      if (url) sizes.set(imageKey(url), { width: num(p.attributes?.width) ?? 0, height: num(p.attributes?.height) ?? 0 });
    }
    return sizes;
  } catch {
    return null;
  }
}

/** Identifies a page image by its `/exam_pages/<id>`, ignoring the expiring signature query. */
function imageKey(url: string): string {
  const path = url.split(/[?#]/)[0]!;
  return /\/exam_pages\/([^/]+)$/.exec(path)?.[1] ?? path;
}

// ---------------------------------------------------------------------------------------------
// DOM: the rendered graded page (`.cm-score`)
// ---------------------------------------------------------------------------------------------

interface DomLabel {
  label: string;
  /** Earned points as shown; null when not shown or not a number. */
  score: number | null;
  /** Maximum as shown ("4.5 / 5"); null when the page doesn't show it (proctored pages). */
  outOf: number | null;
  notGraded: boolean;
  /** Vertical position of the label on its page in % (proctored anchors), else -1. */
  top: number;
}

/** Parses a number as Crowdmark prints it ("4.5", "−0.5" with a Unicode minus). */
function domNumber(text: string | null | undefined): number | null {
  if (!text) return null;
  const t = text.replace(/[\u2212\u2013\u2014]/g, '-').replace(/\s+/g, '');
  return /^-?\d+(\.\d+)?$/.test(t) ? Number(t) : null;
}

function stylePercent(el: Element, prop: 'top' | 'left'): number {
  const m = new RegExp(`(?:^|;)\\s*${prop}\\s*:\\s*(-?[\\d.]+)%`).exec(el.getAttribute('style') ?? '');
  return m ? Number(m[1]) : -1;
}

/** Question labels that start in this page container. */
function containerLabels(container: Element): DomLabel[] {
  const out: DomLabel[] = [];
  // At-home: `.score-view__assigned-question` with `h3.question-label` and "4.5 / 5".
  for (const block of container.querySelectorAll('.score-view__assigned-question')) {
    const label = block.querySelector('h3.question-label')?.textContent?.trim();
    if (!label) continue;
    const points = block.querySelector('.score-view__points-indicator')?.textContent ?? '';
    const m = /^\s*(\S*)\s*\/\s*(\S+)\s*$/.exec(points);
    out.push({ label, score: m ? domNumber(m[1]) : null, outOf: m ? domNumber(m[2]) : null, notGraded: false, top: -1 });
  }
  // Proctored: `.page__question-anchor` (`.cm-label`, `.cm-points`), positioned on the page.
  for (const anchor of container.querySelectorAll('.page__question-anchor')) {
    const label = anchor.querySelector('.cm-label')?.textContent?.trim();
    if (!label) continue;
    out.push({
      label,
      score: domNumber(anchor.querySelector('.cm-points')?.textContent),
      outOf: null,
      notGraded: anchor.classList.contains('not-graded'),
      top: stylePercent(anchor, 'top'),
    });
  }
  return out;
}

/** The page image in a page container (normal page or multiple-choice scan), or null. */
function pageImageSrc(container: Element): string | null {
  const img = container.querySelector('.score-view__page img.cm-aspect-img, .score-view__page img.cm-multiple-choice__scan');
  const src = img?.getAttribute('src');
  return src && /\/exam_pages\//.test(src) ? src : null;
}

/**
 * The graded page's Nth picture (1-based, as in QuestionResult.pageRefs), so Ask AI can scroll to
 * it. Null if there is no such picture.
 */
export function gradedPageElement(doc: Document, n: number): Element | null {
  const withPicture = [...doc.querySelectorAll('.cm-score .score-view__page-container')].filter((c) => pageImageSrc(c));
  return withPicture[n - 1] ?? null;
}

/** True once the page shows Crowdmark's "My score" result view. */
export function isGradedPage(doc: Document): boolean {
  return !!doc.querySelector('.cm-score .total-score__total-points');
}

function parseGradedDom(doc: Document, url: string): GradedAssessment | null {
  const id = assessmentIdFromUrl(url);
  if (!id || !isGradedPage(doc)) return null; // not a graded page, or not rendered yet
  try {
    const root = doc.querySelector('.cm-score')!;
    const totalText = (root.querySelector('.total-score__total-points')?.textContent ?? '').replace(/\s+/g, '');
    const total = /^\(?(\d+(?:\.\d+)?)\/(\d+(?:\.\d+)?)\)?$/.exec(totalText);
    const title = root.querySelector('header h1')?.textContent?.replace(/\s+/g, ' ').trim();
    const back =
      root.querySelector('a.cm-assignment__header-back-link')?.getAttribute('href') ??
      doc.querySelector('a.breadcrumb--course-name')?.getAttribute('href');
    const course = back ? COURSE_PATH.exec(new URL(back, ORIGIN).pathname)?.[1] : undefined;
    if (!total || !title || !course) {
      reportParseFailure('parseGradedAssessment', 'missing total, title or course link');
      return null;
    }

    type Q = QuestionResult & { notGraded: boolean };
    const questions: Q[] = [];
    let current: Q | null = null;
    let position = 0;

    for (const container of root.querySelectorAll('.score-view__page-container')) {
      const labels = containerLabels(container);
      let onPage: { q: Q; top: number }[];
      if (labels.length) {
        onPage = labels.map((l) => {
          const q: Q = {
            label: l.label,
            score: l.notGraded ? null : l.score,
            outOf: l.outOf ?? 0,
            comments: [],
            pageRefs: [],
            notGraded: l.notGraded,
          };
          questions.push(q);
          return { q, top: l.top };
        });
        current = onPage[onPage.length - 1]!.q;
      } else {
        onPage = current ? [{ q: current, top: -1 }] : [];
      }
      if (!pageImageSrc(container)) continue;
      position++;
      for (const { q } of onPage) q.pageRefs.push(position);
      if (!onPage.length) continue;

      // Comments top to bottom. On a page shared by several questions, a comment belongs to the
      // last question label above it (the labels are positioned on the page like the comments).
      const comments = [...container.querySelectorAll('.comment-annotations .cm-comment')]
        .map((c) => ({
          y: stylePercent(c, 'top'),
          text: (c.querySelector('.processed-text')?.textContent ?? '').replace(/\s+/g, ' ').trim(),
        }))
        .filter((c) => c.text)
        .sort((a, b) => a.y - b.y);
      for (const c of comments) {
        let owner = onPage[0]!.q;
        for (const { q, top } of onPage) if (top >= 0 && c.y >= 0 && top <= c.y) owner = q;
        owner.comments.push(c.text);
      }
    }

    return {
      assessmentId: id,
      course: decodeURIComponent(course),
      title,
      score: Number(total[1]),
      outOf: Number(total[2]),
      returnedAt: new Date().toISOString(),
      url: assessmentUrl(id),
      questions: questions.filter((q) => !q.notGraded).map(({ notGraded: _n, ...q }) => q),
    };
  } catch (err) {
    reportParseFailure('parseGradedAssessment', err);
    return null;
  }
}
