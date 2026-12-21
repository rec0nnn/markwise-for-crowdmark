// Smart Upload panel and placement on the ASSUMED upload page (fixtures/assumed/). These tests
// prove the logic works if Crowdmark's upload page looks like that fixture; they don't prove it
// does. pdf.js (thumbnails) and the DataTransfer helper are mocked; splitting uses real pdf-lib,
// and the real Submission Guard runs alongside to show placed files reach its checks.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import assumedUpload from '../fixtures/assumed/assignment-upload.html?raw';
import type { Issue } from '../src/content/guard/types';

vi.mock('../src/content/guard/pdf', () => ({
  openPdf: async (data: ArrayBuffer) => {
    const doc = await PDFDocument.load(data);
    return {
      numPages: doc.getPageCount(),
      getPage: async (n: number) => ({ n }),
      loadingTask: { destroy: async () => {} },
    };
  },
  renderPage: async () => document.createElement('canvas'),
}));
const setInputFiles = vi.fn<(i: HTMLInputElement, f: File[]) => boolean>(() => true);
const downloadFiles = vi.fn<(f: File[]) => void>();
vi.mock('../src/content/guard/convert', () => ({
  setInputFiles: (i: HTMLInputElement, f: File[]) => setInputFiles(i, f),
  downloadFiles: (f: File[]) => downloadFiles(f),
  fixFiles: async (f: File[]) => f,
}));
const analyzeFile = vi.fn<(f: File, q?: string) => Promise<Issue[]>>(async () => []);
vi.mock('../src/content/guard/analyze', () => ({
  analyzeFile: (f: File, q?: string) => analyzeFile(f, q),
  previewThumb: async () => undefined,
}));

const { mountPanel, HOST_ID } = await import('../src/content/smart-upload/panel');
const { placeParts, uploadQuestionLabels } = await import('../src/content/smart-upload/place');
const { startGuard } = await import('../src/content/guard/guard');

const tick = () => new Promise((r) => setTimeout(r, 0));
async function settle(): Promise<void> {
  for (let i = 0; i < 20; i++) await tick();
}

async function pdfFile(pages: number, name = 'hw.pdf'): Promise<File> {
  const doc = await PDFDocument.create();
  for (let i = 1; i <= pages; i++) doc.addPage([100 + i, 200]);
  return new File([(await doc.save()) as BlobPart], name, { type: 'application/pdf' });
}

let crowdmarkSaw: Map<string, string[]>;
let panel: ReturnType<typeof mountPanel>;
let guard: ReturnType<typeof startGuard>;

beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  document.body.innerHTML = new DOMParser().parseFromString(assumedUpload, 'text/html').body.innerHTML;
  crowdmarkSaw = new Map();
  // Stand-in for Crowdmark's own change handler on each question's input.
  for (const block of document.querySelectorAll('.assignment-question')) {
    const label = block.querySelector('.question-label')!.textContent!;
    block.querySelector('input[type="file"]')!.addEventListener('change', (e) => {
      const files = (e.target as HTMLInputElement & { __files?: File[] }).__files ?? [];
      crowdmarkSaw.set(label, files.map((f) => f.name));
    });
  }
  setInputFiles.mockReset();
  setInputFiles.mockImplementation((input, files) => {
    Object.defineProperty(input, 'files', { value: files, configurable: true });
    (input as HTMLInputElement & { __files?: File[] }).__files = files;
    return true;
  });
  downloadFiles.mockClear();
  analyzeFile.mockClear();
  guard = startGuard();
  panel = mountPanel();
});

afterEach(() => {
  panel.destroy();
  guard.stop();
  document.getElementById('markwise-banner-host')?.remove();
  vi.restoreAllMocks();
});

const $ = <T extends Element>(sel: string) => panel.root.querySelector<T>(sel)!;
const button = (label: string) =>
  [...panel.root.querySelectorAll('button')].find((b) => b.textContent === label)!;
function typeSpec(text: string): void {
  const spec = $<HTMLTextAreaElement>('textarea');
  spec.value = text;
  spec.dispatchEvent(new Event('input'));
}
const problems = () => [...panel.root.querySelectorAll('.problems li')].map((l) => l.textContent);

describe('placeParts', () => {
  it('finds upload questions on the assumed page', () => {
    expect(uploadQuestionLabels()).toEqual(['Q1(a)', 'Q1(b)', 'Q2']);
  });

  it('downloads parts whose question is missing or whose input refuses the file', () => {
    setInputFiles.mockImplementation((input) => input.closest('[data-test="q1"]') !== null);
    const parts = ['Q1(a)', 'Q1(b)', 'Bonus'].map((label) => ({ label, file: new File(['x'], `${label}.pdf`) }));
    const r = placeParts(parts);
    expect(r.placed.map((p) => p.label)).toEqual(['Q1(a)']);
    expect(r.downloaded.map((p) => p.label)).toEqual(['Q1(b)', 'Bonus']);
    expect(downloadFiles).toHaveBeenCalledWith([parts[1]!.file, parts[2]!.file]);
  });
});

describe('Smart Upload panel', () => {
  it('lives in a shadow root behind a launcher', () => {
    const host = document.getElementById(HOST_ID)!;
    expect(host.shadowRoot).toBe(panel.root);
    expect($<HTMLElement>('aside').hidden).toBe(true);
    button('Split one PDF across questions').click();
    expect($<HTMLElement>('aside').hidden).toBe(false);
  });

  it('pre-fills one page per question and shows thumbnails per range', async () => {
    panel.open();
    await panel.load(await pdfFile(4));
    expect($<HTMLTextAreaElement>('textarea').value).toBe('Q1(a): 1, Q1(b): 2, Q2: 3');
    expect(problems()).toEqual(['Page 4 is not in any question.']);
    const rows = [...panel.root.querySelectorAll('.row')].map((r) => [
      r.querySelector('h3')!.firstChild!.textContent,
      [...r.querySelectorAll('figure')].map((f) => f.getAttribute('data-page')),
    ]);
    expect(rows).toEqual([
      ['Q1(a)', ['1']],
      ['Q1(b)', ['2']],
      ['Q2', ['3']],
      ['Not used', ['4']],
    ]);
    // Q1(a) already shows a page on the assumed fixture.
    expect(panel.root.querySelector('.row .note')?.textContent).toMatch(/already has 1 page/);
  });

  it('blocks placing while there are errors', async () => {
    panel.open();
    await panel.load(await pdfFile(4));
    typeSpec('Q1(a): 1-2, Q1(b): 2, Q2:');
    expect(problems()).toEqual(expect.arrayContaining(['Q2 has no pages.', 'Page 2 is in Q1(a) and Q1(b).']));
    expect(button('Place in questions').disabled).toBe(true);
    expect(button('Download parts').disabled).toBe(true);
  });

  it('splits, rotates and places each part; the Guard checks every placed file', async () => {
    panel.open();
    await panel.load(await pdfFile(5));
    typeSpec('Q1(a): 1-2, Q1(b): 3, Q2: 4-5');
    panel.root.querySelector<HTMLButtonElement>('figure[data-page="4"] button[aria-label^="Rotate page 4 90"]')!.click();
    expect(panel.root.querySelector('figure[data-page="4"] figcaption')!.textContent).toBe('p. 4 · 90°');
    button('Place in questions').click();
    await settle();

    expect(crowdmarkSaw).toEqual(
      new Map([
        ['Q1(a)', ['Q1(a).pdf']],
        ['Q1(b)', ['Q1(b).pdf']],
        ['Q2', ['Q2.pdf']],
      ]),
    );
    expect(downloadFiles).not.toHaveBeenCalled();
    expect(analyzeFile.mock.calls.map(([f, q]) => [f.name, q])).toEqual([
      ['Q1(a).pdf', 'Q1(a)'],
      ['Q1(b).pdf', 'Q1(b)'],
      ['Q2.pdf', 'Q2'],
    ]);

    const q2 = await PDFDocument.load(await analyzeFile.mock.calls[2]![0].arrayBuffer());
    expect(q2.getPages().map((p) => [p.getWidth(), p.getRotation().angle])).toEqual([
      [104, 90],
      [105, 0],
    ]);
    expect($('.result').textContent).toMatch(/^Placed\./);
  });

  it('downloads Q1.pdf, Q2.pdf... and says where each goes when placing fails', async () => {
    setInputFiles.mockReturnValue(false);
    panel.open();
    await panel.load(await pdfFile(3));
    button('Place in questions').click();
    await settle();
    expect(downloadFiles.mock.calls[0]![0].map((f) => f.name)).toEqual(['Q1(a).pdf', 'Q1(b).pdf', 'Q2.pdf']);
    const text = $('.result').textContent!;
    expect(text).toMatch(/couldn't add the files/);
    expect(text).toContain('Q1(b).pdf → drag it from your Downloads into Q1(b)');
  });

  it('refuses files that are not PDFs without throwing', async () => {
    panel.open();
    await panel.load(new File(['x'], 'photo.jpg', { type: 'image/jpeg' }));
    expect($('.result').textContent).toMatch(/isn't a PDF/);
    await panel.load(new File(['not a pdf'], 'broken.pdf', { type: 'application/pdf' }));
    expect($('.result').textContent).toMatch(/couldn't read broken\.pdf/);
  });

  it('removes everything on destroy', () => {
    panel.destroy();
    expect(document.getElementById(HOST_ID)).toBeNull();
  });
});
