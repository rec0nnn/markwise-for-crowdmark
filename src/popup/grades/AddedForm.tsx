// Form for an assessment the student types in: adding one (with its category), or editing one
// already in the list (its category is picked in the row, as for every other assessment).

import { useState } from 'preact/hooks';
import { validateAdded, type AddedFields } from '../../shared/grades/config';

const num = (s: string) => (s.trim() === '' ? NaN : Number(s));

export function AddedForm(props: {
  /** Given when editing. */
  initial?: AddedFields & { excluded: boolean };
  /** Categories to choose from. Empty when editing, or when the course has none. */
  categories: string[];
  onSave: (fields: AddedFields, category: string | null, excluded: boolean) => void;
  onRemove?: () => void;
  onClose: () => void;
}) {
  const { initial } = props;
  const [title, setTitle] = useState(initial?.title ?? '');
  const [score, setScore] = useState(initial ? String(initial.score) : '');
  const [outOf, setOutOf] = useState(initial ? String(initial.outOf) : '100');
  const [category, setCategory] = useState('');
  const [excluded, setExcluded] = useState(initial?.excluded ?? false);
  const [tried, setTried] = useState(false);

  const fields: AddedFields = { title: title.trim(), score: num(score), outOf: num(outOf) };
  const problems = validateAdded(fields);
  if (props.categories.length > 0 && !category) problems.push('Choose a category.');

  return (
    <form
      class="gt-added-form"
      noValidate
      onSubmit={(ev) => {
        ev.preventDefault();
        setTried(true);
        if (problems.length > 0) return;
        props.onSave(fields, category || null, excluded);
        props.onClose();
      }}
    >
      <label class="gt-field">
        <span>Name</span>
        <input type="text" aria-label="Name" maxLength={120} value={title} onInput={(ev) => setTitle(ev.currentTarget.value)} />
      </label>
      <div class="gt-field">
        <span>Mark</span>
        <span class="gt-mark">
          <input type="number" min={0} step="any" aria-label="Score" value={score} onInput={(ev) => setScore(ev.currentTarget.value)} />
          /
          <input type="number" min={0} step="any" aria-label="Out of" value={outOf} onInput={(ev) => setOutOf(ev.currentTarget.value)} />
        </span>
      </div>
      {props.categories.length > 0 && (
        <label class="gt-field">
          <span>Category</span>
          <select aria-label="Category" value={category} onChange={(ev) => setCategory(ev.currentTarget.value)}>
            <option value="">Choose a category…</option>
            {props.categories.map((c) => (
              <option value={c} key={c}>
                {c}
              </option>
            ))}
          </select>
        </label>
      )}
      {initial && (
        <label class="gt-check">
          <input type="checkbox" checked={excluded} onChange={(ev) => setExcluded(ev.currentTarget.checked)} /> Leave out
        </label>
      )}
      {tried && problems.length > 0 && (
        <ul class="gt-problems" role="alert">
          {problems.map((m) => (
            <li key={m}>{m}</li>
          ))}
        </ul>
      )}
      <div class="gt-actions">
        <button type="submit" class="gt-btn gt-primary">
          {initial ? 'Save' : 'Add'}
        </button>
        {props.onRemove && (
          <button type="button" class="gt-btn gt-danger" onClick={props.onRemove}>
            Remove
          </button>
        )}
        <button type="button" class="gt-btn" onClick={props.onClose}>
          Cancel
        </button>
      </div>
    </form>
  );
}
