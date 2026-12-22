# Contract change requests

Feature agents: you may **append** here (never edit others' entries). The integrator applies or
declines each one. Until then, work around it in your own files with mocks.

Format:

```
## <date> - <agent> - <short title>
File(s): <integrator-owned path(s)>
Change: <exactly what you need, e.g. a new field with its type and meaning>
Why: <what it unblocks>
Workaround in the meantime: <what you did instead>
Status: resolved (see Integrator decisions below)
```

---

<!-- Append requests below this line. -->


## 2026-12-21 - Agent A - Forward the graded result JSON on assessment pages
File(s): `src/content/main-world.iife.ts`
Change: in `wanted()`, also pass on `GET /api/v1/student/results/<uuid>` (path
`/^\/api\/v1\/student\/results\/[0-9a-f-]{36}$/i`) when the page is `/student/assessments/<slug>`.
Same `{__markwise: 1, kind: 'api-response', url, body}` message as today. No change to the
isolated content script is needed: `classifyApiUrl` ignores the URL, and the grades recorder
(`src/content/grades/recorder.ts`) listens for it only while the feature registry has it running,
i.e. only after the timed check said untimed. It re-checks the URL (`isStudentResultUrl`) and that
the JSON's exam-master is the page's slug before reading it.
Why: the DOM can't show two things the JSON has: the release time (`marks-sent-at`) and, on
proctored tests, each question's maximum. Without the JSON, a proctored test's questions are stored
with `outOf: 0` (= unknown) and `returnedAt` is when Markwise first saw the grade. The JSON also
assigns comments to questions exactly instead of by position on a shared page.
Caveat: the result request may finish before the timed-check metadata does. The recorder then
misses the message and records from the DOM; a later JSON fills in the gaps (merge keeps the best
of both). If you'd rather not lose it, buffer the last result message in `index.iife.ts` and hand
it to features on start (would need a `PageContext` or `start()` change).
Workaround in the meantime: DOM parsing (`parseGradedDom` in `graded.ts`); JSON path fully tested
against `fixtures/api/student-result-*.json`.
Status: resolved (see Integrator decisions below)


## 2026-12-21 - Agent A - `QuestionResult.outOf` unknown on proctored pages (DOM only)
File(s): `src/shared/types.ts`
Change: none required if the JSON request above is accepted. Otherwise consider
`outOf: number | null` (null = page doesn't show it).
Why: proctored graded pages show only points earned per question, never the maximum. Today the
DOM parser stores `0` and documents it as "unknown". Agents C and E: treat a question with
`outOf === 0` and a non-null `score` as "maximum unknown", not as a bonus. Assessment totals
(`GradedAssessment.outOf`) are always known.
Workaround in the meantime: `outOf: 0`; once the JSON is seen, the merge fills in the real value.
Status: resolved (see Integrator decisions below)


## 2026-12-21 - Agent A - Parser signatures gained an optional `result` argument (FYI, no action)
File(s): none (own file `src/content/crowdmark/graded.ts`)
Change: `parseGradedAssessment(doc, url, result?)` and `getGradedPageImages(doc, result?)` take an
optional result JSON body. The existing two/one-argument calls behave as agreed. Also new:
`parseStudentResult(body, url)`, `isStudentResultUrl(url)`, `assessmentIdFromUrl(url)`,
`isGradedPage(doc)`, `parseGradedPage(doc, url, result?)` (adds `source: 'json' | 'dom'`).
`getGradedPageImages` sizes are 0 without the JSON (the DOM has no pixel sizes).
`QuestionResult.pageRefs[n]` indexes `getGradedPageImages()[n - 1]`. Proctored cover pages come
before the first question and have `questionLabel: ''`. `NotImplementedError` is still exported
but never thrown.
Status: info

## 2026-12-21 - Agent B - Guard should ignore drops on the Smart Upload panel
File(s): src/content/guard/guard.ts
Change: in the Guard's `onDrop` (window, capture phase), return early when the event's
`composedPath()` contains the element with id `markwise-smart-upload-host` (exported as
`HOST_ID` from `src/content/smart-upload/panel.ts`; a string compare avoids importing it).
`change` events from the panel's own file picker don't need this: they aren't composed, so they
never leave the shadow root.
Why: drop events are composed, so a whole-assignment PDF dropped on the Smart Upload panel also
reaches the Guard, which treats it as an upload to no question. For a normal PDF it analyses the
whole file and its blank/rotated warnings show again in "Before you submit", even though that
file is never uploaded. For a PDF over 25 MB it calls `stopImmediatePropagation()` and opens
"Crowdmark may reject these files", so the panel never gets the file.
Placed parts are unaffected: Smart Upload sets them on Crowdmark's inputs and fires plain
`input`/`change` events, so the Guard checks each part as if the student had chosen it.
Workaround in the meantime: the panel's "Choose PDF" button is unaffected. Dropping works for
PDFs under 25 MB but may cause the extra warnings described above.
Status: resolved (see Integrator decisions below)

## 2026-12-21 - Agent B - Options toggle for Smart Upload
File(s): src/options/Options.tsx
Change: add the `smartUploadEnabled` switch ("Smart Upload: split one PDF across questions on
upload pages") now that the feature is implemented on v1-smart-upload.
Why: AGENTS.md says the integrator adds a feature's toggle once it ships.
Workaround in the meantime: none needed; it defaults to on.

## 2026-12-21 - Agent C - Let the student remove a course's recorded grades
File(s): AGENTS.md (storage table: `grades` is "written by Agent A only"), possibly src/shared/storage.ts
Change: Either (a) allow the Grade Tracker to delete `grades` entries for one course when the
student deletes that course in the popup, or (b) add a key `hiddenCourses?: string[]` (course
slugs) that the Grade Tracker writes and the popup uses to hide a course's card.
Why: "Delete course" can only remove the student's own `courseConfigs` entry today. A course with
recorded grades keeps its card, because those grades stay in `grades`.
Workaround in the meantime: Delete removes the course's weights, categories and edited marks.
For a course with grades, the confirm text says the recorded grades stay and the course stays
listed. A course set up with no grades yet is removed completely.
Status: resolved (see Integrator decisions below)

## 2026-12-21 - Agent D (Archive) - Register the assessment-page Archive feature
File(s): `src/content/features/index.ts`, `tests/feature-registry.test.ts`
Change: add `archiveAssessmentFeature` (exported from `src/content/archive/index.ts`, id `'archive'`,
`pages: ['assessment']`, `appliesTo` = untimed) to `FEATURES`. It shows "Download PDF" on a graded page,
and in a background job tab (see the next entry) builds the PDF and sends it back. It has the same id as
`archiveFeature`; the two never apply on the same page and `FeatureRunner` keys by id, so navigation
course ↔ assessment stops one and starts the other. Expected test changes: `ids(assessment)` →
`['grades', 'smart-upload', 'archive']`, proctored → `['grades', 'archive']`, and the settings-switch case
→ `['archive']`.
Why: the brief asks for "Download PDF" on graded assessments, and the course-wide archive needs the
content script in each job tab. The registry's timed check still gates it.
Workaround in the meantime: not registered; the course button works up to the first assessment, which
times out ("did not show a graded result in time").
Status: resolved (see Integrator decisions below)

## 2026-12-21 - Agent D (Archive) - Background tab runner for "Download all graded work" (option B2)
File(s): `src/background/index.ts`, `src/shared/messages.ts`
Change: in the background worker, call `registerArchiveTabRunner()` from
`src/content/archive/tab-runner.ts` once (it adds a `runtime.onMessage` and a `tabs.onRemoved`
listener). It opens ONE inactive tab at a time (`active: false`, next to the course tab) on
`https://app.crowdmark.com/student/assessments/<slug>` only, waits up to 90 s for that tab's PDF, then
closes it. Only Markwise's own Crowdmark content script may ask (`isFromCrowdmarkContentScript`). No new
permission: `tabs.create`/`tabs.remove`/`tabs.onRemoved` need none. Please also move the four message
types in `src/content/archive/messages.ts` (`markwise:archive-open|whoami|result|cancel`) into
`src/shared/messages.ts`, or keep them there.
Why: Crowdmark sends `X-Frame-Options: DENY` and `frame-ancestors 'none'` on every page (checked
2026-12-21 on /student/courses and an assessment page), so hidden iframes can't be used, and fetching the
page HTML gives an empty client-rendered shell. A real tab is a normal page load, so the existing timed check
runs there unchanged: on a timed or unconfirmed assessment Archive never starts and the job times out.
Workaround in the meantime: not wired; the course button reports "Markwise could not open it".
Status: resolved (see Integrator decisions below)

## 2026-12-21 - Agent D (Archive) - Privacy wording: page-image fetches and background tabs
File(s): `README.md`, `PRIVACY.md`, `STORE_LISTING.md`
Change: say that Archive (only when the student clicks a download button) (1) re-downloads the page
images the graded page is already showing, from `assets.crowdmark.com`, without cookies, one at a time,
never stored or sent anywhere; and (2) for a course download, opens the student's own graded assessments
one at a time in background tabs and closes them. Today both files say Markwise makes no requests of its own.
Why: AGENTS.md "Known constraints" 2 and 4.
Workaround in the meantime: none; code only fetches on a click.
Status: resolved (see Integrator decisions below)

## 2026-12-21 - Agent D (Archive) - Grader marks drawn over page images (request to Agent A)
File(s): `src/content/crowdmark/graded.ts`
Change: a parser for the marks Crowdmark draws OVER each page image (they are not in the image), e.g.
`getGradedPageMarks(doc): PageMark[][]` (one list per page, same order as `getGradedPageImages`), with
`PageMark` from `src/content/guard/compose.ts`: `{kind:'path', d, viewBoxWidth, colour}` from
`svg.freeform-annotations path` (viewBox `0 0 1000 <h>`; skip the `.delete-path` duplicates), and
`{kind:'comment', xPercent, yPercent, text}` from `.comment-annotations .cm-comment` (`left`/`top` % in
its style). Both are in `fixtures/assessment-graded-proctored.html` and `assignment-graded.html`.
Why: without it the PDF pages show clean scans. Comments are still on the cover (from
`QuestionResult.comments`). `composeGradedPdf` already draws marks when given.
Workaround in the meantime: no marks on page images.
Status: resolved (see Integrator decisions below)

## 2026-12-21 - Agent D (Archive) - Parsers called while the page renders
File(s): `src/content/crowdmark/graded.ts`
Change: Archive polls `parseGradedAssessment` / `getGradedPageImages` / `listCourseGradedAssessments`
about once a second (max 30-60 s) until the client-rendered page has its content. Please don't call
`reportParseFailure` for "not rendered yet / not a graded page" (return null quietly), or parseHealth
will flip to failing on every load.
Why: the page is client-rendered; the first reads always come too early.
Workaround in the meantime: none needed while the parsers are stubs.
Status: resolved (see Integrator decisions below)

## 2026-12-21 - Agent D (Archive) - Downloads API not used
File(s): none
Change: none. The brief said "save with the downloads API", but `downloads` isn't a permission
(AGENTS.md constraint 1, `tests/manifest.test.ts`). Archive saves with a blob URL and `<a download>`
(`src/content/archive/save.ts`, same method as `downloadFiles()`).
Status: info

---

## 2026-12-21 - Integrator decisions (v1)

| Request | Decision |
|---------|----------|
| A: forward the graded result JSON | **Done, stricter.** `main-world.iife.ts` holds result responses and posts them only when the grades recorder sends `{__markwise: 1, kind: 'request-results'}` (it does on start, i.e. after the timed check). Later results on that page are then posted directly. Fixes the timing race too. Tests: `tests/main-world.test.ts`. |
| A: `outOf` unknown on proctored pages | No type change: with the JSON, maximums are known. `0` stays the "unknown" fallback when only the DOM was read. |
| B: Guard ignores drops on the Smart Upload panel | **Done** (`SMART_UPLOAD_HOST_ID` in `guard.ts`). Placed parts still reach the Guard: `tests/guard-smart-upload.test.ts`. |
| B: options toggle | **Done**, with toggles for grades and Archive too. Options also counts recorded grades and comments. |
| C: remove a course's recorded grades | **Done, option (a).** "Delete course" in the Grades tab also deletes that course's `grades` entries, on the student's explicit confirm (`deleteCourse` in `src/popup/grades/index.tsx`). The recorder still never deletes. AGENTS.md storage table updated. |
| D: register `archiveAssessmentFeature` | **Done** (`features/index.ts`, registry test updated). |
| D: background tab runner | **Done** (`registerArchiveTabRunner()` in `src/background/index.ts`). Message types stay in `src/content/archive/messages.ts`. |
| D: privacy wording | **Done** in README, PRIVACY, STORE_LISTING. |
| D: grader marks over page images | **Done**: `getGradedPageMarks(doc)` in `graded.ts`, passed through `collect.ts` to `composeGradedPdf`. |
| D: parsers quiet while the page renders | Already so: not-yet-rendered and non-graded pages return null without `reportParseFailure`. |

