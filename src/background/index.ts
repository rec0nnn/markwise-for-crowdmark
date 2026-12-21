// Service worker: badge, reminder alarms and notifications, and the Archive tab runner.
// Never contacts Crowdmark itself. The only Crowdmark pages it opens are the student's own graded
// assessments, one at a time in a background tab, when they click "Download all graded work"
// (src/content/archive/tab-runner.ts).

import { getItem, getSettings } from '../shared/storage';
import {
  badgeCount,
  computeReminderSchedule,
  formatOffset,
  isReminderAlarm,
  parseReminderAlarmName,
  shouldNotify,
} from '../shared/deadlines';
import { formatDue, localTimeZone } from '../shared/time';
import type { AssessmentRecord } from '../shared/types';
import { isFromCrowdmarkContentScript, isUploadFailedMessage } from '../shared/messages';
import { runMigrations } from '../shared/migrations';
import { registerArchiveTabRunner } from '../content/archive/tab-runner';

const TICK = 'markwise:tick';
const TICK_MINUTES = 10;

async function records(): Promise<AssessmentRecord[]> {
  return Object.values((await getItem('assessments')) ?? {});
}

async function updateBadge(all: AssessmentRecord[]): Promise<void> {
  const n = badgeCount(all, new Date());
  await chrome.action.setBadgeText({ text: n > 0 ? String(n) : '' });
  await chrome.action.setBadgeBackgroundColor({ color: '#c0392b' });
}

async function syncReminderAlarms(all: AssessmentRecord[]): Promise<void> {
  const wanted = computeReminderSchedule(all, await getSettings(), new Date());
  const wantedNames = new Set(wanted.map((a) => a.name));
  const existing = (await chrome.alarms.getAll()).filter((a) => isReminderAlarm(a.name));
  const existingNames = new Set(existing.map((a) => a.name));
  await Promise.all(existing.filter((a) => !wantedNames.has(a.name)).map((a) => chrome.alarms.clear(a.name)));
  await Promise.all(
    wanted.filter((a) => !existingNames.has(a.name)).map((a) => chrome.alarms.create(a.name, { when: a.when })),
  );
}

let refreshing: Promise<void> | null = null;
let again = false;
function refresh(): Promise<void> {
  if (refreshing) {
    again = true;
    return refreshing;
  }
  refreshing = (async () => {
    do {
      again = false;
      const all = await records();
      await updateBadge(all);
      await syncReminderAlarms(all);
    } while (again);
  })()
    .catch((err: unknown) => console.warn('[Markwise] refresh failed', err))
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

async function ensureTick(): Promise<void> {
  if (!(await chrome.alarms.get(TICK))) {
    await chrome.alarms.create(TICK, { periodInMinutes: TICK_MINUTES });
  }
}

async function notify(alarmName: string): Promise<void> {
  const parsed = parseReminderAlarmName(alarmName);
  if (!parsed) return;
  const record = ((await getItem('assessments')) ?? {})[parsed.id];
  if (!shouldNotify(alarmName, record, await getSettings(), new Date()) || !record) return;
  const course = record.courseName ?? record.courseSlug;
  await chrome.notifications.create(alarmName, {
    type: 'basic',
    iconUrl: chrome.runtime.getURL('icons/icon-128.png'),
    title: `${record.title} is due in ${formatOffset(parsed.offsetMinutes)}`,
    message: `${course}: due ${formatDue(new Date(record.due), localTimeZone())}. Not submitted yet.`,
    priority: 2,
  });
}

// Storage migrations run before anything else reads storage. Safe to run on every wake.
const migrated = runMigrations().catch((err: unknown) => console.warn('[Markwise] migration failed', err));

chrome.runtime.onInstalled.addListener(() => {
  void migrated.then(ensureTick).then(refresh);
});
chrome.runtime.onStartup.addListener(() => {
  void migrated.then(ensureTick).then(refresh);
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && ('assessments' in changes || 'settings' in changes)) void refresh();
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === TICK) void refresh();
  else if (isReminderAlarm(alarm.name)) void notify(alarm.name);
});

// Content script reports a newly seen upload failure; the receipt itself is already in storage.
const FAIL_PREFIX = 'failed|';
chrome.runtime.onMessage.addListener((msg: unknown, sender) => {
  if (!isFromCrowdmarkContentScript(sender) || !isUploadFailedMessage(msg)) return;
  const id = msg.assignmentId;
  void getItem('receipts').then((all) => {
    const r = all?.[id];
    if (!r || r.status !== 'failed') return;
    void chrome.notifications.create(`${FAIL_PREFIX}${id}`, {
      type: 'basic',
      iconUrl: chrome.runtime.getURL('icons/icon-128.png'),
      title: `Upload failed: ${r.title ?? 'a Crowdmark submission'}`,
      message: `Crowdmark's submission log shows a failed upload${r.courseName ? ` in ${r.courseName}` : ''}. Check your pages and submit again.`,
      priority: 2,
      requireInteraction: true,
    });
  });
});

// Archive: opens one graded assessment at a time in a background tab for a course download.
registerArchiveTabRunner();

chrome.notifications.onClicked.addListener((id) => {
  if (id.startsWith(FAIL_PREFIX)) {
    void getItem('receipts').then((all) => {
      const r = all?.[id.slice(FAIL_PREFIX.length)];
      void chrome.tabs.create({ url: r?.url ?? 'https://app.crowdmark.com/student/courses' });
      void chrome.notifications.clear(id);
    });
    return;
  }
  const parsed = parseReminderAlarmName(id);
  if (!parsed) return;
  void getItem('assessments').then((all) => {
    const r = all?.[parsed.id];
    if (r) void chrome.tabs.create({ url: r.url });
    void chrome.notifications.clear(id);
  });
});

// The worker can be restarted at any time; make sure state is current when it wakes.
void migrated.then(ensureTick).then(refresh);
