// A new install has nothing stored. Every blank tab must say that courses have to be opened.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { App } from '../src/popup/App';
import type { StorageSchema } from '../src/shared/storage';
import { MOCK_COURSE, MOCK_COURSE_NAME, MOCK_GRADES } from './mocks/grades';

let root: HTMLElement;

async function open(tab: string, store: StorageSchema = {}) {
  vi.stubGlobal('chrome', {
    storage: {
      local: { get: async (k: string) => (k in store ? { [k]: (store as Record<string, unknown>)[k] } : {}), set: vi.fn() },
      onChanged: { addListener: vi.fn(), removeListener: vi.fn() },
    },
    runtime: { getURL: (p: string) => p, openOptionsPage: vi.fn(), getManifest: () => ({ version: '9.8.7' }) },
  });
  const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });
  await act(() => render(h(App, {}), root));
  await settle();
  const button = [...root.querySelectorAll<HTMLElement>('[role="tab"]')].find((t) => t.textContent === tab)!;
  await act(() => button.click());
  await settle();
  return root.querySelector('#tab-panel')!;
}

beforeEach(() => {
  root = document.createElement('div');
  document.body.append(root);
});
afterEach(async () => {
  await act(() => render(null, root));
  root.remove();
  vi.unstubAllGlobals();
});

describe('the top bar', () => {
  it('shows the installed version beside the name', async () => {
    await open('Deadlines');
    const name = root.querySelector('.bar h1')!;
    expect(name.textContent).toBe('Markwise');
    expect(name.nextElementSibling?.textContent).toBe('v9.8.7');
  });
});

describe('a new install', () => {
  for (const tab of ['Deadlines', 'Grades', 'Study']) {
    it(`${tab}: says to click into each course, and links to Crowdmark`, async () => {
      const panel = await open(tab);
      expect(panel.textContent).toContain('Click into each course on Crowdmark');
      expect(panel.querySelector('a[href="https://app.crowdmark.com/student/courses"]')?.textContent).toBe('Open Crowdmark');
    });

    it(`${tab}: says to refresh a Crowdmark page that was already open`, async () => {
      expect((await open(tab)).textContent).toContain('refresh it first');
    });
  }

  it('still says so when only the course list has been seen', async () => {
    const courses = { [MOCK_COURSE]: { slug: MOCK_COURSE, name: MOCK_COURSE_NAME } };
    expect((await open('Deadlines', { courses })).textContent).toContain('Click into each course on Crowdmark');
  });

  it('goes away once grades are recorded', async () => {
    for (const tab of ['Grades', 'Study']) {
      expect((await open(tab, { grades: MOCK_GRADES })).textContent).not.toContain('Click into each course on Crowdmark');
    }
  });
});
