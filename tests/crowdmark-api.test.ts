import { describe, expect, it, vi } from 'vitest';
import {
  classifyApiUrl,
  parseCourseAssignments,
  parseCourseDetail,
  parseCourseList,
} from '../src/content/crowdmark/api';

import studentCourses from '../fixtures/api/student-courses.json';
import courseMath135 from '../fixtures/api/student-course-math-135.json';
import assignmentsMath135 from '../fixtures/api/student-assignments-math-135.json';
import assignmentsMath137 from '../fixtures/api/student-assignments-math-137.json';
import assignmentsCs135 from '../fixtures/api/student-assignments-cs-135.json';

const FIXTURES: Record<string, unknown> = {
  'student-courses.json': studentCourses,
  'student-course-math-135.json': courseMath135,
  'student-assignments-math-135.json': assignmentsMath135,
  'student-assignments-math-137.json': assignmentsMath137,
  'student-assignments-cs-135.json': assignmentsCs135,
};
/** Fresh copy of a saved Crowdmark response from fixtures/api/. */
const fixture = (name: string): unknown => structuredClone(FIXTURES[name]);

vi.spyOn(console, 'warn').mockImplementation(() => {});

describe('classifyApiUrl', () => {
  it('accepts the course list, course detail and per-course assignment list', () => {
    expect(classifyApiUrl('/api/v2/student/courses?include%5B%5D=course-archivation')).toEqual({ kind: 'courses' });
    expect(classifyApiUrl('https://app.crowdmark.com/api/v2/student/courses/math-135-fall-2026')).toEqual({
      kind: 'course',
      courseSlug: 'math-135-fall-2026',
    });
    expect(
      classifyApiUrl(
        '/api/v2/student/assignments?fields%5Bexam-masters%5D%5B%5D=type&fields%5Bexam-masters%5D%5B%5D=title&filter%5Bcourse%5D=math-135-fall-2026',
      ),
    ).toEqual({ kind: 'course-assignments', courseSlug: 'math-135-fall-2026' });
  });

  it('ignores the assessment-page request (could be a timed assessment)', () => {
    expect(
      classifyApiUrl(
        '/api/v2/student/assignments?fields%5Bexam-masters%5D%5B%5D=is-timed-enabled&filter%5Bexam-master-slug%5D=w3-13afe&include%5B%5D=course',
      ),
    ).toBeNull();
    // Even if a course filter is also present.
    expect(
      classifyApiUrl('/api/v2/student/assignments?filter%5Bcourse%5D=x&filter%5Bexam-master-slug%5D=w3'),
    ).toBeNull();
  });

  it('ignores everything else', () => {
    for (const u of [
      '/api/v2/account',
      '/api/v2/session',
      '/api/v1/submission_logs/60014236-9f8f-4286-8b48-e379bdbdf542',
      '/api/v1/student/results/dfc3cb97',
      '/api/v2/student/assignments',
      'https://evil.example.com/api/v2/student/courses',
      'not a url at all ::',
    ]) {
      expect(classifyApiUrl(u), u).toBeNull();
    }
  });
});

describe('parseCourseList', () => {
  it('reads course slugs and names from the fixture', () => {
    expect(parseCourseList(fixture('student-courses.json'))).toEqual([
      { slug: 'cs-135-fall-2026', name: 'CS 135 (Fall 2026)' },
      { slug: 'math-137-fall-2026', name: 'MATH 137 - Fall 2026' },
      { slug: 'math-135-fall-2026', name: 'MATH 135 - Fall 2026' },
    ]);
  });

  it('returns null instead of throwing on junk', () => {
    expect(parseCourseList(null)).toBeNull();
    expect(parseCourseList({ data: 'nope' })).toBeNull();
    expect(parseCourseList({ data: [{ id: 1 }, 'x'] })).toEqual([]);
  });
});

describe('parseCourseDetail', () => {
  it('reads one course', () => {
    expect(parseCourseDetail(fixture('student-course-math-135.json'))).toEqual({
      slug: 'math-135-fall-2026',
      name: 'MATH 135 - Fall 2026',
    });
  });
  it('returns null on junk', () => {
    expect(parseCourseDetail({})).toBeNull();
  });
});

describe('parseCourseAssignments', () => {
  it('reads at-home assignments with due dates and skips proctored ones (MATH 135)', () => {
    const out = parseCourseAssignments(fixture('student-assignments-math-135.json'), 'math-135-fall-2026', 'MATH 135');
    expect(out).not.toBeNull();
    expect(out!.map((r) => r.title)).toEqual(['W3', 'W2', 'W1', 'W0']);
    expect(out![0]).toEqual({
      id: 'b5b97ed0-01e0-42b8-a76e-5c7f46a7b54c',
      slug: 'w3-13afe',
      courseSlug: 'math-135-fall-2026',
      courseName: 'MATH 135',
      title: 'W3',
      kind: 'ExamMaster::AtHome',
      due: '2026-09-30T20:05:59.000Z',
      submittedAt: '2026-09-30T07:32:21.778Z',
      gradedAt: '2026-10-07T00:50:52.555Z',
      url: 'https://app.crowdmark.com/student/assessments/w3-13afe',
    });
  });

  it('returns an empty list for courses with only proctored assessments', () => {
    expect(parseCourseAssignments(fixture('student-assignments-cs-135.json'), 'cs-135-fall-2026')).toEqual([]);
    expect(parseCourseAssignments(fixture('student-assignments-math-137.json'), 'math-137-fall-2026')).toEqual([]);
  });

  it('treats a missing submitted-at as not submitted', () => {
    const body = structuredClone(fixture('student-assignments-math-135.json')) as {
      data: { attributes: Record<string, unknown> }[];
    };
    body.data[0]!.attributes['submitted-at'] = null;
    body.data[0]!.attributes['marks-sent-at'] = null;
    const out = parseCourseAssignments(body, 'math-135-fall-2026');
    expect(out![0]!.submittedAt).toBeNull();
    expect(out![0]!.gradedAt).toBeNull();
  });

  it('never throws, and skips rows it cannot read', () => {
    expect(parseCourseAssignments(undefined, 'x')).toBeNull();
    expect(parseCourseAssignments('[]', 'x')).toBeNull();
    expect(
      parseCourseAssignments({ data: [null, { type: 'assignments', attributes: { due: '2026-01-01T00:00:00Z' } }] }, 'x'),
    ).toEqual([]);
  });
});
