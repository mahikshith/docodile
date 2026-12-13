// What the converter shows before and after a file arrives: the eight formats
// people have most often, the targets to put first for each kind of file, and
// a one-line reason to pick each target. Plain data, so it can be tested.
import { FORMATS, FAMILY, targets } from './convert.js';

// "No file yet? Pick a format": the eight commonest, in this order.
export const COMMON_FORMATS = ['pdf', 'docx', 'xlsx', 'pptx', 'jpg', 'png', 'heic', 'mp3'];

// Targets people want most, best first. The first four a file can become
// are shown larger as "Most used".
const RANK = {
  doc: ['pdf', 'docx', 'md', 'txt', 'epub', 'html', 'pptx', 'odt'],
  pdf: ['docx', 'jpg', 'pptx', 'xlsx', 'png', 'md', 'txt'],
  image: ['jpg', 'png', 'pdf', 'webp', 'avif', 'ico'],
  data: ['xlsx', 'csv', 'json', 'pdf', 'docx', 'yaml'],
  audio: ['mp3', 'm4a', 'wav', 'flac', 'opus'],
  other: ['pdf', 'docx', 'jpg', 'png', 'xlsx', 'mp3', 'zip'],
};
const KIND_OF = { docx: 'doc', md: 'doc', txt: 'doc', html: 'doc', odt: 'doc', rtf: 'doc', epub: 'doc', tex: 'doc', pptx: 'doc', cbz: 'doc', pdf: 'pdf', xlsx: 'data', csv: 'data', tsv: 'data', ods: 'data', json: 'data', yaml: 'data', toml: 'data', xml: 'data', jsonl: 'data', jpg: 'image', png: 'image', webp: 'image', gif: 'image', bmp: 'image', avif: 'image', heic: 'image', svg: 'image', tiff: 'image', ico: 'image' };
export function mostUsed(from, limit = 4) {
  const list = targets(from);
  const order = RANK[KIND_OF[from] || (FAMILY(from) === 'audio' ? 'audio' : 'other')];
  const rank = (f) => { const i = order.indexOf(f); return i < 0 ? order.length + list.indexOf(f) : i; };
  // Five or fewer: show them all as the main choices, rather than one left over.
  return [...list].sort((a, b) => rank(a) - rank(b)).slice(0, list.length <= limit + 1 ? list.length : limit);
}

const WHY = {
  pdf: 'Opens anywhere, text stays selectable', docx: 'Edit it in Word or Google Docs', odt: 'Edit it in LibreOffice', rtf: 'Opens in almost any word processor',
  md: 'Plain text with headings and lists', txt: 'Just the words, nothing else', html: 'A web page for any browser', epub: 'Reads well on e-readers and phones',
  pptx: 'Slides you can edit', tex: 'LaTeX source for papers', cbz: 'A comic book for comic readers',
  xlsx: 'A workbook you can sort and sum', ods: 'A spreadsheet for LibreOffice', csv: 'Opens in any spreadsheet or database', tsv: 'Pastes cleanly into a spreadsheet',
  json: 'Data for code and apps', yaml: 'Readable config files', toml: 'Config files, as many tools use', xml: 'Structured data for older systems', jsonl: 'One record per line, for logs and imports', sql: 'INSERT lines for a database',
  jpg: 'Small, opens everywhere', png: 'Sharp, keeps see-through parts', webp: 'Small, made for websites', gif: 'Works in old apps and email', bmp: 'Plain pixels for old software',
  avif: 'Smallest, for modern browsers', tiff: 'For printing and archives', ico: 'An icon for a website or Windows', svg: 'Drawn shapes that scale',
  mp3: 'Plays on everything', wav: 'Uncompressed, for editing', flac: 'Lossless, half the size of WAV', m4a: 'Good for iPhone and Mac', ogg: 'Small and clear, open format',
  opus: 'Smallest for speech and music', aac: 'Good for Apple devices', weba: 'For web pages',
  zip: 'Opens on any computer', '7z': 'Packs smaller than ZIP', tar: 'For Linux and Mac', tgz: 'Packed and squeezed, for Linux and Mac', tbz2: 'Squeezed tighter than TAR.GZ', txz: 'Squeezed tightest',
  srt: 'Works in most video players', vtt: 'Subtitles for web video',
};

// One line on why you'd pick this target for this file.
export function benefit(from, to) {
  if (from === 'pdf' && ['jpg', 'png', 'webp'].includes(to)) return 'Each page as a picture';
  if (from === 'pdf' && to === 'docx') return 'Edit the text in Word';
  if (from === 'pdf' && to === 'pptx') return 'Each page as an editable slide';
  if (from === 'pdf' && ['xlsx', 'csv', 'ods', 'tsv'].includes(to)) return 'The tables, ready to sort';
  if (FAMILY(from) === 'audio' && ['mp4', 'mov', 'mkv', 'webm'].includes(from)) return 'Just the sound, ' + (WHY[to] || '').toLowerCase();
  if (['srt', 'vtt'].includes(from) && to === 'txt') return 'Just the spoken lines';
  return WHY[to] || FORMATS[to]?.name || '';
}

// Formats whose label or name contains every word typed in the filter.
export function filterFormats(ids, query) {
  const words = String(query || '').toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return ids;
  return ids.filter((id) => { const text = (id + ' ' + FORMATS[id].label + ' ' + FORMATS[id].name).toLowerCase(); return words.every((w) => text.includes(w)); });
}
