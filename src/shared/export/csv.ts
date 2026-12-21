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
] as const;

/**
 * One row per graded assessment, courses in name order, newest assessment first. "Score" and
 * "Out of" include the student's edits; "Recorded …" are Crowdmark's numbers. Course averages are
 * not included (they depend on the scheme, which may be incomplete).
 */
export function gradesToCsv(
  grades: Record<string, GradedAssessment>,
  configs: Record<string, CourseConfig>,
  courses: Record<string, CourseInfo>,
): string {
  const list = Object.values(grades);
  const courseIds = [...new Set(list.map((g) => g.course))];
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
        e.recordedScore,
        e.recordedOutOf,
        e.overridden ? 'yes' : 'no',
        e.dropped ? 'yes' : 'no',
        e.excluded ? 'yes' : 'no',
        e.returnedAt,
        e.url,
      ]);
    }
  }
  // BOM so Excel reads UTF-8 (accents in course names) correctly.
  return '\uFEFF' + toCsv(rows);
}
