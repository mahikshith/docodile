// RTF reader: turns a .rtf file into the same blocks every other document
// reader makes. It keeps text, bold/italic/underline/strike, super/subscript,
// colours, links, headings, lists, tables, page breaks and PNG/JPEG pictures.
// Anything else (styles, fonts, drawing objects) is skipped.
import { tidy, imageSize } from './conv-doc.js';

// Groups that hold settings or hidden data, not text for the page.
const SKIP = new Set(['fonttbl', 'stylesheet', 'info', 'header', 'headerl', 'headerr', 'headerf', 'footer', 'footerl', 'footerr', 'footerf', 'footnote', 'themedata', 'colorschememapping', 'datastore', 'latentstyles', 'listtable', 'listoverridetable', 'rsidtbl', 'generator', 'xmlnstbl', 'pgdsctbl', 'nonshppict', 'object', 'objdata', 'shpinst', 'bkmkstart', 'bkmkend', 'filetbl', 'revtbl', 'private', 'mmathPr', 'wgrffmtfilter', 'pnseclvl', 'annotation', 'atnid', 'atnauthor', 'xe', 'tc']);
const SYMBOL = { '~': ' ', '_': '‑', '-': '', '{': '{', '}': '}', '\\': '\\', '\n': '\n', '\r': '\n' };
const WORDS = { tab: '\t', line: '\n', emdash: '—', endash: '–', lquote: '‘', rquote: '’', ldblquote: '“', rdblquote: '”', bullet: '•', emspace: ' ', enspace: ' ' };
const ALIGN = { ql: undefined, qc: 'center', qr: 'right', qj: 'justify' };
const MAX_DEPTH = 500;

const PAGES = { 932: 'shift_jis', 936: 'gbk', 949: 'euc-kr', 950: 'big5', 65001: 'utf-8', 10000: 'macintosh', 437: 'ibm866', 866: 'ibm866' };
function decoder(codepage) {
  try { return new TextDecoder(PAGES[codepage] || 'windows-' + codepage); } catch { /* unknown page */ }
  return new TextDecoder('windows-1252');
}

const hexBytes = (hex) => { const clean = hex.replace(/[^0-9a-f]/gi, ''); const out = new Uint8Array(clean.length >> 1); for (let i = 0; i < out.length; i++) out[i] = parseInt(clean.substr(i * 2, 2), 16); return out; };
const safeLink = (url) => /^(https?:|mailto:)/i.test(url) ? url : '';

export function blocksFromRtf(source) {
  const text = String(source);
  if (!/^\s*\{\\rtf/.test(text)) throw new Error('This isn’t an RTF file.');
  const blocks = [], colors = [];
  let decode = decoder(1252), at = 0, pending = [];
  // One paragraph being built, and the table it may sit in.
  let runs = [], row = [], rows = [], listMark = null;
  const stack = [];
  let state = { b: false, i: false, u: false, s: false, sup: false, sub: false, size: 0, color: 0, align: undefined, uc: 1, dest: '', skip: false, href: '', intbl: false, level: 0, outline: -1, ls: false };
  let skipChars = 0, fieldUrl = '', color = { r: 0, g: 0, b: 0, set: false }, pict = null;

  const flushBytes = () => { if (pending.length) { const s = decode.decode(new Uint8Array(pending)); pending = []; add(s); } };
  function add(chars) {
    if (!chars || state.skip) return;
    if (state.dest === 'fldinst') { fieldUrl += chars; return; }
    if (state.dest === 'listtext') { listMark = (listMark || '') + chars; return; }
    if (state.dest === 'colortbl') {
      for (const ch of chars) if (ch === ';') { colors.push(color.set ? [color.r, color.g, color.b].map((v) => v.toString(16).padStart(2, '0')).join('') : ''); color = { r: 0, g: 0, b: 0, set: false }; }
      return;
    }
    if (state.dest === 'pict') { if (pict) pict.hex.push(chars); return; }
    const run = { text: chars };
    if (state.b) run.b = true;
    if (state.i) run.i = true;
    if (state.u) run.u = true;
    if (state.s) run.s = true;
    if (state.sup) run.sup = true;
    if (state.sub) run.sub = true;
    const hex = colors[state.color];
    if (hex && hex !== '000000') run.color = hex;
    if (state.href) { run.href = state.href; delete run.u; delete run.color; }
    run.fs = state.size;
    runs.push(run);
  }

  function paragraph() {
    const made = tidy(runs.map(({ fs, ...run }) => run));
    const sizes = runs.filter((r) => r.text.trim()).map((r) => r.fs || 0);
    const allBold = runs.some((r) => r.text.trim()) && runs.every((r) => !r.text.trim() || r.b);
    runs = [];
    const mark = listMark; listMark = null;
    if (!made.length) return null;
    const words = made.map((r) => r.text).join('');
    // Lists: Word writes the bullet in a side group; simpler writers type it.
    const typed = /^(•|·|[-*o]|\d{1,3}[.)])\t/.exec(words);
    if (mark !== null || state.ls || typed) {
      const sign = (mark ?? (typed ? typed[1] : '')).trim();
      if (typed) { made[0].text = made[0].text.slice(typed[0].length); if (!made[0].text) made.shift(); }
      const ordered = /^\(?[0-9a-z]{1,3}[.)]$/i.test(sign) && !/^o$/i.test(sign);
      return { t: 'li', ordered, depth: Math.min(8, state.level), n: ordered ? parseInt(sign, 10) || 1 : 1, runs: made };
    }
    const size = Math.max(0, ...sizes);
    const level = state.outline >= 0 ? Math.min(6, state.outline + 1) : allBold && words.length < 160 ? (size >= 40 ? 1 : size >= 32 ? 2 : size >= 28 ? 3 : size >= 26 ? 4 : 0) : 0;
    if (level) return { t: 'h', level, runs: made.map(({ b, ...run }) => run) };
    return state.align ? { t: 'p', runs: made, align: state.align } : { t: 'p', runs: made };
  }
  function endTable() {
    if (!rows.length) return;
    const width = Math.max(...rows.map((r) => r.length));
    blocks.push({ t: 'table', rows: rows.map((r) => r.concat(Array.from({ length: width - r.length }, () => []))), head: 0 });
    rows = [];
  }
  function endParagraph() {
    flushBytes();
    if (state.intbl) { const block = paragraph(); if (block) { if (cellRuns.length) cellRuns.push({ text: '\n' }); cellRuns.push(...block.runs); } return; }
    endTable();
    const block = paragraph();
    if (block) blocks.push(block);
  }
  let cellRuns = [];
  function endCell() { flushBytes(); const block = paragraph(); if (block) { if (cellRuns.length) cellRuns.push({ text: '\n' }); cellRuns.push(...block.runs); } row.push(cellRuns); cellRuns = []; }
  function endRow() { if (row.length) rows.push(row); row = []; }

  function endPict() {
    const made = pict; pict = null;
    if (!made || !made.kind) return;
    const bytes = hexBytes(made.hex.join(''));
    const size = imageSize(bytes);
    if (!size) return;
    const width = made.goalW ? Math.round(made.goalW / 15) : size.width, height = made.goalH ? Math.round(made.goalH / 15) : size.height;
    endParagraph();
    if (!state.intbl) blocks.push({ t: 'img', bytes, mime: size.mime, width, height, alt: '' });
  }

  function word(name, value) {
    if (state.dest === 'pict' && pict) {
      if (name === 'pngblip' || name === 'jpegblip') pict.kind = name;
      else if (name === 'picwgoal') pict.goalW = value;
      else if (name === 'pichgoal') pict.goalH = value;
      return;
    }
    if (state.dest === 'colortbl') { if (name === 'red') { color.r = value & 255; color.set = true; } else if (name === 'green') { color.g = value & 255; color.set = true; } else if (name === 'blue') { color.b = value & 255; color.set = true; } return; }
    if (name === 'u') {
      if (state.skip) return;
      flushBytes();
      let code = value < 0 ? value + 65536 : value;
      add(String.fromCharCode(code));
      skipChars = state.uc;
      return;
    }
    if (Object.hasOwn(WORDS, name)) { flushBytes(); add(WORDS[name]); return; }
    switch (name) {
      case 'ansicpg': decode = decoder(value); break;
      case 'uc': state.uc = value ?? 1; break;
      case 'par': endParagraph(); break;
      case 'sect': endParagraph(); break;
      case 'page': endParagraph(); if (!state.intbl) blocks.push({ t: 'break' }); break;
      case 'cell': endCell(); break;
      case 'row': endRow(); break;
      case 'trowd': flushBytes(); row = []; break;
      case 'intbl': state.intbl = true; break;
      case 'pard': flushBytes(); state.align = undefined; state.intbl = false; state.level = 0; state.outline = -1; state.ls = false; break;
      case 'plain': flushBytes(); Object.assign(state, { b: false, i: false, u: false, s: false, sup: false, sub: false, size: 0, color: 0 }); break;
      case 'b': flushBytes(); state.b = value !== 0; break;
      case 'i': flushBytes(); state.i = value !== 0; break;
      case 'ul': case 'uldb': case 'ulw': flushBytes(); state.u = value !== 0; break;
      case 'ulnone': flushBytes(); state.u = false; break;
      case 'strike': flushBytes(); state.s = value !== 0; break;
      case 'super': flushBytes(); state.sup = true; state.sub = false; break;
      case 'sub': flushBytes(); state.sub = true; state.sup = false; break;
      case 'nosupersub': flushBytes(); state.sup = state.sub = false; break;
      case 'fs': flushBytes(); state.size = value || 0; break;
      case 'cf': flushBytes(); state.color = value || 0; break;
      case 'ql': case 'qc': case 'qr': case 'qj': state.align = ALIGN[name]; break;
      case 'ilvl': state.level = value || 0; break;
      case 'ls': state.ls = true; break;
      case 'outlinelevel': state.outline = value >= 0 && value < 9 ? value : -1; break;
      default:
    }
  }

  function destination(name, starred) {
    if (name === 'fldinst') { state.dest = 'fldinst'; fieldUrl = ''; return true; }
    if (name === 'fldrslt') { const m = /HYPERLINK\s+"([^"]*)"/i.exec(fieldUrl) || /HYPERLINK\s+(\S+)/i.exec(fieldUrl); state.href = m ? safeLink(m[1].trim()) : ''; state.dest = ''; return true; }
    if (name === 'field') { fieldUrl = ''; return true; }
    if (name === 'colortbl') { state.dest = 'colortbl'; return true; }
    if (name === 'listtext' || name === 'pntext') { state.dest = 'listtext'; listMark = ''; return true; }
    if (name === 'pict') { state.dest = 'pict'; pict = { hex: [], kind: '', goalW: 0, goalH: 0 }; return true; }
    if (name === 'shppict') return true;
    if (SKIP.has(name) || starred) { state.skip = true; return true; }
    return false;
  }

  const length = text.length;
  while (at < length) {
    const ch = text[at];
    if (ch === '{') {
      flushBytes();
      if (stack.length >= MAX_DEPTH) throw new Error('This RTF file is nested too deeply to read.');
      stack.push(state); state = { ...state }; at++;
      // What kind of group is this? Look at its first control word.
      let look = at, starred = false;
      if (text.startsWith('\\*', look)) { starred = true; look += 2; }
      const m = /^\\([a-z]+)(-?\d+)? ?/i.exec(text.slice(look, look + 40));
      if (state.skip) continue;
      if (m && destination(m[1], starred)) at = look + m[0].length;
      else if (starred) state.skip = true;
      continue;
    }
    if (ch === '}') {
      flushBytes();
      const closing = state;
      state = stack.pop() || state;
      if (closing.dest === 'pict' && state.dest !== 'pict') endPict();
      at++;
      continue;
    }
    if (ch === '\\') {
      const next = text[at + 1];
      if (next === "'") {
        const byte = parseInt(text.substr(at + 2, 2), 16);
        at += 4;
        if (skipChars > 0) { skipChars--; continue; }
        if (!Number.isNaN(byte) && !state.skip) pending.push(byte);
        continue;
      }
      if (next === '*') { at += 2; continue; }
      if (next !== undefined && !/[a-z]/i.test(next)) {
        at += 2;
        if (skipChars > 0) { skipChars--; continue; }
        if (next in SYMBOL) { flushBytes(); if (next === '\n' || next === '\r') endParagraph(); else add(SYMBOL[next]); }
        continue;
      }
      let end = at + 1;
      while (end < length && /[a-z]/i.test(text[end])) end++;
      const name = text.slice(at + 1, end);
      let number = '';
      if (text[end] === '-' && /\d/.test(text[end + 1] || '')) { number = '-'; end++; }
      while (end < length && /\d/.test(text[end])) number += text[end++];
      if (text[end] === ' ') end++;
      at = end;
      if (name === 'bin') { at += Math.max(0, Number(number) || 0); continue; }
      if (!state.skip || name === 'u') word(name, number === '' ? undefined : Number(number));
      continue;
    }
    if (ch === '\r' || ch === '\n') { at++; continue; }
    at++;
    if (skipChars > 0) { skipChars--; continue; }
    if (state.skip) continue;
    if (ch.charCodeAt(0) < 128 && !pending.length) {
      // Take a whole stretch of plain text in one go.
      let end = at;
      while (end < length && !'{}\\\r\n'.includes(text[end]) && text.charCodeAt(end) < 128) end++;
      add(ch + text.slice(at, end)); at = end;
    } else { flushBytes(); add(ch); }
  }
  endParagraph(); endRow(); endTable();
  const first = blocks.find((b) => b.t === 'h');
  return { title: first ? first.runs.map((r) => r.text).join('') : '', blocks };
}
