// Grade math for the Grade Tracker. Pure functions, no storage, no DOM. Owner: Agent C.
//
// Rules:
// - Only graded work counts. A category with no graded (non-excluded) assessment is left out and
//   the weights of the categories that do have grades are scaled up to 100%.
// - Within a category every assessment counts equally (average of percentages).
// - "Drop lowest N" removes the N lowest percentages in a category, but always keeps at least one.
// - Overrides replace the recorded score/out-of (remark or what-if) or exclude the assessment.
// - Assessments the student added (`config.added`) count exactly like recorded ones.
// - Without a scheme (no categories), the course average is total points / total out-of.

import { autoCategory, type CategoryExample } from './categorize';
import type { AssessmentId, CourseConfig, GradeCategory, GradedAssessment, GradeOverride } from '../types';

/** One assessment after overrides are applied. */
export interface EffectiveGrade {
  assessmentId: AssessmentId;
  title: string;
  score: number;
  outOf: number;
  /** 0..100+, or null when out-of is 0 or a number is unusable. */
  percent: number | null;
  /** The recorded numbers, before any override. */
  recordedScore: number;
  recordedOutOf: number;
  /** True when an override changed the score or out-of. */
  overridden: boolean;
  excluded: boolean;
  /** True when a "drop lowest" rule removed it. Set by `summarizeCourse`. */
  dropped: boolean;
  /** Category name, or null when the assessment is not assigned to an existing category. */
  category: string | null;
  /** True when `category` is Markwise's guess, not the student's choice. Set by `summarizeCourse`. */
  categoryGuessed: boolean;
  /** Markwise's guess, whatever the student chose (null when nothing fits). Set by `summarizeCourse`. */
  suggestedCategory: string | null;
  /** True when the student chose "Not counted" for it. Set by `summarizeCourse`. */
  categoryNotCounted: boolean;
  /** True when the student typed it in; `url` is then '' and `returnedAt` is when they added it. */
  added: boolean;
  /** True for an added one when Crowdmark has returned an assessment with the same name. */
  alsoOnCrowdmark: boolean;
  returnedAt: string;
  url: string;
}

export interface CategorySummary extends GradeCategory {
  /** Every assessment assigned here, lowest percentage first is NOT guaranteed: kept in return order. */
  items: EffectiveGrade[];
  /** Average of the counted (not dropped, not excluded) percentages, or null when nothing is graded. */
  percent: number | null;
  /** How many assessments count towards `percent`. */
  counted: number;
}

export interface CourseSummary {
  course: string;
  /** True when the course has a grading scheme with at least one category of positive weight. */
  weighted: boolean;
  categories: CategorySummary[];
  /** Assessments not in any category (they count only when the course is not weighted). */
  unassigned: EffectiveGrade[];
  /** The running average, 0..100+, or null when nothing counts yet. */
  currentPercent: number | null;
  /** Sum of the weights of categories that have grades. */
  gradedWeightPercent: number;
  /** Sum of all category weights. */
  totalWeightPercent: number;
  /** Categories with a positive weight that have no grades yet. */
  missingCategories: string[];
  /** Every assessment of the course, newest first. */
  all: EffectiveGrade[];
}

const isNum = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);

export function percentOf(score: number, outOf: number): number | null {
  if (!isNum(score) || !isNum(outOf) || outOf <= 0) return null;
  return (score / outOf) * 100;
}

/** Applies an override to a recorded grade. Unusable override numbers are ignored. */
export function applyOverride(
  g: GradedAssessment,
  override: GradeOverride | undefined,
  category: string | null = null,
): EffectiveGrade {
  const scoreOverride = override && isNum(override.score) && override.score >= 0 ? override.score : undefined;
  const outOfOverride = override && isNum(override.outOf) && override.outOf > 0 ? override.outOf : undefined;
  const score = scoreOverride ?? g.score;
  const outOf = outOfOverride ?? g.outOf;
  return {
    assessmentId: g.assessmentId,
    title: g.title,
    score,
    outOf,
    percent: percentOf(score, outOf),
    recordedScore: g.score,
    recordedOutOf: g.outOf,
    overridden:
      (scoreOverride !== undefined && scoreOverride !== g.score) ||
      (outOfOverride !== undefined && outOfOverride !== g.outOf),
    excluded: override?.excluded === true,
    dropped: false,
    category,
    categoryGuessed: false,
    suggestedCategory: null,
    categoryNotCounted: false,
    added: false,
    alsoOnCrowdmark: false,
    returnedAt: g.returnedAt,
    url: g.url,
  };
}

/**
 * Marks the `n` lowest percentages as dropped (ties: the earlier-returned one is dropped first,
 * then by id, so the result is stable). Always keeps at least one. Returns the ids dropped.
 */
export function dropLowest(items: EffectiveGrade[], n: number): Set<AssessmentId> {
  const eligible = items.filter((i) => !i.excluded && i.percent !== null);
  const count = Math.min(Math.max(0, Math.floor(isNum(n) ? n : 0)), eligible.length - 1);
  if (count <= 0) return new Set();
  const sorted = [...eligible].sort(
    (a, b) =>
      a.percent! - b.percent! ||
      a.returnedAt.localeCompare(b.returnedAt) ||
      a.assessmentId.localeCompare(b.assessmentId),
  );
  return new Set(sorted.slice(0, count).map((i) => i.assessmentId));
}

function mean(values: number[]): number | null {
  return values.length === 0 ? null : values.reduce((s, v) => s + v, 0) / values.length;
}

const sameTitle = (t: string) => t.trim().toLowerCase();

/**
 * Summarizes one course: its recorded `grades` plus the assessments the student added in `config`.
 * `grades` may contain other courses' grades; they are ignored.
 */
export function summarizeCourse(
  course: string,
  grades: GradedAssessment[],
  config: CourseConfig | undefined,
): CourseSummary {
  const categories = (config?.categories ?? []).filter((c) => c.name.trim() !== '');
  const names = new Set(categories.map((c) => c.name));
  const recorded = grades.filter((g) => g.course === course);
  const recordedTitles = new Set(recorded.map((g) => sameTitle(g.title)));
  const added = (config?.added ?? []).map(
    (a): GradedAssessment => ({
      assessmentId: a.id,
      course,
      title: a.title,
      score: a.score,
      outOf: a.outOf,
      returnedAt: a.addedAt,
      url: '',
      questions: [],
    }),
  );
  const addedIds = new Set(added.map((a) => a.assessmentId));
  const mine = [...recorded, ...added]
    .sort((a, b) => b.returnedAt.localeCompare(a.returnedAt) || a.title.localeCompare(b.title));

  // The student's choices: a category name, or '' for "not counted". Anything else is guessed.
  const chosen = (g: GradedAssessment) => {
    const cat = config?.assessmentCategory[g.assessmentId];
    return cat === '' || (cat !== undefined && names.has(cat)) ? cat : undefined;
  };
  const examples: (CategoryExample & { id: AssessmentId })[] = mine.flatMap((g) => {
    const cat = chosen(g);
    return cat ? [{ id: g.assessmentId, title: g.title, category: cat }] : [];
  });
  const all = mine.map((g) => {
    const cat = chosen(g);
    const suggested = autoCategory(g.title, categories, examples.filter((x) => x.id !== g.assessmentId));
    const e = applyOverride(g, config?.overrides[g.assessmentId], cat === undefined ? suggested : cat || null);
    e.categoryGuessed = cat === undefined && suggested !== null;
    e.suggestedCategory = suggested;
    e.categoryNotCounted = cat === '';
    e.added = addedIds.has(g.assessmentId);
    e.alsoOnCrowdmark = e.added && recordedTitles.has(sameTitle(g.title));
    return e;
  });

  const catSummaries: CategorySummary[] = categories.map((c) => {
    const items = all.filter((e) => e.category === c.name);
    const dropped = dropLowest(items, c.dropLowest);
    for (const e of items) e.dropped = dropped.has(e.assessmentId);
    const counted = items.filter((e) => !e.excluded && !e.dropped && e.percent !== null);
    return { ...c, items, percent: mean(counted.map((e) => e.percent!)), counted: counted.length };
  });

  const weightOf = (c: GradeCategory) => (isNum(c.weightPercent) && c.weightPercent > 0 ? c.weightPercent : 0);
  const totalWeightPercent = categories.reduce((s, c) => s + weightOf(c), 0);
  const weighted = totalWeightPercent > 0;
  const unassigned = all.filter((e) => e.category === null);

  let currentPercent: number | null = null;
  let gradedWeightPercent = 0;
  if (weighted) {
    let sum = 0;
    for (const c of catSummaries) {
      if (c.percent === null || weightOf(c) === 0) continue;
      sum += c.percent * weightOf(c);
      gradedWeightPercent += weightOf(c);
    }
    currentPercent = gradedWeightPercent > 0 ? sum / gradedWeightPercent : null;
  } else {
    const counted = all.filter((e) => !e.excluded && e.percent !== null);
    const outOf = counted.reduce((s, e) => s + e.outOf, 0);
    currentPercent = outOf > 0 ? (counted.reduce((s, e) => s + e.score, 0) / outOf) * 100 : null;
  }

  return {
    course,
    weighted,
    categories: catSummaries,
    unassigned,
    currentPercent,
    gradedWeightPercent,
    totalWeightPercent,
    missingCategories: catSummaries.filter((c) => c.percent === null && weightOf(c) > 0).map((c) => c.name),
    all,
  };
}

export type NeededResult =
  /** `needed` is between 0 and 100 inclusive. */
  | { kind: 'reachable'; needed: number; atZero: number; atFull: number }
  /** Even 0% on the category reaches the target. */
  | { kind: 'secured'; needed: number; atZero: number; atFull: number }
  /** Even 100% on the category falls short; `atFull` is the best possible final grade. */
  | { kind: 'unreachable'; needed: number; atZero: number; atFull: number }
  | { kind: 'invalid'; reason: 'no-scheme' | 'unknown-category' | 'zero-weight' | 'has-grades' | 'bad-target' };

/**
 * "What do I need on the final?": the average needed on `categoryName` (a category with no grades
 * yet) to finish at `targetPercent`. The final grade is the weighted average of the categories that
 * have grades plus this one. Other categories without grades are left out, exactly as in the
 * running average (so their weight is spread over the rest).
 */
export function neededOnCategory(summary: CourseSummary, categoryName: string, targetPercent: number): NeededResult {
  if (!summary.weighted) return { kind: 'invalid', reason: 'no-scheme' };
  if (!isNum(targetPercent) || targetPercent < 0) return { kind: 'invalid', reason: 'bad-target' };
  const cat = summary.categories.find((c) => c.name === categoryName);
  if (!cat) return { kind: 'invalid', reason: 'unknown-category' };
  if (!isNum(cat.weightPercent) || cat.weightPercent <= 0) return { kind: 'invalid', reason: 'zero-weight' };
  if (cat.percent !== null) return { kind: 'invalid', reason: 'has-grades' };

  const w = cat.weightPercent;
  const gw = summary.gradedWeightPercent;
  const earned = summary.currentPercent === null ? 0 : summary.currentPercent * gw;
  const projected = (p: number) => (earned + p * w) / (gw + w);
  const needed = (targetPercent * (gw + w) - earned) / w;
  const base = { needed, atZero: projected(0), atFull: projected(100) };
  // Small tolerance so "exactly 100%" is reachable despite float error.
  if (needed > 100 + 1e-9) return { kind: 'unreachable', ...base };
  if (needed <= 0) return { kind: 'secured', ...base };
  return { kind: 'reachable', ...base };
}

/** "86.0%", or "–" for null. One decimal place. */
export function formatPercent(p: number | null): string {
  return p === null || !isNum(p) ? '–' : `${p.toFixed(1)}%`;
}

/** Points without float noise: 27, 27.5, 27.33. */
export function formatPoints(n: number): string {
  return isNum(n) ? String(Math.round(n * 100) / 100) : '–';
}
