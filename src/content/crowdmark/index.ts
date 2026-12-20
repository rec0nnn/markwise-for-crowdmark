// Every Crowdmark selector and page/JSON parser lives in this folder and nowhere else.
//
// Rules for code in this folder:
//  - Never throw on the page. On a parse failure, call reportParseFailure() and return null.
//  - Never read other students' data.
//  - Never make network requests.

export const PARSER_VERSION = 1;

type FailureListener = (where: string) => void;
let failureListener: FailureListener | null = null;

/** The content script registers this to record parse health in storage. */
export function onParseFailure(listener: FailureListener): void {
  failureListener = listener;
}

export function reportParseFailure(where: string, detail?: unknown): void {
  console.warn(`[Markwise] parser "${where}" could not read this page; Markwise may need an update.`, detail ?? '');
  try {
    failureListener?.(where);
  } catch {
    // never throw from here
  }
}
