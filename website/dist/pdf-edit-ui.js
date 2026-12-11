// The PDF editor page. Pages are drawn by pdf.js; everything the user adds or
// changes is an item on a layer above its page, and pdf-edit.js writes the
// items into the file when it is saved. Nothing in the file changes before then.
import * as libs from './libs.js';
import { loadForReading } from './conv-pdf.js';
import { applyEdits, plainToTex, FACES, LINE } from './pdf-edit.js';
import { saveBlob } from './island.js';

const SVG = 'http://www.w3.org/2000/svg';
const TOOLS = [
  ['select', 'Select', 'Move, resize or change what you added'],
  ['edit', 'Edit text', 'Click any text on the page to change it'],
  ['text', 'Add text', 'Click where the text should start'],
  ['list', 'List', 'Click where the list should start. Enter adds the next point'],
  ['formula', 'Formula', 'Build a formula and place it'],
  ['table', 'Table', 'Click where the table should go'],
  ['image', 'Picture', 'Place a picture or logo'],
  ['sign', 'Sign', 'Draw your signature and place it'],
  ['draw', 'Pen', 'Draw freehand'],
  ['highlight', 'Highlight', 'Drag over what to highlight'],
  ['whiteout', 'Cover', 'Drag a blank box over something'],
  ['rect', 'Box', 'Drag to draw a box'],
  ['ellipse', 'Circle', 'Drag to draw a circle'],
  ['line', 'Line', 'Drag to draw a line'],
  ['arrow', 'Arrow', 'Drag to draw an arrow'],
  ['check', 'Tick', 'Click to place a tick'],
  ['cross', 'Cross', 'Click to place a cross'],
];
const DRAGGED = ['highlight', 'whiteout', 'rect', 'ellipse', 'line', 'arrow'];
const MAX_PAGES = 300, MAX_BYTES = 150_000_000;
let nextId = 1;
const faces = new Map();

// The same font files the saved PDF uses, so text sits where it will be saved.
function loadFace(name) {
  if (faces.has(name)) return faces.get(name);
  const face = FACES[name], base = new URL('./vendor/fonts/', import.meta.url);
  const wanted = [[face.files[0], {}], [face.files[1], { weight: 'bold' }], [face.files[2], { style: 'italic' }]];
  const done = Promise.all(wanted.filter(([file], i) => i === 0 || file !== face.files[0]).map(async ([file, desc]) => {
    const font = new FontFace(face.css, 'url("' + new URL(file, base).href + '")', desc);
    document.fonts.add(await font.load());
  })).catch(() => {});
  faces.set(name, done);
  return done;
}

export function pdfEditPage({ el, button, note, pickFile, onDrop }) {
  const S = { sources: [], readers: [], names: [], pages: [], items: [], blobs: new Map(), tool: 'select', selected: null, zoom: 1.25, undo: [], redo: [], lines: new Map(), dirty: false };
  const status = note(''), entryStatus = note('');
  status.classList.add('pe-status');
  const say = (text, bad = false) => { for (const n of [status, entryStatus]) { n.textContent = text; n.classList.toggle('dev-bad', bad); } };

  // ---------- History ----------
  const snapshot = () => JSON.stringify({ pages: S.pages.map(({ key, src, index, turn, blank, vw, vh }) => ({ key, src, index, turn, blank, vw, vh })), items: S.items });
  const remember = () => { S.undo.push(snapshot()); if (S.undo.length > 80) S.undo.shift(); S.redo = []; S.dirty = true; syncButtons(); };
  function restore(json) {
    const state = JSON.parse(json);
    S.pages = state.pages; S.items = state.items; S.selected = null;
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
      const reader = await loadForReading(bytes);
      if (S.pages.length + reader.numPages > MAX_PAGES) { await reader.destroy(); say('This editor takes up to ' + MAX_PAGES + ' pages. Split the PDF first.', true); return; }
      if (first) { for (const r of S.readers) r.destroy(); Object.assign(S, { sources: [], readers: [], names: [], pages: [], items: [], selected: null, undo: [], redo: [], dirty: false }); S.lines.clear(); S.blobs.clear(); }
      else remember();
      const src = S.sources.length;
      S.sources.push(bytes); S.readers.push(reader); S.names.push(file.name);
      for (let i = 0; i < reader.numPages; i++) {
        const page = await reader.getPage(i + 1), view = page.getViewport({ scale: 1 });
        S.pages.push({ key: 'p' + nextId++, src, index: i, turn: 0, vw: view.width, vh: view.height, base: page.rotate || 0 });
      }
      await loadFace('sans');
      entry.hidden = true; work.hidden = false;
      entryStatus.hidden = true;
      if (first) { const room = (pagesBox.clientWidth || work.clientWidth || 900) - 26; S.zoom = Math.max(0.4, Math.min(1.25, Math.floor(room / S.pages[0].vw * 20) / 20)); zoomLabel.textContent = Math.round(S.zoom * 100) + '%'; }
      drawAll(); syncButtons();
      say(first ? S.pages.length + (S.pages.length === 1 ? ' page' : ' pages') + '. Pick a tool, then click on a page.' : 'Added ' + reader.numPages + (reader.numPages === 1 ? ' page' : ' pages') + ' at the end.');
    } catch (error) { say(error.message || 'That PDF couldn’t be opened.', true); }
  }

  // ---------- Pages ----------
  const sizeOf = (p) => p.blank ? [p.blank.width, p.blank.height] : (p.turn % 180 ? [p.vh, p.vw] : [p.vw, p.vh]);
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
      const layer = el('div', { class: 'pe-layer' });
      sheet.append(layer);
      const bar = el('div', { class: 'pe-pagebar' }, el('span', {}, 'Page ' + (n + 1) + ' of ' + S.pages.length),
        button('Up', () => movePage(n, -1), { tip: 'Move this page up' }), button('Down', () => movePage(n, 1), { tip: 'Move this page down' }),
        button('Turn', () => turnPage(n), { tip: 'Turn this page a quarter to the right' }), button('Blank after', () => blankAfter(n), { tip: 'Add an empty page after this one' }),
        button('Delete page', () => deletePage(n), { tip: 'Take this page out' }));
      bar.querySelectorAll('button').forEach((b) => b.classList.add('small'));
      const holder = el('div', { class: 'pe-holder' }, bar, sheet);
      if (observer) observer.observe(sheet); else paint(sheet);
      return holder;
    }));
    for (const item of S.items) mount(item);
    for (const key of new Set(S.items.filter((i) => i.band).map((i) => i.page))) reflow(key);
    showLines();
    syncButtons();
  }
  const layerOf = (key) => pagesBox.querySelector('.pe-sheet[data-key="' + key + '"] .pe-layer');
  function movePage(n, by) { const to = n + by; if (to < 0 || to >= S.pages.length) return; remember(); const [p] = S.pages.splice(n, 1); S.pages.splice(to, 0, p); drawAll(); }
  function deletePage(n) { if (S.pages.length === 1) { say('A PDF needs at least one page.', true); return; } remember(); const [p] = S.pages.splice(n, 1); S.items = S.items.filter((i) => i.page !== p.key); drawAll(); say('Page deleted. Undo brings it back.'); }
  function blankAfter(n) { remember(); const [w, h] = sizeOf(S.pages[n]); S.pages.splice(n + 1, 0, { key: 'p' + nextId++, blank: { width: w, height: h }, turn: 0 }); drawAll(); }
  function turnPage(n) {
    const p = S.pages[n];
    remember();
    const [w, h] = sizeOf(p);
    // What was added turns with the page.
    for (const item of S.items.filter((i) => i.page === p.key)) {
      const bw = item.type === 'text' ? 0 : item.w, bh = item.type === 'text' ? 0 : item.h;
      if (item.type === 'line' || item.type === 'arrow') { const x = h - item.y, y = item.x; Object.assign(item, { x, y, w: -item.h, h: item.w }); }
      else if (item.type === 'draw' || item.type === 'check' || item.type === 'cross') { const x = h - item.y - bh, y = item.x; if (item.strokes) item.strokes = item.strokes.map((pts) => pts.map(([a, b]) => [1 - b, a])); Object.assign(item, { x, y, w: bh, h: bw }); }
      else { const x = h - item.y - bh, y = item.x; Object.assign(item, { x: Math.max(0, x), y, w: bh || item.w, h: bw || item.h }); }
    }
    if (p.blank) p.blank = { width: h, height: w }; else p.turn = (p.turn + 90) % 360;
    S.lines.delete(p.key);
    void w;
    drawAll();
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
    node.style.left = px(x - pad); node.style.top = px(y - pad + dyOf(item));
    if (item.type === 'text') {
      node.style.fontSize = px(item.size); node.style.lineHeight = String(item.lead || LINE);
      node.style.fontFamily = '"' + FACES[item.font || 'sans'].css + '", ' + (item.font === 'serif' ? 'serif' : item.font === 'mono' ? 'monospace' : 'sans-serif');
      node.style.fontWeight = item.bold ? '700' : '400'; node.style.fontStyle = item.italic ? 'italic' : 'normal';
      node.style.color = item.color || '#000000';
      node.style.width = item.wrap ? px(item.w) : 'auto';
      node.classList.toggle('pe-wrap', !!item.wrap); node.classList.toggle('pe-justify', !!item.justify);
    } else {
      if (item.type === 'table') { node.style.fontSize = px(item.size); node.style.color = item.color || '#000000'; node.style.borderColor = item.stroke || '#000000'; }
      node.style.width = px(Math.max(1, Math.abs(item.w)) + pad * 2); node.style.height = px(Math.max(1, Math.abs(item.h) + shrinkOf(item)) + pad * 2);
      node.style.opacity = String(item.opacity ?? 1);
      if (item.type === 'whiteout') node.style.backgroundColor = item.fill || '#ffffff';
      if (item.type === 'highlight') node.style.backgroundColor = item.fill || '#ffe14d';
    }
  }
  function mount(item) {
    const layer = layerOf(item.page);
    if (!layer) return;
    layer.querySelector('[data-id="' + item.id + '"]')?.remove();
    let node;
    if (item.type === 'text') {
      node = el('div', { class: 'pe-item pe-text', 'data-id': item.id, spellcheck: 'false', role: 'textbox', 'aria-label': 'Text on the page' });
      node.textContent = item.text;
      node.addEventListener('input', () => { item.text = node.innerText.replace(/\n$/, ''); S.dirty = true; if (item.band && Math.abs(node.getBoundingClientRect().height / S.zoom - (item.hNow ?? item.h0)) > 0.5) reflow(item.page); });
      node.addEventListener('blur', () => { node.removeAttribute('contenteditable'); if (!item.text.replace(/^(\u2022|\d+[.)])\s*$/, '').trim()) removeItem(item.id, false); });
      // In a list, Enter starts the next point: a bullet, or the next number.
      node.addEventListener('keydown', (event) => {
        if (event.key !== 'Enter' || event.shiftKey || !getSelection().rangeCount) return;
        const before = document.createRange(); before.selectNodeContents(node); before.setEnd(getSelection().getRangeAt(0).startContainer, getSelection().getRangeAt(0).startOffset);
        const line = before.toString().split('\n').pop(), mark = /^(\u2022 |(\d+)([.)]) )/.exec(line);
        if (!mark) return;
        event.preventDefault();
        document.execCommand('insertText', false, '\n' + (mark[2] ? Number(mark[2]) + 1 + mark[3] + ' ' : '\u2022 '));
      });
      node.addEventListener('paste', (event) => { event.preventDefault(); const text = (event.clipboardData.getData('text/plain') || '').replace(/\r/g, ''); const sel = getSelection(); if (!sel.rangeCount) return; sel.deleteFromDocument(); sel.getRangeAt(0).insertNode(document.createTextNode(text)); sel.collapseToEnd(); item.text = node.innerText.replace(/\n$/, ''); });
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
  function select(id) {
    S.selected = id;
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
  async function linesFor(p) {
    if (p.blank || p.turn) return [];
    if (S.lines.has(p.key)) return S.lines.get(p.key);
    const pdfjs = await libs.pdfjs(), { extractPage, lineText, regions, looksSerif } = await import('./pdf-extract.js');
    const page = await S.readers[p.src].getPage(p.index + 1);
    const read = await extractPage(page, pdfjs, { images: false });
    const usable = read.lines.filter((l) => !l.angle && l.spans?.length && lineText(l).trim());
    const blocks = [];
    // Columns are read one at a time, so a paragraph never runs across the gutter.
    const [pw] = sizeOf(p);
    const columns = regions(usable).filter((c) => c.length).map((c) => ({ lines: c, x0: Math.min(...c.map((l) => l.x)), x1: Math.max(...c.map((l) => l.x + l.width)), y0: Math.min(...c.map((l) => l.y)), y1: Math.max(...c.map((l) => l.y)) }));
    for (const col of columns) {
      // A column owns the page from halfway across the gutter on each side, or to the page's edge.
      const beside = columns.filter((o) => o !== col && o.y0 < col.y1 && o.y1 > col.y0);
      const lefts = beside.filter((o) => o.x1 <= col.x0 + 2).map((o) => (o.x1 + col.x0) / 2), rights = beside.filter((o) => o.x0 >= col.x1 - 2).map((o) => (o.x0 + col.x1) / 2);
      const band = [lefts.length ? Math.max(...lefts) : 0, rights.length ? Math.min(...rights) : pw];
      const column = col.lines, edge = col.x1;
      let last = null;
      for (const raw of [...column].sort((a, b) => a.y - b.y || a.x - b.x)) {
        const spans = raw.spans.filter((s) => s.text.trim());
        if (!spans.length) continue;
        const line = { x: raw.x, y: raw.y, width: raw.width, size: raw.size, text: lineText(raw), b: spans.every((s) => s.b), i: spans.every((s) => s.i), mono: spans.every((s) => s.mono), serif: spans.filter((s) => s.serif || looksSerif(s.font)).length * 2 > spans.length, color: spans[0].color || '' };
        const prev = last?.lines[last.lines.length - 1], step = prev ? line.y - prev.y : 0;
        // The same type, the same pitch, a full line above and no new indent or bullet: the paragraph goes on.
        const follows = prev && Math.abs(prev.size - line.size) < 0.6 && prev.b === line.b && prev.mono === line.mono
          && step > line.size * 0.6 && step < line.size * 1.75 && (last.lines.length < 2 || Math.abs(step - last.pitch) < line.size * 0.18)
          && prev.x + prev.width + (line.text.trim().split(' ')[0].length + 1) * line.width / Math.max(1, line.text.length) > edge - line.size * 0.5
          && line.x < last.left + line.size * 0.6 && line.x > last.left - line.size * (last.lines.length < 2 ? 3 : 0.6)
          && !/^\s*([•◦▪●○■–-]|\(?\d{1,3}[.)])\s/.test(line.text);
        if (follows) { last.lines.push(line); last.pitch = step; last.left = last.lines.length === 2 ? line.x : Math.min(last.left, line.x); last.x = Math.min(last.x, line.x); last.width = Math.max(...last.lines.map((l) => l.x + l.width)) - last.x; }
        else blocks.push(last = { x: line.x, left: line.x, width: line.width, pitch: 0, band, edge, lines: [line] });
      }
    }
    for (const block of blocks) {
      const first = block.lines[0], end = block.lines[block.lines.length - 1], full = block.lines.slice(0, -1);
      block.top = first.y - first.size; block.cut = end.y + end.size * 0.32;
      block.justify = full.length >= 2 && full.every((l) => Math.abs(l.x + l.width - (block.x + block.width)) < 1.5);
    }
    S.lines.set(p.key, blocks);
    return blocks;
  }
  // While "Edit text" is on, every paragraph that can be clicked gets a faint frame.
  async function showLines() {
    pagesBox.querySelectorAll('.pe-para').forEach((n) => n.remove());
    if (S.tool !== 'edit') return;
    const turned = S.pages.some((p) => p.turn && !p.blank);
    for (const p of S.pages) {
      const layer = layerOf(p.key);
      if (!layer || p.blank || p.turn) continue;
      let blocks;
      try { blocks = await linesFor(p); } catch { continue; }
      if (S.tool !== 'edit') return;
      blocks.forEach((block, n) => {
        if (S.items.some((i) => i.from === p.key + ':' + n)) return;
        const first = block.lines[0], last = block.lines[block.lines.length - 1];
        const frame = el('button', { type: 'button', class: 'pe-para', 'aria-label': 'Edit: ' + block.lines.map((l) => l.text).join(' ').slice(0, 80), onclick: (event) => { event.stopPropagation(); replaceBlock(p, block, n); } });
        frame.style.left = px(block.x - 2); frame.style.top = px(first.y - first.size * 0.95 + offAt(p.key, block.band, block.top));
        frame.style.width = px(block.width + 4); frame.style.height = px(last.y - first.y + first.size * 1.3);
        layer.prepend(frame);
      });
    }
    if (turned) say('Text on a page you have turned here can’t be edited yet. Save, open the saved file and edit it there.');
  }
  // The colour of the paper beside a paragraph, read from the drawn page.
  function paperAt(p, x, y) {
    const canvas = pagesBox.querySelector('.pe-sheet[data-key="' + p.key + '"] canvas');
    if (!canvas || !canvas.width) return '#ffffff';
    const k = canvas.width / (sizeOf(p)[0]);
    try { const d = canvas.getContext('2d', { willReadFrequently: true }).getImageData(Math.max(0, Math.min(canvas.width - 1, Math.round(x * k))), Math.max(0, Math.min(canvas.height - 1, Math.round(y * k))), 1, 1).data; return '#' + [d[0], d[1], d[2]].map((v) => v.toString(16).padStart(2, '0')).join(''); }
    catch { return '#ffffff'; }
  }
  async function replaceBlock(p, block, n) {
    remember();
    const first = block.lines[0], last = block.lines[block.lines.length - 1];
    const font = first.mono ? 'mono' : first.serif ? 'serif' : 'sans';
    await loadFace(font);
    const many = block.lines.length > 1;
    const lead = many ? Math.max(1, Math.min(2.2, (last.y - first.y) / (block.lines.length - 1) / first.size)) : LINE;
    const top = first.y - first.size * (FACES[font].base + (lead - LINE) / 2), group = 'g' + nextId++;
    const text = block.lines.map((l) => l.text.trim()).reduce((all, t) => !all ? t : /[a-z]-$/.test(all) && /^[a-z]/.test(t) ? all.slice(0, -1) + t : all + ' ' + t, '');
    const tie = { band: block.band, top0: block.top };
    addItem({ page: p.key, type: 'whiteout', group, ...tie, from: p.key + ':' + n, x: block.x - 1.5, y: first.y - first.size * 0.98, w: block.width + 3, h: last.y - first.y + first.size * 1.3, fill: paperAt(p, block.x - 3, first.y - first.size * 0.4) });
    addItem({ page: p.key, type: 'text', group, ...tie, cut: block.cut, h0: block.lines.length * lead * first.size, ...(block.justify ? { justify: true } : {}), from: p.key + ':' + n, text, x: block.x, y: top, size: first.size, font, bold: first.b, italic: first.i, color: /^[0-9a-f]{6}$/i.test(first.color) ? '#' + first.color : '#000000', lead, wrap: true, w: (many ? block.width : Math.max(block.width, block.edge - block.x)) + 1 }, { edit: true });
    reflow(p.key);
    say(many ? 'Type to change this paragraph. It re-wraps, and what is under it moves to make room.' : 'Type to change this line.');
  }
  // The lines a wrapped text box shows, read from the browser's own layout so the saved file breaks in the same places.
  function shownLines(node) {
    const out = [], ends = [];
    const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    let lineTop = null, current = '';
    for (let text = walker.nextNode(); text; text = walker.nextNode()) {
      const value = text.nodeValue;
      for (let i = 0; i < value.length; i++) {
        if (value[i] === '\n') { out.push(current); ends.push(true); current = ''; lineTop = null; continue; }
        range.setStart(text, i); range.setEnd(text, i + 1);
        const rect = range.getClientRects()[0];
        if (rect && rect.width > 0) {
          if (lineTop !== null && rect.top > lineTop + rect.height * 0.5) { out.push(current); ends.push(false); current = ''; }
          lineTop = rect.top;
        }
        current += value[i];
      }
    }
    out.push(current); ends.push(true);
    return { lines: out.map((l) => l.replace(/\s+$/, '')), ends };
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
  // The parts of the page that move, as boxes in the page's own untouched layout.
  function shiftsFor(p) {
    const edits = editsOn(p.key);
    if (!edits.length) return [];
    const [pw, ph] = sizeOf(p), uniq = (list) => [...new Set(list.map((v) => Math.round(v * 10) / 10))].sort((a, b) => a - b);
    const xs = uniq(edits.flatMap((e) => [Math.max(0, e.band[0]), Math.min(pw, e.band[1])])), ys = uniq(edits.map((e) => e.cut));
    const out = [];
    for (let i = 0; i + 1 < xs.length; i++) for (let j = 0; j < ys.length; j++) {
      const top = ys[j], bottom = ys[j + 1] ?? ph;
      const over = edits.filter((e) => e.cut <= top + 0.5 && e.band[0] <= xs[i] + 0.5 && e.band[1] >= xs[i + 1] - 0.5);
      const dy = over.reduce((n, e) => n + deltaOf(e), 0);
      if (!dy || bottom - top < 0.5) continue;
      const cover = S.items.find((it) => it.type === 'whiteout' && it.group === over[over.length - 1].group);
      out.push({ x: xs[i], y: top, w: xs[i + 1] - xs[i], h: bottom - top, dy, fill: cover?.fill || '#ffffff' });
    }
    return out;
  }
  function drawShifts(p) {
    const layer = layerOf(p.key);
    if (!layer) return;
    layer.querySelector('.pe-shifts')?.remove();
    const cells = shiftsFor(p);
    if (!cells.length) return;
    const box = el('div', { class: 'pe-shifts', 'aria-hidden': 'true' }), canvas = layer.parentElement.querySelector(':scope > canvas');
    const [pw] = sizeOf(p), k = canvas && canvas.dataset.done ? canvas.width / pw : 0;
    for (const c of cells) { const cover = el('div', {}); cover.style.left = px(c.x); cover.style.top = px(c.y); cover.style.width = px(c.w); cover.style.height = px(c.h); cover.style.backgroundColor = c.fill; box.append(cover); }
    if (k) for (const c of cells) {
      const copy = el('canvas', {}); copy.width = Math.max(1, Math.round(c.w * k)); copy.height = Math.max(1, Math.round(c.h * k));
      copy.getContext('2d').drawImage(canvas, Math.round(c.x * k), Math.round(c.y * k), copy.width, copy.height, 0, 0, copy.width, copy.height);
      copy.style.left = px(c.x); copy.style.top = px(c.y + c.dy); copy.style.width = px(c.w); copy.style.height = px(c.h);
      box.append(copy);
    }
    layer.prepend(box);
  }
  function reflow(key) {
    const p = S.pages.find((x) => x.key === key);
    if (!p) return;
    const tied = S.items.filter((i) => i.page === key && i.band);
    for (const item of tied) if (item.type === 'text') { const n = nodeOf(item.id); if (n) item.hNow = n.getBoundingClientRect().height / S.zoom; }
    for (const item of tied) { const n = nodeOf(item.id); if (n) place(n, item); }
    drawShifts(p);
    showLines();
    const blocks = S.lines.get(key) || [], [, ph] = sizeOf(p);
    if (blocks.some((b) => offAt(key, b.band, b.top) > 0 && b.cut + offAt(key, b.band, b.top) > ph - 4)) say('This page is full: its last lines no longer fit. Shorten the text or make it smaller.', true);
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
      drag = { kind: handle ? 'resize' : 'move', item, mates: mates.map((m) => ({ m, x: m.x, y: m.y })), x, y, layer, start: { x: item.x, y: item.y, w: item.w, h: item.h }, moved: false, before: snapshot() };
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
      drag = { kind: 'make', item: made, x, y, layer };
      layer.setPointerCapture(event.pointerId);
    }
  });
  pagesBox.addEventListener('pointermove', (event) => {
    if (!drag) return;
    const [x, y] = pointOn(drag.layer, event), dx = x - drag.x, dy = y - drag.y;
    if (drag.kind === 'move') {
      if (!drag.moved && Math.hypot(dx, dy) < 2) return;
      drag.moved = true;
      for (const { m, x: mx, y: my } of drag.mates) { m.x = mx + dx; m.y = my + dy; const n = nodeOf(m.id); if (n) place(n, m); }
    } else if (drag.kind === 'resize') {
      drag.moved = true;
      const it = drag.item, flat = it.type === 'line' || it.type === 'arrow';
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
      if (small) { removeItem(it.id, false); S.undo.pop(); syncButtons(); return; }
      setTool('select'); select(it.id);
      return;
    }
    if (d.moved) { S.undo.push(d.before); S.redo = []; S.dirty = true; syncButtons(); }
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
  const faceSel = el('select', { 'aria-label': 'Typeface', onchange: () => change('font', faceSel.value) }, ...Object.entries(FACES).map(([id, f]) => new Option(f.label, id)));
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
    props[key] = value;
    if (key === 'font') await loadFace(value);
    const it = find(S.selected);
    const applies = it && (it.type === 'text' ? ['font', 'size', 'bold', 'italic', 'color'].includes(key) : it.type === 'table' ? ['stroke'].includes(key) : ['stroke', 'fill', 'thick'].includes(key) && !['image', 'whiteout', 'highlight'].includes(it.type));
    if (applies) { remember(); if (key === 'fill' && !value) delete it.fill; else it[key] = value; mount(it); if (it.band) reflow(it.page); }
    syncProps();
  }
  function syncProps() {
    const it = find(S.selected);
    const texty = it ? it.type === 'text' : S.tool === 'text' || S.tool === 'edit' || S.tool === 'list';
    const shapey = it ? ['rect', 'ellipse', 'line', 'arrow', 'draw', 'check', 'cross', 'table'].includes(it.type) : ['rect', 'ellipse', 'line', 'arrow', 'draw', 'check', 'cross'].includes(S.tool);
    textProps.hidden = !texty; shapeProps.hidden = !shapey; tableProps.hidden = it?.type !== 'table';
    fillSel.hidden = fillBox.hidden = !(it ? ['rect', 'ellipse'].includes(it.type) : ['rect', 'ellipse'].includes(S.tool));
    faceSel.value = current('font') || 'sans'; sizeBox.value = String(Math.round((current('size') || 12) * 10) / 10);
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
  const PIECES = [['Fraction', '(a)/(b)'], ['Power', 'x^2'], ['Index', 'x_1'], ['Root', 'sqrt(x)'], ['Sum', 'sum_(i=1)^n '], ['Integral', 'int_a^b  dx'], ['Limit', '\\lim_{x \\to 0} '], ['Matrix', '\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}'], ['α', 'alpha '], ['β', 'beta '], ['θ', 'theta '], ['π', 'pi '], ['Σ', 'Sigma '], ['±', '+-'], ['×', '\\times '], ['≤', '<='], ['≥', '>='], ['≠', '!='], ['∞', 'inf '], ['→', '->']];
  const formulaBox = el('input', { type: 'text', class: 'text-input pe-formula-input', placeholder: 'x = (-b +- sqrt(b^2 - 4ac))/(2a)', 'aria-label': 'Formula', spellcheck: 'false', oninput: () => previewSoon() });
  const formulaView = el('div', { class: 'pe-formula-view', 'aria-live': 'polite' });
  const formulaPanel = el('div', { class: 'pe-sign', hidden: true }, el('strong', {}, 'Build a formula'),
    el('div', { class: 'pe-tools' }, PIECES.map(([label, piece]) => { const b = button(label, () => { const a = formulaBox.selectionStart ?? formulaBox.value.length, z = formulaBox.selectionEnd ?? a; formulaBox.setRangeText(piece, a, z, 'end'); formulaBox.focus(); previewSoon(); }, { tip: 'Add ' + label.toLowerCase() }); b.classList.add('small'); return b; })),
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
    if (id === 'image') { pictureInput.click(); return; }
    if (id === 'formula') { openFormula(); id = 'select'; }
    if (id === 'sign') { formulaPanel.hidden = true; padBox.hidden = false; clearPad(); pad.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); id = 'select'; }
    S.tool = id;
    for (const [name, b] of toolButtons) b.setAttribute('aria-pressed', String(name === id));
    pagesBox.dataset.tool = id;
    if (id !== 'select' && id !== 'edit') select(null);
    showLines(); syncProps();
    const hint = TOOLS.find((t) => t[0] === id)?.[2];
    if (hint && S.pages.length) say(id === 'edit' ? 'Click a framed line or paragraph to change it.' : hint + '.');
  }
  const toolbar = el('div', { class: 'pe-tools', role: 'toolbar', 'aria-label': 'Tools' }, TOOLS.map(([id, label, tip]) => { const b = button(label, () => setTool(id), { tip }); b.setAttribute('aria-pressed', String(id === 'select')); toolButtons.set(id, b); return b; }));
  const undoBtn = button('Undo', undo, { tip: 'Undo (Ctrl Z)' }), redoBtn = button('Redo', redo, { tip: 'Redo (Ctrl Shift Z)' });
  const zoomOut = button('−', () => zoom(-0.25), { tip: 'Zoom out' }), zoomIn = button('+', () => zoom(0.25), { tip: 'Zoom in' }), zoomLabel = el('span', { class: 'pe-zoom' }, '125%');
  function zoom(by) { S.zoom = Math.max(0.4, Math.min(3, Math.round((S.zoom + by) * 20) / 20)); zoomLabel.textContent = Math.round(S.zoom * 100) + '%'; drawAll(); }
  const saveBtn = button('Download PDF', save, { primary: true });
  function syncButtons() { undoBtn.disabled = !S.undo.length; redoBtn.disabled = !S.redo.length; saveBtn.disabled = !S.pages.length; syncProps(); }

  async function save() {
    if (!S.pages.length) return;
    document.activeElement?.blur?.();
    saveBtn.disabled = true; say('Writing the PDF…');
    try {
      const order = new Map(S.pages.map((p, i) => [p.key, i]));
      const items = S.items.filter((i) => order.has(i.page)).map((i) => {
        const out = { ...i, page: order.get(i.page) };
        if (i.type === 'image') { const b = S.blobs.get(i.blob); out.bytes = b.bytes; out.mime = b.mime; }
        if (i.type === 'text' && i.wrap) { const n = nodeOf(i.id); if (n) Object.assign(out, shownLines(n)); }
        if (i.band) { out.y = i.y + dyOf(i); if (i.type === 'whiteout') out.h = Math.max(1, i.h + shrinkOf(i)); }
        return out;
      });
      // What moved goes first, so everything added is drawn over it.
      S.pages.forEach((p, n) => { if (!p.blank && !p.turn) items.unshift(...shiftsFor(p).map((c) => ({ ...c, type: 'shift', page: n }))); });
      const bytes = await applyEdits(S.sources, S.pages.map((p) => p.blank ? { blank: p.blank } : { src: p.src, index: p.index, turn: p.turn }), items);
      const name = (S.names[0] || 'document.pdf').replace(/\.pdf$/i, '') + '-edited.pdf';
      saveBlob(new Blob([bytes], { type: 'application/pdf' }), name);
      S.dirty = false;
      say('Saved as ' + name + '. Your original file is untouched.');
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
    if (move) { event.preventDefault(); remember(); for (const m of it.group ? S.items.filter((i) => i.group === it.group) : [it]) { m.x += move[0]; m.y += move[1]; const n = nodeOf(m.id); if (n) place(n, m); } }
  };
  document.addEventListener('keydown', onKey);

  // ---------- Layout ----------
  const entry = el('div', { class: 'pe-entry' }, button('Choose a PDF', () => pdfInput.click(), { primary: true }), note('Or drop one anywhere on this page. It opens here and is never uploaded.'));
  entry.querySelector('button').classList.add('large');
  const work = el('div', { class: 'pe-work', hidden: true },
    el('div', { class: 'pe-top' }, toolbar,
      el('div', { class: 'pe-bar' }, textProps, shapeProps, tableProps, el('span', { class: 'pe-group' }, duplicateBtn, deleteBtn), el('span', { class: 'pe-group' }, undoBtn, redoBtn), el('span', { class: 'pe-group' }, zoomOut, zoomLabel, zoomIn)), status),
    padBox, formulaPanel, pagesBox,
    el('div', { class: 'dev-row pe-foot' }, saveBtn, button('Add pages from another PDF', () => pdfInput.click(), { tip: 'They go at the end. Move them with Up and Down' }), button('Open a different PDF', () => { if (!S.dirty || confirmOnce()) { work.hidden = true; entry.hidden = false; entryStatus.hidden = false; Object.assign(S, { pages: [], items: [] }); pagesBox.replaceChildren(); say(''); } })));
  let asked = 0;
  const confirmOnce = () => { if (Date.now() - asked < 6000) return true; asked = Date.now(); say('You have changes that aren’t saved. Click again to leave them.', true); return false; };
  onDrop?.((file) => { if (/^image\//.test(file.type) && S.pages.length) placePicture(file); else addPdf(file, { first: !S.pages.length }); });
  syncButtons();
  return [entry, entryStatus, work, pictureInput, pdfInput,
    note('Changes are written when you download. Cover hides what is under it but the words stay inside the file: to remove private text for good, use Black out private info. Text you change is set in a look-alike of the original font.')];
}
