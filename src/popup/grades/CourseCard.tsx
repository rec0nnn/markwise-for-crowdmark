// One course: running average, assessments with categories and edits, scheme editor, calculator.

import { useEffect, useState } from 'preact/hooks';
import type { CourseConfig, GradedAssessment } from '../../shared/types';
import {
  formatPercent,
  formatPoints,
  summarizeCourse,
  type CourseSummary,
  type EffectiveGrade,
} from '../../shared/grades/calc';
import { SortPanel } from './SortPanel';
import { Icon } from '../../shared/ui/components';
import {
  addAssessment,
  assignCategories,
  assignCategory,
  emptyConfig,
  removeAdded,
  setCategories,
  setOverride,
  totalWeight,
  updateAdded,
  type AddedFields,
} from '../../shared/grades/config';
import { AddedForm } from './AddedForm';
import { WeightsEditor } from './WeightsEditor';
import { FinalCalculator } from './FinalCalculator';
import { openSyllabusPage } from '../../shared/pages';

type Mode = 'view' | 'add' | 'weights' | 'delete' | 'sort';

export function courseNote(s: CourseSummary): string | null {
  if (s.all.length === 0) return 'No graded work recorded yet.';
  if (!s.weighted) return 'Total points so far. Add your syllabus weights for a weighted average.';
  const notes: string[] = [];
  if (s.currentPercent === null) notes.push('No category has grades yet.');
  else if (s.missingCategories.length > 0)
    notes.push(
      `Based on ${formatPoints(s.gradedWeightPercent)}% of your grade. No grades yet in ${s.missingCategories.join(', ')}.`,
    );
  const unsure = s.unassigned.filter((e) => !e.excluded && !e.categoryNotCounted).length;
  if (unsure > 0) notes.push(`${unsure} couldn't be sorted into a category, so ${unsure === 1 ? "it isn't" : "they aren't"} counted. Pick one for ${unsure === 1 ? 'it' : 'them'} below.`);
  const total = totalWeight(s.categories);
  if (Math.abs(total - 100) > 1e-9) notes.push(`Weights add up to ${formatPoints(total)}%.`);
  return notes.length > 0 ? notes.join(' ') : null;
}

function OverrideEditor(props: { e: EffectiveGrade; onSave: (score: number | null, outOf: number | null, excluded: boolean) => void; onClose: () => void }) {
  const { e } = props;
  const [score, setScore] = useState(String(e.score));
  const [outOf, setOutOf] = useState(String(e.outOf));
  const [excluded, setExcluded] = useState(e.excluded);
  const s = Number(score);
  const o = Number(outOf);
  const valid = score.trim() !== '' && outOf.trim() !== '' && s >= 0 && o > 0 && Number.isFinite(s) && Number.isFinite(o);
  return (
    <form
      class="gt-override"
      onSubmit={(ev) => {
        ev.preventDefault();
        if (!valid) return;
        props.onSave(s === e.recordedScore ? null : s, o === e.recordedOutOf ? null : o, excluded);
        props.onClose();
      }}
    >
      <label>
        Mark{' '}
        <input type="number" min={0} step="any" value={score} aria-label="Score" onInput={(ev) => setScore(ev.currentTarget.value)} />
      </label>
      <label>
        /{' '}
        <input type="number" min={0} step="any" value={outOf} aria-label="Out of" onInput={(ev) => setOutOf(ev.currentTarget.value)} />
      </label>
      <label class="gt-check">
        <input type="checkbox" checked={excluded} onChange={(ev) => setExcluded(ev.currentTarget.checked)} /> Leave out
      </label>
      <span class="gt-hint">Crowdmark: {formatPoints(e.recordedScore)}/{formatPoints(e.recordedOutOf)}. For a remark or a what-if.</span>
      <div class="gt-actions">
        <button type="submit" class="gt-btn gt-primary" disabled={!valid}>
          Save
        </button>
        {(e.overridden || e.excluded) && (
          <button
            type="button"
            class="gt-btn"
            onClick={() => {
              props.onSave(null, null, false);
              props.onClose();
            }}
          >
            Use Crowdmark's mark
          </button>
        )}
        <button type="button" class="gt-btn" onClick={props.onClose}>
          Cancel
        </button>
      </div>
    </form>
  );
}

const AUTO = '\u0000auto';
const NOT_COUNTED = '\u0000none';

/** The select's value: the student's choice, or Auto when Markwise sorted (or couldn't sort) it. */
function chosen(e: EffectiveGrade): string {
  if (e.categoryNotCounted) return NOT_COUNTED;
  if (e.categoryGuessed || e.category === null) return AUTO;
  return e.category;
}

function AssessmentRow(props: {
  e: EffectiveGrade;
  categories: string[];
  onAssign: (category: string | null) => void;
  onOverride: (score: number | null, outOf: number | null, excluded: boolean) => void;
  /** For one the student added: change it, or remove it. */
  onUpdate: (fields: AddedFields, excluded: boolean) => void;
  onRemove: () => void;
}) {
  const { e } = props;
  const [editing, setEditing] = useState(false);
  const muted = e.dropped || e.excluded;
  return (
    <li class={`gt-item${muted ? ' gt-muted' : ''}${e.overridden ? ' gt-edited' : ''}`}>
      <div class="gt-item-line">
        {e.added ? (
          <span class="gt-item-title" title={e.title}>
            {e.title}
          </span>
        ) : (
          <a class="gt-item-title" href={e.url} target="_blank" rel="noreferrer" title={e.title}>
            {e.title}
          </a>
        )}
        {props.categories.length > 0 && (
          <select
            class={`gt-cat${e.categoryGuessed ? ' gt-cat-auto' : ''}`}
            aria-label={`Category for ${e.title}`}
            title={
              e.categoryGuessed
                ? 'Sorted automatically from the title. Pick a category to change it.'
                : 'Your choice. Pick "Auto" to let Markwise sort it.'
            }
            value={chosen(e)}
            onChange={(ev) => {
              const v = ev.currentTarget.value;
              props.onAssign(v === AUTO ? null : v === NOT_COUNTED ? '' : v);
            }}
          >
            <option value={AUTO}>{e.suggestedCategory ? `Auto: ${e.suggestedCategory}` : 'Auto: not sure'}</option>
            {props.categories.map((c) => (
              <option value={c} key={c}>
                {c}
              </option>
            ))}
            <option value={NOT_COUNTED}>Not counted</option>
          </select>
        )}
        <button
          type="button"
          class="gt-score"
          title="Edit this mark"
          aria-label={`Edit mark for ${e.title}`}
          onClick={() => setEditing((v) => !v)}
        >
          {e.overridden && (
            <s class="gt-recorded" title="Mark on Crowdmark">
              {formatPoints(e.recordedScore)}/{formatPoints(e.recordedOutOf)}
            </s>
          )}
          <span>
            {formatPoints(e.score)}/{formatPoints(e.outOf)}
          </span>
          <span class="gt-pct">{formatPercent(e.percent)}</span>
        </button>
      </div>
      {(e.added || e.overridden || e.dropped || e.excluded) && (
        <div class="gt-chips">
          {e.added && <span class="gt-chip">Added by you</span>}
          {e.overridden && <span class="gt-chip gt-chip-edited">Edited by you</span>}
          {e.dropped && <span class="gt-chip">Dropped (lowest)</span>}
          {e.excluded && <span class="gt-chip">Left out</span>}
        </div>
      )}
      {e.alsoOnCrowdmark && !e.excluded && (
        <p class="gt-hint">
          Crowdmark has a mark with this name too, so it may be counted twice.{' '}
          <button type="button" class="link" onClick={props.onRemove}>
            Remove mine
          </button>
        </p>
      )}
      {editing && !e.added && <OverrideEditor e={e} onSave={props.onOverride} onClose={() => setEditing(false)} />}
      {editing && e.added && (
        <AddedForm
          initial={e}
          categories={[]}
          onSave={(fields, _category, excluded) => props.onUpdate(fields, excluded)}
          onRemove={props.onRemove}
          onClose={() => setEditing(false)}
        />
      )}
    </li>
  );
}

export function CourseCard(props: {
  course: string;
  name: string;
  grades: GradedAssessment[];
  config: CourseConfig | undefined;
  onSave: (config: CourseConfig) => void;
  onDelete: () => void;
  defaultOpen?: boolean;
}) {
  const [mode, setMode] = useState<Mode>('view');
  const [open, setOpen] = useState(props.defaultOpen ?? false);
  const summary = summarizeCourse(props.course, props.grades, props.config);
  const config = props.config ?? emptyConfig(props.course);
  const note = courseNote(summary);

  // The weights editor copies the categories when it opens. If they are then saved elsewhere (the
  // syllabus page), close it: it would show the old weights, and its Save would overwrite the new.
  const savedCategories = JSON.stringify(config.categories);
  useEffect(() => setMode((m) => (m === 'weights' ? 'view' : m)), [savedCategories]);

  const categoryNames = summary.categories.map((c) => c.name);
  const addedCount = summary.all.filter((e) => e.added).length;
  const edits = summary.all.filter((e) => e.overridden || e.excluded).length;

  return (
    <article class="gt-card" aria-label={props.name}>
      <button type="button" class="gt-card-head" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <span class="gt-card-name">{props.name}</span>
        <span class="gt-card-avg">{formatPercent(summary.currentPercent)}</span>
        <Icon name="chevron" class="gt-card-arrow" />
      </button>
      {note && <p class="gt-note">{note}</p>}
      {edits > 0 && (
        <p class="gt-note gt-note-edited">
          Includes {edits} mark{edits === 1 ? '' : 's'} you edited.
        </p>
      )}

      {open && mode === 'add' && (
        <AddedForm
          categories={categoryNames}
          onSave={(fields, category) =>
            props.onSave(
              addAssessment(
                config,
                { ...fields, id: `added:${crypto.randomUUID()}`, addedAt: new Date().toISOString() },
                category,
              ),
            )
          }
          onClose={() => setMode('view')}
        />
      )}

      {open && mode === 'weights' && (
        <WeightsEditor
          initial={config.categories}
          onCancel={() => setMode('view')}
          onImport={() => openSyllabusPage({ course: props.course })}
          onSave={(cats, renames) => {
            props.onSave(setCategories(config, cats, renames));
            setMode('view');
          }}
        />
      )}

      {open && mode === 'sort' && (
        <SortPanel
          items={summary.all}
          categories={categoryNames}
          onMove={(ids, target) => props.onSave(assignCategories(config, ids, target))}
          onDone={() => setMode('view')}
        />
      )}

      {open && mode === 'delete' && (
        <div class="gt-confirm" role="alertdialog" aria-label="Delete course">
          <p>
            Delete {props.name} from Markwise: your weights, categories and edited marks
            {addedCount > 0 && `, the ${addedCount} assignment${addedCount === 1 ? '' : 's'} you added`}
            {props.grades.length > 0 &&
              `, and ${props.grades.length} recorded grade${props.grades.length === 1 ? '' : 's'} with their grader comments`}
            ? {props.grades.length > 0 && 'Opening a graded assessment on Crowdmark again records it again.'}
          </p>
          <div class="gt-actions">
            <button
              type="button"
              class="gt-btn gt-danger"
              onClick={() => {
                props.onDelete();
                setMode('view');
              }}
            >
              Delete
            </button>
            <button type="button" class="gt-btn" onClick={() => setMode('view')}>
              Cancel
            </button>
          </div>
        </div>
      )}

      {open && mode === 'view' && (
        <div class="gt-card-body">
          {summary.weighted && (
            <ul class="gt-cats">
              {summary.categories.map((c) => (
                <li key={c.name}>
                  <span>
                    {c.name} <span class="gt-hint">{formatPoints(c.weightPercent)}%{c.dropLowest > 0 ? `, drop ${c.dropLowest}` : ''}</span>
                  </span>
                  <span>{formatPercent(c.percent)}</span>
                </li>
              ))}
            </ul>
          )}

          {summary.all.length > 0 && (
            <ul class="gt-items">
              {summary.all.map((e) => (
                <AssessmentRow
                  key={e.assessmentId}
                  e={e}
                  categories={categoryNames}
                  onAssign={(cat) => props.onSave(assignCategory(config, e.assessmentId, cat))}
                  onOverride={(score, outOf, excluded) =>
                    props.onSave(
                      setOverride(config, e.assessmentId, {
                        ...(score !== null ? { score } : {}),
                        ...(outOf !== null ? { outOf } : {}),
                        excluded,
                      }),
                    )
                  }
                  onUpdate={(fields, excluded) =>
                    props.onSave(setOverride(updateAdded(config, e.assessmentId, fields), e.assessmentId, { excluded }))
                  }
                  onRemove={() => props.onSave(removeAdded(config, e.assessmentId))}
                />
              ))}
            </ul>
          )}

          {summary.weighted && summary.all.length > 0 && <FinalCalculator summary={summary} />}

          <div class="gt-actions">
            <button type="button" class="gt-btn" onClick={() => setMode('add')}>
              Add assignment
            </button>
            <button type="button" class="gt-btn" onClick={() => setMode('weights')}>
              {summary.categories.length > 0 ? 'Edit weights' : 'Add weights'}
            </button>
            {categoryNames.length > 0 && summary.all.length > 1 && (
              <button type="button" class="gt-btn" onClick={() => setMode('sort')}>
                Sort several
              </button>
            )}
            <button type="button" class="gt-btn" onClick={() => setMode('delete')}>
              Delete course
            </button>
          </div>
        </div>
      )}
    </article>
  );
}
