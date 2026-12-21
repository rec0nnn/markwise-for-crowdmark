// Parsers for the student's own GRADED assessment pages and graded course listings.
// Owner: Agent A (grade data). See AGENTS.md.
//
// Status: STUBS. Each function throws NotImplementedError until Agent A implements it against
// real captures in fixtures/ (never invented selectors). Once implemented they must follow the
// folder rules in ./index.ts: never throw on the page, call reportParseFailure() and return
// null on unexpected input, never read other students' data, never make network requests.
//
// What is already known from fixtures/assignment-graded.html + fixtures/api/student-result-w3.json:
//  - question labels: `h3.question-label` ("Q1(a)"); per-question blocks `.score-view__assigned-question`
//  - per-question points: `.score-view__points-indicator`; total: `.total-score__total-points`
//  - page images: `.score-view__page img`, `src` on assets.crowdmark.com `/exam_pages/` (signed,
//    expiring URLs; a different origin from app.crowdmark.com)
//  - grader text comments: `CommentAnnotation` annotations (only one in the current capture;
//    a capture with several comments is needed, see AGENTS.md "Fixtures needed")
//  - the page also loads GET /api/v1/student/results/<uuid> with all of the above as JSON.
//    main-world.iife.ts does NOT forward it today (assessment pages forward only the timed check).

import type { AssessmentId, GradedAssessment } from '../../shared/types';

export class NotImplementedError extends Error {
  constructor(what: string) {
    super(`${what} is not implemented yet`);
    this.name = 'NotImplementedError';
  }
}

/** One page image of a graded assessment, as shown on its graded page. */
export interface GradedPageImage {
  /** Label of the question the page belongs to, e.g. "Q1(a)". */
  questionLabel: string;
  /** Image URL as on the page. Signed and short-lived: use it right away, never store it. */
  url: string;
  /** Natural size in px, from Crowdmark's page metadata (0 if unknown). */
  width: number;
  height: number;
}

/** One graded assessment linked from a course page. */
export interface GradedAssessmentLink {
  assessmentId: AssessmentId;
  /** Absolute URL of the assessment page. */
  url: string;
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
 * @returns The graded assessment, or null if the page is not a graded result page or can't be
 *          read (after calling reportParseFailure).
 * @throws NotImplementedError until implemented.
 */
export function parseGradedAssessment(doc: Document, url: string): GradedAssessment | null {
  void doc;
  void url;
  throw new NotImplementedError('parseGradedAssessment');
}

/**
 * Lists the page images on a graded assessment page, in page order, each tagged with the
 * question it belongs to. Used by Archive (to build a PDF) and Study Tools (mistake notebook).
 *
 * @param doc The rendered graded page.
 * @returns Page images in order; empty if none can be found.
 * @throws NotImplementedError until implemented.
 */
export function getGradedPageImages(doc: Document): GradedPageImage[] {
  void doc;
  throw new NotImplementedError('getGradedPageImages');
}

/**
 * Lists the graded assessments linked from a course page
 * (`/student/courses/<course-slug>`), so Archive can visit them one by one.
 * Includes only assessments that show a released grade. The course page does not say whether an
 * assessment is timed: whoever opens these links must still run the timed check on each page.
 *
 * @param doc The rendered course page.
 * @returns One entry per graded assessment; empty if none.
 * @throws NotImplementedError until implemented.
 */
export function listCourseGradedAssessments(doc: Document): GradedAssessmentLink[] {
  void doc;
  throw new NotImplementedError('listCourseGradedAssessments');
}
