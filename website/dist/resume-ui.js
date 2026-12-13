// The resume builder: write or import a resume, pick a look, check it, and
// download it. The resume is kept in this browser's storage so it survives a
// reload; nothing leaves the tab.
import * as libs from './libs.js';
import { TEMPLATES, FONTS, SIZES, LINE_HEIGHTS, LABELS as LANGS, sectionTitle, bulletKey, SECTIONS, CUSTOM_FIELDS, sectionInfo, settingsOf, defaultOrder, spacingFor, normalize, emptyResume, sampleResume, formatDate, parseDate, toJsonResume, toPlainText, toMarkdown, toLatex, newId } from './resume-model.js';
import { resumePdf, coverLetterPdf } from './resume-pdf.js';
import { resumeDocx, coverLetterDocx } from './resume-docx.js';
import { importResume, lookSettings } from './resume-import.js';
import { atsReport, jobMatch, adNames } from './resume-ats.js';
import { tailorPlan, applyProposal } from './resume-tailor.js';
import { scoreResume, bulletIssues } from './resume-score.js';
import { PHRASES } from './resume-phrases.js';
import { toHtml, encodeShare, decodeShare } from './resume-share.js';
import { extractPages } from './pdf-extract.js';
import { blocksFromDocx } from './docx-read.js';
import { readZip, unpack } from './office-zip.js';
import { dropZone } from './files.js';
import * as island from './island.js';

const $ = (id) => document.getElementById(id);
const KEY = 'whitewash:resume:v1';
const PDF = 'application/pdf', DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
let state = { resume: null, versions: [], letter: {}, job: '', jobIgnored: [], jobs: [], tailor: { ad: '', skipped: [], backup: '' }, review: null };
let tab = 'content', visible = false, previewTimer = 0, previewGen = 0, lastPdf = null, lastMap = null, lastPages = 0, checkFile = null, thumbs = new Map();
// Check marks on the preview: numbered pins for findings, and the entries that
// mention the job-ad term picked last.
let pins = [], pickedTerm = null, ideaFamily = Object.keys(PHRASES)[0];

// ---------- Storage ----------

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (saved && typeof saved === 'object') state = { resume: saved.resume ? normalize(saved.resume) : null, versions: Array.isArray(saved.versions) ? saved.versions : [], letter: saved.letter || {}, job: saved.job || '', jobIgnored: Array.isArray(saved.jobIgnored) ? saved.jobIgnored : [], jobs: Array.isArray(saved.jobs) ? saved.jobs : [], tailor: saved.tailor && typeof saved.tailor === 'object' ? { ad: String(saved.tailor.ad || ''), skipped: Array.isArray(saved.tailor.skipped) ? saved.tailor.skipped : [], backup: String(saved.tailor.backup || '') } : { ad: '', skipped: [], backup: '' }, review: saved.review && typeof saved.review === 'object' ? { file: String(saved.review.file || ''), look: String(saved.review.look || '') } : null };
  } catch { /* private window or blocked storage: start empty */ }
}
let saveTimer = 0;
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* storage full or blocked */ } }, 300);
}
// Every edit: save, redraw the preview a moment later, and keep a step to undo.
function changed() { save(); schedulePreview(); clearTimeout(snapTimer); snapTimer = setTimeout(snapshot, 500); }

// ---------- Undo and redo ----------
// Typing inside one box is grouped into a single step (half a second apart).
let past = [], future = [], current = null, snapTimer = 0;
function snapshot() {
  clearTimeout(snapTimer);
  if (!state.resume) return;
  const now = JSON.stringify(state.resume);
  if (now === current) return;
  if (current) { past.push(current); if (past.length > 100) past.shift(); future = []; }
  current = now;
  drawUndo();
}
function resetHistory() { past = []; future = []; current = state.resume ? JSON.stringify(state.resume) : null; drawUndo(); }
function step(back) {
  snapshot();
  const from = back ? past : future, to = back ? future : past;
  if (!from.length) return;
  to.push(current); current = from.pop();
  state.resume = normalize(JSON.parse(current));
  save(); thumbs.clear(); renderTab(); drawUndo();
}
function drawUndo() { $('resume-undo').disabled = !past.length; $('resume-redo').disabled = !future.length; }

// ---------- Fit to one page ----------
// Smaller text first, then tighter spacing, then both, until it fits.
async function fitOnePage() {
  const s = S(), was = { size: s.size, spacing: s.spacing, margin: s.margin, lineHeight: s.lineHeight };
  // Never below 9.5 pt: smaller than that hurts more than a second page.
  const sizes = SIZES.filter((v) => v <= Number(s.size) && v >= 9.5).reverse();
  const spacings = ['roomy', 'normal', 'tight'].slice(Math.max(0, ['roomy', 'normal', 'tight'].indexOf(s.spacing)));
  const margins = s.margin === 'wide' || s.margin === 'auto' ? [s.margin, 'narrow'] : [s.margin];
  $('resume-status').textContent = 'Fitting…';
  for (const margin of margins) for (const spacing of spacings) for (const size of sizes) {
    Object.assign(s, { size, spacing, margin });
    const { pages } = await resumePdf(state.resume, libs);
    if (pages === 1) { changed(); renderTab(); island.done('Fits on one page', 'Text ' + size + ' pt, ' + spacing + ' spacing' + (margin !== was.margin ? ', narrow margins' : '')); return; }
  }
  Object.assign(s, was);
  schedulePreview();
  island.fail('Still more than one page', 'Even the smallest text and tightest spacing need another page. Cut older jobs or bullets.');
}

// ---------- Small DOM helpers ----------

const el = (tag, props = {}, ...kids) => {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') node.className = v;
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else if (k === 'text') node.textContent = v;
    else if (k === 'style') node.style.cssText = v;
    else if (k in node && k !== 'list') node[k] = v;
    else node.setAttribute(k, v === true ? '' : v);
  }
  node.append(...kids.flat().filter((k) => k !== null && k !== undefined && k !== false));
  return node;
};
const button = (text, onclick, cls = 'text-button', extra = {}) => el('button', { type: 'button', class: cls, text, onclick, ...extra });
const iconButton = (label, glyph, onclick, disabled) => el('button', { type: 'button', class: 'icon-btn', 'aria-label': label, title: label, text: glyph, onclick, disabled });

// A labelled input. `get`/`set` read and write the model.
function field(label, get, set, { multiline = false, rows = 3, placeholder = '', type = 'text', wide = false, hint = '', format = false } = {}) {
  const input = multiline ? el('textarea', { rows, placeholder, spellcheck: true }) : el('input', { type, placeholder, spellcheck: type === 'text' });
  input.value = get() ?? '';
  input.addEventListener('input', () => { set(input.value); changed(); });
  if (format) {
    // A div, not a label: a label would send clicks on B and I to the box.
    const box = el('div', { class: 'rf' + (wide ? ' wide' : '') });
    box.append(el('div', { class: 'rf-head' }, el('span', { text: label }), formatBar(box)), input);
    if (hint) box.append(el('small', { text: hint }));
    input.setAttribute('aria-label', label);
    return box;
  }
  return el('label', { class: 'rf' + (wide ? ' wide' : '') }, el('span', { text: label }), input, hint ? el('small', { text: hint }) : null);
}
// Dates are typed freely ("March 2021", "03/2021") and stored as ISO.
function dateField(label, get, set, { present = false } = {}) {
  const input = el('input', { type: 'text', placeholder: present ? 'Present' : 'Mar 2021', spellcheck: false });
  input.value = formatDate(get());
  input.addEventListener('input', () => { set(parseDate(input.value)); changed(); });
  input.addEventListener('blur', () => { input.value = formatDate(get()); });
  return el('label', { class: 'rf' }, el('span', { text: label }), input);
}
function listField(label, get, set, { lines = false, wide = true, placeholder = '' } = {}) {
  const input = lines ? el('textarea', { rows: 4, placeholder }) : el('input', { type: 'text', placeholder });
  input.value = (get() || []).join(lines ? '\n' : ', ');
  input.addEventListener('input', () => { set(input.value.split(lines ? /\n/ : /\s*,\s*/).map((s) => s.replace(/^\s*[•\-*]\s*/, '').trim()).filter(Boolean)); changed(); });
  return el('label', { class: 'rf' + (wide ? ' wide' : '') }, el('span', { text: label }), input);
}

// Bold, italic and links, typed as **bold**, *italic* and [text](https://…)
// so the plain text stays readable everywhere. The buttons wrap the selected
// words, or unwrap them when they're already wrapped.
function applyFormat(input, kind) {
  if (!input) return;
  const { selectionStart: a, selectionEnd: b, value } = input;
  const picked = value.slice(a, b) || (kind === 'link' ? 'link text' : 'text');
  const marks = { bold: ['**', '**'], italic: ['*', '*'] }[kind];
  let next, from, to;
  if (marks && value.slice(a - marks[0].length, a) === marks[0] && value.slice(b, b + marks[1].length) === marks[1]) {
    next = value.slice(0, a - marks[0].length) + value.slice(a, b) + value.slice(b + marks[1].length);
    from = a - marks[0].length; to = b - marks[0].length;
  } else if (marks) {
    next = value.slice(0, a) + marks[0] + picked + marks[1] + value.slice(b);
    from = a + marks[0].length; to = from + picked.length;
  } else {
    const url = /^(https?:\/\/|www\.)/i.test(picked) ? picked : 'https://';
    next = value.slice(0, a) + '[' + picked + '](' + url + ')' + value.slice(b);
    from = a + picked.length + 3; to = from + url.length;
  }
  input.value = next;
  input.focus(); input.setSelectionRange(from, to);
  input.dispatchEvent(new Event('input', { bubbles: true }));
}
// B, I and Link for the text boxes in `box`: they act on the one last used.
function formatBar(box) {
  let last = null;
  box.addEventListener('focusin', (e) => { if (e.target.tagName === 'TEXTAREA') last = e.target; });
  const b = (label, text, kind, tip) => el('button', { type: 'button', class: 'fmt-btn fmt-' + kind, text, 'aria-label': label, 'data-tip': tip, onmousedown: (e) => e.preventDefault(), onclick: () => applyFormat(last || box.querySelector('textarea'), kind) });
  return el('span', { class: 'fmt-bar' }, b('Bold', 'B', 'bold', 'Bold (Ctrl+B)'), b('Italic', 'I', 'italic', 'Italic (Ctrl+I)'), b('Link', 'Link', 'link', 'Link (Ctrl+K)'));
}

// One row per bullet, so each point can be rewritten, moved, switched off
// for this version or dropped on its own. Enter starts a new bullet; pasting
// several lines splits them. Each row shows what could be better about it.
function bulletField(label, get, set, { ended = () => false } = {}) {
  const box = el('div', { class: 'rf wide rbullets' });
  const ideas = el('div', { class: 'rideas', hidden: true });
  box.append(el('div', { class: 'rf-head' }, el('span', { text: label }), el('span', { class: 'fmt-bar' }, formatBar(box), el('button', { type: 'button', class: 'fmt-btn', text: 'Ideas', 'data-tip': 'Example bullets to adapt', 'aria-expanded': 'false', onclick: (e) => { ideas.hidden = !ideas.hidden; e.target.setAttribute('aria-expanded', String(!ideas.hidden)); if (!ideas.hidden) drawIdeas(); } }))), ideas);
  const list = el('ol', { class: 'rbullet-list' });
  // Example bullets: one click adds it, with the first [ ] picked to type over.
  function drawIdeas() {
    const pick = el('select', { 'aria-label': 'Kind of job', onchange: (e) => { ideaFamily = e.target.value; drawIdeas(); } }, ...Object.keys(PHRASES).map((k) => el('option', { value: k, text: k, selected: k === ideaFamily || undefined })));
    ideas.replaceChildren(pick, el('div', { class: 'rideas-list' }, ...PHRASES[ideaFamily].map((text) => el('button', { type: 'button', class: 'ridea', text, onclick: () => {
      const now = items().filter((b) => b.trim()); now.push(text); set(now); changed(); draw(now.length - 1);
      const input = list.querySelectorAll('textarea')[now.length - 1], at = text.indexOf('[');
      if (input && at >= 0) input.setSelectionRange(at, text.indexOf(']', at) + 1);
    } }))), el('small', { text: 'Swap each [ ] for your own facts. The score flags any you miss.' }));
  }
  const items = () => (get() || []).slice();
  const commit = (next, focus) => { set(next.map((b) => b.trim()).filter((b, i, all) => b || i === focus)); changed(); draw(focus); };
  const isOff = (text) => S().off.includes(bulletKey(text));
  function notesFor(text, line) {
    const issues = bulletIssues(text, { ended: ended() });
    line.replaceChildren(...issues.slice(0, 3).map((i) => el('span', { class: 'rbnote ' + i.id, text: i.note + (i.fix ? ': ' + i.fix.replace(/^Try /, 'try ') : '') })));
    line.hidden = !issues.length || !text.trim();
  }
  function draw(focus) {
    const bullets = items();
    if (!bullets.length) bullets.push('');
    list.replaceChildren(...bullets.map((text, i) => {
      const input = el('textarea', { rows: 1, spellcheck: true, placeholder: i === 0 ? 'Start with what you did, add a number: “Cut onboarding time by 40%”' : 'Another result', 'aria-label': 'Bullet ' + (i + 1) });
      input.value = text;
      const notes = el('div', { class: 'rnotes' });
      notesFor(text, notes);
      let noteTimer = 0;
      const fit = () => { input.style.height = 'auto'; input.style.height = input.scrollHeight + 2 + 'px'; };
      input.addEventListener('input', () => {
        const lines = input.value.split(/\n/).map((l) => l.replace(/^\s*[•\-*]\s*/, ''));
        const now = items();
        // A switched-off bullet stays off while it's edited.
        const was = bulletKey(now[i] || ''), off = S().off;
        if (off.includes(was)) S().off = off.map((k) => k === was ? bulletKey(lines[0]) : k);
        now[i] = lines[0];
        if (lines.length > 1) { now.splice(i + 1, 0, ...lines.slice(1)); commit(now, i + lines.length - 1); return; }
        set(now.filter((b, k) => b.trim() || k === i)); changed(); fit();
        clearTimeout(noteTimer); noteTimer = setTimeout(() => notesFor(input.value, notes), 400);
      });
      input.addEventListener('keydown', (event) => {
        if (event.key === 'Backspace' && !input.value && bullets.length > 1) { event.preventDefault(); const now = items(); now.splice(i, 1); commit(now, Math.max(0, i - 1)); }
      });
      requestAnimationFrame(fit);
      const off = isOff(text);
      const tools = el('span', { class: 'rbullet-tools' },
        iconButton(off ? 'Put it back in this version' : 'Leave it out of this version', off ? '◌' : '●', () => { const k = bulletKey(items()[i] || ''); S().off = off ? S().off.filter((x) => x !== k) : [...S().off, k]; changed(); draw(-1); }),
        iconButton('Move up', '↑', () => { const now = items(); [now[i - 1], now[i]] = [now[i], now[i - 1]]; commit(now, i - 1); }, i === 0),
        iconButton('Move down', '↓', () => { const now = items(); [now[i + 1], now[i]] = [now[i], now[i + 1]]; commit(now, i + 1); }, i >= bullets.length - 1),
        iconButton('Remove bullet', '×', () => { const now = items(); now.splice(i, 1); commit(now, -1); }));
      return el('li', { class: off ? 'off' : '', 'data-bullet': String(i) }, el('div', { class: 'rbullet-main' }, input, notes), tools);
    }));
    if (focus >= 0) { const target = list.querySelectorAll('textarea')[focus]; if (target) { target.focus(); target.setSelectionRange(target.value.length, target.value.length); } }
  }
  draw(-1);
  box.append(list, button('+ Add a bullet', () => { const now = items(); now.push(''); set(now); draw(now.length - 1); }));
  return box;
}

const LABELS = { position: 'Job title', name: 'Name', location: 'Location', startDate: 'Start', endDate: 'End', url: 'Link', summary: 'Description', highlights: 'Bullet points', keywords: 'Items, separated by commas', courses: 'Courses, separated by commas', date: 'Date', releaseDate: 'Date', issuer: 'Issued by', awarder: 'From', publisher: 'Published in', organization: 'Organisation', language: 'Language', fluency: 'Level', reference: 'Reference', description: 'One line about it', area: 'Subject', studyType: 'Degree', institution: 'School', score: 'Grade', title: 'Title', subtitle: 'Subtitle' };
const DATES = ['startDate', 'endDate', 'date', 'releaseDate'];
const LISTS = ['highlights', 'keywords', 'courses'];

// ---------- Section order ----------

const S = () => state.resume.meta.whitewash;
function fullOrder() {
  const s = S();
  const known = SECTIONS.map((x) => x.key).concat(s.custom.map((c) => 'custom:' + c.id));
  return [...new Set([...s.order.filter((k) => known.includes(k)), ...defaultOrder(s.template).filter((k) => known.includes(k)), ...known])];
}
const titleOf = (key) => key.startsWith('custom:') ? S().custom.find((c) => 'custom:' + c.id === key)?.title || 'Section' : S().titles[key] || sectionTitle(key, S().lang);
const itemsOf = (key) => key.startsWith('custom:') ? S().custom.find((c) => 'custom:' + c.id === key).items : state.resume[key];
const fieldsOf = (key) => key.startsWith('custom:') ? CUSTOM_FIELDS : sectionInfo(key).fields;
const blank = (fields) => Object.fromEntries(fields.map((f) => [f, LISTS.includes(f) ? [] : '']));
const filled = (item) => Object.values(item || {}).some((v) => Array.isArray(v) ? v.length : !!v);

// ---------- Content tab ----------

function renderContent() {
  const r = state.resume, b = r.basics;
  const about = el('section', { class: 'rcard', 'data-key': 'basics' },
    el('h3', { text: 'About you' }),
    el('div', { class: 'rgrid' },
      field('Full name', () => b.name, (v) => { b.name = v; }),
      field('Job title', () => b.label, (v) => { b.label = v; }, { placeholder: 'Senior Product Designer' }),
      field('Email', () => b.email, (v) => { b.email = v; }, { type: 'email' }),
      field('Phone', () => b.phone, (v) => { b.phone = v; }, { type: 'tel' }),
      field('City', () => b.location.city, (v) => { b.location.city = v; }),
      field('Region or country', () => b.location.region, (v) => { b.location.region = v; }),
      field('Website', () => b.url, (v) => { b.url = v; }, { type: 'url', placeholder: 'yourname.com' }),
    ),
    profilesEditor(b),
    photoEditor(b),
  );
  const list = el('div', { class: 'rsections' });
  const order = fullOrder();
  order.forEach((key, i) => list.append(sectionCard(key, i, order)));
  const add = el('div', { class: 'radd' }, button('+ Add a section', () => { S().custom.push({ id: newId(), title: 'New section', items: [blank(CUSTOM_FIELDS)] }); S().order = [...fullOrder()]; changed(); renderContent(); setTimeout(() => list.lastElementChild?.querySelector('summary')?.scrollIntoView({ block: 'center' }), 0); }));
  $('resume-content').replaceChildren(...[reviewCard(), about, list, add].filter(Boolean));
}

// After an import: what was read, what is missing, and a way to each part.
// Reading a resume is guesswork, so this asks for a look before anything else.
function reviewCard() {
  if (!state.review) return null;
  const r = state.resume, b = r.basics, s = S();
  const count = (n, one, many) => n + ' ' + (n === 1 ? one : many);
  const rows = [
    ['Name', b.name, { key: 'basics' }], ['Email', b.email, { key: 'basics' }], ['Phone', b.phone, { key: 'basics' }],
    ['Experience', r.work.filter(filled).length ? count(r.work.filter(filled).length, 'job', 'jobs') + (r.work.some((w) => filled(w) && !w.startDate) ? ', some without dates' : '') : '', { key: 'work' }],
    ['Education', r.education.filter(filled).length ? count(r.education.filter(filled).length, 'school', 'schools') : '', { key: 'education' }],
    ['Skills', r.skills.filter(filled).length ? count(r.skills.reduce((n, k) => n + k.keywords.length, 0), 'skill', 'skills') : '', { key: 'skills' }],
  ];
  const more = fullOrder().filter((k) => !['summary', 'work', 'education', 'skills'].includes(k) && itemsOf(k).some(filled)).map((k) => [titleOf(k), count(itemsOf(k).filter(filled).length, 'entry', 'entries'), { key: k }]);
  if (b.summary) more.unshift(['Summary', 'Found', { key: 'summary' }]);
  const missing = rows.filter(([, v]) => !v).length;
  return el('section', { class: 'rcard rreview', 'aria-label': 'What was read from your file' },
    el('h3', { text: 'Check what we read from ' + state.review.file }),
    el('p', { class: 'rnote first', text: state.review.look + ' ' + (missing ? 'Some parts were not found: add them, or look for them in another section.' : 'Open each part and compare it with your file.') }),
    el('div', { class: 'rreview-rows' }, ...[...rows, ...more].map(([label, value, target]) => el('button', { type: 'button', class: 'rreview-row' + (value ? '' : ' missing'), onclick: () => reveal(target) },
      el('span', { text: label }), el('strong', { text: value || 'Not found' })))),
    el('div', { class: 'rbuttons' }, button('Looks right', () => { state.review = null; save(); renderContent(); }, 'primary small'), button('Try another look', () => { tab = 'design'; renderTab(); }, 'text-button')));
}

function profilesEditor(b) {
  const box = el('div', { class: 'rprofiles' });
  const draw = () => {
    box.replaceChildren(el('span', { class: 'rlabel', text: 'Profiles' }), ...b.profiles.map((p, i) => el('div', { class: 'rrow' },
      el('input', { type: 'text', value: p.network, placeholder: 'LinkedIn', 'aria-label': 'Network', oninput: (e) => { p.network = e.target.value; changed(); } }),
      el('input', { type: 'url', value: p.url, placeholder: 'linkedin.com/in/you', 'aria-label': 'Link', oninput: (e) => { p.url = e.target.value; changed(); } }),
      iconButton('Remove profile', '×', () => { b.profiles.splice(i, 1); changed(); draw(); }),
    )), button('+ Add a profile', () => { b.profiles.push({ network: '', username: '', url: '' }); changed(); draw(); }));
  };
  draw();
  return box;
}

function photoEditor(b) {
  const box = el('div', { class: 'rphoto' });
  const input = el('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp', hidden: true });
  const draw = () => {
    const on = S().photo && b.image;
    box.replaceChildren(...[input, el('span', { class: 'rlabel', text: 'Photo' }), on ? el('img', { src: b.image, alt: 'Your photo', width: 44, height: 44 }) : null,
      button(on ? 'Change' : 'Add a photo', () => input.click()), on ? button('Remove', () => { b.image = ''; S().photo = false; changed(); draw(); }) : null,
      el('small', { text: 'Leave it off for the US, UK and Canada.' })].filter(Boolean));
  };
  input.addEventListener('change', async () => {
    const file = input.files[0]; input.value = '';
    if (!file) return;
    try {
      // A small square JPEG: enough for print, and keeps storage small.
      const bitmap = await createImageBitmap(file);
      const side = Math.min(bitmap.width, bitmap.height), size = Math.min(400, side);
      const canvas = el('canvas', { width: size, height: size });
      canvas.getContext('2d').drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, size, size);
      b.image = canvas.toDataURL('image/jpeg', 0.86); S().photo = true;
      changed(); draw();
    } catch { island.fail('Couldn’t read that picture', 'Use a JPG or PNG.'); }
  });
  draw();
  return box;
}

function sectionCard(key, index, order) {
  const s = S(), custom = key.startsWith('custom:');
  const hidden = s.hidden.includes(key);
  const info = sectionInfo(key);
  const count = key === 'summary' ? (state.resume.basics.summary ? 1 : 0) : itemsOf(key).filter(filled).length;
  const card = el('details', { class: 'rcard rsection' + (hidden ? ' off' : ''), 'data-key': key, open: (count > 0 && !hidden && index < 3) || undefined });
  const move = (d) => { const o = fullOrder(); const j = index + d; if (j < 0 || j >= o.length) return; [o[index], o[j]] = [o[j], o[index]]; s.order = o; changed(); renderContent(); };
  const title = el('input', { class: 'rtitle', type: 'text', value: titleOf(key), 'aria-label': 'Section heading', onclick: (e) => e.preventDefault(), onkeydown: (e) => { if (e.key === ' ' || e.key === 'Enter') e.stopPropagation(); },
    oninput: (e) => { if (custom) s.custom.find((c) => 'custom:' + c.id === key).title = e.target.value; else s.titles[key] = e.target.value; changed(); } });
  card.append(el('summary', {},
    el('span', { class: 'rchev', 'aria-hidden': 'true' }), title,
    el('span', { class: 'rcount', text: hidden ? 'Hidden' : count ? String(count) : 'Empty' }),
    el('span', { class: 'rtools', onclick: (e) => e.preventDefault() },
      iconButton('Move up', '↑', () => move(-1), index === 0),
      iconButton('Move down', '↓', () => move(1), index === order.length - 1),
      iconButton(hidden ? 'Show on the resume' : 'Hide from the resume', hidden ? '◌' : '●', () => { s.hidden = hidden ? s.hidden.filter((k) => k !== key) : [...s.hidden, key]; changed(); renderContent(); }),
      custom ? iconButton('Delete section', '×', () => { s.custom = s.custom.filter((c) => 'custom:' + c.id !== key); s.order = s.order.filter((k) => k !== key); changed(); renderContent(); }) : null,
    )));
  const body = el('div', { class: 'rbody' });
  if (key === 'summary') body.append(field('Two or three lines on who you are and what you’re best at', () => state.resume.basics.summary, (v) => { state.resume.basics.summary = v; }, { multiline: true, rows: 4, wide: true, format: true }));
  else {
    const items = itemsOf(key), fields = fieldsOf(key);
    if (!items.length) items.push(blank(fields));
    items.forEach((item, i) => body.append(entryCard(key, items, item, i, fields)));
    body.append(button('+ Add ' + (info.kind === 'keywords' ? 'a group' : info.kind === 'pairs' ? 'a language' : 'an entry'), () => { items.push(blank(fields)); changed(); renderContent(); openSection(key); }));
  }
  card.append(body);
  return card;
}
const openSection = (key) => { const order = fullOrder(); const card = $('resume-content').querySelectorAll('.rsection')[order.indexOf(key)]; if (card) card.open = true; };

// Opens the editor at what a finding, a pin or a click on the preview points
// to: the header, a section, an entry or one bullet.
function reveal(target) {
  if (!target || !state.resume) return;
  if (target.key === 'design') { tab = 'design'; renderTab(); return; }
  if (tab !== 'content') { tab = 'content'; checkFile = null; renderTab(); }
  const root = $('resume-content');
  const card = root.querySelector('[data-key="' + CSS.escape(target.key) + '"]');
  if (!card) return;
  if (card.tagName === 'DETAILS') card.open = true;
  let spot = card;
  if (target.index !== undefined) spot = card.querySelector('.rentry[data-index="' + target.index + '"]') || card;
  let field = spot.querySelector('textarea, input:not([type=file])');
  if (target.text) {
    const want = bulletKey(target.text);
    field = [...spot.querySelectorAll('.rbullet-list textarea')].find((t) => bulletKey(t.value) === want) || field;
  }
  spot.scrollIntoView({ block: 'center', behavior: 'smooth' });
  spot.classList.remove('flash'); void spot.offsetWidth; spot.classList.add('flash');
  if (field) setTimeout(() => field.focus({ preventScroll: true }), 250);
}

function entryCard(key, items, item, i, fields) {
  const kind = key.startsWith('custom:') ? 'entry' : sectionInfo(key).kind;
  const box = el('div', { class: 'rentry', 'data-key': key, 'data-index': String(i) });
  const parts = [];
  for (const f of fields) {
    const label = (!key.startsWith('custom:') && sectionInfo(key).labels?.[f]) || LABELS[f] || f;
    if (DATES.includes(f)) parts.push(dateField(label, () => item[f], (v) => { item[f] = v; }, { present: f === 'endDate' && key !== 'education' }));
    else if (f === 'highlights') parts.push(bulletField(label, () => item[f], (v) => { item[f] = v; }, { ended: () => !['work', 'volunteer'].includes(key) || !!item.endDate }));
    else if (LISTS.includes(f)) parts.push(listField(label, () => item[f], (v) => { item[f] = v; }));
    else parts.push(field(label, () => item[f], (v) => { item[f] = v; }, { multiline: ['summary', 'reference'].includes(f), wide: ['summary', 'reference', 'url', 'description'].includes(f), format: f === 'summary' }));
  }
  const tools = el('div', { class: 'rentry-tools' },
    iconButton('Move up', '↑', () => { [items[i - 1], items[i]] = [items[i], items[i - 1]]; changed(); renderContent(); openSection(key); }, i === 0),
    iconButton('Move down', '↓', () => { [items[i + 1], items[i]] = [items[i], items[i + 1]]; changed(); renderContent(); openSection(key); }, i === items.length - 1),
    iconButton('Remove', '×', () => { items.splice(i, 1); changed(); renderContent(); openSection(key); }));
  box.append(el('div', { class: 'rgrid' + (kind === 'keywords' || kind === 'pairs' ? ' tight' : '') }, ...parts), tools);
  return box;
}

// ---------- Design tab ----------

// Fonts grouped by kind; each option shows in its own face where the
// browser has it, and the note says what the look-alikes are.
function fontPicker(s, set) {
  const select = el('select', { 'aria-label': 'Font', onchange: (e) => set('font', e.target.value) });
  for (const kind of ['sans', 'serif']) {
    const group = el('optgroup', { label: kind === 'sans' ? 'Sans serif' : 'Serif' });
    for (const f of FONTS.filter((x) => x.kind === kind)) group.append(el('option', { value: f.id, text: f.name, selected: f.id === s.font || undefined }));
    select.append(group);
  }
  const note = FONTS.find((f) => f.id === s.font)?.note;
  return el('label', { class: 'rf' }, el('span', { text: 'Font' }), select, note ? el('small', { text: note }) : null);
}
function sizeStepper(s, set) {
  const at = SIZES.indexOf(Number(s.size));
  return el('div', { class: 'rf' }, el('span', { text: 'Text size' }), el('div', { class: 'stepper' },
    iconButton('Smaller text', '−', () => set('size', SIZES[at - 1]), at <= 0),
    el('output', { text: s.size + ' pt' }),
    iconButton('Bigger text', '+', () => set('size', SIZES[at + 1]), at >= SIZES.length - 1)));
}

function renderDesign() {
  const s = S();
  const set = (k, v) => { s[k] = v; changed(); renderDesign(); };
  const grid = el('div', { class: 'tgrid' }, ...TEMPLATES.map((t) => el('button', { type: 'button', class: 'tcard' + (s.template === t.id ? ' active' : ''), 'aria-pressed': String(s.template === t.id), onclick: () => { s.template = t.id; s.font = t.font; s.accent = t.accent; s.spacing = spacingFor(t.id); s.order = []; changed(); renderDesign(); } },
    el('span', { class: 'tthumb', 'data-template': t.id }, thumbs.get(t.id + '|' + thumbKey()) ? el('img', { src: thumbs.get(t.id + '|' + thumbKey()), alt: '' }) : null),
    el('strong', { text: t.name }), el('small', { text: t.columns === 2 ? 'Two columns · for people' : 'One column · ATS-safe' }))));
  const seg = (label, key, options) => el('div', { class: 'rf' }, el('span', { text: label }), el('div', { class: 'seg', role: 'group', 'aria-label': label },
    ...options.map(([v, text]) => el('button', { type: 'button', class: s[key] === v ? 'active' : '', 'aria-pressed': String(s[key] === v), text, onclick: () => set(key, v) }))));
  const SWATCHES = ['1F2937', '1D4ED8', '0F766E', '7C2D12', '1E3A8A', '334155', '4338CA', '9D174D', '166534', '000000'];
  const colours = el('div', { class: 'rf' }, el('span', { text: 'Colour' }), el('div', { class: 'swatches' },
    ...SWATCHES.map((c) => el('button', { type: 'button', class: 'swatch' + (s.accent === c ? ' active' : ''), style: 'background:#' + c, 'aria-label': '#' + c, 'aria-pressed': String(s.accent === c), onclick: () => set('accent', c) })),
    el('input', { type: 'color', value: '#' + s.accent, 'aria-label': 'Pick any colour', onchange: (e) => set('accent', e.target.value.slice(1).toUpperCase()) })));
  $('resume-design').replaceChildren(
    el('section', { class: 'rcard' }, el('h3', { text: 'Template' }), grid),
    el('section', { class: 'rcard rgrid' },
      fontPicker(s, set),
      sizeStepper(s, set),
      seg('Margins', 'margin', [['auto', 'Auto'], ['narrow', 'Narrow'], ['normal', 'Normal'], ['wide', 'Wide']]),
      seg('Line spacing', 'lineHeight', [['auto', 'Auto'], ...LINE_HEIGHTS.map((v) => [v, String(v)])]),
      seg('Space between sections', 'spacing', [['tight', 'Tight'], ['normal', 'Normal'], ['roomy', 'Roomy']]),
      seg('Paper', 'page', [['a4', 'A4'], ['letter', 'Letter']]),
      seg('Dates', 'dates', [['mon-yyyy', 'Mar 2021'], ['mm/yyyy', '03/2021'], ['yyyy', '2021']]),
      seg('Heading capitals', 'headings', [['auto', 'As the look has it'], ['upper', 'CAPITALS'], ['as-typed', 'As typed']]),
      seg('Page numbers', 'pageNumbers', [[false, 'Off'], [true, 'On']]),
      el('label', { class: 'rf' }, el('span', { text: 'Language of headings and dates' }), el('select', { onchange: (e) => set('lang', e.target.value) }, ...Object.entries(LANGS).map(([id, l]) => el('option', { value: id, text: l.name, selected: s.lang === id || undefined })))),
      colours));
  drawThumbs();
}
const thumbKey = () => JSON.stringify([state.resume.basics, state.resume.work, state.resume.education, state.resume.skills]).length;
let thumbRun = 0;
async function drawThumbs() {
  const run = ++thumbRun, key = thumbKey();
  for (const t of TEMPLATES) {
    if (run !== thumbRun || tab !== 'design') return;
    const id = t.id + '|' + key;
    if (!thumbs.has(id)) {
      try {
        const copy = JSON.parse(JSON.stringify(state.resume));
        Object.assign(copy.meta.whitewash, { template: t.id, font: t.font, accent: t.accent, order: [], spacing: spacingFor(t.id) });
        const { bytes } = await resumePdf(copy, libs);
        const [canvas] = await renderToCanvases(bytes, 170, 1);
        thumbs.set(id, canvas.toDataURL('image/png'));
      } catch { continue; }
    }
    const slot = $('resume-design').querySelector('[data-template="' + t.id + '"]');
    if (slot && !slot.firstChild) slot.append(el('img', { src: thumbs.get(id), alt: '' }));
  }
}

// ---------- Preview ----------

async function renderToCanvases(bytes, width, maxPages = 8) {
  const pdfjs = await libs.pdfjs();
  const doc = await pdfjs.getDocument({ data: bytes.slice(), ...libs.pdfjsOptions() }).promise;
  const out = [];
  try {
    for (let n = 1; n <= Math.min(doc.numPages, maxPages); n++) {
      const page = await doc.getPage(n);
      const base = page.getViewport({ scale: 1 });
      const ratio = Math.min(2, globalThis.devicePixelRatio || 1);
      const viewport = page.getViewport({ scale: (width / base.width) * ratio });
      const canvas = el('canvas', { width: Math.ceil(viewport.width), height: Math.ceil(viewport.height), class: 'rpage' });
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport }).promise;
      out.push(canvas);
      page.cleanup();
    }
  } finally { await doc.destroy(); }
  return out;
}

function schedulePreview() {
  clearTimeout(previewTimer);
  previewTimer = setTimeout(drawPreview, 350);
}
// The boxes the PDF writer recorded, smallest first, so a click finds the
// bullet before the entry and the entry before the section.
const boxesAt = (page) => (lastMap?.map || []).filter((m) => m.page === page).sort((a, b) => a.w * a.h - b.w * b.h);
const sameTarget = (a, b) => a.key === b.key && (a.index ?? null) === (b.index ?? null) && (!b.text || bulletKey(a.text || '') === bulletKey(b.text));
function boxFor(target) { return (lastMap?.map || []).find((m) => sameTarget(m.target, target)) || (target.index !== undefined ? (lastMap?.map || []).find((m) => m.target.key === target.key && m.target.index === target.index && !m.target.text) : null) || (lastMap?.map || []).find((m) => m.target.key === target.key && m.target.index === undefined); }
// The entries whose text mentions a job-ad term.
function mentions(term) {
  const re = new RegExp('(?<![\\w+#])' + term.toLowerCase().replace(/[.*+?^${}()|[\]\\/]/g, '\\$&').replace(/s$/, '') + 's?(?![\\w+#])', 'i');
  return (lastMap?.map || []).filter((m) => !m.target.text && m.target.key !== 'basics' && (m.target.index !== undefined || ['summary', 'skills'].includes(m.target.key)) && re.test(textOf(m.target)));
}
function textOf(target) {
  const r = state.resume;
  if (target.key === 'summary') return r.basics.summary;
  if (target.key === 'skills' && target.index === undefined) return r.skills.flatMap((k) => k.keywords).join(' ');
  const items = target.key.startsWith('custom:') ? S().custom.find((c) => 'custom:' + c.id === target.key)?.items : r[target.key];
  return JSON.stringify(items?.[target.index] || '');
}
// Pins and highlights over the preview pages, in % of the page so they
// scale with it.
function drawLayer() {
  if (!lastMap) return;
  const [W, H] = lastMap.size;
  const place = (node, m) => { node.style.left = (m.x / W * 100) + '%'; node.style.top = (m.y / H * 100) + '%'; node.style.width = (m.w / W * 100) + '%'; node.style.height = (m.h / H * 100) + '%'; return node; };
  for (const wrap of $('resume-preview').querySelectorAll('.rpage-wrap.mapped')) {
    const page = Number(wrap.dataset.page), layer = wrap.querySelector('.rlayer');
    const marks = [];
    if (tab === 'check' && !checkFile) {
      if (pickedTerm) for (const m of mentions(pickedTerm)) if (m.page === page) marks.push(place(el('div', { class: 'rhl' }), m));
      const used = new Map();
      for (const pin of pins) {
        const m = boxFor(pin.target);
        if (!m || m.page !== page) continue;
        const stack = used.get(m) || 0; used.set(m, stack + 1);
        const node = el('button', { type: 'button', class: 'rpin ' + pin.severity, text: String(pin.n), 'aria-label': 'Issue ' + pin.n + ': ' + pin.title, 'data-tip': pin.title, onclick: (e) => { e.stopPropagation(); showFinding(pin.n); } });
        node.style.top = ((m.y + stack * 16) / H * 100) + '%';
        marks.push(node);
      }
    }
    layer.replaceChildren(...marks);
  }
}
function showFinding(n) {
  const card = document.getElementById('rfinding-' + n);
  if (!card) return;
  card.scrollIntoView({ block: 'center', behavior: 'smooth' });
  card.classList.remove('flash'); void card.offsetWidth; card.classList.add('flash');
}
// A click on the preview opens that bit in the editor.
$('resume-preview').addEventListener('click', (event) => {
  const wrap = event.target.closest('.rpage-wrap.mapped');
  if (!wrap || !lastMap || event.target.closest('.rpin')) return;
  const rect = wrap.getBoundingClientRect(), [W, H] = lastMap.size;
  const x = (event.clientX - rect.left) / rect.width * W, y = (event.clientY - rect.top) / rect.height * H;
  const hit = boxesAt(Number(wrap.dataset.page)).find((m) => x >= m.x - 2 && x <= m.x + m.w + 2 && y >= m.y - 1 && y <= m.y + m.h + 1);
  if (hit) reveal(hit.target);
});

async function drawPreview() {
  if (!visible || !state.resume) return;
  const gen = ++previewGen;
  $('resume-status').textContent = 'Updating…';
  try {
    const letter = tab === 'letter';
    const out = letter ? await coverLetterPdf(state.resume, letterData(), libs) : await resumePdf(state.resume, libs);
    const { bytes, pages } = out;
    if (gen !== previewGen) return;
    if (!letter) { lastPdf = bytes; lastMap = out; lastPages = pages; }
    const width = Math.max(280, $('resume-preview').clientWidth - 2);
    const canvases = await renderToCanvases(bytes, width);
    if (gen !== previewGen) return;
    $('resume-preview').replaceChildren(...canvases.map((canvas, n) => el('div', { class: 'rpage-wrap' + (letter ? '' : ' mapped'), 'data-page': String(n) }, canvas, el('div', { class: 'rlayer' }))));
    if (!letter) drawLayer();
    $('resume-status').textContent = pages === 1 ? '1 page' : pages + ' pages';
    $('resume-fit').hidden = letter || pages === 1;
    if (tab === 'check' && !checkFile) runCheck();
  } catch (error) {
    if (gen === previewGen) $('resume-status').textContent = 'Preview failed: ' + error.message;
  }
}

// ---------- Check tab ----------

function renderCheck() {
  const source = el('div', { class: 'seg', role: 'group', 'aria-label': 'What to check' },
    el('button', { type: 'button', class: checkFile ? '' : 'active', text: 'This resume', disabled: !state.resume, onclick: () => { checkFile = null; renderCheck(); runCheck(); } }),
    el('button', { type: 'button', class: checkFile ? 'active' : '', text: checkFile ? checkFile.name : 'Check a file…', onclick: () => $('resume-check-input').click() }));
  const job = el('textarea', { rows: 6, placeholder: 'Paste the job ad to see which of its words your resume has', value: state.job });
  job.addEventListener('input', () => { state.job = job.value; save(); clearTimeout(job.timer); job.timer = setTimeout(runCheck, 400); });
  $('resume-check').replaceChildren(
    el('section', { class: 'rcard' }, el('div', { class: 'rcheck-head' }, source), el('label', { class: 'rf wide' }, el('span', { text: 'Job ad (optional)' }), job)),
    el('div', { id: 'resume-report', 'aria-live': 'polite' }));
  if (!state.resume && !checkFile) $('resume-report').append(el('p', { class: 'rempty', text: 'Choose a resume file to check.' }));
  else runCheck();
}

let checkRun = 0;
async function runCheck() {
  const box = $('resume-report');
  if (!box) return;
  const run = ++checkRun;
  try {
    let report = null, score = null, text = '';
    const editable = !checkFile;
    if (checkFile) {
      const bytes = new Uint8Array(await checkFile.arrayBuffer()), name = checkFile.name.toLowerCase();
      if (name.endsWith('.pdf')) report = atsReport({ pages: await extractPages(bytes, { images: false }) });
      else if (name.endsWith('.docx')) report = atsReport({ blocks: (await blocksFromDocx(bytes)).blocks });
      else report = atsReport({ text: new TextDecoder().decode(bytes) });
      if (report.resume) score = scoreResume(report.resume, { pages: report.pages });
      text = report.text;
    } else {
      // The live check reads the resume itself; the file check reads the PDF
      // it makes, the way a tracking system would.
      score = scoreResume(state.resume, { pages: lastPages });
      text = toPlainText(state.resume);
      if (lastPdf) report = atsReport({ pages: await extractPages(lastPdf, { images: false }) });
    }
    if (run !== checkRun) return;
    pins = editable && score ? score.findings.map((f, i) => ({ n: i + 1, target: f.target, severity: f.severity, title: f.title })).filter((p) => p.target && p.target.key !== 'design') : [];
    box.replaceChildren(...(score ? scoreView(score, editable) : []), ...jobView(text), ...(report ? reportView(report) : []));
    drawLayer();
  } catch (error) { if (run === checkRun) box.replaceChildren(el('p', { class: 'office-error', text: error.message })); }
}

const LEVEL = { blocker: 'Fix', warning: 'Check', tip: 'Tip' };
// The score, its groups and every open finding, numbered like the pins on
// the preview. Ignore keeps a finding out of the score and the list.
function scoreView(score, editable) {
  const tone = score.score >= 80 ? 'good' : score.score >= 50 ? 'warn' : 'bad';
  const head = el('div', { class: 'rscore' },
    el('div', { class: 'rscore-num ' + tone }, el('strong', { text: String(score.score) }), el('small', { text: '/100' })),
    el('div', {}, el('strong', { class: 'rscore-verdict', text: score.verdict }),
      el('p', { text: 'How closely it follows what recruiters and tracking systems expect. Not a prediction of who gets hired.' }),
      score.capped ? el('p', { class: 'rscore-cap', text: 'Capped until the items marked Fix are sorted.' }) : null));
  const groups = el('div', { class: 'rgroups' }, ...score.groups.map((g) => {
    const bar = el('span', { class: 'rbar-fill' }); bar.style.width = g.score + '%';
    return el('div', { class: 'rgroup' }, el('span', { text: g.title }), el('span', { class: 'rbar' }, bar), el('small', { text: g.passed + ' of ' + g.total }));
  }));
  const list = el('ol', { class: 'rfindings' }, ...score.findings.map((f, i) => el('li', { class: f.severity, id: 'rfinding-' + (i + 1) },
    el('span', { class: 'rnum', text: String(i + 1) }),
    el('div', {},
      el('span', { class: 'rsev', text: LEVEL[f.severity] }), el('strong', { text: f.title }), el('p', { text: f.detail }),
      f.examples?.length ? el('p', { class: 'rexamples', text: f.examples.map((x) => '“' + x + '”').join('  ') }) : null,
      editable ? el('div', { class: 'rbuttons' },
        f.target ? button(f.target.key === 'design' ? 'Open Design' : 'Show me', () => reveal(f.target), 'text-button small') : null,
        f.targets?.length > 1 ? button('Next one', () => { f.at = ((f.at ?? 0) + 1) % f.targets.length; reveal(f.targets[f.at]); }, 'text-button small') : null,
        button(f.severity === 'tip' ? 'Hide tip' : 'Ignore', () => { S().ignored = [...S().ignored, f.key]; changed(); runCheck(); }, 'text-button small', { 'data-tip': 'Keep it out of the score. Bring it back below.' })) : null))));
  const out = [el('section', { class: 'rcard' }, el('h3', { text: 'Resume score' }), head, groups, score.findings.length ? list : el('p', { class: 'rnote', text: 'Nothing left to fix. Paste a job ad above to tailor it.' }))];
  if (editable && score.ignored.length) out[0].append(el('details', { class: 'rignored' }, el('summary', { text: score.ignored.length + ' ignored' }),
    el('ul', {}, ...score.ignored.map((f) => el('li', {}, el('span', { text: f.title }), button('Bring back', () => { S().ignored = S().ignored.filter((k) => k !== f.key); changed(); runCheck(); }, 'text-button small'))))));
  return out;
}

// How the resume covers a job ad. Kept apart from the score: one says how
// the resume is written, the other how well it fits this ad.
function jobView(text) {
  if (!state.job.trim() || !text) return [];
  const m = jobMatch(text, state.job, { ignored: state.jobIgnored });
  const chip = (t) => el('span', { class: 'rterm ' + (t.count ? 'yes' : 'no') + (t.kind !== 'other' ? ' ' + t.kind : '') + (pickedTerm === t.term ? ' picked' : '') },
    el('button', { type: 'button', class: 'rterm-name', text: (t.count ? '✓ ' : '') + t.term, 'aria-pressed': String(pickedTerm === t.term), 'data-tip': t.count ? 'In your resume ' + t.count + '×. Click to mark where.' : (t.kind === 'hard' ? 'A skill' : t.kind === 'soft' ? 'A soft skill' : 'A word') + ' the ad uses that your resume doesn’t', onclick: () => { pickedTerm = pickedTerm === t.term ? null : t.term; runCheck(); } }),
    el('button', { type: 'button', class: 'rterm-x', text: '×', 'aria-label': 'Not true for me: leave ' + t.term + ' out', 'data-tip': 'Not true for me', onclick: () => { state.jobIgnored = [...state.jobIgnored, t.key]; save(); runCheck(); } }));
  const live = m.terms.filter((t) => !t.ignored);
  const missing = live.filter((t) => !t.count), found = live.filter((t) => t.count);
  const role = m.role || 'this job';
  const card = el('section', { class: 'rcard' },
    el('h3', { text: 'Job match: ' + m.percent + '%' }),
    el('p', { class: 'rmatch-sum', text: 'Skills ' + m.hard.found + ' of ' + m.hard.total + '  ·  Soft skills ' + m.soft.found + ' of ' + m.soft.total + '  ·  All terms ' + m.found + ' of ' + m.total }),
    missing.length ? el('div', {}, el('span', { class: 'rlabel', text: 'Missing' }), el('div', { class: 'rterms' }, ...missing.map(chip))) : null,
    found.length ? el('div', {}, el('span', { class: 'rlabel', text: 'In your resume' }), el('div', { class: 'rterms' }, ...found.map(chip))) : null,
    m.stuffed.length ? el('p', { class: 'rscore-cap', text: 'Repeated a lot: ' + m.stuffed.join(', ') + '. Recruiters read heavy repetition as keyword stuffing.' }) : null,
    el('p', { class: 'rnote', text: 'Add a missing term only where it’s true, in the ad’s wording. × hides one that doesn’t apply to you.' }),
    m.terms.some((t) => t.ignored) ? button('Show hidden terms (' + m.terms.filter((t) => t.ignored).length + ')', () => { state.jobIgnored = []; save(); runCheck(); }, 'text-button small') : null,
    !checkFile ? el('div', { class: 'rbuttons' },
      button('Tailor to this job', () => { tab = 'tailor'; renderTab(); }, 'primary small', { 'data-tip': 'A list of changes to accept or skip' }),
      button('Save a copy for this job', () => { const v = saveVersion(role); trackJob({ versionId: v.id }); island.done('Saved a copy', 'Tailor this one freely. Your copy for ' + role + ' is under More › Versions.'); }, 'text-button'),
      button('Track this job', () => { trackJob(); island.done('Added to Jobs', role); }, 'text-button')) : null);
  return [card];
}

function reportView(report) {
  const counts = { fail: 0, warn: 0, tip: 0, pass: 0 };
  for (const f of report.findings) counts[f.level]++;
  const LABEL = { fail: 'Fix', warn: 'Check', tip: 'Tip', pass: 'OK' };
  const summary = el('div', { class: 'rsummary' }, ...['fail', 'warn', 'tip', 'pass'].map((l) => el('span', { class: 'rbadge ' + l, text: counts[l] + ' ' + { fail: 'to fix', warn: 'to check', tip: 'tips', pass: 'passed' }[l] })));
  const list = el('ul', { class: 'rfindings' }, ...report.findings.map((f) => el('li', { class: f.level },
    el('span', { class: 'rlevel', text: LABEL[f.level] }),
    el('div', {}, el('strong', { text: f.title }), el('p', { text: f.detail }), f.examples?.length ? el('p', { class: 'rexamples', text: f.examples.map((x) => '“' + x + '”').join('  ') }) : null))));
  const out = [el('section', { class: 'rcard' }, el('h3', { text: checkFile ? 'How software reads this file' : 'How software reads your PDF' }), summary, list)];
  if (report.resume) {
    const r = report.resume;
    const rows = [['Name', r.basics.name], ['Email', r.basics.email], ['Phone', r.basics.phone], ['Jobs', r.work.map((w) => [w.position, w.name].filter(Boolean).join(', ') + (w.startDate ? ' (' + formatDate(w.startDate) + ' – ' + (formatDate(w.endDate) || 'Present') + ')' : '')).join('; ')], ['Education', r.education.map((e) => [e.studyType, e.area, e.institution].filter(Boolean).join(', ')).join('; ')], ['Skills', r.skills.flatMap((s) => s.keywords).slice(0, 20).join(', ')]];
    out.push(el('section', { class: 'rcard' }, el('h3', { text: 'What a parser reads' }),
      el('dl', { class: 'rparsed' }, ...rows.flatMap(([k, v]) => [el('dt', { text: k }), el('dd', { class: v ? '' : 'missing', text: v || 'Not found' })])),
      checkFile ? button('Open in the builder', async () => { await importFile(checkFile); }, 'primary small') : null,
      el('details', { class: 'rraw' }, el('summary', { text: 'Show the plain text' }), el('pre', { text: report.text }))));
  }
  return out;
}

// ---------- Cover letter tab ----------

const letterData = () => ({ date: state.letter.date || new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' }), recipient: state.letter.recipient || '', greeting: state.letter.greeting || '', body: state.letter.body || '', closing: state.letter.closing || '' });
function renderLetter() {
  const L = state.letter;
  $('resume-letter').replaceChildren(el('section', { class: 'rcard' },
    el('h3', { text: 'Cover letter' }),
    el('div', { class: 'rgrid' },
      field('Date', () => L.date || letterData().date, (v) => { L.date = v; }),
      field('To', () => L.recipient, (v) => { L.recipient = v; }, { multiline: true, rows: 2, placeholder: 'Hiring team\nCompany name' }),
      field('Greeting', () => L.greeting, (v) => { L.greeting = v; }, { placeholder: 'Dear hiring manager,', wide: true }),
      field('Letter', () => L.body, (v) => { L.body = v; }, { multiline: true, rows: 12, wide: true, placeholder: 'Leave a blank line between paragraphs.' }),
      field('Sign-off', () => L.closing, (v) => { L.closing = v; }, { placeholder: 'Kind regards,' })),
    el('div', { class: 'rbuttons' }, button('Download letter PDF', () => download('letter-pdf'), 'primary small'), button('Letter as Word', () => download('letter-docx')))));
}

// ---------- Downloads ----------

const baseName = () => ((state.resume?.basics.name || '').trim().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'My') + '-Resume';
async function download(kind) {
  if (!state.resume) return;
  try {
    island.progress('Making your file…', '');
    const name = baseName();
    if (kind === 'pdf') island.saveBlob(new Blob([(await resumePdf(state.resume, libs)).bytes], { type: PDF }), name + '.pdf');
    else if (kind === 'docx') island.saveBlob(new Blob([await resumeDocx(state.resume)], { type: DOCX }), name + '.docx');
    else if (kind === 'md') island.saveBlob(new Blob([toMarkdown(state.resume)], { type: 'text/markdown;charset=utf-8' }), name + '.md');
    else if (kind === 'tex') island.saveBlob(new Blob([toLatex(state.resume)], { type: 'application/x-tex;charset=utf-8' }), name + '.tex');
    else if (kind === 'txt') island.saveBlob(new Blob([toPlainText(state.resume)], { type: 'text/plain;charset=utf-8' }), name + '.txt');
    else if (kind === 'html') island.saveBlob(new Blob([toHtml(state.resume)], { type: 'text/html;charset=utf-8' }), name + '.html');
    else if (kind === 'json') island.saveBlob(new Blob([JSON.stringify(toJsonResume(state.resume), null, 2)], { type: 'application/json' }), name + '.json');
    else if (kind === 'letter-pdf') island.saveBlob(new Blob([(await coverLetterPdf(state.resume, letterData(), libs)).bytes], { type: PDF }), name.replace(/Resume$/, 'Cover-Letter') + '.pdf');
    else if (kind === 'letter-docx') island.saveBlob(new Blob([await coverLetterDocx(state.resume, letterData())], { type: DOCX }), name.replace(/Resume$/, 'Cover-Letter') + '.docx');
  } catch (error) { island.fail('Couldn’t make the file', error.message); }
}

// ---------- Versions ----------

// ---------- Tailor tab ----------
// Paste a job ad, get a list of changes, accept or skip each one. Nothing is
// written for the person and nothing changes without a click. The resume as
// it was before the first change is kept as a version.
const adKey = (ad) => ad.trim().replace(/\s+/g, ' ').slice(0, 400);
function tailorState() {
  const key = adKey(state.job);
  if (state.tailor.ad !== key) state.tailor = { ad: key, skipped: [], backup: '' };
  return state.tailor;
}
function applyTailor(list, role) {
  const t = tailorState();
  if (!t.backup || !state.versions.some((v) => v.id === t.backup)) t.backup = saveVersion('Before tailoring for ' + (role || 'a job')).id;
  for (const p of list) state.resume = applyProposal(state.resume, p);
  changed(); renderTailor();
}
function renderTailor() {
  const box = $('resume-tailor');
  const job = el('textarea', { rows: 7, placeholder: 'Paste the whole job ad here', value: state.job, 'aria-label': 'Job ad' });
  job.addEventListener('input', () => { state.job = job.value; save(); clearTimeout(job.timer); job.timer = setTimeout(() => { const at = job.selectionStart; renderTailor(); const again = $('resume-tailor').querySelector('textarea'); again.focus(); again.setSelectionRange(at, at); }, 600); });
  const top = el('section', { class: 'rcard' }, el('h3', { text: 'Tailor this resume to a job' }),
    el('p', { class: 'rnote first', text: 'You get a list of changes to accept or skip. Nothing is made up and nothing changes without your click.' }), el('label', { class: 'rf wide' }, el('span', { text: 'Job ad' }), job));
  if (!state.job.trim() || !state.resume) { box.replaceChildren(top); return; }
  const t = tailorState();
  const plan = tailorPlan(state.resume, state.job, { ignored: state.jobIgnored, pages: lastPages });
  const role = plan.role || 'this job';
  const open = plan.proposals.filter((p) => !t.skipped.includes(p.id));
  const safe = open.filter((p) => p.safe);
  const skip = (p) => { t.skipped = [...t.skipped, p.id]; save(); renderTailor(); };
  const row = (p) => el('li', { class: 'rtailor-item' },
    el('div', {}, el('strong', { text: p.title }), el('p', { text: p.detail })),
    el('div', { class: 'rbuttons' }, ...(p.kind === 'skill'
      ? [button('Yes, add it', () => applyTailor([p], role), 'text-button small', { 'data-tip': 'Adds ' + p.term + ' to your skills' }),
        button('Not true for me', () => { state.jobIgnored = [...state.jobIgnored, p.termKey]; save(); renderTailor(); }, 'text-button small', { 'data-tip': 'Leaves it out and stops counting it' })]
      : [button('Apply', () => applyTailor([p], role), 'text-button small'), button('Skip', () => skip(p), 'text-button small')])));
  const tone = plan.percent >= 75 ? 'good' : plan.percent >= 50 ? 'warn' : 'bad';
  const backup = state.versions.find((v) => v.id === t.backup);
  const head = el('section', { class: 'rcard' },
    el('div', { class: 'rscore' },
      el('div', { class: 'rscore-num ' + tone }, el('strong', { text: String(plan.percent) }), el('small', { text: '%' })),
      el('div', {}, el('strong', { class: 'rscore-verdict', text: 'Match with ' + role }),
        el('p', { text: plan.found + ' of the ' + plan.total + ' things this ad asks for are in your resume. Recruiters and their software look for these words.' }))),
    plan.filters.length ? el('div', {}, el('span', { class: 'rlabel', text: 'Check these yourself' }),
      el('ul', { class: 'rtailor-filters' }, ...plan.filters.map((f) => el('li', {}, el('strong', { text: f.label + ': ' }), el('span', { text: f.text }), f.yours ? el('em', { text: ' ' + f.yours }) : null)))) : null,
    plan.stuffed.length ? el('p', { class: 'rscore-cap', text: 'Repeated a lot: ' + plan.stuffed.join(', ') + '. That reads as keyword stuffing.' }) : null);
  const changes = el('section', { class: 'rcard' },
    el('div', { class: 'rtailor-head' }, el('h3', { text: open.length ? 'Suggested changes (' + open.length + ')' : 'No changes left to suggest' }),
      safe.length > 1 ? button('Apply the ' + safe.length + ' safe ones', () => applyTailor(safe, role), 'primary small', { 'data-tip': 'Reordering and rewording only. Nothing is added or removed.' }) : null),
    open.length ? el('ul', { class: 'rtailor-list' }, ...open.map(row)) : el('p', { class: 'rnote', text: 'What’s left is writing only you can do. See below.' }),
    t.skipped.length ? button('Bring back ' + t.skipped.length + ' skipped', () => { t.skipped = []; save(); renderTailor(); }, 'text-button small') : null,
    state.jobIgnored.length ? button('Bring back ' + state.jobIgnored.length + ' marked not true', () => { state.jobIgnored = []; save(); renderTailor(); }, 'text-button small') : null);
  const advice = plan.advice.length ? el('section', { class: 'rcard' }, el('h3', { text: 'Only you can write these' }),
    el('ul', { class: 'rtailor-list' }, ...plan.advice.map((a) => el('li', { class: 'rtailor-item' },
      el('div', {}, el('strong', { text: a.title }), el('p', { text: a.detail })),
      el('div', { class: 'rbuttons' }, a.target ? button('Show me', () => reveal(a.target), 'text-button small') : button('Open my bullets', () => reveal({ key: 'work', index: 0 }), 'text-button small'))))),
    el('p', { class: 'rnote', text: 'Later: an optional AI rewrite of single bullets, with your own API key. It will only reword what you wrote.' })) : null;
  const done = el('section', { class: 'rcard' }, el('h3', { text: 'When it reads right' }),
    backup ? el('p', { class: 'rnote first', text: 'Your resume as it was is kept as “' + backup.name + '” under More › Versions.' }) : null,
    el('div', { class: 'rbuttons' },
      button('Save as my resume for ' + role, () => { const v = saveVersion('Resume for ' + role); trackJob({ versionId: v.id }); island.done('Saved and added to Jobs', 'Resume for ' + role); }, 'text-button', { 'data-tip': 'Keeps this copy and tracks the job' }),
      backup ? button('Undo all tailoring', () => { openVersion(backup); t.skipped = []; save(); tab = 'tailor'; renderTab(); }, 'text-button', { 'data-tip': 'Go back to the resume from before' }) : null,
      button('Download PDF', () => download('pdf'), 'text-button')));
  box.replaceChildren(top, head, changes, ...(advice ? [advice] : []), done);
}

// A copy of the resume as it is now. Each copy keeps its own bullet switches,
// so one master resume can serve many jobs.
function saveVersion(name) {
  const v = { id: newId(), name: name || 'Version ' + (state.versions.length + 1), at: Date.now(), resume: JSON.parse(JSON.stringify(state.resume)) };
  state.versions.unshift(v); save();
  return v;
}
function openVersion(v) { state.resume = normalize(v.resume); thumbs.clear(); changed(); renderTab(); }

// ---------- Jobs tab ----------
// A small tracker kept in this browser: the jobs you're going for, the ad,
// where each one stands, and the copy of the resume you sent.
const STAGES = [['saved', 'Saved'], ['applied', 'Applied'], ['interview', 'Interview'], ['offer', 'Offer'], ['closed', 'Closed']];
function trackJob({ versionId = '' } = {}) {
  const { role, names } = adNames(state.job);
  const job = { id: newId(), role: role || '', company: names[0] || '', link: (state.job.match(/https?:\/\/\S+/) || [''])[0], stage: 'saved', date: '', notes: '', ad: state.job, versionId };
  state.jobs.unshift(job); save();
  return job;
}
function renderJobs() {
  const counts = STAGES.map(([id, name]) => name + ' ' + state.jobs.filter((j) => j.stage === id).length).join('  ·  ');
  const add = button('+ Add a job', () => { state.jobs.unshift({ id: newId(), role: '', company: '', link: '', stage: 'saved', date: '', notes: '', ad: '', versionId: '' }); save(); renderJobs(); }, 'text-button');
  const cards = state.jobs.map((job) => {
    const set = (k) => (e) => { job[k] = e.target.value; save(); };
    const input = (k, label, extra = {}) => el('label', { class: 'rf' }, el('span', { text: label }), el('input', { type: 'text', value: job[k], oninput: set(k), ...extra }));
    const version = state.versions.find((v) => v.id === job.versionId);
    return el('section', { class: 'rcard rjob stage-' + job.stage },
      el('div', { class: 'rjob-head' }, el('strong', { text: [job.role, job.company].filter(Boolean).join(' at ') || 'New job' }),
        iconButton('Remove job', '×', () => { state.jobs = state.jobs.filter((j) => j.id !== job.id); save(); renderJobs(); })),
      el('div', { class: 'seg', role: 'group', 'aria-label': 'Stage' }, ...STAGES.map(([id, name]) => el('button', { type: 'button', class: job.stage === id ? 'active' : '', 'aria-pressed': String(job.stage === id), text: name, onclick: () => { job.stage = id; if (id === 'applied' && !job.date) job.date = new Date().toLocaleDateString(); save(); renderJobs(); } }))),
      el('div', { class: 'rgrid' }, input('role', 'Job title'), input('company', 'Company'), input('link', 'Link to the ad', { type: 'url' }), input('date', 'Applied on', { placeholder: 'Not yet' })),
      el('label', { class: 'rf wide' }, el('span', { text: 'Notes' }), el('textarea', { rows: 2, value: job.notes, placeholder: 'Who you spoke to, next step, follow-up date', oninput: set('notes') })),
      el('div', { class: 'rbuttons' },
        job.ad ? button('Check my resume against this ad', () => { state.job = job.ad; save(); tab = 'check'; checkFile = null; renderTab(); }, 'text-button') : button('Paste the ad', () => { tab = 'check'; checkFile = null; state.job = ''; renderTab(); }, 'text-button'),
        version ? button('Open the copy I sent (' + version.name + ')', () => openVersion(version), 'text-button') : null,
        state.resume ? button(version ? 'Link the resume as it is now' : 'Link a copy of my resume', () => { job.versionId = saveVersion([job.role, job.company].filter(Boolean).join(' at ')).id; save(); renderJobs(); }, 'text-button') : null));
  });
  $('resume-jobs').replaceChildren(el('section', { class: 'rcard' }, el('h3', { text: 'Jobs' }), el('p', { class: 'rnote', text: state.jobs.length ? counts : 'Keep track of what you’ve applied for. Paste an ad on the Tailor tab and save your copy, or add one here.' }), add), ...cards,
    el('section', { class: 'rcard rsoon' }, el('h3', { text: 'Coming later: apply helper' }), el('p', { class: 'rnote first', text: 'It will fill in application forms from your resume and saved answers, then stop so you can check before anything is sent. It won’t apply to jobs on its own: blind mass-applying gets accounts flagged and rarely gets replies.' })));
}

function renderVersions() {
  const box = $('resume-versions');
  const nameInput = el('input', { type: 'text', placeholder: 'Name, like “Design roles”', 'aria-label': 'Version name' });
  box.replaceChildren(
    el('div', { class: 'rrow' }, nameInput, button('Save a copy', () => { saveVersion(nameInput.value.trim()); renderVersions(); island.done('Saved', 'Kept in this browser'); })),
    ...state.versions.map((v) => el('div', { class: 'rrow rversion' },
      el('span', {}, el('strong', { text: v.name }), el('small', { text: new Date(v.at).toLocaleDateString() })),
      button('Open', () => { openVersion(v); $('resume-more').open = false; }),
      iconButton('Delete version', '×', () => { state.versions = state.versions.filter((x) => x.id !== v.id); save(); renderVersions(); }))));
}

// ---------- Tabs and setup ----------

function renderTab() {
  for (const b of document.querySelectorAll('#resume-tabs button')) { const on = b.dataset.tab === tab; b.classList.toggle('active', on); b.setAttribute('aria-selected', String(on)); }
  for (const id of ['content', 'design', 'check', 'tailor', 'letter', 'jobs']) $('resume-' + id).hidden = id !== tab;
  if (tab === 'content') renderContent();
  else if (tab === 'design') renderDesign();
  else if (tab === 'check') renderCheck();
  else if (tab === 'tailor') renderTailor();
  else if (tab === 'jobs') renderJobs();
  else renderLetter();
  $('resume-app').classList.toggle('no-preview', tab === 'check' && !!checkFile);
  schedulePreview();
}

// The look picked on the start screen, applied to whatever comes in next.
let startLook = 'match';
function drawStartLooks() {
  $('resume-start-looks').replaceChildren(el('button', { type: 'button', class: 'look-chip', 'aria-pressed': String(startLook === 'match'), 'data-tip': 'An imported resume keeps its columns, typeface, colour and section order as closely as our looks allow.', text: 'Like my file', onclick: () => { startLook = 'match'; drawStartLooks(); } }), ...TEMPLATES.map((t) => el('button', { type: 'button', class: 'look-chip', 'aria-pressed': String(t.id === startLook), 'data-tip': t.note, text: t.name, onclick: () => { startLook = t.id; drawStartLooks(); } })));
}

function begin(resume, note = '', { keepLook = false, look = null } = {}) {
  state.resume = normalize(resume);
  queueMicrotask(resetHistory);
  if (!keepLook) {
    // "Like my file": the nearest look, with the file's own typeface, colour
    // and section order. A picked look uses its own order instead.
    const match = startLook === 'match';
    const t = TEMPLATES.find((x) => x.id === (match ? look?.template || 'classic' : startLook));
    Object.assign(state.resume.meta.whitewash, { template: t.id, font: t.font, accent: t.accent, spacing: spacingFor(t.id), ...(match ? lookSettings(look) : { order: [] }) });
    state.resume = normalize(state.resume);
  }
  thumbs.clear();
  save();
  $('resume-start').hidden = true; $('resume-app').hidden = false;
  $('resume-tabs').hidden = $('resume-download').hidden = $('resume-more').hidden = $('resume-history').hidden = false;
  $('resume-banner').hidden = !note; $('resume-banner-text').textContent = note;
  if (tab === 'check' && !checkFile) tab = 'content';
  renderTab();
}

async function importFile(file) {
  try {
    island.progress('Reading ' + file.name + '…', '');
    const { resume, from, look } = await importResume(file, { extractPages, blocksFromDocx, readZip, unpack });
    checkFile = null;
    if (tab === 'check') tab = 'content';
    const matched = startLook === 'match' && !!look;
    const lookName = TEMPLATES.find((t) => t.id === (startLook === 'match' ? look?.template || 'classic' : startLook)).name;
    state.review = from === 'json' ? null : { file: from === 'linkedin' ? 'your LinkedIn data' : file.name, look: matched ? 'Laid out like your file: ' + [look.columns === 2 ? 'two columns' : 'one column', look.serif ? 'serif type' : 'sans-serif type', look.accent ? 'your colour' : '', 'your section order'].filter(Boolean).join(', ') + '. Nearest look: ' + lookName + '.' : 'Put into the ' + lookName + ' look.' };
    begin(resume, '', { keepLook: from === 'json', look });
    island.hide();
  } catch (error) { island.fail('Couldn’t import', error.message); }
}

// A link made with "Copy a share link": open its resume, keeping the one
// already here as a version, then tidy the data out of the address bar.
async function openShared() {
  const data = new URLSearchParams((location.hash.split('?')[1] || '')).get('r');
  if (!data) return false;
  history.replaceState(null, '', location.pathname + location.search + '#resume');
  try {
    const shared = await decodeShare(data);
    if (state.resume) saveVersion('Before opening a shared link');
    begin(shared, 'Opened a shared resume.' + (state.versions[0]?.name === 'Before opening a shared link' ? ' Yours is saved under More › Versions.' : ''), { keepLook: true });
  } catch (error) { island.fail('Couldn’t open that link', error.message); }
  return true;
}

export function showResume(tool) {
  visible = !!tool;
  if (!tool) return;
  if (location.hash.includes('?r=')) { openShared(); }
  $('resume-title').textContent = tool.title;
  $('resume-description').textContent = tool.description;
  tab = tool.tab || 'content';
  if (tab === 'check') checkFile = checkFile || null;
  const ready = !!state.resume;
  $('resume-start').hidden = ready || tab === 'check';
  $('resume-app').hidden = !ready && tab !== 'check';
  $('resume-tabs').hidden = !ready;
  $('resume-download').hidden = !ready;
  $('resume-history').hidden = !ready;
  $('resume-more').hidden = !ready;
  if (!$('resume-app').hidden) renderTab();
}

export async function loadResumeFiles(files) {
  const file = files[0];
  if (!file) return;
  if (tab === 'check') { checkFile = file; $('resume-app').hidden = false; renderTab(); return; }
  await importFile(file);
}

load();
drawStartLooks();
resetHistory();
$('resume-new').addEventListener('click', () => { state.review = null; begin(emptyResume()); });
$('resume-sample').addEventListener('click', () => { state.review = null; begin(sampleResume(), 'This is an example. Replace it with your own details.'); });
$('resume-import').addEventListener('click', () => $('resume-input').click());
$('resume-input').addEventListener('change', () => { const f = $('resume-input').files[0]; $('resume-input').value = ''; if (f) importFile(f); });
$('resume-check-input').addEventListener('change', () => { const f = $('resume-check-input').files[0]; $('resume-check-input').value = ''; if (f) { checkFile = f; renderTab(); } });
$('resume-banner-close').addEventListener('click', () => { $('resume-banner').hidden = true; });
$('resume-undo').addEventListener('click', () => step(true));
$('resume-redo').addEventListener('click', () => step(false));
$('resume-fit').addEventListener('click', fitOnePage);
// Ctrl+Z and Ctrl+Shift+Z (or Y) outside text boxes, which keep their own undo.
document.addEventListener('keydown', (event) => {
  if (!visible || !state.resume || !(event.ctrlKey || event.metaKey) || event.altKey) return;
  if (/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '') || document.activeElement?.isContentEditable) return;
  const key = event.key.toLowerCase();
  if (key === 'z' || key === 'y') { event.preventDefault(); step(key === 'z' && !event.shiftKey); }
});
// Ctrl+B, Ctrl+I and Ctrl+K in the editor's text boxes.
$('resume-content').addEventListener('keydown', (event) => {
  if (!(event.ctrlKey || event.metaKey) || event.altKey || event.target.tagName !== 'TEXTAREA') return;
  const kind = { b: 'bold', i: 'italic', k: 'link' }[event.key.toLowerCase()];
  if (kind) { event.preventDefault(); applyFormat(event.target, kind); }
});
$('resume-download').addEventListener('click', () => download('pdf'));
for (const b of document.querySelectorAll('#resume-tabs button')) b.addEventListener('click', () => { tab = b.dataset.tab; if (tab !== 'check') checkFile = null; renderTab(); });
for (const b of document.querySelectorAll('[data-resume-save]')) b.addEventListener('click', () => { $('resume-more').open = false; download(b.dataset.resumeSave); });
$('resume-more-import').addEventListener('click', () => { $('resume-more').open = false; $('resume-input').click(); });
$('resume-share').addEventListener('click', async () => {
  $('resume-more').open = false;
  if (!state.resume) return;
  try {
    const url = location.origin + location.pathname + '#resume?r=' + await encodeShare(state.resume);
    await navigator.clipboard.writeText(url);
    island.done('Share link copied', 'The resume is inside the link' + (url.length > 6000 ? ' (a long one)' : '') + '. Anyone who opens it gets a copy; nothing is uploaded. Your photo is left out.');
  } catch (error) { island.fail('Couldn’t copy the link', error.message || 'Your browser blocked the clipboard.'); }
});
$('resume-more').addEventListener('toggle', () => { if ($('resume-more').open) renderVersions(); });
// Clearing takes two clicks, so one slip doesn't lose a resume.
$('resume-clear').addEventListener('click', () => {
  const b = $('resume-clear');
  if (b.dataset.armed !== '1') { b.dataset.armed = '1'; b.textContent = 'Click again to delete it'; setTimeout(() => { b.dataset.armed = ''; b.textContent = 'Start over'; }, 4000); return; }
  b.dataset.armed = ''; b.textContent = 'Start over';
  state.resume = null; state.letter = {}; state.review = null; lastPdf = null; save();
  $('resume-more').open = false; $('resume-app').hidden = true; $('resume-start').hidden = false;
  $('resume-tabs').hidden = $('resume-download').hidden = $('resume-more').hidden = $('resume-history').hidden = true;
});
window.addEventListener('resize', () => { if (visible && state.resume) schedulePreview(); });
dropZone($('resume-view'), loadResumeFiles);
