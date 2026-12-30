// Sample data for the design preview (not shipped). Made-up courses and marks.
import type { StorageSchema } from '../../src/shared/storage';
import type { GradedAssessment } from '../../src/shared/types';

const ORIGIN = 'https://app.crowdmark.com';
const now = Date.now();
const iso = (hours: number) => new Date(now + hours * 3600_000).toISOString();

const courses = {
  'math-135-fall-2026': { slug: 'math-135-fall-2026', name: 'MATH 135 - Fall 2026' },
  'cs-135-fall-2026': { slug: 'cs-135-fall-2026', name: 'CS 135 - Fall 2026' },
  'phys-121-fall-2026': { slug: 'phys-121-fall-2026', name: 'PHYS 121 - Fall 2026' },
};

const deadline = (id: string, course: keyof typeof courses, title: string, dueH: number, submittedH: number | null = null) => ({
  id,
  slug: id,
  courseSlug: course,
  courseName: courses[course].name,
  title,
  kind: 'ExamMaster::AtHome',
  due: iso(dueH),
  submittedAt: submittedH === null ? null : iso(submittedH),
  gradedAt: null,
  url: `${ORIGIN}/student/assessments/${id}`,
  firstSeenAt: iso(-200),
  lastSeenAt: iso(-1),
});

const q = (label: string, score: number | null, outOf: number, comments: string[] = [], pageRefs: number[] = []) => ({ label, score, outOf, comments, pageRefs });
const graded = (id: string, course: keyof typeof courses, title: string, daysAgo: number, questions: ReturnType<typeof q>[]): GradedAssessment => ({
  assessmentId: id,
  course,
  title,
  score: questions.reduce((n, x) => n + (x.score ?? 0), 0),
  outOf: questions.reduce((n, x) => n + x.outOf, 0),
  returnedAt: iso(-24 * daysAgo),
  url: `${ORIGIN}/student/assessments/${id}`,
  questions,
});

const grades: Record<string, GradedAssessment> = Object.fromEntries(
  [
    graded('m135-w1', 'math-135-fall-2026', 'W1', 80, [q('Q1', 5, 5), q('Q2', 9, 10, ['State the base case explicitly.'], [2]), q('Q3', 10, 10)]),
    graded('m135-w2', 'math-135-fall-2026', 'W2', 66, [
      q('Q1', 4, 10, ['The inductive step assumes P(k+1); you need to prove it from P(k).', 'Careful with the quantifier order.'], [1, 2]),
      q('Q2', 6, 10, ['Correct idea, but the gcd argument skips a case.'], [3]),
      q('Q3', 8, 10, [], [4]),
    ]),
    graded('m135-w3', 'math-135-fall-2026', 'W3', 52, [q('Q1', 10, 10), q('Q2', 9.5, 10, ['Minor: define n first.'], [2]), q('Q3', 10, 10)]),
    graded('m135-mid', 'math-135-fall-2026', 'Midterm', 40, [
      q('SA1', 2, 2), q('SA2', 1, 2, ['Sign error in the last line.'], [1]), q('LA1', 6, 8, ['Converse proved, not the statement.'], [2, 3]),
      q('LA2', 7, 8, [], [4]), q('LA3', 5, 10, ['Bezout coefficients are wrong; check the back-substitution.'], [5, 6]),
    ]),
    graded('cs135-q1', 'cs-135-fall-2026', 'Quiz 1', 70, [q('Q1', 4, 4), q('Q2', 3, 4, ['Missing contract.'], [1]), q('Q3', 4, 4)]),
    graded('cs135-mid', 'cs-135-fall-2026', 'Midterm', 35, [
      q('Q1', 8, 10, ['Tail recursion not used where asked.'], [2]), q('Q2', 10, 10), q('Q3', 6, 10, ['Accumulator never updated in the else branch.'], [4, 5]),
      q('MC p1', 14, 15, [], [11]),
    ]),
    graded('phys-l1', 'phys-121-fall-2026', 'Lab 1', 60, [q('Data', 9, 10), q('Analysis', 7, 10, ['Uncertainty propagation missing.'], [2])]),
    graded('phys-l2', 'phys-121-fall-2026', 'Lab 2', 45, [q('Data', 10, 10), q('Analysis', 9, 10)]),
  ].map((g) => [g.assessmentId, g]),
);

export const PREVIEW_STORAGE: StorageSchema = {
  schemaVersion: 2,
  lastSyncedAt: iso(-0.3),
  courses,
  assessments: Object.fromEntries(
    [
      deadline('m135-w9', 'math-135-fall-2026', 'W9', -5),
      deadline('cs135-a7', 'cs-135-fall-2026', 'Assignment 7', 3),
      deadline('phys-l5', 'phys-121-fall-2026', 'Lab 5 report', 20),
      deadline('m135-w10', 'math-135-fall-2026', 'W10', 70),
      deadline('cs135-a8', 'cs-135-fall-2026', 'Assignment 8', 140),
      deadline('phys-ps6', 'phys-121-fall-2026', 'Problem Set 6', 50, -2),
    ].map((d) => [d.id, d]),
  ),
  receipts: {
    'phys-ps6': {
      assignmentId: 'phys-ps6', title: 'Problem Set 6', courseName: courses['phys-121-fall-2026'].name, url: `${ORIGIN}/student/assessments/phys-ps6`,
      submittedAt: iso(-2), processedAt: iso(-1.98), status: 'processed',
      files: [
        { question: 'Q1', name: 'ps6-q1.pdf', md5: '9f2c1e0b7a4d', pages: 2, uploadedAt: iso(-2.1) },
        { question: 'Q2', name: 'ps6-q2.pdf', md5: '41aa03cd88e1', pages: 3, uploadedAt: iso(-2.1) },
      ],
      failures: [], savedAt: iso(-1.9),
    },
    'm135-w8': {
      assignmentId: 'm135-w8', title: 'W8', courseName: courses['math-135-fall-2026'].name, url: `${ORIGIN}/student/assessments/m135-w8`,
      submittedAt: iso(-170), processedAt: null, status: 'failed',
      files: [{ question: 'Q2', name: 'IMG_2231.HEIC', md5: null, pages: 1, uploadedAt: iso(-170) }],
      failures: [{ at: iso(-170), note: 'Q2: upload failed' }], savedAt: iso(-169),
    },
  },
  grades,
  courseConfigs: {
    'math-135-fall-2026': {
      course: 'math-135-fall-2026',
      categories: [
        { name: 'Assignments', weightPercent: 20, dropLowest: 1 },
        { name: 'Midterm', weightPercent: 30, dropLowest: 0 },
        { name: 'Final', weightPercent: 50, dropLowest: 0 },
      ],
      assessmentCategory: { 'added:quiz': 'Assignments', 'added:mid': 'Midterm' },
      overrides: {},
      added: [
        { id: 'added:quiz', title: 'Paper quiz', score: 8, outOf: 10, addedAt: iso(-24 * 20) },
        { id: 'added:mid', title: 'Midterm', score: 21, outOf: 30, addedAt: iso(-24 * 42) },
      ],
    },
  },
  parseHealth: { ok: true, at: iso(-0.3) },
} as StorageSchema;
