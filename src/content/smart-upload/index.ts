// Smart Upload. Owner: Agent B. See AGENTS.md.
//
// Runs on untimed, student-upload assignment pages (same condition as the Guard; the registry
// has already checked the assessment isn't timed). Adds a small launcher; its panel splits one
// PDF across the questions. This file is in every Crowdmark page's content script, so it only
// loads the heavy bundle (./entry.ts: pdf.js, pdf-lib) once the feature applies.

import { guardEligible, loadLazyBundle, type ContentFeature } from '../features/registry';
import type { SmartUploadBundle } from './entry';

export const smartUploadFeature: ContentFeature = {
  id: 'smart-upload',
  setting: 'smartUploadEnabled',
  pages: ['assessment'],
  appliesTo: (page) => page.kind === 'assessment' && guardEligible(page.info),
  async start() {
    // The runner calls stop() only after this promise resolves, so no stop-before-start race.
    let inner: { stop(): void } | null = null;
    try {
      const bundle = await loadLazyBundle<SmartUploadBundle>('smart-upload');
      inner = bundle.start();
    } catch (err) {
      console.warn('[Markwise] could not load Smart Upload', err);
    }
    return {
      stop() {
        try {
          inner?.stop();
        } catch (err) {
          console.warn('[Markwise] Smart Upload failed to stop', err);
        }
        inner = null;
      },
    };
  },
};
