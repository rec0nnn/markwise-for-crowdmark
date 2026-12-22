// Course-wide Archive loop: asks the background worker to open each graded assessment in a
// background tab, strictly one at a time, with a pause between them like a person clicking
// through. Owner: Agent D. No pdf-lib / jszip here; the zip is built by entry.ts.

import type { GradedAssessmentLink } from '../crowdmark/graded';
import { fromBase64, type ArchiveFailure, type ArchiveJobResult } from './messages';

export interface CourseArchiveDeps {
  /** Opens one assessment in a background tab and resolves with its PDF (or why not). */
  open(url: string): Promise<ArchiveJobResult>;
  /** Tells the background worker to close the tab in progress. */
  cancel(): void;
  /** Waits `ms`, rejecting with an AbortError if `signal` aborts. */
  sleep(ms: number, signal: AbortSignal): Promise<void>;
  /** Pause before the next assessment, in ms. */
  pauseMs(): number;
}

export interface CourseProgress {
  /** Assessments finished so far (saved or not). */
  done: number;
  total: number;
  /** The one being opened now, if any. */
  current?: GradedAssessmentLink;
}

export interface CourseArchiveResult {
  files: { name: string; bytes: Uint8Array }[];
  failures: { link: GradedAssessmentLink; reason: ArchiveFailure; detail?: string }[];
  cancelled: boolean;
}

/** A pause of 2 to 4 seconds. */
export const browsingPause = (): number => 2000 + Math.floor(Math.random() * 2000);

export const sleep = (ms: number, signal: AbortSignal): Promise<void> =>
  new Promise((resolve, reject) => {
    if (signal.aborted) return reject(new DOMException('Aborted', 'AbortError'));
    const t = setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(t);
      reject(new DOMException('Aborted', 'AbortError'));
    };
    signal.addEventListener('abort', onAbort, { once: true });
  });

export async function archiveCourse(
  links: GradedAssessmentLink[],
  deps: CourseArchiveDeps,
  signal: AbortSignal,
  onProgress: (p: CourseProgress) => void = () => {},
): Promise<CourseArchiveResult> {
  const result: CourseArchiveResult = { files: [], failures: [], cancelled: false };
  const onAbort = () => deps.cancel();
  signal.addEventListener('abort', onAbort, { once: true });
  try {
    for (const [i, link] of links.entries()) {
      if (signal.aborted) break;
      if (i > 0) {
        try {
          await deps.sleep(deps.pauseMs(), signal);
        } catch {
          break;
        }
      }
      onProgress({ done: i, total: links.length, current: link });
      let res: ArchiveJobResult;
      try {
        res = await deps.open(link.url);
      } catch (err) {
        res = { ok: false, reason: 'no-background', detail: String(err) };
      }
      if (signal.aborted) break;
      if (res.ok) {
        try {
          result.files.push({ name: res.fileName, bytes: fromBase64(res.pdf) });
        } catch {
          result.failures.push({ link, reason: 'compose-failed', detail: 'unreadable PDF data' });
        }
      } else {
        result.failures.push({ link, reason: res.reason, detail: res.detail });
        // The background worker isn't answering: every other one would fail the same way.
        if (res.reason === 'no-background') {
          for (const rest of links.slice(i + 1)) result.failures.push({ link: rest, reason: 'no-background' });
          onProgress({ done: links.length, total: links.length });
          break;
        }
      }
      onProgress({ done: i + 1, total: links.length });
    }
  } finally {
    signal.removeEventListener('abort', onAbort);
  }
  result.cancelled = signal.aborted;
  return result;
}

const REASONS: Record<ArchiveFailure, string> = {
  timeout: 'did not show a graded result in time (or is timed, so Markwise stayed off it)',
  'not-graded': 'no graded result on the page',
  'no-parser': 'Markwise cannot read graded pages yet',
  'images-failed': 'page images could not be loaded',
  'compose-failed': 'the PDF could not be made',
  'too-large': 'too large to pass between tabs',
  'tab-closed': 'its tab was closed',
  cancelled: 'cancelled',
  busy: 'another archive was already running',
  'bad-request': 'not an assessment link',
  'no-background': 'Markwise could not open it',
};

export function describeFailure(reason: ArchiveFailure): string {
  return REASONS[reason] ?? reason;
}

/** Text file added to the ZIP when some assessments are missing from it. */
export function notIncludedText(result: CourseArchiveResult, titleOf: (l: GradedAssessmentLink) => string): string {
  const lines = [
    'These graded assessments are not in this archive:',
    '',
    ...result.failures.map((f) => `- ${titleOf(f.link)}: ${describeFailure(f.reason)}\r\n  ${f.link.url}`),
    '',
    'Open each one on Crowdmark and use "Download PDF" there.',
  ];
  return lines.join('\r\n') + '\r\n';
}
