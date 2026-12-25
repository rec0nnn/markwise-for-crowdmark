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
    'Deadlines, receipts, pre-submit checks, grades and study tools for Crowdmark. Not affiliated with Crowdmark.',
  version: pkg.version,
  // pdf.js 6 (syllabus import, Submission Guard, Smart Upload, Ask AI) uses Math.sumPrecise, new in 147.
  minimum_chrome_version: '147',
  icons,
  // sidePanel: Markwise opens beside the page (clicking the toolbar icon) and stays open across
  // tabs until the student closes it. No install-time warning.
  permissions: ['storage', 'alarms', 'notifications', 'sidePanel'],
  host_permissions: ['https://app.crowdmark.com/*'],
  // Asked for only when the student pastes a course outline link in the syllabus import
  // (src/syllabus/outline.ts). Not granted at install, so no install-time warning.
  // claude.ai and chatgpt.com (+ scripting): asked for only when the student turns on "Attach my
  // pages for me" for Ask AI on the options page (src/background/attach.ts).
  optional_permissions: ['scripting'],
  optional_host_permissions: ['https://outline.uwaterloo.ca/*', 'https://claude.ai/*', 'https://chatgpt.com/*'],
  background: {
    service_worker: 'src/background/index.ts',
    type: 'module',
  },
  options_ui: {
    page: 'src/options/index.html',
    open_in_tab: true,
  },
  // No default_popup: a popup closes as soon as focus leaves it (e.g. "Ask AI" switching tabs).
  // The toolbar icon opens the side panel instead (setPanelBehavior in src/background/index.ts).
  action: {
    default_title: 'Markwise',
    default_icon: icons,
  },
  side_panel: {
    default_path: 'src/popup/index.html',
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

/** Lazily loaded v1 feature bundles (vite.lazy.config.ts). Agents never edit this list. */
export const LAZY_BUNDLES = ['smart-upload', 'archive', 'ask-ai'] as const;

/**
 * Added to dist/manifest.json by scripts/finalize-manifest.mjs after all bundles are built
 * (CRXJS would otherwise try to compile these files itself).
 *  - guard/guard.js: the Submission Guard (pdf.js, pdf-lib), loaded on demand by the content
 *    script on untimed upload pages only.
 *  - smart-upload/smart-upload.js, archive/archive.js: v1 feature bundles, loaded on demand by
 *    the content script (see src/content/features/registry.ts loadLazyBundle).
 *  - sandbox/heic.html: HEIC -> JPG converter. heic2any needs eval, which MV3 allows only in
 *    sandboxed pages.
 */
export const LATE_MANIFEST_FIELDS = {
  web_accessible_resources: [
    {
      matches: ['https://app.crowdmark.com/*'],
      resources: [
        'guard/guard.js',
        ...LAZY_BUNDLES.map((b) => `${b}/${b}.js`),
        'sandbox/heic.html',
        'sandbox/heic.js',
      ],
    },
  ],
  sandbox: { pages: ['sandbox/heic.html'] },
};
