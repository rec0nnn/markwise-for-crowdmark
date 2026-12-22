// Course-page collector (src/content/collect/) against the real course and result fixtures.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import math135 from '../fixtures/api/student-assignments-math-135.json';
import cs135 from '../fixtures/api/student-assignments-cs-135.json';
import assessmentW3 from '../fixtures/api/assessment-w3.json';
import resultW3 from '../fixtures/api/student-result-w3.json';
import resultMidterm from '../fixtures/api/student-result-cs135-midterm.json';
import logW0 from '../fixtures/api/submission-log-w0.json';
import {
  assessmentInfoUrl,
  courseTimedUrl,
  parseCourseTimed,
  parseCollectList,
  studentResultUrl,
  submissionLogUrl,
  type CollectItem,
} from '../src/content/crowdmark/collect';
import {
  CONCURRENCY,
  HttpError,
  MAX_REQUESTS_PER_RUN,
  gradeNeedsFetch,
  planCollection,
  receiptNeedsFetch,
  runCollection,
  type CollectDeps,
} from '../src/content/collect/index';
import { parseStudentResult } from '../src/content/crowdmark/graded';
import type { GradedAssessment, Receipt } from '../src/shared/types';

beforeEach(() => {
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

const items = parseCollectList(math135)!;
const w3 = items.find((i) => i.slug === 'w3-13afe')!;

describe('parseCollectList', () => {
  it('lists every assessment with its result id, release time and submission', () => {
    expect(items).toHaveLength(12);
    expect(w3).toEqual({
      slug: 'w3-13afe',
      assignmentId: 'b5b97ed0-01e0-42b8-a76e-5c7f46a7b54c',
      scoreUuid: 'dfc3cb97-b621-4883-be88-b9a5112673f9',
      marksSentAt: '2026-10-07T00:50:52.555Z',
      normalizedPoints: 0.9833,
      submittedAt: '2026-09-30T07:32:21.778Z',
    });
  });

  it('proctored tests have a result but no submission', () => {
    const mid = parseCollectList(cs135)!.find((i) => i.slug === 'fall-2026-cs-135-midterm')!;
    expect(mid.scoreUuid).toBe('864bf762-e32f-4203-897c-c6695d02ddd7');
    expect(mid.submittedAt).toBeNull();
  });

  it('the result id is the id of the result document', () => {
    expect(resultW3.data.id).toBe(w3.scoreUuid);
  });

  it('null on a broken body', () => {
    expect(parseCollectList({ nope: 1 })).toBeNull();
  });
});

describe('parseCourseTimed', () => {
  it('reads timed fields per exam master; leaves out those without them', () => {
    const body = structuredClone(math135) as { included: { type: string; id: string; attributes: Record<string, unknown> }[] };
    const w3m = body.included.find((x) => x.id === 'w3-13afe')!;
    Object.assign(w3m.attributes, { 'is-timed-enabled': null, 'timed-hours': null, 'timed-minutes': 30 });
    const t = parseCourseTimed(body);
    expect(t.get('w3-13afe')).toBe(true);
    // Timing switched off wins over a leftover limit (real W1: is-timed-enabled false, timed-hours 1).
    Object.assign(w3m.attributes, { 'is-timed-enabled': false, 'timed-hours': 1, 'timed-minutes': null });
    expect(parseCourseTimed(body).get('w3-13afe')).toBe(false);
    expect(t.has('w2-42c4b')).toBe(false);
    expect(parseCourseTimed(null).size).toBe(0);
  });
});

describe('addresses', () => {
  it('match the requests Crowdmark pages make', () => {
    const info = new URL(assessmentInfoUrl('w3-13afe'));
    expect(info.pathname).toBe('/api/v2/student/assignments');
    expect(info.searchParams.get('filter[exam-master-slug]')).toBe('w3-13afe');
    expect(info.searchParams.getAll('fields[exam-masters][]')).toEqual(
      expect.arrayContaining(['is-timed-enabled', 'timed-hours', 'timed-minutes', 'type']),
    );
    expect(studentResultUrl(w3.scoreUuid!)).toBe(`https://app.crowdmark.com/api/v1/student/results/${w3.scoreUuid}`);
    expect(submissionLogUrl(w3.assignmentId)).toBe(`https://app.crowdmark.com/api/v1/submission_logs/${w3.assignmentId}`);
  });
});

const fullW3 = parseStudentResult(resultW3, 'https://app.crowdmark.com/student/assessments/w3-13afe')!;

describe('what needs fetching', () => {
  it('a grade: missing, remarked, read from the page only, or changed score', () => {
    expect(gradeNeedsFetch(w3, undefined)).toBe(true);
    expect(gradeNeedsFetch(w3, fullW3)).toBe(false);
    expect(gradeNeedsFetch(w3, { ...fullW3, returnedAt: '2026-12-21T00:00:00.000Z' })).toBe(true);
    expect(gradeNeedsFetch(w3, { ...fullW3, score: 25 })).toBe(true);
    const domOnly: GradedAssessment = { ...fullW3, questions: fullW3.questions.map((q) => ({ ...q, outOf: 0 })) };
    expect(gradeNeedsFetch(w3, domOnly)).toBe(true);
    expect(gradeNeedsFetch({ ...w3, marksSentAt: null }, undefined)).toBe(false); // not graded
  });

  it('a receipt: missing, processing, or an earlier submission', () => {
    const r: Receipt = {
      assignmentId: w3.assignmentId,
      submittedAt: '2026-09-30T07:32:22.000Z',
      processedAt: '2026-09-30T07:33:00.000Z',
      status: 'processed',
      files: [],
      failures: [],
      savedAt: '2026-10-01T00:00:00.000Z',
    };
    expect(receiptNeedsFetch(w3, undefined)).toBe(true);
    expect(receiptNeedsFetch(w3, r)).toBe(false);
    expect(receiptNeedsFetch(w3, { ...r, status: 'processing' })).toBe(true);
    expect(receiptNeedsFetch(w3, { ...r, submittedAt: '2026-09-29T00:00:00.000Z' })).toBe(true);
    expect(receiptNeedsFetch({ ...w3, submittedAt: null }, undefined)).toBe(false);
  });

  it('plan: an up-to-date course needs nothing', () => {
    const one = [w3];
    expect(planCollection(one, { grades: {}, receipts: {}, collectGrades: true })).toEqual({ grades: one, receipts: one });
    expect(planCollection(one, { grades: {}, receipts: {}, collectGrades: false }).grades).toEqual([]);
    // Already found timed while this page is open (real case: W1 has a leftover 1-hour limit): not checked again.
    expect(planCollection(one, { grades: {}, receipts: {}, collectGrades: true }, new Set([one[0]!.slug]))).toEqual({ grades: [], receipts: [] });
  });
});

/** A fake Crowdmark: answers the fixture for known URLs. */
function fakeDeps(over: Partial<CollectDeps> = {}, answers: Record<string, unknown> = {}) {
  const urls: string[] = [];
  const saved = { grades: [] as GradedAssessment[], receipts: [] as string[] };
  const sleeps: number[] = [];
  const deps: CollectDeps = {
    fetchJson: async (url) => {
      urls.push(url);
      if (url in answers) {
        const a = answers[url];
        if (a instanceof Error) throw a;
        return structuredClone(a);
      }
      throw new HttpError(404);
    },
    shouldContinue: () => true,
    sleep: async (ms) => void sleeps.push(ms),
    pauseMs: () => 1500,
    saveGrade: async (g) => void saved.grades.push(g),
    saveReceipt: async (id) => void saved.receipts.push(id),
    ...over,
  };
  return { deps, urls, saved, sleeps };
}

const untimedInfo = (slug: string) => {
  const body = structuredClone(assessmentW3) as { included: { type: string; id: string }[] };
  body.included.find((x) => x.type === 'exam-masters')!.id = slug;
  return body;
};
const timedInfo = (slug: string) => {
  const body = untimedInfo(slug) as unknown as { included: { type: string; attributes: Record<string, unknown> }[] };
  body.included.find((x) => x.type === 'exam-masters')!.attributes['is-timed-enabled'] = true;
  return body;
};

describe('runCollection', () => {
  it('timed check first, then result and log; pauses between every request', async () => {
    const { deps, urls, saved, sleeps } = fakeDeps({}, {
      [assessmentInfoUrl('w3-13afe')]: untimedInfo('w3-13afe'),
      [studentResultUrl(w3.scoreUuid!)]: resultW3,
      [submissionLogUrl(w3.assignmentId)]: logW0,
    });
    const res = await runCollection({ grades: [w3], receipts: [w3] }, deps, new AbortController().signal);
    expect(urls).toEqual([assessmentInfoUrl('w3-13afe'), studentResultUrl(w3.scoreUuid!), submissionLogUrl(w3.assignmentId)]);
    expect(sleeps).toHaveLength(2);
    expect(saved.grades[0]).toMatchObject({ assessmentId: 'w3-13afe', score: 29.5, outOf: 30 });
    expect(saved.receipts).toEqual([w3.assignmentId]);
    expect(res).toMatchObject({ requests: 3, grades: 1, receipts: 1, skippedTimed: [] });
  });

  it('a timed assessment: only the timed check, nothing else requested or saved', async () => {
    const { deps, urls, saved } = fakeDeps({}, { [assessmentInfoUrl('w3-13afe')]: timedInfo('w3-13afe') });
    const res = await runCollection({ grades: [w3], receipts: [w3] }, deps, new AbortController().signal);
    expect(urls).toEqual([assessmentInfoUrl('w3-13afe')]);
    expect(saved.grades).toEqual([]);
    expect(saved.receipts).toEqual([]);
    expect(res.skippedTimed).toEqual(['w3-13afe']);
  });

  it('an unreadable timed check counts as timed', async () => {
    const { deps, urls } = fakeDeps({}, { [assessmentInfoUrl('w3-13afe')]: { data: [] } });
    const res = await runCollection({ grades: [w3], receipts: [] }, deps, new AbortController().signal);
    expect(urls).toHaveLength(1);
    expect(res.skippedTimed).toEqual(['w3-13afe']);
  });

  it('proctored test: result only (no submission log)', async () => {
    const mid = parseCollectList(cs135)!.find((i) => i.slug === 'fall-2026-cs-135-midterm')!;
    const { deps, saved } = fakeDeps({}, {
      [assessmentInfoUrl(mid.slug)]: untimedInfo(mid.slug),
      [studentResultUrl(mid.scoreUuid!)]: resultMidterm,
    });
    await runCollection(planCollection([mid], { grades: {}, receipts: {}, collectGrades: true }), deps, new AbortController().signal);
    expect(saved.grades[0]!.questions.find((q) => q.label === 'Q6')).toMatchObject({ score: 3, outOf: 9 });
    expect(saved.receipts).toEqual([]);
  });

  it('stops on the first refusal from Crowdmark (requests already sent finish, no new ones)', async () => {
    const many = Array.from({ length: 10 }, (_, i): CollectItem => ({ ...w3, slug: `w${i}-x` }));
    const answers = Object.fromEntries(many.map((m) => [assessmentInfoUrl(m.slug), new HttpError(429)]));
    const { deps, urls } = fakeDeps({}, answers);
    const res = await runCollection({ grades: many, receipts: [] }, deps, new AbortController().signal);
    expect(urls.length).toBeLessThanOrEqual(CONCURRENCY);
    expect(res.stoppedBecause).toBe('refused');
  });

  it('stops when the student leaves the course page', async () => {
    let onPage = true;
    const { deps, urls } = fakeDeps(
      { saveGrade: async () => void (onPage = false), shouldContinue: () => onPage },
      { [assessmentInfoUrl('w3-13afe')]: untimedInfo('w3-13afe'), [studentResultUrl(w3.scoreUuid!)]: resultW3 },
    );
    const res = await runCollection({ grades: [w3], receipts: [w3] }, deps, new AbortController().signal);
    expect(urls).toHaveLength(2); // no log request after leaving
    expect(res.stoppedBecause).toBe('left-page');
  });

  it('a failure on one assessment does not stop the others', async () => {
    const w2 = items.find((i) => i.slug === 'w2-42c4b')!;
    const { deps, saved } = fakeDeps({}, {
      [assessmentInfoUrl('w3-13afe')]: untimedInfo('w3-13afe'),
      // the W3 result 404s
      [assessmentInfoUrl('w2-42c4b')]: untimedInfo('w2-42c4b'),
      [submissionLogUrl(w2.assignmentId)]: logW0,
    });
    await runCollection({ grades: [w3], receipts: [w2] }, deps, new AbortController().signal);
    expect(saved.receipts).toEqual([w2.assignmentId]);
  });

  it(`never makes more than ${MAX_REQUESTS_PER_RUN} requests in one run`, async () => {
    const many = Array.from({ length: 80 }, (_, i): CollectItem => ({ ...w3, slug: `w${i}-x` }));
    const answers = Object.fromEntries(many.map((m) => [assessmentInfoUrl(m.slug), untimedInfo(m.slug)]));
    const { deps, urls } = fakeDeps({}, answers);
    const res = await runCollection({ grades: many, receipts: [] }, deps, new AbortController().signal);
    expect(urls.length).toBe(MAX_REQUESTS_PER_RUN);
    expect(res.stoppedBecause).toBe('limit');
  });

  it('one timed check for the whole course replaces the per-assessment ones', async () => {
    const w2 = items.find((i) => i.slug === 'w2-42c4b')!;
    const courseTimed = structuredClone(math135) as { included: { type: string; id: string; attributes: Record<string, unknown> }[] };
    for (const inc of courseTimed.included)
      if (inc.type === 'exam-masters') Object.assign(inc.attributes, { 'is-timed-enabled': inc.id === 'w2-42c4b', 'timed-hours': null, 'timed-minutes': null });
    const { deps, urls, saved } = fakeDeps({}, {
      [courseTimedUrl('math-135-fall-2026')]: courseTimed,
      [studentResultUrl(w3.scoreUuid!)]: resultW3,
    });
    const res = await runCollection({ grades: [w3, w2], receipts: [] }, deps, new AbortController().signal, { course: 'math-135-fall-2026' });
    expect(urls[0]).toBe(courseTimedUrl('math-135-fall-2026'));
    expect(urls).not.toContain(assessmentInfoUrl('w3-13afe'));
    expect(urls).not.toContain(studentResultUrl(w2.scoreUuid!)); // timed: nothing requested
    expect(res.skippedTimed).toEqual(['w2-42c4b']);
    expect(saved.grades.map((g) => g.assessmentId)).toEqual(['w3-13afe']);
  });

  it('falls back to per-assessment checks when the course answer lacks the timed fields', async () => {
    const { deps, urls } = fakeDeps({}, {
      [courseTimedUrl('math-135-fall-2026')]: math135, // only type and title
      [assessmentInfoUrl('w3-13afe')]: untimedInfo('w3-13afe'),
    });
    await runCollection({ grades: [w3], receipts: [] }, deps, new AbortController().signal, { course: 'math-135-fall-2026' });
    expect(urls.slice(0, 2)).toEqual([courseTimedUrl('math-135-fall-2026'), assessmentInfoUrl('w3-13afe')]);
  });

  it(`never has more than ${CONCURRENCY} requests in flight`, async () => {
    let inFlight = 0;
    let peak = 0;
    const many = Array.from({ length: 12 }, (_, i): CollectItem => ({ ...w3, slug: `w${i}-x` }));
    const { deps } = fakeDeps({
      fetchJson: async (url) => {
        inFlight++;
        peak = Math.max(peak, inFlight);
        await new Promise((r) => setTimeout(r, 1));
        inFlight--;
        const slug = new URL(url).searchParams.get('filter[exam-master-slug]');
        if (slug) return untimedInfo(slug);
        throw new HttpError(404);
      },
    });
    const res = await runCollection({ grades: many, receipts: [] }, deps, new AbortController().signal);
    expect(peak).toBe(CONCURRENCY);
    expect(res.requests).toBe(24);
  });

  it('abort stops at once', async () => {
    const ctrl = new AbortController();
    ctrl.abort();
    const { deps, urls } = fakeDeps();
    const res = await runCollection({ grades: [w3], receipts: [] }, deps, ctrl.signal);
    expect(urls).toEqual([]);
    expect(res.stoppedBecause).toBe('aborted');
  });
});
