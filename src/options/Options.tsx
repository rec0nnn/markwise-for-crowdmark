import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { getItem, getSettings, onItemChanged, setItem } from '../shared/storage';
import { REMINDER_CHOICES, reminderSummary, shortOffset } from '../shared/settings';
import { DEFAULT_SETTINGS, type Settings } from '../shared/types';
import { AI_ATTACH_PERMISSIONS } from '../content/ask-ai/prompt';
import { Button, Figure, Modal, StatusLabel } from '../shared/ui/components';

interface DataSummary {
  assessments: number;
  courses: number;
  receipts: number;
  grades: number;
  comments: number;
  lastSyncedAt?: string;
}

async function loadSummary(): Promise<DataSummary> {
  const [a, c, r, g, s] = await Promise.all([
    getItem('assessments'),
    getItem('courses'),
    getItem('receipts'),
    getItem('grades'),
    getItem('lastSyncedAt'),
  ]);
  const grades = Object.values(g ?? {});
  return {
    assessments: Object.keys(a ?? {}).length,
    courses: Object.keys(c ?? {}).length,
    receipts: Object.keys(r ?? {}).length,
    grades: grades.length,
    comments: grades.reduce((n, x) => n + x.questions.reduce((m, q) => m + q.comments.length, 0), 0),
    lastSyncedAt: s,
  };
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** One setting: its name and a one-line description on the left, the switch on the right. */
function Setting({
  id,
  title,
  description,
  checked,
  disabled,
  onChange,
  children,
}: {
  id: string;
  title: string;
  description: ComponentChildren;
  checked: boolean;
  disabled?: boolean;
  onChange: () => void;
  children?: ComponentChildren;
}) {
  return (
    <div class="setting">
      <div class="setting__text">
        <label class="setting__title" for={id}>
          {title}
        </label>
        <p class="setting__desc" id={`${id}-desc`}>
          {description}
        </p>
        {children}
      </div>
      <input
        id={id}
        class="mw-switch"
        type="checkbox"
        role="switch"
        checked={checked}
        disabled={disabled}
        aria-describedby={`${id}-desc`}
        onChange={onChange}
      />
    </div>
  );
}

function Group({ id, title, children }: { id: string; title: string; children: ComponentChildren }) {
  return (
    <section class="group" aria-labelledby={id}>
      <h2 class="mw-section-heading" id={id}>
        {title}
      </h2>
      <div class="group__body">{children}</div>
    </section>
  );
}

export function Options() {
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [summary, setSummary] = useState<DataSummary | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [cleared, setCleared] = useState(false);
  const [saved, setSaved] = useState(false);
  const savedTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    const reload = () => {
      void getSettings().then(setSettings);
      void loadSummary().then(setSummary);
    };
    reload();
    const offs = (['settings', 'assessments', 'courses', 'receipts', 'grades', 'lastSyncedAt'] as const).map((k) =>
      onItemChanged(k, reload),
    );
    return () => offs.forEach((off) => off());
  }, []);

  const save = (next: Settings) => {
    setSettings(next);
    void setItem('settings', next).then(() => {
      setSaved(true);
      clearTimeout(savedTimer.current);
      savedTimer.current = setTimeout(() => setSaved(false), 2000);
    });
  };
  const flip = (key: keyof Settings) => () => save({ ...settings, [key]: !settings[key] });

  // "Attach my pages for me" needs claude.ai/chatgpt.com access; Chrome asks for it here, in the click.
  const [attachNote, setAttachNote] = useState('');
  const toggleAttach = () => {
    if (settings.askAiAttach) {
      save({ ...settings, askAiAttach: false });
      void chrome.permissions.remove(AI_ATTACH_PERMISSIONS).catch(() => {});
      setAttachNote('');
      return;
    }
    const refused = () => setAttachNote("Chrome didn't allow it, so Markwise will keep copying your pages for you to paste.");
    chrome.permissions.request(AI_ATTACH_PERMISSIONS).then((granted) => {
      if (granted) {
        save({ ...settings, askAiAttach: true });
        setAttachNote('');
      } else refused();
    }, refused);
  };
  // The permission can be taken away in Chrome's settings: then the switch shows off.
  useEffect(() => {
    if (!settings.askAiAttach) return;
    void chrome.permissions
      .contains(AI_ATTACH_PERMISSIONS)
      .then((has) => !has && save({ ...settings, askAiAttach: false }))
      .catch(() => {});
  }, [settings.askAiAttach]);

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
    setCleared(true);
  };

  return (
    <main class="options mw-root">
      <header class="options__head">
        <h1>Markwise settings</h1>
        <p class="options__saved" role="status">
          {saved && <StatusLabel tone="success">Saved</StatusLabel>}
        </p>
      </header>
      <p class="options__intro">Changes save as you make them.</p>

      <Group id="g-deadlines" title="Deadlines">
        <Setting
          id="s-reminders"
          title="Remind me before deadlines"
          description="Only for work Markwise has seen that isn't submitted yet."
          checked={settings.remindersEnabled}
          onChange={flip('remindersEnabled')}
        >
          <fieldset class="offsets" disabled={!settings.remindersEnabled}>
            <legend class="mw-visually-hidden">How long before the deadline</legend>
            <div class="chips">
              {REMINDER_CHOICES.map((min) => (
                <label class="chip" key={min}>
                  <input
                    type="checkbox"
                    checked={settings.reminderOffsetsMinutes.includes(min)}
                    onChange={() => toggleOffset(min)}
                  />
                  <span class="mw-figure">{shortOffset(min)}</span>
                </label>
              ))}
            </div>
            <p class="setting__desc">
              {settings.reminderOffsetsMinutes.length
                ? `A notification ${reminderSummary(settings.reminderOffsetsMinutes)} before each deadline.`
                : 'No times chosen, so no reminders.'}
            </p>
          </fieldset>
        </Setting>
      </Group>

      <Group id="g-submit" title="Before you submit">
        <Setting
          id="s-guard"
          title="Check my work before I submit"
          description="Empty questions, blank or sideways pages, and files Crowdmark may reject. You can always submit anyway."
          checked={settings.guardEnabled}
          onChange={flip('guardEnabled')}
        />
        <Setting
          id="s-smart-upload"
          title="Split one PDF across questions"
          description="On upload pages, choose your whole PDF and which pages go to each question."
          checked={settings.smartUploadEnabled}
          onChange={flip('smartUploadEnabled')}
        />
      </Group>

      <Group id="g-graded" title="Graded work">
        <Setting
          id="s-grades"
          title="Record my grades"
          description="Saves your scores and grader comments when you open graded work. Off keeps what's saved."
          checked={settings.gradesEnabled}
          onChange={flip('gradesEnabled')}
        />
        <Setting
          id="s-collect"
          title="Collect grades and receipts when I open a course"
          description="Asks Crowdmark for the ones Markwise is missing, a few at a time, while you're on the course page."
          checked={settings.autoCollectEnabled}
          onChange={flip('autoCollectEnabled')}
        />
        <Setting
          id="s-archive"
          title="Download my graded work"
          description='Adds "Download PDF" to graded assessments and course pages. Runs only when you click.'
          checked={settings.archiveEnabled}
          onChange={flip('archiveEnabled')}
        />
      </Group>

      <Group id="g-ai" title="Ask AI">
        <Setting
          id="s-ask-ai"
          title="Ask AI about my graded work"
          description="Opens the chatbot you choose with your question, score and grader comments typed in."
          checked={settings.askAiEnabled}
          onChange={flip('askAiEnabled')}
        />
        <div class="setting">
          <div class="setting__text">
            <label class="setting__title" for="s-provider">
              Chatbot
            </label>
            <p class="setting__desc">You're signed in there with your own account.</p>
          </div>
          <select
            id="s-provider"
            class="mw-select"
            value={settings.aiProvider}
            disabled={!settings.askAiEnabled}
            onChange={(e) => save({ ...settings, aiProvider: e.currentTarget.value === 'chatgpt' ? 'chatgpt' : 'claude' })}
          >
            <option value="claude">Claude</option>
            <option value="chatgpt">ChatGPT</option>
          </select>
        </div>
        <Setting
          id="s-attach"
          title="Attach my pages and send it for me"
          description="Chrome asks to let Markwise use claude.ai and chatgpt.com, only in the chat tab it opens. Off: it copies them to paste."
          checked={settings.askAiAttach}
          disabled={!settings.askAiEnabled}
          onChange={toggleAttach}
        >
          {attachNote && (
            <p class="setting__note" role="status">
              <StatusLabel tone="warning">{attachNote}</StatusLabel>
            </p>
          )}
        </Setting>
      </Group>
      <p class="options__note">None of these run on timed assessments.</p>

      <Group id="g-data" title="Your data">
        <p class="data__intro">Stored only in this browser, on this computer. Nothing is sent anywhere.</p>
        {summary && (
          <dl class="data">
            <dt>Deadlines</dt>
            <dd>
              <Figure>{plural(summary.assessments, 'assessment')}</Figure> from <Figure>{plural(summary.courses, 'course')}</Figure>
            </dd>
            <dt>Receipts</dt>
            <dd>
              <Figure>{plural(summary.receipts, 'submission')}</Figure>
            </dd>
            <dt>Grades</dt>
            <dd>
              <Figure>{plural(summary.grades, 'assessment')}</Figure>, <Figure>{plural(summary.comments, 'comment')}</Figure>
            </dd>
            <dt>Last synced</dt>
            <dd>
              {summary.lastSyncedAt ? <Figure>{new Date(summary.lastSyncedAt).toLocaleString()}</Figure> : 'Not yet. Open Crowdmark.'}
            </dd>
          </dl>
        )}
      </Group>

      <section class="danger-zone" aria-labelledby="g-clear">
        <div>
          <h2 id="g-clear" class="danger-zone__title">
            Clear all data
          </h2>
          <p class="setting__desc">Deadlines, receipts, grades, comments, course setup and settings.</p>
          {cleared && (
            <p class="setting__note" role="status">
              <StatusLabel tone="success">All Markwise data is cleared</StatusLabel>
            </p>
          )}
        </div>
        <Button class="mw-btn--danger" onClick={() => setConfirmDelete(true)}>
          Clear all data
        </Button>
      </section>

      <footer class="options__foot">
        Markwise is an independent student tool. Not affiliated with, endorsed by or connected to Crowdmark.
      </footer>

      {confirmDelete && (
        <Modal
          title="Clear all Markwise data?"
          intro="This can't be undone."
          label={false}
          onClose={() => setConfirmDelete(false)}
          footer={
            <>
              <Button onClick={() => setConfirmDelete(false)}>Cancel</Button>
              <Button class="mw-btn--danger" onClick={() => void deleteAll()}>
                Clear all data
              </Button>
            </>
          }
        >
          <p class="confirm-body">
            Deadlines come back the next time you browse Crowdmark, and grades when you reopen each graded assessment.
            Old receipts, your course weights and edited marks are gone for good.
          </p>
        </Modal>
      )}
    </main>
  );
}
