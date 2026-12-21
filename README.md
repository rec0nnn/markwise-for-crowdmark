# Markwise for Crowdmark

A Chrome extension (Manifest V3) that makes Crowdmark safer and faster for students:

- **Deadline Hub**: every deadline you've seen, grouped Overdue / Today / This week / Later, a
  toolbar badge, and reminders before unsubmitted work is due.
- **Submission Receipts**: a local record of each submission (times, files, MD5s) and a red
  warning if the submission log shows a failed upload.
- **Submission Guard** (beta): before you submit, flags questions with no pages, blank pages and
  sideways/upside-down PDF pages; before you upload, converts HEIC photos and shrinks oversized
  files. You can always submit anyway.

**Not affiliated with Crowdmark.** Everything stays on your device: no server, no analytics, no
network requests of its own. See [PRIVACY.md](PRIVACY.md).

![Markwise popup](docs/screenshots/popup-deadlines.png)
<!-- Screenshot/GIF placeholder: add images listed in docs/screenshots/README.md -->

> **Status.** Phases 0 to 4 are built. The Submission Guard's upload-page selectors are **assumed**
> (no open assignment was available to capture). They're isolated in
> `src/content/crowdmark/upload-page.ts` and must be checked on a real assignment. Until then the
> Guard simply does nothing if they don't match.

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

Settings: right-click the Markwise icon → **Options**, or **Settings** in the popup footer.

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
| `/api/v1/submission_logs/<uuid>` | course page, "Show submission log" | receipts, upload failures |
| `/api/v2/student/assignments?filter[exam-master-slug]=…` | assessment pages | **only** `is-timed-enabled`, `timed-hours`, `timed-minutes` and type, to decide if the Guard may run |

**Timed assessments:** the Guard loads only after that last response says the assessment is
`ExamMaster::AtHome` and not timed. If it's timed, unknown or missing, nothing runs and nothing
else on the page is read. Nothing from assessment pages is ever stored.

## Architecture

```
src/content/            content scripts on app.crowdmark.com (the only code that touches Crowdmark)
  main-world.iife.ts      page-world fetch/XHR hook (copies allowlisted JSON; no requests)
  index.iife.ts           isolated content script: parse, store, start/stop the Guard and v1 features
  features/               v1 feature registry: timed-assessment gate, start/stop, lazy bundles
  grades/ smart-upload/ archive/   v1 content features (stubs; see AGENTS.md)
  crowdmark/              EVERY selector and page/JSON parser, nothing else
    api.ts                  course list, course page, assignment list (fixture-tested)
    submission-log.ts       submission log -> receipt (fixture-tested)
    assessment.ts           assessment metadata -> timed? (fixture-tested)
    upload-page.ts          upload screen: ASSUMED selectors (see below)
    graded.ts               graded page / graded course list (v1 stubs)
  guard/                  Submission Guard, built as a separate lazy bundle (dist/guard/guard.js)
    checks.ts               pure checks: blank threshold, text orientation, file limits
    analyze.ts / pdf.ts     pdf.js + canvas page analysis
    convert.ts              HEIC->JPG (via sandbox), shrink images, compress PDFs, DataTransfer
    modal.ts / guard.ts     dialog and event handling
  ui/banner.ts            small in-page notice (shadow DOM)
src/sandbox/            HEIC converter page (sandboxed, since heic2any needs eval)
src/background/         service worker: badge, reminder alarms, notifications (no Crowdmark access)
src/popup/              toolbar popup (Preact): tabs Deadlines / Grades / Study
src/study/              printable mistake notebook page (v1 stub)
src/options/            settings page (Preact)
src/shared/             types, storage (+ migrations.ts), messages, settings, dates, deadline logic, merging
fixtures/               scrubbed real Crowdmark responses/pages that parsers are tested against
fixtures/assumed/       hand-written stand-in for the upload page (NOT real)
scripts/                fixture scrubber, icon generator, manifest finaliser, zip, Guard harness
tests/                  Vitest unit tests; tests/mocks/ holds shared mock data
```

Parallel v1 work: see [AGENTS.md](AGENTS.md) for who owns which files.

Permissions: `storage`, `alarms`, `notifications`, and host access to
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

On a course page, click **Show submission log** next to a submitted assignment, then open the
popup → **Recent receipts**. No real "upload failed" entry has been seen yet, so the failure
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

## Not in this build

Smart Upload, Grade Tracker, Archive and Study Tools are in progress for v1: their registration,
types, storage keys and popup tabs exist as stubs (see [AGENTS.md](AGENTS.md)). The parsers
already expose some of what they'll need (e.g. `exam-pages` and scores in
`fixtures/api/student-result-w3.json`; receipts already record file/question mapping).
