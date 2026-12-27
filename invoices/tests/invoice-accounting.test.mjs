import test from 'node:test';
import assert from 'node:assert/strict';
import { accountingFiles, billItems, XERO_BILL_COLUMNS, quickbooksBillColumns, ACCOUNTING } from '../dist/invoice-read.js';
import { writeDelimited } from '../dist/conv-data.js';

const bill = (fields = {}, lines = [{ description: 'Hosting', quantity: 2, rate: 50, amount: 100 }]) => ({
  file: 'a.pdf',
  fields: { kind: 'Invoice', number: 'INV-1', date: '2026-03-04', due: '2026-04-03', seller: 'Acme Ltd', email: '', currency: 'GBP', subtotal: 100, discount: null, shipping: null, tax: 20, taxRate: 20, total: 120, ...fields },
  lines,
});
const cents = (n) => Math.round(n * 100);
const col = (rows, name) => { const at = rows[0].indexOf(name); assert.ok(at >= 0, 'no column ' + name); return rows.slice(1).map((r) => r[at]); };
const sum = (list) => list.reduce((n, x) => n + cents(Number(x || 0)), 0);

test('Xero: the template’s own headings, in its order', () => {
  // Xero matches columns by these exact names; a renamed or missing one fails the import.
  assert.deepEqual(XERO_BILL_COLUMNS, ['*ContactName', 'EmailAddress', 'POAddressLine1', 'POAddressLine2', 'POAddressLine3', 'POAddressLine4', 'POCity', 'PORegion', 'POPostalCode', 'POCountry', '*InvoiceNumber', '*InvoiceDate', '*DueDate', 'Total', 'InventoryItemCode', 'Description', '*Quantity', '*UnitAmount', '*AccountCode', '*TaxType', 'TaxAmount', 'TrackingName1', 'TrackingOption1', 'TrackingName2', 'TrackingOption2', 'Currency']);
  const got = accountingFiles([bill()], 'xero', { account: '429', tax: '20% (VAT on Expenses)', dates: 'dmy' });
  assert.equal(got.files.length, 1);
  assert.equal(got.files[0].name, 'xero-bills.csv');
  assert.deepEqual(got.files[0].rows[0], XERO_BILL_COLUMNS);
  assert.ok(got.files[0].rows.every((r) => r.length === XERO_BILL_COLUMNS.length));
  assert.deepEqual(got.files[0].rows[1], ['Acme Ltd', '', '', '', '', '', '', '', '', '', 'INV-1', '04/03/2026', '03/04/2026', '', '', 'Hosting', '2', '50', '429', '20% (VAT on Expenses)', '20.00', '', '', '', '', 'GBP']);
  assert.deepEqual([got.bills, got.lines, got.left.length, got.gross, got.mixed], [1, 1, 0, false, 0]);
  assert.deepEqual(ACCOUNTING.map((a) => a[0]), ['xero', 'quickbooks']);
});

test('dates the way the package is set, and a missing due date is the invoice date', () => {
  const us = accountingFiles([bill({ due: '' })], 'xero', { account: '1', tax: 'Tax on Purchases', dates: 'mdy' }).files[0].rows;
  assert.deepEqual([col(us, '*InvoiceDate')[0], col(us, '*DueDate')[0]], ['03/04/2026', '03/04/2026']);
  const uk = accountingFiles([bill()], 'quickbooks', { account: 'Purchases', tax: '20.0% S', dates: 'dmy' }).files[0].rows;
  assert.deepEqual([col(uk, 'Bill Date')[0], col(uk, 'Due Date')[0]], ['04/03/2026', '03/04/2026']);
});

test('lines, shipping and a discount add up to the paper’s total, with the paper’s tax', () => {
  const r = bill({ subtotal: 150, shipping: 10, discount: 15, tax: 29, total: 174 }, [
    { description: 'Design', quantity: 3, rate: 33.33, amount: 100 }, // 3 × 33.33 is 99.99: the amount is kept, as one unit
    { description: 'Print\nA3', quantity: 1, rate: 50, amount: 50 },
  ]);
  const items = billItems(r);
  assert.deepEqual(items.map((i) => [i.description, i.quantity, i.unit, i.amount]), [['Design', 1, 100, 100], ['Print A3', 1, 50, 50], ['Shipping', 1, 10, 10], ['Discount', 1, -15, -15]]);
  assert.equal(cents(items.reduce((n, i) => n + i.amount + i.tax, 0)), 17400);
  assert.equal(cents(items.reduce((n, i) => n + i.tax, 0)), 2900);
  // QuickBooks takes no discount line: the bill becomes one line with the discount in it, and shipping.
  const qb = billItems(r, { negative: false });
  assert.deepEqual(qb.map((i) => [i.description, i.amount]), [['Invoice INV-1', 135], ['Shipping', 10]]);
  assert.equal(cents(qb.reduce((n, i) => n + i.amount + i.tax, 0)), 17400);
});

test('lines that do not add up to the amount before tax become one line for the whole bill', () => {
  const r = bill({ subtotal: 300, tax: 60, total: 360 }, [{ description: 'Only one of three lines was read', quantity: 1, rate: 100, amount: 100 }]);
  assert.deepEqual(billItems(r).map((i) => [i.description, i.quantity, i.unit, i.tax]), [['Invoice INV-1', 1, 300, 60]]);
  // No lines at all, and no subtotal: worked back from the total and the tax.
  assert.deepEqual(billItems(bill({ subtotal: null, tax: 60, total: 360 }, [])).map((i) => [i.unit, i.tax]), [[300, 60]]);
  assert.equal(billItems(bill({ total: null })), null);
});

test('a cent lost in the lines goes on the last line; tax cents go on the largest', () => {
  const r = bill({ subtotal: 100, tax: 20, total: 120, taxRate: 20 }, [
    { description: 'a', quantity: 1, rate: 33.33, amount: 33.33 },
    { description: 'b', quantity: 1, rate: 33.33, amount: 33.33 },
    { description: 'c', quantity: 1, rate: 33.33, amount: 33.33 },
  ]);
  const items = billItems(r);
  assert.deepEqual(items.map((i) => i.amount), [33.33, 33.33, 33.34]);
  assert.equal(cents(items.reduce((n, i) => n + i.tax, 0)), 2000);
});

test('a price with more than four decimals, or one that rounds to another cent, is written as one unit', () => {
  const r = bill({ subtotal: 10, tax: 0, total: 10, taxRate: 0 }, [
    { description: 'kWh', quantity: 81, rate: 0.123456, amount: 10 },
  ]);
  assert.deepEqual(billItems(r).map((i) => [i.quantity, i.unit]), [[1, 10]]);
  const half = bill({ subtotal: 10, tax: 0, total: 10, taxRate: 0 }, [{ description: 'x', quantity: 3, rate: 3.335, amount: 10 }]);
  assert.deepEqual(billItems(half).map((i) => [i.quantity, i.unit]), [[1, 10]]); // 3 × 3.335 = 10.005, which a package rounds to 10.01
});

test('what cannot be a bill is left out, with the reason', () => {
  const list = [
    bill({ kind: 'Credit note', number: 'CN-1' }),
    bill({ kind: 'Quote', number: 'Q-1' }),
    bill({ seller: '', number: 'A' }),
    bill({ number: '' }),
    bill({ date: '', number: 'B' }),
    bill({ total: null, number: 'C' }),
    bill({ total: -5, tax: 0, subtotal: -5, number: 'D' }, []),
    bill({ number: 'OK-1' }),
  ];
  for (const target of ['xero', 'quickbooks']) {
    const got = accountingFiles(list, target, { account: '429', tax: 'x' });
    assert.deepEqual(got.left.map((x) => x.why), ['a credit note', 'not an invoice', 'no supplier name', 'no invoice number', 'no date', 'no total', 'a total below zero']);
    assert.equal(got.bills, 1);
    assert.equal(got.files[0].rows.length, 2);
  }
  assert.deepEqual(accountingFiles([], 'xero', {}).files, []);
});

test('the same number from two suppliers goes into a second file, so the package does not join them', () => {
  const got = accountingFiles([bill(), bill({ seller: 'Other GmbH' }), bill({ number: 'inv-1 ', seller: 'Third' }), bill({ number: 'INV-2' })], 'xero', { account: '1', tax: 't' });
  assert.deepEqual(got.files.map((f) => f.name), ['xero-bills-1.csv', 'xero-bills-2.csv', 'xero-bills-3.csv']);
  assert.deepEqual(got.files.map((f) => col(f.rows, '*ContactName')), [['Acme Ltd', 'Acme Ltd'], ['Other GmbH'], ['Third']]);
  // The same supplier's same number is one invoice read twice (a company form or capitals make no difference): it goes in once.
  const twice = accountingFiles([bill(), bill({ seller: 'ACME Limited' }), bill({ seller: 'Other GmbH' })], 'quickbooks', { account: 'A', tax: 'S' });
  assert.deepEqual([twice.bills, twice.files.length, twice.left.map((x) => x.why)], [2, 2, ['the same invoice twice']]);
});

test('files stay inside each package’s limits and no bill is cut in two', () => {
  const three = (n) => bill({ number: 'N' + n, subtotal: 300, tax: 60, total: 360 }, [1, 2, 3].map((k) => ({ description: 'line ' + k, quantity: 1, rate: 100, amount: 100 })));
  const many = Array.from({ length: 334 }, (_, n) => three(n)); // 1,002 lines
  const xero = accountingFiles(many, 'xero', { account: '1', tax: 't' });
  assert.deepEqual(xero.files.map((f) => f.rows.length - 1), [498, 498, 6]);
  assert.equal(xero.lines, 1002);
  for (const f of xero.files) { const n = col(f.rows, '*InvoiceNumber'); for (const id of new Set(n)) assert.equal(n.filter((x) => x === id).length, 3); }
  const qb = accountingFiles(many.slice(0, 250), 'quickbooks', { account: 'Purchases', tax: 'S' });
  assert.deepEqual(qb.files.map((f) => new Set(col(f.rows, 'Bill no.')).size), [100, 100, 50]);
});

test('QuickBooks: its field names, Vendor in the US, and amounts with tax when no tax code is typed', () => {
  assert.deepEqual(quickbooksBillColumns(), ['Bill no.', 'Supplier', 'Bill Date', 'Due Date', 'Account', 'Line Description', 'Line Amount', 'Line Tax Code', 'Line Tax Amount', 'Currency']);
  const uk = accountingFiles([bill()], 'quickbooks', { account: 'Purchases', tax: '20.0% S', dates: 'dmy' });
  assert.deepEqual(uk.files[0].rows, [quickbooksBillColumns(), ['INV-1', 'Acme Ltd', '04/03/2026', '03/04/2026', 'Purchases', 'Hosting', '100.00', '20.0% S', '20.00', 'GBP']]);
  assert.equal(uk.gross, false);
  const us = accountingFiles([bill({ currency: 'USD', tax: 8.25, taxRate: 8.25, total: 108.25 })], 'quickbooks', { account: 'Supplies', tax: '', dates: 'mdy' });
  assert.equal(us.gross, true);
  assert.deepEqual(us.files[0].rows, [quickbooksBillColumns('Vendor'), ['INV-1', 'Acme Ltd', '03/04/2026', '04/03/2026', 'Supplies', 'Hosting', '108.25', '', '', 'USD']]);
});

test('a bill with more than one tax rate is counted, so the page can say so', () => {
  const r = bill({ subtotal: 200, tax: 25, total: 225, taxRate: null }, [
    { description: 'Books', quantity: 1, rate: 100, amount: 100, tax: 5 },
    { description: 'Pens', quantity: 1, rate: 100, amount: 100, tax: 20 },
  ]);
  const got = accountingFiles([r, bill({ number: 'INV-2' })], 'xero', { account: '1', tax: 't' });
  assert.equal(got.mixed, 1);
  assert.deepEqual(col(got.files[0].rows, 'TaxAmount'), ['5.00', '20.00', '20.00']);
});

test('words from an invoice cannot start a spreadsheet formula, and the CSV quotes what needs it', () => {
  const r = bill({ seller: '=HYPERLINK("http://x","Acme")', number: '+INV-9', email: '@a@b.example' }, [
    { description: '-2+3, "quoted"\nsecond line', quantity: 1, rate: 100, amount: 100 },
  ]);
  for (const target of ['xero', 'quickbooks']) {
    const rows = accountingFiles([r], target, { account: '1', tax: 't' }).files[0].rows;
    for (const cell of rows[1]) assert.ok(!/^[=+@\t\r]/.test(cell), cell);
    const text = rows[1].filter((c) => !/^-?\d+(\.\d+)?$/.test(c));
    for (const cell of text) assert.ok(!cell.startsWith('-'), cell);
    assert.ok(!rows[1].some((c) => /[\r\n]/.test(c)));
    const csv = writeDelimited(rows);
    assert.equal(csv.split('\r\n').length, 3); // heading, one row, the ending
    assert.ok(csv.includes('"2+3, ""quoted"" second line"'));
  }
  // A supplier that is nothing but such characters is no supplier.
  assert.deepEqual(accountingFiles([bill({ seller: '==' })], 'xero', { account: '1', tax: 't' }).left.map((x) => x.why), ['no supplier name']);
});

test('any bill at all: the rows add up to the paper’s total to the cent', () => {
  // A small generator with a fixed seed, so a failure can be found again.
  let seed = 20261213;
  const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  const pick = (list) => list[Math.floor(rnd() * list.length)];
  const money = (max) => Math.round(rnd() * max * 100) / 100;
  for (let n = 0; n < 600; n++) {
    const count = Math.floor(rnd() * 6), rate = pick([0, 5, 7, 8.25, 19, 20, 21, null]);
    const lines = Array.from({ length: count }, (_, k) => { const q = pick([1, 2, 3, 0.5, 12, 250]), p = pick([money(500), Math.round(rnd() * 1e6) / 1e6]); return { description: 'Line ' + k, quantity: q, rate: p, amount: Math.round(q * p * 100) / 100, tax: pick([null, null, rate, 5]) }; });
    const sub = Math.round(lines.reduce((s, l) => s + l.amount, 0) * 100) / 100 || money(900);
    const ship = pick([null, 0, money(40)]), disc = pick([null, null, Math.min(money(30), sub)]);
    const tax = pick([null, 0, Math.round((sub + (ship || 0) - (disc || 0)) * (rate || 0)) / 100, money(50)]);
    const total = Math.round((sub + (ship || 0) - (disc || 0) + (tax || 0)) * 100) / 100 + pick([0, 0, 0, 0.01, -0.01, 3]);
    const r = bill({ number: 'R' + n, subtotal: pick([sub, sub, null, sub + 1]), shipping: ship, discount: disc, tax, taxRate: rate, total: Math.round(total * 100) / 100 }, lines);
    if (r.fields.total < 0) continue;
    const xero = accountingFiles([r], 'xero', { account: '1', tax: 't' }).files[0].rows;
    const net = xero.slice(1).reduce((s, row) => s + Math.round(Number(row[16]) * Number(row[17]) * 100), 0);
    assert.equal(net + sum(col(xero, 'TaxAmount')), cents(r.fields.total), 'xero, bill ' + n + ' ' + JSON.stringify(r));
    for (const row of xero.slice(1)) assert.ok(/^-?\d+(\.\d{1,4})?$/.test(row[17]) && /^-?\d+(\.\d+)?$/.test(row[16]), 'number shape ' + row[16] + ' × ' + row[17]);
    const qb = accountingFiles([r], 'quickbooks', { account: 'A', tax: 'S' }).files[0].rows;
    assert.equal(sum(col(qb, 'Line Amount')) + sum(col(qb, 'Line Tax Amount')), cents(r.fields.total), 'quickbooks, bill ' + n);
    const gross = accountingFiles([r], 'quickbooks', { account: 'A', tax: '' }).files[0].rows;
    assert.equal(sum(col(gross, 'Line Amount')), cents(r.fields.total), 'quickbooks with tax inside, bill ' + n);
  }
});

test('a paper that shows no tax gets a tax of 0, so the package adds none on top of the total', () => {
  const r = bill({ subtotal: null, tax: null, taxRate: null, total: 59.5 }, [{ description: 'Taxi', quantity: 1, rate: 59.5, amount: 59.5 }]);
  const got = accountingFiles([r], 'xero', { account: '1', tax: '20% (VAT on Expenses)' });
  assert.equal(got.untaxed, 1);
  assert.deepEqual([col(got.files[0].rows, '*UnitAmount'), col(got.files[0].rows, 'TaxAmount')], [['59.5'], ['0.00']]);
  const qb = accountingFiles([r], 'quickbooks', { account: 'Travel', tax: 'S' }).files[0].rows;
  assert.deepEqual([col(qb, 'Line Amount'), col(qb, 'Line Tax Amount')], [['59.50'], ['0.00']]);
});

test('a paper whose own sums are a cent apart still makes a bill of exactly its total', () => {
  const r = bill({ subtotal: 302.74, tax: 0, taxRate: 0, total: 302.75 }, [
    { description: 'a', quantity: 1, rate: 145.17, amount: 145.17 },
    { description: 'b', quantity: 2, rate: 78.67, amount: 157.34 },
    { description: 'c', quantity: 1, rate: 0.23, amount: 0.23 },
  ]);
  const items = billItems(r);
  assert.equal(cents(items.reduce((n, i) => n + i.amount + i.tax, 0)), 30275);
  assert.deepEqual(items.map((i) => i.amount), [145.17, 157.34, 0.24]);
});

test('lines and a discount that cancel out do not blow the tax up', () => {
  // Found by the random run: the amounts summed to 2e-16, and the tax was shared by that.
  const r = bill({ subtotal: 1.79, discount: 1.79, shipping: 0, tax: 33.32, taxRate: 8.25, total: 33.32 }, [
    { description: 'a', quantity: 1, rate: 1.63, amount: 1.63 }, { description: 'b', quantity: 1, rate: 0.01, amount: 0.01 }, { description: 'c', quantity: 1, rate: 0.15, amount: 0.15 },
  ]);
  const items = billItems(r);
  assert.ok(items.every((i) => Math.abs(i.tax) <= 33.32));
  assert.equal(cents(items.reduce((n, i) => n + i.tax, 0)), 3332);
});

test('files that were not read as an invoice are left out and counted', () => {
  const got = accountingFiles([{ file: 'x.xml', fields: bill().fields, lines: [], problem: 'could not be opened' }, { file: 'y.pdf', fields: bill().fields, lines: [], status: 'empty' }, bill()], 'xero', { account: '1', tax: 't' });
  assert.deepEqual(got.left.map((x) => x.why), ['not read as an invoice', 'not read as an invoice']);
  assert.equal(got.bills, 1);
});
