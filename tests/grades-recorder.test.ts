// @vitest-environment-options { "url": "https://app.crowdmark.com/student/assessments/w3-13afe" }
// Grades recorder: merge rules and the live recorder on the real graded fixtures.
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
import { parseGradedPage } from '../src/content/crowdmark/graded';
import { mergeGrade, sameGrade } from '../src/content/grades/merge';
import { saveGrade, startRecorder, type GradeStore, type Recorder } from '../src/content/grades/recorder';
import { gradesFeature } from '../src/content/grades/index';
import type { GradedAssessment } from '../src/shared/types';
import { MOCK_W1 } from './mocks/grades';

const ORIGIN = 'https://app.crowdmark.com';
const W3_URL = `${ORIGIN}/student/assessments/w3-13afe`;
const MIDTERM_URL = `${ORIGIN}/student/assessments/fall-2026-cs-135-midterm`;
const NOW = '2026-12-21T12:00:00.000Z';
const LATER = '2026-12-22T12:00:00.000Z';

const html = (f: string) => new DOMParser().parseFromString(fixture(f), 'text/html');
const jsonText = (f: string) => fixture(f);

function parse(f: string, url: string, result?: string) {
  const p = parseGradedPage(html(f), url, result === undefined ? undefined : JSON.parse(result));
  if (!p) throw new Error('fixture did not parse');
  return p;
}

function memoryStore(initial?: Record<string, GradedAssessment>) {
  let data = initial ? structuredClone(initial) : undefined;
  const store: GradeStore & { writes: number; data: () => typeof data } = {
    writes: 0,
    get: async () => (data ? structuredClone(data) : undefined),
    set: async (v) => {
      store.writes++;
      data = structuredClone(v);
    },
    data: () => data,
  };
  return store;
}

beforeEach(() => {
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

describe('mergeGrade', () => {
  it('first record: stored as parsed, with recordedAt', () => {
    const { grade, source } = parse('assignment-graded.html', W3_URL, jsonText('student-result-w3.json'));
    expect(mergeGrade(undefined, grade, source, NOW)).toEqual({ ...grade, recordedAt: NOW });
  });

  it('same data again: returns the stored object (no write)', () => {
    const { grade, source } = parse('assignment-graded.html', W3_URL, jsonText('student-result-w3.json'));
    const stored = mergeGrade(undefined, grade, source, NOW);
    expect(mergeGrade(stored, { ...grade }, source, LATER)).toBe(stored);
  });

  it('DOM after JSON keeps the release time and per-question maximums', () => {
    const fromJson = parse('assessment-graded-proctored.html', MIDTERM_URL, jsonText('student-result-cs135-midterm.json'));
    const stored = mergeGrade(undefined, fromJson.grade, 'json', NOW);
    const fromDom = parse('assessment-graded-proctored.html', MIDTERM_URL);
    expect(fromDom.grade.questions.every((q) => q.outOf === 0)).toBe(true);
    // Identical apart from the fields the DOM can't show: nothing to write.
    expect(mergeGrade(stored, fromDom.grade, 'dom', LATER)).toBe(stored);
  });

  it('DOM first: release time is the first time seen and stays that way', () => {
    const first = parse('assignment-graded.html', W3_URL).grade;
    const stored = mergeGrade(undefined, { ...first, returnedAt: NOW }, 'dom', NOW);
    const again = mergeGrade(stored, { ...first, returnedAt: LATER }, 'dom', LATER);
    expect(again).toBe(stored);
    expect(again.returnedAt).toBe(NOW);
  });

  it('JSON after DOM fills in what the DOM lacked', () => {
    const dom = mergeGrade(undefined, parse('assessment-graded-proctored.html', MIDTERM_URL).grade, 'dom', NOW);
    const fromJson = parse('assessment-graded-proctored.html', MIDTERM_URL, jsonText('student-result-cs135-midterm.json'));
    const merged = mergeGrade(dom, fromJson.grade, 'json', LATER);
    expect(merged.returnedAt).toBe('2026-11-18T19:33:20.964Z');
    expect(merged.questions.find((q) => q.label === 'Q6')?.outOf).toBe(9);
    expect(merged.recordedAt).toBe(LATER);
  });

  it('a remark updates the score', () => {
    const { grade } = parse('assignment-graded.html', W3_URL, jsonText('student-result-w3.json'));
    const stored = mergeGrade(undefined, grade, 'json', NOW);
    const remarked = {
      ...grade,
      score: 30,
      questions: grade.questions.map((q) => (q.label === 'Q3' ? { ...q, score: 5 } : q)),
    };
    const merged = mergeGrade(stored, remarked, 'json', LATER);
    expect(merged.score).toBe(30);
    expect(merged.questions.find((q) => q.label === 'Q3')?.score).toBe(5);
  });

  it('keeps comments when the page stops showing them ("Hide feedback")', () => {
    const { grade } = parse('assignment-graded.html', W3_URL);
    const stored = mergeGrade(undefined, grade, 'dom', NOW);
    const hidden = { ...grade, questions: grade.questions.map((q) => ({ ...q, comments: [] })) };
    const merged = mergeGrade(stored, hidden, 'dom', LATER);
    expect(merged.questions.find((q) => q.label === 'Q3')?.comments).toEqual([
      'Did not mention what type of proof is being used',
    ]);
  });

  it('a DOM parse keeps questions it no longer sees', () => {
    const { grade } = parse('assignment-graded.html', W3_URL);
    const stored = mergeGrade(undefined, grade, 'dom', NOW);
    const partial = { ...grade, questions: grade.questions.slice(0, 3) };
    expect(mergeGrade(stored, partial, 'dom', LATER).questions.map((q) => q.label)).toEqual(
      grade.questions.map((q) => q.label),
    );
  });

  it('sameGrade ignores recordedAt only', () => {
    expect(sameGrade(MOCK_W1, { ...MOCK_W1, recordedAt: LATER })).toBe(true);
    expect(sameGrade(MOCK_W1, { ...MOCK_W1, score: 1 })).toBe(false);
  });
});

describe('saveGrade', () => {
  it('upserts one entry and keeps every other record', async () => {
    const store = memoryStore({ [MOCK_W1.assessmentId]: MOCK_W1 });
    const { grade, source } = parse('assignment-graded.html', W3_URL, jsonText('student-result-w3.json'));
    await saveGrade(store, grade, source, () => NOW);
    expect(Object.keys(store.data()!).sort()).toEqual(['w1-bd793', 'w3-13afe']);
    expect(store.data()!['w1-bd793']).toEqual(MOCK_W1);
    expect(store.data()!['w3-13afe']).toEqual({ ...grade, recordedAt: NOW });
  });

  it('does not write when nothing changed', async () => {
    const store = memoryStore();
    const { grade, source } = parse('assignment-graded.html', W3_URL, jsonText('student-result-w3.json'));
    await saveGrade(store, grade, source, () => NOW);
    await saveGrade(store, grade, source, () => LATER);
    expect(store.writes).toBe(1);
    expect(store.data()!['w3-13afe']!.recordedAt).toBe(NOW);
  });

  it('serialises concurrent saves so none is lost', async () => {
    const store = memoryStore();
    const w3 = parse('assignment-graded.html', W3_URL).grade;
    const mid = parse('assessment-graded-proctored.html', MIDTERM_URL).grade;
    await Promise.all([saveGrade(store, w3, 'dom'), saveGrade(store, mid, 'dom')]);
    expect(Object.keys(store.data()!).sort()).toEqual(['fall-2026-cs-135-midterm', 'w3-13afe']);
  });
});

describe('startRecorder', () => {
  let recorder: Recorder | null = null;
  afterEach(() => {
    recorder?.stop();
    recorder = null;
  });

  it('records the graded page it is started on', async () => {
    expect(location.href).toBe(W3_URL);
    const store = memoryStore();
    recorder = startRecorder({ slug: 'w3-13afe', doc: html('assignment-graded.html'), store, debounceMs: 5 });
    await recorder.flush();
    const saved = store.data()!['w3-13afe']!;
    expect(saved).toMatchObject({ course: 'math-135-fall-2026', title: 'W3', score: 29.5, outOf: 30 });
    expect(saved.questions).toHaveLength(10);
  });

  it('waits for the result view to render (Ember builds the page after load)', async () => {
    const store = memoryStore();
    const doc = document.implementation.createHTMLDocument('Crowdmark');
    recorder = startRecorder({ slug: 'w3-13afe', doc, store, debounceMs: 5 });
    await recorder.flush();
    expect(store.writes).toBe(0);

    doc.body.innerHTML = html('assignment-graded.html').body.innerHTML;
    await vi.waitFor(() => expect(store.data()?.['w3-13afe']).toBeDefined());
  });

  it('records nothing on pages that are not graded (e.g. an upload page)', async () => {
    const store = memoryStore();
    recorder = startRecorder({ slug: 'w3-13afe', doc: html('assumed/assignment-upload.html'), store, debounceMs: 5 });
    await recorder.flush();
    expect(store.writes).toBe(0);
  });

  it('records nothing when the URL is not the slug it was started for', async () => {
    const store = memoryStore();
    recorder = startRecorder({ slug: 'some-other-slug', doc: html('assignment-graded.html'), store, debounceMs: 5 });
    await recorder.flush();
    expect(store.writes).toBe(0);
  });

  it('prefers the forwarded result JSON for this assessment', async () => {
    const store = memoryStore();
    recorder = startRecorder({ slug: 'w3-13afe', doc: html('assignment-graded.html'), store, debounceMs: 5 });
    window.dispatchEvent(
      new MessageEvent('message', {
        source: window,
        origin: ORIGIN,
        data: {
          __markwise: 1,
          kind: 'api-response',
          url: `${ORIGIN}/api/v1/student/results/dfc3cb97-b621-4883-be88-b9a5112673f9`,
          body: jsonText('student-result-w3.json'),
        },
      }),
    );
    await recorder.flush();
    expect(store.data()!['w3-13afe']!.returnedAt).toBe('2026-10-07T00:50:52.555Z');
  });

  it('ignores forwarded JSON of another assessment, from another origin, or with another URL', async () => {
    const store = memoryStore();
    recorder = startRecorder({ slug: 'w3-13afe', doc: html('assignment-graded.html'), store, debounceMs: 5 });
    const send = (data: object, origin = ORIGIN) =>
      window.dispatchEvent(new MessageEvent('message', { source: window, origin, data }));
    const resultUrl = `${ORIGIN}/api/v1/student/results/864bf762-e32f-4203-897c-c6695d02ddd7`;
    send({ __markwise: 1, kind: 'api-response', url: resultUrl, body: jsonText('student-result-cs135-midterm.json') });
    send({ __markwise: 1, kind: 'api-response', url: resultUrl, body: jsonText('student-result-w3.json') }, 'https://evil.example');
    send({ __markwise: 1, kind: 'api-response', url: `${ORIGIN}/api/v2/student/courses`, body: jsonText('student-result-w3.json') });
    send({ __markwise: 1, kind: 'api-response', url: resultUrl, body: '{broken' });
    await recorder.flush();
    // Recorded from the DOM: the release time is "now", not the JSON's marks-sent-at.
    expect(store.data()!['w3-13afe']!.returnedAt).not.toBe('2026-10-07T00:50:52.555Z');
  });

  it('stop() removes the observer and the message listener', async () => {
    const store = memoryStore();
    const doc = document.implementation.createHTMLDocument('Crowdmark');
    const remove = vi.spyOn(window, 'removeEventListener');
    recorder = startRecorder({ slug: 'w3-13afe', doc, store, debounceMs: 5 });
    recorder.stop();
    expect(remove).toHaveBeenCalledWith('message', expect.any(Function));
    doc.body.innerHTML = html('assignment-graded.html').body.innerHTML;
    await new Promise((r) => setTimeout(r, 30));
    expect(store.writes).toBe(0);
  });
});

describe('gradesFeature', () => {
  it('is registered for untimed assessment pages behind gradesEnabled', () => {
    expect(gradesFeature).toMatchObject({ id: 'grades', setting: 'gradesEnabled', pages: ['assessment'] });
  });

  it('does nothing on a timed assessment, even if asked', () => {
    const add = vi.spyOn(window, 'addEventListener');
    const handle = gradesFeature.start({
      kind: 'assessment',
      slug: 'w3-13afe',
      info: { slug: 'w3-13afe', timed: true } as never,
    }) as { stop(): void };
    expect(add).not.toHaveBeenCalledWith('message', expect.any(Function));
    handle.stop();
  });
});
