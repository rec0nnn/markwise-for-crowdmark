import { afterEach, describe, expect, it, vi } from 'vitest';
import { createArchivePanel } from '../src/content/archive/ui';

const root = () => document.getElementById('markwise-archive-host')!.shadowRoot!;
const q = <T extends HTMLElement>(sel: string) => root().querySelector<T>(sel)!;

afterEach(() => document.getElementById('markwise-archive-host')?.remove());

describe('Archive panel', () => {
  it('starts folded into a small button, opens on click and folds back without cancelling', () => {
    const onCancel = vi.fn();
    const panel = createArchivePanel({ title: 'Archive', onAction: () => {}, onCancel });
    panel.idle('Saves your graded work.', 'Download PDF');
    expect(q('.launcher').hidden).toBe(false);
    expect(q('.p').hidden).toBe(true);
    expect(q('.launcher').getAttribute('aria-expanded')).toBe('false');

    q<HTMLButtonElement>('.launcher').click();
    expect(q('.p').hidden).toBe(false);
    expect(q('.launcher').hidden).toBe(true);
    expect(root().activeElement!.textContent).toBe('Download PDF');

    panel.busy('Saving…', 0.5, true);
    q<HTMLButtonElement>('.x').click();
    expect(q('.p').hidden).toBe(true);
    expect(onCancel).not.toHaveBeenCalled();
    expect(root().activeElement).toBe(q('.launcher'));

    q<HTMLButtonElement>('.launcher').click();
    q('.p').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(q('.p').hidden).toBe(true);
  });

  it('starts open when asked (the background job tab)', () => {
    createArchivePanel({ title: 'Markwise Archive', onAction: () => {}, collapsed: false });
    expect(q('.p').hidden).toBe(false);
    expect(q('.launcher').hidden).toBe(true);
  });
});
