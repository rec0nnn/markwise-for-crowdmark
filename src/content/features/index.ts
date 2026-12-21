// The list of content features. Integrator-owned: features are added or removed only here.
// Each feature lives in its own folder and is owned by one agent (see AGENTS.md).

import type { ContentFeature } from './registry';
import { gradesFeature } from '../grades/index';
import { smartUploadFeature } from '../smart-upload/index';
import { archiveFeature } from '../archive/index';

export const FEATURES: readonly ContentFeature[] = [gradesFeature, smartUploadFeature, archiveFeature];
