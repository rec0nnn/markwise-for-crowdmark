import type { ComponentChildren } from 'preact';
import { useEffect, useMemo, useState } from 'preact/hooks';
import { getItem, onItemChanged } from '../shared/storage';
import { GROUP_LABELS, GROUP_ORDER, groupFor, isSubmitted, type Group } from '../shared/deadlines';
import { DAY_MS, HOUR_MS, MINUTE_MS, formatDue, formatRelative, localTimeZone, parseIso } from '../shared/time';
import type { AssessmentRecord, ParseHealth, Receipt } from '../shared/types';
import { Receipts } from './Receipts';
import { GradesTab } from './grades/index';
import { StudyTab } from './study/index';
import {
  Button,
  EmptyState,
  Figure,
  Notice,
  Plate,
  Row,
  Rows,
  SectionHeading,
  StatusLabel,
  Tabs,
  type Tone,
} from '../shared/ui/components';

/** Popup tabs. The router (this file) is integrator-owned; each tab's content is owned by one agent. */
export const TABS = [
  { id: 'deadlines', label: 'Deadlines' },
  { id: 'grades', label: 'Grades' },
  { id: 'study', label: 'Study' },
] as const;
export type TabId = (typeof TABS)[number]['id'];

const COURSES_URL = 'https://app.crowdmark.com/student/courses';
/** Past this, the list may be out of date: Markwise only updates while the student browses Crowdmark. */
const STALE_MS = DAY_MS;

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

/** Display tone from time left: red when late or within 24 h, amber within 48 h. Display only. */
function toneFor(due: Date, now: Date): Tone {
  const left = due.getTime() - now.getTime();
  if (left <= DAY_MS) return 'danger';
  if (left <= 2 * DAY_MS) return 'warning';
  return 'neutral';
}

/** "4 h 12 min", "2 d 5 h", "45 min": the plate's countdown. */
export function countdown(due: Date, now: Date): string {
  const left = Math.max(0, due.getTime() - now.getTime());
  const d = Math.floor(left / DAY_MS);
  const h = Math.floor((left % DAY_MS) / HOUR_MS);
  const m = Math.floor((left % HOUR_MS) / MINUTE_MS);
  if (d >= 7) return `${d} d`;
  if (d > 0) return h > 0 ? `${d} d ${h} h` : `${d} d`;
  if (h > 0) return `${h} h ${m} min`;
  return `${Math.max(1, m)} min`;
}

/** "in 3 h", or "2 h late" for overdue work. */
function relative(due: Date, now: Date): string {
  const text = formatRelative(due, now);
  return text.endsWith(' ago') ? `${text.slice(0, -4)} late` : text;
}

const RECEIPT_LABEL: Partial<Record<Receipt['status'], { tone: Tone; text: string; icon?: 'pending' }>> = {
  processed: { tone: 'success', text: 'Processed' },
  processing: { tone: 'neutral', text: 'Processing', icon: 'pending' },
  failed: { tone: 'danger', text: 'Upload failed' },
};

function DeadlineRow({ r, now, tz, receipt }: { r: AssessmentRecord; now: Date; tz: string; receipt?: Receipt }) {
  const due = new Date(r.due);
  const course = r.courseName ?? r.courseSlug;
  const hint = `Due ${formatDue(due, tz)}`;
  if (isSubmitted(r)) {
    const label = (receipt && RECEIPT_LABEL[receipt.status]) ?? { tone: 'success' as Tone, text: 'Submitted' };
    return (
      <Row
        href={r.url}
        muted={label.tone !== 'danger'}
        title={r.title}
        sub={course}
        hint={hint}
        end={
          <StatusLabel tone={label.tone} icon={label.icon}>
            {label.text}
          </StatusLabel>
        }
      />
    );
  }
  return (
    <Row
      href={r.url}
      title={r.title}
      sub={course}
      hint={hint}
      end={
        <StatusLabel tone={toneFor(due, now)}>
          <Figure>{relative(due, now)}</Figure>
        </StatusLabel>
      }
    />
  );
}

function NextPlate({ r, now, tz }: { r: AssessmentRecord; now: Date; tz: string }) {
  const due = new Date(r.due);
  const tone = toneFor(due, now);
  const status = tone === 'danger' ? 'Due within 24 h' : tone === 'warning' ? 'Due within 48 h' : null;
  return (
    <Plate
      label="Next deadline"
      href={r.url}
      figure={countdown(due, now)}
      status={status && <StatusLabel tone={tone}>{status}</StatusLabel>}
      title={r.title}
      sub={r.courseName ?? r.courseSlug}
      detail={formatDue(due, tz)}
    />
  );
}

/** A collapsed group whose heading toggles it (Submitted, Recent receipts). */
function Disclosure({ id, label, count, children }: { id: string; label: string; count: number; children: () => ComponentChildren }) {
  const [open, setOpen] = useState(false);
  return (
    <section aria-labelledby={id}>
      <SectionHeading
        id={id}
        count={count}
        collapsed={!open}
        action={
          <Button variant="quiet" aria-expanded={open} aria-controls={`${id}-list`} onClick={() => setOpen(!open)}>
            {open ? 'Hide' : 'Show'}
          </Button>
        }
      >
        {label}
      </SectionHeading>
      {open && <div id={`${id}-list`}>{children()}</div>}
    </section>
  );
}

function CrowdmarkLink({ primary }: { primary?: boolean }) {
  return (
    <a class={`mw-btn mw-btn--${primary ? 'primary' : 'secondary'}`} href={COURSES_URL} target="_blank" rel="noreferrer">
      Open Crowdmark
    </a>
  );
}

function DeadlinesTab({ now, tz }: { now: Date; tz: string }) {
  const assessmentMap = useStored(async () => (await getItem('assessments')) ?? {}, ['assessments']);
  const receiptMap = useStored(async () => (await getItem('receipts')) ?? {}, ['receipts']);
  const lastSyncedAt = useStored(() => getItem('lastSyncedAt'), ['lastSyncedAt']);
  const health = useStored<ParseHealth | undefined>(() => getItem('parseHealth'), ['parseHealth']);

  const view = useMemo(() => {
    const open: Record<Group, AssessmentRecord[]> = { overdue: [], today: [], week: [], later: [] };
    const submitted: AssessmentRecord[] = [];
    for (const r of Object.values(assessmentMap ?? {})) {
      const g = groupFor(r, now, tz);
      if (!g) continue;
      if (isSubmitted(r)) submitted.push(r);
      else open[g].push(r);
    }
    const byDue = (a: AssessmentRecord, b: AssessmentRecord) => Date.parse(a.due) - Date.parse(b.due) || a.title.localeCompare(b.title);
    for (const g of GROUP_ORDER) open[g].sort(byDue);
    submitted.sort(byDue);
    // The next unsubmitted deadline still ahead goes on the plate, first and only there.
    const next = [...open.today, ...open.week, ...open.later].sort(byDue)[0];
    if (next) for (const g of GROUP_ORDER) open[g] = open[g].filter((r) => r !== next);
    return { open, submitted, next };
  }, [assessmentMap, now, tz]);

  if (assessmentMap === undefined) return null;
  const receipts = Object.values(receiptMap ?? {});
  const failed = receipts.filter((r) => r.status === 'failed');
  const synced = parseIso(lastSyncedAt);
  const stale = synced !== null && now.getTime() - synced.getTime() > STALE_MS;
  const groups = GROUP_ORDER.filter((g) => view.open[g].length > 0);

  if (Object.keys(assessmentMap).length === 0) {
    return (
      <EmptyState
        title="Open Crowdmark to load your deadlines"
        body="Markwise reads your course pages as you browse them. Nothing leaves this browser."
        action={<CrowdmarkLink primary />}
      />
    );
  }

  return (
    <>
      {view.next ? (
        <div class="dl-plate">
          <NextPlate r={view.next} now={now} tz={tz} />
        </div>
      ) : (
        groups.length === 0 && <EmptyState title="Nothing due" body="Nothing on your Crowdmark courses is waiting to be submitted." />
      )}

      {(failed.length > 0 || health?.ok === false || stale) && (
        <div class="dl-notices">
          {failed.map((r) => {
            const a = assessmentMap[r.assignmentId];
            const url = r.url ?? a?.url;
            return (
              <Notice
                key={r.assignmentId}
                tone="danger"
                live="assertive"
                title={`Upload failed: ${r.title ?? a?.title ?? 'an assessment'}`}
                actions={
                  url && (
                    <a class="mw-btn mw-btn--secondary" href={url} target="_blank" rel="noreferrer">
                      Open the assessment
                    </a>
                  )
                }
              >
                Nothing was processed after it. Check every question has your pages, then submit again.
              </Notice>
            );
          })}
          {health?.ok === false && (
            <Notice tone="danger" title="Markwise couldn't read part of Crowdmark" actions={<CrowdmarkLink />}>
              Your deadlines may be incomplete. Check them on Crowdmark until Markwise is updated.
            </Notice>
          )}
          {stale && synced && (
            <Notice tone="warning" title={`Last synced ${formatRelative(synced, now)}`} actions={health?.ok === false ? undefined : <CrowdmarkLink />}>
              Deadlines may have changed. Open your course list to refresh them.
            </Notice>
          )}
        </div>
      )}

      {groups.map((g) => (
        <section key={g} aria-labelledby={`dl-${g}`}>
          <SectionHeading id={`dl-${g}`} count={view.open[g].length} tone={g === 'overdue' ? 'danger' : undefined}>
            {GROUP_LABELS[g]}
          </SectionHeading>
          <Rows>
            {view.open[g].map((r) => (
              <DeadlineRow key={r.id} r={r} now={now} tz={tz} />
            ))}
          </Rows>
        </section>
      ))}

      {view.submitted.length > 0 && (
        <Disclosure id="dl-submitted" label="Submitted" count={view.submitted.length}>
          {() => (
            <Rows>
              {view.submitted.map((r) => (
                <DeadlineRow key={r.id} r={r} now={now} tz={tz} receipt={receiptMap?.[r.id]} />
              ))}
            </Rows>
          )}
        </Disclosure>
      )}

      {receipts.length > 0 && (
        <Disclosure id="dl-receipts" label="Recent receipts" count={Math.min(receipts.length, 5)}>
          {() => <Receipts receipts={receipts} assessments={assessmentMap} tz={tz} />}
        </Disclosure>
      )}
    </>
  );
}

export function App() {
  const [tab, setTab] = useState<TabId>('deadlines');
  const now = useNow();
  const tz = useMemo(localTimeZone, []);
  const lastSyncedAt = useStored(() => getItem('lastSyncedAt'), ['lastSyncedAt']);
  const synced = parseIso(lastSyncedAt);
  const syncedText = synced
    ? new Intl.DateTimeFormat(undefined, {
        timeZone: tz,
        hour: 'numeric',
        minute: '2-digit',
        ...(now.getTime() - synced.getTime() > 20 * HOUR_MS ? { month: 'short', day: 'numeric' } : {}),
      }).format(synced)
    : null;

  return (
    <main class="popup mw-root">
      <header class="bar">
        <h1>Markwise</h1>
        <Button variant="quiet" onClick={() => void chrome.runtime.openOptionsPage()}>
          Settings
        </Button>
      </header>

      <Tabs tabs={TABS} selected={tab} onSelect={setTab} label="Markwise" idPrefix="tab" />

      <section class="body" role="tabpanel" id="tab-panel" aria-labelledby={`tab-${tab}`}>
        {tab === 'grades' ? <GradesTab /> : tab === 'study' ? <StudyTab /> : <DeadlinesTab now={now} tz={tz} />}
      </section>

      <footer class="foot">
        <span title="Markwise only updates while you browse Crowdmark">
          {syncedText ? (
            <>
              Last synced <Figure>{syncedText}</Figure>
            </>
          ) : (
            'Not synced yet'
          )}
        </span>
        <span>Not affiliated with Crowdmark</span>
      </footer>
    </main>
  );
}
