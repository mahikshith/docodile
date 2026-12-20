// Which one-click jobs make sense for a set of files. Works with or without file
// names, because a browser only reveals MIME types while a drag is in progress.
import { detectFormat, targets, FORMATS } from './convert.js';
import { benefit } from './convert-pick.js';

export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/bmp', 'image/avif'];
export const PICKER_ACCEPT = '.txt,.md,.markdown,.tex,.html,.htm,.docx,.pptx,.xlsx,.odt,.ods,.epub,.pdf,.csv,.tsv,.json,.srt,.vtt,.jpg,.jpeg,.png,.webp,.gif,.bmp,.avif,.svg,.mp3,.wav,.flac,.ogg,.opus,.m4a,.aac,.weba,.mp4,.m4v,.mov,.mkv,.webm,.zip,.7z,.rar,.tar,.tgz,.gz,.bz2,.xz,.bib,.ris';
const IMAGES = ['jpg', 'png', 'webp', 'gif', 'bmp', 'avif', 'heic'];
const WIPEABLE = ['jpg', 'png', 'webp', 'gif', 'pdf', 'docx', 'pptx', 'xlsx', 'mp3', 'm4a', 'flac', 'wav', 'mp4', 'mov'];
const AUDIO = ['mp3', 'wav', 'flac', 'ogg', 'opus', 'm4a', 'aac', 'weba'];
const VIDEO = ['mp4', 'mov', 'mkv', 'webm'];
const ARCHIVES = ['zip', '7z', 'rar', 'tar', 'tgz', 'tbz2', 'txz', 'gz', 'bz2', 'xz'];
// Humanize edits these in place and hands back the same format.
export const IN_PLACE = ['txt', 'md', 'docx', 'pptx', 'xlsx'];
// These have no editable text layer, so Humanize gives back a Word file.
export const VIA_WORD = ['pdf', 'html', 'odt', 'epub'];
// Text can be pulled out of these for AI tells, hidden characters and Edit.
const READABLE = ['txt', 'md', 'docx', 'pptx', 'pdf', 'html', 'odt', 'epub'];

const REFERENCES = /\.(bib|bibtex|biblatex|ris)$/i;
export function fileKind(file) {
  const format = detectFormat(file);
  if (IMAGES.includes(format)) return 'image';
  if (format === 'txt' || format === 'md') return 'text';
  if (format === 'docx') return 'word';
  if (format === 'pptx') return 'slides';
  if (format === 'xlsx') return 'sheet';
  if (format === 'pdf') return 'pdf';
  if (AUDIO.includes(format)) return 'audio';
  if (VIDEO.includes(format)) return 'video';
  if (ARCHIVES.includes(format)) return 'archive';
  return format ? 'other' : 'unknown';
}

const to = (format, hint) => ({ id: 'to-' + format, label: FORMATS[format].label, hint: hint || 'Convert to ' + FORMATS[format].name, to: format });
const more = { id: 'more', label: 'More', hint: 'See every format', tool: 'convert' };
const wipe = { id: 'wipe', label: 'Wipe info', hint: 'Remove hidden metadata', wipe: true };
const zip = (n) => ({ id: 'zip', label: 'ZIP', hint: n > 1 ? 'Pack them into one ZIP' : 'Pack it into a ZIP', zip: true });
const tool = (id, label, hint, toolId) => ({ id, label, hint, tool: toolId });

// The writing jobs, for any document: one click to humanize, one to edit by hand.
export function writingActions(format) {
  const list = [];
  if (IN_PLACE.includes(format) || VIA_WORD.includes(format)) list.push({ id: 'humanize', label: 'Humanize', hint: 'Wipe the AI slop, ' + (IN_PLACE.includes(format) ? 'same file back' : 'as a Word file'), humanize: 'polish' });
  if (READABLE.includes(format)) list.push({ id: 'edit', label: 'Edit', hint: 'Open the text and edit it yourself', text: 'light-edit' });
  return list;
}

const edit = { id: 'edit', label: 'Edit', hint: 'Open the text and edit it yourself', text: 'light-edit' };
const group = (id, label, hint, icon, children) => ({ id, label, hint, icon, children });

// A PDF has many jobs, so they come in labelled groups: the main jobs first,
// then Convert, Pages, Secure and Fix.
const PDF_LAYERED = () => [
  { ...writingActions('pdf')[0] }, to('docx', 'Turn it into an editable Word file'),
  tool('edit-pdf', 'Edit PDF', 'Change text, add words, pictures or a signature', 'pdf-edit'),
  tool('compress', 'Compress', 'Make the file smaller for email', 'pdf-compress'),
  edit,
  group('convert', 'Convert', 'Turn it into another format', 'swap', [to('pptx', 'Each page as a slide you can edit'), tool('to-images', 'JPG', 'Save each page as an image', 'pdf-to-images'), tool('invoice-excel', 'Invoice to Excel', 'Pull the numbers and lines out of an invoice', 'invoice-to-excel'), to('png', 'Each page as a PNG'), to('md'), to('txt'), to('html'), to('epub')]),
  group('pages', 'Pages', 'Reorder, split, number or stamp', 'grid', [tool('organize', 'Reorder', 'Move, turn or delete pages', 'pdf-organize'), tool('split', 'Split', 'Pull out pages or save each one', 'pdf-split'), tool('numbers', 'Numbers', 'Add page numbers', 'pdf-numbers'), tool('watermark', 'Stamp', 'Add a watermark', 'pdf-watermark')]),
  group('secure', 'Secure', 'Sign it, lock it or unlock it', 'lock', [tool('sign', 'Sign', 'Draw your signature on it', 'pdf-sign'), tool('protect', 'Lock', 'Add a password', 'pdf-protect'), tool('unlock', 'Unlock', 'Remove a password', 'pdf-unlock')]),
  group('fix', 'Fix', 'Read a scan or repair a broken file', 'wrench', [tool('ocr', 'OCR', 'Read text from a scanned PDF', 'ocr'), tool('repair', 'Repair', 'Fix a PDF that won’t open', 'pdf-repair')]),
  wipe,
];

// Icons for the job buttons.
const ICONS = { humanize: 'sparkle', edit: 'edit', 'invoice-excel': 'table', 'edit-pdf': 'edit', wipe: 'shield', compress: 'compress', squeeze: 'compress', resize: 'resize', zip: 'archive', open: 'archive', merge: 'merge', 'to-pdf': 'file', 'to-docx': 'file', ocr: 'eye', more: 'plus', convert: 'swap', organize: 'grid', split: 'split', numbers: 'hash', watermark: 'stamp', sign: 'pen', protect: 'lock', unlock: 'unlock', repair: 'wrench', 'to-images': 'image', 'to-jpg': 'image', 'to-png': 'image', 'to-webp': 'image', 'write-doc': 'edit', cut: 'split', volume: 'audio', 'to-mp3': 'audio', 'to-m4a': 'audio', 'to-wav': 'audio' };
const withIcons = (list) => list.map((a) => ({ ...a, icon: a.icon || ICONS[a.id] || (a.to || a.convert ? 'swap' : undefined), ...(a.children ? { children: withIcons(a.children) } : {}) }));

// More than eight options: put the conversions in their own "Convert" row.
function layer(list) {
  if (list.length <= 8) return list;
  const conversions = list.filter((a) => a.to && a.id !== 'to-docx');
  if (conversions.length < 2) return list;
  const rest = list.filter((a) => !conversions.includes(a));
  const at = list.indexOf(conversions[0]);
  rest.splice(Math.min(at, rest.length), 0, group('convert', 'Convert', 'Turn it into another format', 'swap', conversions));
  return rest;
}

function single(format) {
  if (format === 'txt' || format === 'md') return [...writingActions(format), to('pdf'), to('docx'), to('pptx', 'A slide for each heading'), to('html'), more];
  if (format === 'docx') return [...writingActions(format), wipe, to('pdf'), to('md'), to('pptx', 'A slide for each heading'), to('epub'), more];
  if (format === 'pptx') return [...writingActions(format), wipe, to('pdf', 'Every slide as a PDF page, looking the same'), to('docx', 'Slide text and pictures as a Word file'), to('md', 'Slide text as Markdown'), more];
  if (format === 'xlsx') return [...writingActions(format), wipe, to('csv'), to('json'), to('pdf', 'Table as a PDF'), more];
  if (format === 'pdf') return PDF_LAYERED();
  if (AUDIO.includes(format)) return [...['mp3', 'wav', 'flac', 'm4a', 'ogg', 'opus'].filter((f) => f !== format).map((f) => to(f)), ...(WIPEABLE.includes(format) ? [wipe] : []), more];
  if (VIDEO.includes(format)) return [to('mp3', 'Save the sound as MP3'), to('m4a', 'Save the sound as M4A'), to('wav', 'Save the sound as WAV'), to('flac', 'Save the sound as FLAC'), ...(WIPEABLE.includes(format) ? [wipe] : []), more];
  if (ARCHIVES.includes(format)) return [tool('open', 'Open', 'See and save what’s inside', 'archives'), ...['zip', 'tgz', 'tar'].filter((f) => f !== format).map((f) => to(f)), more];
  if (format === 'tex') return [to('pdf'), to('docx', 'Formulas become Word equations you can edit'), to('html'), to('md'), more];
  if (['html', 'odt', 'epub'].includes(format)) return [...writingActions(format), ...targets(format).filter((f) => ['pdf', 'docx', 'md', 'txt'].includes(f)).map((f) => to(f)), more];
  return null;
}

// Returns the options for these files, or an empty list with a reason.
export function fileActions(files) {
  const result = rawActions(files);
  return result.actions.length ? { ...result, actions: withIcons(layer(result.actions)) } : result;
}

function rawActions(files) {
  if (!files.length) return { actions: [], reason: 'No file found.' };
  // A reference file from Zotero, Mendeley, EndNote or a journal's "Export citation" button has one job.
  if (files.length === 1 && REFERENCES.test(files[0].name || '')) return { actions: [tool('cite', 'Reference list', 'APA, MLA, Chicago, Harvard, IEEE, AMA, OSCOLA', 'cite')], kind: 'references' };
  const formats = files.map(detectFormat);
  if (formats.includes(null)) return { actions: [], reason: files.length > 1 ? 'Some of these files aren’t supported.' : 'This site can’t open this file type yet.' };
  const same = new Set(formats).size === 1 ? formats[0] : null;
  if (files.length > 50) return { actions: [], reason: 'Drop up to 50 files at a time.' };
  if (formats.every((f) => IMAGES.includes(f))) {
    const actions = ['jpg', 'png', 'webp'].filter((f) => f !== same).map((f) => ({ ...to(f), convert: FORMATS[f].mime }));
    actions.push(tool('squeeze', 'Compress', 'Much smaller files, same look', 'image-compress'), { id: 'to-pdf', label: 'PDF', hint: files.length > 1 ? 'Put them all in one PDF' : 'Make a PDF', tool: 'images-to-pdf' }, wipe, tool('resize', 'Resize', 'Pick a new size', 'image-resize'));
    if (files.length > 1) actions.push(zip(files.length));
    else actions.push({ id: 'ocr', label: 'Text', hint: 'Read the words in this image', tool: 'ocr' });
    actions.push(more);
    return { actions, kind: 'image' };
  }
  if (files.length > 1) {
    if (same === 'pdf') return { actions: [tool('merge', 'Merge', 'Join them into one PDF', 'pdf-merge'), wipe, to('docx'), zip(files.length), more], kind: 'pdf' };
    if (same) return { actions: [...targets(same).slice(0, 5).map((f) => to(f)), ...(WIPEABLE.includes(same) ? [wipe] : []), zip(files.length), more], kind: 'batch' };
    if (formats.every((f) => WIPEABLE.includes(f))) return { actions: [wipe, zip(files.length), to('tgz', 'Pack them into a TAR.GZ')], kind: 'mixed' };
    return { actions: [zip(files.length), to('tgz', 'Pack them into a TAR.GZ')], kind: 'mixed' };
  }
  const known = single(formats[0]);
  if (known) return { actions: known, kind: formats[0] };
  const options = targets(formats[0]);
  if (!options.length) return { actions: [], reason: 'There’s no tool for this file type yet.' };
  return { actions: [...options.slice(0, 8).map((f) => to(f)), ...(WIPEABLE.includes(formats[0]) ? [wipe] : []), more], kind: formats[0] };
}

// ---------- Drop routing: the four likeliest jobs, then the rest by kind ----------
// After a drop the homepage shows four big jobs picked for the kind of file
// (a PDF: Compress, Convert to Word, Edit, Sign) and lists everything else in
// small groups. Humanize leads only for text-heavy files (plain text,
// Markdown); for a Word file it is third, for a PDF it sits under Edit.
const EXTRA = {
  'write-doc': tool('write-doc', 'Edit as a document', 'Open it in the document editor', 'write'),
  sign: tool('sign', 'Sign', 'Draw your signature on it', 'pdf-sign'),
  cut: tool('cut', 'Cut', 'Keep just the part you want', 'audio-cut'),
  volume: tool('volume', 'Louder or quieter', 'Fix a recording that’s too quiet', 'audio-volume'),
};
const TOP = {
  pdf: ['compress', 'to-docx', 'edit-pdf', 'sign'],
  pdfs: ['merge', 'to-docx', 'wipe', 'zip'],
  docx: ['to-pdf', 'write-doc', 'humanize', 'to-md'],
  pptx: ['to-pdf', 'to-docx', 'humanize', 'to-md'],
  xlsx: ['to-pdf', 'to-csv', 'to-json', 'wipe'],
  txt: ['humanize', 'edit', 'to-pdf', 'to-docx'],
  md: ['humanize', 'edit', 'to-pdf', 'to-docx'],
  html: ['to-pdf', 'to-docx', 'humanize', 'edit'], odt: ['to-pdf', 'to-docx', 'humanize', 'edit'], epub: ['to-pdf', 'to-docx', 'humanize', 'edit'],
  image: ['more', 'squeeze', 'resize', 'ocr'],
  heic: ['to-jpg', 'more', 'squeeze', 'ocr'],
  images: ['to-pdf', 'squeeze', 'more', 'resize'],
  audio: ['to-mp3', 'cut', 'volume', 'more'],
  mp3: ['to-wav', 'cut', 'volume', 'more'],
  video: ['to-mp3', 'to-m4a', 'wipe', 'more'],
};
const GROUPS = [['convert', 'Convert'], ['pages', 'Pages'], ['edit', 'Edit and write'], ['shrink', 'Shrink and resize'], ['protect', 'Protect'], ['fix', 'Fix'], ['other', 'Other']];
const GROUP_OF = { more: 'convert', 'to-pdf': 'convert', 'to-images': 'convert', 'invoice-excel': 'convert', zip: 'convert', open: 'convert', organize: 'pages', split: 'pages', numbers: 'pages', watermark: 'pages', merge: 'pages', humanize: 'edit', edit: 'edit', 'edit-pdf': 'edit', 'write-doc': 'edit', cut: 'edit', volume: 'edit', compress: 'shrink', squeeze: 'shrink', resize: 'shrink', sign: 'protect', protect: 'protect', unlock: 'protect', wipe: 'protect', ocr: 'fix', repair: 'fix', cite: 'other' };
// Short labels read badly on their own, so these say what the job does.
const LABEL = { edit: 'Edit the text', ocr: 'Read the text', 'images-to-pdf': 'Make a PDF', 'to-images': 'Pages as JPG', zip: 'Pack into a ZIP', wipe: 'Wipe hidden info' };
const TOP_LABEL = { ...LABEL, 'edit-pdf': 'Edit', 'to-images': 'Convert to JPG' };
const labelKey = (job) => job.tool === 'images-to-pdf' ? 'images-to-pdf' : job.id;
export const jobGroup = (job) => GROUP_OF[job.id] || (job.to || job.convert ? 'convert' : 'other');

// Which list of top jobs fits these files.
export function topKey(files) {
  const formats = files.map(detectFormat);
  if (!formats.length || formats.includes(null)) return null;
  const same = new Set(formats).size === 1 ? formats[0] : null;
  if (formats.every((f) => IMAGES.includes(f))) return files.length > 1 ? 'images' : same === 'heic' ? 'heic' : 'image';
  if (files.length > 1) return same === 'pdf' ? 'pdfs' : null;
  if (same === 'mp3') return 'mp3';
  if (AUDIO.includes(same)) return 'audio';
  if (VIDEO.includes(same)) return 'video';
  return Object.hasOwn(TOP, same) ? same : null;
}

// The Android app offers fewer tools, so it passes a test for the jobs it
// keeps. The website never calls this and keeps every job.
let keepJob = () => true;
export const limitJobs = (keep) => { keepJob = keep || (() => true); };

// { top: [job × up to 4], groups: [{ id, label, jobs }], total, reason }.
export function rankJobs(files) {
  const result = fileActions(files);
  if (!result.actions.length) return { top: [], groups: [], total: 0, reason: result.reason };
  const flat = result.actions.flatMap((a) => a.children || [a]).filter((job) => keepJob(job));
  if (!flat.length) return { top: [], groups: [], total: 0, reason: 'None of the tools here take this file.' };
  const key = topKey(files);
  const find = (id) => flat.find((a) => a.id === id) || (EXTRA[id] && keepJob(EXTRA[id]) && { ...EXTRA[id], icon: ICONS[id] || 'file' });
  let top = (key ? TOP[key] : []).map(find).filter(Boolean);
  for (const job of flat) if (top.length < 4 && job.id !== 'more' && !top.some((t) => t.id === job.id)) top.push(job);
  // Big cards say the whole job ("Convert to Word"); "More" means the converter.
  // "Convert to Markdown / Convert to Markdown" says nothing: say why instead.
  const from = files.length === 1 ? detectFormat(files[0]) : null;
  const why = (job) => job.to && from && /^Convert to /.test(job.hint || '') ? { ...job, hint: benefit(from, job.to) } : job;
  top = top.map(why);
  top = top.slice(0, 4).map((job) => job.id === 'more' ? { ...job, icon: 'swap', label: 'Convert', hint: key === 'video' ? 'Save the sound in another format' : 'Every format it can become' }
    : { ...job, label: TOP_LABEL[labelKey(job)] || (job.to || job.convert ? 'Convert to ' + job.label : job.label) });
  const extras = Object.keys(EXTRA).filter((id) => key && TOP[key].includes(id)).map(find);
  const rest = [...flat, ...extras].filter((job, i, all) => !top.some((t) => t.id === job.id) && all.findIndex((j) => j.id === job.id) === i);
  const named = (j) => { const job = why(j); return  job.id === 'more' ? { ...job, icon: 'swap', label: 'Every format', hint: 'Open the converter' } : LABEL[labelKey(job)] ? { ...job, label: LABEL[labelKey(job)] } : job; };
  const groups = GROUPS.map(([id, label]) => ({ id, label, jobs: rest.filter((job) => jobGroup(job) === id).map(named) })).filter((g) => g.jobs.length);
  return { top, groups, total: rest.length, kind: result.kind };
}
