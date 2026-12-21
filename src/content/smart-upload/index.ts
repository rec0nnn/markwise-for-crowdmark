// Smart Upload (STUB). Owner: Agent B. See AGENTS.md.
//
// Will run on untimed, student-upload assignment pages (same condition as the Guard), and offer
// to split / rotate a PDF across questions using src/content/guard/split.ts and rotate.ts.
// Keep this file light; put pdf.js / pdf-lib code behind ./entry.ts and load it with
// loadLazyBundle('smart-upload').

import { guardEligible, type ContentFeature } from '../features/registry';

export const smartUploadFeature: ContentFeature = {
  id: 'smart-upload',
  setting: 'smartUploadEnabled',
  pages: ['assessment'],
  appliesTo: (page) => page.kind === 'assessment' && guardEligible(page.info),
  start() {
    return { stop() {} };
  },
};
