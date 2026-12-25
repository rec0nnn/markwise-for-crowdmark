// Course-page collector: when the student opens a course, fetch the graded results and
// submission logs Markwise doesn't have yet, so grades, grader comments and receipts appear
// without opening each assessment.
//
// Rules it keeps:
//  - Only the signed-in student's own data, from the same addresses Crowdmark's own pages load
//    (src/content/crowdmark/collect.ts). At most CONCURRENCY requests at once, each followed by a
//    short pause: lighter than a Crowdmark page load, which fires many requests in parallel.
//  - Before anything else about an assessment, the timed check: one request for the whole course
//    (the course page's own assignment list, with the timed fields), and the per-assessment
//    metadata request for any assessment that one doesn't settle. Timed, unknown or unreadable:
//    that assessment is skipped entirely.
//  - Only what is new or changed: a run on an up-to-date course makes no requests, except the timed
//    check when it has a timed assessment (which are timed isn't stored).
//  - Stops when the student leaves the course page, when the setting is off, and on the first
//    refusal (401/403/429) from Crowdmark.

import type { GradedAssessment, Receipt } from '../../shared/types';
import { parseAssessmentInfo } from '../crowdmark/assessment';
import {
  assessmentInfoUrl,
  courseTimedUrl,
  parseCourseTimed,
  studentResultUrl,
  submissionLogUrl,
  type CollectItem,
} from '../crowdmark/collect';
import { parseStudentResult } from '../crowdmark/graded';

/** Upper bound on requests in one run; the rest are picked up on the next visit. */
export const MAX_REQUESTS_PER_RUN = 100;
/** Requests in flight at once. */
export const CONCURRENCY = 3;
/** Pause before each worker's next request: 0.3 to 0.6 s. */
export const collectPause = (): number => 300 + Math.floor(Math.random() * 300);

export interface CollectPlan {
  /** Assessments whose result to fetch. */
  grades: CollectItem[];
  /** Assessments whose submission log to fetch. */
  receipts: CollectItem[];
}

export interface StoredState {
  grades: Record<string, GradedAssessment>;
  receipts: Record<string, Receipt>;
  collectGrades: boolean;
}

const RESUBMIT_TOLERANCE_MS = 60_000;

/** Whether the stored grade is missing or older than what the course page says. */
export function gradeNeedsFetch(item: CollectItem, stored: GradedAssessment | undefined): boolean {
  if (!item.marksSentAt || !item.scoreUuid) return false;
  if (!stored) return true;
  if (stored.returnedAt !== item.marksSentAt) return true; // remarked, or first seen from the DOM
  if (stored.questions.some((q) => q.outOf === 0 && q.score !== null)) return true; // read without JSON
  if (item.normalizedPoints !== null && stored.outOf > 0) {
    if (Math.abs(stored.score / stored.outOf - item.normalizedPoints) > 0.001) return true;
  }
  return false;
}

/** Whether the receipt is missing, still processing, or from an earlier submission. */
export function receiptNeedsFetch(item: CollectItem, stored: Receipt | undefined): boolean {
  if (!item.submittedAt) return false;
  if (!stored) return true;
  if (stored.status === 'processing' || stored.status === 'not-submitted') return true;
  const was = stored.submittedAt ? Date.parse(stored.submittedAt) : NaN;
  const now = Date.parse(item.submittedAt);
  return Number.isFinite(now) && (!Number.isFinite(was) || now - was > RESUBMIT_TOLERANCE_MS);
}

/**
 * What to fetch. `skip` are assessments already found timed (or unknown) while this page is open:
 * they're left out, so returning to the course doesn't check them again.
 */
export function planCollection(items: CollectItem[], state: StoredState, skip: ReadonlySet<string> = new Set()): CollectPlan {
  items = items.filter((i) => !skip.has(i.slug));
  return {
    grades: state.collectGrades ? items.filter((i) => gradeNeedsFetch(i, state.grades[i.slug])) : [],
    receipts: items.filter((i) => receiptNeedsFetch(i, state.receipts[i.assignmentId])),
  };
}

export class HttpError extends Error {
  constructor(readonly status: number) {
    super(`HTTP ${status}`);
    this.name = 'HttpError';
  }
}

export interface CollectDeps {
  /** GET a same-origin JSON URL with the student's session; throws HttpError on a non-2xx. */
  fetchJson(url: string, signal: AbortSignal): Promise<unknown>;
  /** Still on this course page, with the setting on. Checked before every request. */
  shouldContinue(): boolean;
  sleep(ms: number, signal: AbortSignal): Promise<void>;
  pauseMs(): number;
  saveGrade(grade: GradedAssessment): Promise<void>;
  saveReceipt(assignmentId: string, body: unknown): Promise<void>;
}

export interface CollectResult {
  requests: number;
  grades: number;
  receipts: number;
  skippedTimed: string[];
  stoppedBecause?: 'left-page' | 'refused' | 'limit' | 'aborted';
}

class Stop extends Error {
  constructor(readonly why: NonNullable<CollectResult['stoppedBecause']>) {
    super(why);
  }
}

export interface RunOptions {
  /** The course slug: lets one request do the timed check for every assessment in it. */
  course?: string;
}

export async function runCollection(
  plan: CollectPlan,
  deps: CollectDeps,
  signal: AbortSignal,
  opts: RunOptions = {},
): Promise<CollectResult> {
  const result: CollectResult = { requests: 0, grades: 0, receipts: 0, skippedTimed: [] };
  const bySlug = new Map<string, { item: CollectItem; grade: boolean; receipt: boolean }>();
  for (const i of plan.grades) bySlug.set(i.slug, { item: i, grade: true, receipt: false });
  for (const i of plan.receipts) {
    const e = bySlug.get(i.slug);
    if (e) e.receipt = true;
    else bySlug.set(i.slug, { item: i, grade: false, receipt: true });
  }
  if (bySlug.size === 0) return result;

  let stopped: Stop | null = null;
  const get = async (url: string, pause: boolean): Promise<unknown> => {
    if (stopped) throw stopped;
    if (signal.aborted) throw new Stop('aborted');
    if (!deps.shouldContinue()) throw new Stop('left-page');
    if (pause) {
      try {
        await deps.sleep(deps.pauseMs(), signal);
      } catch {
        throw new Stop('aborted');
      }
      if (stopped) throw stopped;
      if (!deps.shouldContinue()) throw new Stop('left-page');
    }
    if (result.requests >= MAX_REQUESTS_PER_RUN) throw new Stop('limit');
    result.requests++;
    try {
      return await deps.fetchJson(url, signal);
    } catch (err) {
      if (signal.aborted) throw new Stop('aborted');
      if (err instanceof HttpError && [401, 403, 429].includes(err.status)) throw new Stop('refused');
      throw err;
    }
  };

  try {
    // 1. Timed check for the whole course in one request. Assessments it doesn't settle are
    //    checked one by one below; until a check says "not timed", nothing else is requested.
    let timed = new Map<string, boolean>();
    if (opts.course) {
      try {
        timed = parseCourseTimed(await get(courseTimedUrl(opts.course), false));
      } catch (err) {
        if (err instanceof Stop) throw err;
      }
    }

    // 2. Each assessment: (its own timed check if needed,) result, log. A few at a time.
    const queue = [...bySlug.values()];
    const worker = async (first: boolean) => {
      let pause = !first || result.requests > 0;
      const next = () => {
        const p = pause;
        pause = true;
        return p;
      };
      for (let job = queue.shift(); job; job = queue.shift()) {
        const { item, grade, receipt } = job;
        let isTimed = timed.get(item.slug);
        if (isTimed === undefined) {
          try {
            const info = parseAssessmentInfo(await get(assessmentInfoUrl(item.slug), next()), item.slug);
            isTimed = !info || info.timed;
          } catch (err) {
            if (err instanceof Stop) throw err;
            isTimed = true;
          }
        }
        if (isTimed) {
          result.skippedTimed.push(item.slug);
          continue;
        }
        if (grade && item.scoreUuid) {
          try {
            const body = await get(studentResultUrl(item.scoreUuid), next());
            const parsed = parseStudentResult(body, `https://app.crowdmark.com/student/assessments/${encodeURIComponent(item.slug)}`);
            if (parsed) {
              await deps.saveGrade(parsed);
              result.grades++;
            }
          } catch (err) {
            if (err instanceof Stop) throw err;
          }
        }
        if (receipt) {
          try {
            await deps.saveReceipt(item.assignmentId, await get(submissionLogUrl(item.assignmentId), next()));
            result.receipts++;
          } catch (err) {
            if (err instanceof Stop) throw err;
          }
        }
      }
    };
    const workers = Array.from({ length: Math.min(CONCURRENCY, bySlug.size) }, (_, i) =>
      worker(i === 0).catch((err: unknown) => {
        if (err instanceof Stop) stopped ??= err;
        else throw err;
      }),
    );
    await Promise.all(workers);
    if (stopped) throw stopped;
  } catch (err) {
    if (err instanceof Stop) result.stoppedBecause = err.why;
    else throw err;
  }
  return result;
}

/** Browser fetch: same origin, the student's own session cookie, JSON:API accept header. */
export async function fetchCrowdmarkJson(url: string, signal: AbortSignal): Promise<unknown> {
  const res = await fetch(url, {
    method: 'GET',
    credentials: 'same-origin',
    headers: { Accept: 'application/vnd.api+json, application/json' },
    signal,
  });
  if (!res.ok) throw new HttpError(res.status);
  return res.json();
}

export const sleep = (ms: number, signal: AbortSignal): Promise<void> =>
  new Promise((resolve, reject) => {
    if (signal.aborted) return reject(new DOMException('Aborted', 'AbortError'));
    const t = setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(t);
      reject(new DOMException('Aborted', 'AbortError'));
    };
    signal.addEventListener('abort', onAbort, { once: true });
  });
