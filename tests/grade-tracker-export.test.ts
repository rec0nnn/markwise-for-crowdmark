// CSV and .ics export output.
import { describe, expect, it } from 'vitest';
import { csvCell, gradesToCsv, GRADES_CSV_HEADER, toCsv } from '../src/shared/export/csv';
import { deadlinesForIcs, deadlinesToIcs, foldLine, icsEscape, icsUtc } from '../src/shared/export/ics';
import type { AssessmentRecord } from '../src/shared/types';
import {
  MOCK_COURSE,
  MOCK_COURSE_CONFIG_WITH_OVERRIDE,
  MOCK_COURSE_NAME,
  MOCK_GRADES,
  MOCK_W2,
} from './mocks/grades';

/** Minimal RFC 4180 parser for round-trip checks. */
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\r' && text[i + 1] === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; i++; }
    else cell += ch;
  }
  return rows;
}

describe('csv', () => {
  it('quotes commas, quotes and newlines', () => {
    expect(csvCell('a,b')).toBe('"a,b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell('line1\nline2')).toBe('"line1\nline2"');
    expect(csvCell('plain')).toBe('plain');
    expect(csvCell(null)).toBe('');
    expect(csvCell(27.33333333)).toBe('27.3333');
    expect(csvCell(Number.NaN)).toBe('');
  });
  it('neutralizes spreadsheet formulas in text', () => {
    expect(csvCell('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
    expect(csvCell('+1')).toBe("'+1");
    expect(csvCell('@SUM')).toBe("'@SUM");
    expect(csvCell(-5)).toBe('-5'); // real numbers stay numbers
  });
  it('rows end in CRLF', () => {
    expect(toCsv([['a', 1], ['b', 2]])).toBe('a,1\r\nb,2\r\n');
  });

  it('grades CSV round-trips with edits, drops and categories', () => {
    const tricky = { ...MOCK_GRADES[MOCK_W2.assessmentId]!, assessmentId: 'q', title: 'Quiz, "hard"', returnedAt: '2026-08-01T00:00:00.000Z', url: 'https://app.crowdmark.com/student/assessments/q' };
    const csv = gradesToCsv(
      { ...MOCK_GRADES, q: tricky },
      { [MOCK_COURSE]: MOCK_COURSE_CONFIG_WITH_OVERRIDE },
      { [MOCK_COURSE]: { slug: MOCK_COURSE, name: MOCK_COURSE_NAME } },
    );
    expect(csv.startsWith('\uFEFF')).toBe(true);
    const rows = parseCsv(csv.slice(1));
    expect(rows[0]).toEqual([...GRADES_CSV_HEADER]);
    expect(rows).toHaveLength(5);
    const byTitle = Object.fromEntries(rows.slice(1).map((r) => [r[1], r]));
    expect(byTitle['W2']).toEqual([
      MOCK_COURSE_NAME, 'W2', 'Assignments', '29', '30', '96.67', '18', '30', 'yes', 'no', 'no',
      MOCK_W2.returnedAt, MOCK_W2.url, 'no',
    ]);
    expect(byTitle['W1']![9]).toBe('yes'); // dropped after the what-if
    expect(byTitle['Midterm']![2]).toBe('Midterm');
    expect(byTitle['Quiz, "hard"']![2]).toBe(''); // no category
    expect(rows.slice(1).map((r) => r[1])).toEqual(['Midterm', 'W2', 'W1', 'Quiz, "hard"']); // newest first
  });

  it('falls back to the course slug and handles no grades', () => {
    const csv = gradesToCsv(MOCK_GRADES, {}, {});
    expect(parseCsv(csv.slice(1))[1]![0]).toBe(MOCK_COURSE);
    expect(parseCsv(gradesToCsv({}, {}, {}).slice(1))).toHaveLength(1);
  });
});

function rec(p: Partial<AssessmentRecord>): AssessmentRecord {
  return {
    id: 'id-1',
    slug: 'w5',
    courseSlug: 'math-135',
    courseName: 'MATH 135',
    title: 'W5',
    kind: 'ExamMaster::AtHome',
    due: '2027-01-15T04:59:59.000Z',
    submittedAt: null,
    gradedAt: null,
    url: 'https://app.crowdmark.com/student/assessments/w5',
    firstSeenAt: '2026-12-01T00:00:00.000Z',
    lastSeenAt: '2026-12-01T00:00:00.000Z',
    ...p,
  };
}

const NOW = new Date('2026-12-21T18:00:00.000Z');

describe('ics', () => {
  it('escapes TEXT per RFC 5545', () => {
    expect(icsEscape('a,b;c\\d\ne\r\nf')).toBe('a\\,b\\;c\\\\d\\ne\\nf');
  });
  it('formats UTC times', () => {
    expect(icsUtc(new Date('2027-01-15T04:59:59.000Z'))).toBe('20270115T045959Z');
  });
  it('folds long lines at 75 octets without splitting a UTF-8 character', () => {
    const line = 'SUMMARY:' + 'é'.repeat(80);
    const folded = foldLine(line);
    const parts = folded.split('\r\n');
    expect(parts.length).toBeGreaterThan(1);
    const enc = new TextEncoder();
    for (const p of parts) expect(enc.encode(p).length).toBeLessThanOrEqual(75);
    expect(parts.slice(1).every((p) => p.startsWith(' '))).toBe(true);
    expect(parts.map((p, i) => (i === 0 ? p : p.slice(1))).join('')).toBe(line);
    expect(foldLine('SHORT:x')).toBe('SHORT:x');
  });

  it('only unsubmitted, upcoming, valid deadlines; sorted by due', () => {
    const list = deadlinesForIcs(
      [
        rec({ id: 'later', due: '2027-02-01T00:00:00.000Z' }),
        rec({ id: 'soon', due: '2026-12-22T00:00:00.000Z' }),
        rec({ id: 'done', submittedAt: '2026-12-20T00:00:00.000Z' }),
        rec({ id: 'past', due: '2026-12-01T00:00:00.000Z' }),
        rec({ id: 'bad', due: 'not a date' }),
      ],
      { now: NOW },
    );
    expect(list.map((r) => r.id)).toEqual(['soon', 'later']);
    expect(deadlinesForIcs([rec({ id: 'past', due: '2026-12-01T00:00:00.000Z' })], { now: NOW, includePastDue: true })).toHaveLength(1);
  });

  it('writes one VEVENT per assessment with UTC times, escaping and CRLF', () => {
    const ics = deadlinesToIcs(
      [
        rec({ id: 'a1', title: 'W5; part 1, again', courseName: 'MATH 135' }),
        rec({ id: 'a2', slug: 'w6', title: 'W6', due: '2027-03-15T03:59:00.000Z', courseName: undefined }),
        rec({ id: 'a3', submittedAt: '2026-12-01T00:00:00.000Z' }),
      ],
      { now: NOW },
    );
    expect(ics.endsWith('\r\n')).toBe(true);
    expect(ics.replace(/\r\n/g, '')).not.toMatch(/[\r\n]/);
    const unfolded = ics.replace(/\r\n /g, '');
    const lines = unfolded.split('\r\n');
    expect(lines[0]).toBe('BEGIN:VCALENDAR');
    expect(lines).toContain('VERSION:2.0');
    expect(lines.filter((l) => l === 'BEGIN:VEVENT')).toHaveLength(2);
    expect(lines).toContain('UID:a1@markwise.local');
    expect(lines).toContain('DTSTAMP:20261221T180000Z');
    expect(lines).toContain('DTSTART:20270115T045959Z');
    expect(lines).toContain('SUMMARY:Due: W5\\; part 1\\, again (MATH 135)');
    // DST: March 15 is after the North American switch; the instant is still exact in UTC.
    expect(lines).toContain('DTSTART:20270315T035900Z');
    expect(lines).toContain('SUMMARY:Due: W6 (math-135)');
    expect(lines).toContain('DESCRIPTION:MATH 135: W5\\; part 1\\, again is due. Submit on Crowdmark.\\nhttps://app.crowdmark.com/student/assessments/w5');
    expect(lines.at(-2)).toBe('END:VCALENDAR');
    expect(ics.split('\r\n').every((l) => new TextEncoder().encode(l).length <= 75)).toBe(true);
  });

  it('an empty calendar is still valid', () => {
    const ics = deadlinesToIcs([], { now: NOW });
    expect(ics).toContain('BEGIN:VCALENDAR');
    expect(ics).toContain('END:VCALENDAR');
    expect(ics).not.toContain('VEVENT');
  });
});
