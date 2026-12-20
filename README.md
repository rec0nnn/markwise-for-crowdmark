# Markwise for Crowdmark

A Chrome extension (Manifest V3) for students that makes Crowdmark safer and faster: a deadline
hub, submission receipts, and a pre-submit check for empty questions, blank or sideways pages,
and files Crowdmark will reject.

**Not affiliated with Crowdmark.** Everything stays on your device: no server, no analytics, no
network requests of its own.

> Status: Phase 3 (Submission Guard) built. Its upload-page selectors are **assumed** until a real
> open assignment can be captured (see `src/content/crowdmark/upload-page.ts`). Features arrive phase by phase.

## How it reads Crowdmark

A tiny page-world script (`src/content/main-world.iife.ts`) wraps the page's `fetch`/XHR and
passes a *copy* of a few student API responses (course list, course page, per-course assignment
list, and the submission log the course page loads when you click "Show submission log") to the
content script. Markwise makes no requests of its own. It ignores everything on
individual assessment pages, so timed tests are never read.

## Setup

Requires Node 20+.

```
npm install
npm run build      # outputs dist/
npm test
```

### Load it in Chrome (unpacked)

1. Run `npm run build`.
2. Open `chrome://extensions`.
3. Turn on **Developer mode** (top right).
4. Click **Load unpacked** and choose the `dist` folder in this project.
5. Pin Markwise from the puzzle-piece menu so the icon shows in the toolbar.

After a rebuild, click the circular reload arrow on the Markwise card in `chrome://extensions`,
then reload any open Crowdmark tab.

For live development, `npm run dev` and load `dist` the same way; CRXJS reloads on save.

### Testing the Deadline Hub without live deadlines

Between terms there is nothing due. To see the popup, badge and reminders working, open
`chrome://extensions`, click **service worker** on the Markwise card, and paste this into its
console. It adds three fake assessments (one due in 61 minutes, so the 1-hour reminder fires in
about a minute):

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

Remove them afterwards:

```js
const { assessments = {} } = await chrome.storage.local.get('assessments');
for (const k of Object.keys(assessments)) if (k.startsWith('demo-')) delete assessments[k];
await chrome.storage.local.set({ assessments });
```

### Testing receipts

1. On a Crowdmark course page, click **Show submission log** next to a submitted assignment.
2. Open the Markwise popup: **Recent receipts** lists it with its status. Click it to see the
   submitted files and their MD5s (hover an MD5 for the full hash).

There is no real "upload failed" log entry to test against yet, so the red page warning and the
notification (both triggered when the content script reads a failed log) can't be tried by hand
until one happens. Their logic is covered by unit tests. To preview the popup's red
"Upload failed" chip, paste this into the Markwise service worker console:

```js
const { receipts = {} } = await chrome.storage.local.get('receipts');
const id = Object.keys(receipts)[0];
receipts[id] = { ...receipts[id], status: 'failed', failures: [{ at: new Date().toISOString(), note: 'Upload failed' }] };
await chrome.storage.local.set({ receipts });
// then reopen that log on the course page to get a fresh, real copy back
```

### Testing the Submission Guard

Crowdmark has no open assignments between terms, so the Guard can't be tried on the real site
yet. `scripts/harness/` runs the real Guard code (pdf.js, pixel checks, DataTransfer) in a
normal Chrome tab against the assumed upload page; see its README.

When an assignment is open: open it, add a blank page or a HEIC photo to a question, leave
another question empty, and press Submit. If the Guard does nothing at all, the assumed selectors
don't match; capture the page (fixtures/README.md) so they can be fixed.

## Architecture

```
src/content/            content script on app.crowdmark.com (the only code that touches Crowdmark)
src/content/crowdmark/  every selector and page/JSON parser, nothing else
src/content/guard/      Submission Guard (lazy bundle): checks, pdf.js, dialog
src/sandbox/            HEIC -> JPG converter page (sandboxed: heic2any needs eval)
src/background/         service worker: alarms, notifications, badge (reads storage only)
src/popup/              toolbar popup, Preact (reads storage only)
src/shared/             types, storage helpers, date utilities
fixtures/               scrubbed real Crowdmark pages that parsers are tested against
scripts/                dev tooling (fixture scrubber)
tests/                  Vitest unit tests
```

## Fixtures

See [fixtures/README.md](fixtures/README.md) for how to capture and scrub Crowdmark pages.
