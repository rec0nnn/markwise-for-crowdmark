// Printable mistake notebook. Owner: Agent E (Study Tools). See AGENTS.md.
// Opened from the Study tab with openStudyPage({ course }) (src/shared/pages.ts). Laid out like the
// Study tab (same course and assessment menus, rows and "Ask AI to explain"), on a full page, with
// every grader comment and ruled space for notes when printed. Read-only.
//
// ?course=<slug> picks the course (otherwise every course); ?assessment=<id> one assessment of it.
// Changing the menus updates the address, so a reload or print keeps the choice.

import { useMemo, useState } from 'preact/hooks';
import { askAiAbout, assessmentOptionText } from '../shared/study/actions';
import {
  courseName,
  coursesWithGrades,
  formatPages,
  formatPoints,
  formatScore,
  gradedForCourse,
  mistakesIn,
} from '../shared/study/mistakes';
import { useStudyData, type StudyData } from '../shared/study/useStudyData';

function formatDate(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

const ALL = '';

function CourseNotebook({ data, course, assessmentId, showTitle }: { data: StudyData; course: string; assessmentId: string; showTitle: boolean }) {
  const name = courseName(course, data.courses);
  const groups = gradedForCourse(data.grades, course)
    .filter((g) => !assessmentId || g.assessmentId === assessmentId)
    .map((assessment) => ({ assessment, mistakes: mistakesIn(assessment) }))
    .filter((g) => g.mistakes.length > 0);
  const count = groups.reduce((n, g) => n + g.mistakes.length, 0);
  const lost = groups.reduce((n, g) => n + g.mistakes.reduce((m, q) => m + q.lost, 0), 0);
  const one = assessmentId ? data.grades?.[assessmentId] : undefined;

  return (
    <section class="nb-course">
      {showTitle ? <h2 class="nb-course-title">{name}</h2> : null}
      {groups.length === 0 ? (
        <p class="empty">{one ? `No lost marks on ${one.title}. Nice work.` : `No lost marks in ${name}. Nice work.`}</p>
      ) : (
        <>
          <p class="nb-summary">
            {count} {count === 1 ? 'question' : 'questions'} to review, {formatPoints(lost)} {lost === 1 ? 'mark' : 'marks'} lost.
          </p>
          {groups.map(({ assessment, mistakes }) => (
            <section class="group nb-assessment" key={assessment.assessmentId}>
              <h3>
                <a class="nb-link" href={assessment.url} target="_blank" rel="noreferrer">
                  {assessment.title}
                </a>{' '}
                <span class="count">{formatScore(assessment.score, assessment.outOf)}</span>
                {formatDate(assessment.returnedAt) && <span class="nb-date">Returned {formatDate(assessment.returnedAt)}</span>}
              </h3>
              <ul class="study-mistakes">
                {mistakes.map((m) => (
                  <li class="study-mistake nb-question" key={m.label}>
                    <div class="study-line">
                      <span class="study-label nb-label">{m.label}</span>
                      <span class="study-score nb-score">{formatScore(m.score, m.outOf)}</span>
                      {m.pageRefs.length > 0 && <span class="nb-pages">{formatPages(m.pageRefs)}</span>}
                      <span class="study-lost">{m.score === null ? 'no mark' : `−${formatPoints(m.lost)}`}</span>
                    </div>
                    {m.comments.length > 0 ? (
                      m.comments.map((c, i) => (
                        <p class="study-comment" key={i}>
                          {c}
                        </p>
                      ))
                    ) : (
                      <p class="study-comment nb-no-comment">No comment from the grader.</p>
                    )}
                    <button type="button" class="link study-ask" onClick={() => void askAiAbout(assessment.assessmentId, assessment.url, m.label)}>
                      Ask AI to explain
                    </button>
                    <div class="nb-notes" aria-hidden="true">
                      <span class="nb-caption">My notes</span>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </>
      )}
    </section>
  );
}

export function StudyPage({ search = location.search }: { search?: string }) {
  const data = useStudyData();
  const params = new URLSearchParams(search);
  const [pickedCourse, setPickedCourse] = useState(params.get('course') ?? ALL);
  const [pickedAssessment, setPickedAssessment] = useState(params.get('assessment') ?? ALL);

  const courses = useMemo(() => coursesWithGrades(data?.grades, data?.courses), [data]);
  const known = courses.some((c) => c.slug === pickedCourse);
  const course = known ? pickedCourse : courses.length === 1 ? courses[0]!.slug : ALL;
  // Newest first in the menu, as in the Study tab.
  const assessments = useMemo(() => (course ? gradedForCourse(data?.grades, course).reverse() : []), [data, course]);
  const assessmentId = assessments.some((g) => g.assessmentId === pickedAssessment) ? pickedAssessment : ALL;

  const remember = (c: string, a: string) => {
    const q = new URLSearchParams();
    if (c) q.set('course', c);
    if (a) q.set('assessment', a);
    try {
      history.replaceState(null, '', `${location.pathname}${q.size ? `?${q}` : ''}`);
    } catch {
      // Not important: only a reload would lose the choice.
    }
  };

  if (data === undefined) return <main class="study" />;

  const shown = course ? [course] : courses.map((c) => c.slug);
  const subtitle = course ? courseName(course, data.courses) : 'All courses';

  return (
    <main class="study study-tab">
      <header class="nb-head">
        <div>
          <h1>Mistake notebook</h1>
          {courses.length > 0 && <p class="nb-subtitle">{subtitle}</p>}
        </div>
        {courses.length > 0 && (
          <button type="button" class="study-button nb-print mw-btn mw-btn--primary" onClick={() => window.print()}>
            Print
          </button>
        )}
      </header>

      {params.get('course') && !known && courses.length > 0 && (
        <p class="empty">No graded work recorded for that course. Showing every course instead.</p>
      )}

      {courses.length === 0 ? (
        <p class="empty">
          No graded work yet. Open a graded assessment on Crowdmark and Markwise will keep your marks and the grader's comments
          here.
        </p>
      ) : (
        <>
          <div class="study-controls">
            {courses.length > 1 ? (
              <label class="study-course">
                <span class="visually-hidden">Course</span>
                <select
                  class="mw-select"
                  aria-label="Course"
                  value={course}
                  onChange={(e) => {
                    const c = (e.currentTarget as HTMLSelectElement).value;
                    setPickedCourse(c);
                    setPickedAssessment(ALL);
                    remember(c, ALL);
                  }}
                >
                  <option value={ALL}>All courses ({courses.length})</option>
                  {courses.map((c) => (
                    <option value={c.slug} key={c.slug}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
            {course && (
              <label class="study-course">
                <span class="visually-hidden">Assessment</span>
                <select
                  class="mw-select study-assessment"
                  aria-label={`Assessment in ${courseName(course, data.courses)}`}
                  value={assessmentId}
                  onChange={(e) => {
                    const a = (e.currentTarget as HTMLSelectElement).value;
                    setPickedAssessment(a);
                    remember(course, a);
                  }}
                >
                  <option value={ALL}>All assessments ({assessments.length})</option>
                  {assessments.map((g) => (
                    <option value={g.assessmentId} key={g.assessmentId}>
                      {assessmentOptionText(g)}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
          {shown.map((slug) => (
            <CourseNotebook data={data} course={slug} assessmentId={assessmentId} showTitle={shown.length > 1} key={slug} />
          ))}
        </>
      )}

      <footer>
        Your own marks, stored only in this browser. Markwise is an independent student tool. Not affiliated with Crowdmark.
      </footer>
    </main>
  );
}
