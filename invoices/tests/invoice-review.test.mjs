// The review list of Invoices to Excel: copies in one batch, where each field
// was read, and what the reader learns from a correction.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readInvoice, rowsFromText, rowsFromItems, rowsFromOcr, supplierKey, sameSupplier, sameInvoice, findCopies, appendToBook, invoiceBooks, INVOICE_COLUMNS, boxOnPage } from '../dist/invoice-read.js';
import { sampleInvoice, normalize, totals, emptyLine } from '../dist/invoice-model.js';
import { invoicePdf } from '../dist/invoice-pdf.js';
import * as libs from './helpers/node-libs.mjs';

const read = (text, options) => readInvoice(text.split('\f').map(rowsFromText), options);
const f = (over) => ({ seller: 'Pine & Co Ltd', sellerTaxId: '', iban: '', number: 'A-1', date: '2026-03-09', total: 100, ...over });
const result = (over, more = {}) => ({ fields: f(over), lines: [], checks: [], flags: {}, status: 'ok', ...more });

test('copies: same supplier and number, whatever the case, spaces or company form', () => {
  assert.equal(supplierKey('Pine & Co Ltd.'), supplierKey('PINE & CO'));
  assert.equal(supplierKey('Müller GmbH'), supplierKey('müller'));
  assert.equal(supplierKey('Ｍüller'), supplierKey('Müller'), 'full-width letters fold');
  assert.equal(supplierKey('Ltd'), 'ltd', 'a name that is only a company form keeps it');
  assert.ok(sameInvoice(f({ number: 'INV-0042' }), f({ seller: 'pine & co', number: 'inv 0042' })));
  assert.ok(sameInvoice(f({ number: '#123' }), f({ number: '123' })));
  assert.ok(!sameInvoice(f({ number: 'A-1' }), f({ number: 'A-2' })));
  assert.ok(!sameInvoice(f({ number: 'A-1' }), f({ number: '' })), 'one with a number and one without are not the same');
  assert.ok(!sameInvoice(f({ seller: 'Oak Ltd' }), f()), 'another supplier');
  assert.ok(!sameInvoice(null, f()) && !sameInvoice(f(), undefined));
});

test('copies: two suppliers with the same name are told apart by tax ID or IBAN', () => {
  assert.ok(!sameSupplier(f({ sellerTaxId: 'GB123456789' }), f({ sellerTaxId: 'GB987654321' })));
  assert.ok(!sameInvoice(f({ iban: 'DE89370400440532013000' }), f({ iban: 'GB29NWBK60161331926819' })));
  assert.ok(sameSupplier(f({ seller: 'Pine', sellerTaxId: 'GB 123 456 789' }), f({ seller: 'Something else', sellerTaxId: 'gb123456789' })), 'the same tax ID is the same supplier, whatever name was read');
  assert.ok(sameSupplier(f({ sellerTaxId: 'GB123456789' }), f()), 'one tax ID missing: the names decide');
});

test('copies: no number, so supplier, date and total must all agree', () => {
  const a = f({ number: '' });
  assert.ok(sameInvoice(a, f({ number: '', total: '100.00' })));
  assert.ok(!sameInvoice(a, f({ number: '', total: 100.01 })));
  assert.ok(!sameInvoice(a, f({ number: '', date: '2026-03-10' })));
  assert.ok(!sameInvoice(f({ number: '', date: '' }), f({ number: '', date: '' })), 'nothing to compare is not a copy');
  assert.ok(!sameInvoice(f({ number: '', total: null }), f({ number: '', total: null })));
  assert.ok(sameInvoice(f({ number: '', total: 0 }), f({ number: '', total: 0 })), 'a zero total still counts');
  assert.ok(sameInvoice(f({ number: '', total: 123456789012.34 }), f({ number: '', total: 123456789012.34 })), 'huge amounts');
  assert.ok(!sameInvoice(f({ number: '', total: -5 }), f({ number: '', total: 5 })), 'a credit is not the invoice');
});

test('copies in one batch: both are marked, empty and failed files never are', () => {
  const list = [result(), result({ number: 'B-7' }), result({ seller: 'PINE & CO' }), result({}, { status: 'empty' }), result({}, { problem: 'could not be opened' }), result({ seller: '株式会社さくら', number: '7' }), result({ seller: '株式会社さくら', number: '7' })];
  assert.deepEqual(findCopies(list), [[2], [], [0], [], [], [6], [5]]);
  assert.deepEqual(findCopies([]), []);
  assert.deepEqual(findCopies(null), []);
  assert.deepEqual(findCopies([result()]), [[]]);
  // 500 invoices with no copy: nothing is flagged, and it stays quick.
  const many = Array.from({ length: 500 }, (_, i) => result({ number: 'N' + i }));
  const t = Date.now();
  assert.ok(findCopies(many).every((c) => !c.length));
  assert.ok(Date.now() - t < 3000);
});

test('adding to a workbook skips copies by the same rule, also within the new batch', () => {
  const a = result({ number: '' }, { file: 'a.pdf' }), b = result({ number: '', total: 100 }, { file: 'b.pdf' }), c = result({ number: '', total: 250 }, { file: 'c.pdf' });
  const [book] = invoiceBooks([a], 'book');
  const out = appendToBook(book, [b, c, c]);
  assert.equal(out.added, 1); assert.equal(out.skipped, 2);
  // Same name, other tax ID: another supplier, so it is added.
  const d = result({ sellerTaxId: 'GB1' }), e = result({ sellerTaxId: 'GB2' });
  const two = appendToBook(invoiceBooks([d], 'book')[0], [e]);
  assert.equal(two.added, 1);
  // A sheet with no seller column compares on the number alone.
  const head = INVOICE_COLUMNS.filter((n) => n !== 'Seller'), row = head.map((n) => n === 'Invoice number' ? 'A-1' : '');
  assert.equal(appendToBook({ sheets: [{ name: 'Invoices', rows: [head, row] }] }, [result({ seller: 'Anyone' })]).skipped, 1);
  // Amounts typed as text in the old sheet still compare.
  const typed = invoiceBooks([a], 'book')[0];
  typed.sheets[0].rows[1][INVOICE_COLUMNS.indexOf('Total')] = '100.00';
  assert.equal(appendToBook(typed, [b]).skipped, 1);
});

// ---------- Where each field was read ----------

async function itemsOf(bytes) {
  const warn = console.log;
  console.log = () => {};
  try {
    const pdfjs = await import('../dist/vendor/pdfjs/pdf.min.mjs');
    pdfjs.GlobalWorkerOptions.workerSrc = new URL('../dist/vendor/pdfjs/pdf.worker.min.mjs', import.meta.url).pathname;
    const doc = await pdfjs.getDocument({ data: new Uint8Array(bytes), isEvalSupported: false, verbosity: 0 }).promise, pages = [];
    for (let n = 1; n <= doc.numPages; n++) { const page = await doc.getPage(n), content = await page.getTextContent(), [, , width, height] = page.view; pages.push({ width, height, items: content.items.filter((i) => 'str' in i).map((i) => ({ str: i.str, x: i.transform[4], y: i.transform[5], size: Math.hypot(i.transform[2], i.transform[3]) || i.height, width: i.width })) }); }
    await doc.destroy();
    return pages;
  } finally { console.log = warn; }
}
// The words whose middle falls inside a box.
const textAt = (pages, box) => pages[box.page].rows.flatMap((r) => r.cells.filter((c) => { const x = (c.x + c.right) / 2, y = (c.y0 + c.y1) / 2; return x >= box.x0 - 0.01 && x <= box.x1 + 0.01 && y >= box.y0 - 0.01 && y <= box.y1 + 0.01; }).map((c) => c.text)).join(' ');

const PLAIN = `
Brightside Studio LLC                                   INVOICE
48 Harbor Street                           Invoice No:    INV-0042
Portland, OR 97204                         Invoice Date:  03/09/2026
IBAN DE89 3704 0044 0532 0130 00           Due Date:      04/08/2026
Bill To:
Northwind Traders Inc.

Description                      Qty      Unit Price        Amount
Website redesign                   1       $4,200.00     $4,200.00
Copywriting                       12          $85.00     $1,020.00

                                           Subtotal      $5,220.00
                                           Tax           $0.00
                                           Total         $5,220.00
`;

test('where: every field read from a text page points at the words it came from', () => {
  const pages = PLAIN.split('\f').map(rowsFromText), r = readInvoice(pages);
  const w = r.where;
  assert.equal(textAt(pages, w.number), 'INV-0042');
  assert.equal(textAt(pages, w.date), '03/09/2026');
  assert.equal(textAt(pages, w.due), '04/08/2026');
  assert.equal(textAt(pages, w.seller), 'Brightside Studio LLC');
  assert.equal(textAt(pages, w.buyer), 'Northwind Traders Inc.');
  assert.equal(textAt(pages, w.total), '$5,220.00');
  assert.equal(textAt(pages, w.subtotal), '$5,220.00');
  assert.match(textAt(pages, w.iban), /DE89/);
  assert.match(textAt(pages, w.currency), /\$/);
  assert.equal(w.lines.length, r.lines.length);
  assert.equal(textAt(pages, w.lines[1]), 'Copywriting 12 $85.00 $1,020.00');
  // Nothing that was not read has a place.
  assert.equal(w.po, undefined);
  for (const [k, box] of Object.entries(w)) if (k !== 'lines') assert.ok(r.fields[k] !== '' && r.fields[k] !== null, k);
});

test('where: a value worked out from others has no place, and an empty page has none at all', () => {
  const r = readInvoice(['Shop Ltd\nInvoice no: 7\nDescription  Qty  Price  Amount\nTea  1  2.00  2.00\nCake  1  3.00  3.00\nTotal  5.00'].map(rowsFromText));
  assert.equal(r.fields.subtotal, 5); assert.equal(r.flags.subtotal, 'worked out');
  assert.equal(r.where.subtotal, undefined);
  assert.ok(r.where.total);
  assert.deepEqual(readInvoice([]).where, { lines: [] });
  assert.deepEqual(readInvoice(null).where, { lines: [] });
  const one = readInvoice(['Total 9.99'].map(rowsFromText));
  assert.ok(one.where.total);
  assert.equal(one.where.lines.length, 0);
});

test('where: a 500-line pasted invoice keeps a place for every line', () => {
  const rows = ['Big Supplies Ltd', 'Invoice no: B-500', 'Description  Qty  Price  Amount'];
  let sum = 0;
  for (let i = 1; i <= 500; i++) { rows.push('Item ' + i + '  1  ' + (i % 7 + 1) + '.00  ' + (i % 7 + 1) + '.00'); sum += i % 7 + 1; }
  rows.push('Total  ' + sum + '.00');
  const pages = [rowsFromText(rows.join('\n'))], t = Date.now(), r = readInvoice(pages);
  assert.ok(Date.now() - t < 5000);
  assert.equal(r.lines.length, 500);
  assert.equal(r.where.lines.length, 500);
  assert.ok(r.where.lines.every((b, i) => b && textAt(pages, b).startsWith('Item ' + (i + 1) + ' ')));
});

test('where: lines over four PDF pages point at their own page, and boxes land on the page picture', async () => {
  const D = new Date(2026, 2, 9), inv = sampleInvoice(D);
  inv.settings.template = 'compact';
  inv.lines = Array.from({ length: 63 }, (_, i) => ({ ...emptyLine(), description: 'Part number ' + (i + 1) + (i % 9 === 0 ? ' with a much longer description that has to wrap onto a second line in the table to fit the column' : ''), quantity: 1, rate: 10 + i }));
  const safe = normalize(inv, D), { bytes, pages: count } = await invoicePdf(safe, libs);
  assert.ok(count >= 3);
  const raw = await itemsOf(bytes), pages = raw.map((p) => rowsFromItems(p.items, p));
  const r = readInvoice(pages);
  assert.equal(r.lines.length, 63);
  assert.ok(new Set(r.where.lines.map((b) => b.page)).size >= 3, 'lines on several pages');
  r.where.lines.forEach((b, i) => {
    assert.equal(b.page, r.lines[i].page - 1, 'line ' + (i + 1));
    assert.match(textAt(pages, b), new RegExp('^Part number ' + (i + 1) + ' '), 'line ' + (i + 1));
    const spot = boxOnPage(b, pages[b.page].frame);
    assert.ok(spot && spot.left >= 0 && spot.top >= 0 && spot.left + spot.width <= 1 && spot.top + spot.height <= 1);
  });
  // The wrapped description is one box over both of its rows.
  assert.ok(r.where.lines[9].y1 - r.where.lines[9].y0 > (r.where.lines[10].y1 - r.where.lines[10].y0) * 1.5);
  assert.equal(r.where.total.page, count - 1, 'the total is on the last page');
  // The number sits top right on the first page.
  const n = boxOnPage(r.where.number, pages[0].frame);
  assert.ok(n.left > 0.5 && n.top < 0.25, JSON.stringify(n));
  assert.equal(textAt(pages, r.where.number), 'INV-0042');
});

test('where: a scan keeps the boxes of its words, in picture pixels', () => {
  const word = (text, x0, y0, w = 60) => ({ text, x0, y0, x1: x0 + w, y1: y0 + 20 });
  const lines = [[word('Acme', 50, 40), word('Ltd', 115, 40, 30)], [word('Invoice', 50, 100), word('No:', 115, 100, 30), word('A-77', 400, 100)], [word('Total', 50, 300), word('12.50', 400, 300)]].map((words) => ({ words }));
  const pages = [rowsFromOcr(lines, { width: 1000, height: 1400 })], r = readInvoice(pages);
  assert.equal(r.fields.number, 'A-77');
  assert.deepEqual(r.where.number, { page: 0, x0: 400, y0: 100, x1: 460, y1: 120 });
  const spot = boxOnPage(r.where.number, pages[0].frame), close = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, a + ' ~ ' + b);
  close(spot.left, 0.4); close(spot.top, 100 / 1400); close(spot.width, 0.06); close(spot.height, 20 / 1400);
  assert.deepEqual(pages[0].frame, { x0: 0, y0: 0, x1: 1000, y1: 1400 });
});

test('boxes outside the page are clipped, and nonsense gives nothing', () => {
  const frame = { x0: 0, y0: 0, x1: 100, y1: 200 };
  const clipped = boxOnPage({ x0: -10, y0: 180, x1: 50, y1: 260 }, frame);
  assert.equal(clipped.left, 0); assert.equal(clipped.top, 0.9); assert.equal(clipped.width, 0.5); assert.ok(Math.abs(clipped.height - 0.1) < 1e-9);
  assert.equal(boxOnPage({ x0: 200, y0: 0, x1: 300, y1: 10 }, frame), null);
  assert.equal(boxOnPage(null, frame), null);
  assert.equal(boxOnPage({ x0: 0, y0: 0, x1: 1, y1: 1 }, null), null);
  assert.equal(boxOnPage({ x0: NaN, y0: 0, x1: 1, y1: 1 }, frame), null);
  assert.equal(boxOnPage({ x0: 0, y0: 0, x1: 1, y1: 1 }, { x0: 0, y0: 0, x1: 0, y1: 0 }), null);
});

// ---------- Learning from corrections ----------
import { MEMORY_KEY, MEMORY_CAP, fingerprint, recall, learn, applyMemory, loadMemory, saveMemory, forgetAll } from '../dist/invoice-learn.js';

// A stand-in for localStorage that can be broken on purpose.
function store({ full = false, locked = false } = {}) {
  const data = new Map();
  return {
    data,
    getItem: (k) => { if (locked) throw new Error('SecurityError'); return data.has(k) ? data.get(k) : null; },
    setItem: (k, v) => { if (locked) throw new Error('SecurityError'); if (full) { const e = new Error('quota'); e.name = 'QuotaExceededError'; throw e; } data.set(k, String(v)); },
    removeItem: (k) => { if (locked) throw new Error('SecurityError'); data.delete(k); },
  };
}

const AMBIGUOUS = `
Hilltop Bakery
Invoice no: HB-19
Date: 03/04/2026
Description  Qty  Price  Amount
Bread  2  3.50  7.00
Total  7.00
`;
const readText = (text, options) => readInvoice(text.split('\f').map(rowsFromText), options);
const raw = (r) => ({ fields: { ...r.fields }, alt: r.alt, order: r.order });

test('learn: a corrected supplier name, customer and currency come back next time, marked', () => {
  const first = readText(AMBIGUOUS);
  assert.equal(first.fields.seller, 'Hilltop Bakery');
  const { memory, learned } = learn(null, raw(first), { ...first.fields, seller: 'Hilltop Bakery & Café', buyer: 'Me Ltd', currency: 'EUR' });
  assert.deepEqual(learned.sort(), ['buyer', 'currency', 'seller']);
  const again = applyMemory(memory, readText(AMBIGUOUS));
  assert.equal(again.fields.seller, 'Hilltop Bakery & Café');
  assert.equal(again.fields.buyer, 'Me Ltd');
  assert.equal(again.fields.currency, 'EUR');
  assert.deepEqual(again.taught, { seller: true, buyer: true, currency: true });
  assert.equal(again.where.seller, undefined, 'a taught value was not read from the page');
  // Another supplier is left alone.
  const other = applyMemory(memory, readText(AMBIGUOUS.replace('Hilltop Bakery', 'Valley Mill')));
  assert.equal(other.taught, undefined);
  assert.equal(other.fields.seller, 'Valley Mill');
});

test('learn: putting 03/04 the other way round teaches the date order for that supplier', () => {
  const first = readText(AMBIGUOUS);
  assert.equal(first.fields.date, '2026-04-03');
  assert.equal(first.alt.date, '2026-03-04');
  const { memory, learned } = learn(null, raw(first), { ...first.fields, date: '2026-03-04' });
  assert.deepEqual(learned, ['dates']);
  const next = readText(AMBIGUOUS.replace('03/04/2026', '05/06/2026'));
  const again = applyMemory(memory, next, (order) => readText(AMBIGUOUS.replace('03/04/2026', '05/06/2026'), { dates: order }));
  assert.equal(again.fields.date, '2026-05-06');
  assert.ok(again.taught.date);
  assert.notEqual(again.flags.date, 'day or month first?');
  // Without a way to read again, nothing breaks.
  assert.equal(applyMemory(memory, next).fields.date, '2026-06-05');
  // A date typed to something else entirely teaches nothing.
  assert.deepEqual(learn(null, raw(first), { ...first.fields, date: '2026-12-31' }).learned, []);
});

test('learn: never keeps amounts, invoice numbers, dates or the supplier’s own words as keys', () => {
  const first = readText(AMBIGUOUS);
  const { memory } = learn(null, raw(first), { ...first.fields, seller: 'Hilltop', total: 999, number: 'X-1', buyer: 'HB-19' });
  const saved = store();
  saveMemory(saved, memory);
  const json = saved.data.get(MEMORY_KEY);
  assert.ok(!/HB-19|X-1|999|7\.00|2026|Hilltop Bakery|hilltopbakery/i.test(json), json);
  assert.match(json, /"seller":"Hilltop"/);
  assert.ok(!JSON.parse(json).suppliers[0].taught.buyer, 'the invoice number typed as the customer is not kept');
});

test('learn: two suppliers with the same name but different tax IDs are kept apart', () => {
  const a = { fields: { seller: 'Smith Ltd', sellerTaxId: 'GB111111111', iban: '' } }, b = { fields: { seller: 'Smith Ltd', sellerTaxId: 'GB222222222', iban: '' } };
  let { memory } = learn(null, a, { seller: 'Smith Plumbing' });
  ({ memory } = learn(memory, b, { seller: 'Smith Bakery' }));
  assert.equal(memory.suppliers.length, 2);
  assert.equal(recall(memory, a.fields).taught.seller, 'Smith Plumbing');
  assert.equal(recall(memory, b.fields).taught.seller, 'Smith Bakery');
  assert.equal(recall(memory, { seller: 'Smith Ltd', sellerTaxId: 'GB333333333' }), null, 'a third Smith is nobody we know');
  assert.equal(recall(memory, { seller: 'Smith Ltd' }).taught.seller, 'Smith Bakery', 'no tax ID on the paper: the latest Smith');
  // The same IBAN finds the supplier even when the name came out differently.
  const c = { fields: { seller: 'Garbled', iban: 'DE89370400440532013000' } };
  ({ memory } = learn(memory, c, { seller: 'Real Name GmbH' }));
  assert.equal(recall(memory, { seller: 'Something else', iban: 'DE89 3704 0044 0532 0130 00' }).taught.seller, 'Real Name GmbH');
  // A correction to the same supplier updates its entry rather than adding one.
  ({ memory } = learn(memory, a, { seller: 'Smith Plumbing & Heating' }));
  assert.equal(memory.suppliers.length, 3);
  assert.equal(recall(memory, a.fields).taught.seller, 'Smith Plumbing & Heating');
});

test('learn: non-Latin names, and nothing to know a supplier by', () => {
  const r = { fields: { seller: '株式会社さくら', number: '1' } };
  const { memory } = learn(null, r, { seller: 'さくら商事' });
  assert.equal(recall(memory, { seller: '株式会社さくら' }).taught.seller, 'さくら商事');
  assert.equal(fingerprint({ seller: '' }), null);
  assert.deepEqual(learn(null, { fields: { seller: '' } }, { seller: 'Someone' }).learned, []);
  assert.equal(applyMemory(memory, readInvoice([])).fields.seller, '');
});

test('the store is capped, keeps the latest, and survives broken, full or locked storage', () => {
  let memory = null;
  for (let i = 0; i < MEMORY_CAP + 30; i++) ({ memory } = learn(memory, { fields: { seller: 'Supplier ' + i } }, { seller: 'Fixed ' + i }));
  assert.equal(memory.suppliers.length, MEMORY_CAP);
  assert.equal(recall(memory, { seller: 'Supplier ' + (MEMORY_CAP + 29) }).taught.seller, 'Fixed ' + (MEMORY_CAP + 29));
  assert.equal(recall(memory, { seller: 'Supplier 0' }), null, 'the oldest went first');
  const s = store();
  assert.ok(saveMemory(s, memory));
  const back = loadMemory(s);
  assert.equal(back.suppliers.length, MEMORY_CAP);
  assert.equal(recall(back, { seller: 'Supplier 100' }).taught.seller, 'Fixed 100');
  // Broken JSON, the wrong shape, junk entries: start fresh, quietly, and clear the bad value.
  for (const bad of ['{nope', 'null', '[]', '{"suppliers":5}', '"text"']) {
    const b = store(); b.data.set(MEMORY_KEY, bad);
    assert.deepEqual(loadMemory(b).suppliers, [], bad);
  }
  const junk = store(); junk.data.set(MEMORY_KEY, JSON.stringify({ suppliers: [null, 5, { keys: { name: '<script>' }, taught: { seller: 'x' } }, { keys: { name: 'ab.cd' }, taught: { seller: 'Kept', currency: 'XXX', dates: 'ymd', total: 5 } }] }));
  const kept = loadMemory(junk);
  assert.equal(kept.suppliers.length, 1);
  assert.deepEqual(kept.suppliers[0].taught, { seller: 'Kept' });
  const broken = store(); broken.data.set(MEMORY_KEY, '{nope');
  loadMemory(broken);
  assert.equal(broken.data.has(MEMORY_KEY), false);
  // Full or locked storage: saving says no, loading gives an empty memory, nothing throws.
  assert.equal(saveMemory(store({ full: true }), memory), false);
  assert.deepEqual(loadMemory(store({ locked: true })).suppliers, []);
  assert.deepEqual(loadMemory(undefined).suppliers, []);
  assert.doesNotThrow(() => forgetAll(store({ locked: true })));
  const f = store(); saveMemory(f, memory); assert.deepEqual(forgetAll(f).suppliers, []); assert.equal(f.data.has(MEMORY_KEY), false);
});

// ---------- Who it is from and for, with no labels ----------
const who = (text) => { const r = readInvoice([rowsFromText(text)]); return [r.fields.seller, r.fields.buyer, r.flags.seller || '', r.flags.buyer || '']; };

test('who: the sender line over a letter window names the seller, and the address under it the customer', () => {
  const r = who(`
Lindenhof GmbH - Am Markt 3 - 10115 Berlin
Kranich & Sohn KG
Gartenweg 12
20095 Hamburg

Rechnungsnr.   R-2026-17
Beschreibung                Menge     Betrag
Beratung                        1     500,00
Gesamtbetrag                          500,00
`);
  assert.deepEqual(r.slice(0, 2), ['Lindenhof GmbH', 'Kranich & Sohn KG']);
  assert.equal(r[3], 'guess');
});

test('who: two address blocks and no labels: the first is the seller, the next the customer', () => {
  const r = who(`
Azul Ceramics                                   Harbour Cafe
12 Clay Street                                  4 Quay Road
Lisbon 1100-001                                 Porto 4000-100

Invoice no: AC-88
Description          Qty    Price    Amount
Mugs                  10     4.00     40.00
Total                                 40.00
`);
  assert.deepEqual(r, ['Azul Ceramics', 'Harbour Cafe', 'guess', 'guess']);
});

test('who: the legal line at the foot names the seller; the one address at the top is then the customer', () => {
  const foot = (legal, name = '') => who(`
MARTIN ATELIER
Paul Martin
5 rue des Lilas
75011 Paris

Facture n° F-301
Désignation          Montant HT
Logo                     300,00
Total TTC                360,00
${name}
${legal}
`);
  assert.deepEqual(foot('Pixel Ouest SARL au capital de 5 000 € - RCS Rennes 123 456 789').slice(0, 2), ['Pixel Ouest SARL', 'MARTIN ATELIER']);
  assert.deepEqual(foot('Siège social : 2 quai Duguay - 35000 Rennes - Siret 12345678900011', 'PIXEL OUEST').slice(0, 2), ['PIXEL OUEST', 'MARTIN ATELIER']);
  // A town in capitals or a sentence above the legal line is not a name; a firm word is needed, or capitals alone.
  assert.notEqual(foot('Registered office: 1 Main St', 'Thank you for your order.')[0], 'Thank you for your order.');
  assert.deepEqual(foot('Regd. office: Oak Leaf Trading Private Limited, 4 Hill Road, Pune').slice(0, 1), ['Oak Leaf Trading Private Limited']);
});

test('who: Attn and c/o are taken off the customer, a guest name is the customer, and a delivery address is neither', () => {
  assert.equal(who('Rocket Hosting Inc\nInvoice no: 5\nBill to:\nATTN: Moon Labs Limited\n1 Crater Way\nTotal  9.00')[1], 'Moon Labs Limited');
  assert.equal(who('Rocket Hosting Inc\nInvoice no: 5\nBill to:\nAttn:\nTotal  9.00')[1], 'Attn:', 'nothing after Attn: keep what is there');
  assert.equal(who('Sea View Hotel Ltd\nGuest Name: Priya Raman\nReceipt no: 77\nTotal  120.00')[1], 'Priya Raman');
  const r = who(`
Invoice address               Delivery address
Strategic Corp                Warehouse Nine
1 Long Road                   9 Dock Street
3500 Utrecht                  3500 Utrecht
Invoice no: X-1
Total  10.00`);
  assert.equal(r[1], 'Strategic Corp');
  assert.notEqual(r[0], 'Warehouse Nine');
});

test('who: labels still win, and a page with nothing like a name gives nothing rather than a code', () => {
  assert.deepEqual(who('From: Pine Studio\n12 Elm St\nBill to: Oak Ltd\n4 Ash Rd\nInvoice no: 9\nTotal 5.00').slice(0, 2), ['Pine Studio', 'Oak Ltd']);
  const r = who('Kopie factuur\nKlant    Order    Factuur\nSCONL0303006280999    SCONL000000444    VF100519\nTotal 5.00');
  assert.equal(r[0], '');
  assert.equal(r[2], 'missing');
  // Non-Latin names.
  assert.deepEqual(who('株式会社さくら商事\n東京都港区1-2-3\n〒105-0001\n\n請求書番号: 55\nTotal 1000').slice(0, 1), ['株式会社さくら商事']);
  assert.deepEqual(who('ООО Ромашка - ул. Ленина 5 - 101000 Москва\nИП Иванов\nул. Мира 7\n190000 Санкт-Петербург\nTotal 10.00').slice(0, 2), ['ООО Ромашка', 'ИП Иванов']);
});
