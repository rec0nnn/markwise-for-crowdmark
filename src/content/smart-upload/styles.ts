// Styles for the Smart Upload panel (inside its shadow root). Colours match the Guard's dialog.
// z-index is one below the Guard's dialog so its "Before you submit" check stays on top.

export const CSS = `
  :host { all: initial; }
  * { box-sizing: border-box; }
  [hidden] { display: none !important; }
  .launcher, .panel { position: fixed; z-index: 2147483646;
    font: 13px/1.45 system-ui, -apple-system, 'Segoe UI', sans-serif; color: #1d1d1f; }
  button { font: inherit; font-weight: 600; padding: 6px 12px; border-radius: 8px; cursor: pointer;
    border: 1px solid #d0d5dd; background: #fff; color: #344054; }
  button.primary { background: #157080; border-color: #157080; color: #fff; }
  button:disabled { opacity: .5; cursor: not-allowed; }
  button:focus-visible, textarea:focus-visible { outline: 3px solid #5fc3d1; outline-offset: 1px; }
  .launcher { left: 16px; bottom: 16px; background: #157080; border-color: #157080; color: #fff;
    box-shadow: 0 6px 20px rgba(0,0,0,.2); }
  .panel { left: 16px; top: 16px; bottom: 16px; width: min(440px, calc(100vw - 32px)); background: #fff;
    border-radius: 12px; box-shadow: 0 20px 50px rgba(0,0,0,.3); display: flex; flex-direction: column; }
  header { display: flex; align-items: center; justify-content: space-between; padding: 14px 16px 6px; }
  h2 { margin: 0; font-size: 16px; }
  .icon { border: 0; background: transparent; font-size: 20px; line-height: 1; padding: 4px 8px; }
  .scroll { flex: 1; overflow-y: auto; padding: 4px 16px 12px; }
  .drop { border: 2px dashed #d0d5dd; border-radius: 10px; padding: 18px; text-align: center; color: #475467; }
  .drop p { margin: 0 0 8px; }
  .drop.small { padding: 8px; }
  .drop.small p { display: inline; margin-right: 6px; }
  .drop.over { border-color: #157080; background: #e6f4f6; }
  .file { margin: 8px 0; color: #475467; }
  .file:empty { display: none; }
  label { display: block; font-weight: 600; margin: 8px 0 4px; }
  textarea { width: 100%; resize: vertical; font: 13px/1.4 ui-monospace, 'Cascadia Mono', Consolas, monospace;
    padding: 8px; border: 1px solid #d0d5dd; border-radius: 8px; color: inherit; background: #fff; }
  textarea[aria-invalid="true"] { border-color: #d92d20; }
  .hint { display: flex; justify-content: space-between; gap: 8px; color: #667085; font-size: 12px; margin-top: 4px; }
  .link { border: 0; background: none; padding: 0; color: #157080; font-weight: 600; font-size: 12px; }
  .problems { list-style: none; margin: 8px 0; padding: 0; }
  .problems li { padding: 4px 8px; border-radius: 6px; margin-top: 4px; }
  .problems .error { background: #fef3f2; color: #b42318; }
  .problems .warn { background: #fffaeb; color: #93370d; }
  .row { border-top: 1px solid #eaecf0; padding: 8px 0; }
  .row h3 { margin: 0; font-size: 14px; display: flex; gap: 8px; align-items: baseline; }
  .row.unused h3 { color: #93370d; }
  .pages { font-weight: 400; color: #667085; font-size: 12px; }
  .note { margin: 2px 0 0; color: #93370d; font-size: 12px; }
  .thumbs { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 6px; }
  .thumb { margin: 0; width: 92px; }
  .frame { width: 92px; height: 92px; display: flex; align-items: center; justify-content: center;
    background: #f2f4f7; border: 1px solid #d0d5dd; border-radius: 4px; overflow: hidden; color: #98a2b3; }
  .frame canvas { max-width: 88px; max-height: 88px; }
  figcaption { font-size: 11px; color: #667085; text-align: center; margin-top: 2px; }
  .rot { display: flex; gap: 4px; justify-content: center; }
  .rot button { padding: 2px 6px; font-size: 11px; border-radius: 6px; }
  .result { margin-top: 8px; padding: 8px 10px; border-radius: 8px; }
  .result p { margin: 2px 0; }
  .result .t { font-weight: 600; }
  .result.ok { background: #ecfdf3; color: #05603a; }
  .result.warn { background: #fffaeb; color: #93370d; }
  .result.error { background: #fef3f2; color: #b42318; }
  footer { display: flex; justify-content: space-between; align-items: center; gap: 8px;
    padding: 10px 16px 14px; border-top: 1px solid #eaecf0; }
  .brand { color: #98a2b3; font-size: 11px; }
  .buttons { display: flex; gap: 8px; }
  @media (prefers-color-scheme: dark) {
    .launcher, .panel { color: #f2f2f4; }
    .panel { background: #1c1c1e; }
    button { background: #2a2a2d; color: #f2f2f4; border-color: #48484c; }
    button.primary, .launcher { background: #157080; border-color: #157080; color: #fff; }
    .icon, .link { background: transparent; }
    .link { color: #5fc3d1; }
    textarea { background: #2a2a2d; border-color: #48484c; }
    .drop, .row, footer { border-color: #38383c; }
    .drop, .file, .hint, .pages, figcaption { color: #a0a0a6; }
    .drop.over { background: #10353b; }
    .frame { background: #2a2a2d; border-color: #48484c; }
  }
  @media (prefers-reduced-motion: no-preference) { .frame canvas { transition: transform .15s; } }
`;
