// @vitest-environment-options { "url": "https://app.crowdmark.com/student/assessments/w3-13afe" }
// "Ask AI" (src/content/ask-ai/): prompt, chatbot address, question text from an assignment PDF's
// text, and the on-page flow on the real at-home graded page (fixtures/assignment-graded.html).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import atHomeHtml from '../fixtures/assignment-graded.html?raw';
import proctoredHtml from '../fixtures/assessment-graded-proctored.html?raw';
import { getGradedPageImages, getMultipleChoiceResults, parseGradedAssessment } from '../src/content/crowdmark/graded';
import {
  MAX_QUESTION_CHARS,
  buildPrompt,
  chatbotUrl,
  isOpenChatbotMessage,
  orderQuestions,
} from '../src/content/ask-ai/prompt';
import { parseLabel, splitQuestions } from '../src/content/ask-ai/questions';
import {
  askAiDeps,
  bubbleSheetQuestions,
  guessMcPage,
  mcCandidatePages,
  mcOptionText,
  pagesFor,
  questionOptionText,
  startAskAi,
  filledStatus,
  preferStored,
} from '../src/content/ask-ai/index';
import { ASK_AI_HOST_ID } from '../src/content/ask-ai/ui';
import type { AiProvider, QuestionResult } from '../src/shared/types';
import type { PageContext } from '../src/content/features/registry';

const q = (over: Partial<QuestionResult> = {}): QuestionResult => ({
  label: 'Q3',
  score: 4.5,
  outOf: 5,
  comments: ['Missing the base case.'],
  pageRefs: [4],
  ...over,
});

describe('buildPrompt', () => {
  const base = { assessment: { title: 'W3' }, courseName: 'MATH 135', question: q(), questionOnPages: false };

  it('has the question, score, comments, and asks for the mistake and a full solution', () => {
    const p = buildPrompt({ ...base, questionText: 'Prove that 3 | n^3 - n.' });
    expect(p).toContain('MATH 135');
    expect(p).toContain('Question: Q3. I got 4.5 out of 5.');
    expect(p).toContain('"""\nProve that 3 | n^3 - n.\n"""');
    expect(p).toContain('- Missing the base case.');
    expect(p).not.toMatch(/handwritten solution|attached image|ask me for/i);
    expect(p).toMatch(/what I got wrong/);
    expect(p).toMatch(/complete, correct solution/);
  });

  it('says where the question is when there is no text', () => {
    expect(buildPrompt({ ...base, questionOnPages: true })).toContain('printed on my scanned page');
    expect(buildPrompt(base)).toContain("I don't have the question text");
  });

  it('handles no comments, no mark and unknown maximum', () => {
    expect(buildPrompt({ ...base, question: q({ comments: [] }) })).toContain('no written comments');
    expect(buildPrompt({ ...base, question: q({ score: null }) })).toContain('no mark');
    expect(buildPrompt({ ...base, question: q({ outOf: 0, score: 3 }) })).toContain('I got 3 points');
  });

  it('multiple choice: the student\'s answer, the right one, and which number to look for', () => {
    const p = buildPrompt({ ...base, questionOnPages: true, multipleChoice: { number: 4, response: ['E'], answer: ['C'] } });
    expect(p).toContain('Question: multiple-choice question 4. I answered E; the correct answer is C.');
    expect(p).toContain('mine is number 4');
    expect(p).toMatch(/why E is wrong and why C is right/);
    expect(p).not.toContain('Grader');
  });

  it('keeps the address short', () => {
    const p = buildPrompt({ ...base, questionText: 'x'.repeat(10_000), question: q({ comments: ['y'.repeat(5000)] }) });
    expect(p.length).toBeLessThan(MAX_QUESTION_CHARS + 2500);
    expect(chatbotUrl('claude', p).length).toBeLessThan(16_000);
  });
});

describe('chatbot address and message', () => {
  it('only claude.ai or chatgpt.com, with the prompt encoded', () => {
    expect(chatbotUrl('claude', 'a b&c')).toBe('https://claude.ai/new?q=a%20b%26c');
    expect(chatbotUrl('chatgpt', 'a b&c')).toBe('https://chatgpt.com/?q=a%20b%26c');
  });

  it('message check rejects other providers and empty or huge prompts', () => {
    expect(isOpenChatbotMessage({ type: 'markwise:open-chatbot', provider: 'claude', prompt: 'hi' })).toBe(true);
    expect(isOpenChatbotMessage({ type: 'markwise:open-chatbot', provider: 'evil', prompt: 'hi' })).toBe(false);
    expect(isOpenChatbotMessage({ type: 'markwise:open-chatbot', provider: 'claude', prompt: '' })).toBe(false);
    expect(isOpenChatbotMessage({ type: 'markwise:open-chatbot', provider: 'claude', prompt: 'x'.repeat(10_001) })).toBe(false);
  });

  it('a bare chat address when Markwise types the prompt itself', () => {
    expect(chatbotUrl('claude', '')).toBe('https://claude.ai/new');
    expect(chatbotUrl('chatgpt', '')).toBe('https://chatgpt.com/');
  });

  it('pictures in the message: at most 4 PNG data URLs', () => {
    const m = (images: unknown) => isOpenChatbotMessage({ type: 'markwise:open-chatbot', provider: 'claude', prompt: 'hi', images });
    const png = 'data:image/png;base64,AAAA';
    expect(m([png, png])).toBe(true);
    expect(m([png, png, png, png, png])).toBe(false);
    expect(m(['https://evil.example/x.png'])).toBe(false);
    expect(m(['data:text/html;base64,AAAA'])).toBe(false);
    expect(m('nope')).toBe(false);
  });

  it('status after Markwise filled in the chat', () => {
    const r = { ok: true, filled: true, text: true, attached: 2, sent: true };
    expect(filledStatus(r, 'Claude', 2)).toBe('Sent to Claude: your question and 2 pages. The answer is in the Claude tab.');
    expect(filledStatus({ ...r, sent: false }, 'Claude', 1)).toBe('Your question and 1 page are in the Claude message box. Press Enter there to send.');
    expect(filledStatus({ ...r, attached: 0 }, 'Claude', 2)).toBeNull();
    expect(filledStatus({ ...r, filled: false }, 'Claude', 2)).toBeNull();
    expect(filledStatus(undefined, 'Claude', 2)).toBeNull();
  });
});

describe('questions from the assignment PDF text', () => {
  const text = `MATH 135 Assignment 3
Due Friday at 3:00 pm. Submit 5 questions.
1. Let a, b be integers.
(a) Prove that a | b implies a | 2b.
(b) Disprove the converse.
2. Prove by induction that 2^n > n for all n.
Q3 Find gcd(84, 36).
4) Let S = {1,2,3}.
a) List the subsets.
b) Count them.
5. Last one.`;

  it('parses labels', () => {
    expect(parseLabel('Q1(a)')).toEqual({ num: 1, sub: 'a' });
    expect(parseLabel('Q4b')).toEqual({ num: 4, sub: 'b' });
    expect(parseLabel('Question 3')).toEqual({ num: 3, sub: null });
    expect(parseLabel('Bonus')).toBeNull();
  });

  it('finds questions and parts, with the shared stem', () => {
    const found = splitQuestions(text, ['Q1(a)', 'Q1(b)', 'Q2', 'Q3', 'Q4(b)', 'Q5', 'Q6']);
    expect(found).toEqual({
      'Q1(a)': '1. Let a, b be integers.\n(a) Prove that a | b implies a | 2b.',
      'Q1(b)': '1. Let a, b be integers.\n(b) Disprove the converse.',
      Q2: '2. Prove by induction that 2^n > n for all n.',
      Q3: 'Q3 Find gcd(84, 36).',
      'Q4(b)': '4) Let S = {1,2,3}.\nb) Count them.',
      Q5: '5. Last one.',
    });
  });

  it('ignores numbers out of order', () => {
    expect(splitQuestions('3. stray\n1. first\n2. second', ['Q1', 'Q2'])).toEqual({ Q1: '1. first', Q2: '2. second' });
  });
});

describe('question list', () => {
  it('lost marks first; pages from pageRefs, else all (if few)', () => {
    const full = q({ label: 'Q1', score: 5 });
    const lost = q({ label: 'Q2', score: 2 });
    expect(orderQuestions([full, lost]).map((x) => x.label)).toEqual(['Q2', 'Q1']);
    expect(questionOptionText(lost)).toBe('Q2 · 2/5');
    expect(pagesFor(q({ pageRefs: [2, 3, 99] }), 5)).toEqual([2, 3]);
    expect(pagesFor(q({ pageRefs: [] }), 3)).toEqual([1, 2, 3]);
    expect(pagesFor(q({ pageRefs: [] }), 20)).toEqual([]);
  });
});

describe('multiple choice on a scanned test (CS 135 Midterm)', () => {
  const doc = new DOMParser().parseFromString(proctoredHtml, 'text/html');
  const mc = getMultipleChoiceResults(doc);
  const images = getGradedPageImages(doc);
  const a = parseGradedAssessment(doc, 'https://app.crowdmark.com/student/assessments/fall-2026-cs-135-midterm')!;

  it('reads every MC row: number, bubbled answer, answer key, points', () => {
    expect(mc).toHaveLength(17);
    expect(mc.filter((r) => !r.correct).map((r) => r.number)).toEqual([1, 2, 4, 7, 8, 9, 10, 16, 17]);
    expect(mc[3]).toEqual({ number: 4, points: 0, response: ['E'], answer: ['C'], correct: false });
    expect(mcOptionText(mc[3]!)).toBe('MC 4 · you chose E, answer C');
  });

  it('the bubble sheet is not a question page; MC questions are looked for on the unassigned booklet pages', () => {
    expect(images.filter((i) => i.multipleChoice)).toHaveLength(1);
    const sheets = bubbleSheetQuestions(a.questions, images);
    expect([...sheets]).toEqual(['MC p1']);
    const c = mcCandidatePages(a.questions, images, sheets);
    expect(c.all).not.toContain(17); // the bubble sheet
    expect(c.all).toContain(7); // Q2's page can be picked, but isn't guessed
    expect(c.likely).toEqual([2, 3, 4, 5, 6]); // after the cover, before Q2
    expect(guessMcPage(1, 17, c.likely)).toBe(2);
    expect(guessMcPage(17, 17, c.likely)).toBe(6);
  });

  it('a question with no pages is never taken for the bubble sheet, whatever its label', () => {
    const imgs = [
      { questionLabel: 'LA6', url: 'a', width: 0, height: 0 },
      { questionLabel: 'LA6', url: 'b', width: 0, height: 0, multipleChoice: true },
    ];
    const qs = [
      { label: 'LA6', score: 3, outOf: 3, comments: [], pageRefs: [1] },
      { label: 'MC p1', score: 15, outOf: 21, comments: [], pageRefs: [] },
      { label: 'Part A', score: 15, outOf: 21, comments: [], pageRefs: [2] },
    ];
    expect([...bubbleSheetQuestions(qs, imgs)]).toEqual(['Part A']);
  });

  it('fills in saved result data question by question; the page decides which picture is which', () => {
    const imgs = [
      { questionLabel: 'SA1', url: 'a', width: 0, height: 0 },
      { questionLabel: 'MC p1', url: 'b', width: 0, height: 0, multipleChoice: true },
    ];
    const fromPage = [
      { label: 'SA1', score: 0, outOf: 0, comments: [], pageRefs: [1] },
      { label: 'MC p1', score: 15, outOf: 0, comments: [], pageRefs: [2] },
    ];
    const page = { assessment: { ...a, questions: fromPage }, images: imgs } as unknown as Parameters<typeof preferStored>[0];
    const saved = {
      ...a,
      questions: [
        // Saved with no page for the sheet, and a stale position for SA1: the page wins.
        { label: 'MC p1', score: 15, outOf: 21, comments: [], pageRefs: [] },
        { label: 'SA1', score: 0, outOf: 2, comments: ['Wrong sign.'], pageRefs: [5] },
        { label: 'SA2', score: 1, outOf: 2, comments: [], pageRefs: [1, 9] },
      ],
    };
    const merged = preferStored(page, saved).assessment.questions;
    expect(merged).toEqual([
      { label: 'SA1', score: 0, outOf: 2, comments: ['Wrong sign.'], pageRefs: [1] },
      { label: 'MC p1', score: 15, outOf: 21, comments: [], pageRefs: [2] },
      { label: 'SA2', score: 1, outOf: 2, comments: [], pageRefs: [1] },
    ]);
    expect([...bubbleSheetQuestions(merged, imgs)]).toEqual(['MC p1']);
    expect(preferStored(page, undefined)).toBe(page);
    expect(preferStored(page, { ...saved, assessmentId: 'other' })).toBe(page);
    // Nothing to add: the same object back.
    const full = { ...page, assessment: { ...page.assessment, questions: merged } } as typeof page;
    expect(preferStored(full, saved)).toBe(full);
  });

  it('offers every page when multiple choice shares pages with written questions (real MATH 137 Midterm layout)', () => {
    // 11 pages: SA1-3 on 1, LA1-LA7 on 2-6, pages 7-10 carry LA7's label, bubble sheet on 11.
    const labels = ['SA1', 'LA1', 'LA3a', 'LA4a', 'LA5', 'LA6', 'LA6', 'LA6', 'LA6', 'LA6', 'MC p1'];
    const imgs = labels.map((questionLabel, i) => ({ questionLabel, url: `https://x/${i}`, width: 0, height: 0, ...(i === 10 ? { multipleChoice: true } : {}) }));
    const qs = [
      ...['SA1', 'LA1', 'LA3a', 'LA4a', 'LA5'].map((label, i) => ({ label, score: 1, outOf: 2, comments: [], pageRefs: [i + 1] })),
      { label: 'LA6', score: 1, outOf: 2, comments: [], pageRefs: [6, 7, 8, 9, 10] },
      { label: 'MC p1', score: 10, outOf: 15, comments: [], pageRefs: [11] },
    ];
    const c = mcCandidatePages(qs, imgs, bubbleSheetQuestions(qs, imgs));
    expect(c.all).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(c.likely).toEqual(c.all);
    expect(guessMcPage(3, 13, c.likely)).toBeDefined();
  });
});

// ---- On the page ----------------------------------------------------------------------------

let store: Record<string, unknown>;
const page: PageContext = {
  kind: 'assessment',
  slug: 'w3-13afe',
  info: { slug: 'w3-13afe', type: 'ExamMaster::AtHome', timed: false, submitted: true },
};
const settle = async () => {
  for (let i = 0; i < 20; i++) await new Promise((r) => setTimeout(r, 0));
};
const shadow = () => document.getElementById(ASK_AI_HOST_ID)?.shadowRoot ?? null;
const btn = (text: RegExp) => [...shadow()!.querySelectorAll('button')].find((b) => text.test(b.textContent ?? ''))!;

beforeEach(() => {
  document.body.innerHTML = new DOMParser().parseFromString(atHomeHtml, 'text/html').body.innerHTML;
  store = { settings: { aiProvider: 'claude' as AiProvider } };
  vi.stubGlobal('chrome', {
    runtime: { getURL: (p: string) => `chrome-extension://id/${p}` },
    storage: {
      local: {
        get: async (key: string) => (key in store ? { [key]: structuredClone(store[key]) } : {}),
        set: async (items: Record<string, unknown>) => void Object.assign(store, structuredClone(items)),
        remove: async (key: string) => void delete store[key],
      },
      onChanged: { addListener: () => {}, removeListener: () => {} },
    },
  });
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.body.innerHTML = '';
});

function fakeDeps() {
  const pngs = [new Blob(['p1'], { type: 'image/png' }), new Blob(['p2'], { type: 'image/png' })];
  const calls = {
    images: [] as number[][],
    copied: [] as Blob[],
    opened: [] as { provider: AiProvider; prompt: string }[],
    pdf: 0,
  };
  vi.spyOn(askAiDeps, 'loadBundle').mockResolvedValue({
    questionImages: async (_imgs, _marks, refs) => {
      calls.images.push(refs);
      return refs.map((_, i) => pngs[i] ?? pngs[0]!);
    },
    assignmentText: async () => {
      calls.pdf++;
      return '1. One\n2. Two\n3. Prove the third thing.\n4. Four';
    },
  });
  vi.spyOn(askAiDeps, 'copyImage').mockImplementation(async (p) => void calls.copied.push(await p));
  vi.spyOn(askAiDeps, 'openChatbot').mockImplementation(async (provider, prompt) => void calls.opened.push({ provider, prompt }));
  return calls;
}

describe('Ask AI on a graded page', () => {
  it('shows a button; asking copies the page, opens the chatbot with the prompt, and saves the typed question', async () => {
    const calls = fakeDeps();
    const h = startAskAi(page);
    await settle();
    expect(shadow()).not.toBeNull();
    btn(/^Ask AI$/).click();
    const select = shadow()!.querySelector('select')!;
    expect(select.value).toBe('Q3'); // the one question with lost marks comes first
    shadow()!.querySelector('textarea')!.value = 'Prove the third thing.';
    btn(/^Ask Claude$/).click();
    await settle();
    expect(calls.images).toHaveLength(1);
    expect(calls.copied).toHaveLength(1);
    expect(calls.opened).toHaveLength(1);
    expect(calls.opened[0]!.provider).toBe('claude');
    expect(calls.opened[0]!.prompt).toContain('Question: Q3. I got 4.5 out of 5.');
    expect(calls.opened[0]!.prompt).toContain('Prove the third thing.');
    expect(shadow()!.textContent).toMatch(/Opened Claude/);
    expect(store.questionTexts).toEqual({ 'w3-13afe': { Q3: 'Prove the third thing.' } });
    h.stop();
    expect(shadow()).toBeNull();
  });

  it('with "Attach my pages" on: sends the pages with the prompt and says it was sent', async () => {
    store.settings = { aiProvider: 'claude', askAiAttach: true };
    const calls = fakeDeps();
    const sent: (string[] | undefined)[] = [];
    vi.spyOn(askAiDeps, 'openChatbot').mockImplementation(async (_p, _prompt, images) => {
      sent.push(images);
      return { ok: true, filled: true, text: true, attached: images?.length ?? 0, sent: true };
    });
    const h = startAskAi(page);
    await settle();
    btn(/^Ask AI$/).click();
    btn(/^Ask Claude$/).click();
    await settle();
    expect(sent).toHaveLength(1);
    expect(sent[0]).toHaveLength(calls.images[0]!.length);
    expect(sent[0]!.every((u) => u.startsWith('data:image/png;base64,'))).toBe(true);
    expect(shadow()!.textContent).toContain('Sent to Claude');
    h.stop();
  });

  it('with the switch off, no pictures go to the background (the paste steps stay)', async () => {
    fakeDeps();
    const sent: (string[] | undefined)[] = [];
    vi.spyOn(askAiDeps, 'openChatbot').mockImplementation(async (_p, _prompt, images) => void sent.push(images));
    const h = startAskAi(page);
    await settle();
    btn(/^Ask AI$/).click();
    btn(/^Ask Claude$/).click();
    await settle();
    expect(sent).toEqual([undefined]);
    expect(shadow()!.textContent).toMatch(/Opened Claude/);
    h.stop();
  });

  it('the assignment PDF fills in the question text', async () => {
    const calls = fakeDeps();
    startAskAi(page);
    await settle();
    const input = shadow()!.querySelector<HTMLInputElement>('input[type=file]')!;
    Object.defineProperty(input, 'files', { value: [new File(['%PDF'], 'a3.pdf', { type: 'application/pdf' })] });
    input.dispatchEvent(new Event('change'));
    await settle();
    expect(calls.pdf).toBe(1);
    expect(shadow()!.querySelector('textarea')!.value).toBe('3. Prove the third thing.');
    expect((store.questionTexts as Record<string, Record<string, string>>)['w3-13afe']!.Q3).toBe('3. Prove the third thing.');
  });

  it('opens for the question the Study tab asked about, once', async () => {
    fakeDeps();
    store.askAiPending = { assessmentId: 'w3-13afe', label: 'Q2', at: new Date().toISOString() };
    startAskAi(page);
    await settle();
    expect(shadow()!.querySelector<HTMLElement>('.p')!.hidden).toBe(false);
    expect(shadow()!.querySelector('select')!.value).toBe('Q2');
    expect(store.askAiPending).toBeUndefined();
  });

  it('nothing on a timed assessment', async () => {
    fakeDeps();
    startAskAi({ ...page, info: { ...page.info, timed: true } } as PageContext);
    await settle();
    expect(shadow()).toBeNull();
  });
});

const boxes = () => [...shadow()!.querySelectorAll<HTMLInputElement>('.chips input')];
const ticked = () => boxes().filter((x) => x.checked).map((x) => Number(x.value));
function tick(n: number, on: boolean) {
  const box = boxes().find((x) => x.value === String(n))!;
  box.checked = on;
  box.dispatchEvent(new Event('change', { bubbles: true }));
}

describe('Ask AI: the student chooses the pages to send', () => {
  const w3: PageContext = {
    kind: 'assessment',
    slug: 'w3-13afe',
    info: { slug: 'w3-13afe', type: 'ExamMaster::AtHome', timed: false, submitted: false },
  };
  beforeEach(() => {
    document.body.innerHTML = new DOMParser().parseFromString(atHomeHtml, 'text/html').body.innerHTML;
  });

  it('every question offers every page, with its own pages ticked; changes are sent and remembered', async () => {
    const calls = fakeDeps();
    startAskAi(w3);
    await settle();
    expect(boxes().length).toBe(11);
    const guess = ticked();
    expect(guess.length).toBeGreaterThan(0);
    const extra = guess[guess.length - 1]! + 1;
    tick(extra, true);
    await settle();
    expect(store.askAiPages).toEqual({ 'w3-13afe': { Q3: [...guess, extra] } });
    btn(/^Ask Claude$/).click();
    await settle();
    expect(calls.images).toEqual([[...guess, extra]]);
  });

  it('with nothing ticked, asks for a page instead of sending', async () => {
    const calls = fakeDeps();
    startAskAi(w3);
    await settle();
    for (const p of ticked()) tick(p, false);
    btn(/^Ask Claude$/).click();
    await settle();
    expect(calls.opened).toHaveLength(0);
    expect(shadow()!.querySelector('.m')!.textContent).toBe('Tick the pages to send for Q3.');
  });

  it('a page Crowdmark renders later (e.g. the bubble sheet) is offered when the panel opens', async () => {
    const containers = document.querySelectorAll('.cm-score .score-view__page-container');
    const last = containers[containers.length - 1]!;
    const pageDiv = last.querySelector('.score-view__page')!;
    const saved = pageDiv.innerHTML;
    pageDiv.innerHTML = ''; // not rendered yet
    fakeDeps();
    startAskAi(w3);
    await settle();
    expect(boxes().length).toBe(10);
    pageDiv.innerHTML = saved;
    shadow()!.querySelector<HTMLButtonElement>('.pill')!.click();
    expect(boxes().length).toBe(11);
  });

  it('a saved choice is ticked when the page opens again', async () => {
    store.askAiPages = { 'w3-13afe': { Q3: [1, 11, 99] } };
    fakeDeps();
    startAskAi(w3);
    await settle();
    expect(ticked()).toEqual([1, 11]); // page 99 doesn't exist
  });
});

describe('Ask AI on a scanned test with multiple choice', () => {
  const midterm: PageContext = {
    kind: 'assessment',
    slug: 'fall-2026-cs-135-midterm',
    info: { slug: 'fall-2026-cs-135-midterm', type: 'ExamMaster::Proctored', timed: false, submitted: false },
  };
  beforeEach(() => {
    document.body.innerHTML = new DOMParser().parseFromString(proctoredHtml, 'text/html').body.innerHTML;
  });

  it('lists wrong MC questions instead of the bubble sheet, sends the printed page and the answers', async () => {
    const calls = fakeDeps();
    startAskAi(midterm);
    await settle();
    const select = shadow()!.querySelector('select')!;
    const values = [...select.options].map((o) => o.value);
    expect(values).not.toContain('MC p1');
    expect(values).toContain('MC 4');
    select.value = 'MC 4';
    select.dispatchEvent(new Event('change'));
    expect(ticked()).toEqual([2]); // guessed: question 4 of 17 spread over pages 2-6
    tick(2, false);
    tick(4, true);
    await settle();
    expect(store.askAiPages).toEqual({ 'fall-2026-cs-135-midterm': { 'MC 4': [4] } });
    btn(/^Ask Claude$/).click();
    await settle();
    expect(calls.images).toEqual([[4]]); // the booklet page, not the bubble sheet (17)
    expect(calls.opened[0]!.prompt).toContain('multiple-choice question 4. I answered E; the correct answer is C.');
  });

  it('still uses a page picked before tick-boxes (mcPages)', async () => {
    store.mcPages = { 'fall-2026-cs-135-midterm': { '4': 5 } };
    fakeDeps();
    startAskAi(midterm);
    await settle();
    const select = shadow()!.querySelector('select')!;
    select.value = 'MC 4';
    select.dispatchEvent(new Event('change'));
    expect(ticked()).toEqual([5]);
  });
});
