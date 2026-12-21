import { useEffect, useMemo, useState } from 'preact/hooks';
import { getItem, getSettings, onItemChanged, setItem } from '../shared/storage';
import {
  GROUP_LABELS,
  GROUP_ORDER,
  groupDeadlines,
  isSubmitted,
  urgencyFor,
} from '../shared/deadlines';
import { formatDue, formatRelative, localTimeZone } from '../shared/time';
import type { AssessmentRecord, ParseHealth, Receipt, Settings } from '../shared/types';
import { Receipts } from './Receipts';
import { DEFAULT_SETTINGS } from '../shared/types';
import { reminderSummary } from '../shared/settings';
import { GradesTab } from './grades/index';
import { StudyTab } from './study/index';

/** Popup tabs. The router (this file) is integrator-owned; each tab's content is owned by one agent. */
export const TABS = [
  { id: 'deadlines', label: 'Deadlines' },
  { id: 'grades', label: 'Grades' },
  { id: 'study', label: 'Study' },
] as const;
export type TabId = (typeof TABS)[number]['id'];

function useStored<T>(load: () => Promise<T>, keys: Parameters<typeof onItemChanged>[0][]): T | undefined {
  const [value, setValue] = useState<T | undefined>();
  useEffect(() => {
    const reload = () => void load().then(setValue);
    reload();
    const offs = keys.map((k) => onItemChanged(k, reload));
    return () => offs.forEach((off) => off());
  }, []);
  return value;
}

function useNow(intervalMs = 30_000): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), intervalMs);
    return () => clearInterval(t);
  }, []);
  return now;
}

function Row({ r, now, tz }: { r: AssessmentRecord; now: Date; tz: string }) {
  const due = new Date(r.due);
  const done = isSubmitted(r);
  return (
    <li class={`row urgency-${urgencyFor(r, now)}`}>
      <a href={r.url} target="_blank" rel="noreferrer">
        <span class="bar" aria-hidden="true" />
        <span class="main">
          <span class="title">{r.title}</span>
          <span class="course">{r.courseName ?? r.courseSlug}</span>
        </span>
        <span class="when">
          <span class="rel">{done ? 'Submitted' : formatRelative(due, now)}</span>
          <span class="abs">{formatDue(due, tz)}</span>
        </span>
      </a>
    </li>
  );
}

export function App() {
  const [tab, setTab] = useState<TabId>('deadlines');
  const now = useNow();
  const tz = useMemo(localTimeZone, []);
  const assessmentMap = useStored(async () => (await getItem('assessments')) ?? {}, ['assessments']);
  const assessments = useMemo(() => (assessmentMap ? Object.values(assessmentMap) : undefined), [assessmentMap]);
  const receipts = useStored<Receipt[]>(async () => Object.values((await getItem('receipts')) ?? {}), ['receipts']);
  const lastSyncedAt = useStored(() => getItem('lastSyncedAt'), ['lastSyncedAt']);
  const health = useStored<ParseHealth | undefined>(() => getItem('parseHealth'), ['parseHealth']);
  const settings = useStored<Settings>(getSettings, ['settings']) ?? DEFAULT_SETTINGS;

  const grouped = useMemo(() => groupDeadlines(assessments ?? [], now, tz), [assessments, now, tz]);
  const total = GROUP_ORDER.reduce((n, g) => n + grouped[g].length, 0);

  const toggleReminders = () => void setItem('settings', { ...settings, remindersEnabled: !settings.remindersEnabled });
  const toggleGuard = () => void setItem('settings', { ...settings, guardEnabled: !settings.guardEnabled });

  return (
    <main class="popup">
      <header>
        <h1>Markwise</h1>
        <span class="sync" title="Markwise only updates while you browse Crowdmark">
          {lastSyncedAt ? `Synced ${formatRelative(new Date(lastSyncedAt), now)}` : 'Not synced yet'}
        </span>
      </header>

      {health && !health.ok && (
        <p class="notice warn">Markwise couldn't read part of Crowdmark ("{health.where}"). Markwise needs an update.</p>
      )}

      <nav class="tabs" role="tablist" aria-label="Markwise">
        {TABS.map((t) => (
          <button
            type="button"
            role="tab"
            id={`tab-${t.id}`}
            aria-selected={tab === t.id}
            aria-controls="tabpanel"
            class={tab === t.id ? 'tab active' : 'tab'}
            key={t.id}
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </nav>

      {tab === 'grades' ? (
        <section class="body" role="tabpanel" id="tabpanel" aria-labelledby="tab-grades">
          <GradesTab />
        </section>
      ) : tab === 'study' ? (
        <section class="body" role="tabpanel" id="tabpanel" aria-labelledby="tab-study">
          <StudyTab />
        </section>
      ) : (
      <section class="body" role="tabpanel" id="tabpanel" aria-labelledby="tab-deadlines">
        {assessments === undefined ? null : total === 0 ? (
          <p class="empty">
            {assessments.length === 0
              ? 'No deadlines yet. Open your Crowdmark course pages and Markwise will pick them up.'
              : 'Nothing due. Enjoy it.'}
          </p>
        ) : (
          GROUP_ORDER.filter((g) => grouped[g].length > 0).map((g) => (
            <section class={`group group-${g}`} key={g}>
              <h2>
                {GROUP_LABELS[g]} <span class="count">{grouped[g].length}</span>
              </h2>
              <ul>
                {grouped[g].map((r) => (
                  <Row r={r} now={now} tz={tz} key={r.id} />
                ))}
              </ul>
            </section>
          ))
        )}
        <section class="group">
          <h2>Recent receipts</h2>
          {receipts && <Receipts receipts={receipts} assessments={assessmentMap ?? {}} tz={tz} />}
        </section>
        <p class="refresh muted">
          Open{' '}
          <a href="https://app.crowdmark.com/student/courses" target="_blank" rel="noreferrer">
            Crowdmark
          </a>{' '}
          to refresh. Markwise only sees what you browse.
        </p>
      </section>
      )}

      <footer>
        <label class="toggle">
          <input type="checkbox" checked={settings.remindersEnabled} onChange={toggleReminders} />
          {settings.reminderOffsetsMinutes.length > 0
            ? `Reminders ${reminderSummary(settings.reminderOffsetsMinutes)} before`
            : 'Reminders (no times chosen)'}
        </label>
        <label class="toggle">
          <input type="checkbox" checked={settings.guardEnabled} onChange={toggleGuard} />
          Check my work before I submit
        </label>
        <span class="footer-line">
          <button type="button" class="link" onClick={() => void chrome.runtime.openOptionsPage()}>
            Settings
          </button>
          <span>Not affiliated with Crowdmark.</span>
        </span>
      </footer>
    </main>
  );
}
