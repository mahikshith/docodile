// The invoice as it will print, drawn live beside the form. Tapping a part of
// the paper opens that part of the form (invoice-pdf.js says where each part is).
import * as libs from './libs.js';
import { invoicePdf } from './invoice-pdf.js';
import { el, note } from './kit.js';
import { note as log } from './log.js';

const SHOWN = 4, NAMES = { from: 'your details', to: 'the customer', details: 'number and dates', lines: 'the lines', money: 'tax and discount', words: 'notes and terms', pay: 'how to pay', look: 'the logo', photos: 'the photos' };
export async function pagesOf(bytes, scale, count = SHOWN) {
  const { renderPages, pageCount } = await import('./conv-pdf.js'), total = await pageCount(bytes.slice());
  const { images } = await renderPages(bytes.slice(), { scale, type: 'image/png', pages: Array.from({ length: Math.min(total, count) }, (_, i) => i + 1) });
  return { images, total };
}
export function paper({ get, onPart, extra = null, first = null }) {
  const node = el('div', { class: 'paper', 'aria-label': 'Preview' }, first ? el('div', { class: 'paper-page' }, first) : el('p', { class: 'paper-wait' }, 'Drawing the preview…')), urls = [];
  let run = 0, timer = 0, busy = false, again = false;
  async function draw() {
    if (busy) { again = true; return; }
    busy = true; again = false;
    const mine = ++run;
    try {
      const inv = get(), { bytes, areas } = await invoicePdf(inv, libs), wide = Math.min(2.4, Math.max(1.3, (node.clientWidth || 500) / 595 * Math.min(2.2, devicePixelRatio || 1)));
      const { images, total } = await pagesOf(bytes, wide);
      if (mine !== run || !node.isConnected) return;
      const old = urls.splice(0);
      const pages = images.map((p, i) => {
        const url = URL.createObjectURL(p.blob); urls.push(url);
        const img = el('img', { src: url, alt: 'Page ' + p.page + ' as it will print', width: p.width, height: p.height }), sheet = el('div', { class: 'paper-page' }, img);
        for (const a of areas.filter((x) => x.page === i && NAMES[x.part])) {
          const spot = el('button', { type: 'button', class: 'paper-spot', 'aria-label': 'Change ' + NAMES[a.part], title: 'Change ' + NAMES[a.part], tabindex: -1, onclick: () => onPart?.(a.part) });
          Object.assign(spot.style, { left: a.x * 100 + '%', top: a.y * 100 + '%', width: a.w * 100 + '%', height: a.h * 100 + '%' });
          sheet.append(spot);
        }
        return sheet;
      });
      node.replaceChildren(...pages, ...(total > SHOWN ? [note(total + ' pages. The first ' + SHOWN + ' are shown; the file has them all.')] : []), ...(extra ? [extra()].filter(Boolean) : []));
      setTimeout(() => old.forEach((u) => URL.revokeObjectURL(u)), 1000);
    } catch (error) {
      log('error', 'The preview could not be drawn: ' + error.message);
      if (mine === run) { node.querySelector('.note-bad')?.remove(); node.prepend(note(navigator.onLine === false ? 'You are offline and the PDF engine isn’t on this device yet. Your invoice is still saved.' : 'The preview couldn’t be drawn. Your invoice is still saved.', true)); }
    } finally { busy = false; if (again) draw(); }
  }
  return { node, draw, soon: (wait = 300) => { clearTimeout(timer); timer = setTimeout(draw, wait); }, stop: () => { clearTimeout(timer); run++; again = false; urls.forEach((u) => URL.revokeObjectURL(u)); } };
}
// Small pictures of the same invoice in each look, for the gallery.
const thumbs = new Map();
export async function thumbnail(inv) {
  const { logo, signatureImage, ...rest } = inv, key = JSON.stringify([rest, logo?.data.length || 0]);
  if (!thumbs.has(key)) {
    if (thumbs.size > 60) { const [old, url] = thumbs.entries().next().value; thumbs.delete(old); URL.revokeObjectURL(url); }
    const { bytes } = await invoicePdf({ ...inv, lines: inv.lines.slice(0, 6) }, libs), { images } = await pagesOf(bytes, 0.45, 1);
    thumbs.set(key, URL.createObjectURL(images[0].blob));
  }
  return thumbs.get(key);
}
