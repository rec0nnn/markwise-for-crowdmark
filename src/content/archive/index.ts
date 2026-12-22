// Archive: lets the student save their own graded work as PDFs. Owner: Agent D. See AGENTS.md.
//
//  - archiveFeature (course pages): "Download all graded work". Asks the background worker to
//    open each graded assessment in a background tab, one at a time (tab-runner.ts), and zips
//    the PDFs those tabs send back.
//  - archiveAssessmentFeature (untimed assessment pages, after the registry's timed check):
//    "Download PDF" for this page; or, in a tab the background worker opened for a course
//    archive, builds the PDF and sends it back, with no button.
//
// Bundled into the content script on every page, so it stays light: pdf-lib and JSZip live
// behind ./entry.ts and load with loadLazyBundle('archive') only when a download starts.

import { loadLazyBundle, type ContentFeature, type FeatureHandle, type PageContext } from '../features/registry';
import { readCourseLinks, readGradedPage, waitFor, type GradedPage } from './collect';
import { describeFailure } from './course';
import { ARCHIVE_CANCEL, ARCHIVE_WHOAMI } from './messages';
import { createArchivePanel, type ArchivePanel } from './ui';
import type { ArchiveBundle } from './entry';

/** How long to wait for Crowdmark to render the course list or a graded result. */
const RENDER_WAIT_MS = 30_000;
/** A background job tab gets longer: it loads while the student does other things. */
const JOB_RENDER_WAIT_MS = 60_000;

const NOOP: FeatureHandle = { stop() {} };

function warn(what: string, err: unknown): void {
  console.warn(`[Markwise] archive: ${what}`, err);
}

/** Like loadLazyBundle, but replaceable in tests. */
export const bundleLoader = { load: (): Promise<ArchiveBundle> => loadLazyBundle<ArchiveBundle>('archive') };

// ---- Course page ----------------------------------------------------------------------------

export function startCourseArchive(page: PageContext): FeatureHandle {
  if (page.kind !== 'course') return NOOP;
  const life = new AbortController();
  let run: AbortController | null = null;
  let panel: ArchivePanel | null = null;

  const cancelRun = () => {
    if (!run) return;
    run.abort();
    run = null;
    void chrome.runtime.sendMessage({ type: ARCHIVE_CANCEL }).catch(() => {});
  };

  void (async () => {
    const found = await waitFor(() => {
      const r = readCourseLinks(document);
      return r.ok ? { ok: true, value: r.value.length ? r.value : null } : r;
    }, { timeoutMs: RENDER_WAIT_MS, signal: life.signal });
    if (life.signal.aborted || !found) return;
    if (!found.ok) {
      if (found.missing) console.info('[Markwise] archive: graded-page parsers are not available yet');
      return;
    }
    const links = found.value;
    const label = `Download all graded work (${links.length})`;
    panel = createArchivePanel({
      title: 'Archive',
      onAction: () => void start(),
      onCancel: () => {
        cancelRun();
        panel?.done('Cancelled. Nothing was saved.', label);
      },
    });
    panel.idle(
      `Saves each graded assessment as a PDF in one ZIP. Markwise opens them one at a time in a background tab, closing each when done.`,
      label,
    );

    async function start(): Promise<void> {
      if (!panel || run) return;
      // Re-read the list: the student may have navigated within the course page.
      const fresh = readCourseLinks(document);
      const todo = fresh.ok && fresh.value.length ? fresh.value : links;
      run = new AbortController();
      const signal = run.signal;
      panel.busy('Loading…', 0, true);
      try {
        const bundle = await bundleLoader.load();
        if (signal.aborted) return;
        const res = await bundle.runCourseArchive({
          courseSlug: page.kind === 'course' ? page.courseSlug : '',
          links: todo,
          signal,
          onProgress: (p) => {
            if (signal.aborted) return;
            const which = p.current ? `Opening ${p.done + 1} of ${p.total} (${p.current.assessmentId})…` : `Finished ${p.done} of ${p.total}.`;
            panel?.busy(which, p.total ? p.done / p.total : null, true);
          },
        });
        if (signal.aborted || res.cancelled) return;
        const failed = res.failures.length;
        if (!res.zipName) {
          const why = failed ? describeFailure(res.failures[0]!.reason) : 'no graded work found';
          panel.done(`Nothing was saved: ${why}.`, label);
        } else {
          panel.done(
            `Saved ${res.files.length} PDF${res.files.length === 1 ? '' : 's'} in “${res.zipName}”.` +
              (failed ? `\n${failed} not included (listed in “Not included.txt”).` : ''),
            label,
          );
        }
      } catch (err) {
        warn('course download failed', err);
        if (!signal.aborted) panel?.done('Something went wrong. Nothing was saved.', label);
      } finally {
        if (run?.signal === signal) run = null;
      }
    }
  })().catch((err: unknown) => warn('course page', err));

  return {
    stop() {
      life.abort();
      cancelRun();
      panel?.remove();
      panel = null;
    },
  };
}

export const archiveFeature: ContentFeature = {
  id: 'archive',
  setting: 'archiveEnabled',
  pages: ['course'],
  start: startCourseArchive,
};

// ---- Assessment page ------------------------------------------------------------------------

async function askJobId(): Promise<string | null> {
  try {
    const res: unknown = await chrome.runtime.sendMessage({ type: ARCHIVE_WHOAMI });
    const id = (res as { jobId?: unknown } | undefined)?.jobId;
    return typeof id === 'string' ? id : null;
  } catch {
    return null; // background handler not registered (yet)
  }
}

export function startAssessmentArchive(page: PageContext): FeatureHandle {
  // The registry only builds an assessment context after the timed check says "not timed".
  if (page.kind !== 'assessment' || page.info.timed) return NOOP;
  const life = new AbortController();
  let panel: ArchivePanel | null = null;
  let download: AbortController | null = null;
  const read = () => readGradedPage(document, location.href);

  void (async () => {
    const jobId = await askJobId();
    if (life.signal.aborted) return;

    if (jobId) {
      // A tab the background worker opened for a course archive.
      panel = createArchivePanel({ title: 'Markwise Archive', onAction: () => {}, collapsed: false });
      panel.busy('Saving this graded assessment for your course archive. This tab closes by itself.', null, false);
      const found = await waitFor(read, { timeoutMs: JOB_RENDER_WAIT_MS, signal: life.signal });
      if (life.signal.aborted) return;
      const bundle = await bundleLoader.load();
      if (!found || !found.ok) {
        const reason = found && !found.ok && found.missing ? 'no-parser' : 'not-graded';
        await bundle.sendJobResult(jobId, { ok: false, reason });
        return;
      }
      await bundle.runJob(jobId, found.value);
      return;
    }

    const found = await waitFor(read, { timeoutMs: RENDER_WAIT_MS, signal: life.signal });
    if (life.signal.aborted || !found || !found.ok) return;
    const label = 'Download PDF';
    panel = createArchivePanel({
      title: 'Archive',
      onAction: () => void save(),
      onCancel: () => {
        download?.abort();
        download = null;
        panel?.done('Cancelled.', label);
      },
    });
    panel.idle('Saves your graded work on this page as one PDF, with a cover page of your score and the grader comments.', label);

    async function save(): Promise<void> {
      if (!panel || download) return;
      // Image links are signed and expire: always read them fresh from the page.
      const now = read();
      const graded: GradedPage | null = now.ok && now.value ? now.value : found!.ok ? found!.value : null;
      if (!graded) return;
      download = new AbortController();
      const signal = download.signal;
      panel.busy('Loading…', 0, true);
      try {
        const bundle = await bundleLoader.load();
        const name = await bundle.downloadAssessmentPdf(graded, {
          signal,
          onProgress: (d, t) => {
            if (!signal.aborted) panel?.busy(`Loading page ${Math.min(d + 1, t)} of ${t}…`, d / t, true);
          },
        });
        if (!signal.aborted) panel.done(`Saved “${name}”.`, label);
      } catch (err) {
        if (!signal.aborted) {
          warn('download failed', err);
          panel?.done('Could not make the PDF. Reload the page and try again.', label);
        }
      } finally {
        if (download?.signal === signal) download = null;
      }
    }
  })().catch((err: unknown) => warn('assessment page', err));

  return {
    stop() {
      life.abort();
      download?.abort();
      download = null;
      panel?.remove();
      panel = null;
    },
  };
}

/**
 * Not in FEATURES yet (integrator-owned; requested in CONTRACT_CHANGES.md). Same id as
 * archiveFeature: the two never apply on the same page, and the runner keys features by id.
 */
export const archiveAssessmentFeature: ContentFeature = {
  id: 'archive',
  setting: 'archiveEnabled',
  pages: ['assessment'],
  appliesTo: (page) => page.kind === 'assessment' && !page.info.timed,
  start: startAssessmentArchive,
};
