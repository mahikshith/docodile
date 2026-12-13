// The stage: the one card in the middle of a tool page. It changes state in
// place, so the result always appears where the file went in:
//   empty    the drop zone (.stage-drop in the page's markup)
//   loaded   file rows, then the options (.stage-options) and the button that
//            names the action (.stage-run)
//   working  a progress bar with a plain status and, where it helps, Cancel
//   done     a tick, "Saved … to your downloads", the headline number, a
//            preview if there is one, Save again, Start over, and up to three
//            next jobs for the file that came out
//   error    a plain sentence, what to try, and Choose another file
// Children marked .stage-keep stay in every state. See docs/ui-design.md.
import { formatBytes } from './images.js';
import { fileBadgeMark, icon } from './flow.js';
import { fileBadge } from './catalog.js';
import { detectFormat, FORMATS } from './convert.js';
import { rankJobs } from './actions.js';
import { saveBlob } from './island.js';
import { showPreview, hidePreview } from './preview.js';

const el = (tag, className, text) => { const node = document.createElement(tag); if (className) node.className = className; if (text !== undefined) node.textContent = text; return node; };
const btn = (label, className, run) => { const b = el('button', className, label); b.type = 'button'; b.addEventListener('click', run); return b; };

// Images the browser can draw get a real thumbnail; everything else gets its
// coloured file badge. Returns [node, url to revoke or null].
const DRAWABLE = /^image\/(jpeg|png|webp|gif|bmp|avif|svg\+xml)$/;
export function fileThumb(file, format = file ? detectFormat(file) : null) {
  if (file?.type && DRAWABLE.test(file.type) && file.size < 30_000_000) {
    const url = URL.createObjectURL(file);
    const img = el('img', 'file-thumb'); img.alt = ''; img.src = url; img.decoding = 'async';
    return [img, url];
  }
  const badge = fileBadgeMark(fileBadge(format && FORMATS[format] ? format : 'any'));
  badge.classList.add('file-badge');
  return [badge, null];
}

// A short description of a file: "Word document · 12 KB".
export const fileKindName = (file) => { const f = detectFormat(file); return f ? FORMATS[f].name : 'File'; };

// "Do more with this file": up to three big next jobs for a saved file. A
// click hands the file to the homepage's job runner (app.js), the same path
// as "Use it for another job".
// The job this page just did is never offered again ("Compress" after Compress).
export function nextJobs(blob, name, { limit = 3, exclude = [] } = {}) {
  const file = new File([blob], name, { type: blob.type });
  const here = location.hash.split('?')[0].slice(1);
  const { top, groups } = rankJobs([file]);
  const fresh = (job) => job.tool !== here && !exclude.includes(job.id);
  const pool = [...top.filter(fresh), ...groups.flatMap((g) => g.jobs).filter((job) => fresh(job) && job.id !== 'more')];
  return pool.slice(0, limit).map((job) => {
    const card = el('button', 'next-card'); card.type = 'button';
    const text = el('span'); text.append(el('strong', '', job.label), el('small', '', job.hint || ''));
    card.append(icon(job.icon || 'file'), text);
    card.addEventListener('click', () => document.dispatchEvent(new CustomEvent('whitewash:continue', { detail: { blob, name, job } })));
    return card;
  });
}

// The Done view, shared by tool pages and the homepage's drop card.
// { name, blob, headline, detail, preview (File or true), extra: [buttons], onStartOver, startLabel }
export function doneView(result) {
  const box = el('div', 'done-body');
  const head = el('div', 'done-head');
  const tick = el('span', 'done-tick'); tick.append(icon('check'));
  const words = el('div', 'done-words');
  const title = el('h2', 'done-title'); title.tabIndex = -1;
  if (result.name) title.append('Saved ', el('span', 'done-name', result.name), ' to your downloads');
  else title.textContent = result.title || 'Done';
  words.append(title);
  if (result.headline) words.append(el('p', 'done-headline num', result.headline));
  if (result.detail) words.append(el('p', 'done-detail', result.detail));
  head.append(tick, words);
  box.append(head);
  const previewBox = el('section', 'done-preview preview'); previewBox.hidden = true; previewBox.setAttribute('aria-label', 'Preview of the result');
  if (result.preview) box.classList.add('has-preview');
  box.append(previewBox);
  const actions = el('div', 'done-actions');
  if (result.blob && result.name) actions.append(btn('Save again', 'text-button', () => saveBlob(result.blob, result.name)));
  actions.append(...(result.extra || []));
  if (result.onStartOver) actions.append(btn(result.startLabel || 'Start over', 'text-button', result.onStartOver));
  box.append(actions);
  if (result.blob && result.name) {
    const cards = nextJobs(result.blob, result.name, { exclude: result.exclude || [] });
    const next = el('div', 'done-next');
    next.append(el('h3', '', 'Do more with this file'));
    if (cards.length) { const grid = el('div', 'next-grid'); grid.append(...cards); next.append(grid); }
    next.append(btn('See every job for this file', 'link-button', () => document.dispatchEvent(new CustomEvent('whitewash:continue', { detail: { blob: result.blob, name: result.name } }))));
    box.append(next);
  }
  if (result.preview && result.blob) {
    const file = result.preview instanceof File ? result.preview : new File([result.blob], result.name, { type: result.blob.type });
    showPreview(previewBox, file, { title: 'Result' });
  }
  return { box, title, previewBox };
}

export function createStage(panel, options = {}) {
  panel.classList.add('stage');
  const drop = panel.querySelector(':scope > .stage-drop');
  const files = el('ul', 'stage-files'); files.setAttribute('aria-label', 'Your files');
  if (drop) drop.after(files); else panel.prepend(files);

  const work = el('div', 'stage-work');
  const workHead = el('div', 'work-head');
  const workText = el('p', 'work-text'); workText.setAttribute('role', 'status'); workText.setAttribute('aria-live', 'polite');
  const cancelButton = btn('Cancel', 'text-button small', () => { const run = cancel; cancel = null; run?.(); });
  workHead.append(el('span', 'work-spin'), workText, cancelButton);
  const bar = el('div', 'work-bar'); bar.append(el('span'));
  work.append(workHead, bar);

  const done = el('div', 'stage-done'); done.setAttribute('aria-live', 'polite');
  const fail = el('div', 'stage-fail'); fail.setAttribute('role', 'alert');
  panel.append(work, done, fail);

  // Clicking the empty drop zone anywhere opens the file picker.
  drop?.addEventListener('click', (event) => {
    if (event.target.closest('button, a, input, select, label, textarea')) return;
    drop.querySelector('.primary')?.click();
  });

  let state = 'empty', cancel = null, urls = [];
  const set = (next) => { state = next; panel.dataset.stage = next; options.onState?.(next); };
  const forget = () => { for (const url of urls) URL.revokeObjectURL(url); urls = []; };
  set('empty');

  const api = {
    get state() { return state; },
    empty() { cancel = null; forget(); files.replaceChildren(); clearDone(); set('empty'); },
    loaded() { cancel = null; set('loaded'); },
    // rows: [{ file, name, detail, label, onRemove, onUp, onDown, action: { label, run, tip } }]
    files(rows, { onAdd, addLabel = 'Add more' } = {}) {
      forget();
      files.replaceChildren(...rows.map((row, i) => {
        const li = el('li', 'file-row');
        // Real thumbnails for the first few dozen; a long pile gets badges.
        const [thumb, url] = row.thumb || (i < 40 ? fileThumb(row.file, row.format) : fileThumb(null, row.format || (row.file && detectFormat(row.file))));
        if (url) urls.push(url);
        const text = el('span', 'file-text');
        const name = el('strong', '', row.name ?? row.file?.name ?? '');
        if (row.label) name.prepend(el('span', 'file-label', row.label + ': '));
        text.append(name, el('span', 'file-detail num', row.detail ?? (row.file ? fileKindName(row.file) + ' · ' + formatBytes(row.file.size) : '')));
        li.append(thumb, text);
        const controls = el('span', 'file-controls');
        const who = row.name ?? row.file?.name ?? 'file';
        if (row.onUp) { const b = btn('', 'icon-button small flip', row.onUp); b.append(icon('chevron')); b.setAttribute('aria-label', 'Move up: ' + who); controls.append(b); }
        if (row.onDown) { const b = btn('', 'icon-button small', row.onDown); b.append(icon('chevron')); b.setAttribute('aria-label', 'Move down: ' + who); controls.append(b); }
        if (row.action) { const b = btn(row.action.label, 'text-button small', row.action.run); if (row.action.tip) b.dataset.tip = row.action.tip; controls.append(b); }
        if (row.onRemove) { const b = btn('Remove', 'text-button small', row.onRemove); b.setAttribute('aria-label', 'Remove ' + who); controls.append(b); }
        if (controls.childElementCount) li.append(controls);
        return li;
      }));
      if (onAdd && rows.length) { const li = el('li', 'file-add'); li.append(btn(addLabel, 'text-button small', onAdd)); files.append(li); }
    },
    // fraction: 0 to 1, or null when the engine can't say how far it is.
    working(text, fraction = null, onCancel) {
      if (onCancel !== undefined) cancel = onCancel;
      workText.textContent = text || 'Working…';
      cancelButton.hidden = !cancel;
      bar.classList.toggle('indeterminate', fraction === null);
      bar.firstChild.style.width = fraction === null ? '' : Math.max(4, Math.round(fraction * 100)) + '%';
      if (state !== 'working') set('working');
    },
    done(result) {
      cancel = null;
      clearDone();
      const extra = [...(result.extra || [])];
      // Tools with settings can go back to the same file and try others.
      if (result.adjust) extra.unshift(btn('Change settings', 'text-button', () => api.loaded()));
      const view = doneView({ ...result, extra, onStartOver: result.onStartOver || (options.onStartOver && (() => { options.onStartOver(); api.empty(); })) });
      done.append(view.box);
      set('done');
      view.title.focus({ preventScroll: true });
      if (panel.getBoundingClientRect().top < 0) panel.scrollIntoView({ block: 'start', behavior: 'smooth' });
    },
    error(message, { tip, retry } = {}) {
      cancel = null;
      const head = el('div', 'fail-head');
      const mark = el('span', 'fail-mark', '!'); mark.setAttribute('aria-hidden', 'true');
      const words = el('div');
      words.append(el('h2', '', 'That didn’t work'), el('p', 'fail-message', message || 'Something went wrong.'), el('p', 'fail-tip', tip || 'Check that the file opens on your device, or try another one.'));
      head.append(mark, words);
      const actions = el('div', 'fail-actions');
      if (options.onPick) actions.append(btn(options.pickLabel || 'Choose another file', 'primary', options.onPick));
      if (retry) actions.append(btn(retry.label || 'Back to your file', 'text-button', () => { retry.run?.(); api.loaded(); }));
      fail.replaceChildren(head, actions);
      set('error');
    },
  };
  function clearDone() { for (const box of done.querySelectorAll('.done-preview')) hidePreview(box); done.replaceChildren(); }
  return api;
}

// Options with four choices or fewer read better as a row of segments than
// a drop-down ("Light | Balanced | Strong"). The <select> stays in the page,
// hidden, so the tool's own code keeps reading and setting it; call the
// returned sync() after setting a value from code.
export function segmentSelects(root) {
  const pairs = [];
  for (const select of root.querySelectorAll('select')) {
    if (select.dataset.keepSelect !== undefined || select.options.length < 2 || select.options.length > 4) continue;
    const group = el('span', 'segmented'); group.setAttribute('role', 'radiogroup');
    const label = select.closest('label');
    const name = label ? [...label.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join(' ').trim() : '';
    if (name) group.setAttribute('aria-label', name);
    const hint = el('small', 'segment-hint');
    const parts = [...select.options].map((option) => {
      const [short, ...rest] = option.textContent.split(' · ');
      const b = el('button', 'segment', short); b.type = 'button'; b.setAttribute('role', 'radio');
      b.dataset.value = option.value; b.dataset.hint = rest.length ? short + ': ' + rest.join(' · ') : '';
      b.addEventListener('click', () => { if (select.value === option.value) return; select.value = option.value; select.dispatchEvent(new Event('change', { bubbles: true })); sync(); });
      b.addEventListener('keydown', (event) => {
        const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
        if (!step) return;
        event.preventDefault();
        const list = [...group.children], next = list[(list.indexOf(b) + step + list.length) % list.length];
        next.click(); next.focus();
      });
      return b;
    });
    group.append(...parts);
    const sync = () => {
      for (const b of parts) { const on = b.dataset.value === select.value; b.setAttribute('aria-checked', String(on)); b.tabIndex = on ? 0 : -1; if (on) hint.textContent = b.dataset.hint; }
      hint.hidden = !hint.textContent;
    };
    select.classList.add('segmented-select');
    select.tabIndex = -1; select.setAttribute('aria-hidden', 'true');
    select.after(group, hint);
    select.addEventListener('change', sync);
    label?.classList.add('has-segments');
    sync();
    pairs.push(sync);
  }
  return () => pairs.forEach((sync) => sync());
}

// "Try with a sample file": small files made for the site (dist/samples/,
// no author, producer or date inside) that open through the same path as a
// dropped file, so a first-time visitor can see a tool work before trusting
// it with their own file.
const SAMPLES = {
  pdf: [['sample.pdf', 'application/pdf']],
  pdfs: [['sample.pdf', 'application/pdf'], ['sample-2.pdf', 'application/pdf']],
  docx: [['sample.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document']],
  photo: [['sample-photo.jpg', 'image/jpeg']],
  scan: [['sample-scan.png', 'image/png']],
};
export async function sampleFiles(kind) {
  return Promise.all((SAMPLES[kind] || []).map(async ([name, type]) => {
    const response = await fetch(new URL('./samples/' + name, import.meta.url));
    if (!response.ok) throw new Error('The sample file could not be loaded.');
    return new File([await response.blob()], name, { type });
  }));
}
export function sampleButton(kind, onFiles, label = 'Try with a sample file') {
  const b = el('button', 'text-button small sample-button'); b.type = 'button';
  b.append(icon('sample'), label);
  b.dataset.tip = 'A small file made for this site, so you can see what happens';
  b.addEventListener('click', async (event) => {
    event.stopPropagation();
    b.disabled = true;
    try { onFiles(await sampleFiles(kind)); } catch (error) { b.textContent = error.message; }
    b.disabled = false;
  });
  return b;
}

// The same drop zone for pages built in script (audio, picture and invoice
// tools on the dev view): an icon, the big button, "or drop it here" and one
// line on what fits. card.compact(true, 'Add more') shrinks it to one quiet
// row once files are in, so the work sits where the file went in.
export function dropCard(pick, limit, { many = false } = {}) {
  const card = el('div', 'stage-drop office-entry file-drop');
  const mark = el('span', 'drop-icon'); mark.setAttribute('aria-hidden', 'true'); mark.append(icon('arrow-up'));
  pick.classList.add('primary', 'large'); pick.classList.remove('text-button');
  const first = pick.textContent;
  card.append(mark, pick, el('p', 'drop-or', many ? 'or drop them here' : 'or drop it here'));
  if (limit) card.append(el('p', 'drop-limit', limit));
  card.addEventListener('click', (event) => { if (!event.target.closest('button, a, input, select, label')) pick.click(); });
  card.compact = (on, label) => { card.classList.toggle('compact', on); pick.textContent = on ? label : first; };
  return card;
}
