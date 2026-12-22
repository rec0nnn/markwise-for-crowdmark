// Archive's on-page controls: one small floating panel in a shadow root (so Crowdmark's CSS can't
// reach it), fixed to the bottom-left corner. It uses no Crowdmark selectors. Light: no pdf-lib.
// Owner: Agent D.

import { SHADOW_CSS } from '../../shared/ui/shadow';
import { ICONS } from '../../shared/ui/icons';

const HOST_ID = 'markwise-archive-host';

const CSS = `${SHADOW_CSS}
  .p { position: fixed; z-index: var(--z-panel); left: var(--space-4); bottom: var(--space-4);
       width: min(300px, calc(100vw - var(--space-5))); padding: var(--space-3) var(--space-4);
       border: var(--rule-bar) solid var(--text); border-radius: var(--radius-panel);
       box-shadow: var(--shadow-panel); }
  .h { display: flex; align-items: center; justify-content: space-between; gap: var(--space-2); margin: 0 0 var(--space-1); }
  .t { margin: 0; font-weight: var(--weight-strong); }
  .x { min-width: 32px; min-height: 32px; padding: 0; margin-right: calc(var(--space-2) * -1); }
  .x svg { width: 16px; height: 16px; }
  .m { margin: 0 0 var(--space-3); color: var(--text-2); font-size: var(--text-sm); white-space: pre-line; }
  .m:empty { display: none; }
  .bar { height: var(--space-1); margin: 0 0 var(--space-3); overflow: hidden; border-radius: var(--space-1); background: var(--border); }
  .bar[hidden] { display: none; }
  .fill { height: 100%; background: var(--text); transform-origin: left; transform: scaleX(0); }
  @media (prefers-reduced-motion: no-preference) { .fill { transition: transform var(--dur-short) var(--ease-out); } }
  .row { display: flex; flex-wrap: wrap; gap: var(--space-2); }
  .mw-btn[hidden] { display: none; }
  .foot { display: flex; flex-wrap: wrap; gap: 0 var(--space-2); margin: var(--space-3) 0 0; }
  .note { margin: 0; color: var(--text-2); font-size: var(--text-sm); }
  @media print { .p { display: none; } }
`;

export interface ArchivePanel {
  /** Idle state: a short message and the main button. */
  idle(message: string, buttonLabel: string): void;
  /** Working: progress 0..1 (or null for unknown) and a status line. Shows Cancel if cancellable. */
  busy(message: string, progress: number | null, cancellable: boolean): void;
  /** Finished or failed: a message and the main button again (to run again). */
  done(message: string, buttonLabel?: string): void;
  remove(): void;
  readonly element: HTMLElement;
}

export interface PanelOptions {
  title: string;
  onAction(): void;
  onCancel?(): void;
}

export function createArchivePanel(opts: PanelOptions): ArchivePanel {
  document.getElementById(HOST_ID)?.remove();
  const host = document.createElement('div');
  host.id = HOST_ID;
  const root = host.attachShadow({ mode: 'open' });
  const style = document.createElement('style');
  style.textContent = CSS;

  const box = document.createElement('div');
  box.className = 'mw-root p';
  box.setAttribute('role', 'region');
  box.setAttribute('aria-label', 'Markwise Archive');

  const head = document.createElement('div');
  head.className = 'h';
  const title = document.createElement('p');
  title.className = 't';
  title.textContent = opts.title;
  const close = document.createElement('button');
  close.className = 'mw-btn mw-btn--quiet x';
  close.type = 'button';
  close.setAttribute('aria-label', 'Hide');
  close.innerHTML = ICONS.close; // static SVG
  head.append(title, close);

  const msg = document.createElement('p');
  msg.className = 'm';
  msg.setAttribute('role', 'status');
  msg.setAttribute('aria-live', 'polite');

  const bar = document.createElement('div');
  bar.className = 'bar';
  bar.hidden = true;
  bar.setAttribute('role', 'progressbar');
  bar.setAttribute('aria-valuemin', '0');
  bar.setAttribute('aria-valuemax', '100');
  const fill = document.createElement('div');
  fill.className = 'fill';
  bar.append(fill);

  const row = document.createElement('div');
  row.className = 'row';
  const action = document.createElement('button');
  action.className = 'mw-btn mw-btn--secondary b';
  action.type = 'button';
  const cancel = document.createElement('button');
  cancel.className = 'mw-btn mw-btn--secondary b secondary';
  cancel.type = 'button';
  cancel.textContent = 'Cancel';
  cancel.hidden = true;
  row.append(action, cancel);

  const note = document.createElement('p');
  note.className = 'note';
  note.textContent = 'Made on this computer. Nothing is uploaded.';
  const foot = document.createElement('div');
  foot.className = 'foot';
  const label = document.createElement('span');
  label.className = 'mw-label';
  label.textContent = 'Markwise';
  foot.append(label, note);

  box.append(head, msg, bar, row, foot);
  root.append(style, box);
  document.documentElement.append(host);

  let busyNow = false;
  const onAction = () => {
    if (!busyNow) opts.onAction();
  };
  const onCancel = () => opts.onCancel?.();
  const onClose = () => {
    if (busyNow) opts.onCancel?.();
    host.remove();
  };
  action.addEventListener('click', onAction);
  cancel.addEventListener('click', onCancel);
  close.addEventListener('click', onClose);

  const setProgress = (p: number | null) => {
    bar.hidden = p === null;
    const pct = Math.round(Math.max(0, Math.min(1, p ?? 0)) * 100);
    fill.style.transform = `scaleX(${pct / 100})`;
    bar.setAttribute('aria-valuenow', String(pct));
  };

  return {
    element: host,
    idle(message, label) {
      busyNow = false;
      msg.textContent = message;
      setProgress(null);
      action.textContent = label;
      action.hidden = false;
      action.disabled = false;
      cancel.hidden = true;
    },
    busy(message, progress, cancellable) {
      busyNow = true;
      msg.textContent = message;
      setProgress(progress);
      action.hidden = true;
      cancel.hidden = !cancellable;
      cancel.disabled = false;
    },
    done(message, label) {
      busyNow = false;
      msg.textContent = message;
      setProgress(null);
      cancel.hidden = true;
      action.hidden = !label;
      if (label) {
        action.textContent = label;
        action.disabled = false;
      }
    },
    remove() {
      action.removeEventListener('click', onAction);
      cancel.removeEventListener('click', onCancel);
      close.removeEventListener('click', onClose);
      host.remove();
    },
  };
}
