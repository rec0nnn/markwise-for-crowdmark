// Archive on Crowdmark pages. Agent A's parsers (src/content/crowdmark/graded.ts) are stubs, so
// they are mocked here; page images use the real URL shapes from the graded fixtures.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { GradedPageImage } from '../src/content/crowdmark/graded';
import { MOCK_W1 } from './mocks/grades';

const parsers = vi.hoisted(() => ({
  parseGradedAssessment: vi.fn(),
  getGradedPageImages: vi.fn(),
  listCourseGradedAssessments: vi.fn(),
}));
vi.mock('../src/content/crowdmark/graded', async (orig) => ({
  ...(await orig<typeof import('../src/content/crowdmark/graded')>()),
  ...parsers,
}));

const { readGradedPage, readCourseLinks, waitFor } = await import('../src/content/archive/collect');
const { fetchPageImages, isPageImageUrl } = await import('../src/content/archive/images');
const { NotImplementedError } = await import('../src/content/crowdmark/graded');
const archive = await import('../src/content/archive/index');
// Only the first bytes matter to fetchPageImages (it sniffs the type).
const JPEG_24x32 = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10]);
const WEBP_8x8 = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]);

// From fixtures/assessment-graded-proctored.html (signature parts redacted there too).
const IMG = (uuid: string) =>
  `https://assets.crowdmark.com/exam_pages/${uuid}?Expires=REDACTED&Signature=REDACTED&Key-Pair-Id=REDACTED`;
const IMAGES: GradedPageImage[] = [
  { questionLabel: 'Q2', url: IMG('629be9f9-cbf2-46ce-b1be-27fad847a492'), width: 1200, height: 1577 },
  { questionLabel: 'Q3a', url: IMG('2ad699bc-6f9b-4d50-8dc9-1e5cc2b2ce05'), width: 1200, height: 1572 },
];
const AT_HOME_IMG =
  'https://assets.crowdmark.com/assignments/90000004/exam_pages/6914f33f-12f2-4a2f-a919-80cde23176bd?Expires=REDACTED&Signature=REDACTED&Key-Pair-Id=REDACTED';

const flush = async (n = 5) => {
  for (let i = 0; i < n; i++) await new Promise((r) => setTimeout(r, 0));
};

beforeEach(() => {
  parsers.parseGradedAssessment.mockReset();
  parsers.getGradedPageImages.mockReset();
  parsers.listCourseGradedAssessments.mockReset();
});

describe('collect', () => {
  it('reports parsers that are not implemented yet as missing', () => {
    parsers.parseGradedAssessment.mockImplementation(() => {
      throw new NotImplementedError('parseGradedAssessment');
    });
    expect(readGradedPage(document, MOCK_W1.url)).toEqual({ ok: false, missing: true });
    parsers.listCourseGradedAssessments.mockImplementation(() => {
      throw new NotImplementedError('listCourseGradedAssessments');
    });
    expect(readCourseLinks(document)).toEqual({ ok: false, missing: true });
  });

  it('waits until the graded result and its images have rendered', () => {
    parsers.parseGradedAssessment.mockReturnValue(null);
    expect(readGradedPage(document, MOCK_W1.url)).toEqual({ ok: true, value: null });
    parsers.parseGradedAssessment.mockReturnValue(MOCK_W1);
    parsers.getGradedPageImages.mockReturnValue([]);
    expect(readGradedPage(document, MOCK_W1.url)).toEqual({ ok: true, value: null });
    parsers.getGradedPageImages.mockReturnValue(IMAGES);
    expect(readGradedPage(document, MOCK_W1.url)).toEqual({ ok: true, value: { assessment: MOCK_W1, images: IMAGES } });
  });

  it('keeps only Crowdmark assessment links, once each', () => {
    parsers.listCourseGradedAssessments.mockReturnValue([
      { assessmentId: 'w1-bd793', url: 'https://app.crowdmark.com/student/assessments/w1-bd793' },
      { assessmentId: 'w1-bd793', url: 'https://app.crowdmark.com/student/assessments/w1-bd793' },
      { assessmentId: 'x', url: 'https://example.com/student/assessments/x' },
    ]);
    const r = readCourseLinks(document);
    expect(r.ok && r.value.map((l) => l.assessmentId)).toEqual(['w1-bd793']);
  });

  it('waitFor polls until a value, and stops on abort or timeout', async () => {
    vi.useFakeTimers();
    try {
      let n = 0;
      const p = waitFor(() => ({ ok: true, value: ++n >= 3 ? n : null }), { timeoutMs: 10_000, intervalMs: 100 });
      await vi.advanceTimersByTimeAsync(250);
      expect(await p).toEqual({ ok: true, value: 3 });

      const ctrl = new AbortController();
      const q = waitFor(() => ({ ok: true, value: null }), { timeoutMs: 10_000, signal: ctrl.signal });
      ctrl.abort();
      expect(await q).toBeNull();

      const t = waitFor(() => ({ ok: true, value: null }), { timeoutMs: 500, intervalMs: 100 });
      await vi.advanceTimersByTimeAsync(600);
      expect(await t).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('fetchPageImages', () => {
  it('accepts only page scans on assets.crowdmark.com (both fixture URL shapes)', () => {
    expect(isPageImageUrl(IMAGES[0]!.url)).toBe(true);
    expect(isPageImageUrl(AT_HOME_IMG)).toBe(true);
    expect(isPageImageUrl('https://www.gravatar.com/avatar.php/0?d=identicon')).toBe(false);
    expect(isPageImageUrl('http://assets.crowdmark.com/exam_pages/x')).toBe(false);
    expect(isPageImageUrl('https://assets.crowdmark.com.evil.example/exam_pages/x')).toBe(false);
  });

  it('fetches one at a time without credentials, converting other formats to JPEG', async () => {
    let inFlight = 0;
    let max = 0;
    const fetcher = vi.fn(async (url: string, init: RequestInit) => {
      inFlight++;
      max = Math.max(max, inFlight);
      await new Promise((r) => setTimeout(r, 1));
      inFlight--;
      expect(init.credentials).toBe('omit');
      expect(init.mode).toBe('cors');
      return new Response(url === IMAGES[0]!.url ? JPEG_24x32 : WEBP_8x8, { status: 200 });
    });
    const toJpeg = vi.fn(async () => JPEG_24x32);
    const progress = vi.fn();
    const out = await fetchPageImages(IMAGES, { fetcher, toJpeg, onProgress: progress });
    expect(max).toBe(1);
    expect(out).toHaveLength(2);
    expect(toJpeg).toHaveBeenCalledTimes(1);
    expect(progress).toHaveBeenLastCalledWith(2, 2);
  });

  it('refuses other addresses and failed responses', async () => {
    const fetcher = vi.fn(async () => new Response('', { status: 403 }));
    await expect(fetchPageImages([{ ...IMAGES[0]!, url: 'https://example.com/a.jpg' }], { fetcher })).rejects.toThrow(/address/);
    expect(fetcher).not.toHaveBeenCalled();
    await expect(fetchPageImages(IMAGES, { fetcher })).rejects.toThrow(/HTTP 403/);
  });
});

describe('Archive features', () => {
  const sendMessage = vi.fn();
  const untimed = { slug: 'w1-bd793', type: 'ExamMaster::AtHome', timed: false, submitted: true };
  const bundle = {
    buildAssessmentPdf: vi.fn(),
    downloadAssessmentPdf: vi.fn(async () => 'MATH 135 - W1 - Graded.pdf'),
    runJob: vi.fn(async () => {}),
    sendJobResult: vi.fn(async () => {}),
    runCourseArchive: vi.fn(),
  };

  beforeEach(() => {
    vi.stubGlobal('chrome', { runtime: { sendMessage } });
    sendMessage.mockReset();
    Object.values(bundle).forEach((f) => f.mockClear());
    vi.spyOn(archive.bundleLoader, 'load').mockResolvedValue(bundle as never);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    document.getElementById('markwise-archive-host')?.remove();
  });

  const panelText = () => document.getElementById('markwise-archive-host')?.shadowRoot?.textContent ?? '';
  const button = (label: RegExp) =>
    [...(document.getElementById('markwise-archive-host')?.shadowRoot?.querySelectorAll('button') ?? [])].find(
      (b) => !b.hidden && label.test(b.textContent ?? ''),
    ) as HTMLButtonElement | undefined;

  it('never starts on a timed assessment and adds nothing to the page', async () => {
    const h = archive.startAssessmentArchive({ kind: 'assessment', slug: 'x', info: { ...untimed, timed: true } });
    await flush();
    expect(sendMessage).not.toHaveBeenCalled();
    expect(parsers.parseGradedAssessment).not.toHaveBeenCalled();
    expect(document.getElementById('markwise-archive-host')).toBeNull();
    h.stop();
    expect(archive.archiveAssessmentFeature.appliesTo!({ kind: 'assessment', slug: 'x', info: { ...untimed, timed: true } })).toBe(false);
  });

  it('shows "Download PDF" on a graded page and downloads with fresh image links', async () => {
    sendMessage.mockResolvedValue({ jobId: null });
    parsers.parseGradedAssessment.mockReturnValue(MOCK_W1);
    parsers.getGradedPageImages.mockReturnValue(IMAGES);
    const h = archive.startAssessmentArchive({ kind: 'assessment', slug: 'w1-bd793', info: untimed });
    await flush();
    expect(panelText()).toContain('Download PDF');
    const fresh = IMAGES.map((i) => ({ ...i, url: i.url.replace('REDACTED', 'NEW') }));
    parsers.getGradedPageImages.mockReturnValue(fresh);
    button(/Download PDF/)!.click();
    await flush();
    expect(bundle.downloadAssessmentPdf).toHaveBeenCalledWith({ assessment: MOCK_W1, images: fresh }, expect.anything());
    expect(panelText()).toContain('Saved “MATH 135 - W1 - Graded.pdf”');
    h.stop();
    expect(document.getElementById('markwise-archive-host')).toBeNull();
  });

  it('shows nothing while the parsers are not implemented', async () => {
    sendMessage.mockResolvedValue({ jobId: null });
    parsers.parseGradedAssessment.mockImplementation(() => {
      throw new NotImplementedError('parseGradedAssessment');
    });
    const h = archive.startAssessmentArchive({ kind: 'assessment', slug: 'w1-bd793', info: untimed });
    await flush();
    expect(document.getElementById('markwise-archive-host')).toBeNull();
    h.stop();
  });

  it('in a job tab, builds the PDF and sends it back with no button', async () => {
    sendMessage.mockResolvedValue({ jobId: 'job-1' });
    parsers.parseGradedAssessment.mockReturnValue(MOCK_W1);
    parsers.getGradedPageImages.mockReturnValue(IMAGES);
    const h = archive.startAssessmentArchive({ kind: 'assessment', slug: 'w1-bd793', info: untimed });
    await flush();
    expect(bundle.runJob).toHaveBeenCalledWith('job-1', { assessment: MOCK_W1, images: IMAGES });
    expect(button(/Download/)).toBeUndefined();
    expect(panelText()).toContain('closes by itself');
    h.stop();
  });

  it('in a job tab without parsers, reports "no-parser" at once', async () => {
    sendMessage.mockResolvedValue({ jobId: 'job-2' });
    parsers.parseGradedAssessment.mockImplementation(() => {
      throw new NotImplementedError('parseGradedAssessment');
    });
    const h = archive.startAssessmentArchive({ kind: 'assessment', slug: 'w1-bd793', info: untimed });
    await flush();
    expect(bundle.sendJobResult).toHaveBeenCalledWith('job-2', { ok: false, reason: 'no-parser' });
    h.stop();
  });

  it('course page: lists graded work, runs the archive, and can cancel', async () => {
    const links = [
      { assessmentId: 'w1-bd793', url: 'https://app.crowdmark.com/student/assessments/w1-bd793' },
      { assessmentId: 'w2-42c4b', url: 'https://app.crowdmark.com/student/assessments/w2-42c4b' },
    ];
    parsers.listCourseGradedAssessments.mockReturnValue(links);
    sendMessage.mockResolvedValue({ ok: true });
    let release!: () => void;
    bundle.runCourseArchive.mockImplementation(async ({ signal, onProgress }) => {
      onProgress({ done: 0, total: 2, current: links[0] });
      await new Promise<void>((r) => {
        release = r;
        signal.addEventListener('abort', () => r());
      });
      return { files: [], failures: [], cancelled: signal.aborted, zipName: null };
    });
    const h = archive.startCourseArchive({ kind: 'course', courseSlug: 'math-135-fall-2026' });
    await flush();
    expect(panelText()).toContain('Download all graded work (2)');
    button(/Download all/)!.click();
    await flush();
    expect(bundle.runCourseArchive).toHaveBeenCalledWith(expect.objectContaining({ courseSlug: 'math-135-fall-2026', links }));
    expect(panelText()).toContain('Opening 1 of 2');
    button(/Cancel/)!.click();
    await flush();
    expect(sendMessage).toHaveBeenCalledWith({ type: 'markwise:archive-cancel' });
    expect(panelText()).toContain('Cancelled');
    void release;
    h.stop();
  });

  it('course page: reports the saved ZIP and what was left out', async () => {
    const links = [{ assessmentId: 'w1-bd793', url: 'https://app.crowdmark.com/student/assessments/w1-bd793' }];
    parsers.listCourseGradedAssessments.mockReturnValue(links);
    bundle.runCourseArchive.mockResolvedValue({
      files: [{ name: 'a.pdf', bytes: new Uint8Array() }],
      failures: [{ link: links[0], reason: 'timeout' }],
      cancelled: false,
      zipName: 'MATH 135 - Graded work.zip',
    });
    const h = archive.startCourseArchive({ kind: 'course', courseSlug: 'math-135-fall-2026' });
    await flush();
    button(/Download all/)!.click();
    await flush();
    expect(panelText()).toContain('Saved 1 PDF in “MATH 135 - Graded work.zip”');
    expect(panelText()).toContain('1 not included');
    h.stop();
  });
});
