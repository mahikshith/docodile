// Looks up a DOI (Crossref, then DataCite) or an ISBN (Open Library) for the
// citation generator's form. This is the site's only call to another server,
// and it happens only when the person presses Look up. Only the identifier
// goes out: no cookies, no referrer, no extra headers, nothing else about the
// person or their list. One request (two when Crossref has no record and
// DataCite is asked), never a retry loop. Never throws.
import { cleanDoi, parseName, parseDate, date, normalize, titleCase, shortJournalName } from './cite-model.js';
import { fromCslJson, demarkup } from './cite-import.js';
import { note } from './log.js';

const TIMEOUT = 12000;
const CROSSREF = 'https://api.crossref.org/works/';
const DATACITE = 'https://api.datacite.org/dois/';
const OPENLIBRARY = 'https://openlibrary.org/api/books?bibkeys=ISBN:';
const CROSSREF_SEARCH = 'https://api.crossref.org/works?query.bibliographic=';
const OPENLIBRARY_SEARCH = 'https://openlibrary.org/search.json?q=';
const SEARCH_FIELDS = 'title,subtitle,author_name,first_publish_year,publisher,isbn,key';

// ---------- What was typed ----------

// "978-0-14-044913-6", "ISBN 0 19 852663 6": the digits (and a final X), or '' when the check digit is wrong.
export function cleanIsbn(text) {
  const s = String(text ?? '').slice(0, 80).replace(/^\s*ISBN(?:-1[03])?\s*:?\s*/i, '').replace(/[\s ‐-―-]/g, '').toUpperCase();
  if (/^\d{9}[\dX]$/.test(s)) {
    let sum = 0;
    for (let i = 0; i < 10; i++) sum += (s[i] === 'X' ? 10 : +s[i]) * (10 - i);
    return sum % 11 === 0 ? s : '';
  }
  if (/^97[89]\d{10}$/.test(s)) {
    let sum = 0;
    for (let i = 0; i < 13; i++) sum += +s[i] * (i % 2 ? 3 : 1);
    return sum % 10 === 0 ? s : '';
  }
  return '';
}
// A DOI as people paste it: bare, "doi:…", a doi.org link, a library proxy link, or a publisher's link with the DOI in it.
export function findDoi(text) {
  const s = String(text ?? '').trim().slice(0, 600);
  if (!s) return '';
  const direct = cleanDoi(s.replace(/\s+/g, ''));
  if (direct) return direct;
  if (/\s/.test(s.replace(/^(?:doi|DOI)\s*:?\s*/, ''))) return '';
  const m = /10\.\d{4,9}\/[^\s"<>]+/.exec(s);
  return m ? cleanDoi(m[0]) : '';
}
// 'doi', 'isbn', 'title' (three words or more, searched by title) or null.
export function whatIsIt(text) {
  if (findDoi(text)) return 'doi';
  if (cleanIsbn(text)) return 'isbn';
  if (String(text ?? '').trim().split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length >= 3) return 'title';
  return null;
}

// ---------- The one request ----------

// Each request is written to the log by its site's name and its answer, never by what was asked.
async function get(url, options = {}) {
  const from = Date.now(), answer = await ask(url, options);
  let host = ''; try { host = new URL(url).host; } catch { /* not an address */ }
  note('lookup', 'Asked ' + (host || 'a site'), { answer: answer.why || 'ok', ...(answer.status ? { status: answer.status } : {}), ms: Date.now() - from });
  return answer;
}
async function ask(url, { fetch: f = globalThis.fetch, timeout = TIMEOUT } = {}) {
  if (typeof f !== 'function') return { why: 'blocked' };
  if (globalThis.navigator && globalThis.navigator.onLine === false) return { why: 'offline' };
  const abort = typeof AbortController === 'function' ? new AbortController() : null;
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; abort?.abort(); }, Math.max(1, timeout));
  try {
    const response = await f(url, { method: 'GET', credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store', redirect: 'follow', ...(abort ? { signal: abort.signal } : {}) });
    if (response.status === 404) return { why: 'not-found' };
    if (!response.ok) return { why: 'bad-answer', status: response.status };
    const text = await response.text();
    if (text.length > 5_000_000) return { why: 'bad-answer' };
    try { return { data: JSON.parse(text) }; } catch { return { why: 'bad-answer' }; }
  } catch {
    if (timedOut) return { why: 'timeout' };
    // A refused request looks the same whether the network is down or something (a policy, an extension) blocked it.
    return { why: globalThis.navigator && globalThis.navigator.onLine === false ? 'offline' : 'blocked' };
  } finally { clearTimeout(timer); }
}

// ---------- Crossref ----------

const CROSSREF_TYPES = {
  'journal-article': 'article-journal', 'proceedings-article': 'paper-conference', 'book-chapter': 'chapter', 'book-section': 'chapter', 'book-part': 'chapter',
  'reference-entry': 'chapter', book: 'book', monograph: 'book', 'edited-book': 'book', 'reference-book': 'book', 'book-set': 'book', 'book-series': 'book',
  'posted-content': 'preprint', report: 'report', 'report-series': 'report', dissertation: 'thesis', dataset: 'dataset', standard: 'report', 'peer-review': 'article-journal', other: 'book',
};
const first = (v) => Array.isArray(v) ? v.find((x) => typeof x === 'string' && x.trim()) || '' : typeof v === 'string' ? v : '';
const shouting = (s) => { const letters = String(s).replace(/[^\p{L}]/gu, ''); return letters.length > 3 && !/\p{Ll}/u.test(letters); };
// A title as a person would type it: markup becomes *italics*, ALL CAPS becomes title case (and is marked to check).
function tidyTitle(raw, check) {
  let t = demarkup(String(raw || '')).replace(/\s+/g, ' ').trim();
  if (shouting(t)) { t = titleCase(t); check.add('title'); }
  return t;
}
const isDoiLink = (u) => /^https?:\/\/(?:dx\.)?doi\.org\//i.test(String(u || ''));

export function fromCrossref(message) {
  const m = message && typeof message === 'object' ? message : {};
  const check = new Set();
  const type = CROSSREF_TYPES[m.type] || 'book';
  let title = tidyTitle(first(m.title), check);
  const sub = tidyTitle(first(m.subtitle), check);
  if (sub && title && !title.toLowerCase().includes(sub.toLowerCase())) title += (/[?!:]$/.test(title) ? ' ' : ': ') + sub;
  const item = {
    type: 'x', title, author: m.author, editor: m.editor, translator: m.translator,
    // A journal's name is kept as Crossref has it: "PLOS ONE" is how that journal writes itself.
    'container-title': type === 'book' || type === 'report' ? '' : demarkup(first(m['container-title'])),
    publisher: m.publisher, 'publisher-place': m['publisher-location'] || '', volume: m.volume, issue: m.issue, page: m.page,
    'article-number': m['article-number'], edition: m['edition-number'], DOI: m.DOI, URL: isDoiLink(m.URL) ? '' : m.URL,
    issued: m.issued, published: m.published, 'published-print': m['published-print'], 'published-online': m['published-online'],
  };
  const got = fromCslJson([item]).records[0] || normalize({});
  const r = { ...got, type };
  // Crossref's first try at a date can be empty ([[null]]): the next one is used then.
  if (!r.issued) for (const k of ['published-print', 'published-online', 'published', 'created']) { const d = m[k]?.['date-parts']?.[0]; const got2 = Array.isArray(d) ? date({ year: d[0], month: d[1], day: d[2] }) : null; if (got2) { r.issued = got2; break; } }
  if (m.type === 'posted-content') {
    // A preprint: the server (bioRxiv, SSRN, Research Square) is where it is posted.
    const where = first(m.institution?.map?.((x) => x?.name)) || first(m['group-title']) || r.container || '';
    if (where) r.publisher = where; else if (!r.publisher) r.publisher = m.publisher || '';
    delete r.container;
  }
  // The journal's short name (N Engl J Med), for AMA, Vancouver, IEEE and OSCOLA.
  if (type === 'article-journal') { const short = demarkup(first(m['short-container-title'])) || shortJournalName(r.container); if (short) r.containerShort = short; }
  if (type === 'thesis') { const uni = first(m.institution?.map?.((x) => x?.name)); if (uni) r.publisher = uni; delete r.container; }

  if (type === 'paper-conference' && !r.container && m.event?.name) r.container = String(m.event.name);
  if (check.size) r.check = [...check];
  return normalize(r);
}

// ---------- DataCite ----------

const DATACITE_TYPES = { JournalArticle: 'article-journal', Preprint: 'preprint', Report: 'report', Dissertation: 'thesis', Book: 'book', BookChapter: 'chapter', ConferencePaper: 'paper-conference', ConferenceProceeding: 'paper-conference', Dataset: 'dataset', Software: 'software', Audiovisual: 'video', Text: 'report', Collection: 'webpage', Image: 'artwork', Other: 'webpage' };
export function fromDataCite(attributes) {
  const a = attributes && typeof attributes === 'object' ? attributes : {};
  const check = new Set();
  const types = a.types || {};
  const general = String(types.resourceTypeGeneral || '');
  let type = DATACITE_TYPES[general] || (types.citeproc === 'article-journal' ? 'article-journal' : 'report');
  const kind = String(types.resourceType || '');
  if (/preprint/i.test(kind) || /^article$/i.test(String(types.citeproc || '')) && /arxiv/i.test(String(publisherName(a.publisher)))) type = 'preprint';
  const title = tidyTitle((Array.isArray(a.titles) ? a.titles.find((t) => t && !t.titleType) || a.titles[0] : null)?.title, check);
  const author = (Array.isArray(a.creators) ? a.creators : []).slice(0, 500).map((c) => {
    if (!c || typeof c !== 'object') return null;
    if (c.nameType === 'Organizational') return c.name ? { literal: String(c.name) } : null;
    if (c.familyName) return { family: String(c.familyName), given: String(c.givenName || '') };
    return c.name ? parseName(String(c.name)) : null;
  }).filter(Boolean);
  const issuedDate = (Array.isArray(a.dates) ? a.dates : []).find((d) => d?.dateType === 'Issued')?.date;
  const issued = (issuedDate && parseDate(String(issuedDate).slice(0, 10))) || (a.publicationYear ? date({ year: a.publicationYear }) : null);
  const c = a.container && typeof a.container === 'object' ? a.container : {};
  const r = {
    type, title, author, publisher: publisherName(a.publisher), issued: issued && !issued.literal ? issued : null, doi: a.doi,
    container: c.title && !['report', 'webpage', 'preprint', 'dataset', 'software'].includes(type) ? String(c.title) : '', volume: c.volume, issue: c.issue,
    pages: c.firstPage ? String(c.firstPage) + (c.lastPage ? '-' + c.lastPage : '') : '',
    url: a.url && !isDoiLink(a.url) && !a.doi ? a.url : '',
  };
  if (a.version) r.edition = /^v(?:ersion)?\s*\d/i.test(String(a.version)) ? String(a.version) : 'Version ' + a.version;
  // arXiv: the paper's own number is what readers search for.
  const arxiv = /^10\.48550\/arxiv\.(.+)$/i.exec(String(a.doi || ''));
  if (arxiv) { r.type = 'preprint'; r.number = 'arXiv:' + arxiv[1]; r.publisher = r.publisher || 'arXiv'; }
  if (check.size) r.check = [...check];
  return normalize(r);
}
const publisherName = (p) => typeof p === 'string' ? p : p && typeof p === 'object' && typeof p.name === 'string' ? p.name : '';

// ---------- Open Library ----------

export function fromOpenLibrary(entry) {
  const e = entry && typeof entry === 'object' ? entry : {};
  const check = new Set();
  let title = tidyTitle(e.title, check);
  const sub = tidyTitle(e.subtitle, check);
  if (sub && !title.toLowerCase().includes(sub.toLowerCase())) title += ': ' + sub;
  const author = (Array.isArray(e.authors) ? e.authors : []).slice(0, 100).map((a) => a && typeof a.name === 'string' ? parseName(a.name) : null).filter(Boolean);
  // "2006", "May 2006", "May 1, 2006", "1 May 2006", and odder ones ("c1999", "2006-05", "[2006?]"): the year at least.
  const raw = String(e.publish_date || '').trim();
  let issued = raw ? parseDate(raw.replace(/^\[|\]$|\?/g, '').replace(/^c(?=\d{4})/i, '')) : null;
  if (!issued || issued.literal) { const y = /(?<!\d)(1[5-9]\d\d|20\d\d)(?!\d)/.exec(raw); issued = y ? { year: +y[1] } : null; if (raw && y && !/^\d{4}$/.test(raw.trim())) check.add('year'); }
  const name = (list) => Array.isArray(list) ? (list.find((x) => x && typeof x.name === 'string') || {}).name || '' : '';
  const r = { type: 'book', title, author, publisher: name(e.publishers), place: name(e.publish_places), issued };
  if (!author.length) check.add('author');
  if (check.size) r.check = [...check];
  return normalize(r);
}

// ---------- Look up ----------

export async function lookupDoi(doiIn, opts = {}) {
  try {
    const doi = findDoi(doiIn);
    if (!doi) return { ok: false, why: 'not-a-doi' };
    const enc = encodeURIComponent(doi);
    const cr = await get(CROSSREF + enc, opts);
    if (cr.data) {
      const msg = cr.data && cr.data.status === 'ok' && cr.data.message && typeof cr.data.message === 'object' ? cr.data.message : null;
      if (!msg) return { ok: false, why: 'bad-answer' };
      const record = fromCrossref(msg);
      if (!record.title && !record.author.length) return { ok: false, why: 'bad-answer' };
      if (!record.doi) record.doi = doi;
      return { ok: true, record, source: 'Crossref' };
    }
    if (cr.why !== 'not-found') return { ok: false, why: cr.why };
    // Crossref has no record: arXiv, Zenodo and figshare DOIs live at DataCite.
    const dc = await get(DATACITE + enc, opts);
    if (!dc.data) return { ok: false, why: dc.why };
    const attrs = dc.data?.data?.attributes;
    if (!attrs || typeof attrs !== 'object') return { ok: false, why: 'bad-answer' };
    const record = fromDataCite(attrs);
    if (!record.title && !record.author.length) return { ok: false, why: 'bad-answer' };
    if (!record.doi) record.doi = doi;
    return { ok: true, record, source: 'DataCite' };
  } catch { return { ok: false, why: 'bad-answer' }; }
}

export async function lookupIsbn(isbnIn, opts = {}) {
  try {
    const isbn = cleanIsbn(isbnIn);
    if (!isbn) return { ok: false, why: 'not-an-isbn' };
    const got = await get(OPENLIBRARY + isbn + '&jscmd=data&format=json', opts);
    if (!got.data) return { ok: false, why: got.why };
    if (!got.data || typeof got.data !== 'object' || Array.isArray(got.data)) return { ok: false, why: 'bad-answer' };
    const entry = got.data['ISBN:' + isbn] || Object.values(got.data)[0];
    if (!entry) return { ok: false, why: 'not-found' };
    const record = fromOpenLibrary(entry);
    if (!record.title) return { ok: false, why: 'bad-answer' };
    return { ok: true, record, source: 'Open Library' };
  } catch { return { ok: false, why: 'bad-answer' }; }
}

// ---------- Search by title ----------

// One book from Open Library's search: the first edition's year and a publisher of one of its editions, both marked to check.
export function fromOpenLibrarySearch(doc) {
  const d = doc && typeof doc === 'object' ? doc : {};
  const check = new Set(['year', 'publisher']);
  let title = tidyTitle(first(d.title) || d.title, check);
  const sub = tidyTitle(first(d.subtitle) || d.subtitle, check);
  if (sub && title && !title.toLowerCase().includes(sub.toLowerCase())) title += ': ' + sub;
  const author = (Array.isArray(d.author_name) ? d.author_name : []).slice(0, 50).map((n) => typeof n === 'string' ? parseName(n) : null).filter(Boolean);
  if (!author.length) check.add('author');
  const y = Number(d.first_publish_year);
  const r = { type: 'book', title, author, publisher: first(d.publisher), issued: Number.isInteger(y) && y > 0 && y < 3000 ? { year: y } : null, check: [...check] };
  return normalize(r);
}
// What a result row shows: the title, the first author, the year, and the journal or the publisher.
export function resultLine(record) {
  const r = record || {};
  const p = (r.author || [])[0] || (r.editor || [])[0];
  const who = p ? (p.literal || [p.given, (p.particle ? p.particle + ' ' : '') + (p.family || '')].filter(Boolean).join(' ')) + ((r.author || []).length > 1 ? ' and others' : '') : '';
  return { title: String(r.title || 'Untitled').replace(/[{}*]/g, ''), who, year: r.issued?.year ? String(r.issued.year) : '', where: r.container || r.publisher || '' };
}
// Searches Crossref (articles) and Open Library (books) by what was typed: one request to each, at the same time.
// { ok, articles: [record], books: [record], why? }. ok when either answered.
export async function searchTitle(textIn, opts = {}) {
  try {
    const q = String(textIn ?? '').replace(/\s+/g, ' ').trim().slice(0, 300);
    if (whatIsIt(q) !== 'title') return { ok: false, why: 'too-short', articles: [], books: [] };
    const enc = encodeURIComponent(q);
    const [cr, ol] = await Promise.all([get(CROSSREF_SEARCH + enc + '&rows=5', opts), get(OPENLIBRARY_SEARCH + enc + '&limit=5&fields=' + SEARCH_FIELDS, opts)]);
    const items = cr.data && cr.data.status === 'ok' && Array.isArray(cr.data.message?.items) ? cr.data.message.items : [];
    const docs = ol.data && Array.isArray(ol.data.docs) ? ol.data.docs : [];
    const articles = items.slice(0, 5).map((m) => { try { const r = fromCrossref(m); return r.title ? r : null; } catch { return null; } }).filter(Boolean);
    const books = docs.slice(0, 5).map((d) => { try { const r = fromOpenLibrarySearch(d); return r.title ? r : null; } catch { return null; } }).filter(Boolean);
    if (!cr.data && !ol.data) return { ok: false, why: cr.why || ol.why, articles, books };
    return { ok: true, articles, books, ...(!cr.data || !ol.data ? { partly: !cr.data ? 'Crossref' : 'Open Library' } : {}) };
  } catch { return { ok: false, why: 'bad-answer', articles: [], books: [] }; }
}

// One plain sentence for each way a lookup can end.
export function lookupMessage(result, kind = 'doi') {
  if (result?.ok) return 'Found on ' + result.source + '. Check it, then add it.';
  const what = kind === 'isbn' ? 'ISBN' : kind === 'title' ? 'title' : 'DOI';
  return {
    'not-found': 'No record for that ' + what + '.',
    offline: 'You’re offline. Type the details instead.',
    timeout: 'The lookup took too long. Try again, or type the details.',
    blocked: 'The lookup was blocked (a firewall or a browser extension can do this). Type the details instead.',
    'bad-answer': 'The answer that came back couldn’t be read. Type the details instead.',
    'not-a-doi': 'That doesn’t look like a DOI or an ISBN.',
    'too-short': 'Type at least three words of the title.',
    'not-an-isbn': 'That ISBN’s last digit doesn’t check out. Look at it again.',
  }[result?.why] || 'The lookup didn’t work. Type the details instead.';
}
