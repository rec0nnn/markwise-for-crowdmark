# Contract change requests

Feature agents: you may **append** here (never edit others' entries). The integrator applies or
declines each one. Until then, work around it in your own files with mocks.

Format:

```
## <date> - <agent> - <short title>
File(s): <integrator-owned path(s)>
Change: <exactly what you need, e.g. a new field with its type and meaning>
Why: <what it unblocks>
Workaround in the meantime: <what you did instead>
Status: open
```

---

<!-- Append requests below this line. -->


## 2026-12-21 - Agent A - Forward the graded result JSON on assessment pages
File(s): `src/content/main-world.iife.ts`
Change: in `wanted()`, also pass on `GET /api/v1/student/results/<uuid>` (path
`/^\/api\/v1\/student\/results\/[0-9a-f-]{36}$/i`) when the page is `/student/assessments/<slug>`.
Same `{__markwise: 1, kind: 'api-response', url, body}` message as today. No change to the
isolated content script is needed: `classifyApiUrl` ignores the URL, and the grades recorder
(`src/content/grades/recorder.ts`) listens for it only while the feature registry has it running,
i.e. only after the timed check said untimed. It re-checks the URL (`isStudentResultUrl`) and that
the JSON's exam-master is the page's slug before reading it.
Why: the DOM can't show two things the JSON has: the release time (`marks-sent-at`) and, on
proctored tests, each question's maximum. Without the JSON, a proctored test's questions are stored
with `outOf: 0` (= unknown) and `returnedAt` is when Markwise first saw the grade. The JSON also
assigns comments to questions exactly instead of by position on a shared page.
Caveat: the result request may finish before the timed-check metadata does. The recorder then
misses the message and records from the DOM; a later JSON fills in the gaps (merge keeps the best
of both). If you'd rather not lose it, buffer the last result message in `index.iife.ts` and hand
it to features on start (would need a `PageContext` or `start()` change).
Workaround in the meantime: DOM parsing (`parseGradedDom` in `graded.ts`); JSON path fully tested
against `fixtures/api/student-result-*.json`.
Status: open


## 2026-12-21 - Agent A - `QuestionResult.outOf` unknown on proctored pages (DOM only)
File(s): `src/shared/types.ts`
Change: none required if the JSON request above is accepted. Otherwise consider
`outOf: number | null` (null = page doesn't show it).
Why: proctored graded pages show only points earned per question, never the maximum. Today the
DOM parser stores `0` and documents it as "unknown". Agents C and E: treat a question with
`outOf === 0` and a non-null `score` as "maximum unknown", not as a bonus. Assessment totals
(`GradedAssessment.outOf`) are always known.
Workaround in the meantime: `outOf: 0`; once the JSON is seen, the merge fills in the real value.
Status: open


## 2026-12-21 - Agent A - Parser signatures gained an optional `result` argument (FYI, no action)
File(s): none (own file `src/content/crowdmark/graded.ts`)
Change: `parseGradedAssessment(doc, url, result?)` and `getGradedPageImages(doc, result?)` take an
optional result JSON body. The existing two/one-argument calls behave as agreed. Also new:
`parseStudentResult(body, url)`, `isStudentResultUrl(url)`, `assessmentIdFromUrl(url)`,
`isGradedPage(doc)`, `parseGradedPage(doc, url, result?)` (adds `source: 'json' | 'dom'`).
`getGradedPageImages` sizes are 0 without the JSON (the DOM has no pixel sizes).
`QuestionResult.pageRefs[n]` indexes `getGradedPageImages()[n - 1]`. Proctored cover pages come
before the first question and have `questionLabel: ''`. `NotImplementedError` is still exported
but never thrown.
Status: info
