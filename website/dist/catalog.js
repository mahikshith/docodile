// Every tool on the site, sorted into the groups shown on the homepage grid.
// A card is either a tool page (toolId) or one conversion route (from → to).
// `accepts` lists the file formats a card can take, so dropping a file on the
// homepage can narrow the grid to the cards that fit it.
import { tools } from './tools.js';
import { FORMATS, targets, inputFormats, arrow } from './convert.js';
import { fromHeading, toHeading } from './label.js';
import { routeNote } from './notes.js';
import { formatFromWords } from './search.js';

const IMAGES = ['jpg', 'png', 'webp', 'gif', 'bmp', 'avif', 'heic'];
const AUDIO = ['mp3', 'wav', 'flac', 'ogg', 'opus', 'm4a', 'aac', 'weba'];
const VIDEO = ['mp4', 'mov', 'mkv', 'webm'];
const ARCHIVES = ['zip', '7z', 'rar', 'tar', 'tgz', 'tbz2', 'txz', 'gz', 'bz2', 'xz'];
const TEXT = ['txt', 'md'];

// What each tool page takes. Tools not listed take nothing dropped (paste-only)
// or everything the converter reads.
const ACCEPTS = {
  // The paste tools open .txt and .md files; other documents reach them
  // through the homepage's Edit job, which pulls the text out first.
  'light-edit': TEXT, 'writing-check': TEXT, 'clean-text': TEXT, characters: TEXT, 'text-file': TEXT,
  'word-humanize': ['docx'], presentations: ['pptx'], spreadsheets: ['xlsx'], 'pdf-polish': ['pdf'],
  'word-to-pdf': ['docx'], 'pdf-to-word': ['pdf'], 'markdown-to-pdf': ['md'], 'excel-to-csv': ['xlsx', 'csv', 'tsv', 'json', 'ods'],
  'data-convert': ['json', 'yaml', 'toml', 'xml', 'jsonl', 'csv', 'tsv'],
  ebook: ['docx', 'md', 'html', 'txt', 'odt', 'srt', 'vtt', 'epub'],
  'pdf-merge': ['pdf'], 'pdf-split': ['pdf'], 'pdf-organize': ['pdf'], 'images-to-pdf': IMAGES, 'scan-pages': IMAGES, 'images-to-docx': IMAGES, 'images-to-pptx': IMAGES, 'pdf-to-images': ['pdf'],
  'pdf-compress': ['pdf'], 'pdf-sign': ['pdf'], 'pdf-protect': ['pdf'], 'pdf-unlock': ['pdf'], 'pdf-repair': ['pdf'], 'pdf-permissions': ['pdf'], 'pdf-web': ['pdf'],
  ocr: ['pdf', ...IMAGES], 'pdf-watermark': ['pdf'], 'pdf-stamp': ['pdf'], 'pdf-halve': ['pdf'], 'pdf-invert': ['pdf'], 'pdf-numbers': ['pdf'], 'pdf-labels': ['pdf'], 'pdf-reverse': ['pdf'], 'pdf-insert-blank': ['pdf'], 'pdf-interleave': ['pdf'], 'pdf-remove-blank': ['pdf'], 'pdf-crop': ['pdf'], 'pdf-straighten': ['pdf'], 'pdf-header-footer': ['pdf'], 'pdf-bates': ['pdf'], 'pdf-letterhead': ['pdf'], 'pdf-nup': ['pdf'], 'pdf-booklet': ['pdf'], 'pdf-page-size': ['pdf'], 'pdf-details': ['pdf'], 'pdf-bookmarks': ['pdf'], 'pdf-form': ['pdf'], 'pdf-flatten': ['pdf'], 'pdf-remove-markup': ['pdf'], 'pdf-sanitize': ['pdf'], 'pdf-redact': ['pdf'], 'pdf-logo': ['pdf'], 'pdf-attach': ['pdf'], 'pdf-extract-images': ['pdf'], 'pdf-greyscale': ['pdf'], 'pdf-compare': ['pdf'],
  metadata: ['jpg', 'png', 'webp', 'gif', 'pdf', 'docx', 'pptx', 'xlsx', 'mp3', 'm4a', 'flac', 'wav', 'mp4', 'mov'],
  'image-convert': IMAGES, 'image-compress': ['jpg', 'png', 'webp'], 'image-resize': IMAGES, 'image-crop': IMAGES, 'image-rotate': IMAGES, 'image-watermark': IMAGES, 'image-blur': IMAGES, 'image-adjust': IMAGES, 'image-frame': IMAGES, favicon: ['png', 'jpg', 'webp', 'svg'],
  offline: [], 'dev-count': [], 'dev-diff': [], 'dev-case': [], 'dev-base64': [], 'dev-hash': [], 'dev-jwt': [], 'dev-uuid': [], 'dev-time': [], 'dev-json': ['json'], 'dev-sql': [], 'dev-password': [], 'dev-color': [], 'dev-cron': [], 'dev-chmod': [], 'dev-base': [], 'dev-bytes': [], 'dev-lorem': [], 'dev-entities': ['html'], 'dev-url': [], 'dev-regex': [], 'qr-make': [], 'qr-read': IMAGES,
  resume: ['pdf', 'docx', 'txt', 'md', 'json'], 'resume-check': ['pdf', 'docx', 'txt', 'md'], 'resume-tailor': [],
  'audio-convert': AUDIO, 'video-to-audio': VIDEO, 'audio-cut': AUDIO, 'audio-join': AUDIO, barcode: [], 'image-join': IMAGES, 'image-split': IMAGES, 'audio-volume': AUDIO, archives: ARCHIVES,
};

const toolById = (id) => tools.find((t) => t.id === id);

// A tool page card.
const T = (id, title) => {
  const tool = toolById(id);
  if (!tool) throw new Error('Unknown tool ' + id);
  return { key: id, href: '#' + id, title: title || tool.title, description: tool.description, icon: tool.icon, toolId: id, tags: tool.tags || '', accepts: id === 'convert' ? inputFormats() : (ACCEPTS[id] || []) };
};
// A conversion card. Only routes the converter really has are kept.
const R = (from, to, icon = 'swap') => targets(from).includes(to) ? {
  key: from + '>' + to, href: '#convert?from=' + from + '&to=' + to,
  title: arrow(from, to),
  description: routeNote(from, to).rows[0]?.[1] || 'Converted on your device.',
  icon, from, to, tags: FORMATS[from].label + ' to ' + FORMATS[to].label, accepts: [from],
} : null;

// Each group's icon colour, so the grid isn't one grey wall. Only the little
// drawing is tinted; cards and buttons stay plain.
const TONES = { humanize: 'lime', resume: 'teal', 'to-pdf': 'red', 'from-pdf': 'red', organize: 'red', edit: 'red', protect: 'blue', compress: 'violet', images: 'pink', office: 'green', developer: 'slate', media: 'amber', archives: 'brown' };
export const categories = [
  {
    id: 'humanize', title: 'Humanize and remove AI slop', blurb: 'Make AI drafts sound like you wrote them. Same file back.',
    cards: [T('light-edit', 'Remove AI slop'), T('word-humanize'), T('presentations'), T('spreadsheets'), T('pdf-polish'), T('text-file'), T('writing-check'), T('clean-text'), T('characters')],
  },
  {
    id: 'resume', title: 'Resume and cover letter', blurb: 'Build it, beat the bots, send it. All in this tab.',
    cards: [T('resume'), T('resume-templates'), T('resume-check'), T('resume-tailor'), T('cover-letter'), T('resume-jobs')],
  },
  {
    id: 'to-pdf', title: 'Convert to PDF', blurb: 'Clean PDFs with real, selectable text.',
    cards: [T('word-to-pdf'), R('pptx', 'pdf'), R('xlsx', 'pdf'), T('images-to-pdf'), T('scan-pages'), T('markdown-to-pdf'), R('html', 'pdf'), R('txt', 'pdf'), R('epub', 'pdf'), R('tiff', 'pdf', 'image'), R('rtf', 'pdf')],
  },
  {
    id: 'from-pdf', title: 'Convert from PDF', blurb: 'Get your words, pages and pictures back out.',
    cards: [T('pdf-to-word'), R('pdf', 'pptx'), T('pdf-to-images'), T('pdf-extract-images'), R('pdf', 'xlsx', 'table'), R('pdf', 'md'), R('pdf', 'txt'), R('pdf', 'html'), R('pdf', 'epub')],
  },
  {
    id: 'organize', title: 'Organize PDF', blurb: 'Merge, split and shuffle pages.',
    cards: [T('pdf-merge'), T('pdf-split'), T('pdf-organize'), T('pdf-interleave'), T('pdf-remove-blank'), T('pdf-insert-blank'), T('pdf-reverse'), T('pdf-nup'), T('pdf-booklet'), T('pdf-page-size'), T('pdf-crop'), T('pdf-straighten'), T('pdf-halve'), T('pdf-greyscale'), T('pdf-invert'), T('pdf-compare'), T('pdf-attach')],
  },
  {
    id: 'edit', title: 'Edit and sign PDF', blurb: 'Sign, stamp, number pages and read scans.',
    cards: [T('pdf-sign'), T('pdf-form'), T('pdf-stamp'), T('pdf-watermark'), T('pdf-logo'), T('pdf-numbers'), T('pdf-bookmarks'), T('pdf-labels'), T('pdf-header-footer'), T('pdf-letterhead'), T('pdf-bates'), T('ocr'), T('pdf-flatten'), T('pdf-remove-markup')],
  },
  {
    id: 'protect', title: 'Protect and privacy', blurb: 'Lock files, unlock them, and strip what they say about you.',
    cards: [T('pdf-protect'), T('pdf-permissions'), T('pdf-unlock'), T('pdf-redact'), T('metadata'), T('pdf-sanitize'), T('pdf-details'), T('offline')],
  },
  {
    id: 'compress', title: 'Compress and repair', blurb: 'Shrink files to email size, or rescue ones that won’t open.',
    cards: [T('pdf-compress'), T('image-compress'), T('pdf-web'), T('pdf-repair')],
  },
  {
    id: 'images', title: 'Images', blurb: 'Convert, resize and clean up photos and graphics.',
    cards: [T('image-convert'), T('image-resize'), T('image-crop'), T('image-rotate'), T('image-watermark'), T('image-blur'), T('image-adjust'), T('image-frame'), T('image-join'), T('image-split'), T('favicon'), T('images-to-docx'), T('images-to-pptx'), R('webp', 'jpg', 'image'), R('png', 'jpg', 'image'), R('jpg', 'png', 'image'), R('svg', 'png', 'image'), R('png', 'ico', 'image'), R('gif', 'png', 'image')],
  },
  {
    id: 'office', title: 'Documents and data', blurb: 'Word, PowerPoint, Excel, Markdown, e-books and more, into each other.',
    cards: [T('convert', 'Convert any file'), R('docx', 'md'), R('md', 'docx'), R('pptx', 'docx'), R('docx', 'pptx'), R('rtf', 'docx'), T('excel-to-csv'), R('csv', 'xlsx'), R('json', 'xlsx'), T('ebook')],
  },
  {
    id: 'developer', title: 'Text and developer tools', blurb: 'Data formats, Base64, hashes, tokens, IDs, QR codes and text helpers.',
    cards: [T('data-convert'), T('dev-count'), T('dev-diff'), T('dev-case'), T('dev-base64'), T('dev-hash'), T('dev-jwt'), T('dev-json'), T('dev-password'), T('dev-uuid'), T('dev-time'), T('dev-url'), T('dev-regex'), T('dev-sql'), T('dev-color'), T('dev-cron'), T('dev-chmod'), T('dev-base'), T('dev-bytes'), T('dev-lorem'), T('dev-entities'), T('qr-make'), T('qr-read'), T('barcode'), R('json', 'yaml', 'code'), R('yaml', 'json', 'code'), R('json', 'csv', 'code'), R('csv', 'json', 'code'), R('xml', 'json', 'code'), R('json', 'xml', 'code'), R('toml', 'json', 'code'), R('csv', 'sql', 'code')],
  },
  {
    id: 'media', title: 'Audio and video', blurb: 'Convert sound files, or pull the sound out of a video.',
    cards: [T('audio-convert'), T('audio-cut'), T('audio-join'), T('audio-volume'), T('video-to-audio'), R('wav', 'mp3', 'audio'), R('flac', 'mp3', 'audio'), R('m4a', 'mp3', 'audio'), R('mp4', 'mp3', 'audio')],
  },
  {
    id: 'archives', title: 'Archives', blurb: 'Open ZIP, 7Z, RAR and TAR files, or pack files into one.',
    cards: [T('archives'), R('rar', 'zip', 'archive'), R('7z', 'zip', 'archive'), R('tgz', 'zip', 'archive')],
  },
].map((c) => ({ ...c, cards: c.cards.filter(Boolean).map((card) => ({ ...card, tone: TONES[c.id] })) }));

// The row of shortcuts above the grid.
export const popular = ['pdf-compress', 'pdf-merge', 'pdf-to-word', 'word-to-pdf', 'resume', 'light-edit', 'image-compress', 'pdf>pptx']
  .map((key) => categories.flatMap((c) => c.cards).find((card) => card.key === key)).filter(Boolean);

export const allCards = () => categories.flatMap((c) => c.cards);

// Old addresses: the format tabs (#pdf, #word…) now open the homepage with
// the grid narrowed to tools for that kind of file.
export const FILTERS = {
  humanize: { title: 'Humanize', category: 'humanize' },
  resumes: { title: 'Resume', category: 'resume' },
  pdf: { title: 'PDF', formats: ['pdf'] },
  word: { title: 'Word', formats: ['docx'] },
  excel: { title: 'Excel', formats: ['xlsx', 'csv'] },
  powerpoint: { title: 'PowerPoint', formats: ['pptx'] },
  images: { title: 'Images', formats: IMAGES },
  audio: { title: 'Audio and video', formats: [...AUDIO, ...VIDEO] },
  archive: { title: 'Archives', formats: ARCHIVES },
  data: { title: 'Developer data', formats: ['json', 'yaml', 'toml', 'xml', 'jsonl'] },
};
export const filterFromHash = (hash) => {
  const id = hash.replace(/^#/, '').split('?')[0];
  return Object.hasOwn(FILTERS, id) ? { id, ...FILTERS[id] } : null;
};

// Cards that take any of these formats, best first: dedicated tools, then routes.
export function cardsFor(formats) {
  const set = new Set(formats);
  return categories.map((c) => ({ ...c, cards: c.cards.filter((card) => card.accepts.some((f) => set.has(f))) })).filter((c) => c.cards.length);
}

// The group a tool or conversion link belongs to, for back links.
export function categoryOf(hash) {
  const plain = hash.split('?')[0];
  return categories.find((c) => c.cards.some((card) => card.href === hash)) || categories.find((c) => c.cards.some((card) => card.href === plain)) || null;
}

// Simple text filter for the grid: every word must appear somewhere on the card.
const normal = (s) => s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '');
export function matchCards(query) {
  // "pdf to word" and "pdf → word" both match the card "PDF → Word".
  const terms = normal(query).split(/\s+/).filter((t) => t && !['to', 'into', '2', '->', '→'].includes(t));
  if (!terms.length) return allCards();
  const found = allCards().filter((card) => {
    const text = normal(card.title + ' ' + card.description + ' ' + card.tags);
    return terms.every((t) => text.includes(t));
  });
  // "pdf to word": the card that goes that way comes first.
  const pair = normal(query).trim().match(/^(.+?)\s*(?:\bto\b|\binto\b|→|->|\b2\b)\s*(.+)$/);
  const from = pair && formatFromWords(pair[1]), to = pair && formatFromWords(pair[2]);
  if (!from || !to) return found;
  const way = (card) => { const tool = card.toolId && toolById(card.toolId); const f = tool ? [].concat(tool.from) : [card.from]; return f.includes(from) && (tool ? tool.to : card.to) === to; };
  return [...found.filter(way), ...found.filter((c) => !way(c))];
}

// The format menus in the top bar: tools for that kind of file, then every
// conversion out of it and the common ones into it.
export const MENUS = {
  pdf: { title: 'PDF', main: 'pdf', formats: ['pdf'] },
  word: { title: 'Word', main: 'docx', formats: ['docx'] },
  excel: { title: 'Excel', main: 'xlsx', formats: ['xlsx', 'csv'] },
  powerpoint: { title: 'PowerPoint', main: 'pptx', formats: ['pptx'] },
  images: { title: 'Images', main: 'jpg', formats: IMAGES, first: ['image-convert', 'image-compress', 'image-resize'] },
};
// Routes with a page of their own go there instead of the plain converter.
const ROUTE_TOOL = { 'docx>pdf': 'word-to-pdf', 'pdf>docx': 'pdf-to-word', 'md>pdf': 'markdown-to-pdf', 'jpg>pdf': 'images-to-pdf', 'pdf>jpg': 'pdf-to-images' };
// Into-format extras that aren't converter routes.
const INTO = { docx: ['images-to-docx'], pptx: ['images-to-pptx'] };
const COMMON = ['pdf', 'docx', 'pptx', 'xlsx', 'csv', 'jpg', 'png', 'md', 'html', 'txt', 'odt', 'epub', 'webp', 'json', 'rtf', 'ods', 'tsv', 'svg', 'gif', 'bmp', 'avif', 'heic', 'tiff', 'ico'];
const rank = (f) => { const i = COMMON.indexOf(f); return i < 0 ? 99 : i; };
// A hover tip is the first sentence, cut before any ", then …" tail.
const tip = (text) => { const first = String(text || '').split(/(?<=\.)\s/)[0]; return first.length > 100 ? first.replace(/,? then .*$/, '') : first; };

export function routeLink(from, to) {
  const tool = ROUTE_TOOL[from + '>' + to];
  return { href: tool ? '#' + tool : '#convert?from=' + from + '&to=' + to, title: arrow(from, to), short: FORMATS[to].label, back: FORMATS[from].label, tip: tip(routeNote(from, to).rows[0]?.[1] || 'Converted on your device') };
}

// Images have no single main format, so their menu lists the usual swaps.
const IMAGE_ROUTES = [['heic', 'jpg'], ['jpg', 'png'], ['png', 'jpg'], ['webp', 'jpg'], ['jpg', 'webp'], ['png', 'webp'], ['avif', 'jpg'], ['gif', 'png'], ['svg', 'png'], ['png', 'ico'], ['bmp', 'jpg'], ['tiff', 'pdf'], ['tiff', 'jpg'], ['ico', 'png']];

// The More menu: every other format, each opening its row on the Every
// conversion page, so nothing is hidden behind the five big menus.
const MORE = [
  ['Documents and e-books', ['epub', 'md', 'html', 'txt', 'odt', 'rtf']],
  ['Data', ['csv', 'json', 'yaml', 'toml', 'xml', 'ods']],
  ['Sound, video and archives', ['mp3', 'wav', 'm4a', 'mp4', 'zip', 'rar', '7z', 'srt']],
];
function moreMenu() {
  const formatLink = (f) => {
    const into = targets(f).length, from = inputFormats().filter((x) => targets(x).includes(f)).length;
    return { href: '#formats?f=' + f, title: FORMATS[f].label, tip: [into && 'Into ' + into + ' formats', from && 'from ' + from].filter(Boolean).join(', ') };
  };
  const convert = { title: 'Convert', items: [
    { href: '#convert', title: 'Convert any file', tip: 'Drop a file, pick what it becomes' },
    { href: '#formats', title: 'Every conversion', tip: 'All formats, both ways, on one page' },
    { href: '#data-convert', title: toolById('data-convert').title, tip: 'Paste data, get it in another format' },
  ] };
  const columns = [convert, ...MORE.map(([title, ids]) => ({ title, items: ids.filter((f) => FORMATS[f]).map(formatLink) }))];
  return { id: 'more', title: 'More formats', all: '#formats', allLabel: 'Every conversion', columns };
}

export function formatMenu(id) {
  if (id === 'more') return moreMenu();
  const menu = MENUS[id];
  if (!menu) return null;
  const set = new Set(menu.formats), label = FORMATS[menu.main].label;
  let from, into;
  if (id === 'images') {
    from = { title: 'Convert images', items: IMAGE_ROUTES.filter(([a, b]) => targets(a).includes(b)).map(([a, b]) => routeLink(a, b)) };
    into = { title: 'PDF → (to) images', compact: true, items: ['jpg', 'png'].filter((to) => targets('pdf').includes(to)).map((to) => routeLink('pdf', to)) };
  } else {
    from = { title: fromHeading(label), name: label, compact: true, items: targets(menu.main).filter((to) => to !== menu.main).sort((a, b) => rank(a) - rank(b)).map((to) => routeLink(menu.main, to)) };
    into = { title: toHeading(label), name: label, compact: true, back: true, items: [
      ...(INTO[menu.main] || []).map((t) => ({ href: '#' + t, title: toolById(t).title, back: toolById(t).title.split(' → (to) ')[0], tip: tip(toolById(t).description) })),
      ...inputFormats().filter((f) => f !== menu.main && targets(f).includes(menu.main)).sort((a, b) => rank(a) - rank(b)).map((f) => routeLink(f, menu.main)),
    ] };
  }
  // Tools that take this kind of file, minus the ones already listed as
  // conversions. Humanize tools go last: they're not what a format menu is for.
  const listed = new Set([...from.items, ...into.items].map((i) => i.href));
  const humanize = new Set(categories[0].cards.map((c) => c.key));
  const first = (card) => { const i = (menu.first || []).indexOf(card.toolId); return i < 0 ? 99 : i; };
  const tools = allCards().filter((card) => card.toolId && card.toolId !== 'convert' && !toolById(card.toolId).to && !listed.has(card.href) && card.accepts.some((f) => set.has(f)))
    .filter((card, i, all) => all.findIndex((c) => c.toolId === card.toolId) === i)
    .sort((a, b) => humanize.has(a.key) - humanize.has(b.key) || first(a) - first(b))
    .map((card) => ({ href: card.href, title: card.title, tip: tip(card.description) }));
  const toolsColumn = { title: menu.title + ' tools', items: tools };
  return { id, title: menu.title, all: '#' + id, allLabel: 'All ' + menu.title + ' tools', tools: toolsColumn, from, into, columns: [toolsColumn, from, into] };
}
