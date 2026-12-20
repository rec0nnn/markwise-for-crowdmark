// Content script for app.crowdmark.com (isolated world). The only code that touches Crowdmark pages.
//
// Phase 1: receives copies of course-list / course-page API responses from main-world.iife.ts,
// parses them, and records assessments in storage. It injects no UI on the page.
// Nothing is read on assessment pages (see classifyApiUrl and main-world.iife.ts).

import { getItem, setItem } from '../shared/storage';
import { applyCourseNames, mergeAssessments, type SeenAssessment } from '../shared/merge';
import type { CourseInfo } from '../shared/types';
import {
  classifyApiUrl,
  parseCourseAssignments,
  parseCourseDetail,
  parseCourseList,
} from './crowdmark/api';
import { onParseFailure } from './crowdmark/index';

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
