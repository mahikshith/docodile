// Edit a scan: any page (a photo, a scan or a PDF) turned into headings,
// paragraphs, lists and tables that can be changed, laid out anew, and saved as
// PDF, Word, Excel or text. The blocks are docs/conversion-model.md's.
import { el, icon, button, field, pick, segments, filePicker, dropZone, menu, note, toast, sheet } from './kit.js';
import * as libs from './libs.js';
import { pagesOf } from './paper.js';
import { downloadAll, safeName, copyText, saved } from './save.js';
import { ocrLanguage, setOcrLanguage, OCR_LANGUAGES } from './ocr-note.js';
import { converter, croc as pose } from './croc.js';
import { become } from './move.js';
import { note as log } from './log.js';

const KINDS = [['h1', 'Title'], ['h2', 'Heading'], ['h3', 'Small heading'], ['p', 'Text'], ['li', 'List'], ['ol', 'Numbered list'], ['quote', 'Quote'], ['hr', 'Line across'], ['break', 'New page']];
const FONTS = [['', 'Plain'], ['Calibri', 'Like Calibri'], ['Arial', 'Like Arial'], ['Times', 'Like Times'], ['Cambria', 'Like Cambria'], ['Garamond', 'Garamond'], ['Lato', 'Lato'], ['Open Sans', 'Open Sans'], ['Roboto', 'Roboto']];
const MARGINS = { narrow: 36, normal: 56, wide: 80 };
export const plain = (runs) => (runs || []).map((r) => r.text).join('');
const kindOf = (b) => b.t === 'h' ? 'h' + Math.min(3, b.level) : b.t === 'li' ? b.ordered ? 'ol' : 'li' : b.t;
// A table that is safe to edit: every row as long as the longest, no merged cells.
const square = (b) => { const n = Math.max(1, ...b.rows.map((r) => r.length)); return { t: 'table', head: b.head ?? 1, rows: b.rows.map((r) => Array.from({ length: n }, (_, c) => (r[c] || []).map((x) => ({ ...x })))), ...(b.align ? { align: Array.from({ length: n }, (_, c) => b.align[c] || 'left') } : {}) }; };
export function cleanBlocks(blocks) { return (blocks || []).map((b) => b.t === 'table' ? square(b) : b.t === 'code' ? { t: 'p', runs: [{ text: b.text }] } : { ...b, ...(b.runs ? { runs: b.runs.map((r) => ({ ...r })) } : {}) }).filter((b) => b.t === 'table' ? b.rows.length : b.runs ? plain(b.runs).trim() : ['hr', 'break', 'img'].includes(b.t)); }
export function asKind(b, kind) {
  const runs = b.runs || [{ text: b.t === 'table' ? b.rows.map((r) => r.map(plain).join('  ')).join('\n') : '' }], align = b.align && typeof b.align === 'string' ? { align: b.align } : {};
  if (/^h\d$/.test(kind)) return { t: 'h', level: Number(kind[1]), runs, ...align };
  if (kind === 'li' || kind === 'ol') return { t: 'li', ordered: kind === 'ol', depth: b.depth || 0, n: 1, runs };
  return kind === 'hr' || kind === 'break' ? { t: kind } : { t: kind, runs, ...align };
}
// The document as it will be saved: numbers put in order, the look put on.
export function laidOut(doc, look) {
  let n = 0;
  const m = MARGINS[look.margin] || 56, blocks = doc.blocks.map((b) => { n = b.t === 'li' && b.ordered ? n + 1 : 0; return { ...b, ...(b.t === 'li' && b.ordered ? { n } : {}), ...(b.t === 'h' && look.accent ? { color: look.accent } : {}) }; });
  return { title: doc.title || '', font: look.font || undefined, page: { ...(look.page === 'Letter' ? { width: 612, height: 792 } : { width: 595.3, height: 841.9 }), top: m, right: m, bottom: m, left: m }, blocks };
}
export function sheetsOf(doc) {
  const number = (t) => { const s = t.trim(); return /^-?\d{1,3}(,\d{3})*(\.\d+)?$|^-?\d+(\.\d+)?$/.test(s) && !/^-?0\d/.test(s) && s.replace(/\D/g, '').length < 16 ? Number(s.replace(/,/g, '')) : t; };
  const tables = doc.blocks.filter((b) => b.t === 'table').map((b, i) => ({ name: 'Table ' + (i + 1), freeze: b.head ? 1 : 0, rows: b.rows.map((r, k) => r.map((c) => k < (b.head ?? 1) ? { v: plain(c), style: 'head', kind: 'text' } : { v: number(plain(c)), ...(typeof number(plain(c)) === 'string' ? { kind: 'text' } : {}) })) }));
  const words = doc.blocks.filter((b) => b.runs).map((b) => [{ v: plain(b.runs), kind: 'text', ...(b.t === 'h' ? { style: b.level === 1 ? 'title' : 'total' } : {}) }]);
  return [...tables, ...(words.length ? [{ name: tables.length ? 'Text' : 'Page', rows: words, widths: [90] }] : [])];
}
export async function readDocument(files, tell = () => {}) {
  const pdfs = files.filter((f) => /\.pdf$/i.test(f.name) || f.type === 'application/pdf'), { blocksFromOcr, recognize, pdfPagesForOcr } = await import('./conv-ocr.js');
  if (pdfs.length > 1 || pdfs.length && files.length > 1) throw new Error('Use one PDF, or a set of pictures, at a time.');
  let sources = files;
  if (pdfs.length) {
    const bytes = new Uint8Array(await pdfs[0].arrayBuffer()), { extractPages, blocksFromPdfPages } = await import('./pdf-extract.js');
    tell('Opening it');
    const doc = blocksFromPdfPages(await extractPages(bytes.slice(), { onPage: (n, of) => tell('Page ' + n + ' of ' + of, n / of) }));
    if (doc.blocks.map((b) => plain(b.runs || (b.rows || []).flat(2))).join('').replace(/\s/g, '').length > 40) return { doc, via: 'text' };
    sources = await pdfPagesForOcr(bytes.slice());
  }
  const read = await recognize(sources, { lang: ocrLanguage(), onPage: (n, of, p) => tell('Reading page ' + n + ' of ' + of, (n - 1 + (p || 0)) / of) });
  return { doc: blocksFromOcr(read.pages), via: 'scan', sure: read.pages.reduce((n, p) => n + p.confidence, 0) / Math.max(1, read.pages.length) };
}

export function scanScreen(app) {
  let doc = app.scanDoc || null, live = true, run = 0, timer = 0, urls = [], past = app.scanPast || [];
  const look = { font: '', page: app.lib.meta.business?.settings?.page || 'A4', margin: 'normal', accent: '', ...(app.lib.meta.prefs?.scanLook || {}) };
  const place = el('div', {}), chooser = filePicker('.pdf,image/*,.heic', (f) => take(f), { multiple: true });
  async function take(files) {
    const croc = converter(); become(() => place.replaceChildren(croc.node), [[() => place.querySelector('.croc, .croc-work'), 'croc']]); croc.page(files[0]); croc.set('Getting ready', 0);
    try {
      const got = await readDocument(files, croc.set), blocks = cleanBlocks(got.doc.blocks);
      if (blocks.length) await croc.done('Read'); else croc.stop();
      if (!blocks.length) { place.replaceChildren(start()); toast('No words were found. Try a sharper photo with more light.', { bad: true }); return; }
      doc = app.scanDoc = { title: '', blocks, file: files[0].name.replace(/\.[^.]+$/, '') }; past = app.scanPast = [];
      if (live) { draw(); if (got.via === 'scan' && got.sure < 70) toast('This page was hard to read. Check it carefully.', { bad: true }); }
    } catch (error) { croc.stop(); log('error', 'A page could not be read: ' + error.message); if (live) { place.replaceChildren(start()); toast(error.message || 'That file couldn’t be read.', { bad: true }); } }
  }
  function start() {
    const drop = el('section', { class: 'card drop' }, pose('hungry'), el('p', { class: 'hero-big' }, matchMedia('(pointer: coarse)').matches ? 'A photo, scan or PDF' : 'Drop a photo, scan or PDF'), el('p', { class: 'soft' }, 'Its words and tables become text you can change. Save it as PDF, Word or Excel.'), el('div', { class: 'row row-mid' }, button('Choose a file', () => chooser.click(), { kind: 'main', ic: 'upload' })), field('Language', pick(OCR_LANGUAGES, ocrLanguage(), setOcrLanguage), 'field-line'));
    dropZone(drop, take); return drop;
  }
  const remember = () => { past.push(JSON.stringify(doc.blocks, (k, v) => v instanceof Uint8Array ? undefined : v).length < 2_000_000 ? structuredClone(doc.blocks) : null); if (past.length > 40) past.shift(); };
  const change = (act) => { remember(); act(doc.blocks); paint(); soon(); };
  const soon = () => { clearTimeout(timer); timer = setTimeout(show, 500); };
  const page = el('div', { class: 'paper' }), blocksBox = el('div', { class: 'blocks' });
  async function show() {
    const mine = ++run;
    try {
      const { toPdf } = await import('./pdf-write.js'), { images, total } = await pagesOf(await toPdf(laidOut(doc, look), libs), 1.4, 4);
      if (mine !== run || !page.isConnected) return;
      const old = urls; urls = images.map((x) => URL.createObjectURL(x.blob)); setTimeout(() => old.forEach((u) => URL.revokeObjectURL(u)), 800);
      page.replaceChildren(...urls.map((u, i) => el('div', { class: 'paper-page' }, el('img', { src: u, alt: 'Page ' + (i + 1) + ' as it will print' }))), ...(total > 4 ? [note(total + ' pages. The first 4 are shown.')] : []));
    } catch (error) { if (mine === run) page.replaceChildren(note('The preview couldn’t be drawn: ' + error.message, true)); }
  }
  // Words are typed straight into the block. Bold and links stay until that block is typed in; then its words are plain, in the block's own weight.
  function words(get, set, cls, label) {
    const node = el('div', { class: 'words ' + cls, contenteditable: 'plaintext-only', role: 'textbox', 'aria-multiline': 'true', 'aria-label': label, spellcheck: 'true' });
    if (node.contentEditable !== 'plaintext-only') node.contentEditable = 'true';
    node.textContent = plain(get());
    let first = true;
    node.addEventListener('input', () => { if (first) { remember(); first = false; } const was = get(), bold = was.length && was.every((r) => r.b); set([{ text: node.innerText.replace(/\n$/, ''), ...(bold ? { b: true } : {}) }]); soon(); });
    node.addEventListener('blur', () => { first = true; });
    node.addEventListener('paste', (e) => { e.preventDefault(); document.execCommand('insertText', false, e.clipboardData.getData('text/plain')); });
    return node;
  }
  function tableOf(b) {
    const cols = b.rows[0]?.length || 1;
    return el('div', { class: 'edit-table' }, el('div', { class: 'edit-scroll' }, el('table', {}, b.rows.map((row, r) => el('tr', {}, row.map((_, c) => el(r < (b.head ?? 1) ? 'th' : 'td', {}, words(() => b.rows[r][c], (runs) => { b.rows[r][c] = runs; }, '', 'Row ' + (r + 1) + ', column ' + (c + 1)))), el('td', { class: 'edit-x' }, button('', () => menu('Row ' + (r + 1), [['plus', 'Add a row under it', () => change(() => b.rows.splice(r + 1, 0, Array.from({ length: cols }, () => [])))], r > 0 && ['up', 'Move up', () => change(() => b.rows.splice(r - 1, 0, b.rows.splice(r, 1)[0]))], ['bin', 'Remove the row', () => change((all) => { b.rows.splice(r, 1); if (!b.rows.length) all.splice(all.indexOf(b), 1); }), { danger: true }]]), { ic: 'more', kind: 'quiet', aria: 'Row ' + (r + 1) + ' options' })))))),
      el('div', { class: 'row' }, button('Row', () => change(() => b.rows.push(Array.from({ length: cols }, () => []))), { ic: 'plus', kind: 'quiet' }), button('Column', () => change(() => { b.rows.forEach((r) => r.push([])); b.align?.push('left'); }), { ic: 'plus', kind: 'quiet' }), cols > 1 ? button('Remove a column', () => menu('Remove which column?', b.rows[0].map((c, i) => ['bin', plain(c).trim() || 'Column ' + (i + 1), () => change(() => { b.rows.forEach((r) => r.splice(i, 1)); b.align?.splice(i, 1); })])), { kind: 'quiet' }) : null, button(b.head ? 'First row is a heading' : 'No heading row', () => change(() => { b.head = b.head ? 0 : 1; }), { ic: b.head ? 'check' : 'close', kind: 'quiet' })));
  }
  function paint() {
    blocksBox.replaceChildren(...doc.blocks.map((b, i) => {
      const kind = kindOf(b), more = button('', () => menu('This part', [
        b.runs && ['text', 'What it is: ' + (KINDS.find(([id]) => id === kind)?.[1] || 'Text'), () => menu('Make it', KINDS.map(([id, name]) => [id === kind ? 'check' : 'text', name, () => change((all) => { all[i] = asKind(b, id); })]))],
        b.runs && b.t !== 'li' && ['text', 'Line it up', () => menu('Line it up', [['left', 'Left'], ['center', 'Middle'], ['right', 'Right']].map(([id, name]) => [(b.align || 'left') === id ? 'check' : 'text', name, () => change(() => { b.align = id; })]))],
        i > 0 && ['up', 'Move up', () => change((all) => all.splice(i - 1, 0, all.splice(i, 1)[0]))], i < doc.blocks.length - 1 && ['down', 'Move down', () => change((all) => all.splice(i + 1, 0, all.splice(i, 1)[0]))],
        i > 0 && b.runs && doc.blocks[i - 1].runs && ['link', 'Join to the one above', () => change((all) => { const up = all[i - 1]; up.runs = [...up.runs, { text: ' ' }, ...b.runs]; all.splice(i, 1); })],
        ['plus', 'Add text under it', () => { change((all) => all.splice(i + 1, 0, { t: 'p', runs: [{ text: '' }] })); blocksBox.children[i + 1]?.querySelector('.words')?.focus(); }], ['sheet', 'Add a table under it', () => change((all) => all.splice(i + 1, 0, { t: 'table', head: 1, rows: Array.from({ length: 3 }, () => [[], [], []]) }))],
        ['bin', 'Remove it', () => { change((all) => all.splice(i, 1)); }, { danger: true }]]), { ic: 'more', kind: 'quiet', aria: 'Options for part ' + (i + 1) });
      let body;
      if (b.t === 'table') body = tableOf(b);
      else if (b.t === 'img') { const u = URL.createObjectURL(new Blob([b.bytes], { type: b.mime })); body = el('img', { class: 'edit-pic', src: u, alt: b.alt || 'A picture from the page' }); body.onload = () => URL.revokeObjectURL(u); }
      else if (b.t === 'hr' || b.t === 'break') body = el('div', { class: 'edit-' + b.t }, b.t === 'break' ? 'New page' : '');
      else body = words(() => b.runs, (runs) => { b.runs = runs; }, 'is-' + kind + (b.align ? ' at-' + b.align : ''), KINDS.find(([id]) => id === kind)?.[1] || 'Text');
      return el('div', { class: 'block block-' + kind }, body, more);
    }));
    undo.classList.toggle('gone', !past.length);
  }
  const undo = button('Undo', () => { const was = past.pop(); if (was) { doc.blocks = was; paint(); soon(); } }, { ic: 'undo', kind: 'quiet' });
  const name = () => safeName(doc.file, 'page');
  const FILES = {
    pdf: async () => ({ data: await (await import('./pdf-write.js')).toPdf(laidOut(doc, look), libs), name: name() + '-edited.pdf' }), word: async () => ({ data: await (await import('./docx-write.js')).toDocx(laidOut(doc, look)), name: name() + '.docx' }),
    excel: async () => ({ data: await (await import('./sheet-write.js')).writeStyledXlsx({ sheets: sheetsOf(doc), accent: look.accent || '0B4A37' }), name: name() + '.xlsx' }), text: async () => ({ data: (await import('./conv-doc.js')).toText(laidOut(doc, look)), name: name() + '.txt' }), markdown: async () => ({ data: (await import('./conv-doc.js')).toMarkdown(laidOut(doc, look)), name: name() + '.md' }),
  };
  const save = async (as) => { try { const file = await FILES[as](); await downloadAll([file], 'x.zip'); log('invoice', 'Saved an edited page', { as, parts: doc.blocks.length }); saved(); } catch (error) { log('error', 'Saving a page failed: ' + error.message); toast('That didn’t work: ' + error.message, { bad: true }); } };
  function draw() {
    const set = (key) => (v) => { look[key] = v; app.lib.setPrefs({ scanLook: { ...look } }); show(); };
    const colour = pick([['', 'Black headings'], ['0B4A37', 'Green headings'], ['1D4ED8', 'Blue headings'], ['B91C1C', 'Red headings'], ['6D28D9', 'Purple headings']], look.accent, set('accent'));
    place.replaceChildren(el('section', { class: 'card tools' }, el('div', { class: 'grid4' }, field('Letters', pick(FONTS, look.font, set('font'))), field('Page', pick([['A4', 'A4'], ['Letter', 'US Letter']], look.page, set('page'))), field('Margins', pick([['narrow', 'Narrow'], ['normal', 'Normal'], ['wide', 'Wide']], look.margin, set('margin'))), field('Headings', colour))),
      el('div', { class: 'two' }, el('div', { class: 'form' }, el('section', { class: 'card' }, el('div', { class: 'row' }, el('p', { class: 'soft grow' }, 'Tap any words to change them.'), undo), blocksBox)), el('div', { class: 'two-side' }, page)),
      el('div', { class: 'dock' }, button('Another file', () => chooser.click(), { kind: 'quiet', ic: 'upload' }), button('Save as…', () => menu('Save as', [['pdf', 'PDF', () => save('pdf'), { note: 'Laid out as you see it' }], ['word', 'Word', () => save('word')], ['sheet', 'Excel', () => save('excel'), { note: 'A sheet for each table' }], ['text', 'Plain text', () => save('text')], ['text', 'Markdown', () => save('markdown')], ['copy', 'Copy the text', async () => { const { toText } = await import('./conv-doc.js'); toast(await copyText(toText(laidOut(doc, look))) ? 'Copied.' : 'Couldn’t copy it.'); }]]), { kind: 'main', ic: 'save' })));
    paint(); show();
  }
  if (doc) draw(); else place.replaceChildren(start());
  return { node: [app.top('Edit a scan', { back: 'home' }), place, chooser], title: 'Edit a scan', ready: () => { if (app.scanFiles?.length) { const files = app.scanFiles; app.scanFiles = null; take(files); } }, leave: () => { live = false; run++; clearTimeout(timer); urls.forEach((u) => URL.revokeObjectURL(u)); } };
}
