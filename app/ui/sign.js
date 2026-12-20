// Sign a PDF: draw a signature in a sheet, drag it where it goes on the page,
// save. The signature is drawn on the PDF by the site's engine (conv-pdf-more.js
// sign). It is kept in memory only, never stored.
import * as kit from './kit.js';
import { el, icon, button, plural } from './kit.js';
import * as store from './store.js';
import { pickFiles } from './incoming.js';
import { saveOutputs } from './jobs.js';
import { groupOf } from './open.js';

const isPdf = (f) => /\.pdf$/i.test(f.name) || f.type === 'application/pdf';

export function screen(files, { tool, header, finish }) {
  const root = el('div');
  const stage = el('div'), dock = el('div', { class: 'dock' });
  root.append(header(), stage, dock);
  let doc = null, page = 0, signature = null, placed = { x: 0.58, y: 0.82 }, width = 0.3, pageUrl = null, note = '';

  async function load(list) {
    const file = list.find(isPdf);
    note = file ? '' : 'That isn’t a PDF.';
    if (!file) return draw();
    try {
      const pdf = await import('../conv-pdf.js');
      const data = new Uint8Array(await file.arrayBuffer());
      doc = { file, bytes: data, pages: await pdf.pageCount(data) };
      page = doc.pages - 1;
      await drawPage();
      kit.haptic('light');
      if (!signature) padSheet();
    } catch (error) { note = error.message; doc = null; draw(); }
  }

  async function drawPage() {
    const width = Math.min(1100, Math.round(Math.min(innerWidth, 640) * Math.min(2, devicePixelRatio || 1)));
    const { canvas } = await store.pageImage(doc.bytes.slice(), width, page + 1);
    const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.85));
    if (pageUrl) URL.revokeObjectURL(pageUrl);
    pageUrl = URL.createObjectURL(blob);
    draw();
  }

  function draw() {
    stage.replaceChildren(); dock.replaceChildren();
    if (!doc) {
      const medal = el('div', { class: 'medal g-' + groupOf(tool) }, icon(tool.icon));
      medal.style.viewTransitionName = 'hero'; setTimeout(() => { medal.style.viewTransitionName = ''; }, 700);
      stage.append(el('section', { class: 'tool-hero' }, medal, el('h2', { text: tool.title }), el('p', { text: 'Draw your signature with your finger and put it on the page.' }),
        el('div', { class: 'tool-points' }, ['Any page', 'Move and resize'].map((p) => el('span', {}, icon('check'), p)), el('span', {}, icon('shield'), 'Stays on your phone'))),
      note ? el('p', { class: 'note', role: 'alert', text: note }) : '');
      const choose = button({ class: 'btn btn-filled btn-wide' }, icon('plus'), 'Choose a PDF');
      choose.addEventListener('click', async () => { const f = await pickFiles({ accept: '.pdf,application/pdf' }); if (f.length) load(f); });
      dock.append(choose);
      return;
    }
    const img = el('img', { class: 'page', src: pageUrl, alt: 'Page ' + (page + 1) + ' of ' + doc.pages, draggable: 'false' });
    const box = el('div', { class: 'sign-stage' }, img);
    if (signature) {
      const ghost = el('img', { class: 'ghost', src: signature.url, alt: 'Your signature. Drag to move it.', draggable: 'false' });
      const place = () => {
        ghost.style.left = Math.min(placed.x, 1 - width) * 100 + '%';
        ghost.style.top = Math.min(placed.y, 0.98) * 100 + '%';
        ghost.style.width = width * 100 + '%';
      };
      place();
      box.append(ghost);
      // Drag the signature, or tap the page to drop it there.
      let start = null;
      ghost.addEventListener('pointerdown', (e) => { e.preventDefault(); ghost.setPointerCapture(e.pointerId); start = { x: e.clientX, y: e.clientY, px: placed.x, py: placed.y }; });
      ghost.addEventListener('pointermove', (e) => {
        if (!start) return;
        const r = box.getBoundingClientRect();
        placed = { x: clamp(start.px + (e.clientX - start.x) / r.width, 0, 1 - width), y: clamp(start.py + (e.clientY - start.y) / r.height, 0, 0.97) };
        place();
      });
      const drop = () => { if (start) kit.haptic('select'); start = null; };
      ghost.addEventListener('pointerup', drop); ghost.addEventListener('pointercancel', drop);
      img.addEventListener('click', (e) => {
        const r = box.getBoundingClientRect(), h = (ghost.offsetHeight || 40) / r.height;
        placed = { x: clamp((e.clientX - r.left) / r.width - width / 2, 0, 1 - width), y: clamp((e.clientY - r.top) / r.height - h / 2, 0, 0.97) };
        place(); kit.haptic('select');
      });
      const size = el('input', { class: 'range', type: 'range', min: '10', max: '60', value: String(Math.round(width * 100)), 'aria-label': 'Signature size' });
      size.addEventListener('input', () => { width = Number(size.value) / 100; place(); });
      stage.append(el('p', { class: 'sign-hint', text: 'Drag your signature into place, or tap the page.' }), box,
        el('div', { class: 'screen-body' }, el('label', { class: 'field' }, el('span', { text: 'Size' }), size)));
    } else {
      stage.append(el('p', { class: 'sign-hint', text: 'Draw your signature first.' }), box);
    }
    if (doc.pages > 1) {
      const prev = button({ class: 'icon-btn tonal', 'aria-label': 'Previous page', disabled: page === 0, onclick: () => { page--; drawPage(); } }, icon('back'));
      const next = button({ class: 'icon-btn tonal', 'aria-label': 'Next page', disabled: page === doc.pages - 1, onclick: () => { page++; drawPage(); } }, icon('arrow-right'));
      stage.append(el('div', { class: 'page-pick' }, prev, el('span', { text: 'Page ' + (page + 1) + ' of ' + doc.pages }), next));
    }
    if (note) stage.append(el('p', { class: 'note', role: 'alert', text: note }));
    const redraw = button({ class: 'btn btn-tonal', 'aria-label': signature ? 'Draw again' : 'Draw signature' }, icon('sign'), signature ? '' : 'Draw');
    redraw.addEventListener('click', padSheet);
    const save = button({ class: 'btn btn-filled', disabled: !signature }, icon('check'), 'Sign and save');
    save.addEventListener('click', run);
    dock.append(signature ? el('div', { class: 'pair' }, redraw, save) : (() => { const b = button({ class: 'btn btn-filled btn-wide' }, icon('sign'), 'Draw your signature'); b.addEventListener('click', padSheet); return b; })());
  }

  function padSheet() {
    const pad = el('canvas', { class: 'pad', 'aria-label': 'Signature pad. Draw with your finger.' });
    const clear = button({ class: 'btn btn-text' }, 'Clear');
    const use = button({ class: 'btn btn-filled btn-wide', disabled: true }, 'Use this signature');
    const s = kit.sheet({ title: 'Draw your signature', body: el('div', {}, pad, el('div', { class: 'pad-row' }, el('span', { text: 'Use your finger' }), clear)), foot: use });
    let ink = null, drawing = false, signed = false;
    requestAnimationFrame(() => {
      const r = pad.getBoundingClientRect(), dpr = Math.min(3, devicePixelRatio || 1);
      pad.width = Math.round(r.width * dpr); pad.height = Math.round(r.height * dpr);
      ink = pad.getContext('2d', { willReadFrequently: true });
      ink.lineWidth = 2.6 * dpr; ink.lineCap = ink.lineJoin = 'round'; ink.strokeStyle = '#0b1f5c';
    });
    const at = (e) => { const r = pad.getBoundingClientRect(); return [(e.clientX - r.left) * pad.width / r.width, (e.clientY - r.top) * pad.height / r.height]; };
    pad.addEventListener('pointerdown', (e) => { if (!ink) return; drawing = true; pad.setPointerCapture(e.pointerId); const [x, y] = at(e); ink.beginPath(); ink.moveTo(x, y); });
    pad.addEventListener('pointermove', (e) => { if (!drawing) return; const [x, y] = at(e); ink.lineTo(x, y); ink.stroke(); if (!signed) { signed = true; use.disabled = false; } });
    const up = () => { drawing = false; };
    pad.addEventListener('pointerup', up); pad.addEventListener('pointercancel', up);
    clear.addEventListener('click', () => { ink?.clearRect(0, 0, pad.width, pad.height); signed = false; use.disabled = true; });
    use.addEventListener('click', async () => {
      const cut = trimmed(pad, ink);
      const blob = await new Promise((r) => cut.toBlob(r, 'image/png'));
      if (signature?.url) URL.revokeObjectURL(signature.url);
      signature = { png: new Uint8Array(await blob.arrayBuffer()), url: URL.createObjectURL(blob) };
      await s.close();
      kit.haptic('success');
      draw();
    });
  }

  async function run() {
    note = '';
    const steps = stage;
    steps.replaceChildren(el('section', { class: 'working' }, el('div', { class: 'ring indeterminate' }, ring(), el('div', { class: 'core' }, icon(tool.icon))), el('h2', { text: 'Signing' }), el('p', { class: 'step', text: 'Page ' + (page + 1) })));
    dock.replaceChildren();
    try {
      const more = await import('../conv-pdf-more.js');
      const out = await more.sign(doc.bytes, signature.png, { page, x: placed.x, y: placed.y, width });
      const name = doc.file.name.replace(/\.[^.]+$/, '') + '-signed.pdf';
      const saved = await saveOutputs([{ blob: new Blob([out], { type: 'application/pdf' }), name }], tool.title);
      kit.haptic('success');
      finish(saved, { title: 'Signed', big: 'Page ' + (page + 1), sub: 'Of ' + plural(doc.pages, 'page') + '. Your original is unchanged.' });
    } catch (error) { kit.haptic('error'); note = error.message || 'Couldn’t sign this PDF.'; draw(); }
  }

  draw();
  if (files?.length) load(files);
  return { el: root, leave: () => { if (pageUrl) URL.revokeObjectURL(pageUrl); } };
}

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
// The signature cropped to its ink, so the size means the signature's own width.
function trimmed(pad, ink) {
  const { data, width, height } = ink.getImageData(0, 0, pad.width, pad.height);
  let x0 = width, y0 = height, x1 = 0, y1 = 0;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) if (data[(y * width + x) * 4 + 3]) { if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y; }
  const out = document.createElement('canvas');
  if (x1 < x0) { out.width = out.height = 1; return out; }
  out.width = x1 - x0 + 8; out.height = y1 - y0 + 8;
  out.getContext('2d').drawImage(pad, x0 - 4, y0 - 4, out.width, out.height, 0, 0, out.width, out.height);
  return out;
}
function ring() {
  const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('class', 'track'); svg.setAttribute('viewBox', '0 0 184 184'); svg.setAttribute('aria-hidden', 'true');
  for (const cls of ['bg', 'fg']) { const c = document.createElementNS(NS, 'circle'); c.setAttribute('class', cls); c.setAttribute('cx', '92'); c.setAttribute('cy', '92'); c.setAttribute('r', '85'); svg.append(c); }
  return svg;
}
