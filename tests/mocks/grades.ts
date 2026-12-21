// Realistic mock data for the v1 grade types. Integrator-owned; import it, don't edit it
// (note needed changes in CONTRACT_CHANGES.md). Shapes follow src/shared/types.ts.
//
// One course, MATH 135, with three graded assessments:
//   W1       27 / 30   Assignments   comments on two questions
//   W2       18 / 30   Assignments   the lowest assignment: DROPPED (dropLowest: 1)
//   Midterm  41 / 50   Midterm       a question that was not attempted (score null)
// The Final (40%) has no grade yet. Titles, slugs and labels follow fixtures/api/*math-135*.json.
// Comments are made up; no real student or grader text.

import type { CourseConfig, GradedAssessment } from '../../src/shared/types';
import type { StorageSchema } from '../../src/shared/storage';

export const MOCK_COURSE = 'math-135-fall-2026';
export const MOCK_COURSE_NAME = 'MATH 135 - Fall 2026';
const ORIGIN = 'https://app.crowdmark.com';

export const MOCK_W1: GradedAssessment = {
  assessmentId: 'w1-bd793',
  course: MOCK_COURSE,
  title: 'W1',
  score: 27,
  outOf: 30,
  returnedAt: '2026-09-23T01:12:40.000Z',
  url: `${ORIGIN}/student/assessments/w1-bd793`,
  recordedAt: '2026-09-23T14:05:00.000Z',
  questions: [
    { label: 'Q1(a)', score: 5, outOf: 5, comments: [], pageRefs: [1] },
    { label: 'Q1(b)', score: 5, outOf: 5, comments: [], pageRefs: [2] },
    {
      label: 'Q2',
      score: 7,
      outOf: 10,
      comments: ['Base case is fine, but the inductive step assumes P(k+1).', 'See the proof template from lecture 4.'],
      pageRefs: [3, 4],
    },
    { label: 'Q3', score: 10, outOf: 10, comments: ['Very clean.'], pageRefs: [5] },
  ],
};

export const MOCK_W2: GradedAssessment = {
  assessmentId: 'w2-42c4b',
  course: MOCK_COURSE,
  title: 'W2',
  score: 18,
  outOf: 30,
  returnedAt: '2026-09-30T00:41:02.000Z',
  url: `${ORIGIN}/student/assessments/w2-42c4b`,
  recordedAt: '2026-09-30T16:20:00.000Z',
  questions: [
    {
      label: 'Q1',
      score: 6,
      outOf: 10,
      comments: ['gcd(a, b) | c is necessary but you also need the converse.'],
      pageRefs: [1],
    },
    {
      label: 'Q2',
      score: 4,
      outOf: 10,
      comments: ['Contrapositive is stated incorrectly.', 'Missing quantifier on n.'],
      pageRefs: [2, 3],
    },
    { label: 'Q3', score: 8, outOf: 10, comments: [], pageRefs: [4] },
  ],
};

export const MOCK_MIDTERM: GradedAssessment = {
  assessmentId: 'fall-2026-math-135-midterm',
  course: MOCK_COURSE,
  title: 'Midterm',
  score: 41,
  outOf: 50,
  returnedAt: '2026-10-28T19:30:00.000Z',
  url: `${ORIGIN}/student/assessments/fall-2026-math-135-midterm`,
  recordedAt: '2026-10-29T09:00:00.000Z',
  questions: [
    { label: 'Q1', score: 10, outOf: 10, comments: [], pageRefs: [1] },
    { label: 'Q2', score: 12, outOf: 15, comments: ['Careful with the direction of the inequality.'], pageRefs: [2, 3] },
    { label: 'Q3', score: 14, outOf: 15, comments: [], pageRefs: [4] },
    { label: 'Q4(a)', score: 5, outOf: 5, comments: [], pageRefs: [5] },
    { label: 'Q4(b)', score: null, outOf: 5, comments: ['Not attempted.'], pageRefs: [] },
  ],
};

export const MOCK_GRADES: Record<string, GradedAssessment> = {
  [MOCK_W1.assessmentId]: MOCK_W1,
  [MOCK_W2.assessmentId]: MOCK_W2,
  [MOCK_MIDTERM.assessmentId]: MOCK_MIDTERM,
};

export const MOCK_COURSE_CONFIG: CourseConfig = {
  course: MOCK_COURSE,
  categories: [
    { name: 'Assignments', weightPercent: 30, dropLowest: 1 },
    { name: 'Midterm', weightPercent: 30, dropLowest: 0 },
    { name: 'Final', weightPercent: 40, dropLowest: 0 },
  ],
  assessmentCategory: {
    [MOCK_W1.assessmentId]: 'Assignments',
    [MOCK_W2.assessmentId]: 'Assignments',
    [MOCK_MIDTERM.assessmentId]: 'Midterm',
  },
  overrides: {},
};

/** What-if: W2 remarked to 29/30 (96.7%). W1 (90%) becomes the lowest and is dropped instead. */
export const MOCK_COURSE_CONFIG_WITH_OVERRIDE: CourseConfig = {
  ...MOCK_COURSE_CONFIG,
  overrides: { [MOCK_W2.assessmentId]: { score: 29 } },
};

/**
 * Expected numbers for MOCK_COURSE_CONFIG under the usual rules (drop the lowest percentage
 * within a category, average the rest equally, weight categories by weightPercent, ignore
 * categories with nothing graded). Agent C owns the actual rules; adjust there, not here.
 */
export const MOCK_EXPECTED = {
  /** W2 (60%) dropped, W1 (90%) kept. */
  assignmentsPercent: 90,
  midtermPercent: 82,
  /** Weight of the categories that have grades: 30 + 30. */
  gradedWeightPercent: 60,
  /** (90 * 30 + 82 * 30) / 60 */
  currentPercent: 86,
  droppedAssessmentIds: [MOCK_W2.assessmentId],
  /** With MOCK_COURSE_CONFIG_WITH_OVERRIDE: W1 dropped, assignments 29/30. */
  withOverride: {
    assignmentsPercent: (29 / 30) * 100,
    currentPercent: (((29 / 30) * 100) * 30 + 82 * 30) / 60,
    droppedAssessmentIds: [MOCK_W1.assessmentId],
  },
} as const;

/** A full storage snapshot as written by the MVP (schema 1: no schemaVersion, no v1 keys). */
export const MOCK_MVP_STORAGE: StorageSchema = {
  lastVisitAt: '2026-12-20T15:00:00.000Z',
  lastSyncedAt: '2026-12-20T15:00:01.000Z',
  assessments: {
    'a1b2c3d4-0000-4000-8000-000000000001': {
      id: 'a1b2c3d4-0000-4000-8000-000000000001',
      slug: 'w1-bd793',
      courseSlug: MOCK_COURSE,
      courseName: MOCK_COURSE_NAME,
      title: 'W1',
      kind: 'ExamMaster::AtHome',
      due: '2026-09-16T20:05:59.000Z',
      submittedAt: '2026-09-16T03:10:00.000Z',
      gradedAt: '2026-09-23T01:12:40.000Z',
      url: `${ORIGIN}/student/assessments/w1-bd793`,
      firstSeenAt: '2026-09-10T12:00:00.000Z',
      lastSeenAt: '2026-12-20T15:00:01.000Z',
    },
  },
  courses: { [MOCK_COURSE]: { slug: MOCK_COURSE, name: MOCK_COURSE_NAME } },
  receipts: {
    'a1b2c3d4-0000-4000-8000-000000000001': {
      assignmentId: 'a1b2c3d4-0000-4000-8000-000000000001',
      title: 'W1',
      courseName: MOCK_COURSE_NAME,
      url: `${ORIGIN}/student/assessments/w1-bd793`,
      submittedAt: '2026-09-16T03:10:00.000Z',
      processedAt: '2026-09-16T03:10:40.000Z',
      status: 'processed',
      files: [{ question: 'Q1(a)', name: 'w1.pdf', md5: null, pages: 5, uploadedAt: '2026-09-16T03:05:00.000Z' }],
      failures: [],
      savedAt: '2026-09-16T03:11:00.000Z',
    },
  },
  settings: { remindersEnabled: false, reminderOffsetsMinutes: [60], guardEnabled: true } as StorageSchema['settings'],
  parseHealth: { ok: true, at: '2026-12-20T15:00:01.000Z' },
};
