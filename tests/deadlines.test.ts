import { describe, expect, it } from 'vitest';
import {
  badgeCount,
  computeReminderSchedule,
  groupDeadlines,
  groupFor,
  OVERDUE_VISIBLE_MS,
  parseReminderAlarmName,
  reminderAlarmName,
  shouldNotify,
  urgencyFor,
} from '../src/shared/deadlines';
import { calendarDaysBetween, DAY_MS, HOUR_MS, MINUTE_MS } from '../src/shared/time';
import { DEFAULT_SETTINGS, type AssessmentRecord } from '../src/shared/types';

const TORONTO = 'America/Toronto';

function rec(due: string, over: Partial<AssessmentRecord> = {}): AssessmentRecord {
  return {
    id: over.id ?? `id-${due}`,
    slug: 's',
    courseSlug: 'math-135',
    title: over.title ?? 'A',
    kind: 'ExamMaster::AtHome',
    due,
    submittedAt: null,
    gradedAt: null,
    url: 'https://app.crowdmark.com/student/assessments/s',
    firstSeenAt: '2026-01-01T00:00:00.000Z',
    lastSeenAt: '2026-01-01T00:00:00.000Z',
    ...over,
  };
}

describe('calendar days', () => {
  it('counts local calendar days, not 24 h blocks', () => {
    // 23:30 Toronto to 00:30 Toronto next day: 1 hour apart, different days.
    expect(calendarDaysBetween(new Date('2026-10-10T03:30:00Z'), new Date('2026-10-10T04:30:00Z'), TORONTO)).toBe(1);
    // Same instants in UTC are the same day.
    expect(calendarDaysBetween(new Date('2026-10-10T03:30:00Z'), new Date('2026-10-10T04:30:00Z'), 'UTC')).toBe(0);
  });

  it('handles the 25-hour day when DST ends (Toronto, 1 Nov 2026)', () => {
    const start = new Date('2026-11-01T04:00:00Z'); // 00:00 EDT Nov 1
    const end = new Date('2026-11-02T04:59:00Z'); // 23:59 EST Nov 1
    expect(end.getTime() - start.getTime()).toBeGreaterThan(24 * HOUR_MS);
    expect(calendarDaysBetween(start, end, TORONTO)).toBe(0);
  });

  it('handles the 23-hour day when DST starts (Toronto, 14 Mar 2027)', () => {
    const start = new Date('2027-03-14T05:00:00Z'); // 00:00 EST Mar 14
    const nextDay = new Date('2027-03-15T04:00:00Z'); // 00:00 EDT Mar 15, only 23 h later
    expect(nextDay.getTime() - start.getTime()).toBe(23 * HOUR_MS);
    expect(calendarDaysBetween(start, nextDay, TORONTO)).toBe(1);
  });
});

describe('groupFor', () => {
  const now = new Date('2026-10-14T16:00:00Z'); // Wed 12:00 EDT

  it('groups by local calendar day', () => {
    expect(groupFor(rec('2026-10-15T03:59:00Z'), now, TORONTO)).toBe('today'); // 23:59 tonight
    expect(groupFor(rec('2026-10-15T04:01:00Z'), now, TORONTO)).toBe('week'); // 00:01 tomorrow
    expect(groupFor(rec('2026-10-21T03:59:00Z'), now, TORONTO)).toBe('week'); // Tue 23:59, 6 days on
    expect(groupFor(rec('2026-10-21T16:00:00Z'), now, TORONTO)).toBe('later'); // next Wed, 7 days on
  });

  it('puts unsubmitted past deadlines in overdue, for a limited time', () => {
    expect(groupFor(rec('2026-10-14T15:59:00Z'), now, TORONTO)).toBe('overdue');
    const old = new Date(now.getTime() - OVERDUE_VISIBLE_MS - MINUTE_MS).toISOString();
    expect(groupFor(rec(old), now, TORONTO)).toBeNull();
  });

  it('hides submitted past deadlines but keeps submitted future ones', () => {
    expect(groupFor(rec('2026-10-14T15:00:00Z', { submittedAt: '2026-10-14T14:00:00Z' }), now, TORONTO)).toBeNull();
    expect(groupFor(rec('2026-10-14T20:00:00Z', { submittedAt: '2026-10-14T14:00:00Z' }), now, TORONTO)).toBe('today');
  });

  it('a deadline at the exact current instant is overdue', () => {
    expect(groupFor(rec(now.toISOString()), now, TORONTO)).toBe('overdue');
  });

  it('depends on the time zone', () => {
    const n = new Date('2026-10-14T20:00:00Z'); // 16:00 Toronto, 05:00 next day Tokyo
    const due = rec('2026-10-15T02:00:00Z'); // 22:00 Toronto, 11:00 Tokyo same day as n
    expect(groupFor(due, n, TORONTO)).toBe('today');
    expect(groupFor(due, n, 'Asia/Tokyo')).toBe('today');
    const due2 = rec('2026-10-15T05:00:00Z'); // 01:00 Toronto tomorrow, 14:00 Tokyo
    expect(groupFor(due2, n, TORONTO)).toBe('week');
    expect(groupFor(due2, n, 'Asia/Tokyo')).toBe('today');
  });

  it('ignores records with an unreadable due date', () => {
    expect(groupFor(rec('not a date'), now, TORONTO)).toBeNull();
  });
});

describe('groupDeadlines', () => {
  it('sorts soonest first within each group', () => {
    const now = new Date('2026-10-14T16:00:00Z');
    const g = groupDeadlines(
      [
        rec('2026-10-20T16:00:00Z', { id: 'b' }),
        rec('2026-10-16T16:00:00Z', { id: 'a' }),
        rec('2026-10-14T20:00:00Z', { id: 't' }),
        rec('2026-11-30T16:00:00Z', { id: 'l' }),
      ],
      now,
      TORONTO,
    );
    expect(g.week.map((r) => r.id)).toEqual(['a', 'b']);
    expect(g.today.map((r) => r.id)).toEqual(['t']);
    expect(g.later.map((r) => r.id)).toEqual(['l']);
    expect(g.overdue).toEqual([]);
  });
});

describe('urgencyFor', () => {
  const now = new Date('2026-10-14T16:00:00Z');
  const at = (ms: number) => new Date(now.getTime() + ms).toISOString();
  it('colours by time left', () => {
    expect(urgencyFor(rec(at(-1)), now)).toBe('overdue');
    expect(urgencyFor(rec(at(23 * HOUR_MS)), now)).toBe('critical');
    expect(urgencyFor(rec(at(48 * HOUR_MS)), now)).toBe('soon');
    expect(urgencyFor(rec(at(5 * DAY_MS)), now)).toBe('normal');
    expect(urgencyFor(rec(at(HOUR_MS), { submittedAt: now.toISOString() }), now)).toBe('done');
  });
});

describe('badgeCount', () => {
  it('counts unsubmitted items due in the next 7 days', () => {
    const now = new Date('2026-10-14T16:00:00Z');
    const at = (ms: number) => new Date(now.getTime() + ms).toISOString();
    expect(
      badgeCount(
        [
          rec(at(HOUR_MS), { id: '1' }),
          rec(at(7 * DAY_MS), { id: '2' }),
          rec(at(7 * DAY_MS + 1), { id: '3' }), // too far
          rec(at(-HOUR_MS), { id: '4' }), // past
          rec(at(HOUR_MS), { id: '5', submittedAt: now.toISOString() }), // done
        ],
        now,
      ),
    ).toBe(2);
  });
});

describe('reminder schedule', () => {
  it('schedules 24 h, 3 h and 1 h before an unsubmitted deadline', () => {
    const now = new Date('2026-10-10T12:00:00Z');
    const due = rec('2026-10-14T20:00:00Z', { id: 'x' });
    const dueMs = Date.parse(due.due);
    expect(computeReminderSchedule([due], DEFAULT_SETTINGS, now)).toEqual([
      { name: reminderAlarmName('x', 1440, dueMs), when: dueMs - DAY_MS },
      { name: reminderAlarmName('x', 180, dueMs), when: dueMs - 3 * HOUR_MS },
      { name: reminderAlarmName('x', 60, dueMs), when: dueMs - HOUR_MS },
    ]);
  });

  it('uses real elapsed hours across a DST change', () => {
    // Due 23:59 EST on Nov 1 (the day DST ends). 24 h before is 00:59 EDT, 23 wall-clock hours earlier.
    const due = rec('2026-11-02T04:59:00Z', { id: 'd' });
    const [first] = computeReminderSchedule([due], DEFAULT_SETTINGS, new Date('2026-10-30T00:00:00Z'));
    expect(first!.when).toBe(Date.parse('2026-11-01T04:59:00Z'));
  });

  it('skips reminders whose time has passed, and past or submitted deadlines', () => {
    const now = new Date('2026-10-14T18:30:00Z');
    const items = [
      rec('2026-10-14T20:00:00Z', { id: 'soon' }), // only the 1 h reminder is still ahead
      rec('2026-10-14T18:00:00Z', { id: 'past' }),
      rec('2026-10-15T20:00:00Z', { id: 'done', submittedAt: '2026-10-14T10:00:00Z' }),
    ];
    const s = computeReminderSchedule(items, DEFAULT_SETTINGS, now);
    expect(s.map((a) => parseReminderAlarmName(a.name))).toEqual([
      { id: 'soon', offsetMinutes: 60, dueMs: Date.parse('2026-10-14T20:00:00Z') },
    ]);
  });

  it('schedules nothing when reminders are off', () => {
    const now = new Date('2026-10-10T12:00:00Z');
    expect(
      computeReminderSchedule([rec('2026-10-14T20:00:00Z')], { ...DEFAULT_SETTINGS, remindersEnabled: false }, now),
    ).toEqual([]);
  });

  it('leaves far-future deadlines for a later tick', () => {
    const now = new Date('2026-10-10T12:00:00Z');
    expect(computeReminderSchedule([rec('2027-01-10T12:00:00Z')], DEFAULT_SETTINGS, now)).toEqual([]);
  });

  it('round-trips alarm names, including ids with dashes', () => {
    const n = reminderAlarmName('b5b97ed0-01e0-42b8', 180, 123);
    expect(parseReminderAlarmName(n)).toEqual({ id: 'b5b97ed0-01e0-42b8', offsetMinutes: 180, dueMs: 123 });
    expect(parseReminderAlarmName('markwise:tick')).toBeNull();
  });
});

describe('shouldNotify', () => {
  const due = '2026-10-14T20:00:00Z';
  const dueMs = Date.parse(due);
  const name = reminderAlarmName('x', 60, dueMs);
  const onTime = new Date(dueMs - HOUR_MS);

  it('notifies for a still-unsubmitted item at the right time', () => {
    expect(shouldNotify(name, rec(due, { id: 'x' }), DEFAULT_SETTINGS, onTime)).toBe(true);
  });

  it('does not notify once submitted, if reminders were turned off, or if the record is gone', () => {
    expect(shouldNotify(name, rec(due, { id: 'x', submittedAt: '2026-10-14T18:00:00Z' }), DEFAULT_SETTINGS, onTime)).toBe(false);
    expect(shouldNotify(name, rec(due, { id: 'x' }), { ...DEFAULT_SETTINGS, remindersEnabled: false }, onTime)).toBe(false);
    expect(shouldNotify(name, undefined, DEFAULT_SETTINGS, onTime)).toBe(false);
  });

  it('does not notify if the due date changed after scheduling', () => {
    expect(shouldNotify(name, rec('2026-10-15T20:00:00Z', { id: 'x' }), DEFAULT_SETTINGS, onTime)).toBe(false);
  });

  it('drops stale alarms (computer was asleep) and alarms after the deadline', () => {
    expect(shouldNotify(name, rec(due, { id: 'x' }), DEFAULT_SETTINGS, new Date(dueMs - 20 * MINUTE_MS))).toBe(false);
    expect(shouldNotify(name, rec(due, { id: 'x' }), DEFAULT_SETTINGS, new Date(dueMs + MINUTE_MS))).toBe(false);
    expect(shouldNotify(name, rec(due, { id: 'x' }), DEFAULT_SETTINGS, new Date(dueMs - 45 * MINUTE_MS))).toBe(true);
  });
});
