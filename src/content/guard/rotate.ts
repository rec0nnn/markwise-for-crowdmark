// Page rotation for Smart Upload (Agent B). pdf-lib only; no pdf.js, no DOM.
// Rotations are clockwise quarter turns stored per source page (1-based): { 3: 90, 5: 180 }.

import { degrees, type PDFPage } from 'pdf-lib';

export type QuarterTurn = 0 | 90 | 180 | 270;
export type Rotations = Readonly<Record<number, QuarterTurn>>;

/** Any angle (negative too) to 0/90/180/270. Non-multiples of 90 round to the nearest one. */
export function normalizeRotation(deg: number): QuarterTurn {
  if (!Number.isFinite(deg)) return 0;
  const q = ((Math.round(deg / 90) % 4) + 4) % 4;
  return (q * 90) as QuarterTurn;
}

/** Adds `delta` degrees to a page's rotation and returns the new map (0 entries removed). */
export function addRotation(rotations: Rotations, page: number, delta: number): Rotations {
  const next = { ...rotations };
  const deg = normalizeRotation((rotations[page] ?? 0) + delta);
  if (deg === 0) delete next[page];
  else next[page] = deg;
  return next;
}

/** Turns a pdf-lib page `delta` degrees clockwise on top of the rotation it already has. */
export function rotatePage(page: PDFPage, delta: number): void {
  const turn = normalizeRotation(delta);
  if (turn === 0) return;
  page.setRotation(degrees(normalizeRotation(page.getRotation().angle + turn)));
}
