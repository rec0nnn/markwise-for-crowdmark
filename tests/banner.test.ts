import { describe, expect, it } from 'vitest';
import { showBanner } from '../src/content/ui/banner';

describe('showBanner', () => {
  it('shows one alert with text only, and dismisses', () => {
    showBanner({ tone: 'error', title: 'Upload failed: <b>W3</b>', body: 'Check your pages.' });
    showBanner({ tone: 'error', title: 'Upload failed: W4', body: 'Check your pages.' });
    const hosts = document.querySelectorAll('#markwise-banner-host');
    expect(hosts).toHaveLength(1);
    const root = hosts[0]!.shadowRoot!;
    expect(root.querySelector('[role="alert"]')!.textContent).toContain('Upload failed: W4');
    expect(root.querySelector('b')).toBeNull(); // text, never HTML
    expect(root.textContent).toContain('not affiliated with Crowdmark');
    root.querySelector('button')!.click();
    expect(document.getElementById('markwise-banner-host')).toBeNull();
  });
});
