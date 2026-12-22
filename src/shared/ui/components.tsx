// Markwise's small Preact component set. Styles: components.css (values from tokens.css).
// Extension pages import both CSS files once in their main.tsx.

import type { ButtonHTMLAttributes, ComponentChildren } from 'preact';
import { useEffect, useId, useRef } from 'preact/hooks';
import { ICONS, type IconName } from './icons';

export type Tone = 'danger' | 'warning' | 'success' | 'neutral';

export function Icon({ name, class: cls }: { name: IconName; class?: string }) {
  return <span class={cls} style={{ display: 'inline-flex' }} dangerouslySetInnerHTML={{ __html: ICONS[name] }} />;
}

const TONE_ICON: Record<Tone, IconName> = { danger: 'danger', warning: 'warning', success: 'success', neutral: 'clock' };

// ---------- Button ----------

type ButtonProps = {
  variant?: 'primary' | 'secondary' | 'quiet';
  block?: boolean;
  children: ComponentChildren;
} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'class'> & { class?: string };

export function Button({ variant = 'secondary', block, children, class: cls, type, ...rest }: ButtonProps) {
  const classes = ['mw-btn', `mw-btn--${variant}`, block && 'mw-btn--block', cls].filter(Boolean).join(' ');
  return (
    <button type={(type as 'button' | 'submit') ?? 'button'} class={classes} {...rest}>
      {children}
    </button>
  );
}

// ---------- StatusLabel ----------

export function StatusLabel({ tone, children, icon }: { tone: Tone; children: ComponentChildren; icon?: IconName | false }) {
  return (
    <span class={`mw-status mw-status--${tone}`}>
      {icon !== false && <Icon name={icon ?? TONE_ICON[tone]} />}
      <span>{children}</span>
    </span>
  );
}

// ---------- Row ----------

export function Rows({ children, label }: { children: ComponentChildren; label?: string }) {
  return (
    <ul class="mw-rows" aria-label={label}>
      {children}
    </ul>
  );
}

type RowProps = {
  title: ComponentChildren;
  sub?: ComponentChildren;
  end?: ComponentChildren;
  /** Makes the whole row a link (opens in a new tab). */
  href?: string;
  /** Makes the whole row a button. */
  onClick?: () => void;
  /** Shown on hover (after a pause) and at once on keyboard focus, e.g. the exact due time. */
  hint?: string;
  muted?: boolean;
};

export function Row({ title, sub, end, href, onClick, hint, muted }: RowProps) {
  const hintId = useId();
  const described = hint ? hintId : undefined;
  const inner = (
    <>
      <span class="mw-row__main">
        <span class="mw-row__title">{title}</span>
        {sub && <span class="mw-row__sub">{sub}</span>}
      </span>
      {end && <span class="mw-row__end">{end}</span>}
    </>
  );
  return (
    <li class={`mw-row${muted ? ' mw-row--muted' : ''}`}>
      {href ? (
        <a class="mw-row__link" href={href} target="_blank" rel="noreferrer" aria-describedby={described}>
          {inner}
        </a>
      ) : onClick ? (
        <button type="button" class="mw-row__link" onClick={onClick} aria-describedby={described}>
          {inner}
        </button>
      ) : (
        <div class="mw-row__link">{inner}</div>
      )}
      {hint && (
        <span class="mw-row__hint" role="tooltip" id={hintId}>
          {hint}
        </span>
      )}
    </li>
  );
}

// ---------- SectionHeading ----------

export function SectionHeading({
  children,
  count,
  action,
  tone,
  id,
  level = 2,
  collapsed,
}: {
  children: ComponentChildren;
  count?: number;
  action?: ComponentChildren;
  tone?: 'danger';
  id?: string;
  level?: 2 | 3;
  /** The group below is hidden (e.g. Submitted, collapsed by default). */
  collapsed?: boolean;
}) {
  const Tag = level === 2 ? 'h2' : 'h3';
  return (
    <Tag class={`mw-section-heading${tone ? ` mw-section-heading--${tone}` : ''}${collapsed ? ' mw-section-heading--collapsed' : ''}`} id={id}>
      <span>{children}</span>
      {count !== undefined && <span class="mw-section-heading__count">{count}</span>}
      {action && <span class="mw-section-heading__action">{action}</span>}
    </Tag>
  );
}

// ---------- Tabs ----------

export interface TabItem<T extends string> {
  id: T;
  label: string;
}

/** WAI-ARIA tabs: arrow keys, Home and End move between tabs; the panel is rendered by the caller. */
export function Tabs<T extends string>({
  tabs,
  selected,
  onSelect,
  label,
  idPrefix = 'tab',
}: {
  tabs: readonly TabItem<T>[];
  selected: T;
  onSelect: (id: T) => void;
  label: string;
  idPrefix?: string;
}) {
  const onKey = (e: KeyboardEvent) => {
    const i = tabs.findIndex((t) => t.id === selected);
    const next =
      e.key === 'ArrowRight' ? (i + 1) % tabs.length
      : e.key === 'ArrowLeft' ? (i - 1 + tabs.length) % tabs.length
      : e.key === 'Home' ? 0
      : e.key === 'End' ? tabs.length - 1
      : -1;
    if (next < 0) return;
    e.preventDefault();
    onSelect(tabs[next]!.id);
    (e.currentTarget as HTMLElement).querySelector<HTMLElement>(`#${idPrefix}-${tabs[next]!.id}`)?.focus();
  };
  return (
    <div class="mw-tabs" role="tablist" aria-label={label} onKeyDown={onKey}>
      {tabs.map((t) => (
        <button
          type="button"
          role="tab"
          class="mw-tab"
          id={`${idPrefix}-${t.id}`}
          key={t.id}
          aria-selected={t.id === selected}
          aria-controls={`${idPrefix}-panel`}
          tabIndex={t.id === selected ? 0 : -1}
          onClick={() => onSelect(t.id)}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

// ---------- Modal ----------

const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * A dialog that traps focus, closes on Escape (calls onClose) and returns focus to whatever had it
 * when it opened. Clicking the scrim does not close it: closing should be a choice.
 */
export function Modal({
  title,
  intro,
  children,
  footer,
  onClose,
  label = true,
}: {
  title: string;
  intro?: ComponentChildren;
  children?: ComponentChildren;
  footer: ComponentChildren;
  onClose: () => void;
  /** Show the small "Markwise" label in the footer (on Crowdmark pages). */
  label?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const dialog = ref.current!;
    const first = dialog.querySelector<HTMLElement>('.mw-btn--primary') ?? dialog.querySelector<HTMLElement>(FOCUSABLE);
    first?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'Tab') {
        const items = [...dialog.querySelectorAll<HTMLElement>(FOCUSABLE)];
        if (items.length === 0) return;
        const active = (dialog.getRootNode() as Document | ShadowRoot).activeElement;
        const i = items.indexOf(active as HTMLElement);
        if (e.shiftKey && i <= 0) {
          e.preventDefault();
          items.at(-1)!.focus();
        } else if (!e.shiftKey && i === items.length - 1) {
          e.preventDefault();
          items[0]!.focus();
        }
      }
    };
    dialog.addEventListener('keydown', onKey);
    return () => {
      dialog.removeEventListener('keydown', onKey);
      opener?.focus?.();
    };
  }, []);
  return (
    <div class="mw-scrim">
      <div class="mw-modal" role="dialog" aria-modal="true" aria-labelledby="mw-modal-title" ref={ref}>
        <div class="mw-modal__head">
          <h2 class="mw-modal__title" id="mw-modal-title">
            {title}
          </h2>
          {intro && <p class="mw-modal__intro">{intro}</p>}
        </div>
        {children && <div class="mw-modal__body">{children}</div>}
        <div class="mw-modal__foot">
          {label && <MarkwiseLabel />}
          {footer}
        </div>
      </div>
    </div>
  );
}

// ---------- EmptyState ----------

export function EmptyState({ title, body, action }: { title: string; body?: ComponentChildren; action?: ComponentChildren }) {
  return (
    <div class="mw-empty">
      <p class="mw-empty__title">{title}</p>
      {body && <p class="mw-empty__body">{body}</p>}
      {action}
    </div>
  );
}

// ---------- Notice ----------

export function Notice({
  tone = 'neutral',
  title,
  children,
  actions,
  live,
  icon,
}: {
  tone?: Tone;
  title: ComponentChildren;
  children?: ComponentChildren;
  actions?: ComponentChildren;
  /** Announce changes to screen readers: "polite" for status, "assertive" for failures. */
  live?: 'polite' | 'assertive';
  icon?: IconName;
}) {
  return (
    <div
      class={`mw-notice${tone === 'neutral' ? '' : ` mw-notice--${tone}`}`}
      role={live === 'assertive' ? 'alert' : live ? 'status' : undefined}
    >
      <Icon name={icon ?? (tone === 'neutral' ? 'info' : TONE_ICON[tone])} class="mw-notice__icon" />
      <div class="mw-notice__main">
        <p class="mw-notice__title">{title}</p>
        {children && <p class="mw-notice__body">{children}</p>}
        {actions && <div class="mw-notice__actions">{actions}</div>}
      </div>
    </div>
  );
}

// ---------- "Markwise" label ----------

export function MarkwiseLabel() {
  return <span class="mw-label">Markwise</span>;
}

// ---------- Figure ----------

/** A time, count or grade in tabular numbers (in the system mono inside a plate). */
export function Figure({ children }: { children: ComponentChildren }) {
  return <span class="mw-figure">{children}</span>;
}

// ---------- Plate ----------

/**
 * The next deadline, set like a departure sign: an ink field (dark in both modes) holding the
 * countdown as the largest figure on the screen, the title under it, then the course and exact time.
 * The whole plate links to the assessment.
 */
export function Plate({
  figure,
  status,
  title,
  sub,
  detail,
  href,
  label,
}: {
  /** The countdown, e.g. "4 h 12 min". */
  figure: ComponentChildren;
  /** A StatusLabel when the deadline is near (never colour alone). */
  status?: ComponentChildren;
  title: ComponentChildren;
  sub?: ComponentChildren;
  /** Exact date and time, shown in full (not only on hover). */
  detail?: ComponentChildren;
  href?: string;
  /** Accessible name for the plate, e.g. "Next deadline". */
  label: string;
}) {
  const body = (
    <>
      <span class="mw-plate__top">
        <span class="mw-plate__figure">{figure}</span>
        {status}
      </span>
      <span class="mw-plate__title">{title}</span>
      {sub && <span class="mw-plate__sub">{sub}</span>}
      {detail && <span class="mw-plate__sub mw-figure">{detail}</span>}
    </>
  );
  return href ? (
    <a class="mw-plate" data-mode="dark" href={href} target="_blank" rel="noreferrer">
      <span class="mw-visually-hidden">{label}: </span>
      {body}
    </a>
  ) : (
    <section class="mw-plate" data-mode="dark" aria-label={label}>
      {body}
    </section>
  );
}
