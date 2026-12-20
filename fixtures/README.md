# Fixtures: real Crowdmark pages

Markwise's parsers are written and tested against real pages, not guesses. The files here are
those pages, captured by hand and scrubbed of personal info.

**Never capture during a live timed assessment, test or exam.** Don't open DevTools while one is
running. For timed assessments, capture only the page *before* you start, or a practice/ungraded
one, or just write notes (see step 7).

## Folder layout

```
fixtures/
  _raw/                         <- paste raw captures here first (git-ignored, never committed)
  course-list.html
  course.html
  assignment-unsubmitted.html
  assignment-submitted.html
  assignment-graded.html
  submission-log.html           <- only if the log is a separate page/panel (see step 5)
  api/                          <- JSON responses from the Network tab
    <short-name>.json
  api/INDEX.md                  <- one line per JSON file: which page loaded it, method, URL path
  timed-assessment.html         <- optional; or timed-assessment.md with notes
```

## One-time setup

1. Sign in to https://app.crowdmark.com in Chrome.
2. Create the folder `fixtures/_raw/` (it's git-ignored).

## How to save a page's HTML

1. Open the page and wait until it has fully loaded (spinners gone, the list visible).
2. Press **F12** (or right-click → **Inspect**) to open DevTools, then click the **Elements** tab.
3. Scroll to the very top of the Elements tree and **right-click the `<html>` line** →
   **Copy** → **Copy outerHTML**.
4. Paste into a new file in `fixtures/_raw/`, e.g. `fixtures/_raw/course-list.html`, and save
   as UTF-8.

Copy outerHTML gives the page *as rendered*, which is what the content script sees. (Ctrl+S /
"Save page as" gives the original source, which for a JavaScript-heavy app may be nearly empty,
so don't use it.)

## How to save JSON responses

1. Open DevTools → **Network** tab. Tick **Preserve log**. Click the **Fetch/XHR** filter.
2. Reload the page (Ctrl+R) so every request is recorded.
3. Click each request in the list and look at its **Response** (or **Preview**) tab. Keep any
   that contain assessment titles, due dates, submission statuses, scores, or upload/page info.
4. For each one you keep: right-click the request → **Copy** → **Copy response**, and paste into
   `fixtures/_raw/api/<short-name>.json` (e.g. `course-assessments.json`).
5. In `fixtures/api/INDEX.md`, add one line per file:
   `course-assessments.json - loaded by the course page - GET /api/... (path only, scrub ids if you like)`
   Leave out query strings that contain tokens. Do not copy request headers or cookies.

We only use these to learn what data the page *already* loads. Markwise will never call these
endpoints itself.

## What to capture

| # | File | Page |
|---|------|------|
| 1 | `course-list.html` + JSON | The page listing your courses (the dashboard you land on after sign-in). |
| 2 | `course.html` + JSON | One course page that lists its assessments with due dates. Ideally a course that has a mix of upcoming, submitted and graded work. |
| 3 | `assignment-unsubmitted.html` + JSON | An assignment you have **not** submitted yet, open to the upload screen where each question has its upload area. If you can, upload a page to one question only (don't submit) so both "has pages" and "empty" question states are in the capture. |
| 4 | `assignment-submitted.html` + JSON | An assignment you've submitted but that isn't graded yet. |
| 5 | `submission-log.html` | The submission activity log for a submitted assignment (the list with entries like upload / processing events). If it opens as a panel or dialog on the submitted page, open it first, then capture the whole page as `assignment-submitted-with-log.html` instead. |
| 6 | `assignment-graded.html` + JSON | A graded assignment showing your score. |
| 7 | `timed-assessment.html` | **Optional.** The landing page of a timed assessment *before* you press start (or a practice one). If you can't get one, write `timed-assessment.md` describing: the URL pattern (replace ids with `<id>`), any wording like "Timed", "Duration", "Start", a countdown, and how it looks different on the course list. |

Also helpful (notes only, in a file `fixtures/NOTES.md`):
- The exact wording Crowdmark shows if you try to submit with a question left empty (does it warn
  you at all?).
- The exact wording of the submission log entries you see, e.g. "Submission processing completed",
  "Upload failed".
- Whether due dates on the page show a timezone.

## Scrubbing personal info (required before committing)

Run the scrubber on each raw file, giving it your name variants and student number:

```
node scripts/scrub-fixture.mjs fixtures/_raw/course.html fixtures/course.html --names "Jane Doe,Jane,Doe,jdoe" --ids "20871234"
node scripts/scrub-fixture.mjs fixtures/_raw/api/course-assessments.json fixtures/api/course-assessments.json --names "Jane Doe,Jane,Doe,jdoe" --ids "20871234"
```

It replaces emails, the names/ids you give it, 8-digit student-number-shaped numbers, CSRF
tokens, bearer tokens, JWTs and JSON fields named like `*token*`/`*session*`/`*secret*`.

Then **check by hand**: open each output and search (Ctrl+F) for your first name, last name,
WatIAM userid and student number. Also look for classmates' or TAs' names (e.g. in grader
comments) and add them to `--names`. Course codes, assessment titles and due dates should stay:
the parsers need them.
