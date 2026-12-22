// Entry of the lazily loaded Archive bundle: dist/archive/archive.js
// (built by vite.lazy.config.ts). Owner: Agent D. Loaded with loadLazyBundle('archive').
// Holds everything heavy: pdf-lib (compose.ts) and JSZip (shared/zip).

import { composeGradedPdf } from '../guard/compose';
import { courseZipName, gradedPdfName, zipFiles, type NamedFile } from '../../shared/zip/index';
import { getItem } from '../../shared/storage';
import type { GradedAssessmentLink } from '../crowdmark/graded';
import type { GradedPage } from './collect';
import { fetchPageImages } from './images';
import { saveFile } from './save';
import {
  archiveCourse,
  browsingPause,
  notIncludedText,
  sleep,
  type CourseArchiveResult,
  type CourseProgress,
} from './course';
import {
  ARCHIVE_CANCEL,
  ARCHIVE_OPEN,
  ARCHIVE_RESULT,
  MAX_PDF_BYTES,
  isJobResult,
  toBase64,
  type ArchiveJobResult,
} from './messages';

export interface ArchiveBundle {
  buildAssessmentPdf: typeof buildAssessmentPdf;
  downloadAssessmentPdf: typeof downloadAssessmentPdf;
  runJob: typeof runJob;
  sendJobResult: typeof sendJobResult;
  runCourseArchive: typeof runCourseArchive;
}

async function courseName(slug: string): Promise<string> {
  try {
    return (await getItem('courses'))?.[slug]?.name ?? slug;
  } catch {
    return slug;
  }
}

type Progress = { signal?: AbortSignal; onProgress?: (done: number, total: number) => void };

/** Builds the PDF from page images already fetched. */
async function compose(page: GradedPage, course: string, images: Uint8Array[]): Promise<{ fileName: string; bytes: Uint8Array }> {
  const bytes = await composeGradedPdf({
    courseName: course,
    assessment: page.assessment,
    pages: images.map((b, i) => ({ bytes: b, questionLabel: page.images[i]!.questionLabel, marks: page.marks?.[i] })),
    savedAt: new Date(),
  });
  return { fileName: gradedPdfName(course, page.assessment.title), bytes };
}

/** Fetches the page images (one at a time) and builds the PDF for the graded page. */
export async function buildAssessmentPdf(page: GradedPage, opts: Progress = {}): Promise<{ fileName: string; bytes: Uint8Array }> {
  const course = await courseName(page.assessment.course);
  const images = await fetchPageImages(page.images, opts);
  opts.signal?.throwIfAborted();
  return compose(page, course, images);
}

/** "Download PDF" on a graded assessment page. */
export async function downloadAssessmentPdf(page: GradedPage, opts: Progress = {}): Promise<string> {
  const { fileName, bytes } = await buildAssessmentPdf(page, opts);
  saveFile(fileName, bytes, 'application/pdf');
  return fileName;
}

/** In a background job tab: build the PDF and hand it to the background worker. */
export async function runJob(jobId: string, page: GradedPage): Promise<void> {
  await sendJobResult(jobId, await jobResult(page));
}

async function jobResult(page: GradedPage): Promise<ArchiveJobResult> {
  const course = await courseName(page.assessment.course);
  let images: Uint8Array[];
  try {
    images = await fetchPageImages(page.images);
  } catch (err) {
    return { ok: false, reason: 'images-failed', detail: String(err) };
  }
  try {
    const { fileName, bytes } = await compose(page, course, images);
    if (bytes.length > MAX_PDF_BYTES) return { ok: false, reason: 'too-large' };
    return { ok: true, fileName, pdf: toBase64(bytes) };
  } catch (err) {
    return { ok: false, reason: 'compose-failed', detail: String(err) };
  }
}

export async function sendJobResult(jobId: string, result: ArchiveJobResult): Promise<void> {
  try {
    await chrome.runtime.sendMessage({ type: ARCHIVE_RESULT, jobId, ...result });
  } catch {
    // The background worker restarted; the course tab will see a timeout.
  }
}

async function openInBackground(url: string): Promise<ArchiveJobResult> {
  const res: unknown = await chrome.runtime.sendMessage({ type: ARCHIVE_OPEN, url });
  return isJobResult(res) ? res : { ok: false, reason: 'no-background', detail: 'no answer from the background worker' };
}

/**
 * "Download all graded work": one background tab at a time, then one ZIP. Files that couldn't be
 * made are listed in "Not included.txt" inside the ZIP. Saves nothing if no PDF was made.
 */
export async function runCourseArchive(opts: {
  courseSlug: string;
  links: GradedAssessmentLink[];
  signal: AbortSignal;
  onProgress: (p: CourseProgress) => void;
}): Promise<CourseArchiveResult & { zipName: string | null }> {
  const result = await archiveCourse(
    opts.links,
    {
      open: openInBackground,
      cancel: () => void chrome.runtime.sendMessage({ type: ARCHIVE_CANCEL }).catch(() => {}),
      sleep,
      pauseMs: browsingPause,
    },
    opts.signal,
    opts.onProgress,
  );
  if (result.cancelled || result.files.length === 0) return { ...result, zipName: null };
  const name = await courseName(opts.courseSlug);
  const files: NamedFile[] = [...result.files];
  if (result.failures.length) files.push({ name: 'Not included.txt', bytes: notIncludedText(result, (l) => l.assessmentId) });
  const zip = await zipFiles(files);
  const zipName = courseZipName(name);
  saveFile(zipName, zip, 'application/zip');
  return { ...result, zipName };
}
