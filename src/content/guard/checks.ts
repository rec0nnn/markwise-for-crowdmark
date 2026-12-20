// Pure checks used by the Submission Guard. No DOM, no pdf.js: easy to unit-test.

/** A page is "blank" if more than this fraction of its pixels are near-white. */
export const BLANK_WHITE_FRACTION = 0.99;
/** Luminance (0-255) at or above which a pixel counts as near-white. */
export const NEAR_WHITE_LUMINANCE = 230;
/** Crowdmark rejects images over 12 MB and PDFs over 25 MB (product brief). */
export const MAX_IMAGE_BYTES = 12 * 1024 * 1024;
export const MAX_PDF_BYTES = 25 * 1024 * 1024;
/** Rotation check needs at least this much text, and this share of it pointing one way. */
export const ROTATION_MIN_CHARS = 20;
export const ROTATION_DOMINANT_SHARE = 0.6;

/** Fraction of near-white pixels in RGBA data. Transparent pixels count as white (paper). */
export function whiteFraction(rgba: ArrayLike<number>): number {
  const n = Math.floor(rgba.length / 4);
  if (n === 0) return 1;
  let white = 0;
  for (let i = 0; i < n * 4; i += 4) {
    const a = rgba[i + 3]! / 255;
    const lum = 0.2126 * rgba[i]! + 0.7152 * rgba[i + 1]! + 0.0722 * rgba[i + 2]!;
    const onPaper = lum * a + 255 * (1 - a);
    if (onPaper >= NEAR_WHITE_LUMINANCE) white++;
  }
  return white / n;
}

export function isBlank(rgba: ArrayLike<number>): boolean {
  return whiteFraction(rgba) > BLANK_WHITE_FRACTION;
}

export type Orientation = 'upright' | 'sideways' | 'upside-down' | 'unknown';

export interface TextRun {
  str: string;
  /** pdf.js text-item transform [a, b, c, d, e, f]. */
  transform: number[];
}

/**
 * How a PDF page's text appears on screen, from pdf.js text items and the page's /Rotate.
 * Returns 'unknown' for image-only pages (too little text) or mixed directions.
 */
export function orientationFromText(items: TextRun[], pageRotate: number): Orientation {
  const buckets = new Map<number, number>();
  let total = 0;
  for (const it of items) {
    const chars = it.str.replace(/\s/g, '').length;
    if (chars === 0 || it.transform.length < 2) continue;
    const [a, b] = it.transform as [number, number];
    // Text angle in PDF space (counter-clockwise); /Rotate turns the page clockwise for display.
    const shown = Math.atan2(b, a) * (180 / Math.PI) - pageRotate;
    const bucket = (((Math.round(shown / 90) * 90) % 360) + 360) % 360;
    buckets.set(bucket, (buckets.get(bucket) ?? 0) + chars);
    total += chars;
  }
  if (total < ROTATION_MIN_CHARS) return 'unknown';
  const [dir, count] = [...buckets.entries()].sort((x, y) => y[1] - x[1])[0]!;
  if (count / total < ROTATION_DOMINANT_SHARE) return 'unknown';
  if (dir === 0) return 'upright';
  return dir === 180 ? 'upside-down' : 'sideways';
}

export type FileKind = 'pdf' | 'image' | 'heic' | 'other';

export function fileKind(file: { name: string; type: string }): FileKind {
  const name = file.name.toLowerCase();
  const type = file.type.toLowerCase();
  if (type === 'image/heic' || type === 'image/heif' || /\.(heic|heif)$/.test(name)) return 'heic';
  if (type === 'application/pdf' || name.endsWith('.pdf')) return 'pdf';
  if (type.startsWith('image/') || /\.(jpe?g|png|gif|webp|bmp)$/.test(name)) return 'image';
  return 'other';
}

export type FileProblem = 'heic' | 'image-too-large' | 'pdf-too-large';

/** Problems knowable from name/type/size alone (synchronous, before upload). */
export function fileProblems(file: { name: string; type: string; size: number }): FileProblem[] {
  const kind = fileKind(file);
  const out: FileProblem[] = [];
  if (kind === 'heic') out.push('heic');
  if ((kind === 'image' || kind === 'heic') && file.size > MAX_IMAGE_BYTES) out.push('image-too-large');
  if (kind === 'pdf' && file.size > MAX_PDF_BYTES) out.push('pdf-too-large');
  return out;
}

export function formatBytes(n: number): string {
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}
