// Page positions don't depend on Crowdmark's page numbers. pageRefs mean "the Nth picture the graded
// page shows": numbers only set the order (scanned tests start at 2 because the cover isn't shown,
// and numbers may skip), and a page with no picture (an unanswered at-home question) has no
// position. Checked against the real saved CS 135 Midterm, read both from its data and its page.
import { describe, expect, it } from 'vitest';
import midtermResultText from '../fixtures/api/student-result-cs135-midterm.json?raw';
import proctoredHtml from '../fixtures/assessment-graded-proctored.html?raw';
import w3ResultText from '../fixtures/api/student-result-w3.json?raw';
import atHomeHtml from '../fixtures/assignment-graded.html?raw';
import { getGradedPageImages, parseGradedAssessment, parseStudentResult } from '../src/content/crowdmark/graded';

const URL = 'https://app.crowdmark.com/student/assessments/fall-2026-cs-135-midterm';
type Rec = { type: string; id: string; attributes: Record<string, unknown>; relationships?: Record<string, unknown> };
const original = JSON.parse(midtermResultText) as { included: Rec[] };
const pagesOf = (b: { included: Rec[] }) =>
  b.included.filter((r) => r.type === 'exam-pages').sort((x, y) => Number(x.attributes.number) - Number(y.attributes.number));
const refs = (b: unknown) => Object.fromEntries(parseStudentResult(b, URL)!.questions.map((q) => [q.label, q.pageRefs]));

describe('page positions', () => {
  const doc = new DOMParser().parseFromString(proctoredHtml, 'text/html');

  it('the data and the page agree on every question\'s pictures', () => {
    const fromPage = Object.fromEntries(
      parseGradedAssessment(doc, URL)!.questions.filter((q) => q.pageRefs.length).map((q) => [q.label, q.pageRefs]),
    );
    const fromData = refs(original);
    for (const [label, pages] of Object.entries(fromPage)) expect(fromData[label], label).toEqual(pages);
    expect(Math.max(...Object.values(fromData).flat())).toBe(getGradedPageImages(doc).length);
  });

  it('the same holds on the real at-home W3', () => {
    const w3 = new DOMParser().parseFromString(atHomeHtml, 'text/html');
    const url = 'https://app.crowdmark.com/student/assessments/w3-13afe';
    const fromData = Object.fromEntries(parseStudentResult(JSON.parse(w3ResultText), url)!.questions.map((q) => [q.label, q.pageRefs]));
    for (const q of parseGradedAssessment(w3, url)!.questions) if (q.pageRefs.length) expect(fromData[q.label], q.label).toEqual(q.pageRefs);
  });

  it('renumbering (other start, gaps) changes nothing', () => {
    const edited = structuredClone(original);
    pagesOf(edited).forEach((p, i) => (p.attributes.number = 100 + i * 7));
    expect(refs(edited)).toEqual(refs(original));
  });

  it('a page with no picture shifts nothing after it', () => {
    const edited = structuredClone(original);
    // A blank extra page between the first two, as on an at-home assessment with an unanswered question.
    const [first] = pagesOf(edited);
    edited.included.push({ ...structuredClone(first!), id: 'blank', attributes: { ...first!.attributes, url: null, number: Number(first!.attributes.number) + 0.5 } });
    expect(refs(edited)).toEqual(refs(original));
  });

  it('a multiple-choice question linked to no page gets the bubble sheet ("is-omr")', () => {
    const omr = pagesOf(original).map((p, i) => (p.attributes['is-omr'] === true ? i + 1 : null)).filter((n) => n !== null);
    expect(omr.length).toBeGreaterThan(0);
    expect(refs(original)['MC p1']).toEqual(omr);
    // As on the real MATH 137 Midterm: the question's template page matches no scanned page.
    const edited = structuredClone(original);
    const q = edited.included.find((r) => r.type === 'exam-questions' && r.attributes.label === 'MC p1')!;
    const mqId = (q.relationships!['exam-master-question'] as { data: { id: string } }).data.id;
    const mq = edited.included.find((r) => r.type === 'exam-master-questions' && r.id === mqId)!;
    (mq.relationships!['exam-master-page'] as { data: { id: string } }).data.id = 'no-such-page';
    expect(refs(edited)).toEqual(refs(original));
  });
});
