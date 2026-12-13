// The six citation styles. Every formatter returns rich text as runs,
// [{ text, italic? }], so italics survive in Word, PDF, HTML and the clipboard.
// A title may hold its own italics as *...*; inside an italic title they turn
// back to roman, as the manuals ask. Patterns per style and type are listed in
// docs/conversions.md (Citations). Nothing is looked up or guessed: a missing
// field is left out, or printed the way the style says to (n.d.).
import { sentenceCase, titleCase, unbrace, initials, familyOf, formatPages, pageParts, isRange, editionText, doiUrl, cleanDoi, cleanUrl, inPress, MONTHS, creatorsOf, arrange, isEmpty, normalize } from './cite-model.js';

export const STYLES = [
  { id: 'apa7', name: 'APA 7' }, { id: 'mla9', name: 'MLA 9' }, { id: 'chicago17-notes', name: 'Chicago notes' },
  { id: 'chicago17-author-date', name: 'Chicago author-date' }, { id: 'harvard', name: 'Harvard' }, { id: 'ieee', name: 'IEEE' },
];
export const STYLE_IDS = STYLES.map((s) => s.id);
const TITLES = { apa7: 'References', ieee: 'References', mla9: 'Works Cited', 'chicago17-notes': 'Bibliography', 'chicago17-author-date': 'Reference List', harvard: 'Reference list' };
export const listTitle = (style) => TITLES[style] || 'References';
export const styleName = (style) => STYLES.find((s) => s.id === style)?.name || style;
// Author-date styles add a/b to the year; IEEE numbers entries in the order they were added.
export const isAuthorDate = (style) => ['apa7', 'harvard', 'chicago17-author-date'].includes(style);
export const label = (style, context) => style === 'ieee' ? '[' + (context?.number || 1) + ']' : '';

// ---------- Runs ----------

export const plainText = (runs) => (runs || []).map((r) => r.text).join('');
function merge(runs) {
  const out = [];
  for (const r of runs) {
    if (!r || !r.text) continue;
    const last = out[out.length - 1];
    if (last && !!last.italic === !!r.italic) last.text += r.text;
    else out.push(r.italic ? { text: r.text, italic: true } : { text: r.text });
  }
  return out;
}
// Text with *italic* parts. `base` italic flips them back to roman. A lone * is a star.
function marked(text, base = false) {
  const s = String(text ?? '');
  const out = [];
  let italic = base, buf = '';
  const stars = [];
  for (let i = 0; i < s.length; i++) { if (s[i] === '\\' && s[i + 1] === '*') { i++; continue; } if (s[i] === '*') stars.push(i); }
  const paired = new Set(stars.slice(0, stars.length - (stars.length % 2)));
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '\\' && s[i + 1] === '*') { buf += '*'; i++; continue; }
    if (s[i] === '*' && paired.has(i)) { out.push({ text: buf, italic }); buf = ''; italic = !italic; continue; }
    buf += s[i];
  }
  out.push({ text: buf, italic });
  return merge(out);
}
const R = (text) => [{ text: String(text) }];
const I = (text) => marked(text, true);
const M = (text) => marked(text, false);
const tail = (runs) => plainText(runs).replace(/["'”’»]+$/, '');
const endsStop = (runs) => /[.?!]$/.test(tail(runs));
// Joins pieces (strings or runs), skipping empty ones.
function cat(...parts) { return merge(parts.flat(Infinity).filter(Boolean).map((p) => typeof p === 'string' ? { text: p } : p)); }
// Ends a sentence with "." unless it already ends with . ? or !
const dot = (runs) => runs.length && !endsStop(runs) ? cat(runs, '.') : runs;
// `punct` after a piece, unless the piece ends with ? or ! (or the same mark).
const after = (runs, punct) => { const t = tail(runs); if (/[?!]$/.test(t) && /^[.,]/.test(punct)) return cat(runs, punct.slice(1)); if (punct[0] === '.' && t.endsWith('.')) return cat(runs, punct.slice(1)); return cat(runs, punct); };
// Pieces joined with `sep`, skipping empties.
const list = (parts, sep) => { const kept = parts.filter((p) => p && (typeof p === 'string' ? p : plainText(p))); return cat(kept.flatMap((p, i) => i ? [sep, p] : [p])); };
// A title in quotation marks. American styles put a closing . or , inside; `inside: false` (Harvard) puts it outside.
function quoted(runs, punct = '', { open = '"', close = '"', inside = true } = {}) {
  const inner = runs.map((r) => ({ ...r, text: r.text.replace(open === '"' ? /["“”]/g : /['‘’](?=\s|$)|(?<=^|\s)['‘’](?!\d)/g, (q) => open === '"' ? (q === '”' ? '’' : q === '“' ? '‘' : "'") : '"') }));
  const ends = /[?!]$/.test(plainText(inner));
  if (!punct) return cat(open, inner, close);
  if (inside) return cat(open, inner, ends && /^[.,]$/.test(punct) ? '' : punct, close);
  return cat(open, inner, close, punct);
}

// ---------- Fields ----------

const CASE = { apa7: 'sentence', harvard: 'sentence', mla9: 'mla', 'chicago17-notes': 'chicago', 'chicago17-author-date': 'chicago', ieee: 'apa' };
// A work's title in the style's capitals: IEEE article titles are in sentence case, its book titles in title case.
function cased(record, text, style, kind = 'work') {
  if (!text) return '';
  if (record.keepCase) return unbrace(text);
  let mode = CASE[style];
  if (style === 'ieee' && kind === 'part') mode = 'sentence';
  return mode === 'sentence' ? sentenceCase(text) : titleCase(text, mode);
}
// Does this style print this entry's title in sentence case? (The page offers to keep a name's capital then.)
export const sentenceCased = (record, style) => !record?.keepCase && (CASE[style] === 'sentence' || (style === 'ieee' && (isPart(record?.type) || ['thesis', 'report', 'webpage', 'video'].includes(record?.type))));
const asTyped = (text) => unbrace(text || '');
// Works that stand alone (italic titles) and parts of something larger (quoted titles).
const STANDALONE = ['book', 'report', 'thesis', 'webpage', 'video'];
const isPart = (type) => !STANDALONE.includes(type);
const MLA_MONTHS = ['Jan.', 'Feb.', 'Mar.', 'Apr.', 'May', 'June', 'July', 'Aug.', 'Sept.', 'Oct.', 'Nov.', 'Dec.'];
const IEEE_MONTHS = ['Jan.', 'Feb.', 'Mar.', 'Apr.', 'May', 'Jun.', 'Jul.', 'Aug.', 'Sep.', 'Oct.', 'Nov.', 'Dec.'];
const year = (d) => d?.year ? (d.year < 0 ? -d.year + ' BCE' : String(d.year)) : '';
const link = (r) => doiUrl(r.doi) || cleanUrl(r.url);
const shortened = (text) => {
  const main = String(text || '').split(/[:?!—]|\s–\s/)[0].trim() || String(text || '');
  const words = main.split(/\s+/).filter(Boolean);
  let s = words.length > 4 ? words.slice(0, 4).join(' ') : main;
  if (((s.match(/(?<!\\)\*/g) || []).length) % 2) s += '*';
  return s;
};
const shortTitleOf = (r) => r.shortTitle || shortened(r.title);
// A report number the user already labelled ("Report No. 12", "Technical report 5") is kept as typed.
const numbered = (s) => /^(report|rep\.|no\.|technical|working paper|occasional paper|research report)/i.test(String(s).trim());

// ---------- Names ----------

const suffixed = (s, p, sep = ', ') => p.suffix ? s + sep + p.suffix : s;
const invertedFull = (p) => p.literal || suffixed(familyOf(p) + (p.given ? ', ' + p.given : ''), p);
const directFull = (p) => p.literal || suffixed([p.given, familyOf(p)].filter(Boolean).join(' '), p, ' ');
const apaName = (p) => p.literal || suffixed(familyOf(p) + (p.given ? ', ' + initials(p.given) : ''), p);
const initialsFirst = (p) => p.literal || suffixed([initials(p.given), familyOf(p)].filter(Boolean).join(' '), p);
const harvardName = (p) => p.literal || suffixed(familyOf(p) + (p.given ? ', ' + initials(p.given, { spaced: false }) : ''), p);
const familyOnly = (p) => p.literal || familyOf(p);

// "A, B, and C" with or without the comma before "and".
function andList(names, { and = 'and', serial = true } = {}) {
  if (names.length <= 1) return names[0] || '';
  if (names.length === 2) return names[0] + ' ' + and + ' ' + names[1];
  return names.slice(0, -1).join(', ') + (serial ? ', ' : ' ') + and + ' ' + names[names.length - 1];
}
function apaAuthors(people) {
  const names = people.map(apaName);
  if (names.length === 1) return names[0];
  if (names.length <= 20) return names.slice(0, -1).join(', ') + ', & ' + names[names.length - 1];
  return names.slice(0, 19).join(', ') + ', . . . ' + names[names.length - 1];
}
function mlaAuthors(people) {
  if (people.length === 1) return invertedFull(people[0]);
  if (people.length === 2) return invertedFull(people[0]) + ', and ' + directFull(people[1]);
  return invertedFull(people[0]) + ', et al.';
}
function chicagoBibAuthors(people) {
  const shown = people.length > 10 ? people.slice(0, 7) : people;
  const names = shown.map((p, i) => i ? directFull(p) : invertedFull(p));
  if (people.length > 10) return names.join(', ') + ', et al.';
  if (names.length === 2) return names[0] + ', and ' + names[1];
  return andList(names);
}
const chicagoNoteAuthors = (people) => people.length >= 4 ? directFull(people[0]) + ' et al.' : andList(people.map(directFull));
const chicagoShortAuthors = (people) => people.length >= 4 ? familyOnly(people[0]) + ' et al.' : andList(people.map(familyOnly));
const harvardAuthors = (people) => andList(people.map(harvardName), { serial: false });
const ieeeAuthors = (people) => people.length >= 7 ? initialsFirst(people[0]) + ' et al.' : andList(people.map(initialsFirst), { serial: people.length > 2 });
// Editors inside a chapter or proceedings entry.
const apaEditors = (people) => { const names = people.map(initialsFirst); return (names.length === 2 ? names.join(' & ') : names.length > 2 ? names.slice(0, -1).join(', ') + ', & ' + names[names.length - 1] : names[0]) + (people.length > 1 ? ' (Eds.)' : ' (Ed.)'); };
const mlaEditedBy = (people) => 'edited by ' + (people.length >= 3 ? directFull(people[0]) + ' et al.' : andList(people.map(directFull)));

// ---------- Dates ----------

function apaDate(r, context) {
  const d = r.issued, sfx = context?.suffix || '';
  if (!d || (!d.year && !d.literal)) return '(n.d.' + (sfx ? '-' + sfx : '') + ')';
  if (inPress(d)) return '(in press' + (sfx ? '-' + sfx : '') + ')';
  if (!d.year) return '(' + d.literal + ')';
  const detail = ['article-newspaper', 'article-magazine', 'webpage', 'video'].includes(r.type);
  const more = !detail ? '' : d.month ? ', ' + MONTHS[d.month - 1] + (d.day ? ' ' + d.day : '') : d.season ? ', ' + d.season : '';
  return '(' + year(d) + sfx + more + ')';
}
const dmy = (d, months) => d?.year ? [d.month && d.day ? d.day : '', d.month ? months[d.month - 1] : d.season || '', year(d)].filter(Boolean).join(' ') : d?.literal || '';
const mdy = (d, months = MONTHS) => d?.year ? (d.month ? months[d.month - 1] + (d.day ? ' ' + d.day + ',' : '') + ' ' : d.season ? d.season + ' ' : '') + year(d) : d?.literal || '';
// An article number in place of pages: "e0193972" typed as the pages, or the number field of a journal article with no pages.
const artOf = (r) => { if (r.type !== 'article-journal' && r.type !== 'article-magazine') return ''; const p = pageParts(r.pages); return p?.article ? p.article : !r.pages && r.number ? r.number : ''; };
const pagesWord = (pages, { dash = '–', abbreviate = '' } = {}) => { const p = pageParts(pages); if (!p) return ''; if (p.article) return p.article; return (isRange(pages) ? 'pp. ' : 'p. ') + formatPages(pages, { dash, abbreviate }); };

// ---------- APA 7 ----------

function apaRef(r, context) {
  const people = r.author.length ? r.author : [];
  const editorsLead = !people.length && r.editor.length && (!r.title || (r.type !== 'chapter' && r.type !== 'paper-conference'));
  const standalone = STANDALONE.includes(r.type);
  const title = cased(r, r.title, 'apa7');
  // The bracket after a title: translator, editors (when there is an author), edition, volume, report number.
  const extras = [];
  if (standalone || r.type === 'paper-conference') {
    if (r.type !== 'paper-conference' && r.editor.length && !editorsLead) extras.push(r.editor.map(initialsFirst).join(', ') + (r.editor.length > 1 ? ', Eds.' : ', Ed.'));
    if (r.translator.length) extras.push(andList(r.translator.map(initialsFirst), { and: '&' }) + ', Trans.');
    const ed = editionText(r.edition), vol = r.type === 'book' && r.volume ? 'Vol. ' + r.volume : '';
    const tail2 = [ed, vol].filter(Boolean).join(', ');
    if (tail2) extras.push(tail2);
    if (r.type === 'report' && r.number) extras.push((numbered(r.number) ? '' : 'Report No. ') + r.number);
  }
  let titleRuns = standalone ? I(title) : M(title);
  if (extras.length) titleRuns = cat(titleRuns, ' (' + extras.join('; ') + ')');
  if (r.type === 'thesis') titleRuns = cat(titleRuns, ' [' + [r.genre || 'Thesis', r.publisher].filter(Boolean).join(', ') + ']');
  if (r.type === 'video' || (r.medium && r.type !== 'thesis')) titleRuns = cat(titleRuns, ' [' + (r.medium || 'Video') + ']');
  const parts = [];
  const date = apaDate(r, context);
  if (people.length || editorsLead) {
    const lead = editorsLead ? apaAuthors(r.editor) + (r.editor.length > 1 ? ' (Eds.)' : ' (Ed.)') : apaAuthors(people);
    parts.push(dot(R(lead)), ' ', date + '.');
    if (title) parts.push(' ', dot(titleRuns));
  } else if (title) parts.push(dot(titleRuns), ' ', date + '.');
  else return [];
  const authorName = people.length === 1 && people[0].literal ? people[0].literal : '';
  const same = (s) => s && authorName && s.toLowerCase() === authorName.toLowerCase();
  const rest = [];
  const container = asTyped(r.container);
  if (r.type === 'chapter' || r.type === 'paper-conference') {
    const inner = [editionText(r.edition) && r.type === 'chapter' ? editionText(r.edition) : '', r.pages ? pagesWord(r.pages) : ''].filter(Boolean).join(', ');
    const book = r.type === 'chapter' ? cased(r, r.container, 'apa7') : container;
    if (book || r.editor.length) rest.push(dot(cat('In ', r.editor.length ? apaEditors(r.editor) + (book ? ', ' : '') : '', book ? I(book) : [], inner ? ' (' + inner + ')' : '')));
    if (r.publisher && !same(r.publisher)) rest.push(dot(R(r.publisher)));
  } else if (r.type === 'article-journal' || r.type === 'article-magazine' || r.type === 'article-newspaper') {
    const bits = [];
    if (container) bits.push(I(container));
    if (r.type !== 'article-newspaper' && (r.volume || r.issue)) bits.push(cat(r.volume ? I(r.volume) : [], r.issue ? '(' + r.issue + ')' : ''));
    if (artOf(r)) bits.push('Article ' + artOf(r)); else if (r.pages) bits.push(formatPages(r.pages));
    if (bits.length) rest.push(dot(list(bits, ', ')));
  } else if (r.type === 'webpage' || r.type === 'video') {
    if (container && !same(container)) rest.push(dot(R(container)));
  } else if (r.type === 'thesis') {
    if (container) rest.push(dot(R(container)));
  } else if (r.publisher && !same(r.publisher)) rest.push(dot(R(r.publisher)));
  const url = link(r);
  return cat(parts, rest.length ? [' ', list(rest, ' ')] : [], url ? [' ', url] : []);
}
function apaCite(r, { page, narrative, context } = {}) {
  const people = creatorsOf(r);
  const d = r.issued, sfx = context?.suffix || '';
  const yr = !d || (!d.year && !d.literal) ? 'n.d.' + (sfx ? '-' + sfx : '') : inPress(d) ? 'in press' + (sfx ? '-' + sfx : '') : d.year ? year(d) + sfx : d.literal;
  const pg = page ? pagesWord(page) : '';
  let who;
  if (people.length) who = R(people.length === 1 ? familyOnly(people[0]) : people.length === 2 ? familyOnly(people[0]) + (narrative ? ' and ' : ' & ') + familyOnly(people[1]) : familyOnly(people[0]) + ' et al.');
  else who = isPart(r.type) ? quoted(M(titleCase(shortTitleOf(r), 'apa')), narrative ? '' : ',') : I(titleCase(shortTitleOf(r), 'apa'));
  if (!r.title && !people.length) return [];
  const when = [yr, pg].filter(Boolean).join(', ');
  // A quoted title already holds its comma: ("Title," 2020).
  return narrative ? cat(who, ' (', when, ')') : cat('(', who, people.length || !isPart(r.type) ? ', ' : ' ', when, ')');
}

// ---------- MLA 9 ----------

// MLA: a page on a site and a video on a platform are parts of a container, so their titles are quoted.
const mlaQuoted = (type) => isPart(type) || type === 'webpage' || type === 'video';
const mlaUrl = (r) => { const d = doiUrl(r.doi); return d || cleanUrl(r.url).replace(/^https?:\/\//i, ''); };
function mlaRef(r, context) {
  const people = r.author;
  const editorsLead = !people.length && r.editor.length && (!r.title || (r.type !== 'chapter' && r.type !== 'paper-conference'));
  const head = [];
  if (people.length || editorsLead) {
    const who = context?.repeat ? '---' : editorsLead ? mlaAuthors(r.editor) + ', ' + (r.editor.length > 1 ? 'editors' : 'editor') : mlaAuthors(people);
    head.push(dot(R(who)));
  }
  const title = cased(r, r.title, 'mla9');
  if (title) head.push(mlaQuoted(r.type) ? quoted(M(title), '.') : dot(I(title)));
  if (!head.length) return [];
  const container = r.type === 'chapter' ? cased(r, r.container, 'mla9') : asTyped(r.container);
  const els = [];
  if (container) els.push(I(container));
  if (r.translator.length) els.push('translated by ' + andList(r.translator.map(directFull)));
  if (r.editor.length && !editorsLead) els.push(mlaEditedBy(r.editor));
  const ed = editionText(r.edition);
  if (ed) els.push(ed);
  const num = [r.volume ? 'vol. ' + r.volume : '', r.issue ? 'no. ' + r.issue : '', r.type === 'report' && r.number ? (numbered(r.number) ? r.number : 'Report no. ' + r.number) : ''].filter(Boolean).join(', ');
  if (num) els.push(num);
  if (r.publisher && r.type !== 'article-journal') els.push(r.publisher);
  const d = r.issued;
  // Books and other whole works give the year; journals a month or season too; newspapers, magazines and the web the day.
  const when = inPress(d) ? 'forthcoming' : r.type === 'article-journal' ? (d?.year ? [d.month ? MLA_MONTHS[d.month - 1] : d.season || '', year(d)].filter(Boolean).join(' ') : d?.literal || '') : ['article-newspaper', 'article-magazine', 'webpage', 'video'].includes(r.type) ? dmy(d, MLA_MONTHS) : year(d) || d?.literal || '';
  if (r.type === 'thesis') {
    // Title. Year. University, kind of thesis. Database, URL.
    const out = [list(head, ' ')];
    const facts = [when, [r.publisher, r.genre || 'Thesis'].filter(Boolean).join(', ')].filter(Boolean);
    for (const f of facts) out.push(' ', dot(R(f)));
    const where = [container ? I(container) : '', mlaUrl(r)].filter(Boolean);
    if (where.length) out.push(' ', dot(list(where, ', ')));
    if (r.accessed) out.push(' ', 'Accessed ' + dmy(r.accessed, MLA_MONTHS) + '.');
    return cat(out);
  }
  if (when) els.push(when);
  if (artOf(r)) els.push(artOf(r)); else if (r.pages) els.push(pagesWord(r.pages, { dash: '-', abbreviate: 'mla' }));
  const url = mlaUrl(r);
  if (url) els.push(url);
  const out = [list(head, ' ')];
  if (els.length) {
    // The first element after an italic container comes after a comma; without a container it starts a sentence.
    const body = list(els, ', ');
    const first = plainText(body);
    out.push(' ', dot(container ? body : cat(first[0].toUpperCase(), body.length ? [{ ...body[0], text: body[0].text.slice(1) }, ...body.slice(1)] : [])));
  }
  if (r.accessed) out.push(' ', 'Accessed ' + dmy(r.accessed, MLA_MONTHS) + '.');
  return cat(out);
}
function mlaCite(r, { page, narrative, context } = {}) {
  const people = creatorsOf(r);
  if (!r.title && !people.length) return [];
  const pg = page ? formatPages(page, { dash: '-', abbreviate: 'mla' }) : '';
  const short = mlaQuoted(r.type) ? quoted(M(titleCase(shortTitleOf(r), 'mla'))) : I(titleCase(shortTitleOf(r), 'mla'));
  let who;
  if (people.length) who = R(people.length === 1 ? familyOnly(people[0]) : people.length === 2 ? familyOnly(people[0]) + ' and ' + familyOnly(people[1]) : familyOnly(people[0]) + ' et al.');
  if (narrative) return cat(who || short, pg ? ' (' + pg + ')' : '');
  const inner = who ? (context?.shared && r.title ? cat(who, ', ', short) : who) : short;
  return cat('(', inner, pg ? ' ' + pg : '', ')');
}

// ---------- Chicago 17 ----------

const chPages = (p) => formatPages(p, { abbreviate: 'chicago' });
const chPlace = (r) => [r.place, r.publisher].filter(Boolean).join(': ');
const chYear = (r) => inPress(r.issued) ? 'forthcoming' : year(r.issued) || r.issued?.literal || 'n.d.';
// "111, no. 2 (April 2016): 165–76" (notes) or "111, no. 2 (April): 165–76" (author-date).
function chJournal(r, withYear, pages) {
  const d = r.issued;
  // A journal issue is dated by month or season and year, never by day.
  const when = withYear ? (inPress(d) ? 'forthcoming' : d?.year ? [d.month ? MONTHS[d.month - 1] : d.season || '', year(d)].filter(Boolean).join(' ') : d?.literal || '') : d?.month ? MONTHS[d.month - 1] : d?.season || '';
  return cat(asTyped(r.container) ? I(asTyped(r.container)) : [], r.volume ? ' ' + r.volume : '', r.issue ? (r.volume ? ', no. ' : ', no. ') + r.issue : '', when ? ' (' + when + ')' : '', pages ? ': ' + pages : '');
}
function chicagoBib(r, context, dated) {
  const people = r.author;
  const editorsLead = !people.length && r.editor.length && (!r.title || (r.type !== 'chapter' && r.type !== 'paper-conference'));
  const head = [];
  if (people.length || editorsLead) head.push(dot(R(context?.repeat ? '———' : editorsLead ? chicagoBibAuthors(r.editor) + ', ' + (r.editor.length > 1 ? 'eds' : 'ed') : chicagoBibAuthors(people))));
  const sfx = dated ? context?.suffix || '' : '';
  const yr = chYear(r);
  if (dated && head.length) head.push(dot(R((yr === 'forthcoming' ? 'Forthcoming' : yr) + (sfx && yr !== 'n.d.' ? sfx : sfx ? '-' + sfx : ''))));
  const title = cased(r, r.title, 'chicago17-notes');
  if (title) head.push(isPart(r.type) || r.type === 'webpage' || r.type === 'thesis' || r.type === 'video' ? quoted(M(title), '.') : dot(I(title)));
  if (!head.length) return [];
  if (dated && !(people.length || editorsLead)) head.push(dot(R((yr === 'forthcoming' ? 'Forthcoming' : yr) + (sfx ? (yr === 'n.d.' ? '-' : '') + sfx : ''))));
  const out = [list(head, ' ')];
  const s = (x) => { if (x && (typeof x === 'string' ? x : plainText(x))) out.push(' ', dot(typeof x === 'string' ? R(x) : x)); };
  const ed = editionText(r.edition);
  const by = [r.editor.length && !editorsLead && r.type === 'book' ? 'Edited by ' + andList(r.editor.map(directFull)) : '', r.translator.length ? 'Translated by ' + andList(r.translator.map(directFull)) : ''].filter(Boolean).join('. ');
  const pubYear = dated ? '' : chYear(r);
  const pub = (place) => [place, pubYear].filter(Boolean).join(', ');
  switch (r.type) {
    case 'chapter': case 'paper-conference': {
      const book = r.type === 'chapter' ? cased(r, r.container, 'chicago17-notes') : asTyped(r.container);
      s(cat(book ? cat('In ', I(book)) : [], r.editor.length ? (book ? ', edited by ' : 'Edited by ') + andList(r.editor.map(directFull)) : '', r.pages ? ', ' + chPages(r.pages) : ''));
      s(ed); s(by); s(pub(chPlace(r)));
      break;
    }
    case 'article-journal': s(chJournal(r, !dated, artOf(r) || (r.pages ? chPages(r.pages) : ''))); break;
    case 'article-newspaper': case 'article-magazine': {
      const d = r.issued;
      s(cat(asTyped(r.container) ? I(asTyped(r.container)) : [], d?.month || !dated ? (asTyped(r.container) ? ', ' : '') + (mdy(d) || (dated ? '' : 'n.d.')) : '', r.pages && !link(r) ? ', ' + chPages(r.pages) : ''));
      break;
    }
    case 'webpage': case 'video': {
      const d = r.issued;
      s(asTyped(r.container) ? asTyped(r.container) + (r.type === 'video' ? ' video' : '') : r.type === 'video' ? 'Video' : '');
      if (r.publisher && r.publisher !== r.container) s(r.publisher);
      if (d?.year && (!dated || d.month)) s(mdy(d));
      else if (r.accessed) s('Accessed ' + mdy(r.accessed));
      break;
    }
    case 'thesis': s([r.genre || 'Thesis', r.publisher, pubYear].filter(Boolean).join(', ')); break;
    case 'report': s(ed); s(by); s(r.number ? (numbered(r.number) ? r.number : 'Report no. ' + r.number) : ''); s(pub(chPlace(r))); break;
    default: s(ed); s(by); s(r.volume ? 'Vol. ' + r.volume : ''); s(pub(chPlace(r)));
  }
  const url = link(r);
  if (url) out.push(' ', url + '.');
  return cat(out);
}
// The full note and the short note (Chicago notes and bibliography).
export function chicagoNotes(r, { page } = {}) {
  const people = r.author.length ? r.author : [];
  const editorsLead = !people.length && r.editor.length && (!r.title || (r.type !== 'chapter' && r.type !== 'paper-conference'));
  const title = cased(r, r.title, 'chicago17-notes');
  if (!title && !people.length && !editorsLead) return { full: [], short: [] };
  const pg = page ? chPages(page) : '';
  const quotedTitle = isPart(r.type) || ['webpage', 'thesis', 'video'].includes(r.type);
  const parts = [];
  if (people.length) parts.push(chicagoNoteAuthors(people));
  else if (editorsLead) parts.push(chicagoNoteAuthors(r.editor) + ', ' + (r.editor.length > 1 ? 'eds.' : 'ed.'));
  const ed = editionText(r.edition);
  const tr = r.translator.length ? 'trans. ' + andList(r.translator.map(directFull)) : '';
  const facts = (place) => '(' + [place, chYear(r)].filter(Boolean).join(', ') + ')';
  let body;
  switch (r.type) {
    case 'chapter': case 'paper-conference': {
      const book = r.type === 'chapter' ? cased(r, r.container, 'chicago17-notes') : asTyped(r.container);
      const extra = [r.editor.length ? 'ed. ' + andList(r.editor.map(directFull)) : '', ed, tr].filter(Boolean).join(', ');
      body = cat(quoted(M(title), ','), book ? cat(' in ', I(book)) : '', extra ? (book ? ', ' : ' ') + extra : '', ' ', facts(chPlace(r)), pg || r.pages ? ', ' + (pg || chPages(r.pages)) : '');
      // "…in Book, ed. X, 4th ed. (New York: Routledge, 2020), 120."
      body = fixCommas(body);
      break;
    }
    case 'article-journal': body = cat(quoted(M(title), ','), ' ', chJournal(r, true, pg || artOf(r) || (r.pages ? chPages(r.pages) : ''))); break;
    case 'article-newspaper': case 'article-magazine': body = cat(quoted(M(title), ','), ' ', asTyped(r.container) ? cat(I(asTyped(r.container)), ', ') : '', mdy(r.issued) || 'n.d.', pg ? ', ' + pg : ''); break;
    case 'webpage': case 'video': body = list([quoted(M(title), ','), asTyped(r.container) ? R(asTyped(r.container) + (r.type === 'video' ? ' video,' : ',')) : r.type === 'video' ? R('video,') : '', r.issued?.year ? R(mdy(r.issued)) : r.accessed ? R('accessed ' + mdy(r.accessed)) : ''], ' '); break;
    case 'thesis': body = cat(quoted(M(title)), ' (', [r.genre || 'thesis', r.publisher, chYear(r)].filter(Boolean).join(', '), ')', pg ? ', ' + pg : ''); break;
    default: {
      const t = I(title);
      const mid = [ed, tr, r.type === 'report' && r.number ? (numbered(r.number) ? r.number : 'report no. ' + r.number) : ''].filter(Boolean).join(', ');
      body = cat(t, mid ? ', ' + mid : '', ' ', facts(chPlace(r)), pg ? ', ' + pg : '');
    }
  }
  const url = link(r);
  const full = dot(cat(parts.length ? [parts[0], ', '] : [], body, url ? ', ' + url : ''));
  const shortTitle = cased(r, shortTitleOf(r), 'chicago17-notes');
  const shortWho = people.length ? chicagoShortAuthors(people) : editorsLead ? chicagoShortAuthors(r.editor) : '';
  const st = quotedTitle ? quoted(M(shortTitle), pg ? ',' : '') : cat(I(shortTitle), pg ? ',' : '');
  const short = dot(cat(shortWho ? shortWho + ', ' : '', st, pg ? ' ' + pg : ''));
  return { full: curly(full), short: curly(short) };
}
// Tidies ", ," and ",," left where an optional piece was missing.
const fixCommas = (runs) => merge(runs.map((r) => ({ ...r, text: r.text.replace(/,\s*,/g, ',').replace(/,"\s*,/g, ',"') })));
function chicagoAuthorDateCite(r, { page, narrative, context } = {}) {
  const people = creatorsOf(r);
  if (!r.title && !people.length) return [];
  const yr = chYear(r), sfx = context?.suffix || '';
  const when = (yr === 'n.d.' ? 'n.d.' + (sfx ? '-' + sfx : '') : yr + sfx);
  const pg = page ? chPages(page) : '';
  const who = people.length ? R(chicagoShortAuthors(people)) : isPart(r.type) || r.type === 'webpage' ? quoted(M(titleCase(shortTitleOf(r), 'chicago'))) : I(titleCase(shortTitleOf(r), 'chicago'));
  const sep = yr === 'n.d.' || yr === 'forthcoming' ? ', ' : ' ';
  if (narrative) return cat(who, ' (', when, pg ? ', ' + pg : '', ')');
  return cat('(', who, sep, when, pg ? ', ' + pg : '', ')');
}

// ---------- Harvard (Cite Them Right) ----------

const harvardAccessed = (r) => r.accessed ? ' (Accessed: ' + dmy(r.accessed, MONTHS) + ')' : '';
function harvardRef(r, context) {
  const people = r.author;
  const editorsLead = !people.length && r.editor.length && (!r.title || (r.type !== 'chapter' && r.type !== 'paper-conference'));
  const d = r.issued, sfx = context?.suffix || '';
  const yr = inPress(d) ? 'forthcoming' : year(d) ? year(d) + sfx : d?.literal || 'no date' + (sfx ? ' ' + sfx : '');
  const title = cased(r, r.title, 'harvard');
  const head = [];
  if (people.length) head.push(harvardAuthors(people));
  else if (editorsLead) head.push(harvardAuthors(r.editor) + ' (' + (r.editor.length > 1 ? 'eds' : 'ed.') + ')');
  const titleRuns = title ? (isPart(r.type) ? quoted(M(title), '', { open: "'", close: "'", inside: false }) : I(title)) : [];
  let out;
  if (head.length) out = cat(head[0], ' (', yr, ')', title ? [' ', titleRuns] : []);
  else if (title) out = cat(titleRuns, ' (', yr, ')');
  else return [];
  const ed = editionText(r.edition, { word: 'edn', revised: 'Rev.' });
  const pubPlace = [r.place, r.publisher].filter(Boolean).join(': ');
  const url = doiUrl(r.doi) || cleanUrl(r.url);
  const available = url ? 'Available at: ' + url + (doiUrl(r.doi) ? '' : harvardAccessed(r)) : '';
  const sentences = [];
  const container = asTyped(r.container);
  switch (r.type) {
    case 'article-journal': case 'article-magazine': case 'article-newspaper': {
      const bits = [container ? I(container) : ''];
      if (r.volume || r.issue) bits.push((r.volume || '') + (r.issue ? '(' + r.issue + ')' : ''));
      if (r.type === 'article-newspaper' || (r.type === 'article-magazine' && !r.volume)) { if (d?.month) bits.push((d.day ? d.day + ' ' : '') + MONTHS[d.month - 1]); }
      if (artOf(r)) bits.push(artOf(r)); else if (r.pages) bits.push(pagesWord(r.pages));
      out = cat(out, ', ', list(bits, ', '));
      out = dot(out);
      break;
    }
    case 'chapter': case 'paper-conference': {
      const book = r.type === 'chapter' ? cased(r, r.container, 'harvard') : container;
      out = cat(out, ', in ', r.editor.length ? harvardAuthors(r.editor) + ' (' + (r.editor.length > 1 ? 'eds' : 'ed.') + ') ' : '', book ? I(book) : '');
      out = dot(out);
      if (ed) sentences.push(ed + '.');
      const tailBits = [pubPlace, r.pages ? pagesWord(r.pages) : ''].filter(Boolean).join(', ');
      if (tailBits) sentences.push(tailBits + '.');
      break;
    }
    case 'thesis': out = dot(out); sentences.push(dot(R([r.genre || 'Thesis', r.publisher].filter(Boolean).join('. ')))); break;
    case 'webpage': case 'video': out = dot(out); break;
    case 'report': out = dot(out); if (r.number) sentences.push(dot(R(numbered(r.number) ? r.number : 'Report no. ' + r.number))); if (pubPlace) sentences.push(pubPlace + '.'); break;
    default: {
      out = dot(out);
      if (r.translator.length) sentences.push('Translated by ' + andList(r.translator.map((p) => p.literal || [initials(p.given, { spaced: false }), familyOf(p)].filter(Boolean).join(' ')), { serial: false }) + '.');
      if (r.editor.length && !editorsLead) sentences.push('Edited by ' + andList(r.editor.map((p) => p.literal || [initials(p.given, { spaced: false }), familyOf(p)].filter(Boolean).join(' ')), { serial: false }) + '.');
      if (ed) sentences.push(ed + '.');
      if (pubPlace) sentences.push(pubPlace + '.');
    }
  }
  if (available) sentences.push(available + '.');
  return cat(out, sentences.flatMap((x) => [' ', x]));
}
function harvardCite(r, { page, narrative, context } = {}) {
  const people = creatorsOf(r);
  if (!r.title && !people.length) return [];
  const d = r.issued, sfx = context?.suffix || '';
  const yr = inPress(d) ? 'forthcoming' : year(d) ? year(d) + sfx : 'no date' + (sfx ? ' ' + sfx : '');
  const pg = page ? pagesWord(page) : '';
  const who = people.length ? R(people.length >= 4 ? familyOnly(people[0]) + ' et al.' : andList(people.map(familyOnly), { serial: false })) : I(sentenceCase(shortTitleOf(r)));
  const when = [yr, pg].filter(Boolean).join(', ');
  return narrative ? cat(who, ' (', when, ')') : cat('(', who, ', ', when, ')');
}

// ---------- IEEE ----------

function ieeeRef(r) {
  const people = r.author;
  const editorsLead = !people.length && r.editor.length && (!r.title || (r.type !== 'chapter' && r.type !== 'paper-conference'));
  const who = people.length ? ieeeAuthors(people) : editorsLead ? ieeeAuthors(r.editor) + ', ' + (r.editor.length > 1 ? 'Eds.' : 'Ed.') : '';
  const part = isPart(r.type) || ['thesis', 'report', 'webpage', 'video'].includes(r.type);
  const title = cased(r, r.title, 'ieee', part ? 'part' : 'work');
  if (!who && !title) return [];
  const d = r.issued;
  const byDay = ['article-newspaper', 'webpage', 'video'].includes(r.type), byYear = r.type === 'book';
  const when = inPress(d) ? 'to be published' : d?.year ? (byYear ? '' : d.month ? IEEE_MONTHS[d.month - 1] + ' ' + (d.day && byDay ? d.day + ', ' : '') : d.season ? d.season + ' ' : '') + year(d) : d?.literal || '';
  const doi = cleanDoi(r.doi), url = cleanUrl(r.url);
  const container = r.type === 'chapter' ? cased(r, r.container, 'ieee') : asTyped(r.container);
  const ed = editionText(r.edition);
  const pg = artOf(r) ? 'Art. no. ' + artOf(r) : r.pages ? pagesWord(r.pages) : '';
  const pubPlace = [r.place, r.publisher].filter(Boolean).join(': ');
  const online = !doi && url ? ' [Online]. Available: ' + url : '';
  const withDoi = (runs) => doi ? cat(runs, ', doi: ', doi, '.') : dot(runs);
  if (r.type === 'book' || (!part && r.type !== 'thesis')) {
    // Author, *Title*, 2nd ed. City: Publisher, year.
    const t = title ? cat(I(title), ed ? ', ' + ed : '', r.editor.length && !editorsLead ? ', ' + ieeeAuthors(r.editor) + ', ' + (r.editor.length > 1 ? 'Eds' : 'Ed') : '') : [];
    const lead = who ? cat(who, title ? ', ' : '', t) : t;
    const facts = [pubPlace, when].filter(Boolean).join(', ');
    return cat(withDoi(facts ? cat(dot(lead), ' ', facts) : lead), online);
  }
  const q = title ? quoted(M(title), ',') : [];
  const lead = who ? cat(who, ', ', q) : q;
  let out;
  switch (r.type) {
    case 'chapter': case 'paper-conference': {
      const eds = r.editor.length ? ieeeAuthors(r.editor) + ', ' + (r.editor.length > 1 ? 'Eds.' : 'Ed.') : '';
      if (r.type === 'chapter') {
        const facts = [pubPlace, when].filter(Boolean).join(', ');
        out = cat(lead, ' in ', container ? I(container) : '', ed ? ', ' + ed : '', eds ? ', ' + eds : '');
        out = cat(eds ? out : dot(out), facts || pg ? ' ' : '', [facts, pg].filter(Boolean).join(', '));
        return cat(withDoi(out), online);
      }
      out = cat(lead, ' in ', container ? I(container) : '', eds ? ', ' + eds : '', r.place ? ', ' + r.place : '', when ? ', ' + when : '', pg ? ', ' + pg : '');
      return cat(withDoi(out), online);
    }
    case 'article-journal': case 'article-magazine': case 'article-newspaper':
      out = cat(lead, container ? cat(' ', I(container)) : '', r.volume ? ', vol. ' + r.volume : '', r.issue ? ', no. ' + r.issue : '', pg ? ', ' + pg : '', when ? ', ' + when : '');
      return cat(withDoi(out), online);
    case 'thesis':
      return cat(withDoi(cat(lead, ' ', [r.genre || 'Thesis', r.publisher, r.place, when].filter(Boolean).join(', '))), online);
    case 'report':
      return cat(withDoi(cat(lead, ' ', [r.publisher, r.place, r.number ? (numbered(r.number) ? r.number : 'Rep. ' + r.number) : '', when].filter(Boolean).join(', '))), online);
    case 'webpage': case 'video': {
      // Author, "Title," Site. Accessed: Jul. 6, 2015. [Online]. Available: URL
      const site = [container, r.type === 'video' ? '' : '', when].filter(Boolean).join(', ');
      out = site ? cat(lead, ' ', site, '.') : cat(lead.length ? cat(lead.slice(0, -1), { ...lead[lead.length - 1], text: lead[lead.length - 1].text.replace(/,"$/, '."').replace(/,$/, '.') }) : []);
      if (r.accessed) out = cat(out, ' Accessed: ', mdy(r.accessed, IEEE_MONTHS), '.');
      const kind = r.type === 'video' ? ' [Online Video].' : ' [Online].';
      return url || doi ? cat(out, kind, ' Available: ', doi ? 'https://doi.org/' + doi : url) : out;
    }
  }
  return dot(lead);
}
function ieeeCite(r, { page, context } = {}) {
  const pg = page ? pagesWord(page) : '';
  return R('[' + (context?.number || 1) + (pg ? ', ' + pg : '') + ']');
}

// ---------- Entry points ----------

// Typographic quotation marks and apostrophes, as the manuals print them. Web addresses are left alone.
// Works on the whole entry at once, so a mark at the edge of an italic run still knows what is next to it.
const OPENS = /[\s(\[{—–-]/;
export function curly(runs) {
  const plain = plainText(runs), chars = Array.from({ length: plain.length }, (_, i) => plain[i]);
  const inLink = new Uint8Array(plain.length);
  for (const m of plain.matchAll(/(?:https?:\/\/|www\.)\S+|\S+\.[a-z]{2,}\/\S*/gi)) inLink.fill(1, m.index, m.index + m[0].length);
  for (let i = 0; i < chars.length; i++) {
    if (inLink[i] || (chars[i] !== '"' && chars[i] !== "'")) continue;
    const before = chars[i - 1], next = chars[i + 1], opening = (i === 0 || OPENS.test(before) || before === '“' || before === '‘') && next !== undefined && !/\s/.test(next);
    if (chars[i] === '"') chars[i] = opening ? '“' : '”';
    else chars[i] = opening && !/\d/.test(next) ? '‘' : '’';   // '90s and rock 'n' roll keep an apostrophe
  }
  let at = 0;
  return runs.map((r) => { const text = chars.slice(at, at + r.text.length).join(''); at += r.text.length; return { ...r, text }; });
}

// The reference-list entry. `context` comes from arrange() in cite-model.js.
export function reference(record, style, context = {}) {
  try {
    const r = record && typeof record === 'object' ? normalize(record) : {};
    const safe = { ...r, author: r.author || [], editor: r.editor || [], translator: r.translator || [] };
    const runs = style === 'mla9' ? mlaRef(safe, context) : style === 'chicago17-notes' ? chicagoBib(safe, context, false) : style === 'chicago17-author-date' ? chicagoBib(safe, context, true)
      : style === 'harvard' ? harvardRef(safe, context) : style === 'ieee' ? ieeeRef(safe, context) : apaRef(safe, context);
    // An entry with no title and no author still shows in the list, so it can be found, finished or deleted.
    if (!runs.length && !isEmpty(safe)) return curly(cat(list([asTyped(safe.container), safe.publisher, year(safe.issued), link(safe)].filter(Boolean), '. ')));
    return curly(runs);
  } catch { return []; }
}
// The in-text citation: parenthetical, or narrative where the style has one.
// Chicago notes gives the full note, or the short note with { short: true }; IEEE gives [n].
export function inText(record, style, { page = '', narrative = false, short = false, context = {} } = {}) {
  try {
    const r = record && typeof record === 'object' ? normalize(record) : {};
    const safe = { ...r, author: r.author || [], editor: r.editor || [], translator: r.translator || [] };
    const opts = { page: String(page || '').trim(), narrative, context };
    if (style === 'mla9') return curly(mlaCite(safe, opts));
    if (style === 'chicago17-notes') { const notes = chicagoNotes(safe, opts); return short ? notes.short : notes.full; }
    if (style === 'chicago17-author-date') return curly(chicagoAuthorDateCite(safe, opts));
    if (style === 'harvard') return curly(harvardCite(safe, opts));
    if (style === 'ieee') return ieeeCite(safe, opts);
    return curly(apaCite(safe, opts));
  } catch { return []; }
}

// ---------- What each type asks for ----------

const BASE = {
  book: ['author', 'editor', 'translator', 'title', 'edition', 'volume', 'publisher', 'place', 'issued', 'doi', 'url'],
  chapter: ['author', 'title', 'editor', 'translator', 'container', 'edition', 'pages', 'publisher', 'place', 'issued', 'doi', 'url'],
  'article-journal': ['author', 'title', 'container', 'volume', 'issue', 'pages', 'issued', 'doi', 'url', 'accessed'],
  'article-newspaper': ['author', 'title', 'container', 'pages', 'issued', 'url', 'accessed'],
  'article-magazine': ['author', 'title', 'container', 'volume', 'issue', 'pages', 'issued', 'doi', 'url', 'accessed'],
  webpage: ['author', 'title', 'container', 'publisher', 'issued', 'url', 'accessed'],
  report: ['author', 'title', 'number', 'edition', 'publisher', 'place', 'issued', 'doi', 'url', 'accessed'],
  thesis: ['author', 'title', 'genre', 'publisher', 'place', 'container', 'issued', 'url', 'accessed'],
  'paper-conference': ['author', 'title', 'editor', 'container', 'pages', 'publisher', 'place', 'issued', 'doi', 'url'],
  video: ['author', 'title', 'container', 'medium', 'issued', 'url', 'accessed'],
};
// Fields a style never prints for a type are not asked for.
const UNUSED = {
  apa7: ['place', 'accessed'], mla9: ['place'], harvard: [], ieee: [], 'chicago17-notes': [], 'chicago17-author-date': [],
};
const UNUSED_BY_TYPE = {
  apa7: { webpage: ['publisher'] }, mla9: { video: ['medium'], thesis: ['container'] }, 'chicago17-notes': { video: ['medium'], thesis: ['container'] }, 'chicago17-author-date': { video: ['medium'], thesis: ['container'] },
  harvard: { video: ['medium'], webpage: ['container', 'publisher'], thesis: ['container'] }, ieee: { video: ['medium'], thesis: ['container'], webpage: ['publisher'] },
};
export function fieldsFor(type, style) {
  const skip = new Set([...(UNUSED[style] || []), ...(UNUSED_BY_TYPE[style]?.[type] || [])]);
  return (BASE[type] || BASE.book).filter((f) => !skip.has(f));
}

// What the style wants that this entry lacks, said plainly. Never blocks anything.
export function missing(record, style) {
  const r = record || {}, out = [], name = styleName(style);
  const has = (f) => !!(r[f] && String(r[f]).trim());
  if (!has('title') && !r.author?.length && !r.editor?.length) return ['Add a title or an author to make an entry.'];
  if (!r.author?.length && !r.editor?.length) out.push(style === 'ieee' ? 'No author: the entry starts with the title.' : 'No author: the title takes the author’s place, and the in-text citation uses a short title.');
  if (!has('title')) out.push(name + ' wants a title.');
  const y = r.issued?.year || r.issued?.literal;
  if (!y) out.push(style === 'apa7' ? 'APA wants a year. Without one it prints n.d.' : style === 'harvard' ? 'Harvard wants a year. Without one it prints “no date”.' : style.startsWith('chicago') ? 'Chicago wants a year. Without one it prints n.d.' : name + ' wants a date. It is left out.');
  const want = (f, msg) => { if (fieldsFor(r.type, style).includes(f) && !has(f)) out.push(msg); };
  if (['article-journal', 'article-magazine', 'article-newspaper'].includes(r.type)) want('container', 'Add the ' + (r.type === 'article-journal' ? 'journal' : r.type === 'article-newspaper' ? 'newspaper' : 'magazine') + ' name.');
  if (r.type === 'chapter') want('container', 'Add the title of the book the chapter is in.');
  if (r.type === 'paper-conference') want('container', 'Add the name of the proceedings.');
  if (['book', 'report'].includes(r.type) && !(r.type === 'report' && style === 'apa7' && r.author?.length === 1 && r.author[0].literal)) want('publisher', 'Add the publisher.');
  if (r.type === 'chapter' || r.type === 'article-journal') want('pages', 'Add the page range.');
  if (r.type === 'thesis') want('publisher', 'Add the university.');
  if (['webpage', 'video'].includes(r.type) && !has('url')) out.push('Add the web address.');
  if (['webpage', 'video'].includes(r.type) && ['mla9', 'harvard', 'ieee'].includes(style) && !r.accessed && !r.issued?.year) out.push('No date on the page? Add the day you looked at it.');
  if (style === 'chicago17-notes' && ['book', 'report'].includes(r.type) && !has('place') && has('publisher')) out.push('Chicago gives the city of the publisher. It is left out.');
  if (style === 'ieee' && r.type === 'book' && !has('place')) out.push('IEEE gives the city of the publisher. It is left out.');
  if (r.doi && !cleanDoi(r.doi)) out.push('That DOI doesn’t look right: it should start with 10. It is left out.');
  return out;
}

// ---------- Whole lists ----------

// Every entry formatted, in the style's order: [{ record, index, context, runs, label }]. Empty records are left out.
export function formatList(records, style) {
  return arrange(records || [], style).filter((c) => !isEmpty(c.record)).map((context) => ({ record: context.record, index: context.index, context, runs: reference(context.record, style, context), label: label(style, context) })).filter((e) => e.runs.length);
}
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export const runsHtml = (runs) => runs.map((r) => r.italic ? '<i>' + esc(r.text) + '</i>' : esc(r.text)).join('');
// A document for the Word and PDF writers: the list's heading, then one paragraph per entry with a half-inch hanging indent.
export function listDocument(records, style, { double = false } = {}) {
  const entries = formatList(records, style);
  const spaced = double && style !== 'ieee' && style !== 'harvard';
  // The heading as the manuals set it: the size of the text, centred (bold in APA), or at the left margin and bold (Harvard, IEEE).
  const left = style === 'ieee' || style === 'harvard';
  const blocks = [{ t: 'p', ...(left ? {} : { align: 'center' }), ...(spaced ? { line: 2 } : {}), runs: [{ text: listTitle(style), ...(left || style === 'apa7' ? { b: true } : {}) }] }];
  for (const e of entries) blocks.push({ t: 'p', hang: 36, ...(spaced ? { line: 2 } : {}), runs: [...(e.label ? [{ text: e.label + '\t' }] : []), ...e.runs.map((r) => r.italic ? { text: r.text, i: true } : { text: r.text })] });
  // One-inch margins on A4.
  return { title: '', font: 'serif', bodySize: 12, page: { width: 595.28, height: 841.89, top: 72, right: 72, bottom: 72, left: 72 }, blocks };
}
export function listText(records, style) {
  const entries = formatList(records, style);
  return listTitle(style) + '\n\n' + entries.map((e) => (e.label ? e.label + ' ' : '') + plainText(e.runs)).join('\n\n') + '\n';
}
// For the clipboard: italics survive a paste into Word, Google Docs or Pages.
export function listHtml(records, style, { double = false } = {}) {
  const entries = formatList(records, style);
  const css = 'padding-left:0.5in;text-indent:-0.5in;margin:0 0 ' + (double ? '0' : '0.5em') + ';' + (double && style !== 'ieee' && style !== 'harvard' ? 'line-height:2;' : '');
  return '<p style="text-align:' + (style === 'ieee' || style === 'harvard' ? 'left' : 'center') + (style === 'ieee' || style === 'harvard' || style === 'apa7' ? ';font-weight:bold' : '') + '">' + esc(listTitle(style)) + '</p>' + entries.map((e) => '<p style="' + css + '">' + (e.label ? esc(e.label) + ' ' : '') + runsHtml(e.runs) + '</p>').join('');
}
