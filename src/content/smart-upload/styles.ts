// Styles for the Smart Upload panel (inside its shadow root): the shared design system, light only
// like Crowdmark. z-index is one below the Guard's dialog so its check stays on top.

import { SHADOW_CSS } from '../../shared/ui/shadow';

export const CSS = `${SHADOW_CSS}
  * { box-sizing: border-box; }
  [hidden] { display: none !important; }
  .launcher, .panel { position: fixed; z-index: var(--z-panel);
    font: var(--weight) var(--text-md) / var(--leading) var(--font); color: var(--text); }

  /* Buttons: the shared look (.mw-btn), applied to the panel's plain buttons. */
  button { position: relative; display: inline-flex; align-items: center; justify-content: center; gap: var(--space-2);
    min-height: var(--control-height); padding: 0 var(--space-4); border: var(--rule-bar) solid var(--text);
    border-radius: var(--radius-control); background: var(--bg); color: var(--text);
    font: inherit; font-weight: var(--weight-strong); line-height: var(--leading-tight); cursor: pointer; }
  button:hover:not(:disabled) { background: var(--hover); }
  button:active:not(:disabled) { background: var(--press); transform: translateY(1px); }
  button:focus-visible, textarea:focus-visible { outline: var(--rule-bar) solid var(--focus); outline-offset: var(--rule-bar); }
  button:disabled { border-color: var(--border); background: var(--raised); color: var(--text-2); cursor: not-allowed; }
  button.primary, .launcher { background: var(--text); color: var(--on-primary); }
  button.primary:hover:not(:disabled), .launcher:hover { background: color-mix(in oklab, var(--text) 86%, var(--bg)); }
  button.primary:active:not(:disabled), .launcher:active { background: color-mix(in oklab, var(--text) 78%, var(--bg)); }
  button.primary:disabled { border-color: var(--border); background: var(--raised); color: var(--text-2); }
  @media (prefers-reduced-motion: no-preference) {
    button { transition: background-color var(--dur-micro) var(--ease-out), transform var(--dur-micro) var(--ease-out); }
  }

  .launcher { left: var(--space-4); bottom: var(--space-4); box-shadow: var(--shadow-panel); }
  .panel { left: var(--space-4); top: var(--space-4); bottom: var(--space-4); width: min(440px, calc(100vw - var(--space-5) - var(--space-3)));
    display: flex; flex-direction: column; border: var(--rule-bar) solid var(--text); border-radius: var(--radius-panel);
    background: var(--bg); box-shadow: var(--shadow-panel); }
  header { display: flex; align-items: center; justify-content: space-between; gap: var(--space-2);
    padding: var(--space-3) var(--space-4) var(--space-2); }
  h2 { margin: 0; font-size: var(--text-lg); font-weight: var(--weight-strong); }
  .icon { min-width: 32px; min-height: 32px; padding: 0; border-color: transparent; font-size: var(--text-xl); font-weight: var(--weight); }
  .scroll { flex: 1; overflow-y: auto; padding: var(--space-1) var(--space-4) var(--space-3); }
  .drop { padding: var(--space-4); border: var(--rule-bar) dashed var(--border-control); border-radius: var(--radius-panel);
    color: var(--text-2); text-align: center; }
  .drop p { margin: 0 0 var(--space-2); }
  .drop.small { padding: var(--space-2); }
  .drop.small p { display: inline; margin-right: var(--space-2); }
  .drop.over { border-color: var(--text); background: var(--raised); }
  .file { margin: var(--space-2) 0; color: var(--text-2); }
  .file:empty { display: none; }
  label { display: block; margin: var(--space-2) 0 var(--space-1); font-weight: var(--weight-strong); }
  textarea { width: 100%; padding: var(--space-2); resize: vertical; border: var(--rule-bar) solid var(--border-control);
    border-radius: var(--radius-control); background: var(--bg); color: inherit; font: inherit; font-variant-numeric: tabular-nums; }
  textarea:hover { border-color: var(--text); }
  textarea[aria-invalid="true"] { border-color: var(--danger); }
  .hint { display: flex; justify-content: space-between; gap: var(--space-2); margin-top: var(--space-1); color: var(--text-2); font-size: var(--text-sm); }
  .link { min-height: 0; padding: 0; border: 0; background: none; color: var(--text); font-size: var(--text-sm);
    text-decoration: underline; text-decoration-thickness: var(--rule-hair); text-underline-offset: 0.2em; }
  .link:hover:not(:disabled) { background: none; text-decoration-thickness: var(--rule-bar); }
  .problems { margin: var(--space-2) 0; padding: 0; list-style: none; }
  .problems li { margin-top: var(--space-1); padding: var(--space-1) var(--space-2); border-radius: var(--radius-control); background: var(--raised); }
  .problems .error { color: var(--danger); font-weight: var(--weight-strong); }
  .problems .warn { color: var(--warning); font-weight: var(--weight-strong); }
  .row { padding: var(--space-2) 0; border-top: var(--rule-hair) solid var(--border); }
  .row h3 { display: flex; align-items: baseline; gap: var(--space-2); margin: 0; font-size: var(--text-md); font-weight: var(--weight-strong); }
  .row.unused h3 { color: var(--warning); }
  .pages { color: var(--text-2); font-size: var(--text-sm); font-weight: var(--weight); font-variant-numeric: tabular-nums; }
  .note { margin: var(--space-1) 0 0; color: var(--warning); font-size: var(--text-sm); }
  .thumbs { display: flex; flex-wrap: wrap; gap: var(--space-2); margin-top: var(--space-2); }
  .thumb { width: 92px; margin: 0; }
  .frame { display: flex; align-items: center; justify-content: center; width: 92px; height: 92px; overflow: hidden;
    border: var(--rule-hair) solid var(--border-control); border-radius: var(--space-1); background: var(--raised); color: var(--text-2); }
  .frame canvas { max-width: 88px; max-height: 88px; }
  figcaption { margin-top: var(--space-1); color: var(--text-2); font-size: var(--text-sm); text-align: center; font-variant-numeric: tabular-nums; }
  .rot { display: flex; justify-content: center; gap: var(--space-1); }
  .rot button { min-height: 28px; padding: 0 var(--space-2); border-width: var(--rule-hair); font-size: var(--text-sm); }
  .result { margin-top: var(--space-2); padding: var(--space-2) var(--space-3); border-radius: var(--radius-control); background: var(--raised); }
  .result p { margin: var(--space-1) 0; }
  .result .t { font-weight: var(--weight-strong); }
  .result.ok .t { color: var(--success); }
  .result.warn .t { color: var(--warning); }
  .result.error .t { color: var(--danger); }
  footer { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: var(--space-2);
    padding: var(--space-3) var(--space-4); border-top: var(--rule-hair) solid var(--border); }
  .buttons { display: flex; flex-wrap: wrap; gap: var(--space-2); }
  @media (prefers-reduced-motion: no-preference) { .frame canvas { transition: transform var(--dur-micro) var(--ease-out); } }
`;
