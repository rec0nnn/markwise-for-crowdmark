// Records the student's own grade from a graded assessment page into storage (`grades`).
//
// Runs only on assessment pages the timed check has cleared (the feature registry guarantees
// it). It reads nothing until the page shows its "My score" view, so upload pages and pages
// still loading are left alone. It never adds anything to the page.
//
// Sources, best first (see src/content/crowdmark/graded.ts):
//  - the page's own result JSON, which main-world.iife.ts holds until this recorder asks for it
//    (window messages tagged `__markwise`; see the request in startRecorder),
//  - the rendered page, re-read (debounced) whenever it changes.

import { getItem, setItem } from '../../shared/storage';
import type { GradedAssessment } from '../../shared/types';
import { isStudentResultUrl, parseGradedPage, parseStudentResult } from '../crowdmark/graded';
import type { GradeSource } from '../crowdmark/graded';
import { mergeGrade } from './merge';

const TAG = '__markwise';
const DEBOUNCE_MS = 400;

export interface GradeStore {
  get(): Promise<Record<string, GradedAssessment> | undefined>;
  set(value: Record<string, GradedAssessment>): Promise<void>;
}

export const chromeGradeStore: GradeStore = {
  get: () => getItem('grades'),
  set: (value) => setItem('grades', value),
};

// Serialise read-modify-write updates from this tab.
let queue: Promise<unknown> = Promise.resolve();

/** Upserts one grade into the store. Resolves to the stored record (unchanged if nothing new). */
export function saveGrade(
  store: GradeStore,
  grade: GradedAssessment,
  source: GradeSource,
  now: () => string = () => new Date().toISOString(),
): Promise<GradedAssessment> {
  const task = queue.then(async () => {
    const all = (await store.get()) ?? {};
    const prev = all[grade.assessmentId];
    const merged = mergeGrade(prev, grade, source, now());
    if (merged !== prev) await store.set({ ...all, [grade.assessmentId]: merged });
    return merged;
  });
  queue = task.catch(() => {});
  return task;
}

export interface RecorderOptions {
  /** The assessment slug the registry cleared. Nothing is recorded for any other URL. */
  slug: string;
  doc?: Document;
  win?: Window;
  store?: GradeStore;
  debounceMs?: number;
}

export interface Recorder {
  stop(): void;
  /** Resolves after the pending check (for tests). */
  flush(): Promise<void>;
}

export function startRecorder(opts: RecorderOptions): Recorder {
  const doc = opts.doc ?? document;
  const win = opts.win ?? window;
  const store = opts.store ?? chromeGradeStore;
  const debounceMs = opts.debounceMs ?? DEBOUNCE_MS;

  let stopped = false;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let result: unknown;
  let pending: Promise<void> = Promise.resolve();

  const pageUrl = (): string | null => {
    const m = /^\/student\/assessments\/([^/]+)\/?$/.exec(win.location.pathname);
    let slug: string | null = null;
    try {
      slug = m ? decodeURIComponent(m[1]!) : null;
    } catch {
      slug = null;
    }
    return slug === opts.slug ? win.location.href : null;
  };

  const check = (): void => {
    timer = null;
    if (stopped) return;
    const url = pageUrl();
    if (!url) return; // navigated away; the registry will stop us
    const parsed = parseGradedPage(doc, url, result);
    if (!parsed) return;
    pending = saveGrade(store, parsed.grade, parsed.source).then(
      () => {},
      (err: unknown) => console.warn('[Markwise] could not save the grade', err),
    );
  };

  const schedule = (): void => {
    if (stopped) return;
    if (timer !== null) clearTimeout(timer);
    timer = setTimeout(check, debounceMs);
  };

  const onMessage = (event: MessageEvent): void => {
    try {
      if (event.source !== win || event.origin !== win.location.origin) return;
      const data = event.data as { [TAG]?: unknown; kind?: unknown; url?: unknown; body?: unknown } | null;
      if (!data || data[TAG] !== 1 || data.kind !== 'api-response') return;
      if (typeof data.url !== 'string' || typeof data.body !== 'string' || !isStudentResultUrl(data.url)) return;
      const url = pageUrl();
      if (!url) return;
      const body = JSON.parse(data.body) as unknown;
      if (!parseStudentResult(body, url)) return; // not this assessment's result
      result = body;
      schedule();
    } catch {
      // never throw on the page
    }
  };

  const observer = new MutationObserver(schedule);
  if (doc.body) observer.observe(doc.body, { childList: true, subtree: true, characterData: true });
  win.addEventListener('message', onMessage);
  // Ask the page-world hook for the result JSON it is holding for this page (and to pass on any
  // that loads later). It holds it until now because only now has the timed check cleared the page.
  try {
    win.postMessage({ [TAG]: 1, kind: 'request-results' }, win.location.origin);
  } catch {
    // ignore
  }
  schedule();

  return {
    stop() {
      stopped = true;
      if (timer !== null) clearTimeout(timer);
      timer = null;
      observer.disconnect();
      win.removeEventListener('message', onMessage);
    },
    async flush() {
      if (timer !== null) {
        clearTimeout(timer);
        check();
      }
      await pending;
    },
  };
}
