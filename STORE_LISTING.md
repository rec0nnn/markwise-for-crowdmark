# Chrome Web Store listing

Copy these into the Chrome Web Store Developer Dashboard. Upload
`release/markwise-for-crowdmark-<version>.zip` (made by `npm run build`).

## Store listing tab

**Name**
Markwise for Crowdmark

**Summary** (132 characters max)
> Deadlines, receipts, pre-submit checks, grade tracking and study tools for Crowdmark. All your data stays on your computer.

**Category:** Productivity (alternative: Education)
**Language:** English

**Description**

> Markwise helps students hand in Crowdmark work on time and without surprises, then keep track
> of their grades and learn from the feedback. Everything stays on your computer.
>
> **Markwise is an independent student tool. It is not affiliated with, endorsed by, or connected
> to Crowdmark.**
>
> DEADLINE HUB
> • Every deadline from every course you've opened, in one list: Overdue, Today, This week, Later
> • Colour-coded by time left; submitted work greyed out
> • Toolbar badge: how many unsubmitted items are due in the next 7 days
> • Reminders before a deadline (24 h, 3 h and 1 h by default; choose your own), only if you
>   haven't submitted yet
>
> SUBMISSION RECEIPTS
> • When you open a submission log, Markwise saves a receipt: submission and processing times,
>   the files you submitted and their MD5 fingerprints
> • A clear red warning if the log shows a failed upload
>
> SUBMISSION GUARD (beta)
> • Before you submit: questions with no pages, pages that look blank, and PDF pages that look
>   sideways or upside down, each with a thumbnail
> • Before you upload: converts iPhone HEIC photos to JPG and shrinks files that are too big
> • You can always "Submit anyway". Markwise never blocks you
>
> SMART UPLOAD
> • One PDF for the whole assignment? Type which pages go to each question (Q1: 1-2, Q2: 3…),
>   check the thumbnails, rotate any sideways page, and Markwise places each part for you
> • Every part goes through the Submission Guard, like any file you add
>
> GRADE TRACKER
> • Open a course and Markwise collects all your marks: totals, marks per question and grader comments
> • Import your syllabus PDF, or paste your Waterloo course outline link, and Markwise fills in the
>   weights and drop-lowest rules (or enter them yourself)
> • Try "what if" marks and see what you need on the final
> • Export your grades to CSV and your upcoming deadlines to your calendar (.ics)
>
> STUDY TOOLS
> • Every question where you lost marks, with the grader's comments, in one place
> • Pick any assessment and see the questions you got wrong, with the grader's comments
> • A printable mistake notebook
> • Ask AI: lost marks on a question? One click opens Claude or ChatGPT (your own account) with the
>   question, your score and the grader's comments, and your pages copied to paste (or attached
>   and sent for you, if you turn that on), so it can
>   explain the mistake and walk you through a correct solution. Graded, released work only
>
> ARCHIVE
> • Save any graded assessment as one PDF: your pages, the grader's marks, and a cover with your
>   score and comments
> • Or download all graded work for a course as a ZIP, at the end of term
>
> PRIVATE BY DESIGN
> • No account, no server, no analytics. Nothing leaves your computer unless you click Ask AI
> • Works only on app.crowdmark.com, only on your own data. When you open a course, it fetches
>   your own results and submission logs, a few at a time (you can turn this off); Archive downloads
>   only when you click
> • Only your own grades: never other students' work, class averages or statistics
> • Does nothing on timed assessments, tests or exams
> • Never answers, fills in or changes your work. Ask AI only explains work that's already graded
>
> Markwise reads what Crowdmark has already shown you, so open your Crowdmark courses now and
> then to keep the list up to date.

## Graphics (required)

| Asset | Size | Status |
|-------|------|--------|
| Store icon | 128×128 PNG | `public/icons/icon-128.png` |
| Screenshot(s), 1 to 5 | 1280×800 or 640×400 | **TODO**: see `docs/screenshots/README.md` |
| Small promo tile | 440×280 | **TODO** |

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

**Privacy policy URL:** the Web Store needs a **public** URL. This repository is private, so
publish `PRIVACY.md` somewhere public first (e.g. a public GitHub Pages site or gist) and paste
that link.

## Before you submit

- [ ] Add a contact to `PRIVACY.md` and host it publicly
- [ ] Screenshots and the small promo tile
- [x] Version 1.1.0 (`package.json`; the manifest takes it from there)
- [ ] Run `docs/manual-test-checklist.md` on real Crowdmark
- [ ] Screenshots of the Grades and Study tabs and an Archive PDF (no real grader names or other
      students in them)
- [ ] Verify the Submission Guard and Smart Upload on a real open Crowdmark assignment (the
      upload-page selectors are still assumed), or describe them as beta
- [ ] Check whether the university or Crowdmark has rules about third-party extensions
