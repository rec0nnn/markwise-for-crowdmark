# Markwise for Crowdmark: Privacy Policy

_Last updated: 20 December 2026_

Markwise is an independent tool for students. It is **not affiliated with, endorsed by, or
connected to Crowdmark**.

## The short version

- Everything Markwise knows stays **on your computer**, in your browser's extension storage.
- Markwise has **no server**. It sends nothing anywhere: no analytics, no tracking, no ads.
- It only looks at **your own** Crowdmark pages, and only **while you have them open**.
- It does **nothing at all on timed assessments**.
- You can delete everything at any time from Markwise's settings page, or by removing the
  extension.

## What Markwise reads

Markwise runs only on `app.crowdmark.com`. While you browse it, Markwise reads copies of
information that Crowdmark's own page has already loaded for you. It never asks Crowdmark for
anything itself.

| When | What it reads | Why |
|------|---------------|-----|
| Your course list and course pages | Course names; each assessment's title, due date, whether you've submitted it, and whether it's graded | Deadline list, badge and reminders |
| When you click "Show submission log" on a course page | The log's event types and times, file names and file fingerprints (MD5) | Your submission receipts and upload-failure warnings |
| When you open an assessment | Whether it is timed, and its type | To decide whether the Submission Guard may run. If it's timed, Markwise stops there |
| When you choose files to upload (untimed assignments only) | The files you picked, checked **inside your browser** | Spotting blank or sideways pages and files Crowdmark may reject, and converting them if you ask |

Submission logs for group work also list your groupmates' names and email addresses. Markwise
ignores those fields and never stores them. It never reads other students' work or grades.

## What Markwise stores, and where

All of this is kept in `chrome.storage.local`, which lives on your computer and is not synced
to your Google account:

- assessments you've seen: course, title, due date, submitted/graded status, link, and when
  Markwise first and last saw it;
- course names;
- submission receipts: submission and processing times, status, file names, page counts and
  MD5 fingerprints;
- your settings (reminders on/off, reminder times, Guard on/off);
- when Markwise last synced, and whether its last read of Crowdmark worked.

Markwise does not store your name, email, student number, password, grades or files. Files you
check or convert are handled in memory and never saved by Markwise. A converted file is only
saved if Markwise can't hand it to Crowdmark directly, and then it goes to your Downloads folder
like any other download.

Data stays until you delete it: **Settings → Your data → Delete all Markwise data**, or remove
the extension.

## What Markwise never does

- Send your data to any server, including our own (there isn't one).
- Use analytics, crash reporting, advertising or tracking of any kind.
- Make requests to Crowdmark in the background or on your behalf.
- Run, read anything or show anything on a timed assessment, test or exam.
- Answer questions, fill anything in, or change what you submit without you choosing it.
- Sell or share data. There is nothing to share.
- Load code from the internet. All of Markwise's code ships inside the extension.

## Permissions

| Permission | Used for |
|------------|----------|
| `storage` | Keeping the data above on your computer |
| `alarms` | Scheduling deadline reminders and refreshing the badge count |
| `notifications` | Showing reminders and upload-failure alerts |
| Access to `https://app.crowdmark.com/*` | Reading the Crowdmark pages you open, as described above. No other site |

## One thing Crowdmark could notice

To keep Crowdmark pages fast, the bigger parts of Markwise (the file checker and the HEIC
converter) load only when they're needed. Chrome makes those files reachable from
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
