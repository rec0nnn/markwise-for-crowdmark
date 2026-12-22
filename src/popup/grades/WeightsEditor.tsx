// Grading-scheme editor: categories, weight %, drop lowest. Filled in once from the syllabus.

import { useState } from 'preact/hooks';
import type { GradeCategory } from '../../shared/types';
import { totalWeight, validateCategories } from '../../shared/grades/config';
import { formatPoints } from '../../shared/grades/calc';

interface Row {
  key: number;
  /** Name when the editor opened, to carry assignments across a rename. Null for new rows. */
  original: string | null;
  name: string;
  weight: string;
  drop: string;
}

let nextKey = 1;
const toRow = (c: GradeCategory): Row => ({
  key: nextKey++,
  original: c.name,
  name: c.name,
  weight: String(c.weightPercent),
  drop: String(c.dropLowest),
});
const blank = (): Row => ({ key: nextKey++, original: null, name: '', weight: '', drop: '0' });

const num = (s: string) => (s.trim() === '' ? NaN : Number(s));

export function WeightsEditor(props: {
  initial: GradeCategory[];
  onSave: (categories: GradeCategory[], renames: Record<string, string>) => void;
  onCancel: () => void;
  /** Shown as "Read them from the syllabus" when given (the popup; not the syllabus page itself). */
  onImport?: () => void;
}) {
  const [rows, setRows] = useState<Row[]>(() =>
    props.initial.length > 0 ? props.initial.map(toRow) : [blank(), blank(), blank()],
  );
  const [tried, setTried] = useState(false);

  // Rows left completely blank are ignored, so the three starter rows don't block saving.
  const used = rows.filter((r) => r.name.trim() !== '' || r.weight.trim() !== '');
  const categories: GradeCategory[] = used.map((r) => ({
    name: r.name.trim(),
    weightPercent: num(r.weight),
    dropLowest: r.drop.trim() === '' ? 0 : num(r.drop),
  }));
  const problems = validateCategories(categories);
  const total = totalWeight(categories);

  const update = (key: number, patch: Partial<Row>) =>
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  const save = (e: Event) => {
    e.preventDefault();
    setTried(true);
    if (problems.length > 0) return;
    const renames: Record<string, string> = {};
    for (const r of used) if (r.original !== null && r.original !== r.name.trim()) renames[r.original] = r.name.trim();
    props.onSave(categories, renames);
  };

  return (
    <form class="gt-weights" onSubmit={save} noValidate>
      <p class="gt-hint">
        From your syllabus. Drop lowest = how many of the lowest marks in that category don't count.
        {props.onImport && (
          <>
            {' '}
            <button type="button" class="link gt-import" onClick={props.onImport}>
              Read them from the syllabus PDF
            </button>
          </>
        )}
      </p>
      <table>
        <thead>
          <tr>
            <th>Category</th>
            <th class="gt-num">Weight %</th>
            <th class="gt-num">Drop lowest</th>
            <th aria-label="Remove" />
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.key}>
              <td>
                <input
                  type="text"
                  aria-label={`Category ${i + 1} name`}
                  placeholder={['Assignments', 'Midterm', 'Final'][i] ?? 'Category'}
                  value={r.name}
                  maxLength={60}
                  onInput={(e) => update(r.key, { name: e.currentTarget.value })}
                />
              </td>
              <td class="gt-num">
                <input
                  type="number"
                  aria-label={`Category ${i + 1} weight percent`}
                  min={0}
                  max={100}
                  step="any"
                  value={r.weight}
                  onInput={(e) => update(r.key, { weight: e.currentTarget.value })}
                />
              </td>
              <td class="gt-num">
                <input
                  type="number"
                  aria-label={`Category ${i + 1} drop lowest`}
                  min={0}
                  step={1}
                  value={r.drop}
                  onInput={(e) => update(r.key, { drop: e.currentTarget.value })}
                />
              </td>
              <td>
                <button
                  type="button"
                  class="gt-icon"
                  title="Remove category"
                  aria-label={`Remove category ${i + 1}`}
                  onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))}
                >
                  ×
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <button type="button" class="link" onClick={() => setRows((rs) => [...rs, blank()])}>
        Add category
      </button>
      <p class={`gt-total${Math.abs(total - 100) > 1e-9 ? ' gt-warn' : ''}`}>
        Total {formatPoints(total)}%{Math.abs(total - 100) > 1e-9 && used.length > 0 ? ' (usually 100%)' : ''}
      </p>
      {tried && problems.length > 0 && (
        <ul class="gt-problems" role="alert">
          {[...new Set(problems.map((p) => p.message))].map((m) => (
            <li key={m}>{m}</li>
          ))}
        </ul>
      )}
      <div class="gt-actions">
        <button type="submit" class="gt-btn gt-primary">
          Save
        </button>
        <button type="button" class="gt-btn" onClick={props.onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}
