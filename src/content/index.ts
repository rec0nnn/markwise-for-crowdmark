// Content script for app.crowdmark.com. The only code that touches Crowdmark pages.
//
// Phase 0 "hello": it reads nothing from the page and injects no UI. It only records
// that it ran, so the popup can prove the extension is wired up. Timed-assessment
// detection is added once fixtures show how to recognise those pages; until then
// this script must stay inert.

import { setItem } from '../shared/storage';

function main(): void {
  console.debug('[Markwise] content script loaded');
  void setItem('lastVisitAt', new Date().toISOString()).catch((err: unknown) => {
    console.warn('[Markwise] could not write storage', err);
  });
}

try {
  main();
} catch (err) {
  // Never break the host page.
  console.warn('[Markwise] unexpected error', err);
}
