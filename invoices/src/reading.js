// From a file to invoices: PDFs with text, scans, photos, e-invoices and plain
// text. Reading is in invoice-read.js; this opens the files and keeps, for each
// invoice found, its pages, their pictures and the original file.
import { readInvoice, rowsFromItems, rowsFromOcr, rowsFromText, splitBundle } from './invoice-read.js';
import { applyMemory, applySpots } from './invoice-learn.js';
import { findOwn, findOthers } from './own-fields.js';
import { lookAt } from './bill-check.js';
import { readEinvoice } from './einvoice.js';
import { ocrLanguage } from './ocr-note.js';

export const MAX_FILES = 100, MAX_BYTES = 30_000_000, MAX_PICTURES = 12;
export const ACCEPT = '.pdf,image/*,.heic,.txt,.xml';
export const readable = (f) => /\.(pdf|png|jpe?g|webp|heic|heif|bmp|gif|tiff?|txt|xml)$/i.test(f.name) || /^image\/|pdf/.test(f.type);
// The names a ZUGFeRD, Factur-X or XRechnung PDF gives its attached XML.
const EINVOICE_NAMES = ['factur-x.xml', 'zugferd-invoice.xml', 'xrechnung.xml'];

// A reading with what was taught put in. `read` keeps the fields as they came off the paper, to learn from.
// `own` lists the person's own fields; what was found for them is in `extra`.
export function readPages(pages, memory, order = 'auto', own = []) {
  const got = readInvoice(pages, { dates: order }), mine = findOwn(pages, own), r = { ...got, extra: mine.extra, others: findOthers(pages, got, own), where: { ...got.where, ...mine.where }, look: lookAt(pages, got) };
  return applySpots(memory, applyMemory(memory, { ...r, read: { fields: { ...r.fields } } }, order === 'auto' ? (dates) => readInvoice(pages, { dates }) : null), pages);
}
async function einvoiceInPdf(bytes) {
  const { pdfAttachments } = await import('./conv-pdf.js');
  let files = [];
  try { files = await pdfAttachments(bytes.slice()); } catch { return null; }
  const known = (f) => EINVOICE_NAMES.includes(f.name.toLowerCase());
  for (const f of [...files.filter(known), ...files.filter((f) => !known(f) && /\.xml$/i.test(f.name))]) { const got = f.bytes.length <= MAX_BYTES ? readEinvoice(f.bytes) : null; if (got) return got; }
  return null;
}

// One file in, one invoice out for each invoice found in it. tell(words, fraction) says how far it is.
export async function readFile(file, { memory, order = 'auto', split = 'auto', own = [], tell = () => {} } = {}) {
  const name = file.name || 'invoice', ext = (name.split('.').pop() || '').toLowerCase();
  if (!file.size) throw new Error('is empty');
  if (file.size > MAX_BYTES) throw new Error('is over 30 MB');
  // A file is what it holds, not what it is called: a PDF saved as .jpg is still a PDF.
  const head = new Uint8Array(await file.slice(0, 1024).arrayBuffer()), start = new TextDecoder('latin1').decode(head), isPdf = start.includes('%PDF-'), isPicture = /^(\xff\xd8\xff|\x89PNG|GIF8|BM|II\*\0|MM\0\*|RIFF.{4}WEBP|.{4}ftyp)/s.test(start);
  let pages = [], via = 'text', pictures = [];
  if (!isPdf && !isPicture && (ext === 'xml' || /xml/.test(file.type))) {
    const got = readEinvoice(new Uint8Array(await file.arrayBuffer()));
    if (!got) throw new Error('isn’t an e-invoice (UBL or CII)');
    return [{ ...got, extra: {}, file: name, source: [], pictures: [], original: file, only: null }];
  }
  if (ext === 'txt' && !isPdf) pages = (await file.text()).split('\f').map(rowsFromText);
  else if (isPdf || !isPicture && (ext === 'pdf' || file.type === 'application/pdf')) {
    const bytes = new Uint8Array(await file.arrayBuffer()), { textPages, renderPages } = await import('./conv-pdf.js');
    let text; try { text = await textPages(bytes.slice()); } catch (error) { throw new Error(/password/i.test(error.message) ? 'has a password. Unlock it first' : 'is damaged or isn’t a PDF'); }
    const attached = await einvoiceInPdf(bytes);
    // Pictures of the first pages, so a field can be shown where it was read. Their size gives each page's size in points.
    let drawn = [];
    try { drawn = (await renderPages(bytes.slice(), { scale: 1.2, type: 'image/jpeg', quality: 0.8, pages: Array.from({ length: Math.min(text.length, MAX_PICTURES) }, (_, i) => i + 1) })).images; } catch { drawn = []; }
    pictures = drawn.map((d) => d.blob);
    if (attached) return [{ ...attached, extra: {}, file: name, source: [], pictures, original: file, only: null }];
    if (text.reduce((n, p) => n + p.items.reduce((m, i) => m + i.str.trim().length, 0), 0) >= 40 * Math.min(text.length, 3)) pages = text.map((p, i) => rowsFromItems(p.items, drawn[i] ? { width: drawn[i].width / 1.2, height: drawn[i].height / 1.2 } : null));
    else {
      // No words in the file: it is a scan, so the pages are read as pictures.
      via = 'scan';
      const { pdfPagesForOcr, recognize } = await import('./conv-ocr.js');
      tell('Getting the scan ready');
      const read = await recognize(await pdfPagesForOcr(bytes.slice()), { lang: ocrLanguage(), onPage: (n, of, p) => tell('Reading page ' + n + ' of ' + of, (n - 1 + (p || 0)) / of) });
      pages = read.pages.map((p) => rowsFromOcr(p.lines, p));
    }
  } else {
    if (!isPicture) throw new Error('isn’t a picture or a PDF');
    via = 'photo';
    const { recognize } = await import('./conv-ocr.js');
    tell('Reading the picture');
    // The picture shown is the straightened one that was read, so the boxes sit on the words.
    const read = await recognize([file], { lang: ocrLanguage(), keep: true, onPage: (n, of, p) => tell('Reading the picture', p) });
    pages = read.pages.map((p) => rowsFromOcr(p.lines, p));
    pictures = await Promise.all(read.pages.map((p) => p.picture ? new Promise((done) => p.picture.toBlob((b) => done(b || file), 'image/jpeg', 0.85)) : file));
  }
  const sets = split === 'each' ? pages.map((_, i) => [i]) : split === 'one' || pages.length < 2 ? [pages.map((_, i) => i)] : splitBundle(pages, { dates: order });
  return sets.map((set) => ({ ...readPages(set.map((i) => pages[i]), memory, order, own), file: sets.length > 1 ? name.replace(/(\.[^.]+)?$/, ' p' + (set[0] + 1) + '$1') : name, source: set.map((i) => pages[i]), via, pictures: set.map((i) => pictures[i]).filter(Boolean), original: file, only: sets.length > 1 ? set : null, bundle: sets.length > 1 ? name : '' }));
}
