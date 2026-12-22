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
  it('lists lost-mark questions grouped by assessment', async () => {
    const root = await mount(h(StudyTab, {}));
    expect(root.querySelector('.study-course-name')?.textContent).toBe(MOCK_COURSE_NAME);
    const headings = [...root.querySelectorAll('.group h2 a')].map((a) => a.textContent);
    expect(headings).toEqual(['W1', 'W2', 'Midterm']);
    expect(root.querySelectorAll('.study-mistake')).toHaveLength(7);
    expect(root.querySelector('a[href^="mailto:"]')).toBeNull(); // no regrade drafts
    expect(root.textContent).toContain('no mark');
    expect(chrome.storage.local.set).not.toHaveBeenCalled();
  });

  it('"Ask AI to explain" opens the graded page with Ask AI ready for that question', async () => {
    const root = await mount(h(StudyTab, {}));
    const first = root.querySelector<HTMLButtonElement>('.study-ask')!;
    const label = first.closest('.study-mistake')!.querySelector('.study-label')!.textContent;
    const link = first.closest('.group')!.querySelector<HTMLAnchorElement>('h2 a')!;
    await act(async () => first.click());
    expect(chrome.storage.local.set).toHaveBeenCalledWith({
      askAiPending: expect.objectContaining({ assessmentId: expect.any(String), label }),
    });
    expect(tabsCreate).toHaveBeenCalledWith({ url: link.href });
  });

  it('an assessment menu (newest first) shows only that assessment\'s wrong questions', async () => {
    const root = await mount(h(StudyTab, {}));
    const select = root.querySelector<HTMLSelectElement>('select.study-assessment')!;
    expect([...select.options].map((o) => o.text)).toEqual([
      'All assessments (3)',
      'Midterm · 41/50 · 3 wrong',
      'W2 · 18/30 · 3 wrong',
      'W1 · 27/30 · 1 wrong',
    ]);
    expect(root.querySelector('input[type="search"]')).toBeNull(); // comment search removed
    const pick = async (text: string) => {
      await act(async () => {
        select.value = [...select.options].find((o) => o.text.startsWith(text))!.value;
        select.dispatchEvent(new Event('change', { bubbles: true }));
      });
    };
    await pick('W2');
    expect([...root.querySelectorAll('.group h2 a')].map((a) => a.textContent)).toEqual(['W2']);
    expect([...root.querySelectorAll('.study-label')].map((l) => l.textContent)).toEqual(['Q1', 'Q2', 'Q3']);
    await pick('All');
    expect(root.querySelectorAll('.group')).toHaveLength(3);
  });

  it('an assessment with full marks says so', async () => {
    const perfect = { ...MOCK_W1, assessmentId: 'perfect', title: 'W9', score: 10, outOf: 10, returnedAt: '2026-11-01T00:00:00.000Z',
      questions: [{ label: 'Q1', score: 10, outOf: 10, comments: [], pageRefs: [1] }] };
    store = { ...store, grades: { ...MOCK_GRADES, perfect } };
    const root = await mount(h(StudyTab, {}));
    const select = root.querySelector<HTMLSelectElement>('select.study-assessment')!;
    expect(select.options[1]!.text).toBe('W9 · 10/10 · all correct');
    await act(async () => {
      select.value = 'perfect';
      select.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(root.textContent).toContain('No lost marks on W9. Nice work.');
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
    expect(root.querySelectorAll('.study-mistake')).toHaveLength(1);
  });
});

describe('mistake notebook page', () => {
  it('groups lost-mark questions by assessment with score, comment and graded-page link', async () => {
    const root = await mount(h(StudyPage, { search: `?course=${MOCK_COURSE}` }));
    expect(root.querySelector('.nb-subtitle')?.textContent).toBe(MOCK_COURSE_NAME);
    expect([...root.querySelectorAll('.nb-assessment .nb-link')].map((e) => e.textContent)).toEqual(['W1', 'W2', 'Midterm']);
    const first = root.querySelector('.nb-question')!;
    expect(first.querySelector('.nb-label')?.textContent).toBe('Q2');
    expect(first.querySelector('.nb-score')?.textContent).toBe('7/10');
    expect(first.textContent).toContain('the inductive step assumes P(k+1)');
    expect(root.querySelector<HTMLAnchorElement>('.nb-link')?.href).toBe(MOCK_W1.url);
    expect(root.querySelector('.nb-summary')?.textContent).toBe('7 questions to review, 24 marks lost.');
  });

  it('has the Study tab\'s assessment menu; picking one shows only its questions and is kept in the address', async () => {
    const root = await mount(h(StudyPage, { search: `?course=${MOCK_COURSE}` }));
    const menu = root.querySelector<HTMLSelectElement>('select.study-assessment')!;
    const texts = [...menu.options].map((o) => o.textContent);
    expect(texts[0]).toBe('All assessments (3)');
    expect(texts.slice(1).map((t) => t!.split(' · ')[0])).toEqual(['Midterm', 'W2', 'W1']); // newest first, as in the tab
    const w2 = [...menu.options].find((o) => o.textContent!.startsWith('W2'))!;
    await act(async () => {
      menu.value = w2.value;
      menu.dispatchEvent(new Event('change'));
    });
    expect([...root.querySelectorAll('.nb-assessment .nb-link')].map((e) => e.textContent)).toEqual(['W2']);
    expect(root.querySelectorAll('.nb-question')).toHaveLength(3);
    expect(location.search).toContain(`assessment=${encodeURIComponent(w2.value)}`);
  });

  it('opens a question in Ask AI like the Study tab does', async () => {
    const root = await mount(h(StudyPage, { search: `?course=${MOCK_COURSE}&assessment=${MOCK_W1.assessmentId}` }));
    const ask = root.querySelector<HTMLButtonElement>('.study-ask')!;
    expect(ask.textContent).toBe('Ask AI to explain');
    await act(async () => {
      ask.click();
      await new Promise((r) => setTimeout(r, 0));
    });
    expect(tabsCreate).toHaveBeenCalledWith({ url: MOCK_W1.url });
  });

  it('with several courses, a course menu offers all of them', async () => {
    store = { ...store, grades: { ...MOCK_GRADES, other: { ...MOCK_W1, assessmentId: 'other', course: 'phys-121', title: 'Lab 1' } } };
    const root = await mount(h(StudyPage, { search: '' }));
    const course = root.querySelector<HTMLSelectElement>('select[aria-label="Course"]')!;
    expect(course.value).toBe('');
    expect(course.options[0]!.textContent).toBe('All courses (2)');
    expect(root.querySelector('select.study-assessment')).toBeNull();
    expect(root.querySelectorAll('.nb-course-title')).toHaveLength(2);
  });

  it('falls back to every course for an unknown course', async () => {
    const root = await mount(h(StudyPage, { search: '?course=nope' }));
    expect(root.textContent).toContain('Showing every course instead');
    expect(root.querySelectorAll('.nb-question')).toHaveLength(7);
  });
});
