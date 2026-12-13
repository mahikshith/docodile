// The resume data model. It is JSON Resume (https://jsonresume.org/schema),
// so files move to and from Reactive Resume and other builders, plus a few
// Whitewash settings under meta.whitewash: template, font, colour, page size,
// section order, hidden sections, renamed headings and custom sections.
// Everything here is plain data and runs the same in Node and the browser.

import { texEscape } from './tex.js';

export const TEMPLATES = [
  { id: 'classic', name: 'Classic', note: 'Centred name, ruled headings. Reads well everywhere.', font: 'serif', accent: '1F2937', columns: 1 },
  { id: 'modern', name: 'Modern', note: 'Left-aligned, coloured headings, clean sans-serif.', font: 'sans', accent: '1D4ED8', columns: 1 },
  { id: 'compact', name: 'Compact', note: 'Tight spacing to fit a long history on one page.', font: 'sans', accent: '111827', columns: 1 },
  { id: 'technical', name: 'Technical', note: 'Skills up top, for engineering and data roles.', font: 'sans', accent: '0F766E', columns: 1 },
  { id: 'executive', name: 'Executive', note: 'Large name, generous spacing, summary first.', font: 'serif', accent: '7C2D12', columns: 1 },
  { id: 'academic', name: 'Academic CV', note: 'Education and publications first. Runs to several pages.', font: 'serif', accent: '1E3A8A', columns: 1 },
  { id: 'bigtech', name: 'Big Tech', note: 'The one-page format FAANG recruiters skim: company and dates on one line, role below, tight bullets.', font: 'serif', accent: '111111', columns: 1 },
  { id: 'newgrad', name: 'New grad', note: 'The Big Tech format with education and projects first. For students and first jobs.', font: 'serif', accent: '111111', columns: 1 },
  { id: 'harvard', name: 'Harvard', note: 'The careers-office classic: serif, centred name, education first. Banks and consulting like it.', font: 'serif', accent: '111111', columns: 1 },
  { id: 'minimal', name: 'Minimal', note: 'No lines, no colour, lots of air. Lets the words do the work.', font: 'sans', accent: '3F3F46', columns: 1 },
  { id: 'plain', name: 'Plain', note: 'Black text, capital headings, nothing else. The safest thing to feed an upload portal.', font: 'arial', accent: '111111', columns: 1 },
  { id: 'shaded', name: 'Shaded', note: 'Each heading sits on a soft tinted bar. Easy to scan.', font: 'sans', accent: '1F4E79', columns: 1 },
  { id: 'elegant', name: 'Elegant', note: 'Centred, light spaced headings, Garamond. For law, writing and the arts.', font: 'garamond', accent: '7A1F3D', columns: 1 },
  { id: 'bold', name: 'Bold', note: 'A very large name and a colour bar by each heading.', font: 'roboto', accent: 'B91C1C', columns: 1 },
  { id: 'band', name: 'Band', note: 'Your name on a coloured band, one column underneath.', font: 'lato', accent: '0F4C5C', columns: 1 },
  { id: 'timeline', name: 'Dates first', note: 'Dates run down the left edge, as in the LaTeX ModernCV style. Common in Europe.', font: 'sourcesans', accent: '2563EB', columns: 1 },
  { id: 'europe', name: 'Europe CV', note: 'Dates on the left, ruled headings, room for a photo. The layout Europass readers expect.', font: 'arial', accent: '1E4E9D', columns: 1 },
  { id: 'latex', name: 'LaTeX', note: 'The look of the popular LaTeX resume templates: Times, ruled headings, tight lines.', font: 'times', accent: '111111', columns: 1 },
  { id: 'sidebar', name: 'Sidebar', note: 'Two columns. For handing to people, not upload portals.', font: 'sans', accent: '334155', columns: 2 },
  { id: 'banner', name: 'Banner', note: 'Coloured header band, two columns. For people, not upload portals.', font: 'sans', accent: '4338CA', columns: 2 },
  { id: 'rightbar', name: 'Sidebar right', note: 'Two columns with the short sections on the right. For people, not upload portals.', font: 'opensans', accent: '0F766E', columns: 2 },
];

// Every section, in the default order, with the fields its entries have.
// `kind` decides how an entry is laid out.
export const SECTIONS = [
  { key: 'summary', title: 'Summary', kind: 'text' },
  { key: 'work', title: 'Experience', kind: 'entry', fields: ['position', 'name', 'location', 'startDate', 'endDate', 'url', 'summary', 'highlights'], labels: { position: 'Job title', name: 'Company' } },
  { key: 'projects', title: 'Projects', kind: 'entry', fields: ['name', 'description', 'startDate', 'endDate', 'url', 'highlights'], labels: { name: 'Project', description: 'One-line description' } },
  { key: 'education', title: 'Education', kind: 'entry', fields: ['studyType', 'area', 'institution', 'location', 'startDate', 'endDate', 'score', 'courses', 'highlights'], labels: { studyType: 'Degree', area: 'Subject', institution: 'School', score: 'Grade', courses: 'Courses', highlights: 'Notes (thesis, honours, activities)' } },
  { key: 'skills', title: 'Skills', kind: 'keywords', fields: ['name', 'keywords'], labels: { name: 'Group', keywords: 'Skills' } },
  { key: 'certificates', title: 'Certifications', kind: 'entry', fields: ['name', 'issuer', 'date', 'url'], labels: { name: 'Certificate', issuer: 'Issued by' } },
  { key: 'awards', title: 'Awards', kind: 'entry', fields: ['title', 'awarder', 'date', 'summary'], labels: { title: 'Award', awarder: 'From' } },
  { key: 'publications', title: 'Publications', kind: 'entry', fields: ['name', 'publisher', 'releaseDate', 'url', 'summary'], labels: { name: 'Title', publisher: 'Published in', releaseDate: 'Date' } },
  { key: 'volunteer', title: 'Volunteering', kind: 'entry', fields: ['position', 'organization', 'startDate', 'endDate', 'summary', 'highlights'], labels: { position: 'Role', organization: 'Organisation' } },
  { key: 'languages', title: 'Languages', kind: 'pairs', fields: ['language', 'fluency'], labels: { fluency: 'Level' } },
  { key: 'interests', title: 'Interests', kind: 'keywords', fields: ['name', 'keywords'], labels: { name: 'Interest', keywords: 'Details' } },
  { key: 'references', title: 'References', kind: 'entry', fields: ['name', 'reference'], labels: { name: 'Name', reference: 'Reference' } },
];
export const sectionInfo = (key) => SECTIONS.find((s) => s.key === key) || { key, title: 'Section', kind: 'entry', fields: ['title', 'subtitle', 'date', 'summary', 'highlights'] };
export const CUSTOM_FIELDS = ['title', 'subtitle', 'location', 'date', 'url', 'summary', 'highlights'];

const DEFAULT_ORDER = { classic: null, modern: null, compact: null, sidebar: null, banner: null,
  latex: ['summary', 'education', 'work', 'projects', 'skills', 'awards', 'certificates', 'publications', 'volunteer', 'languages', 'interests', 'references'],
  technical: ['summary', 'skills', 'work', 'projects', 'education', 'certificates', 'awards', 'publications', 'volunteer', 'languages', 'interests', 'references'],
  executive: ['summary', 'work', 'education', 'awards', 'certificates', 'skills', 'volunteer', 'languages', 'publications', 'projects', 'interests', 'references'],
  academic: ['summary', 'education', 'publications', 'work', 'awards', 'projects', 'skills', 'certificates', 'languages', 'volunteer', 'interests', 'references'],
  bigtech: ['summary', 'work', 'projects', 'education', 'skills', 'awards', 'certificates', 'publications', 'volunteer', 'languages', 'interests', 'references'],
  newgrad: ['summary', 'education', 'work', 'projects', 'skills', 'awards', 'certificates', 'volunteer', 'publications', 'languages', 'interests', 'references'],
  harvard: ['summary', 'education', 'work', 'volunteer', 'projects', 'awards', 'skills', 'languages', 'certificates', 'publications', 'interests', 'references'] };

// The Big Tech and Harvard layouts put the organisation first: company (or
// school) and place on one line, role (or degree) and dates on the next.
const ORG_FIRST = ['work', 'volunteer', 'education'];
export function stackedParts(key, p) {
  if (ORG_FIRST.includes(key) && p.sub) return { head: p.sub, headRight: p.where || '', role: p.title || '', roleRight: p.when || '' };
  return { head: p.title || p.sub || '', headRight: p.when || '', role: p.title && p.sub ? p.sub : '', roleRight: '', where: p.where || '' };
}
export const defaultOrder = (template) => DEFAULT_ORDER[template] || SECTIONS.map((s) => s.key);

const str = (v) => (v === undefined || v === null ? '' : String(v)).replace(/\r\n?/g, '\n');
const list = (v) => Array.isArray(v) ? v : [];
const words = (v) => list(v).map(str).map((s) => s.trim()).filter(Boolean);
const uid = () => Math.random().toString(36).slice(2, 10);

// Fonts for the PDF (files in vendor/fonts) and the name Word should use.
// The metric twins (Arial, Times, Calibri, Cambria) make the Word file
// break lines exactly where the PDF does.
export const FONTS = [
  { id: 'sans', name: 'Noto Sans', kind: 'sans', file: 'NotoSans', word: 'Calibri' },
  { id: 'lato', name: 'Lato', kind: 'sans', file: 'Lato', word: 'Lato' },
  { id: 'roboto', name: 'Roboto', kind: 'sans', file: 'Roboto', word: 'Roboto' },
  { id: 'opensans', name: 'Open Sans', kind: 'sans', file: 'OpenSans', word: 'Open Sans' },
  { id: 'sourcesans', name: 'Source Sans', kind: 'sans', file: 'SourceSans3', word: 'Source Sans 3' },
  { id: 'arial', name: 'Arial', kind: 'sans', file: 'LiberationSans', word: 'Arial', note: 'Liberation Sans, same widths as Arial' },
  { id: 'calibri', name: 'Calibri', kind: 'sans', file: 'Carlito', word: 'Calibri', note: 'Carlito, same widths as Calibri' },
  { id: 'serif', name: 'Noto Serif', kind: 'serif', file: 'NotoSerif', word: 'Cambria' },
  { id: 'garamond', name: 'Garamond', kind: 'serif', file: 'EBGaramond', word: 'Garamond', note: 'EB Garamond' },
  { id: 'times', name: 'Times', kind: 'serif', file: 'LiberationSerif', word: 'Times New Roman', note: 'Liberation Serif, same widths as Times New Roman' },
  { id: 'cambria', name: 'Cambria', kind: 'serif', file: 'Caladea', word: 'Cambria', note: 'Caladea, same widths as Cambria' },
];
export const fontOf = (id) => FONTS.find((f) => f.id === id) || FONTS[0];
export const SIZES = [9, 9.5, 10, 10.5, 11, 11.5, 12];
// Page margins in points; 'auto' follows the spacing setting.
export const MARGINS = { narrow: 36, normal: 54, wide: 72 };
export const LINE_HEIGHTS = [1, 1.15, 1.3, 1.5];

export const spacingFor = (template) => ['compact', 'bigtech', 'newgrad', 'latex', 'plain'].includes(template) ? 'tight' : ['executive', 'minimal', 'elegant'].includes(template) ? 'roomy' : 'normal';

export function settingsOf(resume) {
  const s = resume?.meta?.whitewash || {};
  const template = TEMPLATES.some((t) => t.id === s.template) ? s.template : 'classic';
  const t = TEMPLATES.find((x) => x.id === template);
  return {
    template,
    font: FONTS.some((f) => f.id === s.font) ? s.font : t.font,
    accent: /^[0-9A-Fa-f]{6}$/.test(s.accent || '') ? s.accent.toUpperCase() : t.accent,
    page: s.page === 'letter' ? 'letter' : 'a4',
    size: SIZES.includes(Number(s.size)) ? Number(s.size) : 10.5,
    margin: Object.hasOwn(MARGINS, s.margin ?? '') ? s.margin : 'auto',
    lineHeight: LINE_HEIGHTS.includes(Number(s.lineHeight)) ? Number(s.lineHeight) : 'auto',
    spacing: ['tight', 'normal', 'roomy'].includes(s.spacing) ? s.spacing : spacingFor(template),
    dates: ['mon-yyyy', 'mm/yyyy', 'yyyy'].includes(s.dates) ? s.dates : 'mon-yyyy',
    lang: Object.hasOwn(LABELS, s.lang ?? '') ? s.lang : 'en',
    headings: ['upper', 'as-typed'].includes(s.headings) ? s.headings : 'auto',
    pageNumbers: !!s.pageNumbers,
    // Bullets switched off for this version: kept, but not printed.
    off: words(s.off),
    // Check findings set aside with Ignore, by their key.
    ignored: words(s.ignored),
    photo: !!s.photo,
    order: list(s.order).filter((k) => typeof k === 'string'),
    hidden: list(s.hidden).filter((k) => typeof k === 'string'),
    titles: s.titles && typeof s.titles === 'object' ? Object.fromEntries(Object.entries(s.titles).filter(([, v]) => typeof v === 'string')) : {},
    custom: list(s.custom).map((c) => ({ id: str(c.id) || uid(), title: c.bare ? '' : str(c.title) || 'Custom section', ...(c.bare ? { bare: true } : {}), items: list(c.items).map((i) => cleanEntry(i, CUSTOM_FIELDS)) })),
  };
}

function cleanEntry(item, fields) {
  const out = {};
  for (const f of fields) {
    if (['highlights', 'courses', 'keywords'].includes(f)) out[f] = words(item?.[f]);
    else out[f] = str(item?.[f]).trim();
  }
  return out;
}

// Accepts JSON Resume (or our own saved data) and returns a complete,
// well-typed resume. Unknown fields are dropped; nothing throws.
export function normalize(input) {
  const src = input && typeof input === 'object' ? input : {};
  const b = src.basics && typeof src.basics === 'object' ? src.basics : {};
  const loc = b.location && typeof b.location === 'object' ? b.location : {};
  const resume = {
    basics: {
      name: str(b.name).trim(), label: str(b.label).trim(), email: str(b.email).trim(), phone: str(b.phone).trim(), url: str(b.url || b.website).trim(),
      summary: str(b.summary).trim(), image: typeof b.image === 'string' && /^data:image\/(png|jpeg);base64,/.test(b.image) ? b.image : '',
      location: { address: str(loc.address).trim(), city: str(loc.city).trim(), region: str(loc.region).trim(), postalCode: str(loc.postalCode).trim(), countryCode: str(loc.countryCode).trim() },
      profiles: list(b.profiles).map((p) => ({ network: str(p.network).trim(), username: str(p.username).trim(), url: str(p.url).trim() })).filter((p) => p.network || p.url || p.username),
    },
  };
  for (const s of SECTIONS) if (s.fields) resume[s.key] = list(src[s.key]).map((item) => cleanEntry(typeof item === 'object' ? item : { name: item }, s.fields));
  const settings = settingsOf(src);
  resume.meta = { whitewash: settings };
  return resume;
}

export function emptyResume() {
  return normalize({ basics: {}, work: [{}], education: [{}], skills: [{}] });
}

export function sampleResume() {
  return normalize({
    basics: {
      name: 'Alex Morgan', label: 'Senior Product Designer', email: 'alex.morgan@example.com', phone: '+1 555 010 2030', url: 'https://alexmorgan.example',
      location: { city: 'Austin', region: 'TX' },
      profiles: [{ network: 'LinkedIn', url: 'https://linkedin.com/in/alexmorgan-example' }],
      summary: 'Product designer with 8 years in B2B software. I turn messy workflows into tools people pick up without training, and I work closely with engineers from the first sketch to launch.',
    },
    work: [
      { position: 'Senior Product Designer', name: 'Northwind Analytics', location: 'Austin, TX', startDate: '2021-03', endDate: '', highlights: ['Redesigned onboarding for the reporting product; trial-to-paid conversion rose from 9% to 14% in two quarters', 'Built the design system used by 6 product teams, cutting UI review time by about half', 'Ran 40+ customer interviews a year and shared findings in a monthly research digest'] },
      { position: 'Product Designer', name: 'Brightline Health', location: 'Remote', startDate: '2017-06', endDate: '2021-02', highlights: ['Led design for a patient scheduling app used by 120 clinics', 'Cut missed appointments by 18% with clearer reminders and one-tap rescheduling'] },
    ],
    education: [{ studyType: 'B.A.', area: 'Interaction Design', institution: 'University of Texas at Austin', startDate: '2013', endDate: '2017' }],
    skills: [{ name: 'Design', keywords: ['Figma', 'Prototyping', 'Design systems', 'Usability testing'] }, { name: 'Tools', keywords: ['HTML and CSS', 'SQL', 'Amplitude', 'Jira'] }],
    certificates: [{ name: 'Certified Usability Analyst', issuer: 'Human Factors International', date: '2019' }],
    languages: [{ language: 'English', fluency: 'Native' }, { language: 'Spanish', fluency: 'Professional' }],
  });
}

// Printed labels in each language: section headings, "Present", and the
// words in front of a grade and a course list. Month names come from Intl.
export const LABELS = {
  en: { name: 'English', present: 'Present', grade: 'Grade', courses: 'Courses', titles: {} },
  es: { name: 'Español', present: 'Actualidad', grade: 'Nota', courses: 'Asignaturas', titles: { summary: 'Perfil', work: 'Experiencia', projects: 'Proyectos', education: 'Formación', skills: 'Habilidades', certificates: 'Certificaciones', awards: 'Premios', publications: 'Publicaciones', volunteer: 'Voluntariado', languages: 'Idiomas', interests: 'Intereses', references: 'Referencias' } },
  fr: { name: 'Français', present: 'Aujourd’hui', grade: 'Mention', courses: 'Cours', titles: { summary: 'Profil', work: 'Expérience', projects: 'Projets', education: 'Formation', skills: 'Compétences', certificates: 'Certifications', awards: 'Distinctions', publications: 'Publications', volunteer: 'Bénévolat', languages: 'Langues', interests: 'Centres d’intérêt', references: 'Références' } },
  de: { name: 'Deutsch', present: 'heute', grade: 'Note', courses: 'Kurse', titles: { summary: 'Profil', work: 'Berufserfahrung', projects: 'Projekte', education: 'Ausbildung', skills: 'Kenntnisse', certificates: 'Zertifikate', awards: 'Auszeichnungen', publications: 'Veröffentlichungen', volunteer: 'Ehrenamt', languages: 'Sprachen', interests: 'Interessen', references: 'Referenzen' } },
  pt: { name: 'Português', present: 'Atual', grade: 'Média', courses: 'Disciplinas', titles: { summary: 'Resumo', work: 'Experiência', projects: 'Projetos', education: 'Formação', skills: 'Competências', certificates: 'Certificações', awards: 'Prêmios', publications: 'Publicações', volunteer: 'Voluntariado', languages: 'Idiomas', interests: 'Interesses', references: 'Referências' } },
  it: { name: 'Italiano', present: 'Presente', grade: 'Voto', courses: 'Corsi', titles: { summary: 'Profilo', work: 'Esperienza', projects: 'Progetti', education: 'Istruzione', skills: 'Competenze', certificates: 'Certificazioni', awards: 'Premi', publications: 'Pubblicazioni', volunteer: 'Volontariato', languages: 'Lingue', interests: 'Interessi', references: 'Referenze' } },
  nl: { name: 'Nederlands', present: 'heden', grade: 'Cijfer', courses: 'Vakken', titles: { summary: 'Profiel', work: 'Werkervaring', projects: 'Projecten', education: 'Opleiding', skills: 'Vaardigheden', certificates: 'Certificaten', awards: 'Prijzen', publications: 'Publicaties', volunteer: 'Vrijwilligerswerk', languages: 'Talen', interests: 'Interesses', references: 'Referenties' } },
};
const labelsOf = (lang) => LABELS[lang] || LABELS.en;
export const sectionTitle = (key, lang) => labelsOf(lang).titles[key] || sectionInfo(key).title;
function monthName(n, year, lang) {
  if (!lang || lang === 'en') return MONTHS[n - 1];
  try { return new Intl.DateTimeFormat(lang, { month: 'short', timeZone: 'UTC' }).format(Date.UTC(Number(year), n - 1, 15)); } catch { return MONTHS[n - 1]; }
}

// "2021-03" → "Mar 2021" (or "03/2021", "2021"). Empty end dates read "Present".
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export function formatDate(value, style = 'mon-yyyy', lang = 'en') {
  const v = str(value).trim();
  const m = v.match(/^(\d{4})(?:-(\d{1,2}))?(?:-\d{1,2})?$/);
  if (!m) return v;
  const [, year, month] = m;
  if (!month || style === 'yyyy') return year;
  const n = Number(month);
  if (n < 1 || n > 12) return year;
  return style === 'mm/yyyy' ? String(n).padStart(2, '0') + '/' + year : monthName(n, year, lang) + ' ' + year;
}
export function dateRange(start, end, style, { present = true, lang = 'en' } = {}) {
  const a = formatDate(start, style, lang), b = formatDate(end, style, lang);
  if (a && b) return a === b ? a : a + ' – ' + b;
  if (a) return present ? a + ' – ' + labelsOf(lang).present : a;
  return b;
}

// Reads a typed date like "March 2021", "03/2021", "2021" or "present" into ISO.
export function parseDate(text) {
  const t = str(text).trim().toLowerCase().replace(/\.$/, '');
  if (!t || /^(present|current|now|today|ongoing)$/.test(t)) return '';
  let m = t.match(/^(\d{4})-(\d{1,2})(?:-\d{1,2})?$/);
  if (m) return m[1] + '-' + m[2].padStart(2, '0');
  m = t.match(/^(\d{1,2})[/.-](\d{4})$/);
  if (m && Number(m[1]) >= 1 && Number(m[1]) <= 12) return m[2] + '-' + m[1].padStart(2, '0');
  m = t.match(/^([a-z]{3,9})\.?\s*'?(\d{4}|\d{2})$/);
  if (m) {
    const i = MONTHS.findIndex((mon) => m[1].startsWith(mon.toLowerCase()));
    const year = m[2].length === 2 ? '20' + m[2] : m[2];
    if (i >= 0) return year + '-' + String(i + 1).padStart(2, '0');
  }
  m = t.match(/^(\d{4})$/);
  if (m) return m[1];
  return str(text).trim();
}

// The sections that will print, in order, with their headings and entries.
export function visibleSections(resume) {
  const s = settingsOf(resume);
  const known = SECTIONS.map((x) => x.key).concat(s.custom.map((c) => 'custom:' + c.id));
  const order = [...s.order.filter((k) => known.includes(k)), ...defaultOrder(s.template).filter((k) => !s.order.includes(k)), ...s.custom.map((c) => 'custom:' + c.id).filter((k) => !s.order.includes(k))];
  const out = [], off = new Set(s.off.map(bulletKey));
  // Bullets switched off for this version are dropped here, so every layout
  // and export leaves them out.
  const keep = (item) => Array.isArray(item.highlights) && off.size ? { ...item, highlights: item.highlights.filter((h) => !off.has(bulletKey(h))) } : item;
  // The entries that print, and where each sits in the section's list (so
  // the preview can point back at the entry it drew).
  const printed = (all) => { const kept = all.map((item, i) => [keep(item), i]).filter(([item]) => hasContent(item)); return [kept.map((x) => x[0]), kept.map((x) => x[1])]; };
  for (const key of [...new Set(order)]) {
    if (s.hidden.includes(key)) continue;
    if (key === 'summary') { if (resume.basics.summary) out.push({ key, kind: 'text', title: s.titles[key] || sectionTitle(key, s.lang), text: resume.basics.summary }); continue; }
    if (key.startsWith('custom:')) {
      const c = s.custom.find((x) => 'custom:' + x.id === key);
      const [items, indexes] = printed(c.items);
      if (items.length) out.push({ key, kind: 'entry', custom: true, title: c.title, bare: !!c.bare, items, indexes });
      continue;
    }
    const info = sectionInfo(key);
    const [items, indexes] = printed(list(resume[key]));
    if (items.length) out.push({ key, kind: info.kind, title: s.titles[key] || sectionTitle(key, s.lang), items, indexes });
  }
  return out;
}
export const bulletKey = (text) => str(text).trim().replace(/\s+/g, ' ');
const hasContent = (item) => Object.values(item || {}).some((v) => Array.isArray(v) ? v.length : !!v);

// One entry as heading, sub-heading, place, dates, text and bullets, whatever
// section it came from. Layouts and exports all read this.
export function entryParts(key, item, style = 'mon-yyyy', lang = 'en') {
  const range = (a, b, o = {}) => dateRange(a, b, style, { ...o, lang });
  const date = (v) => formatDate(v, style, lang), L = labelsOf(lang);
  switch (key) {
    case 'work': return { title: item.position, sub: item.name, where: item.location, when: range(item.startDate, item.endDate), url: item.url, text: item.summary, bullets: item.highlights };
    case 'volunteer': return { title: item.position, sub: item.organization, when: range(item.startDate, item.endDate), text: item.summary, bullets: item.highlights };
    case 'projects': return { title: item.name, sub: item.description, when: item.startDate || item.endDate ? range(item.startDate, item.endDate) : '', url: item.url, bullets: item.highlights };
    case 'education': return { title: [item.studyType, item.area].filter(Boolean).join(', ') || item.institution, sub: item.studyType || item.area ? item.institution : '', where: item.location, when: range(item.startDate, item.endDate, { present: false }), text: [item.score ? L.grade + ': ' + item.score : '', item.courses?.length ? L.courses + ': ' + item.courses.join(', ') : ''].filter(Boolean).join('\n'), bullets: item.highlights };
    case 'certificates': return { title: item.name, sub: item.issuer, when: date(item.date), url: item.url };
    case 'awards': return { title: item.title, sub: item.awarder, when: date(item.date), text: item.summary };
    case 'publications': return { title: item.name, sub: item.publisher, when: date(item.releaseDate), url: item.url, text: item.summary };
    case 'references': return { title: item.name, text: item.reference };
    default: return { title: item.title, sub: item.subtitle, where: item.location, when: date(item.date), url: item.url, text: item.summary, bullets: item.highlights };
  }
}

// Contact line pieces, in print order.
export function contactParts(basics) {
  const place = [basics.location.city, basics.location.region, basics.location.countryCode].filter(Boolean).join(', ');
  const parts = [];
  if (basics.email) parts.push({ text: basics.email, href: 'mailto:' + basics.email });
  if (basics.phone) parts.push({ text: basics.phone });
  if (place) parts.push({ text: place });
  if (basics.url) parts.push({ text: shortUrl(basics.url), href: safeHref(basics.url) });
  for (const p of basics.profiles) if (p.url || p.username) parts.push({ text: p.url ? shortUrl(p.url) : p.network + ': ' + p.username, href: p.url ? safeHref(p.url) : undefined });
  return parts;
}
export const shortUrl = (url) => str(url).replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '');
export function safeHref(url) {
  const u = str(url).trim();
  if (!u) return undefined;
  if (/^(https?:|mailto:)/i.test(u)) return u;
  if (/^[\w.-]+\.[a-z]{2,}(\/|$)/i.test(u)) return 'https://' + u;
  return undefined;
}

// The resume as JSON Resume, with our settings kept under meta.whitewash.
export function toJsonResume(resume) {
  const r = normalize(resume);
  const out = { $schema: 'https://raw.githubusercontent.com/jsonresume/resume-schema/v1.0.0/schema.json', basics: { ...r.basics } };
  if (!out.basics.image) delete out.basics.image;
  for (const s of SECTIONS) if (s.fields && r[s.key].some(hasContent)) out[s.key] = r[s.key].filter(hasContent);
  out.meta = { whitewash: r.meta.whitewash };
  return out;
}

// Plain text in reading order: what an applicant tracking system should see.
// Light formatting people can type in bullets and descriptions:
// **bold**, *italic* and [words](https://link). Everything else is plain.
const INLINE = /\*\*([^*\n]+?)\*\*|(?<![\w*])\*(?!\s)([^*\n]+?)(?<!\s)\*(?![\w*])|\[([^\]\n]+)\]\(((?:https?:\/\/|mailto:)[^)\s]+)\)/g;
export function inlineRuns(text) {
  const t = str(text), out = [];
  let at = 0;
  for (const m of t.matchAll(INLINE)) {
    if (m.index > at) out.push({ text: t.slice(at, m.index) });
    if (m[1] !== undefined) out.push({ text: m[1], b: true });
    else if (m[2] !== undefined) out.push({ text: m[2], i: true });
    else out.push({ text: m[3], href: m[4] });
    at = m.index + m[0].length;
  }
  if (at < t.length) out.push({ text: t.slice(at) });
  return out.length ? out : [{ text: '' }];
}
export const plainInline = (text) => inlineRuns(text).map((r) => r.text).join('');

export function toPlainText(resume) {
  const r = normalize(resume), s = settingsOf(r), lines = [];
  if (r.basics.name) lines.push(r.basics.name);
  if (r.basics.label) lines.push(r.basics.label);
  const contact = contactParts(r.basics).map((p) => p.text);
  if (contact.length) lines.push(contact.join(' | '));
  for (const sec of visibleSections(r)) {
    lines.push('', sec.title.toUpperCase());
    if (sec.kind === 'text') { lines.push(plainInline(sec.text)); continue; }
    if (sec.kind === 'keywords') { for (const i of sec.items) lines.push((i.name ? i.name + ': ' : '') + i.keywords.join(', ')); continue; }
    if (sec.kind === 'pairs') { lines.push(sec.items.map((i) => i.language + (i.fluency ? ' (' + i.fluency + ')' : '')).join(', ')); continue; }
    for (const i of sec.items) {
      const p = entryParts(sec.custom ? 'custom' : sec.key, i, s.dates, s.lang);
      const head = [p.title, p.sub].filter(Boolean).join(', ');
      lines.push([head, p.where, p.when].filter(Boolean).join(' | '));
      if (p.text) lines.push(plainInline(p.text));
      for (const b of p.bullets || []) lines.push('- ' + plainInline(b));
      if (p.url) lines.push(shortUrl(p.url));
    }
  }
  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
}

export function toMarkdown(resume) {
  const r = normalize(resume), s = settingsOf(r), out = [];
  const esc = (t) => str(t).replace(/([\\`*_[\]#|])/g, '\\$1');
  const rich = (t) => inlineRuns(t).map((r) => r.b ? '**' + esc(r.text) + '**' : r.i ? '*' + esc(r.text) + '*' : r.href ? '[' + esc(r.text) + '](' + r.href + ')' : esc(r.text)).join('');
  if (r.basics.name) out.push('# ' + esc(r.basics.name));
  if (r.basics.label) out.push('**' + esc(r.basics.label) + '**');
  const contact = contactParts(r.basics).map((p) => p.href ? '[' + esc(p.text) + '](' + p.href + ')' : esc(p.text));
  if (contact.length) out.push(contact.join(' · '));
  for (const sec of visibleSections(r)) {
    out.push('', '## ' + esc(sec.title), '');
    if (sec.kind === 'text') { out.push(rich(sec.text)); continue; }
    if (sec.kind === 'keywords') { for (const i of sec.items) out.push('- ' + (i.name ? '**' + esc(i.name) + ':** ' : '') + i.keywords.map(esc).join(', ')); continue; }
    if (sec.kind === 'pairs') { out.push(sec.items.map((i) => esc(i.language) + (i.fluency ? ' (' + esc(i.fluency) + ')' : '')).join(', ')); continue; }
    for (const i of sec.items) {
      const p = entryParts(sec.custom ? 'custom' : sec.key, i, s.dates, s.lang);
      out.push('### ' + [p.title, p.sub].filter(Boolean).map(esc).join(', ') + (p.when ? ' · ' + esc(p.when) : ''));
      if (p.where) out.push('*' + esc(p.where) + '*');
      if (p.text) out.push('', rich(p.text));
      if (p.bullets?.length) out.push('', ...p.bullets.map((b) => '- ' + rich(b)));
      if (p.url) out.push('', '<' + safeHref(p.url) + '>');
      out.push('');
    }
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
}

// The resume as a LaTeX file that compiles on its own with pdfLaTeX or
// XeLaTeX and uses only packages every TeX install has.
export function toLatex(resume) {
  const r = normalize(resume), s = settingsOf(r);
  const esc = texEscape, url = (h) => safeHref(h).replace(/[%#\\{}]/g, (c) => '\\' + c);
  const rich = (t) => inlineRuns(t).map((x) => x.b ? '\\textbf{' + esc(x.text) + '}' : x.i ? '\\textit{' + esc(x.text) + '}' : x.href ? '\\href{' + url(x.href) + '}{' + esc(x.text) + '}' : esc(x.text)).join('');
  const out = ['\\documentclass[10pt]{article}', '\\usepackage[margin=0.7in]{geometry}', '\\usepackage{iftex}', '\\ifPDFTeX\\usepackage[T1]{fontenc}\\usepackage[utf8]{inputenc}\\fi', '\\usepackage{enumitem}', '\\usepackage[hidelinks]{hyperref}', '\\pagestyle{empty}', '\\setlength{\\parindent}{0pt}', '\\setlist[itemize]{leftmargin=1.2em,itemsep=1pt,topsep=2pt,parsep=0pt}',
    '\\newcommand{\\resumesection}[1]{\\vspace{8pt}{\\large\\bfseries\\scshape #1}\\\\[-6pt]\\rule{\\linewidth}{0.4pt}\\vspace{2pt}}',
    '\\newcommand{\\resumeentry}[2]{\\textbf{#1}\\hfill #2\\par}', '', '\\begin{document}', ''];
  out.push('\\begin{center}');
  if (r.basics.name) out.push('{\\Huge\\bfseries ' + esc(r.basics.name) + '}\\\\[4pt]');
  if (r.basics.label) out.push('{\\large ' + esc(r.basics.label) + '}\\\\[3pt]');
  const contact = contactParts(r.basics).map((p) => p.href ? '\\href{' + url(p.href) + '}{' + esc(p.text) + '}' : esc(p.text));
  if (contact.length) out.push(contact.join(' \\textbar{} '));
  out.push('\\end{center}');
  for (const sec of visibleSections(r)) {
    out.push('', sec.title ? '\\resumesection{' + esc(sec.title) + '}' : '', '');
    if (sec.kind === 'text') { out.push(rich(sec.text).replace(/\n\s*\n/g, '\n\n')); continue; }
    if (sec.kind === 'keywords') { out.push('\\begin{itemize}', ...sec.items.map((i) => '  \\item ' + (i.name ? '\\textbf{' + esc(i.name) + ':} ' : '') + i.keywords.map(esc).join(', ')), '\\end{itemize}'); continue; }
    if (sec.kind === 'pairs') { out.push(sec.items.map((i) => esc(i.language) + (i.fluency ? ' (' + esc(i.fluency) + ')' : '')).join(', ')); continue; }
    for (const i of sec.items) {
      const p = entryParts(sec.custom ? 'custom' : sec.key, i, s.dates, s.lang);
      const head = [p.title, p.sub].filter(Boolean).map(esc).join(', ');
      if (head || p.when) out.push('\\resumeentry{' + head + '}{' + esc(p.when || '') + '}');
      if (p.where) out.push('\\textit{' + esc(p.where) + '}\\par');
      if (p.text) out.push(rich(p.text), '');
      if (p.bullets?.length) out.push('\\begin{itemize}', ...p.bullets.map((b) => '  \\item ' + rich(b)), '\\end{itemize}');
      if (p.url) out.push('\\url{' + url(p.url) + '}\\par');
      out.push('\\vspace{4pt}');
    }
  }
  out.push('', '\\end{document}', '');
  return out.join('\n').replace(/\n{3,}/g, '\n\n');
}

// A cover letter as a resume with one section: the same header and look as
// the resume, so the two match. Two-column looks become Modern, since a letter
// is one column of prose. The section has no heading.
export function coverLetterResume(resume, letter = {}) {
  const r = normalize(resume);
  const s = r.meta.whitewash;
  const paragraphs = [letter.date, letter.recipient, letter.greeting || 'Dear hiring manager,', ...str(letter.body).split(/\n\s*\n/).map((p) => p.trim()), letter.closing || 'Kind regards,', r.basics.name]
    .map((p) => str(p).trim()).filter(Boolean);
  s.custom = [{ id: 'letter', title: '', bare: true, items: [{ ...Object.fromEntries(CUSTOM_FIELDS.map((f) => [f, f === 'highlights' ? [] : ''])), summary: paragraphs.join('\n\n') }] }];
  s.order = ['custom:letter'];
  s.hidden = SECTIONS.map((x) => x.key);
  if (TEMPLATES.find((t) => t.id === s.template).columns === 2) s.template = 'modern';
  if (['timeline', 'europe'].includes(s.template)) s.template = 'classic';
  r.meta.whitewash = s;
  return r;
}

// Splits typed text into paragraphs (blank line between) of lines.
export const textBlocks = (text) => str(text).split(/\n\s*\n/).map((b) => b.split('\n').map((l) => l.trim()).filter(Boolean)).filter((b) => b.length);

export const newId = uid;
