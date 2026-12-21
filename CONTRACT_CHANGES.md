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

## 2026-12-21 - Agent B - Guard should ignore drops on the Smart Upload panel
File(s): src/content/guard/guard.ts
Change: in the Guard's `onDrop` (window, capture phase), return early when the event's
`composedPath()` contains the element with id `markwise-smart-upload-host` (exported as
`HOST_ID` from `src/content/smart-upload/panel.ts`; a string compare avoids importing it).
`change` events from the panel's own file picker don't need this: they aren't composed, so they
never leave the shadow root.
Why: drop events are composed, so a whole-assignment PDF dropped on the Smart Upload panel also
reaches the Guard, which treats it as an upload to no question. For a normal PDF it analyses the
whole file and its blank/rotated warnings show again in "Before you submit", even though that
file is never uploaded. For a PDF over 25 MB it calls `stopImmediatePropagation()` and opens
"Crowdmark may reject these files", so the panel never gets the file.
Placed parts are unaffected: Smart Upload sets them on Crowdmark's inputs and fires plain
`input`/`change` events, so the Guard checks each part as if the student had chosen it.
Workaround in the meantime: the panel's "Choose PDF" button is unaffected. Dropping works for
PDFs under 25 MB but may cause the extra warnings described above.
Status: open

## 2026-12-21 - Agent B - Options toggle for Smart Upload
File(s): src/options/Options.tsx
Change: add the `smartUploadEnabled` switch ("Smart Upload: split one PDF across questions on
upload pages") now that the feature is implemented on v1-smart-upload.
Why: AGENTS.md says the integrator adds a feature's toggle once it ships.
Workaround in the meantime: none needed; it defaults to on.
Status: open
