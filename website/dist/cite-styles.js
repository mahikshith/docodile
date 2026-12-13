// The six citation styles. Every formatter returns rich text as runs,
// [{ text, italic? }], so italics survive in Word, PDF, HTML and the clipboard.
// A title may hold its own italics as *...*; inside an italic title they turn
// back to roman, as the manuals ask. Patterns per style and type are listed in
// docs/conversions.md (Citations). Nothing is looked up or guessed: a missing
// field is left out, or printed the way the style says to (n.d.).
import { sentenceCase, titleCase, unbrace, initials, familyOf, formatPages, pageParts, isRange, editionText, editionOf, ordinal, doiUrl, cleanDoi, cleanUrl, inPress, MONTHS, creatorsOf, arrange, isEmpty, normalize, NUMBERED, oscolaPart, MORE_ROLES } from './cite-model.js';

export const STYLES = [
  { id: 'apa7', name: 'APA 7' }, { id: 'mla9', name: 'MLA 9' }, { id: 'chicago17-notes', name: 'Chicago notes' },
  { id: 'chicago17-author-date', name: 'Chicago author-date' }, { id: 'harvard', name: 'Harvard' }, { id: 'ieee', name: 'IEEE' },
  { id: 'ama11', name: 'AMA 11' }, { id: 'vancouver', name: 'Vancouver' }, { id: 'oscola4', name: 'OSCOLA' },
];
export const STYLE_IDS = STYLES.map((s) => s.id);
const TITLES = { apa7: 'References', ieee: 'References', mla9: 'Works Cited', 'chicago17-notes': 'Bibliography', 'chicago17-author-date': 'Reference List', harvard: 'Reference list', ama11: 'References', vancouver: 'References', oscola4: 'Bibliography' };
// A list with annotations is an annotated bibliography (OSCOLA keeps its tables).
export const listTitle = (style, { annotated = false } = {}) => annotated && style !== 'oscola4' ? 'Annotated Bibliography' : TITLES[style] || 'References';
// OSCOLA's three parts, in order.
export const OSCOLA_PARTS = ['Table of cases', 'Table of legislation', 'Bibliography'];
export const styleName = (style) => STYLES.find((s) => s.id === style)?.name || style;
// Author-date styles add a/b to the year; IEEE numbers entries in the order they were added.
export const isAuthorDate = (style) => ['apa7', 'harvard', 'chicago17-author-date'].includes(style);
export const label = (style, context) => style === 'ieee' ? '[' + (context?.number || 1) + ']' : style === 'ama11' || style === 'vancouver' ? (context?.number || 1) + '.' : '';
// Styles whose in-text citation is a footnote.
export const isNoteStyle = (style) => style === 'chicago17-notes' || style === 'oscola4';

// ---------- Runs ----------

export const plainText = (runs) => (runs || []).map((r) => r.text).join('');
function merge(runs) {
  const out = [];
  for (const r of runs) {
    if (!r || !r.text) continue;
    const last = out[out.length - 1];
    if (last && !!last.italic === !!r.italic && !!last.sup === !!r.sup) last.text += r.text;
    else out.push({ text: r.text, ...(r.italic ? { italic: true } : {}), ...(r.sup ? { sup: true } : {}) });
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

const CASE = { apa7: 'sentence', harvard: 'sentence', mla9: 'mla', 'chicago17-notes': 'chicago', 'chicago17-author-date': 'chicago', ieee: 'apa', ama11: 'apa', vancouver: 'sentence', oscola4: 'chicago' };
// A work's title in the style's capitals: IEEE article titles are in sentence case, its book titles in title case.
function cased(record, text, style, kind = 'work') {
  if (!text) return '';
  if (record.keepCase) return unbrace(text);
  let mode = CASE[style];
  if ((style === 'ieee' || style === 'ama11') && kind === 'part') mode = 'sentence';
  // AMA, like Vancouver, has a small letter after a colon in an article's title.
  if (style === 'ama11' && kind === 'part') return vSentence(record, text);
  return mode === 'sentence' ? sentenceCase(text) : titleCase(text, mode);
}
// Does this style print this entry's title in sentence case? (The page offers to keep a name's capital then.)
export const sentenceCased = (record, style) => !record?.keepCase && (CASE[style] === 'sentence' || (style === 'ieee' && (isPart(record?.type) || ['thesis', 'report', 'webpage', 'video'].includes(record?.type))) || (style === 'ama11' && isPart(record?.type)));
const asTyped = (text) => unbrace(text || '');
// Works that stand alone (italic titles) and parts of something larger (quoted titles).
const STANDALONE = ['book', 'report', 'thesis', 'webpage', 'video', 'software', 'dataset', 'film', 'preprint', 'presentation', 'artwork', 'legislation'];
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
// A record that says "and others" (BibTeX's "and others") lists fewer people than wrote it: et al. follows the names.
const more = (people, text, sep = ', ') => people.etal && !/et al\.?$/.test(text) ? text + sep + 'et al.' : text;
function apaAuthors(people) {
  const names = people.map(apaName);
  if (people.etal) return more(people, names.join(', '));
  if (names.length === 1) return names[0];
  if (names.length <= 20) return names.slice(0, -1).join(', ') + ', & ' + names[names.length - 1];
  return names.slice(0, 19).join(', ') + ', . . . ' + names[names.length - 1];
}
function mlaAuthors(people) {
  if (people.etal) return invertedFull(people[0]) + ', et al.';
  if (people.length === 1) return invertedFull(people[0]);
  if (people.length === 2) return invertedFull(people[0]) + ', and ' + directFull(people[1]);
  return invertedFull(people[0]) + ', et al.';
}
function chicagoBibAuthors(people) {
  const shown = people.length > 10 ? people.slice(0, 7) : people;
  const names = shown.map((p, i) => i ? directFull(p) : invertedFull(p));
  if (people.length > 10 || people.etal) return names.join(', ') + ', et al.';
  if (names.length === 2) return names[0] + ', and ' + names[1];
  return andList(names);
}
const chicagoNoteAuthors = (people) => people.length >= 4 || people.etal ? directFull(people[0]) + ' et al.' : andList(people.map(directFull));
const chicagoShortAuthors = (people) => people.length >= 4 || people.etal ? familyOnly(people[0]) + ' et al.' : andList(people.map(familyOnly));
const harvardAuthors = (people) => people.etal ? more(people, people.map(harvardName).join(', ')) : andList(people.map(harvardName), { serial: false });
const ieeeAuthors = (people) => people.length >= 7 || people.etal ? initialsFirst(people[0]) + ' et al.' : andList(people.map(initialsFirst), { serial: people.length > 2 });
// Editors inside a chapter or proceedings entry.
const apaEditors = (people) => { const names = people.map(initialsFirst); return (names.length === 2 ? names.join(' & ') : names.length > 2 ? names.slice(0, -1).join(', ') + ', & ' + names[names.length - 1] : names[0]) + (people.length > 1 ? ' (Eds.)' : ' (Ed.)'); };
const mlaEditedBy = (people) => 'edited by ' + (people.length >= 3 ? directFull(people[0]) + ' et al.' : andList(people.map(directFull)));

// ---------- Dates ----------

function apaDate(r, context) {
  const d = r.issued, sfx = context?.suffix || '';
  if (!d || (!d.year && !d.literal)) return '(n.d.' + (sfx ? '-' + sfx : '') + ')';
  if (inPress(d)) return '(in press' + (sfx ? '-' + sfx : '') + ')';
  if (!d.year) return '(' + d.literal + ')';
  const detail = DAY_TYPES.includes(r.type);
  const more = !detail ? '' : d.month ? ', ' + MONTHS[d.month - 1] + (d.day ? ' ' + d.day : '') : d.season ? ', ' + d.season : '';
  return '(' + year(d) + sfx + more + ')';
}
// Works dated to the day: the date is printed in full.
const DAY_TYPES = ['article-newspaper', 'article-magazine', 'webpage', 'video', 'podcast', 'tv-episode', 'post', 'blog-post', 'entry-encyclopedia', 'presentation', 'interview'];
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
  const n = people.etal ? Math.max(3, people.length) : people.length;
  if (people.length) who = R(n === 1 ? familyOnly(people[0]) : n === 2 ? familyOnly(people[0]) + (narrative ? ' and ' : ' & ') + familyOnly(people[1]) : familyOnly(people[0]) + ' et al.');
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
  // MLA files a film, an episode or a podcast under its title unless someone is named as its author.
  const people = ['film', 'tv-episode', 'podcast'].includes(r.type) ? r.author : creatorsOf(r);
  if (!r.title && !people.length) return [];
  const pg = page ? formatPages(page, { dash: '-', abbreviate: 'mla' }) : '';
  const short = mlaQuoted(r.type) ? quoted(M(titleCase(shortTitleOf(r), 'mla'))) : I(titleCase(shortTitleOf(r), 'mla'));
  let who;
  const n = people.etal ? Math.max(3, people.length) : people.length;
  if (people.length) who = R(n === 1 ? familyOnly(people[0]) : n === 2 ? familyOnly(people[0]) + ' and ' + familyOnly(people[1]) : familyOnly(people[0]) + ' et al.');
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
// The newer source types in Harvard, the Cite Them Right way:
// "Bigelow, K. (2008)" is not how a film is listed there: "*The hurt locker* (2008) Directed by Kathryn Bigelow. [Feature film]. Voltage Pictures."
function harvardSpecial(r, context) {
  const d = r.issued, sfx = context?.suffix || '';
  const yr = inPress(d) ? 'forthcoming' : year(d) ? year(d) + sfx : d?.literal || 'no date' + (sfx ? ' ' + sfx : '');
  const title = cased(r, r.title, 'harvard');
  if (!title) return null;
  const url = doiUrl(r.doi) || cleanUrl(r.url);
  const available = url ? ' Available at: ' + url + (doiUrl(r.doi) ? '' : harvardAccessed(r)) + '.' : '';
  const dayMonth = d?.month ? (d.day ? d.day + ' ' : '') + MONTHS[d.month - 1] : '';
  const q = (t) => quoted(M(t), '', { open: "'", close: "'", inside: false });
  const direct = (people) => andList(people.map(directFull), { serial: false });
  const who = (people) => people.length ? harvardAuthors(people) : '';
  const lead = (name, rest) => name ? cat(name, ' (', yr, ') ', rest) : cat(rest, ' (', yr, ')');
  const series = asTyped(r.container);
  switch (r.type) {
    case 'film': {
      const by = r.director.length ? ' Directed by ' + direct(r.director) + '.' : '';
      return cat(I(title), ' (', yr, ')', by, ' [' + (r.medium || 'Feature film') + '].', r.publisher ? [' ', dot(R(r.publisher))] : '', available);
    }
    case 'tv-episode': {
      const where = [r.volume ? 'Series ' + r.volume : '', r.number ? 'episode ' + r.number : ''].filter(Boolean).join(', ');
      return cat(q(title), ' (', yr, ')', series ? [' ', I(series)] : '', where ? ', ' + where : '', '.', list([r.publisher, dayMonth], ', ').length ? [' ', dot(list([r.publisher, dayMonth], ', '))] : '', available);
    }
    case 'podcast': {
      const name = who(r.host.length ? r.host : r.author);
      const what = I(series ? series + ': ' + title : title);
      return cat(lead(name, what), ' [Podcast].', dayMonth ? ' ' + dayMonth + '.' : '', available);
    }
    case 'post': {
      const name = who(r.author) || atHandle(r.handle);
      return cat(lead(name, q(title)), series ? ' [' + series + ']' : '', dayMonth ? ' ' + dayMonth + '.' : '.', available);
    }
    case 'blog-post':
      return cat(dot(cat(lead(who(r.author), q(title)), list([series ? I(series) : '', dayMonth], ', ').length ? [', ', list([series ? I(series) : '', dayMonth], ', ')] : '')), available);
    case 'entry-encyclopedia': {
      const book = series ? cat(', in ', r.editor.length ? harvardAuthors(r.editor) + ' (' + (r.editor.length > 1 ? 'eds' : 'ed.') + ') ' : '', I(series)) : '';
      const ed = editionText(r.edition, { word: 'edn', revised: 'Rev.' });
      const pub = [r.place, r.publisher].filter(Boolean).join(': ');
      return cat(dot(cat(lead(who(r.author), q(title)), book)), ed ? ' ' + ed + '.' : '', pub ? ' ' + pub + '.' : '', available);
    }
    case 'software': case 'dataset': {
      const version = versionText(r.edition);
      const maker = r.publisher && !sameName(r.publisher, who(r.author)) ? [' ', dot(R(r.publisher))] : '';
      return cat(lead(who(r.author), I(title)), version ? ' (' + version + ')' : '', ' [' + mediumOf(r) + '].', maker, available);
    }
    case 'presentation': {
      const where = list([series ? I(series) : '', r.place, dayMonth], ', ');
      return cat(lead(who(r.author), q(title)), r.medium && !/conference/i.test(r.medium) ? ' [' + r.medium + ']' : '', where.length ? [', ', dot(where)] : '.', available);
    }
    case 'artwork': {
      const home = [r.publisher, r.place].filter(Boolean).join(', ');
      return cat(lead(who(r.author), I(title)), r.medium ? ' [' + r.medium + '].' : '.', home ? [' ', dot(R(home))] : '', available);
    }
    case 'preprint': {
      const server = r.publisher || series;
      return cat(lead(who(r.author), q(title)), '.', server ? [' ', I(server), r.number && !doiUrl(r.doi) ? ', ' + r.number : '', '.'] : '', ' [Preprint].', available);
    }
    case 'interview': {
      const by = r.interviewer.length ? ' Interview with ' + direct(r.author) + '. Interviewed by ' + direct(r.interviewer) + (series ? ' for ' : '') : '';
      if (by) return cat(lead(who(r.author), q(title)), '.', by, series ? [I(series), dayMonth ? ', ' + dayMonth : ''] : '', '.', available);
      return null;
    }
  }
  return null;
}
function harvardCite(r, { page, narrative, context } = {}) {
  const byTitle = r.type === 'film' || r.type === 'tv-episode';
  const people = byTitle ? [] : r.type === 'podcast' && r.host?.length ? r.host : creatorsOf(r);
  if (!r.title && !people.length) return [];
  const d = r.issued, sfx = context?.suffix || '';
  const yr = inPress(d) ? 'forthcoming' : year(d) ? year(d) + sfx : 'no date' + (sfx ? ' ' + sfx : '');
  const pg = page ? pagesWord(page) : '';
  const who = people.length ? R(people.length >= 4 || people.etal ? familyOnly(people[0]) + ' et al.' : andList(people.map(familyOnly), { serial: false })) : r.type === 'tv-episode' ? quoted(M(sentenceCase(shortTitleOf(r))), '', { open: "'", close: "'", inside: false }) : I(sentenceCase(shortTitleOf(r)));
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
  // IEEE abbreviates journal names: the short name, when there is one.
  const container = r.type === 'chapter' ? cased(r, r.container, 'ieee') : r.type === 'article-journal' && r.containerShort ? asTyped(r.containerShort) : asTyped(r.container);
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

// ---------- The newer source types in APA, MLA and Chicago ----------
// Each style's documented form for software, AI chats, data sets, podcasts, films, TV, posts, encyclopedia entries,
// presentations, preprints, artworks and interviews. Where a manual gives no form, the nearest type's pattern is used (nearest()).

const VAN_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
// "1.2" → "Version 1.2"; "Mar 14 version" is kept as typed.
const versionText = (v, word = 'Version') => { const s = String(v || '').trim(); if (!s) return ''; return /version|^v\d/i.test(s) ? s : word + ' ' + s.replace(/^ver(?:sion|\.)?\s*/i, ''); };
const DEFAULT_MEDIUM = { dataset: 'Data set', podcast: 'Audio podcast episode', film: 'Film', 'tv-episode': 'TV series episode', post: 'Post', presentation: 'Conference presentation' };
const mediumOf = (r) => r.medium || (r.type === 'software' ? (r.aiChat ? 'Large language model' : 'Computer software') : DEFAULT_MEDIUM[r.type] || '');
const atHandle = (h) => { const s = String(h || '').trim(); return s ? (s.startsWith('@') ? s : '@' + s) : ''; };
const firstWords = (text, n) => { const words = String(text || '').split(/\s+/).filter(Boolean); return words.length > n ? words.slice(0, n).join(' ') : words.join(' '); };
// "A (Writer), & B (Director)": APA's list of people with their roles.
const apaRoles = (pairs) => pairs.length <= 1 ? (pairs[0] || '') : pairs.slice(0, -1).join(', ') + ', & ' + pairs[pairs.length - 1];
const plural = (n, one, many) => n > 1 ? many : one;
const sameName = (a, b) => !!a && !!b && String(a).toLowerCase() === String(b).toLowerCase();

// A type a style has no form of its own for, written as the nearest type it does have.
function nearest(r) {
  const o = { ...r };
  const m = (x) => { o.medium = r.medium || x; };
  switch (r.type) {
    case 'blog-post': case 'post': o.type = 'webpage'; break;
    case 'entry-encyclopedia': o.type = r.publisher || r.editor.length ? 'chapter' : 'webpage'; break;
    case 'preprint': o.type = 'report'; o.genre = r.genre || 'Preprint'; break;
    case 'presentation': o.type = 'paper-conference'; break;
    case 'dataset': o.type = 'report'; m('Data set'); o.edition = versionText(r.edition); break;
    case 'software': o.type = 'report'; m(mediumOf(r)); o.edition = versionText(r.edition); break;
    case 'podcast': o.type = 'video'; m('Podcast'); if (!r.author.length) o.author = r.host; break;
    case 'film': o.type = 'video'; m('Film'); if (!r.author.length) o.author = r.director; break;
    case 'tv-episode': o.type = 'video'; m('TV series episode'); if (!r.author.length) o.author = r.director; break;
    case 'artwork': o.type = r.url ? 'webpage' : 'book'; o.publisher = [r.publisher, r.place].filter(Boolean).join(', '); o.place = ''; break;
    case 'interview': o.type = r.container ? 'article-magazine' : 'webpage'; break;
  }
  return o;
}

function apaSpecial(r, context) {
  const url = link(r);
  const ending = (parts) => cat(parts, url ? [' ', url] : []);
  const date = apaDate(r, context);
  const title = cased(r, r.title, 'apa7');
  // Who leads, the date, and the title with what follows it.
  const head = (lead, titleRuns) => lead ? [dot(R(lead)), ' ', date + '.', titleRuns.length ? [' ', dot(titleRuns)] : []] : titleRuns.length ? [dot(titleRuns), ' ', date + '.'] : [];
  switch (r.type) {
    case 'software': case 'dataset': return apaRef({ ...r, type: 'book', edition: versionText(r.edition), medium: mediumOf(r), volume: '' }, context);
    case 'preprint': return apaRef({ ...r, type: 'book', volume: '', edition: '' }, context);
    case 'artwork': return apaRef({ ...r, type: 'book', publisher: [r.publisher, r.place].filter(Boolean).join(', '), place: '', edition: '', volume: '' }, context);
    case 'blog-post': return apaRef({ ...r, type: 'article-newspaper', pages: '' }, context);
    case 'interview': return r.personal ? [] : apaRef({ ...r, type: r.container ? 'article-magazine' : 'webpage' }, context);
    case 'podcast': {
      const hosts = r.host || [];
      const lead = r.author.length ? apaAuthors(r.author) : hosts.length ? apaAuthors(hosts) + ' (' + plural(hosts.length, 'Host', 'Hosts') + ')' : '';
      const parts = head(lead, title ? cat(M(title), r.number ? ' (No. ' + r.number + ')' : '', ' [' + mediumOf(r) + ']') : []);
      if (!parts.length) return [];
      // The name of a show is a name: it keeps the capitals it was typed with.
      if (r.container) parts.push(' ', dot(cat('In ', I(asTyped(r.container)))));
      if (r.publisher) parts.push(' ', dot(R(r.publisher)));
      return ending(parts);
    }
    case 'film': {
      const lead = r.director?.length ? apaAuthors(r.director) + ' (' + plural(r.director.length, 'Director', 'Directors') + ')' : r.author.length ? apaAuthors(r.author) : '';
      const parts = head(lead, title ? cat(I(title), ' [' + mediumOf(r) + ']') : []);
      if (!parts.length) return [];
      if (r.publisher) parts.push(' ', dot(R(r.publisher)));
      return ending(parts);
    }
    case 'tv-episode': {
      const pairs = [...r.author.map((p) => apaName(p) + ' (Writer)'), ...(r.director || []).map((p) => apaName(p) + ' (Director)')];
      const se = [r.volume ? 'Season ' + r.volume : '', r.number ? 'Episode ' + r.number : ''].filter(Boolean).join(', ');
      const parts = head(apaRoles(pairs), title ? cat(M(title), se ? ' (' + se + ')' : '', ' [' + mediumOf(r) + ']') : []);
      if (!parts.length) return [];
      const prod = r.producer || [];
      if (r.container || prod.length) parts.push(' ', dot(cat('In ', prod.length ? apaRoles(prod.map(initialsFirst)).replace(/, & (?=[^,]+$)/, prod.length === 2 ? ' & ' : ', & ') + ' (Executive ' + plural(prod.length, 'Producer', 'Producers') + ')' + (r.container ? ', ' : '') : '', r.container ? I(asTyped(r.container)) : '')));
      if (r.publisher) parts.push(' ', dot(R(r.publisher)));
      return ending(parts);
    }
    case 'post': {
      const handle = atHandle(r.handle);
      const lead = r.author.length ? apaAuthors(r.author) + (handle ? ' [' + handle + ']' : '') : handle;
      const text = firstWords(unbrace(r.title), 20);
      const parts = head(lead, text ? cat(I(text), ' [' + mediumOf(r) + ']') : []);
      if (!parts.length) return [];
      if (r.container) parts.push(' ', dot(R(asTyped(r.container))));
      return ending(parts);
    }
    case 'entry-encyclopedia': {
      const parts = head(r.author.length ? apaAuthors(r.author) : '', title ? M(title) : []);
      if (!parts.length) return [];
      const ed = editionText(r.edition);
      if (r.container || r.editor.length) parts.push(' ', dot(cat('In ', r.editor.length ? apaEditors(r.editor) + (r.container ? ', ' : '') : '', r.container ? I(asTyped(r.container)) : '', ed ? ' (' + ed + ')' : '')));
      if (r.publisher && !sameName(r.publisher, r.author[0]?.literal) && !sameName(r.publisher, r.container)) parts.push(' ', dot(R(r.publisher)));
      // An undated page that changes: "Retrieved January 4, 2020, from".
      if (!r.issued?.year && r.accessed && cleanUrl(r.url) && !doiUrl(r.doi)) return cat(parts, ' Retrieved ' + mdy(r.accessed) + ', from ' + cleanUrl(r.url));
      return ending(parts);
    }
    case 'presentation': {
      const parts = head(r.author.length ? apaAuthors(r.author) : '', title ? cat(I(title), ' [' + mediumOf(r) + ']') : []);
      if (!parts.length) return [];
      const where = [asTyped(r.container), r.place].filter(Boolean).join(', ');
      if (where) parts.push(' ', dot(R(where)));
      return ending(parts);
    }
  }
  return null;
}

function mlaSpecial(r, context) {
  const url = mlaUrl(r);
  const title = cased(r, r.title, 'mla9');
  const lead = (people) => people.length ? (context?.repeat ? '---' : mlaAuthors(people)) : '';
  // Head sentences, then the elements after them, joined by commas and closed by a full stop.
  const build = (head, els) => {
    const out = [list(head.filter((h) => h && (typeof h === 'string' ? h : plainText(h))), ' ')];
    const body = list(els, ', ');
    if (plainText(body)) { const first = plainText(body); out.push(plainText(out[0]) ? ' ' : '', dot(/^\p{Ll}/u.test(first) && plainText(out[0]) && !body[0].italic ? cat(first[0].toUpperCase(), [{ ...body[0], text: body[0].text.slice(1) }, ...body.slice(1)]) : body)); }
    if (r.accessed && ['webpage', 'post', 'blog-post', 'podcast', 'entry-encyclopedia'].includes(r.type)) out.push(' ', 'Accessed ' + dmy(r.accessed, MLA_MONTHS) + '.');
    return cat(out);
  };
  const when = (d) => dmy(d, MLA_MONTHS);
  switch (r.type) {
    case 'software': case 'dataset': {
      const ai = r.type === 'software' && r.aiChat;
      const v = r.edition ? versionText(r.edition, ai ? 'version' : 'Version') : '';
      if (ai || (!r.author.length && r.type === 'software')) {
        // MLA's AI form: "“Prompt” prompt. *ChatGPT*, 13 Feb. version, OpenAI, 8 Mar. 2023, chat.openai.com/chat."
        const head = r.prompt ? [cat(quoted(R(unbrace(r.prompt))), ' prompt.')] : [];
        const els = [title ? I(title) : '', v, r.publisher, when(r.issued), url];
        const out = [list(head, ' ')];
        const body = list(els, ', ');
        if (plainText(body)) out.push(head.length ? ' ' : '', dot(body));
        return cat(out);
      }
      return build([lead(r.author) ? dot(R(lead(r.author))) : '', title ? dot(I(title)) : ''], [v, r.publisher, year(r.issued) || r.issued?.literal || '', url]);
    }
    case 'podcast': {
      const hosts = r.host || [];
      return build([lead(r.author) ? dot(R(lead(r.author))) : '', title ? quoted(M(title), '.') : ''], [r.container ? I(asTyped(r.container)) : '', hosts.length ? 'hosted by ' + andList(hosts.map(directFull)) : '', r.number ? 'episode ' + r.number : '', r.publisher, when(r.issued), url]);
    }
    case 'film': return build([lead(r.author) ? dot(R(lead(r.author))) : '', title ? dot(I(title)) : ''], [r.director?.length ? 'directed by ' + andList(r.director.map(directFull)) : '', r.publisher, year(r.issued) || r.issued?.literal || '', url]);
    case 'tv-episode': return build([title ? quoted(M(title), '.') : ''], [r.container ? I(asTyped(r.container)) : '', r.producer?.length ? 'created by ' + andList(r.producer.map(directFull)) : '', r.volume ? 'season ' + r.volume : '', r.number ? 'episode ' + r.number : '', r.publisher, when(r.issued), url]);
    case 'post': {
      const who = atHandle(r.handle) || lead(r.author);
      return build([who ? dot(R(who)) : '', r.title ? quoted(M(unbrace(r.title)), '.') : ''], [r.container ? I(asTyped(r.container)) : '', when(r.issued), url]);
    }
    case 'artwork': return build([lead(r.author) ? dot(R(lead(r.author))) : '', title ? dot(I(title)) : ''], [year(r.issued) || r.issued?.literal || '', r.publisher, r.place, url]);
    case 'interview': {
      const by = r.interviewer?.length ? 'Interview by ' + andList(r.interviewer.map(directFull)) + '.' : '';
      if (r.personal) return build([lead(r.author) ? dot(R(lead(r.author))) : '', title ? quoted(M(title), '.') : 'Personal interview.', by], [when(r.issued)]);
      return build([lead(r.author) ? dot(R(lead(r.author))) : '', title ? quoted(M(title), '.') : '', by], [r.container ? I(asTyped(r.container)) : '', r.publisher, when(r.issued), url]);
    }
    case 'presentation': {
      const out = build([lead(r.author) ? dot(R(lead(r.author))) : '', title ? quoted(M(title), '.') : ''], [asTyped(r.container), when(r.issued), r.place]);
      return mediumOf(r) ? cat(out, ' ', dot(R(mediumOf(r)))) : out;
    }
    case 'preprint': return build([lead(r.author) ? dot(R(lead(r.author))) : '', title ? quoted(M(title), '.') : ''], [r.publisher ? I(r.publisher) : '', when(r.issued), url]);
    case 'blog-post': case 'entry-encyclopedia': return mlaRef({ ...r, type: 'webpage' }, context);
  }
  return null;
}

// Chicago: the bibliography entry (dated: author-date) and the notes for the newer types.
function chicagoSpecialBib(r, context, dated) {
  const url = link(r);
  const title = cased(r, r.title, 'chicago17-notes');
  const yr = chYear(r), sfx = dated ? context?.suffix || '' : '';
  const yearText = (yr === 'forthcoming' ? 'Forthcoming' : yr) + (sfx ? (yr === 'n.d.' ? '-' : '') + sfx : '');
  // The date in the body: in full for notes and bibliography; month and day only in author-date (the year is up front).
  const day = (d = r.issued) => dated ? (d?.month ? MONTHS[d.month - 1] + (d.day ? ' ' + d.day : '') : '') : mdy(d);
  const out = [];
  const s = (x) => { if (x && (typeof x === 'string' ? x : plainText(x))) out.push(out.length ? ' ' : '', dot(typeof x === 'string' ? R(x) : x)); };
  const lead = (who) => { if (who) s(context?.repeat ? '———' : who); if (dated && (who || out.length)) s(yearText); };
  const bib = (people) => people.length ? chicagoBibAuthors(people) : '';
  const titleFirst = (runs) => { if (!out.length && dated) { s(runs); s(yearText); return; } s(runs); };
  switch (r.type) {
    case 'software': case 'dataset': {
      lead(bib(r.author));
      titleFirst(title ? I(title) : []);
      s(versionText(r.edition)); s(r.type === 'dataset' ? mediumOf(r) : '');
      s([r.publisher && !sameName(r.publisher, r.author[0]?.literal) ? r.publisher : '', day()].filter(Boolean).join(', '));
      break;
    }
    case 'podcast': {
      const hosts = r.host || [];
      lead(r.author.length ? bib(r.author) : hosts.length ? bib(hosts) + ', ' + plural(hosts.length, 'host', 'hosts') : '');
      titleFirst(title ? quoted(M(title), '.') : []);
      s(r.container ? I(asTyped(r.container)) : '');
      s(['Podcast audio', day()].filter(Boolean).join(', '));
      break;
    }
    case 'film': {
      // Author-date files a film under its director: "Bigelow, Kathryn, dir. 2008. *The Hurt Locker*."
      const byDirector = dated && !r.author.length && r.director?.length;
      lead(byDirector ? bib(r.director) + ', ' + plural(r.director.length, 'dir.', 'dirs.') : bib(r.author)); titleFirst(title ? I(title) : []);
      if (!byDirector) s(r.director?.length ? 'Directed by ' + andList(r.director.map(directFull)) : '');
      s([r.publisher, dated ? '' : yr === 'n.d.' ? '' : yr].filter(Boolean).join(', '));
      break;
    }
    case 'tv-episode':
      lead(bib(r.author)); titleFirst(title ? quoted(M(title), '.') : []); s(r.container ? I(asTyped(r.container)) : '');
      s([r.volume ? 'Season ' + r.volume : '', r.number ? (r.volume ? 'episode ' : 'Episode ') + r.number : ''].filter(Boolean).join(', '));
      s(r.director?.length ? 'Directed by ' + andList(r.director.map(directFull)) : ''); s([r.publisher, day()].filter(Boolean).join(', '));
      break;
    case 'post': lead(r.author.length ? bib(r.author) + (r.handle ? ' (' + atHandle(r.handle) + ')' : '') : atHandle(r.handle)); titleFirst(r.title ? quoted(M(unbrace(r.title)), '.') : []); s([asTyped(r.container), day()].filter(Boolean).join(', ')); break;
    case 'blog-post': lead(bib(r.author)); titleFirst(title ? quoted(M(title), '.') : []); s(r.container ? cat(I(asTyped(r.container)), ' (blog)') : ''); s(day()); break;
    case 'entry-encyclopedia':
      lead(bib(r.author)); titleFirst(title ? quoted(M(title), '.') : []);
      s(cat(r.container ? cat('In ', I(asTyped(r.container))) : '', r.editor.length ? ', edited by ' + andList(r.editor.map(directFull)) : ''));
      s(editionText(r.edition)); s([r.publisher, day()].filter(Boolean).join(', '));
      break;
    case 'presentation': {
      lead(bib(r.author)); titleFirst(title ? quoted(M(title), '.') : []);
      const kind = mediumOf(r);
      const at = /conference|presentation|paper|talk/i.test(kind) || !kind ? (r.container ? 'Presented at ' + asTyped(r.container) : '') : [kind, asTyped(r.container)].filter(Boolean).join(', ');
      s([at, r.place, day()].filter(Boolean).join(', '));
      break;
    }
    case 'preprint': lead(bib(r.author)); titleFirst(title ? quoted(M(title), '.') : []); s([r.publisher ? r.publisher + ' preprint' : 'Preprint', r.number, day()].filter(Boolean).join(', ')); break;
    case 'artwork': lead(bib(r.author)); titleFirst(title ? I(title) : []); if (!dated) s(yr === 'n.d.' ? '' : yr); s(r.medium); s([r.publisher, r.place].filter(Boolean).join(', ')); break;
    case 'interview': {
      lead(bib(r.author)); titleFirst(title ? quoted(M(title), '.') : []);
      s(r.interviewer?.length ? 'Interview by ' + andList(r.interviewer.map(directFull)) : r.personal ? 'Interview' : '');
      s(cat(r.container ? I(asTyped(r.container)) : '', day() ? (r.container ? ', ' : '') + day() : ''));
      break;
    }
    default: return null;
  }
  if (!out.length) return [];
  return cat(out, url ? [' ', url + '.'] : []);
}
function chicagoSpecialNote(r, page) {
  const url = link(r);
  const title = cased(r, r.title, 'chicago17-notes');
  const pg = page ? chPages(page) : '';
  const who = (people) => people.length ? chicagoNoteAuthors(people) : '';
  const parts = [];
  const add = (x) => { if (x && (typeof x === 'string' ? x : plainText(x))) parts.push(typeof x === 'string' ? R(x) : x); };
  const facts = (...bits) => { const t = bits.filter(Boolean).join(', '); return t ? '(' + t + ')' : ''; };
  const yr = chYear(r);
  let shortWho = r.author.length ? chicagoShortAuthors(r.author) : '';
  switch (r.type) {
    case 'software':
      if (r.aiChat) { add('Text generated by ' + unbrace(r.title || 'an AI chat')); add(r.publisher); add(mdy(r.issued)); break; }
    // falls through
    case 'dataset': add(who(r.author)); add(title ? cat(I(title), r.edition ? ', ' + versionText(r.edition) : '', ' ', facts(r.publisher, yr === 'n.d.' ? '' : yr)) : []); break;
    case 'podcast': { const hosts = r.host || []; add(r.author.length ? who(r.author) : hosts.length ? who(hosts) + ', ' + plural(hosts.length, 'host', 'hosts') : ''); if (!shortWho && hosts.length) shortWho = chicagoShortAuthors(hosts); add(title ? quoted(M(title)) : []); add(r.container ? I(asTyped(r.container)) : ''); add('podcast audio'); add(mdy(r.issued)); break; }
    case 'film': add(who(r.author)); add(title ? cat(I(title), r.director?.length ? ', directed by ' + andList(r.director.map(directFull)) : '', ' ', facts(r.publisher, yr === 'n.d.' ? '' : yr)) : []); break;
    case 'tv-episode': add(title ? quoted(M(title)) : []); add(r.container ? I(asTyped(r.container)) : ''); add(r.volume ? 'season ' + r.volume : ''); add(r.number ? 'episode ' + r.number : ''); add(r.director?.length ? 'directed by ' + andList(r.director.map(directFull)) : ''); add(r.publisher); add(mdy(r.issued)); break;
    case 'post': add(r.author.length ? who(r.author) + (r.handle ? ' (' + atHandle(r.handle) + ')' : '') : atHandle(r.handle)); add(r.title ? quoted(M(unbrace(r.title))) : []); add(asTyped(r.container)); add(mdy(r.issued)); break;
    case 'blog-post': add(who(r.author)); add(title ? quoted(M(title)) : []); add(r.container ? cat(I(asTyped(r.container)), ' (blog)') : ''); add(mdy(r.issued)); break;
    case 'entry-encyclopedia':
      // Chicago's own form for a reference work: "Wikipedia, s.v. “Oil Painting,” last modified December 8, 2019."
      if (!r.author.length && r.container) { add(cat(I(asTyped(r.container)), ', s.v. ', quoted(M(title)))); add(editionText(r.edition)); add(r.issued?.year ? (r.url ? 'last modified ' : '') + mdy(r.issued) : r.accessed ? 'accessed ' + mdy(r.accessed) : ''); }
      else { const f = facts(r.publisher, yr === 'n.d.' ? '' : yr); add(who(r.author)); add(title ? quoted(M(title)) : []); add(r.container ? cat('in ', I(asTyped(r.container)), r.editor.length ? ', ed. ' + andList(r.editor.map(directFull)) : '', f ? ' ' + f : '') : ''); }
      break;
    case 'presentation': add(who(r.author)); add(title ? cat(quoted(M(title)), ' ', facts([/conference|presentation|paper|talk/i.test(mediumOf(r)) || !mediumOf(r) ? (r.container ? 'paper presented at ' + asTyped(r.container) : '') : [mediumOf(r).toLowerCase(), asTyped(r.container)].filter(Boolean).join(', '), r.place, mdy(r.issued)].filter(Boolean).join(', '))) : []); break;
    case 'preprint': add(who(r.author)); add(title ? quoted(M(title)) : []); add(r.publisher ? r.publisher + ' preprint' : 'preprint'); add(r.number); add(mdy(r.issued)); break;
    case 'artwork': add(who(r.author)); add(title ? I(title) : []); add(yr === 'n.d.' ? '' : yr); add(r.medium); add(r.publisher); add(r.place); break;
    case 'interview': add(who(r.author)); add(title ? quoted(M(title)) : []); add(r.interviewer?.length ? 'interview by ' + andList(r.interviewer.map(directFull)) : 'interview'); add(r.container ? I(asTyped(r.container)) : ''); add(mdy(r.issued)); break;
    default: return null;
  }
  if (!parts.length) return { full: [], short: [] };
  let full = list(parts, ', ');
  full = cat(full, pg ? ', ' + pg : '', url ? ', ' + url : '');
  // A comma after a quoted title goes inside the marks: “Title,”.
  full = dot(merge(full.map((x) => ({ ...x, text: x.text.replace(/"\s*,/g, ',"').replace(/,"\s*,/g, ',"').replace(/," \(/g, '" (') }))));
  const quotedTitle = !['software', 'dataset', 'film', 'artwork'].includes(r.type);
  const st = cased(r, shortTitleOf(r), 'chicago17-notes');
  const short = r.type === 'software' && r.aiChat ? dot(R('Text generated by ' + unbrace(r.title || 'an AI chat') + (pg ? ', ' + pg : ''))) : !st ? dot(R([shortWho, pg].filter(Boolean).join(', '))) : dot(cat(shortWho ? shortWho + ', ' : '', quotedTitle ? quoted(M(st), pg ? ',' : '') : cat(I(st), pg ? ',' : ''), pg ? ' ' + pg : ''));
  return { full: curly(full), short: curly(short) };
}

// ---------- Court cases and statutes ----------

// Law reports that are numbered by year, so the year goes in square brackets even when there is a volume ("[2008] 1 AC 884").
const YEAR_REPORTS = /^(AC|QB|KB|Ch|Fam|P|WLR|All ER(?: \((?:Comm|EC)\))?|ICR|IRLR|Lloyd[’']s Rep|BCLC|FSR|ECR|SC|SLT|NI|IR|SCR)$/;
const squareYear = (r) => !!r.squareYear || !r.volume || YEAR_REPORTS.test(asTyped(r.containerShort || r.container).trim());
// The citation of a case in a law report: "[2008] UKHL 13, [2008] 1 AC 884", "[1996] AC 155 (HL)".
function caseCitation(r) {
  const yr = year(r.issued) || r.issued?.literal || '';
  const reporter = asTyped(r.containerShort || r.container);
  const square = squareYear(r);
  const report = reporter || r.pages ? [yr ? (square ? '[' + yr + ']' : '(' + yr + ')') : '', r.volume, reporter, r.pages ? String(r.pages).split(/[-–]/)[0] : ''].filter(Boolean).join(' ') : '';
  return [r.number, report].filter(Boolean).join(', ') + (r.court && !r.number ? ' (' + r.court + ')' : '');
}
const usCourt = (r) => !r.court || /^u\.?\s?s\.?$/i.test(String(r.container || '').trim()) || /^supreme court of the (?:us|u\.s\.|united states)$/i.test(r.court) ? '' : r.court;
// The Bluebook form that APA 7 and Chicago both use: "Brown v. Board of Education, 347 U.S. 483 (1954)."
function bluebook(r, { italic = false } = {}) {
  const title = asTyped(r.title);
  const yr = year(r.issued) || r.issued?.literal || '';
  if (r.type === 'legislation') return dot(cat(R(title), r.number ? ', ' + r.number : '', r.section ? ', ' + r.section : '', yr && !title.includes(yr) || yr && r.number ? ' (' + yr + ')' : ''));
  const reporter = asTyped(r.container);
  // A US report has a volume: "347 U.S. 483 (1954)". A report numbered by year is cited as it is: "[1996] AC 155 (HL)".
  const us = r.volume && reporter && !squareYear(r);
  const at = us ? [r.volume, reporter, r.pages ? String(r.pages).split(/[-–]/)[0] : ''].filter(Boolean).join(' ') : caseCitation({ ...r, court: '' });
  const paren = us ? [usCourt(r), yr].filter(Boolean).join(' ') : r.court || (!at && yr) || '';
  return dot(cat(italic ? I(title) : R(title), at ? ', ' + at : '', paren ? ' (' + paren + ')' : ''));
}
function legalRef(r, style, context) {
  if (!r.title) return [];
  const url = link(r);
  if (style === 'oscola4') return oscola(r, { note: false });
  if (style === 'mla9') {
    if (r.type === 'legislation') return cat(dot(R(asTyped(r.title))), r.number ? [' ', dot(R(r.number + (r.section ? ', ' + r.section : '')))] : '', year(r.issued) && !asTyped(r.title).includes(year(r.issued)) ? ' ' + year(r.issued) + '.' : '', url ? ' ' + mlaUrl(r) + '.' : '');
    const cite = [r.volume, asTyped(r.container).replace(/\./g, ''), r.pages ? String(r.pages).split(/[-–]/)[0] : ''].filter(Boolean).join(' ') || r.number || '';
    return cat(dot(I(asTyped(r.title))), cite ? ' ' + cite + '.' : '', r.court ? ' ' + r.court + '.' : '', year(r.issued) ? ' ' + year(r.issued) + '.' : '', url ? ' ' + mlaUrl(r) + '.' : '');
  }
  if (style === 'harvard') {
    // Cite Them Right (UK): "*Page v Smith* [1996] AC 155." and "Human Rights Act 1998, c. 42. Available at: URL (Accessed: date)."
    const available = url ? ' Available at: ' + url + harvardAccessed(r) + '.' : '';
    if (r.type === 'legislation') return cat(dot(cat(R(asTyped(r.title)), r.number ? ', ' + r.number : '', r.section ? ', ' + r.section : '')), available);
    const c = caseCitation(r);
    return cat(dot(cat(I(asTyped(r.title)), c ? ' ' + c : '')), available);
  }
  // The Bluebook way: plain type in the list. The case name is italic only where it is cited in the text.
  const out = bluebook(r, { italic: false });
  return style === 'apa7' && url ? cat(out, ' ', url) : out;
}

// ---------- AMA 11 ----------

// "Smith JA Jr": family name, initials with no full stops, the suffix after.
const tightInitials = (given) => initials(given).replace(/\./g, '').replace(/\s+/g, '');
const amaName = (p) => p.literal || [familyOf(p), tightInitials(p.given || ''), p.suffix ? p.suffix.replace(/\.$/, '') : ''].filter(Boolean).join(' ');
const amaAuthors = (people) => people.length >= 7 || people.etal ? people.slice(0, 3).map(amaName).join(', ') + ', et al' : people.map(amaName).join(', ');
const vancAuthors = (people) => people.length > 6 || people.etal ? people.slice(0, 6).map(amaName).join(', ') + ', et al.' : people.map(amaName).join(', ');
const amaDate = (d) => d?.year ? (d.month ? MONTHS[d.month - 1] + ' ' + (d.day ? d.day + ', ' : '') : '') + year(d) : d?.literal || '';
const amaEd = (e) => { const x = editionOf(e); return !x ? '' : x.n ? ordinal(x.n) + ' ed' : x.text + ' ed'; };
const amaLink = (r, { accessed = true } = {}) => { const doi = cleanDoi(r.doi); if (doi) return 'doi:' + doi; const url = cleanUrl(r.url); return url ? (accessed && r.accessed ? 'Accessed ' + amaDate(r.accessed) + '. ' : '') + url : ''; };
const shortJournal = (r) => asTyped(r.containerShort || r.container);
function amaRef(r) {
  const people = r.author.length ? r.author : r.type === 'film' || r.type === 'tv-episode' ? r.director || [] : r.type === 'podcast' ? r.host || [] : [];
  const editorsLead = !people.length && r.editor.length && (!r.title || !['chapter', 'paper-conference', 'entry-encyclopedia'].includes(r.type));
  const who = people.length ? amaAuthors(people) : editorsLead ? amaAuthors(r.editor) + ', ' + (r.editor.length > 1 ? 'eds' : 'ed') : '';
  const part = isPart(r.type) || ['webpage', 'video', 'blog-post', 'post', 'podcast', 'tv-episode', 'entry-encyclopedia', 'interview', 'presentation', 'preprint'].includes(r.type);
  const title = cased(r, r.title, 'ama11', part ? 'part' : 'work');
  if (!who && !title) return [];
  const out = [];
  const s = (x) => { if (x && (typeof x === 'string' ? x : plainText(x))) out.push(out.length ? ' ' : '', dot(typeof x === 'string' ? R(x) : x)); };
  const raw = (x) => { if (x) out.push(out.length ? ' ' : '', typeof x === 'string' ? R(x) : x); };
  s(who); s(title ? (part ? M(title) : I(title)) : []);
  const pubYear = (d = r.issued) => [r.publisher, year(d) || d?.literal || ''].filter(Boolean).join('; ');
  const ed = amaEd(r.edition);
  const pages = (p) => formatPages(p, { dash: '-' });
  const web = (site) => { s(site); if (r.issued?.year) s('Published ' + amaDate(r.issued)); if (r.accessed && !cleanDoi(r.doi)) s('Accessed ' + amaDate(r.accessed)); raw(cleanDoi(r.doi) ? 'doi:' + cleanDoi(r.doi) : cleanUrl(r.url)); };
  switch (r.type) {
    case 'article-journal': case 'article-magazine': {
      const jn = shortJournal(r);
      if (jn) s(I(jn));
      const vi = (r.volume || '') + (r.issue ? '(' + r.issue + ')' : '');
      const pg = artOf(r) || (r.pages ? pages(r.pages) : '');
      const when = r.type === 'article-magazine' && !r.volume ? amaDate(r.issued) : year(r.issued) || r.issued?.literal || '';
      const nums = when + (vi ? ';' + vi : '') + (pg ? ':' + pg : '');
      if (nums) s(nums);
      raw(amaLink(r));
      break;
    }
    case 'article-newspaper': {
      if (r.container) s(I(asTyped(r.container)));
      const when = amaDate(r.issued);
      if (when || r.pages) s(when + (r.pages ? ':' + pages(r.pages) : ''));
      raw(amaLink(r));
      break;
    }
    case 'chapter': case 'entry-encyclopedia': {
      const eds = r.editor.length ? amaAuthors(r.editor) + ', ' + (r.editor.length > 1 ? 'eds' : 'ed') : '';
      if (r.container || eds) s(cat('In: ', eds ? eds + '. ' : '', r.container ? I(r.type === 'chapter' ? cased(r, r.container, 'ama11') : asTyped(r.container)) : ''));
      s(ed);
      const py = pubYear();
      if (py || r.pages) s(py + (r.pages ? ':' + pages(r.pages) : ''));
      raw(amaLink(r));
      break;
    }
    case 'paper-conference': case 'presentation': {
      if (r.type === 'paper-conference' && (r.editor.length || r.publisher || r.pages)) {
        const eds = r.editor.length ? amaAuthors(r.editor) + ', ' + (r.editor.length > 1 ? 'eds' : 'ed') : '';
        if (r.container || eds) s(cat('In: ', eds ? eds + '. ' : '', r.container ? I(asTyped(r.container)) : ''));
        const py = pubYear();
        if (py || r.pages) s(py + (r.pages ? ':' + pages(r.pages) : ''));
      } else s(['Presented at: ' + (asTyped(r.container) || 'conference'), amaDate(r.issued), r.place].filter(Boolean).join('; '));
      raw(amaLink(r));
      break;
    }
    case 'webpage': case 'blog-post': case 'post': case 'interview': web(asTyped(r.container)); break;
    case 'video': web(asTyped(r.container)); break;
    case 'podcast': s(r.container ? I(asTyped(r.container)) : ''); s('Podcast audio'); web(r.publisher); break;
    case 'tv-episode': s(r.container ? I(asTyped(r.container)) : ''); s([r.volume ? 'Season ' + r.volume : '', r.number ? 'episode ' + r.number : ''].filter(Boolean).join(', ')); s([r.publisher, amaDate(r.issued)].filter(Boolean).join('; ')); raw(amaLink(r)); break;
    case 'film': s(r.director?.length && r.author.length ? 'Directed by ' + andList(r.director.map(directFull)) : ''); s(pubYear()); raw(amaLink(r)); break;
    case 'thesis': s(/master/i.test(r.genre || '') ? 'Master’s thesis' : r.genre && !/doctor|ph\.?d|dissertation/i.test(r.genre) ? r.genre : 'Dissertation'); s(pubYear()); raw(amaLink(r)); break;
    case 'report': s(pubYear()); s(r.number ? (/^\d/.test(r.number) ? 'Report ' + r.number : r.number) : ''); raw(amaLink(r)); break;
    case 'preprint': s(r.publisher); if (r.issued?.year) s('Preprint posted online ' + amaDate(r.issued)); raw(amaLink(r, { accessed: false })); break;
    case 'software': case 'dataset': s(versionText(r.edition)); s(pubYear()); raw(amaLink(r)); break;
    case 'artwork': s([year(r.issued), r.medium].filter(Boolean).join('. ')); s([r.publisher, r.place].filter(Boolean).join(', ')); raw(amaLink(r)); break;
    default: { // book
      if (r.editor.length && !editorsLead) s(amaAuthors(r.editor) + ', ' + (r.editor.length > 1 ? 'eds' : 'ed'));
      if (r.translator.length) s(amaAuthors(r.translator) + ', trans');
      s(r.volume ? 'Vol ' + r.volume : ''); s(ed); s(pubYear()); raw(amaLink(r));
    }
  }
  return cat(out);
}

// ---------- Vancouver (ICMJE / NLM Citing Medicine) ----------

// "284-7", "1268-9", "93-113": the second number keeps only what changes.
export function vancouverPages(pages) {
  const p = pageParts(pages);
  if (!p) return '';
  if (p.single || p.article || p.text) return p.single || p.article || p.text.replace(/\s*[–—]\s*/g, '-');
  let to = p.to;
  if (/^\d+$/.test(p.from) && /^\d+$/.test(p.to) && p.from.length === p.to.length && +p.to > +p.from) { let k = 0; while (k < p.to.length - 1 && p.from[k] === p.to[k]) k++; to = p.to.slice(k); }
  return p.from + '-' + to;
}
const vDate = (d) => d?.year ? [year(d), d.month ? VAN_MONTHS[d.month - 1] : d.season || '', d.month && d.day ? d.day : ''].filter(Boolean).join(' ') : d?.literal || '';
// Citing Medicine's sentence case: the word after a colon stays small ("PRISMA 2020: an updated guideline"), unless it is a name in {braces}.
const vSentence = (r, t) => { if (!t) return ''; if (r.keepCase) return unbrace(t); return sentenceCase(t.replace(/([:?!]\s+)(?=\p{L})/gu, '$1\u0001')).replace(/\u0001(\p{Lu})(\p{Ll}*)(?![\p{L}\p{N}'’-])/gu, (m, a, b) => a === 'I' && !b ? a : a.toLocaleLowerCase() + b).replace(/\u0001/g, ''); };
const vCited = (r) => r.accessed ? '[cited ' + vDate(r.accessed) + ']' : '';
function vancRef(r) {
  const people = r.author.length ? r.author : r.type === 'film' || r.type === 'tv-episode' ? r.director || [] : r.type === 'podcast' ? r.host || [] : [];
  const editorsLead = !people.length && r.editor.length && (!r.title || !['chapter', 'paper-conference', 'entry-encyclopedia'].includes(r.type));
  const who = people.length ? vancAuthors(people) : editorsLead ? vancAuthors(r.editor) + ', ' + (r.editor.length > 1 ? 'editors' : 'editor') : '';
  const title = vSentence(r, r.title);
  if (!who && !title) return [];
  const out = [];
  const s = (x) => { if (x) out.push(out.length ? ' ' : '', dot(R(x))); };
  const raw = (x) => { if (x) out.push(out.length ? ' ' : '', R(x)); };
  const doi = cleanDoi(r.doi), url = cleanUrl(r.url);
  const online = !doi && url;
  const tail = () => { if (doi) raw('doi: ' + doi); else if (url) raw('Available from: ' + url); };
  const pubPlace = () => [r.place, r.publisher].filter(Boolean).join(': ');
  const pub = (d = r.issued) => [pubPlace(), vDate(d) ? vDate(d) + (online ? (vCited(r) ? ' ' + vCited(r) : '') : '') : online && vCited(r) ? vCited(r) : ''].filter(Boolean).join('; ');
  const ed = amaEd(r.edition);
  const kind = { software: 'computer program', dataset: 'dataset', podcast: 'podcast', film: 'motion picture', 'tv-episode': 'television broadcast', video: 'video', artwork: (r.medium || 'image').toLowerCase(), presentation: (r.medium || 'presentation').toLowerCase(), preprint: 'preprint', interview: 'interview', thesis: /master/i.test(r.genre || '') ? 'master’s thesis' : 'dissertation' }[r.type];
  // "Title [Internet]", "Title [video on the Internet]", "Title [dissertation]".
  const withKind = (t) => t + (kind ? ' [' + kind + (online ? ' on the Internet' : '') + ']' : ['webpage', 'blog-post', 'post'].includes(r.type) || (online && r.type === 'entry-encyclopedia') ? ' [Internet]' : '');
  s(who);
  switch (r.type) {
    case 'article-journal': case 'article-magazine': {
      s(title);
      const jn = shortJournal(r) + (online ? ' [Internet]' : '');
      const vi = (r.volume || '') + (r.issue ? '(' + r.issue + ')' : '');
      const pg = artOf(r) || (r.pages ? vancouverPages(r.pages) : online ? '' : '');
      const when = vDate(r.issued) + (online && vCited(r) ? ' ' + vCited(r) : '');
      const nums = when || vi || pg ? when + (vi ? ';' + vi : '') + (pg ? ':' + pg : '') + '.' : '';
      raw([shortJournal(r) ? jn + (/[.?!]$/.test(jn) ? '' : '.') : '', nums].filter(Boolean).join(' '));
      tail();
      break;
    }
    case 'article-newspaper': s(title); raw(asTyped(r.container) + (online ? ' [Internet]' : '') + '. ' + vDate(r.issued) + (online && vCited(r) ? ' ' + vCited(r) : '') + (r.pages ? ':' + vancouverPages(r.pages) : '') + '.'); tail(); break;
    case 'chapter': case 'entry-encyclopedia': case 'paper-conference': {
      if (r.type === 'entry-encyclopedia' && !r.editor.length && !r.publisher) { s(withKind(title)); s([asTyped(r.container), vDate(r.issued) ? vDate(r.issued) + (online && vCited(r) ? ' ' + vCited(r) : '') : online ? vCited(r) : ''].filter(Boolean).join('; ')); tail(); break; }
      s(title);
      const eds = r.editor.length ? vancAuthors(r.editor) + ', ' + (r.editor.length > 1 ? 'editors' : 'editor') + '. ' : '';
      const book = r.type === 'paper-conference' ? asTyped(r.container) : vSentence(r, r.container);
      if (eds || book) s('In: ' + eds + (book || ''));
      s(ed);
      if (r.type === 'paper-conference' && !r.publisher) s([vDate(r.issued), r.place].filter(Boolean).join('; '));
      else s(pub());
      if (r.pages) s('p. ' + vancouverPages(r.pages));
      tail();
      break;
    }
    case 'thesis': s(withKind(title)); s(pub()); tail(); break;
    case 'report': s(title); s(pub()); s(r.number ? (numbered(r.number) ? r.number : 'Report No.: ' + r.number) : ''); tail(); break;
    case 'presentation': s(withKind(title)); s(['Presented at: ' + (asTyped(r.container) || 'conference'), vDate(r.issued), r.place].filter(Boolean).join('; ')); tail(); break;
    case 'book': {
      s(title); s(r.editor.length && !editorsLead ? vancAuthors(r.editor) + ', ' + (r.editor.length > 1 ? 'editors' : 'editor') : ''); s(r.translator.length ? 'Translated by ' + vancAuthors(r.translator) : '');
      s(ed); s(r.volume ? 'Vol. ' + r.volume : ''); s(pub()); tail();
      break;
    }
    case 'software': case 'dataset': s(withKind(title)); s(versionText(r.edition)); s(pub()); tail(); break;
    case 'tv-episode': s(withKind(title)); s(asTyped(r.container)); s([r.publisher, vDate(r.issued)].filter(Boolean).join('; ')); tail(); break;
    default: { // web page, blog, post, video, podcast, film, artwork, interview, preprint
      // "Title [Internet]. City: Publisher; 2018 May 24 [cited 2020 Jan 2]. Available from: URL"
      const site = r.type === 'film' || r.type === 'preprint' ? pubPlace() : r.type === 'artwork' ? [r.publisher, r.place].filter(Boolean).join(', ') : [r.place, r.publisher || asTyped(r.container)].filter(Boolean).join(': ');
      s(withKind(title));
      s([site, vDate(r.issued) ? vDate(r.issued) + (online && vCited(r) ? ' ' + vCited(r) : '') : online ? vCited(r) : ''].filter(Boolean).join('; '));
      tail();
    }
  }
  return cat(out);
}

// ---------- OSCOLA 4 ----------

// "J. A. G." → "JAG", "Alison L." → "Alison L": OSCOLA prints no full stops in names.
const ooGiven = (g) => { const words = String(g || '').replace(/\./g, ' ').split(/\s+/).filter(Boolean); const out = []; for (const w of words) { if (/^\p{Lu}$/u.test(w) && out.length && /^\p{Lu}+$/u.test(out[out.length - 1]) && out[out.length - 1].length < 4) out[out.length - 1] += w; else out.push(w); } return out.join(' '); };
const ooFull = (p) => p.literal || [ooGiven(p.given), familyOf(p), p.suffix ? p.suffix.replace(/\.$/, '') : ''].filter(Boolean).join(' ');
const ooBibName = (p) => p.literal || [familyOf(p), tightInitials(p.given || '')].filter(Boolean).join(' ');
// More than three people: the first "and others".
const ooNames = (people, note) => people.length > 3 || people.etal ? (note ? ooFull : ooBibName)(people[0]) + ' and others' : andList(people.map(note ? ooFull : ooBibName), { serial: false });
const ooDate = (d) => d?.year ? [d.month && d.day ? d.day : '', d.month ? MONTHS[d.month - 1] : d.season || '', year(d)].filter(Boolean).join(' ') : d?.literal || '';
const ooQ = (runs) => quoted(runs, '', { open: '‘', close: '’' });
const ooUrl = (r) => { const doi = cleanDoi(r.doi), url = cleanUrl(r.url); const u = url || (doi ? 'https://doi.org/' + doi : ''); return u ? ' <' + u + '>' + (r.accessed ? ' accessed ' + ooDate(r.accessed) : '') : ''; };
// A case's short name for a later footnote: the first party ("Corr"), or the name before "v".
const caseShort = (t) => unbrace(t || '').split(/\s+v\.?\s+/)[0].replace(/^R\s*\((.+)\)$/, '$1').trim();
export function oscola(r, { note = true, page = '' } = {}) {
  const title = cased(r, r.title, 'oscola4');
  const pin = page ? String(page).trim() : '';
  const end = (runs) => note ? dot(runs) : merge(runs.map((x, i, a) => i === a.length - 1 ? { ...x, text: x.text.replace(/\.$/, (m) => /\b(?:ed|eds|tr|trs|al|Ltd|Inc|Co)\.$|\p{Lu}\.$/u.test(x.text) ? m : '') } : x));
  if (r.type === 'legal-case') {
    if (!r.title) return [];
    const c = caseCitation(r);
    return end(cat(note ? I(asTyped(r.title)) : R(asTyped(r.title)), c ? ' ' + c : '', pin ? (/^\[/.test(pin) ? ' ' : ', ') + pin : ''));
  }
  if (r.type === 'legislation') {
    if (!r.title) return [];
    return end(cat(R(asTyped(r.title)), r.number && /^SI\b/i.test(r.number) ? ', ' + r.number : '', pin ? ', ' + pin : r.section ? ', ' + r.section : ''));
  }
  const people = r.author.length ? r.author : r.type === 'podcast' ? r.host || [] : [];
  const editorsLead = !people.length && r.editor.length && (!r.title || !['chapter', 'paper-conference', 'entry-encyclopedia'].includes(r.type));
  const who = people.length ? ooNames(people, note) : editorsLead ? ooNames(r.editor, note) + ' (' + (r.editor.length > 1 ? 'eds' : 'ed') + ')' : '';
  if (!who && !title) return [];
  const eds = r.editor.length ? ooNames(r.editor, true) + ' (' + (r.editor.length > 1 ? 'eds' : 'ed') + ')' : '';
  const ed = (() => { const e = editionOf(r.edition); return !e ? '' : e.n ? ordinal(e.n) + ' edn' : e.text + ' edn'; })();
  const yr = year(r.issued) || r.issued?.literal || '';
  const pubYr = [r.publisher, yr].filter(Boolean).join(' ');
  const bracket = (...bits) => { const t = bits.filter(Boolean).join(', '); return t ? ' (' + t + ')' : ''; };
  const lead = who ? who + ', ' : '';
  const firstPage = r.pages ? String(r.pages).split(/[-–]/)[0] : '';
  const pinAt = (sep = ' ') => pin ? sep + pin : '';
  let body;
  switch (r.type) {
    case 'book': case 'report': case 'software': case 'dataset': {
      const tr = r.translator.length ? andList(r.translator.map(ooFull), { serial: false }) + ' ' + (r.translator.length > 1 ? 'trs' : 'tr') : '';
      const edBy = r.editor.length && !editorsLead ? andList(r.editor.map(ooFull), { serial: false }) + ' ' + (r.editor.length > 1 ? 'eds' : 'ed') : '';
      const extra = r.type === 'report' ? (r.number || '') : r.type === 'software' || r.type === 'dataset' ? versionText(r.edition) : '';
      const pub = r.type === 'report' && r.publisher && who && sameName(r.publisher, people[0]?.literal) ? yr : pubYr;
      body = cat(lead, I(title), bracket(edBy, tr, r.type === 'book' ? ed : '', r.volume && r.type === 'book' ? 'vol ' + r.volume : '', extra, pub), pinAt(), ['software', 'dataset'].includes(r.type) ? ooUrl(r) : '');
      break;
    }
    case 'chapter': case 'entry-encyclopedia': case 'paper-conference': {
      if (r.type === 'paper-conference' && !r.editor.length && !r.publisher) { body = cat(lead, ooQ(M(title)), bracket(asTyped(r.container), r.place, ooDate(r.issued)), pinAt()); break; }
      body = cat(lead, ooQ(M(title)), ' in ', eds ? eds + ', ' : '', r.container ? I(r.type === 'chapter' ? cased(r, r.container, 'oscola4') : asTyped(r.container)) : '', bracket(ed, pubYr), pinAt(), r.type === 'entry-encyclopedia' && !r.publisher ? ooUrl(r) : '');
      break;
    }
    case 'article-journal': {
      const jn = asTyped(r.containerShort || r.container);
      const vi = r.volume ? r.volume + (r.issue ? '(' + r.issue + ')' : '') : '';
      const when = yr ? (vi ? '(' + yr + ')' : '[' + yr + ']') : '';
      const fp = artOf(r) || firstPage;
      body = cat(lead, ooQ(M(title)), ' ', [when, vi, jn, fp].filter(Boolean).join(' '), pin ? ', ' + pin : '', !fp ? ooUrl(r) : '');
      break;
    }
    case 'article-newspaper': case 'article-magazine':
      body = cat(lead, ooQ(M(title)), r.container ? cat(' ', I(asTyped(r.container))) : '', bracket(r.place, ooDate(r.issued)), firstPage ? ' ' + firstPage : '', pinAt(), ooUrl(r));
      break;
    case 'thesis': body = cat(lead, ooQ(M(title)), bracket([r.genre || 'PhD thesis', [r.publisher, yr].filter(Boolean).join(' ')].filter(Boolean).join(', ')), pinAt()); break;
    case 'presentation': body = cat(lead, ooQ(M(title)), bracket(asTyped(r.container), r.place, ooDate(r.issued)), pinAt(), ooUrl(r)); break;
    case 'film': body = cat(lead, I(title), bracket(r.director?.length ? 'dir ' + andList(r.director.map(ooFull), { serial: false }) : '', pubYr), pinAt()); break;
    case 'tv-episode': body = cat(lead, ooQ(M(title)), r.container ? cat(', ', I(asTyped(r.container))) : '', bracket(r.publisher, ooDate(r.issued)), pinAt(), ooUrl(r)); break;
    case 'artwork': body = cat(lead, I(title), bracket(yr, r.publisher, r.place), ooUrl(r)); break;
    case 'interview': {
      const whom = people.length ? andList(people.map(ooFull), { serial: false }) : '';
      body = cat(whom ? 'Interview with ' + whom : title ? '' : 'Interview', whom && title ? ', ' : '', title ? ooQ(M(title)) : '', bracket(asTyped(r.container) || r.place, ooDate(r.issued)), ooUrl(r));
      break;
    }
    case 'post': {
      const handle = atHandle(r.handle);
      const name = who ? (handle ? who + ' (' + handle + ')' : who) + ', ' : handle ? handle + ', ' : '';
      body = cat(name, r.title ? ooQ(M(unbrace(r.title))) : '', r.container || r.issued ? cat(' (', r.container ? I(asTyped(r.container)) : '', r.container && ooDate(r.issued) ? ', ' : '', ooDate(r.issued), ')') : '', ooUrl(r));
      break;
    }
    default: { // web page, blog post, video, podcast, preprint
      const site = asTyped(r.type === 'preprint' ? r.publisher : r.container);
      const when = ooDate(r.issued);
      body = cat(lead, title ? ooQ(M(title)) : '', site || when ? cat(' (', site ? I(site) : '', site && when ? ', ' : '', when, ')') : '', pinAt(), ooUrl(r));
    }
  }
  return end(body);
}
// The later footnote: "Endicott (n 1) 45", "*Corr* (n 1) [12]".
export function oscolaShort(r, { page = '', note = 1 } = {}) {
  const pin = page ? ' ' + String(page).trim() : '';
  if (r.type === 'legal-case') return r.title ? dot(cat(I(caseShort(r.title)), ' (n ' + note + ')', pin)) : [];
  if (r.type === 'legislation') return r.title ? dot(cat(R(asTyped(r.title)), page ? ', ' + String(page).trim() : r.section ? ', ' + r.section : '')) : [];
  const people = r.author.length ? r.author : r.type === 'podcast' && r.host?.length ? r.host : r.editor;
  const who = people.length ? (people.length > 3 ? familyOnly(people[0]) + ' and others' : andList(people.map(familyOnly), { serial: false })) : '';
  if (who) return dot(cat(who, ' (n ' + note + ')', pin));
  const st = cased(r, shortTitleOf(r), 'oscola4');
  if (!st) return [];
  return dot(cat(STANDALONE.includes(r.type) && r.type !== 'webpage' ? I(st) : ooQ(M(st)), ' (n ' + note + ')', pin));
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

// APA, AMA and Vancouver cite a personal interview in the text only.
const PERSONAL_OUT = ['apa7', 'ama11', 'vancouver'];
// Every role as a list, so the formatters never meet a missing one. "And others" rides on the author list.
function full(r) {
  const author = [...(r.author || [])];
  if (r.etal && author.length) author.etal = true;
  return { ...r, author, editor: r.editor || [], translator: r.translator || [], ...Object.fromEntries(MORE_ROLES.map((k) => [k, r[k] || []])) };
}
const OLD = (r, style, context) => style === 'mla9' ? mlaRef(r, context) : style === 'chicago17-notes' ? chicagoBib(r, context, false) : style === 'chicago17-author-date' ? chicagoBib(r, context, true)
  : style === 'harvard' ? harvardRef(r, context) : style === 'ieee' ? ieeeRef(r, context) : apaRef(r, context);
function refRuns(r, style, context) {
  if (r.type === 'legal-case' || r.type === 'legislation') return legalRef(r, style, context);
  if (style === 'ama11') return amaRef(r, context);
  if (style === 'vancouver') return vancRef(r, context);
  if (style === 'oscola4') return oscola(r, { note: false });
  const special = style === 'apa7' ? apaSpecial(r, context) : style === 'mla9' ? mlaSpecial(r, context) : style.startsWith('chicago') ? chicagoSpecialBib(r, context, style === 'chicago17-author-date') : style === 'harvard' ? harvardSpecial(r, context) : null;
  if (special) return special;
  return OLD(nearest(r), style, context);
}
// The reference-list entry. `context` comes from arrange() in cite-model.js.
export function reference(record, style, context = {}) {
  try {
    const r = record && typeof record === 'object' ? normalize(record) : {};
    const safe = full(r);
    // APA lists no personal communications: they are cited in the text only.
    if (PERSONAL_OUT.includes(style) && safe.type === 'interview' && safe.personal) return [];
    const runs = STYLE_IDS.includes(style) ? refRuns(safe, style, context) : OLD(nearest(safe), 'apa7', context);
    // An entry with no title and no author still shows in the list, so it can be found, finished or deleted.
    if (!runs.length && !isEmpty(safe)) return curly(cat(list([asTyped(safe.container), safe.publisher, year(safe.issued), link(safe)].filter(Boolean), '. ')));
    return curly(runs);
  } catch { return []; }
}
// A case or a statute in the text: "(*Brown v. Board of Education*, 1954)", "(Americans With Disabilities Act, 1990)".
function legalCite(r, style, { narrative, page }) {
  if (!r.title) return [];
  const name = r.type === 'legal-case' ? I(asTyped(r.title)) : R(asTyped(r.title).replace(/\s+(?:of\s+)?(\d{4})$/, ''));
  if (style === 'mla9') return narrative ? name : cat('(', name, page ? ' ' + page : '', ')');
  const yr = year(r.issued) || r.issued?.literal || '';
  const when = [yr, page ? (style === 'chicago17-author-date' ? chPages(page) : pagesWord(page)) : ''].filter(Boolean).join(', ');
  if (narrative) return cat(name, when ? ' (' + when + ')' : '');
  return cat('(', name, when ? (style === 'chicago17-author-date' ? ' ' : ', ') + when : '', ')');
}
// APA's personal communication: "(J. Doe, personal communication, May 3, 2020)".
function personalCite(r, { narrative }) {
  const p = r.author[0];
  const who = p ? (p.literal || [initials(p.given || ''), familyOf(p)].filter(Boolean).join(' ')) : '';
  const when = mdy(r.issued);
  return narrative ? cat(who, ' (personal communication', when ? ', ' + when : '', ')') : cat('(', [who, 'personal communication', when].filter(Boolean).join(', '), ')');
}
// The in-text citation: parenthetical, or narrative where the style has one.
// Chicago notes and OSCOLA give the full note, or the short note with { short: true }; IEEE gives [n], Vancouver (n), AMA a superscript n.
export function inText(record, style, { page = '', narrative = false, short = false, context = {} } = {}) {
  try {
    const r = record && typeof record === 'object' ? normalize(record) : {};
    const safe = full(r);
    const opts = { page: String(page || '').trim(), narrative, context };
    const legal = safe.type === 'legal-case' || safe.type === 'legislation';
    if (style === 'oscola4') return curly(short ? oscolaShort(safe, { page: opts.page, note: context?.note || 1 }) : oscola(safe, { note: true, page: opts.page }));
    if (PERSONAL_OUT.includes(style) && safe.type === 'interview' && safe.personal) return curly(personalCite(safe, opts));
    if (style === 'ama11') return [{ text: String(context?.number || 1) + (opts.page ? '(p' + opts.page + ')' : ''), sup: true }];
    if (style === 'vancouver') return R('(' + (context?.number || 1) + (opts.page ? ', p. ' + opts.page : '') + ')');
    if (style === 'chicago17-notes') {
      if (legal) return curly(short ? (safe.type === 'legal-case' ? dot(cat(I(caseShort(safe.title)), opts.page ? ', at ' + opts.page : '')) : dot(R(asTyped(safe.title)))) : bluebook(safe, { italic: true }));
      const sp = chicagoSpecialNote(safe, opts.page);
      if (sp) return short ? sp.short : sp.full;
      const notes = chicagoNotes(nearest(safe), opts); return short ? notes.short : notes.full;
    }
    if (style === 'ieee') return ieeeCite(safe, opts);
    if (legal) return curly(legalCite(safe, style, opts));
    if (style === 'mla9') return curly(mlaCite(safe, opts));
    if (style === 'chicago17-author-date') return curly(chicagoAuthorDateCite(safe, opts));
    if (style === 'harvard') return curly(harvardCite(safe, opts));
    return curly(apaCite(safe, opts));
  } catch { return []; }
}

// ---------- What each type asks for ----------

const BASE = {
  book: ['author', 'editor', 'translator', 'title', 'edition', 'volume', 'publisher', 'place', 'issued', 'doi', 'url'],
  chapter: ['author', 'title', 'editor', 'translator', 'container', 'edition', 'pages', 'publisher', 'place', 'issued', 'doi', 'url'],
  'article-journal': ['author', 'title', 'container', 'containerShort', 'volume', 'issue', 'pages', 'issued', 'doi', 'url', 'accessed'],
  'article-newspaper': ['author', 'title', 'container', 'place', 'pages', 'issued', 'url', 'accessed'],
  'article-magazine': ['author', 'title', 'container', 'volume', 'issue', 'pages', 'issued', 'doi', 'url', 'accessed'],
  webpage: ['author', 'title', 'container', 'publisher', 'issued', 'url', 'accessed'],
  report: ['author', 'title', 'number', 'edition', 'publisher', 'place', 'issued', 'doi', 'url', 'accessed'],
  thesis: ['author', 'title', 'genre', 'publisher', 'place', 'container', 'issued', 'url', 'accessed'],
  'paper-conference': ['author', 'title', 'editor', 'container', 'pages', 'publisher', 'place', 'issued', 'doi', 'url'],
  video: ['author', 'title', 'container', 'medium', 'issued', 'url', 'accessed'],
  'entry-encyclopedia': ['author', 'title', 'container', 'editor', 'edition', 'publisher', 'place', 'issued', 'url', 'accessed'],
  preprint: ['author', 'title', 'publisher', 'number', 'issued', 'doi', 'url'],
  'blog-post': ['author', 'title', 'container', 'issued', 'url', 'accessed'],
  post: ['author', 'handle', 'title', 'container', 'medium', 'issued', 'url', 'accessed'],
  podcast: ['host', 'author', 'title', 'number', 'container', 'publisher', 'medium', 'issued', 'url', 'accessed'],
  film: ['director', 'author', 'title', 'publisher', 'medium', 'issued', 'url'],
  'tv-episode': ['author', 'director', 'producer', 'title', 'volume', 'number', 'container', 'publisher', 'issued', 'url'],
  'legal-case': ['title', 'number', 'issued', 'volume', 'container', 'pages', 'squareYear', 'court', 'url', 'accessed'],
  legislation: ['title', 'number', 'section', 'issued', 'url', 'accessed'],
  software: ['author', 'title', 'aiChat', 'prompt', 'edition', 'medium', 'publisher', 'issued', 'url', 'accessed'],
  dataset: ['author', 'title', 'edition', 'medium', 'publisher', 'issued', 'doi', 'url'],
  presentation: ['author', 'title', 'medium', 'container', 'place', 'issued', 'url'],
  artwork: ['author', 'title', 'medium', 'publisher', 'place', 'issued', 'url'],
  interview: ['author', 'interviewer', 'personal', 'title', 'container', 'publisher', 'issued', 'url'],
};
// Fields a style never prints for a type are not asked for.
const UNUSED = {
  apa7: ['place', 'accessed'], mla9: ['place'], harvard: [], ieee: [], 'chicago17-notes': [], 'chicago17-author-date': [], ama11: ['place'], vancouver: [], oscola4: [],
};
const UNUSED_BY_TYPE = {
  apa7: { webpage: ['publisher'], 'article-newspaper': ['place'], 'legal-case': ['squareYear', 'court'], legislation: ['section'], software: ['prompt'], presentation: [] , artwork: [] },
  mla9: { video: ['medium'], thesis: ['container'], software: [], 'legal-case': ['squareYear', 'number'], podcast: ['medium'], film: ['medium'], post: ['medium'] },
  'chicago17-notes': { video: ['medium'], thesis: ['container'], software: ['prompt'], podcast: ['medium', 'publisher', 'number'], film: ['medium'], post: ['medium'] },
  'chicago17-author-date': { video: ['medium'], thesis: ['container'], software: ['prompt'], podcast: ['medium', 'publisher', 'number'], film: ['medium'], post: ['medium'] },
  harvard: { video: ['medium'], webpage: ['container', 'publisher'], thesis: ['container'], software: ['prompt'] },
  ieee: { video: ['medium'], thesis: ['container'], webpage: ['publisher'], software: ['prompt'] },
  ama11: { thesis: ['container'], video: ['medium'], software: ['prompt'], 'article-newspaper': ['place'] },
  vancouver: { thesis: ['container'], video: ['medium'], software: ['prompt'], 'article-newspaper': ['place'] },
  oscola4: { thesis: ['container'], video: ['medium'], software: ['prompt', 'medium'], book: ['place'], chapter: ['place'], report: ['place'], 'article-journal': ['accessed'] },
};
export function fieldsFor(type, style) {
  const skip = new Set([...(UNUSED[style] || []), ...(UNUSED_BY_TYPE[style]?.[type] || [])]);
  return [...(BASE[type] || BASE.book).filter((f) => !skip.has(f)), 'annotation'];
}

// What the style wants that this entry lacks, said plainly. Never blocks anything.
export function missing(record, style) {
  const r = record || {}, out = [], name = styleName(style);
  const has = (f) => !!(r[f] && String(r[f]).trim());
  const legal = r.type === 'legal-case' || r.type === 'legislation';
  if (!has('title') && !r.author?.length && !r.editor?.length) return [legal ? (r.type === 'legal-case' ? 'Add the names of the parties.' : 'Add the title of the act.') : 'Add a title or an author to make an entry.'];
  const people = r.author?.length || r.editor?.length || (r.type === 'film' && r.director?.length) || (r.type === 'podcast' && r.host?.length);
  if (!people && !legal && !(r.type === 'entry-encyclopedia' && style !== 'oscola4') && !(r.type === 'tv-episode' && r.director?.length)) out.push(['ieee', 'ama11', 'vancouver', 'oscola4'].includes(style) ? 'No author: the entry starts with the title.' : 'No author: the title takes the author’s place, and the in-text citation uses a short title.');
  if (!has('title')) out.push(name + ' wants a title.');
  const y = r.issued?.year || r.issued?.literal;
  if (!y && !(r.type === 'entry-encyclopedia' && style === 'apa7')) out.push(style === 'apa7' ? 'APA wants a year. Without one it prints n.d.' : style === 'harvard' ? 'Harvard wants a year. Without one it prints “no date”.' : style.startsWith('chicago') ? 'Chicago wants a year. Without one it prints n.d.' : name + ' wants a date. It is left out.');
  const want = (f, msg) => { if (fieldsFor(r.type, style).includes(f) && !has(f)) out.push(msg); };
  if (['article-journal', 'article-magazine', 'article-newspaper'].includes(r.type)) want('container', 'Add the ' + (r.type === 'article-journal' ? 'journal' : r.type === 'article-newspaper' ? 'newspaper' : 'magazine') + ' name.');
  if (r.type === 'chapter') want('container', 'Add the title of the book the chapter is in.');
  if (r.type === 'paper-conference') want('container', 'Add the name of the proceedings.');
  if (r.type === 'podcast') want('container', 'Add the name of the podcast.');
  if (r.type === 'tv-episode') want('container', 'Add the name of the series.');
  if (r.type === 'entry-encyclopedia') want('container', 'Add the name of the encyclopedia or dictionary.');
  if (r.type === 'blog-post') want('container', 'Add the name of the blog.');
  if (r.type === 'legal-case' && !has('number') && !has('container')) out.push('Add the neutral citation or the law report.');
  if (['book', 'report'].includes(r.type) && !(r.type === 'report' && ['apa7', 'oscola4'].includes(style) && r.author?.length === 1 && r.author[0].literal)) want('publisher', 'Add the publisher.');
  if (r.type === 'preprint') want('publisher', 'Add where it is posted (arXiv, SSRN…).');
  if ((r.type === 'chapter' && style !== 'oscola4') || r.type === 'article-journal') want('pages', style === 'oscola4' ? 'Add the first page.' : 'Add the page range.');
  if (r.type === 'thesis') want('publisher', 'Add the university.');
  if (['webpage', 'video', 'blog-post', 'post', 'podcast'].includes(r.type) && !has('url')) out.push('Add the web address.');
  if (['webpage', 'video', 'blog-post', 'post'].includes(r.type) && ['mla9', 'harvard', 'ieee', 'ama11', 'vancouver', 'oscola4'].includes(style) && !r.accessed && !r.issued?.year) out.push('No date on the page? Add the day you looked at it.');
  if (style === 'chicago17-notes' && ['book', 'report'].includes(r.type) && !has('place') && has('publisher')) out.push('Chicago gives the city of the publisher. It is left out.');
  if (style === 'ieee' && r.type === 'book' && !has('place')) out.push('IEEE gives the city of the publisher. It is left out.');
  if (style === 'vancouver' && ['book', 'chapter', 'report', 'thesis'].includes(r.type) && !has('place') && has('publisher')) out.push('Vancouver gives the city of the publisher. It is left out.');
  if (['apa7', 'ama11', 'vancouver'].includes(style) && r.type === 'interview' && r.personal) out.push(name + ' cites a personal interview in the text only: it is not in the reference list.');
  if (r.doi && !cleanDoi(r.doi)) out.push('That DOI doesn’t look right: it should start with 10. It is left out.');
  return out;
}

// ---------- Whole lists ----------

// Every entry formatted, in the style's order: [{ record, index, context, runs, label, part }]. Empty records are left out.
// `part` is OSCOLA's table: 0 cases, 1 legislation, 2 everything else.
export function formatList(records, style) {
  const out = arrange(records || [], style).filter((c) => !isEmpty(c.record)).map((context) => ({ record: context.record, index: context.index, context, runs: reference(context.record, style, context), label: label(style, context), part: style === 'oscola4' ? oscolaPart(context.record) : 2 })).filter((e) => e.runs.length);
  // An entry that prints nothing (a personal interview) takes no number.
  if (NUMBERED.includes(style)) out.forEach((e, i) => { if (e.context.number !== i + 1) { e.context = { ...e.context, number: i + 1 }; e.label = label(style, e.context); } });
  return out;
}
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export const runsHtml = (runs) => runs.map((r) => r.sup ? '<sup>' + esc(r.text) + '</sup>' : r.italic ? '<i>' + esc(r.text) + '</i>' : esc(r.text)).join('');
// Which styles set their list in double spacing when asked, and which put the heading at the left margin.
export const canDouble = (style) => !['ieee', 'harvard', 'vancouver', 'oscola4'].includes(style);
const LEFT = ['ieee', 'harvard', 'ama11', 'vancouver', 'oscola4'];
// An annotation sits under its entry: half an inch in (in line with the hanging indent), an inch in MLA.
export const annotationIndent = (style) => style === 'mla9' ? 1 : 0.5;
// The list with its headings: [{ head }, { entry, notes: [paragraphs] }]. OSCOLA has a heading for each table that is not empty.
function listParts(records, style, annotations) {
  const entries = formatList(records, style);
  const annotated = annotations && entries.some((e) => e.record.annotation);
  const out = [];
  if (style === 'oscola4') {
    let part = -1;
    for (const e of entries) { if (e.part !== part) { part = e.part; out.push({ head: OSCOLA_PARTS[part], part: true }); } out.push({ entry: e, notes: annotated && e.record.annotation ? e.record.annotation.split('\n\n') : [] }); }
    if (!entries.length) out.push({ head: listTitle(style), part: true });
  } else {
    out.push({ head: listTitle(style, { annotated }) });
    for (const e of entries) out.push({ entry: e, notes: annotated && e.record.annotation ? e.record.annotation.split('\n\n') : [] });
  }
  return { rows: out, annotated };
}
export const isAnnotated = (records, style) => formatList(records, style).some((e) => e.record.annotation);
// A document for the Word and PDF writers: the list's heading, then one paragraph per entry with a half-inch hanging indent,
// and each annotation under its entry.
export function listDocument(records, style, { double = false, annotations = true } = {}) {
  const spaced = double && canDouble(style);
  // The heading as the manuals set it: the size of the text, centred (bold in APA), or at the left margin and bold.
  const left = LEFT.includes(style);
  const line = spaced ? { line: 2 } : {};
  const blocks = [];
  for (const row of listParts(records, style, annotations).rows) {
    if (row.head) { blocks.push({ t: 'p', ...(left ? {} : { align: 'center' }), ...line, runs: [{ text: row.head, ...(left || style === 'apa7' ? { b: true } : {}) }] }); continue; }
    const e = row.entry;
    blocks.push({ t: 'p', hang: 36, ...line, runs: [...(e.label ? [{ text: e.label + '\t' }] : []), ...e.runs.map((r) => r.italic ? { text: r.text, i: true } : { text: r.text })] });
    for (const para of row.notes) blocks.push({ t: 'p', indent: annotationIndent(style) * 4, ...line, runs: [{ text: para }] });
  }
  // One-inch margins on A4.
  return { title: '', font: 'serif', bodySize: 12, page: { width: 595.28, height: 841.89, top: 72, right: 72, bottom: 72, left: 72 }, blocks };
}
export function listText(records, style, { annotations = true } = {}) {
  const pad = ' '.repeat(annotationIndent(style) * 8);
  return listParts(records, style, annotations).rows.map((row) => row.head ? row.head : (row.entry.label ? row.entry.label + ' ' : '') + plainText(row.entry.runs) + row.notes.map((n) => '\n\n' + pad + n).join('')).join('\n\n') + '\n';
}
// For the clipboard: italics survive a paste into Word, Google Docs or Pages.
export function listHtml(records, style, { double = false, annotations = true } = {}) {
  const spaced = double && canDouble(style);
  const css = 'padding-left:0.5in;text-indent:-0.5in;margin:0 0 ' + (double ? '0' : '0.5em') + ';' + (spaced ? 'line-height:2;' : '');
  const noteCss = 'margin:0 0 ' + (double ? '0' : '0.5em') + ' ' + annotationIndent(style) + 'in;' + (spaced ? 'line-height:2;' : '');
  const left = LEFT.includes(style);
  return listParts(records, style, annotations).rows.map((row) => row.head
    ? '<p style="text-align:' + (left ? 'left' : 'center') + (left || style === 'apa7' ? ';font-weight:bold' : '') + '">' + esc(row.head) + '</p>'
    : '<p style="' + css + '">' + (row.entry.label ? esc(row.entry.label) + ' ' : '') + runsHtml(row.entry.runs) + '</p>' + row.notes.map((n) => '<p style="' + noteCss + '">' + esc(n) + '</p>').join('')).join('');
}
