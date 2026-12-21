// Archive (STUB). Owner: Agent D. See AGENTS.md.
//
// Will run on course pages and let the student save their own graded work (PDF per assessment,
// zipped). Keep this file light; put pdf-lib / jszip code behind ./entry.ts and load it with
// loadLazyBundle('archive').

import type { ContentFeature } from '../features/registry';

export const archiveFeature: ContentFeature = {
  id: 'archive',
  setting: 'archiveEnabled',
  pages: ['course'],
  start() {
    return { stop() {} };
  },
};
