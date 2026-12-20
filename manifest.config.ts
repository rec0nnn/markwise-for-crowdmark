import { defineManifest } from '@crxjs/vite-plugin';
import pkg from './package.json' with { type: 'json' };

// Permissions are deliberately minimal. Do not add any without updating PRIVACY.md.
export default defineManifest<string>({
  manifest_version: 3,
  name: 'Markwise for Crowdmark',
  description:
    'Deadlines, submission receipts and pre-submit checks for Crowdmark. Not affiliated with Crowdmark.',
  version: pkg.version,
  permissions: ['storage', 'alarms', 'notifications', 'downloads'],
  host_permissions: ['https://app.crowdmark.com/*'],
  background: {
    service_worker: 'src/background/index.ts',
    type: 'module',
  },
  action: {
    default_title: 'Markwise',
    default_popup: 'src/popup/index.html',
  },
  content_scripts: [
    {
      matches: ['https://app.crowdmark.com/*'],
      js: ['src/content/index.ts'],
      run_at: 'document_idle',
    },
  ],
});
