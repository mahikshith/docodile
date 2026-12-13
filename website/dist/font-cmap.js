// Gives a font file extra letters: each is drawn with the glyph the font
// already has under another code point.
//
// The PDF editor writes with a file's own font and shows it in the edit box
// from the font data pdf.js built. pdf.js files every glyph under a private
// code point and adds the real letter only when nothing else claimed it
// first, so a plain "f" can end up drawing the "ft" ligature, or nothing. The
// edit box needs the letter a person types to draw the same glyph the PDF
// code draws; this writes a character map that says so.
//
// withLetters(data, pairs) -> Uint8Array | null
//   data: an OpenType or TrueType font (sfnt). pairs: [letter code point,
//   code point the font already maps to the wanted glyph]. Returns a new font
//   with a fresh `cmap` table (the old mappings, then the pairs on top), or
//   null when the font can't be read or nothing would change. Nothing else in
//   the font is touched.

const tagOf = (bytes, at) => String.fromCharCode(bytes[at], bytes[at + 1], bytes[at + 2], bytes[at + 3]);

// Code point -> glyph, from every Unicode subtable the font has (formats 0, 4, 6, 12).
export function readCmap(data) {
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length < 12) return null;
  const count = view.getUint16(4);
  if (12 + count * 16 > bytes.length) return null;
  const tables = [];
  for (let i = 0; i < count; i++) {
    const at = 12 + i * 16, offset = view.getUint32(at + 8), length = view.getUint32(at + 12);
    if (offset + length > bytes.length) return null;
    tables.push({ tag: tagOf(bytes, at), offset, length });
  }
  const table = tables.find((t) => t.tag === 'cmap');
  if (!table || table.length < 4) return null;
  const base = table.offset, end = base + table.length, glyphs = new Map();
  const subtables = view.getUint16(base + 2);
  if (base + 4 + subtables * 8 > end) return null;
  // Symbol (3,0) maps are read too: pdf.js never writes one, but a font that only has that still has its letters there.
  const seen = new Set();
  for (let i = 0; i < subtables; i++) {
    const platform = view.getUint16(base + 4 + i * 8), encoding = view.getUint16(base + 6 + i * 8), at = base + view.getUint32(base + 8 + i * 8);
    if (!(platform === 0 || (platform === 3 && [0, 1, 10].includes(encoding))) || seen.has(at) || at + 4 > end) continue;
    seen.add(at);
    const format = view.getUint16(at);
    const put = (code, glyph) => { if (glyph > 0 && glyph < 65536 && !glyphs.has(code)) glyphs.set(code, glyph); };
    if (format === 0 && at + 262 <= end) {
      for (let c = 0; c < 256; c++) put(c, bytes[at + 6 + c]);
    } else if (format === 4 && at + 14 <= end) {
      const segs = view.getUint16(at + 6) / 2, ends = at + 14, starts = ends + segs * 2 + 2, deltas = starts + segs * 2, ranges = deltas + segs * 2;
      if (ranges + segs * 2 > end) continue;
      for (let k = 0; k < segs; k++) {
        const last = view.getUint16(ends + k * 2), first = view.getUint16(starts + k * 2), delta = view.getInt16(deltas + k * 2), range = view.getUint16(ranges + k * 2);
        for (let c = first; c <= last && c < 0xFFFF; c++) {
          if (!range) { put(c, (c + delta) & 0xFFFF); continue; }
          const spot = ranges + k * 2 + range + (c - first) * 2;
          if (spot + 2 > end) break;
          const g = view.getUint16(spot);
          if (g) put(c, (g + delta) & 0xFFFF);
        }
      }
    } else if (format === 6 && at + 10 <= end) {
      const first = view.getUint16(at + 6), n = view.getUint16(at + 8);
      for (let k = 0; k < n && at + 12 + k * 2 <= end; k++) put(first + k, view.getUint16(at + 10 + k * 2));
    } else if (format === 12 && at + 16 <= end) {
      const groups = view.getUint32(at + 12);
      for (let k = 0; k < groups && at + 28 + k * 12 <= end; k++) {
        const first = view.getUint32(at + 16 + k * 12), last = view.getUint32(at + 20 + k * 12), glyph = view.getUint32(at + 24 + k * 12);
        if (last < first || last - first > 0x10FFFF) continue;
        for (let c = first; c <= last; c++) put(c, glyph + c - first);
      }
    }
  }
  return { tables, glyphs };
}

// A `cmap` table for a code point -> glyph map: format 4 for the 16-bit
// letters (when it fits its 16-bit length), format 12 for all of them.
function writeCmap(glyphs) {
  const all = [...glyphs].filter(([c, g]) => c >= 0 && c <= 0x10FFFF && g > 0 && g < 65536).sort((a, b) => a[0] - b[0]);
  // Runs of code points whose glyphs count up with them.
  const runs = [];
  for (const [c, g] of all) {
    const last = runs[runs.length - 1];
    if (last && c === last.end + 1 && g - c === last.glyph - last.start) last.end = c; else runs.push({ start: c, end: c, glyph: g });
  }
  const small = runs.filter((r) => r.start < 0xFFFF).map((r) => ({ ...r, end: Math.min(r.end, 0xFFFE) }));
  const segs = small.length + 1, len4 = 16 + segs * 8, fits = len4 <= 0xFFFF;
  const len12 = 16 + runs.length * 12, head = 4 + (fits ? 3 : 2) * 8;
  const out = new Uint8Array(head + (fits ? len4 : 0) + len12), view = new DataView(out.buffer);
  const at12 = head + (fits ? len4 : 0);
  view.setUint16(2, fits ? 3 : 2);
  // Records in order of platform, then encoding: (0,4), (3,1), (3,10).
  let rec = 4;
  const record = (platform, encoding, offset) => { view.setUint16(rec, platform); view.setUint16(rec + 2, encoding); view.setUint32(rec + 4, offset); rec += 8; };
  record(0, 4, at12);
  if (fits) record(3, 1, head);
  record(3, 10, at12);
  if (fits) {
    let p = head;
    const pow = 2 ** Math.floor(Math.log2(segs));
    view.setUint16(p, 4); view.setUint16(p + 2, len4); view.setUint16(p + 6, segs * 2); view.setUint16(p + 8, pow * 2); view.setUint16(p + 10, Math.log2(pow)); view.setUint16(p + 12, segs * 2 - pow * 2);
    p += 14;
    for (const r of small) { view.setUint16(p, r.end); p += 2; }
    view.setUint16(p, 0xFFFF); p += 4;
    for (const r of small) { view.setUint16(p, r.start); p += 2; }
    view.setUint16(p, 0xFFFF); p += 2;
    for (const r of small) { view.setUint16(p, (r.glyph - r.start) & 0xFFFF); p += 2; }
    view.setUint16(p, 1); p += 2;
    // idRangeOffset: all zero.
  }
  view.setUint16(at12, 12); view.setUint32(at12 + 4, len12); view.setUint32(at12 + 12, runs.length);
  runs.forEach((r, k) => { view.setUint32(at12 + 16 + k * 12, r.start); view.setUint32(at12 + 20 + k * 12, r.end); view.setUint32(at12 + 24 + k * 12, r.glyph); });
  return out;
}

const sumOf = (bytes) => { let sum = 0; const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength); for (let i = 0; i + 4 <= bytes.length; i += 4) sum = (sum + view.getUint32(i)) >>> 0; return sum; };

export function withLetters(data, pairs) {
  let read;
  try { read = readCmap(data); } catch { return null; }
  if (!read) return null;
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
  const glyphs = new Map(read.glyphs);
  let changed = 0;
  for (const [letter, has] of pairs) {
    const glyph = read.glyphs.get(has);
    if (!Number.isInteger(letter) || letter < 0x20 || letter > 0x10FFFF || !glyph || glyphs.get(letter) === glyph) continue;
    glyphs.set(letter, glyph);
    changed++;
  }
  if (!changed) return null;
  const cmap = writeCmap(glyphs);
  // The same tables in the same order, each on a 4-byte boundary, the new character map in place of the old.
  const parts = read.tables.map((t) => ({ tag: t.tag, body: t.tag === 'cmap' ? cmap : bytes.subarray(t.offset, t.offset + t.length) }));
  const headerSize = 12 + parts.length * 16;
  const total = headerSize + parts.reduce((n, p) => n + ((p.body.length + 3) & ~3), 0);
  const out = new Uint8Array(total), view = new DataView(out.buffer);
  out.set(bytes.subarray(0, 12));
  let at = headerSize, headAt = -1;
  parts.forEach((p, i) => {
    const padded = new Uint8Array((p.body.length + 3) & ~3);
    padded.set(p.body);
    if (p.tag === 'head' && padded.length >= 12) { headAt = at; new DataView(padded.buffer).setUint32(8, 0); }
    out.set(padded, at);
    const rec = 12 + i * 16;
    for (let k = 0; k < 4; k++) out[rec + k] = p.tag.charCodeAt(k);
    view.setUint32(rec + 4, sumOf(padded)); view.setUint32(rec + 8, at); view.setUint32(rec + 12, p.body.length);
    at += padded.length;
  });
  if (headAt >= 0) view.setUint32(headAt + 8, (0xB1B0AFBA - sumOf(out)) >>> 0);
  return out;
}
