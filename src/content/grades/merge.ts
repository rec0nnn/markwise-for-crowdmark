// Upserting a freshly parsed grade into what is already stored. Pure; no storage access.
//
// Rules:
//  - A record is never deleted. Assessments missing from a page (e.g. hidden by the instructor
//    later) keep their record: this module only ever adds or updates one entry.
//  - The newest parse wins for scores (a remark changes them), title and course.
//  - What the DOM can't show is kept from earlier, better data: the release time and, on
//    proctored pages, each question's maximum (DOM gives 0 = unknown). Comments are kept if the
//    page now shows none (e.g. after "Hide feedback"), and DOM parses keep questions they no
//    longer see. A JSON parse is complete, so its question list replaces the old one.

import type { GradedAssessment, QuestionResult } from '../../shared/types';
import type { GradeSource } from '../crowdmark/graded';

/** The record to store, or `prev` itself (same object) when nothing changed. */
export function mergeGrade(
  prev: GradedAssessment | undefined,
  next: GradedAssessment,
  source: GradeSource,
  now: string,
): GradedAssessment {
  if (!prev) return { ...next, recordedAt: now };

  const prevByLabel = new Map(prev.questions.map((q) => [q.label, q]));
  const questions: QuestionResult[] = next.questions.map((q) => {
    const old = prevByLabel.get(q.label);
    if (!old) return q;
    return {
      ...q,
      outOf: source === 'dom' && q.outOf === 0 ? old.outOf : q.outOf,
      comments: q.comments.length ? q.comments : old.comments,
      pageRefs: q.pageRefs.length ? q.pageRefs : old.pageRefs,
    };
  });
  if (source === 'dom') {
    const seen = new Set(next.questions.map((q) => q.label));
    for (const q of prev.questions) if (!seen.has(q.label)) questions.push(q);
  }

  const merged: GradedAssessment = {
    ...prev,
    ...next,
    title: next.title || prev.title,
    course: next.course || prev.course,
    returnedAt: source === 'json' ? next.returnedAt : prev.returnedAt,
    questions,
    recordedAt: now,
  };
  return sameGrade(prev, merged) ? prev : merged;
}

/** Equal apart from `recordedAt`. */
export function sameGrade(a: GradedAssessment, b: GradedAssessment): boolean {
  const { recordedAt: _a, ...restA } = a;
  const { recordedAt: _b, ...restB } = b;
  return stableJson(restA) === stableJson(restB);
}

function stableJson(v: unknown): string {
  return JSON.stringify(v, (_k, val: unknown) =>
    val && typeof val === 'object' && !Array.isArray(val)
      ? Object.fromEntries(Object.entries(val as Record<string, unknown>).sort(([x], [y]) => (x < y ? -1 : 1)))
      : val,
  );
}
