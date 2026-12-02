// Every tool on the site, sorted into the groups shown on the homepage grid.
// A card is either a tool page (toolId) or one conversion route (from → to).
// `accepts` lists the file formats a card can take, so dropping a file on the
// homepage can narrow the grid to the cards that fit it.
import { tools } from './tools.js';
import { FORMATS, targets, inputFormats } from './convert.js';
import { routeNote } from './notes.js';

const IMAGES = ['jpg', 'png', 'webp', 'gif', 'bmp', 'avif'];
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
  ebook: ['docx', 'md', 'html', 'txt', 'odt', 'srt', 'vtt', 'epub'],
  'pdf-merge': ['pdf'], 'pdf-split': ['pdf'], 'pdf-organize': ['pdf'], 'images-to-pdf': IMAGES, 'pdf-to-images': ['pdf'],
  'pdf-compress': ['pdf'], 'pdf-sign': ['pdf'], 'pdf-protect': ['pdf'], 'pdf-unlock': ['pdf'], 'pdf-repair': ['pdf'],
  ocr: ['pdf', ...IMAGES], 'pdf-watermark': ['pdf'], 'pdf-numbers': ['pdf'],
  metadata: ['jpg', 'png', 'webp', 'gif', 'pdf', 'docx', 'pptx', 'xlsx'],
  'image-convert': IMAGES, 'image-compress': ['jpg', 'png', 'webp'], 'image-resize': IMAGES,
  'audio-convert': AUDIO, 'video-to-audio': VIDEO, archives: ARCHIVES,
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
  title: FORMATS[from].label + ' to ' + FORMATS[to].label,
  description: routeNote(from, to).rows[0]?.[1] || 'Converted on your device.',
  icon, from, to, tags: '', accepts: [from],
} : null;

export const categories = [
  {
    id: 'humanize', title: 'Humanize and write', blurb: 'Take the AI out of a draft or a whole document, and get the same kind of file back.',
    cards: [T('light-edit', 'Humanize text'), T('word-humanize'), T('presentations'), T('spreadsheets'), T('pdf-polish'), T('text-file'), T('writing-check'), T('clean-text'), T('characters')],
  },
  {
    id: 'to-pdf', title: 'Convert to PDF', blurb: 'Make a PDF with real, selectable text.',
    cards: [T('word-to-pdf'), R('pptx', 'pdf'), R('xlsx', 'pdf'), T('images-to-pdf'), T('markdown-to-pdf'), R('html', 'pdf'), R('txt', 'pdf'), R('epub', 'pdf')],
  },
  {
    id: 'from-pdf', title: 'Convert from PDF', blurb: 'Get the text, pages or pictures back out of a PDF.',
    cards: [T('pdf-to-word'), R('pdf', 'pptx'), T('pdf-to-images'), R('pdf', 'md'), R('pdf', 'txt'), R('pdf', 'html'), R('pdf', 'epub')],
  },
  {
    id: 'organize', title: 'Organize PDF', blurb: 'Join, split and rearrange pages.',
    cards: [T('pdf-merge'), T('pdf-split'), T('pdf-organize')],
  },
  {
    id: 'edit', title: 'Edit and sign PDF', blurb: 'Sign, stamp, number pages and read scans.',
    cards: [T('pdf-sign'), T('pdf-watermark'), T('pdf-numbers'), T('ocr')],
  },
  {
    id: 'protect', title: 'Protect and privacy', blurb: 'Lock files, unlock them, and strip what they say about you.',
    cards: [T('pdf-protect'), T('pdf-unlock'), T('metadata')],
  },
  {
    id: 'compress', title: 'Compress and repair', blurb: 'Make files small enough to send, or fix ones that won’t open.',
    cards: [T('pdf-compress'), T('image-compress'), T('pdf-repair')],
  },
  {
    id: 'images', title: 'Images', blurb: 'Convert, resize and clean up photos and graphics.',
    cards: [T('image-convert'), T('image-resize'), R('webp', 'jpg', 'image'), R('png', 'jpg', 'image'), R('jpg', 'png', 'image'), R('svg', 'png', 'image'), R('png', 'ico', 'image'), R('gif', 'png', 'image')],
  },
  {
    id: 'office', title: 'Documents and data', blurb: 'Word, PowerPoint, Excel, Markdown, e-books and more, into each other.',
    cards: [T('convert', 'Convert any file'), R('docx', 'md'), R('md', 'docx'), R('pptx', 'docx'), R('docx', 'pptx'), T('excel-to-csv'), R('csv', 'xlsx'), R('json', 'xlsx'), T('ebook')],
  },
  {
    id: 'media', title: 'Audio and video', blurb: 'Convert sound files, or pull the sound out of a video.',
    cards: [T('audio-convert'), T('video-to-audio'), R('wav', 'mp3', 'audio'), R('flac', 'mp3', 'audio'), R('m4a', 'mp3', 'audio'), R('mp4', 'mp3', 'audio')],
  },
  {
    id: 'archives', title: 'Archives', blurb: 'Open ZIP, 7Z, RAR and TAR files, or pack files into one.',
    cards: [T('archives'), R('rar', 'zip', 'archive'), R('7z', 'zip', 'archive'), R('tgz', 'zip', 'archive')],
  },
].map((c) => ({ ...c, cards: c.cards.filter(Boolean) }));

// The row of shortcuts above the grid.
export const popular = ['pdf-compress', 'pdf-merge', 'pdf-to-word', 'word-to-pdf', 'light-edit', 'image-compress', 'pdf>pptx', 'pdf-sign']
  .map((key) => categories.flatMap((c) => c.cards).find((card) => card.key === key)).filter(Boolean);

export const allCards = () => categories.flatMap((c) => c.cards);

// Old addresses: the format tabs (#pdf, #word…) now open the homepage with
// the grid narrowed to tools for that kind of file.
export const FILTERS = {
  humanize: { title: 'Humanize', category: 'humanize' },
  pdf: { title: 'PDF', formats: ['pdf'] },
  word: { title: 'Word', formats: ['docx'] },
  excel: { title: 'Excel', formats: ['xlsx', 'csv'] },
  powerpoint: { title: 'PowerPoint', formats: ['pptx'] },
  images: { title: 'Images', formats: IMAGES },
  audio: { title: 'Audio and video', formats: [...AUDIO, ...VIDEO] },
  archive: { title: 'Archives', formats: ARCHIVES },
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
  const terms = normal(query).split(/\s+/).filter(Boolean);
  if (!terms.length) return allCards();
  return allCards().filter((card) => {
    const text = normal(card.title + ' ' + card.description + ' ' + card.tags);
    return terms.every((t) => text.includes(t));
  });
}
