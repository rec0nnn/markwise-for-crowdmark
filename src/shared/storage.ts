// Typed wrapper around chrome.storage.local. All Markwise data lives here and nowhere else.

import type {
  AssessmentId,
  AssessmentRecord,
  CourseConfig,
  CourseInfo,
  GradedAssessment,
  ParseHealth,
  Receipt,
  Settings,
} from './types';
import { normalizeSettings } from './settings';

export interface StorageSchema {
  /**
   * Version of this layout. Missing = the MVP layout (version 1). Bumped only by
   * src/shared/migrations.ts, which upgrades older data without losing any of it.
   */
  schemaVersion?: number;
  /** ISO timestamp of the last time the content script ran on a Crowdmark page. */
  lastVisitAt?: string;
  /** ISO timestamp of the last time assessment data was read from Crowdmark. */
  lastSyncedAt?: string;
  /** Keyed by assignment id. */
  assessments?: Record<string, AssessmentRecord>;
  /** Keyed by course slug. */
  courses?: Record<string, CourseInfo>;
  /** Keyed by assignment id. */
  receipts?: Record<string, Receipt>;
  settings?: Settings;
  parseHealth?: ParseHealth;
  /** v1. The student's own graded assessments, keyed by assessment id (exam-master slug). */
  grades?: Record<AssessmentId, GradedAssessment>;
  /** v1. The student's grading scheme per course, keyed by course slug. */
  courseConfigs?: Record<string, CourseConfig>;
  /**
   * v1.1. Question text for "Ask AI", per assessment then question label: read from the
   * assignment PDF the student chose, or typed by them. Course material, no grades.
   */
  questionTexts?: Record<AssessmentId, Record<string, string>>;
  /**
   * v1.1. For "Ask AI" on a scanned test's multiple-choice questions: the page (1-based, as in
   * QuestionResult.pageRefs) the student said question N is printed on, per assessment.
   */
  mcPages?: Record<AssessmentId, Record<string, number>>;
  /**
   * v1.1. For "Ask AI": the pages (1-based, as in QuestionResult.pageRefs) the student chose to
   * send for a question, per assessment then question label ("Q2", "MC 4"). Replaces mcPages,
   * which is still read as a fallback.
   */
  askAiPages?: Record<AssessmentId, Record<string, number[]>>;
  /** v1.1. Set by the Study tab's "Ask AI" link just before it opens the graded page. */
  askAiPending?: { assessmentId: AssessmentId; label: string; at: string };
}

export type StorageKey = keyof StorageSchema;

export async function getItem<K extends StorageKey>(key: K): Promise<StorageSchema[K]> {
  const result = await chrome.storage.local.get(key);
  return result[key] as StorageSchema[K];
}

export async function setItem<K extends StorageKey>(key: K, value: StorageSchema[K]): Promise<void> {
  await chrome.storage.local.set({ [key]: value });
}

export async function getSettings(): Promise<Settings> {
  return normalizeSettings(await getItem('settings'));
}

export function onItemChanged<K extends StorageKey>(
  key: K,
  callback: (value: StorageSchema[K]) => void,
): () => void {
  const listener = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
    if (area === 'local' && key in changes) {
      callback(changes[key]!.newValue as StorageSchema[K]);
    }
  };
  chrome.storage.onChanged.addListener(listener);
  return () => chrome.storage.onChanged.removeListener(listener);
}
