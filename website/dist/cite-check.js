// The citation checker: finds every in-text citation in a paper, matches it
// against the reference list and reports what does not line up, each with a
// plain sentence that says how to fix it. Rules and patterns only, on this
// device. Pure functions, no DOM, never throws. Offsets are into the text as
// given, so a page can mark each citation and entry where it sits.
import { familyOf, sortKey, duplicateKey, cleanDoi } from './cite-model.js';
import { splitReferences, parseReference, looksLikeReferences } from './cite-parse.js';

const MAX_TEXT = 6_000_000;
export const CHECK_STYLES = [
  { id: '', name: 'Find it for me' }, { id: 'apa7', name: 'APA 7' }, { id: 'harvard', name: 'Harvard' },
  { id: 'chicago17-author-date', name: 'Chicago author-date' }, { id: 'mla9', name: 'MLA 9' }, { id: 'ieee', name: 'Numbered (IEEE, Vancouver)' },
];
const STYLE_NAME = { apa7: 'APA 7', harvard: 'Harvard', 'chicago17-author-date': 'Chicago', mla9: 'MLA', ieee: 'IEEE' };
const systemOf = (style) => style === 'ieee' || style === 'vancouver' || style === 'numbered' ? 'numeric' : style === 'mla9' ? 'author-page' : 'author-date';

// ---------- The reference list ----------

const LIST_HEAD = /^[ \t]*(?:(?:\d{1,2}|[IVX]{1,4}|[A-Z])[.)]?[ \t]+)?(references?(?:[ \t]+(?:list|cited))?|reference[ \t]+list|works[ \t]+cited|works[ \t]+consulted|bibliography|literature[ \t]+cited|cited[ \t]+literature|sources|sources[ \t]+cited|list[ \t]+of[ \t]+references|literaturverzeichnis|références|referencias|bibliografía)[ \t]*:?[ \t]*$/gim;
const AFTER_HEAD = /^[ \t]*(?:(?:\d{1,2}|[IVX]{1,4}|[A-Z])[.)]?[ \t]+)?(?:appendix|appendices|acknowledg(?:e)?ments?|supplementary(?:[ \t]+\w+)?|author[ \t]+note|footnotes|endnotes|tables?|figures?|figure[ \t]+captions|about[ \t]+the[ \t]+authors?|funding|conflicts?[ \t]+of[ \t]+interest|declarations?|data[ \t]+availability)\b[^\n]{0,60}$/gim;

function findList(text) {
  let head = null, m;
  LIST_HEAD.lastIndex = 0;
  while ((m = LIST_HEAD.exec(text))) { head = { at: m.index, end: m.index + m[0].length, heading: m[0].trim() }; if (m[0] === '') LIST_HEAD.lastIndex++; }
  if (head) {
    AFTER_HEAD.lastIndex = head.end;
    const stop = AFTER_HEAD.exec(text);
    let end = stop ? stop.index : text.length;
    while (end > head.end && /\s/.test(text[end - 1])) end--;
    let start = head.end;
    while (start < end && /\s/.test(text[start])) start++;
    if (end > start) return { start, end, heading: head.heading, headAt: head.at };
  }
  // No heading: the run of lines at the end that read as references.
  const lines = [];
  const rx = /[^\n]*(?:\n|$)/g;
  while ((m = rx.exec(text)) && m[0] !== '') { lines.push({ at: m.index, text: m[0].replace(/\n$/, '') }); if (rx.lastIndex >= text.length) break; }
  let k = lines.length - 1, first = -1, good = 0, blankRun = 0;
  for (; k >= 0 && lines.length - k < 4000; k--) {
    const t = lines[k].text.trim();
    if (!t) { if (++blankRun > 2) break; continue; }
    blankRun = 0;
    if (t.length > 25 && looksLikeReferences(t)) { first = k; good++; continue; }
    // A wrapped line in the middle of an entry.
    if (first >= 0 && /^\p{Ll}|^\d|^https?:/u.test(t) && t.length < 200) continue;
    break;
  }
  if (good >= 2 && first >= 0) {
    const start = lines[first].at;
    let end = text.length;
    while (end > start && /\s/.test(text[end - 1])) end--;
    return { start, end, heading: '', headAt: start };
  }
  return null;
}

// ---------- Citations in the text ----------

const PART = '(?:de|del|della|di|da|du|des|van|von|der|den|la|le|dos|das|ter|ten|St\\.)';
const NAME = '(?:' + PART + '\\s+)*[\\p{Lu}][\\p{L}\\p{M}\'’-]*[\\p{L}\\p{M}](?:\\s+(?:of|for|and the|on|in|de|&)?\\s*[\\p{Lu}][\\p{L}\\p{M}\'’-]*){0,6}(?:\\s+\\[[^\\]\\n]{1,20}\\])?';
const SEP = '(?:\\s*,\\s*(?:&\\s*|and\\s+)?|\\s+(?:&|and)\\s+)';
const ETAL = '(?:,?\\s+(?:et\\.?\\s*al(?:l|ii)?\\.?|and colleagues|and others))';
const NAMES = '(' + NAME + '(?:' + SEP + NAME + ')*' + ETAL + '?)';
const YR = '(?:\\d{4}[a-z]?|n\\.\\s?d\\.(?:-[a-z])?|in press(?:-[a-z])?|forthcoming(?:-[a-z])?|no date)';
const YEARS = '(' + YR + '(?:\\s*,\\s*' + YR + ')*)';
const LOC = '(?:pp?\\.|paras?\\.|¶|ch(?:ap)?\\.|chapters?|sec(?:tion)?\\.?|§|fig(?:ure)?\\.?|table|loc\\.|slide|para|line|lines|\\d)';
const AD_FULL = new RegExp('^' + NAMES + '(?:\\s*,\\s*|\\s+)' + YEARS + '(?:\\s*[,:]\\s*(' + LOC + '[^;]{0,60}))?$', 'u');
const AD_END = new RegExp('(?:^|[\\s,])' + NAMES + '(?:\\s*,\\s*|\\s+)' + YEARS + '(?:\\s*[,:]\\s*(' + LOC + '[^;]{0,60}))?$', 'u');
const YEARS_ONLY = new RegExp('^' + YEARS + '(?:\\s*[,:]\\s*(' + LOC + '[^;]{0,60}))?$', 'u');
const MLA_PART = new RegExp('^' + NAMES + '(?:\\s*,\\s*[“"][^”"]{1,80}[”"])?\\s+(\\d{1,4}(?:\\s*[-–—]\\s*\\d{1,4})?(?:\\s*,\\s*\\d{1,4}(?:\\s*[-–—]\\s*\\d{1,4})?)*)$', 'u');
const PAGE_ONLY = /^(?:pp?\.\s*)?\d{1,4}(?:\s*[-–—]\s*\d{1,4})?$/;
const MLA_NAME_ONLY = new RegExp('^' + NAMES + '$', 'u');
const NARRATIVE = new RegExp(NAMES + '(?:[\'’]s?)?\\s*$', 'u');
const PREFIX = /^(?:(?:e\.\s?g\.|i\.\s?e\.|cf\.|see(?:\s+also)?|compare|for\s+(?:a\s+)?(?:reviews?|examples?|instance|discussion|an?\s+overview)|as\s+(?:cited|reviewed|discussed)\s+in|but\s+see|reviewed\s+in|also|and|or|in|quoted\s+in|cited\s+in|adapted\s+from|from|after|following|based\s+on)\s*,?\s*)+/i;
const NOT_NAME = new Set(['Figure', 'Figures', 'Fig', 'Figs', 'Table', 'Tables', 'Chapter', 'Chapters', 'Section', 'Sections', 'Appendix', 'Appendices', 'Equation', 'Equations', 'Eq', 'Eqs', 'Part', 'Page', 'Pages', 'Step', 'Study', 'Studies', 'Experiment', 'Experiments', 'Model', 'Models', 'Hypothesis', 'Group', 'Groups', 'Phase', 'Wave', 'Item', 'Items', 'Question', 'Questions', 'Volume', 'Vol', 'Note', 'Notes', 'Line', 'Lines', 'Box', 'Panel', 'Exhibit', 'Article', 'Rule', 'Level', 'Grade', 'Year', 'Years', 'Week', 'Weeks', 'Day', 'Days', 'Session', 'Trial', 'Trials', 'Block', 'Condition', 'Sample', 'Samples', 'Act', 'Scene', 'Canto', 'Book', 'Verse', 'Psalm', 'Psalms', 'Genesis', 'Matthew', 'Mark', 'Luke', 'John', 'Acts',
  'January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December', 'Jan', 'Feb', 'Mar', 'Apr', 'Jun', 'Jul', 'Aug', 'Sep', 'Sept', 'Oct', 'Nov', 'Dec', 'Spring', 'Summer', 'Autumn', 'Fall', 'Winter', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday',
  'The', 'A', 'An', 'In', 'On', 'At', 'By', 'For', 'From', 'With', 'This', 'That', 'These', 'Those', 'It', 'Its', 'We', 'Our', 'They', 'Their', 'He', 'She', 'His', 'Her', 'However', 'Later', 'Recently', 'Earlier', 'Also', 'And', 'But', 'Or', 'As', 'Like', 'Unlike', 'Following', 'According', 'Since', 'After', 'Before', 'During', 'Then', 'Thus', 'Hence', 'Here', 'There', 'When', 'While', 'Although', 'Because', 'If', 'Whereas', 'Moreover', 'Furthermore', 'Similarly', 'Likewise', 'Finally', 'First', 'Second', 'Third', 'Notably', 'Indeed', 'Overall', 'Together', 'Both', 'Each', 'Some', 'Many', 'Most', 'Other', 'Others', 'Such', 'See', 'Compare', 'Note', 'Students', 'Participants', 'Results', 'Data', 'Reviews', 'Work', 'Research', 'Evidence', 'Studies', 'Authors', 'Researchers', 'Scholars', 'Critics', 'Summary', 'Introduction', 'Method', 'Methods', 'Discussion', 'Conclusion', 'Abstract', 'Background', 'Sleep', 'Group', 'Total', 'Mean', 'Median', 'SD', 'SE', 'CI', 'OR', 'RR', 'HR', 'N', 'M', 'n', 'Mdn', 'USA', 'UK', 'EU', 'US']);
const etalForm = (s) => { const m = /\bet\.?\s*al(?:l|ii)?\b\.?/i.exec(s); if (!m) return ''; return /^et al\.$/.test(m[0]) || /^et al$/.test(m[0]) && false ? '' : m[0]; };

// Splits a run of names ("Born, Rasch, & Gais", "World Health Organization [WHO]", "Yoo et al.") into families.
function namesOf(raw) {
  let s = raw.trim();
  const etal = /,?\s+(?:et\.?\s*al(?:l|ii)?\.?|and colleagues|and others)$/i.exec(s);
  if (etal) s = s.slice(0, etal.index);
  let alias = '';
  const out = [];
  for (let piece of s.split(new RegExp(SEP, 'u'))) {
    piece = piece.trim().replace(/['’]s$/u, '');
    const ab = /\s*\[([^\]]{1,20})\]$/.exec(piece);
    if (ab) { alias = ab[1].trim(); piece = piece.slice(0, ab.index); }
    if (piece) out.push(piece);
  }
  return { names: out, etal: !!etal, etalText: etal ? etal[0].trim().replace(/^,\s*/, '') : '', alias, amp: /&/.test(s), and: /\sand\s/.test(s) };
}

function yearsOf(raw) {
  return raw.split(/\s*,\s*/).map((y) => {
    const m = /^(\d{4})([a-z])?$/.exec(y);
    if (m) return { year: m[1], letter: m[2] || '' };
    if (/^n\.\s?d\./i.test(y) || /^no date/i.test(y)) return { year: 'nd', letter: (/-([a-z])$/.exec(y) || [])[1] || '' };
    return { year: 'press', letter: (/-([a-z])$/.exec(y) || [])[1] || '' };
  });
}

// Every bracketed span on one line, with what is inside.
function* parens(text, from, to) {
  for (let i = text.indexOf('(', from); i >= 0 && i < to; i = text.indexOf('(', i + 1)) {
    let j = i + 1, depth = 0;
    for (; j < to && j - i < 400; j++) {
      const c = text[j];
      if (c === '\n') break;
      if (c === '(') depth++;
      else if (c === ')') { if (!depth) break; depth--; }
    }
    if (j < to && text[j] === ')') yield { start: i, end: j + 1, inner: text.slice(i + 1, j) };
  }
}

// Author-date and author-page citations: [{ start, end, text, kind, names, etal, year, letter, page, raw }].
function wordCitations(text, from, to, system) {
  const out = [];
  for (const p of parens(text, from, to)) {
    const inner = p.inner;
    if (inner.length < 2 || !/\p{L}|\d/u.test(inner)) continue;
    // A narrative citation: names, then (year).
    const yo = YEARS_ONLY.exec(inner.trim());
    if (yo && system !== 'author-page') {
      const before = text.slice(Math.max(from, p.start - 160), p.start);
      const line = before.slice(before.lastIndexOf('\n') + 1);
      const nm = NARRATIVE.exec(line);
      if (nm) {
        const lead = trimLead(nm[1]);
        if (lead) {
          const startAt = p.start - line.length + nm.index + (nm[1].length - lead.length);
          const who = namesOf(lead);
          if (who.names.length && !who.names.some((n) => NOT_NAME.has(n.split(/\s+/)[0]))) {
            yearsOf(yo[1]).forEach((y, k) => out.push({ start: startAt, end: p.end, text: text.slice(startAt, p.end), kind: 'narrative', ...who, ...y, page: yo[2] || '', second: k > 0 }));
          }
        }
      }
      continue;
    }
    // A parenthetical citation: one work or several, split at semicolons.
    let at = 0;
    for (const part of inner.split(';')) {
      const partStart = p.start + 1 + at;
      at += part.length + 1;
      let body = part.replace(/^\s+/, '');
      let offset = part.length - body.length;
      const pre = PREFIX.exec(body);
      if (pre) { offset += pre[0].length; body = body.slice(pre[0].length); }
      body = body.replace(/\s+$/, '');
      if (!body) continue;
      if (system === 'author-page') {
        // Only a page: the author is named in the sentence ("As Hall argues, … (102)").
        if (PAGE_ONLY.test(body) && inner.split(';').length === 1) {
          const before = text.slice(Math.max(from, p.start - 300), p.start);
          const sentence = before.slice(Math.max(before.lastIndexOf('\n'), before.search(/[.!?]["”’]?\s+(?=[^.!?]*$)/)) + 1);
          const candidates = [...sentence.matchAll(/(?<![\p{L}\p{M}'’-])\p{Lu}[\p{L}\p{M}'’-]+/gu)].map((w) => w[0].replace(/['’]s$/u, '')).filter((w) => !NOT_NAME.has(w));
          if (candidates.length) out.push({ start: p.start + 1 + offset, end: p.start + 1 + offset + body.length, text: body, kind: 'page', names: [], candidates, etal: false, year: '', letter: '', page: body });
          continue;
        }
        const mp = MLA_PART.exec(body) || MLA_NAME_ONLY.exec(body);
        if (!mp) continue;
        const who = namesOf(mp[1]);
        if (!who.names.length || who.names.some((n) => NOT_NAME.has(n.split(/\s+/)[0].replace(/\.$/, '')))) continue;
        const s0 = partStart + offset;
        out.push({ start: s0, end: s0 + body.length, text: body, kind: 'paren', ...who, year: '', letter: '', page: mp[2] || '' });
        continue;
      }
      let m = AD_FULL.exec(body), shift = 0;
      if (!m) { m = AD_END.exec(body); if (m) shift = m.index + (/^[\s,]/.test(m[0]) ? 1 : 0); }
      if (!m) continue;
      const lead = trimLead(m[1]);
      if (!lead) continue;
      const who = namesOf(lead);
      if (!who.names.length || who.names.some((n) => NOT_NAME.has(n.split(/\s+/)[0]))) continue;
      const s0 = partStart + offset + shift + (m[1].length - lead.length);
      const e0 = partStart + offset + body.length;
      yearsOf(m[2]).forEach((y, k) => out.push({ start: s0, end: e0, text: text.slice(s0, e0), kind: 'paren', ...who, ...y, page: m[3] || '', second: k > 0 }));
    }
  }
  return out;
}
// Leading words that start a sentence, not a name: "Later, Smith (2010)" → "Smith".
function trimLead(names) {
  let s = names;
  for (let n = 0; n < 8; n++) {
    const m = /^([\p{L}\p{M}'’.-]+)(?:\s*,\s*(?:&\s*|and\s+)?|\s+(?:&|and)\s+|\s+)/u.exec(s);
    if (!m) break;
    if (!NOT_NAME.has(m[1]) && !/^\p{Ll}/u.test(m[1]) || PART_RX.test(m[1])) break;
    s = s.slice(m[0].length);
  }
  if (NOT_NAME.has(s.split(/[\s,]/)[0])) return '';
  return /^[\p{Lu}]|^(?:de|del|della|di|da|du|des|van|von|der|den|la|le|dos|das|ter|ten)\s/u.test(s) ? s : '';
}
const PART_RX = /^(?:de|del|della|di|da|du|des|van|von|der|den|la|le|dos|das|ter|ten)$/;

// Numbered citations: [3], [3, 5], [3-5], [3]–[5], [1], [7]. Not x[i], a[0], [Online], [sic].
// round: (3), (2,3), (4–6), as Vancouver often writes them; used only when the list is numbered.
function numberCitations(text, from, to, round = false) {
  const out = [];
  const rx = round ? /\((\s*\d{1,3}(?:\s*[-–—]\s*\d{1,3})?(?:\s*[,;]\s*\d{1,3}(?:\s*[-–—]\s*\d{1,3})?)*\s*)\)()/g
    : /\[(\s*\d{1,4}(?:\s*[-–—]\s*\d{1,4})?(?:\s*[,;]\s*\d{1,4}(?:\s*[-–—]\s*\d{1,4})?)*\s*)\](?:\s*[-–—]\s*\[(\s*\d{1,4}\s*)\])?/g;
  rx.lastIndex = from;
  let m;
  while ((m = rx.exec(text)) && m.index < to) {
    const prev = text[m.index - 1];
    if (prev && /[\p{L}\p{N}_\])]/u.test(prev)) continue;   // x[1], a[0], f(x)[2]
    const lineStart = text.lastIndexOf('\n', m.index) + 1;
    if (m.index === lineStart || /^\s+$/.test(text.slice(lineStart, m.index))) continue;   // a list entry, not a citation
    const nums = [];
    for (const bit of m[1].split(/[,;]/)) {
      const r = /^\s*(\d+)\s*(?:[-–—]\s*(\d+))?\s*$/.exec(bit);
      if (!r) continue;
      const a = +r[1], b = r[2] ? +r[2] : a;
      if (b >= a && b - a < 500) for (let n = a; n <= b; n++) nums.push(n); else nums.push(a);
    }
    if (m[2]) { const a = nums[nums.length - 1], b = +m[2]; if (b > a && b - a < 500) for (let n = a + 1; n <= b; n++) nums.push(n); }
    if (!nums.length) continue;
    out.push({ start: m.index, end: m.index + m[0].length, text: m[0], kind: 'numeric', numbers: nums, names: [], etal: false, year: '', letter: '', page: '' });
  }
  return out;
}

// ---------- Matching ----------

const key = (s) => sortKey(s || '');
const initialsOf = (s) => String(s).split(/\s+/).filter((w) => /^\p{Lu}/u.test(w)).map((w) => w[0]).join('');
function editDistance(a, b) {
  if (Math.abs(a.length - b.length) > 2) return 3;
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...new Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
  }
  return d[a.length][b.length];
}
const nearName = (a, b) => a !== b && a.length >= 3 && b.length >= 3 && editDistance(a, b) <= 2 && a[0] === b[0];

function refInfo(item, offset) {
  const got = parseReference(item.text) || { record: { author: [], editor: [], title: '' }, unsure: [] };
  const r = got.record;
  const people = r.author.length ? r.author : r.editor;
  const families = people.map((p) => key(familyOf(p)));
  const shown = people.map((p) => familyOf(p));
  const yl = /\(\s*(\d{4})([a-z])\b|\b(\d{4})([a-z])\s*[.,)]/.exec(item.text.slice(0, 300));
  const nd = /\(\s*n\.\s?d\.|\bn\.\s?d\.(?=[\s.,)-])|\bno date\b/i.test(item.text.slice(0, 300));
  const press = /\bin press\b|\bforthcoming\b/i.test(item.text.slice(0, 300));
  return {
    start: item.start + offset, end: item.end + offset, text: item.text, record: r, unsure: got.unsure, family: got.family, number: item.number ?? null,
    families, shown, year: r.issued?.year ? String(r.issued.year) : nd ? 'nd' : press ? 'press' : '', letter: yl ? (yl[2] || yl[4]) : '', nd, press,
    cited: 0, status: 'ok',
  };
}

// ---------- Style ----------

function guessStyle(body, refs, numbersFound) {
  const numbered = refs.filter((r) => r.number != null).length;
  if (numbersFound >= 1 && (numbered >= Math.max(1, refs.length * 0.6) || !refs.length && numbersFound >= 3)) return 'ieee';
  const ad = wordCitations(body, 0, body.length, 'author-date');
  const mp = wordCitations(body, 0, body.length, 'author-page');
  const votes = { apa: 0, harvard: 0, chicago: 0, mla: 0 };
  for (const r of refs) if (votes[r.family] !== undefined) votes[r.family]++;
  if (numbersFound >= 3 && ad.length < numbersFound / 3) return 'ieee';
  if (mp.length > ad.length * 1.5 && mp.length >= 2 || votes.mla > refs.length / 2 && ad.length <= mp.length) return 'mla9';
  for (const c of ad) {
    if (c.kind === 'paren' && /&/.test(c.text)) votes.apa += 0.5;
    if (c.kind === 'paren' && /^[^,]+\s\d{4}/.test(c.text)) votes.chicago += 0.3;
  }
  if (votes.harvard > votes.apa && votes.harvard >= votes.chicago) return 'harvard';
  if (votes.chicago > votes.apa) return 'chicago17-author-date';
  return 'apa7';
}

// ---------- The check ----------

export function checkPaper(input, { style = '' } = {}) {
  try { return check(input, style); } catch {
    return { style: style || 'apa7', system: systemOf(style || 'apa7'), list: null, citations: [], references: [], findings: [], counts: { citations: 0, references: 0, notListed: 0, notCited: 0, other: 0 }, message: 'This text could not be checked.' };
  }
}

function check(input, styleIn) {
  let text = typeof input === 'string' ? input : input == null ? '' : String(input);
  if (text.length > MAX_TEXT) text = text.slice(0, MAX_TEXT);
  const list = text.trim() ? findList(text) : null;
  const bodyEnd = list ? list.headAt : text.length;
  const items = list ? splitReferences(text.slice(list.start, list.end)) : [];
  const refs = items.map((it) => refInfo(it, list.start));
  let nums = numberCitations(text, 0, bodyEnd);
  if (!nums.length && refs.length >= 2 && refs.filter((r) => r.number != null).length >= refs.length * 0.8 && styleIn !== 'mla9' && !['apa7', 'harvard', 'chicago17-author-date'].includes(styleIn)) nums = numberCitations(text, 0, bodyEnd, true);
  let style = ['apa7', 'harvard', 'chicago17-author-date', 'mla9', 'ieee'].includes(styleIn) ? styleIn : styleIn === 'vancouver' || styleIn === 'numbered' ? 'ieee' : '';
  if (!style) style = guessStyle(text.slice(0, bodyEnd), refs, nums.length);
  const system = systemOf(style);
  const findings = [];
  const add = (code, level, at, cite, ref, message) => findings.push({ code, level, at: { start: at.start, end: at.end }, cite, ref, message });
  let citations;
  if (system === 'numeric') {
    citations = nums;
  } else {
    citations = wordCitations(text, 0, bodyEnd, system);
  }
  const result = { style, system, list: list ? { start: list.start, end: list.end, heading: list.heading } : null, citations: [], references: [], findings, counts: { citations: 0, references: 0, notListed: 0, notCited: 0, other: 0 }, message: '' };
  if (!list) {
    result.citations = citations.map((c) => out(c, null, 'warn'));
    result.counts.citations = citations.length;
    result.message = citations.length ? 'There is no reference list to check these citations against. Put a heading such as References above your list, then check again.' : 'No citations and no reference list were found in this text.';
    return result;
  }

  const sname = STYLE_NAME[style] || 'This style';
  if (system === 'numeric') checkNumbers(citations, refs, add);
  else checkWords(citations, refs, style, system, add, sname);
  checkList(refs, style, system, add, sname, text);

  result.citations = citations.map((c) => out(c, c.ref ?? null, c.status || 'ok'));
  result.references = refs.map((r) => ({ start: r.start, end: r.end, text: r.text, record: r.record, unsure: r.unsure, cited: r.cited, status: r.status, ...(r.number != null ? { number: r.number } : {}) }));
  findings.sort((a, b) => a.at.start - b.at.start || a.at.end - b.at.end);
  // A finding sets the mark of what it sits on.
  for (const f of findings) {
    const target = f.cite != null ? result.citations[f.cite] : f.ref != null && f.code !== 'not-listed' ? result.references[f.ref] : null;
    if (target && (target.status === 'ok' || f.level === 'bad')) target.status = f.level === 'bad' ? 'bad' : 'warn';
  }
  const c = result.counts;
  c.citations = citations.length;
  c.references = refs.length;
  c.notListed = findings.filter((f) => f.code === 'not-listed' || f.code === 'number-missing').length;
  c.notCited = findings.filter((f) => f.code === 'not-cited').length;
  c.other = findings.length - c.notListed - c.notCited;
  result.message = summary(c);
  return result;
}
const out = (c, ref, status) => {
  const o = { start: c.start, end: c.end, text: c.text, kind: c.kind, names: c.names || [], etal: !!c.etal, year: c.year === 'nd' ? 'n.d.' : c.year === 'press' ? 'in press' : c.year || '', letter: c.letter || '', page: c.page || '', ref, status };
  if (c.numbers) o.numbers = c.numbers;
  if (c.refs && c.refs.length > 1) o.refs = c.refs;
  return o;
};
export function summary(c) {
  if (!c.references && !c.citations) return 'No citations and no reference list were found in this text.';
  const n = (k, one, many) => k + ' ' + (k === 1 ? one : many);
  const head = n(c.citations, 'citation', 'citations') + ' and ' + n(c.references, 'reference', 'references') + '.';
  if (!c.notListed && !c.notCited && !c.other) return head + ' Every citation has its reference and every reference is cited.';
  const bits = [];
  if (c.notListed) bits.push(c.notListed + (c.notListed === 1 ? ' citation has no entry in the list' : ' citations have no entry in the list'));
  if (c.notCited) bits.push(c.notCited + (c.notCited === 1 ? ' entry is never cited' : ' entries are never cited'));
  if (c.other) bits.push(n(c.other, 'other thing', 'other things') + ' to look at');
  const rest = bits.length > 1 ? bits.slice(0, -1).join(', ') + ' and ' + bits[bits.length - 1] : bits[0];
  return head + ' ' + rest[0].toUpperCase() + rest.slice(1) + '.';
}

function checkNumbers(cites, refs, add) {
  const byNumber = new Map();
  refs.forEach((r, i) => byNumber.set(r.number != null ? r.number : i + 1, i));
  let seenMax = 0, flaggedOrder = false;
  const seen = new Set();
  cites.forEach((c, ci) => {
    c.status = 'ok';
    const missingHere = [];
    for (const n of c.numbers) {
      const ri = byNumber.get(n);
      if (ri === undefined) { missingHere.push(n); continue; }
      refs[ri].cited++;
      if (c.ref == null) c.ref = ri;
      (c.refs = c.refs || []).push(ri);
    }
    for (const n of missingHere) add('number-missing', 'bad', c, ci, null, 'There is no entry [' + n + '] in the reference list. Add it, or fix the number.');
    const fresh = c.numbers.filter((n) => !seen.has(n) && byNumber.has(n));
    if (!flaggedOrder && fresh.length && Math.min(...fresh) > seenMax + 1) {
      flaggedOrder = true;
      add('number-order', 'warn', c, ci, null, 'Sources are numbered in the order they first appear, so the first new one here should be [' + (seenMax + 1) + '], not [' + Math.min(...fresh) + '].');
    }
    for (const n of c.numbers) { seen.add(n); if (byNumber.has(n)) seenMax = Math.max(seenMax, n); }
  });
  refs.forEach((r, i) => { if (!r.cited) add('not-cited', 'bad', r, null, i, 'Entry [' + (r.number ?? i + 1) + '] is never cited in the text. Cite it, or take it out.'); });
}

function checkWords(cites, refs, style, system, add, sname) {
  // Names and abbreviations the text uses for each entry.
  const byFirst = new Map();
  const alias = new Map();
  refs.forEach((r, i) => {
    const k = r.families[0];
    if (!k) return;
    if (!byFirst.has(k)) byFirst.set(k, []);
    byFirst.get(k).push(i);
    const p = r.record.author[0] || r.record.editor[0];
    if (p?.literal) { const ini = key(initialsOf(p.literal)); if (ini.length >= 2) alias.set(ini, k); }
  });
  for (const c of cites) if (c.alias && c.names[0]) alias.set(key(c.alias), key(c.names[0]));
  const apa = style === 'apa7';
  cites.forEach((c, ci) => {
    c.status = 'ok';
    let first = key(c.names[0]);
    if (!byFirst.has(first) && alias.has(first)) first = alias.get(first);
    const pool = byFirst.get(first) || [];
    if (c.kind === 'page') {
      // The name is somewhere in the sentence: count it for the first word that is a listed author, flag nothing otherwise.
      const k = c.candidates.map(key).find((w) => byFirst.has(w));
      if (k) { const i = byFirst.get(k)[0]; refs[i].cited++; c.ref = i; }
      return;
    }
    if (system === 'author-page') {
      const hits = pool.filter((i) => c.names.length < 2 || c.etal || refs[i].families[1] === key(c.names[1]));
      if (hits.length) { for (const i of hits) refs[i].cited++; c.ref = hits[0]; c.refs = hits; return; }
      if (pool.length) { for (const i of pool) refs[i].cited++; c.ref = pool[0]; return; }
      add('not-listed', 'bad', c, ci, null, '“' + c.names.join(' and ') + '” is not in your works cited list. Add the entry, or check the spelling.');
      return;
    }
    const sameYear = (r) => r.year === c.year && (!c.letter || !r.letter || c.letter === r.letter);
    const secondOk = (r) => c.names.length < 2 || c.etal || r.families[1] === key(c.names[1]);
    let hits = pool.filter((i) => sameYear(refs[i]) && secondOk(refs[i]));
    // With a/b letters on both sides, the letter decides.
    if (hits.length > 1 && c.letter) { const exact = hits.filter((i) => refs[i].letter === c.letter); if (exact.length) hits = exact; }
    // An entry with no year at all is still the one the citation names.
    if (!hits.length) hits = pool.filter((i) => !refs[i].year && secondOk(refs[i]));
    if (hits.length) {
      // Two entries the text cannot tell apart (same names and year, no letters): the citation counts for both.
      const same = hits.length > 1 && !c.letter ? hits : [hits[0]];
      for (const i of same) refs[i].cited++;
      c.ref = same[0]; c.refs = same;
      styleChecks(c, ci, refs[same[0]], style, add, sname, apa);
      return;
    }
    // The names match an entry but the year does not.
    const yearOff = pool.filter((i) => secondOk(refs[i]) && refs[i].year);
    if (yearOff.length) {
      const r = refs[yearOff[0]];
      c.ref = yearOff[0]; r.cited++;
      const want = r.year === 'nd' ? 'n.d.' : r.year === 'press' ? 'in press' : r.year + (r.letter || '');
      const got = c.year === 'nd' ? 'n.d.' : c.year === 'press' ? 'in press' : c.year + (c.letter || '');
      add('year-differs', 'bad', c, ci, yearOff[0], 'The text says ' + got + ' but the list has ' + r.shown[0] + ' ' + want + '. Make the years match.');
      return;
    }
    // Same year, a name that is nearly the same, or the second author differs.
    const near = [];
    refs.forEach((r, i) => {
      if (!sameYear(r)) return;
      const f0 = r.families[0] || '';
      if (f0 === first && c.names.length >= 2 && !c.etal && r.families[1] && r.families[1] !== key(c.names[1])) near.push({ i, why: 'second' });
      else if (nearName(first, f0) && (c.names.length < 2 || c.etal || !r.families[1] || r.families[1] === key(c.names[1]) || nearName(key(c.names[1]), r.families[1]))) near.push({ i, why: 'first' });
    });
    if (near.length === 1) {
      const { i, why } = near[0], r = refs[i];
      c.ref = i; r.cited++;
      add('name-differs', 'bad', c, ci, i, why === 'first' ? 'The list spells this name “' + r.shown[0] + '”. Make the two match.' : 'The second author in the list is ' + r.shown[1] + ', not ' + c.names[1] + '. Make the two match.');
      return;
    }
    add('not-listed', 'bad', c, ci, null, '“' + c.text.replace(/\s+/g, ' ').slice(0, 80) + '” is not in your reference list. Add the entry, or check the name and year.');
  });
}

// Et al. and "&" for a matched citation.
function styleChecks(c, ci, r, style, add, sname, apa) {
  const n = r.families.length;
  const raw = c.text;
  const form = /\bet\.?\s*al(?:l|ii)?\b\.?/i.exec(raw);
  if (form && form[0] !== 'et al.') { add('etal-form', 'warn', c, ci, c.ref, 'Write “et al.” with one full stop, after “al”.'); }
  if (c.etal && n > 0 && n <= 2 && !r.record.author.some((p) => p.literal)) {
    const names = r.shown.join(c.kind === 'paren' && apa ? ' & ' : ' and ');
    add('etal-wrong', 'bad', c, ci, c.ref, 'This work has ' + (n === 1 ? 'one author' : 'two authors') + ', so name ' + (n === 1 ? 'them' : 'both') + ' instead of “et al.”: ' + names + '.');
    return;
  }
  if (apa && !c.etal && c.names.length >= 3 && n >= 3) {
    add('etal-needed', 'warn', c, ci, c.ref, 'APA 7 shortens three or more authors to the first one and “et al.”: ' + (c.kind === 'paren' ? '(' + r.shown[0] + ' et al., ' + c.year + c.letter + ')' : r.shown[0] + ' et al. (' + c.year + c.letter + ')') + '.');
  }
  const names = raw.slice(0, Math.max(0, raw.search(/\(|\d{4}|n\.\s?d\.|in press/i))) || raw;
  if (c.names.length >= 2 && !c.etal) {
    const amp = /&/.test(names), and = /\sand\s/.test(names);
    if (apa && c.kind === 'paren' && and && !amp) add('and-amp', 'warn', c, ci, c.ref, 'Inside brackets APA uses “&” between authors: ' + c.names.join(' & ') + '.');
    else if (apa && c.kind === 'narrative' && amp) add('and-amp', 'warn', c, ci, c.ref, 'In a sentence APA uses “and” between authors: ' + c.names.join(' and ') + '.');
    else if (!apa && (style === 'harvard' || style === 'chicago17-author-date') && amp) add('and-amp', 'warn', c, ci, c.ref, sname + ' uses “and” between authors, not “&”: ' + c.names.join(' and ') + '.');
  }
}

function checkList(refs, style, system, add, sname, text) {
  // A spot inside an entry, found again in the paper (the entry's text may have lost its number or a line break).
  const spot = (r, idx, len) => {
    const piece = r.text.slice(idx, idx + len);
    const k = text.slice(r.start, r.end).indexOf(piece);
    return k >= 0 ? { start: r.start + k, end: r.start + k + piece.length } : { start: r.start, end: r.end };
  };
  const authorDate = system === 'author-date';
  // Never cited.
  if (system !== 'numeric') refs.forEach((r, i) => { if (!r.cited) add('not-cited', 'bad', r, null, i, 'This entry is never cited in the text. Cite it, or take it out.'); });
  // The same work twice.
  const seen = new Map(), dup = new Set();
  refs.forEach((r, i) => {
    const k = duplicateKey(r.record) || (r.text.length > 20 ? 'text:' + key(r.text) : '');
    if (!k) return;
    if (seen.has(k)) { dup.add(i); add('duplicate', 'bad', r, null, i, 'This entry is already in the list (entry ' + (seen.get(k) + 1) + '). Delete one of them.'); }
    else seen.set(k, i);
  });
  if (authorDate) {
    // Same authors and year with no a/b letters.
    const groups = new Map();
    refs.forEach((r, i) => {
      if (dup.has(i) || !r.families.length || !r.year || r.year === 'nd' && false) return;
      const k = r.families.join('|') + '#' + r.year;
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(i);
    });
    for (const g of groups.values()) {
      if (g.length < 2 || g.every((i) => refs[i].letter)) continue;
      const r0 = refs[g[0]];
      const y = r0.year === 'nd' ? 'n.d.' : r0.year === 'press' ? 'in press' : r0.year;
      for (const i of g.filter((j) => !refs[j].letter).slice(0, 1)) add('letter-missing', 'warn', refs[i], null, i, r0.shown.join(' and ') + ' has ' + g.length + ' entries from ' + y + '. Add letters to the years (' + (y === 'n.d.' ? 'n.d.-a, n.d.-b' : y + 'a, ' + y + 'b') + ') here and in the text.');
    }
    // No year.
    refs.forEach((r, i) => { if (!r.year && r.families.length) add('no-year', 'bad', r, null, i, 'This entry has no year. Add it' + (style === 'apa7' ? ', or (n.d.) if the work has none.' : style === 'harvard' ? ', or (no date) if the work has none.' : ', or n.d. if the work has none.')); });
  }
  // Alphabetical order (not numbered lists): flag only the entries that break the run, not everything after them.
  if (system !== 'numeric' && refs.length > 2) {
    const keys = refs.map((r) => r.families[0] || key(r.record.title));
    const keep = longestRun(keys);
    keys.forEach((k, i) => {
      if (keep.has(i) || !k) return;
      let before = -1;
      for (let j = 0; j < refs.length; j++) if (j !== i && keep.has(j) && keys[j] <= k) before = j;
      const where = before >= 0 ? 'after ' + (refs[before].shown[0] || 'the entry before') : 'at the top';
      add('order', 'warn', refs[i], null, i, 'This entry is out of alphabetical order. Move it ' + where + '.');
    });
  }
  // APA 7 details.
  if (style === 'apa7') {
    refs.forEach((r, i) => {
      const t = r.text;
      const d = /\b(?:doi|DOI)\s*:\s*10\.\S+|https?:\/\/dx\.doi\.org\/\S+|http:\/\/(?:www\.)?doi\.org\/\S+|https?:\/\/[\w.-]*doi[\w.-]*\.(?!org\/)[\w.-]+\/(?:\S*?\/)?10\.\S+/.exec(t);
      if (d) {
        const doi = cleanDoi(d[0].replace(/^(?:doi|DOI)\s*:\s*/, '').replace(/^https?:\/\/[^/]+\/(?:\S*?\/)?(?=10\.)/, '').replace(/[.,;]+$/, ''));
        add('doi-form', 'warn', spot(r, d.index, d[0].replace(/[.,;]+$/, '').length), null, i, 'APA 7 writes a DOI as a link' + (doi ? ': https://doi.org/' + doi : ' starting https://doi.org/') + '.');
      }
      const rf = /\bRetrieved from\s+(?=https?:\/\/|www\.)/.exec(t);
      if (rf) add('retrieved-from', 'warn', spot(r, rf.index, rf[0].trimEnd().length), null, i, 'APA 7 drops “Retrieved from” before a link. Keep just the link.');
      // Publisher's city: "London, England: Taylor & Francis", "New York: Penguin".
      if (['book', 'chapter', 'report'].includes(r.record.type)) {
        const pc = /(?:^|[.)]\s)((?:[A-Z][\p{L}.'-]+\s?){1,3}(?:,\s*(?:[A-Z]{2}|[A-Z][\p{L}]+))?)\s*:\s*(?=[A-Z])/u.exec(t.slice(t.search(/\)\.\s/) + 1 || 0));
        const base = t.search(/\)\.\s/) + 1 || 0;
        if (pc && r.record.place && !/https?:|doi/i.test(pc[1])) {
          add('place', 'warn', spot(r, base + pc.index + pc[0].indexOf(pc[1]), pc[1].length + 1), null, i, 'APA 7 leaves out the publisher’s city. Delete “' + pc[1].trim() + ':”.');
        }
      }
      // "&" before the last author.
      const lead = t.slice(0, Math.max(0, t.search(/\(\s*(?:\d{4}|n\.\s?d|in press)/i)));
      if (lead && r.record.author.length >= 2 && !/&/.test(lead) && /,?\s+and\s+\p{Lu}/u.test(lead) && /,\s*\p{Lu}\./u.test(lead)) {
        const m = /,?\s+and\s+(?=\p{Lu})/u.exec(lead);
        add('amp-missing', 'warn', spot(r, m.index, m[0].length), null, i, 'APA puts “&” before the last author in the list, not “and”.');
      }
      // A hyphen in a page range.
      const pr = /\b(\d{1,5})-(\d{1,5})\b(?=\.?\s*(?:https?:|doi|$))/.exec(t.replace(/https?:\/\/\S+|doi:\s*\S+/gi, (m) => ' '.repeat(m.length)));
      if (pr && r.record.pages && +pr[2] >= +pr[1] - 1000) add('page-dash', 'warn', spot(r, pr.index, pr[0].length), null, i, 'Use an en dash in page ranges: ' + pr[1] + '–' + pr[2] + '.');
    });
  }
}
// Indexes of the longest run of keys in order; the rest are the ones out of place.
function longestRun(keys) {
  const idx = keys.map((k, i) => i).filter((i) => keys[i]);
  const tails = [], prev = new Array(keys.length).fill(-1), at = [];
  for (const i of idx) {
    let lo = 0, hi = tails.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (keys[tails[mid]] <= keys[i]) lo = mid + 1; else hi = mid; }
    prev[i] = lo ? tails[lo - 1] : -1;
    tails[lo] = i; at[lo] = i;
  }
  const keep = new Set();
  for (let i = tails.length ? tails[tails.length - 1] : -1; i >= 0; i = prev[i]) keep.add(i);
  return keep;
}

// ---------- The report as plain text ----------

export function reportText(result, text) {
  const r = result || {};
  const lines = ['Citation check', '', r.message || summary(r.counts || {}), ''];
  const inText = (r.findings || []).filter((f) => f.cite != null || f.code === 'not-listed' || f.code === 'number-missing');
  const inList = (r.findings || []).filter((f) => !inText.includes(f));
  const quote = (f) => String(text || '').slice(f.at.start, f.at.end).replace(/\s+/g, ' ').slice(0, 120);
  const starts = [0];
  for (let i = String(text || '').indexOf('\n'); i >= 0; i = text.indexOf('\n', i + 1)) starts.push(i + 1);
  const lineOf = (at) => { let lo = 0, hi = starts.length - 1; while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (starts[mid] <= at) lo = mid; else hi = mid - 1; } return lo + 1; };
  if (inText.length) { lines.push('In the text', ''); for (const f of inText) lines.push('- Line ' + lineOf(f.at.start) + ': “' + quote(f) + '”. ' + f.message); lines.push(''); }
  if (inList.length) { lines.push('In the reference list', ''); for (const f of inList) lines.push('- “' + quote(f).slice(0, 70) + (quote(f).length > 70 ? '…' : '') + '”. ' + f.message); lines.push(''); }
  return lines.join('\n');
}
