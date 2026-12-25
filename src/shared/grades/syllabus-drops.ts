// "Drop lowest" rules in syllabus text. Pure text rules; see syllabus.ts.

const NUMBER_WORDS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, single: 1, a: 1, an: 1,
};
export const NUM = String.raw`(\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)`;

/** "8", "eight" -> 8; null for anything else. */
export function toNumber(w: string | undefined): number | null {
  if (!w) return null;
  const k = w.toLowerCase();
  if (/^\d+$/.test(k)) return Number(k);
  return NUMBER_WORDS[k] ?? null;
}

const DROPPED = String.raw`(?:dropped|discarded|ignored|excluded|not\s+(?:be\s+)?(?:count(?:ed)?|considered)|omitted|removed)`;
const DROP = String.raw`(?:drop(?:s|ped|ping)?|discard(?:s|ed|ing)?|ignor(?:e|es|ed|ing)|not\s+count(?:ed)?|exclud(?:e|es|ed|ing)|omit(?:s|ted)?|remov(?:e|es|ed|ing))`;

const BEST_OF = new RegExp(String.raw`\b(?:best|top|highest)\s+${NUM}\b(?:\s*/\s*|[^.;%]{0,40}?\s(?:out\s+)?of\s+)(?:the\s+|your\s+|all\s+)?${NUM}\b`);
const N_BEST_OF = new RegExp(String.raw`\b${NUM}\s+(?:best|highest|higher|top)\b[^.;%]{0,40}?\s(?:out\s+)?of\s+(?:the\s+|your\s+|all\s+)?${NUM}\b`);
const DROP_LOWEST = new RegExp(String.raw`\b${DROP}\s+(?:the\s+|your\s+|each\s+student's\s+)?(?:${NUM}\s+)?(?:lowest|worst)(?:\s+${NUM}\b)?`);
/** "(8, top 7 counted)" */
const N_TOP_COUNTED = new RegExp(String.raw`\b${NUM}[\s,]+(?:best|top|highest)\s+${NUM}\s+(?:are\s+)?count`);
const LOWEST_DROPPED = new RegExp(String.raw`(?:\b${NUM}\s+)?\b(?:lowest|worst)\b(?:\s+${NUM}\b)?(?:(?!lowest|worst)[^.;]){0,80}?\b(?:(?:will(?:\s+be)?|is|are|gets?|be)\s+(?:automatically\s+)?)?${DROPPED}`);
const NOT_DROPPED = /\bno\s+(?:lowest|worst)\b|\b(?:lowest|worst)\b[^.;]{0,60}\b(?:not|never)\s+(?:be\s+)?(?:dropped|discarded|excluded|removed)|\b(?:not|never)\s+drop\b/;

/** How many of the lowest marks don't count, read from the text near a component. */
export function readDropLowest(text: string): number {
  const t = text.toLowerCase().replace(/[’`]/g, "'").replace(/\s+/g, ' ');
  for (const re of [BEST_OF, N_BEST_OF]) {
    const m = re.exec(t);
    const best = toNumber(m?.[1]);
    const of = toNumber(m?.[2]);
    if (best !== null && of !== null && of > best) return of - best;
  }
  const counted = N_TOP_COUNTED.exec(t);
  if (counted) return Math.max(0, toNumber(counted[1])! - toNumber(counted[2])!);
  // "Your lowest 20% of quizzes": how many that is depends on how many are given.
  if (NOT_DROPPED.test(t) || /\b(?:lowest|worst)\s+\d+\s*%/.test(t)) return 0;
  // Both can match: "Dropping lowest grades: your lowest two will be dropped".
  const found = [DROP_LOWEST.exec(t), LOWEST_DROPPED.exec(t)].filter((m) => m !== null);
  return Math.max(0, ...found.map((m) => toNumber(m[1]) ?? toNumber(m[2]) ?? 1));
}

/** "best 5 quizzes" with no total: 5. The total has to come from somewhere else. */
export function readBestCount(text: string): number | null {
  const t = text.toLowerCase();
  const m = new RegExp(String.raw`\b(?:best|top|highest)\s+${NUM}\b(?!\s*%)|\b${NUM}\s+best\b`).exec(t);
  return m ? toNumber(m[1] ?? m[2]) : null;
}

export const MENTIONS_DROP = /\b(?:lowest|worst)\b|\b(?:best|top|highest)\s+\w+\b.{0,40}\bof\b/i;
