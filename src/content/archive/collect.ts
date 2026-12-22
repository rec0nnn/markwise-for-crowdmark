// Reads what Archive needs from the rendered page, through Agent A's parsers only (every
// Crowdmark selector lives in src/content/crowdmark/). Light: safe to import from index.ts.
// Owner: Agent D.

import {
  getGradedPageImages,
  getGradedPageMarks,
  listCourseGradedAssessments,
  parseGradedAssessment,
  type GradedAssessmentLink,
  type GradedPageImage,
  type GradedPageMark,
} from '../crowdmark/graded';
import type { GradedAssessment } from '../../shared/types';
import { isAssessmentUrl } from './messages';

export interface GradedPage {
  assessment: GradedAssessment;
  images: GradedPageImage[];
  /** The grader's marks drawn over each page, same order as `images` (may be shorter or empty). */
  marks?: GradedPageMark[][];
}

/** The parsers are stubs until Agent A's work is merged: they throw NotImplementedError. */
export type ParserState<T> = { ok: true; value: T } | { ok: false; missing: boolean };

function attempt<T>(fn: () => T): ParserState<T> {
  try {
    return { ok: true, value: fn() };
  } catch (err) {
    return { ok: false, missing: err instanceof Error && err.name === 'NotImplementedError' };
  }
}

/** One read of the graded page. `missing` = the parsers aren't implemented yet. */
export function readGradedPage(doc: Document, url: string): ParserState<GradedPage | null> {
  const a = attempt(() => parseGradedAssessment(doc, url));
  if (!a.ok) return a;
  if (!a.value) return { ok: true, value: null };
  const imgs = attempt(() => getGradedPageImages(doc));
  if (!imgs.ok) return imgs;
  // Page images must be fully rendered (each <img> has its src) before we use them.
  if (imgs.value.length === 0 || imgs.value.some((i) => !i.url)) return { ok: true, value: null };
  const marks = attempt(() => getGradedPageMarks(doc));
  return {
    ok: true,
    value: { assessment: a.value, images: imgs.value, ...(marks.ok && marks.value.length === imgs.value.length ? { marks: marks.value } : {}) },
  };
}

/** The course page's graded assessments, limited to Crowdmark assessment URLs, de-duplicated. */
export function readCourseLinks(doc: Document): ParserState<GradedAssessmentLink[]> {
  const r = attempt(() => listCourseGradedAssessments(doc));
  if (!r.ok) return r;
  const seen = new Set<string>();
  const links = r.value.filter((l) => {
    if (!isAssessmentUrl(l.url) || seen.has(l.assessmentId)) return false;
    seen.add(l.assessmentId);
    return true;
  });
  return { ok: true, value: links };
}

export interface WaitOptions {
  timeoutMs: number;
  intervalMs?: number;
  signal?: AbortSignal;
}

/**
 * Crowdmark renders in the browser, so the content shows up some time after load. Polls `read`
 * until it gives a value, the parsers turn out to be missing, the time runs out or `signal`
 * aborts. Resolves to the value, or null.
 */
export function waitFor<T>(read: () => ParserState<T | null>, opts: WaitOptions): Promise<ParserState<T> | null> {
  const interval = opts.intervalMs ?? 1000;
  return new Promise((resolve) => {
    let done = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const finish = (v: ParserState<T> | null) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      clearTimeout(deadline);
      opts.signal?.removeEventListener('abort', onAbort);
      resolve(v);
    };
    const onAbort = () => finish(null);
    const deadline = setTimeout(() => finish(null), opts.timeoutMs);
    opts.signal?.addEventListener('abort', onAbort);
    if (opts.signal?.aborted) return finish(null);
    const tick = () => {
      const r = read();
      if (!r.ok) return finish(r);
      if (r.value !== null && r.value !== undefined) return finish({ ok: true, value: r.value });
      timer = setTimeout(tick, interval);
    };
    tick();
  });
}
