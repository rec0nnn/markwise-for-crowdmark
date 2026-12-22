// Graded-page parsers against the real captures in fixtures/ (see fixtures/NOTES.md):
//   assignment-graded.html + api/student-result-w3.json                 at-home MATH 135 W3
//   assessment-graded-proctored.html + api/student-result-cs135-midterm  proctored CS 135 Midterm
//   course.html, course-cs-135.html, course-with-submission-log.html    course pages
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import atHomeHtml from '../fixtures/assignment-graded.html?raw';
import proctoredHtml from '../fixtures/assessment-graded-proctored.html?raw';
import courseHtml from '../fixtures/course.html?raw';
import courseCs135Html from '../fixtures/course-cs-135.html?raw';
import courseLogHtml from '../fixtures/course-with-submission-log.html?raw';
import courseListHtml from '../fixtures/course-list.html?raw';
import uploadHtml from '../fixtures/assumed/assignment-upload.html?raw';
import w3ResultText from '../fixtures/api/student-result-w3.json?raw';
import midtermResultText from '../fixtures/api/student-result-cs135-midterm.json?raw';

const FIXTURES: Record<string, string> = {
  'assignment-graded.html': atHomeHtml,
  'assessment-graded-proctored.html': proctoredHtml,
  'course.html': courseHtml,
  'course-cs-135.html': courseCs135Html,
  'course-with-submission-log.html': courseLogHtml,
  'course-list.html': courseListHtml,
  'assumed/assignment-upload.html': uploadHtml,
  'student-result-w3.json': w3ResultText,
  'student-result-cs135-midterm.json': midtermResultText,
};
const fixture = (f: string): string => {
  const text = FIXTURES[f];
  if (text === undefined) throw new Error(`unknown fixture ${f}`);
  return text;
};
import {
  assessmentIdFromUrl,
  getGradedPageImages,
  isGradedPage,
  isStudentResultUrl,
  listCourseGradedAssessments,
  parseGradedAssessment,
  parseGradedPage,
  parseStudentResult,
} from '../src/content/crowdmark/graded';
import { onParseFailure } from '../src/content/crowdmark/index';
import type { GradedAssessment, QuestionResult } from '../src/shared/types';

const ORIGIN = 'https://app.crowdmark.com';
const W3_URL = `${ORIGIN}/student/assessments/w3-13afe`;
const MIDTERM_URL = `${ORIGIN}/student/assessments/fall-2026-cs-135-midterm`;

const html = (f: string) => new DOMParser().parseFromString(fixture(f), 'text/html');
const json = (f: string): unknown => JSON.parse(fixture(f));

const atHome = () => html('assignment-graded.html');
const proctored = () => html('assessment-graded-proctored.html');
const w3Json = () => json('student-result-w3.json');
const midtermJson = () => json('student-result-cs135-midterm.json');

const q = (g: GradedAssessment | null, label: string): QuestionResult => {
  const found = g?.questions.find((x) => x.label === label);
  if (!found) throw new Error(`no question ${label}`);
  return found;
};

let failures: string[];
beforeEach(() => {
  failures = [];
  onParseFailure((where) => failures.push(where));
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

const W3_LABELS = ['Q1(a)', 'Q1(b)', 'Q1(c)', 'Q1(d)', 'Q2', 'Q3', 'Q4(a)', 'Q4(b)', 'Q5', 'Q6'];
const MIDTERM_LABELS = ['Q2', 'Q3a', 'Q3b', 'Q4a', 'Q4b', 'Q5a', 'Q5b', 'Q6', 'MC p1'];

describe('parseGradedAssessment: at-home assignment (W3)', () => {
  for (const [name, parse] of [
    ['DOM', () => parseGradedAssessment(atHome(), W3_URL)],
    ['JSON', () => parseGradedAssessment(atHome(), W3_URL, w3Json())],
  ] as const) {
    describe(name, () => {
      it('reads the header: id, course, title, total', () => {
        const g = parse();
        expect(g).toMatchObject({
          assessmentId: 'w3-13afe',
          course: 'math-135-fall-2026',
          title: 'W3',
          score: 29.5,
          outOf: 30,
          url: W3_URL,
        });
      });

      it('reads every question with its points, in order', () => {
        const g = parse()!;
        expect(g.questions.map((x) => x.label)).toEqual(W3_LABELS);
        expect(g.questions.reduce((s, x) => s + (x.score ?? 0), 0)).toBe(29.5);
        expect(g.questions.reduce((s, x) => s + x.outOf, 0)).toBe(30);
      });

      it('partial marks: Q3 4.5 / 5 with the grader comment', () => {
        expect(q(parse(), 'Q3')).toEqual({
          label: 'Q3',
          score: 4.5,
          outOf: 5,
          comments: ['Did not mention what type of proof is being used'],
          pageRefs: [6],
        });
      });

      it('questions with no comments have an empty list', () => {
        const g = parse()!;
        expect(g.questions.filter((x) => x.label !== 'Q3').every((x) => x.comments.length === 0)).toBe(true);
        expect(q(g, 'Q1(a)')).toEqual({ label: 'Q1(a)', score: 1, outOf: 1, comments: [], pageRefs: [1] });
      });

      it('a question spanning two pages (Q5) gets both page numbers', () => {
        expect(q(parse(), 'Q5').pageRefs).toEqual([9, 10]);
        expect(q(parse(), 'Q6').pageRefs).toEqual([11]);
      });

      it('stores no image URLs', () => {
        expect(JSON.stringify(parse())).not.toMatch(/exam_pages|assets\.crowdmark|Signature|Expires/);
      });
    });
  }

  it('JSON has the release time; the DOM falls back to now', () => {
    expect(parseGradedAssessment(atHome(), W3_URL, w3Json())!.returnedAt).toBe('2026-10-07T00:50:52.555Z');
    vi.useFakeTimers({ now: new Date('2026-12-21T12:00:00Z') });
    expect(parseGradedAssessment(atHome(), W3_URL)!.returnedAt).toBe('2026-12-21T12:00:00.000Z');
    vi.useRealTimers();
  });

  it('DOM and JSON agree', () => {
    const { returnedAt: _a, ...dom } = parseGradedAssessment(atHome(), W3_URL)!;
    const { returnedAt: _b, ...fromJson } = parseGradedAssessment(atHome(), W3_URL, w3Json())!;
    expect(dom).toEqual(fromJson);
    expect(failures).toEqual([]);
  });
});

describe('parseGradedAssessment: proctored test (CS 135 Midterm)', () => {
  it('JSON: header, every graded question with its maximum, no "Not graded" pages', () => {
    const g = parseGradedAssessment(proctored(), MIDTERM_URL, midtermJson())!;
    expect(g).toMatchObject({
      assessmentId: 'fall-2026-cs-135-midterm',
      course: 'cs-135-fall-2026',
      title: 'Fall 2026 CS 135 Midterm',
      score: 48.5,
      outOf: 77,
      returnedAt: '2026-11-18T19:33:20.964Z',
    });
    expect(g.questions.map((x) => x.label)).toEqual(MIDTERM_LABELS);
    expect(g.questions.map((x) => [x.score, x.outOf])).toEqual([
      [3.5, 6], [3, 3], [7, 7], [1, 1], [5, 7], [3, 3], [7, 7], [3, 9], [16, 34],
    ]);
    expect(g.questions.reduce((s, x) => s + (x.score ?? 0), 0)).toBe(48.5);
    expect(g.questions.reduce((s, x) => s + x.outOf, 0)).toBe(77);
  });

  it('DOM: same questions and points; per-question maximum unknown (0)', () => {
    const g = parseGradedAssessment(proctored(), MIDTERM_URL)!;
    expect(g).toMatchObject({ course: 'cs-135-fall-2026', title: 'Fall 2026 CS 135 Midterm', score: 48.5, outOf: 77 });
    expect(g.questions.map((x) => x.label)).toEqual(MIDTERM_LABELS);
    expect(g.questions.map((x) => x.score)).toEqual([3.5, 3, 7, 1, 5, 3, 7, 3, 16]);
    expect(g.questions.every((x) => x.outOf === 0)).toBe(true);
  });

  for (const [name, parse] of [
    ['DOM', () => parseGradedAssessment(proctored(), MIDTERM_URL)],
    ['JSON', () => parseGradedAssessment(proctored(), MIDTERM_URL, midtermJson())],
  ] as const) {
    describe(name, () => {
      it('several comments per question, top to bottom; deductions are not part of the text', () => {
        expect(q(parse(), 'Q2').comments).toEqual([
          '(a) (or (and false (<= 0 2) (< 2 10)) (= (+ 2 1) z))',
          '(a) (or false (= (+ 2 1) z))',
          '(c) (cond [true (+ 3 4)] [true (+ 5 6)])',
        ]);
        expect(q(parse(), 'Q6').comments).toHaveLength(5);
        expect(q(parse(), 'Q3b').comments).toEqual(['Good job!', 'Requirement clause: ;; Requires: the list is non-empty.']);
      });

      it('two questions on one page: each gets its own comments and the shared page', () => {
        expect(q(parse(), 'Q4a')).toMatchObject({ comments: ['Good!'], pageRefs: [10] });
        expect(q(parse(), 'Q4b').comments).toEqual([
          'Base case must be in the form (empty? lst) to follow the Rules of Recursion.',
          "Missing (or incorrect) where 'mark is added to the list in the base case: (cons 'mark lst).",
        ]);
        expect(q(parse(), 'Q4b').pageRefs).toEqual([10]);
      });

      it('page numbers count the cover pages before the first question', () => {
        expect(q(parse(), 'Q2').pageRefs).toEqual([7]);
        expect(q(parse(), 'MC p1').pageRefs).toEqual([17]);
      });

      it('multiple choice: one result with no comments', () => {
        expect(q(parse(), 'MC p1')).toMatchObject({ score: 16, comments: [] });
      });

      it('"Not graded" pages are not questions', () => {
        expect(parse()!.questions.some((x) => /^Page \d+$/.test(x.label))).toBe(false);
      });
    });
  }

  it('DOM and JSON agree apart from what the DOM cannot show', () => {
    const strip = (g: GradedAssessment) => ({ ...g, returnedAt: '', questions: g.questions.map((x) => ({ ...x, outOf: 0 })) });
    expect(strip(parseGradedAssessment(proctored(), MIDTERM_URL)!)).toEqual(
      strip(parseGradedAssessment(proctored(), MIDTERM_URL, midtermJson())!),
    );
    expect(failures).toEqual([]);
  });
});

describe('derived cases (real fixtures, edited in the test)', () => {
  it('bonus marks: a score above the maximum is kept as is (DOM and JSON)', () => {
    // No capture has a bonus. Edit W3's Q5 to 6 / 5, the way the page and JSON print points.
    const doc = atHome();
    const indicator = [...doc.querySelectorAll('.score-view__assigned-question')]
      .find((b) => b.querySelector('h3.question-label')?.textContent?.trim() === 'Q5')!
      .querySelector('.score-view__points-indicator')!;
    expect(indicator.textContent?.replace(/\s+/g, ' ').trim()).toBe('5 / 5'); // Crowdmark uses non-breaking spaces
    indicator.textContent = '6 / 5';
    doc.querySelector('.total-score__total-points')!.innerHTML = '(<span>30.5</span>/30)';
    const g = parseGradedAssessment(doc, W3_URL)!;
    expect(q(g, 'Q5')).toMatchObject({ score: 6, outOf: 5 });
    expect(g).toMatchObject({ score: 30.5, outOf: 30 });

    const body = w3Json() as { data: { attributes: Record<string, string> }; included: { type: string; id: string; attributes: Record<string, unknown> }[] };
    body.data.attributes['total-after-penalty'] = '30.5';
    body.included.find((r) => r.type === 'evaluations' && r.id === '181593906')!.attributes.points = '6.0';
    const fromJson = parseStudentResult(body, W3_URL)!;
    expect(q(fromJson, 'Q5')).toMatchObject({ score: 6, outOf: 5 });
    expect(fromJson.score).toBe(30.5);
  });

  it('late penalty: JSON score is the total after penalty', () => {
    const body = w3Json() as { data: { attributes: Record<string, unknown> } };
    body.data.attributes.penalty = 10;
    body.data.attributes['total-after-penalty'] = '26.55';
    expect(parseStudentResult(body, W3_URL)!.score).toBe(26.55);
  });

  it('a question without a mark has score null', () => {
    const doc = atHome();
    doc.querySelectorAll('.score-view__points-indicator')[0]!.textContent = '- / 1';
    expect(q(parseGradedAssessment(doc, W3_URL), 'Q1(a)')).toMatchObject({ score: null, outOf: 1 });

    const body = w3Json() as { included: { type: string; id: string; attributes: Record<string, unknown> }[] };
    body.included.find((r) => r.type === 'exam-questions' && r.id === '380813575')!.attributes['primary-evaluation-id'] = null;
    expect(q(parseStudentResult(body, W3_URL), 'Q1(a)')).toMatchObject({ score: null, outOf: 1 });
  });
});

describe('parseGradedAssessment: not a graded page, or broken', () => {
  it('returns null silently on pages that are not (yet) graded result pages', () => {
    for (const f of ['course.html', 'course-list.html', 'assumed/assignment-upload.html']) {
      expect(parseGradedAssessment(html(f), W3_URL)).toBeNull();
    }
    expect(parseGradedAssessment(document.implementation.createHTMLDocument('x'), W3_URL)).toBeNull();
    expect(failures).toEqual([]);
  });

  it('returns null for URLs that are not assessment pages', () => {
    expect(parseGradedAssessment(atHome(), `${ORIGIN}/student/courses/math-135-fall-2026`)).toBeNull();
    expect(parseGradedAssessment(atHome(), 'https://evil.example/student/assessments/w3-13afe')).toBeNull();
  });

  it('reports a failure and returns null when a graded page is missing its header', () => {
    const doc = atHome();
    doc.querySelector('.cm-score header h1')!.remove();
    expect(parseGradedAssessment(doc, W3_URL)).toBeNull();
    expect(failures).toEqual(['parseGradedAssessment']);
  });

  it('never throws on odd input', () => {
    const doc = atHome();
    doc.querySelector('.total-score__total-points')!.textContent = 'garbage';
    expect(() => parseGradedAssessment(doc, W3_URL)).not.toThrow();
    expect(parseGradedAssessment(doc, W3_URL)).toBeNull();
    expect(() => parseGradedAssessment(atHome(), W3_URL, '{not json')).not.toThrow();
    expect(() => parseGradedAssessment(atHome(), W3_URL, { data: 5, included: 'x' })).not.toThrow();
  });

  it('ignores result JSON of another assessment and falls back to the DOM', () => {
    const parsed = parseGradedPage(atHome(), W3_URL, midtermJson());
    expect(parsed?.source).toBe('dom');
    expect(parsed?.grade.assessmentId).toBe('w3-13afe');
    expect(parseStudentResult(midtermJson(), W3_URL)).toBeNull();
  });

  it('uses the JSON when it matches', () => {
    expect(parseGradedPage(atHome(), W3_URL, w3Json())?.source).toBe('json');
    expect(parseGradedPage(atHome(), W3_URL, JSON.stringify(w3Json()))?.source).toBe('json');
  });

  it('isGradedPage only on the result view', () => {
    expect(isGradedPage(atHome())).toBe(true);
    expect(isGradedPage(proctored())).toBe(true);
    expect(isGradedPage(html('course.html'))).toBe(false);
    expect(isGradedPage(html('assumed/assignment-upload.html'))).toBe(false);
  });
});

describe('getGradedPageImages', () => {
  it('at-home: one image per page, in order, tagged with its question', () => {
    const imgs = getGradedPageImages(atHome());
    expect(imgs.map((i) => i.questionLabel)).toEqual([...W3_LABELS.slice(0, 9), 'Q5', 'Q6']);
    expect(imgs.every((i) => /^https:\/\/assets\.crowdmark\.com\/.*\/exam_pages\//.test(i.url))).toBe(true);
    expect(imgs.every((i) => i.width === 0 && i.height === 0)).toBe(true); // DOM has no sizes
  });

  it('sizes come from the result JSON when given', () => {
    const imgs = getGradedPageImages(atHome(), w3Json());
    expect(imgs[0]).toMatchObject({ width: 470, height: 185 });
    expect(imgs[10]).toMatchObject({ questionLabel: 'Q6', width: 1200, height: 1600 });
  });

  it('proctored: cover pages unlabelled, the multiple-choice scan included', () => {
    const imgs = getGradedPageImages(proctored(), midtermJson());
    expect(imgs).toHaveLength(17);
    expect(imgs.slice(0, 6).every((i) => i.questionLabel === '')).toBe(true);
    expect(imgs[6]!.questionLabel).toBe('Q2');
    expect(imgs[9]!.questionLabel).toBe('Q4a'); // shared with Q4b
    expect(imgs[16]).toMatchObject({ questionLabel: 'MC p1', width: 1215, height: 1573 });
    expect(imgs.every((i) => i.width > 0)).toBe(true);
  });

  it('pageRefs index into this list', () => {
    const g = parseGradedAssessment(proctored(), MIDTERM_URL, midtermJson())!;
    const imgs = getGradedPageImages(proctored());
    for (const question of g.questions) {
      for (const ref of question.pageRefs) expect(imgs[ref - 1]).toBeDefined();
    }
    expect(imgs[q(g, 'Q6').pageRefs[0]! - 1]!.questionLabel).toBe('Q6');
  });

  it('empty on other pages', () => {
    expect(getGradedPageImages(html('course.html'))).toEqual([]);
  });
});

describe('listCourseGradedAssessments', () => {
  it('MATH 135: tests and assignments with a released score', () => {
    const links = listCourseGradedAssessments(html('course.html'));
    expect(links.map((l) => l.assessmentId)).toEqual([
      'fall-2026-math-135-quiz-7', 'fall-2026-math-135-quiz-6', 'fall-2026-math-135-quiz-5',
      'fall-2026-math-135-quiz-4', 'fall-2026-math-135-quiz-3', 'fall-2026-math-135-quiz-2',
      'fall-2026-math-135-midterm', 'fall-2026-math-135-quiz-1',
      'w3-13afe', 'w2-42c4b', 'w1-bd793', 'w0-852f8',
    ]);
    expect(links[8]).toEqual({ assessmentId: 'w3-13afe', url: W3_URL });
  });

  it('CS 135: proctored tests only, empty assignments section', () => {
    expect(listCourseGradedAssessments(html('course-cs-135.html'))).toEqual([
      { assessmentId: 'fall-2026-cs-135-midterm', url: MIDTERM_URL },
      { assessmentId: 'fall-2026-cs-135-quiz', url: `${ORIGIN}/student/assessments/fall-2026-cs-135-quiz` },
    ]);
  });

  it('same list with the submission log panel open', () => {
    expect(listCourseGradedAssessments(html('course-with-submission-log.html'))).toEqual(
      listCourseGradedAssessments(html('course.html')),
    );
  });

  it('skips rows without a released score', () => {
    const doc = html('course.html');
    const rows = doc.querySelectorAll('table.student-assessment-list__table tbody tr');
    rows[0]!.querySelector('td:last-child')!.textContent = '';
    expect(listCourseGradedAssessments(doc).map((l) => l.assessmentId)).not.toContain('fall-2026-math-135-quiz-7');
  });

  it('empty on pages without a course table', () => {
    expect(listCourseGradedAssessments(atHome())).toEqual([]);
    expect(listCourseGradedAssessments(html('course-list.html'))).toEqual([]);
  });
});

describe('URL helpers', () => {
  it('isStudentResultUrl', () => {
    expect(isStudentResultUrl('/api/v1/student/results/dfc3cb97-b621-4883-be88-b9a5112673f9')).toBe(true);
    expect(isStudentResultUrl(`${ORIGIN}/api/v1/student/results/dfc3cb97-b621-4883-be88-b9a5112673f9`)).toBe(true);
    expect(isStudentResultUrl('https://evil.example/api/v1/student/results/dfc3cb97-b621-4883-be88-b9a5112673f9')).toBe(false);
    expect(isStudentResultUrl('/api/v1/student/results/1')).toBe(false);
  });

  it('assessmentIdFromUrl', () => {
    expect(assessmentIdFromUrl(W3_URL)).toBe('w3-13afe');
    expect(assessmentIdFromUrl(`${W3_URL}/`)).toBe('w3-13afe');
    expect(assessmentIdFromUrl(`${ORIGIN}/student/courses/x`)).toBeNull();
  });
});

describe('getGradedPageMarks', () => {
  it('one list per page image, in the same order', async () => {
    const { getGradedPageMarks } = await import('../src/content/crowdmark/graded');
    for (const doc of [atHome(), proctored()]) {
      expect(getGradedPageMarks(doc)).toHaveLength(getGradedPageImages(doc).length);
    }
  });

  it('ticks as SVG paths without the eraser copies, comments at their position', async () => {
    const { getGradedPageMarks } = await import('../src/content/crowdmark/graded');
    const marks = getGradedPageMarks(atHome());
    const all = marks.flat();
    const paths = all.filter((m) => m.kind === 'path');
    expect(paths).toHaveLength(17); // 34 <path>s, half of them .delete-path copies
    expect(paths[0]).toEqual({ kind: 'path', d: 'M550 816 L564 831 L592 799.5', viewBoxWidth: 1000, colour: 'blue' });
    // Q3 (page 6) has the one comment.
    expect(marks[5]!.filter((m) => m.kind === 'comment')).toEqual([
      { kind: 'comment', xPercent: 88.60582568317677, yPercent: 83.1408605543623, text: 'Did not mention what type of proof is being used' },
    ]);
  });

  it('proctored: every comment of the result is placed on its page', async () => {
    const { getGradedPageMarks } = await import('../src/content/crowdmark/graded');
    const marks = getGradedPageMarks(proctored());
    expect(marks.flat().filter((m) => m.kind === 'comment')).toHaveLength(16);
    expect(marks[12]!.filter((m) => m.kind === 'comment')).toHaveLength(5); // Q6
    expect(marks.slice(0, 6).every((m) => m.length === 0)).toBe(true); // cover pages
  });

  it('empty on other pages', async () => {
    const { getGradedPageMarks } = await import('../src/content/crowdmark/graded');
    expect(getGradedPageMarks(html('course.html'))).toEqual([]);
  });
});
