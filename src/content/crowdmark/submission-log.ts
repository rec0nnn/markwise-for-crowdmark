// Parser for Crowdmark's submission activity log: GET /api/v1/submission_logs/<assignment-uuid>.
// Verified against fixtures/api/submission-log-*.json. Shape: { events: [{ type, note, created_at, ... }] }.
//
// Privacy: events also carry user_email / user_id / user_display_name (for group submissions, of
// groupmates too). Those fields are never read here and never stored.

import type { Receipt, ReceiptFile } from '../../shared/types';
import { parseIso } from '../../shared/time';
import { reportParseFailure } from './index';

/** Event types seen in real logs (fixtures/NOTES.md). */
export const EVENT = {
  submitClicked: 'submit_clicked',
  submissionTimeLogged: 'submission_time_logged',
  processingComplete: 'submission_processing_complete',
  uploadComplete: 'uploading_files_complete',
  pageRemoved: 'page_removed',
} as const;

/**
 * Upload failures. No real "Upload failed" event has been captured yet, so this matches the
 * wording the product brief names ("Upload failed") and any event type containing "fail".
 * Replace with the exact type once a real one is in fixtures/.
 */
export function isFailureEvent(type: string, note: string): boolean {
  return /fail/i.test(type) || /upload(ing)? failed/i.test(note);
}

const UPLOAD_NOTE = /^Uploaded (\d+) pages? to (.+?): (.+?)(?:::MD5::([0-9a-f]{32}))?$/i;
const REMOVE_NOTE = /^Removed (\d+) pages? from (.+?): (.+)$/i;

interface LogEvent {
  type: string;
  note: string;
  at: string;
}

function readEvents(body: unknown): LogEvent[] | null {
  if (typeof body !== 'object' || body === null) return null;
  const events = (body as { events?: unknown }).events;
  if (!Array.isArray(events)) return null;
  const out: LogEvent[] = [];
  for (const e of events) {
    if (typeof e !== 'object' || e === null) continue;
    const { type, note, created_at } = e as Record<string, unknown>;
    const at = parseIso(created_at);
    if (typeof type !== 'string' || !at) continue;
    out.push({ type, note: typeof note === 'string' ? note : '', at: at.toISOString() });
  }
  return out.sort((a, b) => a.at.localeCompare(b.at));
}

export type ParsedReceipt = Omit<Receipt, 'savedAt' | 'title' | 'courseName' | 'url'>;

/**
 * Builds a receipt from a submission log. Returns null if the log can't be read, and also when
 * there is nothing to record (never submitted and no failures).
 */
export function parseSubmissionLog(body: unknown, assignmentId: string): ParsedReceipt | null {
  const events = readEvents(body);
  if (!events) {
    reportParseFailure('submission-log');
    return null;
  }

  const lastSubmitIdx = events.map((e) => e.type).lastIndexOf(EVENT.submitClicked);
  const lastTimeLogged = [...events].reverse().find((e) => e.type === EVENT.submissionTimeLogged);
  const submittedAt = lastTimeLogged?.at ?? (lastSubmitIdx >= 0 ? events[lastSubmitIdx]!.at : null);

  // Files that were part of the submission: uploads minus removals, up to the last submit.
  const cutoff = lastSubmitIdx >= 0 ? lastSubmitIdx : events.length;
  const files: ReceiptFile[] = [];
  for (const e of events.slice(0, cutoff)) {
    if (e.type === EVENT.uploadComplete) {
      const m = UPLOAD_NOTE.exec(e.note);
      if (m) files.push({ question: m[2]!, name: m[3]!, md5: m[4] ?? null, pages: Number(m[1]), uploadedAt: e.at });
    } else if (e.type === EVENT.pageRemoved) {
      const m = REMOVE_NOTE.exec(e.note);
      if (m) {
        const i = files.map((f) => f.question === m[2] && f.name === m[3]).lastIndexOf(true);
        if (i >= 0) {
          const f = files[i]!;
          const left = f.pages - Number(m[1]);
          if (left > 0) files[i] = { ...f, pages: left };
          else files.splice(i, 1);
        }
      }
    }
  }

  const processed = events.filter((e) => e.type === EVENT.processingComplete);
  const processedAt =
    lastSubmitIdx >= 0 ? (processed.find((e) => e.at >= events[lastSubmitIdx]!.at)?.at ?? null) : null;

  // A failure only matters if nothing was processed successfully after it.
  const lastProcessedAt = processed.length ? processed[processed.length - 1]!.at : '';
  const failures = events
    .filter((e) => isFailureEvent(e.type, e.note) && e.at > lastProcessedAt)
    .map((e) => ({ at: e.at, note: e.note || e.type }));

  if (!submittedAt && failures.length === 0) return null;

  const status: Receipt['status'] =
    failures.length > 0 ? 'failed' : processedAt ? 'processed' : submittedAt ? 'processing' : 'not-submitted';

  return { assignmentId, submittedAt, processedAt, status, files, failures };
}
