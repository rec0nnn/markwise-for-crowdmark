# Chrome Web Store listing

Copy these into the Chrome Web Store Developer Dashboard. Upload
`release/markwise-for-crowdmark-<version>.zip` (made by `npm run build`).

## Store listing tab

**Name**
Markwise for Crowdmark

**Summary** (132 characters max)
> Deadlines, reminders, grades and study tools for Crowdmark. Stored on your computer, no account, no tracking.

**Category:** Productivity (alternative: Education)
**Language:** English

**Description** (also in `store-assets/description.txt`; paste that file as is)

> Markwise keeps your Crowdmark deadlines, grades and feedback in one side panel, so you can see what is due, how you are doing and what to study next.
>
> Markwise is an independent student tool. It is not affiliated with, endorsed by or connected to Crowdmark.
>
> DEADLINES
> • See deadlines from every course you've opened in one list: overdue, today, this week and later
> • Get reminders 24 hours, 3 hours and 1 hour before unsubmitted work is due, or pick your own times
> • Check the toolbar badge for how much is due in the next 7 days
> • Export your deadlines to your calendar (.ics)
>
> GRADES
> • Open a course and Markwise collects your marks, scores per question and grader comments
> • Import weights and drop-lowest rules from your syllabus PDF or a University of Waterloo course outline link, or type them in
> • Try "what if" marks and see what you need on the final
> • Export your grades to a spreadsheet (.csv)
>
> STUDY
> • See every question where you lost marks, with the grader's comments
> • Print a mistake notebook for any course
> • Ask AI about a mistake: Markwise opens Claude or ChatGPT, in your own account, with your question, score and grader comments filled in. It copies your marked pages for you to paste. This works on graded, untimed work only
>
> RECEIPTS
> • Keep a record of each submission: when it was submitted and processed, which files, and their MD5 fingerprints
> • Get a warning if the submission log shows a failed upload
>
> DOWNLOADS
> • Save a graded assessment as one PDF, with your pages, the grader's marks and a cover page showing your score
> • Download all your graded work for a course as a ZIP
>
> UPLOAD HELPERS (BETA)
> • Before you submit, check for questions with no pages, blank pages and sideways PDF pages. You can always submit anyway
> • Convert iPhone HEIC photos to JPG and shrink files that are too big
> • Split one PDF across questions by typing the page numbers for each
>
> PRIVACY
> • Your data is stored on your computer. Markwise has no account, no server and no analytics
> • Your work goes to an AI chatbot only when you click Ask AI
> • Markwise reads only your own work and grades, never other students' work or class averages
> • It does nothing on timed assessments, tests or exams
> • It never answers questions or changes your answers
>
> GETTING STARTED
> 1. Click the Markwise icon to open the side panel.
> 2. Open your Crowdmark courses once. Your deadlines and grades appear in Markwise.
> 3. Visit your courses now and then to keep everything up to date.

## Graphics (required)

| Asset | Size | Status |
|-------|------|--------|
| Store icon | 128×128 PNG | `public/icons/icon-128.png` (96 px artwork, 16 px transparent margin) |
| Screenshots | 1280×800 | `store-assets/1-deadlines.png` … `5-receipts.png` (demo data, upload in this order) |
| Small promo tile | 440×280 | `store-assets/promo-tile-440x280.png` |

Don't use Crowdmark's logo or make the screenshots look like Crowdmark's own branding.

## Privacy practices tab

**Single purpose**
> Helps students manage their own Crowdmark coursework: deadlines and reminders, local receipts of
> their submissions, checks and page-splitting of their files before they submit, and a local
> record of their own grades and grader feedback to track, study from and save.

**Permission justifications**

| Permission | Justification |
|------------|---------------|
| `storage` | Stores the student's deadlines, submission receipts, their own grades and grader comments, their course weights, and settings, locally on their device. |
| `alarms` | Schedules deadline reminders and periodically refreshes the toolbar badge count. |
| `notifications` | Shows deadline reminders and alerts when a submission log shows a failed upload. |
| `sidePanel` | Clicking the toolbar icon opens Markwise (deadlines, grades, study tools) in the side panel, which stays open while the student switches tabs. It shows only Markwise's own locally stored data. |
| Host permission `https://app.crowdmark.com/*` | Reads the student's own Crowdmark pages while they browse them (course lists, due dates, submission logs, their graded results); on a course page, fetches the student's own missing results and submission logs, at most 3 at a time (can be turned off); runs pre-submit checks and page splitting on upload pages; and, when the student asks for a course archive, opens their own graded assessments one at a time in a background tab. No other site is accessed. |

| Optional permission `scripting` and optional host permissions `https://claude.ai/*`, `https://chatgpt.com/*` | Requested only when the student turns on "Attach my pages and send it for me" on the options page. After the student clicks Ask in Ask AI, Markwise runs one script in the chat tab it has just opened, which types the student's question, attaches the student's own marked pages and presses Send. Never used in other tabs; never reads chats. Removed when the switch is turned off. |
| Optional host permission `https://outline.uwaterloo.ca/*` | Requested only when the student pastes a link to their own University of Waterloo course outline and clicks "Read outline": Markwise loads that one page with the student's sign-in and reads the grading weights from it locally. Never requested at install; no other page on that site is accessed. |

**Are you using remote code?** No. All code is in the package. (pdf.js, pdf-lib, JSZip and
heic2any are bundled; heic2any runs in a sandboxed extension page because it uses `eval`.)

**Data usage.** Markwise stores data only on the user's device and never transmits it, but the
dashboard asks what the extension *handles*. Declare honestly. Suggested:
- ☑ **Website content** (assessment titles, due dates, submission logs, and the student's own
  grades and grader comments from app.crowdmark.com)
- Ask AI: when the student clicks it, one question's score, grader comments and question text
  go to claude.ai or chatgpt.com in the address of a tab Markwise opens (the student's own
  account; the student pastes the page images, or, with the optional "Attach my pages and send it
  for me" switch, Markwise attaches them in that tab). Declare this as transfer at the user's request
  and describe it in the privacy policy (done). It is not sold and not used for anything else.
- Leave the other categories unticked: no personally identifiable info, health, financial,
  authentication, personal communications, location, web history or user activity is stored.
  (Group logs contain names and emails, but Markwise discards them without storing. Grader
  comments are feedback on the student's own work, shown on their own page.)

Tick all three certifications: not sold to third parties; not used for purposes unrelated to the
single purpose; not used to determine creditworthiness or for lending.

**Privacy policy URL:**
https://github.com/rec0nnn/markwise-for-crowdmark/blob/main/PRIVACY.md
(the repository is public; this link shows the policy on `main`, so merge changes before
submitting)

**Support / contact email:** itsreconchen@gmail.com

## Before you submit

- [x] Contact in `PRIVACY.md`; policy hosted publicly on GitHub
- [x] Screenshots and the small promo tile (`store-assets/`)
- [x] Version 1.2.0 (`package.json`; the manifest takes it from there)
- [ ] Run `docs/manual-test-checklist.md` on real Crowdmark
- [x] Submission Guard and Smart Upload described as beta (their upload-page selectors are
      still assumed; verify on the first open assignment)
- [ ] Check whether the university or Crowdmark has rules about third-party extensions
