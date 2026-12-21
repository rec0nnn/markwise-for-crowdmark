// "What do I need on the final?"

import { useState } from 'preact/hooks';
import { formatPercent, neededOnCategory, type CourseSummary } from '../../shared/grades/calc';

export function FinalCalculator({ summary }: { summary: CourseSummary }) {
  const options = summary.categories.filter((c) => c.percent === null && c.weightPercent > 0);
  const guess = options.find((c) => /final|exam/i.test(c.name)) ?? options[options.length - 1];
  const [category, setCategory] = useState(guess?.name ?? '');
  const [target, setTarget] = useState('80');

  if (!summary.weighted) return null;
  if (options.length === 0) {
    return <p class="gt-hint">Every category has grades, so there is nothing left to plan for.</p>;
  }
  const chosen = options.some((c) => c.name === category) ? category : guess!.name;
  const t = target.trim() === '' ? NaN : Number(target);
  const r = neededOnCategory(summary, chosen, t);

  let text: string;
  let cls = '';
  switch (r.kind) {
    case 'reachable':
      text = `You need ${formatPercent(r.needed)} on ${chosen}.`;
      break;
    case 'secured':
      text = `You'd finish at ${formatPercent(r.atZero)} or more even with 0% on ${chosen}.`;
      cls = 'gt-good';
      break;
    case 'unreachable':
      text = `Not reachable: you'd need ${formatPercent(r.needed)}. With 100% on ${chosen} you'd finish at ${formatPercent(r.atFull)}.`;
      cls = 'gt-warn';
      break;
    default:
      text = 'Enter a target of 0 or more.';
  }

  return (
    <div class="gt-calc">
      <div class="gt-calc-inputs">
        <label>
          To finish with{' '}
          <input
            type="number"
            min={0}
            max={100}
            step="any"
            value={target}
            aria-label="Target final grade percent"
            onInput={(e) => setTarget(e.currentTarget.value)}
          />
          %
        </label>
        {options.length > 1 && (
          <label>
            {' '}on{' '}
            <select value={chosen} onChange={(e) => setCategory(e.currentTarget.value)}>
              {options.map((c) => (
                <option value={c.name} key={c.name}>
                  {c.name} ({c.weightPercent}%)
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      <p class={`gt-calc-result ${cls}`} aria-live="polite">
        {text}
      </p>
      {summary.missingCategories.length > 1 && (
        <p class="gt-hint">Other categories without grades are left out of this estimate.</p>
      )}
    </div>
  );
}
