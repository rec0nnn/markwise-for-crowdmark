import { afterEach, describe, expect, it } from 'vitest';
import { hideReceiptNotice, receiptNotice, showReceiptNotice } from '../src/content/ui/receipt';
import { receiptNoticeAnchor } from '../src/content/crowdmark/upload-page';
import type { AssessmentRecord, Receipt } from '../src/shared/types';
import atHomeHtml from '../fixtures/assignment-graded.html?raw';
import proctoredHtml from '../fixtures/assessment-graded-proctored.html?raw';
import uploadHtml from '../fixtures/assumed/assignment-upload.html?raw';

const TZ = 'America/Toronto';
const NOW = new Date('2026-12-10T04:50:00Z'); // 11:50 pm on Dec 9 in Toronto

const record = (due: string) => ({ id: 'a1', slug: 'w4', title: 'W4', due }) as AssessmentRecord;
const OPEN = record('2026-12-12T04:59:00Z');
const CLOSED = record('2026-11-01T04:59:00Z');

const receipt = (over: Partial<Receipt>): Receipt => ({
  assignmentId: 'a1',
  submittedAt: '2026-12-10T04:40:00Z',
  processedAt: null,
  status: 'processing',
  files: [],
  failures: [],
  savedAt: '2026-12-10T04:45:00Z',
  ...over,
});

afterEach(() => {
  hideReceiptNotice();
  document.body.innerHTML = '';
});

describe('receiptNotice', () => {
  it('says when it was submitted and processed', () => {
    const n = receiptNotice(true, receipt({ status: 'processed', processedAt: '2026-12-10T04:42:00Z' }), OPEN, NOW, TZ)!;
    expect(n.tone).toBe('success');
    expect(n.title).toMatch(/^Submitted and processed at 11:42/);
  });

  it('distinguishes processing, failed and could not confirm, and says what to do', () => {
    expect(receiptNotice(true, receipt({}), OPEN, NOW, TZ)!.title).toMatch(/^Submitted at 11:40.*still processing$/);
    const failed = receiptNotice(true, receipt({ status: 'failed', failures: [{ at: '2026-12-10T04:41:00Z', note: 'Upload failed' }] }), OPEN, NOW, TZ)!;
    expect(failed.tone).toBe('danger');
    expect(failed.body).toContain('submit again');
    const unsure = receiptNotice(true, undefined, OPEN, NOW, TZ)!;
    expect(unsure.tone).toBe('warning');
    expect(unsure.body).toContain('Show submission log');
  });

  it('stays quiet on old, closed and unsubmitted work', () => {
    const old = receipt({ status: 'processed', submittedAt: '2026-10-30T04:00:00Z', processedAt: '2026-10-30T04:01:00Z' });
    expect(receiptNotice(true, old, CLOSED, NOW, TZ)).toBeNull();
    expect(receiptNotice(true, undefined, CLOSED, NOW, TZ)).toBeNull();
    expect(receiptNotice(false, undefined, OPEN, NOW, TZ)).toBeNull();
    expect(receiptNotice(true, undefined, undefined, NOW, TZ)).toBeNull();
  });
});

describe('the notice on the page', () => {
  it('finds its place on the real graded pages', () => {
    for (const html of [atHomeHtml, proctoredHtml]) {
      document.body.innerHTML = html;
      const anchor = receiptNoticeAnchor()!;
      expect(anchor.parent.matches('section.main-content')).toBe(true);
    }
  });

  it('goes after the title on the assumed upload page', () => {
    document.body.innerHTML = uploadHtml;
    const anchor = receiptNoticeAnchor()!;
    expect(anchor.before?.previousElementSibling?.tagName).toBe('H1');
  });

  it('updates in place in one live region, as text only', () => {
    document.body.innerHTML = '<section class="main-content"><div id="q"></div></section>';
    const anchor = receiptNoticeAnchor()!;
    showReceiptNotice({ tone: 'neutral', icon: 'pending', title: 'Submitted, still <b>processing</b>' }, anchor);
    const host = document.getElementById('markwise-receipt-host')!;
    const region = host.shadowRoot!.querySelector('[role="status"]')!;
    expect(region.textContent).toContain('still <b>processing</b>');
    expect(host.nextElementSibling!.id).toBe('q');

    showReceiptNotice({ tone: 'success', icon: 'success', title: 'Submitted and processed at 11:42 pm' }, receiptNoticeAnchor()!);
    expect(document.querySelectorAll('#markwise-receipt-host')).toHaveLength(1);
    expect(host.shadowRoot!.querySelector('[role="status"]')).toBe(region);
    expect(region.textContent).toContain('Submitted and processed at 11:42 pm');
    expect(region.textContent).toContain('Markwise');

    hideReceiptNotice();
    expect(document.getElementById('markwise-receipt-host')).toBeNull();
  });
});
