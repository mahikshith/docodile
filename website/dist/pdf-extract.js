// Reads a PDF's layout with pdf.js: text lines with their real fonts and
// colours, and the pictures on each page. blocksFromPdfPages turns that into
// the block list every document writer takes (docs/conversion-model.md).
// Everything is in PDF points with a top-left origin, page rotation applied.
import * as libs from './libs.js';
import { loadForReading } from './conv-pdf.js';

// mul(m, n): n happens first, then m. Same as a canvas ctx.transform(n).
export const mul = (m, n) => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
const at = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
const round = (n) => Math.round(n * 100) / 100;
const right = (o) => o.x + o.width;
const median = (list) => { const s = [...list].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : 0; };
const hex = (r, g, b) => [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('').toUpperCase();

// Bold, italic and monospace from the real font name ("ABCDEF+Calibri-BoldItalic"),
// backed by the flags pdf.js sets on the font.
export function fontStyle(name = '', info = {}) {
  const plain = String(name).replace(/^[A-Z]{6}\+/, '');
  return {
    b: !!(info.bold || info.black) || /bold|black|heavy|semibold|demibold|[-_ ]demi\b|^cmbx?\d|^cmssbx/i.test(plain),
    i: !!info.italic || /italic|oblique|[-_ ]it\b|[-_ ]ital\b|^cm(ti|sl|bxti)\d/i.test(plain),
    mono: info.fallbackName === 'monospace' || info.fontFamily === 'monospace' || /mono|courier|consola|menlo|typewriter|^cmtt\d|sourcecode|fixedsys/i.test(plain),
  };
}

// The unit square an image is painted into, as a box on the page.
export function imageBox(ctm) {
  const xs = [], ys = [];
  for (const [u, v] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const [x, y] = at(ctm, u, v); xs.push(x); ys.push(y); }
  const x = Math.min(...xs), y = Math.min(...ys);
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
}

// Follows the graphics and text state through an operator list. Returns where
// every "show text" starts and ends on the page (with its colour and render
// mode) and where every picture is painted. `base` is the viewport transform.
// With `placed` (an array), every glyph's advance on the page is added to it:
// { from: [x, y], to: [x, y], size, space }.
export function walkOps({ fnArray, argsArray }, OPS, base, fontOf = () => null, placed = null) {
  const shows = [], images = [], paths = [], glyphs = [];
  const I = [1, 0, 0, 1, 0, 0];
  let pending = [];
  // A painted path: its box on the page, whether it is one plain rectangle,
  // and whether it was only filled with white (a mask, not a drawing).
  const paint = (filled, stroked) => {
    for (const { box, rect, plain } of pending) {
      if (filled && !stroked && s.fill === 'FFFFFF') continue;
      paths.push({ ...box, rect, plain, filled, stroked });
    }
    pending = [];
  };
  let s = { ctm: base, fill: '000000', stroke: '000000', font: null, size: 0, dir: 1, cs: 0, ws: 0, hs: 1, rise: 0, mode: 0, lead: 0, tm: I, x: 0, y: 0, lx: 0, ly: 0 };
  const stack = [];
  const colour = (a) => typeof a[0] === 'string' ? (/^#[0-9a-f]{6}$/i.test(a[0]) ? a[0].slice(1).toUpperCase() : undefined) : a.length >= 3 && a.every((v) => typeof v === 'number') ? hex(a[0], a[1], a[2]) : undefined;
  const setFont = (id, size) => { s.font = fontOf(id); s.dir = size < 0 ? -1 : 1; s.size = Math.abs(size); };
  const move = (x, y) => { s.x = s.lx += x; s.y = s.ly += y; };
  let k = 0;
  for (let n = 0; n < fnArray.length; n++) {
    const fn = fnArray[n], a = argsArray[n] || [];
    switch (fn) {
      case OPS.save: case OPS.beginGroup: stack.push({ ...s }); break;
      case OPS.restore: case OPS.endGroup: case OPS.paintFormXObjectEnd: if (stack.length) s = stack.pop(); break;
      case OPS.transform: s.ctm = mul(s.ctm, a); break;
      case OPS.paintFormXObjectBegin: stack.push({ ...s }); if (Array.isArray(a[0]) && a[0].length === 6) s.ctm = mul(s.ctm, a[0]); break;
      case OPS.setFillRGBColor: s.fill = colour(a); break;
      case OPS.setStrokeRGBColor: s.stroke = colour(a); break;
      case OPS.setFillColorN: s.fill = undefined; break;
      case OPS.setStrokeColorN: s.stroke = undefined; break;
      case OPS.setGState: for (const [key, value] of a[0] || []) if (key === 'Font' && value) setFont(value[0], value[1]); break;
      case OPS.beginText: s.tm = I; s.x = s.y = s.lx = s.ly = 0; break;
      case OPS.setFont: setFont(a[0], a[1]); break;
      case OPS.setCharSpacing: s.cs = a[0]; break;
      case OPS.setWordSpacing: s.ws = a[0]; break;
      case OPS.setHScale: s.hs = a[0] / 100; break;
      case OPS.setLeading: s.lead = -a[0]; break;
      case OPS.setTextRise: s.rise = a[0]; break;
      case OPS.setTextRenderingMode: s.mode = a[0]; break;
      case OPS.setTextMatrix: s.tm = a.slice(0, 6); s.x = s.y = s.lx = s.ly = 0; break;
      case OPS.moveText: move(a[0], a[1]); break;
      case OPS.setLeadingMoveText: s.lead = a[1]; move(a[0], a[1]); break;
      case OPS.nextLine: move(0, s.lead); break;
      case OPS.showText: {
        const m = mul(s.ctm, s.tm), unit = s.size * (s.font?.fontMatrix?.[0] || 0.001), vertical = !!s.font?.vertical;
        let advance = 0;
        for (const glyph of a[0] || []) {
          if (glyph && typeof glyph.unicode === 'string') glyphs.push(glyph.unicode);
          if (typeof glyph === 'number') advance += (vertical ? 1 : -1) * glyph * s.size / 1000;
          else if (glyph && !vertical) {
            const w = (glyph.width || 0) * unit;
            if (placed) placed.push({ from: at(m, s.x + advance * s.hs, s.y + s.rise), to: at(m, s.x + (advance + w) * s.hs, s.y + s.rise), size: s.size * Math.hypot(m[2], m[3]), space: !!glyph.isSpace || (typeof glyph.unicode === 'string' && !!glyph.unicode && !glyph.unicode.trim()) });
            advance += w + ((glyph.isSpace ? s.ws : 0) + s.cs) * s.dir;
          }
        }
        const [x0, y0] = at(m, s.x, s.y + s.rise), [x1, y1] = vertical ? [x0, y0] : at(m, s.x + advance * s.hs, s.y + s.rise);
        shows.push({ k: k++, x0, y0, x1, y1, mode: s.mode, color: (s.mode & 3) === 1 ? s.stroke : s.fill, spacing: s.cs * s.hs * Math.hypot(m[0], m[1]) });
        if (!vertical) s.x += advance * s.hs;
        break;
      }
      case OPS.constructPath: {
        const mm = a[2];
        if (!mm || mm.length < 4 || ![mm[0], mm[1], mm[2], mm[3]].every(Number.isFinite)) break;
        const xs = [], ys = [];
        for (const [u, v] of [[mm[0], mm[1]], [mm[2], mm[1]], [mm[0], mm[3]], [mm[2], mm[3]]]) { const [x, y] = at(s.ctm, u, v); xs.push(x); ys.push(y); }
        const ops = Array.from(a[0] || []);
        // The box pdf.js reports can leave a curve's reach out (a dot drawn as four curves comes back as a point), so every point given is counted too.
        { const pts = a[1] || []; let k = 0;
          for (const o of ops) {
            const n = o === OPS.rectangle ? 4 : o === OPS.moveTo || o === OPS.lineTo ? 2 : o === OPS.curveTo ? 6 : o === OPS.curveTo2 || o === OPS.curveTo3 ? 4 : 0;
            if (k + n > pts.length) break;
            const pairs = o === OPS.rectangle ? [[pts[k], pts[k + 1]], [pts[k] + pts[k + 2], pts[k + 1] + pts[k + 3]]] : Array.from({ length: n / 2 }, (_, j) => [pts[k + j * 2], pts[k + j * 2 + 1]]);
            for (const [u, v] of pairs) if (Number.isFinite(u) && Number.isFinite(v)) { const [x, y] = at(s.ctm, u, v); xs.push(x); ys.push(y); }
            k += n;
          } }
        // A box is a box however it was drawn: the rectangle operator, or
        // straight strokes that only run across and down (pdf-lib and Word
        // draw table cells that way). Without this a ruled table reads as a drawing.
        let boxy = ops.length > 0;
        { const pts = a[1] || []; let at = 0, px = null, py = null;
          for (const o of ops) {
            if (o === OPS.rectangle) { at += 4; px = py = null; }
            else if (o === OPS.moveTo) { px = pts[at]; py = pts[at + 1]; at += 2; }
            else if (o === OPS.lineTo) { const nx = pts[at], ny = pts[at + 1]; at += 2; if (px !== null && Math.abs(nx - px) > 0.05 && Math.abs(ny - py) > 0.05) { boxy = false; break; } px = nx; py = ny; }
            else if (o === OPS.closePath) { /* back to the start */ }
            else { boxy = false; break; }
          } }
        pending.push({ box: { x: Math.min(...xs), y: Math.min(...ys), right: Math.max(...xs), bottom: Math.max(...ys) }, rect: boxy, plain: ops.length > 0 && ops.every((o) => o === OPS.rectangle) });
        break;
      }
      case OPS.stroke: case OPS.closeStroke: paint(false, true); break;
      case OPS.fill: case OPS.eoFill: paint(true, false); break;
      case OPS.fillStroke: case OPS.eoFillStroke: case OPS.closeFillStroke: case OPS.closeEOFillStroke: paint(true, true); break;
      case OPS.endPath: pending = []; break;
      case OPS.paintImageXObject: images.push({ id: a[0], ctm: s.ctm }); break;
      case OPS.paintInlineImageXObject: images.push({ data: a[0], ctm: s.ctm }); break;
      case OPS.paintImageXObjectRepeat: for (let p = 0; p + 1 < (a[3]?.length || 0); p += 2) images.push({ id: a[0], ctm: mul(s.ctm, [a[1], 0, 0, a[2], a[3][p], a[3][p + 1]]) }); break;
      default:
    }
  }
  return { shows, images, paths, glyphs: glyphs.includes('\u00AD') ? glyphs.join('') : '' };
}

// Ties each "show text" to the text items it draws, so an item knows its
// colour and whether it is invisible, and the slide maker knows which
// operators draw the text it is about to replace with a text box. One show can
// feed several items (a table row set in one go) and one item several shows.
export function matchShows(items, shows) {
  for (const item of items) { item.ops = []; item._d = Infinity; }
  for (const show of shows) {
    for (const item of items) {
      if (!item.str.trim()) continue;
      const tol = Math.max(1, item.size * 0.3), rad = (item.angle || 0) * Math.PI / 180, cos = Math.cos(rad), sin = Math.sin(rad);
      const project = (x, y) => [(x - item.x) * cos + (y - item.y) * sin, Math.abs((y - item.y) * cos - (x - item.x) * sin)];
      const [a0, off0] = project(show.x0, show.y0), [a1, off1] = project(show.x1, show.y1);
      if (off0 > tol || off1 > tol) continue;
      const from = Math.min(a0, a1), to = Math.max(a0, a1), shared = Math.min(to, item.width) - Math.max(from, 0);
      // Either the two overlap along the baseline, or the show starts inside the item.
      if (!(shared > Math.min(item.size * 0.1, item.width * 0.5) || (to - from < 0.01 && a0 >= -tol && a0 <= item.width + tol))) continue;
      // Text that also clips (modes 4 to 7) has to stay drawn: -1 marks the item as not liftable.
      item.ops.push(show.mode >= 4 ? -1 : show.k);
      if (Math.abs(a0) < item._d) { item._d = Math.abs(a0); item.color = show.color; item.hidden = show.mode === 3 || show.mode === 7; item.spacing = Math.abs(show.spacing) > item.size * 0.02 ? round(show.spacing) : 0; }
    }
  }
  for (const item of items) {
    delete item._d;
    if (item.color === undefined) delete item.color;
    if (!item.hidden) delete item.hidden;
    // pdf.js reads widely tracked letters as "T I T L E": take its spaces back out.
    if (item.spacing > item.size * 0.1 && /^(\S )+\S$/.test(item.str)) item.str = item.str.replace(/(\S) /g, '$1');
    if (!item.spacing) delete item.spacing;
  }
  return items;
}

// Private-use characters are glyphs with no real letter behind them (a
// symbol-font bullet, a font with no Unicode table). They get a span to themselves.
const nameless = (text) => /^[\uE000-\uF8FF\uFFFD\s]+$/.test(text);
const styleKey = (o) => [o.font, Math.round(o.size * 4), o.b, o.i, o.mono, o.color, !!o.hidden, !!o.ops?.length, nameless(o.str), o.spacing || 0].join('|');

// Items → lines (same baseline) → spans (same style, no big gap). A span ends
// with a space when the next one starts a new word. Turned text gets a line of
// its own with an `angle`.
export function groupLines(items) {
  const lines = [], turned = [];
  for (const item of items) {
    if (!item.str) continue;
    if (Math.abs(item.angle || 0) > 3) { if (item.str.trim()) turned.push(item); continue; }
    let home = null, near = Infinity;
    for (const line of lines) {
      const d = Math.abs(line.y - item.y);
      if (d < Math.max(line.size, item.size) * 0.4 && d < near) { home = line; near = d; }
    }
    if (home) { home.items.push(item); if (item.size > home.size && item.str.trim()) { home.size = item.size; home.y = item.y; } }
    else lines.push({ y: item.y, size: item.size, items: [item] });
  }
  const out = [];
  for (const { items: row } of lines) {
    row.sort((a, b) => a.x - b.x);
    const spans = [];
    let prev = null, space = false;
    for (const item of row) {
      if (!item.str.trim()) { space = true; continue; }
      // Fake bold draws the same words twice a hair apart: keep one copy.
      if (prev && prev.str === item.str && Math.abs(prev.x - item.x) < item.size * 0.08 && Math.abs(prev.y - item.y) < item.size * 0.08) { spans[spans.length - 1].ops.push(...item.ops || []); continue; }
      const gap = prev ? item.x - right(prev) : 0, last = spans[spans.length - 1];
      const word = prev && (space || gap > item.size * 0.15 || /\s$/.test(prev.str) || /^\s/.test(item.str));
      if (last && gap < item.size * 0.6 && Math.abs(prev.y - item.y) < 0.5 && styleKey(prev) === styleKey(item)) {
        last.text += (word && !/\s$/.test(last.text) ? ' ' : '') + item.str.replace(/^\s+/, '');
        last.width = Math.max(last.width, right(item) - last.x);
        last.ops.push(...item.ops || []);
      } else {
        if (last && word && gap < item.size * 0.6 && !/\s$/.test(last.text)) last.text += ' ';
        const span = { text: item.str.replace(/^\s+/, ''), x: item.x, y: item.y, width: item.width, size: item.size, font: item.font || '', b: !!item.b, i: !!item.i, mono: !!item.mono, ops: [...item.ops || []] };
        if (item.serif) span.serif = true;
        if (item.fid) span.fid = item.fid;
        if (item.color) span.color = item.color;
        if (item.hidden) span.hidden = true;
        if (item.spacing) span.spacing = item.spacing;
        spans.push(span);
      }
      prev = item; space = false;
    }
    if (!spans.length) continue;
    spans[spans.length - 1].text = spans[spans.length - 1].text.replace(/\s+$/, '');
    out.push(lineOf(spans));
  }
  for (const item of turned) {
    const span = { text: item.str.trim(), x: item.x, y: item.y, width: item.width, size: item.size, font: item.font || '', b: !!item.b, i: !!item.i, mono: !!item.mono, ops: [...item.ops || []] };
    if (item.color) span.color = item.color;
    if (item.hidden) span.hidden = true;
    out.push({ x: item.x, y: item.y, width: item.width, size: item.size, angle: item.angle, spans: [span] });
  }
  return out.sort((a, b) => a.y - b.y || a.x - b.x);
}

// A line's own size and baseline are those of most of its letters, so a
// footnote mark or a drop cap doesn't move it.
function lineOf(spans) {
  const weight = new Map();
  for (const s of spans) weight.set(s.size, (weight.get(s.size) || 0) + s.text.length);
  const size = [...weight].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0][0];
  const y = spans.find((s) => s.size === size).y, x = Math.min(...spans.map((s) => s.x));
  for (const s of spans) {
    delete s.sup; delete s.sub;
    if (s.size < size * 0.85 && s.y < y - size * 0.15) s.sup = true;
    else if (s.size < size * 0.85 && s.y > y + size * 0.08) s.sub = true;
  }
  return { x, y, width: Math.max(...spans.map(right)) - x, size, spans };
}

export function lineText(line) {
  let text = '';
  line.spans.forEach((s, n) => {
    const prev = line.spans[n - 1];
    if (prev && !/\s$/.test(text) && s.x - right(prev) > s.size * 0.15) text += ' ';
    text += s.text;
  });
  return text.trim();
}


// ---------- Formulas, margin notes ----------

// Fonts that only ever set mathematics (TeX's symbol fonts, Cambria Math, STIX…).
const MATH_FONT = /^(cm(mi|sy|ex|mib|bsy)|ms[ab]m|lm(mi|sy|ex|math)|eu[fsr]m|rsfs|ds(rom|ss)|bbm|bbold|wasy|stmary|esint|mt(mi|sy|ex)|rm?tmi|tx(sy|ex|mi)|px(sy|ex|mi)|fourier-math)|math|symbol|stix|xits|asana|mt.?extra|euclid ?(symbol|extra|math)|universalmath/i;
const fontName = (name) => String(name || '').replace(/^[A-Z]{6}\+/, '');
export const looksSerif = (name) => /times|charter|garamond|georgia|palatino|minion|cambria|utopia|nimbusrom|^cm(r|bx|ti|sl)\d|^lmroman|^sfrm|book|serif|caladea/i.test(fontName(name)) && !/sans/i.test(fontName(name));
const mathFont = (name) => MATH_FONT.test(fontName(name));
// A glyph the PDF gives no letter for. Copying it would paste "�".
const NAMELESS = /[-�\u0000-\u0008\u000E-\u001F]/;
const NUMBERED = /^\(\s*[A-Z]?\d+(\.\d+)*[a-z]?\s*\)$/;
const mode = (values, step = 2) => { const tally = new Map(); for (const v of values) { const k = Math.round(v / step); tally.set(k, (tally.get(k) || 0) + 1); } const best = [...tally].sort((a, b) => b[1] - a[1])[0]; return best ? { at: best[0] * step, count: best[1] + (tally.get(best[0] - 1) || 0) + (tally.get(best[0] + 1) || 0) } : { at: 0, count: 0 }; };

// How much of a line is mathematics, and how many ordinary words it has.
function mathiness(line) {
  let strong = 0, words = 0, nameless = 0, chars = 0;
  const spans = line.spans.filter((s, n) => !(n === line.spans.length - 1 && line.spans.length > 1 && NUMBERED.test(s.text.trim())));
  for (const s of spans) {
    const text = s.text.trim();
    chars += text.length;
    if (NAMELESS.test(text)) nameless += (text.match(new RegExp(NAMELESS.source, 'g')) || []).length;
    if (mathFont(s.font)) strong += Math.max(1, text.length);
    else words += (text.match(/\p{L}{3,}/gu) || []).length;
  }
  return { strong, words, nameless, chars, bare: !words && !/\p{L}{2,}/u.test(spans.map((s) => s.text).join(' ')) };
}

// Reads a page's lines the way a person would before copying them out:
// notes in the side margin are split off from the text they sit beside,
// raised and lowered symbols go back onto their line, and formulas set on
// their own lines are marked as regions to lift out whole, as pictures,
// because their layout (fractions, matrices, big brackets) can't be told from
// loose letters. Returns { lines, regions } and marks margin lines `aside`.
export function readLayout(lines, page, { paths = [], pictures: placed = [], hint = null } = {}) {
  const figures = findFigures(lines, page, paths, placed);
  const inFigure = new Set(figures.flatMap((f) => f.lines));
  lines = lines.filter((l) => !inFigure.has(l));
  const flat = lines.filter((l) => !l.angle), turned = lines.filter((l) => l.angle);
  if (flat.length < 3) return { lines, regions: [], figures };
  // The main column: where most long lines start and end.
  const long = flat.filter((l) => l.width > page.width * 0.35);
  const edge = mode(long.map((l) => right(l))), start = mode(flat.map((l) => l.x));
  let main = flat, asides = [];
  // The column's two edges. A page with too little text to show them (mostly
  // figures) borrows the column width the pages before it had.
  let L = null, R = null;
  if (long.length >= 5 && edge.count >= Math.max(3, long.length * 0.25)) {
    R = edge.at;
    const starts = mode(long.filter((l) => Math.abs(right(l) - R) < 4).map((l) => l.x));
    L = starts.count ? starts.at : start.at;
  } else if (hint?.width > 100) {
    const fits = flat.filter((l) => Math.abs(l.width - hint.width) < 4);
    if (fits.length) { L = mode(fits.map((l) => l.x)).at; R = L + hint.width; }
  }
  if (L !== null) {
    // Spans wholly outside the column, after a clear gap, are margin notes.
    const rightZone = page.width - R, leftZone = L;
    const noteRight = rightZone > 30 && rightZone < page.width * 0.4, noteLeft = leftZone > 60 && leftZone < page.width * 0.4;
    main = [];
    for (const line of flat) {
      const out = line.spans.filter((s) => (noteRight && s.x >= R + 4) || (noteLeft && right(s) <= L - 4)), keep = line.spans.filter((s) => !out.includes(s));
      if (!out.length) { main.push(line); continue; }
      // A line that simply runs long isn't a note: the note sits past a clear gap.
      const beside = (s) => keep.some((k) => (s.x >= R ? s.x - right(k) : k.x - right(s)) < line.size * 0.8 && (s.x >= R ? right(k) > R - 1 : k.x < L + 1));
      if (keep.length && out.some(beside)) { main.push(line); continue; }
      if (keep.length) main.push(lineOf(keep));
      const lefts = out.filter((s) => s.x < L), rights = out.filter((s) => s.x >= L);
      if (lefts.length) asides.push({ ...lineOf(lefts), aside: true });
      if (rights.length) asides.push({ ...lineOf(rights), aside: true });
    }
  }
  // Raised and lowered symbols that ended up as lines of their own.
  main.sort((a, b) => a.y - b.y || a.x - b.x);
  const gone = new Set();
  for (const small of main) {
    let home = null, near = Infinity;
    for (const line of main) {
      if (line === small || gone.has(line) || small.size > line.size * 0.86) continue;
      const d = Math.abs(line.y - small.y);
      if (d > line.size * 0.75 || d >= near) continue;
      if (small.x < line.x - small.size || right(small) > right(line) + small.size * 2) continue;
      // It has to sit in a gap of the line, not on top of its letters.
      if (small.spans.some((s) => line.spans.some((t) => s.x < right(t) - 0.5 && right(s) > t.x + 0.5 && Math.abs(t.y - s.y) < 1))) continue;
      home = line; near = d;
    }
    if (!home) continue;
    const merged = lineOf([...home.spans, ...small.spans].sort((a, b) => a.x - b.x));
    Object.assign(home, merged);
    gone.add(small);
  }
  main = main.filter((l) => !gone.has(l));

  // Formulas on their own lines.
  const left = L ?? start.at, tall = (l) => l.size || 10;
  const info = new Map(main.map((l) => [l, mathiness(l)]));
  const listed = (l) => BULLET.test(lineText(l)) || NUMBER.test(lineText(l));
  const display = new Set();
  for (const line of main) {
    const m = info.get(line);
    if (!m.chars) continue;
    const indented = line.x > left + tall(line) * 0.8;
    if (m.nameless && m.nameless >= m.chars * 0.3) display.add(line);
    else if (indented && !listed(line) && m.words <= 2 && (m.strong >= 1 || m.nameless) && m.strong + m.nameless >= (m.chars - m.strong) * 0.15) display.add(line);
  }
  // Rows of bare numbers and symbols next to a formula belong to it (matrix rows, limits).
  for (let grew = true; grew;) {
    grew = false;
    for (const line of main) {
      if (display.has(line) || !info.get(line).bare || line.x <= left + tall(line) * 0.8) continue;
      if (main.some((d) => display.has(d) && Math.abs(d.y - line.y) < Math.max(tall(d), tall(line)) * 1.7 && line.x < right(d) + 30 && right(line) > d.x - 30)) { display.add(line); grew = true; }
    }
  }
  const regions = [];
  const sorted = main.filter((l) => display.has(l)).sort((a, b) => a.y - b.y);
  for (const line of sorted) {
    const last = regions[regions.length - 1];
    // Lines of text between two formulas keep them apart.
    // …unless the formula stands inside that line of text (a small matrix in a sentence).
    const through = (l) => info.get(l).words >= 2 && l.x < line.x && right(l) > right(line) && last.lines.every((d) => l.x < d.x && right(l) > right(d));
    const between = last && main.some((l) => !display.has(l) && l.y > last.bottomLine + 0.5 && l.y < line.y - 0.5 && !through(l));
    if (last && !between && line.y - last.bottomLine < Math.max(tall(line), last.size) * 2.4) { last.lines.push(line); last.bottomLine = Math.max(last.bottomLine, line.y); last.size = Math.max(last.size, tall(line)); }
    else regions.push({ lines: [line], bottomLine: line.y, size: tall(line) });
  }
  const rest = main.filter((l) => !display.has(l));
  for (const region of regions) {
    const x0 = Math.min(...region.lines.map((l) => l.x)), x1 = Math.max(...region.lines.map(right));
    const top = Math.min(...region.lines.map((l) => l.y - tall(l) * 0.95)), bottom = Math.max(...region.lines.map((l) => l.y + tall(l) * 0.35));
    // Room to grow into (big brackets hang far below their baseline), without touching the text around.
    const firstBase = Math.min(...region.lines.map((l) => l.y)), lastBase = region.bottomLine;
    const beside = (l) => l.x < x1 + 20 && right(l) > x0 - 20;
    // A formula standing in the middle of a sentence (a small matrix, a tall
    // fraction): the line of words it belongs to runs through it.
    const host = rest.filter((l) => l.y > firstBase - tall(l) * 0.2 && l.y < lastBase + tall(l) * 0.2 && l.x < x0 && info.get(l)?.words >= 2 && beside(l)).sort((a, b) => Math.abs(a.y - (firstBase + lastBase) / 2) - Math.abs(b.y - (firstBase + lastBase) / 2))[0];
    const above = Math.max(-Infinity, ...rest.filter((l) => l !== host && l.y < firstBase - tall(l) * 0.3 && beside(l)).map((l) => l.y + tall(l) * 0.32));
    const below = Math.min(Infinity, ...rest.filter((l) => l !== host && l.y > lastBase + tall(l) * 0.3 && beside(l)).map((l) => l.y - tall(l) * 0.82));
    const pad = region.size * 1.3;
    if (host) {
      region.host = host;
      // Everything of the host line inside the formula's width is part of the picture.
      const taken = host.spans.filter((sp) => sp.x + sp.width / 2 > x0 - 1 && sp.x + sp.width / 2 < x1 + 1);
      const kept = host.spans.filter((sp) => !taken.includes(sp));
      if (kept.length) Object.assign(host, lineOf(kept));
      region.box = { x: x0 - region.size * 0.5, y: Math.max(0, top - pad, above), right: x1 + region.size * 0.5, bottom: Math.min(page.height, bottom + pad, below) };
      const before = kept.filter((sp) => right(sp) <= x0 + 1).pop(), after = kept.find((sp) => sp.x >= x1 - 1);
      if (before) region.box.x = Math.max(region.box.x, right(before) + 0.5);
      if (after) region.box.right = Math.min(region.box.right, after.x - 0.5);
    } else region.box = { x: Math.max(0, left - 2, x0 - pad), y: Math.max(0, top - pad, above), right: Math.min(page.width, x1 + pad, R !== null ? Math.max(R + 3, x1 + 1) : page.width), bottom: Math.min(page.height, bottom + pad, below) };
    region.text = region.lines.map(lineText).join(' ').replace(new RegExp(NAMELESS.source, 'g'), '').replace(/\s+/g, ' ').trim();
    region.y = region.bottomLine;
  }
  // A formula that touches a drawing is one of its labels.
  const loose = [];
  for (const region of regions) {
    const figure = region.host ? null : figures.find((f) => region.lines.some((l) => l.x < f.box.right + 16 && right(l) > f.box.x - 16 && l.y - tall(l) < f.box.bottom + 16 && l.y > f.box.y - 16));
    if (!figure) { loose.push(region); continue; }
    figure.lines.push(...region.lines);
    figure.box = { x: Math.min(figure.box.x, ...region.lines.map((l) => l.x - 2)), y: Math.min(figure.box.y, ...region.lines.map((l) => l.y - tall(l))), right: Math.max(figure.box.right, ...region.lines.map((l) => right(l) + 2)), bottom: Math.max(figure.box.bottom, ...region.lines.map((l) => l.y + tall(l) * 0.4)) };
  }
  return { lines: [...rest, ...asides, ...turned].sort((a, b) => a.y - b.y || a.x - b.x), regions: loose, figures, left, right: R ?? 0 };
}

// Drawings made of lines and shapes (charts, diagrams, plots) with their
// labels. Copied out as loose words they turn to nonsense, so each is found
// as one box to lift out as a picture. A ruled table or a shaded box of text
// is not a figure.
export function findFigures(lines, page, paths, placed = []) {
  const area = page.width * page.height;
  const boxes = paths.map((p) => ({ ...p, w: p.right - p.x, h: p.bottom - p.y })).filter((p) => p.w * p.h < area * 0.6 && p.right > 0 && p.bottom > 0 && p.x < page.width && p.y < page.height && (p.w > 0.5 || p.h > 0.5));
  const thin = (p) => Math.min(p.w, p.h) < 1.5;
  // Drawn with the rectangle operator (tests pass paths with only `rect`).
  const isPlain = (p) => p.plain ?? p.rect;
  // Seeds: anything that isn't a straight rule or a plain box.
  const seeds = boxes.filter((p) => !isPlain(p));
  const cells = boxes.filter((p) => isPlain(p) && !thin(p) && p.w * p.h < area * 0.02);
  const near = (a, b, d) => a.x < b.right + d && a.right > b.x - d && a.y < b.bottom + d && a.bottom > b.y - d;
  const cluster = (items, d) => {
    const groups = [];
    for (const item of items) {
      const hit = groups.filter((g) => g.some((o) => near(o, item, d)));
      const merged = [item, ...hit.flat()];
      for (const g of hit) groups.splice(groups.indexOf(g), 1);
      groups.push(merged);
    }
    return groups;
  };
  const boxOf = (items) => ({ x: Math.min(...items.map((i) => i.x)), y: Math.min(...items.map((i) => i.y)), right: Math.max(...items.map((i) => i.right)), bottom: Math.max(...items.map((i) => i.bottom)) });
  const lineBox = (l) => ({ x: l.x, y: l.y - (l.size || 10) * 0.8, right: l.x + l.width, bottom: l.y + (l.size || 10) * 0.25 });
  const spanIn = (sp, box) => sp.x + sp.width / 2 > box.x - 3 && sp.x + sp.width / 2 < box.right + 3 && sp.y - sp.size * 0.3 > box.y - 3 && sp.y - sp.size * 0.3 < box.bottom + 3;
  const inside = (l, box, d = 3) => { if (l.spans?.length > 1 && !l.spans.every((sp) => spanIn(sp, box))) return false; const b = lineBox(l), cx = (b.x + b.right) / 2, cy = (b.y + b.bottom) / 2; return cx > box.x - d && cx < box.right + d && cy > box.y - d && cy < box.bottom + d; };
  const wordsOf = (l) => (lineText(l).match(/\p{L}{3,}/gu) || []).length;
  const found = [];
  // Thin lines join shapes up (arrows, axes) but rules alone are a table's, not a drawing's.
  const shaped = (g) => { const n = g.filter((p) => !thin(p)).length; return n >= 3 || (n >= 1 && g.length >= 8); };
  const groups = [...cluster(seeds, 12).filter(shaped).map((g) => ({ g, kind: 'shapes' })), ...cluster(cells, 3).filter((g) => g.length >= 6).map((g) => ({ g, kind: 'cells' }))];
  for (const { g, kind } of groups) {
    let box = boxOf(g);
    // Rules, boxes and pictures touching the drawing are part of it.
    for (let pass = 0; pass < 2; pass++) for (const other of [...boxes, ...placed]) if (near(other, box, 4) && (other.right - other.x) * (other.bottom - other.y) < area * 0.3 && other.x > box.x - 60 && other.right < box.right + 60) box = boxOf([box, other]);
    if (box.right - box.x < 30 || box.bottom - box.y < 24 || (box.right - box.x) * (box.bottom - box.y) > area * 0.85) continue;
    let members = lines.filter((l) => !l.angle && inside(l, box));
    // Short labels sitting just outside (axis names, legends) come along.
    for (let pass = 0; pass < 3; pass++) {
      const more = lines.filter((l) => !members.includes(l) && wordsOf(l) <= 3 && lineText(l).length <= 48 && near(lineBox(l), box, 12) && lineBox(l).x > box.x - 50 && lineBox(l).right < box.right + 50);
      if (!more.length) break;
      members.push(...more); box = boxOf([box, ...more.map(lineBox)]);
      members = lines.filter((l) => inside(l, box) || members.includes(l));
    }
    // A line that only passes through (text of the next column on the same
    // baseline) gives up just the words that sit inside the drawing.
    for (const l of lines) {
      if (l.angle || members.includes(l) || !l.spans || l.spans.length < 2) continue;
      const b = lineBox(l);
      if (b.bottom < box.y || b.y > box.bottom || b.right < box.x || b.x > box.right) continue;
      const mine = l.spans.filter((sp) => spanIn(sp, box));
      if (!mine.length || mine.length === l.spans.length) continue;
      const kept = l.spans.filter((sp) => !mine.includes(sp));
      Object.assign(l, lineOf(kept));
      members.push(lineOf(mine));
    }
    const prose = members.filter((l) => wordsOf(l) >= 7).length;
    if (prose > 3 || prose > members.length * 0.4) continue;
    if (kind === 'cells' && members.reduce((n, l) => n + lineText(l).length, 0) > g.length * 2.5) continue;
    found.push({ box, lines: members });
  }
  // Overlapping finds are one figure.
  const out = [];
  for (const f of found.sort((a, b) => a.box.y - b.box.y)) {
    const hit = out.find((o) => near(o.box, f.box, 6) || (near(o.box, f.box, 36) && !lines.some((l) => wordsOf(l) >= 5 && !o.lines.includes(l) && !f.lines.includes(l) && inside(l, boxOf([o.box, f.box]), 0))));
    if (hit) { hit.box = boxOf([hit.box, f.box]); hit.lines = [...new Set([...hit.lines, ...f.lines])]; }
    else out.push(f);
  }
  for (const f of out) { f.lines = [...new Set([...f.lines, ...lines.filter((l) => !l.angle && inside(l, f.box))])]; f.text = f.lines.sort((a, b) => a.y - b.y || a.x - b.x).map(lineText).join(' ').replace(new RegExp(NAMELESS.source, 'g'), '').replace(/\s+/g, ' ').trim().slice(0, 300); }
  return out;
}

// Bullets drawn as a small dot, ring or square instead of typed. Each becomes
// a "•" at the start of its line, so lists read the same either way, and the
// dots are not mistaken for parts of a drawing.
export function drawnBullets(lines, paths) {
  const dots = paths.filter((p) => { const w = p.right - p.x, h = p.bottom - p.y; return w >= 1.5 && w <= 7 && h >= 1.5 && h <= 7 && Math.abs(w - h) < 1.5; });
  if (!dots.length) return { lines, paths };
  const used = new Set(), marked = new Set();
  for (const dot of dots) {
    const cy = (dot.y + dot.bottom) / 2;
    const line = lines.filter((l) => !l.angle && l.spans?.length && !marked.has(l) && dot.right <= l.x - 1.5 && l.x - dot.right < 30 && cy > l.y - l.size * 0.8 && cy < l.y + l.size * 0.1).sort((a, b) => a.x - b.x)[0];
    if (!line) continue;
    // A dot between two columns of text belongs to neither as a bullet.
    if (lines.some((l) => l !== line && !l.angle && Math.abs(l.y - line.y) < 2 && l.x + l.width > dot.x - 12 && l.x < dot.x)) continue;
    const first = line.spans[0];
    Object.assign(line, lineOf([{ ...first, text: '•', x: dot.x, width: dot.right - dot.x, ops: undefined }, ...line.spans]));
    marked.add(line); used.add(dot);
  }
  return { lines, paths: paths.filter((p) => !used.has(p)) };
}

// Tables drawn with rules. The rules say exactly where each cell is, so the
// words are sorted into cells by position instead of guessed from gaps.
// Returns the tables, the lines left over and the paths left over.
export function findRuledTables(lines, page, paths) {
  const none = { tables: [], lines, paths };
  const rects = paths.filter((p) => p.rect && p.right > 0 && p.bottom > 0 && p.x < page.width && p.y < page.height);
  if (rects.length < 3) return none;
  const H = [], V = [];
  for (const p of rects) {
    const w = p.right - p.x, h = p.bottom - p.y;
    if (h < 1.6 && w >= 8) H.push({ y: (p.y + p.bottom) / 2, a: p.x, b: p.right });
    else if (w < 1.6 && h >= 6) V.push({ x: (p.x + p.right) / 2, a: p.y, b: p.bottom });
    else if (p.stroked && w >= 8 && h >= 6 && w * h < page.width * page.height * 0.7) { H.push({ y: p.y, a: p.x, b: p.right }, { y: p.bottom, a: p.x, b: p.right }); V.push({ x: p.x, a: p.y, b: p.bottom }, { x: p.right, a: p.y, b: p.bottom }); }
  }
  if (H.length < 2 || V.length < 2) return none;
  // Rules that touch belong to one table.
  const segs = [...H.map((h) => ({ h, box: { x: h.a, right: h.b, y: h.y, bottom: h.y } })), ...V.map((v) => ({ v, box: { x: v.x, right: v.x, y: v.a, bottom: v.b } }))];
  const touch = (a, b) => a.x < b.right + 2 && a.right > b.x - 2 && a.y < b.bottom + 2 && a.bottom > b.y - 2;
  const groups = [];
  for (const seg of segs) {
    const hit = groups.filter((g) => touch(g.box, seg.box) && g.items.some((o) => touch(o.box, seg.box)));
    const items = [seg, ...hit.flatMap((g) => g.items)];
    for (const g of hit) groups.splice(groups.indexOf(g), 1);
    groups.push({ items, box: { x: Math.min(...items.map((i) => i.box.x)), y: Math.min(...items.map((i) => i.box.y)), right: Math.max(...items.map((i) => i.box.right)), bottom: Math.max(...items.map((i) => i.box.bottom)) } });
  }
  const distinct = (values) => { const out = []; for (const v of [...values].sort((a, b) => a - b)) if (!out.length || v - out[out.length - 1] > 2.5) out.push(v); return out; };
  const tables = [], taken = new Set(), usedPaths = new Set();
  let rest = lines;
  for (const g of groups.sort((a, b) => a.box.y - b.box.y)) {
    const hs = g.items.filter((i) => i.h).map((i) => i.h), vs = g.items.filter((i) => i.v).map((i) => i.v);
    const xs = distinct(vs.map((v) => v.x)), bands = distinct(hs.map((h) => h.y));
    if (xs.length < 3 || bands.length < 2 || xs.length > 40 || bands.length > 400) continue;
    const box = { x: xs[0], right: xs[xs.length - 1], y: bands[0], bottom: bands[bands.length - 1] };
    if (box.right - box.x < 40 || box.bottom - box.y < 12) continue;
    // In a table the rules run most of the way across and down. Boxes of a
    // flow chart joined by arrows make a lattice too, but each edge is short.
    const cover = (list, at, key, lo, hi) => { const parts = list.filter((r) => Math.abs(r[key] - at) <= 2.5).map((r) => [Math.max(lo, r.a), Math.min(hi, r.b)]).filter(([a, b]) => b > a).sort((p, q) => p[0] - q[0]); let sum = 0, end = lo; for (const [a, b] of parts) { if (b > end) { sum += b - Math.max(a, end); end = b; } } return sum / (hi - lo); };
    const longX = xs.filter((x) => cover(vs, x, 'x', box.y, box.bottom) >= 0.5).length, longY = bands.filter((y) => cover(hs, y, 'y', box.x, box.right) >= 0.5).length;
    if (longX < xs.length * 0.75 || longY < bands.length * 0.75) continue;
    // A chart with grid lines has curves or slanted strokes inside. A table has none.
    if (paths.filter((p) => !p.rect && p.x > box.x - 1 && p.right < box.right + 1 && p.y > box.y - 1 && p.bottom < box.bottom + 1 && (p.right - p.x > 3 || p.bottom - p.y > 3)).length > 1) continue;
    const spans = [];
    for (const l of rest) { if (l.angle || !l.spans) continue; for (const sp of l.spans) { const cx = sp.x + sp.width / 2, cy = sp.y - sp.size * 0.3; if (cx > box.x && cx < box.right && cy > box.y && cy < box.bottom) spans.push({ sp, l, cx, cy }); } }
    if (spans.length < 2) continue;
    const colOf = (x) => { let c = 0; while (c < xs.length - 2 && x > xs[c + 1]) c++; return c; };
    // Rows: the bands between rules, and inside a band with no rules, the shared baselines.
    let rows = [];
    for (let r = 0; r < bands.length - 1; r++) {
      const inBand = spans.filter((s) => s.cy > bands[r] && s.cy <= bands[r + 1]);
      const lines0 = distinct(inBand.map((s) => s.sp.y));
      const shared = lines0.filter((y) => new Set(inBand.filter((s) => Math.abs(s.sp.y - y) <= 2.5).map((s) => colOf(s.cx))).size >= 2);
      // Several lines that line up across most columns are rows with no rule between them (rules every fifth row, or only round the outside). Text that wrapped in one cell does not line up.
      const busy = new Set(inBand.map((s) => colOf(s.cx))).size;
      const across = shared.filter((y) => new Set(inBand.filter((s) => Math.abs(s.sp.y - y) <= 2.5).map((s) => colOf(s.cx))).size >= Math.max(2, busy * 0.5));
      if (lines0.length >= 2 && across.length >= lines0.length * 0.8 && busy >= 2 && (lines0.length >= 3 || busy >= 3)) {
        shared.forEach((y, k) => rows.push({ top: k ? (shared[k - 1] + y) / 2 : bands[r], bottom: k < shared.length - 1 ? (y + shared[k + 1]) / 2 : bands[r + 1], spans: [] }));
      } else rows.push({ top: bands[r], bottom: bands[r + 1], spans: [] });
    }
    for (const s of spans) { const row = rows.find((r) => s.cy > r.top && s.cy <= r.bottom) || rows[rows.length - 1]; row.spans.push(s); }
    rows = rows.filter((r) => r.spans.length);
    const width = xs.length - 1;
    if (rows.length < 2 && width < 2) continue;
    const grid = rows.map((row) => {
      const mid = (row.top + row.bottom) / 2;
      const walled = (c) => vs.some((v) => Math.abs(v.x - xs[c]) <= 2.5 && v.a < mid && v.b > mid);
      const cells = [];
      for (let c = 0; c < width;) {
        let span = 1;
        while (c + span < width && !walled(c + span)) span++;
        const mine = row.spans.filter((s) => { const k = colOf(s.cx); return k >= c && k < c + span; }).map((s) => s.sp);
        const byLine = [];
        for (const sp of mine.sort((a, b) => a.y - b.y || a.x - b.x)) { const last = byLine[byLine.length - 1]; if (last && Math.abs(last[0].y - sp.y) <= 2.5) last.push(sp); else byLine.push([sp]); }
        cells.push({ span, lines: byLine.map((list) => lineOf(list.sort((a, b) => a.x - b.x))) });
        c += span;
      }
      return cells;
    });
    const filled = grid.flat().filter((c) => c.lines.length).length;
    if (filled < 2 || filled < grid.flat().length * 0.3 || grid.filter((row) => row.filter((c) => c.lines.length).length >= 2).length < 2) continue;
    // Lines give up the words that went into cells; a line with nothing left goes.
    const gone = new Set(spans.map((s) => s.sp));
    rest = rest.flatMap((l) => {
      if (!l.spans || !l.spans.some((sp) => gone.has(sp))) return [l];
      const kept = l.spans.filter((sp) => !gone.has(sp));
      taken.add(l);
      return kept.length ? [Object.assign(l, lineOf(kept))] : [];
    });
    for (const p of paths) if (p.x > box.x - 3 && p.right < box.right + 3 && p.y > box.y - 3 && p.bottom < box.bottom + 3) usedPaths.add(p);
    tables.push({ box, xs, rows: grid });
  }
  return tables.length ? { tables, lines: rest, paths: paths.filter((p) => !usedPaths.has(p)) } : none;
}

// ---------- pdf.js ----------

const canvasOf = (w, h) => typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : typeof document !== 'undefined' ? Object.assign(document.createElement('canvas'), { width: w, height: h }) : null;
const blobOf = (canvas, type, quality) => canvas.convertToBlob ? canvas.convertToBlob({ type, quality }) : new Promise((resolve) => canvas.toBlob(resolve, type, quality));
export async function canvasBytes(canvas, type = 'image/png', quality) {
  const blob = await blobOf(canvas, type, quality);
  if (!blob) throw new Error('This page is too large to draw. Try fewer pages at a time.');
  return new Uint8Array(await blob.arrayBuffer());
}

// pdf.js hands images over as a bitmap or as raw rows of grey, RGB or RGBA.
function drawable(image) {
  if (!image) return null;
  if (image.bitmap) return image.bitmap;
  if (!image.data || !image.width || !image.height) return typeof image.width === 'number' && !image.data ? image : null;
  const { data, width, height, kind } = image, rgba = new Uint8ClampedArray(width * height * 4);
  if (kind === 3) rgba.set(data.subarray(0, rgba.length));
  else if (kind === 2) for (let p = 0, q = 0; q < rgba.length; p += 3, q += 4) { rgba[q] = data[p]; rgba[q + 1] = data[p + 1]; rgba[q + 2] = data[p + 2]; rgba[q + 3] = 255; }
  else if (kind === 1) {
    const stride = (width + 7) >> 3;
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) { const v = data[y * stride + (x >> 3)] & (128 >> (x & 7)) ? 255 : 0, q = (y * width + x) * 4; rgba[q] = rgba[q + 1] = rgba[q + 2] = v; rgba[q + 3] = 255; }
  } else return null;
  const canvas = canvasOf(width, height);
  canvas.getContext('2d').putImageData(new ImageData(rgba, width, height), 0, 0);
  return canvas;
}

// One flat colour is a shadow, a fill or a mask, not a picture worth keeping.
function flat(canvas) {
  const small = canvasOf(16, 16), ctx = small.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(canvas, 0, 0, 16, 16);
  const { data } = ctx.getImageData(0, 0, 16, 16), low = [255, 255, 255], high = [0, 0, 0];
  for (let p = 0; p < data.length; p += 4) { if (data[p + 3] < 16) continue; for (let c = 0; c < 3; c++) { low[c] = Math.min(low[c], data[p + c]); high[c] = Math.max(high[c], data[p + c]); } }
  return high.every((v, c) => v - low[c] <= 10);
}

const waitFor = (store, id) => new Promise((resolve) => {
  const timer = setTimeout(() => resolve(null), 1500);
  try { store.get(id, (value) => { clearTimeout(timer); resolve(value); }); } catch { clearTimeout(timer); resolve(null); }
});

async function pictures(page, placed, size, hasText) {
  if (!canvasOf(1, 1)) return [];
  const out = [];
  const boxes = placed.map((p) => ({ ...p, box: imageBox(p.ctm) }))
    .filter(({ box }) => box.width >= 8 && box.height >= 8 && box.x < size.width && box.y < size.height && right(box) > 0 && box.y + box.height > 0)
    .filter(({ box }) => !(hasText && box.width * box.height > size.width * size.height * 0.95))
    .sort((a, b) => b.box.width * b.box.height - a.box.width * a.box.height).slice(0, 40);
  for (const { id, data, ctm, box } of boxes) {
    try {
      const image = data || await waitFor(String(id).startsWith('g_') ? page.commonObjs : page.objs, id);
      const source = drawable(image);
      if (!source) continue;
      const iw = image.width || source.width, ih = image.height || source.height;
      // Keep the picture's own pixels where we can, up to 4 MP.
      let scale = Math.min(iw / Math.hypot(ctm[0], ctm[1]), ih / Math.hypot(ctm[2], ctm[3]), 8) || 1;
      scale = Math.min(scale, Math.sqrt(4_000_000 / (box.width * box.height)));
      const canvas = canvasOf(Math.max(1, Math.round(box.width * scale)), Math.max(1, Math.round(box.height * scale)));
      const ctx = canvas.getContext('2d');
      ctx.setTransform(...mul(mul([scale, 0, 0, scale, -box.x * scale, -box.y * scale], ctm), [1 / iw, 0, 0, -1 / ih, 0, 1]));
      ctx.drawImage(source, 0, 0);
      if (flat(canvas)) continue;
      out.push({ x: round(box.x), y: round(box.y), width: round(box.width), height: round(box.height), png: await canvasBytes(canvas) });
      canvas.width = canvas.height = 0;
    } catch { /* a picture we can't decode is left out, the text still comes through */ }
  }
  return out.sort((a, b) => a.y - b.y || a.x - b.x);
}

// pdf.js drops every soft hyphen from the text it returns, but some fonts
// (LaTeX's Awesome-CV among them) draw their ordinary hyphen with that
// character, so "high-impact" and "2021 - 2023" lose it. The drawing
// operators still have it: walk both in step and put each one back, as a
// hyphen inside a run of text and as a soft hyphen at the end of one (a word
// broken at the line end). If the two ever disagree, nothing is changed.
export function restoreHyphens(items, glyphs) {
  const squash = (t) => Array.from(t).filter((c) => /\S/.test(c));
  const G = Array.from(glyphs).filter((c) => /\S/.test(c) || c === '\u00AD').flatMap((c) => c === '\u00AD' ? [c] : squash(c.normalize('NFKC')));
  const fixed = [];
  let g = 0;
  for (const it of items) {
    if (typeof it.str !== 'string') { fixed.push(null); continue; }
    let out = '';
    for (const c of Array.from(it.str)) {
      if (!/\S/.test(c)) { out += c; continue; }
      // After a space it was set apart ("2021 - 2023"); otherwise it joins two words.
      while (G[g] === '\u00AD') { out += /\s$/.test(out) ? '- ' : '-'; g++; }
      const want = squash(c.normalize('NFKC'));
      for (const w of want) { if (G[g] !== w) return false; g++; }
      out += c;
    }
    fixed.push(out);
  }
  const tail = [];
  items.forEach((it, i) => { if (fixed[i] !== null) tail.push(i); });
  // Soft hyphens left over after an item's last letter end that item.
  items.forEach((it, i) => { if (fixed[i] !== null) it.str = fixed[i].replace(/^-(?=\S)/, (m) => { const prev = tail[tail.indexOf(i) - 1]; if (prev !== undefined && /[\p{L}]$/u.test(items[prev].str)) { items[prev].str += '\u00AD'; return ''; } return m; }); });
  return true;
}

// One page. `page` is a pdf.js page, `pdfjs` the library (for its OPS table).
export async function extractPage(page, pdfjs, { images = true, formulas = images, hint = null } = {}) {
  const view = page.getViewport({ scale: 1 });
  const content = await page.getTextContent();
  let walked = { shows: [], images: [] };
  const fontOf = (id) => { try { return page.commonObjs.has(id) ? page.commonObjs.get(id) : null; } catch { return null; } };
  try { walked = walkOps(await page.getOperatorList(), pdfjs.OPS, view.transform, fontOf); } catch { /* text without colours or pictures is still worth having */ }
  if (walked.glyphs) { try { restoreHyphens(content.items, walked.glyphs); } catch { /* keep the text as read */ } }
  const items = [];
  for (const it of content.items) {
    if (typeof it.str !== 'string' || !it.str) continue;
    const t = mul(view.transform, it.transform), font = fontOf(it.fontName), family = content.styles?.[it.fontName]?.fontFamily;
    const size = Math.hypot(t[2], t[3]) || it.height || 0;
    if (!size) continue;
    const name = font?.name || '';
    items.push({ str: it.str, x: round(t[4]), y: round(t[5]), width: round(it.width), size: round(size), angle: Math.round(Math.atan2(t[1], t[0]) * 1800 / Math.PI) / 10, font: name || family || '', fid: it.fontName, ...fontStyle(name, { ...font, fontFamily: family }), ...(font?.fallbackName === 'serif' || /serif/i.test(family || '') && !/sans/i.test(family || '') ? { serif: true } : {}) });
  }
  matchShows(items, walked.shows);
  const size = { width: round(view.width), height: round(view.height) };
  const placedBoxes = walked.images.map((p) => imageBox(p.ctm)).map((b) => ({ x: b.x, y: b.y, right: b.x + b.width, bottom: b.y + b.height }));
  const dotted = formulas ? drawnBullets(groupLines(items), walked.paths || []) : { lines: groupLines(items), paths: [] };
  const ruled = formulas ? findRuledTables(dotted.lines, size, dotted.paths) : { tables: [], lines: dotted.lines, paths: [] };
  const read = formulas ? readLayout(ruled.lines, size, { paths: ruled.paths, pictures: placedBoxes, hint }) : { lines: ruled.lines, regions: [], figures: [] };
  const lines = read.lines;
  const within = (img, f) => img.x + img.width / 2 > f.box.x && img.x + img.width / 2 < f.box.right && img.y + img.height / 2 > f.box.y && img.y + img.height / 2 < f.box.bottom;
  const found = (images ? await pictures(page, walked.images, size, lines.length > 0) : []).filter((img) => !read.figures.some((f) => within(img, f)));
  if (formulas && canvasOf(1, 1)) {
    // Glyphs with no letter behind them inside a line of text become small pictures too.
    const loose = [];
    for (const line of lines) for (const span of line.spans) if (NAMELESS.test(span.text) && !line.angle) loose.push({ span, line });
    if (read.regions.length || read.figures.length || loose.length) {
      try {
        const scale = Math.min(3, Math.sqrt(16_000_000 / (size.width * size.height)));
        const sheet = canvasOf(Math.ceil(size.width * scale), Math.ceil(size.height * scale));
        const ctx = sheet.getContext('2d', { willReadFrequently: true });
        ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, sheet.width, sheet.height);
        await page.render({ canvasContext: ctx, viewport: page.getViewport({ scale }) }).promise;
        for (const figure of read.figures) {
          const b = figure.box, cut = await crop(sheet, ctx, { x: b.x - 3, y: b.y - 3, right: b.right + 3, bottom: b.bottom + 3 }, scale);
          if (cut) found.push({ ...cut, figure: true, alt: figure.text });
          else lines.push(...figure.lines);
        }
        for (const region of read.regions) {
          const cut = await crop(sheet, ctx, region.box, scale);
          if (cut && region.host) {
            const host = region.host;
            host.spans.push({ text: region.text || '\u2009', x: cut.x, y: host.y, width: cut.width, size: host.size, font: '', b: false, i: false, mono: false, ops: [], pic: { bytes: cut.png, mime: 'image/png', width: round(cut.width * 96 / 72), height: round(cut.height * 96 / 72), depth: round(Math.max(0, cut.y + cut.height - host.y) * 96 / 72) } });
            host.spans.sort((a, b) => a.x - b.x);
            host.width = Math.max(host.width, cut.x + cut.width - host.x);
          } else if (cut) found.push({ ...cut, formula: true, alt: region.text, y: cut.y, baseline: region.y });
          else lines.push(...region.lines);
        }
        for (const { span, line } of loose) {
          const cut = await crop(sheet, ctx, { x: span.x - 0.5, y: span.y - span.size * 0.95, right: right(span) + 0.5, bottom: span.y + span.size * 0.35 }, scale);
          if (cut) span.pic = { bytes: cut.png, mime: 'image/png', width: round(cut.width * 96 / 72), height: round(cut.height * 96 / 72), depth: round(Math.max(0, cut.y + cut.height - span.y) * 96 / 72) };
          span.text = span.text.replace(new RegExp(NAMELESS.source, 'g'), '').trim() || ' ';
        }
        sheet.width = sheet.height = 0;
      } catch { for (const region of [...read.regions, ...read.figures]) lines.push(...region.lines); }
      lines.sort((a, b) => a.y - b.y || a.x - b.x);
    }
  } else for (const region of [...read.regions, ...read.figures]) lines.push(...region.lines);
  // `shows` counts the page's show-text operators; span.ops index into them.
  return { ...size, lines, tables: ruled.tables, images: found.sort((a, b) => a.y - b.y || a.x - b.x), shows: walked.shows.length, column: read.left !== undefined && read.right ? { left: read.left, right: read.right } : null };
}

// Cuts a box out of the drawn page, pulled in to the ink inside it.
async function crop(sheet, ctx, box, scale) {
  const x = Math.max(0, Math.floor(box.x * scale)), y = Math.max(0, Math.floor(box.y * scale));
  const w = Math.min(sheet.width, Math.ceil(box.right * scale)) - x, h = Math.min(sheet.height, Math.ceil(box.bottom * scale)) - y;
  if (w < 2 || h < 2) return null;
  const { data } = ctx.getImageData(x, y, w, h);
  let x0 = w, x1 = -1, y0 = h, y1 = -1;
  for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) { const p = (r * w + c) * 4; if (data[p] + data[p + 1] + data[p + 2] < 700) { if (c < x0) x0 = c; if (c > x1) x1 = c; if (r < y0) y0 = r; if (r > y1) y1 = r; } }
  if (x1 < 0) return null;
  const m = Math.round(scale);
  x0 = Math.max(0, x0 - m); y0 = Math.max(0, y0 - m); x1 = Math.min(w - 1, x1 + m); y1 = Math.min(h - 1, y1 + m);
  const out = canvasOf(x1 - x0 + 1, y1 - y0 + 1);
  out.getContext('2d').drawImage(sheet, x + x0, y + y0, out.width, out.height, 0, 0, out.width, out.height);
  const png = await canvasBytes(out);
  return { x: round((x + x0) / scale), y: round((y + y0) / scale), width: round(out.width / scale), height: round(out.height / scale), png };
}

export async function extractPages(bytes, { onPage, images = true, formulas = images } = {}) {
  const pdfjs = await libs.pdfjs();
  const doc = await loadForReading(bytes);
  const pages = [];
  try {
    for (let n = 1; n <= doc.numPages; n++) {
      onPage?.(n, doc.numPages);
      const page = await doc.getPage(n);
      // The column width seen so far helps read pages that are mostly figures.
      const widths = pages.map((p) => p.column).filter((c) => c && c.right > c.left + 100).map((c) => c.right - c.left);
      pages.push(await extractPage(page, pdfjs, { images, formulas, hint: widths.length ? { width: median(widths) } : null }));
      page.cleanup();
    }
  } finally { await doc.destroy(); }
  return pages;
}

// ---------- Layout → blocks ----------

// The Word font to ask for when the PDF's own font is one Word has.
const WORD_FONTS = [[/calibri/i, 'Calibri'], [/cambria/i, 'Cambria'], [/times|nimbusrom|tinos|liberationserif/i, 'Times New Roman'], [/arial|helvetica|nimbussan|liberationsans|arimo/i, 'Arial'], [/georgia/i, 'Georgia'], [/garamond/i, 'Garamond'], [/verdana/i, 'Verdana'], [/tahoma/i, 'Tahoma'], [/segoe/i, 'Segoe UI'], [/palatino|pala\b/i, 'Palatino Linotype'], [/bookantiqua/i, 'Book Antiqua'], [/centuryschool/i, 'Century Schoolbook'], [/courier/i, 'Courier New'], [/aptos/i, 'Aptos']];
const wordFont = (name) => WORD_FONTS.find(([test]) => test.test(fontName(name).replace(/[\s-]/g, '')))?.[1] || '';

const BULLET = /^([\u2022\u25E6\u25AA\u25AB\u2023\u2043\u2219\u25CF\u25CB\u25A0\u25A1\u25B6\u25BA\u27A2\u27A4\u2713\u2714\u2756\u00B7\uF0B7\uF0A7\uF0D8\uF0FC\uF076\uF0A8\u2013\u2014*-])\s+(?=\S)/;
const NUMBER = /^(\(?)(\d{1,3}|[a-zA-Z]|[ivx]{2,5})([.)])\s+(?=\S)/;
const ROMAN = { i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7, viii: 8, ix: 9, x: 10 };
const PAGE_NUMBER = /^(page\s+)?[-\u2013\u2014\s]*\d{1,4}[-\u2013\u2014\s]*(\s*(of|\/)\s*\d{1,4})?$/i;
const ENDS = /[.!?:;\u2026"\u201D\u2019)\]]$/;
const CJK = /[\u3040-\u30FF\u3400-\u9FFF\uF900-\uFAFF\uFF00-\uFFEF]/;
const plain = (runs) => runs.map((r) => r.text).join('');

// Splits a line into pieces wherever the gap is too wide to be a word space.
function pieces(line, min = Math.max(line.size, 7)) {
  const out = [];
  for (const span of line.spans) {
    const last = out[out.length - 1];
    if (last && span.x - right(last) < min) { last.spans.push(span); last.width = Math.max(last.width, right(span) - last.x); }
    else out.push({ x: span.x, width: span.width, spans: [span] });
  }
  return out;
}

// What most of the text looks like: size, leading, and whether the everyday
// font is itself bold, italic or monospace.
function bodyStats(pages) {
  const sizes = new Map(), fonts = new Map(), colours = new Map(), pitches = new Map();
  const bump = (map, key, by) => map.set(key, (map.get(key) || 0) + by);
  let left = Infinity, edge = 0;
  for (const page of pages) {
    let prev = null;
    for (const line of page.lines) {
      if (line.angle) continue;
      for (const s of line.spans) { bump(sizes, Math.round(s.size * 2) / 2, s.text.length); bump(fonts, s.font, s.text.length); bump(colours, s.color || '', s.text.length); }
      left = Math.min(left, line.x); edge = Math.max(edge, right(line));
      if (prev && Math.abs(prev.size - line.size) < 0.3 && line.y > prev.y) bump(pitches, Math.round((line.y - prev.y) * 2) / 2 + '@' + Math.round(line.size * 2) / 2, 1);
      prev = line;
    }
  }
  const top = (map) => [...map].sort((a, b) => b[1] - a[1])[0]?.[0];
  const size = top(sizes) || 10, font = top(fonts) || '';
  let leading = size * 1.2, best = 0;
  for (const [key, count] of pitches) {
    const [pitch, at] = key.split('@').map(Number);
    if (at === size && pitch > size * 0.9 && pitch < size * 2.6 && count > best) { best = count; leading = pitch; }
  }
  let style = { b: false, i: false, mono: false };
  for (const page of pages) for (const line of page.lines) for (const s of line.spans) if (s.font === font) { style = s; break; }
  const serif = !!style.serif || looksSerif(font);
  return { serif, font, size, leading, b: !!style.b, i: !!style.i, mono: !!style.mono, color: top(colours) || '', left: Number.isFinite(left) ? left : 0, right: edge };
}

// Running headers, footers and page numbers: the same words at the same height
// on most pages, or a bare number in the top or bottom margin.
function repeated(pages) {
  const drop = new Set(), seen = new Map();
  pages.forEach((page, p) => {
    const flat = page.lines.filter((l) => !l.angle);
    flat.forEach((line, n) => {
      const top = line.y < page.height * 0.12, bottom = line.y > page.height * 0.88;
      if (!top && !bottom) return;
      const text = lineText(line);
      if (PAGE_NUMBER.test(text) && (line.y < page.height * 0.08 || line.y > page.height * 0.9) && (n === 0 || n === flat.length - 1 || flat.slice(n + 1).every((l) => Math.abs(l.y - line.y) < 2) || flat.slice(0, n).every((l) => Math.abs(l.y - line.y) < 2))) { drop.add(line); return; }
      const key = (top ? 'T' : 'B') + text.toLowerCase().replace(/\d+/g, '#') + '@' + Math.round(line.x / 8);
      const list = seen.get(key) || [];
      list.push({ p, y: line.y, line });
      seen.set(key, list);
    });
  });
  // A book's running head changes from page to page but keeps its place: the
  // top (or bottom) line at the same height on most pages, standing clear of
  // the text or carrying the page number.
  if (pages.length >= 2) for (const end of ['top', 'bottom']) {
    const picks = pages.map((page) => {
      const flat = page.lines.filter((l) => !l.angle && !l.aside).sort((a, b) => a.y - b.y);
      const line = end === 'top' ? flat[0] : flat[flat.length - 1], next = end === 'top' ? flat.find((l) => l.y > (line?.y ?? 0) + 2) : [...flat].reverse().find((l) => l.y < (line?.y ?? 0) - 2);
      if (!line || !next || (end === 'top' ? line.y > page.height * 0.14 : line.y < page.height * 0.88)) return null;
      const text = lineText(line), row = flat.filter((l) => Math.abs(l.y - line.y) < 2);
      const numbered = /^\d{1,4}\b|\b\d{1,4}$/.test(row.map(lineText).join(' ').trim()), clear = Math.abs(next.y - line.y) > Math.max(line.size, next.size) * 1.9;
      return text.length <= 110 && (numbered || clear) ? { y: line.y, row } : null;
    });
    const got = picks.filter(Boolean);
    if (got.length < Math.max(2, Math.ceil(pages.length * 0.5))) continue;
    const y = median(got.map((g) => g.y)), same = got.filter((g) => Math.abs(g.y - y) < 4);
    if (same.length >= Math.max(2, Math.ceil(pages.length * 0.5))) for (const g of same) for (const l of g.row) drop.add(l);
  }
  const need = Math.max(2, Math.ceil(pages.length * 0.4));
  for (const list of seen.values()) {
    const same = list.filter((e) => Math.abs(e.y - list[0].y) < 6);
    if (new Set(same.map((e) => e.p)).size >= need) for (const e of same) drop.add(e.line);
  }
  return drop;
}

// A lasting empty channel down the page with long lines on both sides means
// columns. Short cells on either side are a table, which is not split here.
function findGutter(lines) {
  if (lines.length < 8) return null;
  const x0 = Math.floor(Math.min(...lines.map((l) => l.x))), x1 = Math.ceil(Math.max(...lines.map(right))), width = x1 - x0;
  if (width < 200) return null;
  const cover = new Uint16Array(width + 1);
  for (const line of lines) for (const piece of pieces(line, Math.max(line.size * 0.7, 5))) for (let x = Math.max(0, Math.floor(piece.x) - x0); x <= Math.min(width, Math.ceil(right(piece)) - x0); x++) cover[x]++;
  const from = Math.round(width * 0.2), to = Math.round(width * 0.8);
  let low = Infinity;
  for (let x = from; x <= to; x++) low = Math.min(low, cover[x]);
  if (low > lines.length * 0.2) return null;
  const allow = low + Math.max(1, Math.floor(lines.length * 0.03));
  let best = null;
  for (let x = from; x <= to; x++) {
    if (cover[x] > allow) continue;
    let end = x;
    while (end + 1 <= width && cover[end + 1] <= allow) end++;
    let start = x;
    while (start - 1 >= 0 && cover[start - 1] <= allow) start--;
    if (!best || end - start > best.b - best.a) best = { a: start, b: end };
    x = end;
  }
  if (!best || best.b - best.a < 7 || best.b >= width - 20 || best.a <= 20) return null;
  const mid = x0 + (best.a + best.b) / 2, lefts = [], rights = [];
  for (const line of lines) {
    if (crosses(line, mid)) continue;
    const [l, r] = splitLine(line, mid);
    if (l) lefts.push(l);
    if (r) rights.push(r);
  }
  const long = (side) => median(side.map((l) => lineText(l).length)) >= 20;
  if (lefts.length < 6 || rights.length < 6 || !long(lefts) || !long(rights)) return null;
  // The right column has to start along one straight edge.
  const starts = new Map();
  for (const l of rights) starts.set(Math.round(l.x / 3), (starts.get(Math.round(l.x / 3)) || 0) + 1);
  const [edge, count] = [...starts].sort((a, b) => b[1] - a[1])[0];
  const near = count + (starts.get(edge - 1) || 0) + (starts.get(edge + 1) || 0);
  return near >= rights.length * 0.5 ? mid : null;
}

function crosses(entry, mid) {
  if (!entry.spans) return entry.x < mid - 4 && right(entry) > mid + 4;
  return pieces(entry, Math.max(entry.size * 0.7, 5)).some((p) => p.x < mid && right(p) > mid);
}

function splitLine(line, mid) {
  if (!line.spans) return right(line) <= mid + 4 ? [line, null] : [null, line];
  const l = line.spans.filter((s) => s.x + s.width / 2 < mid), r = line.spans.filter((s) => s.x + s.width / 2 >= mid);
  return [l.length ? (r.length ? lineOf(l) : line) : null, r.length ? (l.length ? lineOf(r) : line) : null];
}

// Reading order: full-width lines stay where they are, the columns between
// them are read left one first.
export function regions(entries, depth = 0) {
  const mid = depth < 3 ? findGutter(entries.filter((e) => e.spans)) : null;
  if (mid === null) return entries.length ? [entries] : [];
  const out = [];
  let band = [], wide = null;
  const flush = () => {
    if (!band.length) return;
    const l = [], r = [];
    for (const e of band) { const [a, b] = splitLine(e, mid); if (a) l.push(a); if (b) r.push(b); }
    // Each column remembers how many stood side by side.
    const cols = [...regions(l, depth + 1), ...regions(r, depth + 1)];
    for (const c of cols) c.cols = cols.length;
    out.push(...cols);
    band = [];
  };
  for (const e of entries) {
    if (crosses(e, mid)) { flush(); if (!wide) out.push(wide = []); wide.push(e); }
    else { band.push(e); wide = null; }
  }
  flush();
  return out;
}

// A list marker at the start of a line: what kind, and where the words start.
function marker(line, prevItem) {
  const first = line.spans[0], text = lineText(line), second = line.spans[1];
  const tabbed = second && second.x - right(first) > line.size * 0.5;
  let cut = 0, ordered = false, n = 1, kind = '';
  const bullet = text.match(BULLET), number = text.match(NUMBER);
  if (bullet) cut = bullet[0].length;
  else if (first.text.trim() === 'o' && second && (tabbed || second.font !== first.font)) cut = 2;
  else if (/^[\uE000-\uF8FF]{1,3}$/.test(first.text.trim()) && second) cut = first.text.trim().length + 1;
  else if (number) {
    const [, open, value, close] = number, lower = value.toLowerCase();
    if (open && close !== ')') return null;
    if (/^\d/.test(value)) { n = Number(value); kind = 'd'; }
    else {
      const letter = lower.length === 1 ? lower.charCodeAt(0) - 96 : 0;
      const follows = prevItem?._kind === 'l' && letter === prevItem.n + 1;
      const roman = ROMAN[lower] && !follows && (lower.length > 1 || (prevItem?._kind === 'r' && ROMAN[lower] === prevItem.n + 1) || (lower === 'i' && prevItem?._kind !== 'l'));
      if (roman) { n = ROMAN[lower]; kind = 'r'; } else if (letter) { n = letter; kind = 'l'; } else return null;
      // "A. Smith" starts a sentence more often than a list: want a tab,
      // brackets, or the letter before it.
      if (close === '.' && !open && !tabbed && !(prevItem?._kind === kind && n === prevItem.n + 1)) return null;
    }
    ordered = true; cut = number[0].length;
  } else return null;
  // Drop the marker from the spans and find where the words begin.
  const spans = [];
  let left = cut;
  for (const s of line.spans) {
    if (left <= 0) { spans.push(s); continue; }
    const prev = line.spans[line.spans.indexOf(s) - 1];
    if (prev && s.x - right(prev) > s.size * 0.15 && !/\s$/.test(prev.text)) left--;
    if (s.text.length <= left) { left -= s.text.length; continue; }
    const rest = s.text.slice(Math.max(0, left)).replace(/^\s+/, ''), used = s.text.length - rest.length;
    spans.push({ ...s, text: rest, x: s.x + s.width * used / s.text.length, width: s.width * rest.length / s.text.length });
    left = 0;
  }
  if (!spans.length) return null;
  return { ordered, n, spans, x: line.x, textX: spans[0].x, kind };
}

// White or pale text sat on a dark shape in the PDF. The shape doesn't come
// along, so the colour is left out and the words stay readable.
const pale = (c) => (parseInt(c.slice(0, 2), 16) * 0.299 + parseInt(c.slice(2, 4), 16) * 0.587 + parseInt(c.slice(4, 6), 16) * 0.114) > 185;

// Runs for a list of spans, with styles told apart from the everyday font.
function runsOf(spans, stats, { heading = false } = {}) {
  const runs = [];
  spans.forEach((s, n) => {
    const prev = spans[n - 1];
    const run = { text: s.text };
    if (prev && s.x - right(prev) > s.size * 0.15 && runs.length && !/\s$/.test(runs[runs.length - 1].text) && !runs[runs.length - 1].pic) runs[runs.length - 1].text += ' ';
    if (s.b && !stats.b && !heading) run.b = true;
    if (s.i && !stats.i) run.i = true;
    if (s.mono && !stats.mono) run.code = true;
    if (s.sup) run.sup = true;
    if (s.sub) run.sub = true;
    if (s.pic) run.pic = s.pic;
    if (s.color && s.color !== stats.color && !pale(s.color)) run.color = s.color;
    push(runs, run);
  });
  // A space between a styled word and a plain one belongs to the plain side.
  const styled = (r) => r.b || r.i || r.code || r.sup || r.sub;
  runs.forEach((run, n) => {
    const next = runs[n + 1], space = run.text.match(/\s+$/);
    if (next && space && styled(run) && !styled(next)) { run.text = run.text.slice(0, -space[0].length); next.text = ' ' + next.text; }
  });
  if (runs.length) runs[runs.length - 1].text = runs[runs.length - 1].text.replace(/\s+$/, '');
  return runs.filter((r) => r.text);
}

const sameStyle = (a, b) => !a.pic && !b.pic && !a.b === !b.b && !a.i === !b.i && !a.code === !b.code && !a.sup === !b.sup && !a.sub === !b.sub && a.color === b.color;
function push(runs, run) {
  const last = runs[runs.length - 1];
  if (last && sameStyle(last, run)) last.text += run.text; else runs.push(run);
}

// Adds a wrapped line to a paragraph: a hyphen at the break goes when the word
// carries on in lower case, otherwise a space joins the two.
function join(runs, more) {
  if (!more.length) return;
  const last = runs[runs.length - 1], next = more[0].text;
  if (last) {
    if (/\u00AD$/.test(last.text)) last.text = last.text.slice(0, -1);
    else if (/[A-Za-z\u00C0-\u024F]-$/.test(last.text) && /^[a-z\u00DF-\u00FF]/.test(next)) last.text = last.text.slice(0, -1);
    else if (!(CJK.test(last.text.slice(-1)) && CJK.test(next[0])) && !/\s$/.test(last.text)) last.text += ' ';
  }
  for (const run of more) push(runs, { ...run });
}

// Rows of cells that keep the same empty channels between them for three or
// more lines in a row. Returns [{ from, to, block }] over the line list.
function findTables(lines, stats) {
  const found = [];
  const cells = (line) => line.spans ? pieces(line) : null;
  for (let i = 0; i < lines.length; i++) {
    const first = cells(lines[i]);
    if (!first || first.length < 2 || marker(lines[i])) continue;
    const channel = Math.max(6, lines[i].size * 0.6);
    let cols = first.map((p) => ({ a: p.x, b: right(p) }));
    const rows = [{ line: lines[i], parts: first, at: i }];
    const beside = [];
    for (let j = i + 1; j < lines.length; j++) {
      const line = lines[j], parts = cells(line), prev = rows[rows.length - 1].line;
      // A picture next to the table doesn't end it. It is handed back after.
      if (line.img && (line.x > cols[cols.length - 1].b || right(line) < cols[0].a)) { beside.push({ at: j, line }); continue; }
      if (!parts || line.y - prev.y > Math.max(line.size, prev.size) * 4 || line.y <= prev.y || (parts.length > 1 && marker(line))) break;
      const next = cols.map((c) => ({ ...c }));
      let fits = true;
      for (const p of parts) {
        const hit = next.filter((c) => p.x < c.b + 2 && right(p) > c.a - 2);
        if (hit.length > 1) { fits = false; break; }
        if (hit.length) { hit[0].a = Math.min(hit[0].a, p.x); hit[0].b = Math.max(hit[0].b, right(p)); }
        else next.push({ a: p.x, b: right(p) });
      }
      next.sort((a, b) => a.a - b.a);
      if (!fits || next.some((c, n) => n && c.a - next[n - 1].b < channel)) break;
      // A lone piece only belongs if it sits in one column, not across the table.
      if (parts.length === 1 && right(parts[0]) - parts[0].x > (next[next.length - 1].b - next[0].a) * 0.6) break;
      cols = next;
      rows.push({ line, parts, at: j });
    }
    // A wrapped cell sits closer to the line above than a new row does, and
    // leaves some columns empty. Loose single pieces at the end are not rows.
    let gaps, tight;
    for (;;) {
      gaps = rows.slice(1).map((r, n) => r.line.y - rows[n].line.y);
      tight = gaps.length && Math.max(...gaps) > Math.min(...gaps) * 1.25 ? (Math.max(...gaps) + Math.min(...gaps)) / 2 : 0;
      if (rows.length > 1 && rows[rows.length - 1].parts.length === 1 && !(tight && gaps[rows.length - 2] < tight)) rows.pop(); else break;
    }
    const full = rows.filter((r) => r.parts.length > 1).length;
    if (full < 3 || full < rows.length * 0.6 || cols.length < 2) continue;
    const table = [];
    rows.forEach((row, n) => {
      const wrapped = n && tight && gaps[n - 1] < tight && row.parts.length < cols.length;
      if (!wrapped) table.push(cols.map(() => []));
      const target = table[table.length - 1];
      for (const p of row.parts) {
        const c = cols.findIndex((col) => p.x < col.b + 2 && right(p) > col.a - 2);
        if (c >= 0) join(target[c], runsOf(p.spans, stats));
      }
    });
    if (table.length < 3) continue;
    const to = rows[rows.length - 1].at;
    found.push({ from: i, to, block: { t: 'table', rows: table }, beside: beside.filter((b) => b.at < to).map((b) => b.line) });
    i = to;
  }
  return found;
}

function codeLine(line, left) {
  const unit = line.size * 0.6;
  let text = ' '.repeat(Math.max(0, Math.round((line.x - left) / unit)));
  line.spans.forEach((s, n) => {
    const prev = line.spans[n - 1];
    if (prev) text += ' '.repeat(Math.max(/\s$/.test(text) ? 0 : (s.x - right(prev) > s.size * 0.15 ? 1 : 0), Math.round((s.x - right(prev)) / unit)));
    text += s.text;
  });
  return text;
}

// A ruled table as a block: each cell's lines joined into one run list.
function ruledBlock(grid, stats, textWidth) {
  const width = grid.xs.length - 1;
  const rows = grid.rows.map((cells) => {
    const row = [];
    for (const cell of cells) {
      const runs = [];
      for (const line of cell.lines) { const more = runsOf(line.spans, { ...stats, size: line.size }); if (runs.length) join(runs, more); else runs.push(...more); }
      if (cell.span > 1) runs.span = cell.span;
      row.push(runs);
      for (let n = 1; n < cell.span; n++) { const filler = []; filler.merged = true; row.push(filler); }
    }
    while (row.length < width) row.push([]);
    return row;
  });
  const bold = (row) => { const runs = row.flat(); return runs.length > 0 && runs.every((r) => r.b || !r.text.trim()); };
  const head = rows.length > 1 && bold(rows[0]) && !rows.slice(1).every(bold) ? 1 : 0;
  if (head) for (const r of rows[0].flat()) delete r.b;
  const total = grid.xs[width] - grid.xs[0], share = Math.min(1, total / Math.max(total, textWidth || total));
  return { t: 'table', rows, head, widths: Array.from({ length: width }, (_, c) => Math.round((grid.xs[c + 1] - grid.xs[c]) / total * share * 1000) / 1000) };
}

export function blocksFromPdfPages(pages) {
  const stats = bodyStats(pages), drop = repeated(pages), blocks = [];
  const lead = (size) => stats.leading * size / stats.size;
  for (const page of pages) {
    // Margin notes are set beside the text: each becomes a small paragraph
    // placed just before the paragraph it sits next to.
    const notes = [];
    for (const line of page.lines.filter((l) => l.aside && !drop.has(l)).sort((a, b) => a.y - b.y)) {
      const last = notes[notes.length - 1];
      if (last && line.y - last.end < line.size * 1.7 && Math.abs(line.x - last.x) < line.size * 2) { join(last.runs, runsOf(line.spans, { ...stats, size: line.size })); last.end = line.y; last.width = Math.max(last.width, line.width); }
      else notes.push({ x: line.x, y: line.y, end: line.y, width: line.width, size: line.size, runs: runsOf(line.spans, { ...stats, size: line.size }) });
    }
    const placeNotes = (upTo, at) => { while (notes.length && notes[0].y <= upTo) { const n = notes.shift(); const size = Math.max(6, Math.round(n.size * 2) / 2); blocks.splice(at ?? blocks.length, 0, { t: 'p', runs: n.runs.map((r) => ({ ...r, size })), aside: { x: round(n.x), width: round(Math.min(page.width - n.x - 8, Math.max(n.width + 6, 60))) } }); if (at !== undefined) at++; } };
    const entries = [
      ...page.lines.filter((l) => !l.angle && !l.aside && !drop.has(l) && l.spans.length),
      ...(page.images || []).map((img) => ({ img, x: img.x, y: img.y + img.height, width: img.width, size: 0 })),
      ...(page.tables || []).map((grid) => ({ grid, x: grid.box.x, y: grid.box.y + 1, width: grid.box.right - grid.box.x, size: 0 })),
    ].sort((a, b) => a.y - b.y || a.x - b.x);
    // Where a picture sits across the column: centred, or its own distance in from the left.
    let colLeft = page.column?.left ?? stats.left, colRight = page.column?.right || stats.right;
    const pageLeft = colLeft, pageRight = colRight;
    const place = (img) => {
      const off = round(img.x - colLeft), mid = Math.abs(img.x + img.width / 2 - (colLeft + colRight) / 2) < Math.max(6, (colRight - colLeft) * 0.04);
      if (img.formula) return { formula: true, alt: img.alt || 'Formula', left: Math.max(0, off) };
      return mid || off < 0 || img.x + img.width > colRight + 4 ? (img.width < (colRight - colLeft) * 0.97 ? { align: 'center' } : {}) : off > 8 ? { left: off } : {};
    };
    const whole = regions(entries);
    const pageStart = blocks.length;
    for (const region of whole) {
      const regionStart = blocks.length;
      const lines = region.filter((e) => e.spans);
      // A column is measured against itself, a full-width run against the
      // margins the whole document keeps.
      const narrow = whole.length > 1 && lines.length > 3;
      const left = narrow ? Math.min(...lines.map((l) => l.x)) : Math.min(stats.left, ...lines.map((l) => l.x));
      const far = narrow ? Math.max(...lines.map(right)) : Math.max(stats.right, ...lines.map(right));
      const centred = (l) => Math.abs(l.x + l.width / 2 - (left + far) / 2) <= Math.max(3, (far - left) * 0.02) && l.x - left > Math.max(12, (far - left) * 0.08);
      // Where lines here really end, to tell a line that stopped early.
      const edge = lines.length >= 3 ? Math.max(...lines.map(right)) : far;
      // Pictures in a column are placed against that column's edges.
      if (region.cols > 1 && lines.length > 3) { colLeft = left; colRight = far; } else { colLeft = pageLeft; colRight = pageRight; }
      const tables = findTables(region, stats);
      let para = null, prev = null, first = true;
      for (let n = 0; n < region.length; n++) {
        const line = region[n], table = tables.find((t) => t.from === n);
        const picture = ({ img }) => blocks.push({ t: 'img', bytes: img.png, mime: 'image/png', width: Math.round(img.width * 96 / 72), height: Math.round(img.height * 96 / 72), ...(img.alt ? { alt: img.alt } : {}), ...place(img) });
        // Notes beside this line go in before the paragraph it belongs to.
        if (notes.length && notes[0].y <= line.y + 2) { const at = para && blocks[blocks.length - 1] === para ? blocks.length - 1 : undefined; placeNotes(line.y + 2, at); }
        if (table) { blocks.push(table.block); table.beside.forEach(picture); n = table.to; para = prev = null; first = false; continue; }
        if (line.grid) { blocks.push(ruledBlock(line.grid, stats, colRight - colLeft)); para = prev = null; first = false; continue; }
        if (line.img) { picture(line); para = prev = null; first = false; continue; }
        const text = lineText(line);
        if (!text) continue;
        const gap = prev ? line.y - prev.y : Infinity, loose = gap > lead(Math.max(line.size, prev?.size || 0)) * 1.3 || gap <= 0;
        const next = region.slice(n + 1).find((e) => e.spans), last = blocks[blocks.length - 1];
        const big = line.size >= stats.size * 1.15 && line.size - stats.size >= 0.9;
        const bold = line.spans.every((s) => s.b) && !stats.b;
        const mono = line.spans.every((s) => s.mono) && !stats.mono;
        const listed = marker(line, last?.t === 'li' ? last : null);

        // Headings: bigger than the body, or a short bold line standing alone.
        const alone = (!prev || loose || para?.t === 'h') && (!next || !next.spans.every((s) => s.b) || next.y - line.y > lead(line.size) * 1.3);
        const heading = !mono && /\p{L}/u.test(text) && !(listed && !listed.ordered)
          && ((big && text.length <= 150 && !(/[.,;]$/.test(text) && line.size < stats.size * 1.5)) || (bold && line.size >= stats.size * 0.95 && text.length <= 90 && text.split(/\s+/).length <= 12 && !/[.,;]$/.test(text) && alone));
        if (heading) {
          if (para?.t === 'h' && !loose && gap < line.size * 1.6 && Math.abs(para._size - line.size) < 0.3 && para._bold === bold && plain(para.runs).length + text.length < 200) join(para.runs, runsOf(line.spans, stats, { heading: true }));
          else { para = { t: 'h', level: 1, runs: runsOf(line.spans, stats, { heading: true }), size: Math.round(line.size * 22 / stats.size) / 2, _size: line.size, _bold: bold, _big: big }; if (centred(line)) para.align = 'center'; blocks.push(para); }
          prev = line; first = false;
          continue;
        }

        if (listed) {
          para = { t: 'li', ordered: listed.ordered, depth: 0, n: listed.n, runs: runsOf(listed.spans, stats), _x: listed.x, _textX: listed.textX, _kind: listed.kind };
          blocks.push(para); prev = line; first = false;
          continue;
        }

        if (mono) {
          if (para?.t === 'code' && gap > 0 && gap < lead(line.size) * 2.6) para.text += '\n'.repeat(gap > lead(line.size) * 1.7 ? 2 : 1) + codeLine(line, para._left);
          else { para = { t: 'code', text: codeLine(line, line.x), _left: line.x }; blocks.push(para); }
          prev = line; first = false;
          continue;
        }

        const runs = runsOf(line.spans, stats), mid = centred(line);
        const sized = prev && Math.abs(prev.size - line.size) < Math.max(0.6, line.size * 0.08);
        // Did the line above stop early, with room left for our first word?
        const word = text.split(/\s+/)[0].length * line.width / Math.max(1, text.length);
        const short = prev && right(prev) + prev.size * 0.3 + word < edge - 1;
        if (para?.t === 'li' && !loose && sized && (line.x > para._x + line.size * 0.5 || (Math.abs(line.x - para._x) < 2 && !short))) { join(para.runs, runs); prev = line; continue; }
        const inList = last && (last.t === 'li' || last.indent !== undefined) && Math.abs(line.x - (last._textX ?? -99)) < 3;
        let fresh = !para || para.t !== 'p' || loose || !sized;
        if (!fresh && para.align === 'center') fresh = !mid;
        else if (!fresh) fresh = short || mid || line.x > para._x + line.size * 0.8 || (para._lines > 1 && line.x < para._x - line.size * 0.8);
        // A sentence cut off by the end of a page or column carries on.
        if (first && !para && last?.t === 'p' && !last.align && !ENDS.test(plain(last.runs)) && /^[a-z\u00DF-\u00FF]/.test(text) && Math.abs((last._size || 0) - line.size) < 0.6) { para = last; para._x = line.x; para._lines = 2; fresh = false; }
        if (fresh) {
          para = { t: 'p', runs, _x: line.x, _lines: 1, _size: line.size, _full: right(line) > edge - 2 ? 1 : 0 };
          if (mid && right(line) < far - Math.max(12, (far - left) * 0.08)) para.align = 'center';
          if (inList) { para.indent = last.t === 'li' ? last.depth : last.indent; para._textX = last._textX; para._li = true; }
          blocks.push(para);
        } else {
          join(para.runs, runs);
          // Every line but the last reaching the right edge means justified text.
          if (right(line) > edge - 2) para._full = (para._full || 0) + 1;
          // The second line shows where the paragraph's own left edge is.
          if (para._lines++ === 1) para._x = line.x;
        }
        prev = line; first = false;
      }
      if (region.cols > 1 && region.cols <= 3) for (let k = regionStart; k < blocks.length; k++) blocks[k].cols = region.cols;
    }
    placeNotes(Infinity);
    // A page that stops well short of the bottom (a title page, the end of a
    // chapter) ends with a page break, so the next one starts where it did.
    const lowest = Math.max(0, ...entries.map((e) => e.y)), isLast = page === pages[pages.length - 1];
    const tail = blocks[blocks.length - 1], open = tail?.t === 'p' && !tail.aside && !ENDS.test(plain(tail.runs));
    if (!isLast && blocks.length > pageStart && lowest < page.height * 0.62 && !open) blocks.push({ t: 'break' });
  }

  // Heading levels from the sizes that are really there, largest first.
  const sizes = [];
  for (const b of blocks) if (b.t === 'h' && b._big && !sizes.some((s) => Math.abs(s - b._size) <= s * 0.06)) sizes.push(b._size);
  sizes.sort((a, b) => b - a);
  // List depth from how far in each marker sits.
  for (let n = 0; n < blocks.length; n++) {
    if (blocks[n].t !== 'li') continue;
    let end = n;
    while (end + 1 < blocks.length && (blocks[end + 1].t === 'li' || blocks[end + 1]._li)) end++;
    const run = blocks.slice(n, end + 1), xs = [];
    for (const b of run) if (b.t === 'li' && !xs.some((x) => Math.abs(x - b._x) < 5)) xs.push(b._x);
    xs.sort((a, b) => a - b);
    let depth = 0;
    for (const b of run) {
      if (b.t === 'li') depth = b.depth = xs.findIndex((x) => Math.abs(x - b._x) < 5);
      else b.indent = depth;
    }
    n = end;
  }
  for (const b of blocks) {
    if (b.t === 'p' && !b.align && b._lines >= 3 && b._full >= b._lines - 1) b.align = 'justify';
    if (b.t === 'h') { const at = sizes.findIndex((s) => Math.abs(s - b._size) <= s * 0.06); b.level = Math.min(6, b._big && at >= 0 ? at + 1 : Math.max(2, sizes.length + 1)); }
    for (const key of Object.keys(b)) if (key[0] === '_') delete b[key];
  }
  const title = blocks.find((b) => b.t === 'h' && b.level === 1) || blocks.find((b) => b.t === 'h');
  // The page the text was set on: its size, and the margins round the main column.
  const first = pages.find((p) => p.lines.length) || pages[0];
  let page;
  if (first && first.width > 100) {
    const cols = pages.map((p) => p.column).filter((c) => c && c.right > c.left + 100);
    const left = cols.length ? median(cols.map((c) => c.left)) : stats.left, edge = cols.length ? median(cols.map((c) => c.right)) : stats.right;
    const tops = pages.map((p) => Math.min(...p.lines.filter((l) => !l.angle && !drop.has(l)).map((l) => l.y - l.size))).filter(Number.isFinite);
    const ends = pages.map((p) => p.height - Math.max(...p.lines.filter((l) => !l.angle && !drop.has(l)).map((l) => l.y))).filter(Number.isFinite);
    const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
    page = { width: first.width, height: first.height, left: clamp(left, 28, first.width * 0.3), right: clamp(first.width - edge, 28, first.width * 0.45), top: clamp(tops.length ? Math.min(...tops) : 72, 28, 100), bottom: clamp(ends.length ? Math.min(...ends) - 4 : 72, 28, 100) };
  }
  return { title: title ? plain(title.runs).trim() : '', blocks, ...(page ? { page } : {}), font: wordFont(stats.font) || (stats.serif ? 'serif' : 'sans'), bodySize: Math.round(stats.size * 2) / 2, leading: round(stats.leading) };
}
