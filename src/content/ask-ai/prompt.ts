// "Ask AI": the prompt and the chatbot address. Pure and light (bundled into the content script
// and the background worker).
//
// Markwise sends nothing to an AI service itself. It opens the student's chosen chatbot with this
// prompt in the address (the student is signed in there with their own account), and puts their
// page images on the clipboard for them to paste.

import type { AiProvider, GradedAssessment, QuestionResult } from '../../shared/types';

export const AI_PROVIDERS: Record<AiProvider, { name: string; host: string }> = {
  claude: { name: 'Claude', host: 'claude.ai' },
  chatgpt: { name: 'ChatGPT', host: 'chatgpt.com' },
};

/** Caps that keep the whole address well under what chatbot sites accept. */
export const MAX_QUESTION_CHARS = 2500;
export const MAX_COMMENT_CHARS = 1500;

export interface PromptInput {
  assessment: Pick<GradedAssessment, 'title'>;
  courseName?: string;
  question: QuestionResult;
  /** The question's text, from the assignment PDF or typed by the student. */
  questionText?: string;
  /** True on scanned (proctored) tests: the question is printed on the pages. */
  questionOnPages: boolean;
  /** A multiple-choice question of a scanned test (`question` is then the whole MC part). */
  multipleChoice?: { number: number; response: string[]; answer: string[] };
}

const clip = (s: string, max: number) => (s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s);
const pts = (n: number) => String(Math.round(n * 100) / 100);

const letters = (l: string[]) => (l.length ? l.join(' and ') : 'nothing');

export function buildPrompt(p: PromptInput): string {
  if (p.multipleChoice) return buildMcPrompt(p, p.multipleChoice);
  const q = p.question;
  const mark =
    q.score === null
      ? 'This question has no mark.'
      : q.outOf > 0
        ? `I got ${pts(q.score)} out of ${pts(q.outOf)}.`
        : `I got ${pts(q.score)} points.`;
  const text = p.questionText?.trim();
  const questionPart = text
    ? `Question text:\n"""\n${clip(text, MAX_QUESTION_CHARS)}\n"""`
    : p.questionOnPages
      ? 'The question is printed on my scanned page(s).'
      : "I don't have the question text; work it out from my solution.";
  const comments = q.comments.map((c) => c.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const commentPart = comments.length
    ? `Grader's comments:\n${clip(comments.map((c) => `- ${c}`).join('\n'), MAX_COMMENT_CHARS)}`
    : 'The grader left no written comments.';
  return [
    intro(p),
    `Assessment: ${p.assessment.title}\nQuestion: ${q.label}. ${mark}`,
    questionPart,
    commentPart,
    'Please:\n1. Explain in detail what I got wrong and why it lost marks, pointing to the exact step.\n2. Write out a complete, correct solution, step by step.\n3. Give me one tip to avoid this kind of mistake next time.',
  ].join('\n\n');
}

const intro = (p: PromptInput) =>
  `I'm a student going over a graded assessment${p.courseName ? ` from ${p.courseName}` : ''} to learn from my mistakes. The marks have already been released.`;

function buildMcPrompt(p: PromptInput, mc: NonNullable<PromptInput['multipleChoice']>): string {
  const text = p.questionText?.trim();
  return [
    intro(p),
    `Assessment: ${p.assessment.title}\nQuestion: multiple-choice question ${mc.number}. I answered ${letters(mc.response)}; the correct answer is ${letters(mc.answer)}.`,
    text
      ? `Question text:\n"""\n${clip(text, MAX_QUESTION_CHARS)}\n"""`
      : `The question is printed on the attached page, which may show other questions too: mine is number ${mc.number}.`,
    `Please:\n1. Explain in detail why ${letters(mc.response)} is wrong and why ${letters(mc.answer)} is right.\n2. Work through the question step by step to the correct answer.\n3. Give me one tip to avoid this kind of mistake next time.`,
  ].join('\n\n');
}

/** The address that opens the chatbot with the prompt typed in. Only these two hosts. */
/** The chatbot's new-chat address, with the prompt in it (an empty prompt gives the bare address). */
export function chatbotUrl(provider: AiProvider, prompt: string): string {
  const base = provider === 'chatgpt' ? 'https://chatgpt.com/' : 'https://claude.ai/new';
  return prompt ? `${base}?q=${encodeURIComponent(prompt)}` : base;
}

/**
 * What "Attach my pages for me" needs: to run a script in the chatbot tab. Optional, asked for on
 * the options page when the student turns it on.
 */
export const AI_ATTACH_PERMISSIONS: chrome.permissions.Permissions = {
  permissions: ['scripting'],
  origins: ['https://claude.ai/*', 'https://chatgpt.com/*'],
};

/** At most this many pictures go with one question, each a PNG data URL of at most this length. */
export const MAX_ATTACH_IMAGES = 4;
export const MAX_ATTACH_IMAGE_CHARS = 16_000_000;

/** Message from the content script asking the background worker to open the chatbot tab. */
export const MSG_OPEN_CHATBOT = 'markwise:open-chatbot';
export interface OpenChatbotMessage {
  type: typeof MSG_OPEN_CHATBOT;
  provider: AiProvider;
  prompt: string;
  /** The marked pages as PNG data URLs, for "Attach my pages for me". */
  images?: string[];
}

/** The background worker's answer to OpenChatbotMessage. */
export interface OpenChatbotResponse {
  ok: boolean;
  /** True when Markwise tried to fill in the chat itself (setting on, permission granted). */
  filled: boolean;
  text: boolean;
  attached: number;
  sent: boolean;
}
export function isOpenChatbotMessage(m: unknown): m is OpenChatbotMessage {
  if (typeof m !== 'object' || m === null) return false;
  const o = m as Record<string, unknown>;
  return (
    o.type === MSG_OPEN_CHATBOT &&
    (o.provider === 'claude' || o.provider === 'chatgpt') &&
    typeof o.prompt === 'string' &&
    o.prompt.length > 0 &&
    o.prompt.length <= 10_000 &&
    (o.images === undefined ||
      (Array.isArray(o.images) &&
        o.images.length <= MAX_ATTACH_IMAGES &&
        o.images.every((u) => typeof u === 'string' && u.startsWith('data:image/png;base64,') && u.length <= MAX_ATTACH_IMAGE_CHARS)))
  );
}

/** Questions in the order the panel lists them: lost marks first, then the rest. */
export function orderQuestions(questions: QuestionResult[]): QuestionResult[] {
  const lost = (q: QuestionResult) => q.score === null || (q.outOf > 0 && q.score < q.outOf);
  return [...questions.filter(lost), ...questions.filter((q) => !lost(q))];
}
