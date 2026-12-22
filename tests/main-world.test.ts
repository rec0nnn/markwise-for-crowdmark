// @vitest-environment-options { "url": "https://app.crowdmark.com/student/assessments/w3-13afe" }
// The page-world hook on an assessment page: graded result JSON is held and passed on only when
// the grades recorder asks (it asks only after the timed check). Nothing else is passed on here
// except the timed-check metadata.
import { beforeAll, describe, expect, it, vi } from 'vitest';

const RESULT = 'https://app.crowdmark.com/api/v1/student/results/dfc3cb97-b621-4883-be88-b9a5112673f9';
const META = 'https://app.crowdmark.com/api/v2/student/assignments?filter[exam-master-slug]=w3-13afe';
const COURSES = 'https://app.crowdmark.com/api/v2/student/courses';

const posted: { kind: string; url?: string; body?: string }[] = [];
const tick = () => new Promise((r) => setTimeout(r, 0));

beforeAll(async () => {
  window.fetch = vi.fn(async (input: RequestInfo | URL) => new Response(`{"from":"${String(input)}"}`, { status: 200 }));
  window.addEventListener('message', (e) => {
    const d = e.data as { __markwise?: number; kind: string; url?: string; body?: string };
    if (d?.__markwise === 1) posted.push(d);
  });
  // @ts-expect-error -- a self-contained IIFE script, not a module; importing it runs it.
  await import('../src/content/main-world.iife');
});

const apiResponses = () => posted.filter((p) => p.kind === 'api-response');
const request = async () => {
  // As Chrome delivers window.postMessage from the content script (jsdom sets no source).
  window.dispatchEvent(
    new MessageEvent('message', { data: { __markwise: 1, kind: 'request-results' }, source: window, origin: location.origin }),
  );
  await tick();
  await tick();
};

describe('main-world hook on an assessment page', () => {
  it('passes on the timed-check metadata right away, nothing else', async () => {
    await fetch(META);
    await fetch(COURSES); // course data is only passed on from course pages
    await fetch(RESULT);
    await tick();
    await tick();
    expect(apiResponses().map((p) => p.url)).toEqual([META]);
  });

  it('passes on the held result only when asked', async () => {
    await request();
    expect(apiResponses().map((p) => p.url)).toEqual([META, RESULT]);
    expect(apiResponses()[1]!.body).toContain('results');
  });

  it('after being asked, later results on the same page are passed on directly', async () => {
    const before = apiResponses().length;
    await fetch(RESULT);
    await tick();
    await tick();
    expect(apiResponses().length).toBe(before + 1);
  });

  it('a request from another window is ignored', async () => {
    history.pushState({}, '', '/student/assessments/other-slug');
    await fetch(RESULT); // held for other-slug
    await tick();
    await tick();
    const before = apiResponses().length;
    window.dispatchEvent(new MessageEvent('message', { data: { __markwise: 1, kind: 'request-results' }, source: null }));
    await tick();
    expect(apiResponses().length).toBe(before);
    await request(); // a real request from this page releases it
    expect(apiResponses().length).toBe(before + 1);
  });
});
