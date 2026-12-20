# Chrome Web Store listing

Copy these into the Chrome Web Store Developer Dashboard. Upload
`release/markwise-for-crowdmark-<version>.zip` (made by `npm run build`).

## Store listing tab

**Name**
Markwise for Crowdmark

**Summary** (132 characters max)
> Deadlines, reminders, submission receipts and pre-submit checks for Crowdmark. Private: all data stays on your computer.

**Category:** Productivity (alternative: Education)
**Language:** English

**Description**

> Markwise helps students hand in Crowdmark work on time and without surprises. Everything stays
> on your computer.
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
> PRIVATE BY DESIGN
> • No account, no server, no analytics. Nothing leaves your computer
> • Works only on app.crowdmark.com, only on your own pages, only while you have them open
> • Does nothing on timed assessments, tests or exams
> • Never answers, fills in or changes your work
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
> Helps students manage their Crowdmark coursework: tracks deadlines and reminders, keeps local
> receipts of their submissions, and checks their files before they submit.

**Permission justifications**

| Permission | Justification |
|------------|---------------|
| `storage` | Stores the student's deadlines, submission receipts and settings locally on their device. |
| `alarms` | Schedules deadline reminders and periodically refreshes the toolbar badge count. |
| `notifications` | Shows deadline reminders and alerts when a submission log shows a failed upload. |
| Host permission `https://app.crowdmark.com/*` | Reads the student's own Crowdmark pages while they browse them (course lists, due dates, submission logs) and runs pre-submit checks on upload pages. No other site is accessed. |

**Are you using remote code?** No. All code is in the package. (pdf.js, pdf-lib and heic2any are
bundled; heic2any runs in a sandboxed extension page because it uses `eval`.)

**Data usage.** Markwise stores data only on the user's device and never transmits it, but the
dashboard asks what the extension *handles*. Declare honestly. Suggested:
- ☑ **Website content** (assessment titles, due dates, submission logs from app.crowdmark.com)
- Leave the other categories unticked: no personally identifiable info, health, financial,
  authentication, personal communications, location, web history or user activity is stored.
  (Group logs contain names and emails, but Markwise discards them without storing.)

Tick all three certifications: not sold to third parties; not used for purposes unrelated to the
single purpose; not used to determine creditworthiness or for lending.

**Privacy policy URL:** the Web Store needs a **public** URL. This repository is private, so
publish `PRIVACY.md` somewhere public first (e.g. a public GitHub Pages site or gist) and paste
that link.

## Before you submit

- [ ] Add a contact to `PRIVACY.md` and host it publicly
- [ ] Screenshots and the small promo tile
- [ ] Decide the version number in `package.json` (currently 0.1.0)
- [ ] Verify the Submission Guard on a real open Crowdmark assignment (its upload-page
      selectors are still assumed), or describe it as beta as above
- [ ] Check whether the university or Crowdmark has rules about third-party extensions
