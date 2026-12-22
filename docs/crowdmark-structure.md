# Crowdmark page structure

Notes on where Markwise finds things on Crowdmark's student pages. Every selector here comes from
a saved page in `fixtures/` (see `fixtures/NOTES.md` for how and when each was captured). The code
that uses them lives in `src/content/crowdmark/`.

## Graded pages

URL: `https://app.crowdmark.com/student/assessments/<exam-master-slug>`. The slug is the
`AssessmentId`. Once marks are released, the assessment page shows a result view. Captures:

- `fixtures/assignment-graded.html` + `fixtures/api/student-result-w3.json`: at-home assignment
  (`ExamMaster::AtHome`, MATH 135 W3), one comment.
- `fixtures/assessment-graded-proctored.html` + `fixtures/api/student-result-cs135-midterm.json`:
  proctored test (`ExamMaster::Proctored`, scanned in person, CS 135 Midterm), 16 comments,
  multiple choice, "Not graded" pages.

Parsers: `src/content/crowdmark/graded.ts` (`parseGradedAssessment`, `getGradedPageImages`,
`listCourseGradedAssessments`, `parseStudentResult`).

### Source 1 (preferred): the result JSON

The page loads `GET /api/v1/student/results/<uuid>`, a JSON:API document. On a graded page
Markwise does not request it. `main-world.iife.ts` holds a copy of the response and posts it to the content script only
when the grades recorder asks, which happens only after the timed check has cleared the page.

Since 1.1 the course-page collector (`src/content/collect/`) requests the same document itself, at
`/api/v1/student/results/<score-uuid>`: `score-uuid` is on each assignment in the course list
(`fixtures/api/student-assignments-*.json`) and equals the result document's `data.id`. It runs the
timed check for that assessment first and parses the body with the same `parseStudentResult`.

| What | Where |
|------|-------|
| Assessment | `data` (type `exams`) → `relationships.exam-master.data.id` = slug |
| Total (after late penalty) | `data.attributes["total-after-penalty"]` (string, e.g. `"29.5"`); also `total`, `penalty` |
| Maximum | `included[type=exam-masters].attributes["total-points"]` (`"30.0"`) |
| Title, kind | `exam-masters.attributes.title`, `.type` (`ExamMaster::AtHome` / `ExamMaster::Proctored`) |
| Course | `exam-masters.relationships.course.data.id` (slug); name in `included[type=courses]` |
| Marks released | `exam-masters.attributes["marks-sent-at"]` (ISO UTC) |
| Questions, in order | `data.relationships.exam-questions.data` → `included[type=exam-questions]` (`label`, `sequence`) |
| Points earned | the evaluation named by `exam-questions.attributes["primary-evaluation-id"]`: `included[type=evaluations].attributes.points` (`state: "marked"`). Multiple choice has both an evaluation (the total, `16.0`) and an `included[type=multiple-choice-grading]` with the same id whose `attributes.grades` holds points per item (`{"0":0,"2":2,…,"17":null}`) |
| Question maximum | `included[type=exam-master-questions].attributes.points` via `exam-questions.relationships.exam-master-question`. **Not** `exam-questions.attributes.points`: on the Midterm that is the points earned (`"3.5"` for a 6-point question). |
| Comments | `included[type=annotations]` with `attributes.type = "CommentAnnotation"`: text in `attributes.metadata.text`, position in `metadata.x/y` (% of the page), signed point change in `attributes.points` (`-0.5`, `3.0`, or `null`), question in `relationships.exam-question`, page in `relationships.exam-page`. Other annotation types (`PreformedAnnotation` ticks, freeform ink) have no text. |
| Pages | `included[type=exam-pages]`: `number`, `width`, `height`, `url` (signed, expiring CloudFront link to `assets.crowdmark.com/.../exam_pages/<id>`), `uploaded`. Not sorted in the document; the page shows them by `number`. |
| Page of a question | at-home: `exam-questions.relationships.anchored-to-exam-page`; proctored: `exam-master-questions.relationships.exam-master-page`, matched to the `exam-pages` with the same `exam-master-page`. A question runs from that page up to the next question's start page. |
| "Not graded" pages | proctored tests list leftover pages as questions labelled `Page 15` etc., with maximum `0.0`, no evaluation and `primary-evaluation-id: null`. Markwise skips them. |

Seen but not relied on: `data.attributes.marked` is `false` on the (graded) Midterm.

### Source 2 (fallback): the rendered page

Everything is inside `.cm-score`.

| What | Selector | Notes |
|------|----------|-------|
| Graded view present | `.cm-score .total-score__total-points` | absent on upload pages and while the page is still rendering |
| Title | `.cm-score header h1` | `W3`, `Fall 2026 CS 135 Midterm` |
| Course slug | `a.cm-assignment__header-back-link[href]` ("Back to course"), or breadcrumb `a.breadcrumb--course-name` | `/student/courses/<course-slug>` |
| Total | `.total-score__total-points` | `(29.5/30)`, the number in a `<span>`; percentage in `.total-score__score-percentage` |
| Pages, in order | `.score-view__page-container` | one per page image |
| Page image | `.score-view__page img.cm-aspect-img`, or `img.cm-multiple-choice__scan` on a multiple-choice page | `src` is the signed `exam_pages` URL; no size attributes, only an aspect ratio in the wrapper's `padding-bottom` |
| Question (at-home) | `.score-view__assigned-question` in the container where the question starts: `h3.question-label` (`Q1(a)`), `.score-view__points-indicator` (`4.5 / 5`, with `&nbsp;`) | later containers without one belong to the same question |
| Question (proctored) | `.page__question-anchor` in the container: `.cm-label` (`Q2`, `Q3a`, `MC p1`), `.cm-points` (earned only, e.g. `3.5`), class `has-score` or `not-graded` (`.cm-points` = "Not graded") | **no maximum per question**; positioned with `style="top: 29.9%"`; two anchors can share a page (Q4a, Q4b) |
| Comments | `.comment-annotations .cm-comment` in the page: text in `.processed-text`, points in `.comment__preview-points` (`.neg` holds a Unicode minus `−`) | positioned with `style="top: …%"`, in no particular order; on a shared page a comment belongs to the last question anchor above it |
| Multiple choice | `.cm-multiple-choice__row` fieldsets with `legend` "Question 1", `.question-points__points-received`, bubbles with `is-response` / `is-answer` | Markwise records only the `MC p1` total |
| Page actions | `.score-view__actions`: Print, Shareable link, Hide feedback | no download button |

What the DOM can't give: the release time (Markwise records the time it first saw the grade)
and, on proctored pages, each question's maximum (recorded as `0` until the JSON is seen).

### Page numbers

`QuestionResult.pageRefs` are 1-based positions on the graded page, the same order as
`getGradedPageImages()` (`pageRefs` value `n` is `images[n - 1]`). On the Midterm the six cover
pages come first, so `Q2` is page 7 (Crowdmark's own page `number` is 8 there). Image URLs are
never stored.

### Course page (graded list)

`/student/courses/<course-slug>`: `table.student-assessment-list__table` per section (Tests,
Assignments). Row cells: title link `a[href="/student/assessments/<slug>"]`, then due date /
status, and last the score `<strong class="u-success-text">98%</strong>`. A row counts as graded
when the last cell is a percentage. No fixture has an ungraded row yet.

### Not captured yet

- A late penalty and bonus marks (score above the maximum): tests edit the real fixtures.
- An unmarked question on a released result: tests assume `- / 1` on the page and no evaluation in
  the JSON.
- What "Hide feedback" removes from the DOM. The recorder keeps earlier comments if a later parse
  finds none.

### Multiple choice on scanned tests

The whole multiple-choice part is one question (e.g. `MC p1`, 34 points) whose only page is the
bubble sheet (`img.cm-multiple-choice__scan`; `exam-pages` with `is-omr: true`). Per question,
the graded page has one `fieldset.cm-multiple-choice__row` (`is-correct` / `is-incorrect`) with
`legend` "Question N", `.question-points__points-received`, and five bubbles whose `input` has
`is-response` (bubbled) or `is-answer` (answer key); the letter is in `.bubble-label__text`.
Rows without an `is-answer` bubble are unused. The JSON has the same in `exam-questions`
(`omr-answer-key`), `evaluations` (`omr-results`) and `multiple-choice-grading` (`grades`).
`getMultipleChoiceResults()` reads the DOM rows.

Nothing links an MC question to the booklet page it is printed on: those pages belong to no
question (in the Midterm, pages 2 to 6, labelled "" before Q2). Ask AI guesses the page from the
question's order and lets the student pick it (`mcPages` in storage).
