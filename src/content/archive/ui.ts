// Archive's on-page controls: one small floating panel in a shadow root (so Crowdmark's CSS can't
// reach it), fixed to the bottom-left corner. It uses no Crowdmark selectors. Light: no pdf-lib.
// Owner: Agent D.

const HOST_ID = 'markwise-archive-host';

const CSS = `
  .p { position: fixed; z-index: 2147483646; left: 16px; bottom: 16px; width: 280px;
       font: 13px/1.4 system-ui, -apple-system, 'Segoe UI', sans-serif; color: #1d2939;
       background: #fff; border: 1px solid #d0d5dd; border-radius: 8px; padding: 10px 12px;
       box-shadow: 0 6px 24px rgba(16,24,40,.18); }
  .h { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin: 0 0 6px; }
  .t { font-weight: 600; margin: 0; }
  .x { border: 0; background: transparent; color: #667085; font-size: 16px; line-height: 1;
       cursor: pointer; padding: 2px 4px; border-radius: 4px; }
  .m { margin: 0 0 8px; color: #475467; font-size: 12px; white-space: pre-line; }
  .m:empty { display: none; }
  .bar { height: 6px; background: #eaecf0; border-radius: 3px; overflow: hidden; margin: 0 0 8px; }
  .bar[hidden] { display: none; }
  .fill { height: 100%; width: 0; background: #2e6fd8; transition: width .2s; }
  .row { display: flex; gap: 8px; }
  button.b { font: inherit; border-radius: 6px; padding: 5px 10px; cursor: pointer;
             border: 1px solid #2e6fd8; background: #2e6fd8; color: #fff; }
  button.b.secondary { background: #fff; color: #344054; border-color: #d0d5dd; }
  button.b[hidden] { display: none; }
  button:disabled { opacity: .6; cursor: default; }
  button:focus-visible { outline: 2px solid #2e6fd8; outline-offset: 1px; }
  .note { margin: 8px 0 0; font-size: 11px; color: #667085; }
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
  box.className = 'p';
  box.setAttribute('role', 'region');
  box.setAttribute('aria-label', 'Markwise Archive');

  const head = document.createElement('div');
  head.className = 'h';
  const title = document.createElement('p');
  title.className = 't';
  title.textContent = opts.title;
  const close = document.createElement('button');
  close.className = 'x';
  close.type = 'button';
  close.setAttribute('aria-label', 'Hide');
  close.textContent = '×';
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
  action.className = 'b';
  action.type = 'button';
  const cancel = document.createElement('button');
  cancel.className = 'b secondary';
  cancel.type = 'button';
  cancel.textContent = 'Cancel';
  cancel.hidden = true;
  row.append(action, cancel);

  const note = document.createElement('p');
  note.className = 'note';
  note.textContent = 'Made on this computer. Nothing is uploaded.';

  box.append(head, msg, bar, row, note);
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
    fill.style.width = `${pct}%`;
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
