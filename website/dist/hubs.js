// The homepage's drop zone, and the tool grid of the section pages. On the
// homepage the grid stays empty (the landing page in landing.js sits below
// the drop zone, and every tool is on #all). Dropping a file turns the drop
// zone into a short list of the one-click jobs for that file and lists the
// tools that take it. #pdf, #images and the other section pages are the same
// page showing one section's grid.
import { categories, SECTIONS, cardsFor, filterFromHash } from './catalog.js';
import { rankJobs, PICKER_ACCEPT } from './actions.js';
import { actionNote, renderNote } from './notes.js';
import { dropZone, formatBytes } from './files.js';
import { detectFormat, FORMATS } from './convert.js';
import { lastSaved } from './island.js';
import { icon, flowMark } from './flow.js';
import { showPreview, hidePreview } from './preview.js';
import { doneView, fileThumb } from './stage.js';

const $ = (id) => document.getElementById(id);
const el = (tag, className, text) => { const node = document.createElement(tag); if (className) node.className = className; if (text) node.textContent = text; return node; };

let filter = null, files = [], hooks = null, pending = null, finished = false, busy = false;

// A plain conversion ("TXT to PDF"): the picture and the name say it all, so
// its card skips the line of description.
const plain = (item) => !!item.flow?.out.length && /^\S+ to \S+$/.test(item.title);

// A card: the in-and-out picture, the tool's name, and one line on what it does.
function card(item) {
  const link = el('a', 'tool-card'); link.href = item.href;
  link.append(flowMark(item.flow, item.icon), el('strong', '', item.title));
  // Long blurbs are cut to two lines in the grid; hovering shows the rest.
  if (plain(item)) { link.classList.add('route'); link.title = item.description; }
  else { if ((item.description || '').length > 60) link.title = item.description; link.append(el('small', '', item.description)); }
  return link;
}

// Tools with a description and plain conversions get a grid each, so a row
// of short cards doesn't stretch to the height of the tall ones.
function grids(items) {
  const make = (list) => { const box = el('div', 'tool-grid'); box.append(...list.map(card)); return box; };
  const parts = [items.filter((i) => !plain(i)), items.filter(plain)].filter((list) => list.length).map(make);
  return plain(items[0]) ? parts.reverse() : parts;
}

// One group of cards under a heading. `level` is 2 for a section, 3 for a
// group inside one.
function group(title, blurb, items, { id, level = 2 } = {}) {
  const wrap = el('section', 'tool-group');
  if (id) wrap.id = 'group-' + id;
  const head = el('div', 'group-head');
  head.append(el('h' + level, '', title));
  if (blurb) head.append(el('p', '', blurb));
  wrap.append(head, ...grids(items));
  return wrap;
}

// A whole section: its heading, then each of its groups. A section with one
// group skips the extra heading. On the section's own page the big title
// above already names it, so `bare` leaves the section heading out.
function section(s, bare = false) {
  const wrap = el('section', 'tool-section'); wrap.id = 'group-' + s.id;
  if (!bare) { const head = el('div', 'group-head'); head.append(el('h2', '', s.heading), el('p', '', s.blurb)); wrap.append(head); }
  else wrap.setAttribute('aria-label', s.heading);
  if (s.groups.length === 1) wrap.append(...grids(s.groups[0].cards));
  else wrap.append(...s.groups.map((g) => group(g.title, null, g.cards, { id: g.id, level: bare ? 2 : 3 })));
  return wrap;
}

function renderGrid() {
  const box = $('hub-tools');
  box.replaceChildren();
  if (files.length) {
    const formats = [...new Set(files.map(detectFormat).filter(Boolean))];
    const groups = cardsFor(formats);
    if (groups.length) box.append(group('Every tool for ' + (files.length === 1 ? 'this file' : 'these files'), 'These open the full tool, with all its settings.', dedupe(groups.flatMap((g) => g.cards))));
    return;
  }
  if (filter?.section) { box.append(section(SECTIONS.find((s) => s.id === filter.section), true)); return; }
  if (filter?.category) { const c = categories.find((x) => x.id === filter.category); const wrap = el('section', 'tool-section'); wrap.setAttribute('aria-label', c.title); wrap.append(...grids(c.cards)); box.append(wrap); return; }
  if (filter?.formats) { for (const c of cardsFor(filter.formats)) box.append(group(c.title, c.blurb, c.cards, { id: c.id })); return; }
}

const dedupe = (list) => { const seen = new Set(); return list.filter((c) => !seen.has(c.href) && seen.add(c.href)); };

// The four likeliest jobs are big cards; the rest are small buttons in
// labelled groups ("More you can do"). Pointing at either shows its note.
function jobButton(option, mini) {
  const button = document.createElement('button');
  button.type = 'button'; button.className = (mini ? 'job-mini' : 'job') + (option.primary ? ' primary-job' : '');
  const text = document.createElement('span');
  text.append(el('strong', '', option.label));
  if (mini) { if (option.hint) button.dataset.tip = option.hint; }
  else text.append(el('small', '', option.hint || ''));
  button.append(icon(option.icon || (option.to ? 'swap' : 'file')), text);
  button.addEventListener('click', () => pick(option));
  const show = (on) => { if (!busy) renderNote($('hub-note'), on ? actionNote(option, files) : null); };
  button.addEventListener('pointerenter', () => show(true));
  button.addEventListener('pointerleave', () => show(false));
  button.addEventListener('focus', () => show(true));
  button.addEventListener('blur', () => show(false));
  return button;
}

function renderJobs({ top, groups, total }) {
  const box = $('hub-jobs');
  const grid = el('div', 'job-list job-top');
  grid.append(...top.map((job, i) => jobButton({ ...job, primary: i === 0 }, false)));
  box.replaceChildren(grid);
  if (!total) return;
  const more = el('section', 'more-jobs'); more.setAttribute('aria-labelledby', 'more-jobs-title');
  const h = el('h3', 'more-title', 'More you can do (' + total + ')'); h.id = 'more-jobs-title';
  const list = el('div', 'more-groups');
  list.append(...groups.map((g) => {
    const wrap = el('div', 'more-group');
    const row = el('div', 'more-list');
    row.append(...g.jobs.map((job) => jobButton(job, true)));
    wrap.append(el('h4', '', g.label), row);
    return wrap;
  }));
  more.append(h, list);
  box.append(more);
}

let thumbUrl = null;
function refresh() {
  $('hub-error').hidden = true;
  let loaded = files.length > 0;
  if (loaded) {
    const result = rankJobs(files);
    if (!result.top.length) {
      $('hub-error').textContent = result.reason; $('hub-error').hidden = false;
      files = []; loaded = false;
    } else {
      const name = files.length === 1 ? files[0].name : files.length + ' files';
      $('hub-file').textContent = name;
      $('hub-file-size').textContent = formatBytes(files.reduce((s, f) => s + f.size, 0)) + (files.length === 1 && detectFormat(files[0]) ? ' · ' + FORMATS[detectFormat(files[0])].name : '');
      if (thumbUrl) URL.revokeObjectURL(thumbUrl);
      const [thumb, url] = fileThumb(files.length === 1 ? files[0] : null, detectFormat(files[0])); thumbUrl = url;
      $('hub-thumb').replaceChildren(thumb);
      renderJobs(result);
      $('hub-preview').hidden = files.length !== 1;
    }
  }
  if (!loaded) finished = false;
  if (!loaded || !finished) hidePreview($('hub-preview-box'));
  $('hub-intro').hidden = loaded;
  $('hub-work').hidden = !loaded;
  $('hub-result').hidden = !finished;
  $('hub-pick-jobs').hidden = finished;
  $('hub-busy').hidden = true;
  $('drop-card').classList.toggle('loaded', loaded);
  $('hub-view').classList.toggle('has-file', loaded);
  renderNote($('hub-note'), null);
  renderGrid();
}

// filterHash: '#home', '#pdf', '#humanize'…, or false when another page is showing.
export function showHub(filterHash) {
  if (filterHash === false) return;
  const next = filterFromHash(filterHash || '');
  if ((next?.id || null) !== (filter?.id || null)) { filter = next; files = []; pending = null; finished = false; }
  const part = filter?.section && SECTIONS.find((x) => x.id === filter.section);
  $('hub-view').dataset.page = filter ? 'part' : 'home';
  const one = filter?.category && categories.find((x) => x.id === filter.category);
  $('hub-title').textContent = part ? part.heading : filter?.category === 'humanize' ? 'Strip the AI slop. Keep your voice.' : one ? one.title : filter ? filter.title + ' tools' : 'The file toolkit that can’t see your files.';
  $('hub-lede').textContent = part ? part.blurb + ' Drop a file, or pick a tool below.'
    : filter?.category === 'humanize' ? 'Drop a Word file, deck, sheet, PDF or plain text. One click cuts the filler, the stock AI phrases and the hidden junk, and hands back the same file.'
    : one ? one.blurb
    : filter ? 'Drop a ' + filter.title + ' file, or pick a tool below. It never leaves your device.'
    : 'Convert, edit, sign and shrink PDFs, documents, images and audio. Everything runs in your browser, so nothing is sent anywhere.';
  refresh();
}

export function loadHub(list) {
  files = list.slice(0, 100); finished = false;
  refresh();
  $('drop-card').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  // A conversion picked before the file was chosen runs as soon as it arrives.
  const wanted = pending; pending = null;
  if (wanted && files.length === 1 && detectFormat(files[0]) === wanted.from) pick({ id: 'to-' + wanted.to, label: FORMATS[wanted.to].label, to: wanted.to });
}

async function pick(option) {
  if (busy) return;
  finished = false; $('hub-result').hidden = true; $('hub-error').hidden = true; $('hub-pick-jobs').hidden = false;
  busy = true; $('hub-work').classList.add('busy');
  renderNote($('hub-note'), null);
  try { await hooks.run(option, files); } finally { busy = false; $('hub-work').classList.remove('busy'); $('hub-busy').hidden = true; if (!finished) $('hub-pick-jobs').hidden = false; }
}
// A job picked elsewhere (a tool's "Do more with this file") runs here.
export const runJob = (option) => pick(option);

const mine = () => files.length && !$('hub-view').hidden;
// While a quick job runs, the drop card says what it's doing.
function onProgress(event) {
  if (!mine()) return;
  event.preventDefault();
  const { title, detail } = event.detail;
  $('hub-busy-text').textContent = title + (detail && files.length > 1 ? ' · ' + detail : '') + '…';
  $('hub-busy').hidden = false; $('hub-pick-jobs').hidden = true; $('hub-result').hidden = true;
}

// A finished job takes over the drop card: what was saved, Save again, the
// next jobs for the new file, and a way back to this file's jobs.
function onDone(event) {
  if (!mine()) return;
  event.preventDefault();
  const { title, detail, action } = event.detail;
  const saved = lastSaved();
  finished = true;
  renderNote($('hub-note'), null);
  const extra = [];
  if (action && action.label !== 'Save again') { const b = el('button', 'text-button', action.label); b.type = 'button'; b.addEventListener('click', action.run); extra.push(b); }
  const back = el('button', 'text-button', 'Pick another job'); back.type = 'button';
  back.addEventListener('click', () => { finished = false; refresh(); $('hub-jobs').querySelector('button')?.focus(); });
  extra.push(back);
  const view = doneView({ name: saved?.name, title, blob: saved?.blob, headline: detail, extra, exclude: files.length === 1 && detectFormat(files[0]) ? ['to-' + detectFormat(files[0])] : [], onStartOver: () => { files = []; finished = false; refresh(); }, startLabel: 'Start over' });
  hidePreview($('hub-preview-box'));
  $('hub-result').replaceChildren(view.box);
  $('hub-busy').hidden = true; $('hub-pick-jobs').hidden = true;
  $('hub-result').hidden = false;
  view.title.focus({ preventScroll: true });
}
function onFail(event) {
  if (!mine()) return;
  event.preventDefault();
  renderNote($('hub-note'), null);
  $('hub-busy').hidden = true; $('hub-pick-jobs').hidden = false;
  $('hub-error').textContent = (event.detail.detail || event.detail.title) + ' Try another job, or another file.'; $('hub-error').hidden = false;
}

// Arrow keys move between cards in the grid, like a spreadsheet.
function gridKeys(event) {
  if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
  const cards = [...$('hub-tools').querySelectorAll('.tool-card')];
  const at = cards.indexOf(document.activeElement);
  if (at < 0) return;
  event.preventDefault();
  if (event.key === 'ArrowLeft') { cards[Math.max(0, at - 1)].focus(); return; }
  if (event.key === 'ArrowRight') { cards[Math.min(cards.length - 1, at + 1)].focus(); return; }
  const here = cards[at].getBoundingClientRect();
  const down = event.key === 'ArrowDown';
  const next = cards.map((c) => ({ c, r: c.getBoundingClientRect() }))
    .filter(({ r }) => down ? r.top > here.top + 4 : r.top < here.top - 4)
    .sort((a, b) => (down ? a.r.top - b.r.top : b.r.top - a.r.top) || Math.abs(a.r.left - here.left) - Math.abs(b.r.left - here.left))[0];
  if (next) { next.c.focus(); next.c.scrollIntoView({ block: 'nearest' }); }
}

export function initHub(options) {
  hooks = options;
  $('hub-input').accept = PICKER_ACCEPT;
  $('hub-pick').addEventListener('click', () => { pending = null; $('hub-input').click(); });
  $('drop-card').addEventListener('click', (event) => { if (!files.length && !event.target.closest('button, a')) { pending = null; $('hub-input').click(); } });
  $('hub-change').addEventListener('click', () => { pending = null; $('hub-input').click(); });
  $('hub-preview').addEventListener('click', () => {
    if (!$('hub-preview-box').hidden) { hidePreview($('hub-preview-box')); return; }
    if (files.length === 1) showPreview($('hub-preview-box'), files[0]);
  });
  $('hub-clear').addEventListener('click', () => { files = []; finished = false; refresh(); });
  $('hub-input').addEventListener('change', () => { const list = [...$('hub-input').files]; $('hub-input').value = ''; if (list.length) loadHub(list); });
  $('hub-tools').addEventListener('keydown', gridKeys);
  document.addEventListener('whitewash:done', onDone);
  document.addEventListener('whitewash:fail', onFail);
  document.addEventListener('whitewash:progress', onProgress);
  dropZone($('hub-view'), (list) => { pending = null; loadHub(list); });
}

