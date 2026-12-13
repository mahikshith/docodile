// Invoices to Excel: drop in PDFs, scans or photos of invoices, check what was
// read against a picture of each one, then save everything as a spreadsheet.
// The reading is in invoice-read.js; this file is the page.
import { saveBlob } from './island.js';
import { dropCard } from './stage.js';
import { readInvoice, rowsFromItems, rowsFromOcr, rowsFromText, audit, invoiceBooks, appendToBook, toMakerInvoice, findCopies, boxOnPage, accountingFiles, ACCOUNTING } from './invoice-read.js';
import { note as logNote } from './log.js';
import { loadMemory, saveMemory, forgetAll, learn, applyMemory } from './invoice-learn.js';
import { handToInvoice } from './invoice-ui.js';
import { readEinvoice, makerFromEinvoice } from './einvoice.js';
import { ocrLanguage, ocrLanguagePicker } from './ocr-note.js';

const MAX_FILES = 100, MAX_BYTES = 30_000_000;
const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const LAYOUTS = [['book', 'One Excel file: a sheet of invoices and a sheet of lines'], ['flat', 'One Excel file, one sheet: a row per line'], ['tabs', 'One Excel file, a tab per invoice'], ['each', 'A separate Excel file per invoice']];
const MAX_PICTURES = 8;
// The names a ZUGFeRD, Factur-X or XRechnung PDF gives its attached XML.
const EINVOICE_NAMES = ['factur-x.xml', 'zugferd-invoice.xml', 'xrechnung.xml'];
const NAMES = { number: 'The invoice number', date: 'The date', due: 'The due date', currency: 'The currency', total: 'The total', subtotal: 'The subtotal', tax: 'The tax', taxRate: 'The tax rate', seller: 'Who it is from', buyer: 'Who it is billed to', lines: 'The lines (no table headings were found)' };
const FIELDS = [['seller', 'From'], ['number', 'Number'], ['date', 'Date', 'date'], ['due', 'Due', 'date'], ['buyer', 'Billed to'], ['po', 'PO number'], ['currency', 'Currency'], ['subtotal', 'Subtotal', 'num'], ['tax', 'Tax', 'num'], ['total', 'Total', 'num']];

export function invoiceReadPage({ el, button, note, onDrop }) {
  let results = [], busy = false, order = 'auto', layout = 'book', perPage = false, thumbs = [], refresh = [];
  // What it was taught by your corrections, per supplier: this browser only.
  const storage = (() => { try { return window.localStorage; } catch { return null; } })();
  let memory = loadMemory(storage);
  const status = el('p', { class: 'dev-note', role: 'status' });
  const say = (text, bad = false) => { status.textContent = text; status.classList.toggle('dev-bad', bad); };
  const list = el('div', { class: 'invr-list' }), after = el('div', { class: 'invr-after' });
  const chooser = el('input', { type: 'file', accept: '.pdf,image/*,.txt,.xml', multiple: true, hidden: true, onchange: () => { add([...chooser.files]); chooser.value = ''; } });
  const book = el('input', { type: 'file', accept: '.xlsx', hidden: true, onchange: () => { if (book.files[0]) addTo(book.files[0]); book.value = ''; } });

  // One file in: one invoice out, or one per page when the box is ticked.
  async function readFile(file, tell) {
    const name = file.name || 'invoice', ext = (name.split('.').pop() || '').toLowerCase();
    let pages = [], via = 'text', pictures = [];
    if (ext === 'xml' || /xml/.test(file.type)) {
      const got = readEinvoice(new Uint8Array(await file.arrayBuffer()));
      if (!got) throw new Error('isn’t an e-invoice (UBL or CII)');
      return [{ ...got, file: name, source: [], pictures: [] }];
    }
    if (ext === 'txt') pages = (await file.text()).split('\f').map(rowsFromText);
    else if (ext === 'pdf' || file.type === 'application/pdf') {
      const bytes = new Uint8Array(await file.arrayBuffer()), { textPages, renderPages } = await import('./conv-pdf.js');
      const text = await textPages(bytes.slice());
      const attached = await einvoiceInPdf(bytes);
      // Pictures of the first pages, so a field can be shown where it was read. Their size gives each page's size in points.
      let drawn = [];
      try { drawn = (await renderPages(bytes.slice(), { scale: 0.9, type: 'image/jpeg', quality: 0.8, pages: Array.from({ length: Math.min(text.length, MAX_PICTURES) }, (_, i) => i + 1) })).images; } catch { drawn = []; }
      pictures = drawn.map((d) => d.blob);
      if (attached) return [{ ...attached, file: name, source: [], pictures }];
      if (text.reduce((n, p) => n + p.items.reduce((m, i) => m + i.str.trim().length, 0), 0) >= 40 * Math.min(text.length, 3)) pages = text.map((p, i) => rowsFromItems(p.items, drawn[i] ? { width: drawn[i].width / 0.9, height: drawn[i].height / 0.9 } : null));
      else {
        // No words in the file: it is a scan, so the pages are read as pictures.
        via = 'scan';
        const { pdfPagesForOcr, recognize } = await import('./conv-ocr.js');
        tell('reading the scan');
        const read = await recognize(await pdfPagesForOcr(bytes.slice()), { lang: ocrLanguage(), onPage: (n, of) => tell('reading page ' + n + ' of ' + of) });
        pages = read.pages.map((p) => rowsFromOcr(p.lines, p));
      }
    } else {
      via = 'photo';
      const { recognize } = await import('./conv-ocr.js');
      tell('reading the picture');
      const read = await recognize([file], { lang: ocrLanguage() });
      pages = read.pages.map((p) => rowsFromOcr(p.lines, p));
      pictures = [file];
    }
    const sets = perPage && pages.length > 1 ? pages.map((p, i) => ({ pages: [p], file: name + ' p' + (i + 1), pictures: pictures[i] ? [pictures[i]] : [] })) : [{ pages, file: name, pictures }];
    return sets.map((set) => ({ ...readOne(set.pages), file: set.file, source: set.pages, via, pictures: set.pictures }));
  }
  // A ZUGFeRD or Factur-X PDF carries the invoice as data: that is read in place of the printed page.
  async function einvoiceInPdf(bytes) {
    const { pdfAttachments } = await import('./conv-pdf.js');
    let files = [];
    try { files = await pdfAttachments(bytes.slice()); } catch { return null; }
    const known = (f) => EINVOICE_NAMES.includes(f.name.toLowerCase());
    for (const f of [...files.filter(known), ...files.filter((f) => !known(f) && /\.xml$/i.test(f.name))]) {
      const got = f.bytes.length <= MAX_BYTES ? readEinvoice(f.bytes) : null;
      if (got) return got;
    }
    return null;
  }
  // A reading with what was taught put in. `read` keeps the fields as they came off the paper, to learn from.
  function readOne(pages) {
    const r = readInvoice(pages, { dates: order });
    return applyMemory(memory, { ...r, read: { fields: { ...r.fields } } }, order === 'auto' ? (dates) => readInvoice(pages, { dates }) : null);
  }

  async function add(files) {
    if (busy) return;
    files = files.filter((f) => /\.(pdf|png|jpe?g|webp|heic|heif|bmp|gif|tiff?|txt|xml)$/i.test(f.name) || /^image\/|pdf/.test(f.type));
    if (!files.length) { say('Use PDFs, e-invoices (XML) or pictures of invoices (JPG, PNG, WebP, HEIC).', true); return; }
    if (results.length + files.length > MAX_FILES) { say('Up to ' + MAX_FILES + ' invoices at a time. Save these to Excel, then add the rest to the same file with “Add to my Excel file”.', true); return; }
    busy = true;
    let failed = 0;
    for (const [i, file] of files.entries()) {
      const tell = (what) => say('Invoice ' + (i + 1) + ' of ' + files.length + ': ' + what + '…');
      tell('opening ' + file.name);
      try {
        if (file.size > MAX_BYTES) throw new Error('over 30 MB');
        results.push(...await readFile(file, tell));
      } catch (error) { failed++; results.push({ ...readInvoice([]), file: file.name, source: [], via: 'failed', pictures: [], problem: error.message || 'could not be opened' }); }
      draw();
    }
    busy = false;
    const ok = results.filter((r) => r.status === 'ok').length, check = results.filter((r) => r.status === 'check').length, empty = results.length - ok - check;
    say(results.length + (results.length === 1 ? ' invoice' : ' invoices') + ': ' + ok + ' with sums that agree' + (check ? ', ' + check + ' to check' : '') + (empty ? ', ' + empty + ' with nothing found' : '') + '. Correct anything below, then save.', failed > 0 && !ok && !check);
  }

  const chip = (r) => el('span', { class: 'invr-chip invr-' + r.status }, r.status === 'ok' ? 'Sums agree' : r.status === 'empty' ? 'Nothing found' : 'Check this one');
  // A copy is a reason on both cards; it is never removed for you.
  const copyLines = (at) => (findCopies(results)[at] || []).map((j) => el('li', { class: 'dev-bad' }, 'Looks like a copy of ' + (results[j].file || 'invoice ' + (j + 1)) + (results[j].fields.number ? ' (' + results[j].fields.number + ')' : '') + '. Remove one if it is.'));
  const taughtLines = (x) => Object.keys(x.taught || {}).map((k) => el('li', { class: 'invr-good' }, (NAMES[k] || k) + ' is from your last correction'));
  function teach(at) {
    const r = results[at];
    if (!r.read) return;
    const got = learn(memory, { fields: r.read.fields, alt: r.alt, order: r.order }, r.fields);
    if (!got.learned.length) return;
    memory = got.memory;
    const kept = saveMemory(storage, memory);
    forget.hidden = !memory.suppliers.length;
    say(kept ? 'Got it. The next invoice from this supplier gets the same fix.' : 'Fixed here, but this browser won’t let the page remember it for next time.', !kept);
  }
  function card(r, at) {
    const fresh = () => { results[at] = audit(results[at]); refresh.forEach((f) => f()); };
    const update = () => { const now = results[at]; head.replaceChild(chip(now), head.querySelector('.invr-chip')); why.replaceChildren(...reasons(now)); };
    refresh[at] = update;
    const reasons = (x) => x.problem ? [el('li', { class: 'dev-bad' }, 'This file ' + x.problem + '.')] : [...copyLines(at), ...taughtLines(x), ...x.checks.map((c) => el('li', { class: c.ok ? 'invr-good' : 'dev-bad' }, (c.ok ? '✓ ' : '✕ ') + c.text)), ...Object.entries(x.flags).map(([k, v]) => el('li', { class: v === 'worked out' ? 'invr-good' : 'dev-bad' }, v === 'worked out' ? NAMES[k] + ' is not printed on it: worked out from the other numbers' : v === 'guess' ? NAMES[k] + ' is a best guess' : v === 'missing' ? NAMES[k] + ' was not found' : NAMES[k] + ': ' + v))];
    // Where each field was read: focusing it draws a box over that spot on the page.
    const urls = thumbs[at] || [], spot = el('span', { class: 'invr-spot', hidden: true }), img = urls[0] ? el('img', { src: urls[0], alt: 'Page 1 of ' + r.file }) : null;
    const caption = el('span', { class: 'dev-note invr-page' }, '');
    const pageName = (n) => urls.length > 1 || n > 0 ? 'Page ' + (n + 1) + ' of ' + (r.source?.length || urls.length) : '';
    if (img) img.dataset.page = '0';
    const show = (box) => {
      if (!img) return;
      spot.hidden = true;
      if (!box) return;
      if (!urls[box.page]) { caption.textContent = 'Read from page ' + (box.page + 1) + ', which has no picture here'; return; }
      if (img.dataset.page !== String(box.page)) { img.src = urls[box.page]; img.alt = 'Page ' + (box.page + 1) + ' of ' + r.file; img.dataset.page = String(box.page); link.href = urls[box.page]; }
      caption.textContent = pageName(box.page);
      const place = boxOnPage(box, r.source?.[box.page]?.frame);
      if (!place) return;
      spot.style.left = (place.left * 100) + '%'; spot.style.top = (place.top * 100) + '%'; spot.style.width = (place.width * 100) + '%'; spot.style.height = (place.height * 100) + '%';
      spot.hidden = false;
    };
    const point = (node, find) => { node.addEventListener('focus', () => show(find())); node.addEventListener('click', () => show(find())); };
    const LEARN = ['seller', 'buyer', 'currency', 'date'];
    const input = ([key, label, kind]) => {
      const node = el('input', { type: kind === 'date' ? 'date' : 'text', autocomplete: 'off', ...(kind === 'num' ? { inputmode: 'decimal' } : {}) });
      node.value = r.fields[key] ?? '';
      if (r.flags[key]) node.classList.add('invr-flag');
      if (r.taught?.[key]) node.classList.add('invr-taught');
      point(node, () => results[at].where?.[key]);
      node.addEventListener('input', () => {
        const x = results[at], f = x.fields;
        f[key] = kind === 'num' ? (node.value.trim() === '' || !Number.isFinite(Number(node.value.replace(',', '.'))) ? null : Number(node.value.replace(',', '.'))) : key === 'currency' ? node.value.trim().toUpperCase() : node.value;
        // Typed by hand: it no longer comes from a place on the page, nor from an earlier correction.
        if (x.where) delete x.where[key];
        if (x.taught) delete x.taught[key];
        node.classList.remove('invr-flag', 'invr-taught'); spot.hidden = true; fresh();
      });
      if (LEARN.includes(key)) node.addEventListener('change', () => teach(at));
      return el('label', { class: 'inv-field' }, el('span', {}, label), node);
    };
    const cell = (line, key, num, i) => {
      const node = el('input', { type: 'text', 'aria-label': key, class: num ? 'inv-num' : 'inv-what' });
      node.value = line[key] ?? '';
      point(node, () => results[at].where?.lines?.[i]);
      node.addEventListener('input', () => { line[key] = num ? (Number.isFinite(Number(node.value.replace(',', '.'))) && node.value.trim() !== '' ? Number(node.value.replace(',', '.')) : null) : node.value; if (results[at].where?.lines) results[at].where.lines[i] = null; spot.hidden = true; fresh(); });
      return el('td', {}, node);
    };
    const lines = el('tbody', {}, r.lines.map((line, i) => el('tr', {}, cell(line, 'description', false, i), cell(line, 'quantity', true, i), cell(line, 'rate', true, i), cell(line, 'amount', true, i),
      el('td', {}, el('button', { type: 'button', class: 'text-button inv-mini', 'aria-label': 'Remove line', onclick: () => { results[at].lines.splice(i, 1); results[at].where?.lines?.splice(i, 1); results[at] = audit(results[at]); draw(); } }, '✕')))));
    const head = el('div', { class: 'invr-head' }, el('strong', {}, r.file), chip(r), el('span', { class: 'dev-note' }, r.via === 'scan' ? 'read from a scan' : r.via === 'photo' ? 'read from a photo' : r.via === 'einvoice' ? 'Read from the e-invoice data in the file.' : ''));
    const why = el('ul', { class: 'invr-why' }, reasons(r));
    caption.textContent = pageName(0);
    const link = img ? el('a', { class: 'invr-pic', href: urls[0], target: '_blank', rel: 'noopener', 'data-tip': 'Open the page full size' }, img, spot) : null;
    const pic = link ? el('div', { class: 'invr-side' }, link, caption) : r.via === 'einvoice' ? el('div', { class: 'invr-side' }, el('div', { class: 'invr-xml' }, 'XML')) : null;
    return el('article', { class: 'invr-card' }, head, el('div', { class: 'invr-body' }, pic,
      el('div', { class: 'invr-main' }, el('div', { class: 'inv-grid invr-grid' }, FIELDS.map(input)), why,
        r.lines.length ? el('details', { class: 'inv-group' }, el('summary', {}, r.lines.length + (r.lines.length === 1 ? ' line' : ' lines')), el('div', { class: 'inv-scroll' }, el('table', { class: 'inv-lines' }, el('thead', {}, el('tr', {}, ['Description', 'Qty', 'Price', 'Amount', ''].map((h) => el('th', {}, h)))), lines))) : null,
        el('div', { class: 'dev-row' }, button('Open in the invoice maker', () => { handToInvoice(results[at].einvoice ? makerFromEinvoice(results[at]) : toMakerInvoice(results[at])); location.hash = '#invoice'; }, { tip: 'Make your own copy of it, or change and re-issue it' }), button('Remove', () => { results.splice(at, 1); (thumbs.splice(at, 1)[0] || []).forEach((u) => URL.revokeObjectURL(u)); draw(); })))));
  }
  function draw() {
    results.forEach((r, i) => { if (!thumbs[i]) thumbs[i] = (r.pictures || []).map((b) => URL.createObjectURL(b)); });
    refresh = [];
    list.replaceChildren(...results.map(card));
    after.hidden = !results.length; booksBar.hidden = !results.length;
    drop.compact(results.length > 0, 'Add more invoices');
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
    saveBlob(new Blob(['﻿' + writeDelimited(flat.sheets[0].rows, ',', { safe: true })], { type: 'text/csv' }), 'invoices-' + stamp() + '.csv');
    say('Saved a CSV with a row per line.');
  }
  // For Xero or QuickBooks: their own import layout. What the person types here (account, tax name) is kept
  // in this browser for next time and is never put in a status line.
  const BOOKS_KEY = 'whitewash-invoice-accounting';
  const books = (() => { try { const got = JSON.parse(storage?.getItem(BOOKS_KEY) || '{}'); return got && typeof got === 'object' ? got : {}; } catch { return {}; } })();
  const usDates = /^en-(US|CA|PH)$/i.test(typeof navigator === 'object' ? navigator.language || '' : '');
  const booksOf = (target) => ({ account: '', tax: '', dates: usDates ? 'mdy' : 'dmy', ...(books[target] && typeof books[target] === 'object' ? books[target] : {}) });
  let booksTarget = books.target === 'quickbooks' ? 'quickbooks' : 'xero';
  const keepBooks = (change) => { books.target = booksTarget; books[booksTarget] = { ...booksOf(booksTarget), ...change }; try { storage?.setItem(BOOKS_KEY, JSON.stringify(books)); } catch { /* storage full or off: the boxes still work for this visit */ } };
  async function saveBooks() {
    if (!results.length) return;
    const o = booksOf(booksTarget), xero = booksTarget === 'xero', name = xero ? 'Xero' : 'QuickBooks';
    if (!String(o.account).trim() || (xero && !String(o.tax).trim())) { say(xero ? 'Type the account code and the tax rate’s name as they are in your Xero, then save.' : 'Type the account’s name as it is in your QuickBooks, then save.', true); return; }
    const { writeDelimited } = await import('./conv-data.js'), got = accountingFiles(results, booksTarget, o);
    const why = [...new Set(got.left.map((x) => x.why))].join(', ');
    if (!got.files.length) { say('Nothing to save for ' + name + (why ? ': ' + got.left.length + ' left out (' + why + ').' : '.'), true); return; }
    const { saveAll } = await import('./files.js');
    const file = await saveAll(got.files.map((f) => ({ blob: new Blob([writeDelimited(f.rows, ',', { safe: true })], { type: 'text/csv' }), name: f.name })), booksTarget + '-bills-' + stamp() + '.zip');
    logNote('invoice', 'Saved bills for an accounting package', { for: booksTarget, bills: got.bills, lines: got.lines, files: got.files.length, left: got.left.length });
    say('Saved ' + file.name + ' for ' + name + ': ' + got.bills + (got.bills === 1 ? ' bill, ' : ' bills, ') + got.lines + (got.lines === 1 ? ' line' : ' lines') + (got.files.length > 1 ? ', in ' + got.files.length + ' files to import one after another' : '') + '. ' + (got.gross ? 'Amounts have their tax in them, as no tax code was typed.' : 'Amounts are before tax: pick ' + (xero ? '“Tax Exclusive” when Xero asks.' : '“Exclusive” when QuickBooks asks.'))
      + (got.mixed && !got.gross ? ' ' + got.mixed + (got.mixed === 1 ? ' bill has' : ' bills have') + ' more than one tax rate: set the rate of those lines in ' + name + '.' : '')
      + (got.untaxed && !got.gross ? ' ' + got.untaxed + (got.untaxed === 1 ? ' bill shows' : ' bills show') + ' no tax on the paper, so ' + (got.untaxed === 1 ? 'it has' : 'they have') + ' a tax of 0.' : '') + (got.left.length ? ' ' + got.left.length + ' left out (' + why + ').' : ''));
  }
  function booksRow() {
    const o = booksOf(booksTarget), xero = booksTarget === 'xero';
    const box = (key, label, hint) => { const node = el('input', { type: 'text', autocomplete: 'off', placeholder: hint, 'aria-label': label }); node.value = o[key] || ''; node.addEventListener('input', () => keepBooks({ [key]: node.value.slice(0, 120) })); return el('label', { class: 'invr-books-field' }, el('span', {}, label), node); };
    booksBar.replaceChildren(el('span', { class: 'invr-books-title' }, 'For accounting software'),
      select(ACCOUNTING, booksTarget, (v) => { booksTarget = v; keepBooks({}); booksRow(); }),
      box('account', xero ? 'Account code' : 'Account', xero ? '429' : 'Purchases'),
      box('tax', xero ? 'Tax rate name' : 'Tax code (if you use tax)', xero ? '20% (VAT on Expenses)' : ''),
      el('label', { class: 'invr-books-field' }, el('span', {}, 'Dates'), select([['dmy', 'Day first'], ['mdy', 'Month first']], o.dates, (v) => keepBooks({ dates: v }))),
      button(xero ? 'Save for Xero' : 'Save for QuickBooks', saveBooks, { tip: xero ? 'A CSV in the layout of Xero’s “Import bills”' : 'A CSV for QuickBooks Online’s “Import bills”' }));
  }
  const booksBar = el('div', { class: 'dev-row invr-books' });
  async function addTo(file) {
    try {
      const { readXlsx, writeXlsx } = await import('./conv-data.js');
      const { book: merged, added, skipped } = appendToBook(await readXlsx(new Uint8Array(await file.arrayBuffer())), results);
      saveBlob(new Blob([await writeXlsx(merged)], { type: XLSX }), file.name.replace(/\.xlsx$/i, '') + '-updated.xlsx');
      say('Added ' + added + (added === 1 ? ' invoice' : ' invoices') + ' to a copy of ' + file.name + (skipped ? '; ' + skipped + ' already in it were left out' : '') + '. Your columns and their order are kept; colours and formulas in the old file are not.');
    } catch (error) { say(error.message || 'That Excel file couldn’t be read.', true); }
  }
  function reread() { results = results.map((r) => r.source?.length ? (({ taught, ...rest }) => ({ ...rest, ...readOne(r.source) }))(r) : r); draw(); }

  const select = (options, value, set) => { const node = el('select', {}, options.map(([v, name]) => el('option', { value: v }, name))); node.value = value; node.addEventListener('change', () => set(node.value)); return node; };
  const each = el('input', { type: 'checkbox' });
  const forget = button('Forget what I taught it', () => { memory = forgetAll(storage); forget.hidden = true; say('Forgotten. Invoices are read as they come from now on.'); }, { tip: 'Your corrections to supplier names, customers, currencies and date order' });
  forget.hidden = !memory.suppliers.length;
  each.addEventListener('change', () => { perPage = each.checked; });
  const drop = dropCard(button('Choose invoices', () => chooser.click(), { primary: true }), 'PDFs with text, scans, phone photos and e-invoices (XRechnung, ZUGFeRD, Peppol). Many at once is fine.', { many: true });
  drop.append(chooser, book);
  const bar = el('div', { class: 'dev-row invr-options' },
    el('label', {}, 'Dates like 03/04/2026 ', select([['auto', 'Work it out'], ['dmy', 'Day first'], ['mdy', 'Month first']], order, (v) => { order = v; reread(); })),
    el('label', { class: 'inv-tick' }, each, 'Each page is its own invoice'), ocrLanguagePicker(), forget);
  after.append(el('label', { class: 'invr-layout' }, el('span', {}, 'Excel layout'), select(LAYOUTS, layout, (v) => { layout = v; })),
    el('div', { class: 'dev-row bottom-action' }, button('Save to Excel', saveExcel, { primary: true }), button('Add to my Excel file', () => book.click(), { tip: 'Choose a file saved here before: the new invoices are added under the old ones' }), button('CSV', saveCsv), button('Clear', () => { thumbs.flat().forEach((u) => u && URL.revokeObjectURL(u)); thumbs = []; results = []; draw(); say('Cleared.'); })));
  booksRow();
  after.hidden = true; booksBar.hidden = true;
  onDrop?.((file, files) => add(files?.length ? [...files] : [file]));
  return [drop, bar, status, list, after, booksBar, note('Read by rules, not by an AI: labels are found by their words in English, German, French, Spanish, Italian, Dutch and Portuguese, and the sums are checked against each other. Nothing is uploaded.')];
}
