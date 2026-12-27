import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyInvoice, sampleInvoice, normalize, totals, toMinor, formatMoney, formatNumber, formatDate, addDays, dueFor, nextNumber, parseNumber, linesFromRows, toSheets, emptyLine, currencyOf, payString, invoicesFromRows, TEMPLATES, KINDS } from '../dist/invoice-model.js';
import { invoicePdf } from '../dist/invoice-pdf.js';
import * as libs from './helpers/node-libs.mjs';
import { pdfPages } from './helpers/pdf-pages.mjs';

const D = new Date(2026, 2, 9);
const inv = (over = {}) => normalize({ ...emptyInvoice(D), ...over }, D);
const line = (description, quantity, rate, more = {}) => ({ ...emptyLine(), description, quantity, rate, ...more });

test('money is counted in whole cents and never drifts', () => {
  assert.equal(toMinor(1.005), 101);
  assert.equal(toMinor(0.1 + 0.2), 30);
  assert.equal(toMinor('19.99'), 1999);
  assert.equal(toMinor(-2.675), -268);
  assert.equal(toMinor(1234, 0), 1234);
  assert.equal(toMinor(1.2345, 3), 1235);
  const t = totals(inv({ lines: [line('a', 3, 0.1), line('b', 1, 0.2)] }));
  assert.equal(t.total, 50);
});

test('the sample invoice adds up line by line', () => {
  const t = totals(sampleInvoice(D));
  // 4200 + 12 x 85 + 3 x 49.50 less 10% = 4200 + 1020 + 133.65
  assert.deepEqual(t.lines.map((l) => l.net), [420000, 102000, 13365]);
  assert.equal(t.subtotal, 535365);
  assert.equal(t.tax, 45506);
  assert.equal(t.total, 580871);
  assert.equal(t.balance, 580871);
});

test('tax: exclusive, inclusive, per line, none, two taxes, compound and reverse charge', () => {
  const base = { lines: [line('a', 1, 100)], taxes: [{ id: 't1', name: 'VAT', rate: 20 }] };
  assert.equal(totals(inv(base)).total, 12000);
  const incl = totals(inv({ ...base, taxMode: 'inclusive' }));
  assert.equal(incl.total, 10000); assert.equal(incl.tax, 1667); assert.equal(incl.net, 8333);
  const mixed = totals(inv({ lines: [line('a', 1, 100, { tax: 'none' }), line('b', 1, 100, { tax: 't2' }), line('c', 1, 100)], taxes: [{ id: 't1', name: 'GST', rate: 5 }, { id: 't2', name: 'PST', rate: 7 }] }));
  assert.equal(mixed.taxes.find((t) => t.id === 't1').amount, 500);
  assert.equal(mixed.taxes.find((t) => t.id === 't2').amount, 1400);
  assert.equal(mixed.total, 31900);
  // Quebec style: the second tax is charged on the price with the first one in it.
  const compound = totals(inv({ lines: [line('a', 1, 100)], taxes: [{ id: 't1', name: 'GST', rate: 5 }, { id: 't2', name: 'QST', rate: 10, compound: true }] }));
  assert.equal(compound.tax, 500 + 1050);
  assert.equal(totals(inv({ ...base, reverseCharge: true })).total, 10000);
});

test('discounts: on a line, on the whole invoice, as an amount, and never below zero', () => {
  assert.equal(totals(inv({ lines: [line('a', 2, 50, { discount: 25 })] })).total, 7500);
  assert.equal(totals(inv({ lines: [line('a', 2, 50, { discount: 30, discountType: 'amount' })] })).total, 7000);
  assert.equal(totals(inv({ lines: [line('a', 1, 10, { discount: 500, discountType: 'amount' })] })).total, 0);
  const t = totals(inv({ lines: [line('a', 1, 100), line('b', 1, 50, { tax: 'none' })], discount: 10, taxes: [{ id: 't1', name: 'VAT', rate: 20 }] }));
  // 10% off 150 = 15, shared 10 and 5; VAT on 90 only.
  assert.equal(t.discount, 1500); assert.equal(t.tax, 1800); assert.equal(t.total, 15300);
  assert.equal(totals(inv({ lines: [line('a', 1, 20)], discount: 999, discountType: 'amount' })).total, 0);
  assert.equal(totals(inv({ lines: [line('a', 1, 20)], discount: 250 })).total, 0);
});

test('shipping, part payment, credit lines and cash rounding', () => {
  const t = totals(inv({ lines: [line('a', 1, 100)], shipping: 12.5, shippingTaxed: true, taxes: [{ id: 't1', name: 'VAT', rate: 20 }], paid: 50 }));
  assert.equal(t.total, 13500); assert.equal(t.balance, 8500);
  assert.equal(totals(inv({ lines: [line('a', 1, 100)], paid: 500 })).balance, 0);
  assert.equal(totals(inv({ lines: [line('work', 1, 100), line('refund', -1, 30)] })).total, 7000);
  const swiss = totals(inv({ lines: [line('a', 1, 10.03)], roundTo: 0.05, currency: 'CHF' }));
  assert.equal(swiss.total, 1005); assert.equal(swiss.rounding, 2);
});

test('currencies with no decimals or three, and how numbers are written', () => {
  assert.equal(totals(inv({ currency: 'JPY', lines: [line('a', 3, 1500)], taxes: [{ id: 't1', name: '消費税', rate: 10 }] })).total, 4950);
  assert.equal(totals(inv({ currency: 'KWD', lines: [line('a', 1, 1.2345)] })).total, 1235);
  assert.equal(formatMoney(123456789, 'USD'), '$1,234,567.89');
  assert.equal(formatMoney(123456789, 'EUR', 'eu'), '€1.234.567,89');
  assert.equal(formatMoney(12345678, 'INR', 'in'), '₹1,23,456.78');
  assert.equal(formatMoney(4950, 'JPY'), '¥4,950');
  assert.equal(formatMoney(-500, 'USD'), '-$5.00');
  assert.equal(formatMoney(150000, 'CHF', 'ch'), "CHF 1'500.00");
  assert.equal(formatNumber(1234.5, 2, 'space'), '1 234,50');
  assert.equal(currencyOf('xyz').decimals, 2);
});

test('dates, terms and the next invoice number', () => {
  assert.equal(addDays('2026-01-31', 30), '2026-03-02');
  assert.equal(addDays('2024-02-10', -1), '2024-02-29');
  assert.equal(dueFor(inv({ date: '2026-03-09', terms: 'net30' })), '2026-04-08');
  assert.equal(dueFor(inv({ date: '2026-03-09', terms: 'custom', due: '2026-05-01' })), '2026-05-01');
  assert.equal(formatDate('2026-03-09', 'long'), '9 March 2026');
  assert.equal(formatDate('2026-03-09', 'mdy'), '03/09/2026');
  assert.equal(formatDate('nonsense'), 'nonsense');
  assert.equal(nextNumber('INV-0009'), 'INV-0010');
  assert.equal(nextNumber('INV-0999'), 'INV-1000');
  assert.equal(nextNumber('2026/099'), '2026/100');
  assert.equal(nextNumber('A7-B'), 'A8-B');
  assert.equal(nextNumber('Invoice'), 'Invoice-1');
  assert.equal(nextNumber(''), '1');
  assert.equal(nextNumber('99999999999999999999'), '100000000000000000000');
});

test('numbers are read the way each country writes them', () => {
  const cases = { '1,234.56': 1234.56, '1.234,56': 1234.56, '1 234,56': 1234.56, "1'234.56": 1234.56, '12,5': 12.5, '12.5': 12.5, '1,234': 1234, '1.234': 1234, '0,5': 0.5, '0.125': 0.125, '$1,200': 1200, '€ 45,00': 45, '(45.00)': -45, '-12': -12, '12-': -12, '1,23,456.78': 123456.78, '15%': 15, '1.234.567': 1234567, '3': 3, '100.00 CR': -100 };
  for (const [text, want] of Object.entries(cases)) assert.equal(parseNumber(text), want, text);
  for (const text of ['', 'abc', '-', 'n/a']) assert.equal(parseNumber(text), null, text);
});

test('lines come out of a spreadsheet whatever the columns are called', () => {
  const a = linesFromRows([['My price list'], [], ['Item', 'Qty', 'Unit Price', 'Total'], ['Design', '2', '1.500,00', '3.000,00'], ['Hosting', '12', '9,99', '119,88'], ['Subtotal', '', '', '3.119,88'], ['', '', '', '']]);
  assert.equal(a.lines.length, 2); assert.equal(a.skipped, 1);
  assert.equal(a.lines[0].rate, 1500); assert.equal(a.lines[1].quantity, 12); assert.equal(a.lines[1].rate, 9.99);
  const b = linesFromRows([['Amount', 'Product', 'Disc %'], ['200', 'Chair', '10'], ['50', 'Lamp', '']]);
  assert.deepEqual(b.lines.map((l) => [l.description, l.quantity, l.rate, l.discount]), [['Chair', 1, 200, 10], ['Lamp', 1, 50, 0]]);
  const c = linesFromRows([['Logo design', '1', '300'], ['Printing', '250', '0.12']]);
  assert.deepEqual(c.lines.map((l) => l.rate), [300, 0.12]);
  assert.equal(linesFromRows([]).lines.length, 0);
  assert.equal(linesFromRows(null).lines.length, 0);
});

test('anything loaded is made safe, and the sheets carry the same totals', () => {
  const bad = normalize({ kind: 'weird', currency: 'usd', date: '31/12/2026', lines: [{ description: 5, quantity: 'two', rate: '1,5' }, null], taxes: [{ rate: 250 }], logo: { data: 'javascript:alert(1)' }, settings: { template: 'nope', accent: 'red', labels: { total: 'Grand total', hack: 'x' } }, discount: -5 }, D);
  assert.equal(bad.kind, 'invoice'); assert.equal(bad.currency, 'USD'); assert.equal(bad.date, '2026-03-09'); assert.equal(bad.logo, null);
  assert.equal(bad.lines.length, 2); assert.equal(bad.lines[0].quantity, 0); assert.equal(bad.taxes[0].rate, 100); assert.equal(bad.discount, 0);
  assert.deepEqual(bad.settings.labels, { total: 'Grand total' }); assert.equal(bad.settings.template, 'classic');
  assert.doesNotThrow(() => totals(bad));
  const sheets = toSheets(sampleInvoice(D));
  assert.equal(sheets.sheets[0].rows.find((r) => r[0] === 'Total')[1], 5808.71);
  assert.equal(sheets.sheets[1].rows.length, 4);
  assert.equal(sheets.sheets[1].rows[3][7], 133.65);
});

test('scan-to-pay text: SEPA for euros, UPI for rupees, and a plain reason when it cannot be made', () => {
  const eur = inv({ currency: 'EUR', number: 'INV-7', from: { name: 'Müller & Söhne GmbH' }, lines: [line('a', 1, 100)], taxes: [{ id: 't1', name: 'USt', rate: 19 }], paid: 19, pay: { type: 'epc', iban: 'de89 3704 0044 0532 0130 00', bic: 'cobadeffxxx' } });
  assert.equal(payString(eur).text, ['BCD', '002', '1', 'SCT', 'COBADEFFXXX', 'Müller & Söhne GmbH', 'DE89370400440532013000', 'EUR100.00', '', '', 'INV-7'].join('\n'));
  assert.match(payString(inv({ currency: 'USD', pay: { type: 'epc', iban: 'DE89370400440532013000', name: 'x' }, lines: [line('a', 1, 1)] })).why, /euros/);
  assert.match(payString(inv({ currency: 'EUR', pay: { type: 'epc', iban: 'nope', name: 'x' }, lines: [line('a', 1, 1)] })).why, /IBAN/);
  assert.match(payString(inv({ currency: 'EUR', pay: { type: 'epc', iban: 'DE89370400440532013000', name: 'x' }, lines: [line('a', 1, 0)] })).why, /nothing left/);
  const inr = inv({ currency: 'INR', number: 'A/12', from: { name: 'Chai & Co' }, lines: [line('a', 2, 250)], pay: { type: 'upi', upi: 'chai@okbank' } });
  assert.equal(payString(inr).text, 'upi://pay?pa=chai@okbank&pn=Chai%20%26%20Co&am=500.00&cu=INR&tn=A%2F12');
  assert.match(payString(inv({ currency: 'INR', pay: { type: 'upi', upi: 'not an id' }, from: { name: 'x' }, lines: [line('a', 1, 1)] })).why, /UPI ID/);
  assert.equal(payString(inv({ lines: [line('a', 1, 1)] })).text, '');
});

test('many invoices from one sheet: grouped by number, customer carried down, tax rate per line', () => {
  const rows = [['Invoice number', 'Customer', 'Address', 'Date', 'Due date', 'Description', 'Quantity', 'Unit', 'Price', 'Tax'],
    ['INV-0101', 'Northwind', '200 Market Avenue; Seattle', '2026-03-09', '15/04/2026', 'Website redesign', 1, 'project', 4200, '8.5%'],
    ['INV-0101', '', '', '', '', 'Copywriting', 12, 'hours', 85, '8.5%'],
    ['', '', '', '', '', 'Hosting', 1, '', 10, '0%'],
    ['INV-0102', 'Pine & Co', '', '09.03.2026', '', 'Retainer', 1, 'month', '1.500,00', '8.5%'],
    ['Total', '', '', '', '', '', '', '', 6730, '']];
  const base = inv({ from: { name: 'Brightside' }, number: 'X-1', terms: 'net14' });
  const { invoices, why } = invoicesFromRows(rows, base, D);
  assert.equal(why, '');
  assert.deepEqual(invoices.map((i) => [i.number, i.to.name, i.lines.length, i.from.name]), [['INV-0101', 'Northwind', 3, 'Brightside'], ['INV-0102', 'Pine & Co', 1, 'Brightside']]);
  assert.equal(invoices[0].to.address, '200 Market Avenue\nSeattle');
  assert.equal(invoices[0].due, '2026-04-15');
  assert.equal(invoices[1].date, '2026-03-09');
  assert.equal(invoices[1].due, '2026-03-23');
  assert.equal(invoices[0].taxes[0].rate, 8.5);
  assert.equal(invoices[0].lines[2].tax, 'none');
  assert.equal(totals(invoices[0]).total, 523000 + 44370);
  assert.equal(totals(invoices[1]).subtotal, 150000);
  // No number column: one invoice per customer, numbered on from the page's own number.
  const byName = invoicesFromRows([['Client', 'Item', 'Qty', 'Rate'], ['Ann', 'Logo', 1, 300], ['Ann', 'Cards', 2, 40], ['Bob', 'Logo', 1, 300]], base, D).invoices;
  assert.deepEqual(byName.map((i) => [i.number, i.to.name, i.lines.length]), [['X-1', 'Ann', 2], ['X-2', 'Bob', 1]]);
  assert.match(invoicesFromRows([['a', 'b'], [1, 2]], base, D).why, /heading row/);
});

test('every look and every kind draws, with real text, nothing stamped, and the pay code on the page', async () => {
  for (const tpl of TEMPLATES) for (const kind of [KINDS[0], KINDS[KINDS.length - 1]]) {
    const one = sampleInvoice(D); one.settings.template = tpl.id; one.kind = kind.id;
    const { bytes, pages } = await invoicePdf(normalize(one, D), libs);
    assert.equal(pages, 1, tpl.id);
    const text = (await pdfPages(bytes)).flatMap((p) => p.lines.map((l) => l.spans.map((x) => x.text).join(' '))).join('\n');
    assert.match(text, /Northwind Traders Inc\./, tpl.id);
    assert.match(text, /\$5,808\.71/, tpl.id);
    const raw = Buffer.from(bytes).toString('latin1');
    assert.ok(!/\/(Producer|Creator|CreationDate|ModDate|Author)\b/.test(raw), tpl.id + ' stamps nothing');
  }
  const eur = sampleInvoice(D); eur.currency = 'EUR'; eur.pay = { type: 'epc', name: '', iban: 'DE89370400440532013000', bic: '', upi: '', reference: '' };
  const plain = await invoicePdf(normalize({ ...eur, pay: { type: 'none' } }, D), libs), coded = await invoicePdf(normalize(eur, D), libs);
  assert.ok(coded.bytes.length > plain.bytes.length + 800, 'the code adds its squares');
  const text = (await pdfPages(coded.bytes)).flatMap((p) => p.lines.map((l) => l.spans.map((x) => x.text).join(' '))).join('\n');
  assert.match(text, /Scan to pay with your banking app/);
  // Words the standard fonts cannot write bring their own font, and a sign the font lacks becomes the code.
  const pl = sampleInvoice(D); pl.to.name = 'Łódź Żółć Sp. z o.o.'; pl.currency = 'INR';
  const odd = (await pdfPages((await invoicePdf(normalize(pl, D), libs)).bytes)).flatMap((p) => p.lines.map((l) => l.spans.map((x) => x.text).join(' '))).join('\n');
  assert.match(odd, /Łódź Żółć/);
  assert.match(odd, /INR 5,808\.71/);
});
