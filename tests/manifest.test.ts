import { describe, expect, it } from 'vitest';
import manifest, { LATE_MANIFEST_FIELDS } from '../manifest.config';

// Guards the product rule: minimal permissions, Crowdmark host only.
describe('manifest', () => {
  const m = manifest as unknown as chrome.runtime.ManifestV3;

  it('requests only the agreed permissions', () => {
    expect([...(m.permissions ?? [])].sort()).toEqual(['alarms', 'notifications', 'storage']);
  });

  it('only has access to app.crowdmark.com (outline and the two chatbots only as optional permissions)', () => {
    expect(m.host_permissions).toEqual(['https://app.crowdmark.com/*']);
    expect(m.optional_host_permissions).toEqual(['https://outline.uwaterloo.ca/*', 'https://claude.ai/*', 'https://chatgpt.com/*']);
    expect((m as { optional_permissions?: string[] }).optional_permissions).toEqual(['scripting']);
    for (const cs of m.content_scripts ?? []) {
      expect(cs.matches).toEqual(['https://app.crowdmark.com/*']);
    }
  });

  it('exposes only the Guard, v1 feature bundles and HEIC sandbox, and only to Crowdmark', () => {
    expect(m.web_accessible_resources ?? []).toEqual([]);
    const war = LATE_MANIFEST_FIELDS.web_accessible_resources;
    expect(war.flatMap((w) => w.matches)).toEqual(['https://app.crowdmark.com/*']);
    expect(war.flatMap((w) => w.resources).sort()).toEqual([
      'archive/archive.js',
      'ask-ai/ask-ai.js',
      'guard/guard.js',
      'sandbox/heic.html',
      'sandbox/heic.js',
      'smart-upload/smart-upload.js',
    ]);
    expect(LATE_MANIFEST_FIELDS.sandbox.pages).toEqual(['sandbox/heic.html']);
  });

  it('says it is not affiliated with Crowdmark', () => {
    expect(m.description).toMatch(/not affiliated with crowdmark/i);
  });
});
