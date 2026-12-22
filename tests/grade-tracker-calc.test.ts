// Grade math: weighted average, drop lowest, empty categories, overrides, final calculator.
import { describe, expect, it } from 'vitest';
import {
  applyOverride,
  dropLowest,
  formatPercent,
  neededOnCategory,
  summarizeCourse,
} from '../src/shared/grades/calc';
import type { CourseConfig, GradedAssessment } from '../src/shared/types';
import {
  MOCK_COURSE,
  MOCK_COURSE_CONFIG,
  MOCK_COURSE_CONFIG_WITH_OVERRIDE,
  MOCK_EXPECTED,
  MOCK_GRADES,
  MOCK_MIDTERM,
  MOCK_W1,
  MOCK_W2,
} from './mocks/grades';

const grades = Object.values(MOCK_GRADES);

function g(id: string, score: number, outOf: number, returnedAt = '2026-10-01T00:00:00.000Z', course = 'c'): GradedAssessment {
  return { assessmentId: id, course, title: id.toUpperCase(), score, outOf, returnedAt, url: `https://app.crowdmark.com/student/assessments/${id}`, questions: [] };
}
function cfg(partial: Partial<CourseConfig>): CourseConfig {
  return { course: 'c', categories: [], assessmentCategory: {}, overrides: {}, ...partial };
}

describe('summarizeCourse with the shared mocks', () => {
  it('matches MOCK_EXPECTED', () => {
    const s = summarizeCourse(MOCK_COURSE, grades, MOCK_COURSE_CONFIG);
    const cat = (n: string) => s.categories.find((c) => c.name === n)!;
    expect(s.weighted).toBe(true);
    expect(cat('Assignments').percent).toBeCloseTo(MOCK_EXPECTED.assignmentsPercent);
    expect(cat('Midterm').percent).toBeCloseTo(MOCK_EXPECTED.midtermPercent);
    expect(cat('Final').percent).toBeNull();
    expect(s.gradedWeightPercent).toBe(MOCK_EXPECTED.gradedWeightPercent);
    expect(s.currentPercent).toBeCloseTo(MOCK_EXPECTED.currentPercent);
    expect(s.all.filter((e) => e.dropped).map((e) => e.assessmentId)).toEqual(MOCK_EXPECTED.droppedAssessmentIds);
    expect(s.missingCategories).toEqual(['Final']);
    expect(s.totalWeightPercent).toBe(100);
    expect(s.unassigned).toEqual([]);
  });

  it('what-if override: W2 remarked to 29/30 drops W1 instead', () => {
    const s = summarizeCourse(MOCK_COURSE, grades, MOCK_COURSE_CONFIG_WITH_OVERRIDE);
    const w = MOCK_EXPECTED.withOverride;
    expect(s.categories[0]!.percent).toBeCloseTo(w.assignmentsPercent);
    expect(s.currentPercent).toBeCloseTo(w.currentPercent);
    expect(s.all.filter((e) => e.dropped).map((e) => e.assessmentId)).toEqual(w.droppedAssessmentIds);
    const w2 = s.all.find((e) => e.assessmentId === MOCK_W2.assessmentId)!;
    expect(w2).toMatchObject({ overridden: true, score: 29, recordedScore: 18, outOf: 30 });
  });

  it('lists newest first and ignores other courses', () => {
    const other = g('x', 1, 10, '2026-12-01T00:00:00.000Z', 'other-course');
    const s = summarizeCourse(MOCK_COURSE, [...grades, other], MOCK_COURSE_CONFIG);
    expect(s.all.map((e) => e.assessmentId)).toEqual([MOCK_MIDTERM.assessmentId, MOCK_W2.assessmentId, MOCK_W1.assessmentId]);
  });
});

describe('weighted average from graded work only', () => {
  const two = cfg({
    categories: [
      { name: 'A', weightPercent: 20, dropLowest: 0 },
      { name: 'B', weightPercent: 80, dropLowest: 0 },
    ],
    assessmentCategory: { a1: 'A', a2: 'A', b1: 'B' },
  });

  it('averages percentages equally inside a category, not points', () => {
    // a1 = 100% of 10 pts, a2 = 50% of 100 pts: equal weight = 75%, not 54.5%.
    const s = summarizeCourse('c', [g('a1', 10, 10), g('a2', 50, 100)], two);
    expect(s.categories[0]!.percent).toBeCloseTo(75);
    expect(s.currentPercent).toBeCloseTo(75); // B has no grades: A alone counts
    expect(s.gradedWeightPercent).toBe(20);
    expect(s.missingCategories).toEqual(['B']);
  });

  it('weights categories by weightPercent', () => {
    const s = summarizeCourse('c', [g('a1', 5, 10), g('b1', 9, 10)], two);
    expect(s.currentPercent).toBeCloseTo((50 * 20 + 90 * 80) / 100);
    expect(s.missingCategories).toEqual([]);
  });

  it('weights that add up to less than 100 are scaled', () => {
    const c = cfg({ categories: [{ name: 'A', weightPercent: 30, dropLowest: 0 }, { name: 'B', weightPercent: 30, dropLowest: 0 }], assessmentCategory: { a1: 'A', b1: 'B' } });
    const s = summarizeCourse('c', [g('a1', 6, 10), g('b1', 8, 10)], c);
    expect(s.currentPercent).toBeCloseTo(70);
    expect(s.totalWeightPercent).toBe(60);
  });

  it('nothing graded: null average, every weighted category missing', () => {
    const s = summarizeCourse('c', [], two);
    expect(s.currentPercent).toBeNull();
    expect(s.missingCategories).toEqual(['A', 'B']);
  });

  it('a 0% weight category does not count and is not "missing"', () => {
    const c = cfg({ categories: [{ name: 'A', weightPercent: 100, dropLowest: 0 }, { name: 'Bonus', weightPercent: 0, dropLowest: 0 }], assessmentCategory: { a1: 'A', x: 'Bonus' } });
    const s = summarizeCourse('c', [g('a1', 7, 10), g('x', 0, 10)], c);
    expect(s.currentPercent).toBeCloseTo(70);
    expect(s.missingCategories).toEqual([]);
  });

  it('unassigned assessments, or ones in a deleted category, do not count in a weighted course', () => {
    const c = { ...two, assessmentCategory: { a1: 'A', z: 'Gone' } };
    const s = summarizeCourse('c', [g('a1', 8, 10), g('z', 0, 10), g('y', 0, 10)], c);
    expect(s.currentPercent).toBeCloseTo(80);
    expect(s.unassigned.map((e) => e.assessmentId).sort()).toEqual(['y', 'z']);
  });

  it('no scheme: total points over total out-of', () => {
    const s = summarizeCourse('c', [g('a', 10, 10), g('b', 50, 100)], undefined);
    expect(s.weighted).toBe(false);
    expect(s.currentPercent).toBeCloseTo((60 / 110) * 100);
  });

  it('a scheme whose weights are all 0 counts as no scheme', () => {
    const s = summarizeCourse('c', [g('a', 1, 2)], cfg({ categories: [{ name: 'A', weightPercent: 0, dropLowest: 0 }] }));
    expect(s.weighted).toBe(false);
    expect(s.currentPercent).toBeCloseTo(50);
  });

  it('an assessment out of 0 is listed but never counted', () => {
    const s = summarizeCourse('c', [g('a', 0, 0), g('b', 3, 4)], undefined);
    expect(s.all).toHaveLength(2);
    expect(s.currentPercent).toBeCloseTo(75);
  });
});

describe('drop lowest N', () => {
  const items = (pcts: number[]) => pcts.map((p, i) => applyOverride(g(`a${i}`, p, 100, `2026-10-0${i + 1}T00:00:00.000Z`), undefined, 'A'));

  it('drops the N lowest', () => {
    expect([...dropLowest(items([70, 40, 90, 50]), 2)].sort()).toEqual(['a1', 'a3']);
  });
  it('never drops everything: keeps at least one', () => {
    expect(dropLowest(items([70, 40]), 5)).toEqual(new Set(['a1']));
    expect(dropLowest(items([70]), 1).size).toBe(0);
    expect(dropLowest([], 1).size).toBe(0);
  });
  it('ties drop the earlier-returned one, stably', () => {
    expect(dropLowest(items([60, 60, 90]), 1)).toEqual(new Set(['a0']));
  });
  it('ignores bad N', () => {
    expect(dropLowest(items([1, 2]), -1).size).toBe(0);
    expect(dropLowest(items([1, 2]), Number.NaN).size).toBe(0);
    expect(dropLowest(items([1, 2, 3]), 1.9).size).toBe(1);
  });
  it('excluded items are not dropped and not counted towards the drop', () => {
    const list = items([10, 50, 80]);
    list[0]!.excluded = true;
    expect(dropLowest(list, 1)).toEqual(new Set(['a1']));
  });
  it('in a course, excluded + dropped both leave the average', () => {
    const c = cfg({
      categories: [{ name: 'A', weightPercent: 100, dropLowest: 1 }],
      assessmentCategory: { a: 'A', b: 'A', c: 'A' },
      overrides: { a: { excluded: true } },
    });
    const s = summarizeCourse('c', [g('a', 0, 10), g('b', 5, 10), g('c', 9, 10)], c);
    expect(s.currentPercent).toBeCloseTo(90);
    expect(s.categories[0]!.counted).toBe(1);
  });
});

describe('overrides', () => {
  it('replaces score and out-of, keeps the recorded numbers', () => {
    const e = applyOverride(g('a', 18, 30), { score: 20, outOf: 25 });
    expect(e).toMatchObject({ score: 20, outOf: 25, recordedScore: 18, recordedOutOf: 30, overridden: true, percent: 80 });
  });
  it('an override equal to the recorded mark is not "edited"', () => {
    expect(applyOverride(g('a', 18, 30), { score: 18 }).overridden).toBe(false);
  });
  it('ignores unusable override numbers', () => {
    const e = applyOverride(g('a', 18, 30), { score: -1, outOf: 0 });
    expect(e).toMatchObject({ score: 18, outOf: 30, overridden: false });
    expect(applyOverride(g('a', 18, 30), { score: Number.NaN }).score).toBe(18);
  });
  it('a score above out-of (bonus) is allowed', () => {
    expect(applyOverride(g('a', 18, 30), { score: 33 }).percent).toBeCloseTo(110);
  });
  it('excluded leaves an unweighted course too', () => {
    const s = summarizeCourse('c', [g('a', 0, 10), g('b', 8, 10)], cfg({ overrides: { a: { excluded: true } } }));
    expect(s.currentPercent).toBeCloseTo(80);
  });
});

describe('what do I need on the final?', () => {
  const mock = summarizeCourse(MOCK_COURSE, grades, MOCK_COURSE_CONFIG); // 86% over 60% of the grade

  it('reachable target', () => {
    const r = neededOnCategory(mock, 'Final', 80);
    expect(r.kind).toBe('reachable');
    if (r.kind !== 'reachable') return;
    // 0.6 * 86 + 0.4 * x = 80  →  x = 71
    expect(r.needed).toBeCloseTo(71);
    expect(r.atZero).toBeCloseTo(51.6);
    expect(r.atFull).toBeCloseTo(91.6);
  });

  it('says when a target is unreachable, with the best possible result', () => {
    const r = neededOnCategory(mock, 'Final', 95);
    expect(r.kind).toBe('unreachable');
    if (r.kind !== 'unreachable') return;
    expect(r.needed).toBeCloseTo(108.5);
    expect(r.atFull).toBeCloseTo(91.6);
  });

  it('exactly 100% needed is reachable', () => {
    const r = neededOnCategory(mock, 'Final', 91.6);
    expect(r.kind).toBe('reachable');
  });

  it('secured when even 0% reaches the target', () => {
    const r = neededOnCategory(mock, 'Final', 50);
    expect(r.kind).toBe('secured');
  });

  it('with no grades at all, needed = target', () => {
    const s = summarizeCourse('c', [], cfg({ categories: [{ name: 'Final', weightPercent: 50, dropLowest: 0 }, { name: 'A', weightPercent: 50, dropLowest: 0 }] }));
    const r = neededOnCategory(s, 'Final', 65);
    expect(r).toMatchObject({ kind: 'reachable' });
    if (r.kind === 'reachable') expect(r.needed).toBeCloseTo(65);
  });

  it('refuses invalid questions', () => {
    expect(neededOnCategory(mock, 'Midterm', 80)).toEqual({ kind: 'invalid', reason: 'has-grades' });
    expect(neededOnCategory(mock, 'Nope', 80)).toEqual({ kind: 'invalid', reason: 'unknown-category' });
    expect(neededOnCategory(mock, 'Final', Number.NaN)).toEqual({ kind: 'invalid', reason: 'bad-target' });
    expect(neededOnCategory(mock, 'Final', -5)).toEqual({ kind: 'invalid', reason: 'bad-target' });
    const unweighted = summarizeCourse('c', [g('a', 1, 2)], undefined);
    expect(neededOnCategory(unweighted, 'Final', 80)).toEqual({ kind: 'invalid', reason: 'no-scheme' });
    const zero = summarizeCourse('c', [g('a', 1, 2)], cfg({ categories: [{ name: 'A', weightPercent: 100, dropLowest: 0 }, { name: 'F', weightPercent: 0, dropLowest: 0 }], assessmentCategory: { a: 'A' } }));
    expect(neededOnCategory(zero, 'F', 80)).toEqual({ kind: 'invalid', reason: 'zero-weight' });
  });
});

describe('formatPercent', () => {
  it('one decimal, dash for null', () => {
    expect(formatPercent(86)).toBe('86.0%');
    expect(formatPercent((29 / 30) * 100)).toBe('96.7%');
    expect(formatPercent(null)).toBe('–');
  });
});
