// Storage schema migrations. Run by the background worker on install, update and startup.
//
// Rules: a migration only ADDS or fills in keys. It never deletes or rewrites MVP data
// (assessments, courses, receipts, settings, ...). Each step must be safe to run twice.

import type { StorageSchema } from './storage';

/** Version 1 = MVP layout (no schemaVersion key). Version 2 = v1 release (grades, courseConfigs). */
export const CURRENT_SCHEMA_VERSION = 2;

/**
 * Given everything currently in storage, returns the keys to write to bring it up to date,
 * or null if nothing needs to change. Pure: no chrome APIs, so it is unit-tested directly.
 */
export function planMigration(stored: StorageSchema): Partial<StorageSchema> | null {
  const from = typeof stored.schemaVersion === 'number' ? stored.schemaVersion : 1;
  if (from >= CURRENT_SCHEMA_VERSION) return null; // up to date, or written by a newer Markwise
  const patch: Partial<StorageSchema> = {};
  if (from < 2) {
    if (!isRecord(stored.grades)) patch.grades = {};
    if (!isRecord(stored.courseConfigs)) patch.courseConfigs = {};
  }
  patch.schemaVersion = CURRENT_SCHEMA_VERSION;
  return patch;
}

function isRecord(v: unknown): boolean {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/** Reads storage, applies planMigration, and writes only the keys it returned. */
export async function runMigrations(): Promise<void> {
  const stored = (await chrome.storage.local.get(null)) as StorageSchema;
  const patch = planMigration(stored);
  if (patch) await chrome.storage.local.set(patch);
}
