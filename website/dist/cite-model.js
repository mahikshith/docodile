// The reference record behind the citation generator, and the rules that are
// the same in every style: reading names, initials, sentence and title case,
// page ranges, DOIs, sorting and the a/b/c that tells two works apart.
// Pure functions, no DOM. Nothing here guesses a fact: a missing field stays
// missing and each style decides what to print for it.

export const TYPES = [
  { id: 'book', name: 'Book', group: 'Written' }, { id: 'chapter', name: 'Chapter in a book', group: 'Written' }, { id: 'article-journal', name: 'Journal article', group: 'Written' },
  { id: 'article-newspaper', name: 'Newspaper article', group: 'Written' }, { id: 'article-magazine', name: 'Magazine article', group: 'Written' }, { id: 'webpage', name: 'Web page', group: 'Online' },
  { id: 'report', name: 'Report', group: 'Written' }, { id: 'thesis', name: 'Thesis or dissertation', group: 'Written' }, { id: 'paper-conference', name: 'Conference paper', group: 'Written' }, { id: 'video', name: 'Video', group: 'Audio and video' },
  { id: 'entry-encyclopedia', name: 'Encyclopedia or dictionary entry', group: 'Written' }, { id: 'preprint', name: 'Preprint', group: 'Written' },
  { id: 'blog-post', name: 'Blog post', group: 'Online' }, { id: 'post', name: 'Social media post', group: 'Online' },
  { id: 'podcast', name: 'Podcast episode', group: 'Audio and video' }, { id: 'film', name: 'Film', group: 'Audio and video' }, { id: 'tv-episode', name: 'TV episode', group: 'Audio and video' },
  { id: 'legal-case', name: 'Court case', group: 'Law' }, { id: 'legislation', name: 'Act or statute', group: 'Law' },
  { id: 'software', name: 'Software, app or AI chat', group: 'Other' }, { id: 'dataset', name: 'Data set', group: 'Other' }, { id: 'presentation', name: 'Presentation or lecture', group: 'Other' },
  { id: 'artwork', name: 'Artwork or image', group: 'Other' }, { id: 'interview', name: 'Interview', group: 'Other' },
];
export const TYPE_GROUPS = ['Written', 'Online', 'Audio and video', 'Law', 'Other'];
export const TYPE_IDS = TYPES.map((t) => t.id);
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const SEASONS = ['Spring', 'Summer', 'Autumn', 'Winter', 'Fall'];
const NAME_ROLES = ['author', 'editor', 'translator'];
// People in other roles, kept only when there are some: who directed a film or an episode, hosted a podcast, produced a series, asked the questions.
export const MORE_ROLES = ['director', 'host', 'producer', 'interviewer'];
const TEXT_FIELDS = ['title', 'shortTitle', 'container', 'containerShort', 'publisher', 'place', 'volume', 'issue', 'pages', 'edition', 'doi', 'url', 'number', 'genre', 'medium', 'note', 'prompt', 'handle', 'section', 'court'];
const FLAGS = ['keepCase', 'aiChat', 'personal', 'squareYear', 'etal'];
export const MAX_ANNOTATION = 5000;
const MAX_TEXT = 4000, MAX_NAMES = 500;
export const CHECK_FIELDS = ['author', 'title', 'container', 'publisher', 'year', 'type', 'editor', 'pages', 'volume', 'issue'];

const str = (v, max = MAX_TEXT) => typeof v === 'string' ? v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/\s+/g, ' ').trim().slice(0, max) : typeof v === 'number' && Number.isFinite(v) ? String(v) : '';
const obj = (v) => v && typeof v === 'object' && !Array.isArray(v) ? v : null;

// ---------- Names ----------

// Lowercase words that belong to a family name but come before it.
export const PARTICLES = ['van', 'von', 'de', 'del', 'della', 'dei', 'degli', 'di', 'da', 'dal', 'la', 'le', 'du', 'des', 'der', 'den', 'dos', 'das', 'do', 'bin', 'binti', 'bint', 'ibn', 'ben', 'ter', 'ten', 'op', 'het', 'zu', 'af', 'av', 'al', 'el', 'y'];
const SUFFIX = /^(jr\.?|sr\.?|jnr\.?|snr\.?|ii|iii|iv|v|vi|2nd|3rd)$/i;
const isParticle = (w) => /^\p{Ll}/u.test(w) && (PARTICLES.includes(w.toLowerCase()) || /^(al|el|d|l)['’-]$/.test(w));
// "al-Rashid", "d’Alembert": a prefix written onto the name.
const splitPrefix = (family) => { const m = /^(al-|el-|d['’]|l['’])(\p{Lu}.*)$/u.exec(family); return m ? { particle: m[1], family: m[2] } : { particle: '', family }; };
const fixSuffix = (s) => { const t = s.replace(/\.$/, ''); return /^(jr|sr|jnr|snr)$/i.test(t) ? t[0].toUpperCase() + t.slice(1).toLowerCase() + '.' : t.toUpperCase().replace(/(\d)(ND|RD)$/, (_, d, x) => d + x.toLowerCase()); };

export function person(p) {
  const o = obj(p);
  if (!o) return null;
  if (str(o.literal)) return { literal: str(o.literal, 600) };
  const out = { family: str(o.family, 300), given: str(o.given, 300) };
  // CSL's two particle fields come in as one.
  const particle = str(o.particle, 60) || [str(o['non-dropping-particle'], 60), str(o['dropping-particle'], 60)].filter(Boolean).join(' ');
  if (particle) out.particle = particle;
  if (str(o.suffix, 30)) out.suffix = str(o.suffix, 30);
  if (!out.family && !out.given) return null;
  if (!out.family) { out.family = out.given; out.given = ''; }
  return out;
}

// Reads a name as people type it. An organisation is only ever one the user
// marked: wrapped in {braces} or passed with { organisation: true }.
export function parseName(text, { organisation = false } = {}) {
  let s = str(text, 600);
  if (!s) return null;
  if (/^\{.*\}$/.test(s)) return { literal: s.slice(1, -1).trim() || s };
  if (organisation) return { literal: s.replace(/^\{|\}$/g, '') };
  s = s.replace(/[{}]/g, '');
  const out = (family, given, particle = '', suffix = '') => {
    const pre = particle ? { particle, family } : splitPrefix(family);
    return { family: pre.family, given: given.trim(), ...(pre.particle ? { particle: pre.particle } : {}), ...(suffix ? { suffix: fixSuffix(suffix) } : {}) };
  };
  if (s.includes(',')) {
    const parts = s.split(',').map((p) => p.trim()).filter(Boolean);
    if (!parts.length) return null;
    // "John Smith, Jr.": a whole name and its suffix.
    if (parts.length === 2 && SUFFIX.test(parts[1]) && parts[0].includes(' ')) { const back = parseName(parts[0]); return back && !back.literal ? { ...back, suffix: fixSuffix(parts[1]) } : back; }
    let [fam, a = '', b = ''] = parts, suffix = '', given = a;
    if (parts.length >= 3) { if (SUFFIX.test(a)) { suffix = a; given = parts.slice(2).join(' '); } else if (SUFFIX.test(b)) { suffix = b; } else given = parts.slice(1).join(' '); }
    else if (SUFFIX.test(a)) { suffix = a; given = ''; }
    // "von Last, First": the lowercase words before the family name are its particle.
    const words = fam.split(' ');
    let k = 0;
    while (k < words.length - 1 && isParticle(words[k])) k++;
    if (!given && !suffix && words.length === 1) return { family: fam, given: '' };
    return out(words.slice(k).join(' '), given, words.slice(0, k).join(' '), suffix);
  }
  const words = s.split(' ');
  let suffix = '';
  if (words.length > 1 && SUFFIX.test(words[words.length - 1]) && !(words.length === 2 && /^v$/i.test(words[1]))) suffix = words.pop();
  if (words.length === 1) return { family: words[0], given: '', ...(suffix ? { suffix: fixSuffix(suffix) } : {}) };
  // Irish and Scots prefixes written with a capital stay with the family name: "Dara Ó Briain".
  const gael = words.length > 2 && /^(Ó|O’|Ní|Nic|Mac|Mc|Ua|Uí|Bean)$/u.test(words[words.length - 2]);
  if (gael) return out(words.slice(-2).join(' '), words.slice(0, -2).join(' '), '', suffix);
  // "Given von Family": the given names are the words before the first particle.
  let start = words.findIndex((w, i) => i > 0 && i < words.length - 1 && isParticle(w));
  if (start < 0) return out(words[words.length - 1], words.slice(0, -1).join(' '), '', suffix);
  let end = start;
  while (end < words.length - 1 && isParticle(words[end])) end++;
  return out(words.slice(end).join(' '), words.slice(0, start).join(' '), words.slice(start, end).join(' '), suffix);
}

// "A. Author and B. Author", "Smith, J.; Jones, K.": several names in one box.
export function splitNames(text) {
  const s = str(text, 20000);
  if (!s) return [];
  let parts = s.split(/\s*;\s*|\s+(?:and|&)\s+|\s*\n\s*/i).filter(Boolean);
  // "Smith, J., Jones, K., & Lee, M.": pairs separated by commas.
  if (parts.length === 1 || parts.some((p) => (p.match(/,/g) || []).length > 1) || (parts.some((p) => p.includes(',')) && !parts[parts.length - 1].includes(','))) {
    parts = parts.flatMap((p) => {
      const bits = p.split(/\s*,\s*/).filter(Boolean);
      if (bits.length >= 4 && bits.length % 2 === 0 && bits.every((b, i) => i % 2 === 0 ? /\p{L}{2}/u.test(b) : /^(\p{Lu}\.?[\s-]*)+$/u.test(b))) {
        const pairs = []; for (let i = 0; i < bits.length; i += 2) pairs.push(bits[i] + ', ' + bits[i + 1]); return pairs;
      }
      // "Ada Lovelace, Alan M. Turing, Grace Hopper": three or more whole names with commas between them.
      // (Two could be one name turned round, "García Márquez, Gabriel José", so two are left alone.)
      // With an "and" before a last name that is not turned round ("Ada Lovelace, Alan Turing and Grace Hopper"), two are a list too.
      const plainLast = parts.length > 1 && !parts[parts.length - 1].includes(',');
      if (bits.length >= (plainLast ? 2 : 3) && bits.every((b) => /^\p{L}[\p{L}.'’-]*(\s+\p{L}[\p{L}.'’-]*)+$/u.test(b) && !/^(jr|sr|ii|iii|iv)\.?$/i.test(b))) return bits;
      return [p];
    });
  }
  // "and others", "et al.": more authors than are listed, never an author called "others".
  return parts.map((p) => p.replace(/^(?:and|&)\s+/i, '')).filter((p) => !/^(?:others|et\.?\s*al\.?|and others)$/i.test(p.trim())).map((p) => parseName(p)).filter(Boolean);
}
// Says whether a box of names ends with "and others" or "et al.".
export const hasEtal = (text) => /(?:^|[\s,;])(?:and\s+others|et\.?\s*al\.?)\s*$/i.test(String(text ?? '').trim());

const firstLetter = (w) => { const m = /\p{L}/u.exec(w); return m ? m[0].toLocaleUpperCase() : ''; };
// "Jean-Paul" → "J.-P.", "J. K." and "JK" stay "J. K.", "Мария" → "М.". `spaced: false` gives "J.K." (Harvard).
export function initials(given, { spaced = true } = {}) {
  const out = [];
  for (const word of str(given).split(/\s+/).filter(Boolean)) {
    if (isParticle(word)) { out.push(word); continue; }   // "Miguel de" → "M. de"
    if (/^\p{Lu}{2,3}$/u.test(word)) { out.push(...Array.from(word).map((c) => c + '.')); continue; }
    if (/^(\p{Lu}\.){2,}$/u.test(word)) { out.push(...word.split('.').filter(Boolean).map((c) => c + '.')); continue; }
    const pieces = word.split('-').filter(Boolean).map((part) => firstLetter(part)).filter(Boolean);
    if (pieces.length) out.push(pieces.map((c) => c + '.').join('-'));
  }
  return out.join(spaced ? ' ' : '');
}
// The family name as printed: particle, name.
export const familyOf = (p) => !p ? '' : p.literal ? p.literal : (p.particle ? p.particle + (/[-'’]$/.test(p.particle) ? '' : ' ') : '') + (p.family || '');

// ---------- Titles ----------

const WORD = /(?:\p{Lu}\.){2,}|[\p{L}\p{M}\p{N}]+(?:['’\-][\p{L}\p{M}\p{N}]+)*/gu;
const MINOR_COMMON = ['a', 'an', 'the', 'and', 'but', 'or', 'nor', 'for', 'so', 'yet', 'as', 'if'];
const SHORT_PREPS = ['as', 'at', 'by', 'for', 'in', 'of', 'off', 'on', 'per', 'to', 'up', 'via'];
const ALL_PREPS = [...SHORT_PREPS, 'about', 'above', 'across', 'after', 'against', 'along', 'amid', 'among', 'around', 'before', 'behind', 'below', 'beneath', 'beside', 'besides', 'between', 'beyond', 'despite', 'during', 'except', 'from', 'into', 'like', 'near', 'onto', 'outside', 'over', 'past', 'since', 'than', 'through', 'throughout', 'till', 'toward', 'towards', 'under', 'underneath', 'unlike', 'until', 'upon', 'with', 'within', 'without'];
// APA: minor words are articles, short conjunctions and prepositions of three letters or fewer. MLA and Chicago lowercase every preposition.
const MINOR = { apa: new Set([...MINOR_COMMON, ...SHORT_PREPS]), mla: new Set([...MINOR_COMMON, ...ALL_PREPS]), chicago: new Set([...MINOR_COMMON.filter((w) => w !== 'so' && w !== 'yet' && w !== 'if'), ...ALL_PREPS]) };
// A word typed with a capital inside (iPhone, NASA, McDonald, B12) is kept; each part of a hyphenated word is looked at on its own.
const innerCap = (w) => /\p{Lu}/u.test(Array.from(w).slice(1).join('').replace(/^['’]/, '')) || /\p{Lu}.*\p{N}|\p{N}.*\p{Lu}/u.test(w);
const hasInnerCap = (w) => w.split('-').some(innerCap);
const capFirst = (w) => { if (/^\p{N}/u.test(w)) return w; const chars = Array.from(w); const i = chars.findIndex((c) => /\p{L}/u.test(c)); if (i < 0) return w; chars[i] = chars[i].toLocaleUpperCase(); return chars.join(''); };

// Walks a title, giving each word (outside braces) to `change(word, { first, afterBreak, last })`.
// Braces protect what is inside and are removed. A colon, question mark, exclamation mark or dash starts a subtitle.
function recase(title, change) {
  const s = String(title ?? '');
  const tokens = [];   // { text, word: bool, locked: bool }
  let i = 0, plain = '';
  const flushPlain = () => { if (!plain) return; let at = 0; for (const m of plain.matchAll(WORD)) { if (m.index > at) tokens.push({ text: plain.slice(at, m.index) }); tokens.push({ text: m[0], word: true }); at = m.index + m[0].length; } if (at < plain.length) tokens.push({ text: plain.slice(at) }); plain = ''; };
  while (i < s.length) {
    if (s[i] === '\\' && (s[i + 1] === '{' || s[i + 1] === '}' || s[i + 1] === '*')) { plain += s.slice(i, i + 2); i += 2; continue; }
    if (s[i] === '{') {
      let depth = 0, j = i;
      for (; j < s.length; j++) { if (s[j] === '{') depth++; else if (s[j] === '}' && --depth === 0) break; }
      if (j >= s.length) { i++; continue; } // an unclosed brace is dropped
      flushPlain();
      tokens.push({ text: s.slice(i + 1, j).replace(/[{}]/g, ''), word: true, locked: true });
      i = j + 1; continue;
    }
    if (s[i] === '}') { i++; continue; }
    plain += s[i++];
  }
  flushPlain();
  const words = tokens.filter((t) => t.word);
  let first = true, afterBreak = false, lastWord = words[words.length - 1];
  for (const t of tokens) {
    if (!t.word) { if (/[:?!—–]|\s-\s|^-\s|\s-$/.test(t.text) && !first) afterBreak = true; continue; }
    if (!t.locked) t.text = change(t.text, { first, afterBreak, last: t === lastWord });
    first = false; afterBreak = false;
  }
  return tokens.map((t) => t.text).join('').replace(/\\([{}])/g, '$1');
}
// A title typed all in capitals is shouting, not a list of acronyms.
const shouting = (s) => { const letters = String(s).replace(/\{[^}]*\}/g, '').replace(/[^\p{L}]/gu, ''); return letters.length > 3 && !/\p{Ll}/u.test(letters) && /\p{Lu}/u.test(letters); };
const lowerOutsideBraces = (s) => String(s).replace(/(\{[^}]*\})|([^{}]+)/g, (m, braced, text) => braced || text.toLocaleLowerCase());

// Was the title typed in title case? Then its capitals are the style of the page it was copied from, and sentence
// case lowers them. A title already typed in sentence case keeps the capitals it has left: they are names (Rome, Paris).
// The test: every major word after the first one starts with a capital.
const untouchable = (w) => hasInnerCap(w) || /^(\p{Lu}\.){2,}$/u.test(w) || w === 'I' || /^I['’]/.test(w) || (/^\p{Lu}$/u.test(w) && w !== 'A');
function typedInTitleCase(s) {
  let major = 0, capped = 0;
  recase(s, (w, { first, afterBreak }) => {
    if (!first && !afterBreak && !untouchable(w) && !MINOR.mla.has(w.toLocaleLowerCase()) && /^\p{L}/u.test(w)) { major++; if (/^\p{Lu}/u.test(w)) capped++; }
    return w;
  });
  return major === capped;
}
// `lowered`, when given, collects the words that lost a capital and are not small words: the ones that may be names.
export function sentenceCase(title, lowered = null) {
  let s = String(title ?? '');
  const loud = shouting(s);
  if (loud) s = lowerOutsideBraces(s);
  const asTitle = loud || typedInTitleCase(s);
  return recase(s, (w, { first, afterBreak }) => {
    if (untouchable(w)) return w;
    if (!asTitle) return first || afterBreak ? capFirst(w) : w;
    const lower = w.toLocaleLowerCase();
    if (first || afterBreak) return capFirst(lower);
    if (lowered && lower !== w && !MINOR.mla.has(lower) && !lowered.includes(w)) lowered.push(w);
    return lower;
  });
}
// The words of a title that sentence case would print without their capital.
export function loweredWords(title) { const out = []; sentenceCase(title, out); return out; }
// Puts {braces} round every free-standing copy of a word in a title, so its capital is kept.
export function protectWord(title, word) {
  const s = String(title ?? '');
  let out = '', depth = 0, i = 0;
  const isLetter = (c) => !!c && /[\p{L}\p{M}\p{N}]/u.test(c);
  while (i < s.length) {
    if (s[i] === '\\' && i + 1 < s.length) { out += s.slice(i, i + 2); i += 2; continue; }
    if (s[i] === '{') depth++; else if (s[i] === '}') depth = Math.max(0, depth - 1);
    if (!depth && s.startsWith(word, i) && !isLetter(s[i - 1]) && !isLetter(s[i + word.length])) { out += '{' + word + '}'; i += word.length; continue; }
    out += s[i++];
  }
  return out;
}
export function titleCase(title, rules = 'apa') {
  let s = String(title ?? '');
  if (shouting(s)) s = lowerOutsideBraces(s);
  const minor = MINOR[rules] || MINOR.apa;
  return recase(s, (w, { first, afterBreak, last }) => {
    if (hasInnerCap(w) || /^(\p{Lu}\.){2,}$/u.test(w)) return w;
    const lower = w.toLocaleLowerCase();
    if (!first && !afterBreak && !last && minor.has(lower)) return lower;
    // Hyphenated words: each major part gets a capital (APA), a short minor part after the hyphen stays small.
    return w.split('-').map((part, k) => k && minor.has(part.toLocaleLowerCase()) ? part.toLocaleLowerCase() : capFirst(part)).join('-');
  });
}
// Braces are a typing aid only; they never print.
export const unbrace = (s) => String(s ?? '').replace(/\\([{}])/g, '\u0000$1').replace(/[{}]/g, '').replace(/\u0000/g, '');

// ---------- Pages, editions, DOIs ----------

const ROMAN = /^[ivxlcdm]+$/i;
// Splits "12-15", "12–15", "12 to 15", "S12-S15". Returns { from, to } or { single } or { text } (anything else, kept).
export function pageParts(pages) {
  const s = str(pages, 200);
  if (!s) return null;
  const m = /^([A-Za-z]{0,3}\d+[A-Za-z]?|[ivxlcdm]+)\s*(?:-{1,2}|–|—|\s+to\s+)\s*([A-Za-z]{0,3}\d+[A-Za-z]?|[ivxlcdm]+)$/i.exec(s);
  if (m) return { from: m[1], to: m[2] };
  if (/^([A-Za-z]{0,3}\d+[A-Za-z]?|[ivxlcdm]+)$/i.test(s)) return /^e\d{3,}$/i.test(s) ? { article: s } : { single: s };
  return { text: s };
}
// Chicago 9.64: the second number of a range keeps only what changes, by these steps.
function chicagoSecond(a, b) {
  const x = +a, y = +b;
  if (x < 100 || x % 100 === 0 || b.length !== a.length) return b;
  const rest = x % 100;
  if (rest < 10) { let k = b.length; while (k > 1 && a.slice(0, a.length - k + 1) === b.slice(0, b.length - k + 1)) k--; return b.slice(b.length - k); }
  let keep = 2; while (keep < b.length && a.slice(0, a.length - keep) !== b.slice(0, b.length - keep)) keep++;
  return b.slice(b.length - keep);
}
// MLA: numbers past 99 keep the last two digits of the second number, or more when needed (115-29, 1198-202).
function mlaSecond(a, b) {
  const x = +a;
  if (x < 100 || b.length !== a.length) return b;
  let keep = 2; while (keep < b.length && a.slice(0, a.length - keep) !== b.slice(0, b.length - keep)) keep++;
  return b.slice(b.length - keep);
}
// A page range for a style: `dash` is '–' or '-', `abbreviate` is 'chicago', 'mla' or ''. Non-numbers are kept as typed.
export function formatPages(pages, { dash = '–', abbreviate = '' } = {}) {
  const p = pageParts(pages);
  if (!p) return '';
  if (p.text) return p.text.replace(/(\d)\s*-{1,2}\s*(\d)/g, '$1' + dash + '$2');
  if (p.single || p.article) return p.single || p.article;
  let to = p.to;
  if (/^\d+$/.test(p.from) && /^\d+$/.test(p.to) && +p.to > +p.from) to = abbreviate === 'chicago' ? chicagoSecond(p.from, p.to) : abbreviate === 'mla' ? mlaSecond(p.from, p.to) : p.to;
  return p.from + dash + to;
}
export const isRange = (pages) => { const p = pageParts(pages); return !!(p && (p.from || (p.text && /[-–—,]/.test(p.text)))); };

// "2" → 2nd, "Second" → 2nd, "Revised" stays as a word. Returns { n } or { text } or null.
const ORDINAL_WORDS = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth', 'thirteenth', 'fourteenth', 'fifteenth', 'sixteenth', 'seventeenth', 'eighteenth', 'nineteenth', 'twentieth'];
export function editionOf(edition) {
  let s = str(edition, 120).replace(/(^|\s+)(edition|edn|ed)\.*$/i, '').replace(/[.\s]+$/, '').trim();
  if (!s) return null;
  const m = /^(\d+)(?:st|nd|rd|th)?$/i.exec(s);
  if (m) return +m[1] === 1 ? null : { n: +m[1] };
  const w = ORDINAL_WORDS.indexOf(s.toLowerCase());
  if (w >= 0) return w === 0 ? null : { n: w + 1 };
  return { text: s };
}
export const ordinal = (n) => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
// "Revised" → "Rev.", "Revised and expanded" kept, used with ` ed.` or ` edn`.
export function editionText(edition, { word = 'ed.', revised = 'Rev.' } = {}) {
  const e = editionOf(edition);
  if (!e) return '';
  if (e.n) return ordinal(e.n) + ' ' + word;
  if (/\bversion\b|^v\d/i.test(e.text)) return e.text;   // "Mar 14 version" (APA software and models)
  if (/^rev(ised|\.)?$/i.test(e.text)) return revised + ' ' + word;
  return e.text + ' ' + word;
}

// Accepts doi:10…, https://doi.org/10…, http://dx.doi.org/10…, or a bare 10…; gives the bare DOI, or '' when it isn't one.
// Library proxies too: "https://doi-org.ezproxy.lib.edu/10.…", "https://ezproxy.x.edu/login?url=https://doi.org/10.…".
export function cleanDoi(doi) {
  let s = str(doi, 600).replace(/^doi\s*:\s*|^doi\s+(?=10\.)/i, '');
  try { if (/%2F/i.test(s)) s = decodeURIComponent(s); } catch { /* keep as typed */ }
  s = s.replace(/^(?:https?:\/\/)?(?:dx\.|www\.)?doi\.org\//i, '');
  if (!/^10\./.test(s)) { const m = /^(?:https?:\/\/)?[^\s/]*(?:doi|proxy)[^\s/]*\/(?:[^\s]*?(?:url=|\/))??(?:https?:\/\/)?(?:(?:dx\.|www\.)?doi\.org\/)?(10\.\d{3,9}\/\S+)$/i.exec(s); if (m) s = m[1]; }
  s = s.replace(/[.,;:]+$/, '');
  while (/[)\]>]$/.test(s) && (s.match(/[(\[<]/g) || []).length < (s.match(/[)\]>]/g) || []).length) s = s.slice(0, -1).replace(/[.,;:]+$/, '');
  return /^10\.\d{3,9}\/\S+$/.test(s) ? s : '';
}
export const doiUrl = (doi) => { const d = cleanDoi(doi); return d ? 'https://doi.org/' + d : ''; };
// A web address is only ever trimmed.
export const cleanUrl = (url) => str(url, 2000);

// ---------- Dates ----------

const MONTH_ALIASES = Object.fromEntries(MONTHS.flatMap((m, i) => [[m.toLowerCase(), i + 1], [m.slice(0, 3).toLowerCase(), i + 1]]).concat([['sept', 9]]));
export function monthNumber(v) {
  if (typeof v === 'number') return v >= 1 && v <= 12 ? Math.floor(v) : 0;
  const s = str(v, 20).toLowerCase().replace(/\.$/, '');
  if (/^\d{1,2}$/.test(s)) return +s >= 1 && +s <= 12 ? +s : 0;
  return MONTH_ALIASES[s] || 0;
}
const SEASON_OF = { spring: 'Spring', summer: 'Summer', autumn: 'Autumn', fall: 'Fall', winter: 'Winter', 21: 'Spring', 22: 'Summer', 23: 'Autumn', 24: 'Winter' };
export function date(d) {
  const o = obj(d);
  if (!o) return typeof d === 'string' || typeof d === 'number' ? parseDate(String(d)) : null;
  const out = {};
  const year = str(o.year, 8);
  if (/^-?\d{1,4}$/.test(year) && +year !== 0) out.year = +year;
  const month = monthNumber(o.month);
  if (month) out.month = month;
  const day = Math.floor(+o.day);
  if (out.month && day >= 1 && day <= 31) out.day = day;
  const season = SEASON_OF[str(o.season, 10).toLowerCase()] || SEASON_OF[month ? '' : str(o.month, 10).toLowerCase()];
  if (season && !out.month) out.season = season;
  const literal = str(o.literal, 80);
  if (literal) { const back = parseDate(literal); if (back && !back.literal) Object.assign(out, back); else out.literal = literal; }
  return Object.keys(out).length ? out : null;
}
// "2019", "2019-05-24", "May 24, 2018", "24 May 2018", "Spring 2016", "in press".
export function parseDate(text) {
  const s = str(text, 80);
  if (!s) return null;
  let m;
  if ((m = /^(-?\d{1,4})(?:[-/.](\d{1,2})(?:[-/.](\d{1,2}))?)?$/.exec(s))) return date({ year: m[1], month: m[2], day: m[3] });
  if ((m = /^(\d{1,2})\s+([A-Za-z]+)\.?,?\s+(\d{4})$/.exec(s)) && monthNumber(m[2])) return date({ year: m[3], month: m[2], day: m[1] });
  if ((m = /^([A-Za-z]+)\.?\s+(\d{1,2}),?\s+(\d{4})$/.exec(s)) && monthNumber(m[1])) return date({ year: m[3], month: m[1], day: m[2] });
  if ((m = /^([A-Za-z]+)\.?,?\s+(\d{4})$/.exec(s))) { if (monthNumber(m[1])) return date({ year: m[2], month: m[1] }); if (SEASON_OF[m[1].toLowerCase()]) return { year: +m[2], season: SEASON_OF[m[1].toLowerCase()] }; }
  return { literal: s };
}
export const inPress = (d) => !!d?.literal && /^(in press|forthcoming|in print)$/i.test(d.literal);

// ---------- Records ----------

export function emptyRecord(type = 'book') { return { type: TYPE_IDS.includes(type) ? type : 'book', author: [], editor: [], translator: [], title: '' }; }

// An annotation keeps its paragraphs: lines are joined, a blank line starts a new paragraph.
export function paragraphs(v) {
  if (typeof v !== 'string') return '';
  return v.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').split(/\n[ \t]*\n\s*/).map((p) => p.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n\n').slice(0, MAX_ANNOTATION).trim();
}

// Anything saved, imported or typed becomes a record every formatter can take. Never throws.
export function normalize(r) {
  const o = obj(r) || {};
  const out = emptyRecord(TYPE_IDS.includes(o.type) ? o.type : 'book');
  if (typeof o.id === 'string' && o.id) out.id = o.id.slice(0, 80);
  const names = (role) => (Array.isArray(o[role]) ? o[role] : []).slice(0, MAX_NAMES).map((p) => typeof p === 'string' ? parseName(p) : person(p)).filter(Boolean);
  for (const role of NAME_ROLES) out[role] = names(role);
  for (const role of MORE_ROLES) { const list = names(role); if (list.length) out[role] = list; }
  for (const f of TEXT_FIELDS) { const v = str(o[f], f === 'title' ? MAX_TEXT : 2000); if (v) out[f] = v; }
  const note = paragraphs(o.annotation);
  if (note) out.annotation = note;
  // A page range is kept with a plain hyphen; each style draws its own dash.
  // "pp. 12--15" and "pages 12 – 15" are the same range as "12-15": the style adds its own "pp." and dash.
  if (out.pages) { out.pages = out.pages.replace(/^(?:pp?\.?|pages?)\s*(?=[\divxlc])/i, '').replace(/([\p{L}\d])\s*[-–—]{1,3}\s*([\p{L}\d])/gu, '$1-$2'); if (!out.pages) delete out.pages; }
  const issued = date(o.issued), accessed = date(o.accessed);
  if (issued) out.issued = issued;
  if (accessed) out.accessed = accessed;
  for (const f of FLAGS) if (o[f] === true) out[f] = true;
  // Fields the plain-text reader guessed at, shown as "Check the title" until the entry is opened and saved.
  if (Array.isArray(o.check)) { const check = [...new Set(o.check.filter((f) => CHECK_FIELDS.includes(f)))].slice(0, CHECK_FIELDS.length); if (check.length) out.check = check; }
  return out;
}
export const isEmpty = (r) => !r || (!r.title && !r.author?.length && !r.editor?.length && !r.container && !r.url && !r.doi);

// ---------- Sorting and telling works apart ----------

const FOLD = { ß: 'ss', æ: 'ae', Æ: 'ae', œ: 'oe', Œ: 'oe', ø: 'o', Ø: 'o', ł: 'l', Ł: 'l', đ: 'd', Đ: 'd', þ: 'th', Þ: 'th', ð: 'd', ı: 'i' };
// Letter by letter: no case, no accents, no spaces or punctuation.
export function sortKey(text) {
  return String(text ?? '').replace(/[ßæÆœŒøØłŁđĐþÞðı]/g, (c) => FOLD[c]).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
}
const plainTitle = (t) => unbrace(String(t || '').replace(/(^|[^\\])\*/g, '$1')).replace(/^["'“‘«\s]+/, '');
export const titleSortKey = (t) => sortKey(plainTitle(t).replace(/^(a|an|the)\s+/i, ''));
const nameKey = (p) => sortKey(familyOf(p)) + ' ' + sortKey(p.given || '');
// Who an entry is filed under: its authors, else its editors, else nothing (filed by title).
export const creatorsOf = (r) => r.author?.length ? r.author : (r.type === 'film' || r.type === 'tv-episode') && r.director?.length ? r.director : r.type === 'podcast' && r.host?.length ? r.host
  : r.editor?.length && !['chapter', 'entry-encyclopedia', 'legal-case', 'legislation'].includes(r.type) ? r.editor : [];
export const yearKey = (r) => r.issued?.year ? String(r.issued.year).padStart(5, '0') : inPress(r.issued) ? '99999' : '00000';

const AUTHOR_DATE = ['apa7', 'harvard', 'chicago17-author-date'];
// Numbered in the order the entries were added.
export const NUMBERED = ['ieee', 'ama11', 'vancouver'];
// OSCOLA's list has three parts: cases, then legislation, then everything else.
export const oscolaPart = (r) => r.type === 'legal-case' ? 0 : r.type === 'legislation' ? 1 : 2;
const cmp = (a, b) => a < b ? -1 : a > b ? 1 : 0;

// Puts a list in the style's order and works out what each entry needs to
// know about the others: its number (IEEE), its a/b letter (author-date
// styles), whether the author is the same as the entry before (MLA's ---),
// and whether another work shares its author (MLA adds a short title in the
// text then). Returns [{ record, index, number, suffix, repeat, shared }].
export function arrange(records, style) {
  const list = (Array.isArray(records) ? records : []).map((record, index) => {
    const people = creatorsOf(record);
    return { record, index, names: people.map(nameKey), authorKey: people.map(nameKey).join('|'), title: titleSortKey(record.title), year: yearKey(record) };
  });
  if (NUMBERED.includes(style)) return list.map((e, i) => ({ record: e.record, index: e.index, number: i + 1, suffix: '', repeat: false, shared: false }));
  const dated = AUTHOR_DATE.includes(style);
  const oscola = style === 'oscola4';
  list.sort((a, b) => {
    if (oscola) { const pa = oscolaPart(a.record), pb = oscolaPart(b.record); if (pa !== pb) return pa - pb; if (pa < 2) return cmp(a.title, b.title) || a.index - b.index; }
    const an = a.names.length ? a.names : [a.title], bn = b.names.length ? b.names : [b.title];
    for (let k = 0; k < Math.min(an.length, bn.length); k++) { const c = cmp(an[k], bn[k]); if (c) return c; }
    return an.length - bn.length || (dated ? cmp(a.year, b.year) : 0) || cmp(a.title, b.title) || a.index - b.index;
  });
  const out = list.map((e) => ({ record: e.record, index: e.index, number: 0, suffix: '', repeat: false, shared: false, _e: e }));
  if (dated) {
    // Same authors, same year: a, b, c in title order (the list is already in that order).
    for (let i = 0; i < out.length;) {
      let j = i + 1;
      const e = out[i]._e;
      while (j < out.length && out[j]._e.authorKey === e.authorKey && out[j]._e.year === e.year && (e.authorKey || out[j]._e.title === e.title)) j++;
      if (j - i > 1 && j - i <= 26 * 27) for (let k = i; k < j; k++) out[k].suffix = letters(k - i);
      i = j;
    }
  }
  const counts = new Map();
  for (const o of out) if (o._e.authorKey) counts.set(o._e.authorKey, (counts.get(o._e.authorKey) || 0) + 1);
  out.forEach((o, i) => { o.repeat = i > 0 && !!o._e.authorKey && out[i - 1]._e.authorKey === o._e.authorKey; o.shared = (counts.get(o._e.authorKey) || 0) > 1; });
  for (const o of out) delete o._e;
  return out;
}
const letters = (n) => n < 26 ? String.fromCharCode(97 + n) : String.fromCharCode(96 + Math.floor(n / 26)) + String.fromCharCode(97 + (n % 26));

// The same work twice: the same DOI, or the same title, year and first author.
export function duplicateKey(r) {
  const doi = cleanDoi(r?.doi);
  if (doi) return 'doi:' + doi.toLowerCase();
  if (!r?.title) return '';
  const first = creatorsOf(r)[0];
  return 'tya:' + titleSortKey(r.title) + '|' + (r.issued?.year || '') + '|' + (first ? sortKey(familyOf(first)) : '');
}
// Indexes of records that share a key with an earlier one, each with the index of the first.
export function findDuplicates(records) {
  const seen = new Map(), out = [];
  (records || []).forEach((r, i) => { const k = duplicateKey(r); if (!k) return; if (seen.has(k)) out.push({ index: i, of: seen.get(k) }); else seen.set(k, i); });
  return out;
}

// ---------- Journals' short names ----------

// NLM abbreviations for journals that medical and science students cite most, only ones known for certain.
// Used to fill the short name when the full name is typed exactly (with or without a leading "The").
const JOURNALS = `New England Journal of Medicine|N Engl J Med;Lancet|Lancet;JAMA|JAMA;Journal of the American Medical Association|JAMA;BMJ|BMJ;Annals of Internal Medicine|Ann Intern Med
Nature Medicine|Nat Med;PLoS One|PLoS One;PLOS ONE|PLoS One;Cochrane Database of Systematic Reviews|Cochrane Database Syst Rev;Nature|Nature;Science|Science;Cell|Cell
Proceedings of the National Academy of Sciences of the United States of America|Proc Natl Acad Sci U S A;JAMA Internal Medicine|JAMA Intern Med;JAMA Pediatrics|JAMA Pediatr
JAMA Psychiatry|JAMA Psychiatry;JAMA Oncology|JAMA Oncol;JAMA Network Open|JAMA Netw Open;JAMA Neurology|JAMA Neurol;JAMA Surgery|JAMA Surg;JAMA Cardiology|JAMA Cardiol
JAMA Dermatology|JAMA Dermatol;JAMA Ophthalmology|JAMA Ophthalmol;Lancet Oncology|Lancet Oncol;Lancet Infectious Diseases|Lancet Infect Dis;Lancet Neurology|Lancet Neurol
Lancet Psychiatry|Lancet Psychiatry;Lancet Public Health|Lancet Public Health;Lancet Global Health|Lancet Glob Health;Lancet Diabetes & Endocrinology|Lancet Diabetes Endocrinol
Lancet Respiratory Medicine|Lancet Respir Med;Lancet Gastroenterology & Hepatology|Lancet Gastroenterol Hepatol;Lancet HIV|Lancet HIV;Lancet Haematology|Lancet Haematol
Lancet Digital Health|Lancet Digit Health;Nature Genetics|Nat Genet;Nature Biotechnology|Nat Biotechnol;Nature Neuroscience|Nat Neurosci;Nature Communications|Nat Commun
Nature Reviews Drug Discovery|Nat Rev Drug Discov;Nature Reviews Cancer|Nat Rev Cancer;Nature Reviews Immunology|Nat Rev Immunol;Nature Immunology|Nat Immunol;Nature Methods|Nat Methods
Nature Cell Biology|Nat Cell Biol;Nature Reviews Neuroscience|Nat Rev Neurosci;Nature Microbiology|Nat Microbiol;Nature Human Behaviour|Nat Hum Behav;Scientific Reports|Sci Rep
Science Advances|Sci Adv;Science Translational Medicine|Sci Transl Med;Circulation|Circulation;Journal of the American College of Cardiology|J Am Coll Cardiol
European Heart Journal|Eur Heart J;Journal of Clinical Oncology|J Clin Oncol;Blood|Blood;Gastroenterology|Gastroenterology;Gut|Gut;Hepatology|Hepatology;Journal of Hepatology|J Hepatol
Diabetes Care|Diabetes Care;Diabetologia|Diabetologia;Pediatrics|Pediatrics;American Journal of Psychiatry|Am J Psychiatry;Journal of Clinical Investigation|J Clin Invest
Clinical Infectious Diseases|Clin Infect Dis;Journal of Infectious Diseases|J Infect Dis;American Journal of Epidemiology|Am J Epidemiol;International Journal of Epidemiology|Int J Epidemiol
American Journal of Public Health|Am J Public Health;Journal of Medical Internet Research|J Med Internet Res;BMJ Open|BMJ Open;BMC Medicine|BMC Med;BMC Public Health|BMC Public Health
Annals of Oncology|Ann Oncol;Cancer|Cancer;Cancer Research|Cancer Res;Neurology|Neurology;Brain|Brain;Annals of Neurology|Ann Neurol;Stroke|Stroke;Thorax|Thorax;Chest|Chest
American Journal of Respiratory and Critical Care Medicine|Am J Respir Crit Care Med;Critical Care Medicine|Crit Care Med;Intensive Care Medicine|Intensive Care Med;Anesthesiology|Anesthesiology
British Journal of Anaesthesia|Br J Anaesth;Annals of Surgery|Ann Surg;British Journal of Surgery|Br J Surg;Journal of the American Geriatrics Society|J Am Geriatr Soc
Obstetrics and Gynecology|Obstet Gynecol;American Journal of Obstetrics and Gynecology|Am J Obstet Gynecol;Fertility and Sterility|Fertil Steril;Human Reproduction|Hum Reprod
Journal of Allergy and Clinical Immunology|J Allergy Clin Immunol;Annals of the Rheumatic Diseases|Ann Rheum Dis;Kidney International|Kidney Int
Journal of the American Society of Nephrology|J Am Soc Nephrol;Journal of Urology|J Urol;European Urology|Eur Urol;Ophthalmology|Ophthalmology
Journal of the American Academy of Dermatology|J Am Acad Dermatol;British Journal of Dermatology|Br J Dermatol;Journal of the Medical Library Association|J Med Libr Assoc
American Journal of Nursing|Am J Nurs;Journal of Advanced Nursing|J Adv Nurs;International Journal of Nursing Studies|Int J Nurs Stud;Journal of Clinical Nursing|J Clin Nurs
Nursing Research|Nurs Res;Psychological Medicine|Psychol Med;British Journal of Psychiatry|Br J Psychiatry;Journal of Neuroscience|J Neurosci;Neuron|Neuron;NeuroImage|Neuroimage
Molecular Psychiatry|Mol Psychiatry;Biological Psychiatry|Biol Psychiatry;Journal of Biological Chemistry|J Biol Chem;Nucleic Acids Research|Nucleic Acids Res;Bioinformatics|Bioinformatics
eLife|Elife;Journal of Experimental Medicine|J Exp Med;Immunity|Immunity;Cell Reports|Cell Rep;Molecular Cell|Mol Cell;Cancer Cell|Cancer Cell;Cell Metabolism|Cell Metab
Journal of the National Cancer Institute|J Natl Cancer Inst;CA: A Cancer Journal for Clinicians|CA Cancer J Clin;Mayo Clinic Proceedings|Mayo Clin Proc;Canadian Medical Association Journal|CMAJ
Medical Journal of Australia|Med J Aust;Journal of General Internal Medicine|J Gen Intern Med;Archives of Disease in Childhood|Arch Dis Child;Journal of Pediatrics|J Pediatr
Psychological Bulletin|Psychol Bull;Psychological Science|Psychol Sci;Journal of Personality and Social Psychology|J Pers Soc Psychol;American Psychologist|Am Psychol
Psychological Review|Psychol Rev;Physical Review Letters|Phys Rev Lett;Journal of the American Chemical Society|J Am Chem Soc`;
const JOURNAL_SHORT = new Map(JOURNALS.split(/[;\n]/).map((pair) => pair.split('|')).map(([full, short]) => [full.toLowerCase(), short]));
export const journalCount = () => JOURNAL_SHORT.size;
export function shortJournalName(name) {
  const key = str(name).replace(/^the\s+/i, '').replace(/\s+/g, ' ').toLowerCase();
  return key ? JOURNAL_SHORT.get(key) || '' : '';
}
