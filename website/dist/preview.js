// A quick look at a file before or after converting it: documents as formatted
// text, PDFs as their first pages, tables as a grid, data and code as text.
import { detectFormat, readDocument, readTableOf, readText, DOCUMENT_FORMATS, IMAGE_FORMATS, TABLE_FORMATS, FORMATS } from './convert.js';
import { STRUCT_IN } from './conv-struct.js';

const MAX_ROWS = 100, MAX_LINES = 400, MAX_CHARS = 60_000;
let urls = [];
const url = (blob) => { const u = URL.createObjectURL(blob); urls.push(u); return u; };
const forget = () => { urls.forEach((u) => URL.revokeObjectURL(u)); urls = []; };

function pre(text) {
  const lines = text.split(/\r?\n/);
  const node = document.createElement('pre');
  node.className = 'preview-code';
  node.textContent = lines.slice(0, MAX_LINES).join('\n').slice(0, MAX_CHARS);
  return [node, lines.length > MAX_LINES ? 'First ' + MAX_LINES + ' of ' + lines.length.toLocaleString() + ' lines' : ''];
}

// Our own HTML writer escapes all text. Style attributes are dropped (the
// page's security policy blocks them anyway) and only web and mail links stay.
function fromHtml(html) {
  const doc = new DOMParser().parseFromString('<body>' + html.replace(/\sstyle="[^"]*"/g, '') + '</body>', 'text/html');
  for (const a of doc.querySelectorAll('a')) {
    if (!/^(https?:|mailto:)/i.test(a.getAttribute('href') || '')) a.removeAttribute('href');
    else { a.target = '_blank'; a.rel = 'noopener noreferrer'; }
  }
  for (const s of doc.querySelectorAll('script,iframe,object,embed,form,style,link,meta,base,svg,math')) s.remove();
  // Belt and braces: the security policy already blocks inline handlers.
  for (const el of doc.body.querySelectorAll('*')) for (const attr of [...el.attributes]) if (/^on/i.test(attr.name) || attr.name === 'srcdoc') el.removeAttribute(attr.name);
  const box = document.createElement('div'); box.className = 'preview-doc';
  box.append(...doc.body.childNodes);
  return box;
}

async function build(file) {
  const format = detectFormat(file);
  // A reference file (BibTeX, RIS) is plain text.
  if (!format && /\.(bib|bibtex|biblatex|ris)$/i.test(file.name || '')) return pre(await file.slice(0, 200000).text());
  if (!format) return [null, 'No preview for this kind of file.'];
  if (IMAGE_FORMATS.includes(format)) {
    const img = document.createElement('img'); img.className = 'preview-image'; img.alt = file.name; img.src = url(file);
    return [img, ''];
  }
  if (format === 'pdf') {
    const { renderPages } = await import('./conv-pdf.js');
    const bytes = new Uint8Array(await file.arrayBuffer());
    const first = await renderPages(bytes, { scale: 1.2, type: 'image/png', pages: [1] });
    const more = first.count > 1 ? (await renderPages(bytes, { scale: 1.2, type: 'image/png', pages: Array.from({ length: Math.min(2, first.count - 1) }, (_, i) => i + 2) })).images : [];
    const box = document.createElement('div'); box.className = 'preview-pages';
    box.append(...[...first.images, ...more].map((page) => { const img = document.createElement('img'); img.src = url(page.blob); img.alt = 'Page ' + page.page; return img; }));
    return [box, first.count > 3 ? 'First 3 of ' + first.count + ' pages' : ''];
  }
  if (STRUCT_IN.includes(format) || format === 'srt' || format === 'vtt') return pre(await readText(file));
  if (TABLE_FORMATS.includes(format)) {
    const table = await readTableOf(file, format);
    const sheet = table.sheets[0];
    const grid = document.createElement('table'); grid.className = 'preview-table';
    sheet.rows.slice(0, MAX_ROWS + 1).forEach((row, r) => {
      const tr = grid.insertRow();
      for (const value of row) { const cell = document.createElement(r ? 'td' : 'th'); cell.textContent = String(value ?? ''); tr.append(cell); }
    });
    const notes = [sheet.rows.length > MAX_ROWS + 1 ? 'First ' + MAX_ROWS + ' of ' + (sheet.rows.length - 1).toLocaleString() + ' rows' : '', table.sheets.length > 1 ? 'sheet 1 of ' + table.sheets.length : ''].filter(Boolean);
    const wrap = document.createElement('div'); wrap.className = 'preview-grid'; wrap.append(grid);
    return [wrap, notes.join(', ')];
  }
  if (DOCUMENT_FORMATS.includes(format)) {
    const { toHtmlBody } = await import('./conv-doc.js');
    const doc = await readDocument(file);
    const blocks = doc.blocks.slice(0, 400);
    return [fromHtml(toHtmlBody({ blocks }, { image: (b) => url(new Blob([b.bytes], { type: b.mime })) })), doc.blocks.length > 400 ? 'Beginning only' : ''];
  }
  return [null, 'No preview for ' + FORMATS[format].label + ' files.'];
}

// Fills `box` with a preview of `file`. Returns false when there's nothing to show.
export async function showPreview(box, file, { title = 'Preview' } = {}) {
  forget();
  const version = (box.dataset.version = String(Number(box.dataset.version || 0) + 1));
  const head = document.createElement('div'); head.className = 'preview-head';
  const label = document.createElement('strong'); label.textContent = title + ' · ' + file.name;
  const note = document.createElement('span'); note.className = 'preview-note'; note.textContent = 'Loading…';
  head.append(label, note);
  const body = document.createElement('div'); body.className = 'preview-body is-loading';
  box.replaceChildren(head, body);
  box.hidden = false;
  try {
    const [node, info] = await build(file);
    if (box.dataset.version !== version) return false;
    body.classList.remove('is-loading');
    if (!node) { box.hidden = true; return false; }
    body.replaceChildren(node);
    note.textContent = info;
    return true;
  } catch {
    if (box.dataset.version !== version) return false;
    box.hidden = true;
    return false;
  }
}

export function hidePreview(box) { forget(); box.hidden = true; box.replaceChildren(); box.dataset.version = String(Number(box.dataset.version || 0) + 1); }
