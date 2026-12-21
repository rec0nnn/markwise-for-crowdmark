import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ArchiveTabRunner, type TabsApi } from '../src/content/archive/tab-runner';
import { ARCHIVE_CANCEL, ARCHIVE_OPEN, ARCHIVE_RESULT, ARCHIVE_WHOAMI } from '../src/content/archive/messages';

const URL_W1 = 'https://app.crowdmark.com/student/assessments/w1-bd793';
const COURSE_TAB = { id: 10, index: 3, windowId: 1 } as chrome.tabs.Tab & { id: number };

function sender(tab: Partial<chrome.tabs.Tab> & { id: number }, url: string): chrome.runtime.MessageSender {
  return { tab: tab as chrome.tabs.Tab, url, id: 'ext' };
}

const flush = async () => {
  for (let i = 0; i < 5; i++) await Promise.resolve();
};

describe('ArchiveTabRunner', () => {
  let tabs: TabsApi & { create: ReturnType<typeof vi.fn>; remove: ReturnType<typeof vi.fn> };
  let runner: ArchiveTabRunner;
  const courseSender = sender(COURSE_TAB, 'https://app.crowdmark.com/student/courses/math-135-fall-2026');

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    let next = 100;
    tabs = {
      create: vi.fn(async () => ({ id: next++ })),
      remove: vi.fn(async () => {}),
    };
    runner = new ArchiveTabRunner(tabs, () => true, 5000);
  });
  afterEach(() => vi.useRealTimers());

  async function open(url = URL_W1) {
    const respond = vi.fn();
    const async = runner.handle({ type: ARCHIVE_OPEN, url }, courseSender, respond);
    await flush();
    return { respond, async };
  }

  it('opens one inactive tab next to the course tab and answers with the job tab’s PDF', async () => {
    const { respond, async } = await open();
    expect(async).toBe(true);
    expect(tabs.create).toHaveBeenCalledWith({ url: URL_W1, active: false, windowId: 1, index: 4, openerTabId: 10 });
    const job = runner.currentJob()!;
    expect(job.tabId).toBe(100);

    // The job tab asks who it is; only that tab, on that page, gets the job id.
    const who = vi.fn();
    runner.handle({ type: ARCHIVE_WHOAMI }, sender({ id: 100 }, URL_W1 + '/'), who);
    expect(who).toHaveBeenCalledWith({ jobId: job.id });
    const other = vi.fn();
    runner.handle({ type: ARCHIVE_WHOAMI }, sender({ id: 55 }, URL_W1), other);
    expect(other).toHaveBeenCalledWith({ jobId: null });
    const redirected = vi.fn();
    runner.handle({ type: ARCHIVE_WHOAMI }, sender({ id: 100 }, 'https://app.crowdmark.com/sign-in'), redirected);
    expect(redirected).toHaveBeenCalledWith({ jobId: null });

    runner.handle({ type: ARCHIVE_RESULT, jobId: job.id, ok: true, fileName: 'X.pdf', pdf: 'JVBERg==' }, sender({ id: 100 }, URL_W1), vi.fn());
    expect(respond).toHaveBeenCalledWith({ ok: true, fileName: 'X.pdf', pdf: 'JVBERg==' });
    expect(tabs.remove).toHaveBeenCalledWith(100);
    expect(runner.currentJob()).toBeNull();
  });

  it('runs one job at a time', async () => {
    await open();
    const second = await open('https://app.crowdmark.com/student/assessments/w2-42c4b');
    expect(second.async).toBe(false);
    expect(second.respond).toHaveBeenCalledWith({ ok: false, reason: 'busy' });
    expect(tabs.create).toHaveBeenCalledTimes(1);
  });

  it('only opens Crowdmark assessment pages', async () => {
    for (const url of ['https://evil.example/student/assessments/x', 'https://app.crowdmark.com/student/courses/x', 'javascript:alert(1)']) {
      const r = await open(url);
      expect(r.respond).toHaveBeenCalledWith({ ok: false, reason: 'bad-request' });
    }
    expect(tabs.create).not.toHaveBeenCalled();
  });

  it('ignores messages from untrusted senders and results from other tabs', async () => {
    const strict = new ArchiveTabRunner(tabs, () => false, 5000);
    const r = vi.fn();
    expect(strict.handle({ type: ARCHIVE_OPEN, url: URL_W1 }, courseSender, r)).toBe(false);
    expect(r).toHaveBeenCalledWith({ ok: false, reason: 'bad-request' });
    expect(strict.handle({ type: 'something-else' }, courseSender, r)).toBe(false);

    const { respond } = await open();
    const job = runner.currentJob()!;
    runner.handle({ type: ARCHIVE_RESULT, jobId: job.id, ok: true, fileName: 'X.pdf', pdf: '' }, sender({ id: 55 }, URL_W1), vi.fn());
    runner.handle({ type: ARCHIVE_RESULT, jobId: 'wrong', ok: true, fileName: 'X.pdf', pdf: '' }, sender({ id: 100 }, URL_W1), vi.fn());
    expect(respond).not.toHaveBeenCalled();
  });

  it('times out (e.g. a timed assessment, where Archive never starts) and closes the tab', async () => {
    const { respond } = await open();
    vi.advanceTimersByTime(5000);
    expect(respond).toHaveBeenCalledWith({ ok: false, reason: 'timeout' });
    expect(tabs.remove).toHaveBeenCalledWith(100);
  });

  it('cancels from the course tab, and when the course tab closes', async () => {
    const { respond } = await open();
    runner.handle({ type: ARCHIVE_CANCEL }, sender({ id: 55 }, URL_W1), vi.fn()); // not the requester
    expect(respond).not.toHaveBeenCalled();
    runner.handle({ type: ARCHIVE_CANCEL }, courseSender, vi.fn());
    expect(respond).toHaveBeenCalledWith({ ok: false, reason: 'cancelled' });
    expect(tabs.remove).toHaveBeenCalledWith(100);

    const second = await open();
    runner.onTabRemoved(COURSE_TAB.id);
    expect(second.respond).toHaveBeenCalledWith({ ok: false, reason: 'cancelled' });
    expect(tabs.remove).toHaveBeenCalledWith(101);
  });

  it('reports a job tab the student closed, without closing it again', async () => {
    const { respond } = await open();
    runner.onTabRemoved(100);
    expect(respond).toHaveBeenCalledWith({ ok: false, reason: 'tab-closed' });
    expect(tabs.remove).not.toHaveBeenCalled();
  });

  it('closes a tab that finished opening after the job was cancelled', async () => {
    let resolveCreate!: (t: { id: number }) => void;
    tabs.create.mockImplementationOnce(() => new Promise((r) => (resolveCreate = r)));
    const respond = vi.fn();
    runner.handle({ type: ARCHIVE_OPEN, url: URL_W1 }, courseSender, respond);
    runner.handle({ type: ARCHIVE_CANCEL }, courseSender, vi.fn());
    resolveCreate({ id: 300 });
    await flush();
    expect(respond).toHaveBeenCalledWith({ ok: false, reason: 'cancelled' });
    expect(tabs.remove).toHaveBeenCalledWith(300);
  });
});
