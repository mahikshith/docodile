// The homepage's drop zone, and the tool grid of the section pages. On the
// homepage the grid stays empty (the landing page in landing.js sits below
// the drop zone, and every tool is on #all). Dropping a file turns the drop
// zone into a short list of the one-click jobs for that file and lists the
// tools that take it. #pdf, #images and the other section pages are the same
// page showing one section's grid.
import { categories, SECTIONS, cardsFor, filterFromHash } from './catalog.js';
import { fileActions, PICKER_ACCEPT } from './actions.js';
import { actionNote, renderNote } from './notes.js';
import { dropZone, formatBytes } from './files.js';
import { detectFormat, FORMATS } from './convert.js';
import { lastSaved } from './island.js';
import { icon, flowMark } from './flow.js';
import { showPreview, hidePreview } from './preview.js';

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
  $('hub-result-preview').addEventListener('click', () => { const saved = lastSaved(); if (saved) showPreview($('hub-preview-box'), new File([saved.blob], saved.name, { type: saved.blob.type }), { title: 'Result' }); });
  $('hub-clear').addEventListener('click', () => { files = []; finished = false; refresh(); });
  $('hub-continue').addEventListener('click', () => {
    const out = lastSaved();
    if (out) loadHub([new File([out.blob], out.name, { type: out.blob.type })]);
  });
  $('hub-input').addEventListener('change', () => { const list = [...$('hub-input').files]; $('hub-input').value = ''; if (list.length) loadHub(list); });
  $('hub-tools').addEventListener('keydown', gridKeys);
  document.addEventListener('whitewash:done', onDone);
  document.addEventListener('whitewash:fail', onFail);
  dropZone($('hub-view'), (list) => { pending = null; loadHub(list); });
}

