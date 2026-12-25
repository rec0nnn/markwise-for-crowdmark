// Reading weights from a Waterloo course outline link (src/syllabus/outline.ts). The outline page
// below is HAND-WRITTEN (no real outline is saved in fixtures/): a typical "Assessments" table.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import {
  OutlineFetchError,
  courseCodes,
  fetchOutlineText,
  htmlToText,
  matchCourse,
  parseOutlineUrl,
} from '../src/syllabus/outline';
import { parseSyllabus, type SyllabusResult } from '../src/shared/grades/syllabus';
import realOutline from '../fixtures/outline/outline-math-137-reduced.html?raw';
import { parseOutlineHtml } from '../src/syllabus/outline';
import { SyllabusPage } from '../src/syllabus/SyllabusPage';

const OUTLINE_HTML = `<!doctype html><html><head><title>MATH 135 outline</title><script>var x = "Quizzes 99%";</script></head>
<body><nav>Home</nav>
<h1>MATH 135: Algebra for Honours Mathematics</h1>
<h2>Assessments &amp; Activities</h2>
<table>
  <thead><tr><th>Assessment</th><th>Weight</th></tr></thead>
  <tbody>
    <tr><td>Assignments (best 8 of 10)</td><td>20%</td></tr>
    <tr><td>Quizzes</td><td>10%</td></tr>
    <tr><td>Midterm</td><td>25%</td></tr>
    <tr><td>Final Exam</td><td>45%</td></tr>
  </tbody>
</table>
<p>Late assignments lose 10% per day.</p>
</body></html>`;

const WEIGHTS = [
  { name: 'Assignments', weightPercent: 20, dropLowest: 2 },
  { name: 'Quizzes', weightPercent: 10, dropLowest: 0 },
  { name: 'Midterm', weightPercent: 25, dropLowest: 0 },
  { name: 'Final Exam', weightPercent: 45, dropLowest: 0 },
];

describe('outline link and text', () => {
  it('accepts only https://outline.uwaterloo.ca links', () => {
    expect(parseOutlineUrl(' https://outline.uwaterloo.ca/viewer/view/abc ')?.pathname).toBe('/viewer/view/abc');
    expect(parseOutlineUrl('http://outline.uwaterloo.ca/x')).toBeNull();
    expect(parseOutlineUrl('https://outline.uwaterloo.ca.evil.com/x')).toBeNull();
    expect(parseOutlineUrl('https://user@outline.uwaterloo.ca/x')).toBeNull();
    expect(parseOutlineUrl('not a link')).toBeNull();
  });

  it('turns table rows into lines, without scripts', () => {
    const text = htmlToText(OUTLINE_HTML);
    expect(text.split('\n')).toContain('Midterm 25%');
    expect(text).not.toContain('99%');
    expect(parseSyllabus(text).best?.categories).toEqual(WEIGHTS);
  });

  it('finds the course code and the matching Crowdmark course', () => {
    const codes = courseCodes(htmlToText(OUTLINE_HTML));
    expect(codes[0]).toBe('MATH 135');
    const courses = [
      { slug: 'math-135-fall-2026', name: 'MATH 135 - Fall 2026' },
      { slug: 'cs-135-fall-2026', name: 'CS 135 - Fall 2026' },
    ];
    expect(matchCourse(codes, courses)).toBe('math-135-fall-2026');
    expect(matchCourse(['PHYS 121'], courses)).toBeNull();
  });
});

describe('real outline structure (MATH 137, reduced)', () => {
  it('reads the Weight (%) table (bare numbers) and the drop rule from the component section', () => {
    const r = parseOutlineHtml(realOutline);
    expect(r.best?.categories).toEqual([
      { name: 'Quizzes', weightPercent: 20, dropLowest: 1 },
      { name: 'Midterm Exam', weightPercent: 30, dropLowest: 0 },
      { name: 'Final Exam', weightPercent: 50, dropLowest: 0 },
    ]);
    expect(r.warnings).toEqual([]);
  });

  it('the text rules alone agree with the table reader', () => {
    const numbers = (r: SyllabusResult) => r.best?.categories.map((c) => [c.weightPercent, c.dropLowest]);
    expect(numbers(parseSyllabus(htmlToText(realOutline)))).toEqual(numbers(parseOutlineHtml(realOutline)));
  });

  it('a drop rule elsewhere counts for the one row whose words it names (real wording, Winter 2026 MATH 135)', () => {
    const html = `<table><thead><tr><th>Component / Activity</th><th>Date or Due Date</th><th>Weight (%)</th></tr></thead><tbody>
      <tr><td>Weekly Assessments</td><td>Assignments on Fridays; Quizzes in person</td><td>35%</td></tr>
      <tr><td>Midterm</td><td>Monday February 9</td><td>25%</td></tr>
      <tr><td>Final Exam</td><td>TBD during final exam period</td><td>40%</td></tr></tbody></table>
      <h3>Late / Missed Content</h3><h4>Missed Work</h4>
      <p>All quizzes and assignments will count towards your final grade except for your lowest score, which will be dropped.</p>`;
    expect(parseOutlineHtml(html).best?.categories.map((c) => c.dropLowest)).toEqual([1, 0, 0]);
  });

  it('a rule in the table cell itself ("Written Assignments (Best 9 of 10)")', () => {
    const html = `<table><thead><tr><th>Component / Activity</th><th>Weight (%)</th></tr></thead><tbody>
      <tr><td>Written Assignments (Best 9 of 10)</td><td>10%</td></tr><tr><td>Final Examination</td><td>90%</td></tr></tbody></table>`;
    expect(parseOutlineHtml(html).best?.categories[0]).toEqual({ name: 'Written Assignments', weightPercent: 10, dropLowest: 1 });
  });

  it('pages without a weights table fall back to the text rules', () => {
    expect(parseOutlineHtml('<p>Assignments 40%</p><p>Final 60%</p>').best?.categories.map((c) => c.weightPercent)).toEqual([40, 60]);
  });

  it('finds the course code', () => {
    expect(courseCodes(htmlToText(realOutline))[0]).toBe('MATH 137');
  });
});

describe('fetchOutlineText', () => {
  const ok = (html: string, url = 'https://outline.uwaterloo.ca/viewer/view/abc') =>
    vi.fn(async () => ({ ok: true, status: 200, url, text: async () => html }) as unknown as Response);
  let granted = true;
  beforeEach(() => {
    granted = true;
    vi.stubGlobal('chrome', { permissions: { contains: async () => granted, request: async () => granted } });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('fetches the page with the student\'s sign-in and returns its text', async () => {
    const f = ok(OUTLINE_HTML);
    const text = await fetchOutlineText('https://outline.uwaterloo.ca/viewer/view/abc', f as unknown as typeof fetch);
    expect(f).toHaveBeenCalledWith('https://outline.uwaterloo.ca/viewer/view/abc', expect.objectContaining({ credentials: 'include' }));
    expect(text).toContain('Final Exam 45%');
  });

  it('signed out: redirected to the sign-in page', async () => {
    const f = ok('<html><body>Sign in with Duo</body></html>', 'https://outline.uwaterloo.ca/oidc/login/?next=/viewer/');
    await expect(fetchOutlineText('https://outline.uwaterloo.ca/viewer/view/abc', f as unknown as typeof fetch)).rejects.toMatchObject({
      reason: 'signed-out',
    });
    const blocked = vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    });
    await expect(fetchOutlineText('https://outline.uwaterloo.ca/x', blocked as unknown as typeof fetch)).rejects.toMatchObject({
      reason: 'signed-out',
    });
  });

  it('no permission, bad link: nothing is fetched', async () => {
    const f = ok(OUTLINE_HTML);
    granted = false;
    await expect(fetchOutlineText('https://outline.uwaterloo.ca/x', f as unknown as typeof fetch)).rejects.toBeInstanceOf(OutlineFetchError);
    await expect(fetchOutlineText('https://example.com/x', f as unknown as typeof fetch)).rejects.toMatchObject({ reason: 'bad-link' });
    expect(f).not.toHaveBeenCalled();
  });
});

describe('syllabus page: outline link', () => {
  let store: Record<string, unknown>;
  let root: HTMLElement;
  const request = vi.fn(async () => true);
  const flush = () => act(async () => void (await new Promise((r) => setTimeout(r, 0))));

  beforeEach(() => {
    store = {
      courses: {
        'cs-135-fall-2026': { slug: 'cs-135-fall-2026', name: 'CS 135 - Fall 2026' },
        'math-135-fall-2026': { slug: 'math-135-fall-2026', name: 'MATH 135 - Fall 2026' },
      },
    };
    request.mockClear();
    vi.stubGlobal('chrome', {
      storage: {
        local: {
          get: async (key: string) => (key in store ? { [key]: structuredClone(store[key]) } : {}),
          set: async (items: Record<string, unknown>) => void Object.assign(store, structuredClone(items)),
        },
        onChanged: { addListener: () => {}, removeListener: () => {} },
      },
      permissions: { request, contains: async () => true },
    });
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: true, status: 200, url: 'https://outline.uwaterloo.ca/viewer/view/abc', text: async () => OUTLINE_HTML })),
    );
    history.replaceState(null, '', '/');
    root = document.createElement('div');
    document.body.append(root);
  });
  afterEach(() => {
    render(null, root);
    root.remove();
    vi.unstubAllGlobals();
  });

  it('asks for the permission on click, reads the weights and picks the matching course', async () => {
    await act(() => render(h(SyllabusPage, {}), root));
    await flush();
    const input = root.querySelector<HTMLInputElement>('input[aria-label="Course outline link"]')!;
    await act(() => {
      input.value = 'https://outline.uwaterloo.ca/viewer/view/abc';
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    const btn = [...root.querySelectorAll('button')].find((b) => b.textContent === 'Read outline')!;
    await act(() => btn.click());
    await flush();
    await flush();
    expect(request).toHaveBeenCalledWith({ origins: ['https://outline.uwaterloo.ca/*'] });
    expect(root.querySelector<HTMLSelectElement>('select[aria-label="Course"]')!.value).toBe('math-135-fall-2026');
    const names = [...root.querySelectorAll<HTMLInputElement>('.gt-weights input[type=text]')].map((i) => i.value);
    expect(names).toEqual(['Assignments', 'Quizzes', 'Midterm', 'Final Exam']);
    expect(store.courseConfigs).toBeUndefined(); // saved only on Save
  });
});
