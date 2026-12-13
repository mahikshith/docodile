// Plain descriptions of what each homepage job or conversion gives you, what
// survives and what doesn't. Shown beside the job list and under the converter's
// format chips, so nobody has to guess what they're about to download.
import { FORMATS, FAMILY, detectFormat } from './convert.js';

const DOCS = ['txt', 'md', 'html', 'docx', 'odt', 'epub', 'pptx', 'rtf', 'tex'];
const DATA = ['csv', 'tsv', 'json', 'xlsx', 'ods'];
const IMAGES = ['jpg', 'png', 'webp', 'gif', 'bmp', 'avif', 'heic', 'svg', 'tiff', 'ico'];
const LOSSLESS_AUDIO = ['wav', 'flac'];
const name = (id) => FORMATS[id]?.name || (id || '').toUpperCase();
// "A PDF", "An Excel workbook", "An XML": by how the first word is said.
// A format's name says what it is ("Word document") or is only its name ("Markdown", "Rich text"): those get "file".
const a = (words) => {
  let w = /(document|workbook|spreadsheet|page|deck|book|image|archive|icon|file|audio|video)$/i.test(words) ? words : words + ' file';
  w = w.replace(/\b(Web page|Rich text|Plain text|Slide deck|E-book|Comma-separated|Tab-separated)/, (m) => m[0].toLowerCase() + m.slice(1));
  return (/^(?:[AEIOaeio]|[FHLMNRSX](?![a-z]))/.test(w) ? 'An ' : 'A ') + w;
};
const STRUCT = ['json', 'yaml', 'toml', 'xml', 'jsonl'];
const SHEETS = ['xlsx', 'ods', 'csv', 'tsv'];

// Returns { title, rows: [[label, text]], foot } for a conversion.
export function routeNote(from, to) {
  const title = (FORMATS[from]?.label || 'File') + ' to ' + (FORMATS[to]?.label || to);
  const rows = [];
  const family = FAMILY(from);
  if (family === 'audio') {
    const video = ['mp4', 'mov', 'mkv', 'webm'].includes(from);
    rows.push(['You get', to === 'mp3' ? 'An MP3 at 256 kbps that plays everywhere' : to === 'wav' ? 'Uncompressed 16-bit WAV. Big, but every editor opens it' : to === 'flac' ? 'Lossless FLAC, about half the size of WAV' : to === 'm4a' ? 'AAC in an M4A file at 256 kbps, good for Apple devices' : 'Opus audio at 256 kbps, small and clear']);
    rows.push(['Keeps', video ? 'The sound track, plus title and artist tags' : 'Title, artist, album and cover art']);
    if (video) rows.push(['Drops', 'The picture. Only the sound is saved']);
    else if (!LOSSLESS_AUDIO.includes(from) && LOSSLESS_AUDIO.includes(to)) rows.push(['Note', 'Lossless output won’t bring back quality the ' + FORMATS[from].label + ' already lost']);
    else if (LOSSLESS_AUDIO.includes(from) && !LOSSLESS_AUDIO.includes(to)) rows.push(['Note', 'Lossy, so it’s much smaller but not bit-identical']);
  } else if (family === 'archive') {
    rows.push(['You get', 'The same files inside ' + a(name(to)).replace(/^A/, 'a')]);
    rows.push(['Keeps', 'Every file and folder path']);
    rows.push(['Drops', 'File dates (set to 1980) and permissions']);
  } else if (IMAGES.includes(from)) {
    rows.push(['You get', to === 'pdf' ? (from === 'tiff' ? 'A PDF with one page for each picture in the TIFF' : 'A one-page PDF the size of the image') : to === 'ico' ? 'A Windows icon with six sizes, 16 to 256 px' : a(name(to)) + ' at the same size in pixels']);
    rows.push(['Keeps', 'The picture as you see it']);
    rows.push(['Drops', from === 'heic' ? 'Live Photo video, depth data and camera details like location' : (to === 'jpg' || to === 'bmp') && ['png', 'webp', 'gif', 'svg', 'avif'].includes(from) ? 'Transparency (filled with white), animation and camera details' : 'Animation and camera details like location']);
  } else if (from === 'pdf' && ['jpg', 'png', 'webp'].includes(to)) {
    rows.push(['You get', 'One ' + FORMATS[to].label + ' per page at double resolution, zipped if there’s more than one']);
    rows.push(['Keeps', 'Exactly how each page looks']);
    rows.push(['Drops', 'Selectable text and links']);
  } else if (from === 'pptx' && to === 'pdf') {
    rows.push(['You get', 'One PDF page per slide, at the slide’s size']);
    rows.push(['Keeps', 'Layout, backgrounds, pictures, shapes, tables, colours, text sizes and bullets, with text you can select']);
    rows.push(['Drops', 'Animations, video and notes. Text is drawn in Noto Sans, so line breaks can shift a little from your fonts. Charts and SmartArt show their saved preview picture, or a plain box if the deck has none']);
  } else if (from === 'pdf' && to === 'json') {
    rows.push(['You get', 'Every page’s text, layout and links as JSON. Also details, bookmarks, labels and form fields']);
    rows.push(['Keeps', 'Every word in reading order, with where it sits on the page (points from the top-left)']);
    rows.push(['Drops', 'Pictures and drawings. Scanned pages have no text to read; use Read text from scans first']);
  } else if (from === 'pdf' && to === 'pptx') {
    rows.push(['You get', 'One slide per page, the same size as the page']);
    rows.push(['Keeps', 'How the page looks, as a background picture, with the text on top as real text boxes you can edit']);
    rows.push(['Drops', 'Drawings and tables stay part of the background picture, so only the text can be edited. Fonts fall back to ones on your computer']);
  } else if (to === 'sql') {
    rows.push(['You get', 'INSERT lines, one for each row']);
    rows.push(['Keeps', 'Every row and its columns. Numbers stay numbers']);
  } else if (STRUCT.includes(from) && STRUCT.includes(to)) {
    // Developer data into developer data: the shape is kept, not flattened into a sheet.
    rows.push(['You get', 'The same data as ' + FORMATS[to].label]);
    rows.push(['Keeps', 'Nesting, lists, numbers, true, false and empty values' + (from === 'xml' ? '. Attributes become keys that start with @' : '')]);
    rows.push(['Drops', from === 'yaml' || from === 'toml' ? 'Comments, and the order of keys where ' + FORMATS[to].label + ' has its own' : from === 'xml' ? 'Comments, processing instructions and namespaces' : 'Nothing, when ' + FORMATS[to].label + ' can hold it' + (to === 'toml' ? ' (TOML has no empty value, and its top level must be a table)' : '')]);
  } else if ((from === 'pdf' || from === 'docx') && SHEETS.includes(to)) {
    rows.push(['You get', to === 'xlsx' || to === 'ods' ? 'Every table in the file, each on its own sheet' : 'Every table in the file, each as its own ' + FORMATS[to].label]);
    rows.push(['Keeps', 'What each cell says. Numbers stay numbers']);
    rows.push(['Drops', 'Everything outside the tables, merged cells and formatting' + (from === 'pdf' ? '. A table that is a picture needs Read text from scans first' : '')]);
  } else if (from === 'pdf') {
    rows.push(['You get', a('editable ' + name(to)) + ' rebuilt from the PDF']);
    rows.push(['Keeps', to === 'docx' ? 'Headings, paragraphs, bold and italic, lists, simple tables and pictures. Page size, margins, two columns, margin notes and justified text. Formulas and drawn diagrams, as sharp pictures in their place' : 'Headings, paragraphs, bold and italic, lists, simple tables, pictures, formulas and drawn diagrams (as pictures) and two-column reading order']);
    rows.push(['Drops', 'Formulas can’t be edited: they are pictures. Fonts are swapped for the nearest Word has. Complex tables can come out as plain lines. Scanned pages are read with OCR in the language picked on the Read text page, which is slower and can misread words']);
  } else if (DATA.includes(from) || (['html', 'md'].includes(from) && DATA.includes(to))) {
    rows.push(['You get', to === 'csv' || to === 'tsv' ? 'One ' + FORMATS[to].label + ' per sheet' : to === 'json' ? 'A list of rows keyed by the header row. Numbers stay numbers' : to === 'pdf' || to === 'docx' ? 'Each sheet as a table' : a(name(to)) + ' with every sheet']);
    rows.push(['Keeps', 'Cell values as shown']);
    rows.push(['Drops', 'Formulas (their results stay), formatting, charts and merged cells']);
  } else if (['srt', 'vtt'].includes(from)) {
    rows.push(['You get', to === 'txt' ? 'Just the spoken lines, one per line' : 'The same subtitles in ' + FORMATS[to].label + ' format']);
    rows.push(['Keeps', to === 'txt' ? 'The words' : 'Every line and its timing']);
    if (to !== 'txt') rows.push(['Drops', 'Styling and position tags']);
  } else if (DOCS.includes(from)) {
    const flat = to === 'txt';
    rows.push(['You get', to === 'pdf' ? 'A clean PDF with real, selectable text and working links' : to === 'epub' ? 'An e-book with a chapter for each main heading' : to === 'pptx' ? 'A deck with a slide for each heading' : to === 'md' ? 'Markdown, with any pictures saved beside it in a ZIP' : to === 'tex' ? 'A plain LaTeX article you can compile or keep editing, with any pictures saved beside it in a ZIP' : a(name(to))]);
    rows.push(['Keeps', flat ? 'The words, in order, with list markers' : from === 'pptx' ? 'Slide titles as headings, bullets with their levels, tables, pictures and speaker notes' : (from === 'tex' ? 'Sections, formulas, figures and tables with the numbers LaTeX gives them, references filled in, lists, tables, links, footnotes, code, and the commands the file defines for itself' : 'Headings, real lists with their levels and numbers, tables, links, bold, italic, underline, strikethrough, code blocks, quotes and pictures') + (to === 'docx' ? '. Formulas become real Word equations you can edit' : to === 'md' || to === 'tex' ? '. Formulas are written as LaTeX' : ['pdf', 'html', 'epub'].includes(to) ? '. Formulas are drawn properly' : '')]);
    rows.push(['Drops', flat ? 'All formatting and pictures' : from === 'pptx' ? 'Slide design and positions. For a copy that looks like the slides, pick PDF' : (from === 'docx' ? (to === 'pdf' ? 'Headers, footers, text boxes’ positions and columns. The page size, margins and font are kept (Calibri, Cambria, Times and Arial are set in look-alike free fonts)' : 'Fonts, headers, footers, text boxes’ positions and page margins') : from === 'md' ? 'Pictures that are web links or separate files (their caption stays)' : from === 'tex' ? 'Pictures, bibliography files and other files the document pulls in, TikZ drawings, page layout and fonts. Packages are not run, so their special commands leave only their words' : 'Fonts, colours from style sheets and page layout') + (to === 'pdf' && from !== 'docx' ? '. Text is set in Noto Sans' : '')]);
  }
  return { title, rows, foot: 'Runs on this device. Nothing is uploaded.' };
}

const TOOL = {
  polish: { title: 'Polish', rows: [['You get', 'A tidier draft with filler cut, like “in order to” → “to”'], ['Keeps', 'Your meaning, numbers, quotes, links and code'], ['Note', 'You see every change and can undo any of them']] },
  check: { title: 'Spot AI tells', rows: [['You get', 'A list of stock phrases such as “delve into” and where they are'], ['Note', 'Nothing is changed. It is not an AI detector score']] },
  clean: { title: 'Clean', rows: [['You get', 'The same text without odd spaces, hidden hyphens, citation markers and tracking links'], ['Keeps', 'Emoji, accents and every other script']] },
  'pdf-polish': { title: 'Polish PDF text', rows: [['You get', 'The PDF’s text in the polish tool'], ['Note', 'The PDF itself isn’t changed']] },
  wipe: { title: 'Wipe hidden info', rows: [['Removes', 'Location, camera, author, software, edit history, AI labels, and tags on sound and video'], ['Keeps', 'The content, untouched. Photos, sound and video aren’t re-compressed'], ['Note', 'The copy is opened again and checked before you get it']] },
  merge: { title: 'Merge PDFs', rows: [['You get', 'One PDF, in the order you choose, with a bookmark for each file'], ['Keeps', 'Every page exactly as it was'], ['Drops', 'The files’ own bookmarks and form fields']] },
  organize: { title: 'Pages', rows: [['You get', 'A preview of every page to move, rotate or delete']] },
  resize: { title: 'Resize', rows: [['You get', 'Smaller images, in pixels and in file size'], ['Drops', 'Camera details like location']] },
  open: { title: 'Open archive', rows: [['You get', 'A list of what’s inside, to save one file or all of them']] },
  zip: { title: 'Pack into a ZIP', rows: [['You get', 'One ZIP with every file'], ['Drops', 'File dates (set to 1980)']] },
  more: { title: 'More formats', rows: [['You get', 'Every format this file can become']] },
  compress: { title: 'Shrink PDF', rows: [['You get', 'The same PDF, smaller, with photos re-saved at a lower resolution'], ['Keeps', 'Text, fonts and drawings, sharp and selectable'], ['Note', 'If it can’t get smaller you get the original back']] },
  sign: { title: 'Sign', rows: [['You get', 'Your drawn signature placed on the page you pick'], ['Note', 'A visible signature, not a certificate-based digital signature']] },
  squeeze: { title: 'Shrink images', rows: [['You get', 'Smaller files at up to 2560 px, tuned with MozJPEG and OxiPNG'], ['Drops', 'Camera details like location']] },
  ocr: { title: 'Read the text', rows: [['You get', 'The words in the image, with headings, lists and tables kept, to save as Word, Markdown or text'], ['Also', 'A searchable PDF that looks like the page'], ['Fixed first', 'Shadows, a tilt, a page on its side, a sheet photographed on a desk'], ['Languages', 'English, German, French, Spanish, Italian, Portuguese and Dutch: pick the language of the text first']] },
  edit: { title: 'Edit', rows: [['You get', 'The text in the editor, already humanized, with every change marked'], ['Then', 'Undo any change, edit by hand, copy or download']] },
  protect: { title: 'Lock with a password', rows: [['You get', 'The same PDF, needing a password to open (AES-256)']] },
  unlock: { title: 'Remove the password', rows: [['You get', 'A copy that opens without a password'], ['Needs', 'The password, typed once']] },
  split: { title: 'Split', rows: [['You get', 'The pages you pick, or every page as its own PDF']] },
  'to-images': { title: 'PDF to JPG', rows: [['You get', 'Every page as an image, in a ZIP']] },
  watermark: { title: 'Stamp', rows: [['You get', 'Text like DRAFT across every page']] },
  numbers: { title: 'Page numbers', rows: [['You get', 'A number on every page, where you choose']] },
  repair: { title: 'Repair', rows: [['You get', 'A rebuilt copy of a PDF that won’t open or shows errors']] },
  'more-pdf': { title: 'Every PDF tool', rows: [['You get', 'The PDF page with this file loaded ready for any PDF tool']] },
  cite: { title: 'Citation generator', rows: [['You get', 'Your sources in APA 7, MLA 9, Chicago, Harvard, IEEE, AMA 11, Vancouver or OSCOLA, sorted the way the style sorts, with the in-text citation or footnote for each; books, articles, web pages, podcasts, films, AI chats, court cases, acts and more; an annotated bibliography when you add notes; a DOI, ISBN or title fills the form when you press Look up, and a PDF or saved web page fills it from the file'], ['Keeps', 'Italics and superscripts when copied, and in Word and PDF, with a hanging indent; annotations under their entries; OSCOLA’s tables of cases and legislation; BibTeX, RIS and CSL-JSON come in and go out with every field; EndNote (.enw) and PubMed (.nbib) files come in'], ['Drops', 'Fields read from a PDF’s first page are guesses, marked to check; a scanned PDF gives only its details; a missing year prints as the style says (n.d.); RIS keeps no producers, directors or hosts of a film or show beyond the first role']] },
  'cite-check': { title: 'Citation checker', rows: [['You get', 'Every in-text citation matched to the reference list, each problem with how to fix it, marked in your paper, and a report to copy or save'], ['Keeps', 'Your paper as it is: nothing is changed, and the list can go to the Citation generator to restyle or save'], ['Drops', 'Footnote citations (Chicago notes), and anything that needs a look-up online: a DOI or a source is never checked against a database']] },
  'to-pdf-images': { title: 'Images to PDF', rows: [['You get', 'One PDF, one image per page'], ['Drops', 'Camera details like location']] },
};

// For a homepage job and the files it would run on.
export function actionNote(action, files) {
  const from = files?.[0] ? detectFormat(files[0]) : null;
  if (action.to && from) {
    const note = routeNote(from, action.to);
    if (files.length > 1) note.rows.unshift(['Files', files.length + ' files, saved together in a ZIP']);
    return note;
  }
  if (action.humanize) {
    const inPlace = ['txt', 'md', 'docx', 'pptx', 'xlsx'].includes(from);
    const kind = { docx: 'Word file', pptx: 'slide deck', xlsx: 'spreadsheet', txt: 'text file', md: 'Markdown file' }[from] || 'file';
    const rows = action.humanize === 'clean'
      ? [['Removes', 'Hidden characters, odd spaces, soft hyphens and chatbot citation junk'], ['You get', inPlace ? 'The same ' + kind + ', with nothing else touched' : 'A Word file with the text']]
      : [['Removes', 'Filler (“in order to”), stock AI phrases (“delve into”, “it is important to note”), chatbot sign-offs, hidden characters'], ['You get', inPlace ? 'The same ' + kind + ' back: styles, tables, images and layout untouched' : 'A Word file with the humanized text. A PDF’s layout can’t be edited in place'], ['Keeps', 'Quotes, numbers, names, links and code exactly as they were']];
    return { title: action.humanize === 'clean' ? 'Strip hidden characters' : 'Humanize', rows, foot: 'One click. Runs on this device. Nothing is uploaded.' };
  }
  if (action.convert) return routeNote(from || 'png', Object.keys(FORMATS).find((k) => FORMATS[k].mime === action.convert) || 'png');
  if (action.tool === 'images-to-pdf') return { ...TOOL['to-pdf-images'], foot: 'Runs on this device. Nothing is uploaded.' };
  const key = action.wipe ? 'wipe' : action.zip ? 'zip' : action.id;
  const base = TOOL[key] || { title: action.label, rows: [['You get', action.hint]] };
  return { ...base, foot: 'Runs on this device. Nothing is uploaded.' };
}

// The "What you get" note beside a tool's stage, or null if it has none.
const TOOL_NOTE = { 'pdf-compress': 'compress', 'pdf-sign': 'sign', 'pdf-protect': 'protect', 'pdf-unlock': 'unlock', 'pdf-split': 'split', 'pdf-to-images': 'to-images', 'pdf-watermark': 'watermark', 'pdf-numbers': 'numbers', 'pdf-repair': 'repair', 'images-to-pdf': 'to-pdf-images', 'image-compress': 'squeeze', 'image-resize': 'resize', ocr: 'ocr', metadata: 'wipe', 'pdf-merge': 'merge', 'pdf-organize': 'organize', 'pdf-polish': 'pdf-polish', 'image-convert': 'image-convert' };
TOOL['image-convert'] = { title: 'Convert images', rows: [['You get', 'Each picture in the format you pick, at the same size in pixels'], ['Keeps', 'The picture as you see it'], ['Drops', 'Camera details like location. Transparency turns white in JPG, and GIFs keep their first frame']] };
TOOL.organize = { title: 'Reorder and rotate', rows: [['You get', 'The same PDF with pages moved, turned or removed'], ['Keeps', 'Every page you keep, exactly as it was, with its text and links'], ['Drops', 'Bookmarks to pages you delete']] };
export function toolNote(tool) {
  if (!tool) return null;
  if (tool.mode === 'convert' && tool.from && tool.to) return routeNote([].concat(tool.from)[0], tool.to);
  const key = TOOL_NOTE[tool.id];
  return key && TOOL[key] ? { ...TOOL[key], foot: 'Runs on this device. Nothing is uploaded.' } : null;
}

// Renders a note into an element as a small definition list.
export function renderNote(element, note) {
  element.replaceChildren();
  if (!note) { element.hidden = true; return; }
  const title = document.createElement('strong'); title.textContent = note.title;
  const list = document.createElement('dl');
  for (const [label, text] of note.rows) {
    const dt = document.createElement('dt'); dt.textContent = label;
    const dd = document.createElement('dd'); dd.textContent = text;
    list.append(dt, dd);
  }
  const foot = document.createElement('small'); foot.textContent = note.foot;
  element.append(title, list, foot);
  element.classList.toggle('proof', !!note.proof);
  element.hidden = false;
}
