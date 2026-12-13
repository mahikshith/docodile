// The PDF editor page. Pages are drawn by pdf.js; everything the user adds or
// changes is an item on a layer above its page, and pdf-edit.js writes the
// items into the file when it is saved. Nothing in the file changes before then.
import * as libs from './libs.js';
import { loadForReading } from './conv-pdf.js';
import { applyEdits, plainToTex, FORMULA_PIECES, FACES, LINE, faceFor, turnItem, ownTable, plainFontName, learnSpacing } from './pdf-edit.js';
import { saveBlob } from './island.js';
import { handToWrite } from './write-ui.js';
import { ocrLanguage, ocrLanguagePicker } from './ocr-note.js';

const SVG = 'http://www.w3.org/2000/svg';
const TOOLS = [
  ['select', 'Select', 'Move, resize or change what you added', 'ed-select'],
  ['edit', 'Edit text', 'Click any text on the page to change it', 'ed-retype'],
  ['text', 'Add text', 'Click where the text should start', 'ed-text'],
  ['list', 'List', 'Click where the list should start. Enter adds the next point', 'ed-list'],
  ['formula', 'Formula', 'Build a formula and place it', 'ed-formula'],
  ['table', 'Table', 'Click where the table should go', 'table'],
  ['image', 'Picture', 'Place a picture or logo', 'image'],
  ['sign', 'Sign', 'Draw your signature and place it', 'ed-sign'],
  ['draw', 'Pen', 'Draw freehand', 'pen'],
  ['highlight', 'Highlight', 'Drag over what to highlight', 'ed-highlight'],
  ['whiteout', 'Cover', 'Drag a box over something. Words under it are taken out of the file; pictures are only covered', 'ed-cover'],
  ['rect', 'Box', 'Drag to draw a box', 'ed-box'],
  ['ellipse', 'Circle', 'Drag to draw a circle', 'ed-circle'],
  ['line', 'Line', 'Drag to draw a line', 'ed-line'],
  ['arrow', 'Arrow', 'Drag to draw an arrow', 'ed-arrow'],
  ['check', 'Tick', 'Click to place a tick', 'check'],
  ['cross', 'Cross', 'Click to place a cross', 'close'],
];
// The rail: Select on its own, then the tools in labelled groups. On a phone
// each group is one button in a bar along the bottom that opens a sheet.
const GROUPS = [
  ['text', 'Text', ['edit', 'text', 'list', 'table', 'formula'], 'ed-text'],
  ['insert', 'Insert', ['image', 'sign'], 'image'],
  ['draw', 'Draw', ['draw', 'highlight', 'whiteout'], 'pen'],
  ['shapes', 'Shapes', ['rect', 'ellipse', 'line', 'arrow'], 'ed-box'],
  ['marks', 'Marks', ['check', 'cross'], 'check'],
];
// An icon from the page's sprite.
function glyph(name) {
  const svg = document.createElementNS(SVG, 'svg'); svg.setAttribute('aria-hidden', 'true'); svg.setAttribute('viewBox', '0 0 24 24');
  const use = document.createElementNS(SVG, 'use'); use.setAttribute('href', '#' + name); svg.append(use);
  return svg;
}
// A button with an icon before its words.
function withIcon(b, name) { b.prepend(glyph(name)); return b; }
const DRAGGED = ['highlight', 'whiteout', 'rect', 'ellipse', 'line', 'arrow'];
const MAX_PAGES = 300, MAX_BYTES = 150_000_000;
let nextId = 1, ownCount = 0;
const faces = new Map();

// The same font files the saved PDF uses, so text sits where it will be saved.
function loadFace(name) {
  if (faces.has(name)) return faces.get(name);
  const face = FACES[name], base = new URL('./vendor/fonts/', import.meta.url);
  const wanted = [[face.files[0], {}], [face.files[1], { weight: 'bold' }], [face.files[2], { style: 'italic' }], [face.files[3], { weight: 'bold', style: 'italic' }]];
  const done = Promise.all(wanted.filter(([file], i) => i === 0 || (file !== face.files[0] && (i < 3 || file !== face.files[1]))).map(async ([file, desc]) => {
    const font = new FontFace(face.css, 'url("' + new URL(file, base).href + '")', desc);
    document.fonts.add(await font.load());
  })).catch(() => {});
  faces.set(name, done);
  return done;
}

// The pieces of a line's text (as lineText writes it) and where each was drawn:
// [{ from, to, x, width }], `from` and `to` indices into the trimmed text.
// A line with a wide empty stretch in it is several things to change, not one: a name on the left and a date on the
// right, a label and its value, the cells of a table row. Each piece keeps its own type size. Which pieces end
// flush right is worked out afterwards from the other lines on the page. Lines read from a scan are left whole.
// A stretch counts as wide from 2.5 em; from 1 em when no other gap in the line comes near it (a tab, not a line
// stretched to its margins, whose gaps are all wide together).
const WIDE_GAP = 2.5, TAB_GAP = 1, NEAR_TAB = 0.5;
// Word files give the hyphen three characters at once (hyphen, soft hyphen, hyphen): that is one hyphen.
const HYPHENS = /[-\u2010\u2011]?\u00AD[\u2010\u2011-]|-[\u2010\u2011]/g;
const tidy = (raw) => raw.spans?.some((s) => s.text.includes('\u00AD') || /-[\u2010\u2011]/.test(s.text)) ? { ...raw, spans: raw.spans.map((s) => ({ ...s, text: s.text.replace(HYPHENS, '-') })) } : raw;
function splitWide(raw) {
  if (raw.ink || !raw.spans || raw.spans.length < 2) return [raw];
  const spans = raw.spans.filter((s) => s.text.trim()).sort((a, b) => a.x - b.x);
  if (spans.length < 2) return [raw];
  const gaps = [];
  let end = spans[0].x + spans[0].width;
  for (const s of spans.slice(1)) { gaps.push((s.x - end) / Math.max(s.size, raw.size)); end = Math.max(end, s.x + s.width); }
  const stretched = gaps.some((g) => g > NEAR_TAB && g <= TAB_GAP), wide = stretched ? WIDE_GAP : TAB_GAP;
  const parts = [[spans[0]]];
  spans.slice(1).forEach((s, k) => { if (gaps[k] > wide) parts.push([s]); else parts[parts.length - 1].push(s); });
  if (parts.length < 2) return [raw];
  // The blanks between words go with the piece they are in.
  const blanks = raw.spans.filter((s) => !s.text.trim());
  return parts.map((part, k) => {
    const x = part[0].x, right = Math.max(...part.map((s) => s.x + s.width)), weight = new Map();
    for (const s of part) weight.set(s.size, (weight.get(s.size) || 0) + s.text.length);
    const size = [...weight].sort((a, b) => b[1] - a[1])[0][0], main = part.find((s) => s.size === size);
    const all = [...part, ...blanks.filter((b) => b.x > x && b.x + b.width < right)].sort((a, b) => a.x - b.x);
    return { ...raw, x, width: right - x, size, y: Number.isFinite(main.y) ? main.y : raw.y, spans: all, piece: true, ...(k < parts.length - 1 ? { limit: parts[k + 1][0].x - size } : { ends: true }), ...(k ? { floor: Math.max(...parts[k - 1].map((s) => s.x + s.width)) + size } : {}) };
  });
}
function letterSpans(raw) {
  const out = [];
  let text = '';
  raw.spans.forEach((s, n) => {
    const prev = raw.spans[n - 1];
    if (prev && !/\s$/.test(text) && s.x - (prev.x + prev.width) > s.size * 0.15) text += ' ';
    out.push({ from: text.length, to: text.length + s.text.length, x: s.x, width: s.width });
    text += s.text;
  });
  const lead = text.length - text.trimStart().length;
  return out.map((p) => ({ ...p, from: p.from - lead, to: p.to - lead }));
}

// The spans of a line's text with letters in them, where each is in the text lineText writes (trimmed), and its look:
// pdf.js's font object, bold, italic, colour, its size as a share of the line's (1 within 5%) and how far it is
// raised or lowered (in em of the line's size; 0 unless it is a superscript, a subscript or clearly off the line).
function spanLooks(raw, size, y) {
  const out = [];
  let text = '';
  raw.spans.forEach((s, n) => {
    const prev = raw.spans[n - 1];
    if (prev && !/\s$/.test(text) && s.x - (prev.x + prev.width) > s.size * 0.15) text += ' ';
    if (s.text.trim()) {
      const k = s.size / size, dy = Number.isFinite(s.y) && Number.isFinite(y) ? (y - s.y) / size : 0;
      out.push({ from: text.length + s.text.length - s.text.trimStart().length, to: text.length + s.text.trimEnd().length, look: { fid: s.fid || '', b: !!s.b, i: !!s.i, color: /^[0-9a-f]{6}$/i.test(s.color || '') ? s.color.toLowerCase() : '000000', k: Number.isFinite(k) && Math.abs(k - 1) > 0.05 ? Math.round(k * 1000) / 1000 : 1, rise: s.sup || s.sub || Math.abs(dy) > 0.12 ? Math.round(dy * 1000) / 1000 : 0, font: s.font || '', serif: !!s.serif, mono: !!s.mono } });
    }
    text += s.text;
  });
  const lead = text.length - text.trimStart().length;
  return out.map((p) => ({ ...p, from: p.from - lead, to: p.to - lead }));
}
const lookKey = (l) => [l.fid, l.b, l.i, l.color, l.k, l.rise].join('|');
// Runs of letters in one style, [[letters, style], …], from a style per letter.
function packRuns(marks) {
  const out = [];
  for (const s of marks) { const last = out[out.length - 1]; if (last && last[1] === s) last[0]++; else out.push([1, s]); }
  return out;
}
// The styles of a paragraph's lines joined the way joinLines joins their text.
function joinRuns(texts, runs) {
  const marks = [];
  let text = '';
  texts.forEach((t, k) => {
    const own = runs[k] ? runs[k].flatMap(([n, s]) => new Array(n).fill(s)) : new Array(t.length).fill(0);
    if (!k) { text = t; marks.push(...own); return; }
    if (/[a-z]-$/.test(text) && /^[a-z]/.test(t)) { text = text.slice(0, -1); marks.pop(); } else { text += ' '; marks.push(marks[marks.length - 1] ?? 0); }
    text += t; marks.push(...own);
  });
  return packRuns(marks);
}

// A paragraph's lines as one text: a word broken with a hyphen at a line's end is joined again.
function joinLines(parts) {
  let text = '';
  parts.forEach((t, k) => { if (!k) text = t; else if (/[a-z]-$/.test(text) && /^[a-z]/.test(t)) text = text.slice(0, -1) + t; else text += ' ' + t; });
  return text;
}
// Pinned lines: how far a line's gaps may change before it is not pinned (shares of the space).
// A line in the file's own font whose words' places were read may start tighter or looser (TeX shrinks
// and stretches lines, and stretches more after a sentence); the file's own places are written for it anyway.
const PIN_NARROW = 0.25, PIN_WIDE = 0.6, PIN_TIGHT = 0.4, PIN_LOOSE = 1;

export function pdfEditPage({ el, button, note, pickFile, onDrop }) {
  // `own` holds the file's own fonts a changed paragraph can be written with (by id; items keep only the id, so undo keeps them), `ownFonts` the search for each, by PDF and pdf.js font.
  const S = { sources: [], readers: [], names: [], pages: [], items: [], blobs: new Map(), tool: 'select', selected: null, zoom: 1.25, undo: [], redo: [], lines: new Map(), scans: new Set(), reading: null, dirty: false, own: new Map(), ownFonts: new Map(), glyphs: new Map() };
  const status = note(''), entryStatus = note('');
  status.classList.add('pe-status');
  const say = (text, bad = false) => { for (const n of [status, entryStatus]) { n.textContent = text; n.classList.toggle('dev-bad', bad); } };
  // A status line that names letters the person typed: each is marked as typed input, which also keeps the line out of the log.
  const sayTyped = (before, letters, after) => { for (const n of [status, entryStatus]) { n.replaceChildren(before, ...letters.flatMap((ch, i) => [...(i ? [i === letters.length - 1 ? ' or ' : ', '] : []), el('kbd', {}, ch)]), after); n.classList.remove('dev-bad'); } };

  // ---------- History ----------
  const snapshot = () => JSON.stringify({ pages: S.pages.map(({ key, src, index, turn, blank, vw, vh, base, flowTo, flowFrom }) => ({ key, src, index, turn, blank, vw, vh, base, flowTo, flowFrom })), items: S.items });
  const remember = () => { S.undo.push(snapshot()); if (S.undo.length > 80) S.undo.shift(); S.redo = []; S.dirty = true; syncButtons(); };
  function restore(json) {
    const state = JSON.parse(json);
    S.pages = state.pages; S.items = state.items; S.selected = null;
    dragging.clear();
    drawAll();
  }
  const undo = () => { if (!S.undo.length) return; S.redo.push(snapshot()); restore(S.undo.pop()); syncButtons(); };
  const redo = () => { if (!S.redo.length) return; S.undo.push(snapshot()); restore(S.redo.pop()); syncButtons(); };

  // ---------- Opening ----------
  async function addPdf(file, { first = false } = {}) {
    if (!/\.pdf$/i.test(file.name) && file.type !== 'application/pdf') { say('That isn’t a PDF. Choose a .pdf file.', true); return; }
    if (S.sources.reduce((n, b) => n + b.length, 0) + file.size > MAX_BYTES) { say('That is more than 150 MB in all, which is too much for a browser tab.', true); return; }
    say('Opening ' + file.name + '…');
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const reader = await loadForReading(bytes, { fontExtraProperties: true });
      if (S.pages.length + reader.numPages > MAX_PAGES) { await reader.destroy(); say('This editor takes up to ' + MAX_PAGES + ' pages. Split the PDF first.', true); return; }
      if (first) { for (const r of S.readers) r.destroy(); Object.assign(S, { sources: [], readers: [], names: [], pages: [], items: [], selected: null, undo: [], redo: [], dirty: false }); S.lines.clear(); S.scans.clear(); S.blobs.clear(); S.own.clear(); S.ownFonts.clear(); S.glyphs.clear(); scanLanguage.hidden = true; }
      else remember();
      const src = S.sources.length;
      S.sources.push(bytes); S.readers.push(reader); S.names.push(file.name);
      for (let i = 0; i < reader.numPages; i++) {
        const page = await reader.getPage(i + 1), view = page.getViewport({ scale: 1 });
        S.pages.push({ key: 'p' + nextId++, src, index: i, turn: 0, vw: view.width, vh: view.height, base: page.rotate || 0 });
      }
      await loadFace('sans');
      entry.hidden = true; work.hidden = false;
      entryStatus.hidden = true; nameNow();
      if (first) { const room = (pagesBox.clientWidth || work.clientWidth || 900) - 26; S.zoom = Math.max(0.4, Math.min(1.25, Math.floor(room / S.pages[0].vw * 20) / 20)); zoomLabel.textContent = Math.round(S.zoom * 100) + '%'; }
      drawAll(); syncButtons();
      say(first ? S.pages.length + (S.pages.length === 1 ? ' page' : ' pages') + '. Pick a tool, then click on a page.' : 'Added ' + reader.numPages + (reader.numPages === 1 ? ' page' : ' pages') + ' at the end.');
    } catch (error) { say(error.message || 'That PDF couldn’t be opened.', true); }
  }

  // ---------- Pages ----------
  // Two frames per page. The base frame is the page as the file shows it
  // (its own rotation applied); the page's text, the paragraphs that replace
  // it and the parts that move are kept there, so they read along their lines
  // whichever way the page is turned here. The shown frame is the page as it
  // is on screen after the Turn button; everything else the person adds lives
  // there. `toShown` and `toBase` carry points between them.
  const baseSize = (p) => p.blank ? [p.blank.width, p.blank.height] : [p.vw, p.vh];
  const sizeOf = (p) => { const [w, h] = baseSize(p); return p.turn % 180 ? [h, w] : [w, h]; };
  const toShown = (p, x, y) => { const t = turnItem({ type: 'pt', x, y, w: 0, h: 0 }, p.turn, ...baseSize(p)); return [t.x, t.y]; };
  const toBase = (p, x, y) => { const back = (360 - (p.turn || 0)) % 360, [w, h] = sizeOf(p); const t = turnItem({ type: 'pt', x, y, w: 0, h: 0 }, back, w, h); return [t.x, t.y]; };
  // A move in one frame as a move in the other.
  const vecShown = (p, dx, dy) => { const t = (p.turn || 0) % 360; return t === 90 ? [-dy, dx] : t === 180 ? [-dx, -dy] : t === 270 ? [dy, -dx] : [dx, dy]; };
  const vecBase = (p, dx, dy) => { const t = (p.turn || 0) % 360; return t === 90 ? [dy, -dx] : t === 180 ? [-dx, -dy] : t === 270 ? [-dy, dx] : [dx, dy]; };
  const pageOf = (key) => S.pages.find((x) => x.key === key);
  const pagesBox = el('div', { class: 'pe-pages' });
  const observer = 'IntersectionObserver' in window ? new IntersectionObserver((entries) => { for (const e of entries) if (e.isIntersecting) paint(e.target); }, { root: null, rootMargin: '600px' }) : null;

  async function paint(holder) {
    const p = S.pages.find((x) => x.key === holder.dataset.key), canvas = holder.querySelector('canvas');
    if (!p || p.blank || !canvas || canvas.dataset.done === String(S.zoom) + ':' + p.turn) return;
    canvas.dataset.done = String(S.zoom) + ':' + p.turn;
    try {
      const page = await S.readers[p.src].getPage(p.index + 1);
      const scale = S.zoom * Math.min(2, window.devicePixelRatio || 1);
      const viewport = page.getViewport({ scale, rotation: ((p.base + p.turn) % 360 + 360) % 360 });
      if (viewport.width * viewport.height > 30_000_000) return;
      canvas.width = Math.ceil(viewport.width); canvas.height = Math.ceil(viewport.height);
      await page.render({ canvasContext: canvas.getContext('2d', { willReadFrequently: true }), viewport }).promise;
      drawShifts(p);
    } catch { canvas.dataset.done = ''; }
  }

  function drawAll() {
    observer?.disconnect();
    pagesBox.replaceChildren(...S.pages.map((p, n) => {
      const [w, h] = sizeOf(p);
      const sheet = el('div', { class: 'pe-sheet' + (p.blank ? ' pe-blank' : ''), 'data-key': p.key });
      sheet.style.width = w * S.zoom + 'px'; sheet.style.height = h * S.zoom + 'px';
      if (!p.blank) sheet.append(el('canvas', { 'aria-label': 'Page ' + (n + 1) }));
      // The base frame, turned with the page.
      const [bw, bh] = baseSize(p), base = el('div', { class: 'pe-base' });
      base.style.width = bw * S.zoom + 'px'; base.style.height = bh * S.zoom + 'px';
      const t = (p.turn || 0) % 360;
      if (t) { base.style.left = (t === 90 ? bh : t === 180 ? bw : 0) * S.zoom + 'px'; base.style.top = (t === 180 ? bh : t === 270 ? bw : 0) * S.zoom + 'px'; base.style.transform = 'rotate(' + t + 'deg)'; }
      const layer = el('div', { class: 'pe-layer' }, base);
      sheet.append(layer);
      const bar = el('div', { class: 'pe-pagebar', role: 'group', 'aria-label': 'Page ' + (n + 1) }, el('span', { class: 'pe-pagenum' }, 'Page ' + (n + 1) + ' of ' + S.pages.length),
        button('Up', () => movePage(n, -1), { tip: 'Move this page up' }), button('Down', () => movePage(n, 1), { tip: 'Move this page down' }),
        button('Turn', () => turnPage(n), { tip: 'Turn this page a quarter to the right' }), button('Blank after', () => blankAfter(n), { tip: 'Add an empty page after this one' }),
        button('Delete page', () => deletePage(n), { tip: 'Take this page out' }));
      bar.querySelectorAll('button').forEach((b, k) => { withIcon(b, ['ed-up', 'ed-down', 'ed-turn', 'ed-blank', 'ed-trash'][k]); b.classList.add('small'); });
      const holder = el('div', { class: 'pe-holder' }, bar, sheet);
      if (observer) observer.observe(sheet); else paint(sheet);
      return holder;
    }));
    for (const item of S.items) mount(item);
    for (const key of new Set(S.items.filter((i) => i.band).map((i) => i.page))) reflow(key);
    for (const p of S.pages) if (!p.blank) drawShifts(p);
    showLines();
    syncButtons();
    if (S.pages.length) nameNow();
  }
  const layerOf = (key) => pagesBox.querySelector('.pe-sheet[data-key="' + key + '"] .pe-layer');
  const baseLayerOf = (key) => pagesBox.querySelector('.pe-sheet[data-key="' + key + '"] .pe-base');
  function movePage(n, by) { const to = n + by; if (to < 0 || to >= S.pages.length) return; remember(); const [p] = S.pages.splice(n, 1); S.pages.splice(to, 0, p); drawAll(); }
  function deletePage(n) {
    if (S.pages.length === 1) { say('A PDF needs at least one page.', true); return; }
    remember();
    const [p] = S.pages.splice(n, 1);
    S.items = S.items.filter((i) => i.page !== p.key);
    for (const o of S.pages) { if (o.flowTo === p.key) delete o.flowTo; if (o.flowFrom === p.key) delete o.flowFrom; }
    drawAll(); say('Page deleted. Undo brings it back.');
  }
  function blankAfter(n) { remember(); const [w, h] = sizeOf(S.pages[n]); S.pages.splice(n + 1, 0, { key: 'p' + nextId++, blank: { width: w, height: h }, turn: 0 }); drawAll(); }
  function turnPage(n) {
    const p = S.pages[n];
    remember();
    turnOne(p);
    // A page that holds lines pushed off this one turns with it.
    const next = p.flowTo && pageOf(p.flowTo);
    if (next && next.flowFrom === p.key) turnOne(next);
    drawAll();
  }
  function turnOne(p) {
    const [w, h] = sizeOf(p);
    // What was added turns with the page. Changed paragraphs and their covers are kept in the page's base frame, which turns as a whole.
    for (const item of S.items.filter((i) => i.page === p.key && !i.band)) {
      const bw = item.type === 'text' ? 0 : item.w, bh = item.type === 'text' ? 0 : item.h;
      if (item.type === 'line' || item.type === 'arrow') { const x = h - item.y, y = item.x; Object.assign(item, { x, y, w: -item.h, h: item.w }); }
      else if (item.type === 'draw' || item.type === 'check' || item.type === 'cross') { const x = h - item.y - bh, y = item.x; if (item.strokes) item.strokes = item.strokes.map((pts) => pts.map(([a, b]) => [1 - b, a])); Object.assign(item, { x, y, w: bh, h: bw }); }
      else { const x = h - item.y - bh, y = item.x; Object.assign(item, { x: Math.max(0, x), y, w: bh || item.w, h: bw || item.h }); }
    }
    p.turn = ((p.turn || 0) + 90) % 360;
    void w;
  }

  // ---------- Items ----------
  const find = (id) => S.items.find((i) => i.id === id);
  const px = (v) => v * S.zoom + 'px';
  function shape(item) {
    const svg = document.createElementNS(SVG, 'svg');
    const w = Math.max(1, Math.abs(item.w)), h = Math.max(1, Math.abs(item.h)), t = Number(item.thick) || 1.5;
    svg.setAttribute('viewBox', [-t, -t, w + 2 * t, h + 2 * t].join(' '));
    svg.setAttribute('preserveAspectRatio', 'none');
    const add = (tag, attrs) => { const node = document.createElementNS(SVG, tag); for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v); svg.append(node); };
    const stroke = item.stroke || '#000000', common = { stroke, 'stroke-width': t, fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'vector-effect': 'non-scaling-stroke' };
    if (item.type === 'rect') add('rect', { ...common, x: 0, y: 0, width: w, height: h, stroke: item.stroke || 'none', fill: item.fill || 'none' });
    else if (item.type === 'ellipse') add('ellipse', { ...common, cx: w / 2, cy: h / 2, rx: w / 2, ry: h / 2, stroke: item.stroke || 'none', fill: item.fill || 'none' });
    else if (item.type === 'line' || item.type === 'arrow') {
      const a = [item.w < 0 ? w : 0, item.h < 0 ? h : 0], b = [item.w < 0 ? 0 : w, item.h < 0 ? 0 : h];
      add('line', { ...common, x1: a[0], y1: a[1], x2: b[0], y2: b[1] });
      if (item.type === 'arrow') { const angle = Math.atan2(b[1] - a[1], b[0] - a[0]), head = Math.max(6, t * 4); for (const turn of [2.6, -2.6]) add('line', { ...common, x1: b[0], y1: b[1], x2: b[0] + Math.cos(angle + turn) * head, y2: b[1] + Math.sin(angle + turn) * head }); }
    } else {
      const strokes = item.type === 'check' ? [[[0.08, 0.55], [0.38, 0.88], [0.92, 0.12]]] : item.type === 'cross' ? [[[0.1, 0.1], [0.9, 0.9]], [[0.9, 0.1], [0.1, 0.9]]] : item.strokes || [];
      const width = item.type === 'draw' ? t : Math.max(1.2, Math.min(w, h) * 0.12);
      for (const pts of strokes) add('polyline', { ...common, 'stroke-width': width, points: (pts.length === 1 ? [pts[0], pts[0]] : pts).map(([x, y]) => x * w + ',' + y * h).join(' ') });
    }
    return svg;
  }
  function place(node, item) {
    const flat = item.type === 'line' || item.type === 'arrow';
    const x = flat ? Math.min(item.x, item.x + item.w) : item.x, y = flat ? Math.min(item.y, item.y + item.h) : item.y;
    const pad = ['rect', 'ellipse', 'line', 'arrow', 'draw', 'check', 'cross'].includes(item.type) ? (Number(item.thick) || 1.5) : 0;
    // A changed paragraph moves with the edits above it; anything added moves with the part of the page under it.
    const by = item.band ? { dx: 0, dy: dyOf(item) } : carryOf(item);
    node.style.left = px(x - pad + by.dx); node.style.top = px(y - pad + by.dy);
    if (item.type === 'text') {
      const face = FACES[item.font] || FACES.sans, own = ownOf(item);
      node.style.fontSize = px(item.size); node.style.lineHeight = String(item.lead || LINE);
      // The file's own font first: its unicode-range lists only the letters it can write, so the browser takes every other one from the stand-in.
      node.style.fontFamily = (own ? '"' + own.family + '", ' : '') + '"' + face.css + '", ' + face.generic;
      node.classList.toggle('pe-own', !!own);
      node.style.wordSpacing = own?.gap ? own.gap + 'em' : '';
      node.style.letterSpacing = own && item.track ? item.track + 'em' : '';
      node.style.fontWeight = item.bold ? '700' : '400'; node.style.fontStyle = item.italic ? 'italic' : 'normal';
      node.style.color = item.color || '#000000';
      node.style.width = item.wrap ? px(item.w) : 'auto';
      node.classList.toggle('pe-wrap', !!item.wrap); node.classList.toggle('pe-justify', !!item.justify);
      layPins(node, item);
    } else {
      if (item.type === 'table') { node.style.fontSize = px(item.size); node.style.color = item.color || '#000000'; node.style.borderColor = item.stroke || '#000000'; }
      node.style.width = px(Math.max(1, Math.abs(item.w)) + pad * 2); node.style.height = px(Math.max(1, Math.abs(item.h) + shrinkOf(item)) + pad * 2);
      node.style.opacity = String(item.opacity ?? 1);
      if (item.type === 'whiteout') {
        const fill = item.fill || '#ffffff', rows = item.group ? coverRows(item) : null, H = Math.max(1, item.h + shrinkOf(item)), at = (v) => Math.max(0, Math.min(100, (v - item.y) / H * 100)).toFixed(3) + '%';
        node.style.backgroundColor = rows ? 'transparent' : fill;
        node.style.backgroundImage = rows && rows.length ? 'linear-gradient(to bottom, ' + rows.map(([a, b]) => 'transparent ' + at(a) + ', ' + fill + ' ' + at(a) + ', ' + fill + ' ' + at(b) + ', transparent ' + at(b)).join(', ') + ')' : '';
      }
      if (item.type === 'highlight') node.style.backgroundColor = item.fill || '#ffe14d';
    }
  }
  function mount(item) {
    const layer = item.band ? baseLayerOf(item.page) : layerOf(carryOf(item).page || item.page);
    if (!layer) return;
    nodeOf(item.id)?.remove();
    let node;
    if (item.type === 'text') {
      node = el('div', { class: 'pe-item pe-text', 'data-id': item.id, spellcheck: 'false', role: 'textbox', 'aria-label': 'Text on the page' });
      fillText(node, item);
      // While a word is being composed (an input method), the box is left alone; it is looked at when the word is done.
      let composing = false;
      const changed = () => { if (item.pins) syncPins(item, node); else { item.text = node.innerText.replace(/\n$/, ''); readTail(item, node); } S.dirty = true; if (item.band && Math.abs(heightOf(node, item.page) - (item.hNow ?? item.h0)) > 0.5) reflow(item.page); sayLacking(item); };
      node.addEventListener('input', (event) => { if (composing || event.isComposing) return; changed(); });
      node.addEventListener('compositionstart', () => { composing = true; });
      node.addEventListener('compositionend', () => { composing = false; changed(); });
      node.addEventListener('blur', () => { if (unsettled?.node === node) settleLine(); node.removeAttribute('contenteditable'); if (!item.text.replace(/^(\u2022|\d+[.)])\s*$/, '').trim()) { removeItem(item.id, false); return; } if (item.links) measureLinks(item, node); });
      // In a list, Enter starts the next point: a bullet, or the next number.
      node.addEventListener('keydown', (event) => {
        if (event.key !== 'Enter' || event.shiftKey || !getSelection().rangeCount) return;
        const before = document.createRange(); before.selectNodeContents(node); before.setEnd(getSelection().getRangeAt(0).startContainer, getSelection().getRangeAt(0).startOffset);
        const line = before.toString().split('\n').pop(), mark = /^(\u2022 |(\d+)([.)]) )/.exec(line);
        if (!mark) return;
        event.preventDefault();
        document.execCommand('insertText', false, '\n' + (mark[2] ? Number(mark[2]) + 1 + mark[3] + ' ' : '\u2022 '));
      });
      node.addEventListener('paste', (event) => { event.preventDefault(); const text = (event.clipboardData.getData('text/plain') || '').replace(/\r/g, ''); const sel = getSelection(); if (!sel.rangeCount) return; sel.deleteFromDocument(); sel.getRangeAt(0).insertNode(document.createTextNode(text)); sel.collapseToEnd(); changed(); });
    } else if (item.type === 'image') {
      node = el('div', { class: 'pe-item pe-image', 'data-id': item.id });
      const blob = S.blobs.get(item.blob);
      if (blob) node.append(el('img', { src: blob.url, alt: 'Picture', draggable: 'false' }));
    } else if (item.type === 'table') {
      node = el('div', { class: 'pe-item pe-table', 'data-id': item.id });
      node.style.gridTemplateColumns = 'repeat(' + item.cols + ', 1fr)'; node.style.gridTemplateRows = 'repeat(' + item.rows + ', 1fr)';
      for (let r = 0; r < item.rows; r++) for (let c = 0; c < item.cols; c++) {
        const cell = el('div', { class: 'pe-cell', spellcheck: 'false' }, item.cells[r]?.[c] || '');
        cell.style.paddingLeft = px(3); cell.style.borderColor = item.stroke || '#000000';
        cell.addEventListener('input', () => { item.cells[r][c] = cell.innerText.replace(/\n/g, ' '); S.dirty = true; });
        cell.addEventListener('blur', () => cell.removeAttribute('contenteditable'));
        cell.addEventListener('keydown', (event) => { if (event.key === 'Enter' || event.key === 'Tab') { event.preventDefault(); const all = [...node.querySelectorAll('.pe-cell')], next = all[all.indexOf(cell) + (event.key === 'Tab' && event.shiftKey ? -1 : event.key === 'Tab' ? 1 : item.cols)]; if (next) startTyping(next); else cell.blur(); } });
        node.append(cell);
      }
    } else if (item.type === 'whiteout' || item.type === 'highlight') node = el('div', { class: 'pe-item pe-' + item.type, 'data-id': item.id });
    else { node = el('div', { class: 'pe-item pe-shape', 'data-id': item.id }); node.append(shape(item)); }
    if (item.type !== 'text') node.append(el('span', { class: 'pe-handle', 'aria-hidden': 'true' }));
    place(node, item);
    node.classList.toggle('pe-selected', S.selected === item.id);
    layer.append(node);
    return node;
  }
  const nodeOf = (id) => pagesBox.querySelector('[data-id="' + id + '"]');
  // A paragraph opened for a change and left exactly as it was goes back to the page's own words.
  const stateOf = (item) => JSON.stringify([item.text, item.size, item.font, !!item.bold, !!item.italic, item.color, item.x, item.y, item.w, !!item.justify, item.lead, !!item.useOwn]);
  function putBack(id, next = null) {
    const item = find(id), other = next && find(next);
    if (!item || !item.from || item.type !== 'text' || item.asWas !== stateOf(item) || (other && other.group === item.group)) return;
    removeItem(id, false);
    if (S.undo.length && S.undo[S.undo.length - 1] === snapshot()) { S.undo.pop(); syncButtons(); }
  }
  function select(id) {
    const before = S.selected;
    S.selected = id;
    if (before && before !== id) putBack(before, id);
    pagesBox.querySelectorAll('.pe-selected').forEach((n) => n.classList.remove('pe-selected'));
    if (id) nodeOf(id)?.classList.add('pe-selected');
    syncProps();
  }
  function removeItem(id, keep = true) {
    const item = find(id);
    if (!item) return;
    if (keep) remember();
    // Text that replaced the page's own words goes together with the cover under it.
    const gone = item.group ? S.items.filter((i) => i.group === item.group) : [item];
    S.items = S.items.filter((i) => !gone.includes(i));
    for (const g of gone) nodeOf(g.id)?.remove();
    if (gone.some((g) => g.id === S.selected)) select(null);
    if (item.band) reflow(item.page); else showLines();
  }
  function addItem(item, { edit = false } = {}) {
    item.id = 'i' + nextId++;
    S.items.push(item);
    if (!item.band) settle(item, item.x, item.y);
    const node = mount(item);
    select(item.id);
    if (edit && node) startTyping(node);
    return item;
  }
  function startTyping(node) {
    node.setAttribute('contenteditable', 'plaintext-only');
    if (node.contentEditable !== 'plaintext-only') node.setAttribute('contenteditable', 'true');
    node.focus();
    const range = document.createRange(); range.selectNodeContents(node); range.collapse(false);
    const sel = getSelection(); sel.removeAllRanges(); sel.addRange(range);
  }

  // ---------- The page's own text ----------
  // Lines and paragraphs, in the page's base frame. A page with no text at all
  // (a scan) is read with OCR when Edit text is used on it.
  async function linesFor(p) {
    if (p.blank) return [];
    if (S.lines.has(p.key)) return S.lines.get(p.key);
    const pdfjs = await libs.pdfjs(), helpers = await import('./pdf-extract.js');
    const page = await S.readers[p.src].getPage(p.index + 1);
    const read = await helpers.extractPage(page, pdfjs, { images: false });
    if (!read.lines.length) { S.scans.add(p.key); scanLanguage.hidden = false; return []; }
    const usable = read.lines.filter((l) => !l.angle && l.spans?.length && helpers.lineText(l).trim());
    // Where the glyphs were really drawn, to correct line widths that pdf.js leaves short.
    let placed = [];
    try { placed = await glyphsOf(p); } catch { /* the widths as read, then */ }
    const blocks = blocksFrom(p, usable, helpers, placed);
    S.lines.set(p.key, blocks);
    return blocks;
  }
  // How wide a line really is, from the drawn glyphs. pdf.js gives some letters no width (a hyphen filed as a soft
  // hyphen), which leaves the line short: its last letters would then stay uncovered and a flush-right line would
  // not be pinned. Only ever longer than what was read, by less than two letters' height, and never across a wide gap.
  function trueWidth(line, placed) {
    const size = line.size, end0 = line.x + line.width;
    let end = null;
    for (const g of placed) {
      if (g.space || Math.abs(g.from[1] - line.y) > size * 0.35 || Math.abs(g.to[1] - g.from[1]) > size * 0.02 || g.from[0] < line.x - size * 0.3 || g.from[0] > end0 + size * 2) continue;
      if (g.from[0] <= end0 + size * 0.05) end = Math.max(end ?? -Infinity, g.to[0]);
    }
    if (end === null) return line.width;
    // Glyphs that start after the end as read join only while they follow on closely.
    const after = placed.filter((g) => !g.space && Math.abs(g.from[1] - line.y) <= size * 0.35 && Math.abs(g.to[1] - g.from[1]) <= size * 0.02 && g.from[0] > end0 + size * 0.05 && g.from[0] < end0 + size * 2).sort((a, b) => a.from[0] - b.from[0]);
    for (const g of after) { if (g.from[0] - end > size * 0.3) break; end = Math.max(end, g.to[0]); }
    return end > end0 + 0.3 && end < end0 + size * 2 ? end - line.x : line.width;
  }
  function blocksFrom(p, usable, { lineText, regions, looksSerif }, placed = []) {
    const blocks = [], columnEdge = new Map();
    // Columns are read one at a time, so a paragraph never runs across the gutter.
    const [pw] = baseSize(p);
    const columns = regions(usable).filter((c) => c.length).map((c) => ({ lines: c, x0: Math.min(...c.map((l) => l.x)), x1: Math.max(...c.map((l) => l.x + l.width)), y0: Math.min(...c.map((l) => l.y)), y1: Math.max(...c.map((l) => l.y)) }));
    for (const col of columns) {
      // A column owns the page from halfway across the gutter on each side, or to the page's edge.
      const beside = columns.filter((o) => o !== col && o.y0 < col.y1 && o.y1 > col.y0);
      const lefts = beside.filter((o) => o.x1 <= col.x0 + 2).map((o) => (o.x1 + col.x0) / 2), rights = beside.filter((o) => o.x0 >= col.x1 - 2).map((o) => (o.x0 + col.x1) / 2);
      const band = [lefts.length ? Math.max(...lefts) : 0, rights.length ? Math.min(...rights) : pw];
      const column = col.lines, edge = col.x1;
      let last = null;
      for (const raw of column.map(tidy).flatMap(splitWide).sort((a, b) => a.y - b.y || a.x - b.x)) {
        const spans = raw.spans.filter((s) => s.text.trim());
        if (!spans.length) continue;
        const fonts = new Map(), ids = new Map();
        for (const s of spans) { fonts.set(s.font || '', (fonts.get(s.font || '') || 0) + s.text.length); ids.set(s.fid || '', (ids.get(s.fid || '') || 0) + s.text.length); }
        const font = [...fonts].sort((a, b) => b[1] - a[1])[0][0], fid = [...ids].sort((a, b) => b[1] - a[1])[0][0];
        // `fid` is pdf.js's own name for the line's main font (to write with it again), `xs` the pieces of `text` and where each was drawn.
        const line = { x: raw.x, y: raw.y, width: placed.length && !raw.ink ? trueWidth(raw, placed) : raw.width, size: raw.size, ink: raw.ink, text: lineText(raw), xs: letterSpans(raw), looks: raw.ink ? [] : spanLooks(raw, raw.size, raw.y), font, fid, b: spans.every((s) => s.b), i: spans.every((s) => s.i), mono: spans.every((s) => s.mono), serif: spans.filter((s) => s.serif || looksSerif(s.font)).length * 2 > spans.length, color: spans[0].color || '', paper: raw.paper };
        const prev = last?.lines[last.lines.length - 1], step = prev ? line.y - prev.y : 0;
        // The same type, the same pitch, a full line above and no new indent or bullet: the paragraph goes on.
        const follows = prev && !last.piece && !raw.piece && Math.abs(prev.size - line.size) < Math.max(0.6, line.size * 0.12) && prev.b === line.b && prev.mono === line.mono
          && step > line.size * 0.6 && step < line.size * 1.75 && (last.lines.length < 2 || Math.abs(step - last.pitch) < line.size * 0.18)
          && prev.x + prev.width + (line.text.trim().split(' ')[0].length + 1) * line.width / Math.max(1, line.text.length) > edge - line.size * 0.5
          && line.x < last.left + line.size * 0.6 && line.x > last.left - line.size * (last.lines.length < 2 ? 3 : 0.6)
          && !/^\s*([•◦▪●○■–-]|\(?\d{1,3}[.)])\s/.test(line.text);
        if (follows) { last.lines.push(line); last.pitch = step; last.left = last.lines.length === 2 ? line.x : Math.min(last.left, line.x); last.x = Math.min(last.x, line.x); last.width = Math.max(...last.lines.map((l) => l.x + l.width)) - last.x; }
        // A piece of a split line: nothing joins it, it may grow as far as the next piece, and the last piece ends flush right.
        else { blocks.push(last = { x: line.x, left: line.x, width: line.width, pitch: 0, band, edge: Math.min(edge, raw.limit ?? Infinity), lines: [line], ...(raw.piece ? { piece: true, floor: raw.floor ?? band[0], ...(raw.ends ? { ends: true } : {}) } : {}) }); columnEdge.set(last, edge); }
      }
    }
    // A piece ends flush right when its right end lines up with other lines' right ends more than its left end does
    // with their left ends (dates down the right margin, labels set against a column); the line's last piece also
    // when nothing lines up either way and it reaches the column's edge.
    const everyLine = blocks.flatMap((b) => b.lines.map((l) => ({ b, x: l.x, right: l.x + l.width })));
    for (const block of blocks) {
      if (!block.piece) continue;
      const l = block.lines[0], right = l.x + l.width, others = everyLine.filter((o) => o.b !== block);
      const lefts = others.filter((o) => Math.abs(o.x - l.x) < 1).length, rights = others.filter((o) => Math.abs(o.right - right) < 1).length;
      if (rights > lefts || (rights === lefts && block.ends && Math.abs(right - columnEdge.get(block)) < 2)) block.flush = true;
    }
    for (const block of blocks) {
      const first = block.lines[0], end = block.lines[block.lines.length - 1], full = block.lines.slice(0, -1);
      block.top = first.y - first.size; block.cut = end.y + end.size * 0.32;
      // Read from a scan: the ink's own box is surer than the type's.
      if (block.lines.every((l) => l.ink)) { block.top = Math.min(block.top, ...block.lines.map((l) => l.ink[1])); block.cut = Math.max(block.cut, ...block.lines.map((l) => l.ink[3])); }
      block.justify = full.length >= 2 && full.every((l) => Math.abs(l.x + l.width - (block.x + block.width)) < 1.5);
      // Each line's runs of letters in one look, as indices into the block's styles; style 0 is the block's main look
      // (the font most of its letters are in, the first line's weight, slant and colour), which the changed paragraph takes.
      const fids = new Map();
      for (const l of block.lines) if (l.fid) fids.set(l.fid, (fids.get(l.fid) || 0) + l.text.length);
      const main = { fid: [...fids].sort((a, b) => b[1] - a[1])[0]?.[0] || '', b: !!first.b, i: !!first.i, color: /^[0-9a-f]{6}$/i.test(first.color || '') ? first.color.toLowerCase() : '000000', k: 1, rise: 0 };
      const styles = [main], keys = new Map([[lookKey(main), 0]]);
      for (const l of block.lines) {
        const marks = new Array(l.text.length).fill(-1);
        for (const p of l.looks || []) {
          const key = lookKey(p.look);
          if (!keys.has(key)) { keys.set(key, styles.length); styles.push({ ...p.look, serif: p.look.serif || looksSerif(p.look.font) }); }
          marks.fill(keys.get(key), Math.max(0, p.from), Math.min(marks.length, p.to));
        }
        // Spaces between spans go with the letters around them; between two looks, with the main one when either is it
        // (the space after a footnote mark or a bold lead-in is an ordinary space), otherwise with the letters before.
        for (let i = 0; i < marks.length; i++) {
          if (marks[i] >= 0) continue;
          let j = i;
          while (j < marks.length && marks[j] < 0) j++;
          const before = i ? marks[i - 1] : -1, after = j < marks.length ? marks[j] : -1;
          marks.fill(before === after || after < 0 ? Math.max(0, before) : before < 0 ? after : before === 0 || after === 0 ? 0 : before, i, j);
          i = j - 1;
        }
        l.runs = packRuns(marks.map((m) => Math.max(0, m)));
        delete l.looks;
      }
      block.styles = styles;
    }
    return blocks;
  }

  // A scan: the page is drawn as the file shows it, read with OCR (nothing in
  // the picture is moved, so every word box sits on the page), and the lines
  // go through the same paragraph finder. Each line keeps the colour of its
  // ink and of the paper around it.
  async function readScan(p) {
    if (S.reading || S.lines.has(p.key) || !S.scans.has(p.key)) return;
    S.reading = p.key;
    say('Reading this page…');
    try {
      const page = await S.readers[p.src].getPage(p.index + 1);
      const k = Math.min(4, 3000 / Math.max(p.vw, p.vh));
      const viewport = page.getViewport({ scale: k, rotation: p.base || 0 });
      const canvas = document.createElement('canvas');
      canvas.width = Math.ceil(viewport.width); canvas.height = Math.ceil(viewport.height);
      const context = canvas.getContext('2d', { willReadFrequently: true });
      context.fillStyle = '#ffffff'; context.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: context, viewport }).promise;
      const { recognize } = await import('./conv-ocr.js');
      const result = await recognize([canvas], { still: true, lang: ocrLanguage(), onPage: (n, all, share) => { if (typeof share === 'number' && share > 0 && share < 1) say('Reading this page… ' + Math.round(share * 100) + '%'); } });
      const read = result.pages[0];
      const blocks = read && read.width ? blocksFrom(p, scanLines(read, canvas, p), await import('./pdf-extract.js')) : [];
      for (const b of blocks) b.scan = true;
      S.lines.set(p.key, blocks);
      say(blocks.length ? 'Click a framed line or paragraph to change it.' : 'No words were found on this page.', !blocks.length);
    } catch (error) { S.lines.set(p.key, []); say((error.message || 'This page couldn’t be read.') + ' Choose Edit text again to try once more.', true); S.retry = p.key; }
    S.reading = null;
    showLines();
  }
  function scanLines(read, canvas, p) {
    const kp = p.vw / read.width, kc = canvas.width / read.width;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    const at = (list, share) => { const sorted = [...list].sort((a, b) => a - b); return sorted[Math.min(sorted.length - 1, Math.floor(share * sorted.length))]; };
    const hexOf = (rgb) => rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
    const out = [];
    for (const line of read.lines) {
      const words = line.words.filter((w) => w.text.trim() && w.x1 > w.x0 && w.y1 > w.y0);
      if (!words.length) continue;
      // Tops of the tallest letters and the baseline: most words sit on the line, a few hang below it.
      const top = at(words.map((w) => w.y0), 0.25), base = at(words.map((w) => w.y1), 0.3);
      const size = Math.max(4, (base - top) / 0.72 * kp);
      // Ink and paper: the darkest and brightest pixels in and around the line.
      const x0 = Math.max(0, Math.floor(line.x0 * kc)), y0 = Math.max(0, Math.floor((top - (base - top) * 0.4) * kc)), x1 = Math.min(canvas.width, Math.ceil(line.x1 * kc)), y1 = Math.min(canvas.height, Math.ceil((base + (base - top) * 0.4) * kc));
      let ink = '000000', paper = 'ffffff', feet = 0;
      if (x1 - x0 > 2 && y1 - y0 > 2) {
        const data = context.getImageData(x0, y0, x1 - x0, y1 - y0).data, px = [];
        const stride = Math.max(1, Math.floor(data.length / 4 / 40000));
        for (let i = 0; i < data.length; i += 4 * stride) px.push([data[i], data[i + 1], data[i + 2], data[i] * 0.3 + data[i + 1] * 0.59 + data[i + 2] * 0.11]);
        px.sort((a, b) => a[3] - b[3]);
        const median = (list) => [0, 1, 2].map((c) => at(list.map((q) => q[c]), 0.5));
        ink = hexOf(median(px.slice(0, Math.max(1, Math.floor(px.length * 0.06)))));
        paper = hexOf(median(px.slice(Math.floor(px.length * 0.5))));
        feet = looksSerifInk(data, x1 - x0, y1 - y0, (base * kc) - y0, (base - top) * kc, (median(px.slice(0, 1))[0] + median(px.slice(-1))[0]) / 2);
      }
      const pitch = words.filter((w) => w.text.length >= 3).map((w) => (w.x1 - w.x0) / w.text.length);
      const mono = pitch.length >= 4 && Math.sqrt(pitch.reduce((s, v) => s + (v - pitch.reduce((a, b) => a + b) / pitch.length) ** 2, 0) / pitch.length) < 0.07 * pitch.reduce((a, b) => a + b) / pitch.length;
      const spans = words.map((w) => ({ text: w.text, x: w.x0 * kp, y: base * kp, width: (w.x1 - w.x0) * kp, size, font: '', b: false, i: false, mono, serif: false, color: ink }));
      // The ink's own box, a little larger: a cover over a scan has to hide every pixel of the old words.
      // The reader's boxes are levelled a little, so the rows of the picture just above and below are followed while they hold ink.
      const pad = (base - top) * 0.2;
      let inkTop = Math.min(...words.map((w) => w.y0)), inkBottom = Math.max(...words.map((w) => w.y1));
      if (x1 - x0 > 2) {
        const lum = (hexText) => { const v = parseInt(hexText, 16); return ((v >> 16) * 0.3 + ((v >> 8) & 255) * 0.59 + (v & 255) * 0.11); };
        const cut = (lum(ink) + lum(paper)) / 2, reach = (base - top) * 0.6 * kc;
        const inked = (row) => { if (row < 0 || row >= canvas.height) return false; const d = context.getImageData(x0, row, x1 - x0, 1).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11 < cut && ++n > 1) return true; return false; };
        let r = Math.floor(inkTop * kc); for (const stop = r - reach; r > stop && inked(r - 1); r--);
        inkTop = Math.min(inkTop, r / kc);
        r = Math.ceil(inkBottom * kc); for (const stop = r + reach; r < stop && inked(r + 1); r++);
        inkBottom = Math.max(inkBottom, r / kc);
      }
      out.push({ x: line.x0 * kp, y: base * kp, width: (line.x1 - line.x0) * kp, size, spans, angle: 0, paper: '#' + paper, feet, ink: [(Math.min(...words.map((w) => w.x0)) - pad) * kp, (inkTop - pad) * kp, (Math.max(...words.map((w) => w.x1)) + pad) * kp, (inkBottom + pad) * kp] });
    }
    // One guess for the page: single lines are too few letters to tell.
    const serif = out.length > 0 && at(out.map((l) => l.feet), 0.5) > 1.5;
    for (const line of out) for (const span of line.spans) span.serif = serif;
    return out;
  }
  // Serif letters have feet: dark runs along the baseline are longer than the stems halfway up.
  // The ratio of the two; a page whose lines mostly pass 1.5 is set in a serif face.
  function looksSerifInk(data, w, h, baseRow, cap, threshold) {
    const runs = (row) => {
      const y = Math.round(row);
      if (y < 0 || y >= h) return 0;
      let count = 0, total = 0, run = 0;
      for (let x = 0; x < w; x++) { const dark = data[(y * w + x) * 4] < threshold; if (dark) run++; else if (run) { count++; total += run; run = 0; } }
      if (run) { count++; total += run; }
      return count ? total / count : 0;
    };
    const feet = Math.max(runs(baseRow - 1), runs(baseRow - 2)), stems = runs(baseRow - cap * 0.35);
    return stems > 0 ? feet / stems : 0;
  }

  // While "Edit text" is on, every paragraph that can be clicked gets a faint frame.
  async function showLines() {
    pagesBox.querySelectorAll('.pe-para').forEach((n) => n.remove());
    if (S.tool !== 'edit') return;
    const seen = visibleKey();
    for (const p of S.pages) {
      const layer = baseLayerOf(p.key);
      if (!layer || p.blank) continue;
      let blocks;
      try { blocks = await linesFor(p); } catch { continue; }
      if (S.tool !== 'edit') return;
      if (!blocks.length && S.scans.has(p.key) && !S.lines.has(p.key)) {
        // A scan: the page in view is read at once; any other gets a button to read it.
        if (p.key === seen) { readScan(p); if (S.reading === p.key) continue; }
        const [bw, bh] = baseSize(p);
        const ask = el('button', { type: 'button', class: 'pe-para pe-read', onclick: (event) => { event.stopPropagation(); readScan(p); } }, S.reading === p.key ? 'Reading this page…' : 'Read the words on this page');
        ask.style.left = px(bw / 2 - 110); ask.style.top = px(Math.max(8, bh * 0.1)); ask.style.width = px(220);
        layer.prepend(ask);
        continue;
      }
      const [, ph] = baseSize(p), gone = shiftsFor(p).filter((c) => c.to);
      blocks.forEach((block, n) => {
        if (S.items.some((i) => i.from === p.key + ':' + n)) return;
        const first = block.lines[0], last = block.lines[block.lines.length - 1], off = offAt(p.key, block.band, block.top);
        // Lines pushed off the page, or on to the next one, can't be changed there.
        if ((off && first.y + off > ph) || gone.some((c) => insideBox(block.x + 1, first.y, c))) return;
        const frame = el('button', { type: 'button', class: 'pe-para', 'aria-label': 'Edit: ' + block.lines.map((l) => l.text).join(' ').slice(0, 80), onclick: (event) => { event.stopPropagation(); replaceBlock(p, block, n); } });
        frame.style.left = px(block.x - 2); frame.style.top = px(first.y - first.size * 0.95 + off);
        frame.style.width = px(block.width + 4); frame.style.height = px(last.y - first.y + first.size * 1.3);
        layer.prepend(frame);
      });
    }
  }
  // The colour of the paper beside a paragraph, read from the drawn page (shown frame).
  function paperAt(p, x, y) {
    const canvas = pagesBox.querySelector('.pe-sheet[data-key="' + p.key + '"] canvas');
    if (!canvas || !canvas.width) return '#ffffff';
    const k = canvas.width / (sizeOf(p)[0]);
    try { const d = canvas.getContext('2d', { willReadFrequently: true }).getImageData(Math.max(0, Math.min(canvas.width - 1, Math.round(x * k))), Math.max(0, Math.min(canvas.height - 1, Math.round(y * k))), 1, 1).data; return '#' + [d[0], d[1], d[2]].map((v) => v.toString(16).padStart(2, '0')).join(''); }
    catch { return '#ffffff'; }
  }
  async function replaceBlock(p, block, n) {
    remember();
    const placing = block.scan ? null : glyphsOf(p);
    const first = block.lines[0], last = block.lines[block.lines.length - 1];
    const font = faceFor(first.font, { serif: first.serif, mono: first.mono });
    await loadFace(font);
    const many = block.lines.length > 1;
    const lead = many ? Math.max(1, Math.min(2.2, (last.y - first.y) / (block.lines.length - 1) / first.size)) : LINE;
    // The paragraph's words as one text; `starts` is where each line begins in it.
    let text = '';
    const starts = [];
    for (const l of block.lines) {
      const t = l.text.trim();
      if (!text) { starts.push(0); text = t; } else if (/[a-z]-$/.test(text) && /^[a-z]/.test(t)) { starts.push(text.length - 1); text = text.slice(0, -1) + t; } else { starts.push(text.length + 1); text += ' ' + t; }
    }
    // The file's own font, when it has most of the paragraph's letters: then the baseline is where the browser puts it for that font.
    const fids = new Map();
    for (const l of block.lines) if (l.fid) fids.set(l.fid, (fids.get(l.fid) || 0) + l.text.length);
    const ownId = block.scan ? null : await ownFontFor(p, [...fids].sort((a, b) => b[1] - a[1])[0]?.[0], text, font);
    const own = ownId ? S.own.get(ownId) : null;
    // Words in another look than the paragraph's main one (a bold lead-in, italics, a second weight, a link's colour, a
    // raised footnote number) keep it: each look is a style, written with the file's own font for it when that font
    // passes the same checks (60% of that style's own letters), otherwise with its stand-in face.
    const styles = block.scan || !(block.styles?.length > 1) ? null : [{}];
    if (styles) for (const [s, st] of block.styles.entries()) {
      if (!s) continue;
      const letters = block.lines.map((l) => { let i = 0, t = ''; for (const [m, r] of l.runs || []) { if (r === s) t += l.text.slice(i, i + m); i += m; } return t; }).join(' ');
      const face = faceFor(st.font, { serif: st.serif, mono: st.mono });
      await loadFace(face);
      const id = await ownFontFor(p, st.fid, letters, face);
      styles.push({ ...(id ? { ownFont: id } : {}), font: face, bold: !!st.b, italic: !!st.i, color: '#' + st.color, k: st.k, rise: st.rise });
    }
    // The browser can't kern the way the page did, so the paragraph's adjustments are shared out as letter-spacing: its lines come out as long as the page's.
    const track = own ? Array.from(text).reduce((sum, ch, i, all) => sum + (i ? own.kern[all[i - 1] + ch] || 0 : 0), 0) / 1000 / Math.max(1, text.length) : 0;
    const top = first.y - first.size * ((own ? own.base : FACES[font].base) + (lead - LINE) / 2), group = 'g' + nextId++;
    const links = await linksOn(p, block, text, starts, own ? '"' + own.family + '", "' + FACES[font].css + '"' : '"' + FACES[font].css + '"');
    const tie = { band: block.band, top0: block.top };
    const fill = block.scan && first.paper ? first.paper : paperAt(p, ...toShown(p, block.x - 3, first.y - first.size * 0.4));
    // On a scan the cover is the box of the ink the reader found; in a PDF's own text, the lines' type.
    const ink = block.scan && block.lines.every((l) => l.ink) ? [Math.min(...block.lines.map((l) => l.ink[0])), Math.min(...block.lines.map((l) => l.ink[1])), Math.max(...block.lines.map((l) => l.ink[2])), Math.max(...block.lines.map((l) => l.ink[3]))] : null;
    const area = ink ? { x: Math.min(ink[0], block.x - 1.5), y: Math.min(ink[1], first.y - first.size * 0.98), w: Math.max(ink[2], block.x + block.width + 1.5) - Math.min(ink[0], block.x - 1.5), h: Math.max(ink[3], last.y + first.size * 0.32) - Math.min(ink[1], first.y - first.size * 0.98) } : { x: block.x - 1.5, y: first.y - first.size * 0.98, w: block.width + 3, h: last.y - first.y + first.size * 1.3 };
    addItem({ page: p.key, type: 'whiteout', group, ...tie, from: p.key + ':' + n, ...area, fill });
    addItem({ page: p.key, type: 'text', group, ...tie, cut: block.cut, h0: block.lines.length * lead * first.size, size0: first.size, ...(block.justify ? { justify: true } : {}), ...(own ? { ownFont: ownId, useOwn: true, font0: font, bold0: !!first.b, italic0: !!first.i, ...(Math.abs(track) > 0.0002 ? { track } : {}) } : {}), ...(links.length ? { links } : {}), ...(styles ? { styles, tailRuns: joinRuns(block.lines.map((l) => l.text.trim()), block.lines.map((l) => l.runs)) } : {}), from: p.key + ':' + n, text, x: block.x, y: top, size: first.size, font, bold: first.b, italic: first.i, color: /^[0-9a-f]{6}$/i.test(first.color) ? '#' + first.color : '#000000', lead, wrap: true, w: block.justify ? block.width + 0.5 : own && many ? fitWidth(block, own, font, track) : (many ? block.width : Math.max(block.width, block.edge - block.x)) + 1 }, { edit: true });
    const made = S.items[S.items.length - 1];
    if (placing) await pinLines(block, made, await placing);
    made.asWas = stateOf(made);
    reflow(p.key);
    say((many ? 'Type to change this paragraph. It re-wraps, and what is under it moves to make room.' : 'Type to change this line.') + ' ' + fontLine(made));
  }

  // ---------- The file's own fonts ----------
  // A changed paragraph is written with the font object it was set in when
  // that font can write the letters (ownTable), and only the letters the
  // browser proves it can: the glyph is really in the font (the same width
  // whichever generic family follows it), it leaves ink, and its advance is
  // the PDF's width within 1.5%. The face the edit box uses lists exactly
  // those in its unicode-range, so every other letter comes from the stand-in
  // and what is on screen is what can be written.
  const ownOf = (item) => item?.type === 'text' && item.ownFont && item.useOwn && !!item.bold === !!item.bold0 && !!item.italic === !!item.italic0 ? S.own.get(item.ownFont) || null : null;
  async function ownFontFor(p, fid, text, font) {
    if (!fid || p.blank) return null;
    const key = p.src + ':' + fid;
    if (!S.ownFonts.has(key)) S.ownFonts.set(key, buildOwn(p, fid, font, text).catch(() => null));
    const id = await S.ownFonts.get(key), own = id && S.own.get(id);
    if (!own) return null;
    // A font with too few of the paragraph's letters (a symbol font, a broken map) is not used at all.
    const letters = [...new Set(Array.from(text).filter((ch) => ch.trim()))];
    return letters.length && letters.filter((ch) => own.kept.has(ch)).length >= letters.length * 0.6 ? id : null;
  }
  async function buildOwn(p, fid, font, text) {
    const page = await S.readers[p.src].getPage(p.index + 1);
    let info = null;
    try { info = page.commonObjs.get(fid); } catch { return null; }
    const table = ownTable(info);
    if (!table) return null;
    const n = ++ownCount, test = 'DocoOwnTest' + n, family = 'DocoOwn' + n;
    let data = info.data instanceof Uint8Array ? info.data : new Uint8Array(info.data);
    // pdf.js files each glyph under a private code and gives the real letter to whichever glyph asked first (an "f"
    // can end up drawing the "ft" ligature). The edit box's copy of the font gets a character map where every letter
    // the page can write draws the glyph its code draws; when the browser won't take that copy, the font is used as it came.
    try {
      const { withLetters } = await import('./font-cmap.js');
      const fixed = withLetters(data, [...table.codes].filter(([ch, [code]]) => ch !== ' ' && Number.isInteger(info.toFontChar[code])).map(([ch, [code]]) => [ch.codePointAt(0), info.toFontChar[code]]));
      if (fixed) { await new FontFace(test + 'Check', fixed).load(); data = fixed; }
    } catch { /* the font as pdf.js made it */ }
    const probe = new FontFace(test, data);
    await probe.load();
    document.fonts.add(probe);
    const kept = new Map(), PX = 100;
    const context = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    const ink = document.createElement('canvas');
    ink.width = 96; ink.height = 96;
    const pen = ink.getContext('2d', { willReadFrequently: true });
    const inked = (ch) => { pen.clearRect(0, 0, 96, 96); pen.font = '48px "' + test + '", monospace'; pen.fillText(ch, 24, 64); const d = pen.getImageData(0, 0, 96, 96).data; for (let i = 3; i < d.length; i += 4) if (d[i]) return true; return false; };
    // A whole font can hold tens of thousands of letters: the paragraph's own come first, and 3000 are checked at most.
    const wanted = new Set(Array.from(text || ''));
    const order = [...table.codes].sort((a, b) => (wanted.has(b[0]) ? 1 : 0) - (wanted.has(a[0]) ? 1 : 0)).slice(0, 3000);
    for (const [ch, [code, width]] of order) {
      if (ch === ' ') continue;
      context.font = PX + 'px "' + test + '", monospace';
      const a = context.measureText(ch).width;
      context.font = PX + 'px "' + test + '", serif';
      if (Math.abs(a - context.measureText(ch).width) > 0.01) continue;
      const want = width / 1000 * PX;
      if (Math.abs(a - want) > Math.max(want * 0.015, 0.05)) continue;
      if (ch.trim() && !inked(ch)) continue;
      kept.set(ch, [code, width]);
    }
    document.fonts.delete(probe);
    if (!kept.size) return null;
    // The file's space is written with its own code. On screen it comes from whichever font the browser finds it in, so the gap is evened out with word-spacing.
    const space = table.codes.get(' ');
    if (space && space[1] > 0) kept.set(' ', space);
    // The space is always in the range, so this font is the line's first font and sets the baseline, even when spaces come from the stand-in.
    const range = [...new Set([' ', ...kept.keys()])].map((ch) => 'U+' + ch.codePointAt(0).toString(16).toUpperCase()).join(', ');
    const face = new FontFace(family, data, { unicodeRange: range });
    await face.load();
    document.fonts.add(face);
    const id = 'f' + n;
    // How the page spaced this font: pair adjustments, and the word gap when it has no space.
    let spacing = { kern: {}, gap: 0 };
    try { spacing = learnSpacing(await page.getOperatorList(), (await libs.pdfjs()).OPS, fid); } catch { /* nominal widths, then */ }
    const kern = Object.fromEntries(Object.entries(spacing.kern).filter(([pair]) => Array.from(pair).every((ch) => kept.has(ch))));
    const spaceWidth = kept.has(' ') ? kept.get(' ')[1] : spacing.gap;
    const stack = '"' + family + '", "' + FACES[font].css + '", ' + FACES[font].generic;
    context.font = PX + 'px ' + stack;
    const gap = spaceWidth ? (spaceWidth / 1000 * PX - context.measureText(' ').width) / PX : 0;
    S.own.set(id, { name: info.name, label: plainFontName(info.name), family, two: table.two, kept, kern, space: kept.has(' ') ? 0 : spacing.gap, gap: Math.abs(gap) > 0.0005 ? gap : 0, base: baselineOf(stack, [...kept.keys()].filter((ch) => ch.trim()).slice(0, 12).join('')) });
    return id;
  }
  // The width of the edit box for a paragraph in the file's own font: wide
  // enough for every line as the browser measures it, and too narrow for any
  // line plus the next line's first word, so the browser breaks where the page
  // did. When no width does both, the paragraph's own width is kept.
  function fitWidth(block, own, font, track) {
    const first = block.lines[0], plain = block.width + 1, face = FACES[font];
    const probe = el('span', { 'aria-hidden': 'true' });
    Object.assign(probe.style, { position: 'absolute', left: '-9999px', top: '0', visibility: 'hidden', whiteSpace: 'pre', fontSize: '100px', fontFamily: '"' + own.family + '", "' + face.css + '", ' + face.generic, fontWeight: first.b ? '700' : '400', fontStyle: first.i ? 'italic' : 'normal', letterSpacing: track ? track + 'em' : '', wordSpacing: own.gap ? own.gap + 'em' : '' });
    probe.className = 'pe-own';
    document.body.append(probe);
    const width = (t) => { probe.textContent = t; return probe.getBoundingClientRect().width / 100 * first.size; };
    const lines = block.lines.map((l) => l.text.trim());
    let need = 0, limit = Infinity;
    lines.forEach((t, k) => {
      need = Math.max(need, width(t));
      const next = lines[k + 1]?.split(' ')[0];
      if (next && !/-$/.test(t)) limit = Math.min(limit, width(t + ' ' + next));
    });
    probe.remove();
    if (need >= limit - 0.2) return plain;
    return Math.min(Math.max(plain, need + 0.3), limit - 0.1);
  }
  // Where the baseline sits in a line of height LINE for a font list, as a share of the size, measured in the browser.
  function baselineOf(family, sample) {
    const box = el('div', { 'aria-hidden': 'true' }), mark = el('span', {});
    Object.assign(box.style, { position: 'absolute', left: '-9999px', top: '0', visibility: 'hidden', fontSize: '100px', lineHeight: String(LINE), fontFamily: family, whiteSpace: 'pre' });
    Object.assign(mark.style, { display: 'inline-block', width: '0', height: '0' });
    box.append(document.createTextNode(sample || 'H'), mark);
    document.body.append(box);
    const base = (mark.getBoundingClientRect().bottom - box.getBoundingClientRect().top) / 100;
    box.remove();
    return Number.isFinite(base) && base > 0.3 && base < 1.2 ? base : 0.95;
  }
  // The status line's word on the font a changed paragraph is set in.
  function fontLine(item) {
    const own = ownOf(item), face = FACES[item.font] || FACES.sans;
    if (own) return 'Set in the file’s own font, ' + own.label + '.';
    const was = item.ownFont && S.own.get(item.ownFont);
    if (was && item.useOwn) return 'The file’s font has no ' + (item.bold !== item.bold0 ? (item.bold ? 'bold' : 'regular') : (item.italic ? 'italic' : 'upright')) + ' style here, so this paragraph is set in ' + face.label + '.';
    return 'Set in ' + face.label + '.';
  }
  // The letters of a paragraph in its main style (all of them, when it has one style).
  function mainLetters(item) {
    if (!item.styles) return item.text;
    const pick = (t, runs) => { if (!runsFit(item, t, runs)) return t; let i = 0, out = ''; for (const [n, s] of runs) { if (!s) out += t.slice(i, i + n); i += n; } return out; };
    return [...(item.pins || []).map((pin) => pick(pin.t, pin.runs)), pick(item.pins?.length ? item.tail || '' : item.text, item.tailRuns)].join(' ');
  }
  // Letters typed that the file's font lacks, and where they go.
  function sayLacking(item) {
    const own = ownOf(item);
    if (!own) return;
    // Letters in another style are written with that style's font.
    const lacking = [...new Set(Array.from(mainLetters(item)).filter((ch) => ch.trim() && !own.kept.has(ch)))];
    const key = lacking.join('');
    if (key === (item.lacking || '')) return;
    item.lacking = key;
    if (lacking.length) sayTyped('The file’s font has no ', lacking.slice(0, 8), (lacking.length > 8 ? ' and more' : '') + '. Those are set in ' + (FACES[item.font] || FACES.sans).label + '.');
    else say(fontLine(item));
  }


  // ---------- Pinned lines ----------
  // An opened paragraph keeps each of its lines as it was ("pinned"): its own
  // block in the edit box, at its own offset (an indent stays), not wrapped,
  // its word gaps fitted so it is as wide as it was. Only from the first line
  // that cannot hold (or that the person pushes out of shape) do the words
  // flow again, as one wrapping block, the tail. `item.pins` holds the lines
  // ({ t, t0, dx, w, room, ws, at, last }), `item.tail` the tail's text,
  // `item.tailDx` where the tail starts; `item.text` is always the whole text.
  const boxes = new WeakMap();
  // ---------- Styled runs ----------
  // A paragraph whose words are not all in one look keeps `item.styles` (style 0 is the item itself; the others
  // { ownFont, font, bold, italic, color, k, rise }), each pinned line its `runs` ([[letters, style], …] over pin.t)
  // and the tail `item.tailRuns` (over item.tail, or over item.text when no line is pinned). In the edit box a run
  // in another style than 0 is a <span class="pe-run" data-s>, styled through the CSSOM; style 0 is bare text.
  const runsFit = (item, text, runs) => Array.isArray(runs) && runs.every((r) => Array.isArray(r) && Number.isInteger(r[0]) && r[0] >= 0 && Number.isInteger(r[1]) && r[1] >= 0 && r[1] < item.styles.length) && runs.reduce((sum, r) => sum + r[0], 0) === text.length;
  function runNodes(item, text, runs) {
    if (!item.styles || !runsFit(item, text, runs) || runs.every((r) => !r[1])) return [text];
    const out = [];
    let i = 0;
    for (const [n, s] of runs) {
      const part = text.slice(i, i + n);
      i += n;
      if (!n) continue;
      if (!s) { out.push(part); continue; }
      const span = el('span', { class: 'pe-run', 'data-s': String(s) }, part);
      styleRun(span, item, s);
      out.push(span);
    }
    return out.length ? out : [text];
  }
  function styleRun(span, item, s) {
    const st = item.styles[s] || {}, face = FACES[st.font] || FACES.sans, own = st.ownFont ? S.own.get(st.ownFont) : null, k = Number.isFinite(st.k) && st.k > 0 ? st.k : 1;
    span.classList.toggle('pe-own', !!own);
    // The file's own font first, then the stand-in, as for the box itself.
    span.style.fontFamily = (own ? '"' + own.family + '", ' : '') + '"' + face.css + '", ' + face.generic;
    span.style.fontWeight = st.bold ? '700' : '400'; span.style.fontStyle = st.italic ? 'italic' : 'normal';
    span.style.color = /^#[0-9a-f]{6}$/i.test(st.color || '') ? st.color : '';
    span.style.fontSize = k !== 1 ? k + 'em' : '';
    // The paragraph's tracking was learnt for its main font.
    span.style.letterSpacing = item.track ? '0' : '';
    // Raised or lowered without changing the line's height.
    if (Number.isFinite(st.rise) && st.rise) { span.style.position = 'relative'; span.style.top = (-st.rise / k) + 'em'; }
  }
  // The text of a block and the style of each of its letters, read back from the box after the browser changed it:
  // a letter's style is that of the nearest .pe-run around it, whatever else the browser put in between.
  function readRuns(item, b) {
    let text = '';
    const marks = [];
    const walk = (n, s) => {
      for (const c of n.childNodes) {
        if (c.nodeType === 3) { text += c.nodeValue; for (let i = 0; i < c.nodeValue.length; i++) marks.push(s); }
        else if (c.nodeName === 'BR') { text += '\n'; marks.push(s); }
        else if (c.nodeType === 1) { const d = c.classList.contains('pe-run') ? Number(c.dataset.s) : NaN; walk(c, Number.isInteger(d) && d > 0 && d < item.styles.length ? d : s); }
      }
    };
    walk(b, 0);
    return { text, runs: packRuns(marks) };
  }
  // The style of a text node in the box.
  const styleAt = (item, t) => { const r = t.parentElement?.closest('.pe-run'), d = r ? Number(r.dataset.s) : 0; return item?.styles && Number.isInteger(d) && d > 0 && d < item.styles.length ? d : 0; };
  // The first n letters' runs.
  const cutRuns = (runs, n) => { const out = []; for (const [m, s] of runs) { if (n <= 0) break; out.push([Math.min(m, n), s]); n -= m; } return out; };
  // The runs of a box with no pinned lines, read back after a change; dropped when they can't be matched to its text.
  function readTail(item, node) {
    if (!item.styles) return;
    const r = readRuns(item, node);
    if (r.text === item.text || r.text.replace(/\n$/, '') === item.text) item.tailRuns = cutRuns(r.runs, item.text.length); else delete item.tailRuns;
  }
  // Everything in one look again: the person chose a font, size or style for the whole paragraph.
  const dropRuns = (item) => { delete item.styles; delete item.tailRuns; for (const pin of item.pins || []) { delete pin.runs; delete pin.r0; } };
  // Where every glyph of a page was drawn, in its base frame (once per page).
  function glyphsOf(p) {
    const key = p.src + ':' + p.index;
    if (!S.glyphs.has(key)) S.glyphs.set(key, (async () => {
      const pdfjs = await libs.pdfjs(), { walkOps } = await import('./pdf-extract.js');
      const page = await S.readers[p.src].getPage(p.index + 1), placed = [];
      const fontOf = (id) => { try { return page.commonObjs.has(id) ? page.commonObjs.get(id) : null; } catch { return null; } };
      walkOps(await page.getOperatorList(), pdfjs.OPS, page.getViewport({ scale: 1 }).transform, fontOf, placed);
      return placed;
    })().catch(() => []));
    return S.glyphs.get(key);
  }
  // Where each word of a line starts, from the drawn glyphs, as offsets from the line's x; null when they don't match its words.
  function wordStarts(line, placed) {
    const size = line.size, t = line.text.trim();
    const mine = placed.filter((g) => Math.abs(g.from[1] - line.y) < size * 0.35 && Math.abs(g.to[1] - g.from[1]) < size * 0.02 && g.from[0] > line.x - size * 0.3 && g.from[0] < line.x + line.width + size * 0.1).sort((a, b) => a.from[0] - b.from[0]);
    const starts = [];
    let end = null, cut = true;
    for (const g of mine) {
      if (g.space) { cut = true; continue; }
      if (cut || end === null || g.from[0] - end > size * 0.15) starts.push(g.from[0]);
      cut = false; end = end === null ? g.to[0] : Math.max(end, g.to[0]);
    }
    if (starts.length !== t.split(' ').length || Math.abs(starts[0] - line.x) > size * 0.3) return null;
    return starts.map((x) => Math.round((x - line.x) * 1000) / 1000);
  }
  // Widths of text as the edit box sets it (in points), and of its space.
  function measurer(item) {
    const face = FACES[item.font] || FACES.sans, own = ownOf(item);
    const probe = el('span', { 'aria-hidden': 'true', class: own ? 'pe-own' : '' });
    Object.assign(probe.style, { position: 'absolute', left: '-9999px', top: '0', visibility: 'hidden', whiteSpace: 'pre', fontSize: '100px', fontFamily: (own ? '"' + own.family + '", ' : '') + '"' + face.css + '", ' + face.generic, fontWeight: item.bold ? '700' : '400', fontStyle: item.italic ? 'italic' : 'normal', letterSpacing: own && item.track ? item.track + 'em' : '', wordSpacing: own?.gap ? own.gap + 'em' : '' });
    document.body.append(probe);
    // A line with styled runs is measured as it is shown: each run in its own font and size.
    const width = (t, runs) => { if (runs && item.styles) probe.replaceChildren(...runNodes(item, t, runs)); else probe.textContent = t; return probe.getBoundingClientRect().width / 100 * item.size; };
    return { width, space: width('a a') - width('aa'), done: () => probe.remove() };
  }
  // Pins the lines of a paragraph just opened, from the first, while each can be fitted to its own width.
  async function pinLines(block, item, placed) {
    const node = nodeOf(item.id), lines = block.lines.map((l) => l.text.trim());
    if (!node || item.text !== joinLines(lines) || item.pins) return;
    const M = measurer(item), right = block.x + block.width, many = lines.length > 1, pins = [];
    // The strip of the page each line owns: from half-way between it and the line above to half-way to the line below.
    const all = block.lines, edge = (a, b) => ((all[a].y + all[a].size * 0.3) + (all[b].y - all[b].size * 0.9)) / 2;
    const stripOf = (k) => [k ? edge(k - 1, k) : all[0].y - all[0].size * 0.98, k < all.length - 1 ? edge(k, k + 1) : all[k].y + all[0].size * 0.32];
    for (const [k, l] of block.lines.entries()) {
      const t = lines[k], runs = item.styles ? l.runs : null, n = (t.match(/ /g) || []).length, nat = M.width(t, runs), share = n ? (l.width - nat) / n / M.space : 0;
      // A look-alike font that runs wide, or a table row read as a paragraph: this line and the rest flow. A line in the
      // file's own font whose words' places were read may be stretched further (TeX stretches loose lines, and more after a sentence).
      const at = wordStarts(l, placed), sure = at && ownOf(item);
      if (!t || (n && !(M.space > 0)) || share < -(sure ? PIN_TIGHT : PIN_NARROW) || share > (sure ? PIN_LOOSE : PIN_WIDE) || (!n && Math.abs(l.width - nat) > Math.max(M.space * PIN_NARROW, l.width * 0.04))) break;
      // A line that held tighter or looser than the usual limits may stay that way when it is changed.
      // The last piece of a split line ends where the line ends: it grows and shrinks to the left, as far as the piece before it.
      const flush = !many && block.flush && Number.isFinite(block.floor);
      pins.push({ t, t0: t, dx: l.x - block.x, w: l.width, room: flush ? right - block.floor : (many ? right : Math.max(right, block.edge)) - l.x + 0.5, ...(flush ? { flush: true } : {}), ws: n ? (l.width - nat) / n / item.size : 0, ...(share < -PIN_NARROW ? { narrow: -share } : {}), ...(share > PIN_WIDE ? { loose: share } : {}), ...(at ? { at } : {}), ...(k === lines.length - 1 ? { last: true } : {}), strip: stripOf(k), ...(runs ? { runs, r0: JSON.stringify(runs) } : {}) });
    }
    M.done();
    if (!pins.length) return;
    const rest = lines.slice(pins.length);
    Object.assign(item, { pins, tail: rest.length ? joinLines(rest) : '' }, rest.length ? { tailDx: block.lines[pins.length].x - block.x } : {});
    if (item.styles) { if (rest.length) item.tailRuns = joinRuns(rest, block.lines.slice(pins.length).map((l) => l.runs)); else delete item.tailRuns; }
    item.keep0 = keepKey(item);
    const typing = document.activeElement === node;
    fillText(node, item);
    if (typing) caretAt(node, item, item.pins.length + (item.tail ? 1 : 0) - 1, Infinity);
  }
  // The edit box's contents: one block per pinned line, then the tail; or plain text when nothing is pinned.
  function fillText(node, item) {
    if (!item.pins?.length) { boxes.delete(node); if (item.styles && runsFit(item, item.text, item.tailRuns)) node.replaceChildren(...runNodes(item, item.text, item.tailRuns)); else node.textContent = item.text; return; }
    const els = item.pins.map((pin) => el('div', { class: 'pe-pin' }, ...runNodes(item, pin.t, pin.runs)));
    const tail = item.tail ? el('div', { class: 'pe-tail' }, ...runNodes(item, item.tail, item.tailRuns)) : null;
    node.replaceChildren(...els, ...(tail ? [tail] : []));
    boxes.set(node, { els, tail });
    layPins(node, item);
  }
  function layPins(node, item) {
    const box = boxes.get(node);
    if (box && item.pins) {
      const gap = ownOf(item)?.gap || 0, kept = keptPins(item);
      box.els.forEach((d, k) => { const pin = item.pins[k]; if (!pin) return; d.style.marginLeft = px(pin.dx); d.style.wordSpacing = (gap + (pin.ws || 0)) + 'em'; d.classList.toggle('pe-kept', !!kept[k]); });
      if (box.tail) box.tail.style.marginLeft = px(item.tailDx || 0);
    }
    // The cover under the paragraph leaves the kept lines open.
    const cover = item.group && S.items.find((i) => i.type === 'whiteout' && i.group === item.group), under = cover && nodeOf(cover.id);
    if (under) place(under, cover);
  }
  // A pinned line nobody changed is left in the file as it is: not covered, not taken out and not written again, so
  // whatever it holds (italics, a formula, a link, its exact spacing) stays. It shows through the edit box, whose own
  // letters for that line are not painted. That holds while the paragraph is where it was and looks as it did.
  const keepKey = (item) => JSON.stringify([item.x, item.y, item.size, item.font, !!item.bold, !!item.italic, item.color, item.lead, !!item.useOwn]);
  const keptPins = (item) => item?.pins?.length && item.keep0 && item.keep0 === keepKey(item) ? item.pins.map((pin) => Array.isArray(pin.strip) && pin.t.replace(/\s+$/, '') === pin.t0 && (!pin.r0 || JSON.stringify(pin.runs) === pin.r0)) : [];
  // The parts of a changed paragraph's cover that are painted, top and bottom in the base frame: all of it but the kept lines' strips. null: the whole cover.
  function coverRows(cover) {
    const t = cover.group && S.items.find((i) => i.type === 'text' && i.group === cover.group), kept = keptPins(t);
    if (!kept.some(Boolean)) return null;
    const top = cover.y, bottom = cover.y + Math.max(1, cover.h + shrinkOf(cover)), rows = [];
    let from = top;
    t.pins.forEach((pin, k) => {
      if (!kept[k]) return;
      const a = Math.max(top, Math.min(bottom, pin.strip[0])), b = Math.max(top, Math.min(bottom, pin.strip[1]));
      if (a - from > 0.05) rows.push([from, a]);
      from = Math.max(from, b);
    });
    if (bottom - from > 0.05) rows.push([from, bottom]);
    return rows;
  }
  // Everything back to one wrapping text: for changes to the box as a whole.
  function dropPins(item) {
    if (!item?.pins && !item?.styles) return;
    dropRuns(item);
    delete item.pins; delete item.tail; delete item.tailDx;
    const node = nodeOf(item.id);
    if (node) { fillText(node, item); layPins(node, item); }
  }
  const blockText = (b) => { let t = ''; const walk = (n) => { for (const c of n.childNodes) { if (c.nodeType === 3) t += c.nodeValue; else if (c.nodeName === 'BR') t += '\n'; else walk(c); } }; walk(b); return t; };
  const wholeText = (item) => joinLines([...item.pins.map((pin) => pin.t), ...(item.tail ? [item.tail] : [])]);
  // Puts the caret in block k (a pinned line, or the tail after them) at offset `at`.
  function caretAt(node, item, k, at) {
    const box = boxes.get(node), b = box ? (box.els[k] || box.tail || box.els[box.els.length - 1]) : node;
    if (!b) return;
    caretIn(b, at);
  }
  // The caret `at` letters into a block, whatever spans its text is in.
  function caretIn(b, at) {
    const range = document.createRange(), walker = document.createTreeWalker(b, NodeFilter.SHOW_TEXT);
    let t = walker.nextNode(), left = Math.max(0, at), last = null;
    for (; t; t = walker.nextNode()) { last = t; if (left <= t.nodeValue.length) break; left -= t.nodeValue.length; }
    if (t) range.setStart(t, left); else if (last) range.setStart(last, last.nodeValue.length); else { range.selectNodeContents(b); range.collapse(at <= 0); }
    range.collapse(true);
    const sel = getSelection(); sel.removeAllRanges(); sel.addRange(range);
  }
  // How many letters into block b the caret is.
  const caretOffset = (b, sel) => { try { const r = document.createRange(); r.selectNodeContents(b); r.setEnd(sel.focusNode, sel.focusOffset); return r.toString().length; } catch { return sel.focusOffset; } };
  // After each change in a box with pinned lines: the line typed in is looked at, and it, or a line the browser
  // merged or split, and everything after it re-wraps as the tail when it no longer holds.
  function syncPins(item, node) {
    const box = boxes.get(node);
    if (!box || !item.pins?.length) { delete item.pins; delete item.tail; delete item.tailDx; boxes.delete(node); item.text = node.innerText.replace(/\n$/, ''); readTail(item, node); return; }
    const m = item.pins.length, expected = [...box.els, ...(box.tail ? [box.tail] : [])];
    const kids = [...node.childNodes].filter((c) => !(c.nodeType === 3 && !c.nodeValue));
    // A line holds only text, and runs that hold only text.
    const plain = (d) => [...d.childNodes].every((c) => c.nodeType === 3 || (c.nodeType === 1 && c.classList.contains('pe-run') && [...c.childNodes].every((g) => g.nodeType === 3))) && !d.textContent.includes('\n');
    let cut = -1;
    for (let k = 0; k < Math.max(kids.length, expected.length); k++) if (kids[k] !== expected[k] || (k < m && !plain(kids[k]))) { cut = Math.min(k, m); break; }
    if (cut >= 0) { if (cut > 0 && box.els[cut - 1].textContent !== item.pins[cut - 1].t) cut--; }
    else {
      if (box.tail) item.tail = blockText(box.tail);
      // Each line's runs as the browser left them.
      if (item.styles) { item.pins.forEach((pin, i) => { pin.runs = readRuns(item, box.els[i]).runs; }); if (box.tail) item.tailRuns = readRuns(item, box.tail).runs; }
      const k = item.pins.findIndex((pin, i) => box.els[i].textContent !== pin.t);
      if (k >= 0) { item.pins[k].t = box.els[k].textContent; if (!holds(item, k)) cut = k; else { layPins(node, item); if (unsettled && unsettled.pin !== item.pins[k]) settleLine(); unsettled = item.pins?.[k] ? { item, node, pin: item.pins[k] } : null; } }
    }
    if (cut >= 0) rewrap(item, node, cut, kids);
    item.text = item.pins ? wholeText(item) : node.innerText.replace(/\n$/, '');
  }
  // Whether pinned line k still holds after a change, refitting its gaps when it does. While the caret is in the
  // line only a line that has grown too long gives way; once the caret leaves it (`settleLine`), a line that is now
  // so short that the next word fits behind it, or whose justified gaps would be too wide, gives way too.
  // (A word typed over letter by letter is shorter for a moment: the paragraph must not re-wrap on its first letter.)
  function holds(item, k, settle = false) {
    const pin = item.pins[k], t = pin.t;
    if (!t.trim()) return false;
    const M = measurer(item), n = (t.match(/ /g) || []).length, nat = M.width(t, pin.runs), sp = M.space, size = item.size, full = item.justify && !pin.last;
    let ok = nat - (pin.narrow || PIN_NARROW) * n * sp <= pin.room;
    if (ok && settle) {
      const next = (item.pins[k + 1] ? item.pins[k + 1].t : item.tail || '').trimStart().split(/[ \n]/)[0];
      const gap = full ? sp : sp + (pin.ws || 0) * size, line = full ? nat : nat + n * (pin.ws || 0) * size;
      if (next && !/-$/.test(t) && line + gap + M.width(next) <= pin.room) ok = false;
      if (full && n && (pin.w - nat) / n / sp > (pin.loose || PIN_WIDE)) ok = false;
    }
    if (ok && n) {
      if (full) pin.ws = (pin.w - nat) / n / size;
      else if (nat + n * pin.ws * size > pin.room) pin.ws = (pin.room - nat) / n / size;
    }
    if (ok) pin.width = n ? nat + n * pin.ws * size : nat;
    if (ok && pin.flush) pin.dx = pin.w - pin.width;
    M.done();
    return ok;
  }
  // The line last typed in is looked at again once the caret has left it.
  let unsettled = null;
  function settleLine() {
    const u = unsettled;
    unsettled = null;
    if (!u || !u.node.isConnected || !u.item.pins || find(u.item.id) !== u.item) return;
    const { item, node } = u, box = boxes.get(node), k = item.pins.findIndex((pin) => pin === u.pin);
    if (!box || k < 0 || holds(item, k, true)) { layPins(node, item); return; }
    rewrap(item, node, k, [...node.childNodes].filter((c) => !(c.nodeType === 3 && !c.nodeValue)));
    item.text = item.pins ? wholeText(item) : node.innerText.replace(/\n$/, '');
    if (item.band) reflow(item.page);
  }
  const onSelection = () => {
    if (!work.isConnected) { document.removeEventListener('selectionchange', onSelection); return; }
    if (!unsettled) return;
    const sel = getSelection(), el0 = boxes.get(unsettled.node)?.els[unsettled.item.pins?.indexOf(unsettled.pin)];
    if (!el0 || !sel.rangeCount || !el0.contains(sel.focusNode)) settleLine();
  };
  document.addEventListener('selectionchange', onSelection);
  // Pinned lines from `cut` on, and the tail, become one wrapping tail; the caret stays where it was.
  function rewrap(item, node, cut, kids) {
    const box = boxes.get(node), sel = getSelection(), focus = sel.rangeCount ? [sel.focusNode, sel.focusOffset] : [null, 0];
    // The text of everything from the cut on, in pieces: our blocks join like lines, blocks the browser made (Enter) as new lines.
    const pieces = [];
    let caret = null;
    const start = kids.findIndex((c) => c === box.els[cut]);
    const from = start >= 0 ? start : cut;
    for (const [i, kid] of kids.entries()) {
      if (i < from) { if (focus[0] && (kid === focus[0] || kid.contains(focus[0]))) caret = { pin: i }; continue; }
      if (kid.nodeType === 1 || !pieces.length) pieces.push({ text: '', marks: [], join: !pieces.length ? '' : box.els.includes(kid) || kid === box.tail ? 'line' : 'nl' });
      const piece = pieces[pieces.length - 1];
      if (focus[0] === node && focus[1] === i) caret = { piece: pieces.length - 1, at: piece.text.length };
      // Each letter keeps the style of the run it is in.
      const walk = (n) => {
        if (n.nodeType === 3) { if (n === focus[0]) caret = { piece: pieces.length - 1, at: piece.text.length + focus[1] }; piece.text += n.nodeValue; const st = styleAt(item, n); for (let j = 0; j < n.nodeValue.length; j++) piece.marks.push(st); return; }
        if (n.nodeName === 'BR') { piece.text += '\n'; piece.marks.push(piece.marks[piece.marks.length - 1] ?? 0); return; }
        n.childNodes.forEach((c, j) => { if (n === focus[0] && focus[1] === j) caret = { piece: pieces.length - 1, at: piece.text.length }; walk(c); });
        if (n === focus[0] && focus[1] >= n.childNodes.length) caret = { piece: pieces.length - 1, at: piece.text.length };
      };
      walk(kid);
    }
    let tail = '', at = null;
    const marks = [];
    pieces.forEach((q, i) => {
      if (i && q.join === 'line' && /[a-z]-$/.test(tail) && /^[a-z]/.test(q.text)) { tail = tail.slice(0, -1); marks.pop(); }
      else if (i) { tail += q.join === 'line' ? ' ' : '\n'; marks.push(marks[marks.length - 1] ?? 0); }
      if (caret?.piece === i) at = Math.min(tail.length + caret.at, tail.length + q.text.length);
      tail += q.text; marks.push(...q.marks);
    });
    const caretPin = caret && caret.pin !== undefined ? caret.pin : -1, offset = caretPin >= 0 ? caretOffset(kids[caretPin], sel) : 0;
    const was = item.pins, styled = !!item.styles;
    if (cut === 0) { delete item.pins; delete item.tail; delete item.tailDx; item.text = tail; }
    else { item.pins = was.slice(0, cut).map((pin, k) => ({ ...pin, t: box.els[k].textContent, ...(styled ? { runs: readRuns(item, box.els[k]).runs } : {}) })); item.tail = tail; item.tailDx = was[cut]?.dx ?? item.tailDx ?? 0; }
    // The re-wrapped text keeps its runs.
    if (styled) item.tailRuns = packRuns(marks);
    fillText(node, item);
    if (document.activeElement !== node) return;
    if (!item.pins) { if (at !== null) caretIn(node, at); return; }
    if (caretPin >= 0 && caretPin < cut) caretAt(node, item, caretPin, offset);
    else caretAt(node, item, item.pins.length, at ?? 0);
  }
  // The box's text as `item.text` has it, and where each of its letters is in the box (for links).
  function textMap(node, item) {
    const box = item?.pins?.length ? boxes.get(node) : null, segs = [];
    let all = '';
    (box ? [...box.els, ...(box.tail ? [box.tail] : [])] : [node]).forEach((b, k) => {
      const texts = [], walker = document.createTreeWalker(b, NodeFilter.SHOW_TEXT);
      for (let t = walker.nextNode(); t; t = walker.nextNode()) texts.push(t);
      const value = texts.map((t) => t.nodeValue).join('');
      if (k) { if (/[a-z]-$/.test(all) && /^[a-z]/.test(value)) all = all.slice(0, -1); else all += ' '; }
      for (const t of texts) { segs.push({ node: t, at: all.length }); all += t.nodeValue; }
    });
    const spot = (i) => { const t = segs.findLast((x) => x.at <= i) || segs[0]; return [t.node, Math.max(0, Math.min(t.node.nodeValue.length, i - t.at))]; };
    return { all, spot, empty: !segs.length };
  }

  // ---------- Links on a changed paragraph ----------
  // Each link on the paragraph remembers its Rect in the file and the words
  // under it (which occurrence of them in the paragraph). When the lines are
  // read again its box is the box of those words in the edit box, in the
  // item's own frame, so it follows the paragraph when edits above move it.
  async function linksOn(p, block, text, starts, family) {
    if (block.scan) return [];
    let notes, viewport;
    try { const page = await S.readers[p.src].getPage(p.index + 1); viewport = page.getViewport({ scale: 1 }); notes = (await page.getAnnotations()).filter((a) => a.subtype === 'Link' && Array.isArray(a.rect) && a.rect.length === 4); } catch { return []; }
    const first = block.lines[0], last = block.lines[block.lines.length - 1];
    const area = { x0: block.x - 1.5, x1: block.x + block.width + 1.5, y0: first.y - first.size * 0.98, y1: last.y + first.size * 0.32 };
    const out = [];
    for (const a of notes) {
      const v = viewport.convertToViewportRectangle(a.rect), x0 = Math.min(v[0], v[2]), x1 = Math.max(v[0], v[2]), y0 = Math.min(v[1], v[3]), y1 = Math.max(v[1], v[3]);
      if ((x0 + x1) / 2 < area.x0 || (x0 + x1) / 2 > area.x1 || (y0 + y1) / 2 < area.y0 || (y0 + y1) / 2 > area.y1) continue;
      // The words whose middle is under the link, line by line.
      const parts = [];
      block.lines.forEach((l, k) => {
        const mid = l.y - l.size * 0.3;
        if (mid < y0 - 0.5 || mid > y1 + 0.5 || !l.xs) return;
        const t = l.text.trim(), xs = lettersAt(l, family);
        let from = -1, to = -1;
        for (const m of t.matchAll(/\S+/g)) {
          const a0 = xs[m.index], a1 = xs[m.index + m[0].length - 1];
          if (!a0 || !a1) continue;
          const c = (a0[0] + a1[1]) / 2;
          if (c >= x0 - 0.5 && c <= x1 + 0.5) { if (from < 0) from = m.index; to = m.index + m[0].length; }
        }
        if (from >= 0) parts.push({ at: starts[k] + from, words: t.slice(from, to) });
      });
      if (!parts.length) continue;
      const words = parts.map((q) => q.words).join(' '), joined = parts.map((q) => q.words).reduce((all, w) => /[a-z]-$/.test(all) && /^[a-z]/.test(w) ? all.slice(0, -1) + w : all + ' ' + w);
      const found = [words, joined].map((w) => { const at = []; for (let i = text.indexOf(w); i >= 0; i = text.indexOf(w, i + 1)) at.push(i); return { w, at }; }).find((f) => f.at.length);
      if (!found) continue;
      const nth = found.at.reduce((best, i, k) => Math.abs(i - parts[0].at) < Math.abs(found.at[best] - parts[0].at) ? k : best, 0);
      out.push({ from: [Math.min(a.rect[0], a.rect[2]), Math.min(a.rect[1], a.rect[3]), Math.max(a.rect[0], a.rect[2]), Math.max(a.rect[1], a.rect[3])], words: found.w, nth });
    }
    return out;
  }
  // Where each letter of a line sits: [left, right], each piece of the line
  // shared out by the letters' widths in `family` (null for a space put between pieces).
  function lettersAt(line, family) {
    const t = line.text.trim(), out = new Array(t.length).fill(null);
    const context = (lettersAt.canvas ||= document.createElement('canvas')).getContext('2d');
    context.font = (line.b ? 'bold ' : '') + (line.i ? 'italic ' : '') + '100px ' + family;
    for (const piece of line.xs) {
      const from = Math.max(0, piece.from), to = Math.min(t.length, piece.to);
      const widths = [];
      for (let i = from; i < to; i++) widths.push(Math.max(0.01, context.measureText(t[i]).width));
      const total = widths.reduce((a, b) => a + b, 0) || 1;
      let x = piece.x;
      for (let i = from; i < to; i++) { const w = widths[i - from] / total * piece.width; out[i] = [x, x + w]; x += w; }
    }
    return out;
  }
  // Each link's box now, from the edit box's layout: `at` in the item's own
  // frame (base frame, from its top-left corner), or null when the words are gone.
  function measureLinks(item, node) {
    const p = pageOf(item.page);
    if (!p || !node.isConnected) return;
    const { all, spot, empty } = textMap(node, item);
    const box = node.getBoundingClientRect(), z = S.zoom, turn = (p.turn || 0) % 360;
    // A point on screen in the item's own frame, whichever way its page is turned.
    const local = (X, Y) => turn === 90 ? [(Y - box.top) / z, (box.right - X) / z] : turn === 180 ? [(box.right - X) / z, (box.bottom - Y) / z] : turn === 270 ? [(box.bottom - Y) / z, (X - box.left) / z] : [(X - box.left) / z, (Y - box.top) / z];
    for (const l of item.links) {
      const at = []; for (let i = all.indexOf(l.words); i >= 0 && !empty; i = all.indexOf(l.words, i + 1)) at.push(i);
      if (!at.length) { l.at = null; continue; }
      const start = at[Math.min(l.nth, at.length - 1)], range = document.createRange();
      range.setStart(...spot(start)); range.setEnd(...spot(start + l.words.length));
      const rects = [...range.getClientRects()].filter((r) => r.width > 0 && r.height > 0);
      if (!rects.length) { l.at = null; continue; }
      // Words that wrap keep the first line's part.
      const pts = rects.map((r) => [local(r.left, r.top), local(r.right, r.bottom)].flat()).map(([a, b, c, d]) => [Math.min(a, c), Math.min(b, d), Math.max(a, c), Math.max(b, d)]);
      const line = pts.filter((q) => Math.abs(q[1] - pts[0][1]) < (pts[0][3] - pts[0][1]) * 0.5);
      const x0 = Math.min(...line.map((q) => q[0])), y0 = Math.min(...line.map((q) => q[1])), x1 = Math.max(...line.map((q) => q[2])), y1 = Math.max(...line.map((q) => q[3]));
      l.at = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
    }
  }
  // The height of a text box in the base frame, whichever way its page is turned.
  const heightOf = (node, key) => { const r = node.getBoundingClientRect(), p = pageOf(key); return (p && p.turn % 180 ? r.width : r.height) / S.zoom; };
  // The lines a wrapped text box shows, read from the browser's own layout so the saved file breaks in the same places.
  // With styled runs, `runs[k]` ([[letters, style], …]) says which style each letter of line k is in.
  function shownLines(node, p, item = null, styled = item?.styles ? item : null) {
    // Pinned lines one each, with their offset and width (and their words' places while a line is as it was), then the tail's lines.
    const box = item?.pins?.length ? boxes.get(node) : null;
    if (box) {
      const lines = [], ends = [], pinned = [], kept = keptPins(item), runs = [];
      item.pins.forEach((pin, k) => {
        const t = (box.els[k]?.textContent ?? pin.t).replace(/\s+$/, ''), same = t === pin.t0;
        lines.push(t); ends.push(false);
        if (styled) runs.push(cutRuns(box.els[k] ? readRuns(item, box.els[k]).runs : pin.runs || [[t.length, 0]], t.length));
        pinned.push({ dx: pin.dx, w: same ? pin.w : pin.width ?? pin.w, ...(same && pin.at ? { at: pin.at } : {}), ...(same && kept[k] ? { keep: true } : {}), ...(pin.flush ? { end: pin.w } : {}) });
      });
      if (box.tail) { const rest = shownLines(box.tail, p, null, styled); lines.push(...rest.lines); ends.push(...rest.ends); if (styled) runs.push(...rest.runs); }
      else ends[ends.length - 1] = true;
      return { lines, ends, pinned, tailDx: item.tailDx || 0, ...(styled ? { runs } : {}) };
    }
    const out = [], ends = [], marks = [];
    const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    const t = (p?.turn || 0) % 360;
    // Where a letter is along the text's own downward direction, and how tall it is there.
    const down = (r) => t === 90 ? -r.right : t === 180 ? -r.bottom : t === 270 ? r.left : r.top;
    const tall = (r) => t % 180 ? r.width : r.height, wide = (r) => t % 180 ? r.height : r.width;
    let lineTop = null, current = '', mine = [];
    for (let text = walker.nextNode(); text; text = walker.nextNode()) {
      const value = text.nodeValue, st = styled ? styleAt(styled, text) : 0;
      // A raised or lowered run is drawn off its line: where it would sit on it.
      const rise = st && Number.isFinite(styled.styles[st].rise) ? styled.styles[st].rise * styled.size * S.zoom : 0;
      for (let i = 0; i < value.length; i++) {
        if (value[i] === '\n') { out.push(current); marks.push(mine); ends.push(true); current = ''; mine = []; lineTop = null; continue; }
        range.setStart(text, i); range.setEnd(text, i + 1);
        const rect = range.getClientRects()[0];
        if (rect && wide(rect) > 0) {
          if (lineTop !== null && down(rect) + rise > lineTop + tall(rect) * 0.5) { out.push(current); marks.push(mine); ends.push(false); current = ''; mine = []; }
          lineTop = down(rect) + rise;
        }
        current += value[i]; mine.push(st);
      }
    }
    out.push(current); marks.push(mine); ends.push(true);
    const lines = out.map((l) => l.replace(/\s+$/, ''));
    return { lines, ends, ...(styled ? { runs: lines.map((l, k) => packRuns(marks[k].slice(0, l.length))) } : {}) };
  }

  // ---------- Making room ----------
  // A changed paragraph that is now taller or shorter moves what is under it in its column.
  const deltaOf = (t) => { const d = (t.hNow ?? t.h0) - t.h0; return Math.abs(d) < 0.5 ? 0 : d; };
  const editsOn = (key) => S.items.filter((i) => i.page === key && i.type === 'text' && i.band && deltaOf(i));
  function offAt(key, band, y, group) {
    let sum = 0;
    for (const e of editsOn(key)) if (e.group !== group && e.cut <= y + 0.5 && e.band[0] < band[1] - 1 && e.band[1] > band[0] + 1) sum += deltaOf(e);
    return sum;
  }
  // A paragraph that got shorter needs less covered, or the cover would hide what moved up.
  const shrinkOf = (item) => { if (item.type !== 'whiteout' || !item.group) return 0; const t = S.items.find((i) => i.type === 'text' && i.group === item.group); return t && t.band ? Math.min(0, deltaOf(t)) : 0; };
  const dyOf = (item) => item.band ? offAt(item.page, item.band, item.top0, item.group) : 0;
  // Where a page's body ends, in its base frame. What sits in the last 15% of
  // the page after a gap (footnotes, a footer, a page number) is the foot: it stays
  // where it is, and the body may grow down to just above it. With no foot the
  // body ends at the page's own bottom margin (18 to 54 points). `top` is where
  // the first lines start, for text that continues on a new page.
  function bodyOf(p) {
    const blocks = [...(S.lines.get(p.key) || [])].sort((a, b) => a.top - b.top), [, ph] = baseSize(p);
    let k = blocks.length;
    for (let i = 1, reach = blocks.length ? blocks[0].cut : 0; i < blocks.length; i++) {
      const b = blocks[i];
      if ((b.top > ph * 0.85 && b.top - reach > Math.max(10, b.lines[0].size * 1.2)) || b.top > ph * 0.93) { k = i; break; }
      reach = Math.max(reach, b.cut);
    }
    const body = blocks.slice(0, k), foot = blocks.slice(k);
    const end = body.length ? Math.max(...body.map((b) => b.cut)) : ph * 0.9;
    // The foot starts a little above its first line, so a rule over the footnotes stays with them.
    const first = foot.length ? foot.reduce((m, b) => (b.top < m.top ? b : m)) : null;
    const footTop = first ? first.top - Math.max(2, Math.min(first.lines[0].size * 1.6, (first.top - end) / 2)) : ph;
    const limit = foot.length ? footTop - 2 : ph - Math.max(18, Math.min(54, ph - end));
    return { footTop: Math.max(footTop, end), limit: Math.max(limit, Math.min(end, ph)), top: body.length ? Math.max(18, Math.min(...body.map((b) => b.top))) : 36 };
  }
  // The lines inside a moving part: the page's own lines not replaced, and changed paragraphs, each as top and bottom.
  function linesIn(p, c) {
    const out = [], blocks = S.lines.get(p.key) || [];
    blocks.forEach((b, n) => {
      if (S.items.some((i) => i.from === p.key + ':' + n)) return;
      for (const l of b.lines) if (l.x < c.x + c.w && l.x + l.width > c.x && l.y > c.y && l.y <= c.y + c.h) out.push({ top: l.y - l.size * 0.95, bottom: l.y + l.size * 0.3 });
    });
    for (const t of S.items) if (t.page === p.key && t.type === 'text' && t.band && t.x < c.x + c.w && t.x + (t.w || 0) > c.x && t.top0 > c.y && t.top0 <= c.y + c.h) out.push({ top: t.y, bottom: t.y + (t.hNow ?? t.h0) });
    return out.sort((a, b) => a.top - b.top);
  }
  // The page that takes the lines pushed off this one, if it was made for that and still fits it.
  const flowOf = (p) => { const d = p.flowTo && pageOf(p.flowTo); if (!d || !d.blank) return null; const [a, b] = baseSize(p), [c, e] = baseSize(d); return (d.turn || 0) === (p.turn || 0) && Math.abs(a - c) < 1 && Math.abs(b - e) < 1 ? d : null; };
  // The parts of the page that move, as boxes in the page's own untouched base frame.
  function shiftsFor(p) {
    if (p.blank) return [];
    const edits = editsOn(p.key);
    if (!edits.length) return [];
    const [pw] = baseSize(p), body = bodyOf(p), uniq = (list) => [...new Set(list.map((v) => Math.round(v * 10) / 10))].sort((a, b) => a - b);
    const xs = uniq(edits.flatMap((e) => [Math.max(0, e.band[0]), Math.min(pw, e.band[1])])), ys = uniq(edits.map((e) => e.cut));
    let out = [];
    for (let i = 0; i + 1 < xs.length; i++) for (let j = 0; j < ys.length; j++) {
      // A footer stays where it is.
      const top = ys[j], bottom = Math.min(ys[j + 1] ?? body.footTop, body.footTop);
      const over = edits.filter((e) => e.cut <= top + 0.5 && e.band[0] <= xs[i] + 0.5 && e.band[1] >= xs[i + 1] - 0.5);
      const dy = over.reduce((n, e) => n + deltaOf(e), 0);
      if (!dy || bottom - top < 0.5) continue;
      const cover = S.items.find((it) => it.type === 'whiteout' && it.group === over[over.length - 1].group);
      out.push({ x: xs[i], y: top, w: xs[i + 1] - xs[i], h: bottom - top, dy, fill: cover?.fill || '#ffffff' });
    }
    // Lines pushed past the body's end go, whole, to the top of the page made for them.
    const dest = flowOf(p);
    if (dest) out = out.flatMap((c) => {
      if (c.dy <= 0) return [c];
      const lines = linesIn(p, c), k = lines.findIndex((l) => l.bottom + c.dy > body.limit);
      if (k < 0) return [c];
      const cutAt = Math.max(c.y, k ? (lines[k - 1].bottom + lines[k].top) / 2 : lines[k].top - 1);
      const stay = { ...c, h: cutAt - c.y }, go = { ...c, y: cutAt, h: c.y + c.h - cutAt, dy: body.top - cutAt, to: dest.key };
      return stay.h > 0.5 ? [stay, go] : [go];
    });
    // What would land on the foot is taken away, not drawn over it: a page's own white background would hide the footnotes.
    out = out.flatMap((c) => {
      if (c.to || c.dy <= 0 || c.y + c.h + c.dy <= body.footTop + 0.5) return [c];
      const keep = body.footTop - c.dy - c.y;
      return keep > 0.5 ? [{ ...c, h: keep }, { ...c, y: c.y + keep, h: c.h - keep, drop: true }] : [{ ...c, drop: true }];
    });
    // A paragraph that got shorter leaves the place of its last lines: the words there go, and it is
    // painted over before what is below moves up into it (its cover only reaches as far as the new text).
    for (const e of edits) {
      const d = deltaOf(e), cover = d < 0 && S.items.find((it) => it.type === 'whiteout' && it.group === e.group);
      if (!cover) continue;
      const keep = Math.max(1, cover.h + d);
      if (cover.h - keep > 0.5) out.push({ x: cover.x, y: cover.y + keep, w: cover.w, h: cover.h - keep, dy: 0, fill: cover.fill || '#ffffff', drop: true });
    }
    return out;
  }
  // Lines that would end past the body's end, on this page or on the page they go on to.
  function overflowOf(p) {
    const body = bodyOf(p), [, ph] = baseSize(p);
    let lost = 0;
    for (const c of shiftsFor(p)) {
      if (c.dy <= 0) continue;
      const limit = c.to ? ph - 18 : body.limit;
      for (const l of linesIn(p, c)) if (l.bottom + c.dy > limit + 0.5) lost++;
    }
    return lost;
  }
  function drawShifts(p) {
    const layer = layerOf(p.key);
    if (!layer) return;
    pagesBox.querySelectorAll('.pe-shifts[data-from="' + p.key + '"]').forEach((n) => n.remove());
    const cells = shiftsFor(p);
    if (!cells.length) return;
    const box = el('div', { class: 'pe-shifts', 'aria-hidden': 'true', 'data-from': p.key }), canvas = layer.parentElement.querySelector(':scope > canvas');
    const [pw] = sizeOf(p), k = canvas && canvas.dataset.done ? canvas.width / pw : 0;
    const shown = (q, r) => turnItem({ type: 'box', ...r }, q.turn, ...baseSize(q));
    const away = new Map();
    for (const c of cells) {
      const r = shown(p, c), cover = el('div', {});
      cover.style.left = px(r.x); cover.style.top = px(r.y); cover.style.width = px(r.w); cover.style.height = px(r.h); cover.style.backgroundColor = c.fill;
      box.append(cover);
    }
    if (k) for (const c of cells) {
      if (c.drop) continue;
      const from = shown(p, c), dest = c.to ? pageOf(c.to) : p, to = shown(dest, { x: c.x, y: c.y + c.dy, w: c.w, h: c.h });
      const copy = el('canvas', {}); copy.width = Math.max(1, Math.round(from.w * k)); copy.height = Math.max(1, Math.round(from.h * k));
      copy.getContext('2d').drawImage(canvas, Math.round(from.x * k), Math.round(from.y * k), copy.width, copy.height, 0, 0, copy.width, copy.height);
      copy.style.left = px(to.x); copy.style.top = px(to.y); copy.style.width = px(to.w); copy.style.height = px(to.h);
      if (dest === p) box.append(copy);
      else { if (!away.has(dest.key)) away.set(dest.key, el('div', { class: 'pe-shifts', 'aria-hidden': 'true', 'data-from': p.key })); away.get(dest.key).append(copy); }
    }
    layer.prepend(box);
    for (const [key, part] of away) layerOf(key)?.prepend(part);
  }
  function reflow(key) {
    const p = pageOf(key);
    if (!p) return;
    const tied = S.items.filter((i) => i.page === key && i.band);
    for (const item of tied) if (item.type === 'text') { const n = nodeOf(item.id); if (n) item.hNow = heightOf(n, key); }
    for (const item of tied) { const n = nodeOf(item.id); if (n) place(n, item); }
    drawShifts(p);
    // What was added on top of the page moves with the part under it.
    for (const item of S.items) {
      if (item.band || (item.page !== key && item.page !== p.flowTo)) continue;
      const node = nodeOf(item.id), want = layerOf(carryOf(item).page || item.page);
      if (node && node.parentElement === want) place(node, item); else mount(item);
    }
    showLines();
    syncFlow();
  }

  // ---------- Text that no longer fits ----------
  const flowText = el('span', {});
  const flowBar = el('div', { class: 'pe-flow', hidden: true, role: 'status' }, flowText,
    button('Continue on a new page', () => { const p = pageOf(flowBar.dataset.key); if (p) continueOnNewPage(p); }, { tip: 'Move the lines that don’t fit to a new page after this one' }),
    button('Shrink to fit', () => { const p = pageOf(flowBar.dataset.key); if (p) shrinkToFit(p); }, { tip: 'Make the changed text smaller until it fits, down to 70%' }));
  function syncFlow() {
    const p = S.pages.find((q) => !q.blank && editsOn(q.key).length && overflowOf(q));
    flowBar.hidden = !p;
    if (!p) return;
    flowBar.dataset.key = p.key;
    const n = S.pages.indexOf(p) + 1;
    flowText.textContent = flowOf(p) ? 'Page ' + n + ': the text still doesn’t fit, even on the new page.' : 'Page ' + n + ': some lines no longer fit on the page.';
  }
  function continueOnNewPage(p) {
    if (flowOf(p)) return;
    remember();
    const [bw, bh] = baseSize(p), key = 'p' + nextId++;
    S.pages.splice(S.pages.indexOf(p) + 1, 0, { key, blank: { width: bw, height: bh }, turn: p.turn || 0, flowFrom: p.key });
    p.flowTo = key;
    drawAll();
    say('The lines that didn’t fit are now at the top of a new page after page ' + (S.pages.indexOf(p) + 1) + '.');
  }
  function shrinkToFit(p) {
    remember();
    const grown = editsOn(p.key).filter((e) => deltaOf(e) > 0);
    for (const e of grown) { e.size0 ??= e.size; dropPins(e); }
    for (let guard = 0; guard < 400 && overflowOf(p); guard++) {
      const can = grown.filter((e) => e.size > e.size0 * 0.7 + 0.01);
      if (!can.length) break;
      for (const e of can) { e.size = Math.max(e.size0 * 0.7, Math.round((e.size - 0.25) * 100) / 100); const n = nodeOf(e.id); if (n) { place(n, e); e.hNow = heightOf(n, e.page); } }
    }
    reflow(p.key);
    syncProps();
    if (overflowOf(p)) say('Even at 70% of its size it doesn’t fit. Shorten it, or continue on a new page.', true);
    else say('Made smaller so it fits: ' + grown.map((e) => Math.round(e.size * 10) / 10 + ' pt').join(', ') + '.');
  }

  // ---------- Things added on top move with the page under them ----------
  // Each added thing remembers where it was put in the page's untouched layout;
  // what it is shown and saved with is the move of the part of the page its
  // middle is in. `pin` ties it to a changed paragraph instead, or ('still') to nothing.
  const dragging = new Map();
  const middleOf = (item) => [item.x + (item.w || 0) / 2, item.y + (item.h || (item.type === 'text' ? (item.size || 12) * 0.6 : 0)) / 2];
  const insideBox = (x, y, b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;
  function carryOf(item) {
    const none = { dx: 0, dy: 0, page: null };
    if (item.band) return none;
    if (dragging.has(item.id)) return dragging.get(item.id);
    const p = pageOf(item.page);
    if (!p || p.blank || item.pin === 'still') return none;
    let dyBase = 0, to = null;
    if (item.pin) { const t = S.items.find((i) => i.type === 'text' && i.group === item.pin); if (!t) return none; dyBase = dyOf(t); }
    else {
      const [bx, by] = toBase(p, ...middleOf(item));
      const c = shiftsFor(p).find((cell) => !cell.drop && insideBox(bx, by, cell));
      if (!c) return none;
      dyBase = c.dy; to = c.to || null;
    }
    const [dx, dy] = vecShown(p, 0, dyBase);
    return { dx, dy, page: to };
  }
  // The thing is seen with its top-left at (vx, vy) on page `onKey`: work out what it sits on.
  function settle(item, vx, vy, onKey = item.page) {
    delete item.pin;
    const p = pageOf(item.page);
    item.x = vx; item.y = vy;
    if (!p || p.blank) return;
    const cells = shiftsFor(p), [bx, by] = toBase(p, ...middleOf(item));
    const landed = cells.find((c) => !c.drop && (onKey === item.page ? !c.to : c.to === onKey) && insideBox(bx, by, { ...c, y: c.y + c.dy }));
    if (landed) { const [dx, dy] = vecShown(p, 0, landed.dy); item.x = vx - dx; item.y = vy - dy; return; }
    if (onKey !== item.page) { item.page = onKey; return; }
    const text = S.items.find((t) => t.page === p.key && t.type === 'text' && t.band && insideBox(bx, by, { x: t.x, y: t.y + dyOf(t), w: t.w || 0, h: t.hNow ?? t.h0 }));
    if (text) { const [dx, dy] = vecShown(p, 0, dyOf(text)); item.pin = text.group; item.x = vx - dx; item.y = vy - dy; return; }
    // A place the page's own content left: nothing moved there, so nothing moves it.
    if (cells.some((c) => insideBox(bx, by, c))) item.pin = 'still';
  }

  // ---------- Pointer work ----------
  const pointOn = (layer, event) => { const r = layer.getBoundingClientRect(); return [(event.clientX - r.left) / S.zoom, (event.clientY - r.top) / S.zoom]; };
  let drag = null;
  let lastDown = { id: null, at: 0 };
  pagesBox.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    const layer = event.target.closest('.pe-layer');
    if (!layer) return;
    const key = layer.parentElement.dataset.key, [x, y] = pointOn(layer, event);
    const node = event.target.closest('.pe-item'), item = node ? find(node.dataset.id) : null;
    if (item && (S.tool === 'select' || S.tool === 'edit' || S.tool === 'text' || S.tool === 'list')) {
      if (event.target.isContentEditable) return;
      // A second click goes into a table cell or reopens a formula. (Click events follow the captured pointer, so this is decided here.)
      const twice = lastDown.id === item.id && event.timeStamp - lastDown.at < 450;
      lastDown = { id: item.id, at: event.timeStamp };
      if (twice) {
        const cell = event.target.closest('.pe-cell');
        if (cell) { event.preventDefault(); select(item.id); startTyping(cell); return; }
        if (item.tex !== undefined) { select(item.id); openFormula(item); return; }
      }
      select(item.id);
      const handle = event.target.classList.contains('pe-handle');
      const mates = item.group ? S.items.filter((i) => i.group === item.group) : [item];
      const before = snapshot();
      // While it is dragged, an added thing keeps the move it had when the drag began; where it lands is worked out at the end.
      for (const m of mates) if (!m.band) dragging.set(m.id, carryOf(m));
      drag = { kind: handle ? 'resize' : 'move', item, page: pageOf(item.page), mates: mates.map((m) => ({ m, x: m.x, y: m.y })), x, y, layer, key, start: { x: item.x, y: item.y, w: item.w, h: item.h }, moved: false, before };
      layer.setPointerCapture(event.pointerId);
      event.preventDefault();
      return;
    }
    if (S.tool === 'select' || S.tool === 'edit') { select(null); return; }
    event.preventDefault();
    if (S.tool === 'table') { remember(); addItem({ page: key, type: 'table', x: Math.max(6, Math.min(x, sizeOf(S.pages.find((p) => p.key === key))[0] - 246)), y, w: 240, h: 66, rows: 3, cols: 3, cells: [['', '', ''], ['', '', ''], ['', '', '']], size: 10, stroke: '#000000', color: '#000000' }); setTool('select'); say('Double-click a cell to type. Tab moves to the next cell. Rows and columns are in the bar above.'); return; }
    if (S.tool === 'list') { remember(); const made = addItem({ page: key, type: 'text', text: '\u2022 ', x, y: y - 8, size: props.size, font: props.font, bold: props.bold, italic: props.italic, color: props.color }, { edit: true }); void made; return; }
    if (S.tool === 'text') { remember(); addItem({ page: key, type: 'text', text: '', x, y: y - 8, size: props.size, font: props.font, bold: props.bold, italic: props.italic, color: props.color }, { edit: true }); return; }
    if (S.tool === 'check' || S.tool === 'cross') { remember(); addItem({ page: key, type: S.tool, x: x - 8, y: y - 8, w: 16, h: 16, stroke: props.stroke }); return; }
    if (S.tool === 'draw') {
      drag = { kind: 'pen', key, layer, points: [[x, y]], preview: document.createElementNS(SVG, 'svg') };
      drag.preview.setAttribute('class', 'pe-pen');
      const line = document.createElementNS(SVG, 'polyline');
      for (const [k, v] of Object.entries({ fill: 'none', stroke: props.stroke, 'stroke-width': props.thick * S.zoom, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })) line.setAttribute(k, v);
      drag.preview.append(line); layer.append(drag.preview);
      layer.setPointerCapture(event.pointerId);
      return;
    }
    if (DRAGGED.includes(S.tool)) {
      remember();
      const made = addItem({ page: key, type: S.tool, x, y, w: 1, h: 1, ...(S.tool === 'highlight' ? { fill: '#ffe14d' } : S.tool === 'whiteout' ? { fill: paperAt(S.pages.find((p) => p.key === key), x, y) } : { stroke: props.stroke, thick: props.thick, ...(props.fill && (S.tool === 'rect' || S.tool === 'ellipse') ? { fill: props.fill } : {}) }) });
      dragging.set(made.id, { dx: 0, dy: 0, page: null });
      drag = { kind: 'make', item: made, x, y, layer, key };
      layer.setPointerCapture(event.pointerId);
    }
  });
  pagesBox.addEventListener('pointermove', (event) => {
    if (!drag) return;
    const [x, y] = pointOn(drag.layer, event);
    let dx = x - drag.x, dy = y - drag.y;
    if (drag.kind === 'move') {
      if (!drag.moved && Math.hypot(dx, dy) < 2) return;
      drag.moved = true;
      // Changed paragraphs and their covers live in the page's base frame, which may be turned.
      for (const { m, x: mx, y: my } of drag.mates) { const [ex, ey] = m.band ? vecBase(drag.page, dx, dy) : [dx, dy]; m.x = mx + ex; m.y = my + ey; const n = nodeOf(m.id); if (n) place(n, m); }
    } else if (drag.kind === 'resize') {
      drag.moved = true;
      const it = drag.item, flat = it.type === 'line' || it.type === 'arrow';
      if (it.band) [dx, dy] = vecBase(drag.page, dx, dy);
      if (flat) { it.w = drag.start.w + dx; it.h = drag.start.h + dy; }
      else if (it.type === 'image' && !event.shiftKey) { const k = Math.max(0.05, (drag.start.w + dx) / drag.start.w); it.w = drag.start.w * k; it.h = drag.start.h * k; }
      else { it.w = Math.max(4, drag.start.w + dx); it.h = Math.max(4, drag.start.h + dy); }
      mount(it);
    } else if (drag.kind === 'make') {
      const it = drag.item, flat = it.type === 'line' || it.type === 'arrow';
      if (flat) { it.w = dx; it.h = dy; } else { it.x = Math.min(drag.x, x); it.y = Math.min(drag.y, y); it.w = Math.abs(dx); it.h = Math.abs(dy); }
      mount(it);
    } else if (drag.kind === 'pen') {
      drag.points.push([x, y]);
      drag.preview.firstChild.setAttribute('points', drag.points.map(([a, b]) => a * S.zoom + ',' + b * S.zoom).join(' '));
    }
  });
  const finish = () => {
    if (!drag) return;
    const d = drag; drag = null;
    if (d.kind === 'pen') {
      d.preview.remove();
      const xs = d.points.map((p) => p[0]), ys = d.points.map((p) => p[1]);
      const x = Math.min(...xs), y = Math.min(...ys), w = Math.max(1, Math.max(...xs) - x), h = Math.max(1, Math.max(...ys) - y);
      // Fewer points, same shape: one every point and a half is plenty.
      const thin = d.points.filter((p, i, all) => i === 0 || i === all.length - 1 || Math.hypot(p[0] - all[i - 1][0], p[1] - all[i - 1][1]) > 0.4);
      remember();
      addItem({ page: d.key, type: 'draw', x, y, w, h, stroke: props.stroke, thick: props.thick, strokes: [thin.map(([a, b]) => [(a - x) / w, (b - y) / h])] });
      return;
    }
    if (d.kind === 'make') {
      const it = d.item, small = Math.abs(it.w) < 3 && Math.abs(it.h) < 3;
      dragging.delete(it.id);
      if (small) { removeItem(it.id, false); S.undo.pop(); syncButtons(); return; }
      settle(it, it.x, it.y, d.key);
      mount(it);
      setTool('select'); select(it.id);
      return;
    }
    if (d.mates) for (const { m } of d.mates) {
      if (m.band) continue;
      const c = dragging.get(m.id);
      dragging.delete(m.id);
      if (d.moved && c) settle(m, m.x + c.dx, m.y + c.dy, c.page || m.page);
    }
    if (d.moved) { S.undo.push(d.before); S.redo = []; S.dirty = true; syncButtons(); if (d.item.band) reflow(d.item.page); else for (const { m } of d.mates) mount(m); }
    else if (d.kind === 'move' && d.item.type === 'text') { const n = nodeOf(d.item.id); if (n) startTyping(n); }
  };
  pagesBox.addEventListener('pointerup', finish);
  pagesBox.addEventListener('pointercancel', finish);
  pagesBox.addEventListener('dblclick', (event) => {
    const node = event.target.closest('.pe-text, .pe-cell');
    if (node) { startTyping(node); return; }
    const it = find(event.target.closest('.pe-image')?.dataset.id);
    if (it?.tex !== undefined) openFormula(it);
  });

  // ---------- What the next thing looks like, and the selected thing ----------
  const props = { font: 'sans', size: 12, bold: false, italic: false, color: '#000000', stroke: '#d92d20', fill: '', thick: 1.5 };
  // The first choice, shown for a changed paragraph that can be written with the file's own font.
  const ownChoice = new Option('From the file', 'own');
  const faceSel = el('select', { 'aria-label': 'Typeface', onchange: () => change('font', faceSel.value) }, ownChoice, ...Object.entries(FACES).map(([id, f]) => new Option(f.like ? f.label + ' (like ' + f.like + ')' : f.label, id)));
  const sizeBox = el('input', { type: 'number', min: '4', max: '200', step: '0.5', value: '12', class: 'text-input pe-num', 'aria-label': 'Text size', onchange: () => change('size', Math.max(4, Math.min(200, Number(sizeBox.value) || 12))) });
  const boldBtn = button('Bold', () => change('bold', !current('bold')), { tip: 'Bold' }), italicBtn = button('Italic', () => change('italic', !current('italic')), { tip: 'Italic' });
  const colorBox = el('input', { type: 'color', value: '#000000', 'aria-label': 'Text colour', oninput: () => change('color', colorBox.value) });
  const strokeBox = el('input', { type: 'color', value: '#d92d20', 'aria-label': 'Line colour', oninput: () => change('stroke', strokeBox.value) });
  const fillSel = el('select', { 'aria-label': 'Fill', onchange: () => change('fill', fillSel.value === 'none' ? '' : fillBox.value) }, new Option('No fill', 'none'), new Option('Filled', 'fill'));
  const fillBox = el('input', { type: 'color', value: '#fff3bf', 'aria-label': 'Fill colour', oninput: () => { fillSel.value = 'fill'; change('fill', fillBox.value); } });
  const thickSel = el('select', { 'aria-label': 'Line thickness', onchange: () => change('thick', Number(thickSel.value)) }, new Option('Thin', '0.75'), new Option('Medium', '1.5'), new Option('Thick', '3'), new Option('Heavy', '6'));
  thickSel.value = '1.5';
  const grow = (rows, cols) => {
    const it = find(S.selected);
    if (!it || it.type !== 'table' || it.rows + rows < 1 || it.cols + cols < 1 || it.rows + rows > 40 || it.cols + cols > 12) return;
    remember();
    it.h *= (it.rows + rows) / it.rows; it.w *= (it.cols + cols) / it.cols; it.rows += rows; it.cols += cols;
    const room = sizeOf(S.pages.find((p) => p.key === it.page))[0] - 6; if (it.x + it.w > room) { it.x = Math.max(6, room - it.w); it.w = Math.min(it.w, room - it.x); }
    it.cells = Array.from({ length: it.rows }, (_, r) => Array.from({ length: it.cols }, (_, c) => it.cells[r]?.[c] || ''));
    mount(it);
  };
  const tableProps = el('span', { class: 'pe-group' }, button('Row +', () => grow(1, 0), { tip: 'Add a row' }), button('Row −', () => grow(-1, 0), { tip: 'Remove the last row' }), button('Column +', () => grow(0, 1), { tip: 'Add a column' }), button('Column −', () => grow(0, -1), { tip: 'Remove the last column' }));
  const textProps = el('span', { class: 'pe-group' }, faceSel, sizeBox, boldBtn, italicBtn, el('label', { class: 'pe-colour' }, 'Colour', colorBox));
  const shapeProps = el('span', { class: 'pe-group' }, el('label', { class: 'pe-colour' }, 'Line', strokeBox), thickSel, fillSel, fillBox);
  const duplicateBtn = button('Duplicate', () => duplicate(), { tip: 'Make a copy (Ctrl D)' }), deleteBtn = button('Delete', () => S.selected && removeItem(S.selected), { tip: 'Remove the selected thing (Delete)' });
  const current = (key) => { const it = find(S.selected); return it && key in it ? it[key] : props[key]; };
  async function change(key, value) {
    const chosen = find(S.selected);
    // "From the file" puts the paragraph back in the file's own font, in its own style and with the stand-in it was measured with.
    if (key === 'font' && value === 'own') {
      if (chosen?.ownFont && S.own.has(chosen.ownFont)) { remember(); dropPins(chosen); Object.assign(chosen, { useOwn: true, font: chosen.font0 || chosen.font, bold: chosen.bold0, italic: chosen.italic0 }); mount(chosen); if (chosen.band) reflow(chosen.page); say(fontLine(chosen)); }
      syncProps();
      return;
    }
    if (key === 'font' && chosen?.ownFont) chosen.useOwn = false;
    props[key] = value;
    if (key === 'font') await loadFace(value);
    const it = find(S.selected);
    const applies = it && (it.type === 'text' ? ['font', 'size', 'bold', 'italic', 'color'].includes(key) : it.type === 'table' ? ['stroke'].includes(key) : ['stroke', 'fill', 'thick'].includes(key) && !['image', 'whiteout', 'highlight'].includes(it.type));
    if (applies) { remember(); if (['font', 'size', 'bold', 'italic'].includes(key)) dropPins(it); if (key === 'fill' && !value) delete it.fill; else it[key] = value; mount(it); if (it.band) reflow(it.page); }
    if (applies && it.ownFont && ['font', 'bold', 'italic'].includes(key)) { delete it.lacking; say(fontLine(it)); sayLacking(it); }
    syncProps();
  }
  function syncProps() {
    const it = find(S.selected);
    const texty = it ? it.type === 'text' : S.tool === 'text' || S.tool === 'edit' || S.tool === 'list';
    const shapey = it ? ['rect', 'ellipse', 'line', 'arrow', 'draw', 'check', 'cross', 'table'].includes(it.type) : ['rect', 'ellipse', 'line', 'arrow', 'draw', 'check', 'cross'].includes(S.tool);
    textProps.hidden = !texty; shapeProps.hidden = !shapey; tableProps.hidden = it?.type !== 'table';
    fillSel.hidden = fillBox.hidden = !(it ? ['rect', 'ellipse'].includes(it.type) : ['rect', 'ellipse'].includes(S.tool));
    const own = it?.ownFont && S.own.get(it.ownFont);
    ownChoice.hidden = ownChoice.disabled = !own;
    if (own) ownChoice.textContent = 'From the file: ' + own.label;
    faceSel.value = ownOf(it) ? 'own' : current('font') || 'sans'; sizeBox.value = String(Math.round((current('size') || 12) * 10) / 10);
    boldBtn.setAttribute('aria-pressed', String(!!current('bold'))); italicBtn.setAttribute('aria-pressed', String(!!current('italic')));
    colorBox.value = current('color') || '#000000'; strokeBox.value = current('stroke') || props.stroke;
    fillSel.value = current('fill') ? 'fill' : 'none'; thickSel.value = String(current('thick') || 1.5);
    duplicateBtn.disabled = deleteBtn.disabled = !it;
  }
  function duplicate() {
    const it = find(S.selected);
    if (!it || it.group) return;
    remember();
    addItem({ ...JSON.parse(JSON.stringify(it)), x: it.x + 12, y: it.y + 12, id: undefined });
  }

  // ---------- Pictures and signatures ----------
  const visibleKey = () => { const mid = window.innerHeight / 2; let best = S.pages[0]?.key, gap = Infinity; pagesBox.querySelectorAll('.pe-sheet').forEach((s) => { const r = s.getBoundingClientRect(), d = Math.abs((r.top + r.bottom) / 2 - mid); if (d < gap) { gap = d; best = s.dataset.key; } }); return best; };
  async function placePicture(blob, { widthShare = 0.35 } = {}) {
    let bytes = new Uint8Array(await blob.arrayBuffer()), mime = blob.type;
    const bitmap = await createImageBitmap(blob).catch(() => null);
    if (!bitmap) { say('That picture couldn’t be read.', true); return; }
    // PDF holds JPEG and PNG. Anything else, and very large pictures, are redrawn as PNG.
    if (!/^image\/(png|jpeg)$/.test(mime) || bitmap.width * bitmap.height > 16_000_000) {
      const k = Math.min(1, Math.sqrt(16_000_000 / (bitmap.width * bitmap.height)));
      const canvas = el('canvas', {}); canvas.width = Math.round(bitmap.width * k); canvas.height = Math.round(bitmap.height * k);
      canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const png = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
      bytes = new Uint8Array(await png.arrayBuffer()); mime = 'image/png'; blob = png;
    }
    const key = visibleKey(), p = S.pages.find((x) => x.key === key);
    if (!p) return;
    const [pw, ph] = sizeOf(p), w = Math.min(pw * widthShare, bitmap.width * 0.75), h = w * bitmap.height / bitmap.width;
    const id = 'b' + nextId++;
    S.blobs.set(id, { bytes, mime, url: URL.createObjectURL(blob) });
    remember();
    addItem({ page: key, type: 'image', blob: id, x: (pw - w) / 2, y: Math.max(8, (ph - h) / 2), w, h });
    setTool('select');
    say('Drag it into place. Pull the corner to resize.');
  }
  const pictureInput = pickFile('image/*', (file) => placePicture(file));
  const pdfInput = pickFile('application/pdf,.pdf', (file) => addPdf(file, { first: !S.pages.length }));
  // The signature pad: drawn once, then placed like a picture with a clear background.
  const pad = el('canvas', { class: 'pe-pad', width: '560', height: '180', 'aria-label': 'Draw your signature here' });
  const padBox = el('div', { class: 'pe-sign', hidden: true }, el('strong', {}, 'Draw your signature'), pad,
    el('div', { class: 'dev-row' }, button('Place signature', () => usePad(), { primary: true }), button('Clear', () => clearPad()), button('Cancel', () => { padBox.hidden = true; setTool('select'); })));
  let inked = false, padDown = false;
  const padPoint = (event) => { const r = pad.getBoundingClientRect(); return [(event.clientX - r.left) * pad.width / r.width, (event.clientY - r.top) * pad.height / r.height]; };
  function clearPad() { pad.getContext('2d').clearRect(0, 0, pad.width, pad.height); inked = false; }
  pad.addEventListener('pointerdown', (event) => { padDown = true; pad.setPointerCapture(event.pointerId); const c = pad.getContext('2d'); c.lineWidth = 2.6; c.lineCap = c.lineJoin = 'round'; c.strokeStyle = '#10224f'; c.beginPath(); c.moveTo(...padPoint(event)); event.preventDefault(); });
  pad.addEventListener('pointermove', (event) => { if (!padDown) return; const c = pad.getContext('2d'); c.lineTo(...padPoint(event)); c.stroke(); inked = true; });
  pad.addEventListener('pointerup', () => { padDown = false; });
  async function usePad() {
    if (!inked) { say('Draw your signature in the box first.', true); return; }
    // Trim to the ink so the picture is only as big as the signature.
    const c = pad.getContext('2d'), data = c.getImageData(0, 0, pad.width, pad.height).data;
    let x0 = pad.width, x1 = 0, y0 = pad.height, y1 = 0;
    for (let y = 0; y < pad.height; y++) for (let x = 0; x < pad.width; x++) if (data[(y * pad.width + x) * 4 + 3] > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    const cut = el('canvas', {}); cut.width = x1 - x0 + 9; cut.height = y1 - y0 + 9;
    cut.getContext('2d').drawImage(pad, x0 - 4, y0 - 4, cut.width, cut.height, 0, 0, cut.width, cut.height);
    const blob = await new Promise((resolve) => cut.toBlob(resolve, 'image/png'));
    padBox.hidden = true;
    await placePicture(blob, { widthShare: 0.28 });
  }

  // ---------- Formulas ----------
  // Typed like on a calculator (a/b, x^2, sqrt(x)) or as LaTeX; the buttons write the pieces for people who know neither.
  const formulaBox = el('input', { type: 'text', class: 'text-input pe-formula-input', placeholder: 'x = (-b +- sqrt(b^2 - 4ac))/(2a)', 'aria-label': 'Formula', spellcheck: 'false', oninput: () => previewSoon() });
  const formulaView = el('div', { class: 'pe-formula-view', 'aria-live': 'polite' });
  const formulaPanel = el('div', { class: 'pe-sign', hidden: true }, el('strong', {}, 'Build a formula'),
    el('div', { class: 'pe-tools' }, FORMULA_PIECES.map(([label, piece]) => { const b = button(label, () => { const a = formulaBox.selectionStart ?? formulaBox.value.length, z = formulaBox.selectionEnd ?? a; formulaBox.setRangeText(piece, a, z, 'end'); formulaBox.focus(); previewSoon(); }, { tip: 'Add ' + label.toLowerCase() }); b.classList.add('small'); return b; })),
    formulaBox, formulaView,
    el('div', { class: 'dev-row' }, button('Place formula', () => placeFormula(), { primary: true }), button('Cancel', () => { formulaPanel.hidden = true; changing = null; })),
    note('Type it the way you would on a calculator: a/b, x^2, sqrt(x), pi, <=. LaTeX works too.'));
  let changing = null, drawn = null, timer = 0, turn = 0;
  const previewSoon = () => { clearTimeout(timer); timer = setTimeout(preview, 180); };
  async function preview() {
    const mine = ++turn, tex = plainToTex(formulaBox.value);
    if (!tex) { drawn = null; formulaView.replaceChildren(); return; }
    const { mathPicture } = await import('./math-draw.js');
    const pic = await mathPicture({ tex, display: true }, libs, { color: props.color.replace('#', ''), px: 128 });
    if (mine !== turn) return;
    drawn = pic ? { pic, tex, typed: formulaBox.value } : null;
    if (!pic) { formulaView.replaceChildren(note('That can’t be drawn yet. Check the brackets.', true)); return; }
    const img = el('img', { alt: 'The formula as it will be placed', src: URL.createObjectURL(new Blob([pic.bytes], { type: 'image/png' })) });
    img.style.height = Math.min(120, pic.h * 22) + 'px';
    formulaView.replaceChildren(img);
  }
  function openFormula(item = null) {
    changing = item;
    formulaPanel.hidden = false; padBox.hidden = true;
    formulaBox.value = item?.typed || '';
    formulaPanel.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); formulaBox.focus();
    preview();
  }
  async function placeFormula() {
    clearTimeout(timer); await preview();
    if (!drawn) { say('Type a formula first.', true); return; }
    const { pic, tex, typed } = drawn, size = changing?.em || Math.max(10, props.size), id = 'b' + nextId++;
    S.blobs.set(id, { bytes: pic.bytes, mime: 'image/png', url: URL.createObjectURL(new Blob([pic.bytes], { type: 'image/png' })) });
    remember();
    formulaPanel.hidden = true;
    if (changing && find(changing.id)) { Object.assign(changing, { blob: id, tex, typed, w: pic.w * size, h: pic.h * size }); mount(changing); select(changing.id); }
    else {
      const key = visibleKey(), p = S.pages.find((x) => x.key === key), [pw, ph] = sizeOf(p), w = pic.w * size, h = pic.h * size;
      addItem({ page: key, type: 'image', blob: id, tex, typed, em: size, x: (pw - w) / 2, y: Math.max(8, (ph - h) / 2), w, h });
    }
    changing = null; setTool('select');
    say('Drag the formula into place. Double-click it to change it.');
  }

  // ---------- Tools ----------
  const toolButtons = new Map();
  function setTool(id) {
    if (id === 'edit' && S.retry) { S.lines.delete(S.retry); S.retry = null; }
    if (id === 'image') { openSheet(''); pictureInput.click(); return; }
    if (id === 'formula') { openFormula(); id = 'select'; }
    if (id === 'sign') { formulaPanel.hidden = true; padBox.hidden = false; clearPad(); pad.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); id = 'select'; }
    S.tool = id;
    if (rail.dataset.open) openSheet('');
    for (const [name, b] of toolButtons) b.setAttribute('aria-pressed', String(name === id));
    for (const b of dock.querySelectorAll('[data-group]')) b.classList.toggle('pe-has-tool', !!GROUPS.find((g) => g[0] === b.dataset.group)?.[2].includes(id));
    pagesBox.dataset.tool = id;
    if (id !== 'select' && id !== 'edit') select(null);
    showLines(); syncProps();
    const hint = TOOLS.find((t) => t[0] === id)?.[2];
    if (hint && S.pages.length) say(id === 'edit' ? 'Click a framed line or paragraph to change it.' : hint + '.');
  }
  const toolButton = ([id, label, tip, mark]) => { const b = withIcon(button(label, () => setTool(id), { tip }), mark); b.className = 'pe-tool'; b.setAttribute('aria-pressed', String(id === 'select')); toolButtons.set(id, b); return b; };
  const byId = new Map(TOOLS.map((t) => [t[0], t]));
  // Phone: which group's sheet is open (the rail shows only that group).
  const openSheet = (name) => {
    rail.dataset.open = name || '';
    for (const b of dock.querySelectorAll('[data-group]')) b.setAttribute('aria-expanded', String(b.dataset.group === name));
    if (name) rail.querySelector('.pe-group-' + name + ' button')?.focus({ preventScroll: true });
  };
  const rail = el('nav', { class: 'pe-rail', 'aria-label': 'Editing tools' },
    el('div', { class: 'pe-tools pe-group-select', role: 'toolbar', 'aria-label': 'Select' }, toolButton(byId.get('select'))),
    GROUPS.map(([key, title, ids]) => el('div', { class: 'pe-tools pe-group-' + key, role: 'toolbar', 'aria-label': title },
      el('h3', { class: 'pe-rail-head' }, title), ids.map((id) => toolButton(byId.get(id))))));
  const dock = el('div', { class: 'pe-dock', role: 'toolbar', 'aria-label': 'Tool groups' },
    withIcon(button('Select', () => { openSheet(''); setTool('select'); }, { tip: 'Move, resize or change what you added' }), 'ed-select'),
    [...GROUPS, ['file', 'More', [], 'ed-more']].map(([key, title, , mark]) => { const b = withIcon(button(title, () => openSheet(rail.dataset.open === key ? '' : key)), mark); b.dataset.group = key; b.setAttribute('aria-expanded', 'false'); b.setAttribute('aria-haspopup', 'true'); return b; }));
  for (const b of dock.querySelectorAll('button')) b.className = 'pe-dock-button';
  const undoBtn = withIcon(button('Undo', undo, { tip: 'Undo (Ctrl Z)' }), 'ed-undo'), redoBtn = withIcon(button('Redo', redo, { tip: 'Redo (Ctrl Shift Z)' }), 'ed-redo');
  const zoomOut = button('−', () => zoom(-0.25), { tip: 'Zoom out' }), zoomIn = button('+', () => zoom(0.25), { tip: 'Zoom in' }), zoomLabel = el('span', { class: 'pe-zoom', 'aria-live': 'polite' }, '125%');
  for (const b of [zoomOut, zoomIn]) { b.className = 'icon-button small'; b.setAttribute('aria-label', b === zoomIn ? 'Zoom in' : 'Zoom out'); }
  function zoom(by) { S.zoom = Math.max(0.4, Math.min(3, Math.round((S.zoom + by) * 20) / 20)); zoomLabel.textContent = Math.round(S.zoom * 100) + '%'; drawAll(); }
  const saveBtn = withIcon(button('Download PDF', save, { primary: true }), 'ed-save');
  function syncButtons() { undoBtn.disabled = !S.undo.length; redoBtn.disabled = !S.redo.length; saveBtn.disabled = !S.pages.length; syncProps(); }

  // Shown once a page turns out to be a scan. Another language reads again the scanned pages nothing was changed on.
  const scanLanguage = ocrLanguagePicker(() => {
    for (const p of S.pages) if (S.scans.has(p.key) && !S.items.some((i) => String(i.from || '').startsWith(p.key + ':'))) S.lines.delete(p.key);
    showLines();
  });
  scanLanguage.hidden = true;

  let warned = '';
  async function save() {
    if (!S.pages.length) return;
    document.activeElement?.blur?.();
    if (S.selected) putBack(S.selected);
    // Nothing falls off a page without the person knowing: the first click says so.
    const full = S.pages.find((p) => !p.blank && editsOn(p.key).length && overflowOf(p));
    if (full && warned !== snapshot()) {
      warned = snapshot(); syncFlow();
      say('Some lines no longer fit on page ' + (S.pages.indexOf(full) + 1) + '. Continue them on a new page or shrink the text, or click Download again to save it cut off.', true);
      return;
    }
    saveBtn.disabled = true; say('Writing the PDF…');
    try {
      const order = new Map(S.pages.map((p, i) => [p.key, i]));
      const items = S.items.filter((i) => order.has(i.page)).flatMap((i) => {
        const p = pageOf(i.page), out = { ...i, page: order.get(i.page) };
        if (i.type === 'image') { const b = S.blobs.get(i.blob); out.bytes = b.bytes; out.mime = b.mime; }
        if (i.type === 'text' && i.wrap) { const n = nodeOf(i.id); if (n) Object.assign(out, shownLines(n, i.band ? p : null, i)); }
        // The file's own font is found on the page the paragraph came from; the engine gets the letters it may write with it.
        const own = ownOf(i), ownSpec = (o) => ({ name: o.name, page: order.get(i.page), two: o.two, codes: Object.fromEntries(o.kept), kern: o.kern, ...(o.space ? { space: o.space } : {}) });
        if (own) Object.assign(out, { own: ownSpec(own), base: own.base });
        // Styled runs: each style with its own font (found the same way), its stand-in face, colour, size and rise.
        if (i.styles && Array.isArray(out.runs)) out.styles = i.styles.map((st, s) => { if (!s) return {}; const o = st.ownFont ? S.own.get(st.ownFont) : null; return { ...(o ? { own: ownSpec(o), base: o.base } : {}), font: st.font, bold: !!st.bold, italic: !!st.italic, color: st.color, k: st.k, rise: st.rise }; });
        else { delete out.styles; delete out.runs; }
        delete out.ownFont; delete out.links; delete out.lacking; delete out.pins; delete out.tail; delete out.keep0; delete out.tailRuns;
        if (!out.pinned) delete out.tailDx;
        if (i.band) {
          // Kept in the page's base frame: moved by the edits above, then turned with the page.
          const rows = i.type === 'whiteout' ? coverRows(i) : null;
          // A cover with kept lines is written as the strips between them.
          if (rows) return rows.map(([a, b]) => turnItem({ ...out, y: a + dyOf(i), h: b - a }, p.turn, ...baseSize(p)));
          out.y = i.y + dyOf(i); if (i.type === 'whiteout') out.h = Math.max(1, i.h + shrinkOf(i));
          return turnItem(out, p.turn, ...baseSize(p));
        }
        const c = carryOf(i);
        out.x += c.dx; out.y += c.dy;
        if (c.page && order.has(c.page)) out.page = order.get(c.page);
        return out;
      });
      // Links on changed paragraphs: moved onto their words, or taken away with them. Placed like the paragraph itself.
      for (const i of S.items) {
        if (i.type !== 'text' || !i.links?.length || !order.has(i.page)) continue;
        const p = pageOf(i.page), n = nodeOf(i.id);
        if (n) measureLinks(i, n);
        for (const l of i.links) {
          if (l.at === undefined) continue;
          if (!l.at) { items.push({ type: 'link', page: order.get(i.page), from: l.from, drop: true }); continue; }
          items.push({ ...turnItem({ type: 'link', x: i.x + l.at.x, y: i.y + dyOf(i) + l.at.y, w: l.at.w, h: l.at.h }, p.turn, ...baseSize(p)), page: order.get(i.page), from: l.from });
        }
      }
      // What moved goes first, so everything added is drawn over it.
      S.pages.forEach((p, n) => {
        if (p.blank) return;
        items.unshift(...shiftsFor(p).map((c) => ({ ...turnItem({ ...c, type: 'shift' }, p.turn, ...baseSize(p)), page: n, ...(c.to && order.has(c.to) ? { to: order.get(c.to) } : {}) })));
      });
      const report = {};
      const bytes = await applyEdits(S.sources, S.pages.map((p) => p.blank ? { blank: p.blank, turn: p.turn || 0 } : { src: p.src, index: p.index, turn: p.turn }), items, { report });
      const name = (S.names[0] || 'document.pdf').replace(/\.pdf$/i, '') + '-edited.pdf';
      saveBlob(new Blob([bytes], { type: 'application/pdf' }), name);
      S.dirty = false;
      const left = report.unsure + report.forms + report.failed;
      say('Saved as ' + name + '. Your original file is untouched.' + (report.removed ? ' Covered and replaced words are taken out of the file.' : '') + (left ? ' Some covered words couldn’t be taken out and are only hidden.' : '') + (report.ownMissed ? ' The file’s own font couldn’t be used again for ' + (report.ownMissed === 1 ? 'one paragraph' : report.ownMissed + ' paragraphs') + ', so ' + (report.ownMissed === 1 ? 'it is' : 'they are') + ' set in the closest free font.' : ''), !!left);
    } catch (error) { say(error.message || 'That couldn’t be saved.', true); }
    saveBtn.disabled = false;
  }

  // ---------- Keys ----------
  const onKey = (event) => {
    if (work.hidden || !work.isConnected) { if (!work.isConnected) document.removeEventListener('keydown', onKey); return; }
    const typing = document.activeElement?.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '');
    const mod = event.ctrlKey || event.metaKey, key = event.key.toLowerCase();
    if (typing) { if (event.key === 'Escape') document.activeElement.blur(); return; }
    if (mod && key === 'z') { event.preventDefault(); if (event.shiftKey) redo(); else undo(); return; }
    if (mod && key === 'y') { event.preventDefault(); redo(); return; }
    if (mod && key === 'd') { event.preventDefault(); duplicate(); return; }
    const it = find(S.selected);
    if (event.key === 'Escape') { setTool('select'); select(null); return; }
    if (!it) return;
    if (event.key === 'Delete' || event.key === 'Backspace') { event.preventDefault(); removeItem(it.id); return; }
    const step = event.shiftKey ? 10 : 1, move = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[event.key];
    if (move) {
      event.preventDefault(); remember();
      const p = pageOf(it.page);
      for (const m of it.group ? S.items.filter((i) => i.group === it.group) : [it]) {
        if (m.band) { const [ex, ey] = vecBase(p, ...move); m.x += ex; m.y += ey; const n = nodeOf(m.id); if (n) place(n, m); continue; }
        const c = carryOf(m);
        settle(m, m.x + c.dx + move[0], m.y + c.dy + move[1], c.page || m.page);
        mount(m);
      }
    }
  };
  document.addEventListener('keydown', onKey);

  // ---------- Layout ----------
  const entry = el('div', { class: 'pe-entry stage-drop office-entry' },
    el('span', { class: 'drop-icon', 'aria-hidden': 'true' }, glyph('arrow-up')),
    button('Choose a PDF', () => pdfInput.click(), { primary: true }),
    el('p', { class: 'drop-or' }, 'or drop it here'),
    el('p', { class: 'drop-limit' }, 'One PDF, up to 150 MB and 300 pages. It opens here and is never uploaded.'));
  entry.querySelector('.primary').classList.add('large');
  entry.addEventListener('click', (event) => { if (!event.target.closest('button')) pdfInput.click(); });
  const docName = el('strong', { class: 'pe-docname' }), docPages = el('span', { class: 'pe-docpages num' });
  const nameNow = () => { docName.textContent = S.names[0] || 'document.pdf'; docPages.textContent = S.pages.length + (S.pages.length === 1 ? ' page' : ' pages'); };
  const leave = () => { if (!S.dirty || confirmOnce()) { work.hidden = true; entry.hidden = false; entryStatus.hidden = false; Object.assign(S, { pages: [], items: [] }); pagesBox.replaceChildren(); say(''); } };
  const toWrite = () => { handToWrite(new File([S.sources[0]], S.names[0] || 'document.pdf', { type: 'application/pdf' })); location.hash = '#write'; };
  const fileTools = () => [
    withIcon(button('Add pages', () => pdfInput.click(), { tip: 'Add the pages of another PDF at the end. Move them with Up and Down' }), 'plus'),
    withIcon(button('Edit as a document', toWrite, { tip: 'Open the words in Write, where everything re-flows freely. The pages are laid out again when you save' }), 'edit'),
    withIcon(button('Open another PDF', leave, { tip: 'Close this one and choose a different PDF' }), 'arrow-up'),
  ];
  const railFile = el('div', { class: 'pe-tools pe-group-file', role: 'group', 'aria-label': 'File' }, el('h3', { class: 'pe-rail-head' }, 'File'), fileTools());
  for (const b of railFile.querySelectorAll('button')) { b.className = 'pe-tool'; b.addEventListener('click', () => openSheet('')); }
  rail.append(railFile);
  const selectionTools = el('span', { class: 'pe-group pe-picked' }, withIcon(duplicateBtn, 'ed-copy'), withIcon(deleteBtn, 'ed-trash'));
  for (const b of [duplicateBtn, deleteBtn]) b.classList.add('small');
  // The bar keeps one height whatever is selected, so the pages under it never jump during a drag.
  const propsBar = el('div', { class: 'pe-bar pe-props', role: 'toolbar', 'aria-label': 'Look of the selected thing' }, el('span', { class: 'pe-props-hint' }, 'Click something you added to change how it looks.'), textProps, shapeProps, tableProps, selectionTools);
  const work = el('div', { class: 'pe-work', hidden: true },
    el('div', { class: 'pe-top' },
      el('div', { class: 'pe-bar pe-head' },
        el('span', { class: 'pe-doc' }, el('span', { class: 'fb', 'data-kind': 'pdf', 'aria-hidden': 'true' }, 'PDF'), el('span', { class: 'pe-doc-text' }, docName, docPages)),
        el('span', { class: 'pe-group pe-history' }, undoBtn, redoBtn),
        el('span', { class: 'pe-group pe-zoombox', role: 'group', 'aria-label': 'Zoom' }, zoomOut, zoomLabel, zoomIn),
        saveBtn),
      propsBar, status, scanLanguage, flowBar),
    el('div', { class: 'pe-body' }, rail,
      el('div', { class: 'pe-main' }, padBox, formulaPanel, pagesBox)),
    dock);
  let asked = 0;
  const confirmOnce = () => { if (Date.now() - asked < 6000) return true; asked = Date.now(); say('You have changes that aren’t saved. Click again to leave them.', true); return false; };
  onDrop?.((file) => { if (/^image\//.test(file.type) && S.pages.length) placePicture(file); else addPdf(file, { first: !S.pages.length }); });
  syncButtons();
  return [entry, entryStatus, work, pictureInput, pdfInput,
    note('Changes are written when you download. Words under a cover, and words you replace, are taken out of the file. Pictures under a cover are only covered: to hide private text in a picture for good, use Black out private info. Text you change is set in the file’s own font when it has the letters, otherwise in the closest free font.')];
}
