// Sorting many assessments at once: tick them (or a whole series like "W…" or "Quiz…"), pick a
// category, Move. Owner: Agent C.

import { useState } from 'preact/hooks';
import type { AssessmentId } from '../../shared/types';
import type { EffectiveGrade } from '../../shared/grades/calc';
import { seriesKey } from '../../shared/grades/categorize';

const AUTO = '\u0000auto';
const NOT_COUNTED = '\u0000none';

/** What Move does: a category name, '' for not counted, or null to hand back to the automatic guess. */
export type SortTarget = string | '' | null;

export interface Series {
  key: string;
  label: string;
  ids: AssessmentId[];
}

/** Series with at least two assessments, biggest first: "W…" (10), "Quiz…" (10). */
export function seriesOf(items: EffectiveGrade[]): Series[] {
  const groups = new Map<string, AssessmentId[]>();
  for (const e of items) {
    const key = seriesKey(e.title);
    if (!key) continue;
    groups.set(key, [...(groups.get(key) ?? []), e.assessmentId]);
  }
  return [...groups.entries()]
    .filter(([, ids]) => ids.length >= 2)
    .map(([key, ids]) => ({ key, label: `${key.charAt(0).toUpperCase()}${key.slice(1)}…`, ids }))
    .sort((a, b) => b.ids.length - a.ids.length || a.label.localeCompare(b.label));
}

function currentLabel(e: EffectiveGrade): string {
  if (e.categoryNotCounted) return 'Not counted';
  if (e.category === null) return 'Not sorted';
  return e.categoryGuessed ? `${e.category} (auto)` : e.category;
}

export function SortPanel(props: {
  items: EffectiveGrade[];
  categories: string[];
  onMove: (ids: AssessmentId[], target: SortTarget) => void;
  onDone: () => void;
}) {
  const [selected, setSelected] = useState<Set<AssessmentId>>(new Set());
  const [last, setLast] = useState<number | null>(null);
  const [target, setTarget] = useState<string>(props.categories[0] ?? AUTO);
  const [status, setStatus] = useState('');
  const ids = props.items.map((e) => e.assessmentId);
  const series = seriesOf(props.items);
  const unsorted = props.items.filter((e) => e.category === null && !e.categoryNotCounted).map((e) => e.assessmentId);

  const toggleAll = (list: AssessmentId[]) => {
    const allOn = list.length > 0 && list.every((id) => selected.has(id));
    const next = new Set(selected);
    for (const id of list) {
      if (allOn) next.delete(id);
      else next.add(id);
    }
    setSelected(next);
    setStatus('');
  };

  const onRow = (i: number, shift: boolean) => {
    const next = new Set(selected);
    const id = ids[i]!;
    const on = !next.has(id);
    // Shift-click ticks (or unticks) every row between the last one clicked and this one.
    const [from, to] = shift && last !== null ? [Math.min(last, i), Math.max(last, i)] : [i, i];
    for (let k = from; k <= to; k++) {
      if (on) next.add(ids[k]!);
      else next.delete(ids[k]!);
    }
    setSelected(next);
    setLast(i);
    setStatus('');
  };

  const move = () => {
    const chosen = ids.filter((id) => selected.has(id));
    if (!chosen.length) return;
    const value: SortTarget = target === AUTO ? null : target === NOT_COUNTED ? '' : target;
    props.onMove(chosen, value);
    const where = value === null ? 'automatic sorting' : value === '' ? 'Not counted' : value;
    setStatus(`Moved ${chosen.length} to ${where}.`);
    setSelected(new Set());
    setLast(null);
  };

  const chip = (label: string, list: AssessmentId[], title?: string) => {
    const on = list.length > 0 && list.every((id) => selected.has(id));
    return (
      <button type="button" class={`gt-pick${on ? ' gt-pick-on' : ''}`} aria-pressed={on} title={title} onClick={() => toggleAll(list)} key={label}>
        {label} <span class="gt-hint">{list.length}</span>
      </button>
    );
  };

  return (
    <div class="gt-sort" role="group" aria-label="Sort assessments into categories">
      <div class="gt-picks">
        <span class="gt-hint">Select:</span>
        {chip('All', ids)}
        {unsorted.length > 0 && chip('Not sorted', unsorted)}
        {series.map((s) => chip(s.label, s.ids, `Every assessment titled like ${s.label}`))}
      </div>

      <ul class="gt-sort-list">
        {props.items.map((e, i) => (
          <li key={e.assessmentId}>
            <label class="gt-sort-row" title={e.title}>
              <input
                type="checkbox"
                checked={selected.has(e.assessmentId)}
                onClick={(ev) => onRow(i, ev.shiftKey)}
              />
              <span class="gt-sort-title">{e.title}</span>
              <span class={`gt-sort-cat${e.categoryGuessed || e.category === null ? ' gt-cat-auto' : ''}`}>{currentLabel(e)}</span>
            </label>
          </li>
        ))}
      </ul>
      <p class="gt-hint">Shift-click to tick a range.</p>

      <div class="gt-sort-bar">
        <span>
          Move <b>{selected.size}</b> to
        </span>
        <select aria-label="Category to move the selected assessments to" value={target} onChange={(ev) => setTarget(ev.currentTarget.value)}>
          {props.categories.map((c) => (
            <option value={c} key={c}>
              {c}
            </option>
          ))}
          <option value={AUTO}>Auto (sort from the title)</option>
          <option value={NOT_COUNTED}>Not counted</option>
        </select>
        <button type="button" class="gt-btn gt-primary" disabled={selected.size === 0} onClick={move}>
          Move
        </button>
        <button type="button" class="gt-btn" onClick={props.onDone}>
          Done
        </button>
      </div>
      {status && (
        <p class="gt-hint gt-good" role="status">
          {status}
        </p>
      )}
    </div>
  );
}
