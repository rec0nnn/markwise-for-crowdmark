// Entry point of the lazily loaded Guard bundle (dist/guard/guard.js). It's big (pdf.js,
// pdf-lib), so it is only loaded on untimed upload pages, never on every Crowdmark page.
export { startGuard } from './guard';
export type { GuardHandle } from './guard';
