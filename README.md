# Markwise for Crowdmark

A Chrome extension (Manifest V3) that makes Crowdmark safer and faster for students:

- **Deadline Hub**: every deadline you've seen, grouped Overdue / Today / This week / Later, a
  toolbar badge, and reminders before unsubmitted work is due.
- **Submission Receipts**: a local record of each submission (times, files, MD5s) and a red
  warning if the submission log shows a failed upload.
- **Submission Guard** (beta): before you submit, flags questions with no pages, blank pages and
  sideways/upside-down PDF pages; before you upload, converts HEIC photos and shrinks oversized
  files. You can always submit anyway.
- **Grade Tracker** (v1): records your own grades and grader comments when you open a course
  (v1.1) or a graded assessment; reads the weights and drop-lowest rules from your syllabus PDF or a
  pasted Waterloo course outline link (v1.1), or lets you enter them; sorts each assessment into a
  category from its title, which you can change (v1.1); the popup's Grades tab shows course averages, drop-lowest rules,
  "what if" marks, what you need on the final, and exports to CSV and calendar (.ics).
- **Study Tools** (v1): pick a course and an assessment to see the questions you lost marks on,
  with the grader's comments (v1.1), and a printable mistake notebook laid out the same way (course
  and assessment menus, every comment, "Ask AI to explain").
- **Ask AI** (v1.1): on a graded, untimed assessment (or from the Study tab), pick a question and
  Markwise opens Claude or ChatGPT with the question, your score and the grader's comments typed
  in, and your pages (with the grader's marks) on the clipboard to paste, or, with "Attach my pages
  and send it for me" on (optional permission), attached and sent for you. Markwise ticks the pages
  it thinks hold the question; tick or untick pages to choose what's sent (remembered). For at-home
  work, choose the assignment PDF once and it fills in each question's text. Markwise calls no AI
  itself.
- **Smart Upload** (v1): on untimed upload pages, split one PDF across questions by page ranges,
  with thumbnails and rotation. Every part goes through the Submission Guard.
- **Archive** (v1): "Download PDF" of a graded assessment (your pages, the grader's marks and a
  cover with your score and comments), and "Download all graded work" for a course as a ZIP.

**Not affiliated with Crowdmark.** Everything stays on your device: no server, no analytics.
Markwise makes requests of its own in two cases. On a course page it asks Crowdmark for your own
results and submission logs it doesn't have yet, a few at a time, after a timed check (you
can turn this off). Archive does it when you click a download button. **Ask AI** opens the chatbot
you chose with your question in the address, when you click it. See [PRIVACY.md](PRIVACY.md).

![Markwise popup](docs/screenshots/popup-deadlines.png)
<!-- Screenshot/GIF placeholder: add images listed in docs/screenshots/README.md -->

> **Status: v1.0.0.** All MVP and v1 features are built and tested against scrubbed real pages in
> `fixtures/`. The upload-page selectors used by the Submission Guard and Smart Upload are still
> **assumed** (no open assignment was available to capture). They're isolated in
> `src/content/crowdmark/upload-page.ts` and must be checked on a real assignment; until then both
> simply do nothing if they don't match. Manual checks on real Crowdmark:
> [docs/manual-test-checklist.md](docs/manual-test-checklist.md).

## Setup

Requires Node 20+ (developed on Node 26).

```
npm install
npm test           # unit tests (Vitest)
npm run typecheck  # TypeScript
npm run build      # dist/ + release/markwise-for-crowdmark-<version>.zip
```

`npm run build` runs these steps: the main extension (Vite + CRXJS), the lazily loaded Guard
bundle (`vite.guard.config.ts`), the v1 Smart Upload and Archive bundles (`vite.lazy.config.ts`), the HEIC sandbox (`vite.sandbox.config.ts`), then
`scripts/finalize-manifest.mjs` and `scripts/zip.mjs`. The zip in `release/` is what you upload
to the Chrome Web Store (see [STORE_LISTING.md](STORE_LISTING.md)).

### Load it in Chrome

1. `npm run build`
2. Open `chrome://extensions` and turn on **Developer mode**.
3. **Load unpacked** → choose this project's `dist` folder.
4. Pin Markwise from the puzzle-piece menu.

After a rebuild, click the reload arrow on the Markwise card, then refresh Crowdmark tabs.
`npm run dev` gives hot reload for the popup, settings and content scripts, but it doesn't
build the Guard or HEIC sandbox. Use `npm run build` to test those.

Clicking the Markwise icon opens Markwise in Chrome's side panel, beside the page. It stays open
while you switch tabs (for example when "Ask AI to explain" opens your graded page) until you close
it with the panel's ✕.

Settings: right-click the Markwise icon → **Options**, or **Settings** in the panel's footer.

## How it reads Crowdmark

Crowdmark is an Ember single-page app that loads its data as JSON:API from `/api/v2/...` (plus a
couple of `/api/v1` endpoints). Markwise never calls those endpoints itself. Instead:

1. `src/content/main-world.iife.ts` runs in the page's own JavaScript world at `document_start`
   and wraps `fetch`/XHR. For a short allowlist of responses it posts a **copy** of the body to
   the content script. Requests and responses are passed through untouched.
2. `src/content/index.iife.ts` (the isolated content script) re-checks each URL
   (`classifyApiUrl`), parses it with the parsers in `src/content/crowdmark/`, and writes to
   `chrome.storage.local`.

| Response | Read on | Used for |
|----------|---------|----------|
| `/api/v2/student/courses[/<slug>]` | course list / course pages | course names |
| `/api/v2/student/assignments?filter[course]=…` | course pages | deadlines and status |
| `/api/v1/submission_logs/<uuid>` | course page, "Show submission log"; also fetched by the collector | receipts, upload failures |
| `/api/v2/student/assignments?filter[exam-master-slug]=…` | assessment pages | **only** `is-timed-enabled`, `timed-hours`, `timed-minutes` and type: the timed check |
| `/api/v1/student/results/<uuid>` | graded assessment pages | your score, marks per question, grader comments, page numbers (Grade Tracker). **Held** in the page-world hook and passed on only when the grades recorder asks, which it does only after the timed check |

**Timed assessments:** on an assessment page nothing starts until the timed-check response says
the assessment is not timed (`src/content/features/registry.ts`; the Guard and Smart Upload also
need `ExamMaster::AtHome`). If it's timed, unknown or missing, nothing runs, nothing else on the
page is read, and the held result JSON is never passed on. The only thing stored from assessment
pages is your own grade, from untimed graded pages.

**Course-page collection (v1.1, `src/content/collect/`).** When the course's assignment list
arrives, Markwise compares it with storage (`planCollection`): a result is fetched when it is
missing, remarked (`marks-sent-at` changed), read from the page only, or its score differs from
`normalized-points`; a log when it is missing, still processing or older than `submitted-at`.
It first requests the timed check for the whole course: the course page's own
`filter[course]` assignment list, asking also for `is-timed-enabled`, `timed-hours` and
`timed-minutes` (`courseTimedUrl`/`parseCourseTimed`). Any assessment that answer doesn't settle
gets the per-assessment `filter[exam-master-slug]` check an assessment page makes. Timed or
unreadable: nothing more is requested for it. Then `/api/v1/student/results/<score-uuid>` and
`/api/v1/submission_logs/<assignment id>`. At most 3 requests in flight, 0.3 to 0.6 s pause before
each worker's next one, at most 100 per visit, with the student's own session (same origin). It stops when the student leaves the course
page, turns off **Collect my grades and receipts when I open a course**, or on a 401/403/429.
Addresses and the list parser live in `src/content/crowdmark/collect.ts`.

**Archive requests (on click).** "Download PDF" fetches the page images the
graded page is showing (`assets.crowdmark.com/.../exam_pages/...`, signed links, no cookies),
one at a time; they're used for the PDF and never stored. "Download all graded work" asks the
background worker to open each of your graded assessments in an inactive tab, one at a time with
a 2 to 4 s pause, and closes each when its PDF is done. That tab is a normal page load, so the
timed check runs there as on any visit.

## Architecture

```
src/content/            content scripts on app.crowdmark.com (the only code that touches Crowdmark)
  main-world.iife.ts      page-world fetch/XHR hook (copies allowlisted JSON, holds graded results; no requests)
  index.iife.ts           isolated content script: parse, store, start/stop the Guard and v1 features
  features/               v1 feature registry: timed-assessment gate, start/stop, lazy bundles
  grades/                 records your grade on graded pages (merge rules: never deletes)
  smart-upload/           split one PDF across questions (lazy bundle dist/smart-upload/)
  archive/                graded PDFs and course ZIPs (lazy bundle dist/archive/; tab-runner.ts runs in the worker)
  crowdmark/              EVERY selector and page/JSON parser, nothing else
    api.ts                  course list, course page, assignment list (fixture-tested)
    submission-log.ts       submission log -> receipt (fixture-tested)
    assessment.ts           assessment metadata -> timed? (fixture-tested)
    upload-page.ts          upload screen: ASSUMED selectors (see below)
    graded.ts               graded page (JSON or DOM), page images and marks, graded course list (fixture-tested)
  guard/                  Submission Guard, built as a separate lazy bundle (dist/guard/guard.js)
    checks.ts               pure checks: blank threshold, text orientation, file limits
    analyze.ts / pdf.ts     pdf.js + canvas page analysis
    convert.ts              HEIC->JPG (via sandbox), shrink images, compress PDFs, DataTransfer
    split.ts / rotate.ts    Smart Upload page splitting and rotation (pdf-lib)
    compose.ts              Archive PDF: cover page, page images, grader marks (pdf-lib)
    modal.ts / guard.ts     dialog and event handling
  ui/banner.ts            small in-page notice (shadow DOM)
src/sandbox/            HEIC converter page (sandboxed, since heic2any needs eval)
src/background/         service worker: badge, reminder alarms, notifications, Archive tab runner
src/popup/              Markwise's side panel, opened from the toolbar icon (Preact): tabs Deadlines / Grades / Study
src/study/              printable mistake notebook page
src/options/            settings page (Preact)
src/shared/             types, storage (+ migrations.ts), messages, settings, dates, deadline logic, merging,
                        grades/ (grade math), export/ (CSV, .ics), study/, zip/
fixtures/               scrubbed real Crowdmark responses/pages that parsers are tested against
fixtures/assumed/       hand-written stand-in for the upload page (NOT real)
scripts/                fixture scrubber, icon generator, manifest finaliser, zip, Guard harness
tests/                  Vitest unit tests; tests/mocks/ holds shared mock data
```

Parallel v1 work: see [AGENTS.md](AGENTS.md) for who owns which files.

Permissions: `storage`, `alarms`, `notifications`, `sidePanel`, and host access to
`https://app.crowdmark.com/*` only. `tests/manifest.test.ts` fails if that changes.

## Refreshing fixtures when Crowdmark changes

Signs that Crowdmark changed: the popup shows "Markwise needs an update", deadlines stop
appearing, or a test against a new capture fails.

1. Capture fresh pages and JSON as described in [fixtures/README.md](fixtures/README.md) (save raw
   copies into the git-ignored `fixtures/_raw/`).
2. Scrub them:
   `node scripts/scrub-fixture.mjs fixtures/_raw/<file> fixtures/<file> --names "First Last,First,Last,userid" --ids "<student number>"`,
   then search each output for your name, userid, student number and classmates' names.
3. Replace the old fixture files (same names), run `npm test`, and fix the parser in
   `src/content/crowdmark/` that fails. Only that folder should need to change.
4. Update `fixtures/NOTES.md` and `fixtures/api/INDEX.md`.

**First open assignment (high priority):** capture it as `fixtures/assignment-unsubmitted.html`
(with one question uploaded and one empty), replace the guesses in `upload-page.ts`, point
`tests/upload-page.test.ts` and `tests/guard.test.ts` at the real file, and delete
`fixtures/assumed/`. Also note whether Crowdmark already warns about empty questions; if it does,
drop that check.

## Testing by hand

### Deadlines without live deadlines

Open `chrome://extensions`, click **service worker** on the Markwise card, and paste into its
console. This adds three fake assessments; the 1-hour reminder for the first fires in about a
minute:

```js
const t = Date.now(), iso = (ms) => new Date(t + ms).toISOString(), H = 3600e3;
const fake = (id, title, ms, submitted = false) => ({ id, slug: id, courseSlug: 'demo-101', courseName: 'DEMO 101',
  title, kind: 'ExamMaster::AtHome', due: iso(ms), submittedAt: submitted ? iso(-H) : null, gradedAt: null,
  url: 'https://app.crowdmark.com/student/courses', firstSeenAt: iso(0), lastSeenAt: iso(0) });
const { assessments = {} } = await chrome.storage.local.get('assessments');
await chrome.storage.local.set({ assessments: { ...assessments,
  'demo-1': fake('demo-1', 'Demo: due in 61 min', 61 * 60e3),
  'demo-2': fake('demo-2', 'Demo: due in 2 days', 48 * H),
  'demo-3': fake('demo-3', 'Demo: already submitted', 5 * H, true) } });
```

Remove them:

```js
const { assessments = {} } = await chrome.storage.local.get('assessments');
for (const k of Object.keys(assessments)) if (k.startsWith('demo-')) delete assessments[k];
await chrome.storage.local.set({ assessments });
```

### Receipts

Open a course page (Markwise collects a receipt for each submitted assignment; or click **Show
submission log** next to one), then open the popup → **Recent receipts**. No real "upload failed" entry has been seen yet, so the failure
warning is covered by unit tests only. To preview the red chip in the popup:

```js
const { receipts = {} } = await chrome.storage.local.get('receipts');
const id = Object.keys(receipts)[0];
receipts[id] = { ...receipts[id], status: 'failed', failures: [{ at: new Date().toISOString(), note: 'Upload failed' }] };
await chrome.storage.local.set({ receipts });
// reopen that log on the course page to restore the real receipt
```

### Submission Guard

On a real open assignment: add a blank page or a HEIC photo, leave a question empty, press
Submit. If nothing happens, the assumed selectors don't match; capture the page (see above).
Without an open assignment, `scripts/harness/` runs the real Guard code in a normal Chrome tab
against the assumed page.

### v1 features

The full checklist for each v1 feature on real Crowdmark, plus an MVP regression pass, is in
[docs/manual-test-checklist.md](docs/manual-test-checklist.md). Where Crowdmark's graded pages keep
scores, comments and page images: [docs/crowdmark-structure.md](docs/crowdmark-structure.md).

## Known limits

- Upload-page selectors (Guard, Smart Upload) are assumed until an open assignment is captured.
- No capture yet of a late penalty, bonus marks or an unmarked question on a released result;
  tests edit real fixtures to cover them.
- If the result JSON isn't seen (e.g. Crowdmark changes how it loads results), grades come from the
  page alone: a proctored test's per-question maximums are then stored as 0 (= unknown) and the
  release time is when Markwise first saw the grade.
- Archive's course download needs the browser to keep background tabs loading; very large
  assessments (over 40 MB as a PDF) are skipped and listed in "Not included.txt".
