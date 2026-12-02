// Crop, turn and watermark pictures. Three tools share this page; each shows
// its own options. The first picture is the preview, and the same change is
// applied to every picture added. Geometry lives in image-edit.js.
import { ASPECTS, aspectBox, clampBox, turnedSize, rotatedSize, innerSize, watermarkSpots, watermarkSize, editedName } from './image-edit.js';
import { openImage, isHeic } from './heic.js';
import { outputType } from './images.js';
import { dropZone, saveAll, formatBytes } from './files.js';
import * as island from './island.js';

const $ = (id) => document.getElementById(id);
const KIND = { 'image-crop': 'crop', 'image-rotate': 'rotate', 'image-watermark': 'watermark' };
const SUFFIX = { crop: '-cropped', rotate: '-turned', watermark: '-marked' };
const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const PREVIEW = 900, MAX = 50;
let kind = 'crop', files = [], first = null, output = null, generation = 0;
// Settings shared by the preview and the saved files. The crop box is in
// fractions of the (turned) picture so it fits pictures of any size.
const state = { turns: 0, flipH: false, flipV: false, angle: 0, crop: { x: 0, y: 0, w: 1, h: 1 } };

export function showImageEdit(tool) {
  if (!tool) { generation++; return; }
  const next = KIND[tool.id] || 'crop';
  if (next !== kind) {
    // Each tool starts from the untouched picture.
    kind = next; output = null; $('imgedit-output').hidden = true;
    Object.assign(state, { turns: 0, flipH: false, flipV: false, angle: 0 });
    $('imgedit-angle').value = 0; $('imgedit-angle-value').textContent = '0°';
    applyAspect();
  }
  $('imgedit-title').textContent = tool.title;
  $('imgedit-description').textContent = tool.description;
  for (const el of document.querySelectorAll('#imgedit-options [data-edit]')) el.hidden = el.dataset.edit !== kind;
  $('imgedit-run').textContent = { crop: 'Crop and save', rotate: 'Turn and save', watermark: 'Add watermark and save' }[kind];
  $('imgedit-canvas').classList.toggle('cropping', kind === 'crop');
  if (first) draw();
}

function fail(message) { $('imgedit-error').textContent = message || ''; $('imgedit-error').hidden = !message; }

export async function loadImageEdit(list) {
  fail('');
  const images = list.filter((f) => /^image\//.test(f.type) || isHeic(f) || /\.(jpe?g|png|webp|gif|bmp|avif)$/i.test(f.name));
  if (!images.length) { fail('Choose pictures: JPG, PNG, WebP, GIF, BMP, AVIF or HEIC.'); return; }
  const version = ++generation;
  try {
    const bitmap = await openImage(images[0]);
    if (version !== generation) { bitmap.close(); return; }
    first?.bitmap.close();
    first = { bitmap, scale: Math.min(1, PREVIEW / Math.max(bitmap.width, bitmap.height)) };
  } catch { fail('Couldn’t read ' + images[0].name + '.'); return; }
  files = images.slice(0, MAX);
  Object.assign(state, { turns: 0, flipH: false, flipV: false, angle: 0, crop: { x: 0, y: 0, w: 1, h: 1 } });
  $('imgedit-angle').value = 0; $('imgedit-angle-value').textContent = '0°';
  applyAspect();
  $('imgedit-stage').hidden = $('imgedit-options').hidden = $('imgedit-run-row').hidden = false;
  $('imgedit-output').hidden = true;
  $('imgedit-pick').textContent = 'Choose different images';
  $('imgedit-count').textContent = files.length > 1 ? 'Showing ' + images[0].name + '. The same change goes on all ' + files.length + ' images.' : images[0].name;
  if (images.length > MAX) fail('Only the first ' + MAX + ' images were added.');
  draw();
}

// ---------- Drawing ----------

// The picture turned, flipped and straightened, at `scale`, on a new canvas.
function oriented(bitmap, scale, fill) {
  const base = turnedSize(bitmap.width * scale, bitmap.height * scale, state.turns);
  const size = state.angle ? (trim() ? innerSize(base.width, base.height, state.angle) : rotatedSize(base.width, base.height, state.angle)) : { width: Math.round(base.width), height: Math.round(base.height) };
  const canvas = new OffscreenCanvas(Math.max(1, size.width), Math.max(1, size.height)), c = canvas.getContext('2d');
  if (fill) { c.fillStyle = fill; c.fillRect(0, 0, canvas.width, canvas.height); }
  c.imageSmoothingQuality = 'high';
  c.translate(canvas.width / 2, canvas.height / 2);
  c.rotate((state.turns * 90 + state.angle) * Math.PI / 180);
  c.scale(state.flipH ? -1 : 1, state.flipV ? -1 : 1);
  c.drawImage(bitmap, -bitmap.width * scale / 2, -bitmap.height * scale / 2, bitmap.width * scale, bitmap.height * scale);
  return canvas;
}
const trim = () => $('imgedit-trim').checked;

function cropped(canvas) {
  const { x, y, w, h } = state.crop;
  const sx = Math.round(x * canvas.width), sy = Math.round(y * canvas.height);
  const sw = Math.max(1, Math.round(w * canvas.width)), sh = Math.max(1, Math.round(h * canvas.height));
  if (sx === 0 && sy === 0 && sw === canvas.width && sh === canvas.height) return canvas;
  const out = new OffscreenCanvas(sw, sh);
  out.getContext('2d').drawImage(canvas, sx, sy, sw, sh, 0, 0, sw, sh);
  return out;
}

function watermark(canvas) {
  const text = $('imgedit-text').value.trim();
  if (!text) return canvas;
  const c = canvas.getContext('2d'), where = $('imgedit-where').value, colour = $('imgedit-colour').value;
  const size = watermarkSize(canvas.width, canvas.height, $('imgedit-size').value, where);
  c.font = '600 ' + size + 'px system-ui, "Segoe UI", Roboto, sans-serif';
  c.textAlign = 'center'; c.textBaseline = 'middle';
  const tw = c.measureText(text).width, th = size;
  c.globalAlpha = Number($('imgedit-opacity').value) / 100;
  for (const spot of watermarkSpots(canvas.width, canvas.height, tw, th, where)) {
    c.save(); c.translate(spot.x, spot.y); c.rotate(spot.angle);
    // A faint outline in the other colour keeps it readable on busy photos.
    c.lineWidth = Math.max(1, size / 14); c.strokeStyle = colour === '#ffffff' ? 'rgba(0,0,0,.35)' : 'rgba(255,255,255,.35)';
    c.strokeText(text, 0, 0); c.fillStyle = colour; c.fillText(text, 0, 0);
    c.restore();
  }
  c.globalAlpha = 1;
  return canvas;
}

// Everything but the crop is applied in the preview; the crop shows as a box.
function draw() {
  if (!first) return;
  const view = $('imgedit-canvas');
  let canvas = oriented(first.bitmap, first.scale);
  if (kind !== 'crop') canvas = cropped(canvas);
  if (kind === 'watermark') canvas = watermark(canvas);
  view.width = canvas.width; view.height = canvas.height;
  const c = view.getContext('2d');
  c.clearRect(0, 0, view.width, view.height);
  c.drawImage(canvas, 0, 0);
  if (kind !== 'crop') return;
  const { x, y, w, h } = box();
  c.fillStyle = 'rgba(0,0,0,.45)';
  c.beginPath(); c.rect(0, 0, view.width, view.height); c.rect(x, y, w, h); c.fill('evenodd');
  c.strokeStyle = '#fff'; c.lineWidth = 2; c.strokeRect(x + 1, y + 1, w - 2, h - 2);
  // Thirds help line up a horizon.
  c.strokeStyle = 'rgba(255,255,255,.5)'; c.lineWidth = 1; c.beginPath();
  for (const t of [1 / 3, 2 / 3]) { c.moveTo(x + w * t, y); c.lineTo(x + w * t, y + h); c.moveTo(x, y + h * t); c.lineTo(x + w, y + h * t); }
  c.stroke();
  const r = handle();
  c.fillStyle = '#fff';
  for (const [hx, hy] of [[x, y], [x + w, y], [x + w, y + h], [x, y + h]]) c.fillRect(hx - r / 2, hy - r / 2, r, r);
}

// The crop box in preview pixels, and back.
const box = () => { const v = $('imgedit-canvas'); return { x: state.crop.x * v.width, y: state.crop.y * v.height, w: state.crop.w * v.width, h: state.crop.h * v.height }; };
const setBox = (b) => { const v = $('imgedit-canvas'); state.crop = { x: b.x / v.width, y: b.y / v.height, w: b.w / v.width, h: b.h / v.height }; };
const handle = () => { const v = $('imgedit-canvas'); return Math.max(10, 16 * v.width / (v.getBoundingClientRect().width || v.width)); };
const ratio = () => ASPECTS[$('imgedit-aspect').value] || 0;

function applyAspect() {
  if (!first) return;
  const v = $('imgedit-canvas'), base = oriented(first.bitmap, first.scale);
  v.width = base.width; v.height = base.height;
  setBox(aspectBox(v.width, v.height, ratio()));
}

// ---------- Crop dragging ----------

let drag = null;
const at = (event) => { const v = $('imgedit-canvas'), r = v.getBoundingClientRect(); return [(event.clientX - r.left) * v.width / r.width, (event.clientY - r.top) * v.height / r.height]; };
$('imgedit-canvas').addEventListener('pointerdown', (event) => {
  if (kind !== 'crop' || !first) return;
  const [px, py] = at(event), b = box(), reach = handle() * 1.5;
  const corners = [[b.x, b.y], [b.x + b.w, b.y], [b.x + b.w, b.y + b.h], [b.x, b.y + b.h]];
  const corner = corners.findIndex(([cx, cy]) => Math.hypot(cx - px, cy - py) <= reach);
  if (corner >= 0) drag = { corner, anchor: corners[(corner + 2) % 4] };
  else if (px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h) drag = { move: true, dx: px - b.x, dy: py - b.y };
  else drag = { corner: 2, anchor: [px, py] }; // drag out a new box
  $('imgedit-canvas').setPointerCapture(event.pointerId); event.preventDefault();
});
$('imgedit-canvas').addEventListener('pointermove', (event) => {
  if (!drag) return;
  const v = $('imgedit-canvas'), [px, py] = at(event), b = box(), shape = ratio();
  if (drag.move) setBox(clampBox({ x: px - drag.dx, y: py - drag.dy, w: b.w, h: b.h }, v.width, v.height));
  else {
    const [ax, ay] = drag.anchor;
    let w = Math.abs(px - ax), h = Math.abs(py - ay);
    if (shape) { if (w / h > shape) h = w / shape; else w = h * shape; }
    // Keep the box inside the picture without letting it change shape.
    const room = { w: px < ax ? ax : v.width - ax, h: py < ay ? ay : v.height - ay };
    const fit = Math.min(1, room.w / w, room.h / h); w *= fit; h *= fit;
    setBox(clampBox({ x: px < ax ? ax - w : ax, y: py < ay ? ay - h : ay, w, h }, v.width, v.height, shape));
  }
  draw();
});
const endDrag = () => { drag = null; };
$('imgedit-canvas').addEventListener('pointerup', endDrag);
$('imgedit-canvas').addEventListener('pointercancel', endDrag);

// ---------- Saving ----------

async function run() {
  if (!files.length) return;
  const version = ++generation, format = $('imgedit-format').value;
  fail(''); $('imgedit-output').hidden = true; $('imgedit-run').disabled = true;
  const label = $('imgedit-run').textContent, done = [], failed = [];
  try {
    for (const [n, file] of files.entries()) {
      $('imgedit-run').textContent = 'Image ' + (n + 1) + ' of ' + files.length + '…';
      try {
        const type = outputType(isHeic(file) ? 'image/heic' : file.type, format);
        const bitmap = await openImage(file);
        let canvas = cropped(oriented(bitmap, 1, type === 'image/jpeg' ? '#fff' : null));
        bitmap.close();
        if (kind === 'watermark') canvas = watermark(canvas);
        const blob = await canvas.convertToBlob({ type, quality: 0.92 });
        done.push({ blob, name: editedName(file.name, SUFFIX[kind], EXT[blob.type] || 'png') });
      } catch { failed.push(file.name); }
      if (version !== generation) return;
    }
    if (!done.length) throw new Error('None of the images could be read.');
    output = await saveAll(done, 'whitewash-images.zip');
    const bytes = done.reduce((sum, item) => sum + item.blob.size, 0);
    $('imgedit-summary').textContent = (done.length === 1 ? 'Saved ' + done[0].name : 'Saved ' + done.length + ' images in a ZIP') + ' · ' + formatBytes(bytes) + (failed.length ? ' · skipped ' + failed.join(', ') : '');
    $('imgedit-output').hidden = false;
  } catch (error) { if (version === generation) fail(error.message); }
  finally { $('imgedit-run').disabled = false; $('imgedit-run').textContent = label; }
}

const turn = (by) => { state.turns = (state.turns + by + 4) % 4; applyAspect(); draw(); };
$('imgedit-left').addEventListener('click', () => turn(-1));
$('imgedit-right').addEventListener('click', () => turn(1));
$('imgedit-fliph').addEventListener('click', () => { state.flipH = !state.flipH; draw(); });
$('imgedit-flipv').addEventListener('click', () => { state.flipV = !state.flipV; draw(); });
$('imgedit-angle').addEventListener('input', () => { state.angle = Number($('imgedit-angle').value); $('imgedit-angle-value').textContent = state.angle.toFixed(1).replace(/\.0$/, '') + '°'; draw(); });
$('imgedit-trim').addEventListener('change', draw);
$('imgedit-aspect').addEventListener('change', () => { applyAspect(); draw(); });
for (const id of ['imgedit-text', 'imgedit-where', 'imgedit-size', 'imgedit-colour', 'imgedit-opacity']) $(id).addEventListener('input', draw);
$('imgedit-pick').addEventListener('click', () => $('imgedit-input').click());
$('imgedit-input').addEventListener('change', () => { const list = [...$('imgedit-input').files]; $('imgedit-input').value = ''; if (list.length) loadImageEdit(list); });
$('imgedit-run').addEventListener('click', run);
$('imgedit-download').addEventListener('click', () => output && island.saveBlob(output.blob, output.name));
dropZone($('imgedit-view'), loadImageEdit);
