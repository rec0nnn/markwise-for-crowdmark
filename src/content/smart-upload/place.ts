// Puts each question's part into that question's upload area. Uses the Guard's DataTransfer
// helper (setInputFiles) and then fires the same input/change events a real file choice would.
// Those events are not marked as Markwise's own, so the Submission Guard sees the files exactly
// as if the student had chosen them: it checks them in the background and again on Submit.
//
// Every Crowdmark selector stays in crowdmark/upload-page.ts (assumed structure for now).

import { findQuestionBlocks, type QuestionBlock } from '../crowdmark/upload-page';
import { downloadFiles, setInputFiles } from '../guard/convert';
import { labelKey } from './ranges';

export interface PlacedPart {
  label: string;
  file: File;
}

export interface PlaceResult {
  placed: PlacedPart[];
  /** Parts that were downloaded instead, with the question they belong to. */
  downloaded: PlacedPart[];
}

/** Upload-question labels found on the page, in page order. */
export function uploadQuestionLabels(root: ParentNode = document): string[] {
  return uploadBlocks(root).map((b) => b.label);
}

function uploadBlocks(root: ParentNode): QuestionBlock[] {
  return findQuestionBlocks(root).filter((b) => b.hasUploadInput);
}

function fireChosen(input: HTMLInputElement): void {
  for (const type of ['input', 'change']) input.dispatchEvent(new Event(type, { bubbles: true }));
}

/**
 * Places every part it can. Parts whose question isn't found, or whose input refuses the file,
 * are downloaded (one download per file) so the student can drag them in by hand.
 */
export function placeParts(parts: readonly PlacedPart[], root: ParentNode = document): PlaceResult {
  const result: PlaceResult = { placed: [], downloaded: [] };
  let blocks: QuestionBlock[] = [];
  try {
    blocks = uploadBlocks(root);
  } catch {
    blocks = [];
  }
  for (const part of parts) {
    let ok = false;
    try {
      const block = blocks.find((b) => labelKey(b.label) === labelKey(part.label));
      const input = block?.element.querySelector<HTMLInputElement>('input[type="file"]');
      if (input && setInputFiles(input, [part.file])) {
        fireChosen(input);
        ok = true;
      }
    } catch (err) {
      console.warn('[Markwise] Smart Upload could not place', part.label, err);
    }
    (ok ? result.placed : result.downloaded).push(part);
  }
  if (result.downloaded.length) downloadFiles(result.downloaded.map((p) => p.file));
  return result;
}

/** Pages already showing in each upload question (to warn before adding more). */
export function existingPageCounts(root: ParentNode = document): Map<string, number> {
  const out = new Map<string, number>();
  try {
    for (const b of uploadBlocks(root)) out.set(labelKey(b.label), b.pageCount);
  } catch {
    // nothing
  }
  return out;
}
