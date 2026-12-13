// OCR with Tesseract (LSTM engine; English and six more languages), fully on this device. Images and
// scanned PDF pages become text, a block list that keeps the layout of the scan
// (headings, paragraphs, lists, tables, columns), or a searchable PDF that keeps
// the page images and puts invisible, selectable text on top.
import * as libs from './libs.js';
import { timed } from './log.js';
import { findPage, sheetStandsOut, sheetSize, warp, clean, isDarkPage, invert, shrinkGray, textBands, transposed } from './scan.js';

const MAX_PAGES = 50;
const MAX_PIXELS = 16e6;     // largest upscaled page
const SMALL_LINE = 16;       // lines shorter than this (px) are read again at twice the size

// The languages whose data ships with the site (vendor/tesseract/lang). All
// are written in Latin letters, so the fonts of the searchable PDF and of the
// PDF editor can write what is read.
export const LANGS = ['eng', 'deu', 'fra', 'spa', 'ita', 'por', 'nld'];
async function makeWorker(onProgress, lang = 'eng') {
  const T = await libs.tesseract();
  return T.createWorker(LANGS.includes(lang) ? lang : 'eng', 1, {
    ...libs.tesseractPaths(),
    logger: (m) => { if (m.status === 'recognizing text') onProgress?.(m.progress); },
    errorHandler: () => {},
  });
}

// One reading of a picture. Mode 3 finds columns and blocks by itself; mode 4
// reads the page as one column of lines, which keeps the cells of a table row
// together (mode 3 drops narrow number columns and cuts prices in two).
async function read(worker, image, mode, pdf = false) {
  // The engine's own remarks ("Estimating resolution as…") would land in the browser's console as errors: they go nowhere.
  await worker.setParameters({ tessedit_pageseg_mode: mode, debug_file: '/dev/null' });
  const { data } = await worker.recognize(image, {}, { text: true, blocks: true, pdf });
  return data;
}

// How much of a reading can be trusted: letters and digits in words the engine is sure of.
const tessWords = (data) => tessLines(data.blocks).flatMap((l) => l.words || []);
const letters = (text) => (text.match(/[\p{L}\p{N}]/gu) || []).length;
function strength(data) {
  let sure = 0, all = 0;
  for (const w of tessWords(data)) {
    const n = letters(w.text); all += n;
    // Words that stand on end don't count: the engine can read a page lying on its side, but nothing after it can use that.
    if (w.confidence >= 60 && (n < 3 || w.bbox.x1 - w.bbox.x0 > w.bbox.y1 - w.bbox.y0)) sure += n;
  }
  return { sure, all, weak: all < 8 || sure < 0.55 * all };
}

// Lines that sit beside another line. Short ones (table cells, form fields,
// prices) are the sign that mode 4 is worth a try; long ones side by side are
// columns of prose, which mode 3 already reads in the right order.
function sideBySide(data) {
  const lines = tessLines(data.blocks).map((l) => ({ ...l.bbox, words: (l.words || []).length })).sort((a, b) => a.y0 - b.y0);
  let cells = 0, columns = 0;
  for (let i = 0; i < lines.length; i++) for (let j = i + 1; j < lines.length && lines[j].y0 < lines[i].y1; j++) {
    const a = lines[i], b = lines[j], overlap = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
    if (overlap > 0.5 * Math.min(a.y1 - a.y0, b.y1 - b.y0) && (a.x1 < b.x0 || b.x1 < a.x0)) { if (a.words >= 5 && b.words >= 5) columns++; else cells++; }
  }
  return cells >= 2 && cells > columns;
}

// sources: [Blob|HTMLCanvasElement]. Returns { pages: [{ text, confidence, pdf,
// width, height, lines, pageWidth, fixed }] }. `lines` feed blocksFromOcr;
// `pageWidth` is the page width in points for joinPdfs; `fixed` lists what was
// put right before reading ('sheet', 'dark', 'tilt', 'turn', 'enlarged').
// Word boxes are in the pixels of the straightened picture, which is what the
// one-page searchable PDF in `pdf` shows (in its own colours, not the cleaned
// grey the reader works on). With keep set, that picture comes back as `picture`.
// With still set, nothing is moved: no sheet is cut out, no tilt levelled, no page
// turned, so every word box sits where the word is in the picture that was given
// (as shares of `width` and `height`). The PDF editor uses that to edit a scan in place.
//
// Each page goes up a ladder, and only as far as it needs to:
//   1. the picture is got ready: a sheet lying on a desk is cut out and
//      flattened, a dark page is turned light, shadows are evened out, a tilt
//      is levelled;
//   2. it is read; small print, or a poor reading of middling print, is read
//      again enlarged and the stronger reading kept;
//   3. a reading that is still weak (or lines that run down the page) gets the
//      other three ways up tried on a small copy, and the best one wins;
//   4. a page with cells side by side is read a second way that keeps rows
//      whole, and that reading is kept unless it read clearly less.
// Every reading is written to the log: pages, language, how sure, what was put right first.
export const recognize = (sources, options = {}) => timed('ocr', 'Read ' + sources.length + (sources.length === 1 ? ' page' : ' pages'), () => readPages(sources, options), (read) => ({ lang: options.lang || 'eng', sure: Math.round((read.pages || []).reduce((n, p) => n + (p.confidence || 0), 0) / Math.max(1, read.pages?.length || 0)), words: (read.pages || []).reduce((n, p) => n + (p.text || '').split(/\s+/).filter(Boolean).length, 0), fixed: [...new Set((read.pages || []).flatMap((p) => p.fixed || []))].join(',') }));
async function readPages(sources, { pdf = false, onPage, keep = false, prepare: ready = true, still = false, lang = 'eng' } = {}) {
  if (sources.length > MAX_PAGES) throw new Error('Up to ' + MAX_PAGES + ' pages at a time.');
  let worker;
  try { worker = await makeWorker((p) => onPage?.(current, sources.length, p), lang); }
  catch { throw new Error('The text reader couldn’t start. Reload the page and try again.'); }
  let current = 0;
  const pages = [];
  try {
    for (const source of sources) {
      current++;
      onPage?.(current, sources.length, 0);
      const bitmap = await openBitmap(source);
      const got = bitmap ? prepare(bitmap, ready, pdf || keep, still) : null, fixed = got ? got.fixed : [];
      let image = got ? got.canvas : source, picture = got?.picture, scale = 1;
      let data = await read(worker, image, '3', pdf && !got);
      // The tilt is measured from dark streaks, and a desk's grain or a ruled form can fool it: a poor reading is checked against the picture as it came.
      if (got?.untilted && strength(data).weak) {
        const plain = await read(worker, got.untilted.canvas, '3');
        if (strength(plain).sure > strength(data).sure) { data = plain; image = got.untilted.canvas; picture = got.untilted.picture; fixed.splice(fixed.indexOf('tilt'), 1); }
      }
      const size = got ? { width: image.width, height: image.height } : null;
      const lineHeight = median(tessLines(data.blocks).map((l) => l.bbox.y1 - l.bbox.y0));
      // Whole factors only: in tests ×2 kept ruled tables readable where ×1.8 or ×2.4 lost them.
      if (size && lineHeight && (lineHeight < SMALL_LINE || (strength(data).weak && lineHeight < 2 * SMALL_LINE))) {
        const factor = Math.min(lineHeight < 8 ? 3 : 2, Math.sqrt(MAX_PIXELS / (size.width * size.height)));
        if (factor > 1.15) {
          const big = enlarge(image, factor), again = await read(worker, big, '3');
          if (strength(again).sure >= strength(data).sure) { image = big; data = again; scale = factor; fixed.push('enlarged'); }
        }
      }
      if (got && ready && !still && (strength(data).weak || got.sideways)) {
        const small = fit(image, TRY_SIDE), order = got.sideways ? [1, 3, 2] : [2, 1, 3];
        let best = 0, top = strength(await read(worker, small, '3')).sure;
        for (const turns of order) {
          const s = strength(await read(worker, turned(small, turns), '3'));
          if (!s.weak && s.sure > 1.3 * top + 8) { best = turns; top = s.sure; }
          else if (best) break;   // found it; the rest can only be worse
        }
        if (best) {
          image = turned(image, best); data = await read(worker, image, '3'); fixed.push('turn');
          if (picture) picture = turned(picture, best);
          if (best % 2) [size.width, size.height] = [size.height, size.width];
        }
      }
      if (sideBySide(data)) {
        const other = await read(worker, image, '4', pdf && !got);
        // Rows kept whole are worth more than a few letters: the second way wins unless it read clearly less.
        if (strength(other).sure >= 0.97 * strength(data).sure) data = other;
      }
      const page = pageFromTesseract(data.blocks, scale);
      if (size) { page.width = size.width; page.height = size.height; }
      const moved = fixed.includes('sheet') || fixed.includes('turn');
      const pageWidth = (!moved && source.pageWidth) || paperWidth(page.width, page.height, !moved && source instanceof Blob ? imageDpi(new Uint8Array(await source.slice(0, 65536).arrayBuffer())) : 0);
      const made = pdf ? (picture ? await pagePdf(picture, page, pageWidth) : data.pdf ? new Uint8Array(data.pdf) : null) : null;
      pages.push({ text: data.text || '', confidence: data.confidence || 0, pdf: made, ...page, pageWidth, fixed, ...(keep && picture ? { picture } : {}) });
      bitmap?.close?.();
    }
  } finally { await worker.terminate().catch(() => {}); }
  return { pages };
}

// One searchable page: the picture, and each word written on top of itself in
// invisible ink (text render mode 3), stretched to the width it has in the picture.
async function pagePdf(picture, page, pageWidth) {
  const L = await libs.pdfLib();
  const doc = await L.PDFDocument.create({ updateMetadata: false });
  const blob = await new Promise((done) => picture.toBlob(done, 'image/jpeg', 0.85));
  const image = await doc.embedJpg(new Uint8Array(await blob.arrayBuffer()));
  const k = pageWidth / page.width, W = pageWidth, H = page.height * k;
  const sheet = doc.addPage([W, H]);
  sheet.drawImage(image, { x: 0, y: 0, width: W, height: H });
  const plain = await doc.embedFont(L.StandardFonts.Helvetica);
  let wide = null, known = null;   // a full font, only when a word has letters the standard one can't write
  sheet.pushOperators(L.pushGraphicsState(), L.setTextRenderingMode(L.TextRenderingMode.Invisible));
  for (const line of page.lines) {
    const size = Math.max(1, (line.y1 - line.y0) * k * 0.78);
    for (const word of line.words) {
      let text = word.text, font = plain;
      if (!WINANSI.test(text)) {
        if (!wide) {
          doc.registerFontkit(await libs.fontkit());
          wide = await doc.embedFont(await libs.fontBytes('NotoSans-Regular.ttf'), { subset: false });
          known = new Set(wide.getCharacterSet());
        }
        text = Array.from(text).filter((ch) => known.has(ch.codePointAt(0))).join(''); font = wide;
      }
      if (!text) continue;
      const natural = font.widthOfTextAtSize(text, size), width = (word.x1 - word.x0) * k;
      if (!(natural > 0) || !(width > 0)) continue;
      sheet.pushOperators(L.setCharacterSqueeze(Math.max(5, Math.min(1000, 100 * width / natural))));
      sheet.drawText(text, { x: word.x0 * k, y: H - line.y1 * k + 0.22 * size, size, font });
    }
  }
  sheet.pushOperators(L.popGraphicsState());
  return doc.save();
}
// What the standard PDF fonts can write: Latin-1 and the few extras of WinAnsi.
const WINANSI = /^[\x20-\x7e\xa0-\xff€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ]*$/;

// A photo's EXIF rotation is applied, the way Tesseract applies it itself.
async function openBitmap(source) {
  if (!(source instanceof Blob)) return source?.width ? source : null;
  try { const { openImage } = await import('./heic.js'); return await openImage(source); } catch { return null; }
}

function enlarge(bitmap, scale) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale); canvas.height = Math.round(bitmap.height * scale);
  const context = canvas.getContext('2d');
  context.imageSmoothingQuality = 'high';
  context.fillStyle = '#fff'; context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas;
}
const fit = (image, longest) => { const scale = longest / Math.max(image.width, image.height); return scale < 1 ? enlarge(image, scale) : image; };

// The picture turned a quarter turn clockwise, `turns` times.
function turned(image, turns) {
  const canvas = document.createElement('canvas'), side = turns % 2;
  canvas.width = side ? image.height : image.width; canvas.height = side ? image.width : image.height;
  const context = canvas.getContext('2d');
  context.translate(canvas.width / 2, canvas.height / 2); context.rotate(turns * Math.PI / 2);
  context.drawImage(image, -image.width / 2, -image.height / 2);
  return canvas;
}

// ---------- Getting a picture ready ----------

const WORK_SIDE = 3200;   // the longest side worked on: a 12-megapixel photo of a page still has 30-pixel letters at this size
const TRY_SIDE = 1500;    // the small copy used to find which way up a page is

// bitmap → { canvas, picture, fixed, sideways }. The canvas is what the reader
// sees: grey, evenly lit and level. `picture` (when asked for) is the same view
// in the photo's own colours. With `ready` off the picture is only drawn.
function prepare(bitmap, ready = true, wantPicture = false, still = false) {
  const fixed = [];
  const start = enlarge(bitmap, Math.min(1, WORK_SIDE / Math.max(bitmap.width, bitmap.height)));
  if (!ready) return { canvas: start, picture: wantPicture ? start : null, fixed, sideways: false };
  let img = start.getContext('2d').getImageData(0, 0, start.width, start.height);
  // A sheet of paper photographed on a desk: cut it out and flatten it.
  const quad = still ? null : findPage(img);
  if (sheetStandsOut(img, quad)) { const { width, height } = sheetSize(quad, WORK_SIDE); img = warp(img, quad, width, height); fixed.push('sheet'); }
  const colour = wantPicture ? (fixed.length ? toCanvas(img) : start) : null;
  if (isDarkPage(img)) { img = invert(img); fixed.push('dark'); }
  img = clean(img, 'grey');
  // Tilt, and whether the lines run across or down, measured on a small copy.
  const small = shrinkGray(img, 900), bands = textBands(small.gray, small.width, small.height, { range: 20, threshold: 150 });
  const down = textBands(transposed(small.gray, small.width, small.height), small.height, small.width, { range: 20, threshold: 150 });
  const sideways = down.sharp > 1.25 * bands.sharp, tilt = sideways ? 0 : bands.angle, flat = toCanvas(img);
  if (still || Math.abs(tilt) < 0.3) return { canvas: flat, picture: colour, fixed, sideways };
  fixed.push('tilt');
  return { canvas: levelled(flat, tilt), picture: colour && levelled(colour, tilt), fixed, sideways, untilted: { canvas: flat, picture: colour } };
}

function toCanvas(img) {
  const canvas = document.createElement('canvas'); canvas.width = img.width; canvas.height = img.height;
  canvas.getContext('2d').putImageData(new ImageData(img.data, img.width, img.height), 0, 0);
  return canvas;
}

// The picture turned by `tilt` degrees so its lines lie level. The canvas grows so no corner is lost.
function levelled(image, tilt) {
  const rad = tilt * Math.PI / 180, cos = Math.abs(Math.cos(rad)), sin = Math.abs(Math.sin(rad));
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(image.width * cos + image.height * sin); canvas.height = Math.ceil(image.width * sin + image.height * cos);
  const context = canvas.getContext('2d');
  context.imageSmoothingQuality = 'high';
  context.fillStyle = '#fff'; context.fillRect(0, 0, canvas.width, canvas.height);
  context.translate(canvas.width / 2, canvas.height / 2); context.rotate(rad);
  context.drawImage(image, -image.width / 2, -image.height / 2);
  return canvas;
}

// ---------- Page size ----------

// Dots per inch from a PNG (pHYs) or JPEG (JFIF density or EXIF resolution) header, or 0.
export function imageDpi(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), size = bytes.length;
  const tag = (at, text) => at + text.length <= size && [...text].every((c, i) => bytes[at + i] === c.charCodeAt(0));
  try {
    if (tag(1, 'PNG')) {
      for (let at = 8; at + 12 <= size; at += 12 + view.getUint32(at)) {
        if (tag(at + 4, 'pHYs')) return view.getUint8(at + 16) === 1 ? view.getUint32(at + 8) * 0.0254 : 0;
        if (tag(at + 4, 'IDAT')) break;
      }
    } else if (bytes[0] === 0xff && bytes[1] === 0xd8) {
      for (let at = 2; at + 4 <= size && bytes[at] === 0xff && bytes[at + 1] !== 0xda; at += 2 + view.getUint16(at + 2)) {
        if (bytes[at + 1] === 0xe0 && tag(at + 4, 'JFIF')) {
          const unit = bytes[at + 11], density = view.getUint16(at + 12);
          if (unit === 1) return density;
          if (unit === 2) return density * 2.54;
        }
        if (bytes[at + 1] === 0xe1 && tag(at + 4, 'Exif')) {
          const tiff = at + 10, little = bytes[tiff] === 0x49, ifd = tiff + view.getUint32(tiff + 4, little);
          let dpi = 0, unit = 2;
          for (let i = 0, count = view.getUint16(ifd, little); i < count; i++) {
            const entry = ifd + 2 + i * 12, id = view.getUint16(entry, little);
            if (id === 0x011a) { const value = tiff + view.getUint32(entry + 8, little); dpi = view.getUint32(value, little) / (view.getUint32(value + 4, little) || 1); }
            if (id === 0x0128) unit = view.getUint16(entry + 8, little);
          }
          if (dpi) return unit === 3 ? dpi * 2.54 : dpi;
        }
      }
    }
  } catch { /* a cut-off header has no usable DPI */ }
  return 0;
}

// Page width in points for an image of width × height pixels. A stated DPI is
// used when it gives a paper-sized page (72 and 96 are camera and screen
// defaults, not scan settings). Otherwise the long side becomes the long side of
// A4 or Letter, whichever shape is closer.
export function paperWidth(width, height, dpi = 0) {
  if (!width || !height) return 0;
  const long = Math.max(width, height), short = Math.min(width, height);
  if (dpi >= 100 && long / dpi <= 17.5 && long / dpi >= 2) return width / dpi * 72;
  const ratio = long / short;
  return width * (Math.abs(ratio - 11 / 8.5) < Math.abs(ratio - Math.SQRT2) ? 792 : 842) / long;
}

// Joins one-page PDFs from Tesseract into one searchable PDF. Tesseract sizes
// a page from a DPI guess, so each page is scaled to the width (in points) it
// should have: the PDF page it came from, or paperWidth() for an image.
export async function joinPdfs(parts, widths = []) {
  const { PDFDocument } = await libs.pdfLib();
  const out = await PDFDocument.create({ updateMetadata: false });
  for (const [i, bytes] of parts.entries()) {
    const src = await PDFDocument.load(bytes, { updateMetadata: false });
    for (const page of await out.copyPages(src, src.getPageIndices())) {
      const factor = widths[i] ? widths[i] / page.getWidth() : 1;
      if (Math.abs(factor - 1) > 0.01) page.scale(factor, factor);
      out.addPage(page);
    }
  }
  return out.save();
}

// Pages of a PDF as canvases at OCR resolution (about 200 dpi).
export async function pdfPagesForOcr(bytes, onPage) {
  const { renderPages, pageCount } = await import('./conv-pdf.js');
  const count = await pageCount(bytes);
  if (count > MAX_PAGES) throw new Error('This PDF has ' + count + ' pages. Up to ' + MAX_PAGES + ' at a time.');
  const scale = 2.8;
  const { images } = await renderPages(bytes, { scale, type: 'image/png', onPage });
  return images.map((image) => Object.assign(image.blob, { pageWidth: image.width / scale }));
}

// ---------- Tesseract output → plain lines ----------

const median = (values) => { const sorted = [...values].sort((a, b) => a - b); return sorted.length ? sorted[sorted.length >> 1] : 0; };
const mean = (values) => values.reduce((sum, v) => sum + v, 0) / (values.length || 1);
const tessLines = (blocks) => (blocks || []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines));

// Tesseract's `blocks` JSON as one page of lines for blocksFromOcr. A slightly
// rotated scan is straightened (coordinates only) from the line baselines, and
// each line gets `size`: Tesseract's x-height for the row, which tells headings
// from body text far better than the box height does.
export function pageFromTesseract(blocks, scale = 1) {
  const raw = tessLines(blocks);
  const slopes = raw.filter((l) => l.baseline && l.bbox.x1 - l.bbox.x0 > 8 * (l.bbox.y1 - l.bbox.y0)).map((l) => (l.baseline.y1 - l.baseline.y0) / (l.baseline.x1 - l.baseline.x0));
  const slope = Math.abs(median(slopes)) > 0.002 ? median(slopes) : 0;
  const lines = [];
  let width = 0, height = 0;
  for (const line of raw) {
    const words = (line.words || []).filter((w) => w.text.trim()).map((w) => {
      const cx = (w.bbox.x0 + w.bbox.x1) / 2, cy = (w.bbox.y0 + w.bbox.y1) / 2;
      return { text: w.text.trim(), x0: (w.bbox.x0 + slope * cy) / scale, x1: (w.bbox.x1 + slope * cy) / scale, y0: (w.bbox.y0 - slope * cx) / scale, y1: (w.bbox.y1 - slope * cx) / scale, confidence: w.confidence };
    });
    if (!words.length) continue;
    const row = line.rowAttributes, xHeight = row ? (row.rowHeight - row.ascenders - row.descenders) / scale : 0;
    width = Math.max(width, line.bbox.x1 / scale); height = Math.max(height, line.bbox.y1 / scale);
    lines.push({
      text: words.map((w) => w.text).join(' '), words, confidence: line.confidence,
      x0: Math.min(...words.map((w) => w.x0)), x1: Math.max(...words.map((w) => w.x1)), y0: median(words.map((w) => w.y0)), y1: median(words.map((w) => w.y1)),
      size: xHeight > 0 ? xHeight : undefined,
    });
  }
  return { width, height, lines };
}

// ---------- Lines → blocks ----------

const STRONG = '•●▪■◦‣∙·○';              // a bullet, even on a single line
const WEAK = '*-–—»«°®©+>¢~=¤.,e0oOc';     // how OCR often reads a bullet: only trusted on 2+ lines in a row
const hasLetter = (text) => /[\p{L}\p{N}]/u.test(text);
const glue = (a, b) => !a ? b : /\p{L}[-‐¬]$/u.test(a) && /^\p{Ll}/u.test(b) ? a.slice(0, -1) + b : a + ' ' + b;

function isGarbage(text, confidence) {
  const solid = text.replace(/\s/g, ''), letters = (solid.match(/[\p{L}\p{N}]/gu) || []).length;
  if (!letters) return true;
  const share = letters / solid.length, wordLength = solid.length / text.split(/\s+/).length;
  return (confidence < 25 && (share < 0.6 || wordLength <= 3)) || (confidence < 50 && share < 0.4);
}

// One input line as a row: words with boxes (spread along the line when the
// caller gave none), stray table rules removed.
function toRow(line) {
  let words = line.words?.length ? line.words.map((w) => ({ ...w, text: String(w.text).trim() })) : null;
  if (!words) {
    const parts = String(line.text).trim().split(/\s+/).filter(Boolean), total = parts.join(' ').length || 1, unit = (line.x1 - line.x0) / total;
    let at = 0;
    words = parts.map((text) => { const w = { text, x0: line.x0 + at * unit, x1: line.x0 + (at + text.length) * unit, y0: line.y0, y1: line.y1 }; at += text.length + 1; return w; });
  }
  const tidy = (text) => (text.includes(']') ? text : text.replace(/^[|[]+(?=[\p{L}\p{N}$])/u, '')).replace(/([\p{L}\p{N}.,%])[|\]]+$/u, text.includes('[') ? '$&' : '$1');
  words = words.map((w) => ({ ...w, text: tidy(w.text) }))
    .filter((w) => w.text && !/^[|[\]_]+$/.test(w.text)).sort((a, b) => a.x0 - b.x0);
  return makeRow(words, line.confidence ?? 100, line.size);
}

function makeRow(words, confidence, size) {
  const y0 = Math.min(...words.map((w) => w.y0)), y1 = Math.max(...words.map((w) => w.y1));
  return { words, confidence, size, x0: words[0]?.x0, x1: Math.max(...words.map((w) => w.x1)), y0, y1, cy: (y0 + y1) / 2, text: words.map((w) => w.text).join(' ') };
}

// Reading order. Returns flows: runs of rows read top to bottom, each with the
// left and right edge of the column it sits in. The page is cut into sections
// at tall empty bands, and each section is checked for a column gutter on its
// own, so columns above a full-width table or list don't drag those in.
function flowsOf(rows, em, bounds) {
  const flows = [];
  const add = (part, edges) => { const last = flows[flows.length - 1]; if (last && last.bounds === edges) last.rows.push(...part); else flows.push({ rows: [...part], bounds: edges }); };
  const sections = [];
  let bottom = -Infinity;
  for (const row of [...rows].sort((a, b) => a.y0 - b.y0)) {
    if (row.y0 - bottom > 1.8 * em) sections.push([]);
    sections[sections.length - 1].push(row); bottom = Math.max(bottom, row.y1);
  }
  let tail = null;   // where a longer left column may carry on below the right one
  for (const section of sections) {
    if (tail && section.every((row) => row.x1 < tail.x) && tail.right < tail.left - 1.5 * em) {
      flows[tail.flow].rows.push(...section); tail.left = Math.max(...section.map((r) => r.y1)); continue;
    }
    tail = null;
    const gutter = section.length >= 6 ? findGutter(section, em) : null;
    if (!gutter) { add(section, bounds); continue; }
    const pieces = [];
    for (const row of section) {
      const left = row.words.filter((w) => w.x1 < gutter.x), right = row.words.filter((w) => w.x0 > gutter.x);
      if (gutter.covers(row)) pieces.push({ row, side: 0 });
      else {
        if (left.length) pieces.push({ row: makeRow(left, row.confidence, row.size), side: -1 });
        if (right.length) pieces.push({ row: makeRow(right, row.confidence, row.size), side: 1 });
      }
    }
    pieces.sort((a, b) => a.row.cy - b.row.cy);
    // Rows that cross the gutter split the section into bands; each band reads left column, then right.
    let band = [];
    const flush = () => {
      tail = null;
      for (const side of [-1, 1]) {
        const part = band.filter((p) => p.side === side).map((p) => p.row), bottom = Math.max(...part.map((r) => r.y1));
        if (part.length) flows.push(...flowsOf(part, em, { x0: Math.min(...part.map((r) => r.x0)), x1: Math.max(...part.map((r) => r.x1)), column: true }));
        if (side < 0 && part.length) tail = { x: gutter.x, flow: flows.length - 1, left: bottom, right: -Infinity };
        else if (tail && part.length) tail.right = bottom;
      }
      band = [];
    };
    for (const piece of pieces) {
      if (piece.side) band.push(piece); else { if (band.length) flush(); tail = null; add([piece.row], bounds); }
    }
    if (band.length) flush();
  }
  return flows;
}

// A gutter is a vertical strip that a run of rows leaves empty, with text on
// both sides that looks like prose (left lines run up to the strip). Table
// columns fail the prose test and are left to the table finder.
function findGutter(rows, em) {
  const sorted = [...rows].sort((a, b) => a.cy - b.cy);
  const x0 = Math.min(...rows.map((r) => r.x0)), x1 = Math.max(...rows.map((r) => r.x1)), step = em / 2;
  if (x1 - x0 < 16 * em) return null;
  const covers = (row, x) => row.words.some((w, i) => x >= w.x0 - step / 2 && x <= Math.max(w.x1, i + 1 < row.words.length && row.words[i + 1].x0 - w.x1 < em ? row.words[i + 1].x0 : 0) + step / 2);
  const scores = [];
  for (let x = x0 + (x1 - x0) * 0.15; x <= x1 - (x1 - x0) * 0.15; x += step) {
    let best = 0, left = 0, right = 0;
    for (const row of sorted) {
      if (covers(row, x)) { left = right = 0; continue; }
      if (row.x0 < x) left++;
      if (row.x1 > x) right++;
      best = Math.max(best, Math.min(left, right));
    }
    scores.push({ x, best });
  }
  const top = Math.max(0, ...scores.map((s) => s.best));
  if (top < 3) return null;
  let run = null, widest = null;
  for (const s of scores) {
    if (s.best >= top * 0.7) { run = run ? { x0: run.x0, x1: s.x } : { x0: s.x, x1: s.x }; if (!widest || run.x1 - run.x0 > widest.x1 - widest.x0) widest = run; }
    else run = null;
  }
  if (!widest) return null;
  // The strip itself: between the text that ends left of it and the text that starts right of it.
  const middle = (widest.x0 + widest.x1) / 2, open = sorted.filter((r) => !covers(r, middle));
  const left = open.map((r) => r.words.filter((w) => w.x1 < middle)).filter((w) => w.length), right = open.map((r) => r.words.filter((w) => w.x0 > middle)).filter((w) => w.length);
  const from = Math.max(...left.map((w) => w[w.length - 1].x1)), to = Math.min(...right.map((w) => w[0].x0));
  if (left.length < 3 || right.length < 3 || to - from < em / 2) return null;
  // A side that is mostly numbers is a table's columns, not a column of prose.
  const numbers = (side) => { const all = side.flat(); return all.filter((w) => /^[\p{Sc}(+-]?[\d.,:%/-]*\d[\d.,:%/-]*\)?$/u.test(w.text)).length / (all.length || 1); };
  if (numbers(left) > 0.5 || numbers(right) > 0.5) return null;
  const leftEdge = Math.min(...left.map((w) => w[0].x0)), full = left.filter((w) => w[w.length - 1].x1 > from - (from - leftEdge) * 0.25).length;
  if (full < left.length * 0.4 || mean(left.map((w) => w.length)) < 2.5 || mean(right.map((w) => w.length)) < 2.5) return null;
  return { x: (from + to) / 2, covers: (row) => covers(row, (from + to) / 2) };
}

// Rows top to bottom; pieces that sit on the same line (table cells, a bullet
// read apart from its text) become one row.
function mergeRows(rows) {
  const out = [];
  for (const row of [...rows].sort((a, b) => a.cy - b.cy)) {
    const last = out[out.length - 1];
    if (last && Math.min(last.y1, row.y1) - Math.max(last.y0, row.y0) > 0.5 * Math.min(last.y1 - last.y0, row.y1 - row.y0)) {
      out[out.length - 1] = makeRow([...last.words, ...row.words].sort((a, b) => a.x0 - b.x0), Math.min(last.confidence, row.confidence), last.size && row.size ? Math.max(last.size, row.size) : last.size || row.size);
    } else out.push(row);
  }
  return out.filter((r) => hasLetter(r.text));
}

function listMarker(row) {
  const first = row.words[0].text, more = row.words.length > 1;
  let m;
  if (more && (m = /^\(?(\d{1,3})[.)]$/.exec(first))) return { ordered: true, n: +m[1], drop: 1 };
  if (more && (m = /^\(?([a-z])\)$/.exec(first))) return { ordered: true, n: m[1].charCodeAt(0) - 96, drop: 1 };
  if ((m = /^(\d{1,3})[.)](?=\p{Lu})/u.exec(first))) return { ordered: true, n: +m[1], cut: m[0].length };
  if (more && first.length === 1 && (STRONG + WEAK).includes(first)) {
    const letter = /[e0oOc]/.test(first);
    if (letter && !(/^[\p{Lu}\d]/u.test(row.words[1].text) || (row.words[0].confidence ?? 100) < 70)) return null;
    return { ordered: false, strong: STRONG.includes(first), drop: 1 };
  }
  if (first.length > 1 && (STRONG + '*»«°®©¢¤').includes(first[0]) && /\p{L}/u.test(first[1])) return { ordered: false, strong: STRONG.includes(first[0]), cut: 1 };
  return null;
}

// Cells of a row: words split where the gap is far wider than a space.
function cellsOf(row, em) {
  const cells = [];
  for (const word of row.words) {
    const last = cells[cells.length - 1];
    if (last && word.x0 - last.x1 <= 1.5 * em) { last.x1 = Math.max(last.x1, word.x1); last.text += ' ' + word.text; }
    else cells.push({ x0: word.x0, x1: word.x1, text: word.text });
  }
  return cells;
}

// Column ranges shared by a run of rows, or null when the cells don't line up.
function tableColumns(rowCells) {
  const columns = [];
  for (const cell of rowCells.flat().sort((a, b) => a.x0 - b.x0)) {
    const last = columns[columns.length - 1];
    if (last && cell.x0 <= last.x1) last.x1 = Math.max(last.x1, cell.x1); else columns.push({ x0: cell.x0, x1: cell.x1 });
  }
  if (columns.length < 2) return null;
  for (const cells of rowCells) {
    const used = cells.map((cell) => columns.findIndex((c) => cell.x0 >= c.x0 && cell.x1 <= c.x1));
    if (new Set(used).size !== used.length) return null;
  }
  return columns;
}

function blocksOfFlow({ rows, bounds }, em, body) {
  const out = [], count = rows.length;
  const ratio = (row) => (row.size || (row.y1 - row.y0) * 0.5) / body;
  const pitches = rows.slice(1).map((row, i) => row.cy - rows[i].cy).filter((d) => d < 2.2 * em);
  const pitch = median(pitches) || 1.3 * em;
  const width = bounds.x1 - bounds.x0, middle = (bounds.x0 + bounds.x1) / 2;
  const alignOf = (row) => {
    const left = row.x0 - bounds.x0, right = bounds.x1 - row.x1;
    if (left > (bounds.page ? 0.2 : 0.05) * width && right > 0.4 * left && Math.abs((row.x0 + row.x1) / 2 - middle) <= Math.max(0.6 * em, 0.04 * width)) return 'center';
    return left > 0.5 * width && right < em ? 'right' : undefined;
  };

  // Tables: 3+ rows in a row whose cells fall into the same column ranges.
  const table = new Array(count).fill(null), cells = rows.map((row) => (listMarker(row)?.drop && cellsOf(row, em)[0].text === row.words[0].text ? [] : cellsOf(row, em)));
  for (let i = 0; i < count; i++) {
    if (cells[i].length < 2) continue;
    let limit = i + 1, end = 0, columns = null;
    while (limit < count && cells[limit].length >= 2 && rows[limit].cy - rows[limit - 1].cy <= 2.2 * pitch) limit++;
    for (let j = i + 3; j <= limit; j++) { const fit = tableColumns(cells.slice(i, j)); if (!fit) break; columns = fit; end = j; }
    if (columns) { for (let k = i; k < end; k++) table[k] = { start: i, end, columns }; i = end - 1; }
  }

  // Lists: a numbered item needs its neighbour (1. then 2.), a doubtful bullet needs another bullet next to it.
  const marker = rows.map((row, i) => (table[i] ? null : listMarker(row))), item = new Array(count).fill(false);
  for (let i = 0; i < count; i++) {
    if (!marker[i]) continue;
    if (!marker[i].ordered && marker[i].strong) item[i] = true;
    let j = i + 1;
    while (j < count && !table[j] && rows[j].x0 > rows[i].x0 + 0.5 * em && rows[j].cy - rows[j - 1].cy < 1.6 * pitch) j++;   // wrapped lines and nested items
    if (j >= count || !marker[j] || rows[j].cy - rows[j - 1].cy > 2.5 * pitch) continue;
    if (marker[i].ordered ? marker[j].ordered && marker[j].n === marker[i].n + 1 : !marker[j].ordered && Math.abs(rows[j].x0 - rows[i].x0) < 4 * em) item[i] = item[j] = true;
  }

  // The right edge a paragraph line would wrap at: the widest line in its run of evenly spaced lines.
  const flowRight = Math.max(...rows.map((r) => r.x1)), right = new Array(count).fill(flowRight), narrow = new Array(count).fill(false);
  for (let i = 0; i < count;) {
    let j = i + 1;
    while (j < count && !table[j] && !table[j - 1] && !item[j] && !item[j - 1] && rows[j].cy - rows[j - 1].cy < 1.4 * pitch && Math.abs(ratio(rows[j]) - ratio(rows[j - 1])) < 0.2) j++;
    const widest = Math.max(...rows.slice(i, j).map((r) => r.x1));
    for (let k = i; k < j; k++) { if (j - i >= 3) right[k] = widest; narrow[k] = j - i >= 2 && widest < bounds.x0 + 0.6 * width; }
    i = j;
  }

  const textOf = (row, mark) => (mark?.cut ? row.text.slice(mark.cut).trim() : mark?.drop ? row.words.slice(mark.drop).map((w) => w.text).join(' ') : row.text);
  const plainish = (row) => row.words.length <= 8 && row.text.length <= 60 && /^[\p{Lu}\d]/u.test(row.text) && !/[.,;:!?]$/.test(row.text);
  const headingOf = (i) => {
    const row = rows[i], r = ratio(row), prev = rows[i - 1], next = rows[i + 1];
    if (table[i] || item[i]) return 0;
    const tall = row.y1 - row.y0 >= 1.1 * em && !(/[.,;]$/.test(row.text) && r < 1.6);   // a stray size reading on a normal line is not a heading
    if (r >= 1.3 && row.words.length <= 20 && tall) return r;
    const short = row.x1 < bounds.x1 - 0.2 * width || alignOf(row) === 'center';
    if (r >= 1.12 && short && row.words.length <= 14 && /^[\p{Lu}\d]/u.test(row.text) && !/[.,;]$/.test(row.text)) return r;
    // Body-sized: a short line set apart from what is above and tight to the text below it.
    // It also has to stop early: a line that ends where the next word no longer fits is just wrapped text.
    if (!plainish(row) || !next || table[i + 1] || flowRight - row.x1 <= next.words[0].x1 - next.words[0].x0 + 1.2 * em) return 0;
    if (!prev && bounds.column) return 0;   // the top line of a column is usually mid-paragraph
    const above = prev ? row.y0 - prev.y1 : Infinity, below = next.y0 - row.y1;
    const texty = item[i + 1] || next.words.length >= 4;
    return below < 1.2 * em && above > Math.max(1.5 * below, 0.9 * em) && texty && !(plainish(next) && !item[i + 1] && next.x1 < bounds.x1 - 0.2 * width) ? 1 : 0;
  };

  let current = null, listBase = null;
  for (let i = 0; i < count; i++) {
    const row = rows[i], prev = rows[i - 1], gap = prev ? row.cy - prev.cy : Infinity;
    if (table[i]) {
      if (table[i].start === i) {
        const { columns, end } = table[i];
        out.push({ t: 'table', rows: rows.slice(i, end).map((_, k) => columns.map((c) => { const cell = cells[i + k].find((x) => x.x0 >= c.x0 && x.x1 <= c.x1); return cell ? [{ text: cell.text }] : []; })) });
      }
      current = null; continue;
    }
    if (item[i]) {
      if (out[out.length - 1]?.t !== 'li') listBase = row.x0;
      current = { t: 'li', ordered: marker[i].ordered, depth: Math.max(0, Math.min(4, Math.round((row.x0 - listBase) / (1.5 * em)))), n: marker[i].ordered ? marker[i].n : 1, runs: [{ text: textOf(row, marker[i]) }], x0: row.x0 };
      out.push(current); continue;
    }
    if (current?.t === 'li' && gap < 1.6 * pitch && row.x0 > current.x0 + 0.5 * em) {
      // An indented line after an item that had room left is the next item with its bullet lost, not a wrapped line.
      const lost = !current.ordered && /^[\p{Lu}\d]/u.test(row.text) && flowRight - prev.x1 > row.words[0].x1 - row.words[0].x0 + 1.2 * em;
      if (lost) { current = { ...current, runs: [{ text: row.text }] }; out.push(current); } else current.runs[0].text = glue(current.runs[0].text, row.text);
      continue;
    }
    const heading = headingOf(i);
    if (heading) {
      if (current?.t === 'h' && Math.abs(current.ratio - heading) < 0.12 && gap < 1.7 * (row.y1 - row.y0)) { current.runs[0].text += ' ' + row.text; continue; }
      current = { t: 'h', level: 0, ratio: heading, runs: [{ text: row.text }], align: alignOf(row) };
      out.push(current); continue;
    }
    const align = alignOf(row), firstWord = row.words[0].x1 - row.words[0].x0;
    const sameSize = prev && (Math.abs(ratio(row) - ratio(prev)) < 0.25 || Math.abs(row.y1 - row.y0 - (prev.y1 - prev.y0)) < 0.3 * em);
    const continues = current?.t === 'p' && gap < 1.4 * pitch && sameSize && current.align === align;
    if (continues && (narrow[i] || align)) { current.runs[0].text += '\n' + row.text; current.lines++; continue; }
    if (continues && row.x0 - current.left < 0.8 * em && !(current.lines > 1 && current.left - row.x0 > 0.8 * em) && right[i] - prev.x1 <= firstWord + 1.2 * em) {
      current.runs[0].text = glue(current.runs[0].text, row.text); current.left = row.x0; current.lines++; continue;
    }
    current = { t: 'p', runs: [{ text: row.text }], align, left: row.x0, lines: 1 };
    out.push(current);
  }
  return out;
}

// pages: [{ width, height, lines: [{ text, x0, y0, x1, y1, words?, confidence?, size? }] }]
// in pixels. `words` are { text, x0, y0, x1, y1, confidence? }; `size` is the
// x-height when known. Returns { title, blocks } (docs/conversion-model.md).
export function blocksFromOcr(pages) {
  const blocks = [];
  let pageEnd = false;
  for (const page of pages || []) {
    const rows = (page.lines || []).filter((l) => l && String(l.text || '').trim() && !isGarbage(String(l.text).trim(), l.confidence ?? 100)).map(toRow).filter((r) => r.words.length);
    if (!rows.length) continue;
    const em = median(rows.map((r) => r.y1 - r.y0)) || 1, body = median(rows.flatMap((r) => new Array(r.words.length).fill(r.size || (r.y1 - r.y0) * 0.5)));
    const bounds = rows.length >= 3 || !page.width ? { x0: Math.min(...rows.map((r) => r.x0)), x1: Math.max(...rows.map((r) => r.x1)) } : { x0: 0, x1: page.width, page: true };   // too few lines to see the margins: measure against the page
    for (const flow of flowsOf(rows, em, bounds)) {
      flow.rows = mergeRows(flow.rows);
      if (!flow.rows.length) continue;
      const next = blocksOfFlow(flow, em, body), last = blocks[blocks.length - 1], first = next[0];
      // A paragraph that runs on into the next column or page.
      if (last?.t === 'p' && first?.t === 'p' && !last.align && !first.align && (flow.bounds.column || pageEnd) && !/[.!?:;"”’)\]]$/.test(last.runs[0].text) && /^\p{Ll}/u.test(first.runs[0].text)) {
        last.runs[0].text = glue(last.runs[0].text, first.runs[0].text); next.shift();
      }
      pageEnd = false;
      blocks.push(...next);
    }
    pageEnd = true;
  }
  // Text that wraps round a picture comes out one line per paragraph. A line
  // that stops mid-sentence and is followed by a lower-case start is the same
  // paragraph, so join them.
  for (let i = blocks.length - 1; i > 0; i--) {
    const last = blocks[i - 1], next = blocks[i];
    if (last.t === 'p' && next.t === 'p' && !last.align && !next.align && /[\p{L}\p{N},\-]$/u.test(last.runs[0].text) && /^\p{Ll}/u.test(next.runs[0].text)) { last.runs[0].text = glue(last.runs[0].text, next.runs[0].text); blocks.splice(i, 1); }
  }
  // Heading levels from the distinct sizes present, largest first. Sizes within
  // 10% are one level (a pixel of x-height is that much on a normal scan).
  // Body-sized headings come after them, or share the last level when that one
  // is only slightly larger than body text.
  const sizes = [];
  for (const r of blocks.filter((b) => b.t === 'h' && b.ratio >= 1.12).map((b) => b.ratio).sort((a, b) => b - a)) if (!sizes.length || r < sizes[sizes.length - 1] / 1.1) sizes.push(r);
  const plainLevel = Math.min(6, Math.max(2, sizes.length + (sizes.length && sizes[sizes.length - 1] < 1.3 ? 0 : 1)));
  for (const block of blocks) {
    if (block.t === 'h') block.level = block.ratio >= 1.12 ? Math.min(5, sizes.findIndex((s) => block.ratio >= s / 1.1) + 1) : plainLevel;
    delete block.ratio; delete block.x0; delete block.left; delete block.lines;
    if (!block.align) delete block.align;
  }
  return { title: blocks.find((b) => b.t === 'h')?.runs[0].text || '', blocks };
}

// The same structure as plain text: flowing paragraphs with a blank line
// between, list items on their own lines, table cells split by tabs.
export function textFromOcr(pages) {
  const { blocks } = blocksFromOcr(pages), text = (runs) => runs.map((r) => r.text).join('');
  let out = '';
  blocks.forEach((b, i) => {
    const line = b.t === 'li' ? '  '.repeat(b.depth) + (b.ordered ? b.n + '. ' : '• ') + text(b.runs) : b.t === 'table' ? b.rows.map((row) => row.map(text).join('\t')).join('\n') : text(b.runs);
    const prev = blocks[i - 1], sameList = prev && b.t === 'li' && prev.t === 'li' && (b.ordered === prev.ordered || b.depth || prev.depth);
    out += (i ? (sameList ? '\n' : '\n\n') : '') + line;
  });
  return out;
}
