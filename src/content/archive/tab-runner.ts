// Background-worker side of the course-wide Archive. Owner: Agent D.
//
// Opens ONE inactive tab at a time on one of the student's own graded assessment pages, waits
// for that tab's content script to send the finished PDF, then closes the tab. Never runs two
// jobs at once. The integrator wires it up in src/background/index.ts with:
//
//   import { registerArchiveTabRunner } from '../content/archive/tab-runner';
//   registerArchiveTabRunner();
//
// Needs no extra permission: chrome.tabs.create/remove and tabs.onRemoved work without "tabs",
// and the tabs are on https://app.crowdmark.com/ (already a host permission).

import { isFromCrowdmarkContentScript } from '../../shared/messages';
import {
  ARCHIVE_CANCEL,
  ARCHIVE_OPEN,
  ARCHIVE_RESULT,
  ARCHIVE_WHOAMI,
  isArchiveMessage,
  isAssessmentUrl,
  type ArchiveJobResult,
  type ArchiveMessage,
} from './messages';

/** How long a job tab gets to load, pass the timed check, render and build the PDF. */
export const JOB_TIMEOUT_MS = 90_000;

export interface TabsApi {
  create(props: { url: string; active: boolean; windowId?: number; index?: number; openerTabId?: number }): Promise<{ id?: number }>;
  remove(tabId: number): Promise<void>;
}

interface Job {
  id: string;
  url: string;
  tabId: number | null;
  requesterTabId: number;
  respond: (r: ArchiveJobResult) => void;
  timer: ReturnType<typeof setTimeout>;
}

export class ArchiveTabRunner {
  private job: Job | null = null;
  private seq = 0;

  constructor(
    private readonly tabs: TabsApi,
    private readonly isTrustedSender: (s: chrome.runtime.MessageSender) => boolean = isFromCrowdmarkContentScript,
    private readonly timeoutMs = JOB_TIMEOUT_MS,
  ) {}

  /** chrome.runtime.onMessage listener. Returns true when it will answer asynchronously. */
  handle(msg: unknown, sender: chrome.runtime.MessageSender, sendResponse: (r: unknown) => void): boolean {
    if (!isArchiveMessage(msg)) return false;
    if (!this.isTrustedSender(sender) || sender.tab?.id === undefined) {
      sendResponse({ ok: false, reason: 'bad-request' });
      return false;
    }
    return this.dispatch(msg, sender as chrome.runtime.MessageSender & { tab: chrome.tabs.Tab & { id: number } }, sendResponse);
  }

  private dispatch(
    msg: ArchiveMessage,
    sender: chrome.runtime.MessageSender & { tab: chrome.tabs.Tab & { id: number } },
    sendResponse: (r: unknown) => void,
  ): boolean {
    const tabId = sender.tab.id;
    switch (msg.type) {
      case ARCHIVE_OPEN:
        return this.open(msg.url, sender.tab, sendResponse);
      case ARCHIVE_WHOAMI: {
        const job = this.job;
        const mine = !!job && job.tabId === tabId && samePage(sender.url, job.url);
        sendResponse({ jobId: mine ? job.id : null });
        return false;
      }
      case ARCHIVE_RESULT: {
        const job = this.job;
        if (job && job.id === msg.jobId && job.tabId === tabId) {
          const { type: _t, jobId: _j, ...result } = msg;
          this.finish(result as ArchiveJobResult);
        }
        sendResponse({ ok: true });
        return false;
      }
      case ARCHIVE_CANCEL:
        if (this.job && this.job.requesterTabId === tabId) this.finish({ ok: false, reason: 'cancelled' });
        sendResponse({ ok: true });
        return false;
    }
  }

  private open(url: string, requester: chrome.tabs.Tab & { id: number }, sendResponse: (r: unknown) => void): boolean {
    if (!isAssessmentUrl(url)) {
      sendResponse({ ok: false, reason: 'bad-request' } satisfies ArchiveJobResult);
      return false;
    }
    if (this.job) {
      sendResponse({ ok: false, reason: 'busy' } satisfies ArchiveJobResult);
      return false;
    }
    const job: Job = {
      id: `job-${Date.now().toString(36)}-${++this.seq}`,
      url,
      tabId: null,
      requesterTabId: requester.id,
      respond: sendResponse,
      timer: setTimeout(() => {
        if (this.job === job) this.finish({ ok: false, reason: 'timeout' });
      }, this.timeoutMs),
    };
    this.job = job;
    this.tabs
      .create({
        url,
        active: false,
        windowId: requester.windowId,
        index: requester.index + 1,
        openerTabId: requester.id,
      })
      .then((tab) => {
        if (this.job !== job) {
          // Cancelled while the tab was being created.
          if (tab.id !== undefined) void this.tabs.remove(tab.id).catch(() => {});
          return;
        }
        if (tab.id === undefined) this.finish({ ok: false, reason: 'tab-closed' });
        else job.tabId = tab.id;
      })
      .catch((err: unknown) => {
        if (this.job === job) this.finish({ ok: false, reason: 'tab-closed', detail: String(err) });
      });
    return true;
  }

  /** chrome.tabs.onRemoved listener. */
  onTabRemoved(tabId: number): void {
    const job = this.job;
    if (!job) return;
    if (job.tabId === tabId) this.finish({ ok: false, reason: 'tab-closed' }, false);
    else if (job.requesterTabId === tabId) this.finish({ ok: false, reason: 'cancelled' });
  }

  /** Id of the job in progress, if any (for tests). */
  currentJob(): { id: string; tabId: number | null } | null {
    return this.job ? { id: this.job.id, tabId: this.job.tabId } : null;
  }

  private finish(result: ArchiveJobResult, closeTab = true): void {
    const job = this.job;
    if (!job) return;
    this.job = null;
    clearTimeout(job.timer);
    if (closeTab && job.tabId !== null) void this.tabs.remove(job.tabId).catch(() => {});
    try {
      job.respond(result);
    } catch {
      // The course tab went away; nothing to tell.
    }
  }
}

function samePage(a: string | undefined, b: string): boolean {
  try {
    if (!a) return false;
    const x = new URL(a);
    const y = new URL(b);
    return x.origin === y.origin && x.pathname.replace(/\/+$/, '') === y.pathname.replace(/\/+$/, '');
  } catch {
    return false;
  }
}

/** Wires the runner to the real Chrome APIs. Call once from the background worker. */
export function registerArchiveTabRunner(): ArchiveTabRunner {
  const runner = new ArchiveTabRunner({
    create: (p) => chrome.tabs.create(p),
    remove: (id) => chrome.tabs.remove(id),
  });
  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => runner.handle(msg, sender, sendResponse));
  chrome.tabs.onRemoved.addListener((tabId) => runner.onTabRemoved(tabId));
  return runner;
}
