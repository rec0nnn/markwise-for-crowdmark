// Editing a course's grading scheme (CourseConfig). Pure: every function returns a new object.
// Owner: Agent C. Storage key `courseConfigs` is written only by the Grade Tracker.

import { autoCategory } from './categorize';
import type { AddedAssessment, AssessmentId, CourseConfig, GradeCategory, GradeOverride } from '../types';

export function emptyConfig(course: string): CourseConfig {
  return { course, categories: [], assessmentCategory: {}, overrides: {} };
}

/** Accepts anything from storage and returns a well-formed config (never throws). */
export function normalizeConfig(course: string, raw: unknown): CourseConfig {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<CourseConfig>;
  const categories = Array.isArray(r.categories)
    ? r.categories
        .filter((c): c is GradeCategory => !!c && typeof c === 'object' && typeof c.name === 'string')
        .map((c) => ({
          name: c.name,
          weightPercent: Number.isFinite(c.weightPercent) ? c.weightPercent : 0,
          dropLowest: Number.isFinite(c.dropLowest) ? Math.max(0, Math.floor(c.dropLowest)) : 0,
        }))
    : [];
  const obj = <T,>(v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, T>) : {});
  const added = Array.isArray(r.added)
    ? r.added.filter(
        (a): a is AddedAssessment =>
          !!a &&
          typeof a.id === 'string' &&
          typeof a.title === 'string' &&
          typeof a.addedAt === 'string' &&
          validateAdded(a).length === 0,
      )
    : [];
  return {
    course,
    categories,
    assessmentCategory: { ...obj<string>(r.assessmentCategory) },
    overrides: { ...obj<GradeOverride>(r.overrides) },
    ...(added.length > 0 ? { added } : {}),
  };
}

export interface CategoryProblem {
  index: number | null;
  message: string;
}

/** Problems that block saving. A total other than 100% is a warning, not a problem. */
export function validateCategories(categories: GradeCategory[]): CategoryProblem[] {
  const out: CategoryProblem[] = [];
  const seen = new Set<string>();
  categories.forEach((c, index) => {
    const name = c.name.trim();
    if (!name) out.push({ index, message: 'Give every category a name.' });
    else if (seen.has(name.toLowerCase())) out.push({ index, message: `"${name}" is listed twice.` });
    seen.add(name.toLowerCase());
    if (!Number.isFinite(c.weightPercent) || c.weightPercent < 0 || c.weightPercent > 100)
      out.push({ index, message: 'Weights must be between 0 and 100.' });
    if (!Number.isInteger(c.dropLowest) || c.dropLowest < 0)
      out.push({ index, message: '"Drop lowest" must be a whole number, 0 or more.' });
  });
  return out;
}

export function totalWeight(categories: GradeCategory[]): number {
  return categories.reduce((s, c) => s + (Number.isFinite(c.weightPercent) ? c.weightPercent : 0), 0);
}

/**
 * Replaces the categories. `renames` maps an old category name to its new name so assignments
 * follow a rename. Assignments to categories that no longer exist are removed.
 */
export function setCategories(
  config: CourseConfig,
  categories: GradeCategory[],
  renames: Record<string, string> = {},
): CourseConfig {
  const clean = categories.map((c) => ({ ...c, name: c.name.trim() }));
  const names = new Set(clean.map((c) => c.name));
  const assessmentCategory: Record<AssessmentId, string> = {};
  for (const [id, cat] of Object.entries(config.assessmentCategory)) {
    const next = renames[cat] ?? cat;
    if (next === '' || names.has(next)) assessmentCategory[id] = next;
  }
  return { ...config, categories: clean, assessmentCategory };
}

/**
 * Puts an assessment in a category. `''` means "not counted" (the student's choice), and null hands
 * it back to the automatic guess.
 */
export function assignCategory(config: CourseConfig, id: AssessmentId, category: string | null): CourseConfig {
  const assessmentCategory = { ...config.assessmentCategory };
  if (category === null) delete assessmentCategory[id];
  else assessmentCategory[id] = category;
  return { ...config, assessmentCategory };
}

/** `assignCategory` for many assessments at once. */
export function assignCategories(config: CourseConfig, ids: AssessmentId[], category: string | null): CourseConfig {
  return ids.reduce((c, id) => assignCategory(c, id, category), config);
}

/** Sets (or with an empty override, clears) the student's override for one assessment. */
export function setOverride(config: CourseConfig, id: AssessmentId, override: GradeOverride | null): CourseConfig {
  const overrides = { ...config.overrides };
  const o: GradeOverride = {};
  if (override?.score !== undefined && Number.isFinite(override.score)) o.score = override.score;
  if (override?.outOf !== undefined && Number.isFinite(override.outOf)) o.outOf = override.outOf;
  if (override?.excluded) o.excluded = true;
  if (Object.keys(o).length === 0) delete overrides[id];
  else overrides[id] = o;
  return { ...config, overrides };
}

/** What the student types for an assessment they add. */
export type AddedFields = Pick<AddedAssessment, 'title' | 'score' | 'outOf'>;

/** Problems that block saving an added assessment. Marks above "out of" are allowed (bonus). */
export function validateAdded(a: AddedFields): string[] {
  const out: string[] = [];
  if (!a.title.trim()) out.push('Give it a name.');
  if (!Number.isFinite(a.score) || a.score < 0) out.push('Enter a mark of 0 or more.');
  if (!Number.isFinite(a.outOf) || a.outOf <= 0) out.push('Enter an "out of" above 0.');
  return out;
}

/** Adds an assessment the student typed in. `category` null leaves it to automatic sorting. */
export function addAssessment(config: CourseConfig, a: AddedAssessment, category: string | null): CourseConfig {
  const added = [...(config.added ?? []), { ...a, title: a.title.trim() }];
  return assignCategory({ ...config, added }, a.id, category);
}

export function updateAdded(config: CourseConfig, id: AssessmentId, fields: AddedFields): CourseConfig {
  const { title, score, outOf } = fields;
  return {
    ...config,
    added: (config.added ?? []).map((a) => (a.id === id ? { ...a, title: title.trim(), score, outOf } : a)),
  };
}

/** Removes an added assessment along with its category and "leave out". */
export function removeAdded(config: CourseConfig, id: AssessmentId): CourseConfig {
  const rest = { ...config, added: (config.added ?? []).filter((a) => a.id !== id) };
  return setOverride(assignCategory(rest, id, null), id, null);
}

/** Guesses a category for an assessment title. Kept for callers; see `autoCategory`. */
export function suggestCategory(title: string, categories: GradeCategory[]): string | null {
  return autoCategory(title, categories);
}
