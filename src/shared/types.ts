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
}

export const DEFAULT_SETTINGS: Settings = {
  remindersEnabled: true,
  reminderOffsetsMinutes: [24 * 60, 3 * 60, 60],
};

export interface ParseHealth {
  ok: boolean;
  /** Which parser last failed, if any. */
  where?: string;
  at: string;
}
