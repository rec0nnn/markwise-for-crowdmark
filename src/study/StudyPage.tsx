// Printable mistake notebook. Owner: Agent E (Study Tools). See AGENTS.md.
// Opened from the popup's Study tab with openStudyPage({ course }) (src/shared/pages.ts).
// Without ?course= it shows every course that has graded work. Read-only.

import { courseName, coursesWithGrades, formatPages, formatPoints, formatScore, lostMarksByAssessment } from '../shared/study/mistakes';
import { useStudyData, type StudyData } from '../shared/study/useStudyData';

function formatDate(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

function CourseNotebook({ data, course, showTitle }: { data: StudyData; course: string; showTitle: boolean }) {
  const groups = lostMarksByAssessment(data.grades, course);
  const name = courseName(course, data.courses);
  const count = groups.reduce((n, g) => n + g.mistakes.length, 0);
  const lost = groups.reduce((n, g) => n + g.mistakes.reduce((m, q) => m + q.lost, 0), 0);

  return (
    <section class="nb-course">
      {showTitle ? <h2 class="nb-course-title">{name}</h2> : null}
      {groups.length === 0 ? (
        <p class="nb-empty">No lost marks in {name}. Nothing to review.</p>
      ) : (
        <>
          <p class="nb-summary">
            {count} {count === 1 ? 'question' : 'questions'} to review, {formatPoints(lost)}{' '}
            {lost === 1 ? 'mark' : 'marks'} lost.
          </p>
          {groups.map(({ assessment, mistakes }) => (
            <section class="nb-assessment" key={assessment.assessmentId}>
              <header class="nb-assessment-head">
                <h3>{assessment.title}</h3>
                <span class="nb-total">{formatScore(assessment.score, assessment.outOf)}</span>
                {formatDate(assessment.returnedAt) && (
                  <span class="nb-date">Returned {formatDate(assessment.returnedAt)}</span>
                )}
                <a class="nb-link" href={assessment.url} target="_blank" rel="noreferrer">
                  Open graded page
                </a>
              </header>
              {mistakes.map((m) => (
                <article class="nb-question" key={m.label}>
                  <div class="nb-q-head">
                    <span class="nb-label">{m.label}</span>
                    <span class="nb-score">{formatScore(m.score, m.outOf)}</span>
                    <span class="nb-lost">{m.score === null ? 'no mark' : `−${formatPoints(m.lost)}`}</span>
                    {m.pageRefs.length > 0 && <span class="nb-pages">{formatPages(m.pageRefs)}</span>}
                  </div>
                  {m.comments.length > 0 ? (
                    <div class="nb-comments">
                      <span class="nb-caption">Grader's comment{m.comments.length > 1 ? 's' : ''}</span>
                      <ul>
                        {m.comments.map((c, i) => (
                          <li key={i}>{c}</li>
                        ))}
                      </ul>
                    </div>
                  ) : (
                    <p class="nb-no-comment">No comment from the grader.</p>
                  )}
                  <div class="nb-notes" aria-hidden="true">
                    <span class="nb-caption">My notes</span>
                  </div>
                </article>
              ))}
            </section>
          ))}
        </>
      )}
    </section>
  );
}

export function StudyPage({ search = location.search }: { search?: string }) {
  const data = useStudyData();
  const requested = new URLSearchParams(search).get('course') ?? '';

  if (data === undefined) return <main class="study" />;

  const courses = coursesWithGrades(data.grades, data.courses);
  const known = courses.some((c) => c.slug === requested);
  const shown = known ? [requested] : courses.map((c) => c.slug);
  const subtitle = known ? courseName(requested, data.courses) : courses.length === 1 ? courses[0]!.name : 'All courses';

  return (
    <main class="study">
      <header class="nb-head">
        <div>
          <h1>Mistake notebook</h1>
          {courses.length > 0 && <p class="nb-subtitle">{subtitle}</p>}
        </div>
        <div class="nb-tools">
          {courses.length > 0 && (
            <button type="button" onClick={() => window.print()}>
              Print
            </button>
          )}
          {known && courses.length > 1 && <a href="?">All courses</a>}
        </div>
      </header>

      {requested && !known && courses.length > 0 && (
        <p class="nb-empty">No graded work recorded for that course. Showing every course instead.</p>
      )}

      {courses.length === 0 ? (
        <p class="nb-empty">
          No graded work yet. Open a graded assessment on Crowdmark and Markwise will keep your marks and the
          grader's comments here.
        </p>
      ) : (
        shown.map((slug) => <CourseNotebook data={data} course={slug} showTitle={shown.length > 1} key={slug} />)
      )}

      <footer>
        Your own marks, stored only in this browser. Markwise is an independent student tool. Not affiliated with
        Crowdmark.
      </footer>
    </main>
  );
}
