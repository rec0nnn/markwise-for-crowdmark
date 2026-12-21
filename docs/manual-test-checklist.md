# Manual test checklist: v1.0.0 on real Crowdmark

Run this on real Crowdmark before uploading to the Chrome Web Store. Tick each box; write down
anything that doesn't match (with a screenshot) and capture the page per `fixtures/README.md` if a
parser looks wrong.

## 0. Setup

- [ ] `npm run build`, then in `chrome://extensions` (Developer mode) **Load unpacked** → `dist/`.
      Remove any older Markwise first.
- [ ] The extensions page shows **Markwise for Crowdmark 1.0.0** with no errors. "Inspect views:
      service worker" opens with no red errors in its console.
- [ ] Details → Permissions lists only: read and change your data on `app.crowdmark.com`,
      display notifications. (Storage and alarms aren't shown to users.) Nothing about
      downloads, tabs or other sites.
- [ ] Settings (right-click the toolbar icon → Options) shows the new section **Grades, Smart
      Upload and Archive** with three switches, all on.
- [ ] Keep DevTools → **Network** open on Crowdmark tabs during the sections below (see 8).

## 1. Timed assessments (do this first)

You need a timed assessment, test or exam (or a past one that is still listed). If none is
available, say so in the results; the code path is covered by tests only.

- [ ] Open the timed assessment. No Markwise panel, button or banner appears. The console shows no
      `[Markwise]` lines except, at most, parse-health notes.
- [ ] If it is graded: the popup's **Grades** tab does **not** gain an entry for it, and
      Settings → Your data doesn't count it.
- [ ] On an upload page of a timed assessment: no Smart Upload panel, and the Submission Guard
      doesn't hold Submit.
- [ ] On the timed assessment's course page, click **Download all graded work** (if it's
      graded and listed). The ZIP's `Not included.txt` lists the timed one; its tab closes by
      itself and showed no Markwise panel.

## 2. Grade recording

Use one graded **at-home assignment** and one graded **proctored (scanned) test**.

- [ ] Open the graded assignment. Within a few seconds the popup's **Grades** tab lists the
      course with this assessment. Its total matches Crowdmark's "My score".
- [ ] Open the graded proctored test. Its total matches. In DevTools → Application → Extension
      storage (or the Study tab), its questions have real maximums (e.g. Q2 out of 6), not 0.
      (0 would mean the result JSON wasn't seen.)
- [ ] Per-question marks match Crowdmark's for at least three questions, including one with
      partial marks.
- [ ] Grader comments: in the **Study** tab, search a word from a comment you can see on the page.
      It's found under the right question. On a page with two questions (e.g. Q4a/Q4b), each
      comment is under the right one.
- [ ] Click **Hide feedback** on the graded page, then reload. The saved comments are still there.
- [ ] Turn **Record my grades** off in Settings, open another graded assessment: nothing new is
      recorded. Turn it back on.
- [ ] Open an ungraded or upload page: nothing is recorded, and Settings → Your data doesn't
      report a parse problem.

## 3. Grade Tracker (popup → Grades)

- [ ] **Add weights** for a course: e.g. Assignments 30 % with drop lowest 1, Midterm 30 %,
      Final 40 %. Assign each assessment a category. The running average matches a hand
      calculation (graded categories only, weights scaled).
- [ ] The lowest assignment shows **Dropped (lowest)**.
- [ ] Edit a mark (pencil, "Edit this mark"): it shows **Edited by you** with Crowdmark's mark
      struck through. **Use Crowdmark's mark** restores it.
- [ ] **What do I need on the final?** with a target gives a sensible number, and says so when
      the target is out of reach or already secured.
- [ ] Export **CSV**: opens in a spreadsheet with one row per graded assessment; no `=` formulas
      run.
- [ ] Export **.ics**: imports into Google Calendar or Outlook with the right local times, only
      unsubmitted upcoming work.
- [ ] **Delete course** on a course with grades: the confirmation mentions the recorded grades;
      after Delete the card is gone. Reopening one of its graded assessments brings it back.
- [ ] Close and reopen the popup: everything you entered is still there.

## 4. Study Tools (popup → Study)

- [ ] The tab lists the questions where you lost marks, grouped by assessment, with the grader's
      comments. Questions with full marks aren't listed.
- [ ] **Search grader comments** finds a comment and highlights the match; clicking it opens the
      assessment.
- [ ] **Draft regrade request** opens your mail app with a draft (course, assessment, question,
      score, comments). Nothing is sent; the "To" field is empty.
- [ ] **Open mistake notebook** opens a Markwise page for the course. Print preview (Ctrl+P) shows
      it cleanly on paper (no popup chrome, nothing cut off).

## 5. Smart Upload (needs an open, untimed, at-home assignment)

- [ ] The **Smart Upload** panel appears on the upload page. It doesn't appear on proctored
      tests or graded pages.
- [ ] **Choose PDF** with a multi-page PDF. Thumbnails appear per question.
- [ ] Type page ranges (e.g. `Q1: 1-2, Q2: 3`). Overlapping ranges, an empty question or unused
      pages give a clear warning.
- [ ] Rotate one page (**Rotate 90°**), then **Place in questions**. Each question's upload box on
      Crowdmark shows the right pages, with the rotated page upright.
- [ ] **Submission Guard sees the parts:** include a blank page in one range, place, and press
      Submit. "Before you submit" lists the blank page under the right question.
- [ ] Drag a whole PDF onto the panel: the panel takes it, and the Guard shows no extra
      warnings for that file.
- [ ] If a question can't be found, its part is downloaded with a note saying where it goes.
- [ ] Turn **Smart Upload** off in Settings and reload: the panel is gone.

## 6. Archive

- [ ] On a graded assessment: the **Download PDF** panel appears. Click it. The PDF has a cover
      (course, assessment, score, comments by question with page numbers), then every page in
      order. Ticks and comments are drawn where Crowdmark shows them.
- [ ] The file name is like `MATH 135 - W3 - Graded.pdf`.
- [ ] On a course page: **Download all graded work (N)** shows the right N. Click it:
      - [ ] one inactive tab at a time opens next to the course tab, shows "Saving this graded
            assessment…", and closes by itself;
      - [ ] there's a pause of a few seconds between tabs;
      - [ ] progress updates; **Cancel** closes the current tab and saves nothing;
      - [ ] the ZIP has one PDF per assessment (plus `Not included.txt` if any were skipped).
- [ ] Close the course tab mid-download: the job tab closes too.
- [ ] Turn **Archive** off in Settings: neither button appears.

## 7. MVP regression

- [ ] **Deadlines**: open the course list and two course pages. The popup's Deadlines tab lists
      their work in Overdue / Today / This week / Later; submitted items are greyed out.
- [ ] **Badge**: the toolbar badge counts unsubmitted work due in the next 7 days.
- [ ] **Reminders**: with a near deadline (or the time-travel steps in README → Testing by hand),
      a notification arrives; clicking it opens the assessment.
- [ ] **Receipts**: click **Show submission log** on a course page. The popup shows a receipt with
      times, file names and MD5s.
- [ ] **Upload failure** warning (if you can trigger one; otherwise covered by tests): red
      banner on the course page and a notification.
- [ ] **Submission Guard** on an open untimed assignment: an empty question, a blank page and a
      HEIC photo are each caught; **Submit anyway** submits.
- [ ] **Settings**: reminder times save; **Delete all Markwise data** empties the Deadlines,
      Grades and Study tabs.
- [ ] The popup footer and Settings say Markwise is not affiliated with Crowdmark. No Crowdmark
      logo appears anywhere.

## 8. Network and privacy

With DevTools → Network open (and "Preserve log" on) through sections 2 to 7:

- [ ] Filter by `assets.crowdmark.com`: requests initiated by Markwise appear **only** after you
      click an Archive download, one image at a time. Crowdmark's own page loads also appear;
      those are expected.
- [ ] Filter by `app.crowdmark.com/api`: everything is Crowdmark's own page traffic. Markwise
      adds nothing (no repeated or extra API calls).
- [ ] No requests to any other domain from Markwise (service worker console → Network, too).
- [ ] Group submission logs: the saved receipt contains no groupmate names or emails
      (Application → Extension storage → `receipts`).
- [ ] Storage contains no image URLs (search `exam_pages` in the `grades` value: no hits).
