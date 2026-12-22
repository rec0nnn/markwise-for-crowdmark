import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  FeatureRunner,
  pageContextFor,
  wantedFeatures,
  type ContentFeature,
  type PageContext,
} from '../src/content/features/registry';
import { FEATURES } from '../src/content/features/index';
import type { AssessmentInfo } from '../src/content/crowdmark/assessment';
import { DEFAULT_SETTINGS } from '../src/shared/types';

const untimed: AssessmentInfo = { slug: 'w3-13afe', type: 'ExamMaster::AtHome', timed: false, submitted: true };
const timed: AssessmentInfo = { ...untimed, timed: true };
const lookup = (info?: AssessmentInfo) => (slug: string) => (info?.slug === slug ? info : undefined);

describe('pageContextFor (timed-assessment gate)', () => {
  it('gives no context on an assessment page until metadata says it is untimed', () => {
    expect(pageContextFor('/student/assessments/w3-13afe', lookup())).toBeNull();
    expect(pageContextFor('/student/assessments/w3-13afe', lookup(timed))).toBeNull();
    expect(pageContextFor('/student/assessments/w3-13afe', lookup(untimed))).toEqual({
      kind: 'assessment',
      slug: 'w3-13afe',
      info: untimed,
    });
  });

  it('never uses metadata of a different assessment', () => {
    expect(pageContextFor('/student/assessments/other', lookup(untimed))).toBeNull();
  });

  it('recognises course and course-list pages', () => {
    expect(pageContextFor('/student/courses/math-135-fall-2026', lookup())).toEqual({
      kind: 'course',
      courseSlug: 'math-135-fall-2026',
    });
    expect(pageContextFor('/student/courses/', lookup())).toEqual({ kind: 'course-list' });
    expect(pageContextFor('/', lookup())).toEqual({ kind: 'course-list' });
    expect(pageContextFor('/student/settings', lookup())).toBeNull();
  });
});

describe('wantedFeatures', () => {
  const assessment = pageContextFor('/student/assessments/w3-13afe', lookup(untimed))!;
  const ids = (page: PageContext | null, settings = DEFAULT_SETTINGS) =>
    wantedFeatures(FEATURES, page, settings).map((f) => f.id);

  it('registers grades, smart-upload and archive', () => {
    expect(FEATURES.map((f) => f.id)).toEqual(['grades', 'smart-upload', 'archive', 'archive', 'ask-ai']);
  });

  it('runs assessment features only on untimed assessment pages', () => {
    expect(ids(assessment)).toEqual(['grades', 'smart-upload', 'archive', 'ask-ai']);
    expect(ids(null)).toEqual([]);
    // Even if a timed context were built by mistake, nothing runs.
    expect(ids({ kind: 'assessment', slug: 'x', info: { ...timed, slug: 'x' } })).toEqual([]);
  });

  it('Smart Upload needs the same conditions as the Guard', () => {
    const proctored = { ...assessment, info: { ...untimed, type: 'ExamMaster::Proctored' } } as PageContext;
    expect(ids(proctored)).toEqual(['grades', 'archive', 'ask-ai']);
  });

  it('runs Archive on course pages', () => {
    expect(ids({ kind: 'course', courseSlug: 'math-135-fall-2026' })).toEqual(['archive']);
  });

  it('respects the settings switches', () => {
    expect(ids(assessment, { ...DEFAULT_SETTINGS, gradesEnabled: false, smartUploadEnabled: false })).toEqual(['archive', 'ask-ai']);
    expect(
      ids(assessment, {
        ...DEFAULT_SETTINGS,
        gradesEnabled: false,
        smartUploadEnabled: false,
        archiveEnabled: false,
        askAiEnabled: false,
      }),
    ).toEqual([]);
  });
});

describe('FeatureRunner', () => {
  afterEach(() => vi.restoreAllMocks());

  function fake(id: ContentFeature['id']) {
    const stop = vi.fn();
    const start = vi.fn(() => ({ stop }));
    const f: ContentFeature = { id, setting: 'gradesEnabled', pages: ['assessment'], start };
    return { f, start, stop };
  }
  const flush = () => new Promise((r) => setTimeout(r, 0));
  const page = (slug: string): PageContext => ({ kind: 'assessment', slug, info: { ...untimed, slug } });

  it('starts once per page, restarts on navigation, stops when the gate closes', async () => {
    const { f, start, stop } = fake('grades');
    const runner = new FeatureRunner([f]);
    runner.update(page('a'), DEFAULT_SETTINGS);
    runner.update(page('a'), DEFAULT_SETTINGS);
    await flush();
    expect(start).toHaveBeenCalledTimes(1);
    runner.update(page('b'), DEFAULT_SETTINGS);
    await flush();
    expect(stop).toHaveBeenCalledTimes(1);
    expect(start).toHaveBeenCalledTimes(2);
    runner.update(null, DEFAULT_SETTINGS);
    await flush();
    expect(stop).toHaveBeenCalledTimes(2);
    expect(runner.runningIds()).toEqual([]);
  });

  it('a feature that throws on start does not break the others', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const bad: ContentFeature = {
      id: 'archive',
      setting: 'gradesEnabled',
      pages: ['assessment'],
      start: () => {
        throw new Error('boom');
      },
    };
    const { f, start } = fake('grades');
    const runner = new FeatureRunner([bad, f]);
    runner.update(page('a'), DEFAULT_SETTINGS);
    await flush();
    expect(start).toHaveBeenCalledTimes(1);
    runner.stopAll();
  });
});
