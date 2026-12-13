// Every tool on the site, sorted into the groups shown on the homepage grid.
// A card is either a tool page (toolId) or one conversion route (from → to).
// `accepts` lists the file formats a card can take, so dropping a file on the
// homepage can narrow the grid to the cards that fit it.
import { tools } from './tools.js';
import { FORMATS, targets, inputFormats, arrow } from './convert.js';
import { routeNote } from './notes.js';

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
  'pdf-edit': ['pdf'], 'pdf-merge': ['pdf'], 'pdf-split': ['pdf'], 'pdf-organize': ['pdf'], 'images-to-pdf': IMAGES, 'scan-pages': IMAGES, 'images-to-docx': IMAGES, 'images-to-pptx': IMAGES, 'pdf-to-images': ['pdf'],
  'pdf-compress': ['pdf'], 'pdf-sign': ['pdf'], 'pdf-protect': ['pdf'], 'pdf-unlock': ['pdf'], 'pdf-repair': ['pdf'], 'pdf-permissions': ['pdf'], 'pdf-web': ['pdf'],
  ocr: ['pdf', ...IMAGES], 'pdf-watermark': ['pdf'], 'pdf-stamp': ['pdf'], 'pdf-halve': ['pdf'], 'pdf-invert': ['pdf'], 'pdf-numbers': ['pdf'], 'pdf-labels': ['pdf'], 'pdf-reverse': ['pdf'], 'pdf-insert-blank': ['pdf'], 'pdf-interleave': ['pdf'], 'pdf-remove-blank': ['pdf'], 'pdf-crop': ['pdf'], 'pdf-straighten': ['pdf'], 'pdf-header-footer': ['pdf'], 'pdf-bates': ['pdf'], 'pdf-letterhead': ['pdf'], 'pdf-nup': ['pdf'], 'pdf-booklet': ['pdf'], 'pdf-page-size': ['pdf'], 'pdf-details': ['pdf'], 'pdf-bookmarks': ['pdf'], 'pdf-form': ['pdf'], 'pdf-flatten': ['pdf'], 'pdf-remove-markup': ['pdf'], 'pdf-sanitize': ['pdf'], 'pdf-redact': ['pdf'], 'pdf-logo': ['pdf'], 'pdf-attach': ['pdf'], 'pdf-extract-images': ['pdf'], 'pdf-greyscale': ['pdf'], 'pdf-compare': ['pdf'],
  metadata: ['jpg', 'png', 'webp', 'gif', 'pdf', 'docx', 'pptx', 'xlsx', 'mp3', 'm4a', 'flac', 'wav', 'mp4', 'mov'],
  'image-convert': IMAGES, 'image-compress': ['jpg', 'png', 'webp'], 'image-resize': IMAGES, 'image-crop': IMAGES, 'image-rotate': IMAGES, 'image-watermark': IMAGES, 'image-blur': IMAGES, 'image-adjust': IMAGES, 'image-frame': IMAGES, favicon: ['png', 'jpg', 'webp', 'svg'],
  offline: [], invoice: ['json', 'xml', 'xlsx', 'csv'], receipt: ['json', 'xlsx', 'csv'], quote: ['json', 'xlsx', 'csv'], 'invoice-to-excel': ['pdf', 'xml', ...IMAGES], write: ['docx', 'pdf', 'tex', 'md', 'html', 'odt', 'rtf', 'epub', 'txt'], latex: ['tex'], 'dev-count': [], 'dev-diff': [], 'dev-case': [], 'dev-base64': [], 'dev-hash': [], 'dev-jwt': [], 'dev-uuid': [], 'dev-time': [], 'dev-json': ['json'], 'dev-sql': [], 'dev-password': [], 'dev-color': [], 'dev-cron': [], 'dev-chmod': [], 'dev-base': [], 'dev-bytes': [], 'dev-lorem': [], 'dev-entities': ['html'], 'dev-url': [], 'dev-regex': [], 'qr-make': [], 'qr-read': IMAGES,
  cite: ['bib', 'ris', 'enw', 'nbib', 'json', 'txt', 'pdf', 'html'], 'cite-check': ['docx', 'pdf', 'odt', 'rtf', 'txt', 'md', 'tex'], resume: ['pdf', 'docx', 'tex', 'txt', 'md', 'json'], 'resume-check': ['pdf', 'docx', 'txt', 'md'], 'resume-tailor': [],
  'audio-convert': AUDIO, 'video-to-audio': VIDEO, 'audio-cut': AUDIO, 'audio-join': AUDIO, barcode: [], 'image-join': IMAGES, 'image-split': IMAGES, 'audio-volume': AUDIO, archives: ARCHIVES,
};

const toolById = (id) => tools.find((t) => t.id === id);

// What goes in and what comes out, drawn on every card as little coloured
// files with an arrow between them. "a+a>b" is two of a becoming one b; ".small"
// draws the result smaller. A tool that changes a file without turning it into
// something else gets one file with its icon on the corner.
const FLOWS = {
  'pdf-merge': 'pdf+pdf>pdf', 'pdf-interleave': 'pdf+pdf>pdf', 'pdf-split': 'pdf>pdf+pdf', 'pdf-halve': 'pdf>pdf+pdf', 'pdf-compress': 'pdf>pdf.small', 'pdf-web': 'pdf>pdf.small',
  'word-to-pdf': 'docx>pdf', 'pdf-to-word': 'pdf>docx', 'markdown-to-pdf': 'md>pdf', 'images-to-pdf': 'img+img>pdf', 'scan-pages': 'img>pdf', 'pdf-to-images': 'pdf>img+img', 'pdf-extract-images': 'pdf>img+img',
  'images-to-docx': 'img>docx', 'images-to-pptx': 'img>pptx', ocr: 'img>txt', 'pdf-attach': 'pdf+any>pdf', 'pdf-compare': 'pdf+pdf', 'pdf-nup': 'pdf+pdf>pdf', 'pdf-polish': 'pdf',
  'image-compress': 'img>img.small', 'image-resize': 'img>img.small', 'image-join': 'img+img>img', 'image-split': 'img>img+img', favicon: 'img>ico',
  'audio-join': 'audio+audio>audio', 'video-to-audio': 'mp4>mp3', 'excel-to-csv': 'xlsx>csv', convert: 'any', archives: 'any+any>zip', ebook: 'docx>epub', 'data-convert': 'json>yaml',
  'word-humanize': 'docx', presentations: 'pptx', spreadsheets: 'xlsx', 'text-file': 'txt', metadata: 'any', 'qr-read': 'img>txt', 'qr-make': 'txt>img', latex: 'txt>pdf', write: 'txt>docx', cite: 'txt>docx', 'cite-check': 'docx>txt', invoice: 'form>pdf', receipt: 'form>pdf', quote: 'form>pdf', 'invoice-to-excel': 'pdf+pdf>xlsx', barcode: 'txt>img', offline: '',
};
// The icon on the corner of a card's file, where the tool's own icon doesn't say what happens to it.
const CARD_ICON = { 'pdf-reverse': 'reverse', 'pdf-page-size': 'page-size', 'pdf-crop': 'crop', 'pdf-straighten': 'straighten', 'word-humanize': 'sparkle', presentations: 'sparkle', spreadsheets: 'sparkle', 'text-file': 'sparkle', 'pdf-polish': 'sparkle', 'pdf-header-footer': 'layout', 'image-convert': 'swap', 'audio-convert': 'swap', 'audio-cut': 'split' };
// The kind of file a group's tools work on, when a tool has no entry above.
const GROUP_FILE = { organize: 'pdf', edit: 'pdf', protect: 'pdf', compress: 'pdf', 'to-pdf': 'pdf', 'from-pdf': 'pdf', images: 'img', media: 'audio' };
const KIND = { form: 'any', pdf: 'pdf', docx: 'word', odt: 'word', rtf: 'word', tex: 'text', xlsx: 'excel', ods: 'excel', csv: 'excel', tsv: 'excel', pptx: 'slides', epub: 'book', cbz: 'book', md: 'text', txt: 'text', html: 'text', srt: 'text', vtt: 'text', any: 'any', img: 'image', audio: 'audio', mp4: 'video', mov: 'video', mkv: 'video', webm: 'video' };
const BADGE = { form: 'FORM', docx: 'DOC', xlsx: 'XLS', pptx: 'PPT', img: 'IMG', audio: '♪', any: 'FILE', md: 'MD', tgz: 'TGZ', jsonl: 'JSON', tbz2: 'TAR', txz: 'TAR', heic: 'HEIC', weba: 'WEBA' };
const fileKind = (f) => KIND[f] || (IMAGES.includes(f) || ['svg', 'ico', 'tiff'].includes(f) ? 'image' : AUDIO.includes(f) ? 'audio' : ARCHIVES.includes(f) ? 'zip' : 'code');
export function fileBadge(spec) {
  const [format, size] = spec.split('.');
  return { label: BADGE[format] || format.toUpperCase().slice(0, 4), kind: fileKind(format), ...(size ? { small: true } : {}) };
}
// 'pdf+pdf>docx' → { in: [badge, badge], out: [badge] }; 'pdf' → { in: [badge] }.
export function readFlow(spec) {
  const [from, to] = spec.split('>');
  return { in: from.split('+').map(fileBadge), out: to ? to.split('+').map(fileBadge) : [] };
}

// A tool page card.
const T = (id, title) => {
  const tool = toolById(id);
  if (!tool) throw new Error('Unknown tool ' + id);
  return { key: id, href: '#' + id, title: title || tool.title, description: tool.description, icon: CARD_ICON[id] || tool.icon, toolId: id, ...(FLOWS[id] ? { flow: readFlow(FLOWS[id]) } : FLOWS[id] === '' ? { flow: null } : {}), tags: tool.tags || '', accepts: id === 'convert' ? inputFormats() : (ACCEPTS[id] || []) };
};
// A conversion card. Only routes the converter really has are kept.
const R = (from, to, icon = 'swap') => targets(from).includes(to) ? {
  key: from + '>' + to, href: '#convert?from=' + from + '&to=' + to,
  title: arrow(from, to),
  description: routeNote(from, to).rows[0]?.[1] || 'Converted on your device.',
  icon, from, to, flow: readFlow(from + '>' + to), tags: FORMATS[from].label + ' to ' + FORMATS[to].label, accepts: [from],
} : null;

// Each group's icon colour, so the grid isn't one grey wall. Only the little
// drawing is tinted; cards and buttons stay plain.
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
    id: 'writing-tools', title: 'Writing tools', blurb: 'Write a document, cite your sources and check them, or typeset in LaTeX.',
    cards: [T('write'), T('cite'), T('cite-check'), T('latex')],
  },
  {
    id: 'to-pdf', title: 'Convert to PDF', blurb: 'Clean PDFs with real, selectable text.',
    cards: [T('word-to-pdf'), R('pptx', 'pdf'), R('xlsx', 'pdf'), T('images-to-pdf'), T('scan-pages'), T('markdown-to-pdf'), R('html', 'pdf'), R('txt', 'pdf'), R('epub', 'pdf'), R('tex', 'pdf'), R('tiff', 'pdf', 'image'), R('rtf', 'pdf')],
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
    cards: [T('pdf-edit'), T('pdf-sign'), T('pdf-form'), T('pdf-stamp'), T('pdf-watermark'), T('pdf-logo'), T('pdf-numbers'), T('pdf-bookmarks'), T('pdf-labels'), T('pdf-header-footer'), T('pdf-letterhead'), T('pdf-bates'), T('ocr'), T('pdf-flatten'), T('pdf-remove-markup')],
  },
  {
    id: 'protect', title: 'Protect and privacy', blurb: 'Lock files, unlock them, and strip what they say about you.',
    cards: [T('pdf-protect'), T('pdf-permissions'), T('pdf-unlock'), T('pdf-redact'), T('metadata'), T('pdf-sanitize'), T('pdf-details'), T('offline')],
  },
  {
    id: 'compress', title: 'Compress and repair', blurb: 'Shrink a PDF to email size, or rescue one that won’t open.',
    cards: [T('pdf-compress'), T('pdf-web'), T('pdf-repair')],
  },
  {
    id: 'images', title: 'Images', blurb: 'Convert, resize and clean up photos and graphics.',
    cards: [T('image-convert'), T('image-compress'), T('image-resize'), T('image-crop'), T('image-rotate'), T('image-watermark'), T('image-blur'), T('image-adjust'), T('image-frame'), T('image-join'), T('image-split'), T('favicon'), T('images-to-docx'), T('images-to-pptx'), R('webp', 'jpg', 'image'), R('png', 'jpg', 'image'), R('jpg', 'png', 'image'), R('svg', 'png', 'image'), R('png', 'ico', 'image'), R('gif', 'png', 'image')],
  },
  {
    id: 'office', title: 'Documents and data', blurb: 'Word, PowerPoint, Excel, Markdown, e-books and more, into each other.',
    cards: [T('convert', 'Convert any file'), R('docx', 'md'), R('md', 'docx'), R('pptx', 'docx'), R('docx', 'pptx'), R('rtf', 'docx'), R('tex', 'docx'), R('docx', 'tex'), R('md', 'tex'), T('excel-to-csv'), R('csv', 'xlsx'), R('json', 'xlsx'), T('ebook')],
  },
  {
    id: 'invoices', title: 'Invoices and receipts', blurb: 'Make invoices, quotes and receipts, or read a pile of them into Excel.',
    back: { href: '#invoices', label: 'Invoices' },
    cards: [T('invoice'), T('quote'), T('receipt'), T('invoice-to-excel')],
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
].map((c) => ({ ...c, cards: c.cards.filter(Boolean).map((card) => ({ ...card, flow: card.flow !== undefined ? card.flow : GROUP_FILE[c.id] ? readFlow(GROUP_FILE[c.id]) : null })) }));

// The six parts of the site. The top menu, the homepage and the footer all
// use this one list, so a tool sits in the same place everywhere.
export const SECTIONS = [
  { id: 'pdf', title: 'PDF', heading: 'PDF tools', blurb: 'Merge, split, compress, convert, sign and protect PDFs.', groups: ['organize', 'compress', 'to-pdf', 'from-pdf', 'edit', 'protect'] },
  { id: 'files', title: 'Convert', heading: 'Convert files', blurb: 'Word, Excel, PowerPoint, e-books, data and archives, into each other.', groups: ['office', 'invoices', 'archives'] },
  { id: 'images', title: 'Images', heading: 'Image tools', blurb: 'Convert, shrink, crop and clean up photos.', groups: ['images'] },
  { id: 'writing', title: 'Writing and resume', heading: 'Writing and resume', blurb: 'Clean up AI-sounding text and build a resume that gets read.', groups: ['humanize', 'resume', 'writing-tools'] },
  { id: 'audio', title: 'Audio and video', heading: 'Audio and video', blurb: 'Convert, cut and join sound, or pull it out of a video.', groups: ['media'] },
  { id: 'text', title: 'Text and code', heading: 'Text and code helpers', blurb: 'Counters, converters, QR codes and handy checks.', groups: ['developer'] },
].map((s) => ({ ...s, groups: s.groups.map((id) => categories.find((c) => c.id === id)) }));
export const sectionOf = (categoryId) => SECTIONS.find((s) => s.groups.some((g) => g.id === categoryId)) || null;

export const allCards = () => categories.flatMap((c) => c.cards);

// Pages that show part of the grid: the six sections in the top bar (#pdf,
// #images…), plus older addresses that narrow it to one group or file type.
export const FILTERS = {
  ...Object.fromEntries(SECTIONS.map((s) => [s.id, { title: s.title, heading: s.heading, section: s.id }])),
  humanize: { title: 'Humanize', category: 'humanize' },
  resumes: { title: 'Resume', category: 'resume' },
  invoices: { title: 'Invoices', category: 'invoices' },
  word: { title: 'Word', formats: ['docx'] },
  excel: { title: 'Excel', formats: ['xlsx', 'csv'] },
  powerpoint: { title: 'PowerPoint', formats: ['pptx'] },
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

// Routes with a page of their own go there instead of the plain converter.
const ROUTE_TOOL = { 'docx>pdf': 'word-to-pdf', 'pdf>docx': 'pdf-to-word', 'md>pdf': 'markdown-to-pdf', 'jpg>pdf': 'images-to-pdf', 'pdf>jpg': 'pdf-to-images' };
// A hover tip is the first sentence, cut before any ", then …" tail.
const tip = (text) => { const first = String(text || '').split(/(?<=\.)\s/)[0]; return first.length > 100 ? first.replace(/,? then .*$/, '') : first; };

export function routeLink(from, to) {
  const tool = ROUTE_TOOL[from + '>' + to];
  return { href: tool ? '#' + tool : '#convert?from=' + from + '&to=' + to, title: arrow(from, to), short: FORMATS[to].label, back: FORMATS[from].label, tip: tip(routeNote(from, to).rows[0]?.[1] || 'Converted on your device') };
}
