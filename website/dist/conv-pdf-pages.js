// More PDF page tools on pdf-lib: page order, blank pages, fronts and backs,
// margins, headers and footers, Bates numbers, letterheads, print layouts,
// page sizes, details, forms, markup and a safety clean. Each takes the PDF's
// bytes and returns new bytes; nothing here needs a browser.
import * as libs from './libs.js';
import { openPdf } from './conv-pdf.js';

const lib = () => libs.pdfLib();
async function fresh() { const { PDFDocument } = await lib(); return PDFDocument.create({ updateMetadata: false }); }
const save = (doc) => doc.save({ useObjectStreams: false });
const MM = 72 / 25.4;
export const SHEETS = { a4: [595.28, 841.89], letter: [612, 792] };

// pdf-lib can't embed a page with no content stream (a truly empty page),
// so give such pages an empty one first.
async function embeddable(doc) {
  const { PDFName } = await lib();
  for (const page of doc.getPages()) if (!page.node.get(PDFName.of('Contents'))) page.node.set(PDFName.of('Contents'), doc.context.register(doc.context.contentStream([])));
  return doc;
}

// Each page's size as it shows on screen, with its rotation applied.
function shownSize(page) {
  const { width, height } = page.getSize();
  return page.getRotation().angle % 180 ? { width: height, height: width } : { width, height };
}

export async function reversePages(bytes) {
  const src = await openPdf(bytes), out = await fresh();
  const pages = await out.copyPages(src, src.getPageIndices().reverse());
  for (const page of pages) out.addPage(page);
  return save(out);
}

// A blank page after each listed page (0 means before the first page).
export async function insertBlankPages(bytes, after) {
  const src = await openPdf(bytes), out = await fresh();
  const count = src.getPageCount();
  const spots = new Set(after.filter((n) => n >= 0 && n <= count));
  if (!spots.size) throw new Error('Say where the blank pages go, like 0 for the start or 3 for after page 3.');
  const pages = await out.copyPages(src, src.getPageIndices());
  const blank = (like) => { const { width, height } = shownSize(like); out.addPage([width, height]); };
  if (spots.has(0)) blank(pages[0]);
  pages.forEach((page, i) => { out.addPage(page); if (spots.has(i + 1)) blank(page); });
  return save(out);
}

// Fronts from one scan, backs from another: 1F, 1B, 2F, 2B… A one-sided
// scanner feeds the backs last page first, so they are reversed by default.
export async function interleave(fronts, backs, { reverseBacks = true } = {}) {
  const a = await openPdf(fronts), b = await openPdf(backs), out = await fresh();
  const pa = await out.copyPages(a, a.getPageIndices());
  let pb = await out.copyPages(b, b.getPageIndices());
  if (reverseBacks) pb = pb.reverse();
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) { if (pa[i]) out.addPage(pa[i]); if (pb[i]) out.addPage(pb[i]); }
  return save(out);
}

// Trims the same margin off every side, in millimetres, by setting the crop box.
export async function cropMargins(bytes, { top = 0, right = 0, bottom = 0, left = 0 } = {}) {
  const doc = await openPdf(bytes);
  for (const page of doc.getPages()) {
    const box = page.getCropBox();
    const [t, r, b, l] = [top, right, bottom, left].map((mm) => Math.max(0, Number(mm) || 0) * MM);
    const width = box.width - l - r, height = box.height - t - b;
    if (width < 36 || height < 36) throw new Error('Those margins would leave almost nothing of the page.');
    page.setCropBox(box.x + l, box.y + b, width, height);
    page.setTrimBox(box.x + l, box.y + b, width, height);
  }
  return save(doc);
}

// Text in one of six spots. {page}, {total}, {date} and {name} are filled in.
const SPOTS = ['top-left', 'top-center', 'top-right', 'bottom-left', 'bottom-center', 'bottom-right'];
async function stampText(bytes, label, { position = 'bottom-center', size = 10, from = 0, skipFirst = false } = {}) {
  const { StandardFonts, rgb } = await lib();
  if (!SPOTS.includes(position)) throw new Error('Unknown position.');
  const doc = await openPdf(bytes);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const pages = doc.getPages();
  const safe = (text) => Array.from(text).map((ch) => { try { font.encodeText(ch); return ch; } catch { return '?'; } }).join('');
  pages.forEach((page, i) => {
    if (skipFirst && i === 0) return;
    const text = safe(label(i, pages.length));
    if (!text) return;
    const box = page.getCropBox(), turn = page.getRotation().angle % 360;
    const w = font.widthOfTextAtSize(text, size);
    const { width, height } = turn % 180 ? { width: box.height, height: box.width } : box;
    const x = position.endsWith('left') ? 36 : position.endsWith('right') ? width - 36 - w : (width - w) / 2;
    const y = position.startsWith('top') ? height - 28 - size : 22;
    // Place the text so it reads upright on a rotated page.
    const at = turn === 90 ? { x: box.x + box.width - y, y: box.y + x } : turn === 180 ? { x: box.x + box.width - x, y: box.y + box.height - y } : turn === 270 ? { x: box.x + y, y: box.y + box.height - x } : { x: box.x + x, y: box.y + y };
    page.drawText(text, { ...at, size, font, color: rgb(0.25, 0.25, 0.25), rotate: { type: 'degrees', angle: turn } });
  });
  return save(doc);
}

export function fillTokens(template, { page, total, date = new Date(), name = '' }) {
  const day = date.toISOString().slice(0, 10);
  return String(template).replace(/\{page\}/gi, page).replace(/\{total\}/gi, total).replace(/\{date\}/gi, day).replace(/\{name\}/gi, name);
}

export async function headerFooter(bytes, text, { position = 'top-center', name = '', skipFirst = false } = {}) {
  if (!String(text).trim()) throw new Error('Type the header or footer text first.');
  const date = new Date();
  return stampText(bytes, (i, total) => fillTokens(text, { page: i + 1, total, date, name }), { position, skipFirst, size: 9.5 });
}

// Legal page stamps: ABC000001, ABC000002…
export async function batesNumbers(bytes, { prefix = '', start = 1, digits = 6, suffix = '', position = 'bottom-right' } = {}) {
  const first = Math.max(0, Math.floor(Number(start) || 0));
  return stampText(bytes, (i) => prefix + String(first + i).padStart(Math.min(12, Math.max(1, digits)), '0') + suffix, { position, size: 10 });
}

// The first page of a letterhead PDF goes under every page.
export async function overlay(bytes, letterhead, { over = false } = {}) {
  const { PDFName, PDFArray } = await lib();
  const doc = await openPdf(bytes), paper = await openPdf(letterhead);
  const [art] = await doc.embedPdf(paper, [0]);
  for (const page of doc.getPages()) {
    const box = page.getMediaBox();
    page.drawPage(art, { x: box.x, y: box.y, width: box.width, height: box.height });
    if (over) continue;
    // drawPage adds its stream last; move it first so the page sits on top.
    const contents = page.node.lookup(PDFName.of('Contents'));
    if (contents instanceof PDFArray && contents.size() > 1) {
      const added = contents.get(contents.size() - 1);
      contents.remove(contents.size() - 1);
      contents.insert(0, added);
    }
  }
  return save(doc);
}

// Several pages on one sheet, in reading order.
export async function pagesPerSheet(bytes, { per = 2, sheet = 'a4' } = {}) {
  if (![2, 4, 6, 9].includes(per)) throw new Error('Pick 2, 4, 6 or 9 pages per sheet.');
  const src = await embeddable(await openPdf(bytes)), out = await fresh();
  const embedded = await out.embedPages(src.getPages());
  const [cols, rows] = { 2: [2, 1], 4: [2, 2], 6: [3, 2], 9: [3, 3] }[per];
  // Two or six go on a landscape sheet, four or nine on a portrait one.
  const [sw, sh] = SHEETS[sheet] || SHEETS.a4;
  const [W, H] = cols > rows ? [sh, sw] : [sw, sh];
  const gap = 10, margin = 18, cw = (W - margin * 2 - gap * (cols - 1)) / cols, ch = (H - margin * 2 - gap * (rows - 1)) / rows;
  for (let i = 0; i < embedded.length; i += per) {
    const page = out.addPage([W, H]);
    embedded.slice(i, i + per).forEach((art, k) => {
      const col = k % cols, row = Math.floor(k / cols);
      const scale = Math.min(cw / art.width, ch / art.height);
      const w = art.width * scale, h = art.height * scale;
      page.drawPage(art, { x: margin + col * (cw + gap) + (cw - w) / 2, y: H - margin - (row + 1) * ch - row * gap + (ch - h) / 2, width: w, height: h });
    });
  }
  return save(out);
}

// Saddle-stitch booklet: print double-sided, flip on the short edge, fold.
export function bookletOrder(count) {
  const n = Math.ceil(count / 4) * 4, order = [];
  for (let i = 0; i < n / 2; i += 2) order.push([n - 1 - i, i], [i + 1, n - 2 - i]);
  return order.map((pair) => pair.map((p) => (p < count ? p : null)));
}
export async function booklet(bytes, { sheet = 'a4' } = {}) {
  const src = await embeddable(await openPdf(bytes)), out = await fresh();
  const embedded = await out.embedPages(src.getPages());
  const [sw, sh] = SHEETS[sheet] || SHEETS.a4;
  const W = sh, H = sw, half = W / 2;
  for (const pair of bookletOrder(embedded.length)) {
    const page = out.addPage([W, H]);
    pair.forEach((p, side) => {
      if (p === null) return;
      const art = embedded[p], scale = Math.min(half / art.width, H / art.height);
      const w = art.width * scale, h = art.height * scale;
      page.drawPage(art, { x: side * half + (half - w) / 2, y: (H - h) / 2, width: w, height: h });
    });
  }
  return save(out);
}

// Every page scaled onto A4 or Letter, centred, keeping its shape.
export async function fitPageSize(bytes, { sheet = 'a4' } = {}) {
  const src = await embeddable(await openPdf(bytes)), out = await fresh();
  const pages = src.getPages(), embedded = await out.embedPages(pages);
  const [sw, sh] = SHEETS[sheet] || SHEETS.a4;
  embedded.forEach((art, i) => {
    const { width, height } = shownSize(pages[i]);
    const [W, H] = width > height ? [sh, sw] : [sw, sh];
    const page = out.addPage([W, H]);
    const turn = pages[i].getRotation().angle % 360;
    const scale = Math.min(W / width, H / height), w = width * scale, h = height * scale;
    const x = (W - w) / 2, y = (H - h) / 2;
    if (!turn) page.drawPage(art, { x, y, width: w, height: h });
    else {
      // Embedded pages lose their rotation, so turn them while drawing.
      const at = turn === 90 ? { x, y: y + h } : turn === 180 ? { x: x + w, y: y + h } : { x: x + w, y };
      const [aw, ah] = turn % 180 ? [h, w] : [w, h];
      page.drawPage(art, { ...at, width: aw, height: ah, rotate: { type: 'degrees', angle: -turn } });
    }
  });
  return save(out);
}

// Title, author, subject and keywords. Empty fields are removed.
export async function readDetails(bytes) {
  const doc = await openPdf(bytes);
  return { title: doc.getTitle() || '', author: doc.getAuthor() || '', subject: doc.getSubject() || '', keywords: doc.getKeywords() || '' };
}
export async function setDetails(bytes, details) {
  const { PDFName } = await lib();
  const doc = await openPdf(bytes);
  const info = doc.getInfoDict();
  const set = { title: 'Title', author: 'Author', subject: 'Subject', keywords: 'Keywords' };
  for (const [key, name] of Object.entries(set)) {
    const value = String(details[key] ?? '').trim();
    if (!value) info.delete(PDFName.of(name));
    else if (key === 'title') doc.setTitle(value, { showInWindowTitleBar: true });
    else if (key === 'author') doc.setAuthor(value);
    else if (key === 'subject') doc.setSubject(value);
    else doc.setKeywords(value.split(/\s*[,;]\s*/).filter(Boolean));
  }
  // The XMP copy would otherwise keep the old values.
  doc.catalog.delete(PDFName.of('Metadata'));
  return save(doc);
}

// ---------- Forms ----------

// The bundled pdf-lib is minified, so field types come from instanceof.
async function kindOf() {
  const L = await lib();
  const kinds = [['TextField', L.PDFTextField], ['CheckBox', L.PDFCheckBox], ['Dropdown', L.PDFDropdown], ['OptionList', L.PDFOptionList], ['RadioGroup', L.PDFRadioGroup]];
  return (field) => kinds.find(([, type]) => field instanceof type)?.[0] || 'Other';
}

export async function formFields(bytes) {
  const doc = await openPdf(bytes), kindOfField = await kindOf();
  let form;
  try { form = doc.getForm(); } catch { return []; }
  return form.getFields().map((field) => {
    const kind = kindOfField(field);
    const out = { name: field.getName(), kind, readOnly: field.isReadOnly() };
    try {
      if (kind === 'TextField') { out.value = field.getText() || ''; out.multiline = field.isMultiline(); }
      else if (kind === 'CheckBox') out.value = field.isChecked();
      else if (kind === 'Dropdown' || kind === 'OptionList') { out.options = field.getOptions(); out.value = field.getSelected()[0] || ''; }
      else if (kind === 'RadioGroup') { out.options = field.getOptions(); out.value = field.getSelected() || ''; }
    } catch { /* odd fields still list, without a value */ }
    return out;
  }).filter((f) => ['TextField', 'CheckBox', 'Dropdown', 'OptionList', 'RadioGroup'].includes(f.kind));
}

export async function fillForm(bytes, values, { flatten = false } = {}) {
  const doc = await openPdf(bytes), kindOfField = await kindOf();
  const form = doc.getForm();
  for (const field of form.getFields()) {
    const name = field.getName();
    if (!Object.hasOwn(values, name) || field.isReadOnly()) continue;
    const value = values[name], kind = kindOfField(field);
    if (kind === 'TextField') field.setText(String(value ?? ''));
    else if (kind === 'CheckBox') value ? field.check() : field.uncheck();
    else if ((kind === 'Dropdown' || kind === 'OptionList') && value) field.select(String(value));
    else if (kind === 'RadioGroup' && value) field.select(String(value));
  }
  if (flatten) form.flatten(); else form.updateFieldAppearances();
  return save(doc);
}

export async function flattenForm(bytes) {
  const doc = await openPdf(bytes);
  let form;
  try { form = doc.getForm(); } catch { throw new Error('This PDF has no form to flatten.'); }
  if (!form.getFields().length) throw new Error('This PDF has no form fields to flatten.');
  form.flatten();
  return save(doc);
}

// ---------- Markup and safety ----------

const MARKUP = new Set(['Text', 'FreeText', 'Highlight', 'Underline', 'StrikeOut', 'Squiggly', 'Square', 'Circle', 'Line', 'Polygon', 'PolyLine', 'Ink', 'Stamp', 'Caret', 'Popup', 'FileAttachment', 'Sound', 'Redact']);
export async function removeMarkup(bytes, { keepLinks = true } = {}) {
  const { PDFName, PDFArray } = await lib();
  const doc = await openPdf(bytes);
  let removed = 0;
  for (const page of doc.getPages()) {
    const annots = page.node.lookup(PDFName.of('Annots'));
    if (!(annots instanceof PDFArray)) continue;
    const keep = [];
    for (let i = 0; i < annots.size(); i++) {
      const ref = annots.get(i), annot = annots.lookup(i);
      const subtype = annot?.get?.(PDFName.of('Subtype'))?.asString?.().slice(1);
      const isField = subtype === 'Widget';
      if (isField || (keepLinks && subtype === 'Link') || !MARKUP.has(subtype) && subtype !== 'Link') keep.push(ref);
      else removed++;
    }
    if (keep.length) page.node.set(PDFName.of('Annots'), doc.context.obj(keep)); else page.node.delete(PDFName.of('Annots'));
  }
  return { bytes: await save(doc), removed };
}

// Strips what can run or phone home: JavaScript, launch and submit actions,
// actions that fire on open, embedded files, and (optionally) web links and
// the document details. The pages themselves are untouched.
const RISKY = new Set(['JavaScript', 'Launch', 'SubmitForm', 'ImportData', 'GoToR', 'GoToE', 'RichMediaExecute', 'Rendition', 'Movie', 'Sound']);
export async function sanitize(bytes, { links = false, details = true } = {}) {
  const { PDFName, PDFDict, PDFArray } = await lib();
  const doc = await openPdf(bytes);
  const found = { scripts: 0, files: 0, links: 0, details: 0 };
  const name = (dict, key) => dict.get(PDFName.of(key))?.asString?.().slice(1);
  const risky = (action) => action instanceof PDFDict && (RISKY.has(name(action, 'S')) || (links && name(action, 'S') === 'URI'));
  for (const [, object] of doc.context.enumerateIndirectObjects()) {
    const dict = object instanceof PDFDict ? object : object?.dict instanceof PDFDict ? object.dict : null;
    if (!dict) continue;
    for (const key of ['OpenAction', 'AA']) if (dict.has(PDFName.of(key))) { dict.delete(PDFName.of(key)); found.scripts++; }
    const action = dict.lookup(PDFName.of('A'));
    if (risky(action)) { if (name(action, 'S') === 'URI') found.links++; else found.scripts++; dict.delete(PDFName.of('A')); }
    if (dict.has(PDFName.of('JS'))) { dict.delete(PDFName.of('JS')); found.scripts++; }
  }
  const names = doc.catalog.lookup(PDFName.of('Names'));
  if (names instanceof PDFDict) {
    if (names.has(PDFName.of('JavaScript'))) { names.delete(PDFName.of('JavaScript')); found.scripts++; }
    if (names.has(PDFName.of('EmbeddedFiles'))) { names.delete(PDFName.of('EmbeddedFiles')); found.files++; }
  }
  for (const page of doc.getPages()) {
    const annots = page.node.lookup(PDFName.of('Annots'));
    if (!(annots instanceof PDFArray)) continue;
    const keep = [];
    for (let i = 0; i < annots.size(); i++) {
      const annot = annots.lookup(i), subtype = annot?.get?.(PDFName.of('Subtype'))?.asString?.().slice(1);
      if (subtype === 'FileAttachment') { found.files++; continue; }
      if (links && subtype === 'Link') { found.links++; continue; }
      keep.push(annots.get(i));
    }
    if (keep.length) page.node.set(PDFName.of('Annots'), doc.context.obj(keep)); else page.node.delete(PDFName.of('Annots'));
  }
  const acro = doc.catalog.lookup(PDFName.of('AcroForm'));
  if (acro instanceof PDFDict && acro.has(PDFName.of('XFA'))) { acro.delete(PDFName.of('XFA')); found.scripts++; }
  if (details) {
    const info = doc.getInfoDict();
    found.details = info.keys().length + (doc.catalog.has(PDFName.of('Metadata')) ? 1 : 0);
    for (const key of info.keys()) info.delete(key);
    doc.catalog.delete(PDFName.of('Metadata'));
  }
  return { bytes: await save(doc), found };
}

// ---------- Blank pages ----------

// Given small renders of each page as RGBA pixels, which pages look blank?
// A page is blank when almost every pixel is near-white; scanner noise and
// a faint edge shadow are allowed.
export function blankFromPixels(data, { threshold = 0.001 } = {}) {
  let ink = 0;
  const total = data.length / 4;
  for (let i = 0; i < data.length; i += 4) {
    const light = (data[i] * 299 + data[i + 1] * 587 + data[i + 2] * 114) / 1000;
    if (data[i + 3] > 0 && light < 200) ink++;
  }
  return ink / total < threshold;
}

// ---------- Pictures inside the PDF ----------

// A small PNG writer, so raw pixel images can be saved without a canvas.
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(bytes) { let c = 0xffffffff; for (const b of bytes) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
const pngChunk = (name, data) => {
  const out = new Uint8Array(12 + data.length), view = new DataView(out.buffer);
  view.setUint32(0, data.length); out.set(new TextEncoder().encode(name), 4); out.set(data, 8);
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
};
// type: 0 grey, 2 colour, 3 palette, 6 colour with see-through. idat is the
// already-squeezed pixel rows, each starting with a PNG filter byte.
function pngFile(width, height, type, idat, { bits = 8, palette } = {}) {
  const head = new Uint8Array(13), hv = new DataView(head.buffer);
  hv.setUint32(0, width); hv.setUint32(4, height); head[8] = bits; head[9] = type;
  const parts = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), pngChunk('IHDR', head), ...(palette ? [pngChunk('PLTE', palette)] : []), pngChunk('IDAT', idat), pngChunk('IEND', new Uint8Array())];
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0; for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}
export async function encodePng(width, height, channels, pixels, { bits = 8, palette } = {}) {
  const { zlibSync } = await libs.fflate();
  const type = palette ? 3 : { 1: 0, 3: 2, 4: 6 }[channels];
  if (type === undefined) throw new Error('Unsupported image.');
  const row = Math.ceil(width * channels * bits / 8), raw = new Uint8Array((row + 1) * height);
  for (let y = 0; y < height; y++) raw.set(pixels.subarray(y * row, y * row + row), y * (row + 1) + 1);
  return pngFile(width, height, type, zlibSync(raw), { bits, palette });
}

// The original pictures, not screenshots. JPEGs come out byte for byte. Plain
// colour, grey and palette images become PNGs with every pixel intact.
// Anything stored another way (fax, JPEG 2000, CMYK, masks) is drawn by the
// PDF reader and saved as a PNG. Tiny images (icons, rules) are left out.
export async function extractImages(bytes, { minSide = 24, fallback = true } = {}) {
  const { PDFName, PDFRawStream, PDFArray, PDFDict, PDFString, PDFHexString } = await lib();
  const { unzlibSync } = await libs.fflate();
  const { unwrapText } = await import('./conv-pdf-more.js');
  const doc = await openPdf(bytes), context = doc.context;
  const out = [], seen = new Set(), missed = [];
  const num = (dict, key) => dict.get(PDFName.of(key))?.asNumber?.();
  const channelsOf = (space) => {
    if (space && !(space instanceof PDFName) && !(space instanceof PDFArray)) space = context.lookup(space);
    const name = space instanceof PDFName ? space.toString() : space instanceof PDFArray ? space.get(0).toString() : '';
    return name === '/DeviceRGB' || name === '/CalRGB' ? 3 : name === '/DeviceGray' || name === '/CalGray' ? 1 : name === '/DeviceCMYK' ? 4 : name === '/ICCBased' ? context.lookup(space.get(1))?.dict?.get(PDFName.of('N'))?.asNumber?.() : null;
  };
  for (const [ref, obj] of context.enumerateIndirectObjects()) {
    if (!(obj instanceof PDFRawStream) || obj.dict.get(PDFName.of('Subtype'))?.toString() !== '/Image') continue;
    const dict = obj.dict;
    const width = num(dict, 'Width') || 0, height = num(dict, 'Height') || 0;
    if (dict.has(PDFName.of('ImageMask')) || Math.min(width, height) < minSide) continue;
    const key = ref.toString();
    if (seen.has(key)) continue; seen.add(key);
    // A see-through mask is its own image object; it isn't a picture to save.
    const filterObj = context.lookup(dict.get(PDFName.of('Filter')));
    const filters = filterObj instanceof PDFArray ? filterObj.asArray().map((f) => String(context.lookup(f))) : filterObj ? [String(filterObj)] : [];
    const text = filters.filter((f) => f === '/ASCII85Decode' || f === '/ASCIIHexDecode');
    const rest = filters.filter((f) => !text.includes(f));
    let space = context.lookup(dict.get(PDFName.of('ColorSpace')));
    const indexed = space instanceof PDFArray && space.get(0).toString() === '/Indexed';
    const channels = indexed ? 1 : channelsOf(space);
    const bits = num(dict, 'BitsPerComponent') || 8;
    let parms = context.lookup(dict.get(PDFName.of('DecodeParms')));
    if (parms instanceof PDFArray) parms = context.lookup(parms.get(parms.size() - 1));
    const name = (ext) => 'image-' + (out.length + 1) + '.' + ext;
    try {
      // The filters must be in the usual order: text wrappers first.
      if (filters.slice(0, text.length).join() !== text.join() || rest.length > 1) { missed.push({ width, height }); continue; }
      const data = text.length ? unwrapText(obj.contents, text) : obj.contents;
      if (rest[0] === '/DCTDecode' && channels !== 4 && !dict.has(PDFName.of('Decode'))) { out.push({ name: name('jpg'), type: 'image/jpeg', bytes: data, width, height }); continue; }
      const flat = rest[0] === '/FlateDecode' || !rest.length;
      const depthOk = indexed ? [1, 2, 4, 8].includes(bits) : channels === 1 ? [1, 2, 4, 8].includes(bits) : channels === 3 && bits === 8;
      if (!flat || !depthOk || dict.has(PDFName.of('Decode'))) { missed.push({ width, height }); continue; }
      let palette;
      if (indexed) {
        if (channelsOf(space.get(1)) !== 3) { missed.push({ width, height }); continue; }
        const table = context.lookup(space.get(3));
        const colours = table instanceof PDFString || table instanceof PDFHexString ? table.asBytes() : table instanceof PDFRawStream ? (String(context.lookup(table.dict.get(PDFName.of('Filter'))) || '') === '/FlateDecode' ? unzlibSync(table.contents) : table.contents) : null;
        if (!colours || colours.length < 3) { missed.push({ width, height }); continue; }
        palette = colours.subarray(0, Math.min(256, Math.floor(colours.length / 3)) * 3);
      }
      const row = Math.ceil(width * channels * bits / 8);
      const predictor = parms instanceof PDFDict ? num(parms, 'Predictor') || 1 : 1;
      const type = palette ? 3 : channels === 3 ? 2 : 0;
      if (predictor >= 10 && rest.length) {
        // The rows are already stored the way a PNG stores them: reuse them as they are.
        const columns = num(parms, 'Columns') || 1, colors = num(parms, 'Colors') || 1, depth = num(parms, 'BitsPerComponent') || 8;
        if (columns !== width || colors !== channels || depth !== bits || unzlibSync(data).length < (row + 1) * height) { missed.push({ width, height }); continue; }
        out.push({ name: name('png'), type: 'image/png', bytes: pngFile(width, height, type, data, { bits, palette }), width, height });
        continue;
      }
      if (predictor !== 1) { missed.push({ width, height }); continue; }
      const raw = rest.length ? unzlibSync(data) : data;
      if (raw.length < row * height) { missed.push({ width, height }); continue; }
      out.push({ name: name('png'), type: 'image/png', bytes: await encodePng(width, height, channels, raw.subarray(0, row * height), { bits, palette }), width, height });
    } catch { missed.push({ width, height }); }
  }
  let skipped = missed.length;
  if (missed.length && fallback && typeof document !== 'undefined') {
    const drawn = await drawnImages(bytes, missed, minSide).catch(() => []);
    for (const image of drawn) out.push({ ...image, name: 'image-' + (out.length + 1) + '.png' });
    skipped = Math.max(0, missed.length - drawn.length);
  }
  return { images: out, skipped };
}

// Pictures the PDF reader has to decode for us, matched by size to the ones
// that couldn't be saved directly.
async function drawnImages(bytes, wanted, minSide) {
  const pdfjs = await libs.pdfjs();
  const need = new Map();
  for (const { width, height } of wanted) need.set(width + 'x' + height, (need.get(width + 'x' + height) || 0) + 1);
  const task = pdfjs.getDocument({ data: bytes.slice(), ...libs.pdfjsOptions() });
  const pdf = await task.promise, out = [], done = new Set();
  try {
    for (let n = 1; n <= pdf.numPages && need.size; n++) {
      const page = await pdf.getPage(n);
      const ops = await page.getOperatorList();
      for (let i = 0; i < ops.fnArray.length; i++) {
        if (ops.fnArray[i] !== pdfjs.OPS.paintImageXObject) continue;
        const id = ops.argsArray[i][0];
        if (done.has(id)) continue; done.add(id);
        const image = await new Promise((resolve) => { const store = id.startsWith('g_') ? page.commonObjs : page.objs; try { store.get(id, resolve); } catch { resolve(null); } setTimeout(() => resolve(null), 4000); });
        if (!image || Math.min(image.width, image.height) < minSide) continue;
        const key = image.width + 'x' + image.height;
        if (!need.get(key)) continue;
        const canvas = document.createElement('canvas');
        canvas.width = image.width; canvas.height = image.height;
        const context = canvas.getContext('2d');
        if (image.bitmap) context.drawImage(image.bitmap, 0, 0);
        else if (image.data) {
          const pixels = image.width * image.height, rgba = new Uint8ClampedArray(pixels * 4), d = image.data;
          const step = d.length >= pixels * 4 ? 4 : d.length >= pixels * 3 ? 3 : 0;
          if (!step) continue;
          for (let p = 0, j = 0; p < pixels; p++, j += step) { rgba[p * 4] = d[j]; rgba[p * 4 + 1] = d[j + 1]; rgba[p * 4 + 2] = d[j + 2]; rgba[p * 4 + 3] = step === 4 ? d[j + 3] : 255; }
          context.putImageData(new ImageData(rgba, image.width, image.height), 0, 0);
        } else continue;
        const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
        out.push({ type: 'image/png', bytes: new Uint8Array(await blob.arrayBuffer()), width: image.width, height: image.height });
        if (need.get(key) === 1) need.delete(key); else need.set(key, need.get(key) - 1);
      }
      page.cleanup();
    }
  } finally { task.destroy().catch(() => {}); }
  return out;
}

// Rebuilds a PDF from page pictures, each page keeping its original size.
export async function picturesToPdf(pictures) {
  const out = await fresh();
  for (const { bytes, type, width, height } of pictures) {
    const image = type === 'image/png' ? await out.embedPng(bytes) : await out.embedJpg(bytes);
    out.addPage([width, height]).drawImage(image, { x: 0, y: 0, width, height });
  }
  return save(out);
}

// ---------- Compare ----------

// Word-level differences between two texts (longest common subsequence on
// words; texts are compared page by page, so it stays fast on long files).
export function diffWords(a, b) {
  const x = String(a).split(/\s+/).filter(Boolean), y = String(b).split(/\s+/).filter(Boolean);
  if (x.length * y.length > 4_000_000) return [{ op: x.join(' ') === y.join(' ') ? 'same' : 'changed', text: '' }];
  const n = x.length, m = y.length, dp = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) dp[i][j] = x[i] === y[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const parts = [];
  const push = (op, word) => { const last = parts.at(-1); if (last?.op === op) last.text += ' ' + word; else parts.push({ op, text: word }); };
  let i = 0, j = 0;
  while (i < n && j < m) {
    if (x[i] === y[j]) { push('same', x[i]); i++; j++; }
    else if (dp[i + 1][j] >= dp[i][j + 1]) push('removed', x[i++]);
    else push('added', y[j++]);
  }
  while (i < n) push('removed', x[i++]);
  while (j < m) push('added', y[j++]);
  return parts;
}

// pagesA / pagesB: the text of each page. Returns one entry per page pair.
export function comparePages(pagesA, pagesB) {
  const count = Math.max(pagesA.length, pagesB.length), result = [];
  for (let p = 0; p < count; p++) {
    const a = pagesA[p] ?? null, b = pagesB[p] ?? null;
    if (a === null) { result.push({ page: p + 1, status: 'added', parts: [{ op: 'added', text: b }] }); continue; }
    if (b === null) { result.push({ page: p + 1, status: 'removed', parts: [{ op: 'removed', text: a }] }); continue; }
    const parts = diffWords(a, b);
    result.push({ page: p + 1, status: parts.every((x) => x.op === 'same') ? 'same' : 'changed', parts });
  }
  return result;
}

// ---------- Bookmarks and a contents page ----------

const textOf = (v) => v?.decodeText ? v.decodeText() : v?.asString ? v.asString() : '';

// Named destinations live in the catalog's /Dests dictionary or in a name tree.
function namedDests(doc, L) {
  const { PDFName, PDFDict, PDFArray } = L;
  const ctx = doc.context, map = new Map();
  const old = doc.catalog.lookup(PDFName.of('Dests'));
  if (old instanceof PDFDict) for (const [key, value] of old.entries()) map.set(key.decodeText(), value);
  const walk = (node, depth = 0) => {
    if (!(node instanceof PDFDict) || depth > 32) return;
    const names = node.lookup(PDFName.of('Names'));
    if (names instanceof PDFArray) for (let i = 0; i + 1 < names.size(); i += 2) map.set(textOf(names.lookup(i)), names.get(i + 1));
    const kids = node.lookup(PDFName.of('Kids'));
    if (kids instanceof PDFArray) for (let i = 0; i < kids.size(); i++) walk(kids.lookup(i), depth + 1);
  };
  const tree = doc.catalog.lookup(PDFName.of('Names'));
  if (tree instanceof PDFDict) walk(tree.lookup(PDFName.of('Dests')));
  return (key) => map.get(key);
}

function outlineOf(doc, L) {
  const { PDFName, PDFDict, PDFArray, PDFRef, PDFNumber } = L;
  const ctx = doc.context;
  const look = (v) => v instanceof PDFRef ? ctx.lookup(v) : v;
  const pages = doc.getPages(), index = new Map(pages.map((p, i) => [p.ref.toString(), i]));
  const named = namedDests(doc, L);
  const pageOf = (dest, hops = 0) => {
    dest = look(dest);
    if (hops > 4 || dest == null) return null;
    if (dest instanceof PDFDict) return pageOf(dest.get(PDFName.of('D')), hops + 1);
    if (!(dest instanceof PDFArray)) return pageOf(named(textOf(dest)), hops + 1);
    const first = dest.get(0);
    if (first instanceof PDFRef) return index.get(first.toString()) ?? null;
    if (first instanceof PDFNumber) return Math.min(pages.length - 1, Math.max(0, first.asNumber()));
    return null;
  };
  const root = doc.catalog.lookup(PDFName.of('Outlines'));
  const out = [], seen = new Set();
  const walk = (ref, level) => {
    while (ref && !seen.has(ref.toString()) && out.length < 5000) {
      seen.add(ref.toString());
      const item = look(ref);
      if (!(item instanceof PDFDict)) break;
      let page = item.has(PDFName.of('Dest')) ? pageOf(item.get(PDFName.of('Dest'))) : null;
      const action = item.lookup(PDFName.of('A'));
      if (page == null && action instanceof PDFDict && textOf(action.get(PDFName.of('S'))).replace('/', '') === 'GoTo') page = pageOf(action.get(PDFName.of('D')));
      out.push({ title: textOf(item.lookup(PDFName.of('Title'))).trim() || 'Untitled', page: page ?? 0, level });
      walk(item.get(PDFName.of('First')), level + 1);
      ref = item.get(PDFName.of('Next'));
    }
  };
  if (root instanceof PDFDict) walk(root.get(PDFName.of('First')), 1);
  return out;
}

// A flat list of { title, page (from 0), level (from 1) }.
export async function readOutline(bytes) {
  return outlineOf(await openPdf(bytes), await lib());
}

// Levels can only step in by one, so a list can always become a tree.
export function outlineTree(items) {
  const root = { children: [] }, stack = [root];
  for (const item of items) {
    const level = Math.max(1, Math.min(stack.length, Math.floor(Number(item.level) || 1)));
    stack.length = level;
    const node = { ...item, level, children: [] };
    stack[level - 1].children.push(node);
    stack.push(node);
  }
  return root.children;
}

function setOutline(doc, items, L) {
  const { PDFName, PDFHexString, PDFNumber } = L;
  const ctx = doc.context, pages = doc.getPages();
  const clean = items.filter((i) => String(i.title || '').trim()).map((i) => ({ ...i, page: Math.max(0, Math.min(pages.length - 1, Math.floor(Number(i.page) || 0))) }));
  if (!clean.length) { doc.catalog.delete(PDFName.of('Outlines')); return; }
  const rootRef = ctx.nextRef();
  const build = (nodes, parentRef) => {
    const refs = nodes.map(() => ctx.nextRef());
    let total = 0;
    nodes.forEach((node, i) => {
      const dict = ctx.obj({ Title: PDFHexString.fromText(String(node.title).trim().slice(0, 500)), Parent: parentRef, Dest: [pages[node.page].ref, PDFName.of('Fit')] });
      if (i > 0) dict.set(PDFName.of('Prev'), refs[i - 1]);
      if (i < nodes.length - 1) dict.set(PDFName.of('Next'), refs[i + 1]);
      if (node.children.length) {
        const inner = build(node.children, refs[i]);
        dict.set(PDFName.of('First'), inner.first); dict.set(PDFName.of('Last'), inner.last);
        // Top-level entries open; deeper ones start folded.
        dict.set(PDFName.of('Count'), PDFNumber.of(node.level === 1 ? inner.count : -inner.count));
        if (node.level === 1) total += inner.count;
      }
      ctx.assign(refs[i], dict);
      total += 1;
    });
    return { first: refs[0], last: refs[refs.length - 1], count: total };
  };
  const top = build(outlineTree(clean), rootRef);
  ctx.assign(rootRef, ctx.obj({ Type: 'Outlines', First: top.first, Last: top.last, Count: PDFNumber.of(top.count) }));
  doc.catalog.set(PDFName.of('Outlines'), rootRef);
  doc.catalog.set(PDFName.of('PageMode'), PDFName.of('UseOutlines'));
}

export async function writeOutline(bytes, items) {
  const doc = await openPdf(bytes);
  setOutline(doc, items, await lib());
  return save(doc);
}

// Headings are the lines set bigger than the body text. The biggest sizes
// become level 1, the next level 2, and so on, up to three levels.
export function findHeadings(pages, { max = 200 } = {}) {
  const weight = new Map();
  for (const page of pages) for (const line of page.lines) {
    const size = Math.round(line.size * 2) / 2, chars = line.spans.reduce((n, s) => n + s.text.length, 0);
    weight.set(size, (weight.get(size) || 0) + chars);
  }
  if (!weight.size) return [];
  const body = [...weight].sort((a, b) => b[1] - a[1])[0][0];
  const found = [];
  pages.forEach((page, p) => {
    let prev = null;
    for (const line of page.lines) {
      const text = line.spans.map((s) => s.text).join(' ').replace(/\s+/g, ' ').trim();
      const size = Math.round(line.size * 2) / 2, bold = line.spans.every((s) => s.b);
      const big = size >= body * 1.15 || (bold && size >= body && text.length <= 80 && !/[.:;,]$/.test(text));
      if (!big || text.length < 2 || text.length > 120 || !/\p{L}/u.test(text)) { prev = null; continue; }
      // A title that wraps onto a second line is still one heading.
      if (prev && prev.size === size && prev.page === p && prev.title.length + text.length < 160) { prev.title += ' ' + text; continue; }
      prev = { title: text, page: p, size };
      found.push(prev);
    }
  });
  const sizes = [...new Set(found.map((h) => h.size))].sort((a, b) => b - a);
  return found.slice(0, max).map(({ title, page, size }) => ({ title, page, level: Math.min(3, sizes.indexOf(size) + 1) }));
}

// Helvetica keeps the file small; Noto comes in only for text Helvetica can't
// write, like Greek, Cyrillic or Vietnamese.
async function textFonts(doc, texts) {
  const { StandardFonts } = await lib();
  const regular = await doc.embedFont(StandardFonts.Helvetica), bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const fits = texts.every((t) => { try { bold.encodeText(t); return true; } catch { return false; } });
  if (fits) return { regular, bold, safe: true };
  try {
    doc.registerFontkit(await libs.fontkit());
    return { regular: await doc.embedFont(await libs.fontBytes('NotoSans-Regular.ttf'), { subset: true }), bold: await doc.embedFont(await libs.fontBytes('NotoSans-Bold.ttf'), { subset: true }) };
  } catch { return { regular, bold, safe: true }; }
}

// Contents pages go in front, each line links to its page, and the bookmarks
// are saved too, pointing at the moved pages.
export async function contentsPage(bytes, items, { title = 'Contents' } = {}) {
  const L = await lib();
  const { rgb, PDFName, LineCapStyle } = L;
  const doc = await openPdf(bytes);
  const list = items.filter((i) => String(i.title || '').trim());
  if (!list.length) throw new Error('Add at least one bookmark first.');
  const fonts = await textFonts(doc, [title, ...list.map((i) => String(i.title).trim())]);
  const fit = (font, text) => fonts.safe ? Array.from(text).map((ch) => { try { font.encodeText(ch); return ch; } catch { return '?'; } }).join('') : text;
  const first = doc.getPage(0).getSize();
  const [W, H] = first.width > first.height ? SHEETS.a4 : [first.width, first.height];
  const size = 11, gap = 20, top = 72, bottom = 64, perPage = Math.max(1, Math.floor((H - top - bottom - 50) / gap));
  const count = Math.ceil(list.length / perPage);
  const added = Array.from({ length: count }, (_, i) => doc.insertPage(i, [W, H]));
  const pages = doc.getPages();
  list.forEach((item, n) => {
    const page = added[Math.floor(n / perPage)], row = n % perPage;
    if (row === 0) page.drawText(fit(fonts.bold, title), { x: 56, y: H - top, size: 20, font: fonts.bold, color: rgb(0.1, 0.1, 0.12) });
    const y = H - top - 44 - row * gap, indent = 56 + (Math.min(3, item.level || 1) - 1) * 16;
    const font = (item.level || 1) === 1 ? fonts.bold : fonts.regular;
    const target = Math.max(0, Math.min(pages.length - count - 1, Math.floor(Number(item.page) || 0))) + count;
    const number = String(target + 1), nw = fonts.regular.widthOfTextAtSize(number, size);
    let text = fit(font, String(item.title).trim());
    const room = W - 56 - nw - 24 - indent;
    while (text.length > 1 && font.widthOfTextAtSize(text, size) > room) text = text.slice(0, -2) + '…';
    page.drawText(text, { x: indent, y, size, font, color: rgb(0.12, 0.12, 0.14) });
    page.drawText(number, { x: W - 56 - nw, y, size, font: fonts.regular, color: rgb(0.3, 0.3, 0.33) });
    // Dotted leader between the title and the number.
    const from = indent + font.widthOfTextAtSize(text, size) + 8, to = W - 56 - nw - 8;
    if (to > from) page.drawLine({ start: { x: from, y: y + 3 }, end: { x: to, y: y + 3 }, thickness: 1.2, color: rgb(0.6, 0.6, 0.62), dashArray: [0.01, 4], lineCap: LineCapStyle.Round });
    const link = doc.context.obj({ Type: 'Annot', Subtype: 'Link', Rect: [indent, y - 5, W - 56, y + size + 3], Border: [0, 0, 0], Dest: [pages[target].ref, PDFName.of('Fit')] });
    const annots = page.node.lookup(PDFName.of('Annots'));
    const ref = doc.context.register(link);
    if (annots) annots.push(ref); else page.node.set(PDFName.of('Annots'), doc.context.obj([ref]));
  });
  setOutline(doc, [{ title, page: 0, level: 1 }, ...list.map((i) => ({ ...i, page: Math.max(0, Math.floor(Number(i.page) || 0)) + count }))], L);
  return save(doc);
}

// ---------- A picture on every page, and attached files ----------

// A logo, stamp or signature picture in one of nine spots. `width` is a share
// of the page width; the picture keeps its shape.
export async function stampImage(bytes, picture, { position = 'top-right', width = 0.2, opacity = 1, pages = 'all', margin = 28 } = {}) {
  const { degrees } = await lib();
  const doc = await openPdf(bytes);
  const png = picture.bytes[0] === 0x89 && picture.bytes[1] === 0x50;
  const jpg = picture.bytes[0] === 0xff && picture.bytes[1] === 0xd8;
  if (!png && !jpg) throw new Error('Use a PNG or JPG picture.');
  const image = png ? await doc.embedPng(picture.bytes) : await doc.embedJpg(picture.bytes);
  const list = doc.getPages();
  list.forEach((page, i) => {
    if ((pages === 'first' && i > 0) || (pages === 'last' && i < list.length - 1)) return;
    const box = page.getCropBox(), turn = page.getRotation().angle % 360;
    const { width: W, height: H } = turn % 180 ? { width: box.height, height: box.width } : box;
    const w = Math.max(12, Math.min(1, width) * W), h = w * image.height / image.width;
    const [v, hz] = position === 'center' ? ['middle', 'center'] : position.split('-');
    const x = hz === 'left' ? margin : hz === 'right' ? W - margin - w : (W - w) / 2;
    const y = v === 'top' ? H - margin - h : v === 'bottom' ? margin : (H - h) / 2;
    // Same trick as stampText: place it so it shows upright on a turned page.
    const at = turn === 90 ? { x: box.x + box.width - y, y: box.y + x } : turn === 180 ? { x: box.x + box.width - x, y: box.y + box.height - y } : turn === 270 ? { x: box.x + y, y: box.y + box.height - x } : { x: box.x + x, y: box.y + y };
    page.drawImage(image, { ...at, width: w, height: h, opacity: Math.max(0.05, Math.min(1, opacity)), rotate: degrees(turn) });
  });
  return save(doc);
}

// Files stored inside the PDF (its "attachments" panel).
export async function listAttachments(bytes) {
  const L = await lib();
  const { PDFName, PDFDict, PDFArray, PDFRawStream } = L;
  const { unzlibSync } = await libs.fflate();
  const doc = await openPdf(bytes), out = [];
  const tree = doc.catalog.lookup(PDFName.of('Names'));
  const root = tree instanceof PDFDict ? tree.lookup(PDFName.of('EmbeddedFiles')) : null;
  const walk = (node, depth = 0) => {
    if (!(node instanceof PDFDict) || depth > 32) return;
    const names = node.lookup(PDFName.of('Names'));
    if (names instanceof PDFArray) for (let i = 0; i + 1 < names.size(); i += 2) {
      const spec = names.lookup(i + 1);
      if (!(spec instanceof PDFDict)) continue;
      const ef = spec.lookup(PDFName.of('EF'));
      const stream = ef instanceof PDFDict ? ef.lookup(PDFName.of('UF')) || ef.lookup(PDFName.of('F')) : null;
      if (!(stream instanceof PDFRawStream)) continue;
      const filter = String(stream.dict.get(PDFName.of('Filter')) || '');
      let data;
      try { data = filter === '/FlateDecode' ? unzlibSync(stream.contents) : filter ? null : stream.contents; } catch { data = null; }
      const name = textOf(spec.lookup(PDFName.of('UF'))) || textOf(spec.lookup(PDFName.of('F'))) || textOf(names.lookup(i)) || 'attachment-' + (out.length + 1);
      out.push({ name: name.split(/[\\/]/).pop(), description: textOf(spec.lookup(PDFName.of('Desc'))), bytes: data });
    }
    const kids = node.lookup(PDFName.of('Kids'));
    if (kids instanceof PDFArray) for (let i = 0; i < kids.size(); i++) walk(kids.lookup(i), depth + 1);
  };
  walk(root);
  return out;
}

const MIME = { pdf: 'application/pdf', txt: 'text/plain', csv: 'text/csv', json: 'application/json', xml: 'application/xml', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', zip: 'application/zip', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' };

// files: [{ name, bytes }]. They show in the reader's attachments panel.
export async function addAttachments(bytes, files) {
  if (!files.length) throw new Error('Add at least one file to attach.');
  const doc = await openPdf(bytes);
  const now = new Date();
  for (const file of files) {
    const ext = (file.name.split('.').pop() || '').toLowerCase();
    await doc.attach(file.bytes, file.name, { mimeType: MIME[ext] || 'application/octet-stream', creationDate: now, modificationDate: now });
  }
  return save(doc);
}

// ---------- Straighten scanned pages ----------

// How far a scan's lines tilt, in degrees, counter-clockwise as you look at
// it. Dark pixels are slid along each test angle; at the right one, text
// lines pile up into sharp bands. A coarse pass, then a fine one.
export function skewAngle(gray, width, height, { range = 6, threshold = 140 } = {}) {
  const xs = [], ys = [];
  const stride = Math.max(1, Math.round(Math.sqrt((width * height) / 400000)));
  for (let y = 0; y < height; y += stride) for (let x = 0; x < width; x += stride) if (gray[y * width + x] < threshold) { xs.push(x); ys.push(y); }
  if (xs.length < 50) return 0;
  const bins = new Float64Array(height + width * 2 + 4);
  const score = (deg) => {
    const t = Math.tan(deg * Math.PI / 180), off = width;
    bins.fill(0);
    for (let i = 0; i < xs.length; i++) bins[Math.round(ys[i] + xs[i] * t + off)]++;
    let s = 0; for (let i = 0; i < bins.length; i++) s += bins[i] * bins[i];
    return s;
  };
  const best = (from, to, step) => { let top = from, high = -1; for (let a = from; a <= to + 1e-9; a += step) { const s = score(a); if (s > high) { high = s; top = a; } } return top; };
  const rough = best(-range, range, 0.5);
  const fine = best(rough - 0.5, rough + 0.5, 0.05);
  return Math.round(fine * 100) / 100;
}

// Turns each page's content by minus its tilt, around the page centre.
// angles[i] is page i's tilt; 0 (or close) leaves the page untouched.
export async function straightenPages(bytes, angles) {
  const { degrees } = await lib();
  const src = await openPdf(bytes), out = await fresh();
  await embeddable(src);
  let turned = 0;
  for (const [i, page] of src.getPages().entries()) {
    const tilt = Number(angles[i]) || 0;
    if (Math.abs(tilt) < 0.05) { const [copy] = await out.copyPages(src, [i]); out.addPage(copy); continue; }
    const box = page.getCropBox();
    const art = await out.embedPage(page, { left: box.x, bottom: box.y, right: box.x + box.width, top: box.y + box.height });
    const fresh = out.addPage([box.width, box.height]);
    const r = -tilt * Math.PI / 180, cx = box.width / 2, cy = box.height / 2;
    fresh.drawPage(art, { x: cx - (cx * Math.cos(r) - cy * Math.sin(r)), y: cy - (cx * Math.sin(r) + cy * Math.cos(r)), width: box.width, height: box.height, rotate: degrees(-tilt) });
    fresh.setRotation(page.getRotation());
    turned++;
  }
  return { bytes: await save(out), turned };
}

// ---------- Page labels ----------
// What a PDF reader shows in its page box: i, ii, iii for the front matter,
// then 1, 2, 3, or "A-1". Stored as a number tree in the catalog (PDF 12.4.2).
// A range is { start (0-based page), style: 'D' | 'r' | 'R' | 'a' | 'A' | '', prefix, first }.
export const LABEL_STYLES = { D: '1, 2, 3', r: 'i, ii, iii', R: 'I, II, III', a: 'a, b, c', A: 'A, B, C', '': 'No number' };

export function roman(n) {
  if (n <= 0 || n >= 4000) return String(n);
  let out = '';
  for (const [v, s] of [[1000, 'm'], [900, 'cm'], [500, 'd'], [400, 'cd'], [100, 'c'], [90, 'xc'], [50, 'l'], [40, 'xl'], [10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i']]) while (n >= v) { out += s; n -= v; }
  return out;
}
// a…z, then aa…zz, then aaa (the PDF rule, not spreadsheet columns).
const letters = (n) => String.fromCharCode(97 + ((n - 1) % 26)).repeat(Math.ceil(n / 26));

export function labelFor(index, ranges) {
  const sorted = [...ranges].sort((a, b) => a.start - b.start);
  let range = null;
  for (const r of sorted) if (r.start <= index) range = r;
  if (!range) return String(index + 1);
  const n = (range.first || 1) + index - range.start;
  const number = range.style === 'D' ? String(n) : range.style === 'r' ? roman(n) : range.style === 'R' ? roman(n).toUpperCase() : range.style === 'a' ? letters(n) : range.style === 'A' ? letters(n).toUpperCase() : '';
  return (range.prefix || '') + number;
}

// Clean up a list from the form: whole numbers, in range, one per start page,
// and always one starting on the first page.
export function tidyLabels(ranges, pageCount) {
  const byStart = new Map();
  for (const r of ranges) {
    const start = Math.max(0, Math.min(pageCount - 1, Math.floor(Number(r.start) || 0)));
    byStart.set(start, { start, style: r.style in LABEL_STYLES ? r.style : 'D', prefix: String(r.prefix || '').slice(0, 40), first: Math.max(1, Math.floor(Number(r.first) || 1)) });
  }
  if (!byStart.has(0)) byStart.set(0, { start: 0, style: 'D', prefix: '', first: 1 });
  return [...byStart.values()].sort((a, b) => a.start - b.start);
}

export async function readLabels(bytes) {
  const L = await lib(), { PDFName, PDFArray, PDFDict, PDFNumber, PDFString, PDFHexString } = L;
  const doc = await openPdf(bytes);
  const tree = doc.catalog.lookup(PDFName.of('PageLabels'));
  if (!(tree instanceof PDFDict)) return [];
  const out = [];
  const walk = (node, depth) => {
    if (!(node instanceof PDFDict) || depth > 20) return;
    const nums = node.lookup(PDFName.of('Nums'));
    if (nums instanceof PDFArray) for (let i = 0; i + 1 < nums.size(); i += 2) {
      const key = nums.lookup(i), value = nums.lookup(i + 1);
      if (!(key instanceof PDFNumber) || !(value instanceof PDFDict)) continue;
      const style = value.lookup(PDFName.of('S')), prefix = value.lookup(PDFName.of('P')), first = value.lookup(PDFName.of('St'));
      out.push({ start: key.asNumber(), style: style instanceof PDFName ? style.decodeText() : '', prefix: prefix instanceof PDFString || prefix instanceof PDFHexString ? prefix.decodeText() : '', first: first instanceof PDFNumber ? first.asNumber() : 1 });
    }
    const kids = node.lookup(PDFName.of('Kids'));
    if (kids instanceof PDFArray) for (let i = 0; i < kids.size(); i++) walk(kids.lookup(i), depth + 1);
  };
  walk(tree, 0);
  return tidyLabels(out, doc.getPageCount());
}

// Plain 1, 2, 3 from the first page needs no labels at all, so it removes them.
export async function writeLabels(bytes, ranges) {
  const { PDFName, PDFHexString, PDFNumber } = await lib();
  const doc = await openPdf(bytes);
  const list = tidyLabels(ranges, doc.getPageCount());
  if (list.length === 1 && list[0].style === 'D' && !list[0].prefix && list[0].first === 1) { doc.catalog.delete(PDFName.of('PageLabels')); return save(doc); }
  const nums = [];
  for (const r of list) {
    const dict = doc.context.obj({});
    if (r.style) dict.set(PDFName.of('S'), PDFName.of(r.style));
    if (r.prefix) dict.set(PDFName.of('P'), PDFHexString.fromText(r.prefix));
    if (r.first !== 1) dict.set(PDFName.of('St'), PDFNumber.of(r.first));
    nums.push(PDFNumber.of(r.start), dict);
  }
  doc.catalog.set(PDFName.of('PageLabels'), doc.context.obj({ Nums: nums }));
  return save(doc);
}

// ---------- More ways to split ----------

// "1-3, 5, 8-" → one list of page indexes per comma-separated part.
export function rangeGroups(text, count) {
  const groups = [];
  for (const part of String(text).split(/[,;\s]+/).filter(Boolean)) {
    const match = part.match(/^(\d*)\s*-\s*(\d*)$|^(\d+)$/);
    if (!match) throw new Error('Use page numbers like 1-3, 5, 8-.');
    const [start, end] = match[3] ? [Number(match[3]), Number(match[3])] : [Number(match[1] || 1), Number(match[2] || count)];
    if (Math.min(start, end) < 1 || Math.max(start, end) > count) throw new Error('This PDF has ' + count + (count === 1 ? ' page' : ' pages') + '. Check the page numbers.');
    // "5-2" counts down: pages 5, 4, 3, 2.
    groups.push(Array.from({ length: Math.abs(end - start) + 1 }, (_, i) => start - 1 + (start <= end ? i : -i)));
  }
  if (!groups.length) throw new Error('Type the pages for each file, like 1-3, 4-10.');
  return groups;
}

async function pagesOf(src, indices) {
  const out = await fresh();
  for (const page of await out.copyPages(src, indices)) out.addPage(page);
  return save(out);
}

// Each group of pages becomes its own PDF: [{ bytes, from, to }], pages from 1.
export async function splitGroups(bytes, groups) {
  const src = await openPdf(bytes), parts = [];
  for (const group of groups) parts.push({ bytes: await pagesOf(src, group), from: group[0] + 1, to: group[group.length - 1] + 1 });
  return parts;
}

export async function splitChunks(bytes, every) {
  const size = Math.floor(Number(every));
  if (!(size >= 1)) throw new Error('Type how many pages go in each file.');
  const count = (await openPdf(bytes)).getPageCount(), groups = [];
  for (let start = 0; start < count; start += size) groups.push(Array.from({ length: Math.min(size, count - start) }, (_, i) => start + i));
  return splitGroups(bytes, groups);
}

export async function splitOddEven(bytes) {
  const count = (await openPdf(bytes)).getPageCount();
  if (count < 2) throw new Error('This PDF has one page, so there’s nothing to separate.');
  const all = Array.from({ length: count }, (_, i) => i);
  const [odd, even] = await splitGroups(bytes, [all.filter((i) => i % 2 === 0), all.filter((i) => i % 2 === 1)]);
  return [{ ...odd, name: 'odd-pages' }, { ...even, name: 'even-pages' }];
}

// One file per top-level bookmark (chapter): [{ bytes, title, from, to }].
export async function splitAtBookmarks(bytes) {
  const src = await openPdf(bytes), count = src.getPageCount();
  const marks = (await outlineOf(src, await lib())).filter((item) => item.level === 1);
  const starts = [...new Set(marks.map((m) => Math.max(0, Math.min(count - 1, m.page))))].sort((a, b) => a - b);
  if (starts.length < 2 && !(starts.length === 1 && starts[0] > 0)) throw new Error(marks.length ? 'This PDF has only one bookmark, so there’s nowhere to cut.' : 'This PDF has no bookmarks. Add some with Add bookmarks, or split by page numbers.');
  if (starts[0] !== 0) starts.unshift(0);
  const parts = [];
  for (let i = 0; i < starts.length; i++) {
    const from = starts[i], to = (starts[i + 1] ?? count) - 1;
    const title = marks.find((m) => Math.max(0, Math.min(count - 1, m.page)) === from)?.title || 'Front pages';
    parts.push({ bytes: await pagesOf(src, Array.from({ length: to - from + 1 }, (_, k) => from + k)), title, from: from + 1, to: to + 1 });
  }
  return parts;
}

// Files no bigger than the limit, as few as possible. A single page that is
// bigger than the limit on its own still gets a file (marked over: true).
export async function splitBySize(bytes, limit, onStep) {
  const max = Number(limit);
  if (!(max >= 20_000)) throw new Error('Pick a size of at least 0.02 MB.');
  const src = await openPdf(bytes), count = src.getPageCount();
  const parts = [];
  let from = 0;
  while (from < count) {
    // Grow the file a page at a time, in bigger steps while there's room.
    let good = null, size = 1, step = 1;
    for (;;) {
      const to = Math.min(count, from + size);
      const made = await pagesOf(src, Array.from({ length: to - from }, (_, k) => from + k));
      onStep?.(to, count);
      if (made.length <= max || to - from === 1) {
        if (made.length <= max || !good) good = { bytes: made, from: from + 1, to, over: made.length > max };
        if (made.length > max || to === count) break;
        // Guess how many pages fit from the size so far, then creep up to it.
        const fit = Math.floor((to - from) * max / made.length);
        step = Math.max(1, Math.min(step * 2, fit - (to - from)));
        size += step;
      } else {
        if (step === 1) break;
        size -= step; step = 1; size += 1;
        if (good && from + size <= good.to) break;
      }
    }
    parts.push(good);
    from = good.to;
  }
  return parts;
}

// Cuts every page down the middle: a scanned book spread becomes two pages.
export async function halvePages(bytes, { direction = 'side', rightFirst = false } = {}) {
  const { PDFName } = await lib();
  const src = await openPdf(bytes), out = await fresh();
  const indices = src.getPageIndices();
  const first = await out.copyPages(src, indices), second = await out.copyPages(src, indices);
  indices.forEach((_, i) => {
    const box = first[i].getCropBox(), turn = ((first[i].getRotation().angle % 360) + 360) % 360;
    // Which way the cut runs on the stored page depends on how the page is turned.
    const sideways = turn === 90 || turn === 270;
    const cutX = (direction === 'side') !== sideways;
    const a = cutX ? { x: box.x, y: box.y, width: box.width / 2, height: box.height } : { x: box.x, y: box.y + box.height / 2, width: box.width, height: box.height / 2 };
    const b = cutX ? { x: box.x + box.width / 2, y: box.y, width: box.width / 2, height: box.height } : { x: box.x, y: box.y, width: box.width, height: box.height / 2 };
    // a is the left or top half as stored; turned pages show them the other way round.
    const flipped = direction === 'side' ? turn === 180 || turn === 90 : turn === 180 || turn === 270;
    let halves = flipped ? [b, a] : [a, b];
    if (rightFirst && direction === 'side') halves = halves.reverse();
    [first[i], second[i]].forEach((page, k) => {
      const half = halves[k];
      page.setMediaBox(half.x, half.y, half.width, half.height); page.setCropBox(half.x, half.y, half.width, half.height);
      for (const name of ['TrimBox', 'BleedBox', 'ArtBox']) page.node.delete(PDFName.of(name));
      out.addPage(page);
    });
  });
  return save(out);
}

// ---------- Rubber stamps ----------
export const STAMP_COLOURS = { red: [0.78, 0.12, 0.1], green: [0.09, 0.5, 0.22], blue: [0.1, 0.3, 0.72], black: [0.15, 0.15, 0.15] };
// A boxed word like APPROVED or PAID, tilted a little, with an optional small
// second line (a date or a name). Drawn as text and lines, so it stays sharp.
export async function rubberStamp(bytes, text, { sub = '', colour = 'red', position = 'top-right', pages = 'all', scale = 1, tilt = 12, opacity = 0.85 } = {}) {
  const { StandardFonts, rgb, degrees } = await lib();
  const doc = await openPdf(bytes);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold), plain = await doc.embedFont(StandardFonts.Helvetica);
  const safe = (font, value) => Array.from(String(value)).map((ch) => { try { font.encodeText(ch); return ch; } catch { return '?'; } }).join('');
  const main = safe(bold, String(text).trim().toUpperCase()), small = safe(plain, String(sub).trim());
  if (!main) throw new Error('Type the word for the stamp first.');
  const ink = rgb(...(STAMP_COLOURS[colour] || STAMP_COLOURS.red));
  const list = doc.getPages();
  let done = 0;
  list.forEach((page, i) => {
    if ((pages === 'first' && i > 0) || (pages === 'last' && i < list.length - 1)) return;
    const box = page.getCropBox(), turn = ((page.getRotation().angle % 360) + 360) % 360;
    const { width: W, height: H } = turn % 180 ? { width: box.height, height: box.width } : box;
    let size = Math.max(10, Math.min(W, H) * 0.055 * scale);
    // A long word shrinks to stay inside the page.
    size = Math.min(size, (W * 0.8) * size / (bold.widthOfTextAtSize(main, size) + size * 1.6));
    const subSize = size * 0.4, pad = size * 0.5, gap = small ? subSize * 0.5 : 0;
    const textW = bold.widthOfTextAtSize(main, size), subW = small ? plain.widthOfTextAtSize(small, subSize) : 0;
    const w = Math.max(textW, subW) + pad * 2, h = size * 0.72 + (small ? gap + subSize * 0.72 : 0) + pad * 1.6;
    const angle = position === 'center' ? tilt : tilt * 0.6, rad = angle * Math.PI / 180;
    // Room for the tilted box, so its corners never leave the page.
    const reach = (Math.abs(w * Math.cos(rad)) + Math.abs(h * Math.sin(rad))) / 2, rise = (Math.abs(w * Math.sin(rad)) + Math.abs(h * Math.cos(rad))) / 2, margin = Math.min(W, H) * 0.045;
    const [v, hz] = position === 'center' ? ['middle', 'center'] : position.split('-');
    const cx = hz === 'left' ? margin + reach : hz === 'right' ? W - margin - reach : W / 2;
    const cy = v === 'top' ? H - margin - rise : v === 'bottom' ? margin + rise : H / 2;
    // Work in the page as it is seen, then turn the result for a rotated page.
    const total = (angle + turn) * Math.PI / 180;
    const centre = turn === 90 ? { x: box.x + box.width - cy, y: box.y + cx } : turn === 180 ? { x: box.x + box.width - cx, y: box.y + box.height - cy } : turn === 270 ? { x: box.x + cy, y: box.y + box.height - cx } : { x: box.x + cx, y: box.y + cy };
    const at = (dx, dy) => ({ x: centre.x + dx * Math.cos(total) - dy * Math.sin(total), y: centre.y + dx * Math.sin(total) + dy * Math.cos(total) });
    const rotate = degrees(angle + turn), line = Math.max(1, size * 0.09);
    page.drawRectangle({ ...at(-w / 2, -h / 2), width: w, height: h, borderColor: ink, borderWidth: line, borderOpacity: opacity, opacity: 0, rotate });
    page.drawRectangle({ ...at(-w / 2 + line * 1.8, -h / 2 + line * 1.8), width: w - line * 3.6, height: h - line * 3.6, borderColor: ink, borderWidth: line * 0.4, borderOpacity: opacity, opacity: 0, rotate });
    const top = h / 2 - pad * 0.8 - size * 0.72;
    page.drawText(main, { ...at(-textW / 2, top), size, font: bold, color: ink, opacity, rotate });
    if (small) page.drawText(small, { ...at(-subW / 2, top - gap - subSize * 0.72), size: subSize, font: plain, color: ink, opacity, rotate });
    done++;
  });
  return { bytes: await save(doc), pages: done };
}
