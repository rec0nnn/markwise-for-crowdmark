// The submission receipt on an untimed assessment page: one persistent inline notice saying
// whether Crowdmark processed the submission. Rendered in a shadow root (light only, like
// Crowdmark), updated in place so screen readers hear each change.
//
// It answers "did it go through?" and stays quiet otherwise: it shows only while the assessment is
// still open (or the submission is under two days old), or when an upload failed.

import type { AssessmentRecord, Receipt } from '../../shared/types';
import { formatDue, parseIso } from '../../shared/time';
import { SHADOW_CSS } from '../../shared/ui/shadow';
import { ICONS, type IconName } from '../../shared/ui/icons';

const HOST_ID = 'markwise-receipt-host';
const RECENT_MS = 2 * 24 * 60 * 60 * 1000;

export interface ReceiptNotice {
  tone: 'success' | 'neutral' | 'danger' | 'warning';
  icon: IconName;
  title: string;
  body?: string;
}

/** "11:42 pm" today, otherwise the full date and time. */
export function receiptTime(at: Date, now: Date, tz: string): string {
  const day = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: tz, dateStyle: 'short' }).format(d);
  if (day(at) !== day(now)) return formatDue(at, tz);
  return new Intl.DateTimeFormat(undefined, { timeZone: tz, hour: 'numeric', minute: '2-digit' }).format(at).toLowerCase();
}

/**
 * What the notice says, or null for nothing.
 * @param submitted Crowdmark's own assessment metadata says the student submitted.
 */
export function receiptNotice(
  submitted: boolean,
  receipt: Receipt | undefined,
  record: AssessmentRecord | undefined,
  now: Date,
  tz: string,
): ReceiptNotice | null {
  const due = parseIso(record?.due);
  const stillOpen = !!due && due.getTime() > now.getTime();
  const at = (iso: string | null | undefined) => {
    const d = parseIso(iso);
    return d ? receiptTime(d, now, tz) : null;
  };

  if (receipt?.status === 'failed') {
    const when = at(receipt.failures.at(-1)?.at);
    return {
      tone: 'danger',
      icon: 'danger',
      title: when ? `Upload failed at ${when}` : 'Upload failed',
      body: 'Nothing was processed after it. Check every question has your pages, then submit again.',
    };
  }
  const submittedAt = parseIso(receipt?.submittedAt);
  const recent = !!submittedAt && now.getTime() - submittedAt.getTime() < RECENT_MS;
  if (!stillOpen && !recent) return null;

  if (receipt?.status === 'processed') {
    const when = at(receipt.processedAt) ?? at(receipt.submittedAt);
    return { tone: 'success', icon: 'success', title: when ? `Submitted and processed at ${when}` : 'Submitted and processed' };
  }
  if (receipt?.status === 'processing') {
    const when = at(receipt.submittedAt);
    return {
      tone: 'neutral',
      icon: 'pending',
      title: when ? `Submitted at ${when}, still processing` : 'Submitted, still processing',
      body: 'Crowdmark is processing your pages. This usually takes a few minutes.',
    };
  }
  if (submitted && stillOpen) {
    return {
      tone: 'warning',
      icon: 'warning',
      title: "Submitted, but Markwise couldn't confirm it was processed",
      body: 'Open the course page and choose Show submission log next to this assessment to check.',
    };
  }
  return null;
}

let host: HTMLElement | null = null;
let region: HTMLElement | null = null;
let shown = '';

/** Shows or updates the notice at the anchor. Updating keeps the same live region. */
export function showReceiptNotice(n: ReceiptNotice, anchor: { parent: Element; before: Element | null }): void {
  const key = JSON.stringify(n);
  if (!host || !host.isConnected) {
    document.getElementById(HOST_ID)?.remove();
    host = document.createElement('div');
    host.id = HOST_ID;
    host.style.display = 'block';
    const root = host.attachShadow({ mode: 'open' });
    const style = document.createElement('style');
    style.textContent = `${SHADOW_CSS}
      .wrap { display: block; margin: var(--space-3) 0; }
      .mw-notice { font-size: var(--text-md); }
      .mw-label { display: block; margin-top: var(--space-1); }
    `;
    const wrap = document.createElement('div');
    wrap.className = 'mw-root wrap';
    region = document.createElement('div');
    region.setAttribute('role', 'status');
    region.setAttribute('aria-live', 'polite');
    region.setAttribute('aria-atomic', 'true');
    wrap.append(region);
    root.append(style, wrap);
    anchor.parent.insertBefore(host, anchor.before);
    shown = '';
  }
  if (key === shown) return;
  shown = key;
  region!.setAttribute('aria-live', n.tone === 'danger' ? 'assertive' : 'polite');

  const box = document.createElement('div');
  box.className = n.tone === 'neutral' ? 'mw-notice' : `mw-notice mw-notice--${n.tone}`;
  const icon = document.createElement('span');
  icon.className = 'mw-notice__icon';
  icon.style.display = 'inline-flex';
  icon.innerHTML = ICONS[n.icon]; // static SVG from icons.ts, never page data
  const text = document.createElement('div');
  text.className = 'mw-notice__main';
  const title = document.createElement('p');
  title.className = 'mw-notice__title';
  title.textContent = n.title;
  text.append(title);
  if (n.body) {
    const body = document.createElement('p');
    body.className = 'mw-notice__body';
    body.textContent = n.body;
    text.append(body);
  }
  const label = document.createElement('span');
  label.className = 'mw-label';
  label.textContent = 'Markwise (not affiliated with Crowdmark)';
  text.append(label);
  box.append(icon, text);
  region!.replaceChildren(box);
}

export function hideReceiptNotice(): void {
  document.getElementById(HOST_ID)?.remove();
  host = null;
  region = null;
  shown = '';
}
