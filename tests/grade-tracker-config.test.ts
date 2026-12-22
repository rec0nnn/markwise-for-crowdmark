// Editing a course's scheme: categories, renames, assignments, overrides, validation.
import { describe, expect, it } from 'vitest';
import {
  assignCategory,
  emptyConfig,
  normalizeConfig,
  setCategories,
  setOverride,
  suggestCategory,
  totalWeight,
  validateCategories,
} from '../src/shared/grades/config';
import { MOCK_COURSE, MOCK_COURSE_CONFIG, MOCK_W1, MOCK_W2 } from './mocks/grades';

describe('setCategories', () => {
  it('a rename carries the assignments along', () => {
    const next = setCategories(
      MOCK_COURSE_CONFIG,
      [
        { name: 'Homework', weightPercent: 30, dropLowest: 1 },
        { name: 'Midterm', weightPercent: 30, dropLowest: 0 },
        { name: 'Final', weightPercent: 40, dropLowest: 0 },
      ],
      { Assignments: 'Homework' },
    );
    expect(next.assessmentCategory[MOCK_W1.assessmentId]).toBe('Homework');
    expect(next.assessmentCategory[MOCK_W2.assessmentId]).toBe('Homework');
    expect(MOCK_COURSE_CONFIG.assessmentCategory[MOCK_W1.assessmentId]).toBe('Assignments'); // not mutated
  });
  it('removing a category unassigns its assessments; overrides are kept', () => {
    const withOverride = setOverride(MOCK_COURSE_CONFIG, MOCK_W1.assessmentId, { score: 30 });
    const next = setCategories(withOverride, [{ name: 'Midterm', weightPercent: 100, dropLowest: 0 }]);
    expect(next.assessmentCategory[MOCK_W1.assessmentId]).toBeUndefined();
    expect(next.overrides[MOCK_W1.assessmentId]).toEqual({ score: 30 });
  });
  it('trims names', () => {
    expect(setCategories(emptyConfig('c'), [{ name: '  Labs ', weightPercent: 10, dropLowest: 0 }]).categories[0]!.name).toBe('Labs');
  });
});

describe('validateCategories', () => {
  it('accepts a normal scheme and does not require 100%', () => {
    expect(validateCategories(MOCK_COURSE_CONFIG.categories)).toEqual([]);
    expect(validateCategories([{ name: 'A', weightPercent: 30, dropLowest: 0 }])).toEqual([]);
  });
  it('flags blank or duplicate names, bad weights, bad drop counts', () => {
    const p = validateCategories([
      { name: '', weightPercent: 10, dropLowest: 0 },
      { name: 'Labs', weightPercent: 120, dropLowest: 0 },
      { name: 'labs', weightPercent: Number.NaN, dropLowest: 1.5 },
    ]);
    const msgs = p.map((x) => `${x.index}:${x.message}`);
    expect(msgs).toContain('0:Give every category a name.');
    expect(msgs).toContain('1:Weights must be between 0 and 100.');
    expect(msgs).toContain('2:"labs" is listed twice.');
    expect(msgs).toContain('2:Weights must be between 0 and 100.');
    expect(msgs).toContain('2:"Drop lowest" must be a whole number, 0 or more.');
  });
  it('totalWeight ignores NaN', () => {
    expect(totalWeight([{ name: 'a', weightPercent: 40, dropLowest: 0 }, { name: 'b', weightPercent: Number.NaN, dropLowest: 0 }])).toBe(40);
  });
});

describe('assignCategory and setOverride', () => {
  it('assigns and unassigns', () => {
    const a = assignCategory(emptyConfig('c'), 'x', 'Labs');
    expect(a.assessmentCategory).toEqual({ x: 'Labs' });
    expect(assignCategory(a, 'x', null).assessmentCategory).toEqual({});
  });
  it('an empty override clears the entry', () => {
    const a = setOverride(emptyConfig('c'), 'x', { score: 5, excluded: false });
    expect(a.overrides).toEqual({ x: { score: 5 } });
    expect(setOverride(a, 'x', {}).overrides).toEqual({});
    expect(setOverride(a, 'x', null).overrides).toEqual({});
    expect(setOverride(a, 'x', { excluded: true }).overrides).toEqual({ x: { excluded: true } });
  });
});

describe('normalizeConfig', () => {
  it('repairs junk from storage without throwing', () => {
    expect(normalizeConfig('c', undefined)).toEqual(emptyConfig('c'));
    expect(normalizeConfig('c', 'nonsense')).toEqual(emptyConfig('c'));
    const n = normalizeConfig('c', {
      categories: [{ name: 'A', weightPercent: 'x', dropLowest: -2 }, null, { weightPercent: 3 }],
      assessmentCategory: [],
      overrides: { a: { score: 1 } },
    });
    expect(n.categories).toEqual([{ name: 'A', weightPercent: 0, dropLowest: 0 }]);
    expect(n.assessmentCategory).toEqual({});
    expect(n.overrides).toEqual({ a: { score: 1 } });
  });
  it('keeps a valid config as is', () => {
    expect(normalizeConfig(MOCK_COURSE, MOCK_COURSE_CONFIG)).toEqual(MOCK_COURSE_CONFIG);
  });
});

describe('suggestCategory', () => {
  const cats = MOCK_COURSE_CONFIG.categories;
  it('matches singular/plural names in the title', () => {
    expect(suggestCategory('Assignment 3', cats)).toBe('Assignments');
    expect(suggestCategory('Midterm 1', cats)).toBe('Midterm');
    expect(suggestCategory('Final Exam', cats)).toBe('Final');
  });
  it('returns null when unsure', () => {
    expect(suggestCategory('Quiz 3', cats)).toBeNull();
  });
});
