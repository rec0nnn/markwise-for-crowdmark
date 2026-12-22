// Parser for the assessment-page metadata request:
//   GET /api/v2/student/assignments?fields[exam-masters][]=...is-timed-enabled,timed-hours,timed-minutes...
//       &filter[exam-master-slug]=<slug>&include[]=course
// Verified against fixtures/api/assessment-w3.json.
//
// Markwise reads only the fields needed to decide whether the Submission Guard may run on this
// page. If the assessment is (or might be) timed, nothing else on the page is touched.

import { CROWDMARK_ORIGIN } from './api';
import { reportParseFailure } from './index';

export interface AssessmentInfo {
  slug: string;
  type: string;
  /** true = timed, false = definitely not timed. */
  timed: boolean;
  submitted: boolean;
}

/** Returns the exam-master slug if the URL is the assessment-page metadata request. */
export function assessmentInfoSlug(rawUrl: string): string | null {
  try {
    const url = new URL(rawUrl, CROWDMARK_ORIGIN);
    if (url.origin !== CROWDMARK_ORIGIN || url.pathname !== '/api/v2/student/assignments') return null;
    const slug = url.searchParams.get('filter[exam-master-slug]');
    return slug && /^[a-z0-9][a-z0-9-]*$/i.test(slug) ? slug : null;
  } catch {
    return null;
  }
}

type Json = Record<string, unknown>;
const isObj = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v);

export function parseAssessmentInfo(body: unknown, slug: string): AssessmentInfo | null {
  const fail = () => {
    reportParseFailure('assessment-info');
    return null;
  };
  if (!isObj(body) || !Array.isArray(body.data) || !Array.isArray(body.included)) return fail();
  const master = body.included.find((x) => isObj(x) && x.type === 'exam-masters' && x.id === slug);
  if (!isObj(master) || !isObj(master.attributes)) return fail();
  const a = master.attributes;
  if (typeof a.type !== 'string') return fail();
  // These fields are present (null when off) on real pages. If they're missing, the API changed:
  // treat as timed so Markwise stays out of the way.
  if (!('is-timed-enabled' in a) || !('timed-hours' in a) || !('timed-minutes' in a)) return fail();
  const timed = isTimed(a);
  const assignment = body.data.find((d) => isObj(d) && d.type === 'assignments');
  const submitted = isObj(assignment) && isObj(assignment.attributes) && !!assignment.attributes['submitted-at'];
  return { slug, type: a.type, timed, submitted };
}

/**
 * The timed rule, given an exam master's attributes (with the three timed fields present).
 * Crowdmark's switch decides when it's set: `is-timed-enabled: false` is untimed even with a
 * leftover time limit (real case: W1, "timed-hours": 1 with timing off). When the switch isn't set
 * (null), any time limit counts as timed, and an unreadable one does too.
 */
export function isTimed(a: Record<string, unknown>): boolean {
  if (a['is-timed-enabled'] === true) return true;
  if (a['is-timed-enabled'] === false) return false;
  const hours = Number(a['timed-hours'] ?? 0);
  const minutes = Number(a['timed-minutes'] ?? 0);
  return hours > 0 || minutes > 0 || Number.isNaN(hours + minutes);
}

/** The Guard runs only on untimed, student-uploaded assignments. */
export function guardEligible(info: AssessmentInfo | null | undefined): boolean {
  return !!info && !info.timed && info.type === 'ExamMaster::AtHome';
}
