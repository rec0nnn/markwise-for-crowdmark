import { describe, expect, it } from 'vitest';
import { applyCourseNames, mergeAssessments, type SeenAssessment } from '../src/shared/merge';

const seen = (over: Partial<SeenAssessment> = {}): SeenAssessment => ({
  id: 'a',
  slug: 'w1',
  courseSlug: 'math-135',
  title: 'W1',
  kind: 'ExamMaster::AtHome',
  due: '2026-10-01T20:00:00.000Z',
  submittedAt: null,
  gradedAt: null,
  url: 'https://app.crowdmark.com/student/assessments/w1',
  ...over,
});

describe('mergeAssessments', () => {
  it('adds new records with first/last seen times', () => {
    const out = mergeAssessments({}, [seen()], 'T1');
    expect(out.a).toMatchObject({ title: 'W1', firstSeenAt: 'T1', lastSeenAt: 'T1' });
  });

  it('updates status and due date but keeps firstSeenAt', () => {
    const first = mergeAssessments({}, [seen()], 'T1');
    const out = mergeAssessments(first, [seen({ submittedAt: '2026-09-30T00:00:00.000Z', due: '2026-10-02T20:00:00.000Z' })], 'T2');
    expect(out.a).toMatchObject({
      submittedAt: '2026-09-30T00:00:00.000Z',
      due: '2026-10-02T20:00:00.000Z',
      firstSeenAt: 'T1',
      lastSeenAt: 'T2',
    });
  });

  it('never deletes records that are no longer listed', () => {
    const first = mergeAssessments({}, [seen({ id: 'a' }), seen({ id: 'b' })], 'T1');
    const out = mergeAssessments(first, [seen({ id: 'a' })], 'T2');
    expect(Object.keys(out).sort()).toEqual(['a', 'b']);
  });

  it('keeps a known course name when the new data has none', () => {
    const first = mergeAssessments({}, [seen({ courseName: 'MATH 135' })], 'T1');
    expect(mergeAssessments(first, [seen()], 'T2').a!.courseName).toBe('MATH 135');
  });
});

describe('applyCourseNames', () => {
  it('fills names and returns the same object when nothing changed', () => {
    const recs = mergeAssessments({}, [seen()], 'T1');
    const named = applyCourseNames(recs, { 'math-135': 'MATH 135 - Fall 2026' });
    expect(named.a!.courseName).toBe('MATH 135 - Fall 2026');
    expect(applyCourseNames(named, { 'math-135': 'MATH 135 - Fall 2026' })).toBe(named);
  });
});
