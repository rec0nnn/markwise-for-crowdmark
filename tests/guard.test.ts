// Submission Guard behaviour on the assumed upload page. pdf.js-based analysis and file
// conversion are mocked (they need a real browser); the event handling is real.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import assumedUpload from '../fixtures/assumed/assignment-upload.html?raw';
import type { Issue } from '../src/content/guard/types';

const analyzeFile = vi.fn<(f: File, q?: string) => Promise<Issue[]>>(async () => []);
vi.mock('../src/content/guard/analyze', () => ({
  analyzeFile: (f: File, q?: string) => analyzeFile(f, q),
  previewThumb: async () => undefined,
}));
const fixFiles = vi.fn(async (files: File[]) => files.map((f) => new File(['jpg'], f.name.replace(/\.heic$/i, '.jpg'), { type: 'image/jpeg' })));
const setInputFiles = vi.fn<(i: HTMLInputElement, f: File[]) => boolean>(() => true);
const downloadFiles = vi.fn();
vi.mock('../src/content/guard/convert', () => ({
  fixFiles: (f: File[]) => fixFiles(f),
  setInputFiles: (i: HTMLInputElement, f: File[]) => setInputFiles(i, f),
  downloadFiles: (f: File[]) => downloadFiles(f),
}));

const { startGuard } = await import('../src/content/guard/guard');

const tick = () => new Promise((r) => setTimeout(r, 0));
const modal = () => document.getElementById('markwise-modal-host')?.shadowRoot ?? null;
function clickModal(label: string): void {
  const btn = [...modal()!.querySelectorAll('button')].find((b) => b.textContent === label);
  if (!btn) throw new Error(`no button ${label}`);
  btn.click();
}

let submitted: number;
let crowdmarkSawChange: number;
let guard: ReturnType<typeof startGuard>;

function setFiles(input: HTMLInputElement, files: File[]): void {
  Object.defineProperty(input, 'files', { value: files, configurable: true, writable: true });
}

beforeEach(() => {
  document.body.innerHTML = new DOMParser().parseFromString(assumedUpload, 'text/html').body.innerHTML;
  submitted = 0;
  crowdmarkSawChange = 0;
  // Stand-ins for Crowdmark's own handlers.
  document.getElementById('submit')!.addEventListener('click', () => submitted++);
  for (const input of document.querySelectorAll('input[type="file"]')) {
    input.addEventListener('change', () => crowdmarkSawChange++);
  }
  analyzeFile.mockClear();
  fixFiles.mockClear();
  setInputFiles.mockClear();
  downloadFiles.mockClear();
  guard = startGuard();
});

afterEach(() => {
  guard.stop();
  document.getElementById('markwise-modal-host')?.remove();
  document.getElementById('markwise-banner-host')?.remove();
});

function fillAllQuestions(): void {
  const empty = document.querySelector('[data-test="q2"] .uploaded-pages')!;
  empty.innerHTML = '<img src="blob:https://app.crowdmark.com/9" alt="Page 1" />';
}

describe('Submit', () => {
  it('lets the click through untouched when nothing is flagged', () => {
    fillAllQuestions();
    const ev = new MouseEvent('click', { bubbles: true, cancelable: true });
    document.getElementById('submit')!.dispatchEvent(ev);
    expect(ev.defaultPrevented).toBe(false);
    expect(submitted).toBe(1);
    expect(modal()).toBeNull();
  });

  it('holds the click for an empty question; "Go back and fix" cancels', async () => {
    document.getElementById('submit')!.click();
    expect(submitted).toBe(0);
    await tick();
    expect(modal()!.textContent).toContain('Q1(b) is empty');
    clickModal('Go back and fix');
    await tick();
    expect(submitted).toBe(0);
    expect(modal()).toBeNull();
  });

  it('"Submit anyway" always submits, exactly once', async () => {
    document.getElementById('submit')!.click();
    await tick();
    clickModal('Submit anyway');
    await tick();
    expect(submitted).toBe(1);
  });

  it('flags blank pages found in files added on the page, with a thumbnail', async () => {
    fillAllQuestions();
    analyzeFile.mockResolvedValueOnce([
      { kind: 'blank-page', file: 'hw.pdf', page: 3, pages: 4, question: 'Q2', thumb: 'data:image/jpeg;base64,AAAA' },
    ]);
    const input = document.querySelectorAll<HTMLInputElement>('input[type="file"]')[2]!;
    setFiles(input, [new File(['%PDF'], 'hw.pdf', { type: 'application/pdf' })]);
    input.dispatchEvent(new Event('change', { bubbles: true }));
    expect(crowdmarkSawChange).toBe(1); // ordinary files pass straight through
    expect(analyzeFile).toHaveBeenCalledWith(expect.any(File), 'Q2');

    document.getElementById('submit')!.click();
    await tick();
    await tick();
    expect(modal()!.textContent).toContain('Page 3 of hw.pdf (Q2) looks blank');
    expect(modal()!.querySelector('img')!.getAttribute('src')).toBe('data:image/jpeg;base64,AAAA');
  });

  it('waits for checks still running before deciding', async () => {
    fillAllQuestions();
    let finish!: (v: Issue[]) => void;
    analyzeFile.mockReturnValueOnce(new Promise((r) => (finish = r)));
    const input = document.querySelector<HTMLInputElement>('input[type="file"]')!;
    setFiles(input, [new File(['x'], 'a.png', { type: 'image/png' })]);
    input.dispatchEvent(new Event('change', { bubbles: true }));
    document.getElementById('submit')!.click();
    expect(submitted).toBe(0);
    finish([]);
    await tick();
    await tick();
    expect(submitted).toBe(1);
    expect(modal()).toBeNull();
  });
});

describe('Files Crowdmark would reject', () => {
  it('holds a HEIC back from Crowdmark and converts it on request', async () => {
    const input = document.querySelector<HTMLInputElement>('input[type="file"]')!;
    setFiles(input, [new File(['heic'], 'IMG_1.HEIC', { type: 'image/heic' })]);
    input.dispatchEvent(new Event('change', { bubbles: true }));
    expect(crowdmarkSawChange).toBe(0);
    await tick();
    expect(modal()!.textContent).toContain('IMG_1.HEIC (Q1(a)) is a HEIC photo');
    clickModal('Convert to JPG');
    await tick();
    await tick();
    expect(fixFiles).toHaveBeenCalledOnce();
    expect(setInputFiles.mock.calls[0]![1][0]!.name).toBe('IMG_1.jpg');
    expect(crowdmarkSawChange).toBe(1); // replayed to Crowdmark with the JPG
    expect(downloadFiles).not.toHaveBeenCalled();
  });

  it('falls back to downloading when the input cannot be filled', async () => {
    setInputFiles.mockReturnValueOnce(false);
    const input = document.querySelector<HTMLInputElement>('input[type="file"]')!;
    setFiles(input, [new File(['heic'], 'IMG_2.heic', { type: 'image/heic' })]);
    input.dispatchEvent(new Event('change', { bubbles: true }));
    await tick();
    clickModal('Convert to JPG');
    await tick();
    await tick();
    expect(downloadFiles).toHaveBeenCalledOnce();
    expect(crowdmarkSawChange).toBe(0);
    expect(document.getElementById('markwise-banner-host')!.shadowRoot!.textContent).toContain('Drag IMG_2.jpg');
  });

  it('"Upload as is" hands the original to Crowdmark; "Cancel" hands nothing', async () => {
    const input = document.querySelector<HTMLInputElement>('input[type="file"]')!;
    setFiles(input, [new File(['heic'], 'IMG_3.heic', { type: 'image/heic' })]);
    input.dispatchEvent(new Event('change', { bubbles: true }));
    await tick();
    clickModal('Upload as is');
    await tick();
    expect(crowdmarkSawChange).toBe(1);

    input.dispatchEvent(new Event('change', { bubbles: true }));
    await tick();
    clickModal('Cancel');
    await tick();
    expect(crowdmarkSawChange).toBe(1);
  });
});

describe('stop()', () => {
  it('removes every listener', () => {
    guard.stop();
    document.getElementById('submit')!.click();
    expect(submitted).toBe(1);
  });
});
