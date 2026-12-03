// Reads an existing resume (PDF, Word, text, Markdown or JSON Resume) into
// the resume model, so people can start from what they have instead of
// retyping it. Parsing a resume is guesswork: the builder shows the result
// for checking, and this file aims to get the common layouts right, not all.
//
// Everything is plain functions over lines of text, so it runs the same in
// Node tests and the browser. Each line is { text, b, size, x, gap, bullet,
// heading } where only `text` is required.
import { normalize, parseDate, SECTIONS } from './resume-model.js';

// ---------- Headings ----------

const HEADINGS = {
  summary: ['summary', 'professional summary', 'career summary', 'profile', 'professional profile', 'about', 'about me', 'objective', 'career objective', 'overview', 'personal statement', 'introduction'],
  work: ['experience', 'work experience', 'professional experience', 'relevant experience', 'employment', 'employment history', 'work history', 'career history', 'professional history', 'experience highlights', 'positions'],
  education: ['education', 'academic background', 'education and training', 'academics', 'qualifications', 'academic qualifications', 'education & training'],
  skills: ['skills', 'technical skills', 'key skills', 'core skills', 'core competencies', 'competencies', 'skills and tools', 'skills & tools', 'expertise', 'areas of expertise', 'technologies', 'tools', 'tech stack', 'skills summary', 'skills and abilities'],
  projects: ['projects', 'selected projects', 'personal projects', 'key projects', 'side projects', 'portfolio', 'open source'],
  certificates: ['certifications', 'certificates', 'certification', 'licenses', 'licenses and certifications', 'licenses & certifications', 'certifications and licenses', 'courses', 'training', 'professional development'],
  awards: ['awards', 'honors', 'honours', 'awards and honors', 'awards & honors', 'honors and awards', 'achievements', 'accomplishments'],
  publications: ['publications', 'papers', 'research', 'selected publications', 'research and publications'],
  volunteer: ['volunteer', 'volunteering', 'volunteer experience', 'volunteer work', 'community', 'community involvement', 'leadership and volunteering', 'leadership'],
  languages: ['languages', 'language skills', 'spoken languages'],
  interests: ['interests', 'hobbies', 'hobbies and interests', 'personal interests', 'activities'],
  references: ['references', 'referees'],
};
const HEADING_KEY = new Map(Object.entries(HEADINGS).flatMap(([key, names]) => names.map((n) => [n, key])));
const unspace = (t) => /^(?:\S{1,2} )+\S{1,2}$/.test(t.trim()) ? t.replace(/ /g, '') : t;
const squash = (t) => unspace(t).toLowerCase().replace(/[:：]$/, '').replace(/\s+/g, ' ').replace(/[^a-z& ]/g, '').trim();

// Which section a line opens, if it is a heading: a known name, or a short
// styled line that looks like one (all capitals, bold, bigger, or a Word heading).
export function headingOf(line, bodySize = 0) {
  const text = unspace(line.text.trim());
  if (!text || text.length > 48 || line.bullet) return null;
  const key = HEADING_KEY.get(squash(text));
  const words = text.split(/\s+/).length;
  const caps = /[A-Z]/.test(text) && text === text.toUpperCase() && !/\d{3}/.test(text);
  const styled = line.heading || caps || (line.b && line.size && bodySize && line.size > bodySize * 1.05);
  if (key && (styled || line.b || /:$/.test(text) || words <= 3)) return { key, title: text.replace(/:$/, ''), strong: !!styled };
  const strongStyle = line.heading || (line.size && bodySize && line.size > bodySize * 1.08) || (caps && line.b && text.length >= 4);
  if (strongStyle && words <= 4 && !/[@|•·,]|\d/.test(text) && /[a-z]/i.test(text) && !DEGREE.test(text)) return { key: 'custom', title: titleCase(text.replace(/:$/, '')) };
  return null;
}
const titleCase = (t) => t === t.toUpperCase() ? t.toLowerCase().replace(/(^|\s)(\p{L})/gu, (m, s, c) => s + c.toUpperCase()).replace(/\b(And|Of|The|In|For)\b/g, (w) => w.toLowerCase()) : t;

// ---------- Dates ----------

const MON = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?';
const ONE = '(?:' + MON + '\\s*,?\\s*\'?\\d{2,4}|(?:0?[1-9]|1[0-2])[/.-](?:19|20)\\d{2}|(?:19|20)\\d{2}[/.-](?:0?[1-9]|1[0-2])|(?:19|20)\\d{2}|(?:spring|summer|fall|autumn|winter)\\s+(?:19|20)\\d{2})';
const END = '(?:' + ONE + '|present|current|now|today|ongoing|date)';
const RANGE = new RegExp('(' + ONE + ')\\s*(?:-|–|—|to|until|\\u2192)\\s*(' + END + ')', 'i');
const SINGLE = new RegExp('(?:^|[\\s(|,•·])(' + ONE + ')(?=$|[\\s)|,•·])', 'i');
const SEASON = { spring: '03', summer: '06', fall: '09', autumn: '09', winter: '12' };
const isoOf = (t) => {
  const s = t.trim().replace(/\s*,\s*/, ' ');
  const season = s.match(/^(spring|summer|fall|autumn|winter)\s+(\d{4})$/i);
  if (season) return season[2] + '-' + SEASON[season[1].toLowerCase()];
  const ym = s.match(/^((?:19|20)\d{2})[/.-](\d{1,2})$/);
  if (ym) return ym[1] + '-' + ym[2].padStart(2, '0');
  return parseDate(s.replace(/\.(?=\s)/, ''));
};

// Finds a date or date range in a line. Returns the dates as ISO strings and
// the line with the dates (and the separators around them) taken out.
export function findDates(text) {
  let m = text.match(RANGE);
  if (m) return { start: isoOf(m[1]), end: /present|current|now|today|ongoing|date/i.test(m[2]) ? '' : isoOf(m[2]), rest: cut(text, m.index, m[0].length), range: true };
  m = text.match(SINGLE);
  if (m) { const at = m.index + m[0].indexOf(m[1]); return { start: isoOf(m[1]), end: null, rest: cut(text, at, m[1].length), range: false }; }
  return null;
}
const cut = (text, at, length) => tidy(text.slice(0, at) + ' ' + text.slice(at + length));
const tidy = (t) => t.replace(/\(\s*\)/g, ' ').replace(/[^\S\t]+/g, ' ').replace(/ ?\t ?/g, '\t').replace(/^[\s,|•·–—:-]+|[\s,|•·–—:(-]+$/g, '').trim();

// ---------- Contact details ----------

const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/;
const PHONE = /(?:\+?\d[\d\s().-]{7,}\d)/;
const URL_RE = /(?:https?:\/\/)?(?:www\.)?[\w-]+(?:\.[\w-]+)*\.(?:com|org|net|io|dev|me|co|ai|app|info|xyz|tech|design|page|site|us|uk|in|ca|de|fr|au|eu|example)(?:\/[^\s|,;•·]*)?/i;
const NETWORKS = [['LinkedIn', /linkedin\.com/i], ['GitHub', /github\.com/i], ['GitLab', /gitlab\.com/i], ['Behance', /behance\.net/i], ['Dribbble', /dribbble\.com/i], ['X', /(?:twitter|x)\.com/i], ['Stack Overflow', /stackoverflow\.com/i], ['Medium', /medium\.com/i]];
const CAPWORDS = "\\p{Lu}[\\p{L}.'-]*(?:\\s(?:de|da|do|del|la|le|on|upon|am)?\\s?\\p{Lu}[\\p{L}.'-]*){0,3}";
const PLACE = new RegExp('^' + CAPWORDS + ',\\s*(?:[A-Z]{2,3}|' + CAPWORDS + ')(?:,\\s*(?:[A-Z]{2,3}|' + CAPWORDS + '))?$', 'u');

export function parseContact(lines) {
  const basics = { email: '', phone: '', url: '', location: { city: '', region: '', countryCode: '' }, profiles: [] };
  const rest = [];
  for (const raw of lines) {
    for (let piece of raw.split(/\s*(?:\||•|·|\t|•|;|\s{3,}|(?:^|\s)[-–—](?=\s))\s*/)) {
      piece = piece.replace(/^(?:e-?mail|phone|tel|mobile|cell|web(?:site)?|linkedin|github|address|location)\s*:\s*/i, '').trim();
      if (!piece) continue;
      const email = piece.match(EMAIL);
      if (email) { if (!basics.email) basics.email = email[0]; piece = tidy(piece.replace(email[0], '')); if (!piece) continue; }
      const url = piece.match(URL_RE);
      if (url && !EMAIL.test(piece)) {
        const href = url[0].replace(/[.)]+$/, '');
        const network = NETWORKS.find(([, re]) => re.test(href));
        if (network) basics.profiles.push({ network: network[0], username: '', url: /^https?:/i.test(href) ? href : 'https://' + href.replace(/^www\./i, '') });
        else if (!basics.url) basics.url = /^https?:/i.test(href) ? href : 'https://' + href.replace(/^www\./i, '');
        piece = tidy(piece.replace(url[0], '')); if (!piece) continue;
      }
      const phone = piece.match(PHONE);
      if (phone && phone[0].replace(/\D/g, '').length >= 8 && !/^(?:19|20)\d{2}\s*[-–]\s*(?:19|20)\d{2}$/.test(phone[0].trim())) { if (!basics.phone) basics.phone = phone[0].trim(); piece = tidy(piece.replace(phone[0], '')); if (!piece) continue; }
      if (!basics.location.city && (PLACE.test(piece) || /^(remote|hybrid)$/i.test(piece))) {
        const [city, region = '', country = ''] = piece.split(/\s*,\s*/);
        basics.location = { city, region, countryCode: country };
        continue;
      }
      rest.push(piece);
    }
  }
  return { basics, rest };
}

// ---------- Lines from each kind of file ----------

const BULLET = /^\s*([•◦▪▫‣⁃∙●○■□▶►➢➤✓✔❖·*>–—-])\s*(?=\S)/;
const LIGATURES = { 'ﬀ': 'ff', 'ﬁ': 'fi', 'ﬂ': 'fl', 'ﬃ': 'ffi', 'ﬄ': 'ffl', 'ﬅ': 'st', 'ﬆ': 'st' };
export const cleanText = (t) => String(t || '').replace(/[ﬀ-ﬆ]/g, (c) => LIGATURES[c] || c).replace(/[   ]/g, ' ').replace(/[​-‍⁠﻿­]/g, '').replace(/[ \t]+$/g, '');

function bulletOf(line) {
  const m = line.text.match(BULLET);
  // A hyphen or dash only counts with a space after it; otherwise "-5%" would.
  if (!m || (/[–—*>-]/.test(m[1]) && !/^\s*[–—*>-]\s/.test(line.text))) return line;
  return { ...line, text: line.text.slice(m[0].length), bullet: true };
}

export function linesFromText(text) {
  const out = [];
  let gap = 0;
  for (const raw of cleanText(text).split(/\r?\n/)) {
    let t = raw.replace(/\s+$/, '');
    if (!t.trim()) { gap++; continue; }
    let heading = false;
    // Markdown: headings, bold-only lines, list markers, links.
    const h = t.match(/^\s{0,3}(#{1,6})\s+(.*?)\s*#*$/);
    if (h) { t = h[2]; heading = h[1].length >= 2; }
    const bold = /^\s*(\*\*|__)(.+)\1\s*$/.test(t);
    t = t.replace(/\[([^\]]+)\]\((https?:[^)]+|mailto:[^)]+)\)/g, (m, label, href) => /^mailto:/.test(href) || label.includes(href.replace(/^https?:\/\//, '')) ? label : label + ' ' + href)
      .replace(/(\*\*|__)(.+?)\1/g, '$2').replace(/(^|\W)[*_](\S[^*_]*?)[*_](?=\W|$)/g, '$1$2').replace(/\\([\\`*_[\]#|])/g, '$1').replace(/^\s*\d{1,2}[.)]\s+/, '• ');
    out.push(bulletOf({ text: t.trim(), gap, heading: heading || (!!h && h[1].length === 1 && out.length > 0), b: bold || !!h, name: !!h && h[1].length === 1 && out.length === 0 }));
    gap = 0;
  }
  return out;
}

// Word blocks (see docx-read.js) → lines.
export function linesFromBlocks(blocks) {
  const plain = (runs) => (runs || []).map((r) => r.text).join('');
  const out = [];
  for (const b of blocks) {
    if (b.t === 'table') { for (const row of b.rows) out.push(bulletOf({ text: cleanText(row.map((cell) => plain(cell)).filter(Boolean).join('\t')) })); continue; }
    if (!['h', 'p', 'li', 'quote'].includes(b.t)) continue;
    for (const part of cleanText(plain(b.runs)).split('\n')) {
      if (!part.trim()) continue;
      const allBold = (b.runs || []).filter((r) => r.text.trim()).every((r) => r.b);
      const line = { text: part.trim(), heading: b.t === 'h', b: b.t === 'h' || allBold, size: b.size || 0, lead: (b.runs || []).find((r) => r.text.trim())?.b ? plain((b.runs || []).filter((r, i, all) => all.slice(0, i + 1).every((x) => x.b || !x.text.trim()))).trim() : '' };
      out.push(b.t === 'li' ? { ...line, bullet: true } : bulletOf(line));
    }
  }
  return out;
}

// PDF pages from pdf-extract.js → lines in reading order. A two-column page
// is read one column at a time; the gap between pieces of one line becomes a
// tab, so a date pushed to the right edge stays apart from the title.
export function linesFromPages(pages) {
  const out = [];
  for (const [n, page] of pages.entries()) {
    const columns = splitColumns(page);
    for (const col of columns) {
      let prev = null;
      // Where full lines end: most long lines reach it, a stray wide one doesn't count.
      const rights = col.filter((ps) => ps.reduce((n, p) => n + p.text.length, 0) >= 30).map((ps) => Math.max(...ps.map((p) => p.x + p.width))).sort((a, b) => a - b);
      const colRight = rights.length ? rights[Math.floor(rights.length * 0.8)] : Math.max(...col.map((ps) => Math.max(...ps.map((p) => p.x + p.width))));
      for (const piecesOfLine of col) {
        const text = cleanText(piecesOfLine.map((p) => p.text).join('\t')).trim();
        if (!text) continue;
        const first = piecesOfLine[0];
        const size = Math.max(...piecesOfLine.map((p) => p.size));
        const last = piecesOfLine[piecesOfLine.length - 1];
        const line = bulletOf({ text, size, b: piecesOfLine.every((p) => p.b), x: first.x, y: first.y, right: Math.max(...piecesOfLine.map((p) => p.x + p.width)), leftRight: first.x + first.width, lastX: last.x, page: n, colRight, gap: prev ? (first.y - prev.y) / Math.max(size, 1) : 9, lead: first.lead });
        out.push(line);
        prev = line;
      }
    }
  }
  return joinWrapped(out);
}

// A line of spans → pieces wherever the gap is wider than a few spaces.
function piecesOf(line) {
  const pieces = [];
  for (const s of line.spans) {
    if (!s.text.trim() || s.hidden) continue;
    const last = pieces[pieces.length - 1];
    const gap = last ? s.x - (last.x + last.width) : 0;
    if (last && gap < Math.max(s.size * 1.6, 10)) {
      last.text += (gap > s.size * 0.12 && !/\s$/.test(last.text) ? ' ' : '') + s.text;
      last.width = s.x + s.width - last.x; last.b = last.b && (s.b || !s.text.trim());
    } else pieces.push({ text: s.text, x: s.x, y: line.y, width: s.width, size: s.size, b: s.b, lead: s.b ? s.text.trim() : '' });
  }
  return pieces;
}

// Finds a vertical gutter that splits most of a page into two columns.
// Returns [lines] (one column) or [top, left, right] in reading order.
export function splitColumns(page) {
  const rows = page.lines.filter((l) => !l.angle).map(piecesOf).filter((p) => p.length);
  const all = rows.flat();
  if (all.length < 8) return [rows];
  const W = page.width || 612;
  let best = null;
  for (let x = W * 0.2; x <= W * 0.72; x += 3) {
    let crossing = 0, left = 0;
    const rightStarts = [], leftStarts = [];
    for (const p of all) {
      if (p.x < x - 2 && p.x + p.width > x + 2) crossing++;
      else if (p.x + p.width <= x + 2) { left++; leftStarts.push(Math.round(p.x)); }
      else rightStarts.push(Math.round(p.x));
    }
    const right = rightStarts.length;
    if (left < all.length * 0.15 || right < all.length * 0.15 || crossing > Math.max(3, all.length * 0.1)) continue;
    // Both sides need real text, not just dates pushed to the right edge,
    // and a shared left edge (give or take an indent).
    const sideOf = (p) => p.x + p.width <= x + 2 ? 'l' : p.x >= x - 2 ? 'r' : '';
    const long = (side) => { const ps = all.filter((p) => sideOf(p) === side); return ps.filter((p) => p.text.length >= 20 && !/(?:19|20)\d{2}/.test(p.text)).length / ps.length; };
    const edge = (starts) => { const min = Math.min(...starts); return starts.filter((v) => v <= min + 40).length / starts.length; };
    if (long('l') < 0.2 || long('r') < 0.2 || edge(rightStarts) < 0.5 || edge(leftStarts) < 0.5) continue;
    const score = Math.min(left, right) - crossing * 4;
    if (!best || score > best.score) best = { x, score };
  }
  if (!best) return [rows];
  const top = [], left = [], right = [];
  // The columns start at the first row with a section heading in it, or
  // failing that, the first row with text on both sides.
  const headRow = rows.findIndex((ps) => ps.some((p) => HEADING_KEY.has(squash(p.text))));
  const firstSplit = headRow >= 0 ? headRow : rows.findIndex((ps) => ps.every((p) => p.x + p.width <= best.x + 2 || p.x >= best.x - 2) && ps.some((p) => p.x >= best.x - 2));
  rows.forEach((ps, i) => {
    const crosses = ps.some((p) => p.x < best.x - 2 && p.x + p.width > best.x + 2);
    // Everything above the first row that has both columns is a header.
    if ((crosses && firstSplit < 0) || i < firstSplit) { top.push(ps); return; }
    const l = ps.filter((p) => p.x + p.width <= best.x + 2 || (p.x < best.x - 2 && p.x + p.width > best.x + 2)), r = ps.filter((p) => !l.includes(p));
    if (l.length) left.push(l);
    if (r.length) right.push(r);
  });
  // The column with the name (the biggest text near its top) is read first.
  const lead = (col) => Math.max(0, ...col.slice(0, 3).flat().map((p) => p.size));
  const sides = lead(right) > lead(left) * 1.3 ? [right, left] : [left, right];
  return [top, ...sides].filter((c) => c.length);
}

// Joins lines that a PDF wrapped: a bullet's hanging lines, and a paragraph's.
function joinWrapped(lines) {
  const out = [];
  for (const line of lines) {
    const prev = out[out.length - 1];
    const sameBlock = prev && prev.page === line.page && line.gap > 0 && line.gap < 1.75 && !line.bullet && Math.abs((prev.size || 0) - (line.size || 0)) < 0.6 && !line.text.includes('\t') && !prev.text.includes('\t');
    const full = prev && prev.right >= prev.colRight - Math.max(prev.size * 8, 60);
    const hanging = sameBlock && full && prev.bullet && line.x > (prev.x || 0) + 2;
    const wrapped = sameBlock && full && !prev.bullet && Math.abs(line.x - prev.x) < 2 && prev.b === line.b && (prev.right - prev.x) > 0 && /[a-z,;(&-]$/i.test(prev.text) && (/^[a-z(]/.test(line.text) || /[,;(&-]$/.test(prev.text) || prev.text.length > 60);
    // "Senior Designer, Northwind <tab> 2021 – Present" wrapped before its tab.
    const beforeTab = prev && prev.page === line.page && line.gap > 0 && line.gap < 1.75 && !line.bullet && !prev.bullet && prev.text.includes('\t') && !line.text.includes('\t')
      && Math.abs(line.x - prev.x) < 2 && Math.abs((prev.size || 0) - (line.size || 0)) < 0.3 && prev.leftRight > prev.lastX - prev.size * 12;
    if (beforeTab) { const at = prev.text.indexOf('\t'); prev.text = prev.text.slice(0, at) + ' ' + line.text + prev.text.slice(at); prev.y = line.y; prev.leftRight = 0; continue; }
    if (hanging || wrapped) { prev.text += (/-$/.test(prev.text) && /^[a-z]/.test(line.text) && !/\s-$/.test(prev.text) ? '' : ' ') + line.text; prev.right = line.right; prev.y = line.y; continue; }
    out.push({ ...line });
  }
  return out;
}

// ---------- Lines → resume ----------

const ROLE = /\b(engineer|developer|designer|manager|director|analyst|scientist|consultant|specialist|coordinator|assistant|associate|intern|lead|head|officer|architect|administrator|executive|president|founder|co-founder|owner|teacher|tutor|nurse|accountant|editor|writer|researcher|technician|representative|supervisor|advisor|adviser|strategist|producer|programmer|vp|cto|ceo|cfo|coo|partner|principal|fellow|instructor|professor|lecturer|clerk|agent|recruiter|operator|contractor|freelancer?|volunteer|chair|member|trainee|apprentice|marketer|owner|planner|buyer|chef|pharmacist|therapist|counsel|attorney|lawyer|paralegal)\b/i;
const DEGREE = /\b(b\.?\s?a|b\.?\s?s\.?c?|b\.?\s?eng|b\.?\s?tech|b\.?\s?e|b\.?\s?com|bba|m\.?\s?a|m\.?\s?s\.?c?|m\.?\s?eng|m\.?\s?tech|mba|m\.?\s?phil|ph\.?\s?d|d\.?\s?phil|ed\.?d|j\.?d|m\.?d|ll\.?[bm]|a\.?a\.?s?|bachelor'?s?|master'?s?|doctor(?:ate)?|diploma|associate'?s?|certificate|high school|ged|a-levels?|gcse|hnd)\b\.?/i;
const SCHOOL = /\b(university|college|school|institute|academy|polytechnic|conservatory|universit[éeà]|hochschule|iit|mit)\b/i;
const SPLIT = /\s*(?:\t|\s\|\s|\s[–—]\s|\s-\s|,\s(?=[A-Z])|\sat\s|\s@\s|·|•)\s*/;
const SPLIT_SCHOOL = /\s*(?:\t|\s\|\s|\s[–—]\s|\s-\s|,\s(?=[A-Z])|·|•)\s*/;
// A degree or a job title with a comma ("B.A., Design") is not a place.
const LOCATIONISH = (t) => /^(remote|hybrid|on-?site)$/i.test(t) || (PLACE.test(t) && !DEGREE.test(t) && !ROLE.test(t));

export function parseResume(input) {
  const lines = input.map((l) => ({ ...l, text: cleanText(l.text).trim() })).filter((l) => l.text);
  const sizes = lines.filter((l) => l.size).map((l) => l.size).sort((a, b) => a - b);
  const body = sizes.length ? sizes[Math.floor(sizes.length / 2)] : 0;

  // Split into the header and sections.
  const sections = [];
  const header = [];
  for (let line of lines) {
    // A heading set in the left margin shares its line with the first content.
    const tab = line.text.indexOf('\t');
    if (tab > 0 && !line.bullet) {
      const lead = headingOf({ ...line, text: line.text.slice(0, tab), b: true }, body);
      if (lead && lead.key !== 'custom') {
        if (sections.length || header.length) sections.push({ ...lead, lines: [] });
        line = { ...line, text: line.text.slice(tab + 1), margin: true };
      }
    }
    let h = headingOf(line, body);
    // A second "Tools" in bold inside Skills is a group, not a new section.
    if (h && h.key !== 'custom' && !h.strong && sections.some((x) => x.key === h.key)) h = null;
    // Made-up headings only count once the known ones have started.
    if (h && h.key === 'custom' && !sections.length) h = null;
    if (h && (sections.length || header.length)) { sections.push({ ...h, lines: [] }); continue; }
    (sections.length ? sections[sections.length - 1].lines : header).push(line);
  }

  const resume = { basics: { name: '', label: '', summary: '', profiles: [] }, meta: { whitewash: { custom: [], titles: {} } } };
  // Header: the name is the first line that isn't contact details; the next
  // short line that isn't contact details is the job title.
  const headerText = header.map((l) => l.text);
  const { basics, rest } = parseContact(headerText);
  Object.assign(resume.basics, basics);
  const loose = rest.filter((t) => !/^(curriculum vitae|resume|résumé|cv)$/i.test(t));
  const nameAt = header.findIndex((l) => l.name || (l.size && l.size >= body * 1.4));
  const nameText = nameAt >= 0 ? parseContact([header[nameAt].text]).rest.join(' ') : '';
  resume.basics.name = nameText || loose.find((t) => /^[\p{Lu}][\p{L}'.-]+(\s+[\p{L}'.-]+){0,4}$/u.test(t) && t.length < 50) || loose[0] || '';
  const others = loose.filter((t) => t !== resume.basics.name && !resume.basics.name.includes(t));
  const label = others.find((t) => t.length < 70 && !/[.!?]$/.test(t));
  if (label) resume.basics.label = label;
  const extra = others.filter((t) => t !== label && t.length >= 70);
  if (extra.length) resume.basics.summary = extra.join(' ');

  // Contact details that sit lower down (a sidebar, a footer) still count.
  for (const sec of sections) {
    sec.lines = sec.lines.filter((l) => {
      if (l.bullet || !(EMAIL.test(l.text) || PHONE.test(l.text) || URL_RE.test(l.text))) return true;
      const found = parseContact([l.text]);
      if (found.rest.length) return true;
      const b = resume.basics;
      if (!b.email) b.email = found.basics.email;
      if (!b.phone) b.phone = found.basics.phone;
      if (!b.url) b.url = found.basics.url;
      if (!b.location?.city && found.basics.location.city) b.location = found.basics.location;
      for (const p of found.basics.profiles) if (!b.profiles.some((x) => x.url === p.url)) b.profiles.push(p);
      return false;
    });
  }

  const used = new Set();
  for (const sec of sections) {
    const key = sec.key !== 'custom' && !used.has(sec.key) ? sec.key : 'custom';
    if (key !== 'custom') used.add(key);
    if (key !== 'custom' && sec.title.toLowerCase() !== (SECTIONS.find((s) => s.key === key)?.title || '').toLowerCase() && !HEADINGS[key].slice(0, 2).includes(squash(sec.title))) resume.meta.whitewash.titles[key] = titleCase(sec.title);
    const texts = sec.lines;
    if (key === 'summary') { resume.basics.summary = [resume.basics.summary, ...joinParagraphs(texts)].filter(Boolean).join('\n\n'); continue; }
    if (key === 'skills' || key === 'interests') { resume[key] = parseKeywords(texts); continue; }
    if (key === 'languages') { resume.languages = parseLanguages(texts); continue; }
    const entries = parseEntries(texts);
    if (key === 'custom') { resume.meta.whitewash.custom.push({ id: 'imp' + resume.meta.whitewash.custom.length, title: sec.title, items: entries.map((e) => toFields('custom', e)) }); continue; }
    resume[key] = entries.map((e) => toFields(key, e));
  }
  return normalize(resume);
}

const joinParagraphs = (lines) => {
  const out = [];
  for (const l of lines) {
    if (l.bullet) { out.push('• ' + l.text); continue; }
    if (out.length && l.gap !== undefined && l.gap < 1.75 && !/[.!?:]$/.test(out[out.length - 1]) && !out[out.length - 1].startsWith('• ')) out[out.length - 1] += ' ' + l.text;
    else out.push(l.text);
  }
  return out;
};

// "Engineering <tab> Infrastructure" over "React, Node <tab> AWS, Docker": a
// table of groups. Returns the lines with each column made into "Group: list".
function unzipTable(lines) {
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    const heads = lines[i].text.split('\t');
    const next = lines[i + 1]?.text.split('\t');
    if (heads.length > 1 && next?.length === heads.length && heads.every((h) => h.length < 40 && !/[,;]/.test(h))) {
      const cols = heads.map((h, k) => ({ text: h + ': ' + next[k].replace(/,\s*$/, '') }));
      i += 2;
      // Wrapped lines under the table belong to its last column.
      while (i < lines.length && !lines[i].text.includes('\t') && !lines[i].b) { cols[cols.length - 1].text += ', ' + lines[i].text.replace(/,\s*$/, ''); i++; }
      i--;
      out.push(...cols);
    } else out.push(lines[i]);
  }
  return out;
}

function parseKeywords(input) {
  const lines = unzipTable(input);
  const out = [];
  let group = '';
  for (const l of lines) {
    const text = l.text.replace(/\t/g, ', ');
    if (l.b && text.length < 40 && !/[,;|•]/.test(text)) { group = text.replace(/:$/, ''); continue; }
    if (group) { out.push({ name: group, keywords: text.split(/\s*(?:,|;|\||•|·)\s*/).map((w) => w.trim()).filter(Boolean) }); group = ''; continue; }
    const m = text.match(/^([^:]{2,40}):\s*(.+)$/) || (l.lead && l.lead.length < 40 && text.startsWith(l.lead) && text.length > l.lead.length + 2 ? [null, l.lead.replace(/[:\s-]+$/, ''), text.slice(l.lead.length).replace(/^[\s:–—-]+/, '')] : null);
    const words = (m ? m[2] : text).split(/\s*(?:,|;|\||•|·|\s\/\s)\s*/).map((w) => w.replace(/\.$/, '').trim()).filter(Boolean);
    if (!words.length) continue;
    if (m) out.push({ name: m[1].trim(), keywords: words });
    else if (out.length && !out[out.length - 1].name) out[out.length - 1].keywords.push(...words);
    else out.push({ name: '', keywords: words });
  }
  return out;
}

const FLUENCY = /^(native|native speaker|mother tongue|fluent|bilingual|professional|full professional|professional working|working|conversational|intermediate|advanced|basic|beginner|elementary|limited|limited working|proficient|upper intermediate|[abc][12](?:\s*\(.*\))?)(?: proficiency)?$/i;
function parseLanguages(input) {
  const lines = unzipTable(input).map((l) => ({ ...l, text: l.text.replace(/^([\p{L} ]+): (.+)$/u, '$1 ($2)') }));
  const out = [];
  for (const l of lines) {
    if (FLUENCY.test(l.text.trim()) && out.length && !out[out.length - 1].fluency) { out[out.length - 1].fluency = l.text.trim(); continue; }
    const pair = l.text.match(/^([\p{L} ]+?)\s+[·:–—-]\s+([\p{L} ]+)$/u);
    if (pair) { out.push({ language: pair[1], fluency: pair[2] }); continue; }
    for (const part of l.text.split(/\s*(?:,(?![^(]*\))|;|\||•|·|\t)\s*/)) {
      const m = part.match(/^([\p{L} ]+?)\s*(?:\(([^)]+)\)|[:–—-]\s*(.+))?$/u);
      if (m) out.push({ language: m[1].trim(), fluency: (m[2] || m[3] || '').trim() });
      else if (part.trim()) out.push({ language: part.trim(), fluency: '' });
    }
  }
  return out;
}

// Lines of an entry section → [{ head: [text], start, end, where, text: [], bullets: [], url }].
function parseEntries(lines) {
  const entries = [];
  let cur = null;
  const fresh = () => { cur = { head: [], start: '', end: null, where: '', text: [], bullets: [], url: '' }; entries.push(cur); return cur; };
  for (const line of lines) {
    if (line.bullet) { (cur || fresh()).bullets.push(line.text); continue; }
    let text = line.text;
    const dates = findDates(text);
    const looksHead = text.length <= 110 && !/[.!?]$/.test(text.replace(/\b(?:inc|ltd|co|corp|llc|jr|sr|st|dr)\.$/i, ''));
    // A new entry starts at a heading-like line once the current entry has its
    // body (bullets or text), or has its dates and this line brings more dates.
    if (!cur || (looksHead && (cur.bullets.length || cur.text.length)) || (dates && cur.start && cur.head.length) || (looksHead && line.b && cur.head.length >= 2)) {
      if (cur && !looksHead && !dates) { cur.text.push(text); continue; }
      fresh();
    }
    if (dates) { cur.start = dates.start; cur.end = dates.range ? dates.end : null; text = dates.rest; }
    const url = text.match(URL_RE);
    if (url && !EMAIL.test(text) && text.replace(url[0], '').trim().length < 3) { cur.url = url[0]; continue; }
    if (!text) continue;
    if (looksHead && cur.head.length < 3 && !cur.text.length) {
      // A place on its own (or at the end after a tab) is the location.
      const parts = text.split('\t').map((p) => p.trim()).filter(Boolean);
      if (parts.length > 1 && LOCATIONISH(parts[parts.length - 1])) cur.where = parts.pop();
      const joined = parts.join(' | ');
      if (LOCATIONISH(joined) && cur.head.length) cur.where = joined;
      else cur.head.push({ text: joined, b: line.b, lead: line.lead });
    } else cur.text.push(text);
  }
  return entries.filter((e) => e.head.length || e.bullets.length || e.text.length);
}

// The heading lines of an entry → the section's fields.
function toFields(key, e) {
  let where = e.where;
  const parts = e.head.flatMap((h, i) => {
    // Pull out a place set apart by a bar or tab first: "Acme, Austin, TX | 2021".
    const major = h.text.split(/\s*(?:\t|\s\|\s|·|•)\s*/).map((s) => s.trim()).filter(Boolean);
    const place = major.findIndex((m, k) => (k > 0 || i > 0) && LOCATIONISH(m));
    if (place >= 0 && !where) where = major.splice(place, 1)[0];
    const text = major.join(' | ');
    const bits = text.split(SCHOOL.test(text) ? SPLIT_SCHOOL : SPLIT).map((s) => s.trim()).filter(Boolean);
    // A bold lead ("Senior Designer, Acme") splits at the end of the bold part.
    if (bits.length === 1 && h.lead && h.lead.length < text.length && text.startsWith(h.lead)) return [h.lead.replace(/[,\s|–—-]+$/, ''), tidy(text.slice(h.lead.length))].map((t) => ({ t, line: i }));
    return bits.map((t) => ({ t, line: i }));
  }).filter((p) => p.t);
  const locAt = parts.findIndex((p, i) => i > 0 && LOCATIONISH(p.t));
  if (!where && locAt > 0) where = parts.splice(locAt, 1)[0].t;
  const texts = parts.map((p) => p.t);
  const lineTexts = e.head.map((h, i) => parts.filter((p) => p.line === i).map((p) => p.t).join(', ')).filter(Boolean);
  const summary = e.text.join('\n');
  const start = e.start || '', end = e.end === null ? (e.start ? e.start : '') : e.end;
  if ((key === 'work' || key === 'volunteer') && lineTexts.length >= 2) {
    // "Company / Job title" on two lines: the line that names a role is the role.
    let role = lineTexts.findIndex((t) => ROLE.test(t));
    if (role < 0) role = 0;
    const position = lineTexts[role], org = lineTexts.filter((_, i) => i !== role).join(', ');
    if (key === 'work') return { position, name: org, location: where, startDate: start, endDate: e.end === null && !e.start ? '' : end, url: e.url, summary, highlights: e.bullets };
    return { position, organization: org, startDate: start, endDate: end, summary, highlights: e.bullets };
  }
  if (key === 'work' || key === 'volunteer') {
    let role = texts.findIndex((t) => ROLE.test(t));
    // Volunteering is often just the organisation's name.
    if (role < 0 && key === 'volunteer' && texts.length === 1) return { position: '', organization: texts[0], startDate: start, endDate: end, summary, highlights: e.bullets };
    if (role < 0) role = 0;
    const position = texts[role] || '', org = texts.filter((_, i) => i !== role).join(', ');
    return key === 'work' ? { position, name: org, location: where, startDate: start, endDate: e.end === null && !e.start ? '' : end, url: e.url, summary, highlights: e.bullets }
      : { position, organization: org, startDate: start, endDate: end, summary, highlights: e.bullets };
  }
  if (key === 'education') {
    const deg = texts.findIndex((t) => DEGREE.test(t)), school = texts.findIndex((t) => SCHOOL.test(t));
    let studyType = '', area = '';
    if (deg >= 0) {
      const m = texts[deg].match(/^(.*?\b(?:of|in)\b)\s+(.+)$/i);
      // "B.A., Interaction Design" or "Bachelor of Science in Biology" or "MBA".
      if (m && DEGREE.test(m[1])) { studyType = m[1].replace(/\s+(?:in|of)$/i, (x) => /bachelor|master|doctor/i.test(m[1]) && /of$/i.test(x) ? x : ''); area = m[2]; }
      else studyType = texts[deg];
      if (!area) { const next = texts.find((t, i) => i !== deg && i !== school && !DEGREE.test(t) && !/gpa|grade/i.test(t)); if (next) area = next; }
    }
    const scoreText = [...texts, summary].join(' ').match(/\b(?:gpa|grade|cgpa)[:\s]*([\d.]+(?:\s*\/\s*[\d.]+)?)/i);
    const institution = school >= 0 ? texts[school] : texts.find((t, i) => i !== deg && t !== area) || '';
    return { studyType, area, institution, location: where, startDate: e.end === null ? '' : start, endDate: e.end === null ? start : end, score: scoreText ? scoreText[1] : '', courses: [], ...(summary && !scoreText ? {} : {}) };
  }
  if (key === 'certificates') return { name: texts[0] || '', issuer: texts.slice(1).join(', '), date: start || '', url: e.url };
  if (key === 'awards') return { title: texts[0] || '', awarder: texts.slice(1).join(', '), date: start || '', summary: [summary, ...e.bullets].filter(Boolean).join('\n') };
  if (key === 'publications') return { name: texts[0] || '', publisher: texts.slice(1).join(', '), releaseDate: start || '', url: e.url, summary };
  if (key === 'projects') return { name: texts[0] || '', description: texts.slice(1).join(', ') || (e.bullets.length ? '' : summary), startDate: e.end === null ? '' : start, endDate: e.end === null ? start : end, url: e.url, highlights: e.bullets.length ? e.bullets : [] };
  if (key === 'references') return { name: texts.join(', '), reference: [summary, ...e.bullets].filter(Boolean).join('\n') };
  return { title: texts[0] || '', subtitle: texts.slice(1).join(', '), location: where, date: start ? (e.end !== null && e.end !== start ? start + (e.end ? ' – ' + e.end : ' – Present') : start) : '', url: e.url, summary, highlights: e.bullets };
}

// ---------- Files ----------

// Reads any supported file into { resume, from } or throws a plain message.
// ---------- LinkedIn ----------
// LinkedIn's "Get a copy of your data" ZIP holds one CSV per topic. Only the
// ones a resume needs are read; messages and the rest are left alone.

// RFC 4180 CSV: quoted fields may hold commas, quotes ("") and line breaks.
export function parseCsv(text) {
  const rows = [];
  let row = [], cell = '', quoted = false;
  const src = String(text || '').replace(/^﻿/, '');
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"' && !cell) quoted = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && src[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const clean = rows.filter((r) => r.some((c) => c.trim()));
  // Some exports start with a "Notes:" line and a sentence before the header.
  const start = /^notes:?$/i.test((clean[0]?.[0] || '').trim()) ? 2 : 0;
  if (!clean[start]) return [];
  const head = clean[start].map((h) => h.trim());
  return clean.slice(start + 1).map((r) => Object.fromEntries(head.map((h, i) => [h, (r[i] || '').trim()])));
}

// A LinkedIn description: lines that start with a bullet become bullets,
// the rest stays as the entry's text.
function splitDescription(text) {
  const lines = String(text || '').split(/\n+/).map((l) => l.trim()).filter(Boolean);
  const bullets = lines.filter((l) => /^[•\-*–·▪]\s*/.test(l)).map((l) => l.replace(/^[•\-*–·▪]\s*/, ''));
  const rest = lines.filter((l) => !/^[•\-*–·▪]\s*/.test(l));
  // One short line per achievement, no bullets typed: treat them as bullets.
  if (!bullets.length && lines.length > 1 && lines.every((l) => l.length < 220)) return { summary: '', highlights: lines };
  return { summary: rest.join('\n'), highlights: bullets };
}

export function linkedinResume(files) {
  const find = (name) => { for (const [path, text] of files) if (path.split('/').pop().toLowerCase() === name) return parseCsv(text); return []; };
  const profile = find('profile.csv')[0] || {};
  const positions = find('positions.csv'), education = find('education.csv');
  if (!profile['First Name'] && !positions.length && !education.length) throw new Error('This ZIP isn’t a LinkedIn data export. On LinkedIn, go to Settings › Data privacy › Get a copy of your data, then import the ZIP it emails you.');
  const emails = find('email addresses.csv');
  const email = (emails.find((e) => /yes/i.test(e.Primary)) || emails[0] || {})['Email Address'] || '';
  const phone = (find('phonenumbers.csv')[0] || find('phone numbers.csv')[0] || {}).Number || '';
  const geo = (profile['Geo Location'] || '').split(',').map((x) => x.trim());
  const sites = (profile.Websites || '').match(/https?:\/\/[^\s,\]]+/g) || [];
  const d = (v) => parseDate(v || '');
  return normalize({
    basics: { name: [profile['First Name'], profile['Last Name']].filter(Boolean).join(' '), label: profile.Headline || '', email, phone, url: sites[0] || '', summary: profile.Summary || '',
      location: { city: geo[0] || '', region: geo.slice(1).join(', ') }, profiles: [] },
    work: positions.map((p) => ({ position: p.Title, name: p['Company Name'], location: p.Location, startDate: d(p['Started On']), endDate: d(p['Finished On']), ...splitDescription(p.Description) })),
    education: education.map((e) => ({ institution: e['School Name'], studyType: e['Degree Name'], area: '', startDate: d(e['Start Date']), endDate: d(e['End Date']), courses: [] })),
    skills: (() => { const names = find('skills.csv').map((x) => x.Name).filter(Boolean); return names.length ? [{ name: '', keywords: names }] : []; })(),
    languages: find('languages.csv').map((l) => ({ language: l.Name, fluency: (l.Proficiency || '').replace(/ proficiency$/i, '') })),
    certificates: find('certifications.csv').map((c) => ({ name: c.Name, issuer: c.Authority, date: d(c['Started On']), url: c.Url })),
    projects: find('projects.csv').map((x) => ({ name: x.Title, description: '', url: x.Url, startDate: d(x['Started On']), endDate: d(x['Finished On']), highlights: splitDescription(x.Description).highlights.length ? splitDescription(x.Description).highlights : [x.Description].filter(Boolean) })),
    awards: find('honors.csv').map((h) => ({ title: h.Title, summary: h.Description, date: d(h['Issued On']) })),
    volunteer: find('volunteering.csv').map((v) => ({ position: v.Role, organization: v['Company Name'], startDate: d(v['Started On']), endDate: d(v['Finished On']), ...splitDescription(v.Description) })),
  });
}

export async function importResume(file, { extractPages, blocksFromDocx, readZip, unpack } = {}) {
  const name = (file.name || '').toLowerCase();
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (name.endsWith('.json')) {
    let data;
    try { data = JSON.parse(new TextDecoder().decode(bytes)); } catch { throw new Error('This JSON file couldn’t be read.'); }
    if (!data || typeof data !== 'object' || !data.basics) throw new Error('This JSON file isn’t a JSON Resume file (it has no "basics" section).');
    return { resume: normalize(data), from: 'json' };
  }
  if (name.endsWith('.zip') || (bytes[0] === 0x50 && bytes[1] === 0x4b && !name.endsWith('.docx'))) {
    if (!readZip) throw new Error('Can’t open ZIP files here.');
    let entries;
    try { entries = await readZip(bytes, { maxBytes: 200_000_000, maxEntries: 5000, maxExpanded: 600_000_000, maxPart: 200_000_000 }); }
    catch (error) { throw new Error(/too large/.test(error.message) ? error.message : 'This ZIP couldn’t be opened.'); }
    const files = [];
    for (const [path, entry] of entries) if (/\.csv$/i.test(path)) files.push([path, new TextDecoder().decode(await unpack(entry))]);
    return { resume: linkedinResume(files), from: 'linkedin' };
  }
  let lines;
  if (name.endsWith('.pdf') || (bytes[0] === 0x25 && bytes[1] === 0x50)) {
    const pages = await extractPages(bytes, { images: false });
    if (!pages.some((p) => p.lines.length)) throw new Error('This PDF has no text in it, only a picture of the pages. Run it through “Read text from scans” first, then import the text.');
    lines = linesFromPages(pages);
  } else if (name.endsWith('.docx')) lines = linesFromBlocks((await blocksFromDocx(bytes)).blocks);
  else if (/\.(txt|md|markdown|text)$/.test(name) || !name.includes('.')) lines = linesFromText(new TextDecoder().decode(bytes));
  else throw new Error('Import a PDF, Word (.docx), text, Markdown or JSON Resume file, or LinkedIn’s data ZIP.');
  return { resume: parseResume(lines), from: name.split('.').pop() };
}
