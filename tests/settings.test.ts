import { describe, expect, it } from 'vitest';
import { normalizeSettings, reminderSummary, shortOffset } from '../src/shared/settings';
import { DEFAULT_SETTINGS } from '../src/shared/types';

describe('settings', () => {
  it('fills in defaults for missing or broken values', () => {
    expect(normalizeSettings(undefined)).toEqual(DEFAULT_SETTINGS);
    expect(normalizeSettings({ remindersEnabled: 'yes', guardEnabled: false })).toEqual({ ...DEFAULT_SETTINGS, guardEnabled: false });
  });
  it('cleans reminder times: positive whole minutes, no duplicates, largest first', () => {
    expect(normalizeSettings({ reminderOffsetsMinutes: [60, 1440, 60, -5, 1.5, 'x', 999999] }).reminderOffsetsMinutes).toEqual([1440, 60]);
    expect(normalizeSettings({ reminderOffsetsMinutes: [] }).reminderOffsetsMinutes).toEqual([]);
  });
  it('describes reminder times', () => {
    expect(reminderSummary([60, 1440, 180])).toBe('24 h, 3 h and 1 h');
    expect(shortOffset(48 * 60)).toBe('48 h');
    expect(reminderSummary([30])).toBe('30 min');
    expect(shortOffset(7 * 24 * 60)).toBe('7 d');
  });
});
