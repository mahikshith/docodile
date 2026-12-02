// The resume builder: write or import a resume, pick a look, check it, and
// download it. The resume is kept in this browser's storage so it survives a
// reload; nothing leaves the tab.
import * as libs from './libs.js';
import { TEMPLATES, FONTS, SIZES, LINE_HEIGHTS, SECTIONS, CUSTOM_FIELDS, sectionInfo, settingsOf, defaultOrder, spacingFor, normalize, emptyResume, sampleResume, formatDate, parseDate, toJsonResume, toPlainText, toMarkdown, newId } from './resume-model.js';
import { resumePdf, coverLetterPdf } from './resume-pdf.js';
import { resumeDocx, coverLetterDocx } from './resume-docx.js';
import { importResume } from './resume-import.js';
import { atsReport, keywordMatch } from './resume-ats.js';
import { extractPages } from './pdf-extract.js';
import { blocksFromDocx } from './docx-read.js';
import { dropZone } from './files.js';
import * as island from './island.js';

const $ = (id) => document.getElementById(id);
const KEY = 'whitewash:resume:v1';
const PDF = 'application/pdf', DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
let state = { resume: null, versions: [], letter: {}, job: '' };
let tab = 'content', visible = false, previewTimer = 0, previewGen = 0, lastPdf = null, checkFile = null, thumbs = new Map();

// ---------- Storage ----------

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (saved && typeof saved === 'object') state = { resume: saved.resume ? normalize(saved.resume) : null, versions: Array.isArray(saved.versions) ? saved.versions : [], letter: saved.letter || {}, job: saved.job || '' };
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
function field(label, get, set, { multiline = false, rows = 3, placeholder = '', type = 'text', wide = false, hint = '' } = {}) {
  const input = multiline ? el('textarea', { rows, placeholder, spellcheck: true }) : el('input', { type, placeholder, spellcheck: type === 'text' });
  input.value = get() ?? '';
  input.addEventListener('input', () => { set(input.value); changed(); });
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

// One row per bullet, so each point can be rewritten, moved or dropped on
// its own. Enter starts a new bullet; pasting several lines splits them.
function bulletField(label, get, set) {
  const box = el('div', { class: 'rf wide rbullets' }, el('span', { text: label }));
  const list = el('ol', { class: 'rbullet-list' });
  const items = () => (get() || []).slice();
  const commit = (next, focus) => { set(next.map((b) => b.trim()).filter((b, i, all) => b || i === focus)); changed(); draw(focus); };
  function draw(focus) {
    const bullets = items();
    if (!bullets.length) bullets.push('');
    list.replaceChildren(...bullets.map((text, i) => {
      const input = el('textarea', { rows: 1, placeholder: i === 0 ? 'Start with what you did, add a number: “Cut onboarding time by 40%”' : 'Another result', 'aria-label': 'Bullet ' + (i + 1) });
      input.value = text;
      const fit = () => { input.style.height = 'auto'; input.style.height = input.scrollHeight + 2 + 'px'; };
      input.addEventListener('input', () => {
        const lines = input.value.split(/\n/).map((l) => l.replace(/^\s*[•\-*]\s*/, ''));
        const now = items(); now[i] = lines[0];
        if (lines.length > 1) { now.splice(i + 1, 0, ...lines.slice(1)); commit(now, i + lines.length - 1); return; }
        set(now.filter((b, k) => b.trim() || k === i)); changed(); fit();
      });
      input.addEventListener('keydown', (event) => {
        if (event.key === 'Backspace' && !input.value && bullets.length > 1) { event.preventDefault(); const now = items(); now.splice(i, 1); commit(now, Math.max(0, i - 1)); }
      });
      requestAnimationFrame(fit);
      const tools = el('span', { class: 'rbullet-tools' },
        iconButton('Move up', '↑', () => { const now = items(); [now[i - 1], now[i]] = [now[i], now[i - 1]]; commit(now, i - 1); }, i === 0),
        iconButton('Move down', '↓', () => { const now = items(); [now[i + 1], now[i]] = [now[i], now[i + 1]]; commit(now, i + 1); }, i >= bullets.length - 1),
        iconButton('Remove bullet', '×', () => { const now = items(); now.splice(i, 1); commit(now, -1); }));
      return el('li', {}, input, tools);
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
const titleOf = (key) => key.startsWith('custom:') ? S().custom.find((c) => 'custom:' + c.id === key)?.title || 'Section' : S().titles[key] || sectionInfo(key).title;
const itemsOf = (key) => key.startsWith('custom:') ? S().custom.find((c) => 'custom:' + c.id === key).items : state.resume[key];
const fieldsOf = (key) => key.startsWith('custom:') ? CUSTOM_FIELDS : sectionInfo(key).fields;
const blank = (fields) => Object.fromEntries(fields.map((f) => [f, LISTS.includes(f) ? [] : '']));
const filled = (item) => Object.values(item || {}).some((v) => Array.isArray(v) ? v.length : !!v);

// ---------- Content tab ----------

function renderContent() {
  const r = state.resume, b = r.basics;
  const about = el('section', { class: 'rcard' },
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
  $('resume-content').replaceChildren(about, list, add);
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
  const card = el('details', { class: 'rcard rsection' + (hidden ? ' off' : ''), open: (count > 0 && !hidden && index < 3) || undefined });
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
  if (key === 'summary') body.append(field('Two or three lines on who you are and what you’re best at', () => state.resume.basics.summary, (v) => { state.resume.basics.summary = v; }, { multiline: true, rows: 4, wide: true }));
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

function entryCard(key, items, item, i, fields) {
  const kind = key.startsWith('custom:') ? 'entry' : sectionInfo(key).kind;
  const box = el('div', { class: 'rentry' });
  const parts = [];
  for (const f of fields) {
    const label = (!key.startsWith('custom:') && sectionInfo(key).labels?.[f]) || LABELS[f] || f;
    if (DATES.includes(f)) parts.push(dateField(label, () => item[f], (v) => { item[f] = v; }, { present: f === 'endDate' && key !== 'education' }));
    else if (f === 'highlights') parts.push(bulletField(label, () => item[f], (v) => { item[f] = v; }));
    else if (LISTS.includes(f)) parts.push(listField(label, () => item[f], (v) => { item[f] = v; }));
    else parts.push(field(label, () => item[f], (v) => { item[f] = v; }, { multiline: ['summary', 'reference'].includes(f), wide: ['summary', 'reference', 'url', 'description'].includes(f) }));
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
async function drawPreview() {
  if (!visible || !state.resume) return;
  const gen = ++previewGen;
  $('resume-status').textContent = 'Updating…';
  try {
    const letter = tab === 'letter';
    const { bytes, pages } = letter ? await coverLetterPdf(state.resume, letterData(), libs) : await resumePdf(state.resume, libs);
    if (gen !== previewGen) return;
    if (!letter) lastPdf = bytes;
    const width = Math.max(280, $('resume-preview').clientWidth - 2);
    const canvases = await renderToCanvases(bytes, width);
    if (gen !== previewGen) return;
    $('resume-preview').replaceChildren(...canvases);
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
    let report;
    if (checkFile) {
      const bytes = new Uint8Array(await checkFile.arrayBuffer()), name = checkFile.name.toLowerCase();
      if (name.endsWith('.pdf')) report = atsReport({ pages: await extractPages(bytes, { images: false }) });
      else if (name.endsWith('.docx')) report = atsReport({ blocks: (await blocksFromDocx(bytes)).blocks });
      else report = atsReport({ text: new TextDecoder().decode(bytes) });
    } else {
      if (!lastPdf) { box.replaceChildren(el('p', { class: 'rempty', text: 'Checking…' })); return; }
      report = atsReport({ pages: await extractPages(lastPdf, { images: false }) });
    }
    if (run !== checkRun) return;
    box.replaceChildren(...reportView(report));
  } catch (error) { if (run === checkRun) box.replaceChildren(el('p', { class: 'office-error', text: error.message })); }
}

function reportView(report) {
  const counts = { fail: 0, warn: 0, tip: 0, pass: 0 };
  for (const f of report.findings) counts[f.level]++;
  const LABEL = { fail: 'Fix', warn: 'Check', tip: 'Tip', pass: 'OK' };
  const summary = el('div', { class: 'rsummary' }, ...['fail', 'warn', 'tip', 'pass'].map((l) => el('span', { class: 'rbadge ' + l, text: counts[l] + ' ' + { fail: 'to fix', warn: 'to check', tip: 'tips', pass: 'passed' }[l] })));
  const list = el('ul', { class: 'rfindings' }, ...report.findings.map((f) => el('li', { class: f.level },
    el('span', { class: 'rlevel', text: LABEL[f.level] }),
    el('div', {}, el('strong', { text: f.title }), el('p', { text: f.detail }), f.examples?.length ? el('p', { class: 'rexamples', text: f.examples.map((x) => '“' + x + '”').join('  ') }) : null))));
  const out = [el('section', { class: 'rcard' }, el('h3', { text: 'Results' }), summary, list)];
  if (state.job.trim() && report.text) {
    const m = keywordMatch(report.text, state.job);
    out.push(el('section', { class: 'rcard' }, el('h3', { text: 'Job ad match: ' + m.found + ' of ' + m.total + ' terms' }),
      el('div', { class: 'rterms' }, ...m.terms.map((t) => el('span', { class: 'rterm ' + (t.count ? 'yes' : 'no'), text: (t.count ? '✓ ' : '') + t.term }))),
      el('p', { class: 'rnote', text: 'Add missing terms only where they’re true, in the job ad’s wording.' })));
  }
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
    else if (kind === 'txt') island.saveBlob(new Blob([toPlainText(state.resume)], { type: 'text/plain;charset=utf-8' }), name + '.txt');
    else if (kind === 'json') island.saveBlob(new Blob([JSON.stringify(toJsonResume(state.resume), null, 2)], { type: 'application/json' }), name + '.json');
    else if (kind === 'letter-pdf') island.saveBlob(new Blob([(await coverLetterPdf(state.resume, letterData(), libs)).bytes], { type: PDF }), name.replace(/Resume$/, 'Cover-Letter') + '.pdf');
    else if (kind === 'letter-docx') island.saveBlob(new Blob([await coverLetterDocx(state.resume, letterData())], { type: DOCX }), name.replace(/Resume$/, 'Cover-Letter') + '.docx');
  } catch (error) { island.fail('Couldn’t make the file', error.message); }
}

// ---------- Versions ----------

function renderVersions() {
  const box = $('resume-versions');
  const nameInput = el('input', { type: 'text', placeholder: 'Name, like “Design roles”', 'aria-label': 'Version name' });
  box.replaceChildren(
    el('div', { class: 'rrow' }, nameInput, button('Save a copy', () => {
      state.versions.unshift({ id: newId(), name: nameInput.value.trim() || 'Version ' + (state.versions.length + 1), at: Date.now(), resume: JSON.parse(JSON.stringify(state.resume)) });
      save(); renderVersions(); island.done('Saved', 'Kept in this browser');
    })),
    ...state.versions.map((v) => el('div', { class: 'rrow rversion' },
      el('span', {}, el('strong', { text: v.name }), el('small', { text: new Date(v.at).toLocaleDateString() })),
      button('Open', () => { state.resume = normalize(v.resume); changed(); renderTab(); $('resume-more').open = false; }),
      iconButton('Delete version', '×', () => { state.versions = state.versions.filter((x) => x.id !== v.id); save(); renderVersions(); }))));
}

// ---------- Tabs and setup ----------

function renderTab() {
  for (const b of document.querySelectorAll('#resume-tabs button')) { const on = b.dataset.tab === tab; b.classList.toggle('active', on); b.setAttribute('aria-selected', String(on)); }
  for (const id of ['content', 'design', 'check', 'letter']) $('resume-' + id).hidden = id !== tab;
  if (tab === 'content') renderContent();
  else if (tab === 'design') renderDesign();
  else if (tab === 'check') renderCheck();
  else renderLetter();
  $('resume-app').classList.toggle('no-preview', tab === 'check' && !!checkFile);
  schedulePreview();
}

// The look picked on the start screen, applied to whatever comes in next.
let startLook = 'classic';
function drawStartLooks() {
  $('resume-start-looks').replaceChildren(...TEMPLATES.map((t) => el('button', { type: 'button', class: 'look-chip', 'aria-pressed': String(t.id === startLook), 'data-tip': t.note, text: t.name, onclick: () => { startLook = t.id; drawStartLooks(); } })));
}

function begin(resume, note = '', { keepLook = false } = {}) {
  state.resume = normalize(resume);
  queueMicrotask(resetHistory);
  if (!keepLook) {
    const t = TEMPLATES.find((x) => x.id === startLook);
    Object.assign(state.resume.meta.whitewash, { template: t.id, font: t.font, accent: t.accent, spacing: spacingFor(t.id), order: [] });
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
    const { resume, from } = await importResume(file, { extractPages, blocksFromDocx });
    checkFile = null;
    if (tab === 'check') tab = 'content';
    begin(resume, from === 'json' ? '' : 'Imported from ' + file.name + ' into the ' + TEMPLATES.find((t) => t.id === startLook).name + ' look. Check each section.', { keepLook: from === 'json' });
    island.hide();
  } catch (error) { island.fail('Couldn’t import', error.message); }
}

export function showResume(tool) {
  visible = !!tool;
  if (!tool) return;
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
$('resume-new').addEventListener('click', () => begin(emptyResume()));
$('resume-sample').addEventListener('click', () => begin(sampleResume(), 'This is an example. Replace it with your own details.'));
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
$('resume-download').addEventListener('click', () => download('pdf'));
for (const b of document.querySelectorAll('#resume-tabs button')) b.addEventListener('click', () => { tab = b.dataset.tab; if (tab !== 'check') checkFile = null; renderTab(); });
for (const b of document.querySelectorAll('[data-resume-save]')) b.addEventListener('click', () => { $('resume-more').open = false; download(b.dataset.resumeSave); });
$('resume-more-import').addEventListener('click', () => { $('resume-more').open = false; $('resume-input').click(); });
$('resume-more').addEventListener('toggle', () => { if ($('resume-more').open) renderVersions(); });
// Clearing takes two clicks, so one slip doesn't lose a resume.
$('resume-clear').addEventListener('click', () => {
  const b = $('resume-clear');
  if (b.dataset.armed !== '1') { b.dataset.armed = '1'; b.textContent = 'Click again to delete it'; setTimeout(() => { b.dataset.armed = ''; b.textContent = 'Start over'; }, 4000); return; }
  b.dataset.armed = ''; b.textContent = 'Start over';
  state.resume = null; state.letter = {}; lastPdf = null; save();
  $('resume-more').open = false; $('resume-app').hidden = true; $('resume-start').hidden = false;
  $('resume-tabs').hidden = $('resume-download').hidden = $('resume-more').hidden = $('resume-history').hidden = true;
});
window.addEventListener('resize', () => { if (visible && state.resume) schedulePreview(); });
dropZone($('resume-view'), loadResumeFiles);
