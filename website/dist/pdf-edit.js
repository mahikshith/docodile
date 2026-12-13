// The PDF editor's engine: takes the open PDFs, the page list and the things
// placed on the pages, and writes the edited PDF with pdf-lib.
//
// Everything placed on a page is an item in the page's own view: points from
// the top-left corner of the page as it is shown, whatever way the page is
// turned inside the file. One matrix per page maps that view onto the file's
// own axes, so text, pictures and shapes are all drawn the same simple way.
import * as libs from './libs.js';
import { openPdf } from './conv-pdf.js';
import { timed } from './log.js';

export const LINE = 1.2;
// The typefaces on offer. A changed paragraph gets the one closest to the
// PDF's own font (`faceFor`). Sans, Serif and Typewriter use the standard PDF
// fonts when the text fits them (nothing is added to the file); otherwise, and
// for every other face, the free font file is put in. `base` is where the
// baseline sits in a line of height LINE, as the browser places it for the
// same font. `like` names the font it stands in for, shown in the picker.
const BI = '../pdfjs/standard_fonts/LiberationSans-BoldItalic.ttf';
export const FACES = {
  sans: { label: 'Liberation Sans', like: 'Arial', css: 'DocoSans', generic: 'sans-serif', base: 0.9465, std: ['Helvetica', 'Helvetica-Bold', 'Helvetica-Oblique', 'Helvetica-BoldOblique'], files: ['LiberationSans-Regular.ttf', 'LiberationSans-Bold.ttf', 'LiberationSans-Italic.ttf', BI] },
  serif: { label: 'Liberation Serif', like: 'Times', css: 'DocoSerif', generic: 'serif', base: 0.9375, std: ['Times-Roman', 'Times-Bold', 'Times-Italic', 'Times-BoldItalic'], files: ['LiberationSerif-Regular.ttf', 'LiberationSerif-Bold.ttf', 'LiberationSerif-Italic.ttf', 'LiberationSerif-Bold.ttf'] },
  mono: { label: 'Noto Sans Mono', like: 'Courier', css: 'DocoMono', generic: 'monospace', base: 0.988, std: ['Courier', 'Courier-Bold', 'Courier-Oblique', 'Courier-BoldOblique'], files: ['NotoSansMono-Regular.ttf', 'NotoSansMono-Regular.ttf', 'NotoSansMono-Regular.ttf', 'NotoSansMono-Regular.ttf'] },
  carlito: { label: 'Carlito', like: 'Calibri', css: 'DocoCarlito', generic: 'sans-serif', base: 0.9418, files: ['Carlito-Regular.ttf', 'Carlito-Bold.ttf', 'Carlito-Italic.ttf', 'Carlito-Bold.ttf'] },
  caladea: { label: 'Caladea', like: 'Cambria', css: 'DocoCaladea', generic: 'serif', base: 0.925, files: ['Caladea-Regular.ttf', 'Caladea-Bold.ttf', 'Caladea-Italic.ttf', 'Caladea-Bold.ttf'] },
  garamond: { label: 'EB Garamond', like: 'Garamond', css: 'DocoGaramond', generic: 'serif', base: 0.9545, files: ['EBGaramond-Regular.ttf', 'EBGaramond-Bold.ttf', 'EBGaramond-Italic.ttf', 'EBGaramond-Bold.ttf'] },
  lato: { label: 'Lato', css: 'DocoLato', generic: 'sans-serif', base: 0.987, files: ['Lato-Regular.ttf', 'Lato-Bold.ttf', 'Lato-Italic.ttf', 'Lato-Bold.ttf'] },
  opensans: { label: 'Open Sans', css: 'DocoOpenSans', generic: 'sans-serif', base: 0.9879, files: ['OpenSans-Regular.ttf', 'OpenSans-Bold.ttf', 'OpenSans-Italic.ttf', 'OpenSans-Bold.ttf'] },
  roboto: { label: 'Roboto', css: 'DocoRoboto', generic: 'sans-serif', base: 0.9418, files: ['Roboto-Regular.ttf', 'Roboto-Bold.ttf', 'Roboto-Italic.ttf', 'Roboto-Bold.ttf'] },
  notosans: { label: 'Noto Sans', css: 'DocoNotoSans', generic: 'sans-serif', base: 0.988, files: ['NotoSans-Regular.ttf', 'NotoSans-Bold.ttf', 'NotoSans-Italic.ttf', 'NotoSans-Bold.ttf'] },
  notoserif: { label: 'Noto Serif', css: 'DocoNotoSerif', generic: 'serif', base: 0.988, files: ['NotoSerif-Regular.ttf', 'NotoSerif-Bold.ttf', 'NotoSerif-Italic.ttf', 'NotoSerif-Bold.ttf'] },
  sourcesans: { label: 'Source Sans 3', like: 'Source Sans Pro', css: 'DocoSourceSans', generic: 'sans-serif', base: 0.912, files: ['SourceSans3-Regular.ttf', 'SourceSans3-Bold.ttf', 'SourceSans3-Italic.ttf', 'SourceSans3-Bold.ttf'] },
};
// The face for text that replaces words set in `font` (the PDF's font name,
// such as "ABCDEF+Calibri-Bold"): by name first, then by what pdf.js says
// about it (serif, monospace).
const BY_NAME = [
  [/courier|cousine|liberationmono|nimbusmono|monospace|consola|menlo|dejavusansmono|robotomono|sourcecode|lucidaconsole/, 'mono'],
  [/calibri|carlito/, 'carlito'], [/cambria|caladea/, 'caladea'], [/garamond/, 'garamond'],
  [/opensans/, 'opensans'], [/robotoslab/, 'serif'], [/roboto/, 'roboto'], [/lato/, 'lato'],
  [/notoserif/, 'notoserif'], [/notosans/, 'notosans'], [/sourcesans/, 'sourcesans'],
  [/times|tinos|liberationserif|nimbusrom|georgia|bookantiqua|palatino|cmr\d|lmroman|cmunrm|stix|minion/, 'serif'],
  [/arial|helvetica|arimo|liberationsans|nimbussans|verdana|tahoma|segoe|dejavusans/, 'sans'],
];
export function faceFor(font, { serif = false, mono = false } = {}) {
  const plain = String(font || '').replace(/^[A-Z]{6}\+/, '').toLowerCase().replace(/[^a-z0-9]/g, '');
  for (const [pattern, face] of BY_NAME) if (pattern.test(plain)) return face;
  return mono ? 'mono' : serif ? 'serif' : 'sans';
}
// What the file's own font can write, from the font object pdf.js hands the
// page (opened with `fontExtraProperties`): character -> [code, width in 1/1000
// em], the lowest code for each character whose ToUnicode entry is exactly one
// code point (white space only counts as a space) and whose glyph is in the
// font (the space needs no glyph). Null for fonts that can't be
// written again: not embedded, Type 3, vertical, no ToUnicode, or composite
// with a CMap other than Identity-H (pdf.js gives that one an empty name and a
// single 2-byte range over everything). `two` means 2-byte codes.
export function ownTable(font) {
  if (!font || font.missingFile || !font.data || font.isType3Font || font.vertical || !font.toUnicode || !font.toFontChar) return null;
  let two = false;
  if (font.composite) {
    const cm = font.cMap, range = cm?.codespaceRanges;
    const identity = !!cm && !cm.vertical && (cm.name === 'Identity-H' || (!cm.name && !cm.useCMap && cm.numCodespaceRanges === 1 && Array.isArray(range?.[1]) && range[1].length === 2 && range[1][0] === 0 && range[1][1] === 0xFFFF && !Object.keys(cm._map || {}).length));
    if (!identity) return null;
    two = true;
  }
  const map = font.toUnicode._map || font.toUnicode;
  const plain = typeof map.firstChar === 'number' && typeof map.lastChar === 'number' && !font.toUnicode._map;
  // Some producers map the space to several white-space characters (Word: tab, return, space); that is a space.
  // Word also maps its hyphen to hyphen, soft hyphen and hyphen at once; that is a hyphen.
  const unicodeOf = (code) => { const u = plain ? (code >= map.firstChar && code <= map.lastChar ? String.fromCharCode(code) : undefined) : map[code]; return typeof u === 'string' && u.length > 1 && !u.trim() ? ' ' : typeof u === 'string' && /^(?:[-\u2010\u2011]?\u00AD[\u2010\u2011-]|-[\u2010\u2011])$/.test(u) ? '-' : u; };
  const codes = new Map();
  const list = Object.keys(font.toFontChar).map(Number).filter((c) => Number.isInteger(c) && c >= 0 && c < (two ? 65536 : 256)).sort((a, b) => a - b);
  // pdf.js keeps no glyph for an empty outline, so the space has no entry there; it needs none.
  const spaces = [];
  for (let code = 0; code < (two ? 65536 : 256) && !spaces.length; code++) if (font.toFontChar[code] === undefined && unicodeOf(code) === ' ') spaces.push(code);
  for (const code of [...list, ...spaces]) {
    if (font.toFontChar[code] === undefined && !spaces.includes(code)) continue;
    const u = unicodeOf(code);
    if (typeof u !== 'string' || Array.from(u).length !== 1 || u.codePointAt(0) < 32 || codes.has(u)) continue;
    const width = font.widths?.[code] ?? font.defaultWidth;
    if (!Number.isFinite(width)) continue;
    codes.set(u, [code, width]);
  }
  // TeX fonts often file their hyphen under the soft hyphen (or U+2010): that glyph writes a typed hyphen too.
  if (!codes.has('-')) for (const alt of ['\u00AD', '\u2010', '\u2011']) if (codes.has(alt)) { codes.set('-', codes.get(alt)); break; }
  return codes.size ? { two, codes } : null;
}
// How the page itself spaced a font, from pdf.js's operator list: the
// adjustment each pair of letters got inside TJ arrays (kerning, and the
// rounding some producers put on every letter), in 1/1000 em added to the
// first letter's advance, kept when it is the same nearly every time; and,
// for fonts with no space character, the gap words were set apart by (TeX
// draws no spaces). `fid` is pdf.js's name for the font.
export function learnSpacing(list, OPS, fid) {
  const pairs = new Map(), gaps = [];
  let font = null;
  for (let k = 0; k < (list?.fnArray?.length || 0); k++) {
    const fn = list.fnArray[k], args = list.argsArray[k];
    if (fn === OPS.setFont) { font = args?.[0]; continue; }
    if (fn !== OPS.showText || font !== fid || !Array.isArray(args?.[0])) continue;
    let prev = null, adj = 0;
    for (const g of args[0]) {
      if (typeof g === 'number') { adj += g; continue; }
      const u = g && typeof g.unicode === 'string' ? (Array.from(g.unicode).length === 1 ? g.unicode : g.unicode && !g.unicode.trim() ? ' ' : null) : null;
      if (prev && u) {
        const shift = -adj;
        if (prev !== ' ' && u !== ' ' && shift > 150 && shift < 700) gaps.push(shift);
        else { const key = prev + u; if (!pairs.has(key)) pairs.set(key, []); pairs.get(key).push(shift); }
      }
      prev = u; adj = 0;
    }
  }
  const median = (list) => { const s = [...list].sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };
  const kern = {};
  for (const [key, values] of pairs) {
    const m = median(values);
    if (Math.abs(m) < 0.5 || Math.abs(m) > 150) continue;
    if (values.filter((v) => Math.abs(v - m) <= Math.max(1.5, Math.abs(m) * 0.1)).length >= values.length * 0.6) kern[key] = m;
  }
  return { kern, gap: gaps.length >= 3 ? median(gaps) : 0 };
}
// A font's name as people know it: "ABCDEF+Calibri-Bold" is "Calibri-Bold".
export const plainFontName = (name) => String(name || '').replace(/^[A-Z]{6}\+/, '');
const variant = (item) => (item.bold ? 1 : 0) + (item.italic ? 2 : 0);

// Characters the standard fonts can write (WinAnsi).
const WIN = new Set([...Array.from({ length: 95 }, (_, i) => 32 + i), ...Array.from({ length: 96 }, (_, i) => 160 + i), 0x20AC, 0x201A, 0x0192, 0x201E, 0x2026, 0x2020, 0x2021, 0x02C6, 0x2030, 0x0160, 0x2039, 0x0152, 0x017D, 0x2018, 0x2019, 0x201C, 0x201D, 0x2022, 0x2013, 0x2014, 0x02DC, 0x2122, 0x0161, 0x203A, 0x0153, 0x017E, 0x0178]);
export const fitsStandard = (text) => Array.from(String(text || '')).every((ch) => ch === '\n' || WIN.has(ch.codePointAt(0)));

const hex = (value, fallback = '000000') => { const m = /^#?([0-9a-f]{6})$/i.exec(String(value || '')) || [null, fallback]; const n = parseInt(m[1], 16); return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };

// A formula typed the way people type on a calculator, as LaTeX: a/b,
// x^2, sqrt(x), <=, pi. Anything with a backslash is taken as LaTeX already.
const GREEK = 'alpha beta gamma delta epsilon zeta eta theta iota kappa lambda mu nu xi pi rho sigma tau phi chi psi omega Gamma Delta Theta Lambda Xi Pi Sigma Phi Psi Omega';
export function plainToTex(text) {
  let t = String(text || '').trim();
  if (!t || t.includes('\\')) return t;
  const group = (from) => { let depth = 0; for (let i = from; i < t.length; i++) { if (t[i] === '(') depth++; else if (t[i] === ')' && --depth === 0) return i; } return -1; };
  for (const [word, tex] of [['sqrt', '\\sqrt']]) for (let at = t.indexOf(word + '('), guard = 0; at >= 0 && guard < 50; at = t.indexOf(word + '(', at + 1), guard++) {
    const end = group(at + word.length);
    if (end < 0) break;
    t = t.slice(0, at) + tex + '{' + t.slice(at + word.length + 1, end) + '}' + t.slice(end + 1);
  }
  t = t.replace(/([\^_])\(([^()]*)\)/g, '$1{$2}').replace(/([\^_])(-?[A-Za-z0-9.]{2,})/g, '$1{$2}');
  const TOKEN = '[A-Za-z0-9.]+(?:[_^](?:[A-Za-z0-9]+|\\{[^{}]*\\}))*', GROUP = '\\(([^()]+)\\)';
  const call = new RegExp('((?:\\\\?[A-Za-z]+\\([^()]*\\)|\\\\[A-Za-z]+\\{[^{}]*\\}))\\s*/\\s*(?:' + GROUP + '|(' + TOKEN + '))');
  const plain = new RegExp('(?:' + GROUP + '|(?<![\\\\{}^_\\w.)])(' + TOKEN + '))\\s*/\\s*(?:' + GROUP + '|(' + TOKEN + '))');
  for (let guard = 0; guard < 20; guard++) {
    const next = call.test(t) ? t.replace(call, (m, top, a, b) => '\\frac{' + top + '}{' + (a ?? b) + '}') : t.replace(plain, (m, a, b, c, d) => '\\frac{' + (a ?? b) + '}{' + (c ?? d) + '}');
    if (next === t) break;
    t = next;
  }
  t = t.replace(/<=/g, '\\le ').replace(/>=/g, '\\ge ').replace(/!=/g, '\\ne ').replace(/\+-/g, '\\pm ').replace(/->/g, '\\to ').replace(/\*/g, '\\cdot ');
  t = t.replace(new RegExp('(?<![\\\\A-Za-z])(' + GREEK.split(' ').join('|') + '|sum|int|lim|infty|sin|cos|tan|log|ln)(?![A-Za-z])', 'g'), '\\$1 ').replace(/(?<![\\A-Za-z])(inf|infinity)(?![A-Za-z])/g, '\\infty ');
  return t.replace(/ +/g, ' ').trim();
}

// The formula builder's buttons: what each one writes into the box.
export const FORMULA_PIECES = [['Fraction', '(a)/(b)'], ['Power', 'x^2'], ['Index', 'x_1'], ['Root', 'sqrt(x)'], ['Sum', 'sum_(i=1)^n '], ['Integral', 'int_a^b  dx'], ['Limit', '\\lim_{x \\to 0} '], ['Matrix', '\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}'], ['α', 'alpha '], ['β', 'beta '], ['θ', 'theta '], ['π', 'pi '], ['Σ', 'Sigma '], ['±', '+-'], ['×', '\\times '], ['≤', '<='], ['≥', '>='], ['≠', '!='], ['∞', 'inf '], ['→', '->']];

// The matrix that takes a point in the page's view (x right, y up, origin at
// the view's bottom-left) to the file's axes, and the view's size.
export function viewOf(box, rotation) {
  const rot = ((Math.round(rotation / 90) * 90) % 360 + 360) % 360;
  const { x: ox, y: oy, width: W, height: H } = box;
  if (rot === 90) return { width: H, height: W, matrix: [0, 1, -1, 0, ox + W, oy] };
  if (rot === 180) return { width: W, height: H, matrix: [-1, 0, 0, -1, ox + W, oy + H] };
  if (rot === 270) return { width: H, height: W, matrix: [0, -1, 1, 0, ox, oy + H] };
  return { width: W, height: H, matrix: [1, 0, 0, 1, ox, oy] };
}

// True when the page list is the first PDF's own pages, in order, none
// missing. Then the file is edited as it is, and keeps its form fields,
// bookmarks and details. Any other list is built as a new file of copied pages.
export const untouchedOrder = (pages, count) => pages.length === count && pages.every((p, i) => !p.blank && (p.src || 0) === 0 && p.index === i);

// Affine matrices as [a b c d e f], applied to row vectors the way PDF does: mul(a, b) is a, then b.
const mul = (a, b) => [a[0] * b[0] + a[1] * b[2], a[0] * b[1] + a[1] * b[3], a[2] * b[0] + a[3] * b[2], a[2] * b[1] + a[3] * b[3], a[4] * b[0] + a[5] * b[2] + b[4], a[4] * b[1] + a[5] * b[3] + b[5]];
const invert = (m) => { const det = m[0] * m[3] - m[1] * m[2] || 1; return [m[3] / det, -m[1] / det, -m[2] / det, m[0] / det, (m[2] * m[5] - m[3] * m[4]) / det, (m[1] * m[4] - m[0] * m[5]) / det]; };
const move = (x, y) => [1, 0, 0, 1, x, y];
const at = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
const boundsOf = (m, r) => { const p = [[r.left, r.bottom], [r.right, r.bottom], [r.left, r.top], [r.right, r.top]].map(([x, y]) => at(m, x, y)); return { left: Math.min(...p.map((q) => q[0])), right: Math.max(...p.map((q) => q[0])), bottom: Math.min(...p.map((q) => q[1])), top: Math.max(...p.map((q) => q[1])) }; };

// A point, box or text item in a page's view, as it is after the page is
// turned `turn` degrees clockwise. `width` and `height` are the view's size
// before the turn. Text keeps reading along its own line: it gets `rot`.
export function turnItem(item, turn, width, height) {
  const t = ((Math.round((turn || 0) / 90) * 90) % 360 + 360) % 360;
  if (!t) return { ...item };
  const pt = (x, y) => t === 90 ? [height - y, x] : t === 180 ? [width - x, height - y] : [y, width - x];
  if (item.type === 'text') { const [x, y] = pt(item.x, item.y); return { ...item, x, y, rot: ((item.rot || 0) + t) % 360 }; }
  const [x0, y0] = pt(item.x, item.y), [x1, y1] = pt(item.x + (item.w || 0), item.y + (item.h || 0));
  const out = { ...item, x: Math.min(x0, x1), y: Math.min(y0, y1), w: Math.abs(x1 - x0), h: Math.abs(y1 - y0) };
  if (item.type === 'shift') { const [dx, dy] = t === 90 ? [-(item.dy || 0), item.dx || 0] : t === 180 ? [-(item.dx || 0), -(item.dy || 0)] : [item.dy || 0, -(item.dx || 0)]; out.dx = dx; out.dy = dy; }
  return out;
}

// sources: the PDFs' bytes. pages: [{ src, index, turn } | { blank: { width, height } }].
// items: things on pages, each with `page` (its place in `pages`).
// A `shift` item is a part of the page that moves: { x, y, w, h, dx, dy, to }
// (`to`, another page's place, sends it there; `drop` takes it away). A `whiteout` covers what is
// under it, and the words under it, and under the old place of a shift, are
// taken out of the page's drawing (pdf-strip.js). options.report is filled
// with what that did: { removed, unsure, forms, failed, links, own, ownMissed }
// (links: notes, links and fields that moved with their part of the page, or
// with their words in a changed paragraph; own: text items written with the
// file's own font, ownMissed: items that asked for it and had to fall back).
//
// A text item may carry `own: { name, page, two, codes, kern, space }`: the
// font of the paragraph it replaces (its BaseFont `name`, found on the page at
// `page`; `two` for 2-byte Identity-H codes), `codes`, character -> [code,
// width in 1/1000 em], for the characters it can write, and optionally how the
// page spaced it (`learnSpacing`: pair adjustments, and the word gap for a font
// with no space); `base` is then where the
// baseline sits in a line, as the browser measured it for that font. A `link`
// item ({ page, from: [x0, y0, x1, y1], x, y, w, h } or `drop`) moves the link
// annotation whose Rect is `from` onto the box, or takes it away.
// A text item's `pinned[k]` ({ dx, w, at, keep }) draws line k at x + dx with its
// gaps fitted so it is w wide (or each word at x + dx + at[i]); lines without
// one (the tail) start at x + `tailDx` when `pinned` is given. A line with
// `keep` is not written at all: the caller left it uncovered in the file. A line
// with `end` is flush right: it ends at x + end however wide its words are.
export function applyEdits(sources, pages, items = [], options = {}) {
  const report = options.report || (options.report = {}), kinds = {};
  for (const item of items) kinds[item.type] = (kinds[item.type] || 0) + 1;
  // Every save is written to the log: how much was changed and what the clean-up of old words did.
  return timed('pdf-edit', 'Wrote the edited PDF', () => writeEdits(sources, pages, items, options), (bytes) => ({ pages: pages.length, things: Object.entries(kinds).map(([k, n]) => k + ':' + n).join(','), removed: report.removed || 0, unsure: report.unsure || 0, failed: report.failed || 0, links_moved: report.links || 0, own: report.own || 0, own_missed: report.ownMissed || 0, out_bytes: bytes?.length || 0 }));
}
async function writeEdits(sources, pages, items = [], options = {}) {
  const loaders = options.libs || libs;
  const lib = await loaders.pdfLib();
  const { PDFDocument, rgb, BlendMode, LineCapStyle, pushGraphicsState, popGraphicsState, concatTransformationMatrix, drawObject, PDFName } = lib;
  const { beginText, endText, setFontAndSize, setCharacterSpacing, setWordSpacing, setCharacterSqueeze, setTextRise, setTextRenderingMode, TextRenderingMode, setFillingRgbColor, setTextMatrix, setGraphicsState, PDFOperator, PDFOperatorNames } = lib;
  if (!pages.length) throw new Error('There are no pages left. Add one before saving.');
  const report = Object.assign(options.report || {}, { removed: 0, unsure: 0, forms: 0, failed: 0, links: 0, own: 0, ownMissed: 0 });
  const docs = [];
  for (const bytes of sources) docs.push(await openPdf(bytes));
  let out, made;
  if (docs.length && untouchedOrder(pages, docs[0].getPageCount())) {
    out = docs[0];
    made = out.getPages();
  } else {
    out = await PDFDocument.create({ updateMetadata: false });
    made = [];
    for (const p of pages) {
      if (p.blank) { made.push(out.addPage([p.blank.width, p.blank.height])); continue; }
      const from = docs[p.src || 0];
      if (!from || p.index < 0 || p.index >= from.getPageCount()) throw new Error('A page in the list is missing from its PDF.');
      const [copy] = await out.copyPages(from, [p.index]);
      made.push(out.addPage(copy));
    }
  }
  const { degrees } = lib;
  pages.forEach((p, i) => { if (p.turn) made[i].setRotation(degrees((((made[i].getRotation().angle + p.turn) % 360) + 360) % 360)); });

  // Fonts and pictures are put in once and shared between pages.
  const fonts = new Map(), images = new Map();
  let kit = false;
  // `scratch` measures with the same font in a document that is never saved:
  // for text written in the file's own font whose only stand-in letters are spaces.
  let scratchDoc = null;
  async function fontFor(item, scratch = false) {
    const face = FACES[item.font] || FACES.sans, v = variant(item);
    const standard = !!face.std && fitsStandard(item.text);
    const key = (scratch ? 'scratch:' : '') + (standard ? 'std:' : 'ttf:') + (standard ? face.std[v] : face.files[v]);
    if (!fonts.has(key)) {
      const into = scratch ? (scratchDoc ||= await PDFDocument.create({ updateMetadata: false })) : out;
      if (standard) fonts.set(key, await into.embedFont(face.std[v]));
      else {
        if (scratch) into.registerFontkit(await loaders.fontkit());
        else if (!kit) { out.registerFontkit(await loaders.fontkit()); kit = true; }
        fonts.set(key, await into.embedFont(await loaders.fontBytes(face.files[v]), { subset: false, features: { liga: false, clig: false, dlig: false, calt: false } }));
      }
    }
    return { font: fonts.get(key), standard, face };
  }

  // The file's own font for a changed paragraph: the font dictionary on the
  // page it came from whose name is the one the page read, and that can write
  // the codes it was given (1-byte simple fonts, or Type 0 with Identity-H
  // when `two`). Looked for in the page's resources and in those of the forms
  // it draws. Each page that draws with it names it in its own resources.
  const { PDFArray, PDFDict, PDFNumber, PDFRef, PDFHexString } = lib;
  const numbers = (dict, key) => { const a = dict.lookupMaybe(PDFName.of(key), PDFArray); if (!a) return null; const out = []; for (let i = 0; i < a.size(); i++) { const v = a.lookupMaybe(i, PDFNumber); if (!v) return null; out.push(v.asNumber()); } return out; };
  const nameIn = (dict, key) => { try { return dict.lookupMaybe(PDFName.of(key), PDFName)?.decodeText() || ''; } catch { return ''; } };
  const dictIn = (dict, key) => { try { return dict.lookupMaybe(PDFName.of(key), PDFDict) || null; } catch { return null; } };
  const ownFound = new Map(), ownNames = new Map();
  function ownDict(own) {
    const key = own.page + '\n' + own.name + '\n' + !!own.two;
    if (ownFound.has(key)) return ownFound.get(key);
    let found = null;
    const host = Number.isInteger(own.page) ? made[own.page] : null;
    const codes = own.codes && typeof own.codes === 'object' ? Object.values(own.codes) : [];
    const sane = typeof own.name === 'string' && own.name && codes.length && codes.every((c) => Array.isArray(c) && Number.isInteger(c[0]) && c[0] >= 0 && c[0] < (own.two ? 65536 : 256) && Number.isFinite(c[1]));
    if (host && sane) {
      const fontsSeen = [], seen = new Set();
      const walk = (resources, depth) => {
        if (!resources || depth > 8 || seen.has(resources)) return;
        seen.add(resources);
        const list = dictIn(resources, 'Font');
        if (list) for (const [, value] of list.entries()) { const dict = value instanceof PDFRef ? out.context.lookup(value) : value; if (dict instanceof PDFDict) fontsSeen.push({ ref: value instanceof PDFRef ? value : null, dict }); }
        const forms = dictIn(resources, 'XObject');
        if (forms) for (const [, value] of forms.entries()) {
          const dict = out.context.lookup(value)?.dict;
          if (!(dict instanceof PDFDict) || seen.has(dict)) continue;
          seen.add(dict);
          if (nameIn(dict, 'Subtype') === 'Form') walk(dictIn(dict, 'Resources'), depth + 1);
        }
      };
      try { walk(host.node.Resources(), 0); } catch { /* resources that can't be read hold nothing usable */ }
      for (const c of fontsSeen) {
        try {
          const d = c.dict, kind = nameIn(d, 'Subtype'), names = [nameIn(d, 'BaseFont')];
          if (own.two) {
            if (kind !== 'Type0' || nameIn(d, 'Encoding') !== 'Identity-H') continue;
            const kid = d.lookupMaybe(PDFName.of('DescendantFonts'), PDFArray)?.lookupMaybe(0, PDFDict);
            if (!kid) continue;
            names.push(nameIn(kid, 'BaseFont'), nameIn(dictIn(kid, 'FontDescriptor') || kid, 'FontName'));
          } else {
            if (!['TrueType', 'Type1', 'MMType1'].includes(kind)) continue;
            names.push(nameIn(dictIn(d, 'FontDescriptor') || d, 'FontName'));
            const widths = numbers(d, 'Widths'), first = d.lookupMaybe(PDFName.of('FirstChar'), PDFNumber)?.asNumber() ?? 0;
            const missing = dictIn(d, 'FontDescriptor')?.lookupMaybe(PDFName.of('MissingWidth'), PDFNumber)?.asNumber() ?? 0;
            if (widths && !codes.every(([code, w]) => Math.abs((widths[code - first] ?? missing) - w) <= 2)) continue;
          }
          if (!names.includes(own.name)) continue;
          found = { ref: c.ref || out.context.register(c.dict), two: !!own.two };
          break;
        } catch { /* a font dictionary that can't be read is not the one */ }
      }
    }
    ownFound.set(key, found);
    return found;
  }
  function ownFor(own, n) {
    const found = ownDict(own);
    if (!found) return null;
    const key = n + '\n' + found.ref.toString();
    if (!ownNames.has(key)) ownNames.set(key, made[n].node.newFontDictionary('DcdOwn', found.ref));
    return { name: ownNames.get(key), two: found.two };
  }
  async function imageFor(item) {
    if (!images.has(item.bytes)) images.set(item.bytes, item.mime === 'image/jpeg' ? await out.embedJpg(item.bytes) : await out.embedPng(item.bytes));
    return images.get(item.bytes);
  }

  // Each page's view, and the box of an item in the page's own user space.
  const views = made.map((page) => viewOf(page.getCropBox(), page.getRotation().angle));
  const userBox = (n, x, y, w, h) => { const v = views[n], H = v.height; return boundsOf(v.matrix, { left: x, right: x + w, bottom: H - Math.min(H, y + h), top: H - y }); };
  const onPage = (n) => items.filter((item) => item.page === n);
  const covers = made.map((_, n) => onPage(n).filter((i) => i.type === 'whiteout' && i.w > 0 && i.h > 0).map((i) => userBox(n, i.x, i.y, i.w, i.h)));

  // Parts of pages that move. Each is kept as a clipped copy of its page as it
  // was (embedPage, then embed() at once, before anything is drawn or taken
  // out), its words outside the part and under any cover where it lands are
  // taken out of the copy, its old place loses its words and is painted over,
  // and the copy is drawn in the new place.
  const strip = await import('./pdf-strip.js');
  const tally = (r) => { if (r.failed) report.failed++; else { report.removed += r.removed; report.unsure += r.unsure || 0; report.forms += r.untouchedForms || 0; } };
  const moved = [];
  for (let n = 0; n < made.length; n++) {
    const page = made[n], blank = !pages[n] || pages[n].blank;
    const cells = blank ? [] : onPage(n).filter((i) => i.type === 'shift' && (i.drop || i.dy || i.dx || (i.to !== undefined && i.to !== n)) && i.w > 0 && i.h > 0);
    const boxes = [];
    for (const item of cells) {
      const to = Number.isInteger(item.to) && made[item.to] ? item.to : n;
      const box = userBox(n, item.x, item.y, item.w, item.h);
      if (box.right - box.left < 0.5 || box.top - box.bottom < 0.5) continue;
      // A part with `drop` leaves its place and is drawn nowhere.
      if (item.drop) { moved.push({ box, to: -1, fill: item.fill, from: n }); boxes.push(box); continue; }
      const copy = await out.embedPage(page, box);
      await copy.embed();
      // From this page's user space to the other page's: through the views, moved by (dx, dy) in view points.
      const vs = views[n], vd = views[to];
      const shiftBy = mul(mul(invert(vs.matrix), move(item.dx || 0, vd.height - vs.height - (item.dy || 0))), vd.matrix);
      const back = invert(shiftBy);
      tally(strip.stripForm(out, copy.ref, covers[to].map((c) => boundsOf(back, c)), { keepOnly: [box] }));
      moved.push({ copy, box, to, matrix: mul(move(box.left, box.bottom), shiftBy), by: shiftBy, fill: item.fill, from: n });
      boxes.push(box);
    }
    if (!blank && (boxes.length || covers[n].length)) tally(strip.stripText(out, page, [...boxes, ...covers[n]]));
  }

  // Links, form fields and comments go with the part of the page they sit on:
  // moved by the same amount, handed to the other page when the part lands
  // there, and a link on a part that is taken away goes with it.
  const settled = new Set();
  // Links on a changed paragraph go with their words, or go when the words do.
  // Each is found by its Rect as the file had it.
  for (const item of items) {
    if (item.type !== 'link' || !made[item.page] || !Array.isArray(item.from) || item.from.length !== 4) continue;
    const list = made[item.page].node.Annots();
    if (!list) continue;
    const want = [Math.min(item.from[0], item.from[2]), Math.min(item.from[1], item.from[3]), Math.max(item.from[0], item.from[2]), Math.max(item.from[1], item.from[3])];
    for (let k = 0; k < list.size(); k++) {
      try {
        const note = list.lookupMaybe(k, PDFDict), rect = note && numbers(note, 'Rect');
        if (!rect || rect.length !== 4 || settled.has(note) || note.lookupMaybe(PDFName.of('Subtype'), PDFName)?.decodeText() !== 'Link') continue;
        const has = [Math.min(rect[0], rect[2]), Math.min(rect[1], rect[3]), Math.max(rect[0], rect[2]), Math.max(rect[1], rect[3])];
        if (has.some((v, i) => Math.abs(v - want[i]) > 0.75)) continue;
        settled.add(note);
        report.links++;
        if (item.drop) { list.remove(k); break; }
        if (!(item.w > 0 && item.h > 0)) break;
        const b = userBox(item.page, item.x, item.y, item.w, item.h);
        note.set(PDFName.of('Rect'), out.context.obj([b.left, b.bottom, b.right, b.top]));
        if (note.has(PDFName.of('QuadPoints'))) note.set(PDFName.of('QuadPoints'), out.context.obj([b.left, b.top, b.right, b.top, b.left, b.bottom, b.right, b.bottom]));
        break;
      } catch { /* a link that can't be read stays where it is */ }
    }
  }
  const straight = (m) => Math.abs(m[0] - 1) < 1e-6 && Math.abs(m[3] - 1) < 1e-6 && Math.abs(m[1]) < 1e-6 && Math.abs(m[2]) < 1e-6;
  for (let n = 0; n < made.length; n++) {
    const parts = moved.filter((m) => m.from === n);
    const list = parts.length ? made[n].node.Annots() : null;
    if (!list) continue;
    for (let k = list.size() - 1; k >= 0; k--) {
      try {
        const entry = list.get(k), note = list.lookupMaybe(k, PDFDict), rect = note && numbers(note, 'Rect');
        if (!rect || rect.length !== 4 || settled.has(note)) continue;
        const cx = (rect[0] + rect[2]) / 2, cy = (rect[1] + rect[3]) / 2;
        const part = parts.find((m) => cx >= m.box.left - 0.5 && cx <= m.box.right + 0.5 && cy >= m.box.bottom - 0.5 && cy <= m.box.top + 0.5);
        if (!part) continue;
        settled.add(note);
        const kind = note.lookupMaybe(PDFName.of('Subtype'), PDFName)?.decodeText();
        if (part.to < 0) { if (kind === 'Link') { list.remove(k); report.links = (report.links || 0) + 1; } continue; }
        // What is drawn inside a note (a field's look, a highlight) can only slide; a link is just a box and can turn with the page.
        if (kind !== 'Link' && !straight(part.by)) continue;
        const b = boundsOf(part.by, { left: Math.min(rect[0], rect[2]), right: Math.max(rect[0], rect[2]), bottom: Math.min(rect[1], rect[3]), top: Math.max(rect[1], rect[3]) });
        note.set(PDFName.of('Rect'), out.context.obj([b.left, b.bottom, b.right, b.top]));
        for (const key of ['QuadPoints', 'L', 'Vertices', 'CL']) {
          const pts = numbers(note, key);
          if (pts && pts.length % 2 === 0) note.set(PDFName.of(key), out.context.obj(pts.flatMap((v, i) => i % 2 ? [] : at(part.by, v, pts[i + 1]))));
        }
        const ink = note.lookupMaybe(PDFName.of('InkList'), PDFArray);
        if (ink) for (let j = 0; j < ink.size(); j++) { const line = ink.lookupMaybe(j, PDFArray), pts = []; if (!line) continue; for (let i = 0; i + 1 < line.size(); i += 2) pts.push(...at(part.by, line.lookup(i, PDFNumber).asNumber(), line.lookup(i + 1, PDFNumber).asNumber())); ink.set(j, out.context.obj(pts)); }
        report.links = (report.links || 0) + 1;
        if (part.to !== n) {
          list.remove(k);
          made[part.to].node.addAnnot(entry);
          if (note.has(PDFName.of('P'))) note.set(PDFName.of('P'), made[part.to].ref);
        }
      } catch { /* a note that can't be read stays where it is */ }
    }
  }

  for (let n = 0; n < made.length; n++) {
    const mine = onPage(n).filter((i) => i.type !== 'shift' && i.type !== 'link'), landing = moved.filter((m) => m.to === n), leaving = moved.filter((m) => m.from === n);
    if (!mine.length && !landing.length && !leaving.length) continue;
    const page = made[n], view = views[n];
    const Y = (y) => view.height - y;
    // Whatever state the page's own drawing leaves behind must not bend what is added after it.
    if (pages[n] && !pages[n].blank) page.node.wrapContentStreams(out.context.register(out.context.stream('q\n')), out.context.register(out.context.stream('\nQ\n')));
    for (const m of leaving) page.drawRectangle({ x: m.box.left, y: m.box.bottom, width: m.box.right - m.box.left, height: m.box.top - m.box.bottom, color: rgb(...hex(m.fill, 'FFFFFF')) });
    for (const m of landing) {
      const name = page.node.newXObject('EmbeddedPdfPage', m.copy.ref);
      page.pushOperators(pushGraphicsState(), concatTransformationMatrix(...m.matrix), drawObject(name), popGraphicsState());
    }
    void PDFName;
    page.pushOperators(pushGraphicsState(), concatTransformationMatrix(...view.matrix));
    for (const item of mine) {
      const opacity = Math.max(0.05, Math.min(1, item.opacity ?? 1));
      const stroke = item.stroke ? rgb(...hex(item.stroke)) : undefined, fill = item.fill ? rgb(...hex(item.fill)) : undefined;
      const thick = Math.max(0.25, Number(item.thick) || 1.5);
      // Text on a page turned in the editor reads along its own line: it is drawn turned about its top-left corner.
      const turned = item.type === 'text' && item.rot ? (() => { const r = item.rot * Math.PI / 180, c = Math.cos(r), sn = Math.sin(r), P = [item.x, Y(item.y)]; return mul(mul(move(-P[0], -P[1]), [c, -sn, sn, c, 0, 0]), move(P[0], P[1])); })() : null;
      if (turned) page.pushOperators(pushGraphicsState(), concatTransformationMatrix(...turned));
      if (item.type === 'text') {
        const text = String(item.text || '');
        if (!text.trim()) { if (turned) page.pushOperators(popGraphicsState()); continue; }
        const size = Math.max(2, Number(item.size) || 12), lead = size * (item.lead || LINE);
        const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
        // A soft hyphen shows only where the browser broke the line at it.
        // A line marked `keep` is still in the file as it was (its place was not covered), so it is not written again.
        // Styled runs: each letter of a line has a style (`item.runs[k]`, [[letters, style], \u2026] over the line; `item.styles[s]`,
        // style 0 being the item itself). A line whose runs or styles don't make sense is written in style 0.
        const sourceLines = item.lines || text.split('\n');
        const styleOk = (st) => !!st && typeof st === 'object' && Number.isFinite(st.k ?? 1) && (st.k ?? 1) > 0.05 && (st.k ?? 1) < 20 && Number.isFinite(st.rise ?? 0) && Math.abs(st.rise ?? 0) < 5 && (st.color === undefined || /^#[0-9a-f]{6}$/i.test(String(st.color)));
        const given = Array.isArray(item.styles) && Array.isArray(item.runs) ? item.styles : null;
        const lineStyles = (line, k) => {
          const runs = given ? item.runs[k] : null, out = new Array(line.length).fill(0);
          if (!Array.isArray(runs)) return out;
          let i = 0;
          for (const r of runs) {
            if (!Array.isArray(r) || !Number.isInteger(r[0]) || r[0] < 0 || !Number.isInteger(r[1]) || r[1] < 0 || r[1] >= given.length || (r[1] && !styleOk(given[r[1]])) || i + r[0] > line.length) return out.fill(0);
            out.fill(r[1], i, i + r[0]); i += r[0];
          }
          return i === line.length ? out : out.fill(0);
        };
        // Each line as letters (whole code points) and the style of each.
        const raw = sourceLines.map((line, k) => {
          if (Array.isArray(item.pinned) && item.pinned[k]?.keep === true) return { t: [], s: [] };
          line = String(line);
          const marks = lineStyles(line, k), t = [], s = [];
          for (let i = 0; i < line.length;) { const ch = String.fromCodePoint(line.codePointAt(i)); t.push(/[\t\r]/.test(ch) ? ' ' : ch); s.push(marks[i]); i += ch.length; }
          let end = t.length;
          while (end > 0 && t[end - 1] === '\u00AD') end--;
          if (end < t.length) { t.splice(end, t.length - end, '-'); s.splice(end + 1); }
          for (let i = t.length - 1; i >= 0; i--) if (t[i] === '\u00AD') { t.splice(i, 1); s.splice(i, 1); }
          return { t, s };
        });
        const used = new Set([0, ...raw.flatMap((l) => l.s)]);
        // Letters the file's own font has are written with it; the rest, letter by letter, with the stand-in face.
        // Style 0 is the item; another style has its own font, stand-in face, colour, size (k, share of the item's) and rise (in em).
        const S = [];
        for (const s of [...used].sort((a, b) => a - b)) {
          const st = s ? given[s] : item, ownSpec = st.own && typeof st.own === 'object' ? st.own : null;
          const own = ownSpec ? ownFor(ownSpec, n) : null;
          if (!s && item.own) { if (own) report.own++; else report.ownMissed++; }
          const codes = own ? ownSpec.codes : null, kern = own && ownSpec.kern && typeof ownSpec.kern === 'object' ? ownSpec.kern : {};
          // A font with no space: words are set apart by a gap the way the page did it (a TJ number), nothing is drawn.
          const gap = own && !has(codes, ' ') && Number.isFinite(ownSpec.space) && ownSpec.space > 0 ? ownSpec.space : 0;
          S[s] = { s, own, codes, kern, gap, look: s ? { ...item, font: st.font, bold: !!st.bold, italic: !!st.italic } : item, color: s ? st.color || item.color : item.color, size: s ? size * (st.k ?? 1) : size, rise: s ? size * (st.rise ?? 0) : 0 };
        }
        const isOwn = (st, ch) => !!st.codes && (has(st.codes, ch) || (ch === ' ' && st.gap > 0));
        const advance = (st, ch) => has(st.codes, ch) ? st.codes[ch][1] : st.gap;
        const kernOf = (st, a, b) => { const k = has(st.kern, a + b) ? Number(st.kern[a + b]) : 0; return Number.isFinite(k) ? k : 0; };
        for (const st of S) {
          if (!st) continue;
          const letters = raw.flatMap((l) => l.t.filter((ch, i) => l.s[i] === st.s)), others = letters.filter((ch) => !isOwn(st, ch));
          // Only spaces left over: they are measured with the stand-in face, which is then not put in the file.
          const mine = st.s ? letters.join('') : raw.map((l) => l.t.join('')).join(' ');
          Object.assign(st, !others.length ? { font: null, standard: true } : await fontFor({ ...st.look, text: mine }, !!st.own && !others.some((ch) => ch.trim())));
          // Letters the stand-in has no shape for are left out rather than written as boxes.
          st.known = st.font && !st.standard ? new Set(st.font.getCharacterSet()) : null;
          st.rgb = rgb(...hex(st.color));
        }
        const S0 = S[0] || { own: null };
        const face = FACES[item.font] || FACES.sans, base = S0.own && Number.isFinite(item.base) ? item.base : face.base;
        // A line is { t: letters, s: their styles }.
        const seg = (t, s) => ({ t, s });
        const clean = (l) => { const t = [], s = []; l.t.forEach((ch, i) => { const st = S[l.s[i]]; if (isOwn(st, ch) || ch === ' ' || !st.known || st.known.has(ch.codePointAt(0))) { t.push(ch); s.push(l.s[i]); } }); return seg(t, s); };
        const runsOf = (l) => { const out = []; l.t.forEach((ch, i) => { const st = S[l.s[i]], mine = isOwn(st, ch), last = out[out.length - 1]; if (last && last.own === mine && last.st === st) last.text += ch; else out.push({ own: mine, st, text: ch }); }); return out; };
        const runWidth = (r) => r.own ? Array.from(r.text).reduce((sum, ch, i, all) => sum + advance(r.st, ch) + (i ? kernOf(r.st, all[i - 1], ch) : 0), 0) * r.st.size / 1000 : r.st.font.widthOfTextAtSize(r.text, r.st.size);
        const widthOf = (l) => runsOf(l).reduce((sum, r) => sum + runWidth(r), 0);
        const gs = S.some((st) => st?.own) && (item.opacity ?? 1) < 1 ? page.node.newExtGState('DcdGS', out.context.obj({ Type: 'ExtGState', ca: opacity, CA: opacity })) : null;
        const put = (l, x, y) => {
          for (const r of runsOf(l)) {
            const st = r.st, ry = y + st.rise;
            if (r.own) {
              // One TJ array: runs of codes as hex strings, with the page's own pair adjustments and word gaps as numbers between them.
              const parts = [];
              let codesHex = '', pending = 0;
              Array.from(r.text).forEach((ch, i, all) => {
                if (i) pending -= kernOf(st, all[i - 1], ch);
                if (!has(st.codes, ch)) { pending -= st.gap; return; }
                if (pending) { if (codesHex) parts.push(PDFHexString.of(codesHex)); codesHex = ''; parts.push(PDFNumber.of(Math.round(pending * 1000) / 1000)); pending = 0; }
                codesHex += st.codes[ch][0].toString(16).padStart(st.own.two ? 4 : 2, '0');
              });
              if (codesHex) parts.push(PDFHexString.of(codesHex));
              if (parts.length) page.pushOperators(...(gs ? [pushGraphicsState(), setGraphicsState(gs)] : []), beginText(), setFontAndSize(st.own.name, st.size), setCharacterSpacing(0), setWordSpacing(0), setCharacterSqueeze(100), setTextRise(0), setTextRenderingMode(TextRenderingMode.Fill), setFillingRgbColor(...hex(st.color)), setTextMatrix(1, 0, 0, 1, x, ry), PDFOperator.of(PDFOperatorNames.ShowTextAdjusted, [out.context.obj(parts)]), endText(), ...(gs ? [popGraphicsState()] : []));
            } else if (r.text.trim()) page.drawText(r.text, { x, y: ry, size: st.size, font: st.font, color: st.rgb, opacity });
            x += runWidth(r);
          }
        };
        // trim() and split(/ +/) of a line, keeping each letter's style.
        const trimSeg = (l) => { const text = l.t.join(''), lead = text.length - text.trimStart().length, body = text.trim(); let a = 0, i = 0; while (i < lead) i += l.t[a++].length; let b = a; for (let j = 0; j < body.length;) j += l.t[b++].length; return seg(l.t.slice(a, b), l.s.slice(a, b)); };
        const wordsOf = (l) => { const out = [[]]; l.t.forEach((ch, i) => { if (ch === ' ') { if (out[out.length - 1].length) out.push([]); } else out[out.length - 1].push(i); }); if (!out[out.length - 1].length && out.length > 1) out.pop(); return out.map((idx) => seg(idx.map((i) => l.t[i]), idx.map((i) => l.s[i]))); };
        const joined = (words) => { const t = [], s = []; words.forEach((w, i) => { if (i) { t.push(' '); s.push(s[s.length - 1] ?? 0); } t.push(...w.t); s.push(...w.s); }); return seg(t, s); };
        const space = seg([' '], [0]);
        const lines = raw.map(clean);
        lines.forEach((line, k) => {
          if (!line.t.length) return;
          const w = widthOf(line);
          // The baseline sits where the browser puts it: the font's own place in a line, plus half of any extra line height.
          const at = Y(item.y + k * lead + size * (base + ((item.lead || LINE) - LINE) / 2));
          const trimmed = trimSeg(line), words = wordsOf(trimmed);
          // A pinned line (one the person did not re-wrap) stays where it was: at its own offset, its words where they were
          // (`at`, while its text is as it was) or its gaps fitted so it is exactly `w` wide, whatever `justify` says.
          const pin = Array.isArray(item.pinned) ? item.pinned[k] : null;
          if (pin && Number.isFinite(pin.dx)) {
            const x0 = item.x + pin.dx;
            if (Array.isArray(pin.at) && pin.at.length === words.length && pin.at.every(Number.isFinite)) { words.forEach((word, i) => put(word, x0 + pin.at[i], at)); return; }
            const gap = words.length > 1 && Number.isFinite(pin.w) && pin.w > 0 ? (pin.w - words.reduce((sum, word) => sum + widthOf(word), 0)) / (words.length - 1) : 0;
            if (gap > 0) { let x = x0; for (const word of words) { put(word, x, at); x += widthOf(word) + gap; } return; }
            // A flush-right line ends where it ended, by this file's own measure of the words.
            put(trimmed, Number.isFinite(pin.end) ? item.x + pin.end - widthOf(trimmed) : x0, at);
            return;
          }
          // Lines after the pinned ones (the tail) may start further in: a hanging indent.
          const ox = Array.isArray(item.pinned) && Number.isFinite(item.tailDx) ? item.tailDx : 0, room = (item.w || 0) - ox;
          // A justified line is set word by word, the spare width shared between the gaps. A paragraph's last line is left as it is.
          const spare = room - widthOf(joined(words));
          if (item.justify && item.w && k < lines.length - 1 && !item.ends?.[k] && words.length > 1 && spare > -size && spare < room * 0.4) {
            const gap = widthOf(space) + spare / (words.length - 1);
            let x = item.x + ox;
            for (const word of words) { put(word, x, at); x += widthOf(word) + gap; }
            return;
          }
          const x = ox + (item.align === 'center' ? item.x + ((item.w ? room : w) - w) / 2 : item.align === 'right' ? item.x + (item.w ? room : w) - w : item.x);
          put(line, x, at);
        });
        if (turned) page.pushOperators(popGraphicsState());
      } else if (item.type === 'table') {
        const rows = Math.max(1, item.rows | 0), cols = Math.max(1, item.cols | 0), cw = item.w / cols, rh = item.h / rows;
        const size = Math.max(2, Number(item.size) || 10), colour = stroke || rgb(0, 0, 0), ink = rgb(...hex(item.color));
        for (let r = 0; r <= rows; r++) page.drawLine({ start: { x: item.x, y: Y(item.y + r * rh) }, end: { x: item.x + item.w, y: Y(item.y + r * rh) }, thickness: 0.75, color: colour });
        for (let c = 0; c <= cols; c++) page.drawLine({ start: { x: item.x + c * cw, y: Y(item.y) }, end: { x: item.x + c * cw, y: Y(item.y + item.h) }, thickness: 0.75, color: colour });
        for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
          const text = String(item.cells?.[r]?.[c] || '').replace(/\s+/g, ' ').trim();
          if (!text) continue;
          const { font, standard } = await fontFor({ ...item, text, font: 'sans', bold: r === 0 && !!item.head, italic: false });
          const known = standard ? null : new Set(font.getCharacterSet());
          let line = known ? Array.from(text).filter((ch) => ch === ' ' || known.has(ch.codePointAt(0))).join('') : text;
          // A cell holds one line: words that do not fit are left out rather than run into the next cell.
          while (line.length > 1 && font.widthOfTextAtSize(line, size) > cw - 6) line = line.slice(0, -1);
          page.drawText(line, { x: item.x + c * cw + 3, y: Y(item.y + r * rh + (rh - size * LINE) / 2 + size * FACES.sans.base), size, font, color: ink });
        }
      } else if (item.type === 'image') {
        page.drawImage(await imageFor(item), { x: item.x, y: Y(item.y + item.h), width: item.w, height: item.h, opacity });
      } else if (item.type === 'whiteout') {
        page.drawRectangle({ x: item.x, y: Y(item.y + item.h), width: item.w, height: item.h, color: rgb(...hex(item.fill, 'FFFFFF')) });
      } else if (item.type === 'highlight') {
        page.drawRectangle({ x: item.x, y: Y(item.y + item.h), width: item.w, height: item.h, color: rgb(...hex(item.fill, 'FFE14D')), opacity: Math.min(opacity, 0.45), blendMode: BlendMode.Multiply });
      } else if (item.type === 'rect') {
        page.drawRectangle({ x: item.x, y: Y(item.y + item.h), width: item.w, height: item.h, ...(fill ? { color: fill, opacity } : {}), ...(stroke ? { borderColor: stroke, borderWidth: thick, borderOpacity: opacity } : {}) });
      } else if (item.type === 'ellipse') {
        page.drawEllipse({ x: item.x + item.w / 2, y: Y(item.y + item.h / 2), xScale: Math.abs(item.w) / 2, yScale: Math.abs(item.h) / 2, ...(fill ? { color: fill, opacity } : {}), ...(stroke ? { borderColor: stroke, borderWidth: thick, borderOpacity: opacity } : {}) });
      } else if (item.type === 'line' || item.type === 'arrow') {
        const a = { x: item.x, y: Y(item.y) }, b = { x: item.x + item.w, y: Y(item.y + item.h) };
        const colour = stroke || rgb(0, 0, 0);
        page.drawLine({ start: a, end: b, thickness: thick, color: colour, opacity, lineCap: LineCapStyle.Round });
        if (item.type === 'arrow') {
          const angle = Math.atan2(b.y - a.y, b.x - a.x), head = Math.max(6, thick * 4);
          for (const turn of [2.6, -2.6]) page.drawLine({ start: b, end: { x: b.x + Math.cos(angle + turn) * head, y: b.y + Math.sin(angle + turn) * head }, thickness: thick, color: colour, opacity, lineCap: LineCapStyle.Round });
        }
      } else if (item.type === 'draw' || item.type === 'check' || item.type === 'cross') {
        // Points are kept as shares of the item's box, so the drawing scales with it.
        const strokes = item.type === 'check' ? [[[0.08, 0.55], [0.38, 0.88], [0.92, 0.12]]] : item.type === 'cross' ? [[[0.1, 0.1], [0.9, 0.9]], [[0.9, 0.1], [0.1, 0.9]]] : item.strokes || [];
        const colour = stroke || rgb(0, 0, 0), width = item.type === 'draw' ? thick : Math.max(1.2, Math.min(item.w, item.h) * 0.12);
        for (const points of strokes) {
          if (points.length === 1) points.push(points[0]);
          for (let k = 1; k < points.length; k++) page.drawLine({ start: { x: item.x + points[k - 1][0] * item.w, y: Y(item.y + points[k - 1][1] * item.h) }, end: { x: item.x + points[k][0] * item.w, y: Y(item.y + points[k][1] * item.h) }, thickness: width, color: colour, opacity, lineCap: LineCapStyle.Round });
        }
      }
    }
    page.pushOperators(popGraphicsState());
  }
  return out.save();
}
