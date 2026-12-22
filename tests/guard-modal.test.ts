import { afterEach, describe, expect, it, vi } from 'vitest';
import { issueCountTitle, showModal, waitForChecks } from '../src/content/guard/modal';

const root = () => document.getElementById('markwise-modal-host')?.shadowRoot ?? null;
const button = (label: string) => [...root()!.querySelectorAll('button')].find((b) => b.textContent === label)!;

afterEach(() => {
  vi.useRealTimers();
  document.getElementById('markwise-modal-host')?.remove();
  document.body.innerHTML = '';
});

describe('Guard dialog', () => {
  it('titles by count, lists each issue with its fix, and focuses the primary', async () => {
    const result = showModal({
      title: issueCountTitle(2),
      intro: 'You can still submit.',
      issues: [
        { kind: 'empty-question', question: 'Q3' },
        { kind: 'blank-page', file: 'w7.pdf', page: 2, pages: 4, question: 'Q1' },
      ],
      buttons: [
        { value: 'back', label: 'Go back and fix', primary: true },
        { value: 'submit', label: 'Submit anyway' },
      ],
      cancelValue: 'back',
    });
    const text = root()!.textContent!;
    expect(text).toContain('2 things to check');
    expect(text).toContain('Q3 is empty');
    expect(text).toContain('Add its pages');
    expect(text).toContain('Remove the page');
    expect(text).toContain('Markwise');
    expect(root()!.activeElement!.textContent).toBe('Go back and fix');
    expect(button('Submit anyway').disabled).toBe(false);
    button('Submit anyway').click();
    await expect(result).resolves.toBe('submit');
  });

  it('closes on Escape as going back and returns focus', async () => {
    const opener = document.createElement('button');
    document.body.append(opener);
    opener.focus();
    const result = showModal({
      title: issueCountTitle(1),
      intro: 'You can still submit.',
      issues: [{ kind: 'empty-question', question: 'Q4' }],
      buttons: [
        { value: 'back', label: 'Go back and fix', primary: true },
        { value: 'submit', label: 'Submit anyway' },
      ],
      cancelValue: 'back',
    });
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await expect(result).resolves.toBe('back');
    expect(root()).toBeNull();
    expect(document.activeElement).toBe(opener);
  });

  it('says "1 thing" for one', () => {
    expect(issueCountTitle(1)).toBe('1 thing to check');
  });
});

describe('Waiting for page checks', () => {
  it('shows nothing when checks finish within 300 ms', async () => {
    vi.useFakeTimers();
    const r = waitForChecks([Promise.resolve()]);
    await vi.advanceTimersByTimeAsync(0);
    await expect(r).resolves.toBe('done');
    expect(root()).toBeNull();
  });

  it('shows progress for slow checks, then closes itself when they finish', async () => {
    vi.useFakeTimers();
    let finish!: () => void;
    const slow = new Promise<void>((res) => (finish = res));
    const r = waitForChecks([Promise.resolve(), slow]);
    await vi.advanceTimersByTimeAsync(300);
    expect(root()!.textContent).toContain('Checking your pages');
    expect(root()!.textContent).toContain('1 of 2 files checked');
    expect(root()!.querySelector('[role="progressbar"]')!.getAttribute('aria-valuenow')).toBe('1');
    finish();
    await expect(r).resolves.toBe('done');
    expect(root()).toBeNull();
  });

  it('lets the student skip the check, or go back', async () => {
    vi.useFakeTimers();
    const never = new Promise<void>(() => {});
    const skipped = waitForChecks([never]);
    await vi.advanceTimersByTimeAsync(300);
    button('Skip the check and submit').click();
    await expect(skipped).resolves.toBe('skip');

    const back = waitForChecks([never]);
    await vi.advanceTimersByTimeAsync(300);
    button('Go back').click();
    await expect(back).resolves.toBe('back');
  });
});
