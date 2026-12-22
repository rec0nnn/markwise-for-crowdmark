// Integration: Smart Upload's placed parts go through the Submission Guard exactly like files
// the student chose, and a whole PDF dropped on the Smart Upload panel is not treated as an upload.
// pdf.js analysis is mocked (needs a real browser); placement and Guard event handling are real.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import assumedUpload from '../fixtures/assumed/assignment-upload.html?raw';
import type { Issue } from '../src/content/guard/types';

const analyzeFile = vi.fn<(f: File, q?: string) => Promise<Issue[]>>(async () => []);
vi.mock('../src/content/guard/analyze', () => ({
  analyzeFile: (f: File, q?: string) => analyzeFile(f, q),
  previewThumb: async () => undefined,
}));
// jsdom has no DataTransfer: give the input its files the way the real helper does.
vi.mock('../src/content/guard/convert', () => ({
  fixFiles: async (f: File[]) => f,
  setInputFiles: (input: HTMLInputElement, files: File[]) => {
    Object.defineProperty(input, 'files', { value: files, configurable: true });
    return true;
  },
  downloadFiles: vi.fn(),
}));

const { startGuard, SMART_UPLOAD_HOST_ID } = await import('../src/content/guard/guard');
const { placeParts } = await import('../src/content/smart-upload/place');
const { HOST_ID } = await import('../src/content/smart-upload/panel');

const tick = () => new Promise((r) => setTimeout(r, 0));
let guard: ReturnType<typeof startGuard>;

beforeEach(() => {
  document.body.innerHTML = new DOMParser().parseFromString(assumedUpload, 'text/html').body.innerHTML;
  analyzeFile.mockReset();
  analyzeFile.mockImplementation(async () => []);
  guard = startGuard();
});
afterEach(() => {
  guard.stop();
  document.getElementById('markwise-modal-host')?.remove();
  document.getElementById(HOST_ID)?.remove();
});

const pdf = (name: string) => new File(['%PDF-1.4'], name, { type: 'application/pdf' });

describe('Smart Upload + Submission Guard', () => {
  it('the Guard and the panel agree on the panel host id', () => {
    expect(SMART_UPLOAD_HOST_ID).toBe(HOST_ID);
  });

  it('every placed part is checked by the Guard with its question', async () => {
    const result = placeParts([
      { label: 'Q1(a)', file: pdf('Q1(a).pdf') },
      { label: 'Q1(b)', file: pdf('Q1(b).pdf') },
    ]);
    expect(result.placed.map((p) => p.label)).toEqual(['Q1(a)', 'Q1(b)']);
    await tick();
    expect(analyzeFile.mock.calls.map(([f, q]) => [f.name, q])).toEqual([
      ['Q1(a).pdf', 'Q1(a)'],
      ['Q1(b).pdf', 'Q1(b)'],
    ]);
  });

  it("a placed part's problems show in the Guard's Before-you-submit check", async () => {
    analyzeFile.mockImplementation(async (f, q) =>
      f.name === 'Q1(b).pdf' ? [{ kind: 'blank-page', file: f.name, question: q, page: 2, pages: 3 }] : [],
    );
    placeParts([
      { label: 'Q1(a)', file: pdf('Q1(a).pdf') },
      { label: 'Q1(b)', file: pdf('Q1(b).pdf') },
    ]);
    await tick();
    document.getElementById('submit')!.click();
    await vi.waitFor(() => expect(document.getElementById('markwise-modal-host')).not.toBeNull());
    expect(document.getElementById('markwise-modal-host')!.shadowRoot!.textContent).toContain('Q1(b).pdf');
  });

  it('a PDF dropped on the Smart Upload panel is left to the panel', async () => {
    const host = document.createElement('div');
    host.id = HOST_ID;
    const root = host.attachShadow({ mode: 'open' });
    const zone = document.createElement('div');
    root.append(zone);
    document.body.append(host);

    const whole = new File([new Uint8Array(30 * 1024 * 1024)], 'whole.pdf', { type: 'application/pdf' });
    const drop = new Event('drop', { bubbles: true, cancelable: true, composed: true }) as DragEvent;
    Object.defineProperty(drop, 'dataTransfer', { value: { files: [whole] } });
    let panelGotIt = false;
    zone.addEventListener('drop', () => (panelGotIt = true));
    zone.dispatchEvent(drop);
    await tick();

    expect(panelGotIt).toBe(true);
    expect(drop.defaultPrevented).toBe(false);
    expect(analyzeFile).not.toHaveBeenCalled();
    expect(document.getElementById('markwise-modal-host')).toBeNull();
  });
});
