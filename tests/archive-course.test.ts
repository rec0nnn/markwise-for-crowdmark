import { describe, expect, it, vi } from 'vitest';
import { archiveCourse, browsingPause, notIncludedText, type CourseArchiveDeps } from '../src/content/archive/course';
import { toBase64, fromBase64, type ArchiveJobResult } from '../src/content/archive/messages';

const link = (id: string) => ({ assessmentId: id, url: `https://app.crowdmark.com/student/assessments/${id}` });
const LINKS = [link('w1-bd793'), link('w2-42c4b'), link('fall-2026-math-135-midterm')];

function deps(results: Record<string, ArchiveJobResult | (() => Promise<ArchiveJobResult>)>) {
  const log: string[] = [];
  let inFlight = 0;
  let maxInFlight = 0;
  const d: CourseArchiveDeps = {
    open: vi.fn(async (url: string) => {
      inFlight++;
      maxInFlight = Math.max(maxInFlight, inFlight);
      log.push(`open ${url.split('/').pop()}`);
      await new Promise((r) => setTimeout(r, 1));
      inFlight--;
      const r = results[url.split('/').pop()!]!;
      return typeof r === 'function' ? r() : r;
    }),
    cancel: vi.fn(),
    sleep: vi.fn(async (ms: number) => {
      log.push(`sleep ${ms}`);
    }),
    pauseMs: () => 2500,
  };
  return { d, log, maxInFlight: () => maxInFlight };
}

const pdf = (name: string): ArchiveJobResult => ({ ok: true, fileName: name, pdf: toBase64(new Uint8Array([37, 80, 68, 70])) });

describe('archiveCourse', () => {
  it('opens assessments strictly one at a time, pausing between them', async () => {
    const { d, log, maxInFlight } = deps({
      'w1-bd793': pdf('C - W1 - Graded.pdf'),
      'w2-42c4b': { ok: false, reason: 'timeout' },
      'fall-2026-math-135-midterm': pdf('C - Midterm - Graded.pdf'),
    });
    const progress = vi.fn();
    const res = await archiveCourse(LINKS, d, new AbortController().signal, progress);
    expect(maxInFlight()).toBe(1);
    expect(log).toEqual(['open w1-bd793', 'sleep 2500', 'open w2-42c4b', 'sleep 2500', 'open fall-2026-math-135-midterm']);
    expect(res.files.map((f) => f.name)).toEqual(['C - W1 - Graded.pdf', 'C - Midterm - Graded.pdf']);
    expect([...res.files[0]!.bytes]).toEqual([37, 80, 68, 70]);
    expect(res.failures).toEqual([{ link: LINKS[1], reason: 'timeout', detail: undefined }]);
    expect(res.cancelled).toBe(false);
    expect(progress).toHaveBeenCalledWith({ done: 0, total: 3, current: LINKS[0] });
    expect(progress).toHaveBeenLastCalledWith({ done: 3, total: 3 });
  });

  it('stops and tells the background worker when cancelled mid-way', async () => {
    const ctrl = new AbortController();
    const { d } = deps({
      'w1-bd793': pdf('a.pdf'),
      'w2-42c4b': async () => {
        ctrl.abort();
        return { ok: false, reason: 'cancelled' };
      },
      'fall-2026-math-135-midterm': pdf('c.pdf'),
    });
    const res = await archiveCourse(LINKS, d, ctrl.signal);
    expect(res.cancelled).toBe(true);
    expect(d.cancel).toHaveBeenCalledTimes(1);
    expect(d.open).toHaveBeenCalledTimes(2);
  });

  it('gives up on the rest at once when the background worker does not answer', async () => {
    const { d } = deps({});
    (d.open as ReturnType<typeof vi.fn>).mockRejectedValueOnce(new Error('Receiving end does not exist'));
    const res = await archiveCourse(LINKS, d, new AbortController().signal);
    expect(d.open).toHaveBeenCalledTimes(1);
    expect(res.failures.map((f) => f.reason)).toEqual(['no-background', 'no-background', 'no-background']);
    expect(res.files).toEqual([]);
  });

  it('lists what is missing for the ZIP note', () => {
    const text = notIncludedText(
      { files: [], cancelled: false, failures: [{ link: LINKS[1]!, reason: 'timeout' }] },
      (l) => l.assessmentId,
    );
    expect(text).toContain('- w2-42c4b: did not show a graded result in time');
    expect(text).toContain(LINKS[1]!.url);
  });

  it('pauses 2 to 4 seconds', () => {
    for (let i = 0; i < 50; i++) {
      const p = browsingPause();
      expect(p).toBeGreaterThanOrEqual(2000);
      expect(p).toBeLessThan(4000);
    }
  });

  it('round-trips base64', () => {
    const big = new Uint8Array(100_000).map((_, i) => i % 256);
    expect(fromBase64(toBase64(big))).toEqual(big);
  });
});
