# JSON fixtures

Captured 2026-12-20 from a University of Waterloo student account (Fall 2026 term, all work graded).
Scrubbed with `scripts/scrub-fixture.mjs`. Responses are re-GETs of URLs the page itself loaded;
Markwise never calls these endpoints.

The app is an Ember SPA talking JSON:API (`/api/v2`) plus a few older `/api/v1` endpoints.

| File | Loaded by | Request |
|------|-----------|---------|
| `student-courses.json` | every page (course list) | `GET /api/v2/student/courses?include[]=course-archivation` |
| `student-course-math-135.json` | course page | `GET /api/v2/student/courses/<course-slug>` |
| `student-assignments-math-135.json` | course page | `GET /api/v2/student/assignments?fields[exam-masters][]=type&fields[exam-masters][]=title&filter[course]=<course-slug>` |
| `student-assignments-math-137.json` | course page (MATH 137) | same as above |
| `student-assignments-cs-135.json` | course page (CS 135) | same as above |
| `submission-log-w0.json` | course page, "Show submission log" button | `GET /api/v1/submission_logs/<assignment-uuid>` (individual submission, typed/no file events) |
| `submission-log-w3-group.json` | course page, "Show submission log" button | same (group submission, with upload + MD5 events) |
| `assessment-w3.json` | assessment page | `GET /api/v2/student/assignments?fields[exam-masters][]=...is-timed-enabled,timed-hours,timed-minutes,is-group-enabled...&filter[exam-master-slug]=<slug>&include[]=course` |
| `student-result-w3.json` | graded assessment page | `GET /api/v1/student/results/<score-uuid>` |
| `student-result-cs135-midterm.json` | graded proctored assessment page (CS 135 Midterm) | `GET /api/v1/student/results/<score-uuid>` (captured 2026-12-21; 16 `CommentAnnotation`s, 12 questions, 17 pages, multiple-choice gradings) |
