// Study Tools: search the grader's comments on the student's own graded work. Owner: Agent E.

import type { AssessmentId, GradedAssessment } from '../types';
import { gradedForCourse } from './mistakes';

/** A piece of text; `match` pieces are the parts that matched the query. */
export interface Segment {
  text: string;
  match: boolean;
}

export interface CommentHit {
  assessment: GradedAssessment;
  label: string;
  score: number | null;
  outOf: number;
  comment: string;
  segments: Segment[];
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Query with whitespace trimmed and collapsed; '' means "no search". */
export function normalizeQuery(query: string): string {
  return query.trim().replace(/\s+/g, ' ');
}

/** Regex matching the query case-insensitively, with any run of whitespace matching any other. */
function queryRegExp(query: string): RegExp | null {
  const q = normalizeQuery(query);
  if (!q) return null;
  const pattern = q.split(' ').map(escapeRegExp).join('\\s+');
  return new RegExp(pattern, 'giu');
}

/**
 * Splits text into matching and non-matching pieces (case-insensitive). Joining every piece's
 * text gives back the original text exactly. An empty query gives one non-matching piece.
 */
export function highlight(text: string, query: string): Segment[] {
  const re = queryRegExp(query);
  if (!re) return text ? [{ text, match: false }] : [];
  const out: Segment[] = [];
  let last = 0;
  for (const m of text.matchAll(re)) {
    const start = m.index ?? 0;
    if (m[0].length === 0) continue;
    if (start > last) out.push({ text: text.slice(last, start), match: false });
    out.push({ text: m[0], match: true });
    last = start + m[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last), match: false });
  return out;
}

/** Every grader comment in the course (or all courses) containing the query, oldest first. */
export function searchComments(
  grades: Record<AssessmentId, GradedAssessment> | undefined,
  query: string,
  course?: string,
): CommentHit[] {
  if (!normalizeQuery(query)) return [];
  const hits: CommentHit[] = [];
  for (const assessment of gradedForCourse(grades, course)) {
    for (const q of assessment.questions) {
      for (const comment of q.comments) {
        const segments = highlight(comment, query);
        if (!segments.some((s) => s.match)) continue;
        hits.push({ assessment, label: q.label, score: q.score, outOf: q.outOf, comment, segments });
      }
    }
  }
  return hits;
}
