import { afterEach, describe, expect, it, vi } from 'vitest';
import { CURRENT_SCHEMA_VERSION, planMigration, runMigrations } from '../src/shared/migrations';
import { normalizeSettings } from '../src/shared/settings';
import { DEFAULT_SETTINGS } from '../src/shared/types';
import type { StorageSchema } from '../src/shared/storage';
import { MOCK_GRADES, MOCK_MVP_STORAGE, MOCK_COURSE, MOCK_COURSE_CONFIG } from './mocks/grades';

/** Minimal in-memory chrome.storage.local. */
function fakeStorage(initial: Record<string, unknown>) {
  const data: Record<string, unknown> = structuredClone(initial);
  vi.stubGlobal('chrome', {
    storage: {
      local: {
        get: async (key: string | null) => (key === null ? structuredClone(data) : { [key]: structuredClone(data[key]) }),
        set: async (items: Record<string, unknown>) => void Object.assign(data, structuredClone(items)),
      },
    },
  });
  return data;
}

afterEach(() => vi.unstubAllGlobals());

describe('storage migrations', () => {
  it('upgrades MVP data to the current schema without touching any MVP key', async () => {
    const data = fakeStorage(MOCK_MVP_STORAGE as Record<string, unknown>);
    await runMigrations();
    const { grades, courseConfigs, schemaVersion, ...rest } = data;
    expect(rest).toEqual(MOCK_MVP_STORAGE);
    expect(grades).toEqual({});
    expect(courseConfigs).toEqual({});
    expect(schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
  });

  it('is a no-op the second time', async () => {
    fakeStorage(MOCK_MVP_STORAGE as Record<string, unknown>);
    await runMigrations();
    const after = (await chrome.storage.local.get(null)) as StorageSchema;
    expect(planMigration(after)).toBeNull();
  });

  it('keeps grades/courseConfigs that already exist', () => {
    const stored: StorageSchema = { grades: MOCK_GRADES, courseConfigs: { [MOCK_COURSE]: MOCK_COURSE_CONFIG } };
    expect(planMigration(stored)).toEqual({ schemaVersion: CURRENT_SCHEMA_VERSION });
  });

  it('works on empty storage (fresh install, or after "Delete all")', () => {
    expect(planMigration({})).toEqual({ grades: {}, courseConfigs: {}, schemaVersion: CURRENT_SCHEMA_VERSION });
  });

  it('leaves data from a newer Markwise alone', () => {
    expect(planMigration({ schemaVersion: CURRENT_SCHEMA_VERSION + 1 })).toBeNull();
  });

  it('old saved settings get the v1 feature switches, on by default', () => {
    const s = normalizeSettings(MOCK_MVP_STORAGE.settings);
    expect(s).toEqual({ ...DEFAULT_SETTINGS, remindersEnabled: false, reminderOffsetsMinutes: [60] });
    expect(s.gradesEnabled && s.smartUploadEnabled && s.archiveEnabled).toBe(true);
  });
});
