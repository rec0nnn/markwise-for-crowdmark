// Placeholder tests for the graded-assessment parser stubs. Agent A replaces these with
// fixture tests once the parsers are implemented.
import { describe, expect, it } from 'vitest';
import {
  NotImplementedError,
  getGradedPageImages,
  listCourseGradedAssessments,
  parseGradedAssessment,
} from '../src/content/crowdmark/graded';

describe('graded parsers (stubs)', () => {
  it('throw NotImplementedError until implemented', () => {
    const doc = document.implementation.createHTMLDocument('x');
    expect(() => parseGradedAssessment(doc, 'https://app.crowdmark.com/student/assessments/w3-13afe')).toThrow(
      NotImplementedError,
    );
    expect(() => getGradedPageImages(doc)).toThrow(NotImplementedError);
    expect(() => listCourseGradedAssessments(doc)).toThrow(NotImplementedError);
  });
});
