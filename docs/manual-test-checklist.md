# Manual test checklist: v1.2.0 on real Crowdmark

Run this on real Crowdmark before uploading to the Chrome Web Store. Tick each box; write down
anything that doesn't match (with a screenshot) and capture the page per `fixtures/README.md` if a
parser looks wrong.

## 0. Setup

- [ ] `npm run build`, then in `chrome://extensions` (Developer mode) **Load unpacked** → `dist/`.
      Remove any older Markwise first.
- [ ] The extensions page shows **Markwise for Crowdmark 1.2.0** with no errors. "Inspect views:
      service worker" opens with no red errors in its console.
- [ ] Details → Permissions lists only: read and change your data on `app.crowdmark.com`,
      display notifications. (Storage and alarms aren't shown to users.) Nothing about
      downloads, tabs or other sites.
- [ ] Clicking the Markwise icon opens Markwise in Chrome's **side panel**, not a popup. Switch
      tabs, and use Study → **Ask AI to explain**: the panel stays open until you close it.
- [ ] Settings (right-click the toolbar icon → Options) shows the new section **Grades, Smart
      Upload and Archive** with four switches, all on (the fourth is **Collect my grades and
      receipts when I open a course**).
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
- [ ] Grader comments: in the **Study** tab, pick this assessment in the menu. A comment you can
      see on the page is under the right question. On a page with two questions (e.g. Q4a/Q4b), each
      comment is under the right one.
- [ ] Click **Hide feedback** on the graded page, then reload. The saved comments are still there.
- [ ] Turn **Record my grades** off in Settings, open another graded assessment: nothing new is
      recorded. Turn it back on.
- [ ] Open an ungraded or upload page: nothing is recorded, and Settings → Your data doesn't
      report a parse problem.

### 2b. Course-page collection (v1.1)

Start from an empty Markwise (Settings → Delete all Markwise data), DevTools → Network open on the
Crowdmark tab, filtered by `app.crowdmark.com/api`.

- [ ] Open a course page and stay on it. In the console: `[Markwise] collected N grade(s) and M
      receipt(s) in K request(s)`. The Network tab shows first one
      `assignments?…is-timed-enabled…&filter[course]=…` request, then `student/results/…` and
      `submission_logs/…`, never more than 3 at once. A 12-assessment course takes a few seconds.
      (A `filter[exam-master-slug]` request appears only for an assessment the course answer
      didn't cover.)
- [ ] Without opening any assessment, the popup's **Grades** tab lists every graded assessment in
      that course with Crowdmark's totals, and **Recent receipts** lists the submitted ones.
- [ ] Proctored tests have real per-question maximums and comments (Study tab), same as when
      opened.
- [ ] Reload the course page: the console says nothing new, and no `student/results` or
      `submission_logs` requests appear (already up to date). A course with a timed assessment makes one
      `is-timed-enabled` request.
- [ ] Open a course page and leave it within a second or two: the requests stop (the console says
      `stopped: left-page`).
- [ ] Turn off **Collect my grades and receipts when I open a course**, delete all data, open the
      course: no `student/results` or `submission_logs` requests; the deadlines still appear.
      Turn it back on.
- [ ] A timed assessment in the course (if you have one): the console lists it under
      `skipped (timed or unknown)`, and it never appears in the Grades tab.

## 3. Grade Tracker (popup → Grades)

- [ ] **Read them from the syllabus PDF** (in Add weights): a Markwise tab opens with the course
      selected. Choose a real syllabus PDF. The weights and drop-lowest numbers it fills in match
      the syllabus; "Where these came from" shows the lines it used. Fix anything wrong, **Save**:
      the popup's course card shows the new weights, and recorded assessments are already sorted
      ("Auto: Quizzes", in grey italics).
- [ ] **Course outline link**: open your course on outline.uwaterloo.ca (signed in), copy the
      address, paste it in the syllabus import, **Read outline**. Chrome asks once to allow
      outline.uwaterloo.ca; Allow. The course picker switches to the matching course and the weights
      appear. Signed out (or in a private window): a clear "sign in first" message, nothing saved.
      If the outline page builds its content with JavaScript, no weights are found: report it and
      save a copy of the page (`fixtures/README.md`) so the reader can be fixed.
- [ ] A syllabus with two schemes ("better of"): both appear as buttons; switching fills in the
      other one.
- [ ] A scanned syllabus (no text): a clear message asks you to paste the grading section; pasting
      it and **Read pasted text** works.

- [ ] **Add weights** for a course: e.g. Assignments 30 % with drop lowest 1, Midterm 30 %,
      Final 40 %. Each assessment is sorted automatically ("Auto: …") from its title: "Quiz 4" →
      Quizzes, "Midterm" → Midterm, "W3" → a category starting with W, or the only non-exam
      category. The running average matches a hand calculation (graded categories only, weights
      scaled).
- [ ] Change one assessment's category: it sticks (no longer "Auto"), and others of the same series
      ("W4", "W5" after changing "W3") follow it. **Not counted** leaves it out; **Auto: …** hands
      it back. Anything that can't be sorted shows "Auto: not sure" and the card says so.
- [ ] **Sort several**: tick a series chip (e.g. "W…" or "Quiz…"), or shift-click a range, pick a
      category, **Move**: all of them move at once and the average updates. "Not sorted" selects
      the ones Markwise couldn't place.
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
- [ ] The assessment menu lists the course's graded assessments, newest first, each with its score
      and "N wrong" (or "all correct"). Picking one shows only its wrong questions; **All
      assessments** shows them all again. Switching course resets it to All. There's no search box.
- [ ] There is no "Draft regrade request" link anywhere (removed in 1.1).
- [ ] **Open mistake notebook** opens a Markwise page for the course. Print preview (Ctrl+P) shows
      it cleanly on paper (no menus or buttons, ruled space for notes, nothing cut off).
- [ ] The notebook looks like the Study tab: the same assessment menu (newest first, "All
      assessments (N)"), uppercase assessment headings with the score, rows with question, score
      and red marks lost, and **Ask AI to explain**. Picking an assessment shows only it and survives
      a reload; every grader comment is shown in full.

## 4b. Ask AI (v1.1)

Needs a graded, untimed assessment and a Claude or ChatGPT account signed in.

- [ ] On W3 (at-home), an **Ask AI** button sits bottom-right. Clicking it opens the panel with the
      questions you lost marks on first (Q3 · 4.5/5).
- [ ] **Assignment PDF**: choose the W3 assignment PDF. "Found N of M questions"; the text for Q3
      matches the assignment. Fix it if not; it's remembered next time.
- [ ] **Ask Claude**: a claude.ai tab opens next to Crowdmark with the message typed in (course,
      W3, Q3, 4.5/5, the grader's comment, the question text). The panel says page 1 is copied.
      Ctrl+V pastes the page **with the grader's marks drawn on it**, readable. Enter: Claude
      explains the mistake and gives a solution.
- [ ] A question spanning 2+ pages: "Copy page 2 of N" buttons copy each page.
- [ ] Settings → Chatbot → ChatGPT: the button says **Ask ChatGPT** after a reload; chatgpt.com
      opens with the message. (If ChatGPT sends it at once, before you paste, it should ask for the
      image; paste it in the next message.)
- [ ] On the CS 135 Midterm (proctored): no PDF picker; the message says the question is printed
      on the scanned pages; the pasted page shows it.
- [ ] CS 135 Midterm, multiple choice: the list has **MC 1 · you chose D, answer C** etc. (only the
      wrong ones), not "MC p1". **Pages to send** has one tick-box per page with a guessed booklet
      page ticked; if it is wrong, tick the right one (remembered after a reload). Ask: the pasted
      image is that printed page, not the bubble sheet, and the message says which number and both
      answers.
- [ ] Any question: **Pages to send** ticks the question's own pages. Ticking a page scrolls
      Crowdmark's page to that picture. Untick all and Ask: "Tick the pages to send for …", nothing
      opens. Tick two pages: both are sent/copied. After a reload the choice is still ticked.
- [ ] MATH 137 Midterm (multiple choice shares pages with SA/LA questions): **Pages to send**
      offers every page and a booklet page (1 to 10, not the bubble sheet on 11) is ticked.
- [ ] Popup → Study → **Ask AI to explain** on a question: the graded page opens with the panel
      open on that question.
- [ ] No Ask AI button on a timed, ungraded or upload page. Settings → **Ask AI about my graded
      work** off hides it.
- [ ] Network: nothing goes to claude.ai/chatgpt.com before you click; the only new requests on
      click are the page images from `assets.crowdmark.com`.
- [ ] **Attach my pages and send it for me** (Settings): turning it on makes Chrome ask for
      claude.ai and chatgpt.com; Allow. Ask on W3 and on a CS 135 Midterm MC question, once with
      Claude and once with ChatGPT: the chat opens empty, then the question is typed in, the
      marked page(s) appear as attachments, and it is sent once they finish uploading. The panel
      says "Sent to Claude". If any step doesn't happen, note which (typing, attaching, sending):
      neither site is in fixtures/, so these steps were only tested on stand-in pages.
- [ ] Signed out of the chatbot with the switch on: the tab falls back to the question in the
      address, and the panel gives the paste steps. Switch off: Chrome's permission is removed
      (chrome://extensions → Markwise → Details → Site access).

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
- [ ] **Receipts**: with collection off, click **Show submission log** on a course page. The popup
      shows a receipt with times, file names and MD5s.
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
- [ ] Filter by `app.crowdmark.com/api`: apart from the course-page collection in 2b (only on
      course pages, only for missing data, at most 3 at once), everything is Crowdmark's own page
      traffic. Nothing is requested on assessment pages, the course list or upload pages.
- [ ] No requests to any other domain from Markwise (service worker console → Network, too),
      apart from the chatbot tab Ask AI opens when you click it.
- [ ] Group submission logs: the saved receipt contains no groupmate names or emails
      (Application → Extension storage → `receipts`).
- [ ] Storage contains no image URLs (search `exam_pages` in the `grades` value: no hits).
