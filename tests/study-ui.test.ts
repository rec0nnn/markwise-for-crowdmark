// Renders the popup Study tab and the mistake notebook against the shared grade mocks.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { h, render, type VNode } from 'preact';
import { act } from 'preact/test-utils';
import { MOCK_COURSE, MOCK_COURSE_NAME, MOCK_GRADES, MOCK_W1 } from './mocks/grades';
import type { StorageSchema } from '../src/shared/storage';
import { StudyTab } from '../src/popup/study/index';
import { StudyPage } from '../src/study/StudyPage';

let store: StorageSchema;
const listeners = new Set<(c: Record<string, chrome.storage.StorageChange>, area: string) => void>();
const tabsCreate = vi.fn();

function setStore(next: StorageSchema) {
  const changes: Record<string, chrome.storage.StorageChange> = {};
  for (const k of Object.keys(next) as (keyof StorageSchema)[]) changes[k] = { newValue: next[k] };
  store = { ...store, ...next };
  listeners.forEach((l) => l(changes, 'local'));
}

beforeEach(() => {
  store = {
    grades: MOCK_GRADES,
    courses: { [MOCK_COURSE]: { slug: MOCK_COURSE, name: MOCK_COURSE_NAME } },
  };
  listeners.clear();
  tabsCreate.mockReset();
  vi.stubGlobal('chrome', {
    storage: {
      local: { get: async (k: string) => ({ [k]: (store as Record<string, unknown>)[k] }), set: vi.fn() },
      onChanged: { addListener: (l: never) => listeners.add(l), removeListener: (l: never) => listeners.delete(l) },
    },
    runtime: { getURL: (p: string) => `chrome-extension://id/${p}` },
    tabs: { create: tabsCreate },
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.innerHTML = '';
});

async function mount(vnode: VNode<any>): Promise<HTMLElement> {
  const root = document.createElement('div');
  document.body.append(root);
  await act(async () => {
    render(vnode, root);
  });
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });
  return root;
}

describe('popup Study tab', () => {
  it('lists lost-mark questions grouped by assessment, each with a regrade draft link', async () => {
    const root = await mount(h(StudyTab, {}));
    expect(root.querySelector('.study-course-name')?.textContent).toBe(MOCK_COURSE_NAME);
    const headings = [...root.querySelectorAll('.group h2 a')].map((a) => a.textContent);
    expect(headings).toEqual(['W1', 'W2', 'Midterm']);
    const drafts = [...root.querySelectorAll<HTMLAnchorElement>('a.study-draft')];
    expect(drafts).toHaveLength(7);
    expect(drafts.every((a) => a.href.startsWith('mailto:?subject='))).toBe(true);
    expect(root.textContent).toContain('no mark');
    expect(chrome.storage.local.set).not.toHaveBeenCalled();
  });

  it('searches comments with highlighted matches', async () => {
    const root = await mount(h(StudyTab, {}));
    const input = root.querySelector<HTMLInputElement>('input.study-search')!;
    await act(async () => {
      input.value = 'QUANTIFIER';
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    const marks = [...root.querySelectorAll('mark')].map((m) => m.textContent);
    expect(marks).toEqual(['quantifier']);
    expect(root.querySelector('.study-where')?.textContent).toBe('W2 · Q2 · 4/10');
  });

  it('opens the notebook for the shown course', async () => {
    const root = await mount(h(StudyTab, {}));
    await act(async () => root.querySelector<HTMLButtonElement>('.study-button')!.click());
    expect(tabsCreate).toHaveBeenCalledWith({
      url: `chrome-extension://id/src/study/index.html?course=${MOCK_COURSE}`,
    });
  });

  it('shows an empty state, then updates live when grades arrive', async () => {
    store = {};
    const root = await mount(h(StudyTab, {}));
    expect(root.textContent).toContain('No graded work yet');
    await act(async () => {
      setStore({ grades: { [MOCK_W1.assessmentId]: MOCK_W1 } });
      await new Promise((r) => setTimeout(r, 0));
    });
    expect(root.querySelectorAll('a.study-draft')).toHaveLength(1);
  });
});

describe('mistake notebook page', () => {
  it('groups lost-mark questions by assessment with score, comment and graded-page link', async () => {
    const root = await mount(h(StudyPage, { search: `?course=${MOCK_COURSE}` }));
    expect(root.querySelector('.nb-subtitle')?.textContent).toBe(MOCK_COURSE_NAME);
    expect([...root.querySelectorAll('.nb-assessment h3')].map((e) => e.textContent)).toEqual(['W1', 'W2', 'Midterm']);
    const first = root.querySelector('.nb-question')!;
    expect(first.querySelector('.nb-label')?.textContent).toBe('Q2');
    expect(first.querySelector('.nb-score')?.textContent).toBe('7/10');
    expect(first.textContent).toContain('the inductive step assumes P(k+1)');
    expect(root.querySelector<HTMLAnchorElement>('.nb-link')?.href).toBe(MOCK_W1.url);
    expect(root.querySelector('.nb-summary')?.textContent).toBe('7 questions to review, 24 marks lost.');
  });

  it('falls back to every course for an unknown course', async () => {
    const root = await mount(h(StudyPage, { search: '?course=nope' }));
    expect(root.textContent).toContain('Showing every course instead');
    expect(root.querySelectorAll('.nb-question')).toHaveLength(7);
  });
});
