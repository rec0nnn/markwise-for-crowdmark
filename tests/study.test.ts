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
import { highlight, searchComments } from '../src/shared/study/search';
import { regradeBody, regradeMailto, regradeSubject } from '../src/shared/study/regrade';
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

describe('comment search', () => {
  it('splits text into highlighted pieces, case-insensitively, keeping the original text', () => {
    const segs = highlight('Missing quantifier on n. QUANTIFIER!', 'quantifier');
    expect(segs).toEqual([
      { text: 'Missing ', match: false },
      { text: 'quantifier', match: true },
      { text: ' on n. ', match: false },
      { text: 'QUANTIFIER', match: true },
      { text: '!', match: false },
    ]);
    expect(segs.map((s) => s.text).join('')).toBe('Missing quantifier on n. QUANTIFIER!');
  });

  it('treats regex characters literally and whitespace loosely', () => {
    expect(highlight('gcd(a, b) | c', 'b) |').filter((s) => s.match).map((s) => s.text)).toEqual(['b) |']);
    expect(highlight('the  inductive\nstep', ' inductive step ').filter((s) => s.match).map((s) => s.text)).toEqual([
      'inductive\nstep',
    ]);
    expect(highlight('abc', '   ')).toEqual([{ text: 'abc', match: false }]);
    expect(highlight('', 'x')).toEqual([]);
  });

  it('finds comments across the course, oldest assessment first', () => {
    const hits = searchComments(MOCK_GRADES, 'the', MOCK_COURSE);
    expect(hits.map((h) => `${h.assessment.title} ${h.label}`)).toEqual([
      'W1 Q2',
      'W1 Q2',
      'W2 Q1',
      'Midterm Q2',
    ]);
    expect(searchComments(MOCK_GRADES, 'INDUCTIVE', MOCK_COURSE)[0]).toMatchObject({ label: 'Q2', score: 7, outOf: 10 });
  });

  it('includes comments on full-mark questions and respects the course filter', () => {
    expect(searchComments(MOCK_GRADES, 'clean').map((h) => h.label)).toEqual(['Q3']);
    const all = { ...MOCK_GRADES, [OTHER.assessmentId]: OTHER };
    expect(searchComments(all, 'induction', MOCK_COURSE)).toEqual([]);
    expect(searchComments(all, 'induction').map((h) => h.assessment.title)).toEqual(['A1']);
    expect(searchComments(all, '')).toEqual([]);
  });
});

describe('regrade request', () => {
  const q = MOCK_W2.questions[1]!; // Q2, 4/10, two comments
  const input = { courseName: MOCK_COURSE_NAME, assessment: MOCK_W2, question: q };

  it('has course, assessment, question, score, comments and an empty Reason section', () => {
    expect(regradeSubject(input)).toBe('Regrade request: MATH 135 - Fall 2026, W2, Q2');
    const body = regradeBody(input);
    const lines = body.split('\r\n');
    expect(lines).toContain('Course: MATH 135 - Fall 2026');
    expect(lines).toContain('Assessment: W2');
    expect(lines).toContain('Question: Q2 (pages 2, 3)');
    expect(lines).toContain('Score: 4/10');
    expect(lines).toContain(`Graded page: ${MOCK_W2.url}`);
    expect(lines).toContain('- Contrapositive is stated incorrectly.');
    expect(lines).toContain('- Missing quantifier on n.');
    const reason = lines.indexOf('Reason:');
    expect(reason).toBeGreaterThan(lines.indexOf('- Missing quantifier on n.'));
    expect(lines[reason + 1]).toBe('');
    expect(body).not.toMatch(/\n(?<!\r\n)/); // only CRLF line breaks
  });

  it('is a URL-encoded mailto link with no recipient that decodes back exactly', () => {
    const link = regradeMailto(input);
    expect(link.startsWith('mailto:?subject=')).toBe(true);
    expect(link).not.toMatch(/[ \n\r+]/);
    expect(link).toContain('%20');
    expect(link).toContain('%0D%0A');
    const [, subject, body] = /^mailto:\?subject=([^&]*)&body=([^&]*)$/.exec(link)!;
    expect(decodeURIComponent(subject!)).toBe(regradeSubject(input));
    expect(decodeURIComponent(body!)).toBe(regradeBody(input));
  });

  it('encodes "&", "=", "#" and unicode inside comments', () => {
    const tricky = { ...input, question: { ...q, comments: ['a & b = c #1 — ≤ 5%'] } };
    const link = regradeMailto(tricky);
    expect(link.split('&').length).toBe(2);
    expect(link).not.toContain('#');
    expect(decodeURIComponent(link.split('&body=')[1]!)).toContain('- a & b = c #1 — ≤ 5%');
  });

  it('handles an unmarked question without comments', () => {
    const body = regradeBody({ ...input, question: { label: 'Q4(b)', score: null, outOf: 5, comments: [], pageRefs: [] } });
    expect(body).toContain('Score: –/5');
    expect(body).toContain('Question: Q4(b)\r\n');
    expect(body).toContain("Grader's comment:\r\n(none)");
  });

  it('keeps very long comments short enough for a mailto link', () => {
    const long = { ...input, question: { ...q, comments: Array.from({ length: 10 }, () => 'x'.repeat(1000)) } };
    const link = regradeMailto(long);
    expect(link.length).toBeLessThan(2000);
    expect(decodeURIComponent(link)).toContain('(more comments on the graded page)');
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
