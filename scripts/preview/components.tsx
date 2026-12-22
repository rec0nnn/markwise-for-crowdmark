// Dev-only component sheet: the side panel and every component state, light and dark side by side.
// Not part of the extension build (no vite.config input points here).
//   npm run preview:ui  →  http://localhost:5174/components.html

import { render } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import '../../src/shared/ui/tokens.css';
import '../../src/shared/ui/components.css';
import './components-preview.css';
import {
  Button,
  EmptyState,
  Figure,
  MarkwiseLabel,
  Modal,
  Notice,
  Plate,
  Row,
  Rows,
  SectionHeading,
  StatusLabel,
  Tabs,
} from '../../src/shared/ui/components';
import { SHADOW_CSS } from '../../src/shared/ui/shadow';
import { ICONS } from '../../src/shared/ui/icons';

type Mode = 'light' | 'dark';
const SWATCHES = ['bg', 'raised', 'text', 'text-2', 'border', 'border-control', 'danger', 'warning', 'success'];

/** The side panel at 360px with sample coursework (sample data, not real deadlines). */
function Panel({ mode }: { mode: Mode }) {
  const [tab, setTab] = useState<'deadlines' | 'grades' | 'study'>('deadlines');
  const [showDone, setShowDone] = useState(false);
  return (
    <div class="pv-panel">
      <div class="pv-bar">
        <p class="pv-wordmark">Markwise</p>
        <span class="pv-sync">
          Synced <Figure>4 min</Figure> ago
        </span>
      </div>
      <Tabs
        tabs={[
          { id: 'deadlines', label: 'Deadlines' },
          { id: 'grades', label: 'Grades' },
          { id: 'study', label: 'Study' },
        ]}
        selected={tab}
        onSelect={setTab}
        label="Markwise"
        idPrefix={`p-${mode}`}
      />
      <div id={`p-${mode}-panel`} role="tabpanel" aria-labelledby={`p-${mode}-${tab}`}>
        <div class="pv-plate">
          <Plate
            label="Next deadline"
            href="#"
            figure="4 h 12 min"
            status={<StatusLabel tone="danger">Due tonight</StatusLabel>}
            title="Lab 4: Recursion on lists"
            sub="CS 135"
            detail="Tue Dec 22, 11:59 pm"
          />
        </div>
        <SectionHeading tone="danger" count={1}>
          Overdue
        </SectionHeading>
        <Rows>
          <Row
            href="#"
            title="Assignment 6"
            sub="MATH 135"
            end={<StatusLabel tone="danger"><Figure>2 h</Figure> late</StatusLabel>}
            hint="Due Mon Dec 21, 9:00 pm"
          />
        </Rows>
        <SectionHeading count={2}>This week</SectionHeading>
        <Rows>
          <Row
            href="#"
            title="Problem set 9: Oscillations and the long title that wraps"
            sub="PHYS 121 Mechanics, a course name long enough to wrap"
            end={<StatusLabel tone="warning">in <Figure>1 d 6 h</Figure></StatusLabel>}
            hint="Due Wed Dec 23, 6:00 pm"
          />
          <Row href="#" title="Quiz 5" sub="STAT 230" end={<StatusLabel tone="neutral">in <Figure>4 d</Figure></StatusLabel>} hint="Due Sat Dec 26, 11:59 pm" />
        </Rows>
        <SectionHeading
          count={1}
          collapsed={!showDone}
          action={
            <Button variant="quiet" aria-expanded={showDone} onClick={() => setShowDone(!showDone)}>
              {showDone ? 'Hide' : 'Show'}
            </Button>
          }
        >
          Submitted
        </SectionHeading>
        {showDone && (
          <Rows>
            <Row href="#" muted title="Assignment 5" sub="MATH 135" end={<StatusLabel tone="success">Submitted</StatusLabel>} />
          </Rows>
        )}
      </div>
      <div class="pv-foot">
        <span>
          Last synced <Figure>12:04 am</Figure>
        </span>
        <span>Not affiliated with Crowdmark</span>
      </div>
    </div>
  );
}

function Sheet({ mode }: { mode: Mode }) {
  const [open, setOpen] = useState(false);
  return (
    <div class="pv-col mw-root" data-mode={mode}>
      <h1>{mode === 'light' ? 'Light' : 'Dark'}</h1>
      <Panel mode={mode} />

      <h2>Panel states</h2>
      <div class="pv-stack">
        <div class="pv-panel">
          <EmptyState
            title="Open Crowdmark to load your deadlines"
            body="Markwise reads your course pages as you browse them. Nothing leaves this browser."
            action={<Button variant="primary">Open Crowdmark</Button>}
          />
        </div>
        <div class="pv-panel">
          <EmptyState title="Nothing due" body="Every deadline Markwise has seen is submitted." />
        </div>
        <Notice
          tone="warning"
          title="Last synced 2 days ago"
          actions={<Button>Open Crowdmark</Button>}
        >
          Deadlines may have changed. Open your course list to refresh them.
        </Notice>
        <Notice tone="danger" title="Markwise couldn't read your course list" live="assertive" actions={<Button>Open Crowdmark</Button>}>
          Crowdmark may have changed its page. Check your deadlines on Crowdmark directly until Markwise is updated.
        </Notice>
      </div>

      <h2>Receipt on the assessment page</h2>
      <div class="pv-stack">
        <Notice tone="success" title="Submitted and processed at 11:42 pm" live="polite">
          Crowdmark has pages for all 6 questions.
        </Notice>
        <Notice icon="pending" title="Crowdmark is processing your submission" live="polite">
          This usually takes a minute. You can leave this page.
        </Notice>
        <Notice tone="danger" title="Upload failed at 11:40 pm" live="assertive" actions={<Button variant="primary">Check my questions</Button>}>
          Crowdmark didn't keep your pages. Check every question has its pages, then submit again.
        </Notice>
        <Notice tone="warning" title="Markwise couldn't confirm this submission" actions={<Button>Open submission log</Button>}>
          Check Crowdmark's submission log before the deadline.
        </Notice>
      </div>

      <h2>Buttons</h2>
      <div class="pv-row">
        {(['default', 'is-hover', 'is-focus', 'is-active'] as const).map((s) => (
          <figure class="pv-state" key={s}>
            <Button variant="primary" class={s === 'default' ? undefined : s}>
              Go back and fix
            </Button>
            <figcaption>{s.replace('is-', '')}</figcaption>
          </figure>
        ))}
        <figure class="pv-state">
          <Button variant="primary" disabled>
            Go back and fix
          </Button>
          <figcaption>disabled</figcaption>
        </figure>
        <figure class="pv-state">
          <Button variant="primary" aria-busy="true">
            Checking pages
          </Button>
          <figcaption>loading</figcaption>
        </figure>
      </div>
      <div class="pv-row">
        {(['default', 'is-hover', 'is-focus', 'is-active'] as const).map((s) => (
          <figure class="pv-state" key={s}>
            <Button class={s === 'default' ? undefined : s}>Submit anyway</Button>
            <figcaption>{s.replace('is-', '')}</figcaption>
          </figure>
        ))}
        <figure class="pv-state">
          <Button variant="quiet">Settings</Button>
          <figcaption>quiet</figcaption>
        </figure>
      </div>

      <h2>Status</h2>
      <div class="pv-row">
        <StatusLabel tone="danger">
          <Figure>2 h</Figure> late
        </StatusLabel>
        <StatusLabel tone="danger">
          in <Figure>5 h</Figure>
        </StatusLabel>
        <StatusLabel tone="warning">
          in <Figure>1 d 6 h</Figure>
        </StatusLabel>
        <StatusLabel tone="success">Submitted</StatusLabel>
        <StatusLabel tone="neutral">
          in <Figure>5 d</Figure>
        </StatusLabel>
        <StatusLabel tone="neutral" icon="pending">
          Processing
        </StatusLabel>
      </div>

      <h2>Controls</h2>
      <div class="pv-row">
        <input type="checkbox" role="switch" class="mw-switch" checked aria-label="Reminders on" />
        <input type="checkbox" role="switch" class="mw-switch" aria-label="Reminders off" />
        <input type="checkbox" role="switch" class="mw-switch" disabled aria-label="Unavailable" />
        <select class="mw-select" aria-label="Course">
          <option>MATH 135</option>
          <option>CS 135</option>
        </select>
        <input class="mw-input" placeholder="Paste a course outline link" aria-label="Course outline link" />
        <input class="mw-input is-focus" value="Focused" aria-label="Focused example" />
        <input class="mw-input" aria-invalid="true" value="Not a link" aria-label="Invalid example" />
      </div>

      <h2>Submission Guard</h2>
      <div class="pv-modal-frame">
        <Modal
          title="2 things to check"
          intro="You can still submit."
          onClose={() => {}}
          footer={
            <>
              <Button>Submit anyway</Button>
              <Button variant="primary">Go back and fix</Button>
            </>
          }
        >
          <Rows>
            <Row title="Question 3 is empty" sub="Add its pages, or leave it blank on purpose." />
            <Row title="Page 2 of w7.pdf looks blank" sub="Over 99% of the page is white. Remove it or rescan." />
          </Rows>
        </Modal>
      </div>
      <div class="pv-row">
        <Button onClick={() => setOpen(true)}>Open a live dialog</Button>
        <MarkwiseLabel />
      </div>
      {open && (
        <Modal
          title="1 thing to check"
          intro="You can still submit."
          onClose={() => setOpen(false)}
          footer={
            <>
              <Button onClick={() => setOpen(false)}>Submit anyway</Button>
              <Button variant="primary" onClick={() => setOpen(false)}>
                Go back and fix
              </Button>
            </>
          }
        >
          <Rows>
            <Row title="Question 4 is empty" sub="Add its pages, or leave it blank on purpose." />
          </Rows>
        </Modal>
      )}

      <h2>Tokens</h2>
      <div class="pv-swatches">
        {SWATCHES.map((s) => (
          <figure key={s}>
            <i style={{ background: `var(--${s})` }} />
            <figcaption>{s}</figcaption>
          </figure>
        ))}
      </div>

      {mode === 'light' && (
        <>
          <h2>Inside a shadow root on Crowdmark</h2>
          <ShadowSample />
        </>
      )}
    </div>
  );
}

function ShadowSample() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const host = ref.current!;
    if (host.shadowRoot) return;
    const root = host.attachShadow({ mode: 'open' });
    root.innerHTML = `<style>${SHADOW_CSS}</style>
      <div class="mw-root">
        <div class="mw-notice mw-notice--success" role="status">
          <span class="mw-notice__icon">${ICONS.success}</span>
          <div class="mw-notice__main"><p class="mw-notice__title">Submitted and processed at 11:42 pm</p>
          <p class="mw-notice__body">Crowdmark has pages for all 6 questions.</p></div>
        </div>
        <p><span class="mw-label">Markwise</span></p>
      </div>`;
  }, []);
  return <div ref={ref} />;
}

render(
  <div class="pv-cols">
    <Sheet mode="light" />
    <Sheet mode="dark" />
  </div>,
  document.getElementById('app')!,
);
