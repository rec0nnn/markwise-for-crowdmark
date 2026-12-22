// Popup Study tab. Owner: Agent E (Study Tools). See AGENTS.md.
// Contract: export `StudyTab`, a component with no props, rendered by the tab router in
// src/popup/App.tsx inside <section class="body">.
//
// Read-only: pick a course and one of its assessments (or all of them) to see the questions where
// marks were lost, with the grader's comments, a link to the mistake notebook, and "Ask AI" links that open the graded page with Ask AI ready for that question
// (src/content/ask-ai/).

import { useMemo, useState } from 'preact/hooks';
import { openStudyPage } from '../../shared/pages';
import { setItem } from '../../shared/storage';
import {
  courseName,
  coursesWithGrades,
  formatPoints,
  formatScore,
  gradedForCourse,
  mistakesIn,
} from '../../shared/study/mistakes';
import { useStudyData } from '../../shared/study/useStudyData';
import type { GradedAssessment } from '../../shared/types';
import './study.css';

/** "W2 · 18/30 · 2 wrong" for the assessment menu. */
export function assessmentOptionText(g: GradedAssessment): string {
  const wrong = mistakesIn(g).length;
  return `${g.title} · ${formatScore(g.score, g.outOf)} · ${wrong === 0 ? 'all correct' : `${wrong} wrong`}`;
}


/** Opens the graded page with Ask AI ready for this question. */
export async function askAiAbout(assessmentId: string, url: string, label: string): Promise<void> {
  await setItem('askAiPending', { assessmentId, label, at: new Date().toISOString() });
  await chrome.tabs.create({ url });
}

export function StudyTab() {
  const data = useStudyData();
  const [picked, setPicked] = useState<string | undefined>();
  const [pickedAssessment, setPickedAssessment] = useState('');

  const courses = useMemo(() => coursesWithGrades(data?.grades, data?.courses), [data]);
  // Default: the course whose grade came back most recently.
  const course =
    picked && courses.some((c) => c.slug === picked) ? picked : gradedForCourse(data?.grades).at(-1)?.course;
  // Newest first in the menu; "" is every assessment of the course.
  const assessments = useMemo(() => gradedForCourse(data?.grades, course).reverse(), [data, course]);
  const assessmentId = assessments.some((g) => g.assessmentId === pickedAssessment) ? pickedAssessment : '';
  const shown = useMemo(
    () =>
      [...assessments]
        .reverse()
        .filter((g) => !assessmentId || g.assessmentId === assessmentId)
        .map((assessment) => ({ assessment, mistakes: mistakesIn(assessment) }))
        .filter((group) => group.mistakes.length > 0),
    [assessments, assessmentId],
  );

  if (data === undefined) return null;
  if (!course) {
    return (
      <div class="study-tab">
        <p class="empty">
          No graded work yet. Open a graded assessment on Crowdmark and Markwise will keep your marks and the
          grader's comments here.
        </p>
      </div>
    );
  }

  const name = courseName(course, data.courses);
  const one = assessments.find((g) => g.assessmentId === assessmentId);
  const noneText = one ? `No lost marks on ${one.title}. Nice work.` : `No lost marks in ${name}. Nice work.`;

  return (
    <div class="study-tab">
      <div class="study-controls">
        {courses.length > 1 ? (
          <label class="study-course">
            <span class="visually-hidden">Course</span>
            <select value={course} onChange={(e) => setPicked((e.currentTarget as HTMLSelectElement).value)}>
              {courses.map((c) => (
                <option value={c.slug} key={c.slug}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <p class="study-course-name">{name}</p>
        )}
        <label class="study-course">
          <span class="visually-hidden">Assessment</span>
          <select
            class="study-assessment"
            aria-label={`Assessment in ${name}`}
            value={assessmentId}
            onChange={(e) => setPickedAssessment((e.currentTarget as HTMLSelectElement).value)}
          >
            <option value="">All assessments ({assessments.length})</option>
            {assessments.map((g) => (
              <option value={g.assessmentId} key={g.assessmentId}>
                {assessmentOptionText(g)}
              </option>
            ))}
          </select>
        </label>
      </div>

      {shown.length === 0 ? (
        <p class="empty">{noneText}</p>
      ) : (
        shown.map(({ assessment, mistakes }) => (
          <section class="group" key={assessment.assessmentId}>
            <h2>
              <a href={assessment.url} target="_blank" rel="noreferrer">
                {assessment.title}
              </a>{' '}
              <span class="count">{formatScore(assessment.score, assessment.outOf)}</span>
            </h2>
            <ul class="study-mistakes">
              {mistakes.map((m) => (
                <li class="study-mistake" key={m.label}>
                  <div class="study-line">
                    <span class="study-label">{m.label}</span>
                    <span class="study-score">{formatScore(m.score, m.outOf)}</span>
                    <span class="study-lost">{m.score === null ? 'no mark' : `−${formatPoints(m.lost)}`}</span>
                  </div>
                  {m.comments.length > 0 && <p class="study-comment">{m.comments.join(' ')}</p>}
                  <button
                    type="button"
                    class="link study-ask"
                    onClick={() => void askAiAbout(assessment.assessmentId, assessment.url, m.label)}
                  >
                    Ask AI to explain
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))
      )}

      <p class="study-open">
        <button type="button" class="study-button" onClick={() => openStudyPage({ course })}>
          Open mistake notebook
        </button>
      </p>
    </div>
  );
}
