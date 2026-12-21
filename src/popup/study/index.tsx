// Popup Study tab. Owner: Agent E (Study Tools). See AGENTS.md.
// Contract: export `StudyTab`, a component with no props, rendered by the tab router in
// src/popup/App.tsx inside <section class="body">.
//
// Read-only: comment search, the questions where marks were lost, regrade-request drafts
// (mailto: links that only open a draft; nothing is sent) and a link to the mistake notebook.

import { useMemo, useState } from 'preact/hooks';
import { openStudyPage } from '../../shared/pages';
import {
  courseName,
  coursesWithGrades,
  formatPoints,
  formatScore,
  gradedForCourse,
  lostMarksByAssessment,
} from '../../shared/study/mistakes';
import { searchComments, type Segment } from '../../shared/study/search';
import { regradeMailto } from '../../shared/study/regrade';
import { useStudyData } from '../../shared/study/useStudyData';
import './study.css';

const MAX_HITS = 50;

export function Highlighted({ segments }: { segments: Segment[] }) {
  return <>{segments.map((s, i) => (s.match ? <mark key={i}>{s.text}</mark> : s.text))}</>;
}


export function StudyTab() {
  const data = useStudyData();
  const [picked, setPicked] = useState<string | undefined>();
  const [query, setQuery] = useState('');

  const courses = useMemo(() => coursesWithGrades(data?.grades, data?.courses), [data]);
  // Default: the course whose grade came back most recently.
  const course =
    picked && courses.some((c) => c.slug === picked) ? picked : gradedForCourse(data?.grades).at(-1)?.course;
  const groups = useMemo(() => lostMarksByAssessment(data?.grades, course), [data, course]);
  const hits = useMemo(() => searchComments(data?.grades, query, course), [data, query, course]);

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
  const searching = query.trim() !== '';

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
        <input
          type="search"
          class="study-search"
          placeholder="Search grader comments"
          aria-label={`Search grader comments in ${name}`}
          value={query}
          onInput={(e) => setQuery((e.currentTarget as HTMLInputElement).value)}
        />
      </div>

      {searching ? (
        <section class="group">
          <h2>
            Comments <span class="count">{hits.length}</span>
          </h2>
          {hits.length === 0 ? (
            <p class="study-none">No comments match "{query.trim()}".</p>
          ) : (
            <ul class="study-hits">
              {hits.slice(0, MAX_HITS).map((h, i) => (
                <li key={`${h.assessment.assessmentId}-${h.label}-${i}`}>
                  <a href={h.assessment.url} target="_blank" rel="noreferrer" class="study-hit">
                    <span class="study-where">
                      {h.assessment.title} · {h.label} · {formatScore(h.score, h.outOf)}
                    </span>
                    <span class="study-comment">
                      <Highlighted segments={h.segments} />
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          )}
          {hits.length > MAX_HITS && <p class="study-none">Showing the first {MAX_HITS}. Try a longer search.</p>}
        </section>
      ) : groups.length === 0 ? (
        <p class="empty">No lost marks in {name}. Nice work.</p>
      ) : (
        groups.map(({ assessment, mistakes }) => (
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
                  <a
                    class="study-draft"
                    target="_blank"
                    rel="noreferrer"
                    title="Opens a draft in your mail app. Nothing is sent until you send it."
                    href={regradeMailto({ courseName: name, assessment, question: m })}
                  >
                    Draft regrade request
                  </a>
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
