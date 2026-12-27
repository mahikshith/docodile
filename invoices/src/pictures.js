// Logos and signatures: shrunk to what a printed page needs, with a see-through background kept.
import { el, button, sheet, note } from './kit.js';
import { openImage } from './heic.js';

async function shrink(source, w, h, maxW, maxH, limit) {
  const k = Math.min(1, maxW / w, maxH / h), canvas = el('canvas', {});
  canvas.width = Math.max(1, Math.round(w * k)); canvas.height = Math.max(1, Math.round(h * k));
  const c = canvas.getContext('2d'); c.drawImage(source, 0, 0, canvas.width, canvas.height);
  let data = canvas.toDataURL('image/png');
  if (data.length > limit) { c.globalCompositeOperation = 'destination-over'; c.fillStyle = '#fff'; c.fillRect(0, 0, canvas.width, canvas.height); data = canvas.toDataURL('image/jpeg', 0.9); }
  return { data, width: canvas.width, height: canvas.height };
}
export async function pictureFrom(file, maxW = 600, maxH = 600) {
  let bmp;
  try {
    if (/svg/.test(file.type) || /\.svg$/i.test(file.name)) { const url = URL.createObjectURL(file); try { bmp = new Image(); bmp.src = url; await bmp.decode(); if (!bmp.naturalWidth) throw new Error('no size'); return await shrink(bmp, bmp.naturalWidth, bmp.naturalHeight, maxW, maxH, 600_000); } finally { URL.revokeObjectURL(url); } }
    bmp = await openImage(file);
    return await shrink(bmp, bmp.width, bmp.height, maxW, maxH, 600_000);
  } catch { throw new Error('That picture couldn’t be read. Use a PNG or JPG.'); }
}
// A photo of the job: sized for half a page across, on white, as a JPEG small enough that a dozen still make a light file.
export async function photoFrom(file) {
  let bmp;
  try { bmp = await openImage(file); } catch { throw new Error((file.name || 'A picture') + ' couldn’t be read. Use a PNG, JPG or HEIC.'); }
  const k = Math.min(1, 1300 / Math.max(bmp.width, bmp.height)), canvas = el('canvas', {});
  canvas.width = Math.max(1, Math.round(bmp.width * k)); canvas.height = Math.max(1, Math.round(bmp.height * k));
  const c = canvas.getContext('2d'); c.fillStyle = '#fff'; c.fillRect(0, 0, canvas.width, canvas.height); c.drawImage(bmp, 0, 0, canvas.width, canvas.height); bmp.close?.();
  let data = '';
  for (const quality of [0.82, 0.65, 0.45]) { data = canvas.toDataURL('image/jpeg', quality); if (data.length <= 700_000) break; }
  return { data, width: canvas.width, height: canvas.height, caption: '' };
}
// Draw a signature with a finger, a pen or the mouse.
export function signSheet(done) {
  const pad = el('canvas', { class: 'pad', width: 900, height: 320, 'aria-label': 'Draw your signature here' }), c = pad.getContext('2d'), said = el('div', {});
  let drawing = false, box = null;
  Object.assign(c, { lineWidth: 5, lineCap: 'round', lineJoin: 'round', strokeStyle: '#101418' });
  const at = (e) => { const r = pad.getBoundingClientRect(), p = [(e.clientX - r.left) * pad.width / (r.width || 1), (e.clientY - r.top) * pad.height / (r.height || 1)]; box = box ? [Math.min(box[0], p[0]), Math.min(box[1], p[1]), Math.max(box[2], p[0]), Math.max(box[3], p[1])] : [p[0], p[1], p[0], p[1]]; return p; };
  pad.addEventListener('pointerdown', (e) => { drawing = true; try { pad.setPointerCapture(e.pointerId); } catch { /* already lifted */ } const p = at(e); c.beginPath(); c.moveTo(...p); c.lineTo(...p); c.stroke(); e.preventDefault(); });
  pad.addEventListener('pointermove', (e) => { if (!drawing) return; for (const step of e.getCoalescedEvents?.() || [e]) c.lineTo(...at(step)); c.stroke(); e.preventDefault(); });
  for (const end of ['pointerup', 'pointercancel']) pad.addEventListener(end, () => { drawing = false; });
  sheet('Draw your signature', [pad, said], { foot: (close) => [button('Clear', () => { c.clearRect(0, 0, pad.width, pad.height); box = null; }), button('Use it', async () => {
    if (!box || box[2] - box[0] < 12 && box[3] - box[1] < 12) { said.replaceChildren(note('Draw your signature in the box first.', true)); return; }
    // Only the ink is kept, with a little room round it.
    const x = Math.max(0, box[0] - 8), y = Math.max(0, box[1] - 8), w = Math.min(pad.width, box[2] + 8) - x, h = Math.min(pad.height, box[3] + 8) - y, cut = el('canvas', { width: Math.ceil(w), height: Math.ceil(h) });
    cut.getContext('2d').drawImage(pad, -x, -y);
    done(await shrink(cut, cut.width, cut.height, 600, 200, 900_000)); close();
  }, { kind: 'main' })] });
}
