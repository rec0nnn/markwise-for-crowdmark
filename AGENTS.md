# AGENTS.md: v1 parallel work

Five agents build v1 on separate branches. Each agent edits **only** the paths it owns (below).
Everything else is read-only for it. If you need a change to a file you don't own, add an entry
to [CONTRACT_CHANGES.md](CONTRACT_CHANGES.md) and work around it locally with mocks. Don't
edit the file.

## Rules (all agents)

- No server, analytics or remote code. Data lives only in `chrome.storage.local`.
- Read only the signed-in student's own pages. Never store other students' data or class averages.
- Do nothing on timed assessments, tests or exams. The feature registry
  (`src/content/features/registry.ts`) runs the timed check before every feature. Don't bypass it.
- Nothing that could be called cheating: no AI answers, no auto-fill, no seeing others' work.
- Permissions stay exactly as in `manifest.config.ts` (`tests/manifest.test.ts` enforces them).
- Every Crowdmark selector and parser lives in `src/content/crowdmark/`. Build selectors from
  the saved pages in `fixtures/`. Never invent them.
- Not affiliated with Crowdmark. Never use its logo.
- Before each commit, run `npm test`, `npm run typecheck` and `npm run build`. Finish with a
  short summary that says what you couldn't verify without real Crowdmark pages.

## Real paths

| What | Path |
|------|------|
| Crowdmark parser module (every selector and parser) | `src/content/crowdmark/`: `index.ts` (rules, `reportParseFailure`), `api.ts` (JSON:API), `assessment.ts` (**timed check**: `parseAssessmentInfo`, `guardEligible`), `submission-log.ts`, `upload-page.ts` (assumed upload-page selectors), `graded.ts` (v1 graded stubs) |
| Content script entry | `src/content/index.iife.ts` (isolated world) + `src/content/main-world.iife.ts` (page-world fetch/XHR hook that forwards allowlisted JSON) |
| Feature registration | `src/content/features/registry.ts` (`ContentFeature`, `PageContext`, `FeatureRunner`, timed gate `pageContextFor`, `loadLazyBundle`) and `src/content/features/index.ts` (the `FEATURES` list). The Submission Guard predates the registry and is still started directly by `index.iife.ts` (`updateGuard`). |
| Shared types | `src/shared/types.ts` |
| Storage helpers | `src/shared/storage.ts` (`StorageSchema`, `getItem`, `setItem`, `onItemChanged`, `getSettings`), `src/shared/migrations.ts` (`CURRENT_SCHEMA_VERSION`, `planMigration`, `runMigrations`) |
| Messages | `src/shared/messages.ts` |
| Settings helpers | `src/shared/settings.ts` (`normalizeSettings`) |
| Extension page paths | `src/shared/pages.ts` (`STUDY_PAGE`, `openStudyPage`) |
| Background worker | `src/background/index.ts` |
| Popup | `src/popup/` (`App.tsx` = header, **tab router**, Deadlines tab, footer; `Receipts.tsx`; `popup.css`) |
| Options page | `src/options/` (`Options.tsx`) |
| PDF helpers folder | `src/content/guard/` (`pdf.ts` = pdf.js setup `openPdf`/`renderPage`; `convert.ts` = pdf-lib compress, image shrink, HEIC, `setInputFiles`, `downloadFiles`; `analyze.ts`, `checks.ts`). It is the Guard's folder too. **No barrel/index files here; import each file directly.** |
| Guard's DataTransfer upload helper | `setInputFiles(input, files)` in `src/content/guard/convert.ts` |
| In-page notice | `src/content/ui/banner.ts` (`showBanner`) |
| Test mocks | `tests/mocks/grades.ts` (v1 grade types + an MVP storage snapshot). The MVP tests build their data inline. |
| Fixtures | `fixtures/` (scrubbed real pages), `fixtures/api/` (JSON, see `INDEX.md`), `fixtures/assumed/` (hand-written, NOT real), notes in `fixtures/NOTES.md`, how to capture in `fixtures/README.md` |
| Tests | `tests/*.test.ts` and `src/**/*.test.ts` (Vitest, jsdom) |
| Build configs | `vite.config.ts` (main + study page), `vite.guard.config.ts`, `vite.lazy.config.ts` (Smart Upload / Archive bundles), `vite.sandbox.config.ts`, `manifest.config.ts`, `scripts/finalize-manifest.mjs` |

## Ownership

| Owner | Paths |
|-------|-------|
| **Agent A** (grade data) | `src/content/crowdmark/graded.ts` (the graded-assessment parsers; no other parser file), `src/content/grades/**`, and their fixture tests: `tests/graded*.test.ts`, `tests/grades-recorder*.test.ts` |
| **Agent B** (Smart Upload) | `src/content/smart-upload/**` (including `entry.ts`), new files `src/content/guard/split.ts` and `src/content/guard/rotate.ts`, tests `tests/smart-upload*.test.ts` |
| **Agent C** (Grade Tracker UI) | `src/popup/grades/**`, `src/shared/grades/**`, `src/shared/export/**`, tests `tests/grade-tracker*.test.ts` |
| **Agent D** (Archive) | `src/content/archive/**` (including `entry.ts`), new file `src/content/guard/compose.ts`, `src/shared/zip/**`, tests `tests/archive*.test.ts` |
| **Agent E** (Study Tools) | `src/popup/study/**`, `src/study/**`, `src/shared/study/**`, tests `tests/study*.test.ts` |
| **Integrator only** | `manifest.config.ts`, `package.json` / `package-lock.json`, all `vite*.config.ts`, `vitest.config.ts`, `tsconfig.json`, `scripts/**`, `src/shared/types.ts`, `src/shared/storage.ts`, `src/shared/migrations.ts`, `src/shared/messages.ts`, `src/shared/settings.ts`, `src/shared/pages.ts`, `tests/mocks/**`, `src/content/features/**` (feature registration), `src/content/index.iife.ts`, `src/content/main-world.iife.ts`, every other file in `src/content/crowdmark/`, `src/popup/App.tsx` + `popup.css` (tab router), `src/background/**`, `src/options/**`, `fixtures/**`, `README.md`, `PRIVACY.md`, `STORE_LISTING.md`, `AGENTS.md` |

Anyone may **append** to `CONTRACT_CHANGES.md`. Tests in `src/**` folders you own are fine too
(Vitest picks up `src/**/*.test.ts`).

Agents may *import* integrator files and each other's modules read-only. Example: Agent E
imports grade math from `src/shared/grades/`, and Agent B imports `setInputFiles` from
`src/content/guard/convert.ts`. If you depend on another agent's module before it exists, mock
it in your tests.

## Contracts

### Content features

A feature exports a `ContentFeature` from its `index.ts` (already stubbed: `gradesFeature`,
`smartUploadFeature`, `archiveFeature`). The runner calls `start(page)` when the feature applies
and calls `stop()` on the returned handle when the student navigates away, the page stops
qualifying, or the setting is turned off.

- `PageContext`: `{kind:'course-list'}`, `{kind:'course', courseSlug}`, or
  `{kind:'assessment', slug, info}`. An assessment context exists **only** after Crowdmark's
  metadata for that slug says `timed: false`.
- Pages: grades → `assessment`; smart-upload → `assessment` where `guardEligible(info)`
  (`ExamMaster::AtHome`, untimed); archive → `course`.
- Settings switches: `gradesEnabled`, `smartUploadEnabled`, `archiveEnabled` (default on). The
  options page has no toggles for them yet; the integrator adds those once a feature ships.
- `index.ts` is bundled into the content script that runs on every Crowdmark page, so keep it
  small. Put pdf.js, pdf-lib and jszip code behind `entry.ts` and load it with
  `loadLazyBundle('smart-upload' | 'archive')`. It is built to `dist/<name>/<name>.js` and
  is already web-accessible to the Crowdmark origin only. Importing `src/content/guard/pdf.ts`
  or `convert.ts` from `index.ts` would pull pdf.js into every page.
- Never throw on the page. Clean up every listener and element in `stop()`.

### Storage (`StorageSchema` in `src/shared/storage.ts`)

| Key | Shape | Written by | Read by |
|-----|-------|-----------|---------|
| `grades` | `Record<AssessmentId, GradedAssessment>` | Agent A (recorder; never deletes). Agent C deletes a course's entries only when the student deletes that course | C, D, E |
| `courseConfigs` | `Record<courseSlug, CourseConfig>` | Agent C only | E (D if needed) |
| `schemaVersion` | `number` (now 2) | `migrations.ts` only | nobody else |
| MVP keys (`assessments`, `courses`, `receipts`, `settings`, ...) | unchanged | MVP code | anyone |

- `AssessmentId` is the exam-master slug, the last part of `/student/assessments/<slug>` (same
  as `AssessmentRecord.slug`, **not** `AssessmentRecord.id`).
- Do read-modify-write on whole keys with `getItem`/`setItem` and keep other entries.
- Never store page-image URLs. They are signed and expire. `QuestionResult.pageRefs` holds
  page numbers only.
- New keys or shape changes go through `CONTRACT_CHANGES.md` and a new migration step.

### Parsers (Agent A), in `src/content/crowdmark/graded.ts`

- `parseGradedAssessment(doc, url): GradedAssessment | null`
- `getGradedPageImages(doc): {questionLabel, url, width, height}[]`
- `listCourseGradedAssessments(doc): {assessmentId, url}[]`

These are stubs that throw `NotImplementedError` for now. D and E code against these signatures
and mock them in tests. Once implemented they follow the parser rules in `crowdmark/index.ts`:
never throw on the page, call `reportParseFailure`, return null or an empty list.

### Popup tabs

`src/popup/App.tsx` renders `<GradesTab />` from `src/popup/grades/index.tsx` and `<StudyTab />`
from `src/popup/study/index.tsx`, each with no props, inside `<section class="body">` (in
the side panel: at least 320px wide, the tab body fills the height and scrolls). Read storage inside the tab yourself, using `onItemChanged`
for live updates. Popup CSS variables (`--fg`, `--muted`, `--border`, ...) live in
`popup.css`. Put your own styles in a CSS file inside your folder and import it from your tab.

### Study page

The page is at `src/study/index.html` and built to `dist/src/study/index.html`. Open it with
`openStudyPage(params?)` from `src/shared/pages.ts`, which passes params as a query string,
e.g. `{ course }`. It must print well (`@media print`).

### Mocks

`tests/mocks/grades.ts` has MATH 135 with W1, W2 and Midterm graded, grader comments, a question
with `score: null`, an Assignments category with `dropLowest: 1` (W2 dropped), a what-if
override, expected numbers (`MOCK_EXPECTED`), and an MVP storage snapshot (`MOCK_MVP_STORAGE`).

## Known constraints and open questions (integrator decides)

1. **No `downloads` permission.** It was removed in the MVP (commit b8a7d68), and
   `tests/manifest.test.ts` enforces `storage, alarms, notifications`. Save files the way
   `downloadFiles()` in `src/content/guard/convert.ts` does (a blob URL and `<a download>`),
   which needs no permission.
2. **Page images are on a different origin:** `assets.crowdmark.com/.../exam_pages/...`, signed
   and expiring. There is no host permission for it. Whether a content-script `fetch` or a
   canvas read works depends on that server's CORS headers, which no one has checked yet (see
   "Fixtures needed"). Fetching them would also be Markwise's first network request of its
   own: README and PRIVACY say it makes none. Agent D and Agent E must raise this in
   `CONTRACT_CHANGES.md` before depending on image bytes.
3. **Graded result JSON is not forwarded.** The graded page loads
   `GET /api/v1/student/results/<uuid>` (`fixtures/api/student-result-w3.json`), which has every
   score, comment and page. `main-world.iife.ts` forwards only the timed-check metadata from
   assessment pages, so the agreed v1 parsers read the DOM. If Agent A wants the JSON, request
   it in `CONTRACT_CHANGES.md`.
4. **Archive across many assessments:** the course page lists links only. Building a whole-course
   archive means opening each graded page. Markwise doesn't make its own requests to Crowdmark
   today, so Agent D must propose how (e.g. the student opens each one, or Archive collects
   pages as they're visited) in `CONTRACT_CHANGES.md`.
5. The Guard still starts on its own (`updateGuard` in `index.iife.ts`). It wasn't moved
   into the registry.

## Fixtures for v1

Captured 2026-12-21 (details and caveats in `fixtures/NOTES.md`, "v1 captures"):

- `fixtures/assessment-graded-proctored.html` + `fixtures/api/student-result-cs135-midterm.json`:
  a graded proctored test with 16 grader comments, point deductions, ungraded pages and a
  multiple-choice section. Its question labels are **not** `h3.question-label`.
- `fixtures/course-cs-135.html`: a second course page (tests only, no assignments).
- Already there: `fixtures/assignment-graded.html` (at-home, one comment) and `fixtures/course.html`
  (8 graded assessments).

This account doesn't have an at-home assignment with several comments or a late penalty. Mock those
cases and mark the tests as covering assumed structure.

Page images: a CORS `fetch` of an `exam_pages` image from the app.crowdmark.com origin
works (200 `image/jpeg`). That settles readability, not the privacy question in "Known
constraints" item 2.
