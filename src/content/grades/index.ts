// Grades recorder (STUB). Owner: Agent A (grade data). See AGENTS.md.
//
// Will run on graded assessment pages (already cleared by the timed check), read the student's
// own result with parseGradedAssessment() from src/content/crowdmark/graded.ts, and save it in
// storage under `grades`. Must not call the parser until it is implemented: the stub throws.

import type { ContentFeature } from '../features/registry';

export const gradesFeature: ContentFeature = {
  id: 'grades',
  setting: 'gradesEnabled',
  pages: ['assessment'],
  start() {
    return { stop() {} };
  },
};
