// The homepage: a search box and a drop zone on top, every tool below in
// plain groups. Dropping a file turns the drop zone into a short list of the
// one-click jobs for that file and narrows the grid to the tools that take it.
// Old format pages (#pdf, #word…) open the same page, narrowed to that format.
import { categories, popular, cardsFor, matchCards, filterFromHash, FILTERS } from './catalog.js';
import { fileActions, PICKER_ACCEPT } from './actions.js';
import { actionNote, renderNote } from './notes.js';
import { dropZone, formatBytes } from './files.js';
import { detectFormat, FORMATS } from './convert.js';
import { searchAll } from './search.js';
import { routeNote } from './notes.js';
import { lastSaved } from './island.js';

const $ = (id) => document.getElementById(id);
const SVG = 'http://www.w3.org/2000/svg';
import { showPreview, hidePreview } from './preview.js';

let filter = null, files = [], hooks = null, pending = null, finished = false, query = '', busy = false;

export function icon(name) {
  const svg = document.createElementNS(SVG, 'svg'); svg.setAttribute('aria-hidden', 'true'); svg.setAttribute('viewBox', '0 0 24 24');
  const use = document.createElementNS(SVG, 'use'); use.setAttribute('href', '#' + (name || 'file'));
  svg.append(use);
  return svg;
}

function card(item) {
  const link = document.createElement('a');
  link.href = item.href; link.className = 'tool-card';
  if (item.tone) link.dataset.tone = item.tone;
  const body = document.createElement('span');
  const title = document.createElement('strong'); title.textContent = item.title;
  const text = document.createElement('small'); text.textContent = item.description;
  // Long blurbs are cut to two lines in the grid; hovering shows the rest.
  if ((item.description || '').length > 70) link.title = item.description;
  body.append(title, text); link.append(icon(item.icon), body);
  return link;
}

// On the full list, long groups show their first two rows and a button for
// the rest, so the page stays short enough to scan.
const opened = new Set();
const shown = () => (globalThis.innerWidth || 1200) < 700 ? 6 : 8;
function section(title, blurb, items, id, { fold = false } = {}) {
  const wrap = document.createElement('section'); wrap.className = 'tool-section';
  if (id) wrap.id = 'group-' + id;
  const head = document.createElement('div'); head.className = 'group-head';
  const h = document.createElement('h2'); h.textContent = title;
  head.append(h);
  if (blurb) { const p = document.createElement('p'); p.textContent = blurb; head.append(p); }
  const grid = document.createElement('div'); grid.className = 'tool-grid';
  const SHOWN = shown();
  const folded = fold && items.length > SHOWN + 2 && !opened.has(id);
  grid.append(...(folded ? items.slice(0, SHOWN) : items).map(card));
  wrap.append(head, grid);
  if (folded) {
    const more = document.createElement('button');
    more.type = 'button'; more.className = 'text-button group-more';
    more.textContent = 'Show all ' + items.length;
    more.setAttribute('aria-label', 'Show all ' + items.length + ' in ' + title);
    more.addEventListener('click', () => {
      opened.add(id);
      const rest = items.slice(SHOWN).map(card);
      grid.append(...rest); more.remove(); rest[0]?.focus();
    });
    wrap.append(more);
  }
  return wrap;
}

// The filter pills: all tools, or tools for one kind of file.
function renderPills() {
  const current = filter?.id || 'all';
  const pills = [{ id: 'all', title: 'All tools', href: '#home' }, ...Object.entries(FILTERS).map(([id, f]) => ({ id, title: f.title, href: '#' + id }))];
  $('home-filters').replaceChildren(...pills.map((p) => {
    const a = document.createElement('a'); a.href = p.href; a.className = 'pill'; a.textContent = p.title;
    if (p.id === current && !files.length && !query) a.setAttribute('aria-current', 'page');
    return a;
  }));
}

function renderGrid() {
  const box = $('hub-tools');
  box.replaceChildren();
  const q = query.trim();
  $('home-popular').hidden = !!(q || files.length || filter);
  if (q) {
    // Exact conversions first ("pdf to word"), then every card that matches.
    const routes = searchAll(q, 12).filter((r) => r.kind === 'route').map((r) => ({ href: '#convert?from=' + r.from + '&to=' + r.to, title: FORMATS[r.from].label + ' → (to) ' + FORMATS[r.to].label, description: routeNote(r.from, r.to).rows[0]?.[1] || 'Converted on your device.', icon: 'swap' }));
    const cards = matchCards(q);
    const seen = new Set(cards.map((c) => c.href));
    const list = [...routes.filter((r) => !seen.has(r.href)), ...cards];
    if (!list.length) {
      const none = document.createElement('p'); none.className = 'grid-empty';
      none.textContent = 'Nothing matches “' + q + '”. Try a format like “pdf” or “mp3 to wav”, or a job like “merge”.';
      box.append(none);
    } else box.append(section(list.length === 1 ? '1 match' : list.length + ' matches', null, list));
    return;
  }
  if (files.length) {
    const formats = [...new Set(files.map(detectFormat).filter(Boolean))];
    const groups = cardsFor(formats);
    if (groups.length) box.append(section('Every tool for ' + (files.length === 1 ? 'this file' : 'these files'), 'These open the full tool, with all its settings.', dedupe(groups.flatMap((g) => g.cards))));
    return;
  }
  if (filter?.category) {
    const c = categories.find((x) => x.id === filter.category);
    box.append(section(c.title, c.blurb, c.cards, c.id));
    return;
  }
  const groups = filter?.formats ? cardsFor(filter.formats) : categories;
  for (const c of groups) box.append(section(c.title, c.blurb, c.cards, c.id, { fold: !filter }));
}

const dedupe = (list) => { const seen = new Set(); return list.filter((c) => !seen.has(c.href) && seen.add(c.href)); };

function renderPopular() {
  const row = $('home-popular');
  const label = document.createElement('span'); label.textContent = 'Popular';
  row.replaceChildren(label, ...popular.map((item) => { const a = document.createElement('a'); a.href = item.href; a.className = 'chip-link'; a.textContent = item.title; return a; }));
}

// One button per one-click job. Groups (like "Pages") become a labelled row.
function jobButton(option) {
  const button = document.createElement('button');
  button.type = 'button'; button.className = 'job' + (option.primary ? ' primary-job' : '');
  const text = document.createElement('span');
  const title = document.createElement('strong'); title.textContent = option.label;
  const hint = document.createElement('small'); hint.textContent = option.hint || '';
  text.append(title, hint);
  button.append(icon(option.icon || (option.to ? 'swap' : 'file')), text);
  button.addEventListener('click', () => pick(option));
  const show = (on) => { if (!busy) renderNote($('hub-note'), on ? actionNote(option, files) : null); };
  button.addEventListener('pointerenter', () => show(true));
  button.addEventListener('pointerleave', () => show(false));
  button.addEventListener('focus', () => show(true));
  button.addEventListener('blur', () => show(false));
  return button;
}

function renderJobs(actions) {
  const box = $('hub-jobs');
  box.replaceChildren();
  const loose = actions.filter((a) => !a.children);
  const groups = actions.filter((a) => a.children);
  const grid = document.createElement('div'); grid.className = 'job-list';
  grid.append(...loose.map(jobButton));
  box.append(grid);
  for (const g of groups) {
    const h = document.createElement('h3'); h.className = 'job-group'; h.textContent = g.label;
    const row = document.createElement('div'); row.className = 'job-list';
    row.append(...g.children.map(jobButton));
    box.append(h, row);
  }
}

function refresh() {
  $('hub-error').hidden = true;
  let loaded = files.length > 0;
  if (loaded) {
    const result = fileActions(files);
    if (!result.actions.length) {
      $('hub-error').textContent = result.reason; $('hub-error').hidden = false;
      files = []; loaded = false;
    } else {
      const name = files.length === 1 ? files[0].name : files.length + ' files';
      $('hub-file').textContent = name;
      $('hub-file-size').textContent = formatBytes(files.reduce((s, f) => s + f.size, 0)) + (files.length === 1 && detectFormat(files[0]) ? ' · ' + FORMATS[detectFormat(files[0])].name : '');
      renderJobs(result.actions.map((a, i) => ({ ...a, primary: i === 0 && !!a.humanize })));
      $('hub-preview').hidden = files.length !== 1;
    }
  }
  if (!loaded) finished = false;
  if (!loaded || !finished) hidePreview($('hub-preview-box'));
  $('hub-intro').hidden = loaded;
  $('hub-work').hidden = !loaded;
  $('hub-result').hidden = !finished;
  $('drop-card').classList.toggle('loaded', loaded);
  renderNote($('hub-note'), null);
  renderPills();
  renderGrid();
}

// filterHash: '#home', '#pdf', '#humanize'…, or false when another page is showing.
export function showHub(filterHash) {
  if (filterHash === false) return;
  const next = filterFromHash(filterHash || '');
  if ((next?.id || null) !== (filter?.id || null)) { filter = next; files = []; pending = null; finished = false; }
  $('hub-title').textContent = filter ? (filter.category ? 'Strip the AI slop. Keep your voice.' : 'Every ' + filter.title + ' tool, one click away.') : 'Drop a file. Get what you need.';
  $('hub-lede').textContent = filter?.category
    ? 'Drop a Word file, deck, sheet, PDF or plain text. One click cuts the filler, the stock AI phrases and the hidden junk, and hands back the same file.'
    : filter ? 'Drop a ' + filter.title + ' file, or pick a tool below. It never leaves your device.'
    : 'Convert, compress, merge, sign and de-AI your files. No uploads, no limits, no sign-up.';
  refresh();
}

export function loadHub(list) {
  files = list.slice(0, 100); finished = false; query = ''; $('home-search').value = '';
  refresh();
  $('drop-card').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  // A conversion picked before the file was chosen runs as soon as it arrives.
  const wanted = pending; pending = null;
  if (wanted && files.length === 1 && detectFormat(files[0]) === wanted.from) pick({ id: 'to-' + wanted.to, label: FORMATS[wanted.to].label, to: wanted.to });
}

async function pick(option) {
  if (busy) return;
  finished = false; $('hub-result').hidden = true; $('hub-error').hidden = true;
  busy = true; $('hub-work').classList.add('busy');
  renderNote($('hub-note'), { title: 'Working on it', rows: [['Job', option.label + (option.hint ? ': ' + option.hint : '')]], foot: 'This runs in your browser. Big files can take a minute.' });
  try { await hooks.run(option, files); } finally { busy = false; $('hub-work').classList.remove('busy'); }
}

// The status pill reports every finished job. Keep the last one on the page
// too, with a way to keep working on the file that just came out.
function onDone(event) {
  if (!files.length || $('hub-view').hidden) return;
  const { title, detail, action } = event.detail;
  finished = true;
  renderNote($('hub-note'), null);
  $('hub-result-title').textContent = title;
  $('hub-result-detail').textContent = detail || '';
  const button = $('hub-result-action');
  button.hidden = !action;
  if (action) { button.textContent = action.label; button.onclick = action.run; }
  $('hub-continue').hidden = !lastSaved();
  $('hub-result-preview').hidden = !lastSaved();
  hidePreview($('hub-preview-box'));
  $('hub-result').hidden = false;
}
function onFail(event) {
  if (!files.length || $('hub-view').hidden) return;
  renderNote($('hub-note'), null);
  $('hub-error').textContent = event.detail.detail || event.detail.title; $('hub-error').hidden = false;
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

export function focusHomeSearch() { $('home-search').focus(); }

export function initHub(options) {
  hooks = options;
  $('hub-input').accept = PICKER_ACCEPT;
  renderPopular();
  $('hub-pick').addEventListener('click', () => { pending = null; $('hub-input').click(); });
  $('drop-card').addEventListener('click', (event) => { if (!files.length && !event.target.closest('button, a')) { pending = null; $('hub-input').click(); } });
  $('hub-change').addEventListener('click', () => { pending = null; $('hub-input').click(); });
  $('hub-preview').addEventListener('click', () => {
    if (!$('hub-preview-box').hidden) { hidePreview($('hub-preview-box')); return; }
    if (files.length === 1) showPreview($('hub-preview-box'), files[0]);
  });
  $('hub-result-preview').addEventListener('click', () => { const saved = lastSaved(); if (saved) showPreview($('hub-preview-box'), new File([saved.blob], saved.name, { type: saved.blob.type }), { title: 'Result' }); });
  $('hub-clear').addEventListener('click', () => { files = []; finished = false; refresh(); });
  $('hub-continue').addEventListener('click', () => {
    const out = lastSaved();
    if (out) loadHub([new File([out.blob], out.name, { type: out.blob.type })]);
  });
  $('hub-input').addEventListener('change', () => { const list = [...$('hub-input').files]; $('hub-input').value = ''; if (list.length) loadHub(list); });
  $('home-search').addEventListener('input', () => { query = $('home-search').value; renderPills(); renderGrid(); });
  $('home-search').addEventListener('keydown', (event) => {
    if (event.key === 'Enter') { const first = $('hub-tools').querySelector('.tool-card'); if (first) { event.preventDefault(); first.click(); } }
    if (event.key === 'ArrowDown') { const first = $('hub-tools').querySelector('.tool-card'); if (first) { event.preventDefault(); first.focus(); } }
    if (event.key === 'Escape' && $('home-search').value) { $('home-search').value = ''; query = ''; renderPills(); renderGrid(); }
  });
  $('hub-tools').addEventListener('keydown', gridKeys);
  document.addEventListener('whitewash:done', onDone);
  document.addEventListener('whitewash:fail', onFail);
  dropZone($('hub-view'), (list) => { pending = null; loadHub(list); });
}

