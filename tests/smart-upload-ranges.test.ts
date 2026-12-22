import { describe, expect, it } from 'vitest';
import {
  defaultSpec,
  describeProblem,
  formatRange,
  formatSpec,
  labelKey,
  parseRange,
  parseSpec,
  partFileName,
  validate,
} from '../src/content/smart-upload/ranges';

describe('parseRange', () => {
  it('reads single pages and ranges', () => {
    expect(parseRange('1-2, 5, 7-9')).toEqual({ pages: [1, 2, 5, 7, 8, 9], bad: [] });
  });
  it('accepts spaces and en dashes around ranges', () => {
    expect(parseRange('1 - 3  4–5').pages).toEqual([1, 2, 3, 4, 5]);
  });
  it('treats reversed ranges as forward and drops duplicates', () => {
    expect(parseRange('4-2, 3').pages).toEqual([2, 3, 4]);
  });
  it('reports parts it cannot read', () => {
    expect(parseRange('1, x, 2-, 3')).toEqual({ pages: [1, 3], bad: ['x', '2-'] });
  });
  it('is empty for empty text', () => {
    expect(parseRange('  ')).toEqual({ pages: [], bad: [] });
  });
});

describe('formatRange', () => {
  it('compresses runs', () => {
    expect(formatRange([1, 2, 3, 5, 7, 8])).toBe('1-3, 5, 7-8');
    expect(formatRange([])).toBe('');
  });
});

describe('parseSpec', () => {
  it('reads the example format', () => {
    const { entries, stray } = parseSpec('Q1: 1-2, Q2: 3, Q3: 4-6');
    expect(stray).toBe('');
    expect(entries.map((e) => [e.label, e.pages])).toEqual([
      ['Q1', [1, 2]],
      ['Q2', [3]],
      ['Q3', [4, 5, 6]],
    ]);
  });
  it('allows lists inside an entry and other separators between entries', () => {
    const { entries } = parseSpec('Q1(a): 1, 3\nQ1(b): 2; Q2: 4-5, 7');
    expect(entries.map((e) => [e.label, e.pages])).toEqual([
      ['Q1(a)', [1, 3]],
      ['Q1(b)', [2]],
      ['Q2', [4, 5, 7]],
    ]);
  });
  it('keeps empty entries', () => {
    const { entries } = parseSpec('Q1: 1, Q2:, Q3: 2');
    expect(entries.map((e) => e.pages)).toEqual([[1], [], [2]]);
  });
  it('reports text before the first label', () => {
    expect(parseSpec('1-2, Q2: 3').stray).toBe('1-2');
    expect(parseSpec('1-2').stray).toBe('1-2');
  });
  it('round-trips with formatSpec', () => {
    const spec = 'Q1: 1-2, Q2: 3, Q3: 4-6';
    expect(formatSpec(parseSpec(spec).entries)).toBe(spec);
  });
});

describe('defaultSpec', () => {
  it('guesses one page per question in order', () => {
    expect(defaultSpec(['Q1', 'Q2', 'Q3'], 5)).toBe('Q1: 1, Q2: 2, Q3: 3');
  });
  it('leaves extra questions empty when there are fewer pages', () => {
    expect(defaultSpec(['Q1', 'Q2', 'Q3'], 2)).toBe('Q1: 1, Q2: 2, Q3:');
  });
});

describe('labelKey', () => {
  it('ignores case, spaces and the Q prefix', () => {
    expect(labelKey('q 1(A)')).toBe(labelKey('Q1(a)'));
    expect(labelKey('Question 2')).toBe(labelKey('Q2'));
    expect(labelKey('2')).toBe(labelKey('Q2'));
  });
});

describe('validate', () => {
  const kinds = (v: ReturnType<typeof validate>) => ({
    errors: v.errors.map((p) => p.kind),
    warnings: v.warnings.map((p) => p.kind),
  });

  it('passes a clean spec', () => {
    expect(kinds(validate(parseSpec('Q1: 1-2, Q2: 3'), 3, ['Q1', 'Q2']))).toEqual({ errors: [], warnings: [] });
  });

  it('rejects overlapping ranges, naming the page and questions', () => {
    const v = validate(parseSpec('Q1: 1-3, Q2: 3-4'), 4);
    expect(v.errors).toEqual([{ kind: 'overlap', page: 3, labels: ['Q1', 'Q2'] }]);
    expect(describeProblem(v.errors[0]!)).toBe('Page 3 is in Q1 and Q2.');
  });

  it('rejects an empty question', () => {
    expect(kinds(validate(parseSpec('Q1: 1, Q2:'), 1)).errors).toEqual(['empty']);
  });

  it('rejects a question on the page that the spec leaves out', () => {
    const v = validate(parseSpec('Q1: 1-2'), 2, ['Q1', 'Q2']);
    expect(v.errors).toEqual([{ kind: 'missing-question', label: 'Q2' }]);
  });

  it('warns about unused pages', () => {
    const v = validate(parseSpec('Q1: 1, Q2: 4'), 5);
    expect(v.errors).toEqual([]);
    expect(v.warnings).toEqual([{ kind: 'unused', pages: [2, 3, 5] }]);
    expect(describeProblem(v.warnings[0]!)).toBe('Pages 2-3, 5 are not in any question.');
  });

  it('rejects pages past the end of the PDF', () => {
    expect(validate(parseSpec('Q1: 1-4'), 3).errors).toEqual([
      { kind: 'out-of-range', label: 'Q1', pages: [4], pageCount: 3 },
    ]);
  });

  it('rejects syntax errors and duplicate labels', () => {
    expect(kinds(validate(parseSpec('Q1: 1, abc, q1: 2'), 2)).errors).toEqual(['syntax', 'duplicate-label']);
    expect(kinds(validate(parseSpec('2, Q1: 1'), 2)).errors).toEqual(['syntax']);
  });

  it('warns (not errors) about labels that are not on the page', () => {
    const v = validate(parseSpec('Q1: 1, Bonus: 2'), 2, ['Q1']);
    expect(kinds(v)).toEqual({ errors: [], warnings: ['unknown-label'] });
  });

  it('matches labels loosely', () => {
    expect(validate(parseSpec('q1(A): 1, 1(b): 2'), 2, ['Q1(a)', 'Q1(b)']).errors).toEqual([]);
  });
});

describe('partFileName', () => {
  it('names parts after the question', () => {
    expect(partFileName('Q1')).toBe('Q1.pdf');
    expect(partFileName('Q1(a)')).toBe('Q1(a).pdf');
    expect(partFileName('Q1/2: x')).toBe('Q1_2_ x.pdf');
    expect(partFileName('  ')).toBe('question.pdf');
  });
});
