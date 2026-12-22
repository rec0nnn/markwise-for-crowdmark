// =====================================================================================
//  ASSUMED STRUCTURE. NOT YET VERIFIED AGAINST A REAL CROWDMARK UPLOAD PAGE.
// =====================================================================================
// Written before any open assignment was available to capture (see fixtures/NOTES.md).
// Every guess about the upload screen lives in this file and nowhere else. Replace them with
// real selectors once fixtures/assignment-unsubmitted.html exists, and update the tests in
// tests/upload-page.test.ts to use that fixture.
//
// What is real (from fixtures/assignment-graded.html, the graded view of the same assessment):
//   - each question is labelled by <h3 class="question-label">Q1(a)</h3>
//   - page images are served from URLs containing "/exam_pages/"
// What is guessed:
//   - the upload screen uses the same question labels
//   - each question's block contains an <input type="file"> (often hidden) and, once pages are
//     uploaded, <img> thumbnails (from /exam_pages/ or local blob:/data: previews)
//   - the submit control is a <button> whose text is "Submit" / "Submit assignment" / similar
//
// Failure mode: if any of this doesn't match, these functions return nothing, and the Guard
// simply doesn't intervene. They never throw.

const LABEL_SELECTOR = '.question-label';
const LABEL_TEXT = /^Q\s?\d+[a-z]?(\s?\([a-z0-9ivx]+\))*$/i;
const SUBMIT_TEXT = /^submit(\s+(assignment|assessment|work|answers|now))?$/i;
const PAGE_IMG = /\/exam_pages\/|^blob:|^data:image\//;

export interface QuestionBlock {
  label: string;
  element: Element;
  /** Pages currently shown in the block. */
  pageCount: number;
  /** Does the block look like an upload target? */
  hasUploadInput: boolean;
}

function textOf(el: Element): string {
  return (el.textContent ?? '').replace(/\s+/g, ' ').trim();
}

function labelElements(root: ParentNode): Element[] {
  const byClass = [...root.querySelectorAll(LABEL_SELECTOR)];
  if (byClass.length > 0) return byClass.filter((e) => LABEL_TEXT.test(textOf(e)));
  // Fallback: headings whose whole text is a question label.
  return [...root.querySelectorAll('h2, h3, h4')].filter((e) => LABEL_TEXT.test(textOf(e)));
}

/** The largest ancestor of `label` that contains no other question label. */
function blockFor(label: Element, all: Set<Element>): Element {
  let block: Element = label;
  for (let p = label.parentElement; p && p !== document.body; p = p.parentElement) {
    let others = 0;
    for (const l of all) if (l !== label && p.contains(l)) others++;
    if (others > 0) break;
    block = p;
  }
  return block;
}

export function findQuestionBlocks(root: ParentNode = document): QuestionBlock[] {
  try {
    const labels = labelElements(root);
    const set = new Set(labels);
    return labels.map((l) => {
      const element = blockFor(l, set);
      const pageCount = [...element.querySelectorAll('img')].filter((img) =>
        PAGE_IMG.test(img.getAttribute('src') ?? ''),
      ).length;
      return {
        label: textOf(l),
        element,
        pageCount,
        hasUploadInput: !!element.querySelector('input[type="file"]'),
      };
    });
  } catch {
    return [];
  }
}

/**
 * Upload questions with no pages. Returns null when the page doesn't look like an upload screen
 * at all (no question block has an upload input), so callers can skip the check.
 */
export function findEmptyQuestions(root: ParentNode = document): string[] | null {
  const blocks = findQuestionBlocks(root).filter((b) => b.hasUploadInput);
  if (blocks.length === 0) return null;
  return blocks.filter((b) => b.pageCount === 0).map((b) => b.label);
}

/** The question label an element (e.g. a file input or drop target) belongs to, if any. */
export function questionLabelFor(el: Element | null, root: ParentNode = document): string | undefined {
  if (!el) return undefined;
  try {
    return findQuestionBlocks(root).find((b) => b.element.contains(el))?.label;
  } catch {
    return undefined;
  }
}

/** The file input of the question block containing `el` (e.g. a drop zone), if any. */
export function uploadInputFor(el: Element | null, root: ParentNode = document): HTMLInputElement | null {
  if (!el) return null;
  try {
    const block = findQuestionBlocks(root).find((b) => b.element.contains(el));
    return block?.element.querySelector<HTMLInputElement>('input[type="file"]') ?? null;
  } catch {
    return null;
  }
}

/** If the event target is (inside) the submit control, return that control. */
export function submitControlFrom(target: EventTarget | null): HTMLElement | null {
  if (!(target instanceof Element)) return null;
  const el = target.closest('button, [role="button"], input[type="submit"]');
  if (!(el instanceof HTMLElement)) return null;
  if ((el as HTMLButtonElement).disabled || el.getAttribute('aria-disabled') === 'true') return null;
  const text = el instanceof HTMLInputElement ? el.value : textOf(el);
  return SUBMIT_TEXT.test(text.trim()) ? el : null;
}

/** Crowdmark's own file inputs (Markwise's panels keep theirs inside shadow roots). */
const hasUploadBox = (root: ParentNode) => !!root.querySelector('input[type="file"]');

/**
 * Resolves true once the page has an upload box, false if cancelled first. Smart Upload and the
 * Submission Guard wait for it, so a graded or closed assessment (no upload box) loads neither.
 */
export function whenUploadBoxAppears(root: ParentNode & Node = document): { ready: Promise<boolean>; cancel(): void } {
  let cancel = () => {};
  const ready = new Promise<boolean>((resolve) => {
    if (hasUploadBox(root)) return resolve(true);
    const observer = new MutationObserver(() => {
      if (!hasUploadBox(root)) return;
      observer.disconnect();
      resolve(true);
    });
    observer.observe(root, { childList: true, subtree: true });
    cancel = () => {
      observer.disconnect();
      resolve(false);
    };
  });
  return { ready, cancel: () => cancel() };
}

/**
 * Where the receipt notice goes on an assessment page: the top of `section.main-content`, after the
 * title when the title sits inside it. Real on both graded pages in fixtures/ (there the title is in a
 * header above the section); the open-assignment layout is assumed (fixtures/assumed/).
 * Returns null until Crowdmark has rendered the section.
 */
export function receiptNoticeAnchor(root: ParentNode = document): { parent: Element; before: Element | null } | null {
  const main = root.querySelector('section.main-content');
  if (!main) return null;
  const first = main.firstElementChild;
  if (first && /^H[12]$/.test(first.tagName)) return { parent: main, before: first.nextElementSibling };
  return { parent: main, before: first };
}
