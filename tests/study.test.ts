// Study Tools logic (src/shared/study/), built on the shared grade mocks.
import { describe, expect, it } from 'vitest';
import { MOCK_COURSE, MOCK_COURSE_NAME, MOCK_GRADES, MOCK_MIDTERM, MOCK_W1, MOCK_W2 } from './mocks/grades';
import {
  coursesWithGrades,
  formatPages,
  formatScore,
  lostMarksByAssessment,
  mistakesIn,
} from '../src/shared/study/mistakes';
import type { GradedAssessment } from '../src/shared/types';

const OTHER: GradedAssessment = {
  ...MOCK_W1,
  assessmentId: 'cs-135-a1',
  course: 'cs-135-fall-2026',
  title: 'A1',
  returnedAt: '2026-09-20T00:00:00.000Z',
  url: 'https://app.crowdmark.com/student/assessments/cs-135-a1',
  questions: [{ label: 'Q1', score: 2.5, outOf: 4, comments: ['INDUCTION hypothesis unused'], pageRefs: [1] }],
};

describe('lost-mark questions', () => {
  it('picks questions below full marks and unmarked ones, grouped by assessment, oldest first', () => {
    const groups = lostMarksByAssessment(MOCK_GRADES, MOCK_COURSE);
    expect(groups.map((g) => g.assessment.assessmentId)).toEqual([
      MOCK_W1.assessmentId,
      MOCK_W2.assessmentId,
      MOCK_MIDTERM.assessmentId,
    ]);
    expect(groups.map((g) => g.mistakes.map((m) => m.label))).toEqual([
      ['Q2'],
      ['Q1', 'Q2', 'Q3'],
      ['Q2', 'Q3', 'Q4(b)'],
    ]);
  });

  it('counts the marks lost, and a null score as all of them', () => {
    const mid = mistakesIn(MOCK_MIDTERM);
    expect(mid.find((m) => m.label === 'Q2')).toMatchObject({ score: 12, outOf: 15, lost: 3 });
    expect(mid.find((m) => m.label === 'Q4(b)')).toMatchObject({ score: null, outOf: 5, lost: 5 });
  });

  it('leaves out assessments with full marks and other courses', () => {
    const perfect: GradedAssessment = { ...MOCK_W1, assessmentId: 'p', questions: [MOCK_W1.questions[0]!] };
    expect(lostMarksByAssessment({ p: perfect }, MOCK_COURSE)).toEqual([]);
    const all = { ...MOCK_GRADES, [OTHER.assessmentId]: OTHER };
    expect(lostMarksByAssessment(all, OTHER.course).map((g) => g.assessment.title)).toEqual(['A1']);
    expect(lostMarksByAssessment(all).length).toBe(4);
    expect(lostMarksByAssessment(undefined)).toEqual([]);
  });

  it('formats scores and pages', () => {
    expect(formatScore(3, 5)).toBe('3/5');
    expect(formatScore(2.5, 4)).toBe('2.5/4');
    expect(formatScore(1 / 3, 1)).toBe('0.33/1');
    expect(formatScore(null, 5)).toBe('–/5');
    expect(formatPages([3, 4])).toBe('pages 3, 4');
    expect(formatPages([1])).toBe('page 1');
    expect(formatPages([])).toBe('');
  });

  it('lists courses with grades, using stored names', () => {
    const all = { ...MOCK_GRADES, [OTHER.assessmentId]: OTHER };
    expect(coursesWithGrades(all, { [MOCK_COURSE]: { slug: MOCK_COURSE, name: MOCK_COURSE_NAME } })).toEqual([
      { slug: 'cs-135-fall-2026', name: 'cs-135-fall-2026' },
      { slug: MOCK_COURSE, name: MOCK_COURSE_NAME },
    ]);
  });
});

describe('formatScore with an unknown maximum (integrator)', () => {
  it('shows points only when outOf is 0', async () => {
    const { formatScore } = await import('../src/shared/study/mistakes');
    expect(formatScore(3.5, 0)).toBe('3.5 pts');
    expect(formatScore(null, 0)).toBe('–');
    expect(formatScore(4.5, 5)).toBe('4.5/5');
  });
});
