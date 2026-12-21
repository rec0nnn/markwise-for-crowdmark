// Messages for the course-wide Archive (option "B2": background tabs, one at a time).
// Owner: Agent D. Kept here until the integrator moves them into src/shared/messages.ts
// (requested in CONTRACT_CHANGES.md). Light: no pdf-lib / jszip.
//
//   course tab ──ARCHIVE_OPEN{url}──────────▶ background  (opens one inactive tab)
//   job tab    ──ARCHIVE_WHOAMI────────────▶ background  ◀── replies {jobId} only to the job's tab
//   job tab    ──ARCHIVE_RESULT{jobId,...}─▶ background  (closes the job tab)
//   background ──(reply to ARCHIVE_OPEN)───▶ course tab
//   course tab ──ARCHIVE_CANCEL────────────▶ background  (closes the job tab)
//
// The job tab is a normal page load, so Crowdmark's own timed-check metadata is read there by
// the content script as on any visit. On a timed (or unconfirmed) assessment the Archive feature
// never starts in that tab, no result is sent, and the job times out as "skipped".

export const ARCHIVE_OPEN = 'markwise:archive-open';
export const ARCHIVE_WHOAMI = 'markwise:archive-whoami';
export const ARCHIVE_RESULT = 'markwise:archive-result';
export const ARCHIVE_CANCEL = 'markwise:archive-cancel';

export interface ArchiveOpenMessage {
  type: typeof ARCHIVE_OPEN;
  /** https://app.crowdmark.com/student/assessments/<slug> */
  url: string;
}
export interface ArchiveWhoamiMessage {
  type: typeof ARCHIVE_WHOAMI;
}
export interface ArchiveCancelMessage {
  type: typeof ARCHIVE_CANCEL;
}

/** Why an assessment couldn't be archived. */
export type ArchiveFailure =
  /** Never confirmed untimed, or never showed a graded result before the time limit. */
  | 'timeout'
  | 'not-graded'
  | 'no-parser'
  | 'images-failed'
  | 'compose-failed'
  | 'too-large'
  | 'tab-closed'
  | 'cancelled'
  | 'busy'
  | 'bad-request'
  | 'no-background';

export type ArchiveJobResult =
  | { ok: true; fileName: string; /** base64 PDF */ pdf: string }
  | { ok: false; reason: ArchiveFailure; detail?: string };

export type ArchiveResultMessage = { type: typeof ARCHIVE_RESULT; jobId: string } & ArchiveJobResult;

export type ArchiveMessage = ArchiveOpenMessage | ArchiveWhoamiMessage | ArchiveResultMessage | ArchiveCancelMessage;

/** Messages carry JSON, so PDFs travel as base64. Chrome caps a message at 64 MiB. */
export const MAX_PDF_BYTES = 40 * 1024 * 1024;

const ASSESSMENT_URL = /^https:\/\/app\.crowdmark\.com\/student\/assessments\/[a-z0-9][a-z0-9-]*\/?$/i;

/** Only the signed-in student's assessment pages on Crowdmark may be opened. */
export function isAssessmentUrl(url: unknown): url is string {
  return typeof url === 'string' && ASSESSMENT_URL.test(url);
}

function obj(msg: unknown): Record<string, unknown> | null {
  return typeof msg === 'object' && msg !== null ? (msg as Record<string, unknown>) : null;
}

export function isArchiveMessage(msg: unknown): msg is ArchiveMessage {
  const m = obj(msg);
  if (!m) return false;
  switch (m.type) {
    case ARCHIVE_OPEN:
      return typeof m.url === 'string';
    case ARCHIVE_WHOAMI:
    case ARCHIVE_CANCEL:
      return true;
    case ARCHIVE_RESULT:
      return typeof m.jobId === 'string' && typeof m.ok === 'boolean';
    default:
      return false;
  }
}

export function isJobResult(res: unknown): res is ArchiveJobResult {
  const m = obj(res);
  if (!m || typeof m.ok !== 'boolean') return false;
  return m.ok ? typeof m.pdf === 'string' && typeof m.fileName === 'string' : typeof m.reason === 'string';
}

export function toBase64(bytes: Uint8Array): string {
  let s = '';
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) s += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  return btoa(s);
}

export function fromBase64(b64: string): Uint8Array {
  const s = atob(b64);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}
