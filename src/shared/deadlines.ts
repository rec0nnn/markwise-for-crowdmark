// Pure deadline logic shared by the popup and the service worker.

import type { AssessmentRecord, Settings } from './types';
import { calendarDaysBetween, DAY_MS, HOUR_MS, MINUTE_MS, parseIso } from './time';

/** Unsubmitted past-due items stay in "Overdue" this long, then drop out of the list (not storage). */
export const OVERDUE_VISIBLE_MS = 14 * DAY_MS;
/** Badge counts unsubmitted items due within this window. */
export const BADGE_WINDOW_MS = 7 * DAY_MS;
/** Don't schedule reminders further out than this; the periodic tick schedules later ones. */
export const REMINDER_HORIZON_MS = 21 * DAY_MS;
/** A reminder that fires this late (e.g. the computer was asleep) is dropped as stale. */
export const REMINDER_STALE_MS = 30 * MINUTE_MS;

export type Group = 'overdue' | 'today' | 'week' | 'later';
export type Urgency = 'overdue' | 'critical' | 'soon' | 'normal' | 'done';

export const GROUP_ORDER: Group[] = ['overdue', 'today', 'week', 'later'];
export const GROUP_LABELS: Record<Group, string> = {
  overdue: 'Overdue',
  today: 'Today',
  week: 'This week',
  later: 'Later',
};

export function isSubmitted(r: AssessmentRecord): boolean {
  return r.submittedAt !== null;
}

/**
 * Which list group an item belongs in, or null if it should not be listed.
 * Submitted items that are past due are not listed; unsubmitted ones show as overdue for a while.
 */
export function groupFor(r: AssessmentRecord, now: Date, timeZone: string): Group | null {
  const due = parseIso(r.due);
  if (!due) return null;
  if (due.getTime() <= now.getTime()) {
    if (isSubmitted(r)) return null;
    return now.getTime() - due.getTime() <= OVERDUE_VISIBLE_MS ? 'overdue' : null;
  }
  const days = calendarDaysBetween(now, due, timeZone);
  if (days <= 0) return 'today';
  if (days <= 6) return 'week';
  return 'later';
}

export function urgencyFor(r: AssessmentRecord, now: Date): Urgency {
  if (isSubmitted(r)) return 'done';
  const due = parseIso(r.due);
  if (!due) return 'normal';
  const left = due.getTime() - now.getTime();
  if (left <= 0) return 'overdue';
  if (left <= 24 * HOUR_MS) return 'critical';
  if (left <= 72 * HOUR_MS) return 'soon';
  return 'normal';
}

export type Grouped = Record<Group, AssessmentRecord[]>;

export function groupDeadlines(records: AssessmentRecord[], now: Date, timeZone: string): Grouped {
  const out: Grouped = { overdue: [], today: [], week: [], later: [] };
  for (const r of records) {
    const g = groupFor(r, now, timeZone);
    if (g) out[g].push(r);
  }
  for (const g of GROUP_ORDER) {
    out[g].sort((a, b) => Date.parse(a.due) - Date.parse(b.due) || a.title.localeCompare(b.title));
  }
  return out;
}

export function badgeCount(records: AssessmentRecord[], now: Date): number {
  const t = now.getTime();
  return records.filter((r) => {
    if (isSubmitted(r)) return false;
    const due = parseIso(r.due);
    return !!due && due.getTime() > t && due.getTime() - t <= BADGE_WINDOW_MS;
  }).length;
}

// ---- Reminders ----

export interface ReminderAlarm {
  name: string;
  when: number;
}

const PREFIX = 'remind|';

export function reminderAlarmName(id: string, offsetMinutes: number, dueMs: number): string {
  return `${PREFIX}${id}|${offsetMinutes}|${dueMs}`;
}

export function parseReminderAlarmName(
  name: string,
): { id: string; offsetMinutes: number; dueMs: number } | null {
  if (!name.startsWith(PREFIX)) return null;
  const [id, offset, due] = name.slice(PREFIX.length).split('|');
  const offsetMinutes = Number(offset);
  const dueMs = Number(due);
  if (!id || !Number.isFinite(offsetMinutes) || !Number.isFinite(dueMs)) return null;
  return { id, offsetMinutes, dueMs };
}

export function isReminderAlarm(name: string): boolean {
  return name.startsWith(PREFIX);
}

/** The full set of reminder alarms that should exist right now. */
export function computeReminderSchedule(
  records: AssessmentRecord[],
  settings: Settings,
  now: Date,
): ReminderAlarm[] {
  if (!settings.remindersEnabled) return [];
  const t = now.getTime();
  const out: ReminderAlarm[] = [];
  for (const r of records) {
    if (isSubmitted(r)) continue;
    const due = parseIso(r.due);
    if (!due) continue;
    const dueMs = due.getTime();
    if (dueMs <= t || dueMs - t > REMINDER_HORIZON_MS) continue;
    for (const offset of settings.reminderOffsetsMinutes) {
      // Absolute offsets: "24 h before" is 24 real hours, also across a DST change.
      const when = dueMs - offset * MINUTE_MS;
      if (when > t) out.push({ name: reminderAlarmName(r.id, offset, dueMs), when });
    }
  }
  return out.sort((a, b) => a.when - b.when);
}

/** Decide whether a fired reminder alarm should actually notify. */
export function shouldNotify(
  alarmName: string,
  record: AssessmentRecord | undefined,
  settings: Settings,
  now: Date,
): boolean {
  const parsed = parseReminderAlarmName(alarmName);
  if (!parsed || !record || !settings.remindersEnabled) return false;
  if (isSubmitted(record)) return false;
  const due = parseIso(record.due);
  // Due date changed since scheduling: a fresh alarm exists for the new date.
  if (!due || due.getTime() !== parsed.dueMs) return false;
  const t = now.getTime();
  if (t >= parsed.dueMs) return false;
  const scheduledFor = parsed.dueMs - parsed.offsetMinutes * MINUTE_MS;
  return t - scheduledFor <= REMINDER_STALE_MS;
}

export function formatOffset(offsetMinutes: number): string {
  if (offsetMinutes % 60 === 0) {
    const h = offsetMinutes / 60;
    return h === 1 ? '1 hour' : `${h} hours`;
  }
  return `${offsetMinutes} minutes`;
}
