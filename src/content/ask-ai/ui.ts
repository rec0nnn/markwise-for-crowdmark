// "Ask AI" on-page panel: a small button in the bottom-right corner that opens a panel, in a
// shadow root so Crowdmark's CSS can't reach it. No Crowdmark selectors. Light.

import { SHADOW_CSS } from '../../shared/ui/shadow';
import { ICONS } from '../../shared/ui/icons';

export const ASK_AI_HOST_ID = 'markwise-ask-ai-host';

const CSS = `${SHADOW_CSS}
  .wrap { position: fixed; z-index: var(--z-panel); right: var(--space-4); bottom: var(--space-4);
          background: transparent; font-size: var(--text-sm); }
  /* Outlined like the panel's buttons, on a solid fill since it floats over the page. */
  .pill { background: var(--bg); box-shadow: var(--shadow-panel); }
  .pill:hover { background: linear-gradient(var(--hover), var(--hover)) var(--bg); }
  .pill:active { background: linear-gradient(var(--press), var(--press)) var(--bg); }
  .p { width: min(340px, calc(100vw - var(--space-5))); max-height: calc(100dvh - var(--space-5) * 2); overflow-y: auto;
       padding: var(--space-3) var(--space-4); border: var(--rule-bar) solid var(--text);
       border-radius: var(--radius-panel); background: var(--bg); box-shadow: var(--shadow-panel); }
  .p[hidden], .pill[hidden] { display: none; }
  .h { display: flex; align-items: center; justify-content: space-between; gap: var(--space-2); margin: 0 0 var(--space-2); }
  .t { margin: 0; font-size: var(--text-md); font-weight: var(--weight-strong); }
  .x { min-width: 32px; min-height: 32px; padding: 0; margin-right: calc(var(--space-2) * -1); }
  .x svg { width: 16px; height: 16px; }
  label { display: block; margin: 0 0 var(--space-3); }
  label > span { display: block; margin-bottom: var(--space-1); font-weight: var(--weight-strong); }
  label[hidden] { display: none; }
  label > small, .pages > small { display: block; margin-top: var(--space-1); color: var(--text-2); font-size: var(--text-sm); }
  select { width: 100%; }
  textarea { width: 100%; min-height: 72px; max-height: 180px; padding: var(--space-2); resize: vertical;
             border: var(--rule-bar) solid var(--border-control); border-radius: var(--radius-control);
             background: var(--bg); color: var(--text); font: inherit; }
  textarea:hover { border-color: var(--text); }
  textarea:focus-visible { outline: var(--rule-bar) solid var(--focus); outline-offset: var(--rule-hair); }
  .file input { max-width: 100%; margin-top: var(--space-1); font: inherit; }
  .file input:focus-visible { outline: var(--rule-bar) solid var(--focus); outline-offset: var(--rule-hair); }
  .row { display: flex; flex-wrap: wrap; gap: var(--space-2); margin-top: var(--space-2); }
  .row:empty { display: none; }
  .m { margin: var(--space-3) 0 0; white-space: pre-line; }
  .m:empty { display: none; }
  .m.err { color: var(--danger); font-weight: var(--weight-strong); }
  .foot { display: flex; flex-wrap: wrap; gap: 0 var(--space-2); margin: var(--space-3) 0 0; padding-top: var(--space-2);
          border-top: var(--rule-hair) solid var(--border); }
  .note { margin: 0; color: var(--text-2); font-size: var(--text-sm); }
  .pages { margin: 0 0 var(--space-3); padding: 0; border: 0; min-width: 0; }
  .pages[hidden] { display: none; }
  .pages > legend { margin-bottom: var(--space-1); padding: 0; font-weight: var(--weight-strong); }
  .chips { display: flex; flex-wrap: wrap; gap: var(--space-1); max-height: 96px; overflow-y: auto; padding: var(--rule-bar); }
  .chip { position: relative; display: inline-flex; align-items: center; justify-content: center; min-width: 32px; min-height: 28px;
          margin: 0; padding: 0 var(--space-2); border: var(--rule-hair) solid var(--border-control); border-radius: var(--radius-control);
          background: var(--bg); color: var(--text); font-variant-numeric: tabular-nums; cursor: pointer; }
  .chip input { position: absolute; inset: 0; margin: 0; opacity: 0; cursor: pointer; }
  .chip:hover { border-color: var(--text); }
  .chip:active { background: var(--press); }
  .chip:has(input:checked) { border-color: var(--text); background: var(--text); color: var(--on-primary); }
  .chip:has(input:focus-visible) { outline: var(--rule-bar) solid var(--focus); outline-offset: var(--rule-hair); }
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
  const wrap = el('div', { className: 'mw-root wrap' });

  const pill = el('button', { className: 'mw-btn mw-btn--secondary pill', type: 'button', textContent: 'Ask AI' });
  pill.setAttribute('aria-label', 'Ask AI about a question');
  const panel = el('div', { className: 'p', hidden: true });
  panel.setAttribute('role', 'region');
  panel.setAttribute('aria-label', 'Markwise Ask AI');

  const close = el('button', { className: 'mw-btn mw-btn--quiet x', type: 'button', innerHTML: ICONS.close });
  close.setAttribute('aria-label', 'Hide');
  const head = el('div', { className: 'h' }, el('p', { className: 't', textContent: 'Ask AI about a question' }), close);

  const select = el('select', { className: 'mw-select' });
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

  const ask = el('button', { className: 'mw-btn mw-btn--primary b', type: 'button', textContent: `Ask ${o.providerName}` });
  const copies = el('div', { className: 'row' });
  const msg = el('p', { className: 'm' });
  msg.setAttribute('role', 'status');
  msg.setAttribute('aria-live', 'polite');
  const note = el('p', {
    className: 'note',
    textContent: `Opens ${o.providerName} with your question and copies your pages (with the grader's marks) for you to paste. Markwise sends nothing itself.`,
  });

  const foot = el('div', { className: 'foot' }, el('span', { className: 'mw-label', textContent: 'Markwise' }), note);
  panel.append(head, pickLabel, pageLabel, textLabel, ...(o.offerPdf ? [fileLabel] : []), el('div', { className: 'row' }, ask), copies, msg, foot);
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
        const b = el('button', { className: 'mw-btn mw-btn--secondary b secondary', type: 'button', textContent: `Copy page ${i + 1} of ${count}` });
        b.addEventListener('click', () => o.onCopyPage(i));
        copies.append(b);
      }
    },
    remove() {
      host.remove();
    },
  };
}
