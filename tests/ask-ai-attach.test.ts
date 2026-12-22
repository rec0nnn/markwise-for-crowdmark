// attachToChat runs inside claude.ai / chatgpt.com. Neither page is in fixtures/ (Claude in Chrome
// can't open them), so these are ASSUMED pages: a rich-text box that takes pasted files, and a
// textarea with a file input. They check the steps and fallbacks, not the real sites.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { attachToChat } from '../src/background/attach';

const PNG = `data:image/png;base64,${btoa('png-bytes')}`;

// jsdom has no DataTransfer or ClipboardEvent: small stand-ins with what attachToChat uses.
class FakeDataTransfer {
  private list: File[] = [];
  items = { add: (f: File) => void this.list.push(f) };
  get files() {
    return this.list as unknown as FileList;
  }
}
class FakeClipboardEvent extends Event {
  clipboardData: FakeDataTransfer | null;
  constructor(type: string, init: EventInit & { clipboardData?: FakeDataTransfer }) {
    super(type, init);
    this.clipboardData = init.clipboardData ?? null;
  }
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('DataTransfer', FakeDataTransfer);
  vi.stubGlobal('ClipboardEvent', FakeClipboardEvent);
  // jsdom lays nothing out: give every element a size so it counts as visible.
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ width: 100, height: 20 } as DOMRect);
  // Like a browser: insertText types into the focused box.
  document.execCommand = ((cmd: string, _ui: boolean, value: string) => {
    const el = document.activeElement as HTMLElement | null;
    if (cmd !== 'insertText' || !el) return false;
    if (el instanceof HTMLTextAreaElement) el.value += value;
    else el.textContent = (el.textContent ?? '') + value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  }) as typeof document.execCommand;
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.innerHTML = '';
});

async function run(prompt: string, images: string[], send = true) {
  const p = attachToChat(prompt, images, send);
  await vi.advanceTimersByTimeAsync(5_000);
  return p;
}

describe('attachToChat (assumed chat pages)', () => {
  it('rich-text box that takes pasted files: types, pastes the pictures, presses Send once it is enabled', async () => {
    document.body.innerHTML = `<main><form><div contenteditable="true"></div><button aria-label="Send message" disabled>Send</button></form></main>`;
    const box = document.querySelector<HTMLElement>('[contenteditable]')!;
    const send = document.querySelector('button')!;
    const pasted: File[] = [];
    box.addEventListener('paste', (e) => {
      pasted.push(...[...((e as unknown as FakeClipboardEvent).clipboardData!.files as unknown as File[])]);
      e.preventDefault();
      setTimeout(() => (send.disabled = false), 1000); // "upload" finishes
    });
    const clicked = vi.fn();
    send.addEventListener('click', clicked);

    const r = await run('Question: Q3. I got 4.5 out of 5.', [PNG, PNG]);
    expect(r).toEqual({ text: true, attached: 2, sent: true });
    expect(box.textContent).toContain('Question: Q3.');
    expect(pasted.map((f) => f.type)).toEqual(['image/png', 'image/png']);
    expect(pasted[0]!.name).toBe('markwise-page-1.png');
    expect(clicked).toHaveBeenCalledTimes(1);
  });

  it('textarea page that ignores paste: uses its file input', async () => {
    document.body.innerHTML = `<main><textarea></textarea><input type="file" accept="image/*" multiple><button data-testid="send-button">Send</button></main>`;
    const input = document.querySelector<HTMLInputElement>('input[type=file]')!;
    let files: File[] = [];
    Object.defineProperty(input, 'files', { set: (v) => (files = [...v]), get: () => files });
    const changed = vi.fn();
    input.addEventListener('change', changed);

    const r = await run('Explain my mistake.', [PNG]);
    expect(r.text).toBe(true);
    expect(document.querySelector('textarea')!.value).toBe('Explain my mistake.');
    expect(r.attached).toBe(1);
    expect(files).toHaveLength(1);
    expect(changed).toHaveBeenCalled();
    expect(r.sent).toBe(true);
  });

  it("doesn't send when the pictures couldn't be attached", async () => {
    document.body.innerHTML = `<main><textarea></textarea><button aria-label="Send">Send</button></main>`;
    const clicked = vi.fn();
    document.querySelector('button')!.addEventListener('click', clicked);
    const r = await run('Explain.', [PNG]);
    expect(r).toEqual({ text: true, attached: 0, sent: false });
    expect(clicked).not.toHaveBeenCalled();
  });

  it('no message box (e.g. signed out): does nothing and says so', async () => {
    document.body.innerHTML = `<main><a href="/login">Log in</a></main>`;
    const p = attachToChat('Explain.', [PNG], true);
    await vi.advanceTimersByTimeAsync(25_000);
    expect(await p).toEqual({ text: false, attached: 0, sent: false });
  });
});
