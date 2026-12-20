# Assumed fixtures (NOT real Crowdmark pages)

`assignment-upload.html` is a **hand-written guess** at Crowdmark's upload screen, made before
any open assignment was available to capture. It reuses what *is* real from
`../assignment-graded.html` (question labels are `<h3 class="question-label">`, page images come
from `/exam_pages/` URLs) and guesses the rest (a file input per question, thumbnails, a
"Submit assignment" button).

Tests that use it prove the Guard logic works *if* the real page looks like this. They do not
prove Crowdmark looks like this. Replace it with a real capture (`../assignment-unsubmitted.html`)
as soon as one is available, then delete this folder.
