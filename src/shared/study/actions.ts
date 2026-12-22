// Shared by the Study tab (src/popup/study/) and the mistake notebook (src/study/).
import { setItem } from '../storage';
import type { GradedAssessment } from '../types';
import { formatScore, mistakesIn } from './mistakes';

/** "W2 · 18/30 · 2 wrong" for the assessment menu. */
export function assessmentOptionText(g: GradedAssessment): string {
  const wrong = mistakesIn(g).length;
  return `${g.title} · ${formatScore(g.score, g.outOf)} · ${wrong === 0 ? 'all correct' : `${wrong} wrong`}`;
}

/** Opens the graded page with Ask AI ready for this question (src/content/ask-ai/). */
export async function askAiAbout(assessmentId: string, url: string, label: string): Promise<void> {
  await setItem('askAiPending', { assessmentId, label, at: new Date().toISOString() });
  await chrome.tabs.create({ url });
}
