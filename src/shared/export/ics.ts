// Unsubmitted deadlines to an iCalendar (.ics, RFC 5545) file. Pure. Owner: Agent C.
//
// Times are written in UTC ("...Z"). That is an exact instant, so every calendar app shows it in the
// student's own zone, also across daylight-saving changes, with no VTIMEZONE block to get wrong.

import type { AssessmentRecord } from '../types';
import { parseIso } from '../time';

/** Escapes TEXT values: backslash, semicolon, comma and newlines. */
export function icsEscape(s: string): string {
  return s
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r\n|\r|\n/g, '\\n');
}

/** 20261221T180500Z */
export function icsUtc(d: Date): string {
  return d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

const encoder = new TextEncoder();

/** Folds a content line at 75 octets (continuation lines start with a space), never inside a UTF-8 character. */
export function foldLine(line: string): string {
  if (encoder.encode(line).length <= 75) return line;
  const parts: string[] = [];
  let current = '';
  let bytes = 0;
  let limit = 75;
  for (const ch of line) {
    const n = encoder.encode(ch).length;
    if (bytes + n > limit) {
      parts.push(current);
      current = '';
      bytes = 0;
      limit = 74; // the leading space counts
    }
    current += ch;
    bytes += n;
  }
  parts.push(current);
  return parts.join('\r\n ');
}

export interface IcsOptions {
  now: Date;
  /** Also include unsubmitted assessments that are already past due. Default false. */
  includePastDue?: boolean;
}

/** The assessments that become events: not submitted, valid due date, not past due (unless asked). */
export function deadlinesForIcs(records: AssessmentRecord[], opts: IcsOptions): AssessmentRecord[] {
  return records
    .filter((r) => r.submittedAt === null)
    .filter((r) => {
      const due = parseIso(r.due);
      return !!due && (opts.includePastDue || due.getTime() > opts.now.getTime());
    })
    .sort((a, b) => Date.parse(a.due) - Date.parse(b.due) || a.title.localeCompare(b.title));
}

/** One VEVENT per unsubmitted assessment, at its due time. */
export function deadlinesToIcs(records: AssessmentRecord[], opts: IcsOptions): string {
  const stamp = icsUtc(opts.now);
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Markwise//Deadlines//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:Crowdmark deadlines (Markwise)',
  ];
  for (const r of deadlinesForIcs(records, opts)) {
    const due = icsUtc(parseIso(r.due)!);
    const course = r.courseName ?? r.courseSlug;
    lines.push(
      'BEGIN:VEVENT',
      // Stable per assessment, so importing again updates the event instead of duplicating it.
      `UID:${icsEscape(r.id)}@markwise.local`,
      `DTSTAMP:${stamp}`,
      `DTSTART:${due}`,
      `DTEND:${due}`,
      `SUMMARY:${icsEscape(`Due: ${r.title} (${course})`)}`,
      `DESCRIPTION:${icsEscape(`${course}: ${r.title} is due. Submit on Crowdmark.\n${r.url}`)}`,
      `URL:${r.url.replace(/[\r\n]/g, '')}`,
      'TRANSP:TRANSPARENT',
      'END:VEVENT',
    );
  }
  lines.push('END:VCALENDAR');
  return lines.map(foldLine).join('\r\n') + '\r\n';
}
