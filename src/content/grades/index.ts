// Grades recorder feature. Owner: Agent A (grade data). See AGENTS.md.
//
// Runs on assessment pages already cleared by the timed check, reads the student's own result
// once the page shows it, and upserts it into storage under `grades` (./recorder.ts). Adds
// nothing to the page. Small on purpose: this module is in the content script on every page.

import type { ContentFeature } from '../features/registry';
import { startRecorder } from './recorder';

export const gradesFeature: ContentFeature = {
  id: 'grades',
  setting: 'gradesEnabled',
  pages: ['assessment'],
  start(page) {
    if (page.kind !== 'assessment' || page.info.timed) return { stop() {} };
    const recorder = startRecorder({ slug: page.slug });
    return { stop: () => recorder.stop() };
  },
};
