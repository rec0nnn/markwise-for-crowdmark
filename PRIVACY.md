# Markwise for Crowdmark: Privacy Policy

_Last updated: 21 December 2026 (version 1.0.0)_

Markwise is an independent tool for students. It is **not affiliated with, endorsed by, or
connected to Crowdmark**.

## The short version

- Everything Markwise knows stays **on your computer**, in your browser's extension storage. Since
  version 1.0 that includes **your grades and your graders' comments** on your own work.
- Markwise has **no server**. It sends nothing anywhere: no analytics, no tracking, no ads.
- It only looks at **your own** Crowdmark pages, and only **while you have them open**. The one
  exception is Archive, and only when you click its download button (see below).
- It does **nothing at all on timed assessments**.
- You can delete everything at any time from Markwise's settings page, or by removing the
  extension.

## What Markwise reads

Markwise runs only on `app.crowdmark.com`. While you browse it, Markwise reads copies of
information that Crowdmark's own page has already loaded for you. Apart from Archive downloads
you start yourself (described below), it never asks Crowdmark for anything itself.

| When | What it reads | Why |
|------|---------------|-----|
| Your course list and course pages | Course names; each assessment's title, due date, whether you've submitted it, and whether it's graded | Deadline list, badge and reminders |
| When you click "Show submission log" on a course page | The log's event types and times, file names and file fingerprints (MD5) | Your submission receipts and upload-failure warnings |
| When you open an assessment | Whether it is timed, and its type | To decide whether the Submission Guard may run. If it's timed, Markwise stops there |
| When you choose files to upload (untimed assignments only) | The files you picked, checked **inside your browser** | Spotting blank or sideways pages and files Crowdmark may reject, and converting them if you ask |
| When you use Smart Upload (untimed assignments only) | The PDF you choose, split **inside your browser** | Putting each page range into its question's upload box |
| When you open one of your graded assessments (untimed only) | Your total, your points and the maximum for each question, the grader's text comments on your work, which pages belong to which question, and when marks were released | Grade Tracker and Study Tools |
| When you click an Archive download button | The pages of your graded work (see "Requests Markwise makes") | Making the PDF you asked for |

Submission logs for group work also list your groupmates' names and email addresses. Markwise
ignores those fields and never stores them. It never reads other students' work or grades, and
it never reads or stores class averages or any statistics about other students.

## What Markwise stores, and where

All of this is kept in `chrome.storage.local`, which lives on your computer and is not synced
to your Google account:

- assessments you've seen: course, title, due date, submitted/graded status, link, and when
  Markwise first and last saw it;
- course names;
- submission receipts: submission and processing times, status, file names, page counts and
  MD5 fingerprints;
- **your grades** (since 1.0): for each of your graded assessments, its course, title, your total
  and the maximum, your points and the maximum for each question, **the grader's text comments on
  your work**, the page numbers of each question, and when marks were released;
- what you enter in the Grades tab: each course's categories and weights, which category each
  assessment counts towards, and marks you edit yourself (for remarks or "what if");
- your settings (reminders, Guard, grades, Smart Upload and Archive on/off);
- when Markwise last synced, and whether its last read of Crowdmark worked.

Markwise does not store your name, email, student number, password, images of your work, or
your files. Page images are signed, short-lived links; Markwise never stores them. Files you
check, convert or split are handled in memory and never saved by Markwise. A file is only saved
when you ask for one (a CSV or calendar export, an Archive PDF or ZIP) or when Markwise can't hand
a converted or split file to Crowdmark directly; it then goes to your Downloads folder like any
other download.

Grades are never deleted automatically, even if Crowdmark later hides an assessment. Data stays
until you delete it: **Settings → Your data → Delete all Markwise data** (everything), **Grades
tab → a course → Delete course** (that course's setup and recorded grades), or remove the
extension.

## Requests Markwise makes

Only Archive makes requests of its own, and only after you click one of its buttons:

- **Download PDF** (on one of your graded assessments): Markwise downloads again the page images
  that page is already showing you, from `assets.crowdmark.com`, one at a time and without your
  cookies. They're used to build the PDF in your browser and are not kept.
- **Download all graded work** (on a course page): Markwise opens your graded assessments in that
  course one at a time in a background tab, waits 2 to 4 seconds between them, and closes each tab
  when its PDF is made. These are ordinary visits to your own pages, like clicking through them
  yourself. On a timed assessment Markwise does nothing in that tab and leaves it out of the ZIP.

Nothing is uploaded and nothing is sent to anyone else.

## What Markwise never does

- Send your data to any server, including our own (there isn't one).
- Use analytics, crash reporting, advertising or tracking of any kind.
- Make requests to Crowdmark on its own. The only requests it makes are the Archive downloads you
  start, described above.
- Run, read anything or show anything on a timed assessment, test or exam.
- Answer questions, fill anything in, or change what you submit without you choosing it. (Smart
  Upload only places the page ranges you chose.) No AI is used anywhere.
- Send regrade requests. Study Tools opens a draft in your own mail app; you decide whether to
  send it.
- Sell or share data. There is nothing to share.
- Load code from the internet. All of Markwise's code ships inside the extension.

## Permissions

| Permission | Used for |
|------------|----------|
| `storage` | Keeping the data above on your computer |
| `alarms` | Scheduling deadline reminders and refreshing the badge count |
| `notifications` | Showing reminders and upload-failure alerts |
| Access to `https://app.crowdmark.com/*` | Reading the Crowdmark pages you open, as described above, and opening your own graded assessments for an Archive course download. No other site |

Version 1.0 adds no permissions. Saving files uses an ordinary browser download link, so Markwise
doesn't need the `downloads` permission. Fetching page images from `assets.crowdmark.com` works
because Crowdmark already allows it from `app.crowdmark.com`; it needs no permission either.

## One thing Crowdmark could notice

To keep Crowdmark pages fast, the bigger parts of Markwise (the file checker, the HEIC converter,
Smart Upload and Archive) load only when they're needed. Chrome makes those files reachable from
`app.crowdmark.com`, which means a Crowdmark page *could* tell that Markwise is installed. They
can't read your Markwise data.

## Notifications

Reminders and alerts are created by your browser on your computer. No push service is used.

## Changes

If this policy changes, the new version will be published with the extension update and the
date at the top will change.

## Contact

<!-- TODO before publishing: add a contact (e.g. a support email or a public issue tracker). -->
Questions: _contact to be added before publication._
