// Popup Grades tab. Owner: Agent C (Grade Tracker UI). See AGENTS.md.
// Contract: export `GradesTab`, a component with no props, rendered by the tab router in
// src/popup/App.tsx inside <section class="body">.
//
// Reads `grades` (written by the grade recorder), `courses` and `assessments` (MVP). Writes only
// `courseConfigs`, with a read-modify-write of the whole key.

import { useEffect, useMemo, useState } from 'preact/hooks';
import { getItem, onItemChanged, setItem, type StorageSchema } from '../../shared/storage';
import type { CourseConfig } from '../../shared/types';
import { normalizeConfig } from '../../shared/grades/config';
import { gradesToCsv } from '../../shared/export/csv';
import { deadlinesForIcs, deadlinesToIcs } from '../../shared/export/ics';
import { datedName, saveTextFile } from '../../shared/export/download';
import { OpenCourses } from '../OpenCourses';
import { CourseCard } from './CourseCard';
import './grades.css';

type Loaded = Required<Pick<StorageSchema, 'grades' | 'courseConfigs' | 'courses' | 'assessments'>>;
const KEYS = ['grades', 'courseConfigs', 'courses', 'assessments'] as const;

async function load(): Promise<Loaded> {
  const [grades, courseConfigs, courses, assessments] = await Promise.all(KEYS.map((k) => getItem(k)));
  return {
    grades: (grades as Loaded['grades']) ?? {},
    courseConfigs: (courseConfigs as Loaded['courseConfigs']) ?? {},
    courses: (courses as Loaded['courses']) ?? {},
    assessments: (assessments as Loaded['assessments']) ?? {},
  };
}

/** Writes one course's config, keeping every other course's entry as it is in storage now. */
export async function saveCourseConfig(config: CourseConfig): Promise<void> {
  const all = { ...((await getItem('courseConfigs')) ?? {}) };
  all[config.course] = config;
  await setItem('courseConfigs', all);
}

export async function deleteCourseConfig(course: string): Promise<void> {
  const all = { ...((await getItem('courseConfigs')) ?? {}) };
  delete all[course];
  await setItem('courseConfigs', all);
}

/**
 * The student deletes a course from the Grade Tracker: its setup AND its recorded grades and
 * grader comments. Only on their explicit request; the grades recorder itself never deletes.
 * Opening one of the course's graded assessments again records it again.
 */
export async function deleteCourse(course: string): Promise<void> {
  await deleteCourseConfig(course);
  const grades = (await getItem('grades')) ?? {};
  const kept = Object.fromEntries(Object.entries(grades).filter(([, g]) => g.course !== course));
  if (Object.keys(kept).length !== Object.keys(grades).length) await setItem('grades', kept);
}

export function GradesTab() {
  const [data, setData] = useState<Loaded | undefined>();
  const [adding, setAdding] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    const reload = () =>
      void load()
        .then((d) => alive && setData(d))
        .catch(() => alive && setError("Couldn't read your saved grades."));
    reload();
    const offs = KEYS.map((k) => onItemChanged(k, reload));
    return () => {
      alive = false;
      offs.forEach((off) => off());
    };
  }, []);

  const nameOf = (c: string) => data?.courses[c]?.name ?? c;
  const courseIds = useMemo(() => {
    if (!data) return [];
    const ids = new Set([...Object.values(data.grades).map((g) => g.course), ...Object.keys(data.courseConfigs)]);
    return [...ids].sort((a, b) => nameOf(a).localeCompare(nameOf(b)));
  }, [data]);

  if (error) return <p class="empty">{error}</p>;
  if (!data) return null;

  const gradeList = Object.values(data.grades);
  const hasAdded = Object.values(data.courseConfigs).some((c) => (c.added?.length ?? 0) > 0);
  const addable = Object.values(data.courses)
    .filter((c) => !courseIds.includes(c.slug))
    .sort((a, b) => a.name.localeCompare(b.name));
  const upcoming = deadlinesForIcs(Object.values(data.assessments), { now: new Date() });

  const run = (p: Promise<void>) => void p.catch(() => setError("Couldn't save. Try again."));

  return (
    <div class="gt">
      {courseIds.length === 0 && (
        <OpenCourses title="No grades yet" />
      )}

      {courseIds.map((c) => (
        <CourseCard
          key={c}
          course={c}
          name={nameOf(c)}
          grades={gradeList.filter((g) => g.course === c)}
          config={data.courseConfigs[c] ? normalizeConfig(c, data.courseConfigs[c]) : undefined}
          defaultOpen={courseIds.length === 1}
          onSave={(cfg) => run(saveCourseConfig(cfg))}
          onDelete={() => run(deleteCourse(c))}
        />
      ))}

      {addable.length > 0 && (
        <form
          class="gt-add"
          onSubmit={(e) => {
            e.preventDefault();
            if (!adding) return;
            run(saveCourseConfig(normalizeConfig(adding, undefined)));
            setAdding('');
          }}
        >
          <select aria-label="Course to set up" value={adding} onChange={(e) => setAdding(e.currentTarget.value)}>
            <option value="">Set up another course…</option>
            {addable.map((c) => (
              <option value={c.slug} key={c.slug}>
                {c.name}
              </option>
            ))}
          </select>
          <button type="submit" class="gt-btn" disabled={!adding}>
            Add
          </button>
        </form>
      )}

      <div class="gt-export">
        <button
          type="button"
          class="gt-btn"
          disabled={gradeList.length === 0 && !hasAdded}
          title="Every recorded or added grade, with your edits, as a spreadsheet"
          onClick={() =>
            saveTextFile(
              datedName('markwise-grades', 'csv'),
              gradesToCsv(data.grades, data.courseConfigs, data.courses),
              'text/csv;charset=utf-8',
            )
          }
        >
          Export grades (.csv)
        </button>
        <button
          type="button"
          class="gt-btn"
          disabled={upcoming.length === 0}
          title="Upcoming unsubmitted deadlines, for Google Calendar, Outlook or Apple Calendar"
          onClick={() =>
            saveTextFile(
              datedName('markwise-deadlines', 'ics'),
              deadlinesToIcs(Object.values(data.assessments), { now: new Date() }),
              'text/calendar;charset=utf-8',
            )
          }
        >
          Deadlines to calendar (.ics{upcoming.length > 0 ? `, ${upcoming.length}` : ''})
        </button>
      </div>
      <p class="gt-hint gt-foot">Your own grades only, kept on this computer.</p>
    </div>
  );
}
