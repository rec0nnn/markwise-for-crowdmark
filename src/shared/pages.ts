// Paths of Markwise's own extension pages. Integrator-owned.

/** The printable mistake notebook (src/study/). Built as an extra input in vite.config.ts. */
export const STUDY_PAGE = 'src/study/index.html';

/** Opens the mistake notebook in a new tab. Optional query, e.g. { course: 'math-135-fall-2026' }. */
export function openStudyPage(params?: Record<string, string>): void {
  const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
  void chrome.tabs.create({ url: chrome.runtime.getURL(STUDY_PAGE) + qs });
}

/** Reads a course's grading scheme from its syllabus (src/syllabus/). */
export const SYLLABUS_PAGE = 'src/syllabus/index.html';

/** Opens the syllabus import for a course in a new tab. */
export function openSyllabusPage(params?: { course?: string }): void {
  const qs = params?.course ? `?${new URLSearchParams({ course: params.course }).toString()}` : '';
  void chrome.tabs.create({ url: chrome.runtime.getURL(SYLLABUS_PAGE) + qs });
}
