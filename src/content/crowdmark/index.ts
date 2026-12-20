// Every Crowdmark selector and page/JSON parser lives in this folder and nowhere else.
//
// Phase 0: intentionally empty. Page structure is NOT guessed. Parsers will be written
// against the real pages saved in /fixtures (see fixtures/README.md).
//
// Rules for code in this folder:
//  - Never throw on the page. On a parse failure, call reportParseFailure() and return null.
//  - Never read other students' data.
//  - Never make network requests.

export const PARSER_VERSION = 0;

export function reportParseFailure(where: string, detail?: unknown): void {
  console.warn(`[Markwise] parser "${where}" could not read this page; Markwise may need an update.`, detail);
}
