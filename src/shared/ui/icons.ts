// Status icons as SVG markup strings, so both the Preact components and the vanilla-DOM panels on
// Crowdmark can use them. 16×16 grid, stroke = currentColor, decorative (aria-hidden): the text next
// to an icon always says the same thing.

const svg = (body: string) =>
  `<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${body}</svg>`;

export const ICONS = {
  /** Overdue / failed: circle with an exclamation mark. */
  danger: svg('<circle cx="8" cy="8" r="6.5"/><path d="M8 4.6v4"/><path d="M8 11.2v.2"/>'),
  /** Due soon / needs a look: triangle with an exclamation mark. */
  warning: svg('<path d="M8 2.2 14.3 13.3H1.7Z"/><path d="M8 6.6v3"/><path d="M8 11.6v.2"/>'),
  /** Submitted / processed: check in a circle. */
  success: svg('<circle cx="8" cy="8" r="6.5"/><path d="m5.2 8.2 1.9 1.9 3.8-4"/>'),
  /** Neutral time. */
  clock: svg('<circle cx="8" cy="8" r="6.5"/><path d="M8 4.6V8l2.3 1.4"/>'),
  /** Info / couldn't confirm. */
  info: svg('<circle cx="8" cy="8" r="6.5"/><path d="M8 7.4v4"/><path d="M8 4.8v.2"/>'),
  /** In progress (static: no spinning, respects reduced motion by default). */
  pending: svg('<circle cx="8" cy="8" r="6.5" stroke-dasharray="2.4 2.4"/>'),
  close: svg('<path d="m4.5 4.5 7 7M11.5 4.5l-7 7"/>'),
  chevron: svg('<path d="m6 4 4 4-4 4"/>'),
} as const;

export type IconName = keyof typeof ICONS;
