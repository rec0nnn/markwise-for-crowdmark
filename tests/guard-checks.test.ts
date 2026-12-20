import { describe, expect, it } from 'vitest';
import {
  BLANK_WHITE_FRACTION,
  fileKind,
  fileProblems,
  isBlank,
  MAX_IMAGE_BYTES,
  MAX_PDF_BYTES,
  orientationFromText,
  whiteFraction,
  type TextRun,
} from '../src/content/guard/checks';

/** RGBA buffer of `n` pixels, `dark` of them black, the rest white. */
function page(n: number, dark: number, alpha = 255): Uint8ClampedArray {
  const a = new Uint8ClampedArray(n * 4);
  for (let i = 0; i < n; i++) {
    const v = i < dark ? 0 : 255;
    a.set([v, v, v, alpha], i * 4);
  }
  return a;
}

describe('blank page detection', () => {
  it('uses a > 99% near-white threshold', () => {
    expect(BLANK_WHITE_FRACTION).toBe(0.99);
    expect(isBlank(page(10_000, 0))).toBe(true);
    expect(isBlank(page(10_000, 50))).toBe(true); // 99.5% white: a stray mark or scanner dust
    expect(isBlank(page(10_000, 100))).toBe(false); // exactly 99%: not "more than"
    expect(isBlank(page(10_000, 2_000))).toBe(false); // real writing
  });

  it('treats light-grey scanner background as white but not mid-grey ink', () => {
    const light = new Uint8ClampedArray([235, 235, 235, 255]);
    const mid = new Uint8ClampedArray([180, 180, 180, 255]);
    expect(whiteFraction(light)).toBe(1);
    expect(whiteFraction(mid)).toBe(0);
  });

  it('treats transparent pixels as paper', () => {
    expect(isBlank(page(100, 100, 0))).toBe(true);
  });
});

describe('orientation from PDF text', () => {
  const run = (str: string, deg: number): TextRun => {
    const r = (deg * Math.PI) / 180;
    return { str, transform: [Math.cos(r), Math.sin(r), -Math.sin(r), Math.cos(r), 0, 0] };
  };
  const text = 'The quick brown fox jumps over the lazy dog';

  it('upright text', () => {
    expect(orientationFromText([run(text, 0)], 0)).toBe('upright');
  });
  it('sideways text (90 or 270 degrees)', () => {
    expect(orientationFromText([run(text, 90)], 0)).toBe('sideways');
    expect(orientationFromText([run(text, -90)], 0)).toBe('sideways');
  });
  it('upside-down text', () => {
    expect(orientationFromText([run(text, 180)], 0)).toBe('upside-down');
  });
  it('accounts for the page /Rotate entry', () => {
    // Text drawn at 90 degrees on a page that is displayed rotated 90 degrees clockwise: upright.
    expect(orientationFromText([run(text, 90)], 90)).toBe('upright');
    expect(orientationFromText([run(text, 0)], 180)).toBe('upside-down');
  });
  it('returns unknown for image-only pages or mixed directions', () => {
    expect(orientationFromText([], 0)).toBe('unknown');
    expect(orientationFromText([run('Q1', 90)], 0)).toBe('unknown'); // too little text
    expect(orientationFromText([run(text, 0), run(text, 90)], 0)).toBe('unknown');
  });
  it('a sideways margin note does not flag an upright page', () => {
    expect(orientationFromText([run(text + text, 0), run('see back', 90)], 0)).toBe('upright');
  });
});

describe('file problems', () => {
  const f = (name: string, type: string, size = 1000) => ({ name, type, size });
  it('detects HEIC by type or extension', () => {
    expect(fileKind(f('IMG_0001.HEIC', ''))).toBe('heic');
    expect(fileKind(f('photo', 'image/heif'))).toBe('heic');
    expect(fileProblems(f('IMG_0001.heic', 'image/heic'))).toEqual(['heic']);
  });
  it('flags images over 12 MB and PDFs over 25 MB', () => {
    expect(fileProblems(f('a.jpg', 'image/jpeg', MAX_IMAGE_BYTES))).toEqual([]);
    expect(fileProblems(f('a.jpg', 'image/jpeg', MAX_IMAGE_BYTES + 1))).toEqual(['image-too-large']);
    expect(fileProblems(f('a.pdf', 'application/pdf', MAX_PDF_BYTES))).toEqual([]);
    expect(fileProblems(f('a.pdf', 'application/pdf', MAX_PDF_BYTES + 1))).toEqual(['pdf-too-large']);
    expect(fileProblems(f('a.heic', 'image/heic', MAX_IMAGE_BYTES + 1))).toEqual(['heic', 'image-too-large']);
  });
  it('leaves other files alone', () => {
    expect(fileProblems(f('notes.txt', 'text/plain', 50e6))).toEqual([]);
  });
});
