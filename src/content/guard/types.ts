export type Issue =
  | { kind: 'empty-question'; question: string }
  | { kind: 'blank-page'; file: string; page: number; pages: number; question?: string; thumb?: string }
  | {
      kind: 'rotated-page';
      file: string;
      page: number;
      pages: number;
      orientation: 'sideways' | 'upside-down';
      question?: string;
      thumb?: string;
    }
  | { kind: 'heic'; file: string; question?: string }
  | { kind: 'image-too-large'; file: string; bytes: number; question?: string; thumb?: string }
  | { kind: 'pdf-too-large'; file: string; bytes: number; question?: string; thumb?: string };

export function describeIssue(i: Issue): { title: string; detail: string } {
  const where = 'question' in i && i.question ? ` (${i.question})` : '';
  const pageOf = (p: number, n: number) => (n > 1 ? `Page ${p} of ` : '');
  switch (i.kind) {
    case 'empty-question':
      return { title: `${i.question} is empty`, detail: 'Nothing is uploaded to this question.' };
    case 'blank-page':
      return { title: `${pageOf(i.page, i.pages)}${i.file}${where} looks blank`, detail: 'Over 99% of the page is white.' };
    case 'rotated-page':
      return {
        title: `${pageOf(i.page, i.pages)}${i.file}${where} looks ${i.orientation === 'sideways' ? 'sideways' : 'upside down'}`,
        detail: 'Based on the direction of the text on the page.',
      };
    case 'heic':
      return { title: `${i.file}${where} is a HEIC photo`, detail: 'Crowdmark may not accept HEIC. Convert it to JPG.' };
    case 'image-too-large':
      return { title: `${i.file}${where} is over 12 MB`, detail: 'Crowdmark rejects images over 12 MB.' };
    case 'pdf-too-large':
      return { title: `${i.file}${where} is over 25 MB`, detail: 'Crowdmark rejects PDFs over 25 MB.' };
  }
}

/** What fixes an issue, shown beside it in the dialog. */
export function fixFor(i: Issue): string {
  switch (i.kind) {
    case 'empty-question':
      return 'Add its pages, or leave it empty if that is on purpose.';
    case 'blank-page':
      return 'Remove the page, or rescan it if it should not be blank.';
    case 'rotated-page':
      return 'Rotate the page upright, then upload the file again.';
    case 'heic':
      return 'Converting it to JPG fixes this.';
    case 'image-too-large':
    case 'pdf-too-large':
      return 'Compressing it fixes this.';
  }
}
