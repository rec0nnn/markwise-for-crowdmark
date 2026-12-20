// Shared data types. Stored in chrome.storage.local; keep them JSON-serialisable.

/** One assessment the student has seen while browsing Crowdmark. Never deleted automatically. */
export interface AssessmentRecord {
  /** Crowdmark's assignment UUID (unique per student/group submission). */
  id: string;
  /** Exam-master slug; also the last part of the assessment URL. */
  slug: string;
  courseSlug: string;
  /** Course display name if known, otherwise falls back to the slug in the UI. */
  courseName?: string;
  title: string;
  /** Crowdmark type, e.g. "ExamMaster::AtHome". */
  kind: string;
  /** Due date as an ISO-8601 string with timezone (Crowdmark sends UTC, e.g. "...Z"). */
  due: string;
  /** ISO time Crowdmark logged the submission, or null if not submitted. */
  submittedAt: string | null;
  /** ISO time marks were released, or null. */
  gradedAt: string | null;
  url: string;
  firstSeenAt: string;
  lastSeenAt: string;
}

export interface CourseInfo {
  slug: string;
  name: string;
}

export interface Settings {
  remindersEnabled: boolean;
  /** Minutes before the deadline to remind. */
  reminderOffsetsMinutes: number[];
  /** Submission Guard: pre-submit checks on upload pages. */
  guardEnabled: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  remindersEnabled: true,
  reminderOffsetsMinutes: [24 * 60, 3 * 60, 60],
  guardEnabled: true,
};

export interface ReceiptFile {
  /** Question label as Crowdmark writes it, e.g. "Q1(a)". */
  question: string;
  name: string;
  /** MD5 from the submission log, if it was shown. */
  md5: string | null;
  pages: number;
  uploadedAt: string;
}

/** A local record of one submission, built from Crowdmark's submission log. */
export interface Receipt {
  assignmentId: string;
  title?: string;
  courseName?: string;
  url?: string;
  submittedAt: string | null;
  processedAt: string | null;
  status: 'processed' | 'processing' | 'failed' | 'not-submitted';
  files: ReceiptFile[];
  /** Upload failures not followed by a successful processing. */
  failures: { at: string; note: string }[];
  savedAt: string;
}

export interface ParseHealth {
  ok: boolean;
  /** Which parser last failed, if any. */
  where?: string;
  at: string;
}
