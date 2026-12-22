// Content-feature registry. Integrator-owned: feature agents implement a ContentFeature in their
// own folder; only the integrator adds it to the list in ./index.ts.
//
// The timed-assessment check runs here, before any feature: on an assessment page no feature
// starts until Crowdmark's assessment metadata has been read AND says the assessment is not
// timed. Unknown, missing or timed metadata means nothing starts (and anything running stops).

import { guardEligible, type AssessmentInfo } from '../crowdmark/assessment';
import type { Settings } from '../../shared/types';

/** Where the student is. Features never see a timed (or not-yet-checked) assessment page. */
export type PageContext =
  | { kind: 'course-list' }
  | { kind: 'course'; courseSlug: string }
  /** `info.timed` is always false here. */
  | { kind: 'assessment'; slug: string; info: AssessmentInfo };

export type PageKind = PageContext['kind'];

export interface FeatureHandle {
  /** Remove every listener and element the feature added. Called on navigation and when turned off. */
  stop(): void;
}

/** The settings flag that turns a feature on and off (Settings, src/shared/types.ts). */
export type FeatureSettingKey = 'gradesEnabled' | 'smartUploadEnabled' | 'archiveEnabled' | 'askAiEnabled';

export interface ContentFeature {
  id: 'grades' | 'smart-upload' | 'archive' | 'ask-ai';
  setting: FeatureSettingKey;
  /** Page kinds the feature may run on. */
  pages: readonly PageKind[];
  /** Extra condition on top of `pages`, e.g. "only untimed upload assignments". */
  appliesTo?(page: PageContext): boolean;
  /**
   * Starts the feature on this page. Keep this module light: it is bundled into the content
   * script that runs on every Crowdmark page. Load heavy code (pdf.js, pdf-lib, jszip) with
   * loadLazyBundle(). Must not throw on the page; errors are caught and logged.
   */
  start(page: PageContext): FeatureHandle | Promise<FeatureHandle>;
}

const SLUG = /^[a-z0-9][a-z0-9-]*$/i;

/**
 * Works out the page context from the URL path. On assessment pages it needs the parsed
 * assessment metadata (see parseAssessmentInfo); returns null if it is missing or timed.
 */
export function pageContextFor(
  pathname: string,
  assessmentInfo: (slug: string) => AssessmentInfo | undefined,
): PageContext | null {
  const path = pathname.replace(/\/+$/, '') || '/';
  const assessment = /^\/student\/assessments\/([^/]+)$/.exec(path);
  if (assessment) {
    let slug: string;
    try {
      slug = decodeURIComponent(assessment[1]!);
    } catch {
      return null;
    }
    const info = assessmentInfo(slug);
    if (!info || info.timed || info.slug !== slug) return null;
    return { kind: 'assessment', slug, info };
  }
  const course = /^\/student\/courses\/([^/]+)$/.exec(path);
  if (course) return SLUG.test(course[1]!) ? { kind: 'course', courseSlug: course[1]! } : null;
  if (path === '/' || path === '/student' || path === '/student/courses') return { kind: 'course-list' };
  return null;
}

/** The features that should be running on this page with these settings. */
export function wantedFeatures(
  features: readonly ContentFeature[],
  page: PageContext | null,
  settings: Settings,
): ContentFeature[] {
  if (!page) return [];
  if (page.kind === 'assessment' && page.info.timed) return []; // belt and braces
  return features.filter(
    (f) => settings[f.setting] && f.pages.includes(page.kind) && (f.appliesTo ? safe(() => f.appliesTo!(page)) : true),
  );
}

function safe(fn: () => boolean): boolean {
  try {
    return fn();
  } catch {
    return false;
  }
}

function pageKey(page: PageContext): string {
  if (page.kind === 'assessment') return `assessment:${page.slug}`;
  if (page.kind === 'course') return `course:${page.courseSlug}`;
  return page.kind;
}

/** Starts and stops features as the student moves around the single-page app. */
export class FeatureRunner {
  private running = new Map<string, { key: string; handle: Promise<FeatureHandle | null> }>();

  constructor(private readonly features: readonly ContentFeature[]) {}

  update(page: PageContext | null, settings: Settings): void {
    const wanted = new Set(wantedFeatures(this.features, page, settings));
    const key = page ? pageKey(page) : '';
    for (const [id, run] of this.running) {
      if (run.key !== key || ![...wanted].some((f) => f.id === id)) this.stop(id);
    }
    for (const f of wanted) {
      if (this.running.has(f.id) || !page) continue;
      const handle = Promise.resolve()
        .then(() => f.start(page))
        .catch((err: unknown) => {
          console.warn(`[Markwise] feature "${f.id}" failed to start`, err);
          return null;
        });
      this.running.set(f.id, { key, handle });
    }
  }

  stopAll(): void {
    for (const id of [...this.running.keys()]) this.stop(id);
  }

  /** Ids of features currently started (for tests). */
  runningIds(): string[] {
    return [...this.running.keys()];
  }

  private stop(id: string): void {
    const run = this.running.get(id);
    this.running.delete(id);
    void run?.handle.then((h) => {
      try {
        h?.stop();
      } catch (err) {
        console.warn(`[Markwise] feature "${id}" failed to stop`, err);
      }
    });
  }
}

/** Lazily built bundles: dist/<name>/<name>.js, built from src/content/<name>/entry.ts. */
export type LazyBundle = 'smart-upload' | 'archive' | 'ask-ai';

/**
 * Loads a feature's heavy code from its own bundle, like the Guard does. Each bundle is listed
 * in web_accessible_resources (Crowdmark origin only) by manifest.config.ts.
 */
export async function loadLazyBundle<T>(name: LazyBundle): Promise<T> {
  return (await import(/* @vite-ignore */ chrome.runtime.getURL(`${name}/${name}.js`))) as T;
}

/** Re-exported so features can share the Guard's notion of an "untimed upload assignment". */
export { guardEligible };
