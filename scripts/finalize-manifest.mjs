#!/usr/bin/env node
// Last build step: copies the sandbox page and adds web_accessible_resources + sandbox to
// dist/manifest.json, failing loudly if any listed file is missing.
import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { LATE_MANIFEST_FIELDS } from '../manifest.config.ts';

copyFileSync('src/sandbox/heic.html', 'dist/sandbox/heic.html');
const path = 'dist/manifest.json';
const manifest = JSON.parse(readFileSync(path, 'utf8'));
const files = [
  ...LATE_MANIFEST_FIELDS.web_accessible_resources.flatMap((r) => r.resources),
  ...LATE_MANIFEST_FIELDS.sandbox.pages,
];
const missing = files.filter((f) => !existsSync(`dist/${f}`));
if (missing.length) {
  console.error('finalize-manifest: missing build outputs:', missing.join(', '));
  process.exit(1);
}
const war = [...(manifest.web_accessible_resources ?? []), ...LATE_MANIFEST_FIELDS.web_accessible_resources];
writeFileSync(path, JSON.stringify({ ...manifest, web_accessible_resources: war, sandbox: LATE_MANIFEST_FIELDS.sandbox }, null, 2));
console.log('finalize-manifest: added', files.join(', '));
