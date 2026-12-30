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
  /** v1: record your own grades from graded assessment pages. */
  gradesEnabled: boolean;
  /** v1: Smart Upload (split/rotate a PDF across questions) on untimed upload pages. */
  smartUploadEnabled: boolean;
  /** v1: Archive (download your graded work) on course pages. */
  archiveEnabled: boolean;
  /**
   * v1.1: on a course page, fetch each graded result and submission log the student doesn't have
   * yet, one at a time (src/content/collect/). Grades also need gradesEnabled.
   */
  autoCollectEnabled: boolean;
  /** v1.1: "Ask AI" on graded, untimed assessment pages (src/content/ask-ai/). */
  askAiEnabled: boolean;
  /** v1.1: which chatbot "Ask AI" opens. */
  aiProvider: AiProvider;
  /**
   * v1.1: "Ask AI" types the prompt, attaches the marked pages and sends it in the chatbot tab
   * (src/background/attach.ts). Needs the optional scripting + claude.ai/chatgpt.com permissions.
   */
  askAiAttach: boolean;
}

export type AiProvider = 'claude' | 'chatgpt';

export const DEFAULT_SETTINGS: Settings = {
  remindersEnabled: true,
  reminderOffsetsMinutes: [24 * 60, 3 * 60, 60],
  guardEnabled: true,
  gradesEnabled: true,
  smartUploadEnabled: true,
  archiveEnabled: true,
  autoCollectEnabled: true,
  askAiEnabled: true,
  aiProvider: 'claude',
  askAiAttach: false,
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

// ---------------------------------------------------------------------------------------------
// v1: grades, grade tracker and study tools. All of it is the signed-in student's own data only:
// never other students' work, never class averages or statistics.
// ---------------------------------------------------------------------------------------------

/**
 * Identifies an assessment. It is the exam-master slug: the last part of the assessment URL
 * (`/student/assessments/<slug>`), same as `AssessmentRecord.slug`. Look up the deadline record
 * with `Object.values(assessments).find((a) => a.slug === id)`.
 */
export type AssessmentId = string;

/** One question's result on a graded assessment. */
export interface QuestionResult {
  /** Question label as Crowdmark writes it, e.g. "Q1(a)". */
  label: string;
  /** Points earned; null when the question has no mark (not marked or not attempted). */
  score: number | null;
  outOf: number;
  /** The grader's text comments on this question, in page order. Free text, never parsed further. */
  comments: string[];
  /**
   * 1-based page numbers (within this assessment's submitted pages) that belong to this question.
   * Page image URLs are NOT stored: Crowdmark serves them as signed, expiring links.
   */
  pageRefs: number[];
}

/** A graded assessment of the signed-in student, recorded from its graded page. */
export interface GradedAssessment {
  assessmentId: AssessmentId;
  /** Course slug (same as `CourseInfo.slug` / `AssessmentRecord.courseSlug`). */
  course: string;
  title: string;
  /** Total points after any late penalty. */
  score: number;
  outOf: number;
  /** ISO time marks were released ("marks-sent-at"), or the time Markwise first saw the grade. */
  returnedAt: string;
  url: string;
  questions: QuestionResult[];
  /** ISO time Markwise last recorded this grade. Optional for forward compatibility. */
  recordedAt?: string;
}

export interface GradeCategory {
  /** Unique within a course, e.g. "Assignments". */
  name: string;
  /** Share of the final grade, 0..100. Weights in one course need not add up to 100 mid-term. */
  weightPercent: number;
  /** How many of the lowest scores in this category to drop (0 = none). */
  dropLowest: number;
}

/** What the student has changed by hand for one assessment in the Grade Tracker. */
export interface GradeOverride {
  /** Replace the recorded score (e.g. after a remark), or enter a hypothetical one. */
  score?: number;
  outOf?: number;
  /** Leave this assessment out of the course grade entirely. */
  excluded?: boolean;
}

/**
 * An assessment the student typed in, for work Markwise can't record (on paper, on another site,
 * timed). Kept here and not in `grades`, which holds only what Crowdmark returned.
 */
export interface AddedAssessment {
  /** "added:<uuid>". Never clashes with a Crowdmark slug, which has no colon. */
  id: AssessmentId;
  title: string;
  score: number;
  outOf: number;
  /** ISO time the student added it. */
  addedAt: string;
}

/** The student's own grading scheme for one course, typed in from the syllabus. */
export interface CourseConfig {
  /** Course slug. */
  course: string;
  categories: GradeCategory[];
  /** Which category each assessment counts towards. Unassigned assessments count towards nothing. */
  assessmentCategory: Record<AssessmentId, string>;
  overrides: Record<AssessmentId, GradeOverride>;
  /** Assessments the student added. Their category and "leave out" are in the two maps above. */
  added?: AddedAssessment[];
}
