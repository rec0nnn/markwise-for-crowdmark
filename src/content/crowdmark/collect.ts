// What a course page tells Markwise about the student's own graded and submitted work, and the
// three Crowdmark addresses the course-page collector requests (src/content/collect/).
//
// Built from fixtures/api/student-assignments-*.json: every assignment there carries
// `marks-sent-at`, `score-uuid` (the id of /api/v1/student/results/<uuid>, see
// student-result-w3.json) and `submitted-at`; the assignment's own id is the id of its
// submission log (/api/v1/submission_logs/<id>, see submission-log-*.json).
//
// Folder rules (./index.ts): never throw, report parse failures, read only the student's own data.

import { reportParseFailure } from './index';
import { CROWDMARK_ORIGIN } from './api';

export interface CollectItem {
  /** Exam-master slug (AssessmentId). */
  slug: string;
  /** Assignment id: also the submission log's id. */
  assignmentId: string;
  /** Id of the student's result; null until graded. */
  scoreUuid: string | null;
  /** When marks were released; null until graded. */
  marksSentAt: string | null;
  /** Score as a fraction 0..1, as the course page shows it; null if not graded. */
  normalizedPoints: number | null;
  submittedAt: string | null;
}

type Json = Record<string, unknown>;
const isObj = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v : null);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SLUG = /^[a-z0-9][a-z0-9-]*$/i;

/** GET /api/v2/student/assignments?filter[course]=<slug> -> one item per assessment. */
export function parseCollectList(body: unknown): CollectItem[] | null {
  if (!isObj(body) || !Array.isArray(body.data)) {
    reportParseFailure('collect-list');
    return null;
  }
  const out: CollectItem[] = [];
  for (const d of body.data) {
    if (!isObj(d) || d.type !== 'assignments' || !isObj(d.attributes)) continue;
    const a = d.attributes;
    const rel = isObj(d.relationships) ? d.relationships : {};
    const em = isObj(rel['exam-master']) && isObj(rel['exam-master'].data) ? rel['exam-master'].data : null;
    const slug = em ? str(em.id) : null;
    const assignmentId = str(d.id);
    if (!slug || !SLUG.test(slug) || !assignmentId) continue;
    const scoreUuid = str(a['score-uuid']);
    const np = Number(a['normalized-points']);
    const marksSentAt = str(a['marks-sent-at']);
    out.push({
      slug,
      assignmentId,
      scoreUuid: scoreUuid && UUID.test(scoreUuid) ? scoreUuid : null,
      marksSentAt,
      normalizedPoints: marksSentAt && a['normalized-points'] != null && Number.isFinite(np) ? np : null,
      submittedAt: str(a['submitted-at']),
    });
  }
  return out;
}

const enc = encodeURIComponent;
const TIMED_FIELDS = ['type', 'title', 'is-timed-enabled', 'timed-hours', 'timed-minutes'];


/**
 * The timed-check request, the same one an assessment page makes for itself
 * (fixtures/api/assessment-w3.json; parsed by parseAssessmentInfo in ./assessment.ts).
 */
export function assessmentInfoUrl(slug: string): string {
  const fields = TIMED_FIELDS.map((f) => `fields[exam-masters][]=${enc(f)}`).join('&');
  return `${CROWDMARK_ORIGIN}/api/v2/student/assignments?${fields}&filter[exam-master-slug]=${enc(slug)}&include[]=course`;
}

/**
 * The course page's own assignment list (fixtures/api/student-assignments-*.json), asking also for
 * the timed fields, so one request settles the timed check for the whole course.
 */
export function courseTimedUrl(courseSlug: string): string {
  const fields = TIMED_FIELDS.map((f) => `fields[exam-masters][]=${enc(f)}`).join('&');
  return `${CROWDMARK_ORIGIN}/api/v2/student/assignments?${fields}&filter[course]=${enc(courseSlug)}`;
}

/**
 * Slug -> timed, for every exam master in the list whose timed fields are all there. Same rule as
 * parseAssessmentInfo (./assessment.ts): timed if enabled or any duration. Exam masters without the
 * fields are left out, so the caller checks them one by one. Never throws.
 */
export function parseCourseTimed(body: unknown): Map<string, boolean> {
  const out = new Map<string, boolean>();
  if (!isObj(body) || !Array.isArray(body.included)) return out;
  for (const inc of body.included) {
    if (!isObj(inc) || inc.type !== 'exam-masters' || !isObj(inc.attributes)) continue;
    const slug = str(inc.id);
    const a = inc.attributes;
    if (!slug || !('is-timed-enabled' in a) || !('timed-hours' in a) || !('timed-minutes' in a)) continue;
    const hours = Number(a['timed-hours'] ?? 0);
    const minutes = Number(a['timed-minutes'] ?? 0);
    out.set(slug, a['is-timed-enabled'] === true || hours > 0 || minutes > 0 || Number.isNaN(hours + minutes));
  }
  return out;
}

/** The student's own result (fixtures/api/student-result-*.json). */
export function studentResultUrl(scoreUuid: string): string {
  return `${CROWDMARK_ORIGIN}/api/v1/student/results/${enc(scoreUuid)}`;
}

/** The student's own submission log (fixtures/api/submission-log-*.json). */
export function submissionLogUrl(assignmentId: string): string {
  return `${CROWDMARK_ORIGIN}/api/v1/submission_logs/${enc(assignmentId)}`;
}
