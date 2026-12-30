# Markwise for Crowdmark: Privacy Policy

_Last updated: 25 December 2026 (version 1.2.0)_

Markwise is an independent tool for students. It is **not affiliated with, endorsed by, or
connected to Crowdmark**.

## The short version

- Everything Markwise knows stays **on your computer**, in your browser's extension storage. Since
  version 1.0 that includes **your grades and your graders' comments** on your own work.
- Markwise has **no server**. It sends nothing to us or to anyone else on its own: no analytics,
  no tracking, no ads. The only way your work leaves your computer is **Ask AI**, when you click it.
- It only looks at **your own** Crowdmark data. Since 1.1, when you open a course page it also
  asks Crowdmark for your own results and submission logs in that course that it doesn't have
  yet, a few at a time (see "Requests Markwise makes"). You can turn that off in Settings.
- **Ask AI** (since 1.1) opens Claude or ChatGPT, signed in with your own account, with one question
  from your graded work typed in. You paste your pages and press Enter, unless you turn on **Attach
  my pages and send it for me**: then Markwise does those two steps in that chat tab (see "Ask AI").
- It does **nothing at all on timed assessments**.
- You can delete everything at any time from Markwise's settings page, or by removing the
  extension.

## What Markwise reads

Markwise runs only on `app.crowdmark.com`. While you browse it, Markwise reads copies of
information that Crowdmark's own page has already loaded for you. On a course page it also asks
Crowdmark for your own results and submission logs it is missing, and Archive downloads what you
ask it to (both described under "Requests Markwise makes").

| When | What it reads | Why |
|------|---------------|-----|
| Your course list and course pages | Course names; each assessment's title, due date, whether you've submitted it, and whether it's graded | Deadline list, badge and reminders |
| When you open a course page, or click "Show submission log" | For each assessment you submitted: the log's event types and times, file names and file fingerprints (MD5) | Your submission receipts and upload-failure warnings |
| When you open an assessment | Whether it is timed, and its type | To decide whether the Submission Guard may run. If it's timed, Markwise stops there |
| When you choose files to upload (untimed assignments only) | The files you picked, checked **inside your browser** | Spotting blank or sideways pages and files Crowdmark may reject, and converting them if you ask |
| When you use Smart Upload (untimed assignments only) | The PDF you choose, split **inside your browser** | Putting each page range into its question's upload box |
| When you open a course page, or one of your graded assessments (untimed only) | Your total, your points and the maximum for each question, the grader's text comments on your work, which pages belong to which question, and when marks were released | Grade Tracker and Study Tools |
| When you click "Ask AI" on one of your graded assessments (untimed only) | That question's pages, the grader's marks and comments, your score, and the question text you gave | Opening the chatbot with your question (see "Ask AI") |
| When you choose an assignment PDF in "Ask AI" | The PDF's text, read **inside your browser** | Finding each question's text |
| When you paste a Waterloo course outline link in the syllabus import | That one outline page, from `outline.uwaterloo.ca` with your own sign-in, read **inside your browser**. Not kept; only the weights you save are | Filling in the Grade Tracker's weights |
| When you import a syllabus | The PDF or text you choose, read **inside your browser** to find the grading scheme. It isn't kept; only the weights you save are | Filling in the Grade Tracker's weights |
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
- question text for "Ask AI": read from an assignment PDF you chose, or typed by you, per question
  (since 1.1). Not the PDF itself;
- which page numbers you chose to send for a question in "Ask AI" (since 1.1);
- what you enter in the Grades tab: each course's categories and weights, which category each
  assessment counts towards, marks you edit yourself (for remarks or "what if"), and assignments you
  add yourself (name, mark and when you added it);
- your settings (reminders, Guard, grades, Smart Upload, Archive, course-page collection and Ask AI
  on/off, and which chatbot Ask AI opens);
- when Markwise last synced, and whether its last read of Crowdmark worked.

Markwise does not store your name, email, student number, password, images of your work, or
your files. Page images are signed, short-lived links; Markwise never stores them. Files you
check, convert or split are handled in memory and never saved by Markwise. A file is only saved
when you ask for one (a CSV or calendar export, an Archive PDF or ZIP) or when Markwise can't hand
a converted or split file to Crowdmark directly; it then goes to your Downloads folder like any
other download.

Grades are never deleted automatically, even if Crowdmark later hides an assessment. Data stays
until you delete it: **Settings → Your data → Delete all Markwise data** (everything), **Grades
tab → a course → Delete course** (that course's setup, recorded grades and
assignments you added), or remove the extension.

## Requests Markwise makes

**When you open a course page** (since 1.1; on by default, **Settings → Collect my grades and
receipts when I open a course** turns it off): Markwise looks at the list of assessments the page
has loaded and asks Crowdmark only for what it doesn't have yet or what has changed. These are the
same addresses Crowdmark's own pages use, sent with your normal Crowdmark sign-in:

- first the timed setting of the course's assessments (one request for the whole course, and one
  per assessment if that doesn't settle it). **If an assessment is timed, or Markwise can't tell,
  Markwise asks nothing more about it and stores nothing from it;**
- then your result (score, per-question points, grader comments) if it has been graded;
- then your submission log if you submitted it.

At most 3 requests are in progress at once, each followed by a short pause (0.3 to 0.6 seconds),
and at most 100 per visit. That is lighter than an ordinary Crowdmark page load. Markwise stops as soon
as you leave the course page or Crowdmark refuses a request. A course that is already up to date
causes no requests, unless it has a timed assessment you've submitted or had graded. Markwise doesn't
record which assessments are timed, so it checks the timed setting again each time you open or reload
that course, and asks nothing more. It asks only for your own results and logs: never other students', and never
class statistics.

**Course outline link** (since 1.1), only when you paste a link to `outline.uwaterloo.ca` and click
**Read outline**: Markwise loads that one page, with your own sign-in to the outline site, and
reads the grading scheme from it in your browser. It never searches or lists outlines and never
opens any other page there.

**Archive**, only after you click one of its buttons:

- **Download PDF** (on one of your graded assessments): Markwise downloads again the page images
  that page is already showing you, from `assets.crowdmark.com`, one at a time and without your
  cookies. They're used to build the PDF in your browser and are not kept.
- **Download all graded work** (on a course page): Markwise opens your graded assessments in that
  course one at a time in a background tab, waits 2 to 4 seconds between them, and closes each tab
  when its PDF is made. These are ordinary visits to your own pages, like clicking through them
  yourself. On a timed assessment Markwise does nothing in that tab and leaves it out of the ZIP.

Markwise uploads nothing and sends nothing to anyone else itself. The one way your data reaches
another service is **Ask AI**, below, and only when you click it.

## Ask AI

On one of your graded, untimed assessments, **Ask AI** helps you understand a question you lost
marks on. When you click **Ask Claude** (or **Ask ChatGPT**, chosen in Settings):

1. Markwise downloads again that question's page images (the ones the page is showing, from
   `assets.crowdmark.com`, without your cookies), draws the grader's marks on them in your browser,
   and copies the first page to your clipboard.
2. It opens `claude.ai` or `chatgpt.com` in a new tab with a message already typed in: the
   assessment and question name, your score, the grader's comments on that question, the question
   text if you gave it, and a request to explain your mistake and show a correct solution. **That
   message is in the tab's address**, so the chatbot's site receives it when the tab opens.
3. You paste your page(s) and press Enter yourself. What happens next is between you and that
   service, under your account and its privacy policy.

**Attach my pages and send it for me** (Settings, off by default). When it's on, step 2 opens an
empty chat instead, and Markwise types the same message into it, attaches the question's pages
(at most 4, with the grader's marks) and presses Send for you, in that one tab, right after your
click. Turning it on asks Chrome for two optional permissions: to run a script in a page
("scripting") and to use `claude.ai` and `chatgpt.com`. Markwise uses them only in the chat tab it
has just opened for an Ask, and never reads your other chats. Turning the switch off gives the
permissions back.

Markwise doesn't call any AI service, has no AI account or key, and keeps nothing from the chat.
It sends nothing until you click, never on timed assessments, and only for your own released
work. Turn it off in **Settings → Ask AI about my graded work**.

## What Markwise never does

- Send your data to any server, including our own (there isn't one). The only exception is Ask AI,
  described above, and only when you click it.
- Use analytics, crash reporting, advertising or tracking of any kind.
- Make requests to Crowdmark other than the ones described above: collecting your own results and
  logs on a course page you open (which you can turn off), and the Archive downloads you start.
- Run, read anything or show anything on a timed assessment, test or exam.
- Answer questions, fill anything in, or change what you submit without you choosing it. (Smart
  Upload only places the page ranges you chose.) Ask AI works only on graded work whose marks
  are released, never on open or timed work, and Markwise itself contains no AI.
- Sell or share data. There is nothing to share.
- Load code from the internet. All of Markwise's code ships inside the extension.

## Permissions

| Permission | Used for |
|------------|----------|
| `storage` | Keeping the data above on your computer |
| `alarms` | Scheduling deadline reminders and refreshing the badge count |
| `notifications` | Showing reminders and upload-failure alerts |
| `sidePanel` | Showing Markwise in Chrome's side panel when you click its icon, so it stays open while you switch tabs. It shows only Markwise's own data |
| Access to `https://app.crowdmark.com/*` | Reading the Crowdmark pages you open, collecting your own results and submission logs on a course page, and opening your own graded assessments for an Archive course download, as described above. No other site except the optional one below |
| Optional: "scripting" and access to `https://claude.ai/*` and `https://chatgpt.com/*` | Not granted when you install. Chrome asks you when you turn on **Attach my pages and send it for me**; Markwise uses them only in the chat tab it opens when you click Ask, to type your question, attach its pages and press Send. Turning the switch off removes them |
| Optional: access to `https://outline.uwaterloo.ca/*` | Not granted when you install. Chrome asks you the first time you click **Read outline**; it lets Markwise load the outline page you pasted. You can remove it in `chrome://extensions` → Markwise → Details → Site access |

Version 1.0 adds no required permissions. 1.1 adds `sidePanel` (no warning when installing) and the optional ones above.

Saving files uses an ordinary browser download link, so Markwise doesn't need the `downloads` permission. Fetching page images from `assets.crowdmark.com` works
because Crowdmark already allows it from `app.crowdmark.com`; it needs no permission either.

## One thing Crowdmark could notice

To keep Crowdmark pages fast, the bigger parts of Markwise (the file checker, the HEIC converter,
Smart Upload, Archive and Ask AI) load only when they're needed. Chrome makes those files reachable from
`app.crowdmark.com`, which means a Crowdmark page *could* tell that Markwise is installed. They
can't read your Markwise data.

## Notifications

Reminders and alerts are created by your browser on your computer. No push service is used.

## Changes

If this policy changes, the new version will be published with the extension update and the
date at the top will change.

## Contact

Questions or requests about this policy: **itsreconchen@gmail.com**, or open an issue at
<https://github.com/rec0nnn/markwise-for-crowdmark/issues>.
