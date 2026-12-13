// Reading and writing reference files: BibTeX, RIS and CSL-JSON (EndNote .enw and PubMed .nbib read only). Pure
// functions. A broken entry is skipped with the reason and the text near it,
// and everything else still comes in. Every reader runs in one pass, so a file
// of 10,000 entries reads in well under a second.
import { normalize, parseName, parseDate, date, cleanDoi, sortKey, monthNumber, TYPE_IDS, MORE_ROLES } from './cite-model.js';
import { looksLikeReferences, parseReferences } from './cite-parse.js';

export const MAX_IMPORT = 20000;
const near = (text, at) => String(text).slice(Math.max(0, at), at + 60).replace(/\s+/g, ' ').trim();
const MONTH_MACROS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

// ---------- LaTeX to Unicode ----------

const ACCENTS = { '"': '\u0308', "'": '\u0301', '`': '\u0300', '^': '\u0302', '~': '\u0303', '=': '\u0304', '.': '\u0307', u: '\u0306', v: '\u030C', H: '\u030B', c: '\u0327', k: '\u0328', r: '\u030A', d: '\u0323', b: '\u0331' };
const LETTERS = { ss: 'ß', o: 'ø', O: 'Ø', ae: 'æ', AE: 'Æ', oe: 'œ', OE: 'Œ', aa: 'å', AA: 'Å', l: 'ł', L: 'Ł', i: 'ı', j: 'ȷ', dh: 'ð', DH: 'Ð', th: 'þ', TH: 'Þ', ng: 'ŋ', NG: 'Ŋ' };
const SYMBOLS = { '&': '&', '%': '%', $: '$', _: '_', '#': '#', '{': '\u0001', '}': '\u0002', ' ': ' ', ',': ' ', ';': ' ' };
const GREEK = { alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', varepsilon: 'ε', zeta: 'ζ', eta: 'η', theta: 'θ', vartheta: 'ϑ', iota: 'ι', kappa: 'κ', lambda: 'λ', mu: 'μ', nu: 'ν', xi: 'ξ', pi: 'π', rho: 'ρ', sigma: 'σ', tau: 'τ', upsilon: 'υ', phi: 'φ', varphi: 'φ', chi: 'χ', psi: 'ψ', omega: 'ω', Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ', Lambda: 'Λ', Xi: 'Ξ', Pi: 'Π', Sigma: 'Σ', Phi: 'Φ', Psi: 'Ψ', Omega: 'Ω',
  times: '×', pm: '±', cdot: '·', leq: '≤', le: '≤', geq: '≥', ge: '≥', neq: '≠', ne: '≠', approx: '≈', sim: '∼', infty: '∞', rightarrow: '→', to: '→', leftarrow: '←', degree: '°', textdegree: '°', circ: '°', prime: '′', ell: 'ℓ', partial: '∂', nabla: '∇', sum: '∑', int: '∫', surd: '√', textregistered: '®', texttrademark: '™', copyright: '©', textcopyright: '©', pounds: '£', textquoteright: '’', textquoteleft: '‘', textquotedblleft: '“', textquotedblright: '”', textasciitilde: '~', textbackslash: '\\', textunderscore: '_', textgreater: '>', textless: '<', S: '§', P: '¶', dag: '†', ddag: '‡' };
const SUB = { 0: '₀', 1: '₁', 2: '₂', 3: '₃', 4: '₄', 5: '₅', 6: '₆', 7: '₇', 8: '₈', 9: '₉', '+': '₊', '-': '₋' };
const SUP = { 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹', '+': '⁺', '-': '⁻' };
// What is between two $ signs: digits below or above the line become real sub- and superscripts, the rest is kept as letters.
function math(inner) {
  let s = inner.replace(/\\(?:mathrm|mathit|mathbf|mathsf|mathcal|mathbb|text|textrm|rm|operatorname)\s*\{([^{}]*)\}/g, '$1').replace(/\\(?:mathrm|mathit|mathbf|rm|it|bf|left|right|,|;|!|:)(?![A-Za-z])\s?/g, '');
  s = s.replace(/_\s*(?:\{([^{}]*)\}|([0-9A-Za-z+-]))/g, (m, a, b) => scripted(a ?? b, SUB));
  s = s.replace(/\^\s*(?:\{([^{}]*)\}|([0-9A-Za-z+-]))/g, (m, a, b) => { const t = a ?? b; return t === '\\circ' ? '°' : t === '\\prime' ? '′' : scripted(t, SUP); });
  return s;
}
const scripted = (t, map) => /^[0-9+-]+$/.test(t) ? Array.from(t).map((c) => map[c]).join('') : t;
// Markup that publishers and Crossref leave in titles: <i>, <sub>, <sup>, MathML, &amp;. Italics become *…*,
// a nocase span becomes {…}, digits below or above the line become real sub- and superscripts, other tags go.
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', hellip: '…', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“' };
export function demarkup(text) {
  let s = typeof text === 'number' ? String(text) : typeof text === 'string' ? text : '';
  if (!/[<&]/.test(s)) return s;
  s = s.replace(/<(?:mml:)?math\b[^<>]*>([^]*?)<\/(?:mml:)?math>/gi, (m, inner) => inner.replace(/<[^<>]*>/g, '').replace(/\s+/g, ''));
  s = s.replace(/<\/?(?:i|em)(?:\s[^<>]*)?>/gi, '*').replace(/<span\s+class=["']nocase["']\s*>(.*?)<\/span>/gi, '{$1}');
  s = s.replace(/<sub(?:\s[^<>]*)?>([^<>]*)<\/sub>/gi, (m, t) => scripted(t.trim(), SUB)).replace(/<sup(?:\s[^<>]*)?>([^<>]*)<\/sup>/gi, (m, t) => scripted(t.trim(), SUP));
  s = s.replace(/<\/?[A-Za-z][\w:-]*(?:\s[^<>]*)?\/?>/g, '');
  s = s.replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|[a-z]+);/gi, (m, e) => { if (e[0] !== '#') return ENTITIES[e.toLowerCase()] ?? m; const n = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); try { return n > 31 ? String.fromCodePoint(n) : ' '; } catch { return m; } });
  return s.replace(/\*\*/g, '').replace(/\s+/g, ' ').trim();
}
// A web address as reference managers write it: Mendeley wraps _ and % in braces, BibTeX puts a backslash before them.
export function plainUrl(url) {
  const s = String(url ?? '').replace(/\\(?:url|href)\s*\{([^{}]*)\}.*/, '$1').replace(/\{\\?([_%#&~$])\}/g, '$1').replace(/\\([_%#&~$])(?:\{\})?/g, '$1').replace(/\\textasciitilde\s*(?:\{\})?/g, '~').replace(/[{}]/g, '').trim();
  // Two addresses in one field: the first is the one. A path on someone's disk is not an address.
  const first = s.split(/\s+/)[0] || '';
  return /^(?:https?:\/\/|ftp:\/\/|www\.)\S+$|^[\w-]+(?:\.[\w-]+)+(?:\/\S*)?$/i.test(first) ? first : '';
}
// `keepBraces` keeps {…} that protect capitals in a title; elsewhere braces go.
export function delatex(text, { keepBraces = false } = {}) {
  let s = String(text ?? '');
  // Mendeley escapes the braces, $ and _ of a title that was already BibTeX: {\{}NHTS{\}} was {NHTS}, {\$}{\_}x{\$} was $_x$.
  s = s.replace(/\{\\\{\}/g, '{').replace(/\{\\\}\}/g, '}');
  s = s.replace(/(?:\{\\\$\}|\\\$)((?:[^$\s\\]|\\[_^{}]|\{\\[_^]\})*?)(?:\{\\\$\}|\\\$)/g, (m, inner) => /[_^]/.test(inner) ? '$' + inner.replace(/\{\\([_^])\}/g, '$1').replace(/\\([_^{}])/g, '$1') + '$' : m);
  s = s.replace(/(?:\{\\_\}|\\_)\\\{([0-9+-]+)\\\}/g, (m, t) => scripted(t, SUB));
  s = s.replace(/\\textsubscript\s*\{([^{}]*)\}/g, (m, t) => scripted(t, SUB)).replace(/\\textsuperscript\s*\{([^{}]*)\}/g, (m, t) => scripted(t, SUP));
  s = s.replace(/\\=\s*\{?(\d)\}?/g, '$1\u0304');      // (000\=1): a bar over a digit
  s = s.replace(/\\([`'^"~=.])\s*(?:\{\s*(\\[ij]|[A-Za-z])\s*\}|(\\[ij](?![A-Za-z])|[A-Za-z]))/g, (m, acc, a, b) => { const base = a || b; return (base === '\\i' ? 'i' : base === '\\j' ? 'j' : base) + ACCENTS[acc]; });
  s = s.replace(/\\([uvHckrdb])(?:\s*\{\s*(\\[ij]|[A-Za-z])\s*\}|\s+(\\[ij](?![A-Za-z])|[A-Za-z]))/g, (m, acc, a, b) => { const base = a || b; return (base === '\\i' ? 'i' : base === '\\j' ? 'j' : base) + ACCENTS[acc]; });
  s = s.replace(/\\(ss|ae|AE|oe|OE|aa|AA|dh|DH|th|TH|ng|NG|o|O|l|L|i|j)(?![A-Za-z])(?:\{\}|\s)?/g, (m, k) => LETTERS[k]);
  s = s.replace(/\\(emph|textit|textsl|mkbibemph)\s*\{((?:[^{}]|\{[^{}]*\})*)\}/g, (m, c, inner) => '*' + inner + '*');
  s = s.replace(/\{\\(?:em|it|itshape)\s+((?:[^{}]|\{[^{}]*\})*)\}/g, (m, inner) => '*' + inner + '*');
  s = s.replace(/\\href\s*\{([^{}]*)\}\s*\{((?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*)\}/g, (m, a, b) => b || a).replace(/\\url\s*\{([^{}]*)\}/g, '$1');
  s = s.replace(/(?<!\\)\$\$?([^$]*?)(?<!\\)\$\$?/g, (m, inner) => math(inner));
  s = s.replace(/\\([A-Za-z]+)(?![A-Za-z])(?:\{\}|\s)?/g, (m, name) => Object.hasOwn(GREEK, name) ? GREEK[name] : m);
  s = s.replace(/\\(?:textbf|textsc|textrm|textup|textnormal|mbox|text|textsf|texttt|noopsort|bf|sc|rm)\s*\{((?:[^{}]|\{[^{}]*\})*)\}/g, '$1');
  s = s.replace(/\\(?:textendash)\b\s?/g, '–').replace(/\\(?:textemdash)\b\s?/g, '—').replace(/\\(?:ldots|dots|textellipsis)\b\s?/g, '…');
  s = s.replace(/\\([&%$_#{} ,;])/g, (m, c) => SYMBOLS[c]);
  s = s.replace(/\\[A-Za-z]+\s?/g, '');           // anything else: the command goes, its text stays
  s = s.replace(/\{([_%&#$~<>])\}/g, '$1');        // Mendeley writes {_}, {%} and {<}
  s = s.replace(/(?<=[\p{L}\d)])_\{([0-9A-Za-z.+-]{1,6})\}/gu, (m, t) => scripted(t, SUB));   // Ga_{2}O_{3} outside maths
  s = s.replace(/---/g, '—').replace(/--/g, '–').replace(/``/g, '“').replace(/''/g, '”').replace(/(?<!\\)~/g, ' ');
  s = s.normalize('NFC');
  s = s.replace(/\{(\p{L}\p{M}*)\}/gu, '$1');
  if (!keepBraces) s = s.replace(/[{}]/g, '');
  s = s.replace(/\u0001/g, keepBraces ? '\\{' : '{').replace(/\u0002/g, keepBraces ? '\\}' : '}');
  return s.replace(/\s+/g, ' ').trim();
}

// ---------- BibTeX ----------

const BIB_TYPES = { article: 'article-journal', book: 'book', booklet: 'book', inbook: 'chapter', incollection: 'chapter', inreference: 'chapter', inproceedings: 'paper-conference', conference: 'paper-conference', proceedings: 'book', phdthesis: 'thesis', mastersthesis: 'thesis', thesis: 'thesis', techreport: 'report', report: 'report', manual: 'report', online: 'webpage', electronic: 'webpage', www: 'webpage', misc: 'webpage', unpublished: 'report', video: 'video', movie: 'film',
  software: 'software', dataset: 'dataset', jurisdiction: 'legal-case', legislation: 'legislation', legal: 'legislation', audio: 'podcast', artwork: 'artwork', image: 'artwork' };
// A Zotero "Extra" field (key: value lines) is not an annotation.
const extraLines = (t) => String(t || '').split(/\n+/).every((l) => !l.trim() || /^\s*[A-Za-z][\w .-]{0,30}:\s/.test(l));
const annotationOf = (t) => { const s = demarkup(String(t || '').replace(/<\/p>\s*<p[^>]*>|<br\s*\/?>/gi, '\n\n')); return s && !extraLines(t) ? s : ''; };

// Splits "A and B and {C and D}" at top-level " and ".
function splitAnd(s) {
  const out = [];
  let depth = 0, from = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === '{') depth++; else if (c === '}') depth = Math.max(0, depth - 1);
    else if (depth === 0 && /\s/.test(c) && /^\s+and\s+/i.test(s.slice(i, i + 6))) { const m = /^\s+and\s+/i.exec(s.slice(i)); out.push(s.slice(from, i)); i += m[0].length - 1; from = i + 1; }
  }
  out.push(s.slice(from));
  return out.map((x) => x.trim()).filter(Boolean);
}
function bibName(raw) {
  const s = raw.trim();
  if (/^others$/i.test(s)) return null;
  // biblatex's long form: family=van der Walt, given=Stéfan J., prefix=van der, useprefix=true
  if (/(?:^|,)\s*family\s*=/.test(s)) {
    const part = {};
    for (const bit of s.split(/,(?=\s*[a-z-]+\s*=)/i)) { const m = /^\s*([a-z-]+)\s*=\s*([^]*)$/i.exec(bit); if (m) part[m[1].toLowerCase()] = delatex(m[2]).replace(/^"|"$/g, ''); }
    if (!part.family) return null;
    return { family: part.family, given: part.given || '', ...(part.prefix ? { particle: part.prefix } : {}), ...(part.suffix ? { suffix: part.suffix } : {}) };
  }
  // {World Health Organization}: one brace group is an organisation.
  if (/^\{[^{}]*(\{[^{}]*\}[^{}]*)*\}$/.test(s)) { const lit = delatex(s.slice(1, -1)); return lit ? { literal: lit } : null; }
  return parseName(delatex(s));
}

const FIELD_START = /^\s*[A-Za-z_][\w:.+-]*\s*=\s*[{"\d A-Za-z]/;
// A value whose braces never close: it ends at the last } before the next field or the end of the entry.
// Real files have these (a stray { in a publisher's name), and one bad field should not cost the whole entry.
function mendedEnd(text, i) {
  const next = /\n\s*@[A-Za-z]+\s*[{(]/g; next.lastIndex = i;
  const limit = next.exec(text)?.index ?? text.length;
  const re = /\}\s*,?\s*\n\s*(?:[A-Za-z_][\w:.+-]*\s*=|[})]\s*(?:\n|$))/g; re.lastIndex = i + 1;
  const m = re.exec(text);
  return m && m.index < limit ? m.index : -1;
}
// Reads one value at i: {…}, "…", a number or a macro, joined by #.
function readValue(text, i, macros) {
  let out = '', any = false;
  for (;;) {
    while (i < text.length && /\s/.test(text[i])) i++;
    const c = text[i];
    if (c === '{') {
      let depth = 0, j = i, cand = -1;
      for (; j < text.length; j++) {
        const ch = text[j];
        if (ch === '\\') { j++; continue; }
        if (ch === '{') depth++;
        else if (ch === '}') { if (--depth === 0) break; }
        else if (ch === '\n' && depth > 0) {
          // An entry starting on a new line inside a value: the braces were never closed.
          if (/^\s*@[A-Za-z]+\s*[{(]/.test(text.slice(j + 1, j + 80))) { j = text.length; break; }
          // A line that ends "}," with a new field on the next line, while one brace is still open: where the value would end if a { is a stray.
          if (depth === 1 && cand < 0 && FIELD_START.test(text.slice(j + 1, j + 120))) { let k = j - 1; while (k > i && /[\s,]/.test(text[k])) k--; if (text[k] === '}') cand = k; }
        }
      }
      // The value ran on to the end of the entry and swallowed its other fields: go back to where it should have ended.
      if (j < text.length && cand >= 0 && /^(?:@|$)/.test(text.slice(j + 1, j + 200).trimStart())) j = text.length;
      let mended = false;
      if (j >= text.length) { j = cand >= 0 ? cand : mendedEnd(text, i); if (j < 0) return { error: 'A { is never closed', at: i }; mended = true; }
      out += mended ? text.slice(i + 1, j).replace(/[{}]/g, '') : text.slice(i + 1, j); i = j + 1; any = true;
      if (mended) return { value: out, i, mended: true };
    } else if (c === '"') {
      let depth = 0, j = i + 1;
      for (; j < text.length; j++) {
        const ch = text[j];
        if (ch === '\\') { j++; continue; }
        if (ch === '{') depth++; else if (ch === '}') depth--;
        else if (ch === '"' && depth <= 0) break;
        else if (ch === '\n' && /^\s*@[A-Za-z]+\s*[{(]/.test(text.slice(j + 1, j + 80))) return { error: 'A quoted value is never closed', at: i };
      }
      if (j >= text.length) return { error: 'A quoted value is never closed', at: i };
      out += text.slice(i + 1, j); i = j + 1; any = true;
    } else {
      const m = /^[^\s,#{}()"=]+/.exec(text.slice(i, i + 200));
      if (!m) return any ? { value: out, i } : { error: 'A field has no value', at: i };
      const word = m[0];
      if (/^\d+$/.test(word)) out += word;
      else { const k = word.toLowerCase(); out += macros.has(k) ? macros.get(k) : MONTH_MACROS.includes(k) ? String(MONTH_MACROS.indexOf(k) + 1) : word; }
      i += word.length; any = true;
    }
    while (i < text.length && /\s/.test(text[i])) i++;
    if (text[i] === '#') { i++; continue; }
    return { value: out, i };
  }
}

// A field name: JabRef writes __markedentry, biblatex writes name+an.
const FIELD = /^([A-Za-z_][\w:.+-]*)\s*=\s*/;
export function fromBibtex(input) {
  const text = String(input ?? '');
  const records = [], skipped = [], notes = [];
  const macros = new Map();
  let i = 0;
  const nextEntry = (from) => { const re = /@[A-Za-z]/g; re.lastIndex = from; const m = re.exec(text); return m ? m.index : text.length; };
  while (i < text.length) {
    i = nextEntry(i);
    if (i >= text.length) break;
    const start = i;
    const head = /^@\s*([A-Za-z]+)\s*([{(])/.exec(text.slice(i, i + 60));
    if (!head) { i++; continue; }
    const kind = head[1].toLowerCase(), close = head[2] === '{' ? '}' : ')';
    i += head[0].length;
    if (kind === 'comment' || kind === 'preamble') {
      // Skip to the matching close, without letting a stray brace eat the file.
      let depth = 1, j = i;
      for (; j < text.length && depth; j++) { if (text[j] === head[2]) depth++; else if (text[j] === close) depth--; else if (text[j] === '\n' && /^\s*@[A-Za-z]+\s*[{(]/.test(text.slice(j + 1, j + 80))) break; }
      i = j; continue;
    }
    const fail = (reason, at) => { skipped.push({ reason, near: near(text, start) }); i = nextEntry(at > start ? at : start + 1); };
    if (kind === 'string') {
      const m = /^\s*([A-Za-z][\w:-]*)\s*=\s*/.exec(text.slice(i, i + 200));
      if (!m) { fail('A @string with no name'); continue; }
      const got = readValue(text, i + m[0].length, macros);
      if (got.error) { fail(got.error, got.at); continue; }
      macros.set(m[1].toLowerCase(), got.value);
      i = got.i; if (text[i] === close) i++;
      continue;
    }
    if (records.length >= MAX_IMPORT) { skipped.push({ reason: 'Over ' + MAX_IMPORT + ' entries: the rest were left out', near: near(text, start) }); break; }
    // EndNote writes entries with no key at all: "@article{ author = {…}".
    const keyMatch = /^\s*([^,\s{}"=]*)\s*,/.exec(text.slice(i, i + 300)) || (FIELD.test(text.slice(i, i + 200).trimStart()) ? ['', ''] : null);
    if (!keyMatch) { fail('The entry has no key, or no comma after it'); continue; }
    const key = keyMatch[1];
    i += keyMatch[0].length;
    const fields = {};
    let broken = null;
    for (;;) {
      while (i < text.length && /[\s,]/.test(text[i])) i++;
      if (text[i] === '%') { while (i < text.length && text[i] !== '\n') i++; continue; }   // a commented-out field
      if (text[i] === close) { i++; break; }
      if (i >= text.length) { broken = { reason: 'The entry is never closed', at: start }; break; }
      const m = FIELD.exec(text.slice(i, i + 200));
      if (!m) { broken = /^@[A-Za-z]+\s*[{(]/.test(text.slice(i, i + 40)) ? { reason: 'The entry isn’t closed before the next one starts (a } is missing)', at: i } : { reason: 'Something that is not a field: “' + near(text, i).slice(0, 30) + '”', at: i + 1 }; break; }
      const got = readValue(text, i + m[0].length, macros);
      if (got.error) { broken = { reason: got.error, at: got.at }; break; }
      if (got.mended && notes.length < 200) notes.push((key || 'An entry') + ': a { in “' + m[1] + '” is never closed. It was read up to the next field: check it.');
      fields[m[1].toLowerCase()] = got.value;
      i = got.i;
    }
    if (broken) { fail(broken.reason, broken.at); continue; }
    const record = bibRecord(kind, key, fields, notes);
    if (!record.title && !record.author.length && !record.editor.length) { skipped.push({ reason: 'No title and no author', near: near(text, start) }); continue; }
    records.push(record);
  }
  return { records, skipped, notes };
}

function bibRecord(kind, key, f, notes) {
  let type = BIB_TYPES[kind];
  const sub = (f.entrysubtype || '').toLowerCase();
  if (!type) { type = plainUrl(f.url || '') ? 'webpage' : 'book'; notes.push('@' + kind + ' ' + key + ' was read as a ' + (type === 'webpage' ? 'web page' : 'book') + '.'); }
  if (type === 'article-journal' && /newspaper/.test(sub)) type = 'article-newspaper';
  if (type === 'article-journal' && /magazine/.test(sub)) type = 'article-magazine';
  if (type === 'webpage' && /video/.test(sub)) type = 'video';
  // Our own types ride in entrysubtype when BibTeX has none of its own: blog-post, post, preprint, tv-episode…
  if (kind === 'misc' && !plainUrl(f.url || '') && !/\\(?:url|href)\s*\{|^\s*(?:https?:\/\/|www\.)/i.test(f.howpublished || '')) type = 'book';
  if (TYPE_IDS.includes(sub) && !['article-newspaper', 'article-magazine'].includes(sub)) type = sub;
  const names = (v) => v ? splitAnd(v).map(bibName).filter(Boolean) : [];
  const t = (v) => v ? delatex(v) : '';
  const r = { type, id: key, author: names(f.author), editor: names(f.editor), translator: names(f.translator), title: f.title ? demarkup(delatex(f.title, { keepBraces: true })).replace(/\s+([,.])(?=\s|$)/g, '$1') : '' };
  // Where our own files keep the site, the blog, the podcast or the series.
  const orgHolds = ['webpage', 'video', 'blog-post', 'post', 'podcast', 'tv-episode', 'presentation', 'interview'].includes(type);
  if (!r.author.length && f.organization && type !== 'paper-conference' && (!orgHolds || type === 'webpage' || type === 'video')) r.author = [{ literal: t(f.organization) }];
  const container = f.journal || f.journaltitle || f.booktitle || (orgHolds ? f.organization || '' : '') || (type === 'thesis' || type === 'report' ? f.series || '' : '');
  if (container) r.container = demarkup(delatex(container, { keepBraces: type === 'chapter' }));
  if (type === 'chapter' && !container && f.chapter && f.title) { r.container = delatex(f.title, { keepBraces: true }); r.title = delatex(f.chapter, { keepBraces: true }); }
  r.publisher = t(f.publisher || f.school || f.institution || (type === 'paper-conference' ? f.organization : '') || '');
  r.place = t(f.address || f.location || '');
  if (f.volume) r.volume = t(f.volume);
  if (f.number || f.issue) { if (type === 'report') r.number = t(f.number || f.issue); else r.issue = t(f.issue || f.number); }
  if (f.pages) r.pages = t(f.pages);
  if (f.eid && type !== 'report' && (!f.pages || type === 'legal-case')) r.number = t(f.eid);   // an article number
  if (f.edition) r.edition = t(f.edition);
  if (f.doi) r.doi = t(f.doi);
  // howpublished is where plain BibTeX keeps a web address: \\url{…}, \\href{…}{…} or the bare address.
  const how = f.howpublished || '';
  const howUrl = /\\(?:url|href)\s*\{/.test(how) || /^\s*(?:https?:\/\/|www\.)/i.test(how) ? plainUrl(how) : '';
  const url = plainUrl(f.url || '') || howUrl;
  if (url) r.url = url;
  // "How it was published" is a format ("Unpublished manuscript", "Video") only for loose kinds of entry.
  if (how && !howUrl && !/\\(?:url|href)\s*\{/.test(how) && ['misc', 'unpublished', 'booklet', 'online', 'video', 'movie'].includes(kind)) r.medium = t(how);
  if (f.type) r.genre = t(f.type);
  else if (kind === 'phdthesis') r.genre = 'Doctoral dissertation';
  else if (kind === 'mastersthesis') r.genre = 'Master’s thesis';
  if (f.shorttitle) r.shortTitle = delatex(f.shorttitle, { keepBraces: true });
  if (f.note) r.note = t(f.note);
  const annote = f.annote || f.annotation;
  if (annote) r.annotation = delatex(annote.replace(/\n[ \t]*\n/g, '\u0003')).replace(/\u0003/g, '\n\n');
  if (f.shortjournal || f.journalabbr) r.containerShort = t(f.shortjournal || f.journalabbr);
  for (const role of MORE_ROLES) if (f[role]) r[role] = names(f[role]);
  for (const k of ['prompt', 'handle', 'section', 'court']) if (f[k]) r[k] = t(f[k]);
  if (f.institution && type === 'legal-case' && !r.court) r.court = t(f.institution);
  for (const k of ['aichat', 'personal', 'squareyear']) if (f[k] && /^(true|yes|1)$/i.test(f[k].trim())) r[{ aichat: 'aiChat', personal: 'personal', squareyear: 'squareYear' }[k]] = true;
  if (f.version && !r.edition) r.edition = t(f.version);
  if (/(?:^|\s)and\s+others\s*$/i.test(f.author || '')) r.etal = true;
  if (f.keepcase && /^(true|yes|1)$/i.test(f.keepcase.trim())) r.keepCase = true;
  // biblatex dates can be a range or open ("2004-01-01/..", "../2004"): the first real date is the one printed.
  const oneDate = (v) => { const parts = t(v).split('/').map((x) => x.trim()).filter((x) => x && x !== '..'); return parts.length && /^-?\d{1,4}(-\d{1,2}){0,2}$/.test(parts[0]) ? parts[0] : t(v); };
  r.issued = f.date ? parseDate(oneDate(f.date)) : date({ year: t(f.year), month: t(f.month), day: t(f.day) }) || (f.year ? parseDate(t(f.year)) : null);
  if (f.urldate) r.accessed = parseDate(oneDate(f.urldate));
  return normalize(r);
}

const bibEsc = (s) => String(s).replace(/\\/g, '\\textbackslash{}').replace(/([&%$#_])/g, '\\$1');
// Our braces protect capitals and stay; our *italics* become \emph.
const bibTitle = (s) => { let out = '', open = false; const t = String(s); for (let i = 0; i < t.length; i++) { const c = t[i]; if (c === '\\' && /[{}*]/.test(t[i + 1] || '')) { out += t[i + 1] === '*' ? '*' : '\\' + t[i + 1]; i++; continue; } if (c === '*' && (open || t.indexOf('*', i + 1) > 0)) { out += open ? '}' : '\\emph{'; open = !open; continue; } if (c === '{' || c === '}') { out += c; continue; } out += bibEsc(c); } return out + (open ? '}' : ''); };
const bibPerson = (p) => p.literal ? '{' + bibEsc(p.literal) + '}' : [[p.particle, p.family].filter(Boolean).join(' '), p.suffix || '', p.given || ''].filter((x, i) => x || i === 2 && p.suffix).map(bibEsc).join(', ').replace(/, $/, '');
const ascii = (s) => sortKey(s).replace(/[^a-z0-9]/g, '');
const BIB_OUT = { 'article-journal': 'article', 'article-newspaper': 'article', 'article-magazine': 'article', book: 'book', chapter: 'incollection', 'paper-conference': 'inproceedings', report: 'techreport', webpage: 'online', video: 'online',
  software: 'software', dataset: 'dataset', 'legal-case': 'jurisdiction', legislation: 'legislation', film: 'movie', podcast: 'audio', artwork: 'artwork', 'entry-encyclopedia': 'inreference', 'blog-post': 'online', post: 'online', preprint: 'online', 'tv-episode': 'video', presentation: 'unpublished', interview: 'misc' };
// Types BibTeX has no entry type of its own for: named in entrysubtype, and read back from it.
const BIB_SUB = ['entry-encyclopedia', 'blog-post', 'post', 'preprint', 'tv-episode', 'presentation', 'interview', 'video'];
// Keys like smith2020swing; the same key twice becomes smith2020swinga, smith2020swingb.
export function bibKeys(records) {
  const base = records.map((r) => {
    const who = r.author?.[0] || r.editor?.[0];
    const word = String(r.title || '').replace(/[{}*]/g, '').split(/\s+/).map(ascii).find((w) => w.length > 3 && !['with', 'from', 'into', 'that', 'this', 'what', 'when'].includes(w)) || ascii(String(r.title || '').split(/\s+/)[0] || '') || 'untitled';
    return ((who ? ascii(who.literal ? who.literal.split(/\s+/)[0] : who.family) : '') || 'anon') + (r.issued?.year || 'nd') + word;
  });
  const count = new Map(); base.forEach((k) => count.set(k, (count.get(k) || 0) + 1));
  const seen = new Map();
  return base.map((k) => { if (count.get(k) === 1) return k; const n = seen.get(k) || 0; seen.set(k, n + 1); return k + (n < 26 ? String.fromCharCode(97 + n) : n); });
}
export function toBibtex(records) {
  const list = (records || []).map(normalize);
  const keys = bibKeys(list);
  return list.map((r, k) => {
    const type = r.type === 'thesis' ? (/doctor|ph\.?\s?d/i.test(r.genre || '') ? 'phdthesis' : /master/i.test(r.genre || '') ? 'mastersthesis' : 'thesis') : BIB_OUT[r.type] || 'misc';
    const f = [];
    const put = (name, value, raw = false) => { if (value) f.push('  ' + name + ' = {' + (raw ? value : bibEsc(value)) + '}'); };
    for (const role of ['author', 'editor', 'translator', ...MORE_ROLES]) if (r[role]?.length) put(role, r[role].map(bibPerson).join(' and ') + (role === 'author' && r.etal ? ' and others' : ''), true);
    put('title', bibTitle(r.title || ''), true);
    if (r.shortTitle) put('shorttitle', bibTitle(r.shortTitle), true);
    const containerField = ['chapter', 'paper-conference', 'entry-encyclopedia'].includes(r.type) ? 'booktitle' : r.type.startsWith('article') ? 'journal' : ['webpage', 'video', 'blog-post', 'post', 'podcast', 'tv-episode', 'presentation', 'interview'].includes(r.type) ? 'organization' : r.type === 'legal-case' ? 'journal' : 'series';
    if (r.container) put(containerField, r.type === 'chapter' ? bibTitle(r.container) : bibEsc(r.container), true);
    if (r.containerShort) put('shortjournal', r.containerShort);
    if (r.type === 'article-newspaper') put('entrysubtype', 'newspaper');
    if (r.type === 'article-magazine') put('entrysubtype', 'magazine');
    if (BIB_SUB.includes(r.type)) put('entrysubtype', r.type);
    put(r.type === 'thesis' ? 'school' : r.type === 'report' ? 'institution' : 'publisher', r.publisher);
    put('address', r.place);
    put('edition', r.edition); put('volume', r.volume);
    put('number', r.type === 'report' ? r.number : r.issue);
    if (r.type !== 'report' && r.number) put('eid', r.number);
    if (r.pages) put('pages', r.pages.replace(/\s*[–—]\s*/g, '--').replace(/(\d)-(\d)/g, '$1--$2'));
    const d = r.issued;
    if (d?.year) { f.push('  year = {' + d.year + '}'); if (d.month) f.push('  month = ' + MONTH_MACROS[d.month - 1]); else if (d.season) put('month', d.season); if (d.day) f.push('  day = {' + d.day + '}'); }
    else if (d?.literal) put('year', d.literal);
    if (r.accessed?.year) put('urldate', [r.accessed.year, r.accessed.month, r.accessed.day].filter(Boolean).map((x, i) => i ? String(x).padStart(2, '0') : x).join('-'));
    put('doi', cleanDoi(r.doi) || r.doi);
    if (r.url) f.push('  url = {' + r.url.replace(/[{}]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase()) + '}');
    put('type', r.genre); put('howpublished', r.medium); put('note', r.note);
    for (const k of ['prompt', 'handle', 'section', 'court']) put(k, r[k]);
    if (r.annotation) f.push('  annote = {' + r.annotation.split('\n\n').map(bibEsc).join('\n\n') + '}');
    if (r.keepCase) put('keepcase', 'true');
    if (r.aiChat) put('aichat', 'true'); if (r.personal) put('personal', 'true'); if (r.squareYear) put('squareyear', 'true');
    return '@' + type + '{' + keys[k] + ',\n' + f.join(',\n') + '\n}';
  }).join('\n\n') + (list.length ? '\n' : '');
}

// ---------- RIS ----------

const RIS_TYPES = { JOUR: 'article-journal', JFULL: 'article-journal', EJOUR: 'article-journal', ABST: 'article-journal', BOOK: 'book', EBOOK: 'book', EDBOOK: 'book', CHAP: 'chapter', ECHAP: 'chapter', NEWS: 'article-newspaper', MGZN: 'article-magazine', ELEC: 'webpage', WEB: 'webpage', BLOG: 'blog-post', RPRT: 'report', GOVDOC: 'report', THES: 'thesis', CONF: 'paper-conference', CPAPER: 'paper-conference', VIDEO: 'video', MPCT: 'film',
  COMP: 'software', DATA: 'dataset', CASE: 'legal-case', STAT: 'legislation', BILL: 'legislation', ART: 'artwork', ENCYC: 'entry-encyclopedia', DICT: 'entry-encyclopedia', SOUND: 'podcast', SLIDE: 'presentation', PCOMM: 'interview', ADVS: 'tv-episode' };
// "2019/05/24/", "2016///Spring", "2019".
const risDate = (v) => {
  const s = String(v || '').trim();
  const m = /^(\d{4})?\/(\d{1,2})?\/?(\d{1,2})?\/?(.*)$/.exec(s);
  if (m && (m[1] || m[2])) return date({ year: m[1], month: m[2], day: m[3], season: (m[4] || '').trim() }) || parseDate(s);
  return parseDate(s);
};
export function fromRis(input) {
  const lines = String(input ?? '').replace(/^\uFEFF/, '').split(/\r\n|\r|\n/);
  const records = [], skipped = [], notes = [];
  let cur = null, lastTag = '', startLine = 0;
  const finish = () => {
    if (!cur) return;
    const r = risRecord(cur, notes);
    if (!r.title && !r.author.length && !r.editor.length) skipped.push({ reason: 'No title and no author', near: (cur.TY?.[0] || '') + ' at line ' + (startLine + 1) });
    else if (records.length >= MAX_IMPORT) { if (records.length === MAX_IMPORT) skipped.push({ reason: 'Over ' + MAX_IMPORT + ' entries: the rest were left out', near: 'line ' + (startLine + 1) }); }
    else records.push(r);
    cur = null;
  };
  lines.forEach((line, n) => {
    const m = /^([A-Z][A-Z0-9])\s{1,2}-(?:\s(.*))?$/.exec(line) || /^([A-Z][A-Z0-9])\s*-\s+(.*)$/.exec(line);
    if (!m) {
      if (cur && lastTag && line.trim()) { const v = cur[lastTag]; v[v.length - 1] += ' ' + line.trim(); }
      return;
    }
    const tag = m[1], value = (m[2] || '').trim();
    if (tag === 'TY') { if (cur) { finish(); } cur = { TY: [value] }; startLine = n; lastTag = 'TY'; return; }
    if (tag === 'ER') { if (cur) finish(); else skipped.push({ reason: 'An ER line with no TY before it', near: 'line ' + (n + 1) }); lastTag = ''; return; }
    if (!cur) { skipped.push({ reason: 'A ' + tag + ' line outside any record', near: 'line ' + (n + 1) + ': ' + line.slice(0, 50) }); return; }
    (cur[tag] = cur[tag] || []).push(value);
    lastTag = tag;
  });
  finish();
  return { records, skipped, notes };
}
// Without a comma a RIS name is one name, such as an organisation (the format's own rule).
const risName = (v) => { const s = String(v).trim(); if (!s) return null; return s.includes(',') ? parseName(s) : { literal: s.replace(/^\{|\}$/g, '') }; };
function risRecord(f, notes) {
  const ty = (f.TY?.[0] || '').toUpperCase();
  let type = RIS_TYPES[ty];
  if (!type) { type = f.UR ? 'webpage' : 'book'; notes.push('RIS type ' + (ty || '(none)') + ' was read as a ' + (type === 'webpage' ? 'web page' : 'book') + '.'); }
  const g = (...tags) => { for (const t of tags) if (f[t]?.[0]) return f[t][0]; return ''; };
  const names = (...tags) => tags.flatMap((t) => f[t] || []).map(risName).filter(Boolean);
  // Our own type, when RIS's is only near it: "U1 - type:post".
  const own = (f.U1 || []).map((v) => /^type:(.+)$/.exec(v.trim())?.[1]).find((v) => TYPE_IDS.includes(v));
  if (own) type = own;
  // A3 is who directed a film or an episode, hosted a podcast or asked the questions; elsewhere it is an editor.
  const a3 = { film: 'director', 'tv-episode': 'director', podcast: 'host', interview: 'interviewer' }[type];
  const r = { type, author: names('AU', 'A1'), editor: names('A2', 'ED', ...(a3 ? [] : ['A3'])), translator: names('A4'), title: demarkup(g('TI', 'T1', 'CT')) };
  if (a3) r[a3] = names('A3');
  if (ty === 'PCOMM') r.personal = true;
  r.container = demarkup(g('T2', 'JF', 'JO', 'BT', 'JA', 'J2'));
  const j2 = g('J2', 'JA');
  if (j2 && j2 !== r.container) r.containerShort = j2;
  if (type === 'book' && r.container === r.title) delete r.container;
  r.publisher = g('PB'); r.place = g('CY', 'PP'); r.volume = g('VL'); r.issue = g('IS', 'CP'); r.edition = g('ET');
  const sp = g('SP'), ep = g('EP');
  r.pages = sp && ep ? sp + '-' + ep : sp;
  r.doi = g('DO', 'DI'); r.url = plainUrl(g('UR', 'L2', 'LK').split(/[;\s]+/)[0]);
  if (type === 'report') r.number = g('M1', 'SN', 'IS');
  else if (g('M1') && (type !== 'article-journal' || !sp && /^[A-Za-z]{0,3}\d[\w.-]{0,20}$/.test(g('M1')))) r.number = g('M1');
  // M3 is the kind of thesis, or the format of a video. Elsewhere exports put "Article" or even a DOI there.
  if (type === 'thesis') r.genre = g('M3'); else if (type === 'video' && g('M3') && !/^(?:doi:|10\.|https?:)/i.test(g('M3'))) r.medium = g('M3');
  if (!r.doi && /^(?:doi:\s*)?10\.\d{3,9}\//i.test(g('M3'))) r.doi = g('M3');
  r.shortTitle = g('ST'); r.note = g('RN');
  if (f.N1) r.annotation = f.N1.map(annotationOf).filter(Boolean).join('\n\n');
  const custom = { C1: 'prompt', C2: 'handle', C3: 'section', C4: 'court' };
  for (const [tag, k] of Object.entries(custom)) if (g(tag)) r[k] = g(tag);
  for (const v of f.U1 || []) { const m = /^(aichat|personal|squareyear|etal)$/i.exec(v.trim()); if (m) r[{ aichat: 'aiChat', personal: 'personal', squareyear: 'squareYear', etal: 'etal' }[m[1].toLowerCase()]] = true; }
  if (g('ID')) r.id = g('ID');
  if ((f.U1 || []).some((v) => /^keepcase$/i.test(v))) r.keepCase = true;
  const da = g('DA'), py = g('PY', 'Y1');
  // EndNote writes the year in PY and "May 24" in DA.
  const year = /\d{4}/.exec(py)?.[0];
  const whole = da && year && !/\d{4}/.test(da) ? parseDate(da.replace(/\/+$/, '') + ' ' + year) : null;
  r.issued = whole && !whole.literal ? whole : risDate(da && /\d{4}/.test(da) ? da : py || da);
  if (r.issued && py && !r.issued.year && /\d{4}/.test(py)) r.issued = risDate(py);
  if (g('Y2')) r.accessed = risDate(g('Y2'));
  return normalize(r);
}
const RIS_OUT = { 'article-journal': 'JOUR', 'article-newspaper': 'NEWS', 'article-magazine': 'MGZN', book: 'BOOK', chapter: 'CHAP', 'paper-conference': 'CPAPER', report: 'RPRT', thesis: 'THES', webpage: 'ELEC', video: 'VIDEO',
  software: 'COMP', dataset: 'DATA', 'legal-case': 'CASE', legislation: 'STAT', artwork: 'ART', 'entry-encyclopedia': 'ENCYC', 'blog-post': 'BLOG', podcast: 'SOUND', film: 'MPCT', 'tv-episode': 'ADVS', presentation: 'SLIDE', post: 'ELEC', preprint: 'UNPB', interview: 'GEN' };
const risPerson = (p) => p.literal ? p.literal : [[p.particle, p.family].filter(Boolean).join(' '), p.given || '', p.suffix || ''].filter((x, i) => x || i === 1).join(', ').replace(/,\s*$/, '') + (p.given || p.suffix ? '' : ',');
const ymd = (d) => [d.year || '', d.month ? String(d.month).padStart(2, '0') : '', d.day ? String(d.day).padStart(2, '0') : '', d.season || ''].join('/');
export function toRis(records) {
  return (records || []).map(normalize).map((r) => {
    const out = ['TY  - ' + (RIS_OUT[r.type] || 'GEN')];
    const put = (tag, v) => { if (v) out.push(tag + '  - ' + String(v).replace(/\s+/g, ' ')); };
    put('ID', r.id);
    for (const p of r.author) put('AU', risPerson(p));
    for (const p of r.editor) put('A2', risPerson(p));
    for (const p of r.translator) put('A4', risPerson(p));
    const a3 = { film: 'director', 'tv-episode': 'director', podcast: 'host', interview: 'interviewer' }[r.type];
    if (a3) for (const p of r[a3] || []) put('A3', risPerson(p));
    put('TI', r.title); put('T2', r.container); put('J2', r.containerShort); put('ST', r.shortTitle);
    const d = r.issued;
    if (d?.year) { put('PY', d.year); if (d.month || d.season) put('DA', ymd(d)); }
    else if (d?.literal) put('PY', d.literal);
    put('VL', r.volume); put('IS', r.issue); put('ET', r.edition);
    if (r.pages) { const m = /^\s*([^\s–—-]+)\s*(?:-{1,2}|–|—)\s*([^\s–—-]+)\s*$/.exec(r.pages); if (m) { put('SP', m[1]); put('EP', m[2]); } else put('SP', r.pages); }
    put('PB', r.publisher); put('CY', r.place); put('DO', cleanDoi(r.doi) || r.doi); put('UR', r.url);
    put('M1', r.number); put('M3', r.type === 'thesis' ? r.genre : r.medium);
    if (r.type !== 'thesis' && r.genre) put('M3', r.genre);
    if (r.accessed?.year) put('Y2', ymd(r.accessed));
    put('N1', r.annotation ? r.annotation.replace(/\n\n/g, '<br><br>') : ''); put('RN', r.note);
    put('C1', r.prompt); put('C2', r.handle); put('C3', r.section); put('C4', r.court);
    if (RIS_TYPES[RIS_OUT[r.type]] !== r.type || r.type === 'interview' && r.personal) put('U1', 'type:' + r.type);
    if (r.keepCase) put('U1', 'keepcase');
    for (const k of ['aiChat', 'personal', 'squareYear', 'etal']) if (r[k]) put('U1', k.toLowerCase());
    out.push('ER  - ');
    return out.join('\r\n');
  }).join('\r\n\r\n') + '\r\n';
}

// ---------- CSL-JSON ----------

const CSL_TYPES = { 'article-journal': 'article-journal', article: 'article-journal', 'article-newspaper': 'article-newspaper', 'article-magazine': 'article-magazine', book: 'book', chapter: 'chapter', 'entry-encyclopedia': 'entry-encyclopedia', 'entry-dictionary': 'entry-encyclopedia', entry: 'chapter', webpage: 'webpage', 'post-weblog': 'blog-post', post: 'post', report: 'report', thesis: 'thesis', 'paper-conference': 'paper-conference', motion_picture: 'film', broadcast: 'tv-episode', video: 'video', manuscript: 'report', pamphlet: 'book',
  software: 'software', dataset: 'dataset', legal_case: 'legal-case', legislation: 'legislation', bill: 'legislation', regulation: 'legislation', speech: 'presentation', graphic: 'artwork', interview: 'interview', personal_communication: 'interview', podcast: 'podcast' };
const CSL_OUT = { 'legal-case': 'legal_case', film: 'motion_picture', 'tv-episode': 'broadcast', presentation: 'speech', artwork: 'graphic', 'blog-post': 'post-weblog', preprint: 'article', podcast: 'broadcast' };
// CSL-JSON's own markup: <i> is italic, <span class="nocase"> keeps capitals.
// Crossref gives titles as a list of one; the first is the title.
const fromCslText = (s) => demarkup(Array.isArray(s) ? s.find((x) => typeof x === 'string' && x.trim()) : s);
const toCslText = (s) => { let out = '', open = false; const t = String(s || ''); for (let i = 0; i < t.length; i++) { const c = t[i]; if (c === '\\' && /[{}*]/.test(t[i + 1] || '')) { out += t[i + 1]; i++; continue; } if (c === '*' && (open || t.indexOf('*', i + 1) > 0)) { out += open ? '</i>' : '<i>'; open = !open; continue; } if (c === '{') { out += '<span class="nocase">'; continue; } if (c === '}') { out += '</span>'; continue; } out += c; } return out + (open ? '</i>' : ''); };
const cslDate = (d) => {
  if (!d || typeof d !== 'object') return typeof d === 'string' ? parseDate(d) : null;
  const parts = Array.isArray(d['date-parts']) && Array.isArray(d['date-parts'][0]) ? d['date-parts'][0] : null;
  const got = parts ? date({ year: parts[0], month: parts[1], day: parts[2], season: d.season, literal: '' }) : null;
  if (got) return got;
  if (d.raw) return parseDate(d.raw);
  if (d.literal) return parseDate(d.literal);
  return null;
};
export function fromCslJson(input) {
  const records = [], skipped = [], notes = [];
  let data;
  try { data = typeof input === 'string' ? JSON.parse(input.replace(/^\uFEFF/, '')) : input; }
  catch (error) { return { records, skipped: [{ reason: 'This is not valid JSON: ' + String(error.message || '').slice(0, 80), near: String(input).slice(0, 60) }], notes }; }
  const items = Array.isArray(data) ? data : Array.isArray(data?.items) ? data.items : Array.isArray(data?.references) ? data.references : data && typeof data === 'object' ? [data] : [];
  items.slice(0, MAX_IMPORT).forEach((item, n) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) { skipped.push({ reason: 'Not a reference', near: 'item ' + (n + 1) }); return; }
    let type = TYPE_IDS.includes(item.custom?.type) ? item.custom.type : CSL_TYPES[item.type];
    if (!type) { type = item.URL ? 'webpage' : 'book'; notes.push('Type “' + String(item.type || 'none').slice(0, 30) + '” (item ' + (n + 1) + ') was read as a ' + (type === 'webpage' ? 'web page' : 'book') + '.'); }
    const names = (v) => Array.isArray(v) ? v.map((p) => p && typeof p === 'object' ? (p.literal || (p.name && !p.family) ? { literal: fromCslText(p.literal || p.name) } : { ...p }) : typeof p === 'string' ? parseName(p) : null).filter(Boolean) : [];
    const r = normalize({
      type, id: typeof item.id === 'string' || typeof item.id === 'number' ? String(item.id) : undefined,
      author: names(item.author), editor: names(item.editor), translator: names(item.translator),
      title: fromCslText(item.title), shortTitle: fromCslText(item['title-short'] || item.shortTitle), container: fromCslText(item['container-title']),
      publisher: fromCslText(item.publisher), place: fromCslText(item['publisher-place'] || item['event-place']), volume: item.volume, issue: item.issue,
      pages: item.page, edition: item.edition || item.version, doi: item.DOI, url: typeof item.URL === 'string' ? item.URL : '', number: item.number || item['article-number'], genre: item.genre, medium: item.medium, note: item.custom?.note,
      issued: cslDate(item.issued) || cslDate(item.published) || cslDate(item['published-print']) || cslDate(item['published-online']), accessed: cslDate(item.accessed), keepCase: item.custom?.keepCase === true,
      containerShort: fromCslText(item['container-title-short'] || item.journalAbbreviation), annotation: annotationOf(item.annote) || annotationOf(item.note),
      director: names(item.director), host: names(item.host), producer: names(item['executive-producer'] || item.producer), interviewer: names(item.interviewer),
      section: item.section, court: item.authority, prompt: item.custom?.prompt, handle: item.custom?.handle,
      aiChat: item.custom?.aiChat === true, personal: item.custom?.personal === true || item.type === 'personal_communication', squareYear: item.custom?.squareYear === true, etal: item.custom?.etal === true,
    });
    if (!r.title && !r.author.length && !r.editor.length) { skipped.push({ reason: 'No title and no author', near: 'item ' + (n + 1) }); return; }
    records.push(r);
  });
  if (items.length > MAX_IMPORT) skipped.push({ reason: 'Over ' + MAX_IMPORT + ' entries: the rest were left out', near: 'item ' + (MAX_IMPORT + 1) });
  return { records, skipped, notes };
}
const cslName = (p) => p.literal ? { literal: p.literal } : { family: p.family, ...(p.given ? { given: p.given } : {}), ...(p.particle ? { 'non-dropping-particle': p.particle } : {}), ...(p.suffix ? { suffix: p.suffix } : {}) };
const cslDateOut = (d) => !d ? undefined : d.year ? { 'date-parts': [[d.year, ...(d.month ? [d.month] : []), ...(d.month && d.day ? [d.day] : [])]], ...(d.season ? { season: d.season } : {}) } : d.literal ? { literal: d.literal } : undefined;
export function toCslJson(records) {
  const list = (records || []).map(normalize), keys = bibKeys(list);
  return JSON.stringify(list.map((r, k) => {
    const o = { id: r.id || keys[k], type: CSL_OUT[r.type] || r.type };
    const roles = { author: 'author', editor: 'editor', translator: 'translator', director: 'director', host: 'host', producer: 'executive-producer', interviewer: 'interviewer' };
    for (const [role, csl] of Object.entries(roles)) if (r[role]?.length) o[csl] = r[role].map(cslName);
    const put = (name, v) => { if (v) o[name] = v; };
    put('title', toCslText(r.title)); put('title-short', toCslText(r.shortTitle)); put('container-title', toCslText(r.container));
    put('publisher', r.publisher); put('publisher-place', r.place); put('volume', r.volume); put('issue', r.issue); put('page', r.pages); put('edition', r.edition);
    put('DOI', cleanDoi(r.doi) || r.doi); put('URL', r.url); put('number', r.number); put('genre', r.genre); put('medium', r.medium); put('note', r.annotation);
    put('container-title-short', r.containerShort); put('section', r.section); put('authority', r.court);
    put('issued', cslDateOut(r.issued)); put('accessed', cslDateOut(r.accessed));
    // What CSL has no variable for travels in "custom", and so does our type when CSL's is only near it.
    const custom = {};
    if (r.keepCase) custom.keepCase = true;
    if (CSL_OUT[r.type]) custom.type = r.type;
    for (const k of ['note', 'prompt', 'handle']) if (r[k]) custom[k] = r[k];
    for (const k of ['aiChat', 'personal', 'squareYear', 'etal']) if (r[k]) custom[k] = true;
    if (Object.keys(custom).length) o.custom = custom;
    return o;
  }), null, 2);
}

// ---------- EndNote tagged (.enw) ----------

const ENW_TYPES = { 'journal article': 'article-journal', 'electronic article': 'article-journal', book: 'book', 'edited book': 'book', 'electronic book': 'book', 'book section': 'chapter', 'electronic book section': 'chapter', 'encyclopedia article': 'entry-encyclopedia', 'dictionary entry': 'entry-encyclopedia', 'conference paper': 'paper-conference', 'conference proceedings': 'paper-conference', thesis: 'thesis', report: 'report', 'government document': 'report', manuscript: 'report', 'web page': 'webpage', blog: 'blog-post', 'online database': 'webpage', 'newspaper article': 'article-newspaper', 'magazine article': 'article-magazine', 'film or broadcast': 'film', 'audiovisual material': 'video',
  'computer program': 'software', dataset: 'dataset', case: 'legal-case', statute: 'legislation', bill: 'legislation', artwork: 'artwork', interview: 'interview', podcast: 'podcast', 'personal communication': 'interview' };
// EndNote writes an organisation with a comma at the end ("World Health Organization,").
const enwName = (v) => { const s = String(v).trim(); if (!s) return null; return /,$/.test(s) ? { literal: s.replace(/,+$/, '').trim() } : parseName(s); };
// Lines of "%T Title" (EndNote) or "TI  - Title" (MEDLINE): { tag: [values] } per record. `start` names the tag that opens one.
function taggedRecords(input, line, start, cont) {
  const out = [];
  let cur = null, last = '';
  for (const raw of String(input ?? '').replace(/^\uFEFF/, '').split(/\r\n|\r|\n/).slice(0, 2_000_000)) {
    const m = line.exec(raw);
    if (!m) {
      if (!raw.trim()) { if (cur && start === 'PMID') last = ''; continue; }
      if (cur && last && cont.test(raw)) { const v = cur[last]; v[v.length - 1] += ' ' + raw.trim(); }
      continue;
    }
    const tag = m[1], value = (m[2] || '').trim();
    if (tag === start) { cur = { [tag]: [value] }; out.push(cur); last = tag; continue; }
    if (!cur) { cur = {}; out.push(cur); }
    (cur[tag] = cur[tag] || []).push(value);
    last = tag;
  }
  return out;
}
const pick = (f) => (...tags) => { for (const t of tags) if (f[t]?.[0]) return f[t][0]; return ''; };
function collect(list, make) {
  const records = [], skipped = [], notes = [];
  list.forEach((f, n) => {
    const r = make(f, notes);
    if (!r.title && !r.author.length && !r.editor.length) skipped.push({ reason: 'No title and no author', near: 'entry ' + (n + 1) });
    else if (records.length < MAX_IMPORT) records.push(r);
  });
  return { records, skipped, notes };
}
export function fromEndnote(input) {
  return collect(taggedRecords(input, /^%([0-9A-Z@!#$&()*+^>~\]])\s?(.*)$/, '0', /^\s*[^%\s]/), (f, notes) => {
    const g = pick(f);
    const kind = g('0').toLowerCase();
    let type = ENW_TYPES[kind];
    if (!type) { type = g('U') && !g('J', 'B') ? 'webpage' : g('J') ? 'article-journal' : 'book'; notes.push('EndNote type ' + (g('0') || '(none)') + ' was read as ' + (type === 'webpage' ? 'a web page' : type === 'article-journal' ? 'an article' : 'a book') + '.'); }
    const names = (t) => (f[t] || []).flatMap((v) => /;/.test(v) ? v.split(/\s*;\s*/) : [v]).map(enwName).filter(Boolean);
    const r = { type, author: names('A'), editor: names('E'), translator: names('H'), title: demarkup(g('T')) };
    if (kind === 'edited book' && !r.author.length && !r.editor.length) r.editor = names('A');
    r.container = demarkup(type === 'article-journal' || type === 'article-newspaper' || type === 'article-magazine' ? g('J', 'B') : type === 'book' || type === 'thesis' || type === 'report' ? '' : g('B', 'J'));
    if (type === 'report' || type === 'book') { const series = g('S', 'B'); if (series && series !== r.title && type === 'report') r.container = series; }
    r.publisher = g('I'); r.place = g('C'); r.volume = g('V'); r.issue = g('N'); r.pages = g('P'); r.edition = g('7');
    r.doi = g('R'); r.url = plainUrl(g('U').split(/[;\s]+/)[0]);
    if (type === 'thesis') r.genre = g('9'); else if (type === 'video') r.medium = g('9');
    if (type === 'report') r.number = g('N', 'M');
    if (type === 'report') delete r.issue;
    r.shortTitle = g('!'); r.note = g('Z');
    if (kind === 'personal communication') r.personal = true;
    if (g('F')) r.id = g('F');
    const year = /\d{4}/.exec(g('D'))?.[0], day = g('8');
    const whole = day && year && !/\d{4}/.test(day) ? parseDate(day + ' ' + year) : day && /\d{4}/.test(day) ? parseDate(day) : null;
    r.issued = whole && !whole.literal ? whole : g('D') ? parseDate(g('D')) : null;
    return normalize(r);
  });
}

// ---------- PubMed / MEDLINE (.nbib) ----------

const MEDLINE_MONTH = /^(\d{4})(?:\s+([A-Za-z]{3,9})(?:[-/][A-Za-z]{3,9})?(?:\s+(\d{1,2}))?)?/;
// "436-44" means 436-444.
export function medlinePages(pg) {
  const m = /^\s*([A-Za-z]?)(\d+)\s*-\s*([A-Za-z]?)(\d+)\s*$/.exec(String(pg || ''));
  if (!m) return String(pg || '').trim();
  const end = m[4].length < m[2].length ? m[2].slice(0, m[2].length - m[4].length) + m[4] : m[4];
  return m[1] + m[2] + '-' + (m[3] || m[1]) + end;
}
export function fromNbib(input) {
  return collect(taggedRecords(input, /^([A-Z]{2,4})\s{0,3}- ?(.*)$/, 'PMID', /^\s{2,}\S/), (f) => {
    const g = pick(f);
    const types = (f.PT || []).map((t) => t.toLowerCase());
    const book = g('BTI');
    const type = book ? (g('TI') && g('TI') !== book ? 'chapter' : 'book') : types.some((t) => /^(?:book|monograph)$/.test(t)) ? 'book' : types.includes('preprint') ? 'report' : 'article-journal';
    const full = (f.FAU || []).map((v) => parseName(v)).filter(Boolean);
    // "LeCun Y": family name, then initials.
    const short = (f.AU || []).map((v) => { const m = /^(.+?)\s+([A-Z]{1,4})$/.exec(v.trim()); return m ? { family: m[1], given: m[2].split('').map((c) => c + '.').join(' ') } : parseName(v); }).filter(Boolean);
    const author = (full.length >= short.length ? full : short).concat((f.CN || []).map((v) => ({ literal: v })));
    const editor = (f.FED || []).map((v) => parseName(v)).filter(Boolean);
    const clip = (t) => demarkup(t).replace(/(?<![A-Z]|\b(?:al|vs|etc|eds?|no|vol|spp?))\.$/, '');
    const r = { type, author, editor, translator: [], title: clip(type === 'book' ? book || g('TI') : g('TI', 'TT')) };
    if (type === 'chapter') r.container = clip(book);
    else if (type === 'article-journal') r.container = g('JT', 'TA');
    else if (type === 'report') { r.genre = 'Preprint'; r.publisher = g('JT', 'TA'); }
    if (type === 'book' || type === 'chapter') { r.publisher = g('PB'); r.place = g('PL'); r.edition = g('EN'); }
    r.volume = g('VI'); r.issue = g('IP');
    const pg = g('PG');
    if (/^e\w+$/i.test(pg) && type === 'article-journal') r.number = pg; else r.pages = medlinePages(pg);
    const ids = [...(f.LID || []), ...(f.AID || [])];
    const doi = ids.find((v) => /\[doi\]\s*$/i.test(v));
    if (doi) r.doi = doi.replace(/\s*\[doi\]\s*$/i, '');
    const d = MEDLINE_MONTH.exec(g('DP'));
    if (d) r.issued = date({ year: d[1], month: d[2], day: d[3] }) || { year: +d[1] };
    if (d && d[2] && !monthNumber(d[2]) && /^(spring|summer|autumn|fall|winter)$/i.test(d[2])) r.issued = { year: +d[1], season: d[2][0].toUpperCase() + d[2].slice(1).toLowerCase() };
    if (g('PMID')) r.id = 'pmid' + g('PMID').replace(/\D/g, '');
    return normalize(r);
  });
}

// ---------- Which one is it ----------

export function detect(text) {
  const s = String(text ?? '').replace(/^\uFEFF/, '').trimStart();
  if (!s) return null;
  if (/^[[{]/.test(s)) { try { JSON.parse(s); return 'csl'; } catch { if (!/^\s*@/m.test(s)) return 'csl'; } }
  if (/^\s*TY\s{1,2}-/m.test(s)) return 'ris';
  if (/^\s*@\s*[A-Za-z]+\s*[{(]/m.test(s)) return 'bibtex';
  if (/^%0 \S/m.test(s) && /^%[AT] \S/m.test(s)) return 'endnote';
  if (/^PMID-\s*\d+/m.test(s)) return 'nbib';
  return null;
}
// Reads whatever was pasted or dropped. `name` (a file name) helps when the text alone can't tell.
export function importText(text, name = '', { html } = {}) {
  const ext = String(name).split('.').pop().toLowerCase();
  const kind = detect(text) || (ext === 'bib' ? 'bibtex' : ext === 'ris' ? 'ris' : ext === 'json' ? 'csl' : ext === 'enw' ? 'endnote' : ext === 'nbib' ? 'nbib' : null);
  // Plain references typed in any style: one per entry, each with the fields the reader guessed at marked to check.
  if (!kind && looksLikeReferences(text)) {
    const got = parseReferences(text, { html });
    const records = got.records.slice(0, MAX_IMPORT).map((r, i) => got.unsure[i]?.length ? normalize({ ...r, check: got.unsure[i] }) : r);
    return { kind: 'text', records, skipped: got.skipped.map((s) => ({ reason: s.why, near: s.text.slice(0, 60) })), notes: [] };
  }
  if (!kind) return { kind: null, records: [], skipped: [], notes: [] };
  const got = kind === 'bibtex' ? fromBibtex(text) : kind === 'ris' ? fromRis(text) : kind === 'endnote' ? fromEndnote(text) : kind === 'nbib' ? fromNbib(text) : fromCslJson(text);
  return { kind, ...got };
}
