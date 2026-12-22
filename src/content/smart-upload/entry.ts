// Entry of the lazily loaded Smart Upload bundle: dist/smart-upload/smart-upload.js
// (built by vite.lazy.config.ts). Owner: Agent B. Loaded with loadLazyBundle('smart-upload').
// Pulls in pdf.js (thumbnails) and pdf-lib (split/rotate), so never import it from index.ts.

import { mountPanel } from './panel';

export interface SmartUploadBundle {
  start(): { stop(): void };
}

export function start(): { stop(): void } {
  const panel = mountPanel();
  return {
    stop() {
      panel.destroy();
    },
  };
}
