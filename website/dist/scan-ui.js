// "Scan pages": phone photos of paper → one clean PDF. Each photo shows the
// sheet the edge finder picked, with corners you can drag, and the flattened,
// cleaned page beside it. See scan.js for the pixel work.
import { findPage, fullQuad, warp, clean, sheetSize, rotate } from './scan.js';
import { openImage } from './heic.js';
import { dropZone, formatBytes } from './files.js';
import * as island from './island.js';
import { ocrLanguage, ocrLanguagePicker } from './ocr-note.js';

const $ = (id) => document.getElementById(id);
const MAX = 30, PREVIEW = 420, HANDLE = 22;
const PAPER = { a4: Math.SQRT2, letter: 11 / 8.5, fit: 0 };
let pages = [], output = null, generation = 0;

export function showScan(tool) {
  if (!tool) { generation++; return; }
  $('scan-title').textContent = tool.title;
  $('scan-description').textContent = tool.description;
  $('scan-camera').hidden = !matchMedia('(pointer: coarse)').matches;
}

function fail(message) { $('scan-error').textContent = message; $('scan-error').hidden = !message; }

// Full-size pixels of a photo, upright.
async function pixels(file) {
  const bitmap = await openImage(file);
  if (bitmap.width * bitmap.height > 60_000_000) { bitmap.close(); throw new Error(file.name + ' is too big. Use a photo under 60 megapixels.'); }
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height), context = canvas.getContext('2d');
  context.drawImage(bitmap, 0, 0); bitmap.close();
  return context.getImageData(0, 0, canvas.width, canvas.height);
}

function smallCopy(img, longest) {
  const scale = Math.min(1, longest / Math.max(img.width, img.height));
  const big = new OffscreenCanvas(img.width, img.height); big.getContext('2d').putImageData(new ImageData(img.data, img.width, img.height), 0, 0);
  const small = new OffscreenCanvas(Math.max(1, Math.round(img.width * scale)), Math.max(1, Math.round(img.height * scale)));
  const context = small.getContext('2d'); context.imageSmoothingQuality = 'high';
  context.drawImage(big, 0, 0, small.width, small.height);
  return { canvas: small, scale };
}

export async function loadScan(files) {
  fail('');
  const images = files.filter((f) => /^image\//.test(f.type) || /\.(heic|heif|jpe?g|png|webp|bmp)$/i.test(f.name));
  if (!images.length) { fail('Add photos of the pages: JPG, PNG or HEIC.'); return; }
  const room = MAX - pages.length;
  if (room <= 0) { fail('Up to ' + MAX + ' pages at a time.'); return; }
  const version = generation;
  $('scan-pick').disabled = true;
  for (const [n, file] of images.slice(0, room).entries()) {
    $('scan-pick').textContent = 'Reading photo ' + (n + 1) + ' of ' + Math.min(room, images.length) + '…';
    try {
      const img = await pixels(file);
      if (version !== generation) return;
      const page = { name: file.name, img, quad: null };
      page.quad = findPage(img) || fullQuad(img.width, img.height);
      pages.push(page);
      addCard(page);
    } catch (error) { fail(error.message || 'Couldn’t read ' + file.name + '.'); }
  }
  if (images.length > room) fail('Only the first ' + MAX + ' pages were added.');
  $('scan-pick').disabled = false; $('scan-pick').textContent = 'Add more photos';
  refresh();
}

function refresh() {
  const any = pages.length > 0;
  $('scan-pages').hidden = !any; $('scan-options').hidden = !any; $('scan-run-row').hidden = !any;
  [...$('scan-pages').children].forEach((card, i) => { card.querySelector('strong').textContent = 'Page ' + (i + 1); card.querySelectorAll('button')[3].disabled = i === 0; });
  $('scan-run').textContent = pages.length > 1 ? 'Make a ' + pages.length + '-page PDF' : 'Make PDF';
}

function button(label, tip, run) {
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'text-button'; b.textContent = label; b.dataset.tip = tip;
  b.addEventListener('click', run);
  return b;
}

function addCard(page) {
  const card = document.createElement('figure'); card.className = 'scan-card';
  const pair = document.createElement('div'); pair.className = 'scan-pair';
  const photo = document.createElement('canvas'); photo.className = 'scan-photo';
  photo.setAttribute('aria-label', 'Photo with the page outline. Drag a corner to move it.');
  const result = document.createElement('canvas'); result.setAttribute('aria-label', 'The cleaned page');
  pair.append(photo, result);
  const caption = document.createElement('figcaption');
  const title = document.createElement('strong');
  caption.append(title,
    button('Turn', 'Turn a quarter turn clockwise', () => { page.img = rotate(page.img, 1); page.quad = findPage(page.img) || fullQuad(page.img.width, page.img.height); setup(); }),
    button('Find edges', 'Look for the page edges again', () => { page.quad = findPage(page.img) || fullQuad(page.img.width, page.img.height); draw(); preview(); }),
    button('Whole photo', 'Use the whole photo, no cutting', () => { page.quad = fullQuad(page.img.width, page.img.height); draw(); preview(); }),
    button('Move up', 'Make this an earlier page', () => { const i = pages.indexOf(page); if (i > 0) { pages.splice(i, 1); pages.splice(i - 1, 0, page); card.previousElementSibling.before(card); refresh(); } }),
    button('Remove', 'Leave this photo out', () => { pages.splice(pages.indexOf(page), 1); card.remove(); refresh(); }));
  card.append(pair, caption);
  $('scan-pages').append(card);
  page.preview = preview;

  let small, scale;
  function setup() {
    ({ canvas: small, scale } = smallCopy(page.img, PREVIEW));
    photo.width = small.width; photo.height = small.height;
    draw(); preview();
  }
  function draw() {
    const c = photo.getContext('2d');
    c.drawImage(small, 0, 0);
    const q = page.quad.map(([x, y]) => [x * scale, y * scale]);
    c.fillStyle = 'rgba(0,0,0,.35)';
    c.beginPath(); c.rect(0, 0, photo.width, photo.height); c.moveTo(...q[0]); for (const p of [q[3], q[2], q[1]]) c.lineTo(...p); c.closePath(); c.fill('evenodd');
    c.strokeStyle = '#3554f5'; c.lineWidth = 2; c.beginPath(); c.moveTo(...q[0]); for (const p of q.slice(1)) c.lineTo(...p); c.closePath(); c.stroke();
    const r = HANDLE / 2 * photo.width / (photo.getBoundingClientRect().width || photo.width);
    for (const p of q) { c.beginPath(); c.arc(p[0], p[1], r * 0.55, 0, Math.PI * 2); c.fillStyle = '#fff'; c.fill(); c.lineWidth = 2.5; c.stroke(); }
  }
  // The cleaned page at preview size; the full-size page is made on "Make PDF".
  function preview() {
    try {
      const tiny = sheetSize(page.quad.map(([x, y]) => [x * scale, y * scale]), PREVIEW, PAPER[$('scan-size').value]);
      const ctx = small.getContext('2d'), photoPixels = ctx.getImageData(0, 0, small.width, small.height);
      const flat = clean(warp(photoPixels, page.quad.map(([x, y]) => [x * scale, y * scale]), tiny.width, tiny.height), $('scan-look').value);
      result.width = flat.width; result.height = flat.height;
      result.getContext('2d').putImageData(new ImageData(flat.data, flat.width, flat.height), 0, 0);
    } catch { /* corners crossed mid-drag: keep the last preview */ }
  }
  // Drag the nearest corner. Pointer events cover mouse, touch and pen.
  let dragging = -1;
  const at = (event) => { const box = photo.getBoundingClientRect(); return [(event.clientX - box.left) * photo.width / box.width / scale, (event.clientY - box.top) * photo.height / box.height / scale]; };
  photo.addEventListener('pointerdown', (event) => {
    const [x, y] = at(event), box = photo.getBoundingClientRect(), reach = HANDLE * photo.width / box.width / scale * 1.2;
    let best = -1, bestDistance = Infinity;
    page.quad.forEach(([qx, qy], i) => { const d = Math.hypot(qx - x, qy - y); if (d < bestDistance) { bestDistance = d; best = i; } });
    if (bestDistance > reach * 2) return;
    dragging = best; photo.setPointerCapture(event.pointerId); event.preventDefault();
  });
  photo.addEventListener('pointermove', (event) => {
    if (dragging < 0) return;
    const [x, y] = at(event);
    page.quad[dragging] = [Math.min(page.img.width, Math.max(0, x)), Math.min(page.img.height, Math.max(0, y))];
    draw();
  });
  const drop = () => { if (dragging >= 0) { dragging = -1; preview(); } };
  photo.addEventListener('pointerup', drop); photo.addEventListener('pointercancel', drop);
  // Keyboard: arrow keys nudge the corner picked with 1–4.
  photo.tabIndex = 0;
  let picked = 0;
  photo.addEventListener('keydown', (event) => {
    if (/^[1-4]$/.test(event.key)) { picked = Number(event.key) - 1; return; }
    const step = (event.shiftKey ? 20 : 4) / scale, move = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[event.key];
    if (!move) return;
    event.preventDefault();
    const [x, y] = page.quad[picked];
    page.quad[picked] = [Math.min(page.img.width, Math.max(0, x + move[0])), Math.min(page.img.height, Math.max(0, y + move[1]))];
    draw(); preview();
  });
  setup();
}

async function encode(img, look) {
  const canvas = new OffscreenCanvas(img.width, img.height);
  canvas.getContext('2d').putImageData(new ImageData(img.data, img.width, img.height), 0, 0);
  const type = look === 'bw' ? 'image/png' : 'image/jpeg';
  const blob = await canvas.convertToBlob({ type, quality: 0.85 });
  return { blob, bytes: new Uint8Array(await blob.arrayBuffer()), type };
}

async function run() {
  if (!pages.length) return;
  const version = ++generation, look = $('scan-look').value, size = $('scan-size').value, searchable = $('scan-ocr').checked;
  fail(''); $('scan-output').hidden = true; $('scan-run').disabled = true;
  try {
    const made = [];
    for (const [n, page] of pages.entries()) {
      $('scan-run').textContent = 'Cleaning page ' + (n + 1) + ' of ' + pages.length + '…';
      await new Promise((r) => setTimeout(r, 0));
      const { width, height } = sheetSize(page.quad, 2200, PAPER[size]);
      made.push(await encode(clean(warp(page.img, page.quad, width, height), look), look));
      if (version !== generation) return;
    }
    let bytes;
    const paper = size === 'a4' ? 595.28 : size === 'letter' ? 612 : 0;
    if (searchable) {
      const { recognize, joinPdfs } = await import('./conv-ocr.js');
      const { pages: read } = await recognize(made.map((m) => m.blob), { pdf: true, lang: ocrLanguage(), onPage: (n, total, p) => { $('scan-run').textContent = 'Reading page ' + n + ' of ' + total + '… ' + Math.round(p * 100) + '%'; } });
      if (read.some((p) => !p.pdf)) throw new Error('Couldn’t make the text searchable. Try again without it.');
      bytes = await joinPdfs(read.map((p) => p.pdf), read.map((p) => paper || p.pageWidth));
    } else {
      const { imagesToPdf } = await import('./conv-pdf.js');
      bytes = await imagesToPdf(made.map(({ bytes, type }) => ({ bytes, type })), { size: size === 'fit' ? 'fit' : size, margin: 0 });
    }
    if (version !== generation) return;
    output = { blob: new Blob([bytes], { type: 'application/pdf' }), name: 'scan.pdf' };
    island.saveBlob(output.blob, output.name);
    $('scan-summary').textContent = 'Made a ' + pages.length + '-page PDF · ' + formatBytes(output.blob.size) + (searchable ? ' · text searchable' : '');
    $('scan-output').hidden = false;
  } catch (error) { if (version === generation) fail(error.message || 'Something went wrong.'); }
  finally { $('scan-run').disabled = false; refresh(); }
}

$('scan-pick').addEventListener('click', () => $('scan-input').click());
$('scan-camera').addEventListener('click', () => $('scan-camera-input').click());
for (const id of ['scan-input', 'scan-camera-input']) $(id).addEventListener('change', () => { const list = [...$(id).files]; $(id).value = ''; if (list.length) loadScan(list); });
for (const id of ['scan-look', 'scan-size']) $(id).addEventListener('change', () => pages.forEach((p) => p.preview()));
$('scan-language').append(ocrLanguagePicker());
$('scan-run').addEventListener('click', run);
$('scan-download').addEventListener('click', () => output && island.saveBlob(output.blob, output.name));
dropZone($('scan-view'), loadScan);
