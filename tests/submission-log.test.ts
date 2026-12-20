import { describe, expect, it, vi } from 'vitest';
import { isFailureEvent, parseSubmissionLog } from '../src/content/crowdmark/submission-log';
import { classifyApiUrl } from '../src/content/crowdmark/api';
import { recentReceipts } from '../src/popup/Receipts';
import logW0 from '../fixtures/api/submission-log-w0.json';
import logW3 from '../fixtures/api/submission-log-w3-group.json';
import type { Receipt } from '../src/shared/types';

vi.spyOn(console, 'warn').mockImplementation(() => {});

const W0 = '60014236-9f8f-4286-8b48-e379bdbdf542';
const W3 = 'b5b97ed0-01e0-42b8-a76e-5c7f46a7b54c';

const ev = (type: string, note: string, at: string) => ({
  type,
  note,
  created_at: at,
  user_email: 'someone@example.com',
  user_id: 1,
  user_display_name: 'Someone',
});

describe('classifyApiUrl: submission logs', () => {
  it('accepts the submission log endpoint with an assignment uuid', () => {
    expect(classifyApiUrl(`/api/v1/submission_logs/${W0}`)).toEqual({ kind: 'submission-log', assignmentId: W0 });
    expect(classifyApiUrl('/api/v1/submission_logs/not-a-uuid')).toBeNull();
    expect(classifyApiUrl(`/api/v1/submission_logs/${W0}/extra`)).toBeNull();
  });
});

describe('parseSubmissionLog (fixtures)', () => {
  it('individual submission with typed answers: processed, no files', () => {
    expect(parseSubmissionLog(logW0, W0)).toEqual({
      assignmentId: W0,
      submittedAt: '2026-09-10T14:57:23.566Z',
      processedAt: '2026-09-10T14:57:24.640Z',
      status: 'processed',
      files: [],
      failures: [],
    });
  });

  it('group submission: files with MD5s, a removed page is dropped', () => {
    const r = parseSubmissionLog(logW3, W3)!;
    expect(r.status).toBe('processed');
    expect(r.submittedAt).not.toBeNull();
    expect(r.processedAt! >= r.submittedAt!).toBe(true);
    expect(r.files.map((f) => `${f.question} ${f.name}`)).toEqual([
      'Q1(a) q1parta.png',
      'Q1(b) q1partb.png',
      'Q1(c) q1partc.png',
      'Q1(d) q1partd.png',
      'Q2 q2.jpeg',
      'Q3 q3.jpeg',
      'Q4(a) q4a.jpeg',
      'Q4(b) q4b.jpeg',
      'Q5 q5.pdf',
      'Q6 q6.jpeg',
    ]);
    // q2.jpeg was uploaded, removed and re-uploaded: the receipt keeps the second upload.
    expect(r.files.find((f) => f.name === 'q2.jpeg')!.md5).toBe('5daa0f1d8d6c9d7f1300e12b3a8613a6');
    expect(r.files.find((f) => f.name === 'q5.pdf')!.pages).toBe(2);
    expect(r.files.every((f) => /^[0-9a-f]{32}$/.test(f.md5!))).toBe(true);
  });

  it("never keeps groupmates' (or anyone's) names, emails or ids", () => {
    const json = JSON.stringify(parseSubmissionLog(logW3, W3));
    expect(json).not.toMatch(/@|Student Name|user_id|enrollment/);
  });
});

describe('parseSubmissionLog (synthetic)', () => {
  it('submitted but not processed yet', () => {
    const r = parseSubmissionLog(
      { events: [ev('submit_clicked', 'Clicked submit button', '2026-10-01T10:00:00Z'), ev('submission_time_logged', 'Submission time logged', '2026-10-01T10:00:01Z')] },
      W0,
    )!;
    expect(r.status).toBe('processing');
    expect(r.processedAt).toBeNull();
  });

  it('flags an upload failure that was not followed by successful processing', () => {
    const r = parseSubmissionLog(
      {
        events: [
          ev('uploading_files_complete', 'Uploaded 1 page to Q1: a.png::MD5::0123456789abcdef0123456789abcdef', '2026-10-01T09:00:00Z'),
          ev('submit_clicked', 'Clicked submit button', '2026-10-01T10:00:00Z'),
          ev('upload_failed', 'Upload failed', '2026-10-01T10:00:05Z'),
        ],
      },
      W0,
    )!;
    expect(r.status).toBe('failed');
    expect(r.failures).toEqual([{ at: '2026-10-01T10:00:05.000Z', note: 'Upload failed' }]);
  });

  it('ignores a failure that was fixed by a later successful submission', () => {
    const r = parseSubmissionLog(
      {
        events: [
          ev('upload_failed', 'Upload failed', '2026-10-01T09:00:00Z'),
          ev('submit_clicked', 'Clicked submit button', '2026-10-01T10:00:00Z'),
          ev('submission_processing_complete', 'Submission processing completed', '2026-10-01T10:00:02Z'),
        ],
      },
      W0,
    )!;
    expect(r.status).toBe('processed');
    expect(r.failures).toEqual([]);
  });

  it('a failure before any submit is still reported', () => {
    const r = parseSubmissionLog({ events: [ev('loaded_assignment', 'Upload failed: network', '2026-10-01T09:00:00Z')] }, W0)!;
    expect(r.status).toBe('failed');
    expect(r.submittedAt).toBeNull();
  });

  it('uses the latest submission when resubmitted, and sorts unordered events', () => {
    const r = parseSubmissionLog(
      {
        events: [
          ev('submission_processing_complete', 'Submission processing completed', '2026-10-02T10:00:02Z'),
          ev('submit_clicked', 'Clicked submit button', '2026-10-01T10:00:00Z'),
          ev('uploading_files_complete', 'Uploaded 1 page to Q1: late.png', '2026-10-02T09:00:00Z'),
          ev('submit_clicked', 'Clicked submit button', '2026-10-02T10:00:00Z'),
          ev('submission_processing_complete', 'Submission processing completed', '2026-10-01T10:00:02Z'),
        ],
      },
      W0,
    )!;
    expect(r.submittedAt).toBe('2026-10-02T10:00:00.000Z');
    expect(r.processedAt).toBe('2026-10-02T10:00:02.000Z');
    expect(r.files).toEqual([
      { question: 'Q1', name: 'late.png', md5: null, pages: 1, uploadedAt: '2026-10-02T09:00:00.000Z' },
    ]);
  });

  it('nothing to record for a log that was only viewed', () => {
    expect(parseSubmissionLog({ events: [ev('loaded_assignment', 'Viewed assignment page', '2026-10-01T09:00:00Z')] }, W0)).toBeNull();
  });

  it('never throws on junk', () => {
    expect(parseSubmissionLog(null, W0)).toBeNull();
    expect(parseSubmissionLog({ events: 'x' }, W0)).toBeNull();
    expect(parseSubmissionLog({ events: [null, 1, { type: 'x' }] }, W0)).toBeNull();
  });
});

describe('isFailureEvent', () => {
  it('matches failure wording but not ordinary events', () => {
    expect(isFailureEvent('upload_failed', '')).toBe(true);
    expect(isFailureEvent('x', 'Uploading failed for q1.png')).toBe(true);
    expect(isFailureEvent('uploading_files_complete', 'Uploaded 1 page to Q1: failed-attempt.png')).toBe(false);
    expect(isFailureEvent('submission_processing_complete', 'Submission processing completed')).toBe(false);
  });
});

describe('recentReceipts', () => {
  it('newest submission first, at most 5', () => {
    const mk = (id: string, submittedAt: string | null): Receipt => ({
      assignmentId: id, submittedAt, processedAt: null, status: 'processing', files: [], failures: [], savedAt: '2026-01-01T00:00:00Z',
    });
    const list = ['01', '05', '03', '02', '06', '04'].map((d) => mk(d, `2026-10-${d}T00:00:00Z`));
    expect(recentReceipts(list).map((r) => r.assignmentId)).toEqual(['06', '05', '04', '03', '02']);
  });
});
