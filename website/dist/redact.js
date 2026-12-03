// Real redaction: find the words, cover them, and turn each touched page into
// a picture so the text under the box is gone, not just hidden. Pages with
// nothing to hide keep their text. Matching is pure and tested in Node; the
// drawing needs a browser canvas.
import * as libs from './libs.js';
import { loadForReading } from './conv-pdf.js';
import { mul } from './pdf-extract.js';

export const PATTERNS = {
  emails: /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}.-]+\.\p{L}{2,}/gu,
  // 7 or more digits with the usual separators, with or without a country code.
  phones: /(?:\+\d{1,3}[\s.-]?)?(?:\(\d{1,4}\)[\s.-]?)?\d[\d\s.-]{5,}\d/g,
  // Card, account and ID numbers: 6 or more digits, maybe split by spaces or dashes.
  numbers: /\b\d(?:[ -]?\d){5,}\b/g,
};

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Words people type: one per line or comma. Spaces inside a phrase match any gap.
export function termsFrom(text) {
  return [...new Set(String(text || '').split(/[\n,;]+/).map((t) => t.trim()).filter((t) => t.length >= 2))];
}

// Character ranges [start, end) in `text` that should be hidden.
export function findRanges(text, { terms = [], emails = false, phones = false, numbers = false } = {}) {
  const ranges = [];
  const add = (re) => { for (const m of text.matchAll(re)) if (m[0].length) ranges.push([m.index, m.index + m[0].length]); };
  for (const term of terms) add(new RegExp(escape(term).replace(/\s+/g, '\\s+'), 'giu'));
  if (emails) add(PATTERNS.emails);
  if (phones) for (const m of text.matchAll(PATTERNS.phones)) { if (m[0].replace(/\D/g, '').length >= 7) ranges.push([m.index, m.index + m[0].length]); }
  if (numbers) add(PATTERNS.numbers);
  ranges.sort((a, b) => a[0] - b[0]);
  const merged = [];
  for (const r of ranges) { const last = merged[merged.length - 1]; if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1]); else merged.push([...r]); }
  return merged;
}

// pdf.js text items (with `t`, their transform on the page at scale 1, y down)
// → boxes to paint, each four corners. A phrase can cross items on a line, so
// items that sit on one baseline are searched as one string.
// `measure(text, item)` gives a width for any run of text, so a box lands on
// the right letters in a proportional font; without it, every letter counts the same.
export function boxesFor(items, options, measure = (text) => text.length) {
  const lines = [];
  for (const item of items) {
    if (!item.str) continue;
    const line = lines.find((l) => Math.abs(l.t[5] - item.t[5]) < 2 && Math.abs(l.t[1] - item.t[1]) < 0.01 && Math.abs(l.t[0] - item.t[0]) < 0.01 * Math.abs(l.t[0] || 1) + 0.5);
    if (line) line.items.push(item); else lines.push({ t: item.t, items: [item] });
  }
  const boxes = [];
  let found = 0;
  for (const line of lines) {
    line.items.sort((a, b) => a.t[4] - b.t[4]);
    let text = '';
    const spans = line.items.map((item) => { if (text) text += ' '; const start = text.length; text += item.str; return { item, start, end: text.length }; });
    const ranges = findRanges(text, options);
    found += ranges.length;
    for (const [s, e] of ranges) {
      for (const { item, start, end } of spans) {
        const a = Math.max(s, start), b = Math.min(e, end);
        if (a >= b) continue;
        const t = item.t;
        const along = Math.hypot(t[0], t[1]) || 1, ux = t[0] / along, uy = t[1] / along;
        const size = Math.hypot(t[2], t[3]) || item.height || 10, vx = t[2] / size, vy = t[3] / size;
        // Width comes from pdf.js in page units along the baseline.
        const whole = measure(item.str, item) || len;
        const x0 = item.width * measure(item.str.slice(0, a - start), item) / whole, x1 = item.width * measure(item.str.slice(0, b - start), item) / whole;
        // A little padding so no stroke of a letter peeks out.
        const pad = size * 0.18, up = size * 0.98, down = size * 0.28;
        const at = (dx, dy) => [t[4] + ux * dx + vx * dy, t[5] + uy * dx + vy * dy];
        boxes.push([at(x0 - pad, -down), at(x1 + pad, -down), at(x1 + pad, up), at(x0 - pad, up)]);
      }
    }
  }
  return { boxes, found };
}

// The page's own font isn't at hand, so measure in its generic family
// (sans-serif, serif or monospace): close enough once the box has padding.
let ruler;
function measure(text, item) {
  ruler ||= new OffscreenCanvas(1, 1).getContext('2d');
  ruler.font = '100px ' + (/^(serif|sans-serif|monospace)$/.test(item.family) ? item.family : 'sans-serif');
  return ruler.measureText(text).width;
}

// The browser part: each page's text, its boxes, and new pages as pictures.
export async function redact(bytes, options, { scale = 2.5, onPage } = {}) {
  const { PDFDocument } = await libs.pdfLib();
  const doc = await loadForReading(bytes);
  const out = await PDFDocument.create({ updateMetadata: false });
  const source = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
  const pages = [], previews = [];
  let found = 0;
  for (let n = 1; n <= doc.numPages; n++) {
    onPage?.(n, doc.numPages);
    const page = await doc.getPage(n);
    const view = page.getViewport({ scale: 1 });
    const content = await page.getTextContent();
    const items = content.items.filter((i) => typeof i.str === 'string' && i.str).map((i) => ({ str: i.str, width: i.width, height: i.height, family: content.styles?.[i.fontName]?.fontFamily || 'sans-serif', t: mul(view.transform, i.transform) }));
    const { boxes, found: hits } = boxesFor(items, options, measure);
    if (!boxes.length) { const [copy] = await out.copyPages(source, [n - 1]); out.addPage(copy); page.cleanup(); continue; }
    found += hits;
    const big = page.getViewport({ scale });
    if (big.width * big.height > 40_000_000) throw new Error('Page ' + n + ' is too large to redact.');
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(big.width); canvas.height = Math.ceil(big.height);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport: big, background: '#ffffff' }).promise;
    ctx.fillStyle = '#000';
    for (const box of boxes) { ctx.beginPath(); box.forEach(([x, y], i) => (i ? ctx.lineTo : ctx.moveTo).call(ctx, x * scale, y * scale)); ctx.closePath(); ctx.fill(); }
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
    const image = await out.embedPng(new Uint8Array(await blob.arrayBuffer()));
    const added = out.addPage([view.width, view.height]);
    added.drawImage(image, { x: 0, y: 0, width: view.width, height: view.height });
    pages.push(n);
    if (previews.length < 6) previews.push({ page: n, blob });
    canvas.width = canvas.height = 0;
    page.cleanup();
  }
  await doc.destroy();
  return { bytes: await out.save({ useObjectStreams: false }), found, pages, previews };
}
