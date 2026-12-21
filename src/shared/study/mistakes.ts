// Study Tools: the questions where the student lost marks, grouped by assessment.
// Pure functions over the `grades` storage key (src/shared/types.ts). Owner: Agent E.

import type { AssessmentId, CourseInfo, GradedAssessment } from '../types';

/** One question where marks were lost (or that has no mark at all). */
export interface Mistake {
  assessmentId: AssessmentId;
  label: string;
  /** Points earned; null when the question has no mark (not marked or not attempted). */
  score: number | null;
  outOf: number;
  /** Points lost: outOf - score, or outOf when there is no mark. */
  lost: number;
  comments: string[];
  pageRefs: number[];
}

export interface MistakeGroup {
  assessment: GradedAssessment;
  mistakes: Mistake[];
}

export interface CourseOption {
  slug: string;
  name: string;
}

/** Points as Crowdmark shows them: whole numbers plain, others with up to two decimals. */
export function formatPoints(n: number): string {
  return Number.isInteger(n) ? String(n) : String(Math.round(n * 100) / 100);
}

/** "3/5", or "–/5" when the question has no mark. */
export function formatScore(score: number | null, outOf: number): string {
  // outOf 0 = maximum unknown (a proctored page read without its result JSON).
  if (!(outOf > 0)) return score === null ? '–' : `${formatPoints(score)} pts`;
  return `${score === null ? '–' : formatPoints(score)}/${formatPoints(outOf)}`;
}

/** Graded assessments of one course (or all courses), oldest returned first. */
export function gradedForCourse(
  grades: Record<AssessmentId, GradedAssessment> | undefined,
  course?: string,
): GradedAssessment[] {
  return Object.values(grades ?? {})
    .filter((g) => !course || g.course === course)
    .sort((a, b) => a.returnedAt.localeCompare(b.returnedAt) || a.title.localeCompare(b.title));
}

/** Questions where marks were lost: score below outOf, or no mark at all. */
export function mistakesIn(g: GradedAssessment): Mistake[] {
  const out: Mistake[] = [];
  for (const q of g.questions) {
    if (!(q.outOf > 0)) continue;
    const lost = q.score === null ? q.outOf : q.outOf - q.score;
    if (!(lost > 1e-9)) continue;
    out.push({
      assessmentId: g.assessmentId,
      label: q.label,
      score: q.score,
      outOf: q.outOf,
      lost,
      comments: q.comments,
      pageRefs: q.pageRefs,
    });
  }
  return out;
}

/** Lost-mark questions grouped by assessment (oldest first). Assessments with none are left out. */
export function lostMarksByAssessment(
  grades: Record<AssessmentId, GradedAssessment> | undefined,
  course?: string,
): MistakeGroup[] {
  return gradedForCourse(grades, course)
    .map((assessment) => ({ assessment, mistakes: mistakesIn(assessment) }))
    .filter((group) => group.mistakes.length > 0);
}

/** Courses that have at least one graded assessment, with display names where known, A–Z. */
export function coursesWithGrades(
  grades: Record<AssessmentId, GradedAssessment> | undefined,
  courses: Record<string, CourseInfo> | undefined,
): CourseOption[] {
  const slugs = new Set(Object.values(grades ?? {}).map((g) => g.course));
  return [...slugs]
    .map((slug) => ({ slug, name: courseName(slug, courses) }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function courseName(slug: string, courses: Record<string, CourseInfo> | undefined): string {
  return courses?.[slug]?.name || slug;
}

/** "page 3" / "pages 3, 4" / "" */
export function formatPages(pageRefs: number[]): string {
  if (pageRefs.length === 0) return '';
  return `${pageRefs.length === 1 ? 'page' : 'pages'} ${pageRefs.join(', ')}`;
}
