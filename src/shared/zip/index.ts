// File names and ZIP packaging for Archive. Owner: Agent D.
// zipFiles() uses JSZip: import this module only from the lazily loaded Archive bundle.

import JSZip from 'jszip';

export interface NamedFile {
  name: string;
  bytes: Uint8Array | string;
}

const MAX_PART = 80;
const WINDOWS_RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;

/**
 * Makes one part of a file name safe on Windows, macOS and Linux: drops characters that are not
 * allowed (/ \ : * ? " < > | and control characters), collapses spaces, trims dots and spaces at
 * the ends and caps the length. Returns `fallback` if nothing is left.
 */
export function safeFileNamePart(raw: string, fallback = 'Untitled'): string {
  let s = raw
    .normalize('NFC')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/[/\\:*?"<>|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[.\s]+|[.\s]+$/g, '');
  if (s.length > MAX_PART) s = s.slice(0, MAX_PART).replace(/[.\s]+$/, '');
  if (!s || WINDOWS_RESERVED.test(s)) return fallback;
  return s;
}

/** `Course - Assessment - Graded.pdf` */
export function gradedPdfName(courseName: string, assessmentTitle: string): string {
  return `${safeFileNamePart(courseName, 'Course')} - ${safeFileNamePart(assessmentTitle, 'Assessment')} - Graded.pdf`;
}

/** `Course - Graded work.zip` */
export function courseZipName(courseName: string): string {
  return `${safeFileNamePart(courseName, 'Course')} - Graded work.zip`;
}

/** Numbers repeated names ("X.pdf", "X (2).pdf", ...), comparing case-insensitively. */
export function uniqueFileNames(names: string[]): string[] {
  const used = new Set<string>();
  return names.map((name) => {
    const dot = name.lastIndexOf('.');
    const [stem, ext] = dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, ''];
    let candidate = name;
    for (let n = 2; used.has(candidate.toLowerCase()); n++) candidate = `${stem} (${n})${ext}`;
    used.add(candidate.toLowerCase());
    return candidate;
  });
}

/** Packs the files (renamed to be unique) into one ZIP. PDFs are already compressed, so stored. */
export async function zipFiles(files: NamedFile[]): Promise<Uint8Array> {
  const zip = new JSZip();
  const names = uniqueFileNames(files.map((f) => f.name));
  files.forEach((f, i) => {
    const isText = typeof f.bytes === 'string';
    zip.file(names[i]!, f.bytes, { compression: isText ? 'DEFLATE' : 'STORE', date: new Date() });
  });
  return zip.generateAsync({ type: 'uint8array', platform: 'DOS' });
}
