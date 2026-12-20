// Tests the ASSUMED upload-page structure (src/content/crowdmark/upload-page.ts) against a
// hand-written stand-in page, and checks it stays inert on a real Crowdmark page.
import { beforeEach, describe, expect, it } from 'vitest';
import {
  findEmptyQuestions,
  findQuestionBlocks,
  questionLabelFor,
  submitControlFrom,
  uploadInputFor,
} from '../src/content/crowdmark/upload-page';
import assumedUpload from '../fixtures/assumed/assignment-upload.html?raw';
import realGraded from '../fixtures/assignment-graded.html?raw';

function load(html: string): void {
  document.body.innerHTML = new DOMParser().parseFromString(html, 'text/html').body.innerHTML;
}

describe('assumed upload page', () => {
  beforeEach(() => load(assumedUpload));

  it('finds each question with its page count', () => {
    expect(findQuestionBlocks().map((b) => [b.label, b.pageCount, b.hasUploadInput])).toEqual([
      ['Q1(a)', 1, true],
      ['Q1(b)', 0, true],
      ['Q2', 2, true],
    ]);
  });

  it('lists questions with no pages', () => {
    expect(findEmptyQuestions()).toEqual(['Q1(b)']);
  });

  it('maps a file input or drop target to its question', () => {
    const inputs = document.querySelectorAll('input[type="file"]');
    expect(questionLabelFor(inputs[2]!)).toBe('Q2');
    const dropText = document.querySelectorAll('.upload-dropzone p')[1]!;
    expect(questionLabelFor(dropText)).toBe('Q1(b)');
    expect(uploadInputFor(dropText)).toBe(inputs[1]);
  });

  it('recognises the submit button, not other buttons', () => {
    expect(submitControlFrom(document.getElementById('submit'))).toBe(document.getElementById('submit'));
    expect(submitControlFrom(document.querySelector('.upload-dropzone button'))).toBeNull();
    (document.getElementById('submit') as HTMLButtonElement).disabled = true;
    expect(submitControlFrom(document.getElementById('submit'))).toBeNull();
  });
});

describe('real graded page (fixtures/assignment-graded.html)', () => {
  beforeEach(() => load(realGraded));

  it('finds the real question labels', () => {
    expect(findQuestionBlocks().map((b) => b.label)).toEqual([
      'Q1(a)', 'Q1(b)', 'Q1(c)', 'Q1(d)', 'Q2', 'Q3', 'Q4(a)', 'Q4(b)', 'Q5', 'Q6',
    ]);
  });

  it('is not mistaken for an upload page, and has no submit button', () => {
    expect(findEmptyQuestions()).toBeNull();
    for (const b of document.querySelectorAll('button')) expect(submitControlFrom(b)).toBeNull();
  });
});

describe('unknown page structure', () => {
  it('does nothing and never throws', () => {
    document.body.innerHTML = '<div><p>Hello</p><button>Save</button></div>';
    expect(findQuestionBlocks()).toEqual([]);
    expect(findEmptyQuestions()).toBeNull();
    expect(questionLabelFor(document.querySelector('p'))).toBeUndefined();
    expect(submitControlFrom(document.querySelector('button'))).toBeNull();
    expect(submitControlFrom(null)).toBeNull();
  });
});
