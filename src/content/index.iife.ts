// Content script for app.crowdmark.com (isolated world). The only code that touches Crowdmark pages.
//
// Receives copies of course-list / course-page API responses from main-world.iife.ts, parses
// them, and records assessments (Phase 1) and submission receipts (Phase 2) in storage.
// The only UI it injects is a red warning on course pages when a submission log shows a failed
// upload. Nothing is read or shown on assessment pages (see classifyApiUrl and main-world.iife.ts).

import { getItem, setItem } from '../shared/storage';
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
import { showBanner } from './ui/banner';

const TAG = '__markwise';

// Serialise storage writes from this tab so read-modify-write updates don't clobber each other.
let queue: Promise<void> = Promise.resolve();
function enqueue(task: () => Promise<void>): void {
  queue = queue.then(task).catch((err: unknown) => console.warn('[Markwise] update failed', err));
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
      body: `Crowdmark's submission log shows a failed upload (${when}) with no successful processing after it. Open the assessment and check every question has your pages, then submit again.`,
    });
  }
  void chrome.runtime.sendMessage({ type: 'markwise:upload-failed', assignmentId: r.assignmentId }).catch(() => {});
}

async function markSynced(): Promise<void> {
  const now = new Date().toISOString();
  await setItem('lastSyncedAt', now);
  if (!parseFailed) await setItem('parseHealth', { ok: true, at: now });
}

function handleApiResponse(url: string, body: string): void {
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
    } else if (kind.kind === 'submission-log' && kind.assignmentId) {
      await saveReceipt(kind.assignmentId, json);
    }
    await markSynced();
  });
}

function onMessage(event: MessageEvent): void {
  if (event.source !== window || event.origin !== location.origin) return;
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
} catch (err) {
  // Never break the host page.
  console.warn('[Markwise] unexpected error', err);
}
