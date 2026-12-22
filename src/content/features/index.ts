// The list of content features. Integrator-owned: features are added or removed only here.
// Each feature lives in its own folder and is owned by one agent (see AGENTS.md).

import type { ContentFeature } from './registry';
import { gradesFeature } from '../grades/index';
import { smartUploadFeature } from '../smart-upload/index';
import { archiveAssessmentFeature, archiveFeature } from '../archive/index';
import { askAiFeature } from '../ask-ai/index';

// archiveFeature (course pages) and archiveAssessmentFeature (untimed assessment pages) share the id
// 'archive' and the archiveEnabled switch; they never apply to the same page.
export const FEATURES: readonly ContentFeature[] = [
  gradesFeature,
  smartUploadFeature,
  archiveFeature,
  archiveAssessmentFeature,
  askAiFeature,
];
