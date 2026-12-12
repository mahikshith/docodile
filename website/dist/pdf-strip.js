// Takes the words under given boxes out of a page's own drawing, so text that
// was covered or replaced in the PDF editor is gone from the file, not just
// painted over. Written from the PDF specification (ISO 32000, sections 7.8,
// 8.2, 9.2 to 9.4, 9.7 and 9.10): the page's content is read token by token,
// every glyph a text operator shows is placed on the page with the text
// matrix, the current transformation matrix and the font's widths, and a
// glyph whose middle lies in a box is dropped. The show operator is written
// again as a TJ array in which each dropped run is a number that moves the pen
// by exactly the dropped width, so every glyph that stays is where it was.
//
// Only operators that lose a glyph are rewritten; every other byte of the
// page's drawing is copied as it was. Pictures, paths and the text inside form
// XObjects are not touched (forms that draw text under a box are counted).
// Anything the reader can't make sense of leaves the page as it was.
import { PDFName, PDFArray, PDFDict, PDFNumber, PDFRef, PDFRawStream, PDFStream, PDFString, PDFHexString, decodePDFRawStream, StandardFontEmbedder } from './vendor/pdf-lib.esm.min.js';

// ---------- Reading content syntax (7.2, 7.3, 7.8.2) ----------
const WHITE = new Uint8Array(256), DELIM = new Uint8Array(256);
for (const c of [0, 9, 10, 12, 13, 32]) WHITE[c] = 1;
for (const c of '()<>[]{}/%') DELIM[c.charCodeAt(0)] = 1;
const regular = (c) => !WHITE[c] && !DELIM[c];

class Broken extends Error {}
const NAME = Symbol('name'), OP = Symbol('op');
const name = (v) => ({ [NAME]: v });
const isName = (v) => v && typeof v === 'object' && NAME in v;

// Reads the bytes into operations: { op, args, start, end }, where start is
// where the first operand begins and end where the operator ends. Inline
// images come back as one 'BI' operation spanning BI … EI. Linear in the size.
export function readContent(bytes) {
  const n = bytes.length, ops = [];
  let i = 0, args = [], start = -1;
  const stack = [];   // open arrays and dictionaries
  const push = (value, at) => {
    if (stack.length) stack[stack.length - 1].items.push(value);
    else { if (start < 0) start = at; args.push(value); }
  };
  const word = () => { const s = i; while (i < n && regular(bytes[i])) i++; return s; };
  while (i < n) {
    const c = bytes[i];
    if (WHITE[c]) { i++; continue; }
    if (c === 37) { while (i < n && bytes[i] !== 10 && bytes[i] !== 13) i++; continue; }   // % comment
    const at = i;
    if (c === 40) { push(literal(), at); continue; }
    if (c === 60) {
      if (bytes[i + 1] === 60) { i += 2; stack.push({ dict: true, items: [], at }); continue; }
      push(hexString(), at); continue;
    }
    if (c === 62) {
      if (bytes[i + 1] !== 62) throw new Broken('stray >');
      i += 2;
      const open = stack.pop();
      if (!open || !open.dict) throw new Broken('unbalanced >>');
      const dict = new Map();
      for (let k = 0; k + 1 < open.items.length; k += 2) if (isName(open.items[k])) dict.set(open.items[k][NAME], open.items[k + 1]);
      push(dict, open.at);
      continue;
    }
    if (c === 91) { i++; stack.push({ dict: false, items: [], at }); continue; }
    if (c === 93) {
      i++;
      const open = stack.pop();
      if (!open || open.dict) throw new Broken('unbalanced ]');
      push(open.items, open.at);
      continue;
    }
    if (c === 123 || c === 125) { i++; continue; }   // PostScript braces never belong in page content
    if (c === 47) {
      i++;
      const s = word();
      push(name(decodeName(bytes, s, i)), at);
      continue;
    }
    const s = word();
    if (i === s) { i++; continue; }
    const first = bytes[s];
    if ((first >= 48 && first <= 57) || first === 43 || first === 45 || first === 46) {
      let text = '';
      for (let k = s; k < i; k++) text += String.fromCharCode(bytes[k]);
      const v = Number.parseFloat(text);
      push(Number.isFinite(v) ? v : 0, at);
      continue;
    }
    let text = '';
    for (let k = s; k < i && k - s < 32; k++) text += String.fromCharCode(bytes[k]);
    if (text === 'true' || text === 'false') { push(text === 'true', at); continue; }
    if (text === 'null') { push(null, at); continue; }
    if (stack.length) { stack[stack.length - 1].items.push({ [OP]: text }); continue; }   // stray keyword in an array: keep going
    if (text === 'ID') {
      // Inline image data: one white-space byte, then raw bytes up to EI
      // standing alone (white space before it, white space or the end after).
      let k = i + 1, end = -1;
      // Unfiltered data has a length that follows from its size; then EI must come right after it.
      const size = inlineLength(args);
      if (size > 0 && k + size <= n) {
        let after = k + size;
        while (after < n && WHITE[bytes[after]]) after++;
        if (bytes[after] === 69 && bytes[after + 1] === 73 && (after + 2 >= n || WHITE[bytes[after + 2]] || DELIM[bytes[after + 2]])) { end = after + 2; k = n; }
      }
      while (k + 1 < n) {
        if (bytes[k] === 69 && bytes[k + 1] === 73 && WHITE[bytes[k - 1]] && (k + 2 >= n || WHITE[bytes[k + 2]] || DELIM[bytes[k + 2]]) && looksLikeContent(bytes, k + 2)) { end = k + 2; break; }
        k++;
      }
      if (end < 0) throw new Broken('inline image without EI');
      const begin = ops.length && ops[ops.length - 1].op === 'BI' ? ops.pop() : null;
      ops.push({ op: 'BI', args: [], start: begin ? begin.start : (start < 0 ? s : start), end });
      i = end; args = []; start = -1;
      continue;
    }
    ops.push({ op: text, args, start: start < 0 ? s : start, end: i });
    args = []; start = -1;
  }
  if (stack.length) throw new Broken('unclosed array or dictionary');
  return ops;

  function literal() {
    const out = [];
    let depth = 1;
    i++;
    while (i < n) {
      const c = bytes[i++];
      if (c === 92) {
        if (i >= n) break;
        const e = bytes[i++];
        if (e === 110) out.push(10); else if (e === 114) out.push(13); else if (e === 116) out.push(9);
        else if (e === 98) out.push(8); else if (e === 102) out.push(12);
        else if (e >= 48 && e <= 55) {
          let v = e - 48;
          for (let k = 0; k < 2 && i < n && bytes[i] >= 48 && bytes[i] <= 55; k++) v = v * 8 + bytes[i++] - 48;
          out.push(v & 255);
        } else if (e === 13) { if (bytes[i] === 10) i++; }
        else if (e === 10) { /* line continues */ }
        else out.push(e);
        continue;
      }
      if (c === 40) depth++;
      else if (c === 41 && --depth === 0) return Uint8Array.from(out);
      if (c === 13) { if (bytes[i] === 10) i++; out.push(10); continue; }
      out.push(c);
    }
    throw new Broken('unclosed string');
  }
  function hexString() {
    const out = [];
    let half = -1;
    i++;
    while (i < n) {
      const c = bytes[i++];
      if (c === 62) { if (half >= 0) out.push(half << 4); return Uint8Array.from(out); }
      const v = c >= 48 && c <= 57 ? c - 48 : c >= 65 && c <= 70 ? c - 55 : c >= 97 && c <= 102 ? c - 87 : -1;
      if (v < 0) { if (WHITE[c]) continue; throw new Broken('bad hex string'); }
      if (half < 0) half = v; else { out.push((half << 4) | v); half = -1; }
    }
    throw new Broken('unclosed hex string');
  }
}
// The byte length of an inline image's data when nothing squeezes it: rows of
// width × components × bits, rounded up to whole bytes. 0 when it can't be known.
function inlineLength(args) {
  const dict = new Map();
  for (let k = 0; k + 1 < args.length; k += 2) if (isName(args[k])) dict.set(args[k][NAME], args[k + 1]);
  const get = (...keys) => { for (const key of keys) if (dict.has(key)) return dict.get(key); return undefined; };
  if (get('F', 'Filter') !== undefined) return 0;
  const w = get('W', 'Width'), h = get('H', 'Height');
  if (typeof w !== 'number' || typeof h !== 'number' || w <= 0 || h <= 0) return 0;
  const mask = get('IM', 'ImageMask') === true;
  const bpc = mask ? 1 : get('BPC', 'BitsPerComponent');
  const cs = get('CS', 'ColorSpace'), csName = isName(cs) ? cs[NAME] : Array.isArray(cs) && isName(cs[0]) ? cs[0][NAME] : null;
  const comps = mask ? 1 : { G: 1, DeviceGray: 1, CalGray: 1, I: 1, Indexed: 1, RGB: 3, DeviceRGB: 3, CalRGB: 3, Lab: 3, CMYK: 4, DeviceCMYK: 4 }[csName];
  if (typeof bpc !== 'number' || !comps) return 0;
  return Math.ceil(w * comps * bpc / 8) * h;
}
function decodeName(bytes, s, e) {
  let text = '';
  for (let k = s; k < e; k++) {
    if (bytes[k] === 35 && k + 2 < e) {
      const v = parseInt(String.fromCharCode(bytes[k + 1], bytes[k + 2]), 16);
      if (Number.isFinite(v)) { text += String.fromCharCode(v); k += 2; continue; }
    }
    text += String.fromCharCode(bytes[k]);
  }
  return text;
}
// After a possible EI: the next few bytes should read as content (printable
// text and white space), not more image data that happened to hold "EI".
function looksLikeContent(bytes, from) {
  for (let k = from; k < Math.min(bytes.length, from + 24); k++) {
    const c = bytes[k];
    if (c > 126 || (c < 32 && !WHITE[c])) return false;
  }
  return true;
}

// ---------- Writing content syntax ----------
const HEX = Array.from({ length: 256 }, (_, k) => k.toString(16).padStart(2, '0'));
export function fmt(v) {
  if (!Number.isFinite(v)) return '0';
  const r = Math.round(v * 10000) / 10000;
  if (Object.is(r, -0) || r === 0) return '0';
  let s = Math.abs(r) < 1e-6 ? '0' : r.toFixed(4).replace(/\.?0+$/, '');
  if (s === '-0') s = '0';
  return s;
}
function write(v) {
  if (typeof v === 'number') return fmt(v);
  if (typeof v === 'boolean') return String(v);
  if (v === null || v === undefined) return 'null';
  if (v instanceof Uint8Array) { let s = '<'; for (const b of v) s += HEX[b]; return s + '>'; }
  if (Array.isArray(v)) return '[' + v.map(write).join(' ') + ']';
  if (v instanceof Map) return '<<' + [...v].map(([k, x]) => write(name(k)) + ' ' + write(x)).join(' ') + '>>';
  if (isName(v)) {
    let s = '/';
    for (const ch of v[NAME]) { const c = ch.charCodeAt(0); s += c > 32 && c < 127 && regular(c) && c !== 35 ? ch : '#' + HEX[c & 255]; }
    return s;
  }
  if (v && OP in v) return v[OP];
  return 'null';
}

// ---------- Fonts (9.2 to 9.10) ----------
const STANDARD_UPPER = { 161: 'exclamdown', 162: 'cent', 163: 'sterling', 164: 'fraction', 165: 'yen', 166: 'florin', 167: 'section', 168: 'currency', 169: 'quotesingle', 170: 'quotedblleft', 171: 'guillemotleft', 172: 'guilsinglleft', 173: 'guilsinglright', 174: 'fi', 175: 'fl', 177: 'endash', 178: 'dagger', 179: 'daggerdbl', 180: 'periodcentered', 182: 'paragraph', 183: 'bullet', 184: 'quotesinglbase', 185: 'quotedblbase', 186: 'quotedblright', 187: 'guillemotright', 188: 'ellipsis', 189: 'perthousand', 191: 'questiondown', 193: 'grave', 194: 'acute', 195: 'circumflex', 196: 'tilde', 197: 'macron', 198: 'breve', 199: 'dotaccent', 200: 'dieresis', 202: 'ring', 203: 'cedilla', 205: 'hungarumlaut', 206: 'ogonek', 207: 'caron', 208: 'emdash', 225: 'AE', 227: 'ordfeminine', 232: 'Lslash', 233: 'Oslash', 234: 'OE', 235: 'ordmasculine', 241: 'ae', 245: 'dotlessi', 248: 'lslash', 249: 'oslash', 250: 'oe', 251: 'germandbls' };
const MAC_UPPER = 'Adieresis Aring Ccedilla Eacute Ntilde Odieresis Udieresis aacute agrave acircumflex adieresis atilde aring ccedilla eacute egrave ecircumflex edieresis iacute igrave icircumflex idieresis ntilde oacute ograve ocircumflex odieresis otilde uacute ugrave ucircumflex udieresis dagger degree cent sterling section bullet paragraph germandbls registered copyright trademark acute dieresis notequal AE Oslash infinity plusminus lessequal greaterequal yen mu partialdiff summation product pi integral ordfeminine ordmasculine Omega ae oslash questiondown exclamdown logicalnot radical florin approxequal Delta guillemotleft guillemotright ellipsis space Agrave Atilde Otilde OE oe endash emdash quotedblleft quotedblright quoteleft quoteright divide lozenge ydieresis Ydieresis fraction currency guilsinglleft guilsinglright fi fl daggerdbl periodcentered quotesinglbase quotedblbase perthousand Acircumflex Ecircumflex Aacute Edieresis Egrave Iacute Icircumflex Idieresis Igrave Oacute Ocircumflex apple Ograve Uacute Ucircumflex Ugrave dotlessi circumflex tilde macron breve dotaccent ring cedilla hungarumlaut ogonek caron'.split(' ');
let tables = null;
function encodings() {
  if (tables) return tables;
  const fromEmbedder = (font) => { const out = []; for (const [, [code, glyph]] of Object.entries(StandardFontEmbedder.for(font).encoding.unicodeMappings)) out[code] ??= glyph; return out; };
  const win = fromEmbedder('Helvetica');
  const standard = [], mac = [];
  for (let c = 32; c < 127; c++) { standard[c] = win[c]; mac[c] = win[c]; }
  standard[39] = 'quoteright'; standard[96] = 'quoteleft';
  for (const [c, g] of Object.entries(STANDARD_UPPER)) standard[c] = g;
  MAC_UPPER.forEach((g, k) => { mac[128 + k] = g; });
  tables = { WinAnsiEncoding: win, StandardEncoding: standard, MacRomanEncoding: mac, Symbol: fromEmbedder('Symbol'), ZapfDingbats: fromEmbedder('ZapfDingbats') };
  return tables;
}
// The standard 14 fonts (and the names old files use for them) by family and style.
function standardName(base) {
  const plain = String(base || '').replace(/^[A-Z]{6}\+/, '').replace(/[\s_]/g, '');
  const bold = /bold|black|heavy/i.test(plain), italic = /italic|oblique/i.test(plain);
  if (/^symbol/i.test(plain)) return 'Symbol';
  if (/^zapf|dingbats/i.test(plain)) return 'ZapfDingbats';
  if (/^(helvetica|arial)/i.test(plain)) return 'Helvetica' + (bold || italic ? '-' + (bold ? 'Bold' : '') + (italic ? 'Oblique' : '') : '');
  if (/^times/i.test(plain)) return 'Times-' + (bold && italic ? 'BoldItalic' : bold ? 'Bold' : italic ? 'Italic' : 'Roman');
  if (/^courier/i.test(plain)) return 'Courier' + (bold || italic ? '-' + (bold ? 'Bold' : '') + (italic ? 'Oblique' : '') : '');
  return null;
}

function lookup(context, obj) { return obj instanceof PDFRef ? context.lookup(obj) : obj; }
const num = (context, obj, fallback = 0) => { const v = lookup(context, obj); return v instanceof PDFNumber ? v.asNumber() : fallback; };
const nameOf = (context, obj) => { const v = lookup(context, obj); return v instanceof PDFName ? v.decodeText() : null; };
function streamBytes(stream) {
  if (stream instanceof PDFRawStream) return decodePDFRawStream(stream).decode();
  if (stream instanceof PDFStream && typeof stream.getUnencodedContents === 'function') return stream.getUnencodedContents();
  throw new Broken('not a stream');
}

// What the walker needs to know about a font: how its bytes split into codes,
// each code's width in text space units (1/1000 of the size, or the Type 3
// font matrix), whether code 32 counts as a word space, and whether all that
// is known for sure (if not, text in that font is left alone).
function fontInfo(context, dict) {
  const sub = nameOf(context, dict.get(PDFName.of('Subtype')));
  if (sub === 'Type0') return compositeInfo(context, dict);
  const widths = lookup(context, dict.get(PDFName.of('Widths')));
  const first = num(context, dict.get(PDFName.of('FirstChar')), 0);
  const descriptor = lookup(context, dict.get(PDFName.of('FontDescriptor')));
  const missing = descriptor instanceof PDFDict ? num(context, descriptor.get(PDFName.of('MissingWidth')), 0) : 0;
  let scale = 0.001;
  if (sub === 'Type3') {
    const m = lookup(context, dict.get(PDFName.of('FontMatrix')));
    scale = m instanceof PDFArray ? num(context, m.get(0), 0.001) : 0.001;
  }
  let width, sure = true;
  if (widths instanceof PDFArray) {
    const list = widths.asArray().map((w) => num(context, w, missing));
    width = (code) => (code >= first && code < first + list.length ? list[code - first] : missing) * scale;
  } else {
    // A standard font with no widths written: the metrics pdf-lib carries for the 14 fonts.
    const std = standardName(nameOf(context, dict.get(PDFName.of('BaseFont'))));
    if (!std) { width = () => (missing || 500) * scale; sure = !!missing; }
    else {
      const font = StandardFontEmbedder.for(std).font, glyphs = glyphNames(context, dict, std);
      width = (code) => { const g = glyphs[code]; const w = g ? font.getWidthOfGlyph(g) : undefined; return (w ?? missing) * scale; };
    }
  }
  return { bytes: () => 1, width, vertical: false, sure };
}
function glyphNames(context, dict, std) {
  const t = encodings(), enc = lookup(context, dict.get(PDFName.of('Encoding')));
  const builtin = std === 'Symbol' ? t.Symbol : std === 'ZapfDingbats' ? t.ZapfDingbats : t.StandardEncoding;
  if (enc instanceof PDFName) return t[enc.decodeText()] || builtin;
  if (!(enc instanceof PDFDict)) return builtin;
  const base = nameOf(context, enc.get(PDFName.of('BaseEncoding')));
  const out = [...(base && t[base]) || builtin];
  const diff = lookup(context, enc.get(PDFName.of('Differences')));
  if (diff instanceof PDFArray) {
    let code = 0;
    for (const item of diff.asArray()) { const v = lookup(context, item); if (v instanceof PDFNumber) code = v.asNumber(); else if (v instanceof PDFName) out[code++] = v.decodeText(); }
  }
  return out;
}
function compositeInfo(context, dict) {
  const enc = lookup(context, dict.get(PDFName.of('Encoding')));
  const kids = lookup(context, dict.get(PDFName.of('DescendantFonts')));
  const cid = kids instanceof PDFArray ? lookup(context, kids.get(0)) : null;
  if (!(cid instanceof PDFDict)) return { bytes: () => 2, width: () => 0, vertical: false, sure: false };
  let bytes = () => 2, toCid = (code) => code, vertical = false, sure = true;
  if (enc instanceof PDFName) {
    const e = enc.decodeText();
    vertical = /-V$/.test(e);
    if (/^Identity-[HV]$/.test(e)) { /* 2 bytes, CID = code */ }
    else {
      // A predefined CMap: how long each code is follows from its family; which CID it names is unknown, so widths are only sure when all are the same.
      if (/UTF16/.test(e)) bytes = (b, k) => (b[k] >= 0xD8 && b[k] <= 0xDB ? 4 : 2);
      else if (/UTF8/.test(e)) bytes = (b, k) => (b[k] < 0x80 ? 1 : b[k] >= 0xF0 ? 4 : b[k] >= 0xE0 ? 3 : 2);
      else if (/RKSJ/.test(e)) bytes = (b, k) => (b[k] < 0x80 || (b[k] >= 0xA1 && b[k] <= 0xDF) ? 1 : 2);
      else if (!/UCS2/.test(e)) bytes = (b, k) => (b[k] < 0x80 ? 1 : 2);
      toCid = null;
    }
  } else if (enc instanceof PDFStream) {
    try {
      const map = readCMap(streamBytes(enc));
      vertical = map.vertical || /-V$/.test(nameOf(context, enc.dict.get(PDFName.of('CMapName'))) || '');
      bytes = map.bytes; toCid = map.cid;
      if (map.uses) sure = false;
    } catch { sure = false; }
  } else sure = false;
  const dw = num(context, cid.get(PDFName.of('DW')), 1000);
  const w = lookup(context, cid.get(PDFName.of('W')));
  const widths = new Map();
  if (w instanceof PDFArray) {
    const list = w.asArray().map((x) => lookup(context, x));
    for (let k = 0; k < list.length;) {
      const a = list[k];
      if (!(a instanceof PDFNumber)) { k++; continue; }
      const next = list[k + 1];
      if (next instanceof PDFArray) { const start = a.asNumber(); next.asArray().forEach((x, j) => widths.set(start + j, num(context, x, dw))); k += 2; }
      else {
        const from = a.asNumber(), to = num(context, next, from), value = num(context, list[k + 2], dw);
        for (let c = from; c <= to && c - from < 65536; c++) widths.set(c, value);
        k += 3;
      }
    }
  }
  if (!toCid && widths.size) { for (const v of widths.values()) if (v !== dw) { sure = false; break; } }
  const cidOf = toCid || (() => 0);
  let width = (code) => (widths.get(cidOf(code)) ?? dw) * 0.001;
  if (vertical) {
    const dw2 = lookup(context, cid.get(PDFName.of('DW2')));
    const vy = dw2 instanceof PDFArray ? num(context, dw2.get(1), -1000) : -1000;
    const w2 = lookup(context, cid.get(PDFName.of('W2')));
    const heights = new Map();
    if (w2 instanceof PDFArray) {
      const list = w2.asArray().map((x) => lookup(context, x));
      for (let k = 0; k < list.length;) {
        const a = list[k];
        if (!(a instanceof PDFNumber)) { k++; continue; }
        const next = list[k + 1];
        if (next instanceof PDFArray) { const start = a.asNumber(), vals = next.asArray(); for (let j = 0; j * 3 < vals.length; j++) heights.set(start + j, num(context, vals[j * 3], vy)); k += 2; }
        else { const from = a.asNumber(), to = num(context, next, from), value = num(context, list[k + 2], vy); for (let c = from; c <= to && c - from < 65536; c++) heights.set(c, value); k += 5; }
      }
      if (!toCid && heights.size) sure = false;
    }
    width = (code) => (heights.get(cidOf(code)) ?? vy) * 0.001;
  }
  return { bytes, width, vertical, sure };
}
// An embedded CMap: its code space ranges say how long each code is (9.7.6.2),
// its cidrange and cidchar entries which CID a code names.
function readCMap(bytes) {
  const ops = readContent(bytes), spaces = [], ranges = [], chars = new Map();
  let vertical = false, uses = false;
  const code = (b) => b.reduce((v, x) => v * 256 + x, 0);
  for (let k = 0; k < ops.length; k++) {
    const { op, args } = ops[k];
    if (op === 'endcodespacerange') for (let j = 0; j + 1 < args.length; j += 2) { const lo = args[j], hi = args[j + 1]; if (lo instanceof Uint8Array && hi instanceof Uint8Array && lo.length === hi.length) spaces.push({ lo, hi }); }
    else if (op === 'endcidrange') for (let j = 0; j + 2 < args.length; j += 3) { if (args[j] instanceof Uint8Array && args[j + 1] instanceof Uint8Array) ranges.push([code(args[j]), code(args[j + 1]), Number(args[j + 2]) || 0]); }
    else if (op === 'endcidchar') for (let j = 0; j + 1 < args.length; j += 2) { if (args[j] instanceof Uint8Array) chars.set(code(args[j]), Number(args[j + 1]) || 0); }
    else if (op === 'usecmap') uses = true;
    else if (op === 'def' && isName(args[0]) && args[0][NAME] === 'WMode') vertical = args[1] === 1;
  }
  if (!spaces.length) spaces.push({ lo: Uint8Array.of(0, 0), hi: Uint8Array.of(255, 255) });
  const bytesOf = (b, k) => {
    // The shortest code space range the next bytes fall in; with none, the shortest range's length.
    for (let len = 1; len <= 4; len++) {
      for (const s of spaces) {
        if (s.lo.length !== len || k + len > b.length) continue;
        let inside = true;
        for (let j = 0; j < len; j++) if (b[k + j] < s.lo[j] || b[k + j] > s.hi[j]) { inside = false; break; }
        if (inside) return len;
      }
    }
    return Math.min(...spaces.map((s) => s.lo.length));
  };
  const cid = (c) => { if (chars.has(c)) return chars.get(c); for (const [lo, hi, start] of ranges) if (c >= lo && c <= hi) return start + c - lo; return 0; };
  return { bytes: bytesOf, cid, vertical, uses };
}

// ---------- Matrices ----------
const mul = (a, b) => [a[0] * b[0] + a[1] * b[2], a[0] * b[1] + a[1] * b[3], a[2] * b[0] + a[3] * b[2], a[2] * b[1] + a[3] * b[3], a[4] * b[0] + a[5] * b[2] + b[4], a[4] * b[1] + a[5] * b[3] + b[5]];
const apply = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
const I = [1, 0, 0, 1, 0, 0];

// ---------- Walking a content stream ----------
// drop(x, y): true when the glyph whose middle is at (x, y) in the stream's own
// space must go. A form the stream draws is walked the same way, with the test carried
// into its own space; when glyphs go from it, the page draws a changed copy
// under a new name, so a form shared with other pages stays whole there.
// Returns { bytes, removed, kept, unsure, untouchedForms } with bytes null when
// nothing had to change. untouchedForms counts forms with text that were too
// deeply nested, or too broken, to walk.
const DEEPEST = 8;
let formSerial = 1;
export function stripContent(context, bytes, resources, { drop, depth = 0 }) {
  const ops = readContent(bytes);
  const fonts = lookup(context, resources?.get?.(PDFName.of('Font')));
  const xobjects = lookup(context, resources?.get?.(PDFName.of('XObject')));
  const infos = new Map(), formText = new Map();
  const edits = [];
  let removed = 0, kept = 0, unsure = 0, untouchedForms = 0;
  let gs = { ctm: I, font: null, fs: 0, Tc: 0, Tw: 0, Th: 1, TL: 0, Ts: 0, Tr: 0 };
  const saved = [];
  let tm = I, tlm = I;
  const marks = [];   // open marked-content sequences; ones with replacement text are rewritten if a glyph inside them goes
  const infoOf = (key) => {
    if (!(fonts instanceof PDFDict)) return null;
    if (infos.has(key)) return infos.get(key);
    let info = null;
    try { const dict = lookup(context, fonts.get(PDFName.of(key))); if (dict instanceof PDFDict) info = fontInfo(context, dict); } catch { info = null; }
    infos.set(key, info);
    return info;
  };
  const move = (tx, ty) => { tlm = mul([1, 0, 0, 1, tx, ty], tlm); tm = tlm; };
  for (const operation of ops) {
    const { op, args } = operation;
    switch (op) {
      case 'q': saved.push({ ...gs }); break;
      case 'Q': if (saved.length) gs = saved.pop(); break;
      case 'cm': if (args.length >= 6 && args.slice(-6).every((v) => typeof v === 'number')) gs.ctm = mul(args.slice(-6), gs.ctm); break;
      case 'BT': tm = tlm = I; break;
      case 'ET': break;
      case 'Tm': if (args.length >= 6 && args.slice(-6).every((v) => typeof v === 'number')) tm = tlm = args.slice(-6); break;
      case 'Td': if (typeof args[1] === 'number') move(args[0], args[1]); break;
      case 'TD': if (typeof args[1] === 'number') { gs.TL = -args[1]; move(args[0], args[1]); } break;
      case 'T*': move(0, -gs.TL); break;
      case 'Tf': if (isName(args[0])) { gs.font = args[0][NAME]; gs.fs = typeof args[1] === 'number' ? args[1] : 0; } break;
      case 'TL': if (typeof args[0] === 'number') gs.TL = args[0]; break;
      case 'Tc': if (typeof args[0] === 'number') gs.Tc = args[0]; break;
      case 'Tw': if (typeof args[0] === 'number') gs.Tw = args[0]; break;
      case 'Tz': if (typeof args[0] === 'number') gs.Th = args[0] / 100; break;
      case 'Ts': if (typeof args[0] === 'number') gs.Ts = args[0]; break;
      case 'Tr': if (typeof args[0] === 'number') gs.Tr = args[0]; break;
      case 'BDC': case 'BMC': {
        const props = args[1];
        const replacing = op === 'BDC' && props instanceof Map && (props.has('ActualText') || props.has('Alt') || props.has('E'));
        marks.push(replacing ? { operation, dirty: false } : null);
        break;
      }
      case 'EMC': {
        const m = marks.pop();
        if (m?.dirty) {
          const props = new Map(m.operation.args[1]);
          props.delete('ActualText'); props.delete('Alt'); props.delete('E');
          edits.push({ start: m.operation.start, end: m.operation.end, text: write(m.operation.args[0]) + ' ' + write(props) + ' BDC' });
        }
        break;
      }
      case 'Do': {
        if (!isName(args[0]) || !(xobjects instanceof PDFDict)) break;
        const ref = xobjects.get(PDFName.of(args[0][NAME])), form = lookup(context, ref);
        if (!(form instanceof PDFStream) || nameOf(context, form.dict.get(PDFName.of('Subtype'))) !== 'Form') break;
        // The form's own box is not asked: words it clips away are not seen, but they are still in the file.
        const matrix = lookup(context, form.dict.get(PDFName.of('Matrix')));
        const m = matrix instanceof PDFArray ? mul([0, 1, 2, 3, 4, 5].map((k) => num(context, matrix.get(k), k === 0 || k === 3 ? 1 : 0)), gs.ctm) : gs.ctm;
        const key = ref instanceof PDFRef ? ref.toString() : args[0][NAME];
        if (!formText.has(key)) { let has = false; try { has = hasText(streamBytes(form)); } catch { has = true; } formText.set(key, has); }
        if (!formText.get(key)) break;
        if (depth >= DEEPEST) { untouchedForms++; break; }
        let inner = null;
        try {
          const own = lookup(context, form.dict.get(PDFName.of('Resources')));
          inner = stripContent(context, streamBytes(form), own instanceof PDFDict ? own : resources, { drop: (x, y) => drop(...apply(m, x, y)), depth: depth + 1 });
        } catch { inner = null; }
        if (!inner) { untouchedForms++; break; }
        removed += inner.removed; kept += inner.kept; unsure += inner.unsure; untouchedForms += inner.untouchedForms;
        if (inner.bytes) {
          const fresh = context.flateStream(inner.bytes);
          for (const [k, v] of form.dict.entries()) if (!['Filter', 'DecodeParms', 'Length'].includes(k.decodeText())) fresh.dict.set(k, v);
          let name;
          do name = 'DcdF' + (formSerial++); while (xobjects.has(PDFName.of(name)));
          xobjects.set(PDFName.of(name), context.register(fresh));
          edits.push({ start: operation.start, end: operation.end, text: '/' + name + ' Do' });
        }
        break;
      }
      case 'Tj': case 'TJ': case "'": case '"': {
        if (op === "'") move(0, -gs.TL);
        if (op === '"') { if (typeof args[0] === 'number') gs.Tw = args[0]; if (typeof args[1] === 'number') gs.Tc = args[1]; move(0, -gs.TL); }
        const shown = op === 'TJ' ? (Array.isArray(args[args.length - 1]) ? args[args.length - 1] : null) : args[args.length - 1];
        if (!(op === 'TJ' ? shown : shown instanceof Uint8Array)) break;
        const parts = op === 'TJ' ? shown : [shown];
        const info = gs.font ? infoOf(gs.font) : null;
        const { fs, Tc, Tw, Th, Ts } = gs;
        const known = !!info && info.sure && fs !== 0;
        // Each glyph: where it sits, how far it moves the pen, and whether it goes.
        const run = [];
        let gone = 0;
        for (const part of parts) {
          if (typeof part === 'number') {
            if (info?.vertical) tm = mul([1, 0, 0, 1, 0, -part / 1000 * fs], tm); else tm = mul([1, 0, 0, 1, -part / 1000 * fs * Th, 0], tm);
            run.push({ number: part });
            continue;
          }
          if (!(part instanceof Uint8Array)) continue;
          for (let k = 0; k < part.length;) {
            const len = Math.max(1, Math.min(part.length - k, info ? info.bytes(part, k) : 1));
            let code = 0;
            for (let j = 0; j < len; j++) code = code * 256 + part[k + j];
            const w = info ? info.width(code) : 0, space = len === 1 && code === 32 ? Tw : 0;
            const trm = mul([fs * Th, 0, 0, fs, 0, Ts], mul(tm, gs.ctm));
            const [cx, cy] = info?.vertical ? apply(trm, 0, -0.38) : apply(trm, w / 2, 0.3);
            const out = !!drop(cx, cy);
            const glyph = { bytes: part.subarray(k, k + len), out, adv: info?.vertical ? w * fs + Tc + space : w * fs + Tc + space };
            if (info?.vertical) tm = mul([1, 0, 0, 1, 0, glyph.adv], tm); else tm = mul([1, 0, 0, 1, glyph.adv * Th, 0], tm);
            run.push(glyph);
            if (out) gone++;
            k += len;
          }
        }
        // Text that clips (render modes 4 to 7) shapes what is drawn after it, so it stays.
        if (!gone || gs.Tr >= 4) { kept += run.filter((g) => g.bytes).length; break; }
        if (!known) { unsure += gone; kept += run.filter((g) => g.bytes).length; break; }
        // Kept glyphs are written as they were; each dropped run, with any numbers inside or beside it, becomes one number of the same width.
        const array = [];
        let bytesRun = [], gap = null, pending = [];
        const flushBytes = () => { if (bytesRun.length) { array.push(concat(bytesRun)); bytesRun = []; } };
        const flushGap = () => { if (gap !== null) { if (Math.abs(gap) > 1e-9) array.push(gap); gap = null; } };
        for (const g of run) {
          if (g.number !== undefined) { pending.push(g.number); continue; }
          if (g.out) {
            flushBytes();
            gap = (gap || 0) + pending.reduce((a, b) => a + b, 0) - g.adv * 1000 / fs;
            removed++;
          } else {
            if (gap !== null) { gap += pending.reduce((a, b) => a + b, 0); flushGap(); }
            else if (pending.length) { flushBytes(); array.push(...pending); }
            bytesRun.push(g.bytes); kept++;
          }
          pending = [];
        }
        flushBytes();
        if (gap !== null) { gap += pending.reduce((a, b) => a + b, 0); flushGap(); } else array.push(...pending);
        let text = write(array) + ' TJ';
        if (op === "'") text = 'T* ' + text;
        if (op === '"') text = write(args[0]) + ' Tw ' + write(args[1]) + ' Tc T* ' + text;
        edits.push({ start: operation.start, end: operation.end, text });
        for (const m of marks) if (m) m.dirty = true;
        break;
      }
      default: break;
    }
  }
  if (!edits.length) return { bytes: null, removed, kept, unsure, untouchedForms };
  edits.sort((a, b) => a.start - b.start);
  const enc = new TextEncoder(), pieces = [];
  let at = 0;
  for (const e of edits) { if (e.start < at) continue; pieces.push(bytes.subarray(at, e.start), enc.encode(e.text)); at = e.end; }
  pieces.push(bytes.subarray(at));
  return { bytes: concat(pieces), removed, kept, unsure, untouchedForms };
}
function concat(list) {
  let size = 0;
  for (const b of list) size += b.length;
  const out = new Uint8Array(size);
  let at = 0;
  for (const b of list) { out.set(b, at); at += b.length; }
  return out;
}
// Whether a form's drawing may show text: a BT operator standing alone, or a Do that draws another form.
function hasText(bytes) {
  for (let k = 0; k + 1 < bytes.length; k++) if (((bytes[k] === 66 && bytes[k + 1] === 84) || (bytes[k] === 68 && bytes[k + 1] === 111)) && (k === 0 || WHITE[bytes[k - 1]] || DELIM[bytes[k - 1]]) && (k + 2 >= bytes.length || WHITE[bytes[k + 2]] || DELIM[bytes[k + 2]])) return true;
  return false;
}

// ---------- Pages and forms ----------
const inside = (b, x, y) => x >= b.left && x <= b.right && y >= b.bottom && y <= b.top;
const tidy = (boxes) => (boxes || []).map((b) => ({ left: Math.min(b.left, b.right), right: Math.max(b.left, b.right), bottom: Math.min(b.bottom, b.top), top: Math.max(b.bottom, b.top) })).filter((b) => [b.left, b.right, b.bottom, b.top].every(Number.isFinite));
// A predicate from options: glyphs in `boxes` go; with `keepOnly`, glyphs outside all of those go too.
function tester(boxes, keepOnly) {
  const out = tidy(boxes), only = keepOnly ? tidy(keepOnly) : null;
  return { drop: (x, y) => out.some((b) => inside(b, x, y)) || (only !== null && !only.some((b) => inside(b, x, y))) };
}

// stripText(doc, page, boxes): boxes are { left, bottom, right, top } in the
// page's own user space (before its /Rotate, CropBox and anything its content
// does with cm). Returns { removed, kept, untouchedForms, unsure } or
// { failed: true } with the page left as it was.
export function stripText(doc, page, boxes, { keepOnly } = {}) {
  const context = doc.context, node = page.node;
  const empty = { removed: 0, kept: 0, untouchedForms: 0, unsure: 0 };
  if (!tidy(boxes).length && !keepOnly) return empty;
  try {
    const contents = lookup(context, node.get(PDFName.of('Contents')));
    if (!contents) return empty;
    const streams = contents instanceof PDFArray ? contents.asArray().map((r) => lookup(context, r)) : [contents];
    const parts = [];
    for (const s of streams) { if (!s) continue; parts.push(streamBytes(s), Uint8Array.of(10)); }
    const result = stripContent(context, concat(parts), node.Resources(), tester(boxes, keepOnly));
    if (result.bytes) node.set(PDFName.of('Contents'), context.obj([context.register(context.flateStream(result.bytes))]));   // an array, so more can be added after it
    return { removed: result.removed, kept: result.kept, untouchedForms: result.untouchedForms, unsure: result.unsure };
  } catch { return { failed: true }; }
}

// The same for a form XObject (the PDF editor's clipped copies of a page):
// its stream is replaced by one without the dropped glyphs. Boxes are in the
// form's own space.
export function stripForm(doc, ref, boxes, { keepOnly } = {}) {
  const context = doc.context;
  try {
    const form = context.lookup(ref);
    if (!(form instanceof PDFStream)) return { failed: true };
    const resources = lookup(context, form.dict.get(PDFName.of('Resources')));
    const result = stripContent(context, streamBytes(form), resources, tester(boxes, keepOnly));
    if (result.bytes) {
      const fresh = context.flateStream(result.bytes);
      for (const [k, v] of form.dict.entries()) if (!['Filter', 'DecodeParms', 'Length'].includes(k.decodeText())) fresh.dict.set(k, v);
      context.assign(ref, fresh);
    }
    return { removed: result.removed, kept: result.kept, untouchedForms: result.untouchedForms, unsure: result.unsure };
  } catch { return { failed: true }; }
}
void PDFString; void PDFHexString;
