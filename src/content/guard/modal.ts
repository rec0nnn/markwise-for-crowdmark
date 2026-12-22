// Markwise dialogs, rendered in a shadow root on top of Crowdmark's page (Crowdmark's CSS can't
// reach in, and Markwise's can't leak out). Styles: the shared design system (src/shared/ui).
//
// Keyboard: focus starts on the primary button, Tab and Shift+Tab stay inside, Escape is the same
// as the cancel choice (going back), and focus returns to whatever had it before. Clicking the
// scrim does nothing: closing is always a choice.

import { describeIssue, fixFor, type Issue } from './types';
import { SHADOW_CSS } from '../../shared/ui/shadow';
import { ICONS } from '../../shared/ui/icons';

export interface ModalButton<T extends string> {
  value: T;
  label: string;
  primary?: boolean;
}

export interface ModalOptions<T extends string> {
  title: string;
  intro: string;
  issues: Issue[];
  /** Extra line under the list, e.g. caveats. */
  note?: string;
  buttons: ModalButton<T>[];
  /** Returned on Escape. */
  cancelValue: T;
}

const HOST_ID = 'markwise-modal-host';

const CSS = `${SHADOW_CSS}
  .issues { list-style: none; margin: 0; padding: 0; }
  .issue { display: flex; gap: var(--space-3); align-items: flex-start; padding: var(--space-3) 0; }
  .issue + .issue { border-top: var(--rule-hair) solid var(--border); }
  .thumb { flex: none; display: flex; align-items: center; justify-content: center; width: 48px; height: 64px;
    border: var(--rule-hair) solid var(--border-control); border-radius: var(--space-1); background: var(--raised);
    color: var(--text-2); font-size: var(--text-sm); line-height: var(--leading-tight); text-align: center; overflow: hidden; }
  .thumb img { width: 100%; height: 100%; object-fit: contain; background: var(--bg); }
  .issue-text { min-width: 0; display: grid; gap: var(--space-1); }
  .issue-title { margin: 0; font-weight: var(--weight-strong); line-height: var(--leading-tight); overflow-wrap: break-word; }
  .issue-fix { margin: 0; line-height: var(--leading-tight); }
  .issue-detail { margin: 0; color: var(--text-2); font-size: var(--text-sm); line-height: var(--leading-tight); }
  .note { margin: 0; padding: var(--space-3) 0 0; color: var(--text-2); font-size: var(--text-sm); }
  .progress { height: var(--space-1); margin: var(--space-2) 0 var(--space-4); border-radius: var(--space-1);
    background: var(--border); overflow: hidden; }
  .progress-fill { height: 100%; background: var(--text); transform-origin: left; transform: scaleX(0); }
  @media (prefers-reduced-motion: no-preference) { .progress-fill { transition: transform var(--dur-short) var(--ease-out); } }
  .count { margin: 0; color: var(--text-2); font-size: var(--text-sm); font-variant-numeric: tabular-nums; }
`;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), [tabindex]:not([tabindex="-1"])';

interface Dialog<T extends string> {
  body: HTMLElement;
  result: Promise<T>;
  /** Closes the dialog from outside with this value. */
  close(value: T): void;
}

/** The shell both dialogs share: title, intro, body, the Markwise label and the buttons. */
function openDialog<T extends string>(opts: {
  title: string;
  intro: string;
  buttons: ModalButton<T>[];
  cancelValue: T;
  busy?: boolean;
}): Dialog<T> {
  document.getElementById(HOST_ID)?.remove();
  const previousFocus = document.activeElement as HTMLElement | null;
  const host = el('div');
  host.id = HOST_ID;
  const root = host.attachShadow({ mode: 'open' });
  const style = el('style');
  style.textContent = CSS;

  const scrim = el('div', 'mw-root mw-scrim');
  const dialog = el('div', 'mw-modal');
  dialog.setAttribute('role', opts.busy ? 'alertdialog' : 'dialog');
  dialog.setAttribute('aria-modal', 'true');
  dialog.setAttribute('aria-labelledby', 'mw-title');
  dialog.setAttribute('aria-describedby', 'mw-intro');
  if (opts.busy) dialog.setAttribute('aria-busy', 'true');

  const head = el('div', 'mw-modal__head');
  const h = el('h2', 'mw-modal__title', opts.title);
  h.id = 'mw-title';
  const intro = el('p', 'mw-modal__intro', opts.intro);
  intro.id = 'mw-intro';
  head.append(h, intro);

  const body = el('div', 'mw-modal__body');
  const foot = el('div', 'mw-modal__foot');
  foot.append(el('span', 'mw-label', 'Markwise'));

  dialog.append(head, body, foot);
  scrim.append(dialog);
  root.append(style, scrim);

  let resolve!: (v: T) => void;
  const result = new Promise<T>((r) => (resolve = r));
  let closed = false;
  const close = (v: T) => {
    if (closed) return;
    closed = true;
    document.removeEventListener('keydown', onKey, true);
    host.remove();
    previousFocus?.focus?.();
    resolve(v);
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      close(opts.cancelValue);
    } else if (e.key === 'Tab') {
      const items = [...dialog.querySelectorAll<HTMLElement>(FOCUSABLE)];
      if (items.length === 0) return;
      const i = items.indexOf(root.activeElement as HTMLElement);
      if (e.shiftKey && i <= 0) {
        e.preventDefault();
        items.at(-1)!.focus();
      } else if (!e.shiftKey && (i === -1 || i === items.length - 1)) {
        e.preventDefault();
        items[0]!.focus();
      }
    }
  };
  // Primary last, so it sits at the right edge where the eye ends.
  const ordered = [...opts.buttons.filter((b) => !b.primary), ...opts.buttons.filter((b) => b.primary)];
  for (const b of ordered) {
    const btn = el('button', `mw-btn ${b.primary ? 'mw-btn--primary' : 'mw-btn--secondary'}`, b.label);
    btn.type = 'button';
    btn.addEventListener('click', () => close(b.value));
    foot.append(btn);
  }
  document.addEventListener('keydown', onKey, true);
  document.documentElement.append(host);
  (foot.querySelector<HTMLButtonElement>('.mw-btn--primary') ?? foot.querySelector<HTMLButtonElement>('button'))?.focus();
  return { body, result, close };
}

/** A dialog listing issues, each with its page, what is wrong and what fixes it. */
export function showModal<T extends string>(opts: ModalOptions<T>): Promise<T> {
  const d = openDialog(opts);
  const list = el('ul', 'issues');
  for (const issue of opts.issues) {
    const li = el('li', 'issue');
    const frame = el('div', 'thumb');
    const thumb = 'thumb' in issue ? issue.thumb : undefined;
    if (thumb) {
      const img = el('img');
      img.src = thumb;
      img.alt = '';
      frame.append(img);
    } else {
      frame.append(issue.kind === 'empty-question' ? 'No pages' : 'No preview');
      frame.setAttribute('aria-hidden', 'true');
    }
    const { title, detail } = describeIssue(issue);
    const text = el('div', 'issue-text');
    text.append(el('p', 'issue-title', title), el('p', 'issue-fix', fixFor(issue)), el('p', 'issue-detail', detail));
    li.append(frame, text);
    list.append(li);
  }
  d.body.append(list);
  if (opts.note) d.body.append(el('p', 'note', opts.note));
  return d.result;
}

export type WaitResult = 'done' | 'skip' | 'back';

/**
 * Waits for page checks still running when the student pressed Submit. Quick checks show nothing;
 * past `delayMs` a dialog shows progress and lets the student skip the check and submit, or go back.
 */
export function waitForChecks(checks: Promise<unknown>[], delayMs = 300): Promise<WaitResult> {
  if (checks.length === 0) return Promise.resolve('done');
  return new Promise<WaitResult>((resolve) => {
    let done = 0;
    let dialog: Dialog<WaitResult> | null = null;
    let fill: HTMLElement | null = null;
    let count: HTMLElement | null = null;
    let bar: HTMLElement | null = null;
    let settled = false;
    const finish = (r: WaitResult) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (dialog && r === 'done') dialog.close('done');
      resolve(r);
    };
    const render = () => {
      if (!fill || !count || !bar) return;
      fill.style.transform = `scaleX(${done / checks.length})`;
      bar.setAttribute('aria-valuenow', String(done));
      count.textContent = `${done} of ${checks.length} ${checks.length === 1 ? 'file' : 'files'} checked`;
    };
    for (const c of checks) {
      void Promise.resolve(c)
        .catch(() => {})
        .then(() => {
          done++;
          render();
          if (done === checks.length) finish('done');
        });
    }
    const timer = setTimeout(() => {
      if (settled) return;
      dialog = openDialog<WaitResult>({
        title: 'Checking your pages',
        intro: 'Markwise looks for blank and sideways pages before you submit. This stays on your computer.',
        buttons: [
          { value: 'back', label: 'Go back' },
          { value: 'skip', label: 'Skip the check and submit' },
        ],
        cancelValue: 'back',
        busy: true,
      });
      bar = el('div', 'progress');
      bar.setAttribute('role', 'progressbar');
      bar.setAttribute('aria-label', 'Files checked');
      bar.setAttribute('aria-valuemin', '0');
      bar.setAttribute('aria-valuemax', String(checks.length));
      fill = el('div', 'progress-fill');
      bar.append(fill);
      count = el('p', 'count');
      count.setAttribute('aria-live', 'polite');
      dialog.body.append(bar, count);
      render();
      void dialog.result.then(finish);
    }, delayMs);
  });
}

/** "2 things to check", "1 thing to check". */
export function issueCountTitle(n: number): string {
  return `${n} ${n === 1 ? 'thing' : 'things'} to check`;
}
