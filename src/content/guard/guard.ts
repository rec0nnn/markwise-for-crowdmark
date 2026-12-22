// Submission Guard. Loaded lazily by the content script, only on untimed, student-upload
// assessment pages (see guardEligible) and only when the Guard setting is on.
//
//  - When files are chosen (file input or drag-and-drop): HEIC / oversized files get a dialog
//    offering a fix before Crowdmark sees them; other files are checked in the background for
//    blank and rotated pages.
//  - When Submit is clicked: if anything is flagged (empty questions, blank/rotated pages), the
//    click is held and a dialog offers "Go back and fix" or "Submit anyway". If nothing is flagged
//    the click passes through untouched. Checks still running after 300 ms show progress and can be
//    skipped. The student can always submit.

import { fileProblems, formatBytes } from './checks';
import { analyzeFile, previewThumb } from './analyze';
import { downloadFiles, fixFiles, setInputFiles } from './convert';
import { issueCountTitle, showModal, waitForChecks } from './modal';
import type { Issue } from './types';
import { findEmptyQuestions, questionLabelFor, submitControlFrom, uploadInputFor } from '../crowdmark/upload-page';
import { showBanner } from '../ui/banner';

export interface GuardHandle {
  stop(): void;
}

/** Events Markwise dispatched itself; its own listeners let them through. */
const replayed = new WeakSet<Event>();
/** Must match HOST_ID in src/content/smart-upload/panel.ts (tests/guard.test.ts checks this). */
export const SMART_UPLOAD_HOST_ID = 'markwise-smart-upload-host';

function replayChange(input: HTMLInputElement): void {
  for (const type of ['input', 'change']) {
    const ev = new Event(type, { bubbles: true });
    replayed.add(ev);
    input.dispatchEvent(ev);
  }
}

async function problemIssues(files: File[], question?: string): Promise<Issue[]> {
  const out: Issue[] = [];
  for (const f of files) {
    for (const p of fileProblems(f)) {
      if (p === 'heic') out.push({ kind: 'heic', file: f.name, question });
      else out.push({ kind: p, file: f.name, bytes: f.size, question, thumb: await previewThumb(f) });
    }
  }
  return out;
}

export function startGuard(): GuardHandle {
  /** Issues found in files added on this page, keyed by file identity. */
  const flagged = new Map<string, Issue[]>();
  const pending = new Set<Promise<void>>();
  let bypassSubmit = false;
  let stopped = false;

  const fileKey = (f: File) => `${f.name}|${f.size}|${f.lastModified}`;

  function checkInBackground(files: File[], question?: string): void {
    for (const f of files) {
      const key = fileKey(f);
      if (flagged.has(key)) continue;
      const p = analyzeFile(f, question).then((issues) => {
        if (stopped) return;
        flagged.set(key, issues);
        const first = issues[0];
        if (!first || first.kind === 'empty-question') return;
        const what = first.kind === 'blank-page' ? 'looks blank' : 'looks rotated';
        const pageText = 'pages' in first && first.pages > 1 ? `Page ${first.page} of ` : '';
        showBanner({
          tone: 'warn',
          title: `${pageText}${f.name} ${what}`,
          body:
            issues.length > 1
              ? `${issues.length} pages in this file may need a look before you submit.`
              : 'You can keep going; Markwise will remind you before you submit.',
        });
      });
      pending.add(p);
      void p.finally(() => pending.delete(p));
    }
  }

  /** Dialog for files Crowdmark would reject. */
  async function decideOnProblemFiles(files: File[], question?: string): Promise<'fix' | 'original' | 'cancel'> {
    const issues = await problemIssues(files, question);
    const hasHeic = issues.some((i) => i.kind === 'heic');
    const hasBig = issues.some((i) => i.kind !== 'heic');
    const fixLabel = hasHeic && hasBig ? 'Convert and shrink' : hasHeic ? 'Convert to JPG' : 'Compress';
    const n = new Set(issues.map((i) => ('file' in i ? i.file : ''))).size;
    return showModal({
      title: `${n} ${n === 1 ? 'file' : 'files'} Crowdmark may reject`,
      intro: 'Markwise can fix them on this computer before they upload.',
      issues,
      note: hasBig
        ? `Compressing re-saves pages as images (PDFs at 150 DPI). Sizes: ${files.map((f) => `${f.name} ${formatBytes(f.size)}`).join(', ')}.`
        : undefined,
      buttons: [
        { value: 'cancel', label: 'Cancel' },
        { value: 'original', label: 'Upload as is' },
        { value: 'fix', label: fixLabel, primary: true },
      ],
      cancelValue: 'cancel',
    });
  }

  async function fixOrFallback(files: File[], target: HTMLInputElement | null, question?: string): Promise<void> {
    let fixed: File[];
    try {
      fixed = await fixFiles(files);
    } catch (err) {
      console.warn('[Markwise] fix failed', err);
      showBanner({
        tone: 'error',
        title: "Markwise couldn't convert the file",
        body: 'Nothing was uploaded. Try converting it yourself (e.g. export as JPG), then upload again.',
      });
      return;
    }
    if (target && setInputFiles(target, fixed)) {
      replayChange(target);
      checkInBackground(fixed, question);
      return;
    }
    downloadFiles(fixed);
    showBanner({
      tone: 'warn',
      title: 'Fixed file downloaded',
      body: `Markwise couldn't hand it to Crowdmark directly. Drag ${fixed.map((f) => f.name).join(', ')} from your Downloads into ${question ?? 'the question'}.`,
    });
  }

  // ---- file inputs ----
  const onChange = (e: Event) => {
    if (replayed.has(e)) return;
    const input = e.target;
    if (!(input instanceof HTMLInputElement) || input.type !== 'file' || !input.files?.length) return;
    const files = [...input.files];
    const question = questionLabelFor(input);
    if (!files.some((f) => fileProblems(f).length > 0)) {
      checkInBackground(files, question);
      return; // untouched
    }
    // Hold the files back from Crowdmark until the student decides.
    e.stopImmediatePropagation();
    void decideOnProblemFiles(files, question).then(async (choice) => {
      if (choice === 'cancel') {
        input.value = '';
      } else if (choice === 'original') {
        replayChange(input);
        checkInBackground(files, question);
      } else {
        await fixOrFallback(files, input, question);
      }
    });
  };

  // ---- drag and drop ----
  const onDrop = (e: DragEvent) => {
    if (replayed.has(e) || !e.dataTransfer?.files.length) return;
    // A whole PDF dropped on the Smart Upload panel is not an upload: Smart Upload splits it and
    // places the parts with change events, which the Guard checks like any other file choice.
    // (Id string from src/content/smart-upload/panel.ts HOST_ID; not imported to keep pdf.js-free.)
    if (e.composedPath().some((n) => n instanceof Element && n.id === SMART_UPLOAD_HOST_ID)) return;
    const files = [...e.dataTransfer.files];
    const target = e.target instanceof Element ? e.target : null;
    const question = questionLabelFor(target);
    if (!files.some((f) => fileProblems(f).length > 0)) {
      checkInBackground(files, question);
      return; // untouched
    }
    e.preventDefault();
    e.stopImmediatePropagation();
    const original = e.dataTransfer;
    void decideOnProblemFiles(files, question).then(async (choice) => {
      if (choice === 'original' && target) {
        const again = new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: original });
        replayed.add(again);
        target.dispatchEvent(again);
        checkInBackground(files, question);
      } else if (choice === 'fix') {
        await fixOrFallback(files, uploadInputFor(target), question);
      }
    });
  };

  // ---- submit ----
  function currentIssues(): Issue[] {
    const empty = findEmptyQuestions() ?? [];
    const out: Issue[] = empty.map((q): Issue => ({ kind: 'empty-question', question: q }));
    for (const list of flagged.values()) out.push(...list);
    return out;
  }

  function resubmit(control: HTMLElement): void {
    bypassSubmit = true;
    try {
      control.click();
    } finally {
      bypassSubmit = false;
    }
  }

  const onClick = (e: MouseEvent) => {
    if (bypassSubmit) return;
    const control = submitControlFrom(e.target);
    if (!control) return;
    if (pending.size === 0 && currentIssues().length === 0) return; // all clear: untouched
    e.preventDefault();
    e.stopImmediatePropagation();
    void (async () => {
      // Quick checks finish unseen; slow ones show progress and a way to skip them.
      const waited = await waitForChecks([...pending]);
      if (waited === 'back') return;
      if (waited === 'skip') {
        resubmit(control);
        return;
      }
      const issues = currentIssues();
      if (issues.length === 0) {
        resubmit(control);
        return;
      }
      const fileIssues = issues.some((i) => i.kind !== 'empty-question');
      const choice = await showModal({
        title: issueCountTitle(issues.length),
        intro: 'You can still submit.',
        issues,
        note: fileIssues
          ? 'Page checks cover files you added on this page. If you already removed or replaced one, skip it.'
          : undefined,
        buttons: [
          { value: 'back', label: 'Go back and fix', primary: true },
          { value: 'submit', label: 'Submit anyway' },
        ],
        cancelValue: 'back',
      });
      if (choice === 'submit') resubmit(control);
    })();
  };

  window.addEventListener('change', onChange, true);
  window.addEventListener('drop', onDrop, true);
  window.addEventListener('click', onClick, true);
  console.info('[Markwise] Submission Guard on (upload-page structure is assumed; see crowdmark/upload-page.ts)');

  return {
    stop() {
      stopped = true;
      window.removeEventListener('change', onChange, true);
      window.removeEventListener('drop', onDrop, true);
      window.removeEventListener('click', onClick, true);
    },
  };
}
