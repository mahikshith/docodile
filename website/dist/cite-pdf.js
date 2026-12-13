// Reads a citation out of a PDF or a saved web page, for the citation
// generator's form. Nothing goes online here: the file is read on this device.
// Evidence, most trusted first: the PDF's XMP metadata, its document details
// (with the junk word processors leave there thrown out), a DOI or arXiv id
// printed on the first two pages or in the file name, then the first page
// itself (the biggest type is the title, the names under it the authors).
// Whatever was guessed from the page comes back in `unsure`. Never throws.
import { cleanDoi, parseName, splitNames, parseDate, normalize, titleCase, CHECK_FIELDS } from './cite-model.js';

const MAX_BYTES = 200_000_000;
const THIS_YEAR = new Date().getFullYear();
const YEAR = /(?<!\d)(1[5-9]\d\d|20\d\d)(?!\d)/;
const okYear = (y) => +y >= 1500 && +y <= THIS_YEAR + 1;

// ---------- Small text helpers ----------

const ENTITY = { amp: '&', lt: '<', gt: '>', quot: '"', apos: '\'', nbsp: ' ', ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', hellip: '…', eacute: 'é', egrave: 'è', uuml: 'ü', ouml: 'ö', auml: 'ä', aacute: 'á', oacute: 'ó', iacute: 'í', ccedil: 'ç', ntilde: 'ñ', szlig: 'ß' };
export function decodeEntities(s) {
  return String(s ?? '').replace(/&(#x[\da-f]{1,6}|#\d{1,7}|[a-z]{2,8});/gi, (all, code) => {
    if (code[0] === '#') { const n = code[1] === 'x' || code[1] === 'X' ? parseInt(code.slice(2), 16) : +code.slice(1); return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : ''; }
    return ENTITY[code.toLowerCase()] ?? all;
  });
}
const clean = (s, max = 600) => decodeEntities(String(s ?? '').replace(/<[^>]{0,400}>/g, ' ')).replace(/[\u0000-\u001f\u007f\ufeff]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const letters = (s) => (String(s).match(/\p{L}/gu) || []).length;
const shouting = (s) => letters(s) > 3 && !/\p{Ll}/u.test(String(s).replace(/[^\p{L}]/gu, ''));

// Titles word processors and typesetting systems write for you.
const JUNK_TITLE = /^(?:untitled\d*|title|document\d*|doc\d*|paper|article|manuscript|draft|template|presentation\d*|slide \d+|layout \d+|main|thesis|report|new document|no title|none|null|unknown|pdf|book\d*|page \d+|cover|chapter \d+|\d+)$|^(?:microsoft (?:word|powerpoint|excel)|pii|doi)\s*[-:]|^s\d{4}-\d{3,4}|\.(?:docx?|pdf|tex|dvi|rtf|indd|qxd|qxp|ps|eps|odt|pptx?|xlsx?|txt|html?|pages|wpd|fm)\s*$|^[\w.-]*\d[\w.-]*$|^[a-z0-9_]+$/i;
// Authors that are really a login name, a machine or the software.
const JUNK_AUTHOR = /^(?:admin(?:istrator)?|user\d*|owner|unknown|author|authors?|default|guest|staff|editor|test|anonymous|me|pc|hp|dell|lenovo|compaq|acer|apple|windows|microsoft|office|root|system|scanner|.*\b(?:user|admin|windows|microsoft|computer|laptop|desktop|pc)\b.*)$|\b(?:press|publishing|publishers?|elsevier|springer|wiley|ieee|acm|taylor|francis|sage|ltd|inc|gmbh|llc|corp(?:oration)?|limited|latex|tex|acrobat|distiller|word|indesign|quark|arbortext|typeset\w*|journal|university)\b|[@\d\\/_]/i;
function junkTitle(t) { const s = String(t || '').trim(); return !s || letters(s) < 4 || JUNK_TITLE.test(s); }
function goodAuthors(text) {
  const s = clean(text, 1000);
  if (!s || letters(s) < 3) return [];
  // A login name: one word, no capital ("jsmith", "kumarr").
  if (!/\s|,/.test(s) && !/^\p{Lu}/u.test(s)) return [];
  const names = (/;/.test(s) ? s.split(/\s*;\s*/).map((n) => parseName(n)) : splitNames(s)).filter(Boolean);
  return names.filter((p) => !JUNK_AUTHOR.test(p.literal || ((p.given || '') + ' ' + (p.family || '')).trim()));
}

// ---------- XMP ----------

// The text inside the first <name …>…</name>, or the value of a name="…" attribute.
function xmpValue(xml, name) {
  const at = xml.indexOf('<' + name);
  if (at >= 0 && /[\s>/]/.test(xml[at + name.length + 1] || '')) {
    const open = xml.indexOf('>', at);
    if (open > 0 && xml[open - 1] !== '/') {
      const close = xml.indexOf('</' + name + '>', open);
      if (close > 0) return xml.slice(open + 1, Math.min(close, open + 20000));
    }
  }
  const m = new RegExp('\\s' + name.replace(/[.:]/g, '\\$&') + '\\s*=\\s*(?:"([^"]{0,4000})"|\'([^\']{0,4000})\')').exec(xml);
  return m ? (m[1] ?? m[2]) : '';
}
// Every <rdf:li> in a block (a Seq, Bag or Alt), or the block's own text.
function xmpItems(body) {
  const out = [];
  let from = 0;
  for (let n = 0; n < 200; n++) {
    const at = body.indexOf('<rdf:li', from);
    if (at < 0) break;
    const open = body.indexOf('>', at), close = body.indexOf('</rdf:li>', open);
    if (open < 0 || close < 0) break;
    const v = clean(body.slice(open + 1, close));
    if (v) out.push(v);
    from = close + 9;
  }
  if (!out.length && body && !/<rdf:/.test(body)) { const v = clean(body); if (v) out.push(v); }
  return out;
}
export function readXmp(xmlIn) {
  const xml = String(xmlIn || '').slice(0, 2_000_000);
  const out = {};
  if (!/<x:xmpmeta|<rdf:RDF/.test(xml)) return out;
  const one = (...names) => { for (const n of names) { const v = xmpItems(xmpValue(xml, n))[0]; if (v) return v; } return ''; };
  out.title = one('dc:title');
  out.authors = xmpItems(xmpValue(xml, 'dc:creator'));
  out.container = one('prism:publicationName', 'prism:bookTitle');
  out.volume = one('prism:volume');
  out.issue = one('prism:number', 'prism:issueIdentifier');
  const first = one('prism:startingPage'), last = one('prism:endingPage'), range = one('prism:pageRange');
  out.pages = first ? first + (last && last !== first ? '-' + last : '') : range;
  out.publisher = one('dc:publisher');
  out.date = one('prism:coverDate', 'prism:publicationDate', 'prism:coverDisplayDate', 'dc:date');
  out.isbn = one('prism:isbn');
  for (const v of [one('prism:doi'), one('pdfx:doi'), one('crossmark:DOI', 'crossmark:doi'), one('pdfx:WPS-ARTICLEDOI'), ...xmpItems(xmpValue(xml, 'dc:identifier')), one('prism:url')]) {
    const doi = doiIn(v);
    if (doi) { out.doi = doi; break; }
  }
  return out;
}
const doiIn = (s) => { const m = /10\.\d{4,9}\/[^\s"<>]+/.exec(String(s || '')); return m ? cleanDoi(m[0]) : ''; };

// ---------- The first page ----------

const HEADER = /\b(?:journal homepage|contents lists|available online|received|accepted|revised|published|copyright|all rights reserved|issn|e-?issn|isbn|vol\.|volume|issue|doi|https?:|www\.|downloaded from|creative commons|licen[cs]e|preprint|arxiv|submitted to|under review|page \d|pp\.|elsevier|springer|wiley|taylor & francis|sage|ieee|acm|correspondence|e-?mail)\b|©|@/i;
const STOP = /^(?:abstract|summary|keywords?|key words|résumé|zusammenfassung|resumen|introduction|1\.?\s+introduction|background|a b s t r a c t|article info|highlights)\b/i;
const AFFILIATION = /\b(?:universit\w*|universidad|università|université|institut\w*|department|dept\.|school|college|faculty|laborator\w*|centre|center|hospital|clinic|academy|foundation|inc\.|ltd|gmbh|corporation|research|street|road|avenue|usa|uk|germany|china|france|japan|canada|australia|india|brazil|italy|spain)\b|@|\d{4,}/i;
const NAME_WORD = /^(?:\p{Lu}[\p{Ll}'’\-]*(?:-\p{Lu}[\p{Ll}'’]*)?\.?|\p{Lu}\.(?:-?\p{Lu}\.)*|van|von|de|der|den|del|della|di|da|du|dos|das|le|la|ter|ten|bin|ibn|al|el|y|e|\p{Lu}\p{Ll}{1,3}\p{Lu}\p{Ll}+|O[’']\p{Lu}\p{Ll}+|\p{Lu}+)$/u;

const textOf = (line) => line.spans.filter((s) => !s.sup).map((s) => s.text).join(' ').replace(/\s+/g, ' ').trim();

// "Yann LeCun1, Yoshua Bengio2,3 & Geoffrey Hinton4": the names, or null when the line isn't names.
export function namesLine(textIn) {
  let s = String(textIn || '').slice(0, 600).replace(/^\s*(?:by|von|par|por|di)\s+/i, '');
  s = s.replace(/[*†‡§¶#∗⁎✉]+/g, ' ').replace(/(\p{L})\d+(?:\s*,\s*\d+)*/gu, '$1').replace(/\s+\d+(?=\s|,|$)/g, ' ').replace(/\(\s*\)/g, ' ');
  const parts = s.split(/\s*(?:,|;|&|·|•|\band\b|\bund\b|\bet\b|\by\b|\be\b)\s*/i).map((p) => p.trim()).filter(Boolean);
  if (!parts.length || parts.length > 40) return null;
  const names = [];
  for (const part of parts) {
    if (/^(?:jr|sr|ii|iii|iv|phd|md|msc|bsc|ma|mba|dr|prof)\.?$/i.test(part)) continue;
    const words = part.split(/\s+/);
    if (words.length < 2 || words.length > 5 || !words.every((w) => NAME_WORD.test(w)) || !/\p{Ll}/u.test(part) && !shouting(part)) return null;
    if (AFFILIATION.test(part)) return null;
    const p = parseName(shouting(part) ? titleCase(part.toLowerCase()) : part);
    if (p) names.push(p);
  }
  return names.length ? names : null;
}

const median = (list) => { const s = [...list].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : 0; };

// The title, authors, journal line and year read from where they sit on page one.
export function readFirstPage(page) {
  const out = {};
  const lines = (page?.lines || []).filter((l) => !l.angle && l.spans?.length).map((l) => ({ ...l, text: textOf(l) })).filter((l) => l.text).sort((a, b) => a.y - b.y || a.x - b.x);
  if (!lines.length) return out;
  const height = page.height || 842;
  const body = median(lines.flatMap((l) => Array(Math.min(50, Math.max(1, l.text.length >> 4))).fill(l.size)));
  const candidates = lines.filter((l) => l.y < height * 0.7 && letters(l.text) >= 4 && l.text.length >= 3 && !HEADER.test(l.text) && !STOP.test(l.text) && !/^\d+$/.test(l.text));
  if (candidates.length) {
    const top = Math.max(...candidates.map((l) => l.size));
    if (top >= body * 1.18) {
      const start = lines.indexOf(candidates.find((l) => l.size >= top - 0.6));
      const run = [lines[start]];
      for (let i = start + 1; i < lines.length && run.length < 6; i++) {
        const l = lines[i], prev = run[run.length - 1];
        if (Math.abs(l.size - top) < 0.6 && l.y - prev.y < top * 2.2 && !HEADER.test(l.text)) run.push(l); else break;
      }
      let title = '';
      for (const l of run) title = /[-‐]$/.test(title) && /^\p{Ll}/u.test(l.text) ? title.replace(/[-‐]$/, '') + l.text : (title ? title + ' ' : '') + l.text;
      title = title.replace(/\s+/g, ' ').replace(/[*†‡]+$/, '').trim();
      if (letters(title) >= 4 && title.length <= 400) {
        out.title = shouting(title) ? titleCase(title.toLowerCase()) : title;
        // Names come right under the title, before the affiliations and the abstract.
        const after = run[run.length - 1];
        const authors = [];
        for (let i = lines.indexOf(after) + 1, seen = 0; i < lines.length && seen < 5; i++, seen++) {
          const l = lines[i];
          if (STOP.test(l.text) || l.y - after.y > height * 0.3) break;
          const got = namesLine(l.text);
          if (got) authors.push(...got);
          else if (authors.length) break;
        }
        if (authors.length) out.authors = authors;
      }
    }
  }
  // A journal line at the top or the foot of the page: "Journal of X 12 (2019) 1–10".
  for (const l of lines) {
    if (l.y > height * 0.15 && l.y < height * 0.85 || l.size > body * 1.1) continue;
    const j = journalLine(l.text);
    if (j) { Object.assign(out, j); break; }
  }
  const all = lines.map((l) => l.text).join('\n');
  const when = /(?:published(?: online)?|first published|accepted|©|\(c\)|copyright)[^\n\d]{0,30}?(?:\d{1,2}\s+\p{L}+\.?\s+|\p{L}+\.?\s+\d{1,2},?\s+)?(1[5-9]\d\d|20\d\d)(?!\d)/iu.exec(all);
  if (when && okYear(when[1])) out.year = +when[1];
  return out;
}

const JOURNAL_WORD = /\b(?:journal|review|letters|transactions|proceedings|annals|bulletin|quarterly|magazine|studies|research|science|sciences|medicine|reports|archives|acta|revue|revista|zeitschrift|rivista|tijdschrift|nature|cell|lancet|bmj|jama|plos)\b/i;
export function journalLine(textIn) {
  const s = String(textIn || '').slice(0, 300).replace(/\s+/g, ' ').trim();
  if (!JOURNAL_WORD.test(s) || !/\d/.test(s)) return null;
  const head = /^((?:\p{L}[\p{L}&.'’-]*\s*){1,12}?)(?=[,:;(]|\s+(?:vol|volume|no|\d))/iu.exec(s);
  if (!head) return null;
  const container = head[1].replace(/[\s.,:;]+$/, '').trim();
  if (letters(container) < 4 || !JOURNAL_WORD.test(container) || /^(?:received|accepted|published|copyright)$/i.test(container)) return null;
  const rest = s.slice(head[0].length);
  const out = { container };
  const vol = /\b(?:vol(?:ume)?\.?\s*)(\d{1,5})\b/i.exec(rest) || /^[\s,]*(\d{1,5})(?=\s*[(,:]|\s+\()/.exec(rest) || /^[\s,]*(?:\((?:19|20)\d\d\)\s*)?(\d{1,5})\b(?!\s*[-–]\s*\d)/.exec(rest);
  if (vol && !(vol[1].length === 4 && okYear(vol[1]) && !/vol/i.test(vol[0]))) out.volume = vol[1];
  const issue = /\b(?:no|issue|nr|num)\.?\s*(\d{1,5})\b/i.exec(rest) || (out.volume ? new RegExp('\\b' + out.volume + '\\s*\\((\\d{1,4}(?:[-–/]\\d{1,4})?)\\)').exec(rest) : null);
  if (issue && !(issue[1].length === 4 && okYear(issue[1]))) out.issue = issue[1];
  const year = YEAR.exec(rest);
  if (year && okYear(year[1])) out.year = +year[1];
  const pages = /\b(?:pp?\.?\s*)?([a-z]?\d{1,6})\s*[-–—]\s*([a-z]?\d{1,6})\b/i.exec(rest.replace(/\((?:19|20)\d\d\)/g, ''));
  if (pages && pages[1] !== out.volume) out.pages = pages[1] + '-' + pages[2];
  return out;
}

// ---------- Identifiers in the text or the name ----------

const DOI_LABELLED = /(?:doi\s*[:.]?\s*|https?:\/\/(?:dx\.)?doi\.org\/)(10\.\d{4,9}\/[^\s"<>]+)/i;
const DOI_BARE = /\b(10\.\d{4,9}\/[^\s"<>]+)/;
const ARXIV = /\barXiv\s*:\s*(\d{4}\.\d{4,5}|[a-z][a-z.-]{1,20}\/\d{7})(v\d{1,3})?/i;
export function idsIn(text) {
  const s = String(text || '').slice(0, 400_000);
  const out = {};
  const d = DOI_LABELLED.exec(s) || DOI_BARE.exec(s);
  if (d) out.doi = cleanDoi(d[1]);
  const a = ARXIV.exec(s);
  if (a) {
    out.arxiv = a[1];
    const stamp = /\]\s*(\d{1,2}\s+\p{L}{3,9}\.?\s+((?:19|20)\d\d))/u.exec(s.slice(a.index, a.index + 80));
    if (stamp) out.arxivYear = +stamp[2];
  }
  return out;
}
export function idsInName(nameIn) {
  const name = String(nameIn || '').replace(/^.*[\\/]/, '').slice(0, 300);
  const out = {};
  const d = /(10\.\d{4,9})[_/%]2?F?(.+?)(?:\.pdf|\.html?)?$/i.exec(name);
  if (d) { const doi = cleanDoi(d[1] + '/' + d[2]); if (doi) out.doi = doi; }
  const a = /^(\d{4}\.\d{4,5})(v\d{1,3})?(?:\.pdf)?$/i.exec(name);
  if (a && +a[1].slice(2, 4) >= 1 && +a[1].slice(2, 4) <= 12) out.arxiv = a[1];
  return out;
}

// ---------- Putting it together ----------

function build(sources, how) {
  const r = { author: [] };
  const unsure = new Set();
  const take = (field, value, guessed) => {
    if (value == null || value === '' || Array.isArray(value) && !value.length || r[field] != null && (!Array.isArray(r[field]) || r[field].length)) return false;
    r[field] = value; if (guessed) unsure.add(field); return true;
  };
  for (const { data, guessed } of sources) {
    if (!data) continue;
    take('title', data.title, guessed);
    take('author', data.authors, guessed);
    take('container', data.container, guessed);
    take('volume', data.volume, guessed);
    take('issue', data.issue, guessed);
    take('pages', data.pages, guessed);
    take('publisher', data.publisher, guessed);
    take('doi', data.doi, guessed === 'doi' || data.doiGuessed);
    if (data.date && !r.issued) { const d = parseDate(String(data.date).replace(/T.*$/, '').replace(/\//g, '-')); if (d && d.year && okYear(d.year)) { r.issued = d; if (guessed) unsure.add('year'); } }
    if (data.year && !r.issued && okYear(data.year)) { r.issued = { year: +data.year }; if (guessed) unsure.add('year'); }
  }
  return { r, unsure, how };
}
function finish({ r, unsure, how }, extra = {}) {
  if (extra.arxiv && !r.container) {
    r.type = 'report'; r.genre = 'Preprint'; r.publisher = r.publisher || 'arXiv'; r.number = 'arXiv:' + extra.arxiv;
    if (!r.doi) r.doi = '10.48550/arXiv.' + extra.arxiv;
  } else if (r.container) r.type = 'article-journal';
  else if (extra.thesis) { r.type = 'thesis'; unsure.add('type'); }
  else { r.type = extra.type || 'report'; unsure.add('type'); }
  if (r.type === 'article-journal') delete r.publisher;
  const record = normalize({ ...r, check: [...unsure].filter((f) => CHECK_FIELDS.includes(f)) });
  return { record, unsure: [...unsure], how };
}
const nothing = (how) => ({ record: null, unsure: [], how });

async function bytesOf(input) {
  if (!input) return null;
  if (input instanceof Uint8Array) return input;
  if (input instanceof ArrayBuffer) return new Uint8Array(input);
  if (ArrayBuffer.isView(input)) return new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
  if (typeof input.arrayBuffer === 'function') { if (input.size > MAX_BYTES) return null; return new Uint8Array(await input.arrayBuffer()); }
  return null;
}
const latin1 = (bytes, max) => { let s = ''; const n = Math.min(bytes.length, max); for (let i = 0; i < n; i += 8192) s += String.fromCharCode.apply(null, bytes.subarray(i, Math.min(n, i + 8192))); return s; };

// citeFromPdf(file or bytes, libs) → { record, unsure: [fields], how: [what was read] }.
// `libs` gives pdfjs() (and pdfjsOptions()); the name is taken from a File, or { name }.
export async function citeFromPdf(input, libs, { name = '' } = {}) {
  try {
    const bytes = await bytesOf(input);
    if (!bytes || !bytes.length) return nothing(['unreadable']);
    const fileName = name || (typeof input?.name === 'string' ? input.name : '');
    const pdfjs = await libs.pdfjs();
    let doc;
    try { doc = await pdfjs.getDocument({ data: bytes.slice(), ...(libs.pdfjsOptions ? libs.pdfjsOptions() : {}), isEvalSupported: false, verbosity: 0 }).promise; }
    catch { return nothing(['unreadable']); }
    const how = [];
    let info = {}, raw = '';
    try { const m = await doc.getMetadata(); info = m?.info || {}; raw = m?.metadata?.getRaw?.() || ''; } catch { /* details are a bonus */ }
    if (!raw) { const head = latin1(bytes, 4_000_000); const at = head.indexOf('<x:xmpmeta'); if (at >= 0) { const end = head.indexOf('</x:xmpmeta>', at); if (end > at) raw = head.slice(at, end + 12); } }
    const xmp = readXmp(raw);
    if (junkTitle(xmp.title)) delete xmp.title;
    xmp.authors = (xmp.authors || []).flatMap((a) => goodAuthors(a));
    if (Object.values(xmp).some((v) => Array.isArray(v) ? v.length : v)) how.push('metadata');
    const details = {};
    const infoTitle = clean(info.Title, 600);
    if (!junkTitle(infoTitle)) details.title = shouting(infoTitle) ? titleCase(infoTitle.toLowerCase()) : infoTitle;
    details.authors = goodAuthors(info.Author);
    for (const k of ['Subject', 'Keywords']) { const doi = doiIn(info[k]); if (doi) { details.doi = doi; break; } }
    const subjectJournal = journalLine(clean(info.Subject, 300));
    if (details.title || details.authors.length || details.doi) how.push('details');
    // Pages one and two: text with its sizes.
    let pages = [];
    try {
      const { extractPage, lineText } = await import('./pdf-extract.js');
      for (let n = 1; n <= Math.min(2, doc.numPages); n++) {
        const page = await doc.getPage(n);
        const got = await extractPage(page, pdfjs, { images: false, formulas: false });
        got.text = got.lines.map(lineText).join('\n');
        pages.push(got);
        page.cleanup?.();
      }
    } catch { pages = []; }
    await doc.destroy().catch?.(() => {});
    const noText = !pages.some((p) => p.text.replace(/\s/g, '').length > 20);
    if (noText) how.push('no-text');
    const one = pages[0] ? idsIn(pages[0].text) : {}, two = pages[1] ? idsIn(pages[1].text) : {}, fromName = idsInName(fileName);
    const ids = { doi: one.doi, arxiv: one.arxiv || two.arxiv || fromName.arxiv, arxivYear: one.arxivYear || two.arxivYear };
    let doiGuessed = false;
    if (!ids.doi && fromName.doi) { ids.doi = fromName.doi; how.push('doi-in-name'); }
    else if (!ids.doi && two.doi && !/\breferences\b|\bbibliography\b/i.test(pages[1].text.slice(0, 2000))) { ids.doi = two.doi; doiGuessed = true; }
    if (ids.doi && !xmp.doi && !details.doi && !how.includes('doi-in-name')) how.push('doi-in-text');
    if (ids.arxiv) how.push('arxiv');
    const layout = !noText && pages[0] ? readFirstPage(pages[0]) : {};
    if (Object.keys(layout).length) how.push('page');
    // A details title that doesn't match the big type on the page is likely a running head or a file name.
    if (details.title && layout.title && !sameText(details.title, layout.title)) { delete details.title; }
    if (xmp.title && layout.title && !sameText(xmp.title, layout.title) && !how.includes('details')) { /* XMP wins, but say so */ layout.titleClash = true; }
    const created = /^D:(\d{4})/.exec(String(info.CreationDate || ''));
    const sources = [
      { data: xmp },
      { data: { ...details, ...(subjectJournal ? {} : {}) } },
      { data: { doi: ids.doi, doiGuessed } },
      { data: layout, guessed: true },
      { data: subjectJournal, guessed: true },
      { data: ids.arxivYear ? { year: ids.arxivYear } : null, guessed: true },
      { data: created && okYear(created[1]) ? { year: +created[1] } : null, guessed: true },
    ];
    const built = build(sources, how);
    if (layout.titleClash) built.unsure.add('title');
    if (!built.r.title && !built.r.author.length && !built.r.doi && !ids.arxiv) return nothing([...how, 'nothing']);
    const thesis = pages[0] && /\b(?:thesis|dissertation)\b[\s\S]{0,300}\b(?:degree|doctor|master|submitted|fulfil)/i.test(pages[0].text);
    return finish(built, { arxiv: ids.arxiv, thesis });
  } catch {
    return nothing(['unreadable']);
  }
}
const fold = (s) => String(s).toLowerCase().normalize('NFD').replace(/[^\p{L}\p{N}]+/gu, '');
function sameText(a, b) { const x = fold(a), y = fold(b); return !!x && !!y && (x.includes(y.slice(0, 40)) || y.includes(x.slice(0, 40))); }

// ---------- Saved web pages ----------

// Every <meta>, <link>, <title> and JSON-LD block, read with DOMParser when there is one, else with a small scanner.
function scanTags(html) {
  const metas = [], links = [], ld = [];
  let title = '';
  if (typeof DOMParser === 'function') {
    try {
      const doc = new DOMParser().parseFromString(html, 'text/html');
      for (const m of doc.querySelectorAll('meta')) metas.push({ key: (m.getAttribute('name') || m.getAttribute('property') || m.getAttribute('itemprop') || '').toLowerCase(), value: m.getAttribute('content') || '' });
      for (const l of doc.querySelectorAll('link[rel]')) links.push({ rel: (l.getAttribute('rel') || '').toLowerCase(), href: l.getAttribute('href') || '' });
      for (const s of doc.querySelectorAll('script[type="application/ld+json"]')) ld.push(s.textContent || '');
      title = doc.querySelector('title')?.textContent || '';
      return { metas, links, ld, title };
    } catch { /* fall back to the scanner */ }
  }
  const attrs = (tag) => {
    const out = {};
    const re = /([\w:.-]{1,60})\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g;
    let m;
    while ((m = re.exec(tag))) out[m[1].toLowerCase()] = decodeEntities(m[2] ?? m[3] ?? m[4] ?? '');
    return out;
  };
  const lower = html.toLowerCase();
  for (const [name, list] of [['<meta', metas], ['<link', links]]) {
    let from = 0;
    for (let n = 0; n < 5000; n++) {
      const at = lower.indexOf(name, from);
      if (at < 0) break;
      const end = lower.indexOf('>', at);
      if (end < 0) break;
      const a = attrs(html.slice(at + name.length, Math.min(end, at + 4000)));
      if (name === '<meta') list.push({ key: (a.name || a.property || a.itemprop || '').toLowerCase(), value: a.content || '' });
      else if (a.rel) list.push({ rel: a.rel.toLowerCase(), href: a.href || '' });
      from = end + 1;
    }
  }
  const t = lower.indexOf('<title');
  if (t >= 0) { const open = lower.indexOf('>', t), close = lower.indexOf('</title>', open); if (open > 0 && close > open) title = decodeEntities(html.slice(open + 1, close)); }
  let from = 0;
  for (let n = 0; n < 50; n++) {
    const at = lower.indexOf('application/ld+json', from);
    if (at < 0) break;
    const open = lower.indexOf('>', at), close = lower.indexOf('</script>', open);
    if (open < 0 || close < 0) break;
    ld.push(html.slice(open + 1, close));
    from = close + 9;
  }
  return { metas, links, ld, title };
}

const LD_TYPES = { scholarlyarticle: 'article-journal', medicalscholarlyarticle: 'article-journal', newsarticle: 'article-newspaper', reportagenewsarticle: 'article-newspaper', book: 'book', chapter: 'chapter', thesis: 'thesis', report: 'report', videoobject: 'video', blogposting: 'webpage', article: 'webpage', webpage: 'webpage' };
function ldItems(blocks) {
  const out = [];
  const walk = (v, depth) => {
    if (!v || typeof v !== 'object' || depth > 4 || out.length > 50) return;
    if (Array.isArray(v)) { for (const x of v) walk(x, depth + 1); return; }
    const t = [].concat(v['@type'] || []).map((x) => String(x).toLowerCase());
    if (t.some((x) => LD_TYPES[x])) out.push(v);
    if (v['@graph']) walk(v['@graph'], depth + 1);
  };
  for (const b of blocks.slice(0, 20)) { try { walk(JSON.parse(b.slice(0, 1_000_000)), 0); } catch { /* a broken block says nothing */ } }
  // The most specific kind first: a ScholarlyArticle beats the WebPage around it.
  const rank = (v) => { const t = [].concat(v['@type'] || []).map((x) => String(x).toLowerCase()); return t.includes('webpage') ? 2 : t.includes('article') || t.includes('blogposting') ? 1 : 0; };
  return out.sort((a, b) => rank(a) - rank(b));
}
const ldName = (v) => typeof v === 'string' ? v : v && typeof v === 'object' ? (typeof v.name === 'string' ? v.name : Array.isArray(v.name) ? v.name[0] : '') : '';

// citeFromHtml(text) → { record, unsure, how }: citation_* tags, Dublin Core, Open Graph, JSON-LD, then <title>.
export function citeFromHtml(textIn) {
  try {
    const html = String(textIn ?? '').slice(0, 8_000_000);
    if (!html.trim()) return nothing(['nothing']);
    const { metas, links, ld, title: titleTag } = scanTags(html);
    const all = (k) => metas.filter((m) => m.key === k).map((m) => clean(m.value)).filter(Boolean);
    const get = (...keys) => { for (const k of keys) { const v = all(k)[0]; if (v) return v; } return ''; };
    const how = [];
    const unsure = new Set();
    const r = { author: [] };
    // Highwire (Google Scholar) tags: what journals put there for indexing.
    const cit = metas.some((m) => m.key.startsWith('citation_'));
    if (cit) how.push('citation-tags');
    const dc = metas.some((m) => /^(?:dc|dcterms|prism)[.:]/.test(m.key));
    if (dc) how.push('dublin-core');
    const og = metas.some((m) => m.key.startsWith('og:'));
    const items = ldItems(ld);
    const item = items[0] || null;
    if (item) how.push('json-ld');
    const names = (list) => list.flatMap((a) => /;/.test(a) ? a.split(/\s*;\s*/) : [a]).map((a) => parseName(a)).filter(Boolean);
    r.title = get('citation_title', 'dc.title', 'dcterms.title', 'prism.title') || clean(ldName({ name: item?.headline }) || ldName(item));
    r.author = names(all('citation_author').length ? all('citation_author') : all('citation_authors').length ? all('citation_authors') : all('dc.creator').length ? all('dc.creator') : all('dcterms.creator'));
    if (!r.author.length && item?.author) r.author = [].concat(item.author).slice(0, 100).map((a) => ({ name: clean(ldName(a), 200), org: /organization/i.test(a?.['@type'] || '') })).filter((a) => a.name && !/^https?:/.test(a.name)).map((a) => a.org ? { literal: a.name } : parseName(a.name)).filter(Boolean);
    if (!r.author.length) { const a = get('author', 'article:author', 'parsely-author', 'sailthru.author'); if (a && !/^https?:/.test(a)) { r.author = names([a]); if (r.author.length) unsure.add('author'); } }
    const journal = get('citation_journal_title', 'prism.publicationname', 'dc.source', 'citation_journal_abbrev');
    const conference = get('citation_conference_title', 'citation_conference');
    const book = get('citation_book_title', 'citation_inbook_title');
    const thesisUni = get('citation_dissertation_institution');
    const reportOrg = get('citation_technical_report_institution');
    r.volume = get('citation_volume', 'prism.volume');
    r.issue = get('citation_issue', 'prism.number');
    const first = get('citation_firstpage', 'prism.startingpage'), last = get('citation_lastpage', 'prism.endingpage');
    r.pages = first ? first + (last && last !== first ? '-' + last : '') : '';
    r.publisher = get('citation_publisher', 'dc.publisher', 'dcterms.publisher') || clean(ldName(item?.publisher));
    r.number = get('citation_technical_report_number');
    const doi = [get('citation_doi'), get('prism.doi'), ...all('dc.identifier'), ...all('dcterms.identifier'), clean(item?.identifier?.value || item?.identifier || ''), ...[].concat(item?.sameAs || []).map(String)].map(doiIn).find(Boolean);
    if (doi) r.doi = doi;
    const dateText = get('citation_publication_date', 'citation_date', 'citation_online_date', 'dc.date', 'dcterms.issued', 'dcterms.date', 'prism.publicationdate', 'article:published_time') || clean(item?.datePublished || '') || get('parsely-pub-date', 'date', 'pubdate');
    if (dateText) { const d = parseDate(dateText.replace(/T.*$/, '').replace(/\//g, '-').trim()); if (d && (d.year && okYear(d.year) || d.literal)) r.issued = d.year ? d : (YEAR.exec(d.literal) ? { year: +YEAR.exec(d.literal)[1] } : undefined); if (!r.issued) delete r.issued; }
    const canonical = links.find((l) => l.rel.split(/\s+/).includes('canonical'))?.href || get('og:url', 'citation_abstract_html_url', 'citation_public_url', 'citation_fulltext_html_url');
    const site = get('og:site_name', 'application-name') || clean(ldName(item?.isPartOf));
    // The kind of source.
    const ldType = item ? [].concat(item['@type']).map((x) => LD_TYPES[String(x).toLowerCase()]).find(Boolean) : '';
    if (journal) { r.type = 'article-journal'; r.container = journal; }
    else if (conference) { r.type = 'paper-conference'; r.container = conference; }
    else if (book && r.title && book !== r.title) { r.type = 'chapter'; r.container = book; }
    else if (thesisUni) { r.type = 'thesis'; r.publisher = thesisUni; }
    else if (reportOrg) { r.type = 'report'; r.publisher = reportOrg; }
    else if (get('citation_isbn') && cit) r.type = 'book';
    else if (ldType && ldType !== 'webpage') {
      r.type = ldType;
      if (ldType === 'article-newspaper' || ldType === 'article-journal') { r.container = clean(ldName(item?.isPartOf)) || site; if (!r.container) delete r.container; else if (ldType === 'article-newspaper') unsure.add('container'); }
    } else { r.type = 'webpage'; if (site) r.container = site; }
    if (r.type === 'webpage' || r.type === 'article-newspaper') { if (/^https?:\/\//i.test(canonical)) r.url = canonical.slice(0, 2000); }
    else if (!r.doi && /^https?:\/\//i.test(canonical)) r.url = canonical.slice(0, 2000);
    // Open Graph and <title> only when nothing better named the work.
    if (!r.title) {
      const ogTitle = get('og:title', 'twitter:title');
      let t = ogTitle || clean(titleTag, 600);
      if (t) {
        how.push(ogTitle ? 'open-graph' : 'title-tag');
        // "The headline | Site name": the site's name comes off.
        const cut = /^(.{8,}?)\s+(?:[|·•]|[-–—]{1,2})\s+([^|·•–—]{2,60})$/.exec(t);
        if (cut && (!site || fold(cut[2]).includes(fold(site).slice(0, 12)) || cut[2].split(/\s+/).length <= 4)) { t = cut[1]; if (!r.container && cut[2] && r.type === 'webpage') r.container = cut[2].trim(); }
        r.title = t; unsure.add('title');
      }
    } else if (og && !cit && !dc && !item) how.push('open-graph');
    if (shouting(r.title)) { r.title = titleCase(r.title.toLowerCase()); unsure.add('title'); }
    if (!r.title && !r.author.length && !r.doi && !r.url) return nothing([...how, 'nothing']);
    if (r.type === 'webpage' && !r.issued) unsure.add('year');
    if (r.type === 'article-journal') delete r.publisher;
    for (const k of Object.keys(r)) if (r[k] === '' || r[k] == null) delete r[k];
    return { record: normalize({ ...r, check: [...unsure].filter((f) => CHECK_FIELDS.includes(f)) }), unsure: [...unsure], how };
  } catch {
    return nothing(['unreadable']);
  }
}
