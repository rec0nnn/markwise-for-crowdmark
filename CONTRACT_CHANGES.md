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
Status: open
```

---

<!-- Append requests below this line. -->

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
Status: open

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
Status: open

## 2026-12-21 - Agent D (Archive) - Privacy wording: page-image fetches and background tabs
File(s): `README.md`, `PRIVACY.md`, `STORE_LISTING.md`
Change: say that Archive (only when the student clicks a download button) (1) re-downloads the page
images the graded page is already showing, from `assets.crowdmark.com`, without cookies, one at a time,
never stored or sent anywhere; and (2) for a course download, opens the student's own graded assessments
one at a time in background tabs and closes them. Today both files say Markwise makes no requests of its own.
Why: AGENTS.md "Known constraints" 2 and 4.
Workaround in the meantime: none; code only fetches on a click.
Status: open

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
Status: open

## 2026-12-21 - Agent D (Archive) - Parsers called while the page renders
File(s): `src/content/crowdmark/graded.ts`
Change: Archive polls `parseGradedAssessment` / `getGradedPageImages` / `listCourseGradedAssessments`
about once a second (max 30-60 s) until the client-rendered page has its content. Please don't call
`reportParseFailure` for "not rendered yet / not a graded page" (return null quietly), or parseHealth
will flip to failing on every load.
Why: the page is client-rendered; the first reads always come too early.
Workaround in the meantime: none needed while the parsers are stubs.
Status: open

## 2026-12-21 - Agent D (Archive) - Downloads API not used
File(s): none
Change: none. The brief said "save with the downloads API", but `downloads` isn't a permission
(AGENTS.md constraint 1, `tests/manifest.test.ts`). Archive saves with a blob URL and `<a download>`
(`src/content/archive/save.ts`, same method as `downloadFiles()`).
Status: info
