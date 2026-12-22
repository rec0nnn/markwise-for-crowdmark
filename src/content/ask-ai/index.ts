// "Ask AI" on graded, untimed assessment pages. Bundled into the content script: keep light.
// Image work and pdf.js live in ./entry.ts (loadLazyBundle('ask-ai')), loaded on click.
//
// One click: fetches the question's pages (the same images the page shows), draws the grader's
// marks on them, puts page 1 on the clipboard, and asks the background worker to open the chosen
// chatbot with the prompt typed in. The student pastes the page(s) and presses Enter. Markwise
// makes no request to any AI service.

import { loadLazyBundle, type ContentFeature, type FeatureHandle, type PageContext } from '../features/registry';
import { readGradedPage, waitFor, type GradedPage } from '../archive/collect';
import { getGradedPageImages, getMultipleChoiceResults, gradedPageElement, type GradedPageImage, type MultipleChoiceResult } from '../crowdmark/graded';
import { getItem, getSettings, setItem } from '../../shared/storage';
import type { AiProvider, GradedAssessment, QuestionResult } from '../../shared/types';
import {
  AI_PROVIDERS,
  MAX_ATTACH_IMAGES,
  MSG_OPEN_CHATBOT,
  buildPrompt,
  orderQuestions,
  type OpenChatbotMessage,
  type OpenChatbotResponse,
} from './prompt';
import { splitQuestions } from './questions';
import { createAskAiPanel, type AskAiPanel } from './ui';
import type { AskAiBundle } from './entry';

const RENDER_WAIT_MS = 30_000;
/** A Study-tab "Ask AI" link counts for this long after it was clicked. */
export const PENDING_MAX_AGE_MS = 10 * 60_000;
/** Without page numbers for a question, send all pages if there are at most this many. */
const ALL_PAGES_LIMIT = 6;

const NOOP: FeatureHandle = { stop() {} };

/** Replaceable in tests. */
export const askAiDeps = {
  loadBundle: (): Promise<AskAiBundle> => loadLazyBundle<AskAiBundle>('ask-ai'),
  copyImage: (png: Promise<Blob>): Promise<void> => navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]),
  openChatbot: (provider: AiProvider, prompt: string, images?: string[]): Promise<OpenChatbotResponse | undefined> =>
    chrome.runtime.sendMessage({
      type: MSG_OPEN_CHATBOT,
      provider,
      prompt,
      ...(images?.length ? { images } : {}),
    } satisfies OpenChatbotMessage),
  now: () => Date.now(),
};

function dataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

/** What to tell the student after Markwise filled in the chat itself. Null: it didn't, use the paste steps. */
export function filledStatus(res: OpenChatbotResponse | undefined, providerName: string, pageCount: number): string | null {
  if (!res?.filled || !res.text) return null;
  const pages = `${pageCount} page${pageCount === 1 ? '' : 's'}`;
  if (res.sent && res.attached > 0) return `Sent to ${providerName}: your question and ${pages}. The answer is in the ${providerName} tab.`;
  if (res.attached > 0) return `Your question and ${pages} are in the ${providerName} message box. Press Enter there to send.`;
  return null;
}

const pts = (n: number) => String(Math.round(n * 100) / 100);
export function questionOptionText(q: QuestionResult): string {
  const score = q.score === null ? 'no mark' : q.outOf > 0 ? `${pts(q.score)}/${pts(q.outOf)}` : `${pts(q.score)} pts`;
  return `${q.label} · ${score}`;
}

/** Which page numbers to send for a question. */
export function pagesFor(q: QuestionResult, pageCount: number): number[] {
  const refs = q.pageRefs.filter((p) => p >= 1 && p <= pageCount);
  if (refs.length) return refs;
  return pageCount <= ALL_PAGES_LIMIT ? Array.from({ length: pageCount }, (_, i) => i + 1) : [];
}

// ---- Multiple choice on scanned tests ----
// Crowdmark keeps the whole multiple-choice part as one question whose only page is the bubble
// sheet. The questions themselves are printed on booklet pages that belong to no question, and
// nothing says which page holds which number, so Markwise guesses from the order and the student
// can pick the page.

export const mcLabel = (n: number) => `MC ${n}`;

export function mcOptionText(r: MultipleChoiceResult): string {
  const chose = r.response.length ? r.response.join('/') : 'nothing';
  return `${mcLabel(r.number)} · you chose ${chose}, answer ${r.answer.join('/')}`;
}

/**
 * Questions that are only the bubble sheet: every page they own is a multiple-choice scan. A
 * question with no pages isn't one (nothing to show either way). No guessing from labels: they
 * differ by school and instructor.
 */
export function bubbleSheetQuestions(questions: QuestionResult[], images: GradedPageImage[]): Set<string> {
  return new Set(
    questions.filter((q) => q.pageRefs.length > 0 && q.pageRefs.every((p) => images[p - 1]?.multipleChoice)).map((q) => q.label),
  );
}

/**
 * The page's grade, filled in from what Markwise saved from Crowdmark's result data, question by
 * question (matched by label). On scanned tests the page shows no maximum per question ("SA1 ·
 * 0 pts"); the saved data has it. Which picture belongs to which question comes from the page
 * itself whenever it says (it is what the student sees); saved page positions only fill gaps.
 * Saved questions the page doesn't show are added at the end.
 */
export function preferStored(page: GradedPage, stored: GradedAssessment | undefined): GradedPage {
  if (!stored || stored.assessmentId !== page.assessment.assessmentId || !stored.questions.length) return page;
  const saved = new Map(stored.questions.map((q) => [q.label, q]));
  const pageCount = page.images.length;
  const inRange = (refs: number[]) => refs.filter((p) => p >= 1 && p <= pageCount);
  let changed = false;
  const questions = page.assessment.questions.map((q) => {
    const s = saved.get(q.label);
    saved.delete(q.label);
    if (!s) return q;
    const merged: QuestionResult = {
      ...q,
      score: q.score ?? s.score,
      outOf: q.outOf > 0 ? q.outOf : s.outOf,
      comments: q.comments.length ? q.comments : s.comments,
      pageRefs: q.pageRefs.length ? q.pageRefs : inRange(s.pageRefs),
    };
    if (merged.outOf !== q.outOf || merged.score !== q.score || merged.comments !== q.comments || merged.pageRefs !== q.pageRefs) changed = true;
    return merged;
  });
  for (const s of saved.values()) {
    questions.push({ ...s, pageRefs: inRange(s.pageRefs) });
    changed = true;
  }
  return changed ? { ...page, assessment: { ...page.assessment, questions } } : page;
}

/**
 * Pages a multiple-choice question may be printed on. `all` (offered in the picker) is every page
 * but the bubble sheet: multiple choice is often printed on the same pages as written questions
 * (the MATH 137 Midterm has none of its own). `likely` (where the guess is spread, in order) are
 * the pages no written question uses, preferring those before the first question (labelled ""),
 * without the cover page; else every page.
 */
export function mcCandidatePages(questions: QuestionResult[], images: GradedPageImage[], skip: Set<string>) {
  const pages = images.map((_, i) => i + 1);
  const notSheet = pages.filter((p) => !images[p - 1]!.multipleChoice);
  const all = notSheet.length ? notSheet : pages;
  const used = new Set(questions.filter((q) => !skip.has(q.label)).flatMap((q) => q.pageRefs));
  const free = all.filter((p) => !used.has(p));
  let likely = free.filter((p) => images[p - 1]!.questionLabel === '');
  if (likely.length > 1 && likely[0] === 1) likely = likely.slice(1);
  if (!likely.length) likely = free;
  if (!likely.length) likely = all;
  return { all, likely };
}

export function guessMcPage(number: number, total: number, likely: number[]): number | undefined {
  if (!likely.length) return undefined;
  const i = Math.min(likely.length - 1, Math.floor(((number - 1) * likely.length) / Math.max(1, total)));
  return likely[i];
}

const pasteKey = () => (/Mac|iPhone|iPad/.test(navigator.platform) ? '⌘V' : 'Ctrl+V');

async function saveQuestionText(slug: string, label: string, text: string): Promise<void> {
  const all = { ...((await getItem('questionTexts')) ?? {}) };
  const mine = { ...(all[slug] ?? {}) };
  if (text.trim()) mine[label] = text.trim();
  else delete mine[label];
  all[slug] = mine;
  await setItem('questionTexts', all);
}

/** Consumes the Study tab's request for this assessment, if recent. */
async function takePending(slug: string): Promise<string | null> {
  const p = await getItem('askAiPending');
  if (!p || p.assessmentId !== slug) return null;
  await chrome.storage.local.remove('askAiPending');
  return askAiDeps.now() - Date.parse(p.at) <= PENDING_MAX_AGE_MS ? p.label : null;
}

export function startAskAi(page: PageContext): FeatureHandle {
  // The registry builds an assessment context only after the timed check says "not timed".
  if (page.kind !== 'assessment' || page.info.timed) return NOOP;
  const slug = page.slug;
  const life = new AbortController();
  let panel: AskAiPanel | null = null;
  let pages: Blob[] = [];
  let running = false;

  void (async () => {
    const read = () => readGradedPage(document, location.href);
    const found = await waitFor(read, { timeoutMs: RENDER_WAIT_MS, signal: life.signal });
    if (life.signal.aborted || !found?.ok || !found.value) return;
    const stored = (await getItem('grades'))?.[slug];
    if (life.signal.aborted) return;
    const first: GradedPage = preferStored(found.value, stored);
    const mcAll = getMultipleChoiceResults(document);
    const sheets = mcAll.length ? bubbleSheetQuestions(first.assessment.questions, first.images) : new Set<string>();
    const written = orderQuestions(first.assessment.questions.filter((q) => !sheets.has(q.label)));
    const mcWrong = mcAll.filter((r) => !r.correct);
    const mcByLabel = new Map(mcWrong.map((r) => [mcLabel(r.number), r]));
    const lost = (q: QuestionResult) => q.score === null || (q.outOf > 0 && q.score < q.outOf);
    const options = [
      ...written.filter(lost).map((q) => ({ label: q.label, text: questionOptionText(q) })),
      ...mcWrong.map((r) => ({ label: mcLabel(r.number), text: mcOptionText(r) })),
      ...written.filter((q) => !lost(q)).map((q) => ({ label: q.label, text: questionOptionText(q) })),
    ];
    if (!options.length) return;
    const candidates = mcCandidatePages(first.assessment.questions, first.images, sheets);
    const legacyMc: Record<string, number> = (await getItem('mcPages'))?.[slug] ?? {};
    let chosen: Record<string, number[]> = (await getItem('askAiPages'))?.[slug] ?? {};
    // Counted again whenever the panel is shown: Crowdmark can render later pages (e.g. the bubble
    // sheet) after the panel was built.
    const livePageCount = () => Math.max(first.images.length, getGradedPageImages(document).length);
    let pageCount = livePageCount();
    const inRange = (ps: number[]) => [...new Set(ps)].filter((p) => Number.isInteger(p) && p >= 1 && p <= pageCount).sort((x, y) => x - y);
    /** The student's pages for a question, else Markwise's guess. */
    const pagesOf = (label: string): number[] => {
      if (chosen[label]) return inRange(chosen[label]);
      const mc = mcByLabel.get(label);
      if (mc) {
        const p = legacyMc[String(mc.number)] ?? guessMcPage(mc.number, mcAll.length, candidates.likely);
        return p ? inRange([p]) : [];
      }
      const q = first.assessment.questions.find((x) => x.label === label);
      return q ? pagesFor(q, pageCount) : [];
    };
    const settings = await getSettings();
    const provider = settings.aiProvider;
    const providerName = AI_PROVIDERS[provider].name;
    const courseName = (await getItem('courses'))?.[first.assessment.course]?.name;
    const atHome = page.info.type === 'ExamMaster::AtHome';
    let texts: Record<string, string> = (await getItem('questionTexts'))?.[slug] ?? {};
    if (life.signal.aborted) return;

    const showText = (label: string) => panel?.setQuestionText(texts[label] ?? '');

    const copy = (i: number) => {
      const blob = pages[i];
      if (!blob) return;
      askAiDeps.copyImage(Promise.resolve(blob)).then(
        () => panel?.status(`Page ${i + 1} of ${pages.length} copied. Paste it into the chat with ${pasteKey()}.`),
        () => panel?.status("Couldn't copy the page. Click this tab first, then try again.", true),
      );
    };

    const ask = (label: string, typed: string) => {
      if (running || !panel) return;
      const mc = mcByLabel.get(label);
      const q: QuestionResult | undefined = mc
        ? { label, score: mc.points, outOf: 0, comments: [], pageRefs: [] }
        : first.assessment.questions.find((x) => x.label === label);
      if (!q) return;
      // Read the page again: image links are signed and expire.
      const now = read();
      const graded = now.ok && now.value ? preferStored(now.value, stored) : first;
      const refs = pagesOf(label).filter((p) => p <= graded.images.length);
      if (!refs.length) {
        panel.status(`Tick the pages to send for ${label}.`, true);
        return;
      }
      running = true;
      panel.busy(true);
      panel.pageButtons(0);
      panel.status(`Getting your page${refs.length === 1 ? '' : 's'} for ${label}…`);
      if (typed.trim() !== (texts[label] ?? '')) {
        texts = { ...texts, [label]: typed.trim() };
        void saveQuestionText(slug, label, typed).catch(() => {});
      }
      const prompt = buildPrompt({
        assessment: graded.assessment,
        courseName,
        question: q,
        questionText: typed,
        questionOnPages: !atHome,
        ...(mc ? { multipleChoice: { number: mc.number, response: mc.response, answer: mc.answer } } : {}),
      });
      // Started inside the click, so the clipboard write still counts as the student's action.
      const images = askAiDeps.loadBundle().then((b) => b.questionImages(graded.images, graded.marks, refs, life.signal));
      const copied = askAiDeps.copyImage(images.then((bs) => bs[0]!));
      void (async () => {
        try {
          pages = await images;
          let ok = true;
          await copied.catch(() => (ok = false));
          if (life.signal.aborted) return;
          const attach = settings.askAiAttach ? await Promise.all(pages.slice(0, MAX_ATTACH_IMAGES).map(dataUrl)).catch(() => undefined) : undefined;
          if (attach) panel?.status(`Opening ${providerName} and attaching your page${attach.length === 1 ? '' : 's'}…`);
          const res = await askAiDeps.openChatbot(provider, prompt, attach).catch(() => undefined);
          const filled = filledStatus(res, providerName, attach?.length ?? 0);
          if (filled) {
            panel?.status(filled);
            panel?.pageButtons(pages.length > MAX_ATTACH_IMAGES ? pages.length : 0);
            return;
          }
          if (res?.filled && res.text) {
            panel?.status(`Your question is in the ${providerName} message box, but the pages couldn't be attached. Page 1 is copied: click the box, press ${pasteKey()}, then Enter.`);
            panel?.pageButtons(Math.max(pages.length, 2));
            return;
          }
          const more = pages.length > 1 ? ` Then come back here for page 2${pages.length > 2 ? ` to ${pages.length}` : ''}.` : '';
          panel?.status(
            ok
              ? `Opened ${providerName} with your question. Page 1${pages.length > 1 ? ` of ${pages.length}` : ''} is copied: click the message box, press ${pasteKey()}, then Enter.${more}`
              : `Opened ${providerName} with your question. Copy your page${pages.length > 1 ? 's' : ''} below, paste into the chat, then press Enter.`,
          );
          panel?.pageButtons(ok ? pages.length : Math.max(pages.length, 2));
        } catch (err) {
          console.warn('[Markwise] ask-ai failed', err);
          panel?.status("Couldn't get your pages. Reload the page and try again.", true);
        } finally {
          running = false;
          panel?.busy(false);
        }
      })();
    };

    const onPdf = (file: File) => {
      panel?.status('Reading the assignment PDF…');
      void askAiDeps
        .loadBundle()
        .then((b) => b.assignmentText(file))
        .then(async (text) => {
          const labels = first.assessment.questions.map((q) => q.label);
          const found = splitQuestions(text, labels);
          const n = Object.keys(found).length;
          if (!n) {
            panel?.status("Couldn't find the questions in this PDF. Paste the question text instead.", true);
            return;
          }
          texts = { ...texts, ...found };
          const all = { ...((await getItem('questionTexts')) ?? {}) };
          all[slug] = { ...(all[slug] ?? {}), ...found };
          await setItem('questionTexts', all);
          showText(currentLabel);
          panel?.status(`Found ${n} of ${labels.length} questions. Check the text before you ask.`);
        })
        .catch(() => panel?.status("Couldn't read this PDF. Paste the question text instead.", true));
    };

    const showPages = (label: string) => {
      pageCount = livePageCount();
      panel?.pageChoice(pageCount, pagesOf(label));
    };

    let currentLabel = options[0]!.label;
    panel = createAskAiPanel({
      providerName,
      questions: options,
      offerPdf: atHome,
      questionOnPages: !atHome,
      onSelect: (label) => {
        currentLabel = label;
        showText(label);
        showPages(label);
        pages = [];
        panel?.pageButtons(0);
        panel?.status('');
      },
      onAsk: ask,
      onPdf,
      onCopyPage: copy,
      onOpen: () => showPages(currentLabel),
      onPages: (picked) => {
        const label = currentLabel;
        chosen = { ...chosen, [label]: inRange(picked) };
        pages = [];
        panel?.pageButtons(0);
        panel?.status('');
        void (async () => {
          const all = { ...((await getItem('askAiPages')) ?? {}) };
          all[slug] = { ...(all[slug] ?? {}), [label]: inRange(picked) };
          await setItem('askAiPages', all);
        })().catch(() => {});
      },
      onShowPage: (p) => {
        try {
          gradedPageElement(document, p)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        } catch {
          // Nothing to show: the tick still counts.
        }
      },
    });
    showText(currentLabel);
    showPages(currentLabel);
    const pending = await takePending(slug).catch(() => null);
    if (life.signal.aborted) return;
    if (pending) panel.open(pending);
  })().catch((err: unknown) => console.warn('[Markwise] ask-ai', err));

  return {
    stop() {
      life.abort();
      panel?.remove();
      panel = null;
    },
  };
}

export const askAiFeature: ContentFeature = {
  id: 'ask-ai',
  setting: 'askAiEnabled',
  pages: ['assessment'],
  start: startAskAi,
};
