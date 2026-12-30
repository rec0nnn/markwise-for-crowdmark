// Grades to CSV (RFC 4180). Pure. Owner: Agent C.

import type { CourseConfig, CourseInfo, GradedAssessment } from '../types';
import { summarizeCourse } from '../grades/calc';

/**
 * Quotes a cell when needed. Text that a spreadsheet would run as a formula (=, +, -, @, tab, CR)
 * gets a leading apostrophe, so a title like "=HYPERLINK(...)" stays text. Numbers are written as is.
 */
export function csvCell(value: string | number | boolean | null | undefined): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') return Number.isFinite(value) ? String(Math.round(value * 10000) / 10000) : '';
  let s = String(value);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) || s !== s.trim() ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(rows: (string | number | boolean | null | undefined)[][]): string {
  return rows.map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

export const GRADES_CSV_HEADER = [
  'Course',
  'Assessment',
  'Category',
  'Score',
  'Out of',
  'Percent',
  'Recorded score',
  'Recorded out of',
  'Edited',
  'Dropped',
  'Excluded',
  'Returned',
  'URL',
  'Added by you',
] as const;

/**
 * One row per assessment, recorded or added by the student, courses in name order, newest assessment first. "Score" and
 * "Out of" include the student's edits; "Recorded …" are Crowdmark's numbers
 * (blank, like "Returned" and "URL", for one the student added). Course averages are
 * not included (they depend on the scheme, which may be incomplete).
 */
export function gradesToCsv(
  grades: Record<string, GradedAssessment>,
  configs: Record<string, CourseConfig>,
  courses: Record<string, CourseInfo>,
): string {
  const list = Object.values(grades);
  const withAdded = Object.keys(configs).filter((c) => (configs[c]!.added?.length ?? 0) > 0);
  const courseIds = [...new Set([...list.map((g) => g.course), ...withAdded])];
  const nameOf = (c: string) => courses[c]?.name ?? c;
  courseIds.sort((a, b) => nameOf(a).localeCompare(nameOf(b)));
  const rows: (string | number | boolean | null)[][] = [[...GRADES_CSV_HEADER]];
  for (const c of courseIds) {
    const s = summarizeCourse(c, list, configs[c]);
    for (const e of s.all) {
      rows.push([
        nameOf(c),
        e.title,
        e.category ?? '',
        e.score,
        e.outOf,
        e.percent === null ? null : Math.round(e.percent * 100) / 100,
        e.added ? null : e.recordedScore,
        e.added ? null : e.recordedOutOf,
        e.overridden ? 'yes' : 'no',
        e.dropped ? 'yes' : 'no',
        e.excluded ? 'yes' : 'no',
        e.added ? null : e.returnedAt,
        e.url,
        e.added ? 'yes' : 'no',
      ]);
    }
  }
  // BOM so Excel reads UTF-8 (accents in course names) correctly.
  return '\uFEFF' + toCsv(rows);
}
