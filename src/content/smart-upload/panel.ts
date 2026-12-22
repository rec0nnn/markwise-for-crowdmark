// Smart Upload panel: one PDF in, one file per question out. Rendered in a shadow root so
// Crowdmark's CSS can't reach it. Part of the lazy bundle (pulls in pdf.js and pdf-lib).
//
// Flow: the student opens the panel from a small launcher, drops or chooses one PDF, edits the
// pre-filled "Q1: 1, Q2: 2, ..." spec while looking at page thumbnails (rotating any that need
// it), then places each part in its question's upload area, or downloads Q1.pdf, Q2.pdf, ...

import { openPdf, renderPage, type PdfDocument } from '../guard/pdf';
import { downloadFiles } from '../guard/convert';
import { splitPdf } from '../guard/split';
import { addRotation, type Rotations } from '../guard/rotate';
import { defaultSpec, describeProblem, formatRange, labelKey, parseSpec, partFileName, validate, type ParsedSpec, type Validation } from './ranges';
import { existingPageCounts, placeParts, uploadQuestionLabels, type PlacedPart } from './place';
import { CSS } from './styles';

export const HOST_ID = 'markwise-smart-upload-host';
const THUMB_PX = 160;

interface Loaded {
  name: string;
  bytes: Uint8Array;
  pdf: PdfDocument;
  pageCount: number;
}

type Child = Node | string | null | undefined | false;
function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<Record<string, string>> = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) if (v !== undefined) el.setAttribute(k, v);
  for (const c of children) if (c) el.append(c);
  return el;
}

export interface Panel {
  /** Opens the panel (for tests and the launcher). */
  open(): void;
  /** Loads a PDF as if dropped (for tests). */
  load(file: File): Promise<void>;
  destroy(): void;
  readonly root: ShadowRoot;
}

export function mountPanel(): Panel {
  document.getElementById(HOST_ID)?.remove();
  const host = h('div', { id: HOST_ID });
  const root = host.attachShadow({ mode: 'open' });
  root.append(h('style', {}, CSS));

  let destroyed = false;
  let loaded: Loaded | null = null;
  let loadToken = 0;
  let rotations: Rotations = {};
  let questions: string[] = [];
  let parsed: ParsedSpec = { entries: [], stray: '' };
  let check: Validation = { errors: [], warnings: [] };
  let busy = false;
  const thumbs = new Map<number, Promise<HTMLCanvasElement | null>>();

  // ---- static structure ----
  const launcher = h('button', { class: 'launcher', type: 'button', 'aria-haspopup': 'dialog' }, 'Split one PDF across questions');
  const closeBtn = h('button', { class: 'icon', type: 'button', 'aria-label': 'Close Smart Upload' }, '×');
  const fileInput = h('input', { type: 'file', accept: 'application/pdf,.pdf', hidden: '' });
  const chooseBtn = h('button', { type: 'button' }, 'Choose PDF');
  const drop = h(
    'div',
    { class: 'drop', role: 'group', 'aria-label': 'PDF drop area' },
    h('p', {}, 'Drop your whole assignment as one PDF here, or'),
    chooseBtn,
    fileInput,
  );
  const fileLine = h('p', { class: 'file' });
  const spec = h('textarea', {
    id: 'spec',
    rows: '2',
    spellcheck: 'false',
    autocomplete: 'off',
    placeholder: 'Q1: 1-2, Q2: 3, Q3: 4-6',
  });
  const resetBtn = h('button', { type: 'button', class: 'link' }, 'Reset to one page per question');
  const specBox = h(
    'div',
    { class: 'spec', hidden: '' },
    h('label', { for: 'spec' }, 'Pages for each question'),
    spec,
    h('div', { class: 'hint' }, h('span', {}, 'e.g. Q1: 1-2, Q2: 3, Q3: 4-6'), resetBtn),
  );
  const problems = h('ul', { class: 'problems', 'aria-live': 'polite' });
  const rows = h('div', { class: 'rows' });
  const result = h('div', { class: 'result', 'aria-live': 'polite', hidden: '' });
  const downloadBtn = h('button', { type: 'button' }, 'Download parts');
  const placeBtn = h('button', { type: 'button', class: 'primary' }, 'Place in questions');
  const actions = h('footer', { hidden: '' }, h('span', { class: 'brand mw-label' }, 'Markwise (not affiliated with Crowdmark)'), h('div', { class: 'buttons' }, downloadBtn, placeBtn));
  const panel = h(
    'aside',
    { class: 'panel', role: 'dialog', 'aria-label': 'Smart Upload', hidden: '' },
    h('header', {}, h('h2', {}, 'Smart Upload'), closeBtn),
    h('div', { class: 'scroll' }, drop, fileLine, specBox, problems, rows, result),
    actions,
  );
  root.append(launcher, panel);
  document.documentElement.append(host);

  // ---- behaviour ----
  function open(): void {
    panel.hidden = false;
    launcher.hidden = true;
    questions = safeLabels();
    if (loaded) refresh();
    (loaded ? spec : chooseBtn).focus();
  }

  function close(): void {
    panel.hidden = true;
    launcher.hidden = false;
    launcher.focus();
  }

  function safeLabels(): string[] {
    try {
      return uploadQuestionLabels();
    } catch {
      return [];
    }
  }

  function setBusy(on: boolean, label?: string): void {
    busy = on;
    placeBtn.disabled = on || !loaded || check.errors.length > 0;
    downloadBtn.disabled = on || !loaded || check.errors.length > 0;
    if (on && label) placeBtn.textContent = label;
    if (!on) placeBtn.textContent = 'Place in questions';
  }

  function showResult(tone: 'ok' | 'warn' | 'error', title: string, lines: string[] = []): void {
    result.replaceChildren(h('p', { class: 't' }, title), ...lines.map((l) => h('p', {}, l)));
    result.className = `result ${tone}`;
    result.hidden = false;
  }

  async function load(file: File): Promise<void> {
    const token = ++loadToken;
    result.hidden = true;
    if (!/\.pdf$/i.test(file.name) && file.type !== 'application/pdf') {
      showResult('error', `${file.name} isn't a PDF.`, ['Smart Upload splits one PDF. For photos, upload them to each question as usual.']);
      return;
    }
    fileLine.textContent = `Reading ${file.name}…`;
    try {
      const buffer = await file.arrayBuffer();
      const bytes = new Uint8Array(buffer.slice(0));
      const pdf = await openPdf(buffer);
      if (destroyed || token !== loadToken) {
        void pdf.loadingTask.destroy();
        return;
      }
      if (loaded) void loaded.pdf.loadingTask.destroy();
      loaded = { name: file.name, bytes, pdf, pageCount: pdf.numPages };
      rotations = {};
      thumbs.clear();
      questions = safeLabels();
      fileLine.replaceChildren(
        h('strong', {}, file.name),
        ` · ${pdf.numPages} page${pdf.numPages === 1 ? '' : 's'}`,
      );
      drop.classList.add('small');
      spec.value = defaultSpec(questions.length ? questions : ['Q1'], pdf.numPages);
      specBox.hidden = false;
      actions.hidden = false;
      refresh();
    } catch (err) {
      if (token !== loadToken) return;
      console.warn('[Markwise] Smart Upload could not read the PDF', err);
      fileLine.textContent = '';
      showResult('error', `Markwise couldn't read ${file.name}.`, ['It may be damaged or password-protected. Try exporting it again as a PDF.']);
    }
  }

  function thumb(page: number): Promise<HTMLCanvasElement | null> {
    let p = thumbs.get(page);
    if (!p) {
      const pdf = loaded!.pdf;
      p = pdf
        .getPage(page)
        .then((pg) => renderPage(pg, { size: THUMB_PX }))
        .catch(() => null);
      thumbs.set(page, p);
    }
    return p;
  }

  function thumbFigure(page: number): HTMLElement {
    const deg = rotations[page] ?? 0;
    const frame = h('div', { class: 'frame' });
    const fig = h('figure', { class: 'thumb', 'data-page': String(page) }, frame);
    void thumb(page).then((canvas) => {
      if (!canvas || !frame.isConnected) {
        if (!canvas) frame.textContent = '?';
        return;
      }
      const copy = document.createElement('canvas');
      copy.width = canvas.width;
      copy.height = canvas.height;
      copy.getContext('2d')?.drawImage(canvas, 0, 0);
      copy.style.transform = deg ? `rotate(${deg}deg)` : '';
      copy.setAttribute('aria-hidden', 'true');
      frame.replaceChildren(copy);
    });
    const r90 = h('button', { type: 'button', 'aria-label': `Rotate page ${page} 90 degrees clockwise`, title: 'Rotate 90°' }, '↻ 90°');
    const r180 = h('button', { type: 'button', 'aria-label': `Rotate page ${page} 180 degrees`, title: 'Rotate 180°' }, '180°');
    r90.addEventListener('click', () => rotate(page, 90));
    r180.addEventListener('click', () => rotate(page, 180));
    fig.append(
      h('figcaption', {}, `p. ${page}${deg ? ` · ${deg}°` : ''}`),
      h('div', { class: 'rot' }, r90, r180),
    );
    return fig;
  }

  function rotate(page: number, delta: number): void {
    rotations = addRotation(rotations, page, delta);
    renderRows();
    root.querySelector<HTMLButtonElement>(`figure[data-page="${page}"] .rot button`)?.focus();
  }

  function refresh(): void {
    if (!loaded) return;
    parsed = parseSpec(spec.value);
    check = validate(parsed, loaded.pageCount, questions);
    problems.replaceChildren(
      ...check.errors.map((p) => h('li', { class: 'error' }, describeProblem(p))),
      ...check.warnings.map((p) => h('li', { class: 'warn' }, describeProblem(p))),
    );
    spec.setAttribute('aria-invalid', String(check.errors.length > 0));
    renderRows();
    setBusy(busy);
  }

  function renderRows(): void {
    if (!loaded) return;
    const n = loaded.pageCount;
    const existing = existingPageCounts();
    const onPage = new Set(questions.map(labelKey));
    const used = new Set<number>();
    const list: Node[] = parsed.entries.map((e) => {
      const pages = e.pages.filter((p) => p >= 1 && p <= n);
      pages.forEach((p) => used.add(p));
      const already = existing.get(labelKey(e.label)) ?? 0;
      const note =
        questions.length && !onPage.has(labelKey(e.label))
          ? 'no matching question here: will download'
          : already > 0
            ? `already has ${already} page${already === 1 ? '' : 's'}; these are added`
            : '';
      return h(
        'section',
        { class: 'row' },
        h('h3', {}, e.label, h('span', { class: 'pages' }, pages.length ? `pages ${formatRange(pages)}` : 'no pages')),
        note && h('p', { class: 'note' }, note),
        h('div', { class: 'thumbs' }, ...pages.map(thumbFigure)),
      );
    });
    const unused: number[] = [];
    for (let p = 1; p <= n; p++) if (!used.has(p)) unused.push(p);
    if (unused.length) {
      list.push(
        h(
          'section',
          { class: 'row unused' },
          h('h3', {}, 'Not used', h('span', { class: 'pages' }, `pages ${formatRange(unused)}`)),
          h('div', { class: 'thumbs' }, ...unused.map(thumbFigure)),
        ),
      );
    }
    rows.replaceChildren(...list);
  }

  async function buildParts(): Promise<PlacedPart[] | null> {
    if (!loaded || check.errors.length) return null;
    const entries = parsed.entries;
    const files = await splitPdf(
      loaded.bytes,
      entries.map((e) => ({ name: partFileName(e.label), pages: e.pages })),
      rotations,
    );
    return entries.map((e, i) => ({ label: e.label, file: files[i]! }));
  }

  async function run(mode: 'place' | 'download'): Promise<void> {
    if (busy) return;
    refresh();
    if (!loaded || check.errors.length) return;
    setBusy(true, mode === 'place' ? 'Splitting…' : undefined);
    try {
      const parts = await buildParts();
      if (!parts || destroyed) return;
      if (mode === 'download') {
        downloadFiles(parts.map((p) => p.file));
        showResult('ok', 'Downloaded.', parts.map((p) => `${p.file.name} → ${p.label}`));
        return;
      }
      const { placed, downloaded } = placeParts(parts);
      const lines = [
        ...placed.map((p) => `${p.file.name} → ${p.label}: added`),
        ...downloaded.map((p) => `${p.file.name} → drag it from your Downloads into ${p.label}`),
      ];
      if (downloaded.length === 0) {
        showResult('ok', 'Placed. Check each question shows the right pages before you submit.', lines);
      } else if (placed.length === 0) {
        showResult('warn', "Markwise couldn't add the files to the questions, so it downloaded them.", lines);
      } else {
        showResult('warn', 'Some files were downloaded instead.', lines);
      }
    } catch (err) {
      console.warn('[Markwise] Smart Upload failed', err);
      showResult('error', "Markwise couldn't split this PDF.", ['Nothing was uploaded. Try exporting the PDF again, or upload each question by hand.']);
    } finally {
      setBusy(false);
    }
  }

  // ---- events (all inside the shadow root, removed with it) ----
  launcher.addEventListener('click', open);
  closeBtn.addEventListener('click', close);
  panel.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      close();
    }
  });
  chooseBtn.addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', () => {
    const f = fileInput.files?.[0];
    fileInput.value = '';
    if (f) void load(f);
  });
  drop.addEventListener('dragover', (e) => {
    e.preventDefault();
    drop.classList.add('over');
  });
  drop.addEventListener('dragleave', () => drop.classList.remove('over'));
  drop.addEventListener('drop', (e) => {
    e.preventDefault();
    drop.classList.remove('over');
    const f = e.dataTransfer?.files[0];
    if (f) void load(f);
  });
  spec.addEventListener('input', () => {
    result.hidden = true;
    refresh();
  });
  resetBtn.addEventListener('click', () => {
    if (!loaded) return;
    questions = safeLabels();
    spec.value = defaultSpec(questions.length ? questions : ['Q1'], loaded.pageCount);
    refresh();
  });
  placeBtn.addEventListener('click', () => void run('place'));
  downloadBtn.addEventListener('click', () => void run('download'));

  return {
    open,
    load,
    root,
    destroy() {
      destroyed = true;
      if (loaded) void loaded.pdf.loadingTask.destroy();
      loaded = null;
      thumbs.clear();
      host.remove();
    },
  };
}
