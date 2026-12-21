// Entry of the lazily loaded Archive bundle: dist/archive/archive.js
// (built by vite.lazy.config.ts). Owner: Agent D. Loaded with loadLazyBundle('archive').

export interface ArchiveBundle {
  start(): { stop(): void };
}

export function start(): { stop(): void } {
  return { stop() {} };
}
