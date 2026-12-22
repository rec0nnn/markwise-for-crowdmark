// Settings helpers shared by the popup and the settings page.

import { DEFAULT_SETTINGS, type Settings } from './types';

/** Reminder times offered on the settings page, in minutes before the deadline. */
export const REMINDER_CHOICES = [7 * 24 * 60, 3 * 24 * 60, 48 * 60, 24 * 60, 12 * 60, 6 * 60, 3 * 60, 60, 30, 15];

export function shortOffset(min: number): string {
  if (min >= 3 * 24 * 60 && min % (24 * 60) === 0) return `${min / (24 * 60)} d`;
  if (min % 60 === 0) return `${min / 60} h`;
  return `${min} min`;
}

/** "24 h, 3 h and 1 h" (largest first). */
export function reminderSummary(offsets: number[]): string {
  const parts = [...offsets].sort((a, b) => b - a).map(shortOffset);
  if (parts.length <= 1) return parts.join('');
  return `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`;
}

/** Cleans settings read from storage: unknown/old values fall back to defaults. */
export function normalizeSettings(raw: unknown): Settings {
  const s = (typeof raw === 'object' && raw !== null ? raw : {}) as Partial<Settings>;
  const offsets = Array.isArray(s.reminderOffsetsMinutes)
    ? [...new Set(s.reminderOffsetsMinutes.filter((n) => Number.isInteger(n) && n > 0 && n <= 30 * 24 * 60))]
    : DEFAULT_SETTINGS.reminderOffsetsMinutes;
  const flag = (k: | 'remindersEnabled'
      | 'guardEnabled'
      | 'gradesEnabled'
      | 'smartUploadEnabled'
      | 'archiveEnabled'
      | 'autoCollectEnabled'
      | 'askAiEnabled'
      | 'askAiAttach') =>
    typeof s[k] === 'boolean' ? s[k] : DEFAULT_SETTINGS[k];
  return {
    remindersEnabled: flag('remindersEnabled'),
    reminderOffsetsMinutes: offsets.sort((a, b) => b - a),
    guardEnabled: flag('guardEnabled'),
    gradesEnabled: flag('gradesEnabled'),
    smartUploadEnabled: flag('smartUploadEnabled'),
    archiveEnabled: flag('archiveEnabled'),
    autoCollectEnabled: flag('autoCollectEnabled'),
    askAiEnabled: flag('askAiEnabled'),
    askAiAttach: flag('askAiAttach'),
    aiProvider: s.aiProvider === 'chatgpt' || s.aiProvider === 'claude' ? s.aiProvider : DEFAULT_SETTINGS.aiProvider,
  };
}
