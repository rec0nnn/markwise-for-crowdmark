import { defineManifest } from '@crxjs/vite-plugin';
import pkg from './package.json' with { type: 'json' };

const icons = {
  16: 'icons/icon-16.png',
  32: 'icons/icon-32.png',
  48: 'icons/icon-48.png',
  128: 'icons/icon-128.png',
};

// Permissions are deliberately minimal. Do not add any without updating PRIVACY.md.
export default defineManifest<string>({
  manifest_version: 3,
  name: 'Markwise for Crowdmark',
  description:
    'Deadlines, submission receipts and pre-submit checks for Crowdmark. Not affiliated with Crowdmark.',
  version: pkg.version,
  icons,
  permissions: ['storage', 'alarms', 'notifications', 'downloads'],
  host_permissions: ['https://app.crowdmark.com/*'],
  background: {
    service_worker: 'src/background/index.ts',
    type: 'module',
  },
  action: {
    default_title: 'Markwise',
    default_popup: 'src/popup/index.html',
    default_icon: icons,
  },
  content_scripts: [
    {
      // Page-world hook: copies the JSON Crowdmark's own page loads. Makes no requests.
      matches: ['https://app.crowdmark.com/*'],
      js: ['src/content/main-world.iife.ts'],
      run_at: 'document_start',
      world: 'MAIN',
    },
    {
      matches: ['https://app.crowdmark.com/*'],
      js: ['src/content/index.iife.ts'],
      run_at: 'document_start',
    },
  ],
});
