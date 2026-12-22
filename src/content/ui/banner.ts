// A small dismissible notice Markwise can show on (non-assessment) Crowdmark pages.
// Rendered in a shadow root so Crowdmark's CSS can't affect it and vice versa. Fixed in the
// bottom-right corner, clear of the page's own controls, so it never shifts the page.

import { SHADOW_CSS } from '../../shared/ui/shadow';
import { ICONS } from '../../shared/ui/icons';

const HOST_ID = 'markwise-banner-host';

export interface BannerOptions {
  tone: 'error' | 'warn';
  title: string;
  body: string;
}

const CSS = `${SHADOW_CSS}
  .b { position: fixed; z-index: var(--z-panel); right: var(--space-4); bottom: var(--space-4);
       width: min(360px, calc(100vw - var(--space-5))); border: var(--rule-bar) solid var(--text);
       border-radius: var(--radius-panel); background: var(--bg); box-shadow: var(--shadow-panel); }
  .b .mw-notice { background: transparent; padding-right: var(--space-5); }
  .mw-label { display: block; margin-top: var(--space-2); }
  .x { position: absolute; top: var(--space-1); right: var(--space-1); min-height: 32px; min-width: 32px; padding: 0; }
  .x svg { width: 16px; height: 16px; }
`;

export function showBanner({ tone, title, body }: BannerOptions): void {
  document.getElementById(HOST_ID)?.remove();
  const host = document.createElement('div');
  host.id = HOST_ID;
  const root = host.attachShadow({ mode: 'open' });

  const style = document.createElement('style');
  style.textContent = CSS;
  const box = document.createElement('div');
  box.className = 'mw-root b';
  box.setAttribute('role', tone === 'error' ? 'alert' : 'status');

  const notice = document.createElement('div');
  notice.className = `mw-notice mw-notice--${tone === 'error' ? 'danger' : 'warning'}`;
  const icon = document.createElement('span');
  icon.className = 'mw-notice__icon';
  icon.style.display = 'inline-flex';
  icon.innerHTML = ICONS[tone === 'error' ? 'danger' : 'warning']; // static SVG, never page data
  const main = document.createElement('div');
  main.className = 'mw-notice__main';
  const t = document.createElement('p');
  t.className = 'mw-notice__title';
  t.textContent = title;
  const m = document.createElement('p');
  m.className = 'mw-notice__body';
  m.textContent = body;
  const s = document.createElement('span');
  s.className = 'mw-label';
  s.textContent = 'Markwise (not affiliated with Crowdmark)';
  main.append(t, m, s);
  notice.append(icon, main);

  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'mw-btn mw-btn--quiet x';
  close.setAttribute('aria-label', 'Dismiss');
  close.innerHTML = ICONS.close;
  close.addEventListener('click', () => host.remove());
  box.append(notice, close);
  root.append(style, box);
  document.documentElement.append(host);
}
