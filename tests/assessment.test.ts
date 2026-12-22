import { describe, expect, it, vi } from 'vitest';
import {
  assessmentInfoSlug,
  guardEligible,
  parseAssessmentInfo,
} from '../src/content/crowdmark/assessment';
import { classifyApiUrl } from '../src/content/crowdmark/api';
import w3 from '../fixtures/api/assessment-w3.json';

vi.spyOn(console, 'warn').mockImplementation(() => {});

const URL_W3 =
  '/api/v2/student/assignments?fields%5Bexam-masters%5D%5B%5D=id&fields%5Bexam-masters%5D%5B%5D=is-timed-enabled&fields%5Bexam-masters%5D%5B%5D=timed-hours&fields%5Bexam-masters%5D%5B%5D=timed-minutes&filter%5Bexam-master-slug%5D=w3-13afe&include%5B%5D=course';

type Body = { included: { type: string; attributes: Record<string, unknown> }[] };
function withMaster(patch: Record<string, unknown>): unknown {
  const b = structuredClone(w3) as unknown as Body;
  const m = b.included.find((x) => x.type === 'exam-masters')!;
  Object.assign(m.attributes, patch);
  return b;
}

describe('assessment page metadata', () => {
  it('recognises only the assessment-page request', () => {
    expect(assessmentInfoSlug(URL_W3)).toBe('w3-13afe');
    expect(assessmentInfoSlug('/api/v2/student/assignments?filter%5Bcourse%5D=math-135-fall-2026')).toBeNull();
    expect(assessmentInfoSlug('/api/v2/student/courses')).toBeNull();
    // Deadline Hub still never reads it.
    expect(classifyApiUrl(URL_W3)).toBeNull();
  });

  it('reads the real W3 page: untimed, at-home, submitted', () => {
    const info = parseAssessmentInfo(w3, 'w3-13afe');
    expect(info).toEqual({ slug: 'w3-13afe', type: 'ExamMaster::AtHome', timed: false, submitted: true });
    expect(guardEligible(info)).toBe(true);
  });

  it('treats anything timed as timed', () => {
    expect(parseAssessmentInfo(withMaster({ 'is-timed-enabled': true }), 'w3-13afe')!.timed).toBe(true);
    expect(parseAssessmentInfo(withMaster({ 'timed-minutes': 90 }), 'w3-13afe')!.timed).toBe(true);
    expect(parseAssessmentInfo(withMaster({ 'timed-hours': 2 }), 'w3-13afe')!.timed).toBe(true);
    expect(guardEligible(parseAssessmentInfo(withMaster({ 'is-timed-enabled': true }), 'w3-13afe'))).toBe(false);
  });

  it('timing switched off is untimed, even with a leftover limit (real W1)', () => {
    expect(parseAssessmentInfo(withMaster({ 'is-timed-enabled': false, 'timed-hours': 1 }), 'w3-13afe')!.timed).toBe(false);
    expect(parseAssessmentInfo(withMaster({ 'is-timed-enabled': false, 'timed-minutes': 45 }), 'w3-13afe')!.timed).toBe(false);
    // Not set at all: a limit still counts as timed.
    expect(parseAssessmentInfo(withMaster({ 'is-timed-enabled': null, 'timed-hours': 1 }), 'w3-13afe')!.timed).toBe(true);
    expect(parseAssessmentInfo(withMaster({ 'is-timed-enabled': null, 'timed-hours': 'junk' }), 'w3-13afe')!.timed).toBe(true);
  });

  it('stays off when it cannot tell (fields missing, other types, junk)', () => {
    expect(parseAssessmentInfo(withMaster({ 'is-timed-enabled': undefined }), 'w3-13afe')!.timed).toBe(false);
    const b = structuredClone(w3) as unknown as Body;
    delete b.included.find((x) => x.type === 'exam-masters')!.attributes['is-timed-enabled'];
    expect(parseAssessmentInfo(b, 'w3-13afe')).toBeNull();
    expect(guardEligible(null)).toBe(false);
    expect(guardEligible(parseAssessmentInfo(withMaster({ type: 'ExamMaster::Proctored' }), 'w3-13afe'))).toBe(false);
    expect(parseAssessmentInfo(w3, 'some-other-slug')).toBeNull();
    expect(parseAssessmentInfo({}, 'w3-13afe')).toBeNull();
  });
});
