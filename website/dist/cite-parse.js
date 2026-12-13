// Reads a reference typed in any style (APA, MLA, Chicago, Harvard, IEEE,
// Vancouver and the publishers' house styles) back into a record, and splits
// a pasted reference list into its entries. Rules and patterns only: no model
// and nothing looked up. Pure functions, no DOM, never throws. Every pattern
// is linear (sticky, bounded or anchored), so a 50,000-character line of junk
// returns at once. What the reader had to guess is listed in `unsure`.
import { normalize, cleanDoi, monthNumber } from './cite-model.js';

const MAX_ONE = 2500;          // one reference longer than this is cut; the rest goes to `rest`
const MAX_LIST = 2_000_000;    // a pasted list longer than this is cut
const MAX_ENTRIES = 20000;

// ---------- Cleaning ----------

const LIG = { 'ﬀ': 'ff', 'ﬁ': 'fi', 'ﬂ': 'fl', 'ﬃ': 'ffi', 'ﬄ': 'ffl', 'ﬅ': 'st', 'ﬆ': 'st' };
const flat = (s) => s.normalize('NFC').replace(/[­​-‏⁠﻿]/g, '').replace(/[ﬀ-ﬆ]/g, (c) => LIG[c] || c);
export function cleanLine(text) {
  let s = typeof text === 'string' ? text : text == null ? '' : String(text);
  if (s.length > 50000) s = s.slice(0, 50000);
  return flat(s).replace(/[\u0000-\u001f\u007f  - \u2028\u2029  　]/g, ' ').replace(/``/g, '“').replace(/''/g, '”').replace(/ {2,}/g, ' ').trim();
}
// "[12]", "12.", "(12)", "12)", "•": the list marker in front of an entry.
const MARKER = /^(?:\[\s*(\d{1,4})\s*\]|\(\s*(\d{1,4})\s*\)|(\d{1,4})[.)](?=\s)|[•·▪◦‣∙*–-](?=\s))\s*/;

// ---------- Names ----------

const PARTICLE = '(?:(?:van|von|de|der|den|del|della|dei|degli|di|da|dal|du|des|la|le|dos|das|do|ter|ten|bin|binti|ibn|ben|al|el|zu|af|av|op|het|St\\.)\\s+)*';
const FW = "(?:[dDlL]['’]|[aAeE]l-)?\\p{Lu}[\\p{L}\\p{M}]*(?:['’‐-][\\p{L}\\p{M}]+)*";   // one word of a family name
const FAM = "(?:[dDlL]['’]|[aAeE]l-)?\\p{Lu}(?:[\\p{L}\\p{M}]+(?:['’‐-][\\p{L}\\p{M}]+)*|['’‐-]\\p{Lu}?[\\p{L}\\p{M}]+(?:[‐-][\\p{L}\\p{M}]+)*)";   // a family name in front of a full stop: never one letter
const INIT = '\\p{Lu}(?:h|u)?\\.(?:\\s?-?\\s?\\p{Lu}(?:h|u)?\\.){0,5}(?:\\p{Lu}(?![\\p{L}\\p{M}.])|\\s\\p{Lu}(?=,))?';                  // "J. A.", "J.A.J.", "K.-H.", "Th."
const BARE = '\\p{Lu}{1,4}(?:\\s\\p{Lu}{1,3}){0,3}(?![\\p{L}\\p{M}.\'’-])';                                   // "SD", "A" (no full stops)
const BARE_DOT = '\\p{Lu}{1,4}(?![\\p{L}\\p{M}\'’-])';
const CAPPART = '(?:(?:La|Le|Da|De|Del|Della|Di|Du|Van|Von|Ter|Ten|Mac|St\\.?|San|Santa|Ó|Ní|Nic|Bin|Ibn|Abu)\\s+(?=\\p{Lu}))?';
const SUFFIX = '(?:Jr|Sr|Jnr|Snr|II|III|IV)\\.?(?![\\p{L}])';
const re = (s) => new RegExp(s, 'uy');
const R = {
  famComma: re('(' + PARTICLE + ')((?:(?:La|Le|Da|De|Del|Della|Di|Du|Van|Von|Ter|Ten|Mac|Mc|St\\.?|San|Santa|Ó|O’|Ní|Nic|Bin|Ibn|Abu|El|Al)\\s+)?' + PARTICLE + FAM + '(?:\\s+' + FAM + '){0,2})\\s*,\\s*'),
  initials: re('(' + INIT + ')'),
  bare: re('(' + BARE_DOT.replace('{1,4}', '{1,4}(?:\\s\\p{Lu}{1,3}){0,3}') + ')'),
  givenFull: re('((?:\\p{Lu}\\.?\\s+)?' + FAM + '(?:\\s+' + FAM + '){0,2}(?:\\s+(?:' + INIT + '|\\p{Lu}(?![\\p{L}\\p{M}.]))){0,3})(?![\\p{L}])'),
  suffix: re(',?\\s*(' + SUFFIX + ')'),
  direct: re('((?:(?:' + FW + '(?:-\\p{Lu}\\.)?|' + INIT + ')\\s*){1,3}?)\\s*(' + PARTICLE + ')(' + CAPPART + FAM + ')(?:,?\\s+(' + SUFFIX + '))?(?=\\s*(?:[,.;:]|(?:and|&)\\s|et\\.?\\s*al|$))'),
  initFirst: re('(' + INIT + ')\\s*(' + PARTICLE + ')(' + CAPPART + FAM + ')(?:,?\\s+(' + SUFFIX + '))?(?=\\s*(?:[,.;:]|(?:and|&)\\s|et\\.?\\s*al|$))'),
  vanc: re('((?:(?:De|Del|Della|Di|Da|Du|Van|Von|Ter|Ten|Le|La)\\s+(?=\\p{Ll}))?' + PARTICLE + ')(' + FW + '(?:[\\s-]' + FW + ')?)\\s+(\\p{Lu}{1,2}-\\p{Lu}{1,2}(?![\\p{L}\\p{M}\'’-])|' + BARE_DOT + ')(?:\\s+(Jr|Sr|II|III|IV)\\b\\.?)?'),
  sep: /\s*(?:,\s*(?:\.\s?\.\s?\.|…)\s*,?\s*(?:&|and)?\s*|,?\s*(?:\.\s?\.\s?\.|…)\s*(?:&|and)?\s*|,\s*(?:&|and)\s+|;\s*(?:&|and)?\s*|\s+(?:&|and)\s+|,\s*)/y,
  etal: /,?\s*(?:et\.?\s*al(?:ii|ia)?\b\.?|and others\b\.?|&\s*al\.|u\.\s?a\.|y otros\b|e outros\b|et autres\b|и др\.)/uy,
  edParen: /\s*\(\s*(?:eds?|Eds?|editors?|Hrsg|dir|coord|éds?|coords?|orgs?|a cura di)\.?\s*\)/y,
  edComma: /\s*,\s*(?:eds?|Eds?|editors?)\b\.?/y,
};
const STOP = new Set(['These', 'Those', 'Our', 'Their', 'Your', 'My', 'Some', 'Every', 'All', 'The', 'A', 'An', 'In', 'On', 'Of', 'And', 'For', 'To', 'From', 'With', 'Is', 'Are', 'Why', 'How', 'What', 'When', 'Where', 'Who', 'This', 'That', 'Retrieved', 'Available', 'Accessed', 'Proceedings', 'Proc', 'Journal', 'Vol', 'Volume', 'No', 'Edited', 'Translated', 'Et', 'Al', 'Ed', 'Eds', 'Editor', 'Editors', 'Trans', 'Press', 'University', 'January', 'February', 'March', 'April', 'June', 'July', 'August', 'September', 'October', 'November', 'December', 'Report', 'Chapter', 'Part', 'Introduction', 'Review', 'Study', 'New', 'Using', 'Toward', 'Towards', 'Between', 'About', 'Beyond', 'Do', 'Does', 'Can', 'Should']);
const ORG = /\b(?:Organi[sz]ation|Association|Institute|Institution|Department|Dept|Agency|Council|Society|University|Bureau|Office|Commission|Foundation|Ministry|Committee|Group|Cent(?:er|re)|Services?|Board|Federation|Union|Bank|Fund|Network|Consortium|Corporation|Company|Inc|Ltd|LLC|Authority|Administration|Academy|Alliance|Coalition|Trust|Party|Parliament|Congress|Senate|Government|Nations|Statistics|Survey|Project|Team|Collaboration|Collaborative|Initiative|Program(?:me)?|Hospital|Clinic|School|College|Library|Museum|Press|Times|News|Wikipedia|Panel|Partnership|Forum|Laboratory|Lab|Research|Unit|Working)\b/;

const take = (rx, s, i) => { rx.lastIndex = i; const m = rx.exec(s); return m && m.index === i ? m : null; };
const okFamily = (f) => f && !STOP.has(f) && !/^(?:et|al)$/i.test(f);
const ARTICLE = /^(?:The|A|An|In|On|Of|And|For|To|From|With|Is|Are|Why|How|What|When|Where|Who|This|That|Retrieved|Available|Accessed|Proceedings|Proc|Journal|Vol|Volume|No|Edited|Translated|Et|Al)$/;
const person = (family, given, particle, suffix) => {
  const p = { family: family.trim(), given: (given || '').trim() };
  if (particle && particle.trim()) p.particle = particle.trim();
  if (suffix) p.suffix = suffix.replace(/\.$/, '') + (/^(Jr|Sr|Jnr|Snr)$/i.test(suffix.replace(/\.$/, '')) ? '.' : '');
  return p;
};
// What may follow a name: the end of the list or another name.
const AFTER_NAME = /\s*(?:[,.;:]|(?:and|&)\s|et\.?\s*al|$)/y;

// One name at i in the given shape: { person, end } or null.
function readOne(s, i, mode, loose = false) {
  if (mode === 'inv-init' || mode === 'inv-full') {
    const f = take(R.famComma, s, i);
    if (!f || mode === 'inv-full' && ARTICLE.test(f[2].split(/\s+/)[0]) || /^(?:et|al)$/i.test(f[2])) return null;
    const j = f.index + f[0].length;
    let g, given;
    if (mode === 'inv-init') {
      g = take(R.initials, s, j) || take(R.bare, s, j);
      if (!g) return null;
      given = g[1];
      // "Smith, J. (2020)" or "Smith, AB, Jones, C": never a word after bare capitals.
      if (!/\.$/.test(given) && /^[\p{Ll}]/u.test(s.slice(j + given.length, j + given.length + 1))) return null;
    } else {
      const all = [take(R.initials, s, j), take(R.bare, s, j), take(R.givenFull, s, j)].filter(Boolean);
      g = all.sort((a, b) => b[0].length - a[0].length)[0];
      if (!g || g[1].split(/\s+/)[0].length > 1 && STOP.has(g[1].split(/\s+/)[0])) return null;
      given = g[1];
    }
    let end = j + g[0].length;
    // ABNT and others: "SILVA, João da": a particle after the given names belongs to the family name.
    const tp = mode === 'inv-full' && take(/\s+(da|de|do|dos|das|di|du|van|von|der|den|la|le|del|della)(?=\s*[.,;:(]|$)/y, s, end);
    let lateParticle = '';
    if (tp) { lateParticle = tp[1]; end = tp.index + tp[0].length; }
    if (!/\.$/.test(given) && s[end] === '.' && /^\.\s*,/.test(s.slice(end, end + 3))) end++;   // "Dailey, M N., and"
    const sx = take(R.suffix, s, end);
    let suffix = '';
    if (sx) { suffix = sx[1]; end = sx.index + sx[0].length; }
    return { person: person(f[2], given, f[1] || lateParticle, suffix), end };
  }
  if (mode === 'direct' || mode === 'init-first') {
    const m = take(mode === 'direct' ? R.direct : R.initFirst, s, i);
    if (!m) return null;
    const family = m[3], given = m[1].trim();
    if ((mode === 'direct' ? !okFamily(family) : /^(?:et|al)$/i.test(family)) || given.split(/\s+/).some((w) => w.length > 1 && !/\.$/.test(w) && STOP.has(w))) return null;
    if (mode === 'direct' && (!given || !loose && /^\p{Lu}{2,4}$/u.test(family))) return null;
    const end = m.index + m[0].length;
    if (!take(AFTER_NAME, s, end)) return null;
    return { person: person(family, given, m[2], m[4]), end };
  }
  if (mode === 'vanc') {
    const m = take(R.vanc, s, i);
    if (!m || /^(?:et|al|The|In|On|Of|And|For|To|A|An)$/.test(m[2].split(/[\s-]/)[0])) return null;
    const end = m.index + m[0].length;
    const next = s.slice(end, end + 6);
    if (!/^(?:[,.;:(]|\s*\(|\s*$|\s(?:and|&)\s)/.test(next) && !/^\s*(?:et al|\(|$)/.test(s.slice(end, end + 8))) return null;
    return { person: person(m[2], m[3].includes('-') ? m[3] : m[3].split('').join(' '), m[1], m[4]), end };
  }
  return null;
}

const GROUP_AT = /(?:[Tt]he\s+)?(\p{Lu}[\p{L}\p{M}\d&'’.-]*(?:\s+(?:of|for|and|on|the|&|\p{Lu}[\p{L}\p{M}\d&'’.-]*)){0,8})/uy;
function readGroup(s, i) {
  const m = take(GROUP_AT, s, i);
  if (!m || !ORG.test(m[1])) return null;
  // "Alf-One Study Group. Sexual dysfunction…": the group's name ends at its full stop.
  let text = m[0];
  const stop = /\p{Ll}{2}\.\s/u.exec(text);
  if (stop && ORG.test(text.slice(0, stop.index + 2))) text = text.slice(0, stop.index + 2);
  const end = m.index + text.replace(/[.,]$/, '').length;
  if (!take(AFTER_NAME, s, end)) return null;
  return { person: { literal: text.replace(/[.,]$/, '') }, end };
}
// The list of names at the start of s, read in one shape.
function readNames(s, mode) {
  const names = [];
  let i = 0, last = 0, andBefore = false, semi = false;
  for (let n = 0; n < 600; n++) {
    // DIN 1505 and others: "MÜLLER, Hans ; SCHMIDT, Anna": after a semicolon every name is inverted too.
    let got = n > 0 && mode === 'inv-full' && semi ? readOne(s, i, 'inv-full') : null;
    if (!got) got = readOne(s, i, n > 0 && mode === 'inv-full' ? 'direct' : mode, n > 0);
    if (!got && n > 0 && andBefore && mode === 'inv-init') got = readOne(s, i, 'init-first') || readOne(s, i, 'direct');
    if (!got && n > 0 && mode === 'inv-full') got = readOne(s, i, 'init-first');
    // "Gigerenzer, G., Todd, P. M., & the ABC Research Group": a group as the last author.
    if (!got && n > 0 && (andBefore || semi)) got = readGroup(s, i);
    if (!got) break;
    // "B. Klaus and P. Horn, Robot Vision": after names with initials, two plain words are the title.
    if (mode === 'direct' && n > 0 && /^(?:\p{Lu}\.\s?)+$/u.test(names[0].given) && !/\p{Lu}\./u.test(got.person.given)) break;
    names.push(got.person);
    i = last = got.end;
    const sep = take(R.sep, s, i);
    if (!sep) break;
    andBefore = /&|and/.test(sep[0]);
    semi = /;/.test(sep[0]);
    i = sep.index + sep[0].length;
  }
  if (!names.length) return null;
  let end = last, etal = false, editors = false;
  const e = take(R.etal, s, end);
  if (e) { etal = true; end = e.index + e[0].length; }
  const ed = take(R.edParen, s, end) || take(R.edComma, s, end);
  if (ed) { editors = true; end = ed.index + ed[0].length; }
  if (!etal) { const e2 = take(R.etal, s, end); if (e2) { etal = true; end = e2.index + e2[0].length; } }
  return { names, end, etal, editors, mode };
}

// How well the text after a name list fits what comes after authors.
function fitAfter(s, end) {
  const t = s.slice(end, end + 50);
  if (/^\s*[.,]?\s*\(\s*(?:\d{4}|n\.\s?d|in press|forthcoming|no date|s\.\s?d|undated)/i.test(t)) return 6;
  if (/^\s*[.,]\s*(?:\d{4}[a-z]?|n\.\s?d\.)\s*[.,]/.test(t)) return 6;
  if (/^\s+\d{4}[a-z]?\s*,/.test(t)) return 4;
  if (s[end - 1] === '.' && /^\s+(?:\d{4}[a-z]?|n\.\s?d\.)\s*\./.test(t)) return 6;
  if (/^\s*[.,:]?\s*["“‘'«„]/.test(t)) return 4;
  if (/^\s*:\s+\p{Lu}/u.test(t)) return 4;   // DIN 1505: "Müller, Hans ; Schmidt, Anna: Title
  if (/^\s*[.,]\s+\S/.test(t) || s[end - 1] === '.' && /^\s+\p{Lu}/u.test(t)) return 1;
  if (/^\s*$/.test(t)) return 0;
  return -3;
}

// Who wrote it. Tries each shape of name list and keeps the one that reads most names and ends where a date or a title begins.
function readAuthors(s, { numbered = false } = {}) {
  let best = null;
  for (const mode of ['inv-init', 'inv-full', 'vanc', 'init-first', 'direct']) {
    const got = readNames(s, mode);
    if (!got) continue;
    let score = Math.min(got.names.length, 12) * 2 + fitAfter(s, got.end) + (got.etal ? 2 : 0) + (got.editors ? 1 : 0);
    if (mode === 'vanc' && got.names.length === 1 && got.names[0].given.length === 1 && /^\.\s+\p{Lu}[\p{L}\p{M}'’-]*[.,]/u.test(s.slice(got.end, got.end + 40))) score -= 2;
    if (mode === 'direct' && got.names.length === 1) score -= 1;
    // A colon after the names (DIN 1505) only counts when each given name is initials alone or plain words, never both:
    // in "Kagan, J. Galen’s Prophesy: Temperament" the words after the initial are the title.
    if (/^\s*:\s+\p{Lu}/u.test(s.slice(got.end, got.end + 4)) && got.names.some((p) => /\./.test(p.given || '') && /(?:^|\s)\p{Lu}[\p{Ll}\p{M}'’]{2,}/u.test(p.given || ''))) score -= 7;
    if (mode === 'inv-full' && got.names.length === 1 && got.names[0].given.split(/\s+/).length > 2) score -= 1;
    // "4. Jill Lepore, These Truths: A History…": a numbered note names people in their usual order, so the colon is the title's.
    if (numbered && mode === 'inv-full' && got.names.length === 1 && /^\s*:\s/.test(s.slice(got.end, got.end + 3))) score -= 6;
    got.score = score;
    // "Gonzalez Castro, Luis Nicolas, Alkis M. Hadjiosif": when the first name reads either way, it is inverted (MLA, Chicago).
    // But "Ashish Vaswani, Noam Shazeer, and Niki Parmar" (ACM) reads as three names in the same order: when the inverted
    // reading needs a two-word family and a two-word given name, and the plain reading finds three or more people, keep the plain one.
    // A numbered note (Chicago footnotes) always gives the names in their usual order.
    const word2 = /^\p{Lu}[\p{Ll}\p{M}]+(?:-\p{Lu}?[\p{Ll}\p{M}]+)?\s\p{Lu}[\p{Ll}\p{M}]+(?:-\p{Lu}?[\p{Ll}\p{M}]+)?$/u;
    const twoByTwo = (p) => p && !p.particle && word2.test(p.family) && word2.test(p.given);
    if (best && mode === 'direct' && best.mode === 'inv-full' && got.end === best.end && fitAfter(s, got.end) >= 4 && !(got.names.length >= 3 && twoByTwo(best.names[0]) && (numbered || got.names.every((p) => !/\p{Lu}\./u.test(p.given))))) continue;
    if (!best || score > best.score) best = got;
  }
  // "Kahneman D. Thinking, fast and slow": a one-name plain reading whose given names are a Vancouver name ("Kahneman D.") took the title's first word.
  // Only when the rest says Vancouver: the title would go on in lower case, or a "; 2009" date follows.
  if (best && best.mode === 'direct' && best.names.length === 1 && /^\p{Lu}[\p{Ll}\p{M}'’-]+\s\p{Lu}{1,3}\.?$/u.test(best.names[0].given) && (/^,?\s+\p{Ll}/u.test(s.slice(best.end, best.end + 6)) || new RegExp('[;.]\\s*' + YEAR + '(?:\\s+\\p{L}{3}(?:\\s+\\d{1,2})?)?\\s*[;:.]?\\s*(?:\\d|$)', 'u').test(s.slice(best.end)))) {
    const v = readNames(s, 'vanc');
    if (v && v.names.length === 1) { v.score = 3; best = v; }
  }
  // Chinese, Japanese and Korean names have no capitals: "王晓明, 李华, 等." (GB/T 7714).
  const cjk = /^([\p{Script=Han}\p{Script=Hangul}]{2,4}(?:\s*[,，、]\s*[\p{Script=Han}\p{Script=Hangul}]{2,4}){0,30})(\s*[,，]?\s*(?:等|et al\.?))?(?=\s*[.．。]\s*\S)/u.exec(s);
  if (cjk) return { names: cjk[1].split(/\s*[,，、]\s*/).map((n) => ({ literal: n })), end: cjk[0].length, etal: !!cjk[2], editors: false, mode: 'cjk', score: 6 };
  // An organisation: "World Health Organization. (2018)", "American Psychological Association."
  const org = /^((?:[\p{Lu}\d][\p{L}\p{M}\d&'’.-]*|of|for|and|the|on|in|de|des|du|für|und|&)(?:\s+(?:[\p{Lu}\d][\p{L}\p{M}\d&'’.-]*|of|for|and|the|on|in|de|des|du|für|und|&|\([A-Z]{2,8}\))){0,11}?)(?=\.\s|\s*\(\s*(?:\d{4}|n\.\s?d)|,\s*\d{4}[a-z]?[.,]|\s\d{4}[a-z]?,|\.$)/u.exec(s.slice(0, 200));
  // A word ending a sentence inside it ("Aristotle. Poetics. Penguin, 1996") ends the name there.
  if (org) { const cut = /\p{Ll}{2}\.\s/u.exec(org[1]); if (cut) org[1] = org[1].slice(0, cut.index + 2); }
  // One word alone ("Aristotle.", "Homer.") is a name when a date follows, or a title and something after it.
  const single = org && /^\p{Lu}[\p{Ll}\p{M}]{2,}$/u.test(org[1]) && !best && !STOP.has(org[1]) && (fitAfter(s, org[1].length) >= 6 || sentenceEnd(s, org[1].length + 2) > 0 && /\S/.test(s.slice(sentenceEnd(s, org[1].length + 2) + 1)));
  if (single) return { names: [{ literal: org[1] }], end: org[1].length, etal: false, editors: false, mode: 'org', score: 3, group: true };
  if (org && !/^\p{Lu}[\p{Ll}]*$/u.test(org[1]) || (org && /^[A-Z]{2,8}$/.test(org[1]))) {
    const text = org[1].replace(/[.,]$/, '');
    const words = text.split(/\s+/);
    const strong = ORG.test(text) || /^[A-Z]{2,8}$/.test(text);
    const yearNext = fitAfter(s, org[1].length) >= 6;
    const weak = !best || best.names.length === 1 && (best.mode === 'direct' || best.mode === 'vanc' && words.length > 2) && (strong || yearNext && words.length >= 3) || best.score < 3 && strong;
    if (weak && words.length >= 1 && !(best && best.end > org[1].length + 2 && best.names.length > 1)) {
      let end = org[1].length;
      const ed = take(R.edParen, s, end) || take(R.edComma, s, end);
      return { names: [{ literal: text }], end: ed ? ed.index + ed[0].length : end, etal: false, editors: !!ed, mode: 'org', score: 3, group: true };
    }
  }
  if (best && best.score < 1 && !(best.names.length >= 2)) return null;
  return best;
}

// ---------- Dates ----------

const YEAR = '(?:1[5-9]\\d\\d|20\\d\\d)';
// "6 July 2015", "July 6, 2015", "Jul. 6, 2015", "2015 Jul 6", "2018, May 24", "Spring 2016".
function readDate(text) {
  const words = String(text || '').replace(/[.,;()[\]]/g, ' ').trim().split(/\s+/).slice(0, 8);
  let year = 0, month = 0, day = 0, season = '';
  for (const w of words) {
    if (!year && /^\d{4}$/.test(w) && +w >= 1500 && +w < 2100) year = +w;
    else if (!month && /^\p{L}{3,}$/u.test(w) && monthNumber(w)) month = monthNumber(w);
    else if (!day && /^\d{1,2}$/.test(w) && +w >= 1 && +w <= 31) day = +w;
    else if (!season && /^(spring|summer|autumn|fall|winter)$/i.test(w)) season = w[0].toUpperCase() + w.slice(1).toLowerCase();
  }
  if (!year) return null;
  const d = { year };
  if (month) { d.month = month; if (day) d.day = day; } else if (season) d.season = season;
  return d;
}
const DATE_PAREN = /\s*[.,]?\s*\(\s*([^()]{1,40}?)\s*\)\s*[.,:]?\s*/y;
const DATE_BARE = /\s*[.,]\s*(\d{4})([a-z])?(?:\s*,\s*(\p{L}{3,}\.?(?:\s+\d{1,2})?))?\s*[.,]\s*/uy;
const DATE_AU = /\s+(\d{4})([a-z])?\s*,\s*/y;
const ND = /^(?:n\.\s?d\.?|no date|undated|s\.\s?d\.?)(?:\s*-?\s*[a-z])?$/i;
const PRESS = /^(?:in press|forthcoming|in print|accepted|submitted)(?:\s*-?\s*[a-z])?$/i;
// A date right after the authors: { date, end, nd, press, letter } or null.
function readDateAt(s, i) {
  let m = take(DATE_PAREN, s, i);
  if (m) {
    const inner = m[1].trim();
    const end = m.index + m[0].length;
    if (ND.test(inner)) return { date: null, end, nd: true, letter: (/([a-z])$/.exec(inner.replace(/^n\.\s?d\.?/i, '')) || [])[1] || '' };
    if (PRESS.test(inner)) return { date: { literal: 'in press' }, end, press: true };
    const y = new RegExp('^(' + YEAR + ')([a-z])?(?![\\d])', 'u').exec(inner);
    if (y || new RegExp('\\b' + YEAR + '\\b').test(inner) && /^[\p{L}\s.,\d]+$/u.test(inner) && inner.length < 30) {
      const d = readDate(y ? y[1] + inner.slice(y[0].length) : inner);
      if (d) return { date: d, end, letter: y?.[2] || '' };
    }
    return null;
  }
  m = take(DATE_BARE, s, i);
  if (m && +m[1] >= 1500 && +m[1] < 2100) { const d = readDate(m[1] + ' ' + (m[3] || '')); return { date: d, end: m.index + m[0].length, letter: m[2] || '' }; }
  if (s[i - 1] === '.') {
    m = take(/\s+(\d{4})([a-z])?\s*\.\s*/y, s, i);
    if (m && +m[1] >= 1500 && +m[1] < 2100) return { date: { year: +m[1] }, end: m.index + m[0].length, letter: m[2] || '' };
  }
  m = take(DATE_AU, s, i);
  if (m && +m[1] >= 1500 && +m[1] < 2100) return { date: { year: +m[1] }, end: m.index + m[0].length, letter: m[2] || '', comma: true };
  return null;
}

// ---------- Sentences and titles ----------

const ABBR = new Set(['u.s', 'v', 'vs', 'dr', 'mr', 'mrs', 'ms', 'st', 'no', 'nos', 'vol', 'vols', 'ed', 'eds', 'e.g', 'i.e', 'etc', 'al', 'approx', 'ca', 'cf', 'jr', 'sr', 'inc', 'ltd', 'co', 'corp', 'fig', 'figs', 'pp', 'p', 'ch', 'sec', 'dept', 'univ', 'prof', 'mt', 'ft', 'op', 'cit', 'ibid', 'viz', 'trans', 'rev', 'repr', 'pt', 'suppl', 'jan', 'feb', 'mar', 'apr', 'jun', 'jul', 'aug', 'sep', 'sept', 'oct', 'nov', 'dec',
  'am', 'chem', 'soc', 'phys', 'lett', 'natl', 'acad', 'sci', 'proc', 'biol', 'comput', 'appl', 'math', 'stat', 'psychol', 'neurosci', 'clin', 'commun', 'technol', 'mech', 'mater', 'environ', 'ecol', 'econ', 'educ', 'hist', 'philos', 'theor', 'assoc', 'inst', 'conf', 'symp', 'rep', 'biochem', 'biophys', 'pharmacol', 'physiol', 'immunol', 'microbiol', 'genet', 'pathol', 'surg', 'oncol', 'cardiol', 'pediatr', 'neurol', 'radiol', 'nucl', 'electron', 'syst', 'netw', 'softw', 'recognit', 'intell', 'mach', 'robot', 'autom', 'manag', 'polit', 'sociol', 'anthropol', 'geogr', 'geol', 'geophys', 'astron', 'astrophys', 'agric', 'nutr', 'jpn', 'eur', 'brit', 'br', 'aust', 'zh', 'sov', 'ber', 'helv', 'curr', 'opin', 'annu', 'quart', 'semin', 'trans', 'transl', 'engl', 'biomed', 'biotechnol', 'gastroenterol', 'hepatol', 'endocrinol', 'metab', 'dermatol', 'ophthalmol', 'otolaryngol', 'urol', 'nephrol', 'hematol', 'rheumatol', 'pulm', 'respir', 'emerg', 'epidemiol', 'infect', 'virol', 'vet', 'zool', 'entomol', 'evol', 'paleontol', 'mineral', 'petrol', 'environ', 'catal', 'polym', 'macromol', 'cryst', 'spectrosc', 'photochem', 'electrochem', 'thermodyn', 'aerosp', 'aeronaut', 'astronaut', 'mar', 'atmos', 'meteorol', 'climatol', 'hydrol', 'linguist', 'relig', 'theol', 'archaeol', 'crit', 'jurisprud', 'crim', 'adm', 'admin', 'mgmt', 'ergon', 'psychophys', 'neuropsychol', 'psychiatr', 'psychother', 'couns', 'gerontol', 'rehabil', 'phys', 'occup', 'publ', 'pub', 'univ']);
// The full stop, ? or ! that ends the sentence starting at i, or -1.
function sentenceEnd(s, i, lim = s.length, { comma = false, look = true } = {}) {
  let depth = 0, quote = 0;
  // Typed all in lower case, a full stop before a lower-case word still ends the sentence.
  const allLower = !/\p{Lu}/u.test(s.slice(i, lim));
  for (let k = i; k < lim; k++) {
    const c = s[k];
    if (c === '(' || c === '[') depth++;
    else if ((c === ')' || c === ']') && depth > 0) depth--;
    else if (c === '“') quote++;
    else if (c === '”' && quote > 0) quote--;
    if (depth) continue;
    if (comma && c === ',' && s[k + 1] === ' ' && !quote) return k;
    if (quote && (c === '?' || c === '!')) continue;
    if (c !== '.' && c !== '?' && c !== '!') continue;
    let n = k + 1;
    while (n < lim && /["”’'»)\]]/.test(s[n])) n++;
    if (n < lim && s[n] !== ' ') continue;
    const next = s.slice(n + 1, n + 3);
    if (n >= lim) return k;
    if (c === '.') {
      const before = /(?:^|[\s(“"‘'[/])([\p{L}\p{M}.'’]*)$/u.exec(s.slice(Math.max(i, k - 30), k));
      const w = before ? before[1] : '';
      if (/^\p{Lu}$/u.test(w)) continue;                        // an initial
      if (/^\p{Lu}{2,}$/u.test(w)) return k;                    // an acronym never takes a full stop: LTD.
      if (ABBR.has(w.toLowerCase()) && !/^\d/.test(next)) continue;
      if (/^(?:\p{L}\.)+\p{L}$/u.test(w)) continue;             // U.S., Ph.D.
      if (/^\p{Ll}/u.test(next) && !allLower && !/^(?:arxiv|biorxiv|medrxiv|in\s|in:|nature|science|elife|iscience|eneuro|mbio|npj|pnas|bmj|plos)/i.test(s.slice(n + 1, n + 10))) continue;
      return k;
    }
    // A ? or ! ends the title when the rest is one more sentence (the journal or the publisher); otherwise it is inside the title.
    if (/^\p{Ll}/u.test(next) && !allLower) continue;
    if (!look || /^(?:In\s|In:)/.test(s.slice(n + 1, n + 4))) return k;
    const rest = sentenceEnd(s, n + 1, lim, { look: false });
    // "Title? J Med Libr Assoc. 2003;91(1):42-46.": what follows the second sentence is only numbers and a date.
    if (rest >= 0 && rest < lim - 1 && s.slice(rest + 1, lim).trim().length > 1 && /\p{L}{2,}/u.test(s.slice(rest + 1, lim).replace(MONTH_ANY, ' ').replace(/\b(?:pp?|vol|no|suppl|doi)\b\.?/gi, ' '))) continue;
    return k;
  }
  return -1;
}
const MONTH_ANY = /\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?/gi;
const OPEN_Q = { '"': '"”', '“': '”"', '‘': '’\'', "'": "'’", '«': '»', '„': '“”', '‹': '›' };
// A title in quotation marks at i: { title, end } or null.
function quotedAt(s, i) {
  const open = s[i], close = OPEN_Q[open];
  if (!close) return null;
  const single = open === '‘' || open === "'";
  let first = -1, best = -1, depth = 0;
  for (let k = i + 1; k < Math.min(s.length, i + 800); k++) {
    const c = s[k];
    if (open === '“' && c === '“') { depth++; continue; }
    if (!close.includes(c)) continue;
    if (open === '“' && c === '”' && depth > 0) { depth--; continue; }
    const after = s[k + 1];
    if (single && after && /[\p{L}\p{N}]/u.test(after)) continue;   // an apostrophe: "Women’s"
    if (single && /\s/.test(s[k - 1] || '')) continue;
    if (first < 0) first = k;
    if (after === undefined || /[,.;:!?)\]]/.test(after) || (/\s/.test(after) && /^\s(?:in|In)\b/.test(s.slice(k + 1, k + 5)))) { best = k; break; }
    if (!single) { best = k; break; }
  }
  let k = best >= 0 ? best : first;
  if (k < 0) return null;
  // Google Scholar breaks quotes inside a quoted title: "The" what" and" why" of goal pursuits." The title ends at the
  // mark after a full stop (or ? or !) that a space or the end follows, when the first one had none.
  if (open === '"' && !/[.,?!]/.test(s[k - 1]) && /\s/.test(s[k + 1] || '')) {
    const late = /[.?!,]"(?=\s|$)/.exec(s.slice(k + 1, Math.min(s.length, i + 600)));
    if (late && (s.slice(k + 1, k + 1 + late.index).match(/"/g) || []).length >= 2) k = k + 1 + late.index + 1;
  }
  let end = k + 1;
  while (end < s.length && /[,.:;]/.test(s[end])) end++;
  return { title: s.slice(i + 1, k).replace(/[,.:;]\s*$/, '').trim(), end };
}

// ---------- The numbers at the end of a journal entry ----------

const MONTH_WORD = /^(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec|january|february|march|april|june|july|august|september|october|november|december|spring|summer|autumn|fall|winter)$/i;
// German, French, Spanish and Italian labels too: Jg., Bd., Nr., H., S., t., n., núm., pág.
const LABEL = /^(?:vol|vols|volume|no|nos|number|issue|iss|pp|p|pages?|art|article|suppl|supplement|pt|part|jg|bd|nr|h|heft|s|t|n|v|núm|num|pág|págs)$/i;
const TOKEN = /(\s+)|(\((?:[^()]{0,40})\))|((?:[A-Z]{1,3}-)?[A-Za-z]{0,3}\d+(?:\.\d+)?[A-Za-z]?(?:\s*[-–—−‐‑]+\s*(?:[A-Z]{1,3}-)?[A-Za-z]{0,3}\d+(?:\.\d+)?[A-Za-z]?)?)|([,;:.])|([^\s(),;:.\d]+)/gu;
const isYear = (t) => /^\d{4}[a-z]?$/.test(t) && +t.slice(0, 4) >= 1500 && +t.slice(0, 4) < 2100;
const numParen = (inner) => /^\s*(?:pp?\.?\s*)?[\w\s,.–—−-]{0,30}$/u.test(inner) && (/\d/.test(inner) || MONTH_WORD.test(inner.trim().replace(/\.$/, ''))) && inner.split(/[\s,.–—−-]+/).every((w) => !w || /\d/.test(w) || MONTH_WORD.test(w) || LABEL.test(w) || /^(?:sup|suppl|s)\d*$/i.test(w));
function tokens(s) {
  const out = [];
  TOKEN.lastIndex = 0;
  let m;
  while ((m = TOKEN.exec(s))) {
    if (m[0] === '') { TOKEN.lastIndex++; continue; }
    const kind = m[1] ? 'sp' : m[2] ? 'paren' : m[3] ? 'num' : m[4] ? 'p' : 'w';
    if (kind !== 'sp') out.push({ kind, text: m[0], at: m.index, end: m.index + m[0].length });
    if (out.length > 4000) break;
  }
  return out;
}
const numericToken = (t) => t.kind === 'num' || t.kind === 'p' || (t.kind === 'paren' && numParen(t.text.slice(1, -1))) || (t.kind === 'w' && (MONTH_WORD.test(t.text) || LABEL.test(t.text.replace(/\.$/, ''))));
// The run of numbers that ends s: { start, volume, issue, pages, year, month, day } or null.
function findRegion(s) {
  const toks = tokens(s);
  let k = toks.length - 1;
  while (k >= 0 && toks[k].kind === 'p') k--;
  let first = -1;
  // A capital standing alone is a name's last letter ("U of California P"), not "p." for page.
  for (; k >= 0; k--) { if (!numericToken(toks[k]) || /^[A-Z]$/.test(toks[k].text) && toks[k + 1]?.text !== '.') break; first = k; }
  if (first < 0) return null;
  // Labels and punctuation at the front belong to what comes next; a word like "vol" stays with its number.
  while (first < toks.length && toks[first].kind === 'p') first++;
  const run = toks.slice(first).filter((t, i, a) => !(t.kind === 'p' && i === a.length - 1));
  if (!run.some((t) => t.kind === 'num' || t.kind === 'paren')) return null;
  const out = interpret(run);
  if (!out) return null;
  out.start = toks[first].at;
  return out;
}
const DASH = /\s*[-–—−‐‑]+\s*/;
// The month word next to a year, skipping a full stop and a day: "Mar. 2011", "Mar. 4, 2011", "2011 Mar 4". -1 if none.
function monthNear(run, i) {
  const isMonth = (t) => t && t.kind === 'w' && MONTH_WORD.test(t.text.replace(/\.$/, ''));
  for (const j of [i - 1, i - 2, i - 3, i - 4, i + 1, i + 2]) {
    if (j < 0 || j >= run.length) continue;
    if (isMonth(run[j])) {
      const lo = Math.min(i, j), hi = Math.max(i, j);
      // Only full stops, commas and one day number may stand between.
      const between = run.slice(lo + 1, hi);
      if (between.every((t) => t.kind === 'p' && /^[.,]$/.test(t.text) || t.kind === 'num' && /^\d{1,2}$/.test(t.text)) && between.filter((t) => t.kind === 'num').length <= 1) return j;
    }
  }
  return -1;
}
function interpret(run) {
  const out = {};
  const used = new Set();
  const label = (t) => t.kind === 'w' ? t.text.toLowerCase().replace(/\.$/, '') : '';
  // Labelled numbers first: vol. 4, no. 2, pp. 1–9, Article e123.
  for (let i = 0; i < run.length; i++) {
    const l = label(run[i]);
    if (!l || MONTH_WORD.test(l)) continue;
    let j = i + 1;
    while (j < run.length && run[j].kind === 'p' && run[j].text === '.') j++;
    if (/^(?:art|article)$/.test(l) && run[j] && label(run[j]) === 'no') { j++; while (j < run.length && run[j].kind === 'p') j++; }
    const t = run[j];
    if (!t || t.kind !== 'num') continue;
    used.add(i); used.add(j);
    if (/^(?:vol|jg|bd|t|v)$|^vol/.test(l)) out.volume = t.text;
    else if (/^(?:no|nos|number|issue|iss|nr|h|heft|n|núm|num)$/.test(l)) out.issue = t.text;
    else if (/^(?:pp|p|pages?|s|pág|págs)$/.test(l)) out.pages = t.text;
    else if (/^(?:art|article|e)$/.test(l)) out.pages = t.text;
    else if (/^(?:suppl|supplement|pt|part)$/.test(l)) out.issue = (out.issue ? out.issue + ' ' : '') + run[i].text + ' ' + t.text;
  }
  // The year: in brackets, next to a month, or a bare four-digit number in a year's place.
  const yearAt = [];
  run.forEach((t, i) => {
    if (used.has(i)) return;
    if (t.kind === 'paren') { const inner = t.text.slice(1, -1); const y = new RegExp('\\b(' + YEAR + ')([a-z])?\\b').exec(inner); if (y && !/^\s*pp?\./.test(inner)) yearAt.push({ i, y: +y[1], rank: 3, inner }); }
    else if (t.kind === 'num' && isYear(t.text)) {
      const next = run[i + 1];
      const nearMonth = monthNear(run, i) >= 0;
      const pos = i === 0 && next && next.kind === 'p' && /[;,.]/.test(next.text) ? 2 : i === run.length - 1 || (next && next.kind === 'p' && next.text === ',' && run[i + 2] && label(run[i + 2]).startsWith('p')) ? 1.5 : 1;
      yearAt.push({ i, y: +t.text.slice(0, 4), rank: nearMonth ? 2.5 : pos });
    }
  });
  if (yearAt.length) {
    yearAt.sort((a, b) => b.rank - a.rank || a.i - b.i);
    const y = yearAt[0];
    used.add(y.i);
    if (y.inner) out.date = readDate(y.inner) || { year: y.y };
    else {
      // "4 Mar. 2011", "Mar. 4, 2011", "2011 Mar 4", "May 2011".
      out.date = { year: y.y };
      const mj = monthNear(run, y.i);
      if (mj >= 0) {
        used.add(mj);
        const month = monthNumber(run[mj].text.replace(/\.$/, ''));
        if (month) out.date.month = month;
        const dayAt = [mj - 1, run[mj + 1]?.text === '.' ? mj + 2 : mj + 1].find((j) => j !== y.i && run[j]?.kind === 'num' && /^\d{1,2}$/.test(run[j].text) && +run[j].text >= 1 && +run[j].text <= 31 && !used.has(j) && (j < mj ? j === 0 || run[j - 1].kind === 'p' : !run[j + 1]?.text?.startsWith('(')));
        if (month && dayAt !== undefined) { out.date.day = +run[dayAt].text; used.add(dayAt); }
      }
    }
  }
  // Pages: a range, the number after a colon, or an article number.
  if (!out.pages) {
    for (let i = 0; i < run.length; i++) {
      const t = run[i];
      if (used.has(i) || t.kind !== 'num') continue;
      // "s2-42(1):230–265": a range followed by an issue in brackets and a colon is the volume.
      if (run[i + 1]?.kind === 'paren' && run[i + 2]?.text === ':') continue;
      if (DASH.test(t.text) && !/^[A-Z]{1,3}-\d+$/.test(t.text)) { out.pages = t.text; used.add(i); break; }
    }
  }
  if (!out.pages) {
    for (let i = 1; i < run.length; i++) if (!used.has(i) && run[i].kind === 'num' && run[i - 1].text === ':' && !isYear(run[i].text)) { out.pages = run[i].text; used.add(i); break; }
  }
  if (!out.pages) {
    for (let i = 0; i < run.length; i++) if (!used.has(i) && run[i].kind === 'num' && /^e\d{3,}$/i.test(run[i].text)) { out.pages = run[i].text; used.add(i); break; }
  }
  // The rest in order: volume, then its issue in brackets, then the first page.
  for (let i = 0; i < run.length; i++) {
    const t = run[i];
    if (used.has(i)) continue;
    if (t.kind === 'num' && !out.volume) {
      const dec = /^(\d+)\.(\d+)$/.exec(t.text);
      if (dec && (run[i + 1]?.kind === 'paren' || out.pages)) { out.volume = dec[1]; out.issue = dec[2]; used.add(i); continue; }
      out.volume = t.text; used.add(i);
      const n1 = run[i + 1], n2 = run[i + 2], n3 = run[i + 3];
      if (n1 && n1.kind === 'paren' && !used.has(i + 1) && /\d/.test(n1.text)) { out.issue = n1.text.slice(1, -1).trim(); used.add(i + 1); }
      else if (n1 && n1.text === ',' && n2 && n2.kind === 'num' && !used.has(i + 2) && n3 && n3.kind === 'paren' && used.has(i + 3)) { out.issue = n2.text; used.add(i + 2); }
      continue;
    }
    if (t.kind === 'paren' && !used.has(i) && out.volume && !out.issue && /^\(\s*[\w\s–—−-]{1,12}\)$/u.test(t.text) && !/\bpp?\b/.test(t.text)) { out.issue = t.text.slice(1, -1).trim(); used.add(i); continue; }
    if (t.kind === 'paren' && /^\(\s*pp?\./.test(t.text) && !out.pages) { out.pages = t.text.replace(/^\(\s*pp?\.\s*|\)$/g, '').trim(); used.add(i); continue; }
    if (t.kind === 'num' && !out.pages && (out.volume || out.issue)) { out.pages = t.text; used.add(i); continue; }
  }
  if (out.issue === undefined) delete out.issue;
  return out;
}
const journalLike = (r) => !!(r && (r.volume || r.issue || r.pages));

// ---------- Places and publishers ----------

const PUBLISHER = /\b(?:Press|(?<![Ii]n )press|university|[Bb]ooks?|[Pp]ublish\w*|Verlag|Editions?|Éditions|Edizioni|Editora|Editorial|Wiley|Springer|Elsevier|Routledge|Sage|SAGE|Penguin|McGraw|Pearson|Norton|Random House|Macmillan|Palgrave|Blackwell|Taylor|Francis|Harper\w*|Simon|Schuster|Addison|Wesley|Prentice|Academic|Heinemann|Mosby|Longman|Saunders|Lippincott|Wolters|Kluwer|Cengage|Thieme|Karger|Hachette|Knopf|Doubleday|Vintage|Bloomsbury|Faber|Scribner|Viking|Bantam|Little, Brown|O'Reilly|O’Reilly|Packt|Apress|Manning|No Starch|MIT|UP|Univ\.?|University|College|Institute|Association|Society|Council|Organi[sz]ation|Inc|Ltd|LLC|GmbH|Co\.|Company|Corporation|Group|Media|House|Publications|Printing|Office|Bureau|Department|Ministry|Agency|Foundation|Center|Centre|Library|Museum|Graywolf|Allyn|Bacon|Free Press)\b/;
const PLACE_PUB = /^(.*?)\s*:\s*([^:]+)$/;
const EDITION = /(?:^|[\s,.(;])((?:\d+(?:st|nd|rd|th)|first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|eleventh|twelfth|rev(?:ised)?\.?|revised and (?:expanded|updated)|new|updated|expanded)\s+(?:ed(?:ition)?|edn)\.?|\d{1,2}\.\s?(?:Aufl(?:age)?|Ausg(?:abe)?|ed|éd)\.?|\d{1,2}(?:e|ème|re|er)\s+[ée]d(?:ition)?\.?|\d{1,2}(?:ª|a|\.ª)\s+ed(?:ición)?\.?)(?=$|[\s,.;)])/i;
// "3rd ed." → "3rd", "3. Aufl." → "3", "2e éd." → "2", "2.ª ed." → "2".
const editionNumber = (t) => { const n = /^(\d{1,2})(?:\.\s?(?:Aufl|Ausg|ed|éd)|e\b|ème|re\b|er\b|ª|a\b|\.ª)/i.exec(t); return n ? n[1] : t.replace(/\s+(?:ed(?:ition)?|edn)\.?$/i, '').replace(/\.$/, ''); };
const VOLUME = /(?:^|[\s,.(;])((?:Vol|Volume|Vols)\.?\s*([\dIVXLC]+[A-Za-z]?))(?=$|[\s,.;)])/;
function bookHead(head, rec, notes) {
  let h = ' ' + head + ' ';
  const e = EDITION.exec(h);
  if (e) { rec.edition = editionNumber(e[1]); h = h.slice(0, e.index) + h.slice(e.index + e[0].length).replace(/^\.?/, ' '); }
  const v = VOLUME.exec(h);
  if (v) { rec.volume = rec.volume || v[2]; h = h.slice(0, v.index) + ' ' + h.slice(v.index + v[0].length).replace(/^\.?/, ' '); }
  h = h.replace(/\s+/g, ' ').replace(/^[\s.,;:]+|[\s.,;:]+$/g, '');
  if (!h) return;
  // "Place: Publisher" (the last sentence holds it).
  const parts = splitSentences(h);
  const last = parts[parts.length - 1] || '';
  const pp = PLACE_PUB.exec(last);
  if (pp && pp[1] && pp[1].length < 60 && /^\p{Lu}/u.test(pp[1]) && !/\d/.test(pp[1]) && pp[2].trim()) {
    rec.place = pp[1].trim();
    const pub = pp[2].trim().split(/\s*[;,]\s*(?=\d|$)/)[0];
    rec.publisher = pub.replace(/[.,;]+$/, '');
    if (parts.length > 1) notes.push(parts.slice(0, -1).join('. '));
    return;
  }
  // "Publisher, Place" or just "Publisher".
  const items = h.split(/\s*,\s*/).filter(Boolean).reduce((a, x) => { if (a.length && /^(?:Inc|Ltd|LLC|Co|GmbH|plc|S\.?A|Pty)\.?$/.test(x)) a[a.length - 1] += ', ' + x; else a.push(x); return a; }, []);
  if (!items.length) return;
  if (parts.length > 1 && !PUBLISHER.test(items[0])) { rec.publisher = parts[parts.length - 1].replace(/[.,;]+$/, ''); notes.push(parts.slice(0, -1).join('. ')); return; }
  rec.publisher = items[0].replace(/[.;]+$/, '');
  const rest = items.slice(1).filter((x) => !/^\d/.test(x));
  // "Farrar, Straus and Giroux": names joined by "and" are one publisher, never a place.
  if (rest.length && rest.some((x) => /\s(?:and|&)\s/.test(x))) rec.publisher = h.replace(/[.,;]+$/, '');
  else if (rest.length && rest.every((x) => x.split(/\s+/).length <= 4 && /^\p{Lu}/u.test(x))) rec.place = rest.join(', ');
  else if (rest.length) rec.publisher = h.replace(/[.,;]+$/, '');
}
function splitSentences(s) {
  const out = [];
  let i = 0;
  for (let n = 0; n < 50 && i < s.length; n++) {
    const k = sentenceEnd(s, i, s.length, { look: false });
    if (k < 0) { out.push(s.slice(i).trim()); break; }
    out.push(s.slice(i, k + (s[k] === '.' ? 0 : 1)).trim());
    i = k + 1;
  }
  return out.filter(Boolean);
}

// ---------- One reference ----------

const NEWS = /\b(?:Times|Post|News|Guardian|Herald|Tribune|Telegraph|Gazette|Daily|Weekly|Economist|Atlantic|Independent|Observer|Chronicle|Standard|Mail|Express|Wired|Forbes|Reuters|Magazine|Newsweek|Time|Bloomberg|Journal|Monitor|Inquirer|Sun|Mirror|Star|Globe|Examiner|Register|Courier|Dispatch|Bulletin|Review|Insider|Vox|Slate|Salon|Politico|Axios|Yorker)\b/;
const CONF = /\b(?:proc\.?|proceedings|conference|conf\.|symposium|symp\.|workshop|congress|meeting|colloquium|summit|convention)\b/i;
const THESIS = /\b(?:dissertation|thesis|diss\.|Ph\.?\s?D\.?|doctoral|master['’]?s)\b/i;
const REPORT = /\b(?:report|rep\.|working paper|technical|white paper|policy brief|publication no\.?|occasional paper|discussion paper)\b/i;

function stripAnchors(s, rec, notes) {
  // DOI: "doi:10.…", "DOI 10.…", "https://doi.org/10.…", "http://dx.doi.org/10.…", a library proxy in front of it.
  const d = /(?<![\w.])10\.\d{4,9}\/\S+/.exec(s);
  if (d) {
    let start = d.index, doi = d[0];
    while (start > 0 && !/\s/.test(s[start - 1])) start--;
    const prefix = s.slice(start, d.index);
    if (prefix && !/^(?:https?:\/\/|www\.|doi|DOI|[\w.-]*doi[\w.-]*\/|\(|\[|<)/i.test(prefix) && !/\/$/.test(prefix)) start = d.index;
    const pre = /(?:\b(?:doi|DOI)\s*:?|\bdoi\.org\/)\s*$/i.exec(s.slice(Math.max(0, start - 8), start));
    if (pre) start -= pre[0].length;
    doi = doi.replace(/[.,;:]+$/, '');
    while (/[)\]>]$/.test(doi) && (doi.match(/[(\[<]/g) || []).length < (doi.match(/[)\]>]/g) || []).length) doi = doi.slice(0, -1).replace(/[.,;:]+$/, '');
    if (cleanDoi(doi)) rec.doi = doi;
    const end = d.index + d[0].replace(/[.,;:]+$/, '').length - (d[0].replace(/[.,;:]+$/, '').length - doi.length);
    s = s.slice(0, start).replace(/,\s*$/, '') + ' ' + s.slice(end);
  }
  // A web address, with what says it is one: "Retrieved … from", "Available at:", "[Online]. Available:".
  const u = /(?:https?:\/\/|www\.)[^\s<>"]+|(?<![\w@./-])(?:[a-z0-9-]+\.)+(?:com|org|net|edu|gov|io|info|int|eu|uk|de|fr|ca|au|nl|ch|se|no|es|it|jp|cn|in|us|nz|za|be|at|dk|fi|ie|pl|br|mx|ru)(?:\/[^\s<>"]*)/i.exec(s);
  if (u) {
    let url = u[0].replace(/[.,;:]+$/, '');
    while (/[)\]>]$/.test(url) && (url.match(/[(\[<]/g) || []).length < (url.match(/[)\]>]/g) || []).length) url = url.slice(0, -1).replace(/[.,;:]+$/, '');
    rec.url = url;
    let start = u.index;
    const before = s.slice(Math.max(0, start - 90), start);
    const lead = /(?:,?\s*Retrieved(?:\s+(?:on\s+)?([^,]{0,30}?(?:,\s*\d{4})?))?,?\s+from|Available\s*(?:at|from|online)?\s*:?|\[Online\]\.?\s*Available(?:\s*(?:at|from))?\s*:?|\bURL\s*:?|\bOnline\s*:)\s*[<(]?$/i.exec(before);
    if (lead) { start -= lead[0].length; if (lead[1]) { const a = readDate(lead[1]); if (a) rec.accessed = a; } }
    let end = u.index + url.length;
    if (s[end] === '>') end++;
    s = s.slice(0, start).replace(/,\s*$/, '') + ' ' + s.slice(end);
  }
  // "Accessed 6 July 2015", "(Accessed: 14 October 2018)", "Accessed: Jul. 6, 2015", "[cited 2020 May 1]", "Viewed 3 May 2019".
  const vc = /\s*\[cited\s+(\d{4}\s+\p{L}{3,9}\.?(?:\s+\d{1,2})?)\]/u.exec(s);
  if (vc) { const ad = readDate(vc[1]); if (ad) rec.accessed = ad; s = s.slice(0, vc.index) + s.slice(vc.index + vc[0].length); }
  const a = /[([]?\s*\b(?:Accessed|accessed|Viewed|viewed|Cited|cited|Consulted|Last accessed|Retrieved|retrieved)(?:\s+on)?\s*:?\s*([\p{L}\d][\p{L}\d .,]{2,30}?\d{4}(?:\s+\p{L}{3,9}\.?(?:\s+\d{1,2})?(?=\s*\]))?)\s*[)\]]?\s*[.,;]?/u.exec(s);
  if (a) { const ad = readDate(a[1]); if (ad) { rec.accessed = ad; s = s.slice(0, a.index) + ' ' + s.slice(a.index + a[0].length); } }
  // Vancouver: "102(6):[about 1 p.]", "[updated 2020 May 1]": how long the page is and when it changed.
  s = s.replace(/:?\s*\[about\s+\d+\s+(?:p|pp|pages?|screens?)\.?\]/gi, '').replace(/\s*\[(?:updated|modified|revised)\s[^\]]{1,40}\]/gi, '');
  s = s.replace(/\s*\[Online\]\.?/gi, ' ').replace(/\s*\[(?:Internet|Online Video|Video file|online)\](\.?)/gi, (m, dot) => { if (/video/i.test(m)) notes.video = true; return dot ? '. ' : ' '; });
  return s.replace(/\s{2,}/g, ' ').replace(/\s+([.,;:])/g, '$1').trim();
}

// APA's description in square brackets says what the work is: "[Conference presentation]", "[Large language model]".
const KINDS = [
  [/presentation|keynote|lecture|talk|address|poster|paper presented|symposium|webinar|conference session/i, 'presentation'],
  [/language model|software|computer program|\bapp\b|application|video game|code|repository|package/i, 'software'],
  [/data ?set|database|data file/i, 'dataset'],
  [/podcast/i, 'podcast'],
  [/tv series|television|episode/i, 'tv-episode'],
  [/^(?:film|motion picture|movie|documentary)/i, 'film'],
  [/tweet|post|status update|story|reel|thread/i, 'post'],
  [/blog/i, 'blog-post'],
  [/photograph|painting|artwork|sculpture|illustration|drawing|image|infographic|map/i, 'artwork'],
  [/interview/i, 'interview'],
  [/preprint/i, 'preprint'],
];
const kindOf = (inner) => { for (const [rx, kind] of KINDS) if (rx.test(inner)) return kind; return ''; };
// "(Vol. 962)", "(7th ed.)", "(NIH Publication No. 18-2059)", "[Unpublished doctoral dissertation]", "[Video]" after a title.
function titleExtras(title, rec, notes) {
  let t = title;
  // Harvard: "Gardens of stone, 3rd edn".
  const ce = /,\s*(\d+(?:st|nd|rd|th)|[Rr]ev(?:ised)?\.?)\s+(?:ed|edn|edition)\.?$/.exec(t);
  if (ce && !rec.edition) { rec.edition = ce[1]; t = t.slice(0, ce.index); }
  for (let n = 0; n < 4; n++) {
    const m = /\s*(\[([^\[\]]{1,120})\]|\(([^()]{1,120})\))\s*$/.exec(t);
    if (!m) break;
    const inner = (m[2] || m[3] || '').trim();
    if (m[2]) {
      if (THESIS.test(inner)) { notes.thesis = true; const bits = inner.split(/\s*,\s*/); rec.genre = bits[0]; if (bits.length > 1) rec.publisher = bits.slice(1).join(', '); }
      else if (/podcast|motion picture|^film|television|tv series|episode/i.test(inner)) { notes.kind = kindOf(inner); rec.medium = inner; }
      else if (/video|audio/i.test(inner) && !/post|tweet/i.test(inner)) { notes.video = true; rec.medium = inner; }
      else if (/,/.test(inner) && !/^[^,]{1,40}\s[[(]/.test(inner) || /\b(?:paper|application|manuscript|unpublished|award|grant|working|draft|preprint|lecture|speech|talk|interview|photograph|painting|press release)\b/i.test(inner)) rec.medium = inner;
      else if (/^(?:data set|dataset|computer software|software|blog post|tweet|infographic|map|slides?|poster|abstract|editorial|letter|brochure|fact sheet|press release|report|white paper|lecture notes|conference session|presentation)/i.test(inner)) rec.medium = inner;
      else if (/^\p{Lu}[\p{Ll}\s-]{0,40}\b(?:presentation|session|keynote|address|talk|workshop|symposium|poster|webinar)$/u.test(inner) && inner.split(/\s+/).length <= 5) rec.medium = inner;
      // APA's description of what the work is: "[Large language model]", "[Mobile app]", "[Video game]".
      else if (/^\p{Lu}[\p{Ll}\s-]{0,40}\b(?:model|software|program|app|application|game|data|database|post|video|episode|series|podcast|recording|album|song|photograph|image|figure|chart|map|infographic|webinar|lecture|speech|interview|review|comment|preprint|code|repository|package|tool|book|manuscript|thesis|translation)$/u.test(inner) && inner.split(/\s+/).length <= 5) rec.medium = inner;
      else break;
      if (rec.medium === inner && !notes.kind) notes.kind = kindOf(inner);
    } else {
      let used = /(?:^|\s|,)(?:Eds?|Trans|Ed\. & Trans|Trad|Hrsg)\.$/.test(inner);
      // "Is social media bad for teens? (2019, May 2)": with no author, APA puts the date after the title.
      const dy = new RegExp('^(' + YEAR + ')(?:,\\s*\\p{L}{3,}\\.?(?:\\s+\\d{1,2}(?:[-–]\\d{1,2})?)?)?$', 'u').test(inner);
      if (dy && !rec.issued) { rec.issued = readDate(inner); used = true; }
      if (!used) for (const bit of inner.split(/\s*[,;]\s*/)) {
        const e = /^((?:\d+(?:st|nd|rd|th)|[Rr]ev(?:ised)?\.?|[A-Z][a-z]+)(?:\s+\p{L}+){0,2}?)\s+(?:ed|edn|edition)\.?$/u.exec(bit);
        const v = /^(?:Vol|Vols|Volume)\.?\s*(\S+)$/.exec(bit);
        const no = /^(.*?(?:No\.|Number|Report|Publication|Paper|Series)\s*.*\d.*)$/i.exec(bit);
        const ed = /^(.+?),?\s+(?:Eds?|Ed|Trans|Trad|Hrsg)\.$/.exec(bit);
        const ver = /^(?:(?:[\p{L}\d.]+\s+){0,3}version|[Vv]ersion\s+[\w.-]{1,20}|v\d[\w.-]{0,20})$/u.exec(bit);
        // OSCOLA keeps the publisher and the year in the bracket: "(4th edn, OUP 2018)", "(Hart Publishing 2015)".
        const oy = new RegExp('^(\\p{Lu}[^()]{0,60}?)\\s+(' + YEAR + ')$', 'u').exec(bit);
        if (e) { rec.edition = e[1]; used = true; }
        else if (ver) { rec.edition = bit; used = true; }
        else if (oy && !/\d/.test(oy[1]) && !/[.,:]/.test(oy[1])) { rec.publisher = rec.publisher || oy[1]; if (!rec.issued) rec.issued = { year: +oy[2] }; used = true; }
        else if (v) { rec.volume = v[1]; used = true; }
        else if (no) { rec.number = no[1].trim(); if (/report|publication|paper/i.test(no[1])) notes.report = true; used = true; }
        else if (ed) used = true;
      }
      if (!used) break;
    }
    t = t.slice(0, m.index);
  }
  return t.trim();
}

// Typed without spaces after commas and full stops: "Garcia, M.,Lopez, J.,& Chen, W.(2018).Urban heat islands and health.Environmental Research,165,210-218."
function unsquash(s) {
  const t = s.replace(/([^\s])(doi:\s?10\.|https?:\/\/)/gi, '$1 $2');
  const hits = (t.match(/,(?=[\p{L}&])|\p{Ll}{2}\.(?=\p{Lu}\p{Ll})|\)\.(?=\p{Lu})|\p{Lu}\.\((?=\d{4})/gu) || []).length;
  if (hits < 2) return s;
  return t.split(/(\s+)/).map((w) => /^(?:https?:|www\.|doi:|10\.\d)/i.test(w) ? w : w
    .replace(/,(?=[\p{L}&(])/gu, ', ')
    .replace(/(\p{L}),(?=\d)/gu, '$1, ')
    .replace(/(\d),(?=\d+\s*[-–]\s*\d)/g, '$1, ')
    .replace(/(\p{Ll}{2}|\))\.(?=[\p{Lu}(])/gu, '$1. ')
    .replace(/\.(?=\(\d{4})/g, '. ')).join('');
}
// Typed all in lower case: "smith, john and jones, mary (2015) the effects…": the names get their capitals back.
function lowerNames(s) {
  if (!/^\p{Ll}/u.test(s)) return s;
  const y = new RegExp('\\(\\s*' + YEAR + '[a-z]?\\s*\\)').exec(s.slice(0, 300));
  if (!y) return s;
  const head = s.slice(0, y.index);
  if (!/,/.test(head) || !/^[\p{Ll}\p{M}\s,.&'’-]+$/u.test(head)) return s;
  const keep = /^(?:and|et|al|van|von|de|der|den|du|da|di|del|della|la|le|dos|das|ter|ten)$/;
  return head.replace(/[\p{Ll}][\p{Ll}\p{M}'’-]*/gu, (w) => keep.test(w) ? w : w[0].toUpperCase() + w.slice(1)) + s.slice(y.index);
}
function acsBook(t) {
  const m = new RegExp('^(.{3,}?);\\s*([^;:]{2,80}):\\s*([^;:]{2,60}?),\\s*(' + YEAR + ')(?:;\\s*(?:pp?\\.?\\s*)?([\\dA-Za-z]{1,8}(?:\\s*[-–—−]\\s*[\\dA-Za-z]{1,8})?))?\\.?$', 'u').exec(t);
  if (!m || /\d/.test(m[2])) return null;
  return { title: m[1].trim(), publisher: m[2].trim(), place: m[3].trim(), year: +m[4], pages: m[5] ? m[5].replace(/\s*[-–—−]\s*/, '-') : '' };
}
function moreTitle(tail) {
  const t = tail.replace(/^\s+/, '');
  const lead = tail.length - t.length;
  if (!t || /\d/.test(t) || t.length > 200) return null;
  const pieces = t.replace(/\.\s*$/, '').split(/\.\s+/);
  if (pieces.length < 2 || pieces.length > 5) return null;
  const head = pieces.slice(0, -1), last = pieces[pieces.length - 1];
  if (last.split(/\s+/).length > 6 || /[:]/.test(last)) return null;
  if (!head.every((p) => /^\p{Lu}/u.test(p) && p.split(/\s+/).length >= 2 && p.split(/\s+/).length <= 4 && !/[,:;()[\]]/.test(p) && !/^(?:Edited|Translated|Trans|Eds?|In|Retrieved|Available|Accessed|Vol|No|Unpublished)\b/.test(p) && !PUBLISHER.test(p) && !ORG.test(p) && !CONF.test(p) && !THESIS.test(p) && !REPORT.test(p))) return null;
  const add = head.join('. ');
  return { add, used: lead + add.length + 1 };
}

// ---------- A second opinion ----------
// Independent of the rules that read the reference: is every word that was pasted somewhere in the reading, and does
// each field look like what it is? { doubts: fields to check, vouched: fields that look right however they were found }.
const FILLER = new Set(['and', 'et', 'al', 'in', 'eds', 'ed', 'edn', 'edition', 'editor', 'editors', 'edited', 'by', 'vol', 'vols', 'volume', 'no', 'nos', 'number', 'pp', 'p', 'pages', 'page', 'retrieved', 'from', 'available', 'at', 'online', 'accessed', 'cited', 'viewed', 'doi', 'https', 'http', 'www', 'org', 'com', 'internet', 'trans', 'translated', 'the', 'of', 'a', 'an', 'on', 'to', 'for', 'with', 'iss', 'issue', 'art', 'article', 'print', 'web', 'n', 'd', 'nd', 'date', 'press', 'proc', 'proceedings', 'jr', 'sr', 'ii', 'iii', 'iv', 'pmid', 'pmcid', 'isbn', 'issn', 'url', 'updated', 'version', 'about', 'screens', 'chap', 'chapter', 'part', 'pt', 'suppl', 'supp', 'original', 'work', 'published', 'first', 'unpublished', 'aufl', 'hrsg', 'nr', 's', 'bd', 'jg', 'v', 'vs', 'c', 'u']);
const wordsOf = (t) => (String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').match(/[\p{L}\p{N}]+/gu) || []);
function confidence(typed, r, rest) {
  const doubts = new Set(), vouched = new Set();
  try {
    const people = [...(r.author || []), ...(r.editor || []), ...(r.translator || [])];
    const kept = String(rest || '').replace(/\(\s*(?:Original(?:ly)? (?:work )?published|First published)[^()]*\)/gi, ' ');
    const fields = [r.title, r.container, r.publisher, r.place, r.volume, r.issue, r.pages, r.number, r.edition, r.genre, r.medium, r.doi, r.url, kept.replace(/[^\d\s]+/g, ' '), /\b(?:Original|First published)/i.test(rest || '') ? 'original work first published' : '',
      r.issued && [r.issued.year, r.issued.literal, r.issued.season, r.issued.month && MONTHS_EN[r.issued.month - 1], r.issued.day].join(' '),
      r.accessed && [r.accessed.year, r.accessed.month && MONTHS_EN[r.accessed.month - 1], r.accessed.day].join(' '),
      ...people.map((p) => [p.literal, p.family, p.given, p.particle, p.suffix].join(' '))].join(' ');
    const have = new Set(wordsOf(fields));
    // Initials and month names are matched by their first letters.
    const initialsHave = new Set([...have].map((w) => w[0]));
    const left = wordsOf(typed.replace(/(?:https?:\/\/|www\.)\S+|10\.\d{4,9}\/\S+/g, ' ')).filter((w) => !have.has(w) && !FILLER.has(w) && !(w.length <= 2 && initialsHave.has(w[0])) && !(w.length >= 3 && MONTHS_EN.some((m) => m.startsWith(w))) && !/^\d{1,2}$/.test(w) && !/^(?:1[5-9]|20)\d\d[a-z]?$/.test(w));
    const lost = left.length;
    const title = String(r.title || ''), cont = String(r.container || ''), pub = String(r.publisher || '');
    const yearIn = (t) => new RegExp('(?<![\\d/.-])' + YEAR + '(?![\\d/-])').test(t);
    // Swallowed: a year, a volume(issue), page numbers, an open quotation or more than one sentence inside the title.
    if (yearIn(title) && !r.issued?.year && /\(\s*\d{4}\s*\)|[.,]\s*\d{4}\s*[.,]/.test(title)) doubts.add('title');
    if (/\b\d+\s*\(\d+\)|\bpp?\.\s*\d|\b\d+\s*[-–]\s*\d+\s*$/.test(title)) doubts.add('title');
    if ((title.match(/[“”"]/g) || []).length % 2 === 1 && !/^[“"]/.test(title)) doubts.add('title');
    if ((title.match(/[^.]\.\s+\p{Lu}/gu) || []).length >= 3) doubts.add('title');
    if (/\b\d+\s*\(\d+\)|\bpp?\.\s*\d/.test(cont) || (cont.match(/\p{Ll}{2}\.\s+\p{Lu}/gu) || []).length >= 1 && cont.split(/\s+/).length > 6) doubts.add('container');
    if (/[“”"]/.test(cont)) doubts.add('container');
    if (/\d/.test(pub.replace(new RegExp(YEAR, 'g'), '')) || (pub.match(/\p{Ll}{2}\.\s+\p{Lu}/gu) || []).length >= 1) doubts.add('publisher');
    // A short title before a long container: the title's end was probably taken too early.
    if (title && cont && title.split(/\s+/).length <= 2 && cont.split(/\s+/).length >= 9) { doubts.add('title'); doubts.add('container'); }
    // A book with numbers left over: likely an article or a chapter.
    if (r.type === 'book' && /\b\d+\s*\(\d+\)|\b\d+\s*[-–]\s*\d+\b/.test(String(rest || ''))) doubts.add('type');
    // The authors ended in the middle of the list: the title starts like a name.
    if (/^(?:\p{Lu}\.\s?){1,3}\s?\p{Lu}[\p{Ll}]+[,.]|^\p{Lu}[\p{Ll}'’-]+,?\s\p{Lu}{1,3}[,;.]|^(?:and|&)\s/u.test(title)) doubts.add('author');
    if (lost >= 2) doubts.add(r.container ? 'container' : r.publisher ? 'publisher' : 'title');
    else if (lost === 1 && !r.container && !r.publisher) doubts.add('title');
    // Vouching: nothing lost and each field looks like itself.
    if (!lost) {
      const first = people[0];
      if (first && (first.literal ? ORG.test(first.literal) || /^\p{Lu}[\p{L}.&'’-]*(?:\s\p{Lu}[\p{L}.&'’-]*){0,2}$/u.test(first.literal) && r.issued?.year : first.given)) vouched.add('author');
      if (title && title.split(/\s+/).length >= 3 && (cont || pub || r.url || r.doi) && !doubts.has('title')) vouched.add('title');
      if (pub && pub.split(/\s+/).length <= 6 && !doubts.has('publisher')) vouched.add('publisher');
    }
  } catch { /* a second opinion that fails says nothing */ }
  return { doubts: [...doubts], vouched: [...vouched] };
}
const MONTHS_EN = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];

const trimPunct = (s) => String(s || '').replace(/^[\s.,;:]+|[\s,;:]+$/g, '').replace(/(?<!\b\p{Lu}|\b(?:Inc|Ltd|Co|Soc|Univ|Corp|St|Jr|Sr|[A-Z][a-z]{0,4}))\.$/u, '').trim();

function parseOne(raw, html) {
  let s = cleanLine(raw);
  const typed = s;
  if (!s) return null;
  let rest = '';
  if (s.length > MAX_ONE) { rest = s.slice(MAX_ONE); s = s.slice(0, MAX_ONE); }
  const unsure = new Set();
  const rec = { type: 'book', author: [], editor: [], translator: [], title: '' };
  const notes = [];
  // A list marker: "[3]", "12.", "(4)".
  let mk = MARKER.exec(s);
  // "2010. Title": a year, not the thousandth entry of a list.
  if (mk?.[3] && mk[3].length === 4 && +mk[3] >= 1500 && +mk[3] < 2100 && !new RegExp('(?<!\\d)' + YEAR + '(?!\\d)').test(s.slice(mk[0].length))) mk = null;
  const numbered = !!mk && !!(mk[1] || mk[2] || mk[3]);
  const bracketed = !!mk?.[1];
  if (mk) s = s.slice(mk[0].length);
  s = unsquash(s);
  const lowered = lowerNames(s);
  // Flags the second opinion may not clear: the reader changed what was typed.
  const firm = new Set();
  if (lowered !== s) { s = lowered; unsure.add('author'); firm.add('author'); }
  s = stripAnchors(s, rec, notes);
  // GB/T 7714: "Title[J]. Journal, 2020, 12(3): 45-67.": the letter in square brackets says what the work is.
  let gbt = '';
  const gm = /(?<=[^\s\[])\s?\[(J|M|C|D|R|N|S|P|Z|A|G|EB|DB|CP)(?:\/(?:OL|CD|DK|MT))?\](?=\s*(?:[.,:]|\/\/|$))/.exec(s);
  if (gm) { gbt = gm[1]; s = s.slice(0, gm.index) + s.slice(gm.index + gm[0].length).replace(/^\s*\/\/\s*/, '. In '); }

  // ---- Authors ----
  const who = readAuthors(s, { numbered });
  let i = 0, fam = 'other', delim = '.';
  if (who) {
    if (who.editors) rec.editor = who.names; else rec.author = who.names;
    if (who.group || who.mode === 'direct' && who.names.length === 1) unsure.add('author');
    i = who.end;
    if (/^\s*,/.test(s.slice(i)) && (who.mode === 'init-first' || who.mode === 'direct') && !/^\s*,\s*["“‘'«]/.test(s.slice(i))) delim = ',';
  } else unsure.add('author');
  // An author list the shapes above could not read to its end, right before "(2007)": split it loosely.
  const paren = new RegExp('\\s\\(\\s*(?:' + YEAR + '[a-z]?|n\\.\\s?d\\.?|in press)\\s*[,)]', 'u').exec(s.slice(0, 600));
  const namey = (t) => t.split(/[,;&]|\sand\s/).every((p) => p.trim().split(/\s+/).length <= 5 && (p.match(/(?:^|\s)\p{Ll}{2,}/gu) || []).filter((w) => !/^\s?(?:van|von|de|den|der|du|la|le|da|di|del|della|dos|das|ter|ten|and|et|al)$/.test(w)).length === 0);
  if (paren && (!who || who.end < paren.index - 1) && /,/.test(s.slice(0, paren.index)) && !/[“"‘]/.test(s.slice(0, paren.index)) && namey(s.slice(0, paren.index))) {
    const loose = looseNames(s.slice(0, paren.index));
    if (loose.length) { rec.author = loose; rec.editor = []; i = paren.index; unsure.add('author'); }
  }
  // ---- Date after the authors ----
  let dated = who || rec.author.length ? readDateAt(s, i) : null;
  if (dated) { i = dated.end; if (dated.date) rec.issued = dated.date; if (dated.comma) delim = ','; }
  else if (who) { const sep = /^\s*[.,:]?\s*/.exec(s.slice(i)); i += sep[0].length; }
  // ---- Title ----
  let title = '', quoted = false, titleEnd = i;
  while (s[i] === ' ') i++;
  let q = quotedAt(s, i);
  // "“Why not both?”: Mixed methods in practice.": the quotation opens the title, it is not all of it.
  if (q && q.title && /^[”"’']?:\s+\S/.test(s.slice(q.end - 1, q.end + 3)) && !/[.,]$/.test(q.title)) q = null;
  if (q && q.title) { title = q.title; quoted = true; titleEnd = q.end; }
  else {
    // A Chicago note keeps the publication facts in brackets after the title: "Swing Time (New York: Penguin Press, 2016)".
    const noteFacts = /\s\(([^()]{2,80}:[^()]{2,80}\b\d{4})\)/.exec(s.slice(i, i + 400));
    let k = sentenceEnd(s, i, s.length, { comma: delim === ',' });
    if (noteFacts && (k < 0 || i + noteFacts.index < k)) {
      title = s.slice(i, i + noteFacts.index);
      titleEnd = i + noteFacts.index;
      fam = 'chicago';
    } else if (k < 0) { title = s.slice(i); titleEnd = s.length; if (title) unsure.add('title'); }
    else if (acsBook(s.slice(i, k + 1))) { title = s.slice(i, k + 1); titleEnd = k + 1; }
    else {
      const stop = s[k];
      title = s.slice(i, k + (stop === '?' || stop === '!' ? 1 : 0));
      titleEnd = k + 1;
      while (titleEnd < s.length && /["”’'»)\]]/.test(s[titleEnd])) { if (s[titleEnd] === '”' || s[titleEnd] === '"') title += s[titleEnd]; titleEnd++; }
      if (stop === '?' || stop === '!' || delim === ',') unsure.add('title');
    }
    // ACS: "Title; Publisher: City, ST, 2008; pp 45−67.": the facts after semicolons.
    const acs = acsBook(title);
    if (acs) { title = acs.title; rec.publisher = acs.publisher; rec.place = acs.place; if (!rec.issued) rec.issued = { year: acs.year }; if (acs.pages) rec.pages = acs.pages; unsure.delete('title'); }
    title = titleExtras(title.trim(), rec, notes);
    // "Dare to lead: Brave work. Tough conversations. Whole hearts. Random House.": short sentences before the publisher belong to the title.
    const more = !acs && !rec.url && !rec.doi && dated?.date ? moreTitle(s.slice(titleEnd)) : null;
    if (more) { title = title.replace(/\.$/, '') + '. ' + more.add; titleEnd += more.used; }
    const lp = !s.slice(titleEnd).trim() && lowerPublisher(title);
    if (lp) { title = lp.title; s = s.slice(0, titleEnd) + ' ' + lp.rest; titleEnd = s.length - lp.rest.length; }
  }
  title = title.replace(/^[\s,.;:]+/, '').replace(/[\s,;:]+$/, '');
  if (!quoted) title = title.replace(/\.$/, '');
  rec.title = title;
  let tail = s.slice(titleEnd).replace(/^[\s.,;:]+/, '');
  // The note's facts in brackets: "(New York: Penguin Press, 2016), 315–16." The page after them is the page cited.
  const facts = fam === 'chicago' ? /^\(([^()]+)\)[,.]?\s*(.*)$/.exec(tail) : null;
  if (facts) {
    const inner = facts[1].replace(new RegExp('[,;]?\\s*(' + YEAR + ')\\s*$'), (m, y) => { rec.issued = { year: +y }; return ''; });
    bookHead(inner, rec, []);
    tail = '';
    rest = facts[2].replace(/[.]$/, '');
  }
  // No author: the date may come after the title ("Title. (2020). Publisher.").
  if (!rec.issued && !dated) {
    const d2 = readDateAt(' ' + tail, 0);
    if (d2 && d2.date) { rec.issued = d2.date; tail = (' ' + tail).slice(d2.end).trim(); dated = d2; }
    else if (d2 && (d2.nd || d2.press)) { tail = (' ' + tail).slice(d2.end).trim(); dated = d2; }
  }
  if (dated?.press) rec.issued = { literal: 'in press' };
  // "(Original work published 1934)": kept aside, never read as the publisher.
  let orig = '';
  tail = tail.replace(/\s*\(\s*(?:Original(?:ly)? (?:work )?published|First published|Erstausgabe|Première publication)\s+[^()]{0,20}\)\.?/i, (m) => { orig = m.trim(); return ''; });
  tail = tailParse(tail, rec, { quoted, notes, unsure, numbered, delim });
  if (orig) rest = (orig + ' ' + rest).trim();
  if (tail) rest = (tail + ' ' + rest).trim();

  // ---- The year, if it was not where an author-date style puts it ----
  if (!rec.issued && !dated?.nd) {
    const yr = new RegExp('(?<![\\d\\w./-])(' + YEAR + ')([a-z])?(?![\\d/-])', 'gu');
    let m, last = null;
    const hay = s.slice(titleEnd);
    while ((m = yr.exec(hay))) last = m;
    if (last) { rec.issued = { year: +last[1] }; unsure.add('year'); }
  }

  // ---- What kind of work ----
  const where = (title + ' ' + s.slice(titleEnd)).slice(0, 600);
  if (notes.thesis || THESIS.test(s.slice(titleEnd))) { rec.type = 'thesis'; if (!rec.genre) { const g = /(?:Unpublished\s+)?(?:doctoral dissertation|master['’]?s thesis|Ph\.?\s?D\.?\s+(?:diss(?:ertation)?|thesis)\.?|PhD diss\.?|MA thesis|MSc thesis|thesis|dissertation)/i.exec(where); if (g) rec.genre = g[0].replace(/\.$/, ''); } if (rec.container && !rec.publisher) { rec.publisher = rec.container; delete rec.container; } }
  else if (notes.kind && !rec.volume && !rec.issue) rec.type = notes.kind;
  else if (notes.chapter) rec.type = CONF.test(rec.container || '') ? 'paper-conference' : 'chapter';
  else if (notes.journal) {
    rec.type = 'article-journal';
    if (CONF.test(rec.container || '') && !rec.volume && !rec.issue) rec.type = 'paper-conference';
    else if (!rec.volume && !rec.issue && rec.issued?.month && rec.issued?.day && NEWS.test(rec.container || '')) rec.type = 'article-newspaper';
  }
  else if (notes.video) rec.type = 'video';
  else if (notes.report || REPORT.test(title.slice(-40)) && /\b(?:No\.|Number)\s*\d/.test(s)) rec.type = 'report';
  else if (rec.container && !rec.publisher) {
    if (rec.issued?.month && rec.issued?.day && NEWS.test(rec.container) || /\b(?:Journal|Review|Quarterly|Annals|Bulletin|Letters|Transactions)\b/.test(rec.container) && !rec.url) rec.type = /\bJournal\b|Review|Quarterly|Annals|Bulletin|Letters|Transactions/.test(rec.container) && !(rec.issued?.day) ? 'article-journal' : 'article-newspaper';
    else if (rec.url || rec.accessed) rec.type = 'webpage';
    else if (rec.issued?.literal || !rec.issued) { rec.type = 'article-journal'; unsure.add('type'); }
    else { rec.type = 'article-journal'; unsure.add('type'); }
  }
  else if (rec.url && !rec.publisher && !rec.doi) rec.type = 'webpage';
  // APA: "(n.d.). Title. Owner. Retrieved January 9, 2020, from URL": a page on a site, the owner named after the title.
  else if (rec.url && rec.accessed && !rec.doi && rec.publisher && !rec.place && !/\b(?:Press|Books?|Publish\w*|Verlag|Wiley|Springer|Elsevier|Routledge)\b/.test(rec.publisher)) rec.type = 'webpage';
  else { rec.type = 'book'; if (!rec.publisher && !rec.url && !rec.doi) unsure.add('type'); }
  if (rec.type === 'book' && notes.report) rec.type = 'report';
  if (gbt) {
    const t = { J: 'article-journal', M: 'book', C: 'paper-conference', D: 'thesis', R: 'report', N: 'article-newspaper', EB: 'webpage', DB: 'webpage', A: 'chapter', G: 'book' }[gbt];
    if (t) { rec.type = t; unsure.delete('type'); }
    if (t === 'thesis' && rec.container && !rec.publisher) { rec.publisher = rec.container; delete rec.container; }
    if ((t === 'book' || t === 'report') && rec.container && !rec.publisher) { rec.publisher = rec.container; delete rec.container; }
  }

  // ---- Italics from pasted HTML ----
  if (html) useItalics(html, rec, unsure);

  // ---- Which family of styles it looked like ----
  if (fam === 'other') fam = family(who, dated, quoted, bracketed, s, numbered);
  const record = normalize(rec);
  if (rec.number && !record.number) record.number = rec.number;
  for (const f of [...unsure]) if (f !== 'author' && f !== 'type' && f !== 'year' && !record[f]) unsure.delete(f);
  // The second opinion: the reading is checked against the words that were pasted, whatever rule produced it.
  const check = confidence(typed, record, rest);
  for (const f of check.doubts) unsure.add(f);
  for (const f of check.vouched) if (!check.doubts.includes(f) && !firm.has(f)) unsure.delete(f);
  return { record, unsure: [...unsure], family: fam, rest: rest.slice(0, 2000) };
}

function family(who, dated, quoted, bracketed, s, numbered) {
  if (bracketed || who?.mode === 'init-first' && quoted) return 'ieee';
  if (who?.mode === 'vanc' && /\.\s*\d{4}(?:\s+\p{L}{3}(?:\s+\d{1,2})?)?\s*;/u.test(s)) return 'vancouver';
  if (who?.mode === 'vanc' && !dated) return 'vancouver';
  if (dated && dated.end && /^\s*[.,]?\s*\(/.test(s) === false) {
    if (/\(\s*(?:\d{4}|n\.\s?d|in press)/i.test(s.slice(0, dated.end))) return /\s&\s/.test(s.slice(0, dated.end)) || who?.names?.length === 1 && /\(\s*\d{4}[a-z]?(?:,[^)]*)?\)\./.test(s.slice(0, dated.end + 2)) ? 'apa' : 'harvard';
    if (who?.mode === 'inv-full') return 'chicago';
    if (dated.comma) return 'harvard';
    return who?.mode === 'inv-init' ? 'harvard' : 'other';
  }
  if (who?.mode === 'inv-full') return /“[^”]*[.?!]”|"[^"]*[.?!]"|\bvol\.\s|\bpp\.\s/.test(s) && !/\bno\.\s*\d+\s*\(/.test(s) ? 'mla' : 'chicago';
  if (numbered) return 'other';
  return 'other';
}

// Everything after the title: the container and its numbers, or the publisher. Returns what it could not place.
function tailParse(tail, rec, ctx) {
  const { notes, unsure } = ctx;
  let t = tail.replace(/\s*\b(?:Print|Web|Online|E-?book|Kindle(?: ed(?:ition)?)?|CD-ROM|DVD|PDF file|Microform)\.?\s*$/i, '').replace(/\s*\b(?:PMID|PMCID|ISBN|ISSN|OCLC|arXiv ID)\s*:?\s*[\w-]+\.?/gi, ' ').replace(/\s*\bEpub\s+\d{4}[^.]*\.?/i, ' ').trim();
  // "Translated by …", "Edited by …", "Trans. …": people other than the authors.
  t = t.replace(/(?:^|[.,]\s*)(?:Translated|translated|Trans\.|trans\.)\s+(?:by\s+)?([^,.]+(?:\.\s?\p{Lu}\.[^,.]*)*)[,.]?/u, (m, names) => { rec.translator = namesIn(names); return ' '; }).trim();
  if (!/^[Ii]n:?\s/.test(t) && !(ctx.quoted && /,\s*edited by\s/i.test(t))) {
    t = t.replace(/(?:^|[.,]\s*)(?:Edited|edited|Ed\.|ed\.)\s+by\s+([^,.]+(?:\.\s?\p{Lu}\.[^,.]*)*)[,.]?/u, (m, names) => { rec.editor = rec.editor.length ? rec.editor : namesIn(names); return ' '; }).trim();
  }
  t = t.replace(/^[\s.,;:]+/, '');
  // DIN: "In: Zeitschrift für Physik 12 (2010), Nr. 3, S. 45–67" is a journal, not a book: no editors, a volume and an issue or pages.
  if (/^In:\s/.test(t) && !/\((?:Hrsg|Eds?|eds?|ed|dir|coord|éds?)\.?\)|\bedited\b|\beds?\.|\bHrsg\./.test(t)) { const jr = findRegion(t.slice(4)); if (jr && jr.volume && (jr.issue || jr.pages)) t = t.slice(4); }
  if (/^[Ii]n:?\s/.test(t) || (ctx.quoted && /,\s*edited by\s/i.test(t))) return chapter(t.replace(/^[Ii]n:?\s+/, ''), rec, ctx);
  // Theses: "[Doctoral dissertation, University]", "PhD diss., University, 2010", "Doctoral dissertation. University".
  if (THESIS.test(t) && !/\bvol\.|\(\d+\)|\d+\s*[-–]\s*\d+/.test(t)) {
    notes.thesis = true;
    const yr = new RegExp('\\b(' + YEAR + ')\\b').exec(t);
    if (yr && !rec.issued) rec.issued = { year: +yr[1] };
    const g = /(?:Unpublished\s+)?(?:doctoral dissertation|master['’]?s thesis|Ph\.?\s?D\.?\s+(?:diss(?:ertation)?|thesis)\.?|PhD diss\.?|MA thesis|MSc thesis|thesis|dissertation)/i.exec(t);
    if (g) rec.genre = rec.genre || g[0].replace(/\.$/, '');
    const bits = t.replace(g ? g[0] : '', ' ').replace(new RegExp('\\b' + YEAR + '\\b'), ' ').split(/\s*[.,;]\s+|\s*,\s*/).map((x) => x.trim()).filter((x) => x && x.length > 2);
    const uni = bits.find((x) => /Univ|College|Institut|School|Polytechnic|ETH|Academy|\bUC\b|MIT|Hochschule|Universit/i.test(x));
    if (uni) rec.publisher = rec.publisher || uni.replace(/[.,]$/, '');
    else if (bits[0]) { rec.publisher = rec.publisher || bits[0]; unsure.add('publisher'); }
    return '';
  }
  // "c2006", "©2006": a copyright year. "194 p.": a page count, not a volume.
  t = t.replace(/(^|[\s;,.(])(?:c|©)\s?((?:1[5-9]|20)\d\d)\b/g, '$1$2').replace(/[.,;]\s*\d{1,5}\s*(?:p|pp|pages|S|Bl)\.?\s*$/, '.').trim();
  // A book with its place and publisher before the year: "New York: Oxford University Press; 2005", "Belmont, CA, USA: Wadsworth, 1993, pp. 123–135".
  const e0 = EDITION.exec(t);
  if (e0 && !findRegion(t.slice(0, e0.index))) { rec.edition = rec.edition || editionNumber(e0[1]); t = (t.slice(0, e0.index) + ' ' + t.slice(e0.index + e0[0].length).replace(/^\.?/, '')).replace(/^[\s.,;]+/, '').replace(/\s{2,}/g, ' '); }
  const ppy = placePubYear(t);
  if (ppy) {
    const before = t.slice(0, ppy.index).replace(/[\s.,;]+$/, '');
    if (before) bookHead(before, rec, notes);
    rec.place = ppy.place; rec.publisher = ppy.publisher;
    if (!rec.issued) rec.issued = { year: ppy.year };
    const after = t.slice(ppy.end);
    const pg = /\b(?:pp?\.|pages?)\s*([A-Za-z]{0,3}\d+[A-Za-z]?(?:\s*[-–—−]+\s*[A-Za-z]{0,3}\d+[A-Za-z]?)?)/.exec(after);
    if (pg) rec.pages = pg[1].replace(/\s*[-–—−]+\s*/g, '-');
    return pg ? after.slice(0, pg.index).replace(/^[\s.,;:]+|[\s.,;:]+$/g, '') : after.replace(/^[\s.,;:]+|[\s.,;:]+$/g, '');
  }
  // GB/T 7714 web: "(2016-04-21)[2020-05-01]": the date it went up, then the day it was read.
  const iso = /^\(?(\d{4})-(\d{2})-(\d{2})\)?\s*(?:\[(\d{4})-(\d{2})-(\d{2})\])?\s*[.,]?\s*/.exec(t);
  if (iso && (iso[0].startsWith('(') || iso[4])) {
    if (!rec.issued) rec.issued = { year: +iso[1], month: +iso[2], day: +iso[3] };
    if (iso[4]) rec.accessed = { year: +iso[4], month: +iso[5], day: +iso[6] };
    t = t.slice(iso[0].length);
    if (!t) return '';
  }
  // OSCOLA: "[2005] PL 440": the year in square brackets, the journal's abbreviation, the first page; no volume.
  const sq = new RegExp('^\\[(' + YEAR + ')\\]\\s+(\\p{Lu}[\\p{L}\\s&.]{0,40}?)\\s+(\\d{1,6})(?:\\s*[-–]\\s*\\d+)?\\s*[.,;]?$', 'u').exec(t);
  if (sq) { if (!rec.issued) rec.issued = { year: +sq[1] }; rec.container = sq[2].trim(); rec.pages = sq[3]; notes.journal = true; return ''; }
  // OSCOLA with a volume: "(2010) 120 LQR 152".
  const rv = new RegExp('^(?:\\((' + YEAR + ')\\)\\s+)?(\\d{1,4})(?:\\((\\d{1,4})\\))?\\s+(\\p{Lu}[\\p{L}\\s&.:()-]{0,80}?)\\s+(\\d{1,6})(?:\\s*[-–]\\s*\\d+)?\\s*[.,;]?$', 'u').exec(t);
  if (rv && (rv[1] || rec.issued)) { if (!rec.issued) rec.issued = { year: +rv[1] }; rec.volume = rv[2]; if (rv[3]) rec.issue = rv[3]; rec.container = rv[4].trim(); rec.pages = rv[5]; notes.journal = true; return ''; }
  // The same with a long name (commas, full stops), a volume range, or no first page: "(2007) 365(1851) Phil Trans R Soc A: Maths, Physics 373".
  const rl = new RegExp('^(?:\\((' + YEAR + ')\\)\\s+)?(\\d{1,5}(?:\\s*[-–]\\s*\\d{1,5})?)(?:\\s?\\((\\d{1,5}(?:[-–/]\\d{1,5})?)\\))?\\s+(\\p{L}[^\\d]{1,200}?)(?:\\s+([A-Za-z]{0,2}\\d{1,6}[A-Za-z]?))?(?:\\s*[-–]\\s*\\d+)?\\s*[.,;]?$', 'u').exec(t);
  if (rl && (rl[1] || rec.issued) && ctx.quoted) { if (!rec.issued) rec.issued = { year: +rl[1] }; rec.volume = rl[2].replace(/\s*[-–]\s*/, '-'); if (rl[3]) rec.issue = rl[3]; rec.container = trimPunct(rl[4]); if (rl[5]) rec.pages = rl[5]; notes.journal = true; return ''; }
  // ACM: "Comput. Netw. ISDN Syst. 30, 1–7 (April 1998), 107–117": volume, issue, the date in brackets, then the pages.
  const acm = new RegExp('^(.+?)\\s(\\d{1,5}),\\s*(\\d{1,4}(?:\\s*[-–]\\s*\\d{1,4})?)\\s*\\(([^()]{0,30}' + YEAR + ')\\),\\s*([A-Za-z]?\\d+(?:\\s*[-–—]\\s*[A-Za-z]?\\d+)?)\\.?$', 'u').exec(t);
  if (acm) { rec.container = trimPunct(acm[1]); rec.volume = acm[2]; rec.issue = acm[3].replace(/\s*[-–]\s*/, '-'); if (!rec.issued) rec.issued = readDate(acm[4]); rec.pages = acm[5].replace(/\s*[-–—]\s*/, '-'); notes.journal = true; return ''; }
  const sq2 = new RegExp('^\\[(' + YEAR + ')\\]\\s+', 'u').exec(t);
  if (sq2) { if (!rec.issued) rec.issued = { year: +sq2[1] }; t = t.slice(sq2[0].length); }
  // A journal: its name, then its numbers. A trailing database name ("Project MUSE.") is left over.
  let region = findRegion(t), body = t, extra = '';
  if (!journalLike(region)) {
    const cut = lastSentence(t);
    if (cut > 0) { const r2 = findRegion(t.slice(0, cut)); if (journalLike(r2) && t.slice(cut).trim().length < 40 && !/\d/.test(t.slice(cut))) { region = r2; body = t.slice(0, cut); extra = t.slice(cut).replace(/^[\s.]+/, ''); } }
  }
  if (journalLike(region)) {
    let head = trimPunct(body.slice(0, region.start));
    if (region.date && !rec.issued) rec.issued = region.date;
    if (region.volume) rec.volume = region.volume;
    if (region.issue) rec.issue = region.issue;
    if (region.pages) rec.pages = region.pages.replace(/\s*[-–—−‐‑]+\s*/g, '-');
    // MLA: "Proceedings, Publisher, 2019, pp. 1-9" has a publisher after the container; a journal never does.
    const items = head.split(/\s*,\s+/);
    if (items.length > 1 && !region.volume && !region.issue && region.pages && !/\d/.test(items[items.length - 1]) && ctx.quoted) {
      rec.container = items[0];
      rec.publisher = items.slice(1).join(', ');
      notes.chapter = true;
      return extra;
    }
    if (!head && !ctx.quoted && rec.title) unsure.add('container');
    rec.container = head;
    notes.journal = true;
    if (!head) delete rec.container;
    return extra;
  }
  // A book, a report or a web page: what is left is the publisher, the site or the newspaper.
  if (region?.date && !rec.issued) rec.issued = region.date;
  const head = trimPunct(region ? t.slice(0, region.start) : t);
  if (!head) return '';
  if (CONF.test(head) && !PUBLISHER.test(head.split(/[,.]\s/).pop())) {
    rec.container = head.replace(/\s*\((?:[A-Za-z]+\.?\s*)?\)$/, '').replace(/\.$/, '');
    notes.chapter = true;
    return '';
  }
  // MLA web: "“Post.” Site Name, 25 Apr. 2013, site.com/…": one name after a quoted title and before a link is the site.
  if (ctx.quoted && rec.url && !rec.doi && !head.includes(',') && !/:\s/.test(head) && head.split(/\s+/).length <= 8 && ((region?.date || rec.issued)?.month || !PUBLISHER.test(head))) {
    rec.container = head.replace(/\.$/, '');
    return '';
  }
  const notesOut = [];
  const temp = { ...rec };
  bookHead(head, temp, notesOut);
  const looksPublisher = PUBLISHER.test(head) || temp.place || /:\s*\S/.test(head) || temp.edition;
  if (looksPublisher || !rec.url && !rec.accessed && (head.includes(',') || /\b(?:Report|No\.)/.test(head))) {
    for (const f of ['edition', 'volume', 'place', 'publisher']) if (temp[f]) rec[f] = temp[f];
    if (!PUBLISHER.test(rec.publisher || '') && !rec.place) unsure.add('publisher');
    return notesOut.join(' ');
  }
  // One short name and no numbers but a year, after a title: a publisher ("routledge", "Verso books"), not a journal.
  if (!rec.url && !rec.doi && !rec.accessed && !ctx.quoted && !((region?.date?.day || rec.issued?.day) && NEWS.test(head)) && (/^\p{Ll}/u.test(head) || rec.issued?.year && !rec.issued.month && !rec.issued.season) && !rec.issued?.literal && shortName(head)) {
    rec.publisher = head.replace(/\.$/, '');
    return '';
  }
  // One name and nothing else: a journal (an article in press), a newspaper, or a website.
  rec.container = head.replace(/\.$/, '');
  if (!rec.url && !rec.doi && !rec.accessed) unsure.add('container');
  return '';
}
const SERIAL = /\b(?:Journal|J|Review|Rev|Quarterly|Annals|Ann|Bulletin|Bull|Letters|Lett|Transactions|Trans|Proceedings|Proc|Magazine|Gazette|Times|News|Post|Herald|Tribune|Science|Nature|Studies|Research|Reports?|Acta|Archives?|Arch|Medicine|Med|Advances|Progress|Frontiers|Communications|Newsletter|Digest|Monthly|Weekly|Daily|Today|Forum|Notes|Record)\b/i;
// A publisher's name standing alone: a few words, no digits, no full stop inside, not a journal's name.
const shortName = (h) => h.length <= 40 && !/\d|[.:;?!]\s/.test(h) && h.split(/\s+/).length <= 4 && !SERIAL.test(h);
// "Title. routledge, 2013": Google Scholar prints the publisher in lower case, so the title's full stop was not seen as its end.
function lowerPublisher(title) {
  const m = new RegExp('^(.{8,}?[^\\s.]{2})\\.\\s+(\\p{Ll}[\\p{L}\\p{M}&\'’-]*(?:\\s[\\p{L}\\p{M}&\'’-]+){0,3})(\\s*[,;]\\s*' + YEAR + '(?:\\s+\\p{L}{3,9}\\.?(?:\\s+\\d{1,2})?)?)?\\.?$', 'u').exec(title);
  if (!m || /^(?:in|and|the|of|a|an|for|with|on|to|by|from|vs|e\.g|i\.e|arxiv|biorxiv|medrxiv|preprint|et)$/i.test(m[2].split(/\s/)[0]) || SERIAL.test(m[2])) return null;
  return { title: m[1], rest: m[2] + (m[3] || '') };
}
// "Place: Publisher; 2005" (Vancouver), "Place, ST, USA: Publisher, 1993" (IEEE): { index, end, place, publisher, year } or null.
const PPY = new RegExp('(?:^|[.;]\\s+)([\\p{Lu}\\p{Script=Han}][\\p{L}\\p{M}\'’.-]*(?:,?\\s+\\(?\\p{Lu}[\\p{L}\\p{M}\'’.-]*\\)?){0,5})\\s?[:：]\\s*([\\p{Lu}\\p{Script=Han}][^:;,()]{1,80}?(?:,\\s*(?:Inc|Ltd|LLC|Co|GmbH)\\.?)?)\\s*[;,]\\s*(' + YEAR + ')(?![\\d/-])', 'u');
function placePubYear(t) {
  const m = PPY.exec(t.slice(0, 600));
  if (!m || /\d/.test(m[1])) return null;
  const pre = m[0].length - m[0].replace(/^[.;]?\s*/, '').length;
  return { index: m.index + pre, end: m.index + m[0].length, place: m[1].replace(/,\s*$/, ''), publisher: m[2].trim().replace(/[.,]+$/, ''), year: +m[3] };
}
function lastSentence(t) {
  let k = -1;
  for (let i = t.length - 2; i > 0; i--) if (t[i] === '.' && t[i + 1] === ' ') { k = i + 1; break; }
  return k;
}
// "J, B., Y, O., RH, B., & R, E.": names the shapes could not read, split at the separators APA and Harvard use.
function looseNames(raw) {
  const s = raw.replace(/\s*\((?:eds?|Eds?)\.?\)\s*$/, '').replace(/[\s.,]+$/, '');
  const out = [];
  for (const piece of s.split(/\s*(?:,\s*&\s*|\s&\s|;\s*|,\s+and\s+|\s+and\s+)\s*/)) {
    const bits = piece.split(/\s*,\s*/).filter(Boolean);
    if (bits.length >= 2 && bits.length % 2 === 0) for (let k = 0; k < bits.length; k += 2) out.push(person(bits[k], bits[k + 1].replace(/^&\s*|\s*&$/g, '')));
    else if (bits.length === 1 && bits[0].length < 60) out.push({ literal: bits[0] });
    else if (bits.length) out.push(person(bits[0], bits.slice(1).join(' ')));
    if (out.length > 200) break;
  }
  return out.filter((p) => (p.family || p.literal || '').length && (p.family || p.literal).length < 80);
}

// Names written in running text ("John D’Agata and Ben Rafoth", "R. F. Subotnik, P. Olszewski-Kubilius, & F. C. Worrell", "Vogelstein B, Kinzler KW").
function namesIn(text) {
  const s = cleanLine(text).replace(/^(?:by\s+)/i, '');
  if (!s) return [];
  let best = null;
  for (const mode of ['init-first', 'direct', 'inv-init', 'vanc', 'inv-full']) {
    const got = readNames(s, mode);
    if (!got) continue;
    const used = got.end >= s.replace(/[\s.,]+$/, '').length - 1 ? 2 : 0;
    const score = got.names.length + used * 3;
    if (!best || score > best.score) best = { ...got, score };
  }
  if (best && best.score >= 3) return best.names;
  return s.length < 120 ? [{ literal: s.replace(/[.,]$/, '') }] : [];
}

// "In R. F. Subotnik (Ed.), Book (pp. 1–9). Publisher.", "in Smith, S.M. (ed.) Book. City: Publisher, pp. 83–95.",
// "In: Vogelstein B, editors. Book. City: Publisher; 2002. p. 93-113.", "In Book, edited by X, 167–95. City: Publisher, 2016.",
// "in Book, J. S. Brake, Ed. City: Publisher, 1994, pp. 55–70.", "Book, edited by X, Publisher, 2000, pp. 24–34." (MLA).
function chapter(t, rec, ctx) {
  const { notes, unsure } = ctx;
  notes.chapter = true;
  let s = t;
  // OSCOLA: "English Private Law (3rd edn, OUP 2013)": the book's facts in a bracket at the end.
  const of = new RegExp('\\s*\\(([^():]{2,80}?\\s(' + YEAR + '))\\)\\s*[.,]?$', 'u').exec(s);
  if (of && /^\s*\S/.test(s.slice(0, of.index))) {
    for (const bit of of[1].split(/\s*,\s*/)) {
      const e = /^(\d+(?:st|nd|rd|th))\s+(?:edn|ed)\.?$/.exec(bit);
      const py = new RegExp('^(.*?)\\s*(' + YEAR + ')$').exec(bit);
      if (e) rec.edition = e[1];
      else if (py) { if (py[1]) rec.publisher = rec.publisher || py[1]; if (!rec.issued) rec.issued = { year: +py[2] }; }
    }
    s = s.slice(0, of.index);
  }
  // Editors first.
  const edMark = /\s*\(\s*(?:eds?|Eds?|editors?)\.?\s*\)\s*,?\s*|\s*,\s*(?:editors?|eds?)\.\s*/y;
  for (let k = 0; k < Math.min(s.length, 600); k++) {
    if (s[k] !== '(' && s[k] !== ',') continue;
    const m = take(edMark, s, k);
    if (!m) continue;
    const names = namesIn(s.slice(0, k));
    if (names.length && !names[0].literal) { rec.editor = names; s = s.slice(m.index + m[0].length); }
    break;
  }
  // Pages: "(pp. 345–359)", ", pp. 83–95", ". p. 93-113", "167–95." (Chicago, after the editors).
  let pages = '', pagesAt = -1, pagesEnd = -1;
  const pm = /(?:\(\s*(?:[^()]*?,\s*)?|[,.;]\s*|\s)(?:pp?\.|pages?)\s*([A-Za-z]{0,3}\d+[A-Za-z]?(?:\s*[-–—−]+\s*[A-Za-z]{0,3}\d+[A-Za-z]?)?)\s*\)?/.exec(s);
  if (pm) { pages = pm[1]; pagesAt = pm.index; pagesEnd = pm.index + pm[0].length; }
  // The book's title ends at the first of these.
  const marks = [];
  const add = (rx) => { const m = rx.exec(s); if (m) marks.push(m.index); };
  add(/\s\((?=[^()]*(?:pp?\.|ed\.|edn|Vol\.))/);
  add(/,\s*(?:edited|ed\.|eds\.|trans(?:lated)?\.?)\s+by\b/i);
  add(/,\s*(?:\p{Lu}\.\s?)+[^,]{1,40}(?:,\s*(?:\p{Lu}\.\s?)+[^,]{1,40})*,?\s*(?:and\s+[^,]{1,40}\s*,?\s*)?Eds?\./u);
  add(/,\s*(?:vol|no)\.\s*\d/i);
  add(new RegExp(';\\s*' + YEAR + '\\b'));
  add(new RegExp(',\\s*(?:\\p{L}{3,9}\\.?\\s+(?:\\d{1,2}(?:[-–]\\d{1,2})?,?\\s+)?)?' + YEAR + '(?=\\s*(?:,\\s*pp?\\.|\\.?$))', 'u'));
  if (pagesAt >= 0) marks.push(pagesAt);
  add(/,\s*[A-Za-z]{0,3}\d+[A-Za-z]?\s*[-–—−]+\s*[A-Za-z]{0,3}\d+[A-Za-z]?\.(?:\s|$)/);
  add(/,\s*(?:\d+(?:st|nd|rd|th)|rev\.?|revised)\s+(?:ed|edn)\b/i);
  // A sentence end followed by "Place: Publisher" or an edition.
  let k = 0;
  for (let n = 0; n < 20; n++) {
    const e = sentenceEnd(s, k, s.length, { look: false });
    if (e < 0) break;
    const after = s.slice(e + 1, e + 120);
    if (/^\s*(?:[\p{Lu}][^.:;]{1,50}:\s*\S|\d+(?:st|nd|rd|th)\s+(?:ed|edn)|(?:\p{Lu}[\p{L}.'-]+\s?){1,4}[;,]\s*\d{4}|\d{4}|pp?\.\s*\d|[A-Z][\p{L}&.' -]{1,60}\.\s*$|$)/u.test(after) || e > 0 && !/\p{L}{2,}\.$/u.test(s.slice(Math.max(0, e - 6), e + 1)) || ctx.quoted === false && /^\s*\p{Lu}/u.test(after) && !CONF.test(s.slice(0, e))) { marks.push(e); break; }
    k = e + 1;
  }
  const end = marks.length ? Math.min(...marks) : s.length;
  let book = s.slice(0, end).trim();
  let after = s.slice(end);
  if (pagesEnd > end) after = s.slice(end, pagesAt) + ' ' + s.slice(pagesEnd);
  else if (pagesAt >= 0 && pagesAt === end) after = s.slice(pagesEnd);
  // IEEE and Chicago give the editors after the book: ", J. S. Brake, Ed." / ", edited by John D’Agata,"
  {
    // "…, edited by A, B, C, and D, 67–83. City: Press": every editor, up to the pages or the end of the sentence.
    const eb = /^\s*,\s*(?:edited|ed\.|eds\.)\s+by\s+/i.exec(after);
    if (eb) {
      const from = eb[0].length;
      const stop = editorsEnd(after, from);
      if (!rec.editor.length) rec.editor = namesIn(after.slice(from, stop));
      after = after.slice(stop);
    }
  }
  after = after.replace(/^\s*,\s*((?:(?:\p{Lu}\.\s?)+[^,]{1,40}?,?\s*(?:and\s+)?)+),?\s*Eds?\./u, (m, names) => { if (!rec.editor.length) rec.editor = namesIn(names); return ''; });
  // Our IEEE adds the place of a conference before the date: "Proc. X, City, Jun. 2020".
  book = book.replace(/\s*\((?:pp?\.|ed\.|edn).*$/, '').replace(/[\s,.;:]+$/, '');
  // Elsevier: "Book Title, Publisher, City, 2009": the publisher, the place and the year follow the book after commas.
  const bpy = new RegExp('^(.{3,}?),\\s*([^,]{2,60}?(?:,\\s*(?:Inc|Ltd|LLC|Co)\\.?)?),\\s*((?:\\p{Lu}[^,\\d]{1,30})(?:,\\s*\\p{Lu}[^,\\d]{1,20}){0,2})(?:,\\s*(' + YEAR + '))?$', 'u').exec(book);
  if (bpy && PUBLISHER.test(bpy[2]) && !CONF.test(bpy[2])) { book = bpy[1]; rec.publisher = rec.publisher || bpy[2].replace(/\.$/, '') ; rec.place = rec.place || bpy[3]; if (!rec.issued && bpy[4]) rec.issued = { year: +bpy[4] }; }
  // Chicago gives the pages right after the editors: "…, edited by X, 167–95. City: Press, 2016."
  if (!pages) { const cp = /^\s*,?\s*([A-Za-z]{0,3}\d+[A-Za-z]?\s*[-–—−]+\s*[A-Za-z]{0,3}\d+[A-Za-z]?)[.,]/.exec(after); if (cp) { pages = cp[1]; after = after.slice(cp[0].length); } }
  const rg = findRegion(after);
  if (rg?.date && !rec.issued) rec.issued = rg.date;
  if (!pages && rg?.pages) pages = rg.pages;
  let head = trimPunct(rg ? after.slice(0, rg.start) : after).replace(/^[\s.,;:]+/, '');
  if (CONF.test(book) && /^[A-Za-z][\w .'-]{1,30}(?:,\s*[A-Za-z][\w .'-]{1,30}){0,3}$/.test(head) && !PUBLISHER.test(head) && !/:/.test(head)) { rec.place = head; head = ''; }
  if (head) {
    const temp = {};
    bookHead(head, temp, []);
    for (const f of ['edition', 'volume', 'place', 'publisher']) if (temp[f]) rec[f] = rec[f] || temp[f];
  }
  if (pages) rec.pages = pages.replace(/\s*[-–—−]+\s*/g, '-');
  rec.container = book;
  if (!book) unsure.add('container');
  return '';
}

// Where a list of editors written out in running text ends: before ", 67–83", ", pp.", ", Publisher" (a word that
// is not a name), or at a full stop that does not follow an initial.
function editorsEnd(s, from) {
  const lim = Math.min(s.length, from + 400);
  for (let k = from; k < lim; k++) {
    const c = s[k];
    if (c === ',' && /^,\s*(?:pp?\.\s*)?[A-Za-z]{0,3}\d/.test(s.slice(k, k + 12))) return k;
    if (c === ',' && new RegExp('^,\\s*(?!and\\s|&)[^,]{1,60},\\s*(?:' + YEAR + '|pp?\\.)').test(s.slice(k, k + 80))) return k;
    if (c === ',' && /^,\s*(?!and\s|&)[^,]{1,60}\b(?:[Pp]ress|Publish\w*|UP|P|Books|Verlag|Inc|Ltd)\b/.test(s.slice(k, k + 70)) && !/^,\s*(?:and\s)?\p{Lu}[\p{L}.'’-]*(?:\s\p{Lu}[\p{L}.'’-]*){0,3},/u.test(s.slice(k, k + 70))) return k;
    if (c === '.' && /\s/.test(s[k + 1] || ' ') && !/(?:^|[\s.-])\p{Lu}$/u.test(s.slice(Math.max(from, k - 3), k))) return k;
  }
  return lim;
}

// ---------- Italics from pasted HTML ----------

function italicsOf(html, most = 20) {
  const out = [];
  const s = String(html || '').slice(0, most > 20 ? 4000000 : 200000);
  const rx = /<(i|em|cite)\b[^>]{0,300}>([^]{0,600}?)<\/\1\s*>|<span\b[^>]{0,300}font-style:\s*italic[^>]{0,300}>([^]{0,600}?)<\/span\s*>/gi;
  let m;
  while ((m = rx.exec(s)) && out.length < most) {
    const text = cleanLine((m[2] ?? m[3] ?? '').replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'"));
    if (text.replace(/[\s\d.,;:()]/g, '').length >= 2) out.push(text);
  }
  return out;
}
function useItalics(html, rec, unsure) {
  const list = Array.isArray(html) ? html : italicsOf(html);
  if (!list.length) return;
  const key = (t) => String(t || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  for (const it of list) {
    const k = key(it.replace(/,?\s*\d+\s*$/, ''));
    if (!k) continue;
    const tk = key(rec.title);
    if (tk && (tk === k || tk.startsWith(k) && k.length > tk.length * 0.6)) {
      // The title is in italics: a whole work (a book, a report, a site's page in APA).
      if (rec.container && !rec.volume && !rec.issue && ['article-journal', 'chapter', 'webpage'].includes(rec.type) && !['chapter'].includes(rec.type)) { if (!rec.publisher) rec.publisher = rec.container; delete rec.container; rec.type = rec.url && !rec.publisher ? 'webpage' : 'book'; }
      unsure.delete('title'); unsure.delete('type');
      continue;
    }
    if (tk && tk.includes(k) && k.length < tk.length) continue;   // a book named inside a title
    const ck = key(rec.container);
    const clean = it.replace(/,?\s*\d+\s*$/, '').replace(/[.,;:]+$/, '').trim();
    if (ck !== k) {
      // The italic words are the journal or the book: they were read as part of the title or the publisher.
      if (tk.endsWith(k) && tk.length > k.length) rec.title = rec.title.slice(0, Math.max(0, rec.title.length - clean.length)).replace(/[\s.,;:]+$/, '');
      rec.container = clean;
      if (rec.publisher && key(rec.publisher) === k) delete rec.publisher;
      if (rec.type === 'book') rec.type = rec.volume || rec.issue || rec.pages ? 'article-journal' : 'chapter';
    }
    unsure.delete('container'); unsure.delete('type');
  }
}

// ---------- Exports ----------

export function parseReference(text, { html } = {}) {
  try {
    const s = typeof text === 'string' ? text : text == null ? '' : String(text);
    if (!s.trim()) return null;
    const got = parseOne(s, html);
    if (!got) return null;
    return got;
  } catch {
    return { record: normalize({ title: cleanLine(text).slice(0, 300) }), unsure: ['title', 'author', 'type'], family: 'other', rest: '' };
  }
}

// ---------- A pasted list ----------

const HEADING = /^\s*(?:\d{1,2}\.?\s+|[IVX]{1,4}\.\s+)?(?:references?(?:\s+(?:list|cited))?|reference list|works cited|works consulted|bibliography|literature cited|literature|sources|sources cited|cited works|citations|notes|endnotes|further reading|selected bibliography|referências|referencias|bibliografía|bibliographie|literaturverzeichnis|literatur|riferimenti bibliografici)\s*:?\s*$/i;
const PAGE_NO = /^\s*(?:page\s+)?\d{1,4}\s*$|^\s*(?:\d{1,4}\s+of\s+\d{1,4}|-\s*\d{1,4}\s*-)\s*$/i;
const LIST_MARK = /^\s*(?:\[\s*(\d{1,4})\s*\]|\(\s*(\d{1,4})\s*\)|(\d{1,4})[.)](?=\s)|([•·▪◦‣∙*–-])(?=\s))\s*/;
const SAME = /^\s*(?:[—–―]{1,3}|-{2,3}|_{2,}|―{1,3})\s*(?:\.|,)?\s*/;
// Does this line start like an entry? An author list or a dash for the same authors, and a year somewhere soon.
const CASE_NAME = /^(?:R\s*\([^)]{1,40}\)|\p{Lu}[\p{L}.'’&-]*(?:\s+[\p{L}.'’&()-]+){0,8}?)\s+v\.?\s+\p{Lu}/u;
function startsEntry(line) {
  const s = line.trim().replace(LIST_MARK, '');
  if (!s) return false;
  if (SAME.test(s)) return true;
  // A case in a law bibliography: "Smith v Jones [2005] UKHL 4", "R (Miller) v Secretary of State …".
  if (CASE_NAME.test(s) && /[([]\d{4}[)\]]/.test(s.slice(0, 200))) return true;
  if (!/^[\p{Lu}\p{Ll}\p{Script=Han}\p{Script=Hangul}]/u.test(s) || /^\p{Ll}/u.test(s) && !/^(?:van|von|de|der|den|del|della|di|da|du|des|la|le|dos|das|ter|ten|al|el|d['’])\s?\S/.test(s)) return false;
  const who = readAuthors(s);
  if (!who) return false;
  if (who.group && !/\(\s*(?:\d{4}|n\.\s?d)/.test(s.slice(0, 140))) return false;
  return who.score >= 4 || who.names.length >= 2 || new RegExp(YEAR).test(s.slice(0, 160)) && who.score >= 1;
}
const endsEntry = (line) => /[.)\]”"]\s*$|\d\s*$|(?:https?:\/\/|doi\.org\/|10\.\d{4,}\/)\S+\s*$/.test(line);

export function splitReferences(text) {
  try { return split(text); } catch { return []; }
}
function split(text) {
  let src = typeof text === 'string' ? text : text == null ? '' : String(text);
  if (src.length > MAX_LIST) src = src.slice(0, MAX_LIST);
  // Lines with their offsets.
  const lines = [];
  const lineRx = /[^\r\n]*(?:\r\n|\r|\n|$)/g;
  let m;
  while ((m = lineRx.exec(src)) && m[0] !== '') {
    const raw = m[0].replace(/[\r\n]+$/, '');
    const lead = raw.length - raw.replace(/^\s+/, '').length;
    const body = raw.trim();
    lines.push({ text: flat(body).replace(/[  -  　\t]/g, ' ').replace(/ {2,}/g, ' '), start: m.index + lead, end: m.index + lead + body.length, blank: !body });
    if (lineRx.lastIndex >= src.length) break;
    if (lines.length > 400000) break;
  }
  // Headings and page numbers are dropped. A heading is only a heading before the first entry.
  let firstReal = lines.findIndex((l) => !l.blank);
  while (firstReal >= 0 && firstReal < lines.length && HEADING.test(lines[firstReal].text)) { lines[firstReal].blank = true; lines[firstReal].skip = true; firstReal = lines.findIndex((l) => !l.blank); }
  for (const l of lines) if (!l.blank && PAGE_NO.test(l.text) && !/^\s*\d{1,4}[.)]\s/.test(l.text)) { l.blank = true; l.page = true; }
  const real = lines.filter((l) => !l.blank);
  if (!real.length) return [];
  // "1 Petitti DB, …", "2 Fauci AS, …": a bare number and a space, only when the numbers run 1, 2, 3 … with none missed.
  let bareStarts = null;
  if (!real.some((l) => LIST_MARK.test(l.text) && !/^\s*[•·▪◦‣∙*–-]/.test(l.text))) {
    let want = 1;
    const hits = real.map((l) => { const b = /^(\d{1,3})\s+(?=[\p{Lu}\p{Script=Han}])/u.exec(l.text); if (b && +b[1] === want) { want++; return b; } return null; });
    if (want > 2 && hits[0]) {
      bareStarts = hits.map((b, i) => {
        if (!b) return false;
        const l = real[i];
        const raw = /^\d{1,3}\s+/.exec(src.slice(l.start, l.start + 12));
        l.text = l.text.slice(b[0].length); l.start += raw ? raw[0].length : b[0].length; l.bare = +b[1];
        return true;
      });
    }
  }
  // Numbered lists: "[1]", "1.", "(1)". The numbers must mostly count up.
  const marks = real.map((l) => { const mm = LIST_MARK.exec(l.text); return mm ? { n: +(mm[1] || mm[2] || mm[3] || 0), bullet: !!mm[4], kind: mm[1] ? 'b' : mm[2] ? 'p' : mm[3] ? 'd' : 'u' } : null; });
  const kinds = {};
  for (const mk of marks) if (mk) kinds[mk.kind] = (kinds[mk.kind] || 0) + 1;
  const kind = Object.keys(kinds).sort((a, b) => kinds[b] - kinds[a])[0];
  let starts = bareStarts;
  if (!starts && kind && kinds[kind] >= 2 || kind && kinds[kind] === 1 && real.length === 1) {
    let lastN = 0, ok = 0, bad = 0;
    const flags = marks.map((mk) => {
      if (!mk || mk.kind !== kind) return false;
      if (mk.bullet) return true;
      if (mk.n === lastN + 1 || lastN === 0 && mk.n <= 3 || mk.n > lastN && mk.n - lastN < 4) { lastN = mk.n; ok++; return true; }
      bad++;
      return false;
    });
    if (ok >= Math.max(1, bad * 2) && (marks[0] && marks[0].kind === kind || real.length > 3 && ok >= real.length / 3)) starts = flags.map((f, i) => f || i > 0 && !marks[i] && endsEntry(real[i - 1].text) && /[.)\]”"]\s*$/.test(real[i - 1].text) && startsEntry(real[i].text) && new RegExp(YEAR).test(real[i].text));
  }
  // Blank lines between entries, when every block looks like one entry.
  const blocks = [];
  {
    let cur = [];
    for (const l of lines) { if (l.blank && !l.page) { if (cur.length) blocks.push(cur); cur = []; } else if (!l.blank) cur.push(l); }
    if (cur.length) blocks.push(cur);
  }
  if (!starts && blocks.length >= 2 && blocks.every((b) => b.length <= 12) && !blocks.some((b) => b.slice(1).some((l, i) => startsEntry(l.text) && endsEntry(b[i].text) && /[.)\]”"]\s*$/.test(b[i].text)))) {
    starts = real.map((l) => blocks.some((b) => b[0] === l));
  }
  if (!starts) {
    starts = real.map((l, i) => i === 0 || (startsEntry(l.text) && (endsEntry(real[i - 1].text) || /^\s*(?:\[\s*\d|\(\s*\d|\d{1,3}[.)]\s)/.test(l.text))) || SAME.test(l.text));
    // A line that begins a new block after a blank line, and looks like an entry, starts one too.
    for (let i = 1; i < real.length; i++) if (!starts[i] && lines[lines.indexOf(real[i]) - 1]?.blank && !lines[lines.indexOf(real[i]) - 1]?.page && startsEntry(real[i].text)) starts[i] = true;
  }
  const out = [];
  let cur = null;
  const flush = () => { if (cur) { out.push(cur); cur = null; } };
  real.forEach((l, i) => {
    if (starts[i] || !cur) {
      flush();
      const mm = LIST_MARK.exec(l.text);
      const num = l.bare || (mm && (mm[1] || mm[2] || mm[3]) ? +(mm[1] || mm[2] || mm[3]) : null);
      cur = { parts: [l.text], start: l.start, end: l.end, number: num };
    } else { cur.parts.push(l.text); cur.end = l.end; }
  });
  flush();
  const items = [];
  for (const e of out.slice(0, MAX_ENTRIES)) {
    let joined = '';
    for (const p of e.parts) {
      if (!joined) { joined = p; continue; }
      // A word broken across the line end: "Help-" + "ing". A web address broken at a slash.
      if (/\p{Ll}-$/u.test(joined) && /^\p{Ll}/u.test(p)) joined = joined.slice(0, -1) + p;
      else if (/(?:https?:\/\/|doi\.org\/|10\.\d{4,}\/)\S*[/._-]$/.test(joined) && /^[\w%./-]+$/.test(p.split(' ')[0])) joined += p;
      else joined += ' ' + p;
    }
    let textOut = joined.replace(LIST_MARK, '').trim();
    // Two author-date entries run together on one line (a PDF can join them): "…1272–1278. Walker, M. P. (2009). …".
    let from = e.start;
    if (e.number == null) {
      for (const cut of glued(textOut)) {
        const head = textOut.slice(0, cut).trim(), tail = textOut.slice(cut).trim();
        const at = src.slice(from, e.end).indexOf(tail.slice(0, 24));
        if (at < 0) break;
        let end = from + at;
        while (end > from && /\s/.test(src[end - 1])) end--;
        items.push({ text: head, start: from, end });
        from += at; textOut = tail;
      }
    }
    const item = { text: textOut, start: from, end: e.end };
    if (e.number != null) item.number = e.number;
    items.push(item);
  }
  // "———. (2010b)": the same authors as the entry before.
  for (let i = 1; i < items.length; i++) {
    const it = items[i];
    const mm = SAME.exec(it.text);
    if (!mm || !/\S/.test(it.text.slice(mm[0].length))) continue;
    const prev = cleanLine(items[i - 1].text).replace(MARKER, '');
    const who = readAuthors(prev);
    if (!who) continue;
    let names = prev.slice(0, who.end).trim();
    const restText = it.text.slice(mm[0].length).trim();
    // The dash keeps its own full stop or comma: "———. 2001." becomes "Hall, Stuart. 2001."
    const mark = /[.,]/.exec(mm[0]);
    // "———, and Lena Ross." stands for the first author only.
    if (mark?.[0] === ',' && /^(?:&|and)\s/.test(restText)) { const one = /^[^,]+,\s*[^,(]+/.exec(names); if (one) names = one[0].trim(); }
    if (mark) names = (mark[0] === ',' ? names.replace(/,$/, '') : names.replace(/[.,]$/, '')) + mark[0];
    else if (!/^[(\d]/.test(restText) && !/[.,]$/.test(names)) names += '.';
    it.text = names + ' ' + restText;
    it.sameAs = i - 1;
  }
  return items;
}

// Where a second entry starts inside one: after an entry's end (pages, a link, a closing bracket), an inverted
// name with initials and, soon after, a year in brackets; the part before must have its own year. Offsets, in order.
const GLUE = /(?<=\d\.|\)\.|\/[\w.%-]+)\s+(?=\p{Lu}[\p{L}\p{M}'’-]+(?:[ -]\p{Lu}[\p{L}\p{M}'’-]+)?,\s(?:\p{Lu}\.\s?){1,4}(?:,\s(?:&\s)?\p{Lu}|\s?&\s|\s?\(\s*(?:\d{4}|n\.\s?d)))/gu;
function glued(t) {
  const cuts = [];
  if (t.length < 60 || t.length > 5000) return cuts;
  let last = 0, m;
  GLUE.lastIndex = 0;
  while ((m = GLUE.exec(t)) && cuts.length < 20) {
    const k = m.index;
    const before = t.slice(last, k), after = t.slice(k, k + 260);
    if (new RegExp('\\(\\s*' + YEAR + '[a-z]?\\s*\\)|\\(n\\.\\s?d\\.\\)').test(before) && new RegExp('^\\s*[^()]{3,200}?\\(\\s*(?:' + YEAR + '[a-z]?|n\\.\\s?d\\.)\\s*\\)').test(after)) { cuts.push(k); last = k; }
  }
  return cuts;
}

// Does pasted text look like one or more plain references (and not BibTeX, RIS, CSL-JSON or ordinary prose)?
export function looksLikeReferences(text) {
  try {
    const s = typeof text === 'string' ? text : '';
    if (!s.trim() || /^\s*[[{]/.test(s) || /^\s*@\s*[A-Za-z]+\s*[{(]/m.test(s) || /^\s*TY\s{1,2}-/m.test(s)) return false;
    if (/[\u0000-\u0008\u000e-\u001f]/.test(s.slice(0, 2000))) return false;
    const items = splitReferences(s.slice(0, 400000)).slice(0, 200);
    if (!items.length) return false;
    let good = 0;
    for (const it of items) {
      const t = it.text;
      if (t.length < 15 || t.length > 3000) continue;
      let score = 0;
      if (new RegExp('\\b' + YEAR + '[a-z]?\\b|\\bn\\.\\s?d\\.|\\bin press\\b', 'i').test(t)) score++;
      if (readAuthors(cleanLine(t).replace(MARKER, ''))?.score >= 3) score++;
      if (/\b10\.\d{4,9}\/|https?:\/\/|\bpp?\.\s*\d|\b\d+\s*\(\d+\)|\bvol\.\s*\d|[“"‘][^”"’]{4,}[”"’]|\b(?:Press|Publishers?|University|Journal|Proceedings|Review)\b|\d+\s*[-–]\s*\d+/.test(t)) score++;
      if (/^[^.]{0,200}\.\s/.test(t) && t.split(/\s+/).length < 120) score++;
      if (score >= 3) good++;
    }
    return good >= Math.max(1, Math.ceil(items.length * 0.5));
  } catch { return false; }
}

// For the import box: every entry read, and the ones that could not be.
// html: the same list as pasted HTML; each entry uses only the italics that fall inside it.
export function parseReferences(text, { html } = {}) {
  const records = [], unsure = [], skipped = [];
  const italics = html ? italicsOf(html, 20000) : [];
  let next = 0;
  for (const item of splitReferences(text)) {
    // Italics come in the same order as the entries, so look only a little way ahead.
    const flat = item.text.replace(/\s+/g, ' ');
    const mine = [];
    for (let k = next; k < Math.min(italics.length, next + 40) && mine.length < 20; k++) if (flat.includes(italics[k])) { mine.push(italics[k]); next = k + 1; }
    const got = parseReference(item.text, mine.length ? { html: mine } : {});
    if (!got || (!got.record.title && !got.record.author.length && !got.record.editor.length)) { skipped.push({ text: item.text.slice(0, 200), why: 'No author or title could be found' }); continue; }
    const r = got.record;
    if (!r.author.length && !r.editor.length && !r.issued && !r.doi && !r.url && !r.container && !r.publisher) { skipped.push({ text: item.text.slice(0, 200), why: 'No author, year or source: this doesn’t read as a reference' }); continue; }
    records.push(got.record);
    unsure.push(got.unsure);
  }
  return { records, unsure, skipped };
}
