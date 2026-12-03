// Checks a resume for the things that make applicant tracking systems (ATS)
// misread it, and compares it with a job description. This file check has
// no score of its own: the resume score (resume-score.js) rates the content,
// and job match coverage is reported apart from both. Each check says what
// was found and why it matters.
//
// The PDF checks follow the ones in Reactive Resume's analyzer (MIT): text
// layer, garbled or private-use characters, ligatures, invisible text,
// columns, tables, small type and too many fonts. The rest read the text.
import { linesFromPages, linesFromBlocks, linesFromText, parseResume, splitColumns, findDates, headingOf } from './resume-import.js';
import { HARD_SKILLS, SOFT_SKILLS, EVERYDAY } from './resume-skills.js';

const pct = (a, b) => b ? Math.round((a / b) * 100) : 0;
const plural = (n, one, many = one + 's') => n + ' ' + (n === 1 ? one : many);
const clip = (t, n = 70) => t.length > n ? t.slice(0, n - 1) + '…' : t;

// ---------- PDF layout ----------

function pdfChecks(pages, out) {
  const spans = pages.flatMap((p, n) => p.lines.flatMap((l) => l.spans.map((s) => ({ ...s, page: n, lineY: l.y, pageW: p.width, pageH: p.height }))));
  const text = spans.map((s) => s.text).join('');
  const empty = pages.filter((p) => !p.lines.some((l) => l.spans.some((s) => s.text.trim()))).length;
  if (!spans.length || empty === pages.length) {
    out.push({ id: 'no-text', level: 'fail', title: 'No text a computer can read', detail: 'This PDF is a picture of a resume. Tracking systems see a blank page, so your application can be filtered out before anyone reads it. Rebuild it here, or export it again as a PDF from Word or Google Docs (not by scanning or “print to image”).' });
    return false;
  }
  if (empty) out.push({ id: 'image-pages', level: 'warn', title: plural(empty, 'page') + ' with no readable text', detail: 'Those pages are pictures. Anything on them is invisible to a tracking system.' });
  else out.push({ id: 'text-layer', level: 'pass', title: 'Text is selectable', detail: 'Every page has real text, not a picture of text.' });

  // Garbled text: replacement characters, private-use glyphs, or letters drawn
  // from a font with no Unicode table (which come out as symbols).
  const chars = Array.from(text.replace(/\s/g, ''));
  const bad = chars.filter((c) => /[�-]/.test(c) || /[\u0000-\u0008\u000E-\u001F]/.test(c)).length;
  const letters = chars.filter((c) => /\p{L}/u.test(c)).length;
  if (bad > Math.max(3, chars.length * 0.01) || (chars.length > 200 && letters < chars.length * 0.5)) out.push({ id: 'garbled', level: 'fail', title: 'Some text comes out garbled', detail: pct(bad, chars.length) + '% of the characters can’t be read as letters. This usually means a decorative or icon font without a Unicode map. A tracking system gets the same garbage. Use a standard font, or rebuild the resume here.' });
  else if (bad) out.push({ id: 'symbols', level: 'warn', title: plural(bad, 'symbol') + ' with no real character behind', detail: 'Usually icon bullets or contact icons. Harmless on their own, but if they sit inside words or numbers, those words won’t match.' });

  const ligatures = (text.match(/[ﬀ-ﬆ]/g) || []).length;
  if (ligatures) out.push({ id: 'ligatures', level: 'warn', title: plural(ligatures, 'joined letter pair') + ' (ﬁ, ﬂ…)', detail: 'Some systems read “ofﬁce” as “o ce” or keep the joined character, so “office” and “profile” stop matching. Turning off ligatures in your editor, or exporting from here, avoids it.' });

  // Hidden or near-invisible text: white text, invisible render mode, or tiny type.
  const pale = (c) => c && parseInt(c.slice(0, 2), 16) > 235 && parseInt(c.slice(2, 4), 16) > 235 && parseInt(c.slice(4, 6), 16) > 235;
  const hidden = spans.filter((s) => s.text.trim() && (s.hidden || s.size < 4));
  const white = spans.filter((s) => s.text.trim() && pale(s.color) && !s.hidden && s.size >= 4);
  if (hidden.length) out.push({ id: 'hidden', level: 'fail', title: 'Hidden text found', detail: 'Text that is invisible or too small to read. Recruiters see it in the parsed copy, and stuffing keywords this way is treated as a red flag.', examples: hidden.slice(0, 3).map((s) => clip(s.text)) });
  if (white.length) {
    // White text in the top band is usually a coloured header; elsewhere it is suspicious.
    const low = white.filter((s) => s.lineY > s.pageH * 0.25 || s.page > 0);
    out.push({ id: 'white', level: low.length ? 'warn' : 'tip', title: plural(white.length, 'piece') + ' of white text', detail: low.length ? 'Fine on a coloured band. If it sits on white paper it is hidden text, and recruiters will see it in the parsed copy.' : 'This looks like a coloured header band, which is fine. Make sure the same details also read correctly in the parsed text below.', examples: white.slice(0, 3).map((s) => clip(s.text)) });
  }
  if (!hidden.length && !white.length) out.push({ id: 'visible', level: 'pass', title: 'No hidden text', detail: 'Nothing white-on-white, invisible or microscopic.' });

  // Columns. Our own two-column templates draw one column at a time, but
  // plenty of parsers still read straight across.
  const columns = pages.filter((p) => splitColumns(p).filter((c) => c.length > 4).length >= 2).length;
  if (columns) out.push({ id: 'columns', level: 'warn', title: 'Two-column layout', detail: 'Some tracking systems read straight across the page and splice the columns together, mixing a skill list into your job history. A one-column template is the safe choice for online applications; keep the two-column version for handing to people.' });
  else out.push({ id: 'one-column', level: 'pass', title: 'One column', detail: 'Reads top to bottom in one order.' });

  // Table-like rows: lines split into three or more far-apart pieces.
  const rows = pages.flatMap((p) => p.lines).filter((l) => {
    let pieces = 1;
    for (let i = 1; i < l.spans.length; i++) if (l.spans[i].x - (l.spans[i - 1].x + l.spans[i - 1].width) > l.size * 2) pieces++;
    return pieces >= 3;
  });
  if (rows.length >= 3 && !columns) out.push({ id: 'table', level: 'warn', title: 'Text laid out like a table', detail: plural(rows.length, 'line') + ' are split into three or more blocks across the page. Tables and tab-aligned grids often come out in the wrong order. Lists separated by commas read more reliably.', examples: rows.slice(0, 2).map((l) => clip(l.spans.map((s) => s.text.trim()).join('  ·  '))) });

  // Type size and number of fonts.
  const weight = new Map();
  for (const s of spans) if (s.text.trim()) weight.set(Math.round(s.size * 2) / 2, (weight.get(Math.round(s.size * 2) / 2) || 0) + s.text.length);
  const body = [...weight].sort((a, b) => b[1] - a[1])[0]?.[0] || 0;
  if (body && body < 8) out.push({ id: 'small', level: 'fail', title: 'Body text is ' + body + ' pt', detail: 'Below 8 pt is hard to read and some systems drop it. Use 10 to 12 pt.' });
  else if (body && body < 9.5) out.push({ id: 'small', level: 'warn', title: 'Body text is ' + body + ' pt', detail: 'That is on the small side. 10 to 12 pt is easier to read on screen and in print.' });
  else if (body) out.push({ id: 'size', level: 'pass', title: 'Readable text size', detail: 'Body text is ' + body + ' pt.' });
  const families = new Set(spans.filter((s) => s.text.trim() && s.font).map((s) => s.font.replace(/^[A-Z]{6}\+/, '').replace(/[-,](bold|italic|oblique|regular|medium|light|semibold|black|heavy|book|roman|condensed|mt|ps).*$/i, '').replace(/(bold|italic|regular|mt)$/i, '').toLowerCase()));
  if (families.size > 4) out.push({ id: 'fonts', level: 'tip', title: plural(families.size, 'different font'), detail: 'More than three or four fonts looks busy and sometimes signals a resume pieced together from templates. One or two is plenty.' });

  if (pages.length > 2) out.push({ id: 'length', level: 'tip', title: plural(pages.length, 'page'), detail: 'Two pages is the usual limit outside academia and some senior roles. Recruiters skim.' });
  return true;
}

// ---------- Word layout ----------

function docxChecks(blocks, out) {
  const tables = blocks.filter((b) => b.t === 'table');
  if (tables.length) out.push({ id: 'docx-table', level: 'warn', title: plural(tables.length, 'table') + ' in the document', detail: 'Tables used for layout (for example two columns, or dates in a separate column) can come out in the wrong order. Plain paragraphs with a tab before the dates read more reliably.' });
  else out.push({ id: 'docx-plain', level: 'pass', title: 'Plain paragraphs', detail: 'No tables to scramble the reading order.' });
  const images = blocks.filter((b) => b.t === 'img').length;
  if (images) out.push({ id: 'docx-images', level: 'tip', title: plural(images, 'picture'), detail: 'Tracking systems ignore pictures. Make sure nothing important (a logo with your name, a skills chart) exists only as an image.' });
}

// ---------- Content ----------

const WEAK = [/^responsible for\b/i, /^duties (?:included|include)\b/i, /^worked on\b/i, /^helped(?: to)?\b/i, /^assisted (?:with|in)\b/i, /^involved in\b/i, /^tasked with\b/i, /^participated in\b/i, /^handled\b/i];
// Phrases recruiters say they skim past, and ones that read as machine-written.
const CLICHES = ['results-driven', 'results-oriented', 'detail-oriented', 'team player', 'hard-working', 'hardworking', 'self-starter', 'go-getter', 'think outside the box', 'synergy', 'proven track record', 'dynamic', 'passionate about', 'go-to person', 'best of breed', 'value add', 'spearheaded', 'leveraged', 'orchestrated', 'delve', 'tapestry', 'pivotal', 'seamlessly', 'cutting-edge', 'fostered', 'a testament to', 'in today’s fast-paced', 'fast-paced environment', 'robust', 'meticulous', 'adept at', 'showcasing', 'navigat(?:ed|ing) the complexities'];
const CLICHE = new RegExp('\\b(' + CLICHES.join('|') + ')\\b', 'gi');

function contentChecks(lines, resume, out) {
  const text = lines.map((l) => l.text).join('\n');
  const b = resume.basics;
  if (b.email) out.push({ id: 'email', level: 'pass', title: 'Email found', detail: b.email });
  else out.push({ id: 'email', level: 'fail', title: 'No email address found', detail: 'Tracking systems fill in your contact details from the resume. Put your email near the top as plain text, not in a picture or a page header.' });
  if (b.phone) out.push({ id: 'phone', level: 'pass', title: 'Phone number found', detail: b.phone });
  else out.push({ id: 'phone', level: 'warn', title: 'No phone number found', detail: 'Most application forms expect one. Write it as plain digits with spaces or dashes.' });
  if (!b.location.city) out.push({ id: 'location', level: 'tip', title: 'No city found', detail: 'Many searches filter by location. A city and region (no street address) is enough.' });
  if (!b.name || b.name.length > 40 || /@|\d/.test(b.name)) out.push({ id: 'name', level: 'warn', title: 'Couldn’t pick out your name', detail: 'Put your name alone on the first line, in plain text.' });

  // Section headings: the three most systems look for.
  const found = new Set(lines.map((l) => headingOf(l)?.key).filter(Boolean));
  const missing = [['work', 'Experience'], ['education', 'Education'], ['skills', 'Skills']].filter(([k]) => !found.has(k) && !(resume[k]?.length));
  if (missing.length) out.push({ id: 'headings', level: 'warn', title: 'No “' + missing.map((m) => m[1]).join('”, “') + '” heading found', detail: 'Systems look for common headings to sort what follows. Creative names (“Where I’ve been”, “My toolbox”) can leave sections unread. If you have these sections, call them by their usual names.' });
  else out.push({ id: 'headings', level: 'pass', title: 'Standard section headings', detail: 'Experience, Education and Skills are all there under names systems recognise.' });

  // Jobs without dates.
  const jobs = resume.work || [];
  const undated = jobs.filter((j) => !j.startDate && !j.endDate);
  if (jobs.length && undated.length) out.push({ id: 'dates', level: 'warn', title: plural(undated.length, 'job') + ' without readable dates', detail: 'Systems work out your years of experience from dates. Use “Mar 2021 – Present” or “03/2021 – 06/2023” on the same line as the job.', examples: undated.slice(0, 3).map((j) => clip([j.position, j.name].filter(Boolean).join(', ') || 'Untitled job')) });
  else if (jobs.length) out.push({ id: 'dates', level: 'pass', title: 'Every job has dates', detail: 'Found dates for all ' + plural(jobs.length, 'job') + '.' });

  // Bullets: numbers, weak openings, first person.
  const bullets = lines.filter((l) => l.bullet).map((l) => l.text);
  if (bullets.length) {
    const numbers = bullets.filter((t) => /\d/.test(t)).length;
    if (numbers < bullets.length * 0.3) out.push({ id: 'numbers', level: 'tip', title: 'Only ' + numbers + ' of ' + bullets.length + ' bullets have a number', detail: 'Results with a number (“cut costs 18%”, “120 clinics”, “team of 6”) stand out to recruiters and to search. Add one where it’s true.' });
    else out.push({ id: 'numbers', level: 'pass', title: numbers + ' of ' + bullets.length + ' bullets have a number', detail: 'Good: numbers make results concrete.' });
    const weak = bullets.filter((t) => WEAK.some((re) => re.test(t)));
    if (weak.length) out.push({ id: 'weak', level: 'tip', title: plural(weak.length, 'bullet') + ' start with a weak phrase', detail: '“Responsible for” and “Helped with” describe the job, not what you did. Start with what you did: “Built”, “Cut”, “Led”, “Shipped”.', examples: weak.slice(0, 3).map((t) => clip(t)) });
    const first = bullets.filter((t) => /\b(I|my|me)\b/.test(t));
    if (first.length) out.push({ id: 'first-person', level: 'tip', title: plural(first.length, 'bullet') + ' use “I” or “my”', detail: 'Resume bullets usually leave out the “I”. Start with the verb.', examples: first.slice(0, 2).map((t) => clip(t)) });
    const long = bullets.filter((t) => t.split(/\s+/).length > 40);
    if (long.length) out.push({ id: 'long-bullets', level: 'tip', title: plural(long.length, 'bullet') + ' over 40 words', detail: 'Recruiters skim. One or two lines per bullet reads best.' });
  } else if (jobs.length) out.push({ id: 'bullets', level: 'tip', title: 'No bullet points found', detail: 'Short bullets under each job are easier to skim than paragraphs, for people and for parsers.' });

  const cliches = [...new Set((text.match(CLICHE) || []).map((c) => c.toLowerCase()))];
  if (cliches.length) out.push({ id: 'cliches', level: 'tip', title: plural(cliches.length, 'stock phrase'), detail: 'Recruiters skim past these, and several are common in AI-written text. Swap them for what you actually did.', examples: cliches.slice(0, 8) });

  const words = text.split(/\s+/).filter(Boolean).length;
  if (words < 150) out.push({ id: 'short', level: 'warn', title: 'Only ' + words + ' words', detail: 'That is very little for a system to match against. Most resumes run 300 to 800 words.' });
  else if (words > 1200) out.push({ id: 'wordy', level: 'tip', title: words.toLocaleString() + ' words', detail: 'That is long for a resume. Cut older or less relevant detail.' });
  return words;
}

// ---------- The report ----------

// pages: from pdf-extract (a PDF). blocks: from docx-read (a Word file).
// text: plain text. Pass one.
export function atsReport({ pages, blocks, text } = {}) {
  const out = [];
  let lines;
  if (pages) { if (!pdfChecks(pages, out)) return { findings: out, resume: null, text: '' }; lines = linesFromPages(pages); }
  else if (blocks) { docxChecks(blocks, out); lines = linesFromBlocks(blocks); }
  else lines = linesFromText(text || '');
  const resume = parseResume(lines);
  const words = contentChecks(lines, resume, out);
  const order = { fail: 0, warn: 1, tip: 2, pass: 3 };
  out.sort((a, b) => order[a.level] - order[b.level]);
  return { findings: out, resume, text: lines.map((l) => (l.bullet ? '• ' : '') + l.text.replace(/\t/g, '  ')).join('\n'), words, pages: pages?.length || 0 };
}

// ---------- Job description match ----------

const STOP = new Set(('a about above across after again against all also am an and any are as at be because been before being below between both but by can could did do does doing down during each either etc few for from further had has have having he her here hers him his how i if in into is it its itself just let may me might more most must my no nor not now of off on once only or other our ours out over own per same she should so some such than that the their them then there these they this those through to too under until up upon us very via was we were what when where which while who whom why will with within without would yet you your yours '
  // Job-ad filler that says nothing about the job.
  + 'ability able across own run runs turn use used uses measure maintain contribute partner partners ship shipping lead leading show showing bring brings clear closely end impact change changes decisions findings thousands features quality comfortable presenting want wants love enjoy need needs include includes provide provides support supporting ensure ensuring drive driving deliver delivering build building create creating manage managing develop developing collaborate collaborating like key multiple various within best high fast quickly applicant applicants apply benefits bonus candidate candidates company competitive culture day days degree desired environment equal employer employment excellent experience experienced familiarity full get good great help ideal ideally including join looking make new nice offer opportunity part plus position preferred proven related required requirement requirements responsibilities responsible role salary seeking skill skills strong success successful team teams time understanding using well work working world year years you’ll we’re you’re who’ll etc. e.g. i.e. based level knowledge')
  .split(/\s+/));
// Words that mean the same thing in a resume and a job ad.
const ALIASES = [['javascript', 'js'], ['typescript', 'ts'], ['kubernetes', 'k8s'], ['machine learning', 'ml'], ['artificial intelligence', 'ai'], ['amazon web services', 'aws'], ['google cloud', 'gcp', 'google cloud platform'], ['user experience', 'ux'], ['user interface', 'ui'], ['postgresql', 'postgres'], ['node.js', 'node', 'nodejs'], ['react', 'react.js', 'reactjs'], ['vue', 'vue.js', 'vuejs'], ['next.js', 'nextjs'], ['search engine optimization', 'seo', 'search engine optimisation'], ['customer relationship management', 'crm'], ['continuous integration', 'ci/cd', 'ci'], ['natural language processing', 'nlp'], ['quality assurance', 'qa'], ['microsoft excel', 'excel', 'ms excel'], ['microsoft office', 'ms office'], ['power bi', 'powerbi'], ['c#', 'c sharp'], ['objective-c', 'objc'], ['b2b', 'business to business'], ['saas', 'software as a service'], ['a/b testing', 'ab testing', 'split testing'], ['key performance indicators', 'kpis', 'kpi'], ['return on investment', 'roi'], ['go', 'golang'], ['product manager', 'pm'], ['project management', 'pmp']];
const aliasOf = new Map(ALIASES.flatMap((group) => group.map((w) => [w, group[0]])));

// A light stemmer: enough that "manage", "managed" and "managing" match.
export function stem(word) {
  let w = word.toLowerCase();
  if (w.length <= 3 || /[^a-z]/.test(w)) return w;
  for (const [suffix, keep] of [['ational', 'ate'], ['ation', 'ate'], ['ization', 'ize'], ['isation', 'ize'], ['iveness', 'ive'], ['fulness', 'ful'], ['ousness', 'ous'], ['ements', ''], ['ement', ''], ['ments', ''], ['ment', ''], ['ings', ''], ['ing', ''], ['ies', 'y'], ['ied', 'y'], ['ers', ''], ['er', ''], ['ed', ''], ['es', ''], ['s', ''], ['ly', '']]) {
    if (w.endsWith(suffix) && w.length - suffix.length >= 3) { w = w.slice(0, -suffix.length) + keep; break; }
  }
  return w.replace(/e$/, '').replace(/([bcdfgklmnprt])\1$/, '$1');
}

const TOKEN = /[A-Za-z0-9][A-Za-z0-9+#./&'-]*[A-Za-z0-9+#]|[A-Za-z0-9]/g;
const tokensOf = (text) => (String(text).replace(/[‘’]/g, "'").match(TOKEN) || []).map((t) => t.replace(/[.']+$/, '')).filter((t) => /[A-Za-z]/.test(t) && !/^[A-Za-z]+'(?:ll|re|ve|d|s|m|t)$/i.test(t));
const canon = (phrase) => aliasOf.get(phrase.toLowerCase()) || phrase.toLowerCase();
const stemPhrase = (phrase) => canon(phrase).split(/\s+/).map(stem).join(' ');

// The terms a job description cares about, best first: repeated words and
// two-word phrases, and names written the way products and tools are.
export function jobTerms(job, { limit = 30 } = {}) {
  const sentences = String(job || '').split(/[\n!?;:•·,()\[\]{}|–—"“”]+|\.(?=\s|$)|\s[-/]\s/);
  const counts = new Map(), shown = new Map();
  const add = (phrase, weight) => {
    const key = stemPhrase(phrase);
    if (!key || key.length < 2) return;
    counts.set(key, (counts.get(key) || 0) + weight);
    if (!shown.has(key) || phrase.length < shown.get(key).length) shown.set(key, aliasOf.has(phrase.toLowerCase()) ? phrase : phrase);
  };
  for (const sentence of sentences) {
    const words = tokensOf(sentence);
    words.forEach((w, i) => {
      const lower = w.toLowerCase();
      if (STOP.has(lower) || /^\d+$/.test(w)) return;
      // A capitalised word mid-sentence, an acronym or a word with symbols
      // (C++, CI/CD, Node.js) is usually a tool, product or qualification.
      const named = (i > 0 && /^[A-Z]/.test(w)) || /^[A-Z0-9]{2,}$/.test(w) || /[+#./]/.test(w);
      add(w, named ? 1.6 : 1);
      const next = words[i + 1];
      if (next && !STOP.has(next.toLowerCase()) && !/^\d+$/.test(next)) add(w + ' ' + next, named || /^[A-Z]/.test(next) ? 1.6 : 1.4);
    });
  }
  // Everything counts, but repeated words and named tools rank first; a
  // two-word phrase seen once ranks just above a single word seen once.
  const terms = [...counts].map(([key, weight]) => ({ key, term: shown.get(key), weight: key.includes(' ') && weight < 2.8 ? weight * 0.85 : weight }))
    .sort((a, b) => b.weight - a.weight || a.term.localeCompare(b.term));
  // A word that only appears inside a kept phrase is covered by the phrase.
  const phrases = terms.filter((t) => t.key.includes(' '));
  return terms.filter((t) => t.key.includes(' ') || !phrases.some((p) => p.key.split(' ').includes(t.key) && p.weight >= t.weight)).slice(0, limit);
}

// Which job terms the resume has, and how often.
export function keywordMatch(resumeText, job) {
  const terms = jobTerms(job);
  const words = tokensOf(String(resumeText || ''));
  const stems = words.map((w) => stem(canon(w)));
  const pairs = words.map((w, i) => i + 1 < words.length ? stemPhrase(w + ' ' + words[i + 1]) : '');
  const lower = String(resumeText || '').toLowerCase().replace(/\s+/g, ' ');
  const escape = (t) => t.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
  const count = (key, term) => {
    // Names with more than two words, and the other names for a term, are
    // found as whole phrases.
    const group = ALIASES.find((g) => g[0] === canon(term));
    const hits = (group || []).reduce((n, a) => n + (lower.match(new RegExp('(?<![\\w+#.])' + escape(a) + '(?![\\w+#])', 'g')) || []).length, 0);
    return group ? hits : key.includes(' ') ? pairs.filter((p) => p === key).length : stems.filter((s) => s === key).length;
  };
  const rows = terms.map((t) => ({ term: t.term, weight: Math.round(t.weight * 10) / 10, count: count(t.key, t.term) }));
  return { terms: rows, found: rows.filter((r) => r.count).length, total: rows.length };
}

// ---------- Job match ----------
//
// Reads a job ad the way a recruiter's search does. Pay and perks lines, and
// whole "Benefits" or "What we offer" parts, are left out. Terms under a
// requirements heading count 1.5 times, known skills twice, and two-word
// phrases a little more. The employer, the place and the job title are never
// offered as terms to add. Coverage is weighted and kept apart from the
// resume score: one says how the resume is written, the other how well it
// fits this ad.

const OFFER_LINE = /\b(?:salary|salaries|compensation|equity|stock options?|bonus(?:es)?|holidays?|vacation|pto|paid time off|relocation|pension|401\s?\(?k\)?|perks?|stipend|parental leave|health insurance|dental|gym|per (?:year|annum|month|hour)|days? (?:of )?(?:annual )?leave|equal opportunity|regardless of|veteran status|sexual orientation|reasonable accommodations?)\b/i;
const OFFER_HEADING = /^(?:what we offer|what you(?:'|’| wi)ll get|benefits|perks|compensation|our offer|why (?:join|work)|what'?s in it for you|the package|pay and benefits|salary|about us|about the company|who we are|our (?:story|mission|values)|equal opportunity|how to apply)\b/i;
const WORK_HEADING = /^(?:about (?:the role|you|the team|the job|this role)|the role|role overview|responsibilities|key responsibilities|duties|what you(?:'|’| wi)ll (?:do|need|bring|get to do)|requirements|qualifications|skills|who you are|your profile|must[- ]haves?|nice[- ]to[- ]haves?|bonus points|preferred|minimum)\b/i;
const NEEDS_HEADING = /\b(?:requirements?|qualifications?|must[- ]have|nice[- ]to[- ]have|what you(?:'|’| a|)ll (?:need|bring)|about you|looking for|your (?:profile|background)|you (?:have|bring)|minimum|preferred|skills)\b/i;
const BULLET_START = /^[\s•▪◦‣·*–-]+/;

// The ad's lines that say what the job asks for, each marked when it sits
// under a requirements heading.
export function jobLines(job) {
  const out = [];
  let offer = false, needs = false;
  for (const raw of String(job || '').split(/\r?\n/)) {
    const line = raw.replace(BULLET_START, '').trim();
    if (!line) continue;
    const heading = !BULLET_START.test(raw) && line.split(/\s+/).length <= 7 && !/[.!?]$/.test(line);
    const bare = line.replace(/[:：]$/, '');
    if (heading && OFFER_HEADING.test(bare)) { offer = true; continue; }
    if (heading && (WORK_HEADING.test(bare) || NEEDS_HEADING.test(bare))) { offer = false; needs = NEEDS_HEADING.test(bare); continue; }
    if (offer) continue;
    if (OFFER_LINE.test(line) && !/\b(?:experience|skills?|knowledge|proficien|manage|build|develop|design|responsib|require)/i.test(line)) continue;
    out.push({ text: line, needs });
  }
  return out;
}

// The job title and employer an ad names near the top, so they're never
// offered as words to add: "Senior Designer at Fieldnote", "Fieldnote is
// hiring", "Fieldnote · Lisbon · Full-time".
export function adNames(job) {
  const text = String(job || '');
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const names = [];
  let role = '';
  const first = lines[0] || '';
  if (first && first.split(/\s+/).length <= 10 && !/[.!?]$/.test(first)) {
    const [title, ...rest] = first.split(/\s+(?:at|@|[—–|])\s+|\s+-\s+/);
    role = title.replace(/\(.*?\)/g, '').trim();
    for (const part of rest) names.push(part.replace(/\(.*?\)/g, '').trim());
    for (const m of first.matchAll(/\(([^)]*)\)/g)) names.push(...m[1].split(/[,/]/));
  }
  for (const m of text.matchAll(/(?:^|[.!?\n]\s*)([A-Z][\w'’&.-]*(?:\s+[A-Z][\w'’&.-]*){0,3})\s+(?:is|are)\s+(?:hiring|looking|recruiting|seeking)\b/g)) names.push(m[1]);
  for (const line of lines.slice(0, 4)) {
    const parts = line.split(/\s+·\s+/);
    if (parts.length > 1) names.push(...parts.slice(0, 2));
  }
  const unleveled = role.replace(/^(?:senior|sr\.?|junior|jr\.?|lead|staff|principal|associate|head of)\s+/i, '');
  return { role, unleveled, names: names.map((n) => n.trim()).filter((n) => n && n.split(/\s+/).length <= 4 && !HARD_SKILLS.has(n.toLowerCase())) };
}

// Generic nouns: dropped alone ("data", "design"), kept inside a phrase
// ("data modeling", "design systems").
const SOLO_GENERIC = new Set('design data product products system systems process processes customer customers user users client clients business solution solutions tool tools technology technologies platform platforms service services project projects stakeholder stakeholders engineer engineers manager managers people team flows flow results growth quality expert experts familiar familiarity proficient proficiency hiring interview interviews steps shared plus bonus nice role candidate opportunity mission'.split(' '));
const known = (set, phrase) => set.has(phrase) || set.has(phrase + 's') || (phrase.endsWith('s') && set.has(phrase.slice(0, -1)));
const kindOf = (phrase) => known(HARD_SKILLS, phrase) ? 'hard' : known(SOFT_SKILLS, phrase) ? 'soft' : 'other';

// options.ignored: term keys the person marked "not true for me".
export function jobMatch(resumeText, job, { ignored = [], limit = 30 } = {}) {
  const ad = String(job || '');
  const { role, unleveled, names } = adNames(ad);
  // Phrases that never count: the employer, places, the title.
  const banned = [...names, role, unleveled].filter((n) => n && n.split(/\s+/).length >= (n === role || n === unleveled ? 2 : 1)).map((n) => tokensOf(n).map((t) => t.toLowerCase()).join(' ')).filter(Boolean);
  const isBanned = (phrase) => banned.some((b) => (' ' + b + ' ').includes(' ' + phrase + ' '));
  // Everyday-word tools count only when written as names.
  const writtenAsName = Object.fromEntries(Object.entries(EVERYDAY).map(([w, re]) => [w, re.test(ad)]));
  const terms = new Map();
  const add = (phrase, shown, weight, needs) => {
    const lower = phrase.toLowerCase();
    if (lower in writtenAsName && !writtenAsName[lower]) return;
    if (isBanned(lower)) return;
    const key = stemPhrase(phrase);
    if (!key || key.length < 2) return;
    const kind = kindOf(canon(lower)) === 'other' ? kindOf(lower) : kindOf(canon(lower));
    const w = weight * (needs ? 1.5 : 1) * (kind === 'hard' ? 2 : 1);
    const t = terms.get(key);
    if (t) { t.weight += w; t.count++; if (kind !== 'other') t.kind = kind; if (shown.length < t.term.length) t.term = shown; return; }
    terms.set(key, { key, term: shown, weight: w, count: 1, kind });
  };
  // The title line names the job, not skills to add.
  const lines = jobLines(ad).filter((l, i) => !(i === 0 && role && l.text.includes(role)));
  for (const { text, needs } of lines) {
    for (const sentence of text.split(/[!?;:•·,()\[\]{}|–—"“”]+|\.(?=\s|$)|\s[-/]\s|\band\b|\bor\b/i)) {
      const words = tokensOf(sentence);
      words.forEach((w, i) => {
        const lower = w.toLowerCase();
        // Known multi-word skills first: "design systems", "a/b testing".
        for (const n of [4, 3, 2]) {
          const phrase = words.slice(i, i + n).join(' ');
          if (words.length >= i + n && (kindOf(phrase.toLowerCase()) !== 'other' || aliasOf.has(phrase.toLowerCase()))) add(phrase, phrase, 1.4, needs);
        }
        if (STOP.has(lower) || /^\d+$/.test(w)) return;
        const named = (i > 0 && /^[A-Z]/.test(w)) || /^[A-Z0-9]{2,}$/.test(w) || /[+#./]/.test(w);
        if (!SOLO_GENERIC.has(lower) || named) add(w, w, named ? 1.6 : 1, needs);
        const next = words[i + 1];
        if (next && !STOP.has(next.toLowerCase()) && !/^\d+$/.test(next)) {
          const pair = w + ' ' + next;
          if (kindOf(pair.toLowerCase()) === 'other') add(pair, pair, named || /^[A-Z]/.test(next) ? 1.5 : 1.2, needs);
        }
      });
    }
  }
  // Best first. A phrase already covered by a stronger one is dropped, so
  // "React", "React hooks" and "React hooks experience" aren't three gaps.
  const ranked = [...terms.values()].sort((a, b) => b.weight - a.weight || a.term.localeCompare(b.term));
  const chosen = [];
  for (const t of ranked) {
    if (chosen.length >= limit) break;
    const inside = (a, b) => (' ' + a + ' ').includes(' ' + b + ' ');
    if (chosen.some((c) => (inside(c.key, t.key) || inside(t.key, c.key)) && (t.weight <= c.weight || (c.kind === 'hard' && t.kind !== 'hard')))) continue;
    // A pair seen once that isn't a known skill is usually a verb and its object.
    if (t.key.includes(' ') && t.count < 2 && t.kind === 'other') continue;
    chosen.push(t);
  }
  const skip = new Set(ignored);
  const counted = keywordCounts(resumeText, chosen);
  const rows = chosen.map((t, i) => ({ term: t.term, key: t.key, kind: t.kind, weight: Math.round(t.weight * 10) / 10, count: counted[i], ignored: skip.has(t.key) }));
  const live = rows.filter((r) => !r.ignored);
  const total = live.reduce((n, r) => n + r.weight, 0), got = live.filter((r) => r.count).reduce((n, r) => n + r.weight, 0);
  const part = (kind) => ({ found: live.filter((r) => r.kind === kind && r.count).length, total: live.filter((r) => r.kind === kind).length });
  // Stuffing: a term far more often than the ad, and a real share of the text.
  const resumeWords = tokensOf(String(resumeText || '')).length || 1;
  const stuffed = live.filter((r) => r.count >= 8 && r.count / resumeWords >= 0.015).map((r) => r.term);
  return { terms: rows, percent: total ? Math.round((got / total) * 100) : 0, found: live.filter((r) => r.count).length, total: live.length, hard: part('hard'), soft: part('soft'), role, stuffed };
}

// How often each chosen term appears in the resume (aliases, stems, phrases).
function keywordCounts(resumeText, chosen) {
  const words = tokensOf(String(resumeText || ''));
  const stems = words.map((w) => stem(canon(w)));
  const pairs = words.map((w, i) => i + 1 < words.length ? stemPhrase(w + ' ' + words[i + 1]) : '');
  const lower = String(resumeText || '').toLowerCase().replace(/\s+/g, ' ');
  const escape = (t) => t.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
  return chosen.map((t) => {
    const group = ALIASES.find((g) => g[0] === canon(t.term));
    const forms = group || (t.key.split(' ').length > 2 ? [t.term.toLowerCase()] : null);
    if (forms) return forms.reduce((n, a) => n + (lower.match(new RegExp('(?<![\\w+#.])' + escape(a.toLowerCase()) + '(?![\\w+#])', 'g')) || []).length, 0);
    return t.key.includes(' ') ? pairs.filter((p) => p === t.key).length : stems.filter((s) => s === t.key).length;
  });
}

export { findDates, keywordCounts as countTerms, ALIASES };
