// The resume score: named checks on the resume's own content, grouped and
// added up to 0–100, the way Rezi, Resume Worded and Enhancv present theirs.
// It measures how closely the resume follows the usual rules (contact
// details, numbers in bullets, strong verbs, dates), not how any company
// ranks it. Serious problems are blockers that cap the score, an idea from
// Reactive Resume's checker (MIT): a polished resume with no email can't
// score 90. Our own rules and word lists; plain data in, plain data out.
import { normalize, settingsOf, plainInline, bulletKey, toPlainText } from './resume-model.js';

const plural = (n, one, many = one + 's') => n + ' ' + (n === 1 ? one : many);
const clip = (t, n = 70) => t.length > n ? t.slice(0, n - 1) + '…' : t;
const wordsOf = (t) => String(t || '').split(/\s+/).filter(Boolean);

// ---------- Word lists (ours) ----------

// Openers that describe the job instead of what the person did.
const WEAK = [
  [/^responsible for\b/i, ['Ran', 'Owned', 'Managed']],
  [/^duties (?:included|include)\b/i, ['Ran', 'Handled', 'Delivered']],
  [/^worked (?:on|with|in)\b/i, ['Built', 'Delivered', 'Partnered with']],
  [/^helped(?: to)?\b/i, ['Supported', 'Contributed to', 'Co-led']],
  [/^assisted (?:with|in)?\b/i, ['Supported', 'Contributed to', 'Co-ordinated']],
  [/^involved in\b/i, ['Contributed to', 'Delivered', 'Drove']],
  [/^tasked with\b/i, ['Led', 'Delivered', 'Owned']],
  [/^participated in\b/i, ['Contributed to', 'Presented at', 'Joined']],
  [/^handled\b/i, ['Resolved', 'Processed', 'Managed']],
  [/^in charge of\b/i, ['Led', 'Ran', 'Directed']],
  [/^was (?:responsible|tasked|in charge)\b/i, ['Ran', 'Owned', 'Led']],
];
// Action verbs, base form. Past forms are matched by rule.
const VERBS = new Set(('accelerate achieve acquire adapt add address administer advise advocate align analyse analyze answer apply appoint architect arrange assemble assess audit author automate balance boost brief budget build calculate champion chair clarify close coach code collaborate collect combine communicate compile complete compose conceive conduct configure consolidate construct consult contribute control convert coordinate co-ordinate co-lead correct counsel craft create cultivate curate cut debug decrease define delegate deliver deploy design detect develop devise diagnose direct discover document double draft drive earn edit educate eliminate enable engineer enhance establish evaluate examine execute expand expedite facilitate finalise finalize forecast forge formulate found generate grow guide halve handle head hire identify implement improve increase influence initiate inspect install instruct integrate interview introduce invent investigate launch lead lift lower maintain manage map market master maximise maximize measure mentor merge migrate minimise minimize model moderate modernise modernize monitor motivate negotiate onboard open operate optimise optimize orchestrate organise organize outperform overhaul own partner pilot pioneer plan prepare present prioritise prioritize process produce program programme promote propose prototype provide publish raise rank rebuild recommend reconcile recruit redesign reduce refactor refine reorganise reorganize repair replace report research resolve restore restructure review revamp revise run save scale schedule screen secure select sell serve set ship simplify sell solve source speed spearhead standardise standardize start streamline strengthen structure supervise supply support survey sustain teach test track train transform translate triage triple troubleshoot tune uncover unify upgrade validate verify visualise visualize win write').split(' '));
// Irregular past forms worth knowing.
const IRREGULAR = { built: 'build', led: 'lead', ran: 'run', wrote: 'write', won: 'win', cut: 'cut', grew: 'grow', made: 'make', sold: 'sell', taught: 'teach', drove: 'drive', set: 'set', found: 'found', founded: 'found', began: 'begin', brought: 'bring', chose: 'choose', held: 'hold', kept: 'keep', overhauled: 'overhaul', spoke: 'speak', took: 'take', gave: 'give', rebuilt: 'rebuild', rewrote: 'rewrite', oversaw: 'oversee', shipped: 'ship', saw: 'see', thought: 'think', did: 'do', got: 'get', paid: 'pay', met: 'meet', put: 'put', shut: 'shut', split: 'split' };
// Other ways to say the verbs people repeat most.
const SYNONYMS = {
  lead: ['Directed', 'Headed', 'Ran', 'Guided'], manage: ['Ran', 'Oversaw', 'Directed', 'Coordinated'], build: ['Created', 'Engineered', 'Shipped', 'Assembled'],
  develop: ['Built', 'Designed', 'Created', 'Shaped'], create: ['Built', 'Designed', 'Launched', 'Produced'], improve: ['Raised', 'Strengthened', 'Sharpened', 'Upgraded'],
  increase: ['Grew', 'Raised', 'Lifted', 'Doubled'], reduce: ['Cut', 'Lowered', 'Trimmed', 'Halved'], design: ['Shaped', 'Planned', 'Drafted', 'Prototyped'],
  implement: ['Rolled out', 'Introduced', 'Put in place', 'Deployed'], work: ['Partnered', 'Delivered', 'Built', 'Ran'], support: ['Backed', 'Enabled', 'Served', 'Advised'],
  use: ['Applied', 'Ran', 'Worked in', 'Relied on'], help: ['Enabled', 'Supported', 'Coached', 'Backed'], deliver: ['Shipped', 'Completed', 'Launched', 'Handed over'],
  analyze: ['Assessed', 'Examined', 'Measured', 'Investigated'], analyse: ['Assessed', 'Examined', 'Measured', 'Investigated'], coordinate: ['Organised', 'Aligned', 'Scheduled', 'Ran'],
  launch: ['Released', 'Shipped', 'Opened', 'Introduced'], drive: ['Pushed', 'Led', 'Steered', 'Championed'], optimize: ['Tuned', 'Streamlined', 'Sped up', 'Refined'],
  optimise: ['Tuned', 'Streamlined', 'Sped up', 'Refined'], collaborate: ['Partnered', 'Teamed up', 'Co-led', 'Worked with'], ensure: ['Kept', 'Secured', 'Guaranteed', 'Protected'],
  write: ['Authored', 'Drafted', 'Published', 'Documented'], train: ['Coached', 'Mentored', 'Taught', 'Onboarded'], spearhead: ['Led', 'Started', 'Pioneered', 'Kicked off'],
  leverage: ['Used', 'Applied', 'Drew on', 'Built on'], utilize: ['Used', 'Applied', 'Ran', 'Relied on'],
};
// Stock phrases recruiters skim past, and ones common in machine-written text.
const BUZZ = ['results-driven', 'results-oriented', 'detail-oriented', 'team player', 'hard-working', 'hardworking', 'self-starter', 'self-motivated', 'go-getter', 'think outside the box', 'synergy', 'synergies', 'proven track record', 'dynamic', 'passionate', 'go-to person', 'best of breed', 'value add', 'value-add', 'leveraged', 'leverage', 'utilized', 'utilize', 'delve', 'tapestry', 'pivotal', 'seamlessly', 'seamless', 'cutting-edge', 'world-class', 'a testament to', 'fast-paced', 'robust', 'meticulous', 'adept at', 'showcasing', 'game-changer', 'thought leader', 'ninja', 'rockstar', 'guru', 'wizard', 'motivated', 'strategic thinker', 'excellent communication skills', 'out of the box', 'move the needle', 'deep dive', 'bandwidth', 'best-in-class'];
const BUZZ_RE = new RegExp('(?<![\\w-])(' + BUZZ.map((b) => b.replace(/[-]/g, '[- ]?')).join('|') + ')(?![\\w-])', 'gi');
// Words that take room and add nothing.
const FILLER = ['very', 'really', 'various', 'successfully', 'effectively', 'efficiently', 'basically', 'actually', 'just', 'quite', 'a lot of', 'lots of', 'in order to', 'etc', 'several', 'numerous', 'a variety of', 'a number of', 'on a daily basis', 'in a timely manner', 'whilst', 'utilising', 'utilizing'];
const FILLER_RE = new RegExp('\\b(' + FILLER.join('|') + ')\\b', 'gi');
const PRONOUN_RE = /\b(I|me|my|mine|myself|we|our|us)\b/;
const PASSIVE_RE = /\b(?:was|were|been|being|is|are|got)\s+(?:\w+ly\s+)?(?:\w{3,}ed|built|made|done|led|given|taken|written|run|won|chosen|sent|seen|known|held|kept|paid|taught|brought|sold|shown|grown|begun)\b(?:\s+by\b)?/i;
const NUMBER_RE = /\d|%|\$|£|€|₹|\b(?:one|two|three|four|five|six|seven|eight|nine|ten|twelve|twenty|dozen|hundred|thousand|million|billion|double|doubled|tripled|halved)\b/i;
const TIME_RE = /\b(?:in|within|under|over)\s+(?:\d+|a|one|two|three|six|twelve)\s+(?:day|week|month|quarter|year|hour)s?\b/i;
const PERSONAL_EMAIL = /(sexy|cute|babe|baby|hottie|lover|princess|prince|angel|devil|killer|gangsta|420|69|xx|lol|rockstar|ninja|cool|crazy|party)/i;
const OLD_EMAIL = /@(aol|hotmail|yahoo|msn|rediffmail)\./i;

// The first word of a bullet as a verb: its base form and tense, or null.
function verbOf(text) {
  const first = (plainInline(text).trim().match(/^[A-Za-z][A-Za-z-]*/) || [''])[0].toLowerCase();
  if (!first) return null;
  if (IRREGULAR[first]) return { base: IRREGULAR[first], tense: first === 'cut' || first === 'set' || first === 'put' ? 'any' : 'past', word: first };
  if (VERBS.has(first)) return { base: first, tense: 'present', word: first };
  for (const [suffix, add] of [['ied', 'y'], ['ed', ''], ['ed', 'e'], ['d', '']]) {
    if (first.endsWith(suffix)) {
      let base = first.slice(0, -suffix.length) + add;
      if (VERBS.has(base)) return { base, tense: 'past', word: first };
      base = base.replace(/([bdgklmnprt])\1$/, '$1');
      if (VERBS.has(base)) return { base, tense: 'past', word: first };
    }
  }
  for (const [suffix, add] of [['ies', 'y'], ['es', ''], ['s', '']]) {
    if (first.endsWith(suffix) && VERBS.has(first.slice(0, -suffix.length) + add)) return { base: first.slice(0, -suffix.length) + add, tense: 'present-s', word: first };
  }
  return null;
}
const cap = (w) => w.charAt(0).toUpperCase() + w.slice(1);

// ---------- One bullet ----------

// What could be better about one bullet, shortest note first. `ended`: the
// job is over, so its bullets should be in the past tense.
export function bulletIssues(text, { ended = false } = {}) {
  const t = plainInline(text).trim();
  const out = [];
  if (!t) return out;
  const n = wordsOf(t).length;
  if (/\[[^\]]*\](?!\()/.test(t)) out.push({ id: 'blank', note: 'Fill in the [ ] parts', fix: 'Put your own facts in, or delete them' });
  const weak = WEAK.find(([re]) => re.test(t));
  const verb = verbOf(t);
  if (weak) out.push({ id: 'weak', note: 'Weak start', fix: 'Try ' + weak[1].join(', ') });
  else if (!verb && n > 3) out.push({ id: 'verb', note: 'Start with a verb', fix: 'Say what you did first: Built, Cut, Led, Grew' });
  if (verb && ended && verb.tense === 'present') out.push({ id: 'tense', note: 'Past job, present tense', fix: 'Use “' + cap(pastOf(verb.base)) + '”' });
  if (verb && verb.tense === 'present-s') out.push({ id: 'third', note: 'Reads like a job ad', fix: 'Use “' + cap(ended ? pastOf(verb.base) : verb.base) + '”' });
  if (!NUMBER_RE.test(t) && n >= 5) out.push({ id: 'number', note: 'No number', fix: 'Add a size, %, time or count if true' });
  if (PRONOUN_RE.test(t)) out.push({ id: 'pronoun', note: '“I” or “my”', fix: 'Drop it and start with the verb' });
  if (PASSIVE_RE.test(t)) out.push({ id: 'passive', note: 'Passive voice', fix: 'Say who did it: you' });
  const buzz = t.match(BUZZ_RE);
  if (buzz) out.push({ id: 'buzz', note: 'Stock phrase: “' + buzz[0] + '”', fix: 'Say what you actually did' });
  const filler = t.match(FILLER_RE);
  if (filler) out.push({ id: 'filler', note: 'Filler: “' + filler[0] + '”', fix: 'Cut it' });
  if (n > 32) out.push({ id: 'long', note: n + ' words', fix: 'Aim for under 30: one idea per bullet' });
  else if (n < 4) out.push({ id: 'short', note: 'Very short', fix: 'Add what changed because of it' });
  return out;
}
function pastOf(base) {
  const irregular = Object.entries(IRREGULAR).find(([, b]) => b === base);
  if (irregular) return irregular[0];
  if (base.endsWith('e')) return base + 'd';
  if (/[^aeiou]y$/.test(base)) return base.slice(0, -1) + 'ied';
  if (/^(ship|plan|map|scrap|stop|drop|chip)$/.test(base)) return base + base.slice(-1) + 'ed';
  return base + 'ed';
}

// ---------- The whole resume ----------
//
// Every rule has a code, a group and a severity. A failed rule costs its
// group a fixed amount once, however many times it fires (nine odd dates are
// one habit, not nine faults). Blockers cost their group 60 and cap the
// whole score. Tips are listed beside the score, never inside it. Each
// finding names its target (section, entry, bullet) so the page can jump to
// the field and pin the preview.

const RULES = {
  // Contact
  MISSING_NAME: ['contact', 'blocker', 0, 40], MISSING_EMAIL: ['contact', 'blocker', 0, 49], PERSONAL_EMAIL: ['contact', 'warning', 20], MISSING_PHONE: ['contact', 'warning', 25],
  MISSING_CITY: ['contact', 'tip'], MISSING_LINKEDIN: ['contact', 'tip'], DATED_EMAIL: ['contact', 'tip'],
  // Sections
  NOTHING_TO_READ: ['sections', 'blocker', 0, 49], NO_EXPERIENCE: ['sections', 'warning', 30], NO_EDUCATION: ['sections', 'warning', 15], NO_SKILLS: ['sections', 'warning', 25],
  LONG_SKILLS: ['sections', 'tip'], NO_SUMMARY: ['sections', 'tip'], LONG_SUMMARY: ['sections', 'tip'],
  // Bullets and wording
  NO_BULLETS: ['content', 'warning', 35], UNFILLED: ['content', 'warning', 20], FEW_NUMBERS: ['content', 'warning', 25], WEAK_START: ['content', 'warning', 20], NO_VERB: ['content', 'warning', 10],
  WRONG_TENSE: ['content', 'warning', 10], JOB_AD_WORDING: ['content', 'warning', 5], THIN_ROLE: ['content', 'warning', 15],
  PRONOUN: ['content', 'tip'], PASSIVE: ['content', 'tip'], LONG_BULLET: ['content', 'tip'], BUZZWORD: ['content', 'tip'], FILLER: ['content', 'tip'],
  REPEATED_VERB: ['content', 'tip'], MIXED_PUNCTUATION: ['content', 'tip'], NO_TIMEFRAME: ['content', 'tip'], HEAVY_ROLE: ['content', 'tip'],
  // Length and layout
  TOO_SHORT: ['format', 'warning', 35], TOO_LONG: ['format', 'tip'], MANY_PAGES: ['format', 'warning', 25], TWO_PAGES_EARLY: ['format', 'tip'],
  SMALL_TEXT: ['format', 'warning', 20], TWO_COLUMNS: ['format', 'warning', 20],
  // Dates
  UNDATED_JOB: ['dates', 'warning', 35], REVERSED_DATES: ['dates', 'warning', 35], FUTURE_DATE: ['dates', 'warning', 20], MIXED_DATES: ['dates', 'tip'], GAP: ['dates', 'tip'],
};
export const GROUPS = [
  { id: 'contact', title: 'Contact', weight: 20 },
  { id: 'sections', title: 'Sections', weight: 20 },
  { id: 'content', title: 'Bullets and wording', weight: 35 },
  { id: 'format', title: 'Length and layout', weight: 15 },
  { id: 'dates', title: 'Dates', weight: 10 },
];
const BLOCKER_PENALTY = 60;

const ym = (d) => { const m = String(d || '').match(/^(\d{4})(?:-(\d{2}))?/); return m ? Number(m[1]) * 12 + (m[2] ? Number(m[2]) - 1 : 0) : null; };
// A stable key for a finding, so "Ignore" survives edits elsewhere.
const keyOf = (code, target) => code + (target ? ':' + [target.key, target.index ?? '', target.text ? bulletKey(target.text).slice(0, 60) : ''].join('|') : '');

// resume: the builder's model (or JSON Resume). pages: the PDF's page count,
// when known. Returns the score, the verdict, each group's share, the open
// findings (ignored ones apart), and each bullet's notes keyed by its text.
export function scoreResume(input, { pages = 0, now = new Date() } = {}) {
  const r = normalize(input), s = settingsOf(r), b = r.basics;
  const off = new Set(s.off.map(bulletKey));
  const ignored = new Set(s.ignored || []);
  const all = [];
  const fail = (code, title, detail, { examples, target, targets } = {}) => {
    const [group, severity] = RULES[code];
    all.push({ code, group, severity, title, detail, ...(examples?.length ? { examples } : {}), ...(target ? { target } : {}), ...(targets?.length ? { targets } : {}), key: keyOf(code, target) });
  };
  const hidden = (k) => s.hidden.includes(k);

  // Every printed bullet, with where it lives.
  const entries = [];
  const addEntries = (key, list, label, ended) => list.forEach((item, index) => { if (!hidden(key)) entries.push({ key, index, item, label: label(item), ended: ended(item) }); });
  addEntries('work', r.work, (w) => [w.position, w.name].filter(Boolean).join(', ') || 'A job', (w) => !!w.endDate);
  addEntries('volunteer', r.volunteer, (w) => [w.position, w.organization].filter(Boolean).join(', ') || 'A role', (w) => !!w.endDate);
  addEntries('projects', r.projects, (p) => p.name || 'A project', () => true);
  for (const c of s.custom) addEntries('custom:' + c.id, c.items, (i) => i.title || c.title, () => true);
  const bullets = entries.flatMap((e) => (e.item.highlights || []).map((text, bullet) => ({ text, bullet, entry: e })).filter((x) => x.text.trim() && !off.has(bulletKey(x.text))))
    .map((x) => ({ ...x, issues: bulletIssues(x.text, { ended: x.entry.ended }), target: { key: x.entry.key, index: x.entry.index, bullet: x.bullet, text: x.text } }));
  const notes = {};
  for (const x of bullets) notes[bulletKey(x.text)] = x.issues;
  const header = { key: 'basics' };

  // ----- Contact -----
  if (!b.name.trim()) fail('MISSING_NAME', 'No name', 'Your name goes alone on the first line. Systems file you under it.', { target: header });
  if (!b.email.trim()) fail('MISSING_EMAIL', 'No email address', 'Most systems file candidates by email, and recruiters need a way to reach you.', { target: header });
  else {
    const local = b.email.split('@')[0];
    if (PERSONAL_EMAIL.test(local) || /\d{4,}/.test(local)) fail('PERSONAL_EMAIL', 'Email looks personal', 'Use a plain one like firstname.lastname@… for applications.', { examples: [b.email], target: header });
    else if (OLD_EMAIL.test(b.email)) fail('DATED_EMAIL', 'Dated email provider', 'It works, but some recruiters read it as out of date. Gmail, Outlook or your own domain looks current.', { examples: [b.email], target: header });
  }
  if (!b.phone.trim()) fail('MISSING_PHONE', 'No phone number', 'Most application forms expect one.', { target: header });
  if (!b.location.city.trim()) fail('MISSING_CITY', 'No city', 'Recruiters filter by location. City and region are enough, no street address.', { target: header });
  if (![b.url, ...b.profiles.map((p) => p.url + ' ' + p.network)].some((u) => /linkedin/i.test(u || ''))) fail('MISSING_LINKEDIN', 'No LinkedIn link', 'Most recruiters look you up. Add it under Profiles.', { target: header });

  // ----- Sections -----
  const hasWork = r.work.some((w) => w.position || w.name) && !hidden('work');
  const hasEdu = r.education.some((e) => e.institution || e.studyType || e.area) && !hidden('education');
  if (!hasWork && !hasEdu) fail('NOTHING_TO_READ', 'No experience or education', 'There’s nothing for a system to place you by. Add jobs, internships, projects or study.', { target: { key: 'work' } });
  else {
    if (!hasWork) fail('NO_EXPERIENCE', 'No experience section', 'Add jobs, internships or projects. Part-time and volunteer work count.', { target: { key: 'work' } });
    if (!hasEdu) fail('NO_EDUCATION', 'No education section', 'Most systems look for one, even a short one.', { target: { key: 'education' } });
  }
  const skills = hidden('skills') ? [] : r.skills.flatMap((k) => k.keywords);
  if (!skills.length) fail('NO_SKILLS', 'No skills', 'Systems match skills by name. List the tools and methods you use.', { target: { key: 'skills' } });
  else if (skills.length > 40) fail('LONG_SKILLS', plural(skills.length, 'skill') + ' listed', 'A long list reads as padding. Keep the 15 to 25 that matter for the jobs you want.', { target: { key: 'skills' } });
  const summaryWords = hidden('summary') ? 0 : wordsOf(plainInline(b.summary)).length;
  if (!summaryWords) fail('NO_SUMMARY', 'No summary', 'Two or three lines on what you do and what you’re best at help a recruiter place you fast.', { target: { key: 'summary' } });
  else if (summaryWords > 80) fail('LONG_SUMMARY', 'Summary is ' + summaryWords + ' words', 'Keep it to two or three lines, about 50 words.', { target: { key: 'summary' } });

  // ----- Bullets and wording -----
  const firstOf = (list) => list[0]?.target;
  const ex = (list) => list.slice(0, 3).map((x) => clip(plainInline(x.text)));
  if (!bullets.length) { if (hasWork) fail('NO_BULLETS', 'No bullet points', 'Short bullets under each job are easier to skim than paragraphs, for people and for software.', { target: { key: 'work' } }); }
  else {
    const without = bullets.filter((x) => x.issues.some((i) => i.id === 'number'));
    const withNumber = bullets.length - without.length;
    if (withNumber < bullets.length * 0.4) fail('FEW_NUMBERS', 'Only ' + withNumber + ' of ' + plural(bullets.length, 'bullet') + ' have a number', 'Aim for at least half. A size, a %, money, time saved or a count (“team of 6”, “120 clinics”) makes a result real.', { examples: ex(without), target: firstOf(without), targets: without.map((x) => x.target) });
    if (!bullets.some((x) => TIME_RE.test(plainInline(x.text)))) fail('NO_TIMEFRAME', 'No time frames', 'One or two bullets with “in 3 weeks” or “within a quarter” show how fast you deliver.');
    const rule = (id, code, title, detail) => {
      const hits = bullets.filter((x) => x.issues.some((i) => i.id === id));
      if (hits.length) fail(code, title(hits.length), detail, { examples: ex(hits), target: firstOf(hits), targets: hits.map((x) => x.target) });
    };
    rule('blank', 'UNFILLED', (n) => plural(n, 'bullet') + ' with [ ] still to fill in', 'Example bullets need your own facts before you send this.');
    rule('weak', 'WEAK_START', (n) => plural(n, 'bullet') + ' start weak', '“Responsible for” and “Helped with” describe the job, not what you did. Each bullet shows better verbs to start with.');
    rule('verb', 'NO_VERB', (n) => plural(n, 'bullet') + ' don’t start with a verb', 'Lead with the action: “Built”, “Cut”, “Led”.');
    rule('tense', 'WRONG_TENSE', (n) => plural(n, 'bullet') + ' in the present tense for a past job', 'Jobs you’ve left read in the past tense: “Led”, not “Lead”.');
    rule('third', 'JOB_AD_WORDING', (n) => plural(n, 'bullet') + ' read like a job ad', '“Manages the team” describes a role. “Managed a team of 6” describes you.');
    rule('pronoun', 'PRONOUN', (n) => plural(n, 'bullet') + ' use “I” or “my”', 'Resume bullets leave out the “I”. Start with the verb.');
    rule('passive', 'PASSIVE', (n) => plural(n, 'bullet') + ' in the passive voice', '“Was built by me” hides who did it. Say it straight: “Built”.');
    rule('long', 'LONG_BULLET', (n) => plural(n, 'bullet') + ' over 32 words', 'One or two lines per bullet. Split long ones into two results.');
    const buzz = [...new Set([...bullets.map((x) => plainInline(x.text)), plainInline(b.summary)].join('\n').match(BUZZ_RE) || [])].map((w) => w.toLowerCase());
    if (buzz.length) fail('BUZZWORD', plural([...new Set(buzz)].length, 'stock phrase'), 'Recruiters skim past these, and several are common in machine-written text. Show it with a result instead.', { examples: [...new Set(buzz)].slice(0, 6) });
    const filler = [...new Set(bullets.flatMap((x) => (plainInline(x.text).match(FILLER_RE) || []).map((w) => w.toLowerCase())))];
    if (filler.length) fail('FILLER', plural(filler.length, 'filler word'), 'They take room and add nothing. Cut them.', { examples: filler.slice(0, 6) });
    const counts = new Map();
    for (const x of bullets) { const v = verbOf(x.text); if (v) counts.set(v.base, (counts.get(v.base) || 0) + 1); }
    const repeated = [...counts].filter(([, n]) => n >= 3).sort((p, q) => q[1] - p[1]);
    if (repeated.length) fail('REPEATED_VERB', 'Same verb used again and again', repeated.map(([v, n]) => '“' + cap(v) + '” ' + n + ' times' + (SYNONYMS[v] ? ': try ' + SYNONYMS[v].join(', ') : '')).join('. ') + '.');
    const dots = bullets.filter((x) => /[.!]$/.test(plainInline(x.text).trim())).length;
    if (dots && dots < bullets.length) fail('MIXED_PUNCTUATION', 'Mixed full stops', dots + ' of ' + bullets.length + ' bullets end with a full stop. Pick one style.');
  }
  const thisMonth = now.getFullYear() * 12 + now.getMonth();
  const recent = entries.filter((e) => e.key === 'work' && (e.item.position || e.item.name) && (!e.item.endDate || (ym(e.item.endDate) ?? 0) >= thisMonth - 120));
  const live = (e) => (e.item.highlights || []).filter((h) => h.trim() && !off.has(bulletKey(h))).length;
  const thin = recent.filter((e) => live(e) < 2), heavy = recent.filter((e) => live(e) > 7);
  if (bullets.length && thin.length) fail('THIN_ROLE', plural(thin.length, 'recent job') + ' with fewer than 2 bullets', 'Recent jobs deserve 3 to 5 results.', { examples: thin.map((e) => e.label), target: { key: 'work', index: thin[0].index }, targets: thin.map((e) => ({ key: 'work', index: e.index })) });
  if (heavy.length) fail('HEAVY_ROLE', plural(heavy.length, 'job') + ' with more than 7 bullets', 'Keep the 3 to 5 strongest. Turn the rest off for this version.', { examples: heavy.map((e) => e.label), target: { key: 'work', index: heavy[0].index } });

  // ----- Length and layout -----
  // Everything that prints, as the plain-text export writes it.
  const words = wordsOf(toPlainText(r)).length;
  if (words < 200) fail('TOO_SHORT', 'Only about ' + words + ' words', 'That’s thin for a system to match against. Most resumes run 350 to 800 words.');
  else if (words > 1000) fail('TOO_LONG', 'About ' + words + ' words', 'That’s long. Cut older or less relevant detail.');
  if (pages > 2 && s.template !== 'academic') fail('MANY_PAGES', plural(pages, 'page'), 'Recruiters rarely read past page two. Cut the oldest detail.');
  else if (pages === 2 && r.work.length < 4 && s.template !== 'academic') fail('TWO_PAGES_EARLY', '2 pages', 'One page is usual under about 8 years of experience. Try “Fit to one page”.');
  if (Number(s.size) < 10) fail('SMALL_TEXT', s.size + ' pt text', 'Small. 10 pt or more reads better on screen and in print, and survives scanning.', { target: { key: 'design' } });
  if (['sidebar', 'banner', 'rightbar'].includes(s.template)) fail('TWO_COLUMNS', 'Two-column look', 'Some tracking systems mix the columns up. Use a one-column look for online applications, and keep this one for people.', { target: { key: 'design' } });

  // ----- Dates -----
  const jobs = entries.filter((e) => e.key === 'work' && (e.item.position || e.item.name));
  const undated = jobs.filter((e) => !e.item.startDate);
  if (undated.length) fail('UNDATED_JOB', plural(undated.length, 'job') + ' without a start date', 'Systems work out your years of experience from dates.', { examples: undated.map((e) => e.label), target: { key: 'work', index: undated[0].index }, targets: undated.map((e) => ({ key: 'work', index: e.index })) });
  const backwards = jobs.filter((e) => e.item.startDate && e.item.endDate && ym(e.item.endDate) < ym(e.item.startDate));
  if (backwards.length) fail('REVERSED_DATES', plural(backwards.length, 'job') + ' end before they start', 'Check the start and end dates.', { examples: backwards.map((e) => e.label), target: { key: 'work', index: backwards[0].index } });
  const future = jobs.filter((e) => (ym(e.item.startDate) ?? 0) > thisMonth);
  if (future.length) fail('FUTURE_DATE', plural(future.length, 'job') + ' start in the future', 'If it’s an offer you’ve accepted, say so in the title; otherwise fix the date.', { examples: future.map((e) => e.label), target: { key: 'work', index: future[0].index } });
  // Jobs only: a school's years next to a job's months is normal.
  const allDates = [...r.work, ...r.volunteer].flatMap((x) => [x.startDate, x.endDate]).filter(Boolean);
  if (allDates.some((d) => /^\d{4}$/.test(d)) && allDates.some((d) => /^\d{4}-\d{2}/.test(d))) fail('MIXED_DATES', 'Some dates have a month, some don’t', 'Use month and year everywhere, or the year alone everywhere.');
  // Gaps of more than 6 months between jobs.
  const spans = jobs.map((e) => [ym(e.item.startDate), e.item.endDate ? ym(e.item.endDate) : thisMonth]).filter(([a, e]) => a !== null && e !== null).sort((x, y) => x[0] - y[0]);
  let reach = spans.length ? spans[0][1] : 0, gaps = 0;
  for (const [a, e] of spans.slice(1)) { if (a - reach > 6) gaps++; reach = Math.max(reach, e); }
  if (gaps) fail('GAP', plural(gaps, 'gap') + ' over 6 months between jobs', 'Gaps are common and fine. If a recruiter may ask, a one-line entry (study, caring, a project, travel) answers it up front.');

  // ----- Add up -----
  const findings = all.filter((f) => !ignored.has(f.key));
  const scored = findings.filter((f) => f.severity !== 'tip');
  const groups = GROUPS.map((g) => {
    const failed = [...new Map(scored.filter((f) => f.group === g.id).map((f) => [f.code, f])).values()];
    const penalty = failed.reduce((n, f) => n + (f.severity === 'blocker' ? BLOCKER_PENALTY : RULES[f.code][2]), 0);
    const codes = Object.entries(RULES).filter(([, v]) => v[0] === g.id && v[1] !== 'tip').map(([k]) => k);
    return { ...g, score: Math.max(0, 100 - penalty), passed: codes.filter((c) => !failed.some((f) => f.code === c)).length, total: codes.length };
  });
  const caps = scored.filter((f) => f.severity === 'blocker').map((f) => RULES[f.code][3]);
  const score = Math.min(Math.round(groups.reduce((n, g) => n + g.score * g.weight, 0) / 100), caps.length ? Math.min(...caps) : 100);
  const toFix = scored.length;
  const verdict = score >= 80 && !toFix ? 'Ready to send' : score >= 80 ? 'Nearly there' : score >= 50 ? 'Needs work' : 'Not ready';
  const order = { blocker: 0, warning: 1, tip: 2 };
  findings.sort((p, q) => order[p.severity] - order[q.severity]);
  return { score, verdict, capped: caps.length > 0, groups, findings, ignored: all.filter((f) => ignored.has(f.key)), notes, bullets: bullets.length, words };
}

export { verbOf, SYNONYMS };
