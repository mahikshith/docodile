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
