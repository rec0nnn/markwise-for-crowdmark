# Markwise for Crowdmark

A Chrome extension (Manifest V3) for students that keeps track of Crowdmark deadlines, grades and
submissions, and catches common upload mistakes before you submit. **Not affiliated with
Crowdmark.**

[Download here](https://chromewebstore.google.com/detail/markwise-for-crowdmark/ojkgbjffhgkdpgddmimhgbihnndkgido?hl=en&authuser=0&pli=1)

![Markwise deadlines](store-assets/1-deadlines.png)

## Features

| Feature | What it does |
|---------|--------------|
| **Deadlines** | Every assessment you've seen, grouped Overdue / Today / This week / Later. Toolbar badge and notifications before unsubmitted work is due. |
| **Receipts** | A local record of each submission (times, files, MD5s). Warns if the submission log shows a failed upload. |
| **Submission Guard** (beta) | Before you submit: flags empty questions, blank pages and sideways or upside-down PDF pages. Before you upload: converts HEIC photos and shrinks oversized files. You can always submit anyway. |
| **Grades** | Your scores and grader comments, recorded when you open a course or graded assessment. Course averages from syllabus weights (read from the PDF, a Waterloo outline link, or entered by hand), drop-lowest rules, "what if" marks and what you need on the final. Export to CSV or `.ics`. |
| **Study** | The questions you lost marks on, with the grader's comments, and a printable mistake notebook. |
| **Ask AI** | Opens Claude or ChatGPT with a graded question, your score and the comments filled in, and your pages on the clipboard. Optionally attaches and sends them for you. Markwise calls no AI itself. |
| **Smart Upload** (beta) | Split one PDF across questions by page range, with thumbnails and rotation. Every part goes through the Guard. |
| **Archive** | Download a graded assessment as a PDF (your pages, the grader's marks and a cover page), or all graded work for a course as a ZIP. |

Markwise lives in Chrome's side panel: click the toolbar icon to open it. Settings are under
**Settings** in the panel footer or right-click → **Options**.

## Privacy and safety rules

These are enforced in code and covered by tests:

- **No server.** Everything is stored in `chrome.storage.local`. No analytics, tracking or ads.
- **Your data only.** Markwise never reads or shows other students' data.
- **Nothing on timed assessments.** On an assessment page no feature starts until Crowdmark's own
  metadata says it is untimed. Timed, unknown or missing means nothing runs.
- **Your work leaves your computer only when you click Ask AI.**

Required permissions are `storage`, `alarms`, `notifications`, `sidePanel` and
`https://app.crowdmark.com/*`. Optional permissions, requested only when you turn the feature on,
are `scripting`, `outline.uwaterloo.ca` (syllabus links), `claude.ai` and `chatgpt.com` (Ask AI
auto-send). `tests/manifest.test.ts` fails if the manifest asks for anything else.

Full policy: [PRIVACY.md](PRIVACY.md).

## Getting started

Requires Node 20+.

```
npm install
npm run build
```

Then open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked** and choose
`dist/`. After a rebuild, click the reload arrow on the Markwise card and refresh any Crowdmark
tabs.

| Command | Purpose |
|---------|---------|
| `npm test` | Unit tests (Vitest + jsdom) |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run build` | Full build into `dist/` plus `release/markwise-for-crowdmark-<version>.zip` |
| `npm run dev` | Hot reload for the side panel, settings and content scripts (not the lazy bundles or sandbox) |
| `npm run preview:ui` | Side panel and components in a normal browser tab with demo data |

### Build output

`npm run build` runs several Vite builds:

1. The main extension via CRXJS (`vite.config.ts`, manifest in `manifest.config.ts`).
2. Lazily loaded bundles, injected only on pages that need them: `guard/` (`vite.guard.config.ts`)
   and `smart-upload/`, `archive/`, `ask-ai/` (`vite.lazy.config.ts`).
3. The HEIC converter sandbox page (`vite.sandbox.config.ts`). `heic2any` needs `eval`, which MV3
   only allows in a sandboxed page.
4. `scripts/finalize-manifest.mjs` adds `web_accessible_resources` and `sandbox` entries, then
   `scripts/zip.mjs` packages the release zip for the Chrome Web Store.

Listing text, screenshots and the submission checklist are in [STORE_LISTING.md](STORE_LISTING.md)
and `store-assets/`.

## How it reads Crowdmark

Crowdmark is an Ember app that loads JSON:API data from `/api/v2/...` and `/api/v1/...`.
Markwise reads those responses rather than scraping the page:

1. `src/content/main-world.iife.ts` runs in the page's JavaScript world at `document_start` and
   wraps `fetch` and XHR. For a short allowlist of URLs it posts a copy of the response body to
   the content script. Requests and responses pass through unchanged.
2. `src/content/index.iife.ts`, the isolated content script, checks each URL again, parses it with
   `src/content/crowdmark/` and writes to storage.
3. Graded results are held in the page-world hook and released only after the timed check passes
   (`src/content/features/registry.ts`).

Markwise makes its own requests in two cases:

- **Course pages** (`src/content/collect/`): it compares the course's assignment list with storage
  and fetches your own missing or outdated results and submission logs, after running the timed
  check for each assessment. At most 3 requests in flight with a short random pause, 100 per
  visit, using your existing session. It stops on 401/403/429, when you leave the page, or if you
  turn off **Collect grades and receipts when I open a course**.
- **Archive**, when you click a download button: page images from `assets.crowdmark.com`, and for
  a course download, each graded assessment opened one at a time in a background tab.

## Project layout

```
src/
  content/            everything that runs on app.crowdmark.com
    crowdmark/          every selector and page/JSON parser, and nothing else
    features/           timed-assessment gate and loading of lazy bundles
    collect/            course-page collector
    grades/             grade recording (merges, never deletes)
    guard/              Submission Guard: pdf.js analysis, conversion, splitting, PDF composing
    smart-upload/       Smart Upload UI
    archive/            graded PDFs and course ZIPs
  background/         service worker: badge, reminder alarms, notifications, Archive tab runner
  popup/              side panel (Preact): Deadlines, Grades and Study tabs
  options/            settings page
  study/              printable mistake notebook
  sandbox/            HEIC converter page
  shared/             types, storage and migrations, settings, dates, grade math, CSV/.ics export
fixtures/             scrubbed real Crowdmark pages and API responses
  assumed/              hand-written stand-in for the upload page (not real)
scripts/              icon generator, fixture scrubber, manifest finaliser, zip, Guard harness, UI preview
tests/                unit tests; tests/mocks/ holds shared mock data
docs/                 Crowdmark page structure notes and the manual test checklist
```

Selectors and parsers are isolated in `src/content/crowdmark/` so that when Crowdmark changes,
that's the only folder that should need to change.

## Testing

- **Unit tests** run the parsers against the real, scrubbed responses in `fixtures/`, plus the
  grade math, merging, storage migrations, the timed gate and the manifest.
- **Guard harness** (`scripts/harness/`): runs the real Guard in an ordinary Chrome tab against
  the assumed upload page. See [scripts/harness/README.md](scripts/harness/README.md).
- **Manual checks** on real Crowdmark: [docs/manual-test-checklist.md](docs/manual-test-checklist.md).

To try reminders without real deadlines, add fake entries to the `assessments` key in
`chrome.storage.local` from the service worker console (`chrome://extensions` → **service
worker** on the Markwise card).

## When Crowdmark changes

Signs: the panel says "Markwise couldn't read part of Crowdmark", deadlines stop appearing, or a parser test fails
on a new capture.

1. Capture fresh pages and JSON as described in [fixtures/README.md](fixtures/README.md), into the
   git-ignored `fixtures/_raw/`.
2. Scrub them:
   `node scripts/scrub-fixture.mjs fixtures/_raw/<file> fixtures/<file> --names "First Last,First,Last,userid" --ids "<student number>"`,
   then search the output for any remaining names or IDs.
3. Replace the old fixtures, run `npm test`, and fix whichever parser fails.
4. Update `fixtures/NOTES.md` and `fixtures/api/INDEX.md`.

## Known limits

- The upload-page selectors used by the Guard and Smart Upload
  (`src/content/crowdmark/upload-page.ts`) haven't been confirmed on a real open assignment yet.
  If they don't match, both features do nothing. Capturing one as
  `fixtures/assignment-unsubmitted.html` and replacing `fixtures/assumed/` is the top priority.
- A failed-upload entry in a submission log, late penalties, bonus marks and unmarked questions
  haven't been seen in a real capture; tests cover them with edited fixtures.
- If the result JSON isn't seen, grades come from the page alone, so some per-question maximums
  may be unknown.
- Archive's course download needs Chrome to keep background tabs loading. Assessments over 40 MB
  as a PDF are skipped and listed in `Not included.txt`.
