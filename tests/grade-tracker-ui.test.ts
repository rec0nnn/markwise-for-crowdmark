// Grades tab in the popup, rendered against an in-memory chrome.storage.local.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { GradesTab } from '../src/popup/grades/index';
import { saveScheme } from '../src/syllabus/SyllabusPage';
import type { StorageSchema } from '../src/shared/storage';
import type { AddedAssessment, CourseConfig } from '../src/shared/types';
import {
  MOCK_COURSE,
  MOCK_COURSE_CONFIG,
  MOCK_COURSE_CONFIG_WITH_OVERRIDE,
  MOCK_COURSE_NAME,
  MOCK_GRADES,
  MOCK_W1,
  MOCK_W2,
} from './mocks/grades';

let store: Record<string, unknown>;
let listeners: ((changes: Record<string, { newValue: unknown }>, area: string) => void)[];

function installChrome(initial: StorageSchema) {
  store = structuredClone(initial) as Record<string, unknown>;
  listeners = [];
  vi.stubGlobal('chrome', {
    storage: {
      local: {
        get: async (key: string) => (key in store ? { [key]: structuredClone(store[key]) } : {}),
        set: async (items: Record<string, unknown>) => {
          Object.assign(store, structuredClone(items));
          const changes = Object.fromEntries(Object.entries(items).map(([k, v]) => [k, { newValue: v }]));
          listeners.forEach((l) => l(changes, 'local'));
        },
      },
      onChanged: {
        addListener: (l: (typeof listeners)[number]) => listeners.push(l),
        removeListener: (l: (typeof listeners)[number]) => (listeners = listeners.filter((x) => x !== l)),
      },
    },
  });
}

let root: HTMLElement;
const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });
async function mount() {
  await act(() => render(h(GradesTab, {}), root));
  await flush();
}
const text = () => root.textContent ?? '';
const button = (label: string | RegExp) =>
  [...root.querySelectorAll('button')].find((b) => (typeof label === 'string' ? b.textContent?.trim() === label : label.test(b.textContent ?? '')))!;
async function click(el: Element) {
  await act(() => (el as HTMLElement).click());
  await flush();
}
async function type(el: Element, value: string) {
  await act(() => {
    (el as HTMLInputElement).value = value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

const base: StorageSchema = {
  grades: MOCK_GRADES,
  courses: { [MOCK_COURSE]: { slug: MOCK_COURSE, name: MOCK_COURSE_NAME }, 'cs-135': { slug: 'cs-135', name: 'CS 135' } },
  assessments: {},
};

beforeEach(() => {
  root = document.createElement('div');
  document.body.append(root);
});
afterEach(async () => {
  await act(() => render(null, root));
  root.remove();
  vi.unstubAllGlobals();
});

describe('Grades tab', () => {
  it('empty state when nothing is recorded', async () => {
    installChrome({});
    await mount();
    expect(text()).toContain('No grades yet');
    expect(button('Export grades (.csv)').disabled).toBe(true);
  });

  it('every course card has an arrow showing that it opens', async () => {
    installChrome({ ...base, courseConfigs: { [MOCK_COURSE]: MOCK_COURSE_CONFIG, 'cs-135': { ...MOCK_COURSE_CONFIG, course: 'cs-135' } } });
    await mount();
    const heads = [...root.querySelectorAll('.gt-card-head')];
    expect(heads).toHaveLength(2);
    for (const head of heads) expect(head.querySelector('.gt-card-arrow svg[aria-hidden="true"]')).not.toBeNull();
  });

  it('course card with the running average and the missing-category note', async () => {
    installChrome({ ...base, courseConfigs: { [MOCK_COURSE]: MOCK_COURSE_CONFIG } });
    await mount();
    expect(text()).toContain(MOCK_COURSE_NAME);
    expect(text()).toContain('86.0%');
    expect(text()).toContain('Based on 60% of your grade. No grades yet in Final.');
    // Single course opens by default: categories, items, drop marker, calculator.
    expect(text()).toContain('Dropped (lowest)');
    expect(text()).toContain('You need 71.0% on Final.');
  });

  it('without a scheme: total points and a prompt to add weights', async () => {
    installChrome(base);
    await mount();
    expect(text()).toContain('Total points so far');
    expect(text()).toContain(`${((86 / 110) * 100).toFixed(1)}%`);
    expect(button('Add weights')).toBeTruthy();
  });

  it('shows overridden marks clearly', async () => {
    installChrome({ ...base, courseConfigs: { [MOCK_COURSE]: MOCK_COURSE_CONFIG_WITH_OVERRIDE } });
    await mount();
    expect(text()).toContain('Includes 1 mark you edited.');
    expect(text()).toContain('Edited by you');
    const edited = root.querySelector('.gt-edited')!;
    expect(edited.querySelector('s')!.textContent).toBe('18/30');
    expect(edited.textContent).toContain('29/30');
  });

  it('final calculator says when the target is unreachable', async () => {
    installChrome({ ...base, courseConfigs: { [MOCK_COURSE]: MOCK_COURSE_CONFIG } });
    await mount();
    await type(root.querySelector('input[aria-label="Target final grade percent"]')!, '95');
    expect(text()).toContain('Not reachable');
    expect(text()).toContain('With 100% on Final you\'d finish at 91.6%');
  });

  it('weights editor saves a scheme and keeps other courses\' configs', async () => {
    const other = { course: 'cs-135', categories: [], assessmentCategory: {}, overrides: { z: { score: 1 } } };
    installChrome({ ...base, courseConfigs: { 'cs-135': other } });
    await mount();
    // Two cards now (cs-135 has a config), so open MATH 135.
    await click([...root.querySelectorAll('.gt-card-head')].find((b) => b.textContent?.includes('MATH'))!);
    await click(button('Add weights'));
    const inputs = root.querySelectorAll('.gt-weights input');
    await type(inputs[0]!, 'Assignments');
    await type(inputs[1]!, '40');
    await type(inputs[2]!, '1');
    await type(inputs[3]!, 'Midterm');
    await type(inputs[4]!, '60');
    await click(button('Save'));
    const saved = (store.courseConfigs as Record<string, typeof other>);
    expect(saved['cs-135']).toEqual(other);
    expect(saved[MOCK_COURSE]!.categories).toEqual([
      { name: 'Assignments', weightPercent: 40, dropLowest: 1 },
      { name: 'Midterm', weightPercent: 60, dropLowest: 0 },
    ]);
  });

  it('weights editor blocks bad input', async () => {
    installChrome(base);
    await mount();
    await click(button('Add weights'));
    const inputs = root.querySelectorAll('.gt-weights input');
    await type(inputs[1]!, '150');
    await click(button('Save'));
    expect(text()).toContain('Give every category a name.');
    expect(text()).toContain('Weights must be between 0 and 100.');
    expect(store.courseConfigs).toBeUndefined();
  });

  it('weights saved on the syllabus page replace the editor left open in the panel', async () => {
    installChrome(base);
    await mount();
    await click(button('Add weights')); // blank, then "Read them from the syllabus" opens a tab
    await act(async () => {
      await saveScheme(MOCK_COURSE, MOCK_COURSE_CONFIG.categories);
    });
    await flush();
    expect(root.querySelector('.gt-weights')).toBeNull();
    expect(root.querySelector('.gt-cats')!.textContent).toContain('Assignments 30%');
    expect(button('Edit weights')).toBeTruthy();
  });

  it('typing in the weights editor survives other changes to storage', async () => {
    installChrome(base);
    await mount();
    await click(button('Add weights'));
    await type(root.querySelector('.gt-weights input')!, 'Labs');
    await act(async () => {
      await chrome.storage.local.set({ grades: { [MOCK_W1.assessmentId]: MOCK_W1 } });
    });
    await flush();
    expect(root.querySelector<HTMLInputElement>('.gt-weights input')!.value).toBe('Labs');
  });

  it('sorts several assessments at once: a series chip, a category, Move', async () => {
    installChrome({ ...base, courseConfigs: { [MOCK_COURSE]: MOCK_COURSE_CONFIG } });
    await mount();
    await click(button('Sort several'));
    const chip = button(/^W…/);
    expect(chip.textContent).toContain('2'); // W1 and W2
    await click(chip);
    expect(root.querySelectorAll('.gt-sort-list input:checked')).toHaveLength(2);
    expect(button('Move').disabled).toBe(false);
    const target = root.querySelector<HTMLSelectElement>('select[aria-label^="Category to move"]')!;
    await act(() => {
      target.value = 'Midterm';
      target.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await click(button('Move'));
    await flush();
    const cfg = (store.courseConfigs as Record<string, typeof MOCK_COURSE_CONFIG>)[MOCK_COURSE]!;
    expect(cfg.assessmentCategory[MOCK_W1.assessmentId]).toBe('Midterm');
    expect(cfg.assessmentCategory[MOCK_W2.assessmentId]).toBe('Midterm');
    expect(text()).toContain('Moved 2 to Midterm.');
    expect(root.querySelectorAll('.gt-sort-list input:checked')).toHaveLength(0);

    // Shift-click ticks a range; Auto hands them back to automatic sorting.
    const boxes = () => [...root.querySelectorAll<HTMLInputElement>('.gt-sort-list input')];
    await click(boxes()[0]!);
    await act(() => {
      boxes()[2]!.dispatchEvent(new MouseEvent('click', { bubbles: true, shiftKey: true }));
    });
    expect(boxes().filter((b) => b.checked)).toHaveLength(3);
    await act(() => {
      target.value = [...target.options].find((o) => o.text.startsWith('Auto'))!.value;
      target.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await click(button('Move'));
    await flush();
    const after = (store.courseConfigs as Record<string, typeof MOCK_COURSE_CONFIG>)[MOCK_COURSE]!;
    expect(after.assessmentCategory[MOCK_W1.assessmentId]).toBeUndefined();
    await click(button('Done'));
    expect(root.querySelector('.gt-sort')).toBeNull();
  });

  it('assigning a category and editing a mark write the config', async () => {
    installChrome({ ...base, courseConfigs: { [MOCK_COURSE]: MOCK_COURSE_CONFIG } });
    await mount();
    const select = () => root.querySelector<HTMLSelectElement>(`select[aria-label="Category for W2"]`)!;
    const pick = async (label: string) => {
      const s = select();
      await act(() => {
        s.value = [...s.options].find((o) => o.text === label)!.value;
        s.dispatchEvent(new Event('change', { bubbles: true }));
      });
      await flush();
    };
    const cfg = () => (store.courseConfigs as Record<string, typeof MOCK_COURSE_CONFIG>)[MOCK_COURSE]!;
    await pick('Not counted');
    expect(cfg().assessmentCategory[MOCK_W2.assessmentId]).toBe('');
    expect(select().selectedOptions[0]!.text).toBe('Not counted');
    // Back to automatic: the choice is removed and the title puts W2 in Assignments again.
    await pick('Auto: Assignments');
    expect(cfg().assessmentCategory[MOCK_W2.assessmentId]).toBeUndefined();
    expect(select().selectedOptions[0]!.text).toBe('Auto: Assignments');

    await click(root.querySelector('button[aria-label="Edit mark for W2"]')!);
    await type(root.querySelector('input[aria-label="Score"]')!, '25');
    await click(button('Save'));
    expect(cfg().overrides[MOCK_W2.assessmentId]).toEqual({ score: 25 });
    expect(text()).toContain('Edited by you');

    await click(root.querySelector('button[aria-label="Edit mark for W2"]')!);
    await click(button("Use Crowdmark's mark"));
    expect(cfg().overrides[MOCK_W2.assessmentId]).toBeUndefined();
  });

  it('set up and delete a course without grades', async () => {
    installChrome(base);
    await mount();
    const select = root.querySelector<HTMLSelectElement>('select[aria-label="Course to set up"]')!;
    await act(() => {
      select.value = 'cs-135';
      select.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await click(button('Add'));
    expect((store.courseConfigs as Record<string, unknown>)['cs-135']).toBeTruthy();
    await click([...root.querySelectorAll('.gt-card-head')].find((b) => b.textContent?.includes('CS 135'))!);
    await click(button('Delete course'));
    await click(button('Delete'));
    expect((store.courseConfigs as Record<string, unknown>)['cs-135']).toBeUndefined();
    expect(root.querySelectorAll('.gt-card')).toHaveLength(1);
  });

  it('delete a course with grades: removes its setup and its recorded grades only', async () => {
    const other = { ...MOCK_W2, assessmentId: 'cs-q1', course: 'cs-135', title: 'Quiz 1' };
    installChrome({ ...base, grades: { ...MOCK_GRADES, [other.assessmentId]: other }, courseConfigs: { [MOCK_COURSE]: MOCK_COURSE_CONFIG } });
    await mount();
    await click([...root.querySelectorAll('.gt-card-head')].find((b) => b.textContent?.includes(MOCK_COURSE_NAME))!);
    await click(button('Delete course'));
    expect(text()).toMatch(/recorded grades? with their grader comments/);
    await click(button('Delete'));
    const grades = store.grades as Record<string, { course: string }>;
    expect(Object.values(grades).every((g) => g.course !== MOCK_COURSE)).toBe(true);
    expect(grades['cs-q1']).toBeTruthy();
    expect((store.courseConfigs as Record<string, unknown>)[MOCK_COURSE]).toBeUndefined();
    const cards = [...root.querySelectorAll('.gt-card-head')].map((c) => c.textContent ?? '');
    expect(cards.some((c) => c.includes(MOCK_COURSE_NAME))).toBe(false); // still offered under "set up"
  });

  it('delete a course that has grades but no weights set up', async () => {
    const other = { ...MOCK_W2, assessmentId: 'cs-q1', course: 'cs-135', title: 'Quiz 1' };
    installChrome({ ...base, grades: { ...MOCK_GRADES, [other.assessmentId]: other }, courseConfigs: {} });
    await mount();
    await click([...root.querySelectorAll('.gt-card-head')].find((b) => b.textContent?.includes(MOCK_COURSE_NAME))!);
    await click(button('Delete course'));
    await click(button('Delete'));
    const grades = store.grades as Record<string, { course: string }>;
    expect(Object.values(grades).every((g) => g.course !== MOCK_COURSE)).toBe(true);
    expect(grades['cs-q1']).toBeTruthy();
    const cards = [...root.querySelectorAll('.gt-card-head')].map((c) => c.textContent ?? '');
    expect(cards.some((c) => c.includes(MOCK_COURSE_NAME))).toBe(false);
  });

  it('.ics button counts upcoming unsubmitted deadlines', async () => {
    const future = new Date(Date.now() + 3 * 86400_000).toISOString();
    installChrome({
      ...base,
      assessments: {
        a: { id: 'a', slug: 'w9', courseSlug: MOCK_COURSE, title: 'W9', kind: 'ExamMaster::AtHome', due: future, submittedAt: null, gradedAt: null, url: 'https://app.crowdmark.com/student/assessments/w9', firstSeenAt: future, lastSeenAt: future },
      },
    });
    await mount();
    expect(button(/Deadlines to calendar/).textContent).toContain('.ics, 1');
    expect(button(/Deadlines to calendar/).disabled).toBe(false);
  });
});

describe('adding an assessment', () => {
  const cfg = (course = MOCK_COURSE) => (store.courseConfigs as Record<string, CourseConfig>)[course]!;
  const field = (label: string) => root.querySelector<HTMLInputElement>(`.gt-added-form [aria-label="${label}"]`)!;
  async function choose(value: string) {
    const s = root.querySelector<HTMLSelectElement>('.gt-added-form select')!;
    await act(() => {
      s.value = value;
      s.dispatchEvent(new Event('change', { bubbles: true }));
    });
  }
  const withAdded = (a: Partial<AddedAssessment> = {}): StorageSchema => ({
    ...base,
    courseConfigs: {
      [MOCK_COURSE]: {
        ...MOCK_COURSE_CONFIG,
        assessmentCategory: { ...MOCK_COURSE_CONFIG.assessmentCategory, 'added:1': 'Final' },
        added: [{ id: 'added:1', title: 'Paper final', score: 45, outOf: 50, addedAt: '2026-12-01T00:00:00.000Z', ...a }],
      },
    },
  });
  const row = (title: string) => [...root.querySelectorAll('.gt-item')].find((li) => li.textContent?.includes(title))!;

  it('saves the name, the mark and the category the student chose, and counts it', async () => {
    installChrome({ ...base, courseConfigs: { [MOCK_COURSE]: MOCK_COURSE_CONFIG } });
    await mount();
    await click(button('Add assignment'));
    await type(field('Name'), 'Paper final');
    await type(field('Score'), '90');
    expect(field('Out of').value).toBe('100');
    await choose('Final');
    await click(button('Add'));
    expect(cfg().added).toMatchObject([{ title: 'Paper final', score: 90, outOf: 100 }]);
    expect(cfg().assessmentCategory[cfg().added![0]!.id]).toBe('Final');
    expect(root.querySelector('.gt-added-form')).toBeNull();
    expect(row('Paper final').textContent).toContain('Added by you');
    expect(row('Paper final').querySelector('a')).toBeNull();
    expect(root.querySelector('.gt-card-avg')!.textContent).toBe('87.6%');
    expect(store.grades).toEqual(MOCK_GRADES);
  });

  it("won't save until a category is chosen, and says so", async () => {
    installChrome({ ...base, courseConfigs: { [MOCK_COURSE]: MOCK_COURSE_CONFIG } });
    await mount();
    await click(button('Add assignment'));
    await click(button('Add'));
    expect(root.querySelector('.gt-added-form [role="alert"]')!.textContent).toBe(
      'Give it a name.Enter a mark of 0 or more.Choose a category.',
    );
    await type(field('Name'), 'Quiz');
    await type(field('Score'), '8');
    await click(button('Add'));
    expect(root.querySelector('.gt-added-form [role="alert"]')!.textContent).toBe('Choose a category.');
    expect(cfg().added).toBeUndefined();
  });

  it('has no category to choose in a course without weights, even with no grades yet', async () => {
    installChrome({ courses: base.courses!, courseConfigs: { 'cs-135': { course: 'cs-135', categories: [], assessmentCategory: {}, overrides: {} } } });
    await mount();
    expect(button('Export grades (.csv)').disabled).toBe(true);
    await click(button('Add assignment'));
    expect(root.querySelector('.gt-added-form select')).toBeNull();
    await type(field('Name'), 'Lab');
    await type(field('Score'), '41');
    await type(field('Out of'), '50');
    await click(button('Add'));
    expect(root.querySelector('.gt-card-avg')!.textContent).toBe('82.0%');
    expect(button('Export grades (.csv)').disabled).toBe(false);
  });

  it('edits the name and mark, and leaves it out', async () => {
    installChrome(withAdded());
    await mount();
    await click(root.querySelector('button[aria-label="Edit mark for Paper final"]')!);
    expect(text()).not.toContain("Use Crowdmark's mark");
    await type(field('Name'), 'Final exam');
    await type(field('Score'), '40');
    await act(() => root.querySelector<HTMLInputElement>('.gt-added-form input[type="checkbox"]')!.click());
    await click(button('Save'));
    expect(cfg().added).toMatchObject([{ id: 'added:1', title: 'Final exam', score: 40, outOf: 50 }]);
    expect(cfg().overrides['added:1']).toEqual({ excluded: true });
    expect(row('Final exam').textContent).toContain('Left out');
  });

  it('removes it', async () => {
    installChrome(withAdded());
    await mount();
    await click(root.querySelector('button[aria-label="Edit mark for Paper final"]')!);
    await click(button('Remove'));
    expect(cfg().added).toEqual([]);
    expect(cfg().assessmentCategory['added:1']).toBeUndefined();
    expect(text()).not.toContain('Paper final');
  });

  it('offers to remove it once Crowdmark returns one with the same name', async () => {
    installChrome(withAdded({ title: 'Midterm' }));
    await mount();
    expect(text()).toContain('Crowdmark has a mark with this name too');
    await click(button('Remove mine'));
    expect(cfg().added).toEqual([]);
    expect(text()).not.toContain('Crowdmark has a mark with this name too');
    expect(row('Midterm').querySelector('a')).not.toBeNull();
  });

  it('says that deleting the course deletes what was added', async () => {
    installChrome(withAdded());
    await mount();
    await click(button('Delete course'));
    expect(root.querySelector('.gt-confirm')!.textContent).toContain('the 1 assignment you added');
  });
});
