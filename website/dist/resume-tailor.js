// Tailoring a resume to one job ad, by rules. Nothing here invents text: it
// proposes changes the person can check (reorder, reword to the ad's term,
// add a skill they confirm they have, switch off bullets that don't help) and
// applies only the ones they accept. An AI rewrite can later add proposals
// of its own to the same list.
import { jobMatch, jobLines, countTerms, ALIASES } from './resume-ats.js';
import { normalize, toPlainText, bulletKey, plainInline } from './resume-model.js';

const ENTRY_KEYS = ['work', 'projects', 'volunteer'];
const clip = (text, n = 90) => { const t = plainInline(String(text)).trim(); return t.length > n ? t.slice(0, n - 1).trimEnd() + '…' : t; };
const escapeRe = (t) => t.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
const wordRe = (t, flags = 'gi') => new RegExp('(?<![\\w+#.])' + escapeRe(t) + '(?![\\w+#])', flags);
const entryName = (key, item) => key === 'work' ? item.name || item.position : key === 'projects' ? item.name : item.organization || item.position;

// Things an ad asks for that no wording fixes: the person has them or not.
const FILTERS = [
  ['Years', /\b(\d{1,2})\s*\+?\s*(?:-\s*\d{1,2}\s*)?(?:years?|yrs?)\b[^.\n]{0,60}/i],
  ['Degree', /\b(?:bachelor(?:'|’)?s?|master(?:'|’)?s?|ph\.?d|doctorate|mba|b\.?sc?|m\.?sc?|degree in)\b[^.\n]{0,70}/i],
  ['Right to work', /\b(?:authori[sz]ed to work|work authori[sz]ation|right to work|visa sponsorship|sponsor(?:ship)?|citizen(?:ship)?|security clearance|clearance)\b[^.\n]{0,60}/i],
  ['Place', /\b(?:on-?site|hybrid|in[- ]office|remote(?:-first| only)?|relocat\w+|based in|days? (?:a|per) week in)\b[^.\n]{0,60}/i],
  ['Certificate', /\b(?:certifi(?:ed|cation)|licen[sc]e[ds]?|chartered|pmp|cpa|cfa|cissp)\b[^.\n]{0,50}/i],
];
export function hardFilters(job) {
  const out = [], seen = new Set();
  for (const { text } of jobLines(job)) for (const [label, re] of FILTERS) {
    if (seen.has(label)) continue;
    if (re.test(text)) { seen.add(label); out.push({ label, text: clip(text, 140) }); }
  }
  return out;
}

// Years of work the resume shows, from the first start date to the last end.
export function yearsShown(resume, now = new Date()) {
  const dates = (resume.work || []).flatMap((w) => [w.startDate, w.endDate || now.toISOString().slice(0, 7)]).filter(Boolean).map((d) => Number(String(d).slice(0, 4)) + (Number(String(d).slice(5, 7)) || 1) / 12).filter(Number.isFinite);
  return dates.length < 2 ? 0 : Math.max(0, Math.round((Math.max(...dates) - Math.min(...dates)) * 10) / 10);
}

const weightIn = (text, terms) => { const counts = countTerms(text, terms); return terms.reduce((sum, t, i) => sum + (counts[i] ? t.weight : 0), 0); };
const termsIn = (text, terms) => { const counts = countTerms(text, terms); return terms.filter((_, i) => counts[i]); };

// options: ignored (term keys marked "not true for me"), pages (how long the
// resume prints, to decide whether to offer a trim).
export function tailorPlan(input, job, { ignored = [], pages = 1 } = {}) {
  const resume = normalize(input);
  const match = jobMatch(toPlainText(resume), job, { ignored });
  const live = match.terms.filter((t) => !t.ignored);
  const found = live.filter((t) => t.count), missing = live.filter((t) => !t.count);
  const off = new Set((resume.meta?.whitewash?.off || []).map(bulletKey));
  const proposals = [], advice = [];

  // 1. Skills the ad names that the resume doesn't. Added only on the person's say-so.
  // A new skill lands right after the ones the ad already wants, so the list
  // stays in order.
  const groups = resume.skills || [];
  const softAt = groups.findIndex((g) => /soft|people|personal|interpersonal/i.test(g.name || ''));
  for (const t of missing.filter((t) => t.kind !== 'other').slice(0, 12)) {
    const soft = t.kind === 'soft';
    const group = soft ? softAt : groups.findIndex((g, i) => i !== softAt);
    const wanted = group < 0 ? [] : (groups[group].keywords || []).map((k) => weightIn(k, live) > 0);
    proposals.push({ id: 'skill:' + t.key, kind: 'skill', confirm: true, term: /[A-Z]/.test(t.term) ? t.term : t.term[0].toUpperCase() + t.term.slice(1), termKey: t.key, soft, group, at: wanted.lastIndexOf(true) + 1,
      title: 'Do you have ' + t.term + '?', detail: 'The ad asks for it and your resume doesn’t say it.' });
  }

  // 2. Same thing, different word: say it the way the ad does.
  const lower = toPlainText(resume).toLowerCase();
  for (const t of found) {
    const group = ALIASES.find((g) => g.includes(t.term.toLowerCase()));
    if (!group || wordRe(t.term, 'i').test(lower)) continue;
    const used = group.find((form) => form !== t.term.toLowerCase() && wordRe(form, 'i').test(lower));
    if (used) proposals.push({ id: 'word:' + t.key, kind: 'wording', safe: true, from: used, to: t.term,
      title: 'Say “' + t.term + '”, like the ad', detail: 'You wrote “' + used + '”. Software that scans resumes may only look for the ad’s exact word.' });
  }

  // 3. In each job, lead with the bullets that speak to this ad.
  for (const key of ENTRY_KEYS) (resume[key] || []).forEach((item, index) => {
    const bullets = item.highlights || [];
    if (bullets.length < 2) return;
    const scored = bullets.map((b, i) => ({ i, w: off.has(bulletKey(b)) ? -1 : weightIn(plainInline(b), live) }));
    const order = [...scored].sort((a, b) => b.w - a.w || a.i - b.i).map((s) => s.i);
    if (order.every((i, at) => i === at) || scored[order[0]].w <= 0) return;
    const lead = bullets[order[0]];
    proposals.push({ id: 'order:' + key + ':' + index, kind: 'order', safe: true, key, index, order,
      title: 'Lead with your best match at ' + (entryName(key, item) || 'this job'),
      detail: '“' + clip(lead) + '” covers ' + termsIn(plainInline(lead), live).map((t) => t.term).slice(0, 4).join(', ') + '.' });
  });

  // 4. Skills the ad wants go first in each group.
  const skillOrders = (resume.skills || []).map((group) => {
    const scored = (group.keywords || []).map((k, i) => ({ i, w: weightIn(k, live) > 0 ? 1 : 0 }));
    return [...scored].sort((a, b) => b.w - a.w || a.i - b.i).map((s) => s.i);
  });
  if (skillOrders.some((order) => order.some((i, at) => i !== at))) {
    proposals.push({ id: 'skills-order', kind: 'skills-order', safe: true, orders: skillOrders,
      title: 'Put the skills this ad wants first', detail: 'Same skills, reordered, so the ones the ad names are read first.' });
  }

  // 5. Over a page: switch off bullets that say nothing this ad asks for.
  if (pages > 1) {
    const drop = [];
    for (const key of ENTRY_KEYS) for (const item of resume[key] || []) {
      const on = (item.highlights || []).filter((b) => !off.has(bulletKey(b)));
      const idle = on.filter((b) => weightIn(plainInline(b), live) === 0);
      // Every job keeps at least two bullets.
      drop.push(...idle.slice(Math.max(0, 2 - (on.length - idle.length))));
    }
    if (drop.length) proposals.push({ id: 'trim', kind: 'trim', bullets: drop.map(bulletKey),
      title: 'Switch off ' + drop.length + (drop.length === 1 ? ' bullet that doesn’t' : ' bullets that don’t') + ' speak to this job',
      detail: 'Your resume runs to ' + pages + ' pages. These stay in your main resume, just not in this copy: ' + drop.slice(0, 3).map((b) => '“' + clip(b, 60) + '”').join(', ') + (drop.length > 3 ? ' and ' + (drop.length - 3) + ' more.' : '.') });
  }

  // 6. The title line.
  const label = (resume.basics.label || '').trim();
  if (match.role && match.role.split(/\s+/).length <= 6 && label.toLowerCase() !== match.role.toLowerCase()) {
    proposals.push({ id: 'title', kind: 'title', to: match.role, title: 'Use the ad’s job title', detail: (label ? 'Your title line says “' + label + '”.' : 'You have no title line.') + ' The ad says “' + match.role + '”. Only if it’s a fair name for what you do.' });
  }

  // Advice: things only the person can write.
  const proof = [resume.basics.summary, ...ENTRY_KEYS.flatMap((key) => (resume[key] || []).flatMap((item) => [item.summary, item.description, ...(item.highlights || [])]))].filter(Boolean).map(plainInline).join('\n');
  const listedOnly = found.filter((t) => t.kind !== 'other' && !countTerms(proof, [t])[0]).slice(0, 5);
  if (listedOnly.length) advice.push({ id: 'proof', title: 'Show where you used ' + listedOnly.map((t) => t.term).join(', '), detail: 'Only your skills list says ' + (listedOnly.length === 1 ? 'it' : 'them') + '. A bullet with a result is what gets believed.', terms: listedOnly.map((t) => t.term) });
  const top = found.slice(0, 6), inSummary = resume.basics.summary ? termsIn(plainInline(resume.basics.summary), top) : [];
  const leftOut = top.filter((t) => !inSummary.includes(t)).slice(0, 4);
  if (resume.basics.summary && leftOut.length >= 2) advice.push({ id: 'summary', title: 'Mention ' + leftOut.map((t) => t.term).join(', ') + ' in your summary', detail: 'They matter most in this ad and you have them. The summary is read first.', terms: leftOut.map((t) => t.term), target: { key: 'summary' } });
  const words = missing.filter((t) => t.kind === 'other').slice(0, 8);
  if (words.length) advice.push({ id: 'words', title: 'The ad also says: ' + words.map((t) => t.term).join(', '), detail: 'Use its words in a bullet where they’re true for you. Don’t add ones that aren’t.', terms: words.map((t) => t.term) });

  const filters = hardFilters(job), years = yearsShown(resume);
  const asked = filters.find((f) => f.label === 'Years');
  const wants = asked ? Number((asked.text.match(/(\d{1,2})\s*\+?\s*(?:-\s*\d{1,2}\s*)?(?:years?|yrs?)/i) || [])[1]) : 0;
  if (asked && years) asked.yours = 'Your resume shows about ' + years + (years === 1 ? ' year' : ' years') + (wants && years + 0.5 < wants ? ', under what they ask.' : '.');
  return { role: match.role, percent: match.percent, found: match.found, total: match.total, terms: match.terms, proposals, advice, filters, stuffed: match.stuffed };
}

const reorder = (list, order) => order.length === list.length ? order.map((i) => list[i]) : list;

// Apply one accepted proposal. Returns a new resume; the input is untouched.
export function applyProposal(input, p) {
  const resume = JSON.parse(JSON.stringify(normalize(input)));
  if (p.kind === 'title') resume.basics.label = p.to;
  else if (p.kind === 'skill') {
    resume.skills = resume.skills || [];
    const exists = resume.skills.some((g) => (g.keywords || []).some((k) => k.toLowerCase() === p.term.toLowerCase()));
    if (!exists) {
      const group = resume.skills[p.group];
      if (group) { const list = [...(group.keywords || [])]; list.splice(Math.min(p.at ?? list.length, list.length), 0, p.term); group.keywords = list; }
      else resume.skills.push({ name: p.soft ? 'People skills' : 'Skills', keywords: [p.term] });
    }
  } else if (p.kind === 'wording') {
    const re = wordRe(p.from);
    const fix = (v) => typeof v === 'string' ? v.replace(re, p.to) : Array.isArray(v) ? v.map(fix) : v;
    resume.basics.summary = fix(resume.basics.summary);
    for (const key of [...ENTRY_KEYS, 'skills']) resume[key] = (resume[key] || []).map((item) => ({ ...item, ...Object.fromEntries(['summary', 'description', 'highlights', 'keywords'].filter((f) => f in item).map((f) => [f, fix(item[f])])) }));
  } else if (p.kind === 'order') {
    const item = resume[p.key]?.[p.index];
    if (item?.highlights) item.highlights = reorder(item.highlights, p.order);
  } else if (p.kind === 'skills-order') {
    resume.skills = (resume.skills || []).map((g, i) => p.orders[i] ? { ...g, keywords: reorder(g.keywords || [], p.orders[i]) } : g);
  } else if (p.kind === 'trim') {
    resume.meta = resume.meta || {}; resume.meta.whitewash = resume.meta.whitewash || {};
    resume.meta.whitewash.off = [...new Set([...(resume.meta.whitewash.off || []), ...p.bullets])];
  }
  return normalize(resume);
}
