// Study Tools: a regrade-request email draft as a mailto: link. Owner: Agent E.
//
// The link only opens a draft in the student's own mail app. Markwise never sends anything, and
// the recipient is left empty: the student picks the right TA or instructor (Crowdmark doesn't
// show grader emails on the student's pages).

import type { GradedAssessment } from '../types';
import { formatPages, formatScore } from './mistakes';

export interface RegradeInput {
  /** Course display name (falls back to the slug). */
  courseName: string;
  assessment: Pick<GradedAssessment, 'title' | 'url'>;
  question: { label: string; score: number | null; outOf: number; comments: string[]; pageRefs?: number[] };
}

/** Long comments are cut so the whole link stays well under common mailto length limits. */
const MAX_COMMENT_CHARS = 400;
const MAX_COMMENTS_CHARS = 1200;

function clip(s: string, max: number): string {
  const t = s.trim();
  return t.length <= max ? t : `${t.slice(0, max - 1).trimEnd()}…`;
}

export function regradeSubject({ courseName, assessment, question }: RegradeInput): string {
  return `Regrade request: ${courseName}, ${assessment.title}, ${question.label}`;
}

/** Plain-text email body. Lines are separated with CRLF, as RFC 6068 asks for in mailto bodies. */
export function regradeBody({ courseName, assessment, question }: RegradeInput): string {
  const lines = [
    'Hello,',
    '',
    `I would like to request a regrade of ${question.label} on ${assessment.title} in ${courseName}.`,
    '',
    `Course: ${courseName}`,
    `Assessment: ${assessment.title}`,
    `Question: ${question.label}${question.pageRefs?.length ? ` (${formatPages(question.pageRefs)})` : ''}`,
    `Score: ${formatScore(question.score, question.outOf)}`,
  ];
  if (assessment.url) lines.push(`Graded page: ${assessment.url}`);
  lines.push('');

  const comments: string[] = [];
  let used = 0;
  for (const c of question.comments) {
    const text = clip(c, MAX_COMMENT_CHARS);
    if (!text) continue;
    if (used + text.length > MAX_COMMENTS_CHARS) {
      comments.push('(more comments on the graded page)');
      break;
    }
    comments.push(`- ${text}`);
    used += text.length;
  }
  lines.push("Grader's comment:");
  lines.push(...(comments.length ? comments : ['(none)']));
  lines.push('', 'Reason:', '', '', 'Thank you,', '');
  return lines.join('\r\n');
}

/**
 * mailto: link that opens a draft (no recipient). Uses encodeURIComponent, not URLSearchParams:
 * mail apps read "+" literally, so spaces must be %20.
 */
export function regradeMailto(input: RegradeInput): string {
  return `mailto:?subject=${encodeURIComponent(regradeSubject(input))}&body=${encodeURIComponent(regradeBody(input))}`;
}
