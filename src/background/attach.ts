// "Ask AI": puts the prompt and the student's marked pages into the chatbot's message box and sends
// it. Runs in the chatbot tab (claude.ai or chatgpt.com) through chrome.scripting.executeScript,
// only when the student turned on "Attach my pages for me" and allowed those two sites.
//
// executeScript serializes this function: it must not use anything outside its own body.
// Neither site's page is saved in fixtures/ (Claude in Chrome can't open them), so it relies only on
// what every chat page has: a message box (contenteditable or textarea), paste or a file input,
// and a button labelled "Send". Each step that finds nothing is skipped and reported.

export interface AttachResult {
  /** The prompt was typed into the message box. */
  text: boolean;
  /** How many pictures the page accepted. */
  attached: number;
  /** The send button was clicked. */
  sent: boolean;
}

export async function attachToChat(prompt: string, images: string[], send: boolean): Promise<AttachResult> {
  const result: AttachResult = { text: false, attached: 0, sent: false };
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  const visible = (el: Element) => {
    const r = (el as HTMLElement).getBoundingClientRect?.();
    return !r || r.width > 0 || r.height > 0 || (el as HTMLElement).offsetParent !== null;
  };
  const findBox = (): HTMLElement | null => {
    const boxes = [...document.querySelectorAll<HTMLElement>('[contenteditable="true"], textarea')].filter(
      (el) => visible(el) && !(el as HTMLTextAreaElement).disabled && !(el as HTMLTextAreaElement).readOnly,
    );
    return boxes.find((el) => el.closest('form, footer, [role="presentation"], main')) ?? boxes[0] ?? null;
  };
  const until = async <T,>(get: () => T | null, ms: number, step = 250): Promise<T | null> => {
    for (let t = 0; t <= ms; t += step) {
      const v = get();
      if (v) return v;
      await wait(step);
    }
    return null;
  };

  try {
    const box = await until(findBox, 20_000);
    if (!box) return result;
    await wait(600); // let the app finish setting up the box

    // 1. The prompt, typed as if by the student, so the app's own editor sees it.
    box.focus();
    if (prompt) {
      const before = (box as HTMLTextAreaElement).value ?? box.textContent ?? '';
      document.execCommand('insertText', false, prompt);
      const after = (box as HTMLTextAreaElement).value ?? box.textContent ?? '';
      if (after === before && box instanceof HTMLTextAreaElement) {
        const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set;
        set?.call(box, before + prompt);
        box.dispatchEvent(new Event('input', { bubbles: true }));
      }
      const now = (box as HTMLTextAreaElement).value ?? box.textContent ?? '';
      result.text = now.includes(prompt.slice(0, 40));
    }

    // 2. The pictures: paste them into the box; if the page ignores that, use its file input.
    const files = images.map((url, i) => {
      const [head, data] = url.split(',', 2);
      const type = /^data:([^;]+);base64$/.exec(head ?? '')?.[1] ?? 'image/png';
      const bin = atob(data ?? '');
      const bytes = new Uint8Array(bin.length);
      for (let k = 0; k < bin.length; k++) bytes[k] = bin.charCodeAt(k);
      return new File([bytes], `markwise-page-${i + 1}.png`, { type });
    });
    if (files.length) {
      const dt = new DataTransfer();
      for (const f of files) dt.items.add(f);
      const paste = new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true });
      box.focus();
      box.dispatchEvent(paste);
      if (paste.defaultPrevented) result.attached = files.length;
      else {
        const input = [...document.querySelectorAll<HTMLInputElement>('input[type="file"]')].find(
          (i) => !i.disabled && (!i.accept || /image|\*/.test(i.accept)),
        );
        if (input) {
          const one = new DataTransfer();
          for (const f of input.multiple ? files : files.slice(0, 1)) one.items.add(f);
          input.files = one.files;
          input.dispatchEvent(new Event('input', { bubbles: true }));
          input.dispatchEvent(new Event('change', { bubbles: true }));
          result.attached = one.files.length;
        }
      }
    }

    // 3. Send, once the app enables its send button (it waits for uploads to finish).
    if (send && result.text && (files.length === 0 || result.attached > 0)) {
      await wait(1500);
      const button = await until(() => {
        const b = [...document.querySelectorAll<HTMLButtonElement>('button[aria-label], button[data-testid]')].find((x) =>
          /\bsend\b/i.test(`${x.getAttribute('aria-label') ?? ''} ${x.dataset.testid ?? ''}`),
        );
        return b && !b.disabled && b.getAttribute('aria-disabled') !== 'true' ? b : null;
      }, 60_000, 500);
      if (button) {
        button.click();
        result.sent = true;
      }
    }
  } catch {
    // Report what worked so far; the student finishes by hand.
  }
  return result;
}
