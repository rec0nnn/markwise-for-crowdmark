# Markwise for Crowdmark

A Chrome extension (Manifest V3) that keeps track of your Crowdmark deadlines, grades and
submissions. **Not affiliated with Crowdmark.**

![Markwise deadlines](store-assets/1-deadlines.png)

## Features

- **Deadlines**: every assessment you've seen, grouped Overdue / Today / This week / Later, with a
  toolbar badge and reminders before unsubmitted work is due.
- **Receipts**: a local record of each submission (times, files, MD5s), with a warning if the
  submission log shows a failed upload.
- **Submission Guard** (beta): before you submit, flags empty questions, blank pages and
  sideways or upside-down pages; converts HEIC photos and shrinks oversized files. You can always
  submit anyway.
- **Grades**: your own scores and grader comments, course averages from your syllabus weights,
  drop-lowest rules, "what if" marks and what you need on the final. Export to CSV or calendar.
- **Study**: the questions you lost marks on, with the grader's comments, and a printable mistake
  notebook.
- **Ask AI**: opens Claude or ChatGPT with a graded question, your score and the comments filled
  in. Markwise calls no AI itself.
- **Smart Upload** (beta): split one PDF across questions by page range, with thumbnails and
  rotation.
- **Archive**: download a graded assessment as a PDF, or all graded work for a course as a ZIP.

Nothing runs on timed assessments, and Markwise only ever reads your own data.

## Privacy

No server, no account, no analytics. Everything is stored in `chrome.storage.local`. Your work
leaves your computer only when you click **Ask AI**. Full policy: [PRIVACY.md](PRIVACY.md).

Permissions: `storage`, `alarms`, `notifications`, `sidePanel` and `https://app.crowdmark.com/*`.
Optional, asked for when needed: `scripting`, `outline.uwaterloo.ca` (syllabus links), `claude.ai`
and `chatgpt.com` (Ask AI auto-send).

## Development

Requires Node 20+.

```
npm install
npm test           # Vitest
npm run typecheck
npm run build      # dist/ and release/markwise-for-crowdmark-<version>.zip
```

Load it in Chrome: `chrome://extensions` → **Developer mode** → **Load unpacked** → `dist`.
After a rebuild, reload the extension card and refresh Crowdmark tabs. `npm run dev` hot-reloads
the side panel, settings and content scripts, but not the Guard or HEIC sandbox.

## How it works

`src/content/main-world.iife.ts` wraps the page's `fetch`/XHR and passes a copy of a short
allowlist of Crowdmark's JSON:API responses to the content script, which parses them
(`src/content/crowdmark/`) and stores the result. Markwise makes its own requests in only two
cases, both disclosed in the privacy policy:

- On a course page it fetches your own missing results and submission logs (at most 3 at a time,
  100 per visit). Turn off **Collect grades and receipts when I open a course** in settings to stop
  this.
- Archive fetches page images when you click a download button.

On an assessment page nothing starts until Crowdmark's metadata says it is untimed
(`src/content/features/registry.ts`). Timed, unknown or missing means nothing runs.

```
src/content/      content scripts; crowdmark/ holds every selector and parser
src/background/   service worker: badge, reminders, Archive tab runner
src/popup/        side panel (Preact)
src/options/      settings page
src/study/        printable mistake notebook
src/sandbox/      HEIC converter (sandboxed, needs eval)
src/shared/       types, storage, grade math, exports
fixtures/         scrubbed real Crowdmark responses the parsers are tested against
tests/            unit tests
```

## When Crowdmark changes

Capture fresh responses as described in [fixtures/README.md](fixtures/README.md), scrub them with
`scripts/scrub-fixture.mjs`, replace the old fixtures and fix whichever parser in
`src/content/crowdmark/` fails.

## Known limits

- The upload-page selectors used by the Guard and Smart Upload
  (`src/content/crowdmark/upload-page.ts`) are not yet confirmed on a real open assignment. If
  they don't match, both features do nothing.
- Manual checks on real Crowdmark: [docs/manual-test-checklist.md](docs/manual-test-checklist.md).
