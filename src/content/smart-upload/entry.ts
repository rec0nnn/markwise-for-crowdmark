// Entry of the lazily loaded Smart Upload bundle: dist/smart-upload/smart-upload.js
// (built by vite.lazy.config.ts). Owner: Agent B. Loaded with loadLazyBundle('smart-upload').

export interface SmartUploadBundle {
  start(): { stop(): void };
}

export function start(): { stop(): void } {
  return { stop() {} };
}
