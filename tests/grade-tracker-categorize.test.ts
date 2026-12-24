import { describe, expect, it } from 'vitest';
import { autoCategory, seriesKey, summarizeCourse, titleCore } from '../src/shared/grades';
import type { GradeCategory, GradedAssessment } from '../src/shared/types';

const cats = (...names: string[]): GradeCategory[] => names.map((name) => ({ name, weightPercent: 10, dropLowest: 0 }));

// Category sets read from real outline.uwaterloo.ca pages (see tests/grade-tracker-outline.test.ts).
const MATH137 = cats('Quizzes', 'Midterm Exam', 'Final Exam');
const MATH135_W26 = cats('Weekly Assessments', 'Midterm', 'Final Exam');
const MATH135_081 = cats('Möbius Assignments', 'Written Assignments', 'Midterm', 'Final Examination');

describe('titleCore and seriesKey', () => {
  it('strip the term and course code from real Crowdmark titles', () => {
    expect(titleCore('Fall 2026 MATH 137 Quiz 4')).toBe('quiz 4');
    expect(titleCore('Fall 2026 CS 135 Midterm')).toBe('midterm');
    expect(titleCore('W3')).toBe('w3');
  });
  it('give one key per series', () => {
    expect(seriesKey('W3')).toBe(seriesKey('W10'));
    expect(seriesKey('Fall 2026 MATH 137 Quiz 1')).toBe(seriesKey('Fall 2026 MATH 137 Quiz 10'));
    expect(seriesKey('Quiz 1')).not.toBe(seriesKey('Midterm'));
  });
});

describe('autoCategory with real titles (fixtures/api)', () => {
  it.each([
    ['Fall 2026 MATH 137 Quiz 4', MATH137, 'Quizzes'],
    ['Fall 2026 MATH 137 Midterm', MATH137, 'Midterm Exam'],
    ['Fall 2026 CS 135 Quiz', MATH137, 'Quizzes'],
    ['W3', MATH135_W26, 'Weekly Assessments'],
    ['Quiz 3', MATH135_W26, 'Weekly Assessments'], // the only category that isn't a test
    ['Midterm', MATH135_W26, 'Midterm'],
    ['W3', MATH135_081, 'Written Assignments'], // "W" fits Written, not Möbius
    ['Midterm', MATH135_081, 'Midterm'],
  ])('%s -> %s', (title, categories, want) => expect(autoCategory(title, categories)).toBe(want));
});

describe('autoCategory rules', () => {
  it.each([
    ['Assignment 3', cats('Assignments', 'Midterm', 'Final'), 'Assignments'],
    ['A2', cats('Assignments', 'Quizzes', 'Final Exam'), 'Assignments'],
    ['HW 5', cats('Homework', 'Exams'), 'Homework'],
    ['Q4', cats('Assignments', 'Quizzes', 'Final Exam'), 'Quizzes'],
    ['Lab 2', cats('Labs', 'Assignments', 'Final'), 'Labs'],
    ['Test 2', cats('Assignments', 'Midterm', 'Final Exam'), 'Midterm'], // not the final
    ['Final Examination', cats('Assignments', 'Midterm Exam', 'Final Exam'), 'Final Exam'],
    ['Final Exam', cats('Tests', 'Exams'), 'Exams'],
    ['Midterm 2', cats('Midterms', 'Final'), 'Midterms'],
  ])('%s -> %s', (title, categories, want) => expect(autoCategory(title, categories)).toBe(want));

  it('gives no guess when unsure', () => {
    expect(autoCategory('Quiz 3', cats('Assignments', 'Midterm', 'Final'))).toBeNull(); // a quiz isn't an assignment
    expect(autoCategory('W3', cats('Written Assignments', 'Weekly Quizzes', 'Final'))).toBeNull(); // tie
    expect(autoCategory('Bonus', cats('Assignments', 'Participation', 'Final'))).toBeNull();
    expect(autoCategory('Quiz 1', [])).toBeNull();
  });

  it("follows the student's choices for the same series", () => {
    const c = cats('Problem Sets', 'Tutorials', 'Final');
    expect(autoCategory('W4', c)).toBeNull();
    expect(autoCategory('W4', c, [{ title: 'W3', category: 'Tutorials' }])).toBe('Tutorials');
    // Choices that disagree within a series teach nothing.
    expect(
      autoCategory('W4', c, [
        { title: 'W3', category: 'Tutorials' },
        { title: 'W2', category: 'Problem Sets' },
      ]),
    ).toBeNull();
  });
});

describe('titles with a topic after the number', () => {
  const c = cats('Weekly Assignments', 'Labs', 'Final Exam');
  const sorted = [{ title: 'Checkpoint 1: Limits', category: 'Labs' }];

  it.each([
    'Checkpoint 2: Derivatives',
    'Checkpoint 2 - Derivatives',
    'Checkpoint 2 (Derivatives)',
    'Fall 2026 MATH 137 Checkpoint 2: Derivatives',
    'Checkpoint 2',
  ])('%s follows Checkpoint 1: Limits', (title) => expect(autoCategory(title, c, sorted)).toBe('Labs'));

  it('keeps the part after the number when it says what kind of work it is', () => {
    expect(seriesKey('Week 3: Quiz')).not.toBe(seriesKey('Week 3: Assignment'));
  });

  it('does not mistake a course code for the number', () => {
    expect(seriesKey('CS61A: Checkpoint 3')).not.toBe(seriesKey('CS61A: Survey 3'));
  });
});

describe('numbered categories', () => {
  const c = cats('Midterm 1', 'Midterm 2', 'Final Exam');

  it.each([
    ['Midterm 1', 'Midterm 1'],
    ['Midterm 2', 'Midterm 2'],
    ['MT2', 'Midterm 2'],
    ['Fall 2026 MATH 137 Midterm 2', 'Midterm 2'],
  ])('%s -> %s', (title, want) => expect(autoCategory(title, c)).toBe(want));

  it('are not learned from: sorting Midterm 1 does not pull Midterm 2 in', () => {
    expect(autoCategory('Midterm 2', c, [{ title: 'Midterm 1', category: 'Midterm 1' }])).toBe('Midterm 2');
  });

  it('give no guess when no category has that number, or the title has none', () => {
    expect(autoCategory('Midterm 3', c)).toBeNull();
    expect(autoCategory('Midterm', c)).toBeNull();
  });
});

describe('titles Markwise does not recognise', () => {
  const c = cats('Homework', 'Midterm Exam', 'Final Exam');

  it('are not put in the only coursework category', () => {
    expect(autoCategory('Checkpoint 1', c)).toBeNull();
  });
  it('a prelim is a midterm', () => {
    expect(autoCategory('Prelim 1', c)).toBe('Midterm Exam');
  });
  it.each(['W3', 'Week 3', 'Coursework 1'])('%s is still coursework', (title) => {
    expect(autoCategory(title, c)).toBe('Homework');
  });
});

describe('summarizeCourse with automatic categories', () => {
  const g = (assessmentId: string, title: string, score: number): GradedAssessment => ({
    assessmentId,
    course: 'c',
    title,
    score,
    outOf: 10,
    returnedAt: `2026-10-0${assessmentId.length}T00:00:00.000Z`,
    url: `https://app.crowdmark.com/student/assessments/${assessmentId}`,
    questions: [],
  });
  const grades = [g('q1', 'Fall 2026 MATH 137 Quiz 1', 8), g('q2', 'Fall 2026 MATH 137 Quiz 2', 6), g('mt', 'Fall 2026 MATH 137 Midterm', 7)];
  const config = (assessmentCategory: Record<string, string> = {}) => ({
    course: 'c',
    categories: [
      { name: 'Quizzes', weightPercent: 20, dropLowest: 1 },
      { name: 'Midterm Exam', weightPercent: 30, dropLowest: 0 },
      { name: 'Final Exam', weightPercent: 50, dropLowest: 0 },
    ],
    assessmentCategory,
    overrides: {},
  });

  it('sorts everything without any choices and counts it', () => {
    const s = summarizeCourse('c', grades, config());
    expect(s.unassigned).toEqual([]);
    expect(s.all.every((e) => e.categoryGuessed)).toBe(true);
    expect(s.categories[0]!.percent).toBe(80); // Quiz 2 dropped
    expect(s.currentPercent).toBeCloseTo((80 * 20 + 70 * 30) / 50);
  });

  it("the student's choice wins, and '' means not counted", () => {
    const s = summarizeCourse('c', grades, config({ mt: '', q2: 'Midterm Exam' }));
    const by = Object.fromEntries(s.all.map((e) => [e.assessmentId, e]));
    expect(by.mt).toMatchObject({ category: null, categoryGuessed: false, categoryNotCounted: true, suggestedCategory: 'Midterm Exam' });
    expect(by.q2).toMatchObject({ category: 'Midterm Exam', categoryGuessed: false, suggestedCategory: 'Quizzes' });
    // Quiz 1 follows the choice made for Quiz 2 (same series).
    expect(by.q1).toMatchObject({ category: 'Midterm Exam', categoryGuessed: true });
  });

  it('a choice for a category that no longer exists falls back to the guess', () => {
    const s = summarizeCourse('c', grades, config({ q1: 'Old name' }));
    expect(s.all.find((e) => e.assessmentId === 'q1')).toMatchObject({ category: 'Quizzes', categoryGuessed: true });
  });
});
