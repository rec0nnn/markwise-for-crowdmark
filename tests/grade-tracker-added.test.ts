// Assessments the student adds by hand: stored in the course config, counted like any other mark.
import { describe, expect, it } from 'vitest';
import {
  addAssessment,
  emptyConfig,
  normalizeConfig,
  removeAdded,
  setCategories,
  setOverride,
  updateAdded,
  validateAdded,
} from '../src/shared/grades/config';
import { summarizeCourse } from '../src/shared/grades/calc';
import { gradesToCsv, GRADES_CSV_HEADER } from '../src/shared/export/csv';
import type { CourseConfig } from '../src/shared/types';
import { MOCK_COURSE, MOCK_COURSE_CONFIG, MOCK_GRADES, MOCK_W2 } from './mocks/grades';

const AT = '2026-12-01T00:00:00.000Z';
const add = (config: CourseConfig, title: string, score: number, outOf: number, category: string | null, id = `added:${title}`) =>
  addAssessment(config, { id, title, score, outOf, addedAt: AT }, category);
const list = Object.values(MOCK_GRADES);

describe('editing added assessments', () => {
  it('adds one in the chosen category without mutating the config', () => {
    const next = add(MOCK_COURSE_CONFIG, '  Paper quiz ', 8, 10, 'Midterm', 'added:1');
    expect(next.added).toEqual([{ id: 'added:1', title: 'Paper quiz', score: 8, outOf: 10, addedAt: AT }]);
    expect(next.assessmentCategory['added:1']).toBe('Midterm');
    expect(MOCK_COURSE_CONFIG.added).toBeUndefined();
  });

  it('updates only the one edited', () => {
    const two = add(add(emptyConfig('c'), 'A', 1, 10, null), 'B', 2, 10, null);
    const next = updateAdded(two, 'added:A', { title: 'A2', score: 5, outOf: 20 });
    expect(next.added!.map((a) => [a.title, a.score, a.outOf])).toEqual([['A2', 5, 20], ['B', 2, 10]]);
  });

  it('removing one also removes its category and its "leave out"', () => {
    const cfg = setOverride(add(MOCK_COURSE_CONFIG, 'Quiz', 8, 10, 'Midterm'), 'added:Quiz', { excluded: true });
    const next = removeAdded(cfg, 'added:Quiz');
    expect(next.added ?? []).toEqual([]);
    expect(next.assessmentCategory).toEqual(MOCK_COURSE_CONFIG.assessmentCategory);
    expect(next.overrides).toEqual(MOCK_COURSE_CONFIG.overrides);
  });

  it('survives storage and a change of weights, following a category rename', () => {
    const cfg = normalizeConfig(MOCK_COURSE, JSON.parse(JSON.stringify(add(MOCK_COURSE_CONFIG, 'Quiz', 8, 10, 'Midterm'))));
    const next = setCategories(cfg, [{ name: 'Tests', weightPercent: 100, dropLowest: 0 }], { Midterm: 'Tests' });
    expect(next.added).toHaveLength(1);
    expect(next.assessmentCategory['added:Quiz']).toBe('Tests');
  });

  it('drops unusable stored entries', () => {
    const good = { id: 'added:1', title: 'Quiz', score: 8, outOf: 10, addedAt: AT };
    const raw = { added: [null, good, { ...good, id: 'added:2', score: 'x' }, { ...good, id: 'added:3', outOf: 0 }, { id: 'added:4' }] };
    expect(normalizeConfig('c', raw).added).toEqual([good]);
    expect(normalizeConfig('c', { added: 'nope' }).added).toBeUndefined();
  });

  it('needs a name, a mark of 0 or more and an out-of above 0; bonus marks are fine', () => {
    expect(validateAdded({ title: 'Quiz', score: 0, outOf: 10 })).toEqual([]);
    expect(validateAdded({ title: 'Quiz', score: 12, outOf: 10 })).toEqual([]);
    expect(validateAdded({ title: ' ', score: -1, outOf: 0 })).toEqual([
      'Give it a name.',
      'Enter a mark of 0 or more.',
      'Enter an "out of" above 0.',
    ]);
    expect(validateAdded({ title: 'Quiz', score: NaN, outOf: NaN })).toHaveLength(2);
  });
});

describe('added assessments in the course average', () => {
  it('count in their category like a recorded one', () => {
    const cfg = add(MOCK_COURSE_CONFIG, 'Final', 45, 50, 'Final');
    const before = summarizeCourse(MOCK_COURSE, list, MOCK_COURSE_CONFIG);
    const s = summarizeCourse(MOCK_COURSE, list, cfg);
    expect(s.categories.find((c) => c.name === 'Final')!.percent).toBe(90);
    expect(s.missingCategories).toEqual([]);
    expect(s.currentPercent).toBeCloseTo((before.currentPercent! * 60 + 90 * 40) / 100, 9);
    const e = s.all.find((x) => x.title === 'Final')!;
    expect(e).toMatchObject({ added: true, overridden: false, categoryGuessed: false, category: 'Final' });
    expect(s.all.filter((x) => x.added)).toHaveLength(1);
  });

  it('take part in drop lowest', () => {
    const s = summarizeCourse(MOCK_COURSE, list, add(MOCK_COURSE_CONFIG, 'W0', 0, 10, 'Assignments'));
    expect(s.all.filter((e) => e.dropped).map((e) => e.title)).toEqual(['W0']);
  });

  it('count without a scheme or any recorded grade, and can be left out', () => {
    const cfg = add(emptyConfig('c'), 'Lab', 41, 50, null);
    expect(summarizeCourse('c', [], cfg).currentPercent).toBeCloseTo(82, 9);
    expect(summarizeCourse('c', [], setOverride(cfg, 'added:Lab', { excluded: true })).currentPercent).toBeNull();
  });

  it('flags one Crowdmark has since returned under the same name', () => {
    const cfg = add(add(MOCK_COURSE_CONFIG, ` ${MOCK_W2.title.toLowerCase()}`, 8, 10, null, 'added:dup'), 'Quiz', 8, 10, null);
    const flagged = summarizeCourse(MOCK_COURSE, list, cfg).all.filter((e) => e.alsoOnCrowdmark);
    expect(flagged.map((e) => e.assessmentId)).toEqual(['added:dup']);
  });
});

describe('added assessments in the CSV', () => {
  it('are listed and marked, even in a course with no recorded grades', () => {
    const lines = gradesToCsv(MOCK_GRADES, { c: add(emptyConfig('c'), 'Lab', 41, 50, null) }, {}).slice(1).trim().split('\r\n');
    expect(GRADES_CSV_HEADER.at(-1)).toBe('Added by you');
    expect(lines).toContain('c,Lab,,41,50,82,,,no,no,no,,,yes');
    expect(lines.filter((l) => l.endsWith(',no'))).toHaveLength(list.length);
  });
});
