// Markwise dialog, rendered in a shadow root on top of Crowdmark's page.

import { describeIssue, type Issue } from './types';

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
  /** Returned on Escape / backdrop click. */
  cancelValue: T;
}

const HOST_ID = 'markwise-modal-host';

const CSS = `
  :host { all: initial; }
  .backdrop { position: fixed; inset: 0; z-index: 2147483647; background: rgba(16,24,40,.55);
    display: flex; align-items: center; justify-content: center; padding: 16px;
    font: 14px/1.45 system-ui, -apple-system, 'Segoe UI', sans-serif; color: #1d1d1f; }
  .dialog { background: #fff; border-radius: 12px; width: min(560px, 100%); max-height: min(80vh, 720px);
    display: flex; flex-direction: column; box-shadow: 0 20px 50px rgba(0,0,0,.3); }
  header { padding: 18px 20px 6px; }
  h2 { margin: 0 0 4px; font-size: 17px; }
  .intro { margin: 0; color: #475467; }
  ul { list-style: none; margin: 0; padding: 8px 20px; overflow-y: auto; }
  li { display: flex; gap: 12px; align-items: center; padding: 8px 0; border-top: 1px solid #eaecf0; }
  li:first-child { border-top: 0; }
  img, .noimg { flex: none; width: 56px; height: 72px; object-fit: contain; background: #f2f4f7;
    border: 1px solid #d0d5dd; border-radius: 4px; }
  .noimg { display: flex; align-items: center; justify-content: center; color: #98a2b3; font-size: 22px; }
  .t { font-weight: 600; }
  .d { color: #475467; font-size: 13px; }
  .note { margin: 0; padding: 0 20px 4px; color: #667085; font-size: 12px; }
  footer { display: flex; justify-content: space-between; align-items: center; gap: 8px;
    padding: 12px 20px 16px; border-top: 1px solid #eaecf0; }
  .brand { color: #98a2b3; font-size: 11px; }
  .buttons { display: flex; gap: 8px; flex-wrap: wrap; justify-content: flex-end; }
  button { font: inherit; font-weight: 600; padding: 8px 14px; border-radius: 8px; cursor: pointer;
    border: 1px solid #d0d5dd; background: #fff; color: #344054; }
  button.primary { background: #157080; border-color: #157080; color: #fff; }
  button:focus-visible { outline: 3px solid #5fc3d1; outline-offset: 1px; }
  @media (prefers-color-scheme: dark) {
    .backdrop { color: #f2f2f4; }
    .dialog { background: #1c1c1e; }
    .intro, .d { color: #a0a0a6; }
    li, footer { border-color: #38383c; }
    img, .noimg { background: #2a2a2d; border-color: #48484c; }
    button { background: #2a2a2d; color: #f2f2f4; border-color: #48484c; }
  }
`;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

export function showModal<T extends string>(opts: ModalOptions<T>): Promise<T> {
  document.getElementById(HOST_ID)?.remove();
  const previousFocus = document.activeElement as HTMLElement | null;
  const host = el('div');
  host.id = HOST_ID;
  const root = host.attachShadow({ mode: 'open' });
  const style = el('style');
  style.textContent = CSS;

  const backdrop = el('div', 'backdrop');
  const dialog = el('div', 'dialog');
  dialog.setAttribute('role', 'dialog');
  dialog.setAttribute('aria-modal', 'true');
  dialog.setAttribute('aria-labelledby', 'mw-title');

  const header = el('header');
  const h = el('h2', undefined, opts.title);
  h.id = 'mw-title';
  header.append(h, el('p', 'intro', opts.intro));

  const list = el('ul');
  for (const issue of opts.issues) {
    const li = el('li');
    const thumb = 'thumb' in issue ? issue.thumb : undefined;
    if (thumb) {
      const img = el('img');
      img.src = thumb;
      img.alt = '';
      li.append(img);
    } else {
      li.append(el('div', 'noimg', issue.kind === 'empty-question' ? '∅' : '?'));
    }
    const { title, detail } = describeIssue(issue);
    const text = el('div');
    text.append(el('div', 't', title), el('div', 'd', detail));
    li.append(text);
    list.append(li);
  }

  const footer = el('footer');
  const buttons = el('div', 'buttons');
  footer.append(el('span', 'brand', 'Markwise · not affiliated with Crowdmark'), buttons);

  dialog.append(header, list);
  if (opts.note) dialog.append(el('p', 'note', opts.note));
  dialog.append(footer);
  backdrop.append(dialog);
  root.append(style, backdrop);

  return new Promise<T>((resolve) => {
    const done = (v: T) => {
      document.removeEventListener('keydown', onKey, true);
      host.remove();
      previousFocus?.focus?.();
      resolve(v);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        done(opts.cancelValue);
      } else if (e.key === 'Tab') {
        // keep focus inside the dialog
        const focusable = [...buttons.querySelectorAll('button')];
        const i = focusable.indexOf(root.activeElement as HTMLButtonElement);
        if (e.shiftKey && i <= 0) {
          e.preventDefault();
          focusable.at(-1)?.focus();
        } else if (!e.shiftKey && i === focusable.length - 1) {
          e.preventDefault();
          focusable[0]?.focus();
        }
      }
    };
    for (const b of opts.buttons) {
      const btn = el('button', b.primary ? 'primary' : undefined, b.label);
      btn.type = 'button';
      btn.addEventListener('click', () => done(b.value));
      buttons.append(btn);
    }
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) done(opts.cancelValue);
    });
    document.addEventListener('keydown', onKey, true);
    document.documentElement.append(host);
    buttons.querySelector<HTMLButtonElement>('button.primary, button')?.focus();
  });
}
