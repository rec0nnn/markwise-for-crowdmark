// Merging newly seen assessments into stored records. Never deletes.

import type { AssessmentRecord } from './types';

export type SeenAssessment = Omit<AssessmentRecord, 'firstSeenAt' | 'lastSeenAt'>;

export function mergeAssessments(
  existing: Record<string, AssessmentRecord>,
  seen: SeenAssessment[],
  nowIso: string,
): Record<string, AssessmentRecord> {
  const out = { ...existing };
  for (const s of seen) {
    const prev = out[s.id];
    out[s.id] = {
      ...prev,
      ...s,
      // Keep a known course name if this source didn't have one.
      courseName: s.courseName ?? prev?.courseName,
      firstSeenAt: prev?.firstSeenAt ?? nowIso,
      lastSeenAt: nowIso,
    };
  }
  return out;
}

/** Fill in course names on records once the course list is known. */
export function applyCourseNames(
  records: Record<string, AssessmentRecord>,
  names: Record<string, string>,
): Record<string, AssessmentRecord> {
  let changed = false;
  const out: Record<string, AssessmentRecord> = {};
  for (const [id, r] of Object.entries(records)) {
    const name = names[r.courseSlug];
    if (name && name !== r.courseName) {
      out[id] = { ...r, courseName: name };
      changed = true;
    } else {
      out[id] = r;
    }
  }
  return changed ? out : records;
}
