// A small dismissible notice Markwise can show on (non-assessment) Crowdmark pages.
// Rendered in a shadow root so Crowdmark's CSS can't affect it and vice versa.

const HOST_ID = 'markwise-banner-host';

export interface BannerOptions {
  tone: 'error' | 'warn';
  title: string;
  body: string;
}

export function showBanner({ tone, title, body }: BannerOptions): void {
  document.getElementById(HOST_ID)?.remove();
  const host = document.createElement('div');
  host.id = HOST_ID;
  const root = host.attachShadow({ mode: 'open' });

  const style = document.createElement('style');
  style.textContent = `
    .b { position: fixed; z-index: 2147483647; right: 16px; bottom: 16px; max-width: 360px;
         font: 13px/1.4 system-ui, -apple-system, 'Segoe UI', sans-serif; color: #fff;
         background: #b42318; border-radius: 8px; padding: 12px 36px 12px 14px;
         box-shadow: 0 6px 24px rgba(0,0,0,.25); }
    .b.warn { background: #b54708; }
    .t { font-weight: 600; margin: 0 0 4px; }
    .m { margin: 0; }
    .s { margin: 6px 0 0; font-size: 11px; opacity: .85; }
    button { position: absolute; top: 6px; right: 6px; border: 0; background: transparent; color: #fff;
             font-size: 18px; line-height: 1; cursor: pointer; padding: 4px 6px; border-radius: 4px; }
    button:focus-visible { outline: 2px solid #fff; }
  `;
  const box = document.createElement('div');
  box.className = `b ${tone}`;
  box.setAttribute('role', tone === 'error' ? 'alert' : 'status');
  const t = document.createElement('p');
  t.className = 't';
  t.textContent = title;
  const m = document.createElement('p');
  m.className = 'm';
  m.textContent = body;
  const s = document.createElement('p');
  s.className = 's';
  s.textContent = 'Markwise (not affiliated with Crowdmark)';
  const close = document.createElement('button');
  close.type = 'button';
  close.setAttribute('aria-label', 'Dismiss');
  close.textContent = '×';
  close.addEventListener('click', () => host.remove());
  box.append(t, m, s, close);
  root.append(style, box);
  document.documentElement.append(host);
}
