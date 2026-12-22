// Keeps the shared mocks honest: they must cover the cases the feature agents rely on.
import { describe, expect, it } from 'vitest';
import { MOCK_COURSE, MOCK_COURSE_CONFIG, MOCK_EXPECTED, MOCK_GRADES } from './mocks/grades';

describe('grade mocks', () => {
  const grades = Object.values(MOCK_GRADES);

  it('one course, three graded assessments with consistent totals', () => {
    expect(grades).toHaveLength(3);
    for (const g of grades) {
      expect(g.course).toBe(MOCK_COURSE);
      expect(g.url.endsWith(`/student/assessments/${g.assessmentId}`)).toBe(true);
      expect(g.questions.reduce((n, q) => n + (q.score ?? 0), 0)).toBe(g.score);
      expect(g.questions.reduce((n, q) => n + q.outOf, 0)).toBe(g.outOf);
    }
  });

  it('has grader comments and an unmarked question', () => {
    expect(grades.flatMap((g) => g.questions.flatMap((q) => q.comments)).length).toBeGreaterThan(3);
    expect(grades.some((g) => g.questions.some((q) => q.score === null))).toBe(true);
  });

  it('has a drop-lowest category whose dropped assessment is the lowest', () => {
    const cat = MOCK_COURSE_CONFIG.categories.find((c) => c.dropLowest > 0)!;
    const inCat = grades.filter((g) => MOCK_COURSE_CONFIG.assessmentCategory[g.assessmentId] === cat.name);
    const lowest = [...inCat].sort((a, b) => a.score / a.outOf - b.score / b.outOf)[0]!;
    expect(MOCK_EXPECTED.droppedAssessmentIds).toEqual([lowest.assessmentId]);
    expect(MOCK_COURSE_CONFIG.categories.reduce((n, c) => n + c.weightPercent, 0)).toBe(100);
  });
});
