# Markwise for Crowdmark

A Chrome extension (Manifest V3) for students that makes Crowdmark safer and faster: a deadline
hub, submission receipts, and a pre-submit check for empty questions, blank or sideways pages,
and files Crowdmark will reject.

**Not affiliated with Crowdmark.** Everything stays on your device: no server, no analytics, no
network requests of its own.

> Status: Phase 0 (scaffold). Features arrive phase by phase.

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

## Architecture

```
src/content/            content script on app.crowdmark.com (the only code that touches Crowdmark)
src/content/crowdmark/  every selector and page/JSON parser, nothing else
src/background/         service worker: alarms, notifications, badge (reads storage only)
src/popup/              toolbar popup, Preact (reads storage only)
src/shared/             types, storage helpers, date utilities
fixtures/               scrubbed real Crowdmark pages that parsers are tested against
scripts/                dev tooling (fixture scrubber)
tests/                  Vitest unit tests
```

## Fixtures

See [fixtures/README.md](fixtures/README.md) for how to capture and scrub Crowdmark pages.
