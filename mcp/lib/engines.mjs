// The site's engines, loaded from website/dist as they are. Before the first
// one is imported, the browser loader (libs.js) is swapped for node-libs.mjs
// and the two browser XML classes the readers need are lent for Node.
// Everything here takes bytes or values and returns bytes or values: which
// files may be read or written is decided in sandbox.mjs.
import { register } from 'node:module';
import { DOMParser, XMLSerializer } from './dom.mjs';
import { installGuard, guardedFetch, lookupAllowed, NetworkRefused } from './network.mjs';
import { DIST } from './dist.mjs';

export { DIST };
register(new URL('./hooks.mjs', import.meta.url), { data: { target: new URL('./node-libs.mjs', import.meta.url).href, browserLibs: new URL('libs.js', DIST).href } });
globalThis.DOMParser ||= DOMParser;
globalThis.XMLSerializer ||= XMLSerializer;
installGuard();

const site = (file) => import(new URL(file, DIST).href);
export const libs = () => import('./node-libs.mjs');

// Errors from code that reached for a browser feature become one plain sentence.
export class SiteOnly extends Error {}
export async function engine(job) {
  try { return await job(); } catch (error) {
    if (error instanceof ReferenceError || /needs a browser|document is not defined|OffscreenCanvas|createImageBitmap|Image is not defined/.test(String(error?.message))) {
      throw new SiteOnly('Part of this job needs a browser (pictures, scanned pages or sound). Use it on the Docodile website for now.');
    }
    throw error;
  }
}

// ---------- Conversions ----------
// Routes that need a canvas, Web Workers or browser codecs stay on the site.
const PICTURES = ['jpg', 'png', 'webp', 'gif', 'bmp', 'avif', 'heic', 'svg', 'tiff', 'ico'];
export async function conversions() {
  const c = await site('convert.js');
  const siteOnlyFrom = (from) => PICTURES.includes(from) || c.FAMILY(from) !== null || from === 'cbz';
  const routes = {};
  const siteOnly = {};
  for (const from of Object.keys(c.FORMATS)) {
    const all = c.targets(from);
    if (!all.length) continue;
    const here = siteOnlyFrom(from) ? [] : all.filter((to) => !PICTURES.includes(to) && !(from === 'pdf' && (to === 'pptx' || to === 'cbz')));
    if (here.length) routes[from] = here;
    const away = all.filter((to) => !here.includes(to));
    if (away.length) siteOnly[from] = away;
  }
  return { routes, siteOnly, formats: c.FORMATS, detect: c.detectFormat };
}

export async function convert(bytes, name, to) {
  const { routes, formats, detect } = await conversions();
  const file = new File([bytes], name);
  const from = detect(file);
  if (!from) throw new Error('This file type isn’t recognised. Use list_conversions to see what can be read.');
  if (!routes[from]?.includes(to)) {
    throw new Error((formats[from]?.label || from) + ' to ' + (formats[to]?.label || to) + (routes[from] ? ' isn’t available here. From ' + formats[from].label + ' you can make: ' + routes[from].join(', ') + '.' : ' needs a browser. Use the Docodile website for it.'));
  }
  const [{ convertFile }, L] = await Promise.all([site('convert.js'), libs()]);
  L.takeMissed();
  const out = await engine(() => convertFile(file, to));
  const missed = L.takeMissed();
  const files = await Promise.all(out.map(async (o) => ({ name: o.name, bytes: new Uint8Array(await o.blob.arrayBuffer()) })));
  const warnings = missed.length ? [missed.length + ' character' + (missed.length === 1 ? '' : 's') + ' (' + missed.slice(0, 8).join(' ') + (missed.length > 8 ? ' …' : '') + ') can’t be drawn with the PDF fonts here and show as "?". The Docodile website draws them; or convert to DOCX instead.'] : [];
  return { files, warnings };
}

export async function extractText(bytes, name) {
  const c = await site('convert.js');
  const file = new File([bytes], name);
  if (!c.DOCUMENT_FORMATS.includes(c.detectFormat(file))) throw new Error('Text can be taken from ' + c.DOCUMENT_FORMATS.join(', ') + ' files.');
  return engine(() => c.extractText(file));
}

// ---------- PDF ----------
const pdf = () => site('conv-pdf.js');
const pdfPages = () => site('conv-pdf-pages.js');

export async function pdfInfo(bytes) {
  const [p, more] = await Promise.all([pdf(), pdfPages()]);
  const doc = await p.openPdf(bytes);
  const sizes = doc.getPages().map((page) => { const { width, height } = page.getSize(); return { width: Math.round(width), height: Math.round(height) }; });
  const details = await more.readDetails(bytes);
  const { items } = await p.scanPdf(bytes);
  return { pages: doc.getPageCount(), details, hidden: items.map((i) => ({ label: i.label, detail: i.detail })), firstPageSize: sizes[0] || null, mixedSizes: new Set(sizes.map((s) => s.width + 'x' + s.height)).size > 1 };
}

export const mergePdfs = async (list) => (await pdf()).merge(list);

export async function pickPages(bytes, ranges) {
  const p = await pdf();
  const count = await p.pageCount(bytes);
  const indices = p.parseRanges(ranges, count);
  return { bytes: await p.pickPages(bytes, indices), pages: indices.map((i) => i + 1), count };
}

export async function splitPdf(bytes, { every, ranges }) {
  const [p, more] = await Promise.all([pdf(), pdfPages()]);
  const count = await p.pageCount(bytes);
  if (ranges) return more.splitGroups(bytes, more.rangeGroups(ranges, count));
  return more.splitChunks(bytes, every || 1);
}

export const wipePdf = async (bytes) => (await pdf()).wipePdf(bytes);

// ---------- Invoices ----------
const PER_PAGE = (i) => ({ str: i.str, x: i.transform[4], y: i.transform[5], size: Math.hypot(i.transform[2], i.transform[3]) || i.height, width: i.width });
const EINVOICE_NAMES = ['factur-x.xml', 'zugferd-invoice.xml', 'xrechnung.xml', 'zugferd.xml'];

// One invoice from a PDF, a text file or an e-invoice XML: { fields, lines, checks, status, via }.
export async function readInvoice(bytes, name, { dates = 'auto' } = {}) {
  const [read, e] = await Promise.all([site('invoice-read.js'), site('einvoice.js')]);
  const ext = (name.split('.').pop() || '').toLowerCase();
  if (ext === 'xml') {
    const got = e.readEinvoice(bytes);
    if (!got) throw new Error('This XML isn’t an e-invoice (UBL or CII).');
    return { ...got, via: 'e-invoice' };
  }
  let pages;
  if (ext === 'txt') pages = new TextDecoder().decode(bytes).split('\f').map(read.rowsFromText);
  else if (ext === 'pdf') {
    const p = await pdf();
    // A ZUGFeRD or Factur-X PDF carries the invoice as data: that wins over the printed page.
    const files = await p.pdfAttachments(bytes.slice()).catch(() => []);
    const known = (f) => EINVOICE_NAMES.includes(f.name.toLowerCase());
    for (const f of [...files.filter(known), ...files.filter((f) => !known(f) && /\.xml$/i.test(f.name))]) {
      const got = f.bytes.length <= 30_000_000 ? e.readEinvoice(f.bytes) : null;
      if (got) return { ...got, via: 'e-invoice inside the PDF' };
    }
    const doc = await p.loadForReading(bytes.slice());
    pages = [];
    let letters = 0;
    try {
      for (let n = 1; n <= doc.numPages; n++) {
        const page = await doc.getPage(n), view = page.getViewport({ scale: 1 }), content = await page.getTextContent();
        const items = content.items.filter((i) => 'str' in i).map(PER_PAGE);
        letters += items.reduce((m, i) => m + i.str.trim().length, 0);
        pages.push(read.rowsFromItems(items, { width: view.width, height: view.height }));
        page.cleanup();
      }
    } finally { await doc.destroy(); }
    if (letters < 40 * Math.min(pages.length, 3)) throw new SiteOnly('This PDF has no text to read, so it is probably a scan. Scans need the browser for now: use Read invoices on the Docodile website.');
  } else throw new SiteOnly('Read invoices from PDF, TXT or XML here. Photos of invoices need the browser for now.');
  return { ...read.readInvoice(pages, { dates }), via: 'text' };
}

export async function invoicesWorkbook(results, layout = 'book') {
  const [read, data] = await Promise.all([site('invoice-read.js'), site('conv-data.js')]);
  const books = read.invoiceBooks(results, layout);
  return Promise.all(books.map(async (b) => ({ name: b.name, bytes: await data.writeXlsx({ sheets: b.sheets }) })));
}

export async function invoiceKinds() { return (await site('invoice-model.js')).KINDS.map((k) => k.id); }
export async function einvoiceFormats() { return (await site('einvoice.js')).FORMATS.map((f) => ({ id: f.id, name: f.name, note: f.note })); }

// The invoice as a PDF, and the e-invoice too when a format is asked for.
// { pdf: { name, bytes, pages }, xml?: { name, text }, hybrid: bool, problems: [], totals }
export async function makeInvoice(raw, { format } = {}) {
  const [model, draw, e, L] = await Promise.all([site('invoice-model.js'), site('invoice-pdf.js'), site('einvoice.js'), libs()]);
  let inv = model.normalize(raw);
  const t = model.totals(inv), unit = 10 ** t.decimals;
  const base = (model.kindOf(inv).name + ' ' + (inv.number || '')).trim().replace(/[^\p{L}\p{N}.\- ]+/gu, '-');
  const out = { problems: [], hybrid: false, totals: { subtotal: t.subtotal / unit, tax: t.tax / unit, total: t.total / unit, currency: t.currency } };
  if (format) {
    if (!e.FORMATS.some((f) => f.id === format)) throw new Error('Unknown e-invoice format. Use one of: ' + e.FORMATS.map((f) => f.id).join(', '));
    const filled = e.prefillEinvoice({ ...inv, einvoice: { ...(inv.einvoice || {}), format } });
    inv = model.normalize({ ...inv, einvoice: { ...filled.einvoice, format }, pay: filled.pay });
    const got = e.einvoiceXml(inv);
    out.problems = got.problems.map((p) => p.text);
    if (!got.problems.length) {
      if (e.formatOf(format).hybrid) {
        const made = await draw.invoicePdf(inv, L, { hybrid: { xml: got.xml, date: inv.date } });
        out.pdf = { name: got.name, bytes: made.bytes, pages: made.pages };
        out.hybrid = true;
        return out;
      }
      out.xml = { name: got.name, text: got.xml };
    }
  }
  const made = await draw.invoicePdf(inv, L);
  out.pdf = { name: base + '.pdf', bytes: made.bytes, pages: made.pages };
  return out;
}

// ---------- Citations ----------
export async function citationStyles() { return (await site('cite-styles.js')).STYLES; }

const markdownOf = (runs) => runs.map((r) => { const t = r.text.replace(/([*_\\`[\]])/g, '\\$1'); return r.italic && t.trim() ? '*' + t + '*' : r.sup ? '^' + t + '^' : t; }).join('');

// records: CSL-like objects; text: references typed or pasted, one per line or paragraph.
export async function formatCitations({ records = [], text = '', lookup = [] }, style) {
  const [S, P] = await Promise.all([site('cite-styles.js'), site('cite-parse.js')]);
  if (!S.STYLE_IDS.includes(style)) throw new Error('Unknown style. Use one of: ' + S.STYLE_IDS.join(', '));
  const list = [...records];
  const unsure = [];
  if (text && text.trim()) {
    const got = P.parseReferences(text);
    got.records.forEach((r, i) => { list.push(r); if (got.unsure[i]?.length) unsure.push({ title: r.title || '', check: got.unsure[i] }); });
  }
  const looked = [];
  if (lookup.length) {
    if (!lookupAllowed()) throw new NetworkRefused('Online lookup is off, so nothing was sent anywhere. Give the reference’s details instead, or start the server with DOCODILE_ALLOW_LOOKUP=1 to look up DOIs and ISBNs (it asks api.crossref.org, api.datacite.org and openlibrary.org).');
    const L = await site('cite-lookup.js');
    for (const id of lookup.slice(0, 20)) {
      const kind = L.cleanIsbn(id) ? 'isbn' : 'doi';
      const got = kind === 'isbn' ? await L.lookupIsbn(id, { fetch: guardedFetch }) : await L.lookupDoi(id, { fetch: guardedFetch });
      looked.push({ id, found: !!got.ok, source: got.source || '', message: L.lookupMessage(got, kind) });
      if (got.ok) list.push(got.record);
    }
  }
  const entries = S.formatList(list, style).map((e) => ({
    text: (e.label ? e.label + ' ' : '') + S.plainText(e.runs),
    markdown: (e.label ? e.label + ' ' : '') + markdownOf(e.runs),
    inText: S.plainText(S.inText(e.record, style, { context: e.context })),
  }));
  return { style: S.styleName(style), heading: S.listTitle(style), entries, list: S.listText(list, style), unsure, looked };
}

// ---------- Data and dev tools ----------
export async function convertData(text, from, to) {
  const [struct, data] = await Promise.all([site('conv-struct.js'), site('conv-data.js')]);
  if (from === 'auto') from = struct.guessFormat(text);
  return { from, text: await struct.convertText(text, from, to, { data, DOMParser: globalThis.DOMParser }) };
}

export async function hashBytes(bytes, algorithm) {
  const d = await site('dev-tools.js');
  if (!d.HASHES.includes(algorithm)) throw new Error('Use one of: ' + d.HASHES.join(', '));
  return d.hash(algorithm, bytes);
}
