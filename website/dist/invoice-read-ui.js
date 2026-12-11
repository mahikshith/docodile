// Invoices to Excel: drop in PDFs, scans or photos of invoices, check what was
// read against a picture of each one, then save everything as a spreadsheet.
// The reading is in invoice-read.js; this file is the page.
import { saveBlob } from './island.js';
import { readInvoice, rowsFromItems, rowsFromOcr, rowsFromText, audit, invoiceBooks, appendToBook, toMakerInvoice } from './invoice-read.js';
import { handToInvoice } from './invoice-ui.js';

const MAX_FILES = 100, MAX_BYTES = 30_000_000;
const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const LAYOUTS = [['book', 'One Excel file: a sheet of invoices and a sheet of lines'], ['flat', 'One Excel file, one sheet: a row per line'], ['tabs', 'One Excel file, a tab per invoice'], ['each', 'A separate Excel file per invoice']];
const NAMES = { number: 'The invoice number', date: 'The date', total: 'The total', subtotal: 'The subtotal', tax: 'The tax', taxRate: 'The tax rate', seller: 'Who it is from', buyer: 'Who it is billed to', lines: 'The lines (no table headings were found)' };
const FIELDS = [['seller', 'From'], ['number', 'Number'], ['date', 'Date', 'date'], ['due', 'Due', 'date'], ['buyer', 'Billed to'], ['po', 'PO number'], ['currency', 'Currency'], ['subtotal', 'Subtotal', 'num'], ['tax', 'Tax', 'num'], ['total', 'Total', 'num']];

export function invoiceReadPage({ el, button, note, onDrop }) {
  let results = [], busy = false, order = 'auto', layout = 'book', perPage = false, thumbs = [];
  const status = el('p', { class: 'dev-note', role: 'status' }, 'Works on PDFs with text, scans and phone photos. Many at once is fine.');
  const say = (text, bad = false) => { status.textContent = text; status.classList.toggle('dev-bad', bad); };
  const list = el('div', { class: 'invr-list' }), after = el('div', { class: 'dev-row invr-after' });
  const chooser = el('input', { type: 'file', accept: '.pdf,image/*,.txt', multiple: true, hidden: true, onchange: () => { add([...chooser.files]); chooser.value = ''; } });
  const book = el('input', { type: 'file', accept: '.xlsx', hidden: true, onchange: () => { if (book.files[0]) addTo(book.files[0]); book.value = ''; } });

  // One file in: one invoice out, or one per page when the box is ticked.
  async function readFile(file, tell) {
    const name = file.name || 'invoice', ext = (name.split('.').pop() || '').toLowerCase();
    let pages = [], via = 'text', picture = null;
    if (ext === 'txt') pages = (await file.text()).split('\f').map(rowsFromText);
    else if (ext === 'pdf' || file.type === 'application/pdf') {
      const bytes = new Uint8Array(await file.arrayBuffer()), { textPages, renderPages } = await import('./conv-pdf.js');
      const text = await textPages(bytes.slice());
      if (text.reduce((n, p) => n + p.items.reduce((m, i) => m + i.str.trim().length, 0), 0) >= 40 * Math.min(text.length, 3)) pages = text.map((p) => rowsFromItems(p.items));
      else {
        // No words in the file: it is a scan, so the pages are read as pictures.
        via = 'scan';
        const { pdfPagesForOcr, recognize } = await import('./conv-ocr.js');
        tell('reading the scan');
        const read = await recognize(await pdfPagesForOcr(bytes.slice()), { onPage: (n, of) => tell('reading page ' + n + ' of ' + of) });
        pages = read.pages.map((p) => rowsFromOcr(p.lines));
      }
      try { picture = (await renderPages(bytes.slice(), { scale: 0.9, type: 'image/jpeg', quality: 0.8, pages: [1] })).images[0]?.blob || null; } catch { picture = null; }
    } else {
      via = 'photo';
      const { recognize } = await import('./conv-ocr.js');
      tell('reading the picture');
      const read = await recognize([file]);
      pages = read.pages.map((p) => rowsFromOcr(p.lines));
      picture = file;
    }
    const sets = perPage && pages.length > 1 ? pages.map((p, i) => ({ pages: [p], file: name + ' p' + (i + 1) })) : [{ pages, file: name }];
    return sets.map((set) => ({ ...readInvoice(set.pages, { dates: order }), file: set.file, source: set.pages, via, picture }));
  }

  async function add(files) {
    if (busy) return;
    files = files.filter((f) => /\.(pdf|png|jpe?g|webp|heic|heif|bmp|gif|tiff?|txt)$/i.test(f.name) || /^image\/|pdf/.test(f.type));
    if (!files.length) { say('Use PDFs or pictures of invoices (JPG, PNG, WebP, HEIC).', true); return; }
    if (results.length + files.length > MAX_FILES) { say('Up to ' + MAX_FILES + ' invoices at a time. Save these to Excel, then add the rest to the same file with “Add to my Excel file”.', true); return; }
    busy = true;
    let failed = 0;
    for (const [i, file] of files.entries()) {
      const tell = (what) => say('Invoice ' + (i + 1) + ' of ' + files.length + ': ' + what + '…');
      tell('opening ' + file.name);
      try {
        if (file.size > MAX_BYTES) throw new Error('over 30 MB');
        results.push(...await readFile(file, tell));
      } catch (error) { failed++; results.push({ ...readInvoice([]), file: file.name, source: [], via: 'failed', picture: null, problem: error.message || 'could not be opened' }); }
      draw();
    }
    busy = false;
    const ok = results.filter((r) => r.status === 'ok').length, check = results.filter((r) => r.status === 'check').length, empty = results.length - ok - check;
    say(results.length + (results.length === 1 ? ' invoice' : ' invoices') + ': ' + ok + ' with sums that agree' + (check ? ', ' + check + ' to check' : '') + (empty ? ', ' + empty + ' with nothing found' : '') + '. Correct anything below, then save.', failed > 0 && !ok && !check);
  }

  const chip = (r) => el('span', { class: 'invr-chip invr-' + r.status }, r.status === 'ok' ? 'Sums agree' : r.status === 'empty' ? 'Nothing found' : 'Check this one');
  function card(r, at) {
    const fresh = () => { results[at] = audit(results[at]); const now = results[at]; head.replaceChild(chip(now), head.querySelector('.invr-chip')); why.replaceChildren(...reasons(now)); };
    const reasons = (x) => x.problem ? [el('li', { class: 'dev-bad' }, 'This file ' + x.problem + '.')] : [...x.checks.map((c) => el('li', { class: c.ok ? 'invr-good' : 'dev-bad' }, (c.ok ? '✓ ' : '✕ ') + c.text)), ...Object.entries(x.flags).map(([k, v]) => el('li', { class: v === 'worked out' ? 'invr-good' : 'dev-bad' }, v === 'worked out' ? NAMES[k] + ' is not printed on it: worked out from the other numbers' : v === 'guess' ? NAMES[k] + ' is a best guess' : v === 'missing' ? NAMES[k] + ' was not found' : NAMES[k] + ': ' + v))];
    const input = ([key, label, kind]) => {
      const node = el('input', { type: kind === 'date' ? 'date' : 'text', autocomplete: 'off', ...(kind === 'num' ? { inputmode: 'decimal' } : {}) });
      node.value = r.fields[key] ?? '';
      if (r.flags[key]) node.classList.add('invr-flag');
      node.addEventListener('input', () => { const f = results[at].fields; f[key] = kind === 'num' ? (node.value.trim() === '' || !Number.isFinite(Number(node.value.replace(',', '.'))) ? null : Number(node.value.replace(',', '.'))) : node.value; node.classList.remove('invr-flag'); fresh(); });
      return el('label', { class: 'inv-field' }, el('span', {}, label), node);
    };
    const cell = (line, key, num) => { const node = el('input', { type: 'text', 'aria-label': key, class: num ? 'inv-num' : 'inv-what' }); node.value = line[key] ?? ''; node.addEventListener('input', () => { line[key] = num ? (Number.isFinite(Number(node.value.replace(',', '.'))) && node.value.trim() !== '' ? Number(node.value.replace(',', '.')) : null) : node.value; fresh(); }); return el('td', {}, node); };
    const lines = el('tbody', {}, r.lines.map((line, i) => el('tr', {}, cell(line, 'description'), cell(line, 'quantity', true), cell(line, 'rate', true), cell(line, 'amount', true),
      el('td', {}, el('button', { type: 'button', class: 'text-button inv-mini', 'aria-label': 'Remove line', onclick: () => { results[at].lines.splice(i, 1); results[at] = audit(results[at]); draw(); } }, '✕')))));
    const head = el('div', { class: 'invr-head' }, el('strong', {}, r.file), chip(r), el('span', { class: 'dev-note' }, r.via === 'scan' ? 'read from a scan' : r.via === 'photo' ? 'read from a photo' : ''));
    const why = el('ul', { class: 'invr-why' }, reasons(r));
    const pic = thumbs[at] ? el('a', { class: 'invr-pic', href: thumbs[at], target: '_blank', rel: 'noopener', 'data-tip': 'Open the page full size' }, el('img', { src: thumbs[at], alt: 'The first page of ' + r.file })) : null;
    return el('article', { class: 'invr-card' }, head, el('div', { class: 'invr-body' }, pic,
      el('div', { class: 'invr-main' }, el('div', { class: 'inv-grid invr-grid' }, FIELDS.map(input)), why,
        r.lines.length ? el('details', { class: 'inv-group' }, el('summary', {}, r.lines.length + (r.lines.length === 1 ? ' line' : ' lines')), el('div', { class: 'inv-scroll' }, el('table', { class: 'inv-lines' }, el('thead', {}, el('tr', {}, ['Description', 'Qty', 'Price', 'Amount', ''].map((h) => el('th', {}, h)))), lines))) : null,
        el('div', { class: 'dev-row' }, button('Open in the invoice maker', () => { handToInvoice(toMakerInvoice(results[at])); location.hash = '#invoice'; }, { tip: 'Make your own copy of it, or change and re-issue it' }), button('Remove', () => { results.splice(at, 1); thumbs.splice(at, 1); draw(); })))));
  }
  function draw() {
    results.forEach((r, i) => { if (!thumbs[i] && r.picture) thumbs[i] = URL.createObjectURL(r.picture); });
    list.replaceChildren(...results.map(card));
    after.hidden = !results.length;
  }

  const stamp = () => new Date().toISOString().slice(0, 10);
  async function saveExcel() {
    if (!results.length) return;
    const { writeXlsx } = await import('./conv-data.js'), books = invoiceBooks(results, layout), out = [];
    for (const b of books) out.push({ blob: new Blob([await writeXlsx({ sheets: b.sheets })], { type: XLSX }), name: books.length === 1 ? 'invoices-' + stamp() + '.xlsx' : b.name });
    const { saveAll } = await import('./files.js');
    const file = await saveAll(out, 'invoices-' + stamp() + '.zip');
    say('Saved ' + file.name + (out.length > 1 ? ' with ' + out.length + ' Excel files' : '') + '. Rows that need a look say so in the Checked column.');
  }
  async function saveCsv() {
    const { writeDelimited } = await import('./conv-data.js'), [flat] = invoiceBooks(results, 'flat');
    saveBlob(new Blob(['﻿' + writeDelimited(flat.sheets[0].rows)], { type: 'text/csv' }), 'invoices-' + stamp() + '.csv');
    say('Saved a CSV with a row per line.');
  }
  async function addTo(file) {
    try {
      const { readXlsx, writeXlsx } = await import('./conv-data.js');
      const { book: merged, added, skipped } = appendToBook(await readXlsx(new Uint8Array(await file.arrayBuffer())), results);
      saveBlob(new Blob([await writeXlsx(merged)], { type: XLSX }), file.name.replace(/\.xlsx$/i, '') + '-updated.xlsx');
      say('Added ' + added + (added === 1 ? ' invoice' : ' invoices') + ' to a copy of ' + file.name + (skipped ? '; ' + skipped + ' already in it were left out' : '') + '. Your columns and their order are kept; colours and formulas in the old file are not.');
    } catch (error) { say(error.message || 'That Excel file couldn’t be read.', true); }
  }
  function reread() { results = results.map((r) => r.source.length ? { ...r, ...readInvoice(r.source, { dates: order }) } : r); draw(); }

  const select = (options, value, set) => { const node = el('select', {}, options.map(([v, name]) => el('option', { value: v }, name))); node.value = value; node.addEventListener('change', () => set(node.value)); return node; };
  const each = el('input', { type: 'checkbox' });
  each.addEventListener('change', () => { perPage = each.checked; });
  const bar = el('div', { class: 'dev-row' }, chooser, book, button('Choose invoices', () => chooser.click(), { primary: true }),
    el('label', {}, 'Dates like 03/04/2026 ', select([['auto', 'Work it out'], ['dmy', 'Day first'], ['mdy', 'Month first']], order, (v) => { order = v; reread(); })),
    el('label', { class: 'inv-tick' }, each, 'Each page is its own invoice'));
  after.append(button('Save to Excel', saveExcel, { primary: true }), select(LAYOUTS, layout, (v) => { layout = v; }), button('Add to my Excel file', () => book.click(), { tip: 'Choose a file saved here before: the new invoices are added under the old ones' }), button('CSV', saveCsv), button('Clear', () => { thumbs.forEach((u) => u && URL.revokeObjectURL(u)); thumbs = []; results = []; draw(); say('Cleared.'); }));
  after.hidden = true;
  onDrop?.((file, files) => add(files?.length ? [...files] : [file]));
  return [bar, status, list, after, note('Read by rules, not by an AI: labels are found by their words in English, German, French, Spanish, Italian, Dutch and Portuguese, and the sums are checked against each other. Nothing is uploaded.')];
}
