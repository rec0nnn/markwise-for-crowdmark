// Syllabus import: text rules (src/shared/grades/syllabus.ts). Sample syllabi are hand-written in
// the usual layouts (tables, bullets, sentences, two schemes); no real syllabus is in fixtures/.
import { describe, expect, it } from 'vitest';
import { cleanName, parseSyllabus, readDropLowest, readLine } from '../src/shared/grades/syllabus';

const cats = (text: string) => parseSyllabus(text).best?.categories;

describe('readDropLowest', () => {
  it.each([
    ['best 8 of 10 assignments', 2],
    ['Best eight out of ten', 2],
    ['your lowest quiz will be dropped', 1],
    ['The lowest two quiz marks are dropped', 2],
    ['we drop the lowest 2', 2],
    ['drop your lowest assignment', 1],
    ['except for your lowest score, which will be dropped', 1],
    ['Assignments 20%', 0],
  ])('%s -> %i', (text, want) => expect(readDropLowest(text)).toBe(want));
});

describe('readLine', () => {
  it('reads names before or after the percentage', () => {
    expect(readLine('Assignments ........ 20%')).toMatchObject({ name: 'Assignments', weight: 20 });
    expect(readLine('• 30% Midterm exam')).toMatchObject({ name: 'Midterm exam', weight: 30 });
    expect(readLine('Final Examination: 45%')).toMatchObject({ name: 'Final Examination', weight: 45 });
  });

  it('uses the total, not the per-item percentage', () => {
    expect(readLine('Quizzes (10 × 2% each) 20%')).toMatchObject({ name: 'Quizzes', weight: 20 });
    expect(readLine('Weekly quizzes: 1.5% each, 15% total')).toMatchObject({ weight: 15 });
  });

  it('ignores penalties, pass rules, letter grades and ranges', () => {
    expect(readLine('Late assignments lose 10% per day')).toBeNull();
    expect(readLine('You must achieve at least 50% on the final exam to pass')).toBeNull();
    expect(readLine('A+ 90-100%')).toBeNull();
    expect(readLine('Exam average 50% or more')).toBeNull();
    expect(readLine('Approximately 30% of students attend tutorials regularly and this sentence is long')).toBeNull();
  });

  it('cleans names', () => {
    expect(cleanName('1. Assignments (best 8 of 10) –')).toBe('Assignments');
  });
});

describe('parseSyllabus', () => {
  it('a grading table', () => {
    const text = `MATH 135 Fall 2026
Course outline
Mark breakdown
Component Weight
Assignments (best 8 of 10) 20%
Quizzes 10%
Midterm 25%
Final exam 45%
Late assignments are not accepted. Students must pass the final exam to pass the course (50%).`;
    const r = parseSyllabus(text);
    expect(r.best?.categories).toEqual([
      { name: 'Assignments', weightPercent: 20, dropLowest: 2 },
      { name: 'Quizzes', weightPercent: 10, dropLowest: 0 },
      { name: 'Midterm', weightPercent: 25, dropLowest: 0 },
      { name: 'Final exam', weightPercent: 45, dropLowest: 0 },
    ]);
    expect(r.best?.total).toBe(100);
    expect(r.warnings).toEqual([]);
  });

  it('a drop rule on the next line', () => {
    expect(cats(`Tutorial quizzes 10%
The lowest two will be dropped.
Midterm 40%
Final 50%`)).toEqual([
      { name: 'Tutorial quizzes', weightPercent: 10, dropLowest: 2 },
      { name: 'Midterm', weightPercent: 40, dropLowest: 0 },
      { name: 'Final', weightPercent: 50, dropLowest: 0 },
    ]);
  });

  it('two schemes: picks the first that adds up to 100% and lists both', () => {
    const r = parseSyllabus(`Your grade is the better of:
Scheme 1
Assignments 20%
Midterm 30%
Final 50%
Scheme 2
Assignments 20%
Final 80%`);
    expect(r.schemes).toHaveLength(2);
    expect(r.best).toBe(r.schemes[0]);
    expect(r.schemes[1]!.categories.map((c) => c.weightPercent)).toEqual([20, 80]);
    expect(r.warnings[0]).toContain('2 grading schemes');
  });

  it('warns when the weights do not add up', () => {
    const r = parseSyllabus('Assignments 20%\nMidterm 30%');
    expect(r.best?.total).toBe(50);
    expect(r.warnings[0]).toContain('50%');
  });

  it('nothing found', () => {
    const r = parseSyllabus('Office hours are on Tuesdays.');
    expect(r.best).toBeNull();
    expect(r.warnings[0]).toContain("Couldn't find");
  });
});
