// PDF → JSON: everything a script might want from a PDF, in one file.
// Details, page labels, bookmarks, form fields, and for each page its size,
// text (as lines with position, size and font) and links. Positions are in
// PDF points from the top-left corner of the page.
import * as libs from './libs.js';
import { loadForReading } from './conv-pdf.js';
import { extractPage, lineText } from './pdf-extract.js';

const r1 = (n) => Math.round(n * 10) / 10;

// Plain JSON shapes for one page from extractPage's lines and pdf.js annotations.
export function pageJson(number, label, layout, annotations = [], view = null) {
  const lines = layout.lines.map((line) => {
    const text = lineText(line), first = line.spans[0] || {};
    const out = { text, x: r1(line.x), y: r1(line.y), width: r1(line.width), size: r1(line.size), font: (first.font || '').replace(/^[A-Z]{6}\+/, '') };
    if (line.spans.every((s) => s.b)) out.bold = true;
    if (line.spans.every((s) => s.i)) out.italic = true;
    if (line.angle) out.angle = line.angle;
    return out;
  }).filter((l) => l.text);
  const links = [];
  for (const a of annotations) {
    if (a.subtype !== 'Link' || !a.rect) continue;
    const [x1, y1, x2, y2] = view ? view.convertToViewportRectangle(a.rect) : a.rect;
    const box = { x: r1(Math.min(x1, x2)), y: r1(Math.min(y1, y2)), width: r1(Math.abs(x2 - x1)), height: r1(Math.abs(y2 - y1)) };
    if (a.url) links.push({ url: a.url, ...box });
    else if (a.dest) links.push({ toPage: typeof a.toPage === 'number' ? a.toPage : null, ...box });
  }
  const page = { number, width: layout.width, height: layout.height, text: lines.map((l) => l.text).join('\n'), lines };
  if (label && label !== String(number)) page.label = label;
  if (links.length) page.links = links;
  return page;
}

export async function pdfToJson(bytes, { onPage } = {}) {
  const pages = await import('./conv-pdf-pages.js');
  const safe = async (fn, fallback) => { try { return await fn(); } catch { return fallback; } };
  const [details, outline, labels, fields] = await Promise.all([
    safe(() => pages.readDetails(bytes), {}), safe(() => pages.readOutline(bytes), []),
    safe(() => pages.readLabels(bytes), []), safe(() => pages.formFields(bytes), []),
  ]);
  const pdfjs = await libs.pdfjs();
  const doc = await loadForReading(bytes);
  const out = [];
  try {
    for (let n = 1; n <= doc.numPages; n++) {
      onPage?.(n, doc.numPages);
      const page = await doc.getPage(n);
      const layout = await extractPage(page, pdfjs, { images: false });
      const annotations = await page.getAnnotations({ intent: 'display' }).catch(() => []);
      // Internal links point at a page object; find its number.
      for (const a of annotations) if (a.dest && !a.url) a.toPage = await target(doc, a.dest);
      out.push(pageJson(n, labels.length ? pages.labelFor(n - 1, labels) : '', layout, annotations, page.getViewport({ scale: 1 })));
      page.cleanup();
    }
  } finally { await doc.destroy(); }
  const info = Object.fromEntries(Object.entries(details).filter(([, v]) => v));
  const result = { pageCount: out.length };
  if (Object.keys(info).length) result.details = info;
  if (outline.length) result.bookmarks = outline.map((m) => ({ title: m.title, page: m.page + 1, level: m.level }));
  if (fields.length) result.formFields = fields;
  result.pages = out;
  return JSON.stringify(result, null, 2) + '\n';
}

async function target(doc, dest) {
  try {
    const explicit = typeof dest === 'string' ? await doc.getDestination(dest) : dest;
    if (!Array.isArray(explicit) || !explicit[0]) return null;
    return typeof explicit[0] === 'number' ? explicit[0] + 1 : (await doc.getPageIndex(explicit[0])) + 1;
  } catch { return null; }
}
