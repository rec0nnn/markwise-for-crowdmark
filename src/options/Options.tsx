import { useEffect, useState } from 'preact/hooks';
import { getItem, getSettings, onItemChanged, setItem } from '../shared/storage';
import { REMINDER_CHOICES, reminderSummary, shortOffset } from '../shared/settings';
import { DEFAULT_SETTINGS, type Settings } from '../shared/types';

interface DataSummary {
  assessments: number;
  courses: number;
  receipts: number;
  lastSyncedAt?: string;
}

async function loadSummary(): Promise<DataSummary> {
  const [a, c, r, s] = await Promise.all([
    getItem('assessments'),
    getItem('courses'),
    getItem('receipts'),
    getItem('lastSyncedAt'),
  ]);
  return {
    assessments: Object.keys(a ?? {}).length,
    courses: Object.keys(c ?? {}).length,
    receipts: Object.keys(r ?? {}).length,
    lastSyncedAt: s,
  };
}

export function Options() {
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [summary, setSummary] = useState<DataSummary | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    const reload = () => {
      void getSettings().then(setSettings);
      void loadSummary().then(setSummary);
    };
    reload();
    const offs = (['settings', 'assessments', 'courses', 'receipts', 'lastSyncedAt'] as const).map((k) =>
      onItemChanged(k, reload),
    );
    return () => offs.forEach((off) => off());
  }, []);

  const save = (next: Settings) => {
    setSettings(next);
    void setItem('settings', next).then(() => {
      setSaved(true);
      setTimeout(() => setSaved(false), 1500);
    });
  };

  const toggleOffset = (min: number) => {
    const has = settings.reminderOffsetsMinutes.includes(min);
    const offsets = has
      ? settings.reminderOffsetsMinutes.filter((m) => m !== min)
      : [...settings.reminderOffsetsMinutes, min].sort((a, b) => b - a);
    save({ ...settings, reminderOffsetsMinutes: offsets });
  };

  const deleteAll = async () => {
    await chrome.storage.local.clear();
    setConfirmDelete(false);
  };

  return (
    <main>
      <header>
        <img src="/icons/icon-48.png" alt="" width={32} height={32} />
        <h1>Markwise settings</h1>
        <span class={`saved ${saved ? 'show' : ''}`} role="status">
          {saved ? 'Saved' : ''}
        </span>
      </header>

      <section>
        <h2>Deadline reminders</h2>
        <label class="row">
          <input
            type="checkbox"
            checked={settings.remindersEnabled}
            onChange={() => save({ ...settings, remindersEnabled: !settings.remindersEnabled })}
          />
          <span>
            <strong>Remind me before deadlines</strong>
            <span class="hint">Only for work Markwise has seen and that isn't submitted yet.</span>
          </span>
        </label>
        <fieldset disabled={!settings.remindersEnabled}>
          <legend>Remind me this long before the deadline</legend>
          <div class="chips">
            {REMINDER_CHOICES.map((min) => (
              <label class="chip" key={min}>
                <input
                  type="checkbox"
                  checked={settings.reminderOffsetsMinutes.includes(min)}
                  onChange={() => toggleOffset(min)}
                />
                {shortOffset(min)}
              </label>
            ))}
          </div>
          <p class="hint">
            {settings.reminderOffsetsMinutes.length
              ? `You'll get a notification ${reminderSummary(settings.reminderOffsetsMinutes)} before each deadline.`
              : 'No times chosen, so no reminders will be sent.'}
          </p>
        </fieldset>
      </section>

      <section>
        <h2>Submission Guard</h2>
        <label class="row">
          <input
            type="checkbox"
            checked={settings.guardEnabled}
            onChange={() => save({ ...settings, guardEnabled: !settings.guardEnabled })}
          />
          <span>
            <strong>Check my work before I submit</strong>
            <span class="hint">
              Looks for questions with no pages, blank or sideways pages, and files Crowdmark may reject
              (HEIC photos, images over 12 MB, PDFs over 25 MB). You can always submit anyway. Never runs on
              timed assessments.
            </span>
          </span>
        </label>
      </section>

      <section>
        <h2>Your data</h2>
        <p>
          Everything Markwise knows is stored only in this browser, on this computer. Nothing is sent anywhere.
        </p>
        {summary && (
          <ul class="data">
            <li>
              {summary.assessments} assessment{summary.assessments === 1 ? '' : 's'} from {summary.courses} course
              {summary.courses === 1 ? '' : 's'}
            </li>
            <li>
              {summary.receipts} submission receipt{summary.receipts === 1 ? '' : 's'}
            </li>
            <li>
              Last synced:{' '}
              {summary.lastSyncedAt ? new Date(summary.lastSyncedAt).toLocaleString() : 'never (open Crowdmark)'}
            </li>
          </ul>
        )}
        {confirmDelete ? (
          <div class="confirm" role="alert">
            <p>
              Delete all deadlines, receipts and settings? This can't be undone. Markwise will pick deadlines up
              again next time you browse Crowdmark, but old receipts are gone for good.
            </p>
            <button type="button" class="danger" onClick={() => void deleteAll()}>
              Delete everything
            </button>
            <button type="button" onClick={() => setConfirmDelete(false)}>
              Cancel
            </button>
          </div>
        ) : (
          <button type="button" onClick={() => setConfirmDelete(true)}>
            Delete all Markwise data…
          </button>
        )}
      </section>

      <footer>
        Markwise is an independent student tool. Not affiliated with, endorsed by, or connected to Crowdmark.
      </footer>
    </main>
  );
}
