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

## 2026-12-21 - Agent C - Let the student remove a course's recorded grades
File(s): AGENTS.md (storage table: `grades` is "written by Agent A only"), possibly src/shared/storage.ts
Change: Either (a) allow the Grade Tracker to delete `grades` entries for one course when the
student deletes that course in the popup, or (b) add a key `hiddenCourses?: string[]` (course
slugs) that the Grade Tracker writes and the popup uses to hide a course's card.
Why: "Delete course" can only remove the student's own `courseConfigs` entry today. A course with
recorded grades keeps its card, because those grades stay in `grades`.
Workaround in the meantime: Delete removes the course's weights, categories and edited marks.
For a course with grades, the confirm text says the recorded grades stay and the course stays
listed. A course set up with no grades yet is removed completely.
Status: open
