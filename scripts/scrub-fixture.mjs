#!/usr/bin/env node
// Scrubs personal info and secrets from a saved Crowdmark page before it goes into fixtures/.
//
// Usage:
//   node scripts/scrub-fixture.mjs <input> <output> [--names "Jane Doe,J. Doe,jdoe"] [--ids "20871234"]
//
// What it does (deterministically, so the same value always maps to the same placeholder):
//   - emails                    -> student1@example.com, student2@example.com, ...
//   - names passed via --names  -> "Student Name 1", ...
//   - ids passed via --ids      -> "00000001", ...
//   - 8-digit numbers (UW student numbers look like this) -> 8-digit placeholders
//   - csrf / auth meta tags, bearer tokens, JWTs, and "token"/"secret"/"session" JSON values -> "REDACTED"
//
// It does NOT understand every field Crowdmark might include. Always skim the output
// (search for your name, userid, and student number) before committing.

import { readFileSync, writeFileSync } from 'node:fs';

const [, , input, output, ...rest] = process.argv;
if (!input || !output) {
  console.error('Usage: node scripts/scrub-fixture.mjs <input> <output> [--names "A,B"] [--ids "1,2"]');
  process.exit(1);
}

function flag(name) {
  const i = rest.indexOf(name);
  if (i === -1 || !rest[i + 1]) return [];
  return rest[i + 1].split(',').map((s) => s.trim()).filter(Boolean);
}

const names = flag('--names');
const ids = flag('--ids');
let text = readFileSync(input, 'utf8');
const counts = {};

function mapper(prefix, make) {
  const seen = new Map();
  return (value) => {
    if (!seen.has(value)) seen.set(value, make(seen.size + 1));
    counts[prefix] = seen.size;
    return seen.get(value);
  };
}

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Secrets first.
text = text.replace(
  /(<meta[^>]+name=["'](?:csrf-token|csrf-param|authenticity_token)["'][^>]*content=["'])[^"']*(["'])/gi,
  '$1REDACTED$2',
);
text = text.replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/g, 'Bearer REDACTED');
text = text.replace(/eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g, 'REDACTED.JWT.TOKEN');
text = text.replace(
  /("[^"]*(?:token|secret|session|password|api_key|apikey)[^"]*"\s*:\s*)"[^"]*"/gi,
  '$1"REDACTED"',
);
// Signed asset URLs (CloudFront / S3): keep the path, drop the signature.
text = text.replace(
  /([?&](?:amp;)?)(Expires|Signature|Key-Pair-Id|Policy|X-Amz-[A-Za-z]+)=[^&"'\s<>]*/g,
  '$1$2=REDACTED',
);
// Internal per-person ids in submission logs.
const personIdMap = mapper('user/enrollment ids', (n) => 1000000 + n);
text = text.replace(/("(?:user_id|enrollment_id)"\s*:\s*)(\d+)/g, (_, k, v) => `${k}${personIdMap(v)}`);

// Emails (before names, so a userid inside an email is not half-replaced).
const emailMap = mapper('emails', (n) => `student${n}@example.com`);
text = text.replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, (m) => emailMap(m.toLowerCase()));

// Names and explicit ids (longest first so "Jane Doe" wins over "Jane").
const nameMap = mapper('names', (n) => `Student Name ${n}`);
for (const n of [...names].sort((a, b) => b.length - a.length)) {
  text = text.replace(new RegExp(escapeRe(n), 'gi'), () => nameMap(n.toLowerCase()));
}
const idMap = mapper('ids', (n) => String(n).padStart(8, '0'));
for (const id of ids) {
  text = text.replace(new RegExp(escapeRe(id), 'g'), () => idMap(id));
}

// Bare 8-digit numbers (student-number shaped). Skips digits that are part of longer numbers.
const studentNoMap = mapper('8-digit numbers', (n) => `9${String(n).padStart(7, '0')}`);
text = text.replace(/(?<![\d.])\d{8}(?![\d.])/g, (m) => studentNoMap(m));

writeFileSync(output, text);
console.log(`Scrubbed ${input} -> ${output}`);
for (const [k, v] of Object.entries(counts)) console.log(`  replaced ${v} distinct ${k}`);
console.log('Now search the output for your name, userid and student number before committing.');
