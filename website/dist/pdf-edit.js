// The PDF editor's engine: takes the open PDFs, the page list and the things
// placed on the pages, and writes the edited PDF with pdf-lib.
//
// Everything placed on a page is an item in the page's own view: points from
// the top-left corner of the page as it is shown, whatever way the page is
// turned inside the file. One matrix per page maps that view onto the file's
// own axes, so text, pictures and shapes are all drawn the same simple way.
import * as libs from './libs.js';
import { openPdf } from './conv-pdf.js';

export const LINE = 1.2;
// The three typefaces on offer. Standard PDF fonts are used when the text
// fits them (nothing is added to the file); otherwise the free font with the
// same letter widths is put in. `base` is where the baseline sits in a line
// of height LINE, as the browser places it for the same font.
export const FACES = {
  sans: { label: 'Sans', css: 'DocoSans', base: 0.9465, std: ['Helvetica', 'Helvetica-Bold', 'Helvetica-Oblique', 'Helvetica-BoldOblique'], files: ['LiberationSans-Regular.ttf', 'LiberationSans-Bold.ttf', 'LiberationSans-Italic.ttf', 'LiberationSans-Bold.ttf'] },
  serif: { label: 'Serif', css: 'DocoSerif', base: 0.9375, std: ['Times-Roman', 'Times-Bold', 'Times-Italic', 'Times-BoldItalic'], files: ['LiberationSerif-Regular.ttf', 'LiberationSerif-Bold.ttf', 'LiberationSerif-Italic.ttf', 'LiberationSerif-Bold.ttf'] },
  mono: { label: 'Typewriter', css: 'DocoMono', base: 0.9305, std: ['Courier', 'Courier-Bold', 'Courier-Oblique', 'Courier-BoldOblique'], files: ['NotoSansMono-Regular.ttf', 'NotoSansMono-Regular.ttf', 'NotoSansMono-Regular.ttf', 'NotoSansMono-Regular.ttf'] },
};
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

// sources: the PDFs' bytes. pages: [{ src, index, turn } | { blank: { width, height } }].
// items: things on pages, each with `page` (its place in `pages`).
export async function applyEdits(sources, pages, items = []) {
  const lib = await libs.pdfLib();
  const { PDFDocument, StandardFonts, rgb, BlendMode, LineCapStyle, pushGraphicsState, popGraphicsState, concatTransformationMatrix } = lib;
  if (!pages.length) throw new Error('There are no pages left. Add one before saving.');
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
  async function fontFor(item) {
    const face = FACES[item.font] || FACES.sans, v = variant(item);
    const standard = fitsStandard(item.text);
    const key = (standard ? 'std:' : 'ttf:') + (standard ? face.std[v] : face.files[v]);
    if (!fonts.has(key)) {
      if (standard) fonts.set(key, await out.embedFont(face.std[v]));
      else {
        if (!kit) { out.registerFontkit(await libs.fontkit()); kit = true; }
        fonts.set(key, await out.embedFont(await libs.fontBytes(face.files[v]), { subset: false, features: { liga: false, clig: false, dlig: false, calt: false } }));
      }
    }
    return { font: fonts.get(key), standard, face };
  }
  async function imageFor(item) {
    if (!images.has(item.bytes)) images.set(item.bytes, item.mime === 'image/jpeg' ? await out.embedJpg(item.bytes) : await out.embedPng(item.bytes));
    return images.get(item.bytes);
  }
  void StandardFonts;

  for (let n = 0; n < made.length; n++) {
    const mine = items.filter((item) => item.page === n);
    if (!mine.length) continue;
    const page = made[n];
    const view = viewOf(page.getCropBox(), page.getRotation().angle);
    const Y = (y) => view.height - y;
    // Whatever state the page's own drawing leaves behind must not bend what is added after it.
    if (pages[n] && !pages[n].blank) page.node.wrapContentStreams(out.context.register(out.context.stream('q\n')), out.context.register(out.context.stream('\nQ\n')));
    // Parts of the page that move: each is kept as a clipped copy of the page as it was, the old place is painted over, and the copy is drawn in the new place.
    const [ma, mb, mc, md, me, mf] = view.matrix;
    const toPage = (x, y) => [ma * x + mc * Y(y) + me, mb * x + md * Y(y) + mf];
    const moved = [];
    for (const item of mine.filter((i) => i.type === 'shift' && i.dy && i.w > 0 && i.h > 0)) {
      const [x0, y0] = toPage(item.x, item.y), [x1, y1] = toPage(item.x + item.w, Math.min(view.height, item.y + item.h));
      const box = { left: Math.min(x0, x1), bottom: Math.min(y0, y1), right: Math.max(x0, x1), top: Math.max(y0, y1) };
      if (box.right - box.left < 0.5 || box.top - box.bottom < 0.5) continue;
      const copy = await out.embedPage(page, box);
      await copy.embed();
      moved.push({ copy, box, by: [mc * -item.dy, md * -item.dy], fill: item.fill });
    }
    for (const m of moved) page.drawRectangle({ x: m.box.left, y: m.box.bottom, width: m.box.right - m.box.left, height: m.box.top - m.box.bottom, color: rgb(...hex(m.fill, 'FFFFFF')) });
    for (const m of moved) page.drawPage(m.copy, { x: m.box.left + m.by[0], y: m.box.bottom + m.by[1] });
    page.pushOperators(pushGraphicsState(), concatTransformationMatrix(...view.matrix));
    for (const item of mine) {
      const opacity = Math.max(0.05, Math.min(1, item.opacity ?? 1));
      const stroke = item.stroke ? rgb(...hex(item.stroke)) : undefined, fill = item.fill ? rgb(...hex(item.fill)) : undefined;
      const thick = Math.max(0.25, Number(item.thick) || 1.5);
      if (item.type === 'text') {
        const text = String(item.text || '');
        if (!text.trim()) continue;
        const { font, standard } = await fontFor(item), face = FACES[item.font] || FACES.sans;
        const size = Math.max(2, Number(item.size) || 12), lead = size * (item.lead || LINE);
        // Letters the font has no shape for are left out rather than written as boxes.
        const known = standard ? null : new Set(font.getCharacterSet());
        const clean = (line) => known ? Array.from(line).filter((ch) => ch === ' ' || known.has(ch.codePointAt(0))).join('') : line;
        const lines = (item.lines || text.split('\n')).map((line) => clean(line.replace(/[\t\r]/g, ' ')));
        lines.forEach((line, k) => {
          if (!line) return;
          const w = font.widthOfTextAtSize(line, size);
          const at = Y(item.y + k * lead + size * (face.base + ((item.lead || LINE) - LINE) / 2));
          // A justified line is set word by word, the spare width shared between the gaps. A paragraph's last line is left as it is.
          const words = line.trim().split(/ +/), spare = (item.w || 0) - font.widthOfTextAtSize(words.join(' '), size);
          if (item.justify && item.w && k < lines.length - 1 && !item.ends?.[k] && words.length > 1 && spare > -size && spare < item.w * 0.4) {
            const gap = font.widthOfTextAtSize(' ', size) + spare / (words.length - 1);
            let x = item.x;
            for (const word of words) { page.drawText(word, { x, y: at, size, font, color: rgb(...hex(item.color)), opacity }); x += font.widthOfTextAtSize(word, size) + gap; }
            return;
          }
          const x = item.align === 'center' ? item.x + ((item.w || w) - w) / 2 : item.align === 'right' ? item.x + (item.w || w) - w : item.x;
          // The baseline sits where the browser puts it: the font's own place in a line, plus half of any extra line height.
          page.drawText(line, { x, y: Y(item.y + k * lead + size * (face.base + ((item.lead || LINE) - LINE) / 2)), size, font, color: rgb(...hex(item.color)), opacity });
        });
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
