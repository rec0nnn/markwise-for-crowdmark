// Smart Upload starts only once the page shows an upload box (a real graded page has none).
import { afterEach, describe, expect, it } from 'vitest';
import { whenUploadBoxAppears } from '../src/content/crowdmark/upload-page';
import atHomeHtml from '../fixtures/assignment-graded.html?raw';
import proctoredHtml from '../fixtures/assessment-graded-proctored.html?raw';
import uploadHtml from '../fixtures/assumed/assignment-upload.html?raw';

const load = (html: string) => new DOMParser().parseFromString(html, 'text/html').body.innerHTML;
const tick = () => new Promise((r) => setTimeout(r, 0));

afterEach(() => {
  document.body.innerHTML = '';
});

describe('whenUploadBoxAppears', () => {
  it('real graded pages have no upload box, so it never starts there', async () => {
    for (const page of [atHomeHtml, proctoredHtml]) {
      document.body.innerHTML = load(page);
      const box = whenUploadBoxAppears();
      let done: boolean | null = null;
      void box.ready.then((v) => (done = v));
      await tick();
      expect(done).toBeNull();
      box.cancel();
      await tick();
      expect(done).toBe(false);
    }
  });

  it('starts at once on an upload page (assumed structure)', async () => {
    document.body.innerHTML = load(uploadHtml);
    await expect(whenUploadBoxAppears().ready).resolves.toBe(true);
  });

  it('starts when the app renders the upload box later', async () => {
    document.body.innerHTML = '<main></main>';
    const box = whenUploadBoxAppears();
    document.querySelector('main')!.innerHTML = '<div><input type="file"></div>';
    await expect(box.ready).resolves.toBe(true);
  });
});
