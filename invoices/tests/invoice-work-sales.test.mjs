// Fields of your own, time and costs, and the sales files for Xero and QuickBooks.
import test from 'node:test';
import assert from 'node:assert/strict';
import { normalize, emptyInvoice, emptyLine, totals } from '../dist/invoice-model.js';
import { cleanOwn, findOwn, nameTaken, MAX_OWN } from '../dist/own-fields.js';
import { readBooks, cleanColumns, pickable } from '../dist/formats.js';
import { cleanEntry, minutesFrom, clock, hoursOf, toBill, groupWork, linesFrom, worth, isBilled, workSheet, ranFor, cleanTimer } from '../dist/work-log.js';
import { saleItems, salesFiles, salesOf, taxLabels, XERO_SALES_COLUMNS } from '../dist/sales-files.js';
import { periodOf } from '../dist/books-out.js';
import { openLibrary } from '../dist/library.js';

// ---------- Your own fields ----------
const page = (...rows) => ({ rows: rows.map((cells, i) => ({ y: 40 + i * 14, size: 9, cells: cells.map(([x, text]) => ({ x, text, right: x + text.length * 4.5 })) })) });
const found = (name, words, ...rows) => findOwn([page(...rows)], cleanOwn([{ name, words }])).extra[name];

test('own fields: beside the label, under it, in the same cell, in a row of headings', () => {
  assert.equal(found('Project', '', [[40, 'Project'], [140, 'Blue Harbour']]), 'Blue Harbour');
  assert.equal(found('Project', '', [[40, 'Project: Blue Harbour'], [300, 'Page 1']]), 'Blue Harbour');
  assert.equal(found('Project', '', [[40, 'Project']], [[40, 'Blue Harbour']]), 'Blue Harbour');
  assert.equal(found('Project', '', [[40, 'Project'], [140, 'Terms']], [[40, 'Blue Harbour'], [140, '30 days']]), 'Blue Harbour');
  assert.equal(found('Project', 'Job, Site no.', [[40, 'JOB:'], [140, '4711']]), '4711');
  assert.equal(found('Meter', 'Zählernummer', [[40, 'ZÄHLERNUMMER: 0045-9']]), '0045-9');
  assert.equal(found('Project', '', [[40, 'Projects are billed monthly']]), '', 'part of a longer word');
  assert.equal(found('Project', '', [[40, 'Thanks for the project we did']]), '', 'a word in a sentence');
  assert.equal(found('Project', '', [[40, 'Nothing here']]), '');
  assert.deepEqual(findOwn([], []), { extra: {}, where: {} }); assert.deepEqual(findOwn(null, [{ name: 'A' }]).extra, { A: '' });
});

test('own fields: names are kept apart and cannot be the ones every bill has', () => {
  assert.ok(nameTaken('total') && nameTaken(' Invoice Number ') || nameTaken('Total'));
  assert.deepEqual(cleanOwn([{ name: 'Project' }, { name: 'PROJECT' }, { name: '' }, null, { name: 'Total' }]), [{ name: 'Project', words: '' }]);
  assert.equal(cleanOwn(Array.from({ length: 40 }, (_, i) => ({ name: 'F' + i }))).length, MAX_OWN);
  assert.deepEqual(cleanOwn('x'), []);
});

test('own fields: a column of their own in Excel', () => {
  const bill = { file: 'a.pdf', status: 'ok', fields: { seller: 'Nordwind', number: '1', date: '2026-05-01', currency: 'EUR', total: 10 }, lines: [], extra: { Project: 'Blue Harbour' } }, own = ['Project'];
  const columns = cleanColumns([{ key: 'Seller', name: 'Seller' }, { key: 'x:Project', name: 'Project' }, { key: 'x:Gone', name: 'Gone' }], own);
  assert.deepEqual(columns.map((c) => c.key), ['Seller', 'x:Project']); assert.ok(pickable(own).includes('x:Project'));
  const rows = readBooks([bill], { columns })[0].sheets[0].rows.map((r) => r.map((c) => c?.v ?? c));
  assert.deepEqual(rows.slice(0, 2), [['Seller', 'Project'], ['Nordwind', 'Blue Harbour']]);
});

// ---------- Time, costs and trips ----------
const entry = (o) => cleanEntry({ kind: 'time', date: '2026-05-01', client: 'Bakery', what: 'Site visit', minutes: 90, rate: 80, currency: 'USD', ...o });

test('time: typed every way people type it', () => {
  for (const [text, want] of [['1:30', 90], ['1.5', 90], ['1,5', 90], ['90 min', 90], ['1h 30m', 90], ['1h30', 90], ['1 hr', 60], ['.25', 15], ['0:05', 5], ['2 Stunden', 120], ['24', 1440]]) assert.equal(minutesFrom(text), want, text);
  for (const text of ['', 'abc', '-1', '1:75', '1:30:00', '99999', null]) assert.equal(minutesFrom(text), null, String(text));
  assert.equal(clock(90), '1:30'); assert.equal(clock(5), '0:05'); assert.equal(hoursOf(61, 15), 1.25); assert.equal(hoursOf(60, 15), 1); assert.equal(hoursOf(20), 0.33);
});

test('time: broken entries are dropped or made safe', () => {
  assert.equal(cleanEntry(null), null); assert.equal(cleanEntry({ kind: 'x', date: '2026-05-01' }), null); assert.equal(entry({ date: '2026-02-99' }), null);
  const e = entry({ minutes: -5, rate: 'NaN', currency: '??', what: 'x'.repeat(900) }); assert.equal(e.minutes, 0); assert.equal(e.rate, 0); assert.equal(e.what.length, 500);
  assert.equal(cleanTimer({ start: 'x' }), null); assert.equal(ranFor({ start: 5000 }, 1000), 0, 'the clock was set back');
});

test('time: what is on the invoice is what the list said, to the cent', () => {
  let seed = 7; const r = (n) => (seed = seed * 48271 % 2147483647) % n;
  for (let i = 0; i < 1500; i++) {
    const step = [0, 6, 15, 30, 60][r(5)], currency = ['USD', 'JPY', 'KWD', 'EUR'][r(4)], list = Array.from({ length: 1 + r(6) }, () => entry({ kind: ['time', 'cost', 'trip'][r(3)], minutes: r(700), distance: r(40000) / 100, rate: r(20000) / 100, currency }));
    const lines = linesFrom(list, { step }), t = totals(normalize({ ...emptyInvoice(new Date(2026, 4, 1)), currency, lines, taxes: [] }));
    assert.equal(t.total, list.reduce((n, e) => n + worth(e, step), 0), JSON.stringify(list));
  }
});

test('time: the same work added up, different prices kept apart', () => {
  const list = [entry({}), entry({ date: '2026-05-04', minutes: 30 }), entry({ rate: 100 }), entry({ kind: 'trip', what: 'To site', distance: 12.5, unit: 'mi', rate: 0.7 })], lines = linesFrom(list, { join: true, dates: 'iso' });
  assert.deepEqual(lines.map((l) => [l.description, l.quantity, l.unit, l.rate]), [['Site visit', 2, 'hours', 80], ['Site visit', 1.5, 'hours', 100], ['To site', 12.5, 'mi', 0.7]]);
  assert.match(lines[0].details, /2026-05-01.*2026-05-04/);
});

test('time: billed once, and free again when the invoice is deleted or cancelled', async () => {
  const docs = new Map([['d1', { state: 'draft', invoice: { number: 'INV-1' } }]]), e = entry({ invoiced: 'd1' });
  assert.ok(isBilled(e, docs)); assert.equal(toBill([e], docs).length, 0);
  docs.get('d1').state = 'void'; assert.equal(toBill([e], docs).length, 1); docs.delete('d1'); assert.equal(toBill([e], docs).length, 1);
  assert.equal(toBill([entry({ bill: false })], docs).length, 0); assert.equal(toBill([entry({ client: ' bakery ' })], docs, 'Bakery').length, 1);
  assert.equal(groupWork([entry({}), entry({ client: 'BAKERY' }), entry({ currency: 'EUR' })]).length, 2);
});

test('time: in the backup, and brought back once', async () => {
  const lib = await openLibrary();
  await lib.put('entries', entry({ id: 'e1' })); const copy = JSON.parse(JSON.stringify(lib.backup()));
  assert.equal(copy.entries.length, 1); await lib.remove('entries', 'e1'); await lib.restore(copy); await lib.restore(copy); assert.equal(lib.entries.size, 1);
});

test('time: the sheet adds up', () => {
  const book = workSheet([entry({}), entry({ kind: 'trip', distance: 10, rate: 0.7 }), entry({ kind: 'cost', rate: 12.5 })], new Map()), rows = book.sheets[0].rows;
  assert.equal(rows.length, 5); assert.equal(rows[4][8].v, 139.5); assert.equal(rows[4][4].v, 1.5); assert.match(rows[1][8].f, /E2\*H2/);
});

// ---------- Sales files ----------
const sale = (o = {}, state = 'sent') => ({ id: 'x', state, invoice: normalize({ ...emptyInvoice(new Date(2026, 4, 1)), number: 'INV-1', date: '2026-05-01', due: '2026-05-31', currency: 'GBP', to: { name: 'Bakery' }, taxes: [{ id: 'v', name: 'VAT', rate: 20 }], lines: [{ ...emptyLine(), description: 'Work', quantity: 3, rate: 33.33 }], ...o }) });
const sums = (rows, xero = true) => rows.slice(1).reduce((n, r) => n + (xero ? Math.round(r[17] * r[18] * 100) / 100 + Number(r[22]) : Number(r[7]) + Number(r[9] || 0)), 0);

test('sales: 3,000 invoices of every kind add up to their totals', () => {
  let seed = 11; const r = (n) => (seed = seed * 48271 % 2147483647) % n;
  for (let i = 0; i < 3000; i++) {
    const lines = Array.from({ length: 1 + r(5) }, () => ({ ...emptyLine(), description: 'A', quantity: [1, 2, 3, 0.33, 7.5, 1000][r(6)], rate: (r(40000) - (r(9) ? 0 : 20000)) / [100, 100, 10000][r(3)], discount: r(3) ? 0 : r(50), discountType: r(2) ? 'amount' : 'percent', tax: [null, 'none', 'v', 'w'][r(4)] }));
    const doc = sale({ lines, currency: ['GBP', 'JPY', 'KWD'][r(3)], taxes: [{ id: 'v', name: 'GST', rate: 5 }, { id: 'w', name: 'QST', rate: 9.975, compound: !r(3) }], taxMode: r(3) ? 'exclusive' : 'inclusive', discount: r(4) ? 0 : r(30), discountType: r(2) ? 'percent' : 'amount', shipping: r(3) ? 0 : r(3000) / 100, shippingTaxed: !r(2), roundTo: r(5) ? 0 : 1, reverseCharge: !r(12) });
    const t = totals(doc.invoice), unit = 10 ** t.decimals;
    for (const negative of [true, false]) {
      const items = saleItems(doc.invoice, { negative }); if (!items.length) { assert.ok(t.total === 0); continue; }
      assert.equal(items.reduce((n, x) => n + x.amount + x.tax, 0), t.total + 0); assert.equal(items.reduce((n, x) => n + x.tax, 0), t.tax + 0);
      for (const x of items) assert.equal(Math.round(Math.round(x.quantity * x.rate * unit * 1e6) / 1e6), x.amount, JSON.stringify(x));
    }
  }
});

test('sales: the Xero file', () => {
  const docs = [sale({ to: { name: '=HYPERLINK("x")', email: 'a@b.c' }, lines: [{ ...emptyLine(), description: 'Work\nmore', quantity: 3, rate: 33.33 }, { ...emptyLine(), description: 'Books', quantity: 1, rate: 10, tax: 'none' }] }), sale({ number: 'CN-1', kind: 'credit' }), sale({ number: 'INV-1' }), sale({ number: 'INV-3', to: { name: '' } })];
  assert.deepEqual(taxLabels(docs), ['VAT 20%', 'No tax']);
  const got = salesFiles(docs, 'xero', { account: '200', taxes: { 'VAT 20%': '20% (VAT on Income)', 'No tax': 'No VAT' }, dates: 'dmy' }), [head, a, b, c] = got.files[0].rows;
  assert.deepEqual(head, XERO_SALES_COLUMNS); assert.equal(head.length, 29); for (const row of got.files[0].rows) assert.equal(row.length, 29);
  assert.equal(a[0], 'HYPERLINK("x")'); assert.deepEqual([a[12], a[13], a[16], a[17], a[18], a[20], a[21], a[22]], ['01/05/2026', '31/05/2026', 'Work more', '3', '33.33', '200', '20% (VAT on Income)', '20.00']); assert.equal(b[21], 'No VAT');
  assert.equal(c[18], '-33.33'); assert.equal(c[22], '-20.00');
  assert.deepEqual(got.left.map((x) => x.why), ['a number used twice', 'no customer name']);
});

test('sales: the QuickBooks file has nothing below zero and shows tax when no code is used', () => {
  const docs = [sale({ lines: [{ ...emptyLine(), description: 'Work', quantity: 1, rate: 100 }, { ...emptyLine(), description: 'Deposit back', quantity: 1, rate: -30 }] }), sale({ number: 'CN-1', kind: 'credit' }), sale({ number: 'INV-2', lines: [{ ...emptyLine(), description: 'Refund', quantity: 1, rate: -30 }] })];
  const got = salesFiles(docs, 'quickbooks', { taxes: {}, dates: 'mdy' }), rows = got.files[0].rows;
  assert.equal(got.sales, 1); assert.equal(got.split, true); assert.deepEqual(rows.slice(1).map((r) => [r[4], r[7]]), [['Invoice INV-1', '70.00'], ['Sales tax', '14.00']]); assert.equal(rows[1][2], '05/01/2026');
  const coded = salesFiles([docs[0]], 'quickbooks', { taxes: { 'VAT 20%': '20.0% S' } }); assert.equal(sums(coded.files[0].rows, false), 84);
});

test('sales: long lists are cut between invoices, never inside one', () => {
  const many = Array.from({ length: 250 }, (_, i) => sale({ number: 'INV-' + (i + 1), lines: Array.from({ length: 7 }, () => ({ ...emptyLine(), description: 'A', quantity: 1, rate: 1 })) }));
  const xero = salesFiles(many, 'xero', {}), qb = salesFiles(many, 'quickbooks', { taxes: { a: 'x' } });
  for (const f of xero.files) assert.ok(f.rows.length <= 501); for (const f of qb.files) assert.ok(new Set(f.rows.slice(1).map((r) => r[0])).size <= 100);
  const where = new Map(); xero.files.forEach((f, i) => f.rows.slice(1).forEach((r) => { assert.ok(!where.has(r[10]) || where.get(r[10]) === i); where.set(r[10], i); })); assert.equal(where.size, 250);
});

test('sales: only what was sent, in the period', () => {
  const docs = [sale(), sale({ number: 'INV-2' }, 'draft'), sale({ number: 'INV-3' }, 'void'), sale({ number: 'Q', kind: 'quote' }), sale({ number: 'INV-4', date: '2026-04-30' })];
  assert.deepEqual(salesOf(docs, '2026-05-10', { from: '2026-05-01', to: '2026-05-31' }).map((d) => d.invoice.number), ['INV-1']);
  assert.deepEqual(periodOf('last', '2026-01-15'), { from: '2025-12-01', to: '2025-12-31' }); assert.deepEqual(periodOf('quarter', '2026-02-28'), { from: '2025-11-01', to: '2026-01-31' }); assert.equal(periodOf('last', '2024-03-31').to, '2024-02-29');
});
