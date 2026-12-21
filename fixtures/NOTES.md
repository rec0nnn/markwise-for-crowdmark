# Fixture notes (Phase 0 findings)

Captured 2026-12-20. Term was over, so every assessment is graded.

## What we have / what's missing

| Wanted | Status |
|--------|--------|
| Course list | `course-list.html`, `api/student-courses.json` |
| Course page | `course.html`, `api/student-assignments-*.json` (3 courses) |
| Submission log | `course-with-submission-log.html` (panel open, file details on), `api/submission-log-*.json` |
| Graded assignment | `assignment-graded.html`, `api/assessment-w3.json`, `api/student-result-w3.json` |
| Unsubmitted assignment (upload screen) | **missing**: no open assignments. Capture next term. |
| Submitted, not yet graded | **missing**: same reason. |
| Timed assessment | **missing**: none in this account. Detection field found anyway (below). |

## Assessment types seen
- `ExamMaster::AtHome`: student-uploaded assignment; has `due`, `submitted-at`, group support.
- `ExamMaster::Proctored`: in-person, scanned by staff; `due` and `submitted-at` are null.

## Where things live (JSON, preferred over DOM)
- **Due date**: `assignments[].attributes.due`, ISO UTC (e.g. `2026-09-30T20:05:59.000Z`). The course page
  renders it as `Wed, Sep 30, 2026 4:05 PM (Eastern Daylight Time)`.
- **Submitted**: `assignments[].attributes["submitted-at"]` (null = not submitted).
- **Graded**: `assignments[].attributes["marks-sent-at"]`; score as `normalized-points` (0..1).
- **Title/type**: `included[type=exam-masters].attributes.title/type`, joined via `relationships.exam-master`.
- **Course**: the `filter[course]=<slug>` of the request; names from `/api/v2/student/courses`.
- **Assessment URL**: `/student/assessments/<exam-master-slug>` (exam-master `id`).
- **Late penalty**: `penalty-period`, `penalty-value`, `penalty-override`.
- **Timed**: exam-master `is-timed-enabled` (null/false here), `timed-hours`, `timed-minutes`, loaded on the
  assessment page. This is the planned timed-assessment check; it needs a real timed example to confirm the
  value when enabled.
- **Submission log**: `/api/v1/submission_logs/<assignment-uuid>` -> `{events:[{type, note, created_at, ...}]}`.
  Event types seen: `loaded_assignment`, `answer_updated`, `uploading_files_complete`, `page_removed`,
  `submit_clicked`, `submission_time_logged`, `submission_processing_complete`, `changed_groups`.
  Upload notes look like `Uploaded 1 page to Q1(a): q1parta.png::MD5::<md5>`.
  No `Upload failed` event seen yet; its exact type is unknown. Markwise currently treats any event
  whose type contains "fail" or whose note says "upload failed" as a failure
  (`isFailureEvent` in `src/content/crowdmark/submission-log.ts`). Replace with the real type once seen.
  The log is loaded on the course page by the "Show submission log" button. What the assessment page
  loads right after Submit is unknown until we capture an open assignment.
- **Pages**: result JSON `exam-pages` have `number, uploaded, width, height, type (ExamPage::Image), url`.

## Things Crowdmark already does (don't duplicate)
- Course list has an **"Upcoming due dates"** panel.
- The activity log panel shows a green **"Submitted <date time>"** banner and a "Show file details" toggle.
- Empty-question warning on submit: **unknown**. Needs an open assignment to check.

## Timezone
Course page shows the zone name in text. JSON is UTC. Store the ISO from JSON as-is.

## Phase 3 assumptions (to verify on a real open assignment)
All in `src/content/crowdmark/upload-page.ts`, tested against `assumed/assignment-upload.html`:
- question blocks are labelled `h3.question-label` (real on the graded page) and each holds an
  `<input type="file">`;
- uploaded pages show as `<img>` from `/exam_pages/` (real on the graded page) or `blob:`/`data:`;
- the submit control is a button reading "Submit" / "Submit assignment";
- files upload as soon as they are chosen (the log shows `uploading_files_complete` before
  `submit_clicked`), so HEIC/size fixes happen at selection time, not at Submit.
Verified in real Chrome (scripts/harness): pdf.js blank/rotation detection, image blank check,
DataTransfer into a hidden file input, submit hold / Submit anyway, PDF compression.
Not verified at all: HEIC conversion in the sandbox page (needs the installed extension and a
HEIC file), and anything about Crowdmark's real upload page.

## v1 captures (2026-12-21)

| File | What |
|------|------|
| `assessment-graded-proctored.html` + `api/student-result-cs135-midterm.json` | Graded **proctored** (scanned, in-person) CS 135 Midterm: 16 typed grader comments over several questions, point deductions next to comments, ungraded pages, a multiple-choice section. Checked untimed first (`is-timed-enabled`, `timed-hours`, `timed-minutes` all null). |
| `course-cs-135.html` | Second course page (CS 135): only proctored tests (Midterm, Quiz), empty Assignments section, a "Performance report" link, score column as percentages. |

Differences from the at-home graded page (`assignment-graded.html`) that parsers must handle:
- **No `h3.question-label`** on the proctored page. Labels are `Q2`, `Q3a`, `Page 15`, `MC p1` (no
  parentheses), and some "questions" are whole pages marked "Not graded".
- Multiple-choice questions ("Question 1" ... with A-E options) appear under `MC p1`, with
  `multiple-choice-grading` entries in the result JSON.

Not available in this account (all checked through the course JSON):
- An **at-home** assignment with several comments: the four at-home ones (MATH 135 W0-W3) have at most
  one `CommentAnnotation` each. The proctored Midterm stands in for "several comments".
- A **late penalty**: every graded result has penalty 0 / null.

Page images (for Archive / Study Tools):
- Served from `https://assets.crowdmark.com/assignments/<n>/exam_pages/<uuid>?Expires=&Signature=&Key-Pair-Id=`
  (CloudFront signed URLs, expiring).
- A CORS-mode `fetch(img.src, {mode: 'cors', credentials: 'omit'})` **from the page origin** returned
  200 `image/jpeg`, so the bytes are readable cross-origin from app.crowdmark.com. Not yet tried from the
  extension's content script (MV3 content-script fetches use the page's origin, so it should behave the
  same). The `<img>` elements have no `crossorigin` attribute, so drawing them onto a canvas taints it;
  fetch the bytes instead.
- The graded page's own actions are **Print**, **Shareable link** and **Hide feedback**. There is no
  download button. Print was not clicked (it likely opens the browser print dialog); what it renders is
  unverified.

Privacy fix: the avatar URL (`gravatar.com/avatar.php/<md5 of email>`) was left in earlier fixtures. It
is now replaced with zeros there, and passed to the scrubber with `--ids` for new captures. Always add the
avatar hash to `--ids`.

