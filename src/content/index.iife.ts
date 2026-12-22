// Content script for app.crowdmark.com (isolated world). The only code that touches Crowdmark pages.
//
// Receives copies of course-list / course-page API responses from main-world.iife.ts, parses
// them, and records assessments (Phase 1) and submission receipts (Phase 2) in storage.
// v1.1: on a course page it also fetches the student's missing graded results and submission
// logs, one at a time and after a timed check for each (./collect/index.ts).
// The only UI it injects is a red warning on course pages when a submission log shows a failed
// upload. Nothing is read or shown on assessment pages (see classifyApiUrl and main-world.iife.ts).

import { getItem, getSettings, onItemChanged, setItem } from '../shared/storage';
import { applyCourseNames, mergeAssessments, type SeenAssessment } from '../shared/merge';
import type { CourseInfo, Receipt } from '../shared/types';
import { formatDue, localTimeZone } from '../shared/time';
import {
  classifyApiUrl,
  parseCourseAssignments,
  parseCourseDetail,
  parseCourseList,
} from './crowdmark/api';
import { onParseFailure } from './crowdmark/index';
import { parseSubmissionLog } from './crowdmark/submission-log';
import { receiptNoticeAnchor, whenUploadBoxAppears } from './crowdmark/upload-page';
import { showBanner } from './ui/banner';
import { hideReceiptNotice, receiptNotice, showReceiptNotice } from './ui/receipt';
import { assessmentInfoSlug, guardEligible, parseAssessmentInfo, type AssessmentInfo } from './crowdmark/assessment';
import type { GuardHandle } from './guard/guard';
import { FEATURES } from './features/index';
import { FeatureRunner, pageContextFor } from './features/registry';
import { MSG_UPLOAD_FAILED, type UploadFailedMessage } from '../shared/messages';
import { parseCollectList } from './crowdmark/collect';
import { collectPause, fetchCrowdmarkJson, planCollection, runCollection, sleep as collectSleep } from './collect/index';
import { chromeGradeStore, saveGrade } from './grades/recorder';

type GuardModule = { startGuard: () => GuardHandle };

const TAG = '__markwise';

// ---- Extension reloaded or updated while this tab was open ----
// Chrome then cuts this copy of the content script off from the extension: every storage call
// throws "Extension context invalidated". The new version runs only after the tab reloads, so this
// copy stops itself (listeners, timers, collection) and says so once.
let shutDown: (() => void) | null = null;
const contextAlive = (): boolean => {
  try {
    return !!chrome.runtime?.id;
  } catch {
    return false;
  }
};
const isInvalidated = (err: unknown) => err instanceof Error && /Extension context invalidated/i.test(err.message);
function checkContext(): boolean {
  if (contextAlive()) return true;
  if (shutDown) {
    const stop = shutDown;
    shutDown = null;
    stop();
    console.info('[Markwise] Markwise was reloaded or updated. Reload this page to use the new version.');
  }
  return false;
}
function reportUpdateError(err: unknown): void {
  if (isInvalidated(err) || !contextAlive()) checkContext();
  else console.warn('[Markwise] update failed', err);
}

// Serialise storage writes from this tab so read-modify-write updates don't clobber each other.
let queue: Promise<void> = Promise.resolve();
function enqueue(task: () => Promise<void>): void {
  queue = queue.then(task).catch(reportUpdateError);
}
/** Like enqueue, but the caller can wait for (and see errors from) its own task. */
function enqueueAndWait(task: () => Promise<void>): Promise<void> {
  const run = queue.then(task);
  queue = run.catch(reportUpdateError);
  return run;
}

let parseFailed = false;
onParseFailure((where) => {
  parseFailed = true;
  enqueue(() => setItem('parseHealth', { ok: false, where, at: new Date().toISOString() }));
});

async function saveCourses(courses: CourseInfo[]): Promise<void> {
  const stored = { ...(await getItem('courses')) };
  for (const c of courses) stored[c.slug] = c;
  await setItem('courses', stored);
  const names = Object.fromEntries(Object.values(stored).map((c) => [c.slug, c.name]));
  const records = (await getItem('assessments')) ?? {};
  const updated = applyCourseNames(records, names);
  if (updated !== records) await setItem('assessments', updated);
}

async function saveAssessments(seen: SeenAssessment[]): Promise<void> {
  const now = new Date().toISOString();
  const records = (await getItem('assessments')) ?? {};
  await setItem('assessments', mergeAssessments(records, seen, now));
}

async function saveReceipt(assignmentId: string, body: unknown): Promise<void> {
  const parsed = parseSubmissionLog(body, assignmentId);
  if (!parsed) return;
  const record = (await getItem('assessments'))?.[assignmentId];
  const receipts = { ...(await getItem('receipts')) };
  const prev = receipts[assignmentId];
  const receipt: Receipt = {
    ...parsed,
    title: record?.title ?? prev?.title,
    courseName: record?.courseName ?? prev?.courseName,
    url: record?.url ?? prev?.url,
    savedAt: new Date().toISOString(),
  };
  receipts[assignmentId] = receipt;
  await setItem('receipts', receipts);

  const newestFailure = receipt.failures.at(-1)?.at;
  const knownFailure = prev?.failures.at(-1)?.at;
  if (newestFailure && newestFailure !== knownFailure) warnUploadFailed(receipt);
}

function warnUploadFailed(r: Receipt): void {
  const name = r.title ?? 'this assessment';
  const when = formatDue(new Date(r.failures.at(-1)!.at), localTimeZone());
  // Course pages only; never on an assessment page.
  if (location.pathname.startsWith('/student/courses')) {
    showBanner({
      tone: 'error',
      title: `Upload failed: ${name}`,
      body: `Crowdmark's log shows a failed upload at ${when} and nothing processed after it. Open the assessment, check every question has your pages, then submit again.`,
    });
  }
  const msg: UploadFailedMessage = { type: MSG_UPLOAD_FAILED, assignmentId: r.assignmentId };
  void chrome.runtime.sendMessage(msg).catch(() => {});
}

async function markSynced(): Promise<void> {
  const now = new Date().toISOString();
  await setItem('lastSyncedAt', now);
  if (!parseFailed) await setItem('parseHealth', { ok: true, at: now });
}

// ---- Submission Guard (Phase 3) ----
// Runs only on /student/assessments/<slug> pages whose metadata says the assessment is an
// untimed, student-upload one. Until that metadata has been seen, nothing happens.

const assessmentInfo = new Map<string, AssessmentInfo>();
let guard: { slug: string; handle: Promise<GuardHandle | null>; cancel(): void } | null = null;

function currentAssessmentSlug(): string | null {
  const m = /^\/student\/assessments\/([^/]+)\/?$/.exec(location.pathname);
  return m ? decodeURIComponent(m[1]!) : null;
}

async function loadGuard(): Promise<GuardHandle | null> {
  try {
    const mod = (await import(/* @vite-ignore */ chrome.runtime.getURL('guard/guard.js'))) as GuardModule;
    return mod.startGuard();
  } catch (err) {
    console.warn('[Markwise] could not load the Submission Guard', err);
    return null;
  }
}

function stopGuard(): void {
  if (!guard) return;
  guard.cancel();
  void guard.handle.then((h) => h?.stop());
  guard = null;
}

async function updateGuard(): Promise<void> {
  const slug = currentAssessmentSlug();
  const info = slug ? assessmentInfo.get(slug) : undefined;
  const wanted = !!slug && guardEligible(info) && (await getSettings()).guardEnabled;
  if (!wanted) {
    stopGuard();
    return;
  }
  if (guard?.slug === slug) return;
  stopGuard();
  // Load the Guard (pdf.js) only once the page shows an upload box: graded and closed assessments
  // never get one.
  const box = whenUploadBoxAppears();
  guard = { slug: slug!, handle: box.ready.then((found) => (found ? loadGuard() : null)), cancel: box.cancel };
}

// ---- v1.1 course-page collection (src/content/collect/) ----
// One run per course visit at most; stops when the student leaves the course page or turns the
// setting off.
let collecting: { course: string; ctrl: AbortController } | null = null;
let collectAllowed = true;

const onCoursePage = (course: string) => location.pathname.replace(/\/+$/, '') === `/student/courses/${course}`;

function stopCollecting(): void {
  collecting?.ctrl.abort();
  collecting = null;
}

/**
 * Crowdmark (Ember) loads a route's data before it changes the address, so when the student clicks
 * into a course the assignment list arrives while the address still shows the previous page.
 * Wait a little for the address to catch up.
 */
const ROUTE_WAIT_MS = 15_000;
function waitForCoursePage(course: string): Promise<boolean> {
  if (onCoursePage(course)) return Promise.resolve(true);
  return new Promise((resolve) => {
    const started = Date.now();
    const t = setInterval(() => {
      if (onCoursePage(course)) {
        clearInterval(t);
        resolve(true);
      } else if (Date.now() - started > ROUTE_WAIT_MS) {
        clearInterval(t);
        resolve(false);
      }
    }, 250);
  });
}

/** The last assignment list seen per course, so returning to a course can collect again. */
const lastCourseList = new Map<string, unknown>();
/** Assessments a collection run left out as timed (or unknown), for as long as this page is open. */
const skippedTimed = new Set<string>();

async function startCollection(body: unknown, course: string): Promise<void> {
  lastCourseList.set(course, body);
  if (!(await waitForCoursePage(course))) return;
  const settings = await getSettings();
  collectAllowed = settings.autoCollectEnabled;
  if (!collectAllowed || collecting?.course === course || !onCoursePage(course)) return;
  const items = parseCollectList(body);
  if (!items?.length) return;
  const plan = planCollection(items, {
    grades: (await getItem('grades')) ?? {},
    receipts: (await getItem('receipts')) ?? {},
    collectGrades: settings.gradesEnabled,
  }, skippedTimed);
  if (!plan.grades.length && !plan.receipts.length) return;
  stopCollecting();
  const ctrl = new AbortController();
  const run = { course, ctrl };
  collecting = run;
  try {
    const result = await runCollection(
      plan,
      {
        fetchJson: fetchCrowdmarkJson,
        shouldContinue: () => contextAlive() && collectAllowed && onCoursePage(course) && !ctrl.signal.aborted,
        sleep: collectSleep,
        pauseMs: collectPause,
        saveGrade: (g) => saveGrade(chromeGradeStore, g, 'json').then(() => {}),
        saveReceipt: (id, json) => enqueueAndWait(() => saveReceipt(id, json)),
      },
      ctrl.signal,
      { course },
    );
    for (const slug of result.skippedTimed) skippedTimed.add(slug);
    console.info(
      `[Markwise] collected ${result.grades} grade(s) and ${result.receipts} receipt(s) in ${result.requests} request(s)` +
        (result.skippedTimed.length ? `; skipped (timed or unknown): ${result.skippedTimed.join(', ')}` : '') +
        (result.stoppedBecause ? `; stopped: ${result.stoppedBecause}` : ''),
    );
  } catch (err) {
    reportUpdateError(err);
  } finally {
    if (collecting === run) collecting = null;
  }
}

// ---- v1 content features (src/content/features/) ----
// Same gate as the Guard: on assessment pages nothing starts until the metadata says untimed.
const features = new FeatureRunner(FEATURES);

async function updateFeatures(): Promise<void> {
  const page = pageContextFor(location.pathname, (s) => assessmentInfo.get(s));
  features.update(page, await getSettings());
}

// ---- Submission receipt (an inline notice on untimed assessment pages) ----
// Same gate as the Guard: nothing until the metadata says untimed. Waits up to 15 s for Crowdmark
// to render the page before placing it, and updates in place as receipts arrive.
let receiptWait: ReturnType<typeof setInterval> | null = null;

async function updateReceipt(): Promise<void> {
  if (receiptWait) clearInterval(receiptWait);
  receiptWait = null;
  const slug = currentAssessmentSlug();
  const info = slug ? assessmentInfo.get(slug) : undefined;
  if (!slug || !info || info.timed) {
    hideReceiptNotice();
    return;
  }
  const records = (await getItem('assessments')) ?? {};
  const record = Object.values(records).find((r) => r.slug === slug);
  const receipt = record ? (await getItem('receipts'))?.[record.id] : undefined;
  if (currentAssessmentSlug() !== slug) return; // the student moved on meanwhile
  const notice = receiptNotice(info.submitted, receipt, record, new Date(), localTimeZone());
  if (!notice) {
    hideReceiptNotice();
    return;
  }
  const place = () => {
    const anchor = receiptNoticeAnchor();
    if (anchor) showReceiptNotice(notice, anchor);
    return !!anchor;
  };
  if (place()) return;
  const started = Date.now();
  receiptWait = setInterval(() => {
    if (place() || Date.now() - started > ROUTE_WAIT_MS || currentAssessmentSlug() !== slug) {
      clearInterval(receiptWait!);
      receiptWait = null;
    }
  }, 250);
}

/** Re-evaluates everything that depends on the current page. */
function updatePage(): void {
  void updateGuard();
  void updateReceipt().catch(reportUpdateError);
  void updateFeatures().catch((err: unknown) => console.warn('[Markwise] features update failed', err));
}

function handleAssessmentInfo(url: string, body: string): boolean {
  const slug = assessmentInfoSlug(url);
  if (!slug) return false;
  try {
    const info = parseAssessmentInfo(JSON.parse(body), slug);
    if (info) assessmentInfo.set(slug, info);
    else assessmentInfo.delete(slug);
  } catch {
    assessmentInfo.delete(slug);
  }
  updatePage();
  return true;
}

function handleApiResponse(url: string, body: string): void {
  if (handleAssessmentInfo(url, body)) return;
  const kind = classifyApiUrl(url);
  if (!kind) return;
  let json: unknown;
  try {
    json = JSON.parse(body);
  } catch {
    return; // not JSON (e.g. an error page); ignore
  }
  enqueue(async () => {
    if (kind.kind === 'courses') {
      const courses = parseCourseList(json);
      if (courses) await saveCourses(courses);
    } else if (kind.kind === 'course') {
      const course = parseCourseDetail(json);
      if (course) await saveCourses([course]);
    } else if (kind.kind === 'course-assignments' && kind.courseSlug) {
      const courseName = (await getItem('courses'))?.[kind.courseSlug]?.name;
      const seen = parseCourseAssignments(json, kind.courseSlug, courseName);
      if (seen) await saveAssessments(seen);
      // Not awaited: it runs for a while, one request at a time, outside this write queue.
      const course = kind.courseSlug;
      void startCollection(json, course).catch(reportUpdateError);
    } else if (kind.kind === 'submission-log' && kind.assignmentId) {
      await saveReceipt(kind.assignmentId, json);
    }
    await markSynced();
  });
}

function onMessage(event: MessageEvent): void {
  if (event.source !== window || event.origin !== location.origin) return;
  if (!checkContext()) return;
  const data: unknown = event.data;
  if (typeof data !== 'object' || data === null) return;
  const msg = data as Record<string, unknown>;
  if (msg[TAG] !== 1 || msg.kind !== 'api-response') return;
  if (typeof msg.url !== 'string' || typeof msg.body !== 'string') return;
  handleApiResponse(msg.url, msg.body);
}

try {
  window.addEventListener('message', onMessage);
  enqueue(() => setItem('lastVisitAt', new Date().toISOString()));
  // Crowdmark is a single-page app: watch for route changes to start/stop the Guard.
  let lastPath = location.pathname;
  const routeTimer = setInterval(() => {
    if (!checkContext()) return;
    if (location.pathname !== lastPath) {
      lastPath = location.pathname;
      if (collecting && !onCoursePage(collecting.course)) stopCollecting();
      // Back on a course whose list Crowdmark served from its cache (no new response): use ours.
      for (const [course, body] of lastCourseList) {
        if (onCoursePage(course)) void startCollection(body, course).catch(() => {});
      }
      updatePage();
    }
  }, 500);
  const offReceipts = onItemChanged('receipts', () => void updateReceipt().catch(reportUpdateError));
  onItemChanged('settings', () => {
    void getSettings().then((s) => {
      collectAllowed = s.autoCollectEnabled;
      if (!collectAllowed) stopCollecting();
    });
    updatePage();
  });
  updatePage();
  shutDown = () => {
    window.removeEventListener('message', onMessage);
    clearInterval(routeTimer);
    stopCollecting();
    offReceipts();
    if (receiptWait) clearInterval(receiptWait);
  };
} catch (err) {
  // Never break the host page.
  console.warn('[Markwise] unexpected error', err);
}
