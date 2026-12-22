// "Ask AI" on-page panel: a small button in the bottom-right corner that opens a panel, in a
// shadow root so Crowdmark's CSS can't reach it. No Crowdmark selectors. Light.

export const ASK_AI_HOST_ID = 'markwise-ask-ai-host';

const CSS = `
  :host { all: initial; }
  .wrap { position: fixed; z-index: 2147483645; right: 16px; bottom: 16px;
          font: 13px/1.4 system-ui, -apple-system, 'Segoe UI', sans-serif; color: #1d2939; }
  .pill { font: inherit; font-weight: 600; border: 1px solid #2e6fd8; background: #2e6fd8; color: #fff;
          border-radius: 999px; padding: 7px 14px; cursor: pointer; box-shadow: 0 4px 14px rgba(16,24,40,.2); }
  .p { width: 330px; background: #fff; border: 1px solid #d0d5dd; border-radius: 8px; padding: 10px 12px;
       box-shadow: 0 6px 24px rgba(16,24,40,.18); }
  .p[hidden], .pill[hidden] { display: none; }
  .h { display: flex; align-items: center; justify-content: space-between; margin: 0 0 8px; }
  .t { font-weight: 600; margin: 0; }
  .x { border: 0; background: transparent; color: #667085; font-size: 16px; line-height: 1; cursor: pointer; padding: 2px 4px; }
  label { display: block; margin: 0 0 8px; font-size: 12px; color: #344054; }
  label > span { display: block; margin-bottom: 3px; font-weight: 600; }
  label[hidden] { display: none; }
  label > small { display: block; margin-top: 3px; color: #667085; font-size: 11px; }
  select, textarea { width: 100%; box-sizing: border-box; font: inherit; color: inherit; border: 1px solid #d0d5dd;
                     border-radius: 6px; padding: 5px 6px; background: #fff; }
  textarea { min-height: 72px; max-height: 180px; resize: vertical; font-size: 12px; }
  .file { font-size: 12px; }
  .file input { font-size: 11px; margin-top: 3px; max-width: 100%; }
  .row { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
  button.b { font: inherit; border-radius: 6px; padding: 5px 10px; cursor: pointer; border: 1px solid #2e6fd8;
             background: #2e6fd8; color: #fff; }
  button.b.secondary { background: #fff; color: #344054; border-color: #d0d5dd; }
  button:disabled { opacity: .6; cursor: default; }
  button:focus-visible, select:focus-visible, textarea:focus-visible { outline: 2px solid #2e6fd8; outline-offset: 1px; }
  .m { margin: 8px 0 0; font-size: 12px; color: #475467; white-space: pre-line; }
  .m:empty { display: none; }
  .m.err { color: #b42318; }
  .note { margin: 8px 0 0; font-size: 11px; color: #667085; }
  .pages { margin: 0 0 8px; font-size: 12px; color: #344054; border: 0; padding: 0; }
  .pages[hidden] { display: none; }
  .pages > legend { font-weight: 600; margin-bottom: 3px; padding: 0; }
  .pages > small { display: block; margin-top: 3px; color: #667085; font-size: 11px; }
  .chips { display: flex; flex-wrap: wrap; gap: 4px; max-height: 84px; overflow-y: auto; }
  .chip { display: inline-flex; align-items: center; gap: 3px; margin: 0; padding: 2px 7px 2px 4px; border: 1px solid #d0d5dd;
          border-radius: 999px; font-size: 12px; cursor: pointer; color: #344054; background: #fff; }
  .chip:has(input:checked) { border-color: #2e6fd8; background: #eaf1fd; color: #1849a9; }
  .chip input { margin: 0; accent-color: #2e6fd8; }
  @media print { .wrap { display: none; } }
`;

export interface QuestionOption {
  label: string;
  /** e.g. "Q2 · 4/10". */
  text: string;
}

export interface AskAiPanelOptions {
  providerName: string;
  questions: QuestionOption[];
  /** At-home assignments: offer the assignment PDF. */
  offerPdf: boolean;
  questionOnPages: boolean;
  onSelect(label: string): void;
  onAsk(label: string, questionText: string): void;
  onPdf(file: File): void;
  onCopyPage(index: number): void;
  /** The panel was opened (Markwise recounts the pages). */
  onOpen?(): void;
  /** The student changed which pages to send for the current question. */
  onPages(pages: number[]): void;
  /** The student ticked a page: show it on Crowdmark's page. */
  onShowPage(page: number): void;
}

export interface AskAiPanel {
  open(label?: string): void;
  setQuestionText(text: string): void;
  status(message: string, error?: boolean): void;
  busy(on: boolean): void;
  /** Shows the "Pages to send" tick-boxes for pages 1..total with these ticked; hidden if total is 0. */
  pageChoice(total: number, selected: number[]): void;
  /** Buttons to copy each page again ("Copy page 2 of 3"). */
  pageButtons(count: number): void;
  remove(): void;
  readonly host: HTMLElement;
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Record<string, unknown> = {},
  ...kids: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  Object.assign(e, props);
  e.append(...kids);
  return e;
}

export function createAskAiPanel(o: AskAiPanelOptions): AskAiPanel {
  document.getElementById(ASK_AI_HOST_ID)?.remove();
  const host = el('div', { id: ASK_AI_HOST_ID });
  const root = host.attachShadow({ mode: 'open' });
  const wrap = el('div', { className: 'wrap' });

  const pill = el('button', { className: 'pill', type: 'button', textContent: 'Ask AI' });
  pill.setAttribute('aria-label', 'Ask AI about a question');
  const panel = el('div', { className: 'p', hidden: true });
  panel.setAttribute('role', 'region');
  panel.setAttribute('aria-label', 'Markwise Ask AI');

  const close = el('button', { className: 'x', type: 'button', textContent: '×' });
  close.setAttribute('aria-label', 'Hide');
  const head = el('div', { className: 'h' }, el('p', { className: 't', textContent: 'Ask AI about a question' }), close);

  const select = el('select');
  for (const q of o.questions) select.append(el('option', { value: q.label, textContent: q.text }));
  const pickLabel = el('label', {}, el('span', { textContent: 'Question' }), select);

  const chips = el('div', { className: 'chips' });
  const pageLabel = el(
    'fieldset',
    { className: 'pages', hidden: true },
    el('legend', { textContent: 'Pages to send' }),
    chips,
    el('small', { textContent: 'Markwise ticks the pages it thinks hold this question. Tick a page to see it; your choice is remembered.' }),
  );
  const ticked = () => [...chips.querySelectorAll<HTMLInputElement>('input:checked')].map((i) => Number(i.value));

  const text = el('textarea', {
    placeholder: o.questionOnPages
      ? 'Optional: the question is on your scanned pages.'
      : o.offerPdf
        ? 'Paste the question, or choose the assignment PDF below.'
        : 'Paste the question here.',
  });
  const textLabel = el('label', {}, el('span', { textContent: 'Question text' }), text);

  const file = el('input', { type: 'file', accept: 'application/pdf,.pdf' });
  file.setAttribute('aria-label', 'Assignment PDF');
  const fileLabel = el('label', { className: 'file' }, el('span', { textContent: 'Assignment PDF (fills in the question text)' }), file);

  const ask = el('button', { className: 'b', type: 'button', textContent: `Ask ${o.providerName}` });
  const copies = el('div', { className: 'row' });
  const msg = el('p', { className: 'm' });
  msg.setAttribute('role', 'status');
  msg.setAttribute('aria-live', 'polite');
  const note = el('p', {
    className: 'note',
    textContent: `Opens ${o.providerName} with your question and copies your pages (with the grader's marks) for you to paste. Markwise sends nothing itself.`,
  });

  panel.append(head, pickLabel, pageLabel, textLabel, ...(o.offerPdf ? [fileLabel] : []), el('div', { className: 'row' }, ask), copies, msg, note);
  wrap.append(pill, panel);
  root.append(el('style', { textContent: CSS }), wrap);
  document.body.append(host);

  const show = (open: boolean) => {
    panel.hidden = !open;
    pill.hidden = open;
  };
  pill.addEventListener('click', () => {
    o.onOpen?.();
    show(true);
  });
  close.addEventListener('click', () => show(false));
  select.addEventListener('change', () => o.onSelect(select.value));
  chips.addEventListener('change', (e) => {
    const box = e.target as HTMLInputElement;
    if (box.checked) o.onShowPage(Number(box.value));
    o.onPages(ticked());
  });
  ask.addEventListener('click', () => o.onAsk(select.value, text.value));
  file.addEventListener('change', () => {
    const f = file.files?.[0];
    if (f) o.onPdf(f);
    file.value = '';
  });

  return {
    host,
    open(label) {
      if (label && o.questions.some((q) => q.label === label)) {
        select.value = label;
        o.onSelect(label);
      }
      show(true);
    },
    setQuestionText(t) {
      text.value = t;
    },
    status(m, error = false) {
      msg.textContent = m;
      msg.classList.toggle('err', error);
    },
    busy(on) {
      ask.disabled = on;
      select.disabled = on;
      for (const box of chips.querySelectorAll('input')) box.disabled = on;
    },
    pageChoice(total, selected) {
      pageLabel.hidden = total <= 0;
      const on = new Set(selected);
      chips.replaceChildren(
        ...Array.from({ length: Math.max(0, total) }, (_, i) => {
          const box = el('input', { type: 'checkbox', value: String(i + 1), checked: on.has(i + 1) });
          box.setAttribute('aria-label', `Page ${i + 1}`);
          return el('label', { className: 'chip' }, box, String(i + 1));
        }),
      );
    },
    pageButtons(count) {
      copies.replaceChildren();
      if (count < 2) return;
      for (let i = 0; i < count; i++) {
        const b = el('button', { className: 'b secondary', type: 'button', textContent: `Copy page ${i + 1} of ${count}` });
        b.addEventListener('click', () => o.onCopyPage(i));
        copies.append(b);
      }
    },
    remove() {
      host.remove();
    },
  };
}
