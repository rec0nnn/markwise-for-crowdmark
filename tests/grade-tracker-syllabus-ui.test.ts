// Syllabus import page (src/syllabus/) against an in-memory chrome.storage.local.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { SyllabusPage, saveScheme } from '../src/syllabus/SyllabusPage';
import { linesFromItems } from '../src/syllabus/extract';
import type { StorageSchema } from '../src/shared/storage';
import { MOCK_COURSE, MOCK_COURSE_NAME, MOCK_GRADES } from './mocks/grades';

let store: Record<string, unknown>;

function installChrome(initial: StorageSchema) {
  store = structuredClone(initial) as Record<string, unknown>;
  vi.stubGlobal('chrome', {
    storage: {
      local: {
        get: async (key: string) => (key in store ? { [key]: structuredClone(store[key]) } : {}),
        set: async (items: Record<string, unknown>) => void Object.assign(store, structuredClone(items)),
      },
      onChanged: { addListener: () => {}, removeListener: () => {} },
    },
  });
}

const base: StorageSchema = {
  grades: MOCK_GRADES,
  courses: { [MOCK_COURSE]: { slug: MOCK_COURSE, name: MOCK_COURSE_NAME } },
};

let root: HTMLElement;
const flush = () => act(async () => void (await new Promise((r) => setTimeout(r, 0))));

beforeEach(() => {
  installChrome(base);
  root = document.createElement('div');
  document.body.append(root);
  history.replaceState(null, '', `/?course=${MOCK_COURSE}`);
});
afterEach(() => {
  render(null, root);
  root.remove();
  vi.unstubAllGlobals();
});

describe('linesFromItems', () => {
  it('joins text on the same baseline, top to bottom, left to right', () => {
    const item = (str: string, x: number, y: number) => ({ str, transform: [1, 0, 0, 1, x, y] });
    expect(linesFromItems([item('20%', 400, 700), item('Assignments', 72, 700.5), item('Final', 72, 680), item('50%', 400, 680)])).toEqual([
      'Assignments 20%',
      'Final 50%',
    ]);
  });
});

describe('saveScheme', () => {
  it('saves the categories and sorts recorded assessments into them', async () => {
    const { config, assigned } = await saveScheme(MOCK_COURSE, [
      { name: 'Assignments', weightPercent: 20, dropLowest: 1 },
      { name: 'Midterm', weightPercent: 30, dropLowest: 0 },
      { name: 'Final', weightPercent: 50, dropLowest: 0 },
    ]);
    expect((store.courseConfigs as Record<string, unknown>)[MOCK_COURSE]).toEqual(config);
    // Guesses aren't stored: the Grade Tracker sorts them live, so they follow later changes.
    expect(config.assessmentCategory).not.toHaveProperty(Object.values(MOCK_GRADES).find((g) => g.title === 'Midterm')!.assessmentId);
    expect(assigned).toBeGreaterThan(0);
  });
});

describe('syllabus page', () => {
  it('reads pasted text, shows it for review, and saves only on Save', async () => {
    await act(() => render(h(SyllabusPage, {}), root));
    await flush();
    const area = root.querySelector<HTMLTextAreaElement>('textarea')!;
    await act(() => {
      area.value = 'Assignments (drop lowest)  20%\nMidterm  30%\nFinal exam  50%';
      area.dispatchEvent(new Event('input', { bubbles: true }));
    });
    const readBtn = [...root.querySelectorAll('button')].find((b) => b.textContent === 'Read pasted text')!;
    await act(() => readBtn.click());
    await flush();
    const names = [...root.querySelectorAll<HTMLInputElement>('.gt-weights input[type=text]')].map((i) => i.value);
    expect(names).toEqual(['Assignments', 'Midterm', 'Final exam']);
    const drops = [...root.querySelectorAll<HTMLInputElement>('input[aria-label$="drop lowest"]')].map((i) => i.value);
    expect(drops).toEqual(['1', '0', '0']);
    expect(store.courseConfigs).toBeUndefined();

    await act(() => root.querySelector<HTMLButtonElement>('.gt-weights button[type=submit]')!.click());
    await flush();
    expect(root.textContent).toContain(`Saved to ${MOCK_COURSE_NAME}`);
    const saved = (store.courseConfigs as Record<string, { categories: unknown[] }>)[MOCK_COURSE]!;
    expect(saved.categories).toEqual([
      { name: 'Assignments', weightPercent: 20, dropLowest: 1 },
      { name: 'Midterm', weightPercent: 30, dropLowest: 0 },
      { name: 'Final exam', weightPercent: 50, dropLowest: 0 },
    ]);
  });
});
