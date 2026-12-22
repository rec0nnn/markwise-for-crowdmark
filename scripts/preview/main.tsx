// Design preview (not shipped): every Markwise screen with sample data at http://localhost:5174.
// Run: npm run preview:ui   (&mode=light|dark forces a mode; &empty clears the sample data)
import './chrome-stub';
import { render } from 'preact';

const theme = new URLSearchParams(location.search).get('mode');
if (theme) document.documentElement.dataset.mode = theme;
const view = new URLSearchParams(location.search).get('view') ?? 'panel';

const NAV = ['panel', 'notebook', 'options', 'syllabus', 'onpage'];
// Dev-only chrome for switching views; not part of Markwise.
const nav = document.createElement('nav');
nav.id = 'preview-nav';
nav.innerHTML = NAV.map((v) => `<a href="?view=${v}${theme ? `&mode=${theme}` : ''}"${v === view ? ' aria-current="page"' : ''}>${v}</a>`).join('');
document.body.prepend(nav);
const navStyle = document.createElement('style');
navStyle.textContent = `#preview-nav{position:fixed;z-index:2147483647;top:6px;right:6px;display:flex;gap:4px;font:11px monospace;opacity:.55}
#preview-nav:hover{opacity:1}#preview-nav a{padding:2px 6px;background:#222;color:#fff;border-radius:3px;text-decoration:none}#preview-nav a[aria-current]{background:#c33}`;
document.head.append(navStyle);

const app = document.getElementById('app')!;
await import('../../src/shared/ui/tokens.css');
await import('../../src/shared/ui/components.css');

async function main() {
  if (view === 'panel') {
    await import('../../src/popup/popup.css');
    const { App } = await import('../../src/popup/App');
    app.style.cssText = 'width:380px;height:640px;border-right:1px dashed #888';
    render(<App />, app);
  } else if (view === 'notebook') {
    document.body.classList.add('mw-root'); // as src/study/index.html
    await import('../../src/study/study.css');
    const { StudyPage } = await import('../../src/study/StudyPage');
    render(<StudyPage search="?course=math-135-fall-2026" />, app);
  } else if (view === 'options') {
    await import('../../src/options/options.css');
    const { Options } = await import('../../src/options/Options');
    render(<Options />, app);
  } else if (view === 'syllabus') {
    document.body.classList.add('mw-root'); // as src/syllabus/index.html
    await import('../../src/popup/grades/grades.css');
    await import('../../src/syllabus/syllabus.css');
    const { SyllabusPage } = await import('../../src/syllabus/SyllabusPage');
    render(<SyllabusPage />, app);
  } else if (view === 'onpage') {
    document.body.style.cssText = 'margin:0;background:#f4f5f7;font-family:Helvetica,Arial,sans-serif';
    app.innerHTML = `<div style="max-width:780px;margin:40px auto;background:#fff;padding:40px;box-shadow:0 1px 3px rgba(0,0,0,.1)">
      <h1 style="margin:0 0 8px">W3</h1><p style="color:#555">My score <b style="color:#0a7d3b;font-size:28px">98.3%</b> (29.5/30)</p>
      <section class="main-content"><div style="height:900px;margin-top:24px;background:repeating-linear-gradient(#fff 0 28px,#e8eef7 28px 29px);border:1px solid #ddd"></div></section></div>`;
    const { createAskAiPanel } = await import('../../src/content/ask-ai/ui');
    const p = createAskAiPanel({
      providerName: 'Claude',
      questions: [
        { label: 'Q3', text: 'Q3 · 4.5/5' },
        { label: 'Q1', text: 'Q1 · 10/10' },
      ],
      offerPdf: true,
      questionOnPages: false,
      onSelect() {},
      onAsk() {},
      onPdf() {},
      onCopyPage() {},
      onPages() {},
      onShowPage() {},
    });
    p.pageChoice(11, [6]);
    p.open();
    p.status('Opened Claude with your question. Page 1 is copied: click the message box, press Ctrl+V, then Enter.');
    const { createArchivePanel } = await import('../../src/content/archive/ui');
    createArchivePanel({ title: 'Archive', onAction() {} }).idle(
      'Saves your graded work on this page as one PDF, with a cover page of your score and the grader comments.',
      'Download PDF',
    );
    const qp = new URLSearchParams(location.search);
    if (qp.has('modal')) {
      const { issueCountTitle, showModal } = await import('../../src/content/guard/modal');
      void showModal({
        title: issueCountTitle(3),
        intro: 'You can still submit.',
        issues: [
          { kind: 'empty-question', question: 'Q4' },
          { kind: 'blank-page', file: 'w10.pdf', page: 3, pages: 6, question: 'Q2' },
          { kind: 'rotated-page', file: 'w10.pdf', page: 5, pages: 6, question: 'Q3', orientation: 'sideways' },
        ],
        note: 'Page checks cover files you added on this page. If you already removed or replaced one, skip it.',
        buttons: [
          { value: 'back', label: 'Go back and fix', primary: true },
          { value: 'submit', label: 'Submit anyway' },
        ],
        cancelValue: 'back',
      });
    }
    if (qp.has('checking')) {
      const { waitForChecks } = await import('../../src/content/guard/modal');
      void waitForChecks([Promise.resolve(), new Promise(() => {}), new Promise(() => {})]);
    }
    if (qp.has('upload')) {
      document.querySelectorAll('#markwise-archive-host,#markwise-ask-ai-host').forEach((e) => e.remove());
      const { mountPanel } = await import('../../src/content/smart-upload/panel');
      const p = mountPanel();
      if (qp.get('upload') === 'open') p.open();
    }
    const { showBanner } = await import('../../src/content/ui/banner');
    if (qp.has('banner'))
      showBanner({
        tone: 'error',
        title: 'Upload failed: W8',
        body: "Crowdmark's log shows a failed upload at Mon, Dec 21, 10:40 PM and nothing processed after it. Open the assessment, check every question has your pages, then submit again.",
      });
    const receipt = qp.get('receipt');
    if (receipt) {
      const { receiptNotice, showReceiptNotice } = await import('../../src/content/ui/receipt');
      const { receiptNoticeAnchor } = await import('../../src/content/crowdmark/upload-page');
      const now = new Date();
      const ago = (min: number) => new Date(now.getTime() - min * 60_000).toISOString();
      const rec = { id: 'a', slug: 'w3', title: 'W3', due: new Date(now.getTime() + 86_400_000).toISOString() } as never;
      const base = { assignmentId: 'a', submittedAt: ago(8), processedAt: null, files: [], failures: [], savedAt: ago(1) };
      const r =
        receipt === 'processed' ? { ...base, status: 'processed' as const, processedAt: ago(6) }
        : receipt === 'processing' ? { ...base, status: 'processing' as const }
        : receipt === 'failed' ? { ...base, status: 'failed' as const, failures: [{ at: ago(7), note: 'Upload failed' }] }
        : undefined;
      const n = receiptNotice(true, r, rec, now, Intl.DateTimeFormat().resolvedOptions().timeZone);
      if (n) showReceiptNotice(n, receiptNoticeAnchor()!);
    }
  }
}
void main();
