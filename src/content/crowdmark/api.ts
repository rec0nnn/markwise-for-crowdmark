// Parsers for JSON that Crowdmark's own pages load (JSON:API, /api/v2).
// Verified against fixtures/api/*.json. See fixtures/NOTES.md for field meanings.
// These functions never throw: on unexpected input they report and return null.

import type { CourseInfo } from '../../shared/types';
import type { SeenAssessment } from '../../shared/merge';
import { parseIso } from '../../shared/time';
import { reportParseFailure } from './index';

export const CROWDMARK_ORIGIN = 'https://app.crowdmark.com';

export type ApiKind = 'courses' | 'course' | 'course-assignments' | 'submission-log';

export interface ClassifiedUrl {
  kind: ApiKind;
  courseSlug?: string;
  assignmentId?: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const SLUG = /^[a-z0-9][a-z0-9-]*$/i;

/**
 * Which Crowdmark API responses Markwise reads. Anything else is ignored.
 * Deliberately excludes the assessment-page request (filter[exam-master-slug]=...), so nothing
 * from an individual assessment page (which may be a timed test) is ever read in Phase 1.
 */
export function classifyApiUrl(rawUrl: string): ClassifiedUrl | null {
  let url: URL;
  try {
    url = new URL(rawUrl, CROWDMARK_ORIGIN);
  } catch {
    return null;
  }
  if (url.origin !== CROWDMARK_ORIGIN) return null;
  const path = url.pathname.replace(/\/+$/, '');

  if (path === '/api/v2/student/courses') return { kind: 'courses' };

  const course = /^\/api\/v2\/student\/courses\/([^/]+)$/.exec(path);
  if (course && SLUG.test(course[1]!)) return { kind: 'course', courseSlug: course[1]! };

  if (path === '/api/v2/student/assignments') {
    const courseSlug = url.searchParams.get('filter[course]');
    const hasOtherFilter = [...url.searchParams.keys()].some(
      (k) => k.startsWith('filter[') && k !== 'filter[course]',
    );
    if (courseSlug && SLUG.test(courseSlug) && !hasOtherFilter) {
      return { kind: 'course-assignments', courseSlug };
    }
  }

  // Loaded by the course page's "Show submission log" button.
  const log = /^\/api\/v1\/submission_logs\/([^/]+)$/.exec(path);
  if (log && UUID.test(log[1]!)) return { kind: 'submission-log', assignmentId: log[1]!.toLowerCase() };

  return null;
}

type Json = Record<string, unknown>;
const isObj = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown): string | null => (typeof v === 'string' && v !== '' ? v : null);

function parseCourse(d: unknown): CourseInfo | null {
  if (!isObj(d) || d.type !== 'courses' || !isObj(d.attributes)) return null;
  const slug = str(d.id);
  const name = str(d.attributes.name);
  return slug && name ? { slug, name } : null;
}

/** GET /api/v2/student/courses -> list of courses. */
export function parseCourseList(body: unknown): CourseInfo[] | null {
  if (!isObj(body) || !Array.isArray(body.data)) {
    reportParseFailure('courses');
    return null;
  }
  return body.data.map(parseCourse).filter((c): c is CourseInfo => c !== null);
}

/** GET /api/v2/student/courses/<slug> -> one course. */
export function parseCourseDetail(body: unknown): CourseInfo | null {
  const c = isObj(body) ? parseCourse(body.data) : null;
  if (!c) reportParseFailure('course');
  return c;
}

export function assessmentUrl(slug: string): string {
  return `${CROWDMARK_ORIGIN}/student/assessments/${encodeURIComponent(slug)}`;
}

/**
 * GET /api/v2/student/assignments?filter[course]=<slug> -> assessments with a due date.
 * Assessments without a due date (e.g. ExamMaster::Proctored, written in person) are skipped:
 * there is no deadline to track.
 */
export function parseCourseAssignments(
  body: unknown,
  courseSlug: string,
  courseName?: string,
): SeenAssessment[] | null {
  if (!isObj(body) || !Array.isArray(body.data)) {
    reportParseFailure('course-assignments');
    return null;
  }
  const masters = new Map<string, { title: string; type: string }>();
  for (const inc of Array.isArray(body.included) ? body.included : []) {
    if (isObj(inc) && inc.type === 'exam-masters' && isObj(inc.attributes)) {
      const id = str(inc.id);
      const title = str(inc.attributes.title);
      if (id && title) masters.set(id, { title, type: str(inc.attributes.type) ?? 'unknown' });
    }
  }

  const out: SeenAssessment[] = [];
  let malformed = 0;
  for (const d of body.data) {
    if (!isObj(d) || d.type !== 'assignments' || !isObj(d.attributes)) {
      malformed++;
      continue;
    }
    const a = d.attributes;
    const rel = isObj(d.relationships) ? d.relationships : {};
    const em = isObj(rel['exam-master']) && isObj(rel['exam-master'].data) ? rel['exam-master'].data : null;
    const slug = em ? str(em.id) : null;
    const id = str(d.id);
    const master = slug ? masters.get(slug) : undefined;
    if (!id || !slug || !master) {
      malformed++;
      continue;
    }
    const due = parseIso(a.due);
    if (!due) continue; // no deadline (proctored etc.)
    out.push({
      id,
      slug,
      courseSlug,
      courseName,
      title: master.title,
      kind: master.type,
      due: due.toISOString(),
      submittedAt: parseIso(a['submitted-at'])?.toISOString() ?? null,
      gradedAt: parseIso(a['marks-sent-at'])?.toISOString() ?? null,
      url: assessmentUrl(slug),
    });
  }
  if (malformed > 0) reportParseFailure('course-assignments', `${malformed} unreadable rows`);
  return out;
}
