// Read a course's grading scheme from its syllabus, review it, save it to the Grade Tracker.
// Opened from the weights editor with openSyllabusPage({ course }) (src/shared/pages.ts).
// Everything happens on this computer: the file is read with pdf.js and never stored or sent.

import { useEffect, useState } from 'preact/hooks';
import type { CourseConfig, GradeCategory, GradedAssessment } from '../shared/types';
import { getItem, setItem } from '../shared/storage';
import { normalizeConfig, setCategories } from '../shared/grades/config';
import { summarizeCourse } from '../shared/grades/calc';
import { parseSyllabus, type SyllabusResult } from '../shared/grades/syllabus';
import { WeightsEditor } from '../popup/grades/WeightsEditor';
import { fileText } from './extract';
import {
  OUTLINE_MESSAGES,
  OutlineFetchError,
  courseCodes,
  fetchOutlineHtml,
  htmlToText,
  parseOutlineHtml,
  matchCourse,
  parseOutlineUrl,
  requestOutlinePermission,
} from './outline';

interface CourseOption {
  slug: string;
  name: string;
}

async function loadCourses(): Promise<CourseOption[]> {
  const [courses, grades, configs] = await Promise.all([getItem('courses'), getItem('grades'), getItem('courseConfigs')]);
  const slugs = new Set<string>([
    ...Object.keys(courses ?? {}),
    ...Object.values(grades ?? {}).map((g) => g.course),
    ...Object.keys(configs ?? {}),
  ]);
  return [...slugs]
    .map((slug) => ({ slug, name: courses?.[slug]?.name ?? slug }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Saves the categories as the course's scheme, keeping edited marks and the student's own category
 * choices. `assigned` counts the recorded assessments Markwise now sorts automatically (the guesses
 * aren't stored, so they follow later changes to the categories).
 */
export async function saveScheme(
  course: string,
  categories: GradeCategory[],
): Promise<{ config: CourseConfig; assigned: number }> {
  const all = { ...((await getItem('courseConfigs')) ?? {}) };
  const config = setCategories(normalizeConfig(course, all[course]), categories);
  const grades: GradedAssessment[] = Object.values((await getItem('grades')) ?? {}).filter((g) => g.course === course);
  const assigned = summarizeCourse(course, grades, config).all.filter((e) => e.categoryGuessed).length;
  all[course] = config;
  await setItem('courseConfigs', all);
  return { config, assigned };
}

type Status =
  | { kind: 'idle' }
  | { kind: 'reading' }
  | { kind: 'error'; message: string }
  | { kind: 'saved'; assigned: number };

export function SyllabusPage() {
  const initialCourse = new URLSearchParams(location.search).get('course') ?? '';
  const [courses, setCourses] = useState<CourseOption[] | null>(null);
  const [course, setCourse] = useState(initialCourse);
  const [result, setResult] = useState<SyllabusResult | null>(null);
  const [scheme, setScheme] = useState(0);
  const [status, setStatus] = useState<Status>({ kind: 'idle' });
  const [pasted, setPasted] = useState('');
  const [link, setLink] = useState('');
  const [over, setOver] = useState(false);
  const [hasExisting, setHasExisting] = useState(false);

  useEffect(() => {
    void loadCourses().then((cs) => {
      setCourses(cs);
      if (!course && cs[0]) setCourse(cs[0].slug);
    });
  }, []);

  useEffect(() => {
    if (!course) return;
    void getItem('courseConfigs').then((all) => setHasExisting((all?.[course]?.categories.length ?? 0) > 0));
  }, [course, status]);

  const read = (text: string) => {
    const r = parseSyllabus(text);
    setResult(r);
    setScheme(r.best ? r.schemes.indexOf(r.best) : 0);
    setStatus({ kind: 'idle' });
  };

  const onOutline = () => {
    if (!parseOutlineUrl(link)) {
      setStatus({ kind: 'error', message: OUTLINE_MESSAGES['bad-link'] });
      return;
    }
    // Asked straight from the click: Chrome shows the permission prompt only during a gesture.
    const allowed = requestOutlinePermission();
    setStatus({ kind: 'reading' });
    setResult(null);
    void (async () => {
      try {
        if (!(await allowed)) throw new OutlineFetchError('no-permission');
        const html = await fetchOutlineHtml(link);
        const match = matchCourse(courseCodes(htmlToText(html)), courses ?? []);
        if (match) setCourse(match);
        const r = parseOutlineHtml(html);
        setResult(r);
        setScheme(r.best ? r.schemes.indexOf(r.best) : 0);
        setStatus({ kind: 'idle' });
      } catch (err) {
        setStatus({
          kind: 'error',
          message: err instanceof OutlineFetchError ? OUTLINE_MESSAGES[err.reason] : OUTLINE_MESSAGES.failed,
        });
      }
    })();
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setStatus({ kind: 'reading' });
    setResult(null);
    try {
      const text = await fileText(file);
      if (!text.trim()) {
        setStatus({
          kind: 'error',
          message: 'This PDF has no text to read (it may be a scan). Copy the grading section from the syllabus and paste it below.',
        });
        return;
      }
      read(text);
    } catch (err) {
      setStatus({
        kind: 'error',
        message:
          err instanceof Error && err.message === 'unsupported'
            ? 'Choose a PDF or a text file. For a Word file, save it as PDF first, or paste the grading section below.'
            : "Couldn't read this file. Paste the grading section below instead.",
      });
    }
  };

  const chosen = result?.schemes[scheme] ?? null;
  const courseName = courses?.find((c) => c.slug === course)?.name ?? course;

  return (
    <main class="sy">
      <h1>Read weights from a syllabus</h1>
      <p class="sy-lede">
        Markwise looks for the grading scheme (weights and "drop lowest" rules) and fills in the Grade Tracker for you.
        You check it before anything is saved. The file stays on this computer and isn't kept.
      </p>

      <label class="sy-field">
        <span>Course</span>
        {courses && courses.length === 0 ? (
          <em>No courses yet. Open your course list on Crowdmark first.</em>
        ) : (
          <select class="mw-select" value={course} onChange={(e) => setCourse(e.currentTarget.value)} aria-label="Course">
            {(courses ?? []).map((c) => (
              <option key={c.slug} value={c.slug}>
                {c.name}
              </option>
            ))}
            {course && courses && !courses.some((c) => c.slug === course) && <option value={course}>{course}</option>}
          </select>
        )}
      </label>

      <label
        class={`sy-drop${over ? ' over' : ''}`}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          void onFile(e.dataTransfer?.files[0]);
        }}
      >
        Drop the syllabus PDF here, or choose it
        <input
          type="file"
          accept="application/pdf,.pdf,text/plain,.txt"
          aria-label="Syllabus file"
          onChange={(e) => void onFile(e.currentTarget.files?.[0])}
        />
      </label>

      <p class="sy-or">or paste the link to your course outline</p>
      <div class="sy-field sy-link">
        <input
          class="mw-input"
          type="url"
          aria-label="Course outline link"
          placeholder="https://outline.uwaterloo.ca/viewer/view/…"
          value={link}
          onInput={(e) => setLink(e.currentTarget.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') onOutline();
          }}
        />
        <button type="button" class="gt-btn" disabled={!link.trim()} onClick={onOutline}>
          Read outline
        </button>
      </div>
      <p class="sy-hint">
        Open your course on outline.uwaterloo.ca (signed in), copy the link from the address bar, and paste it here.
        The first time, Chrome asks to let Markwise read that site. Only the page you paste is read.
      </p>

      <p class="sy-or">or paste the grading section</p>
      <div class="sy-field">
        <textarea
          aria-label="Syllabus text"
          placeholder={'Assignments (best 8 of 10)   20%\nMidterm   30%\nFinal exam   50%'}
          value={pasted}
          onInput={(e) => setPasted(e.currentTarget.value)}
        />
      </div>
      <button type="button" class="gt-btn" disabled={!pasted.trim()} onClick={() => read(pasted)}>
        Read pasted text
      </button>

      <div class="sy-status" role="status" aria-live="polite">
        {status.kind === 'reading' && <p>Reading the syllabus…</p>}
        {status.kind === 'error' && <p class="sy-error">{status.message}</p>}
        {status.kind === 'saved' && (
          <p class="sy-done">
            Saved to {courseName}.
            {status.assigned > 0 &&
              ` ${status.assigned} recorded assessment${status.assigned === 1 ? ' was' : 's were'} sorted into categories automatically; check them or change them in the Grade Tracker.`}{' '}
            You can close this tab.
          </p>
        )}
        {result?.warnings.map((w) => (
          <p class="sy-warn" key={w}>
            {w}
          </p>
        ))}
      </div>

      {result && status.kind !== 'saved' && (
        <section class="sy-review" aria-label="Review">
          <h2>Check the weights for {courseName}</h2>
          {result.schemes.length > 1 && (
            <div class="sy-schemes" role="group" aria-label="Grading schemes found">
              {result.schemes.map((s, i) => (
                <button type="button" key={i} aria-pressed={i === scheme} onClick={() => setScheme(i)}>
                  Scheme {i + 1} ({s.total}%)
                </button>
              ))}
            </div>
          )}
          {hasExisting && <p class="sy-warn">Saving replaces this course's current weights. Your edited marks stay.</p>}
          <WeightsEditor
            key={`${scheme}-${result.schemes.length}`}
            initial={chosen?.categories ?? []}
            onCancel={() => setResult(null)}
            onSave={(cats) => {
              if (!course) return;
              void saveScheme(course, cats).then(
                ({ assigned }) => setStatus({ kind: 'saved', assigned }),
                () => setStatus({ kind: 'error', message: "Couldn't save. Try again." }),
              );
            }}
          />
          {chosen && chosen.sources.length > 0 && (
            <details class="sy-sources">
              <summary>Where these came from</summary>
              <ul>
                {chosen.sources.map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
              </ul>
            </details>
          )}
        </section>
      )}
    </main>
  );
}
