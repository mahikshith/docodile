// The invoice maker, round two: receipt and quote numbers, payments with a
// balance, a signature picture, a calendar reminder, repeating invoices, and a
// store in the browser that survives being broken or full.
import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyInvoice, sampleInvoice, normalize, totals, emptyLine, numberFor, toMinor, formatMoney } from '../dist/invoice-model.js';
import { invoicePdf } from '../dist/invoice-pdf.js';
import { stepDate, makeRepeat, nextDate, dueList, fillRepeat, cleanRepeats, reminderIcs, MAX_REPEATS } from '../dist/invoice-plan.js';
import { STORE_KEY, parseStore, loadStore, saveStore, emptyStore } from '../dist/invoice-store.js';
import * as libs from './helpers/node-libs.mjs';
import { pdfPages } from './helpers/pdf-pages.mjs';

const D = new Date(2026, 2, 9);
const inv = (over = {}) => normalize({ ...emptyInvoice(D), ...over }, D);
const line = (description, quantity, rate, more = {}) => ({ ...emptyLine(), description, quantity, rate, ...more });
const textOf = async (bytes) => (await pdfPages(bytes)).flatMap((p) => p.lines.map((l) => l.spans.map((x) => x.text).join(' '))).join('\n');
// A tiny real PNG (1x1, black), as a data URL.
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

test('numbers: receipts, quotes and invoices each go on from their own last number', () => {
  const used = ['INV-0007', 'REC-0002', 'QUO-0010', '2026/015', 'REC-0003', 'PRO-0001'];
  assert.equal(numberFor(used, 'receipt'), 'REC-0004');
  assert.equal(numberFor(used, 'quote'), 'QUO-0011');
  assert.equal(numberFor(used, 'invoice'), '2026/016', 'an invoice goes on from the last number that is no other kind’s');
  assert.equal(numberFor([], 'receipt'), 'REC-0001');
  assert.equal(numberFor(null, 'quote'), 'QUO-0001');
  assert.equal(numberFor(['REC-0009'], 'invoice'), 'INV-0001');
  assert.equal(numberFor(['REC-9999'], 'receipt'), 'REC-10000');
  assert.equal(numberFor(['x'], 'nonsense'), 'x-1', 'an unknown kind is an invoice');
});

test('payments: a deposit and part payments give the balance due, never below zero', () => {
  const base = { lines: [line('Work', 1, 1000)], taxes: [{ id: 't1', name: 'VAT', rate: 20 }] };
  const t = totals(inv({ ...base, payments: [{ date: '2026-03-01', note: 'Deposit', amount: 300 }, { date: '2026-03-20', amount: '400.50' }] }));
  assert.equal(t.total, 120000); assert.equal(t.paid, 70050); assert.equal(t.balance, 49950);
  assert.equal(t.payments.length, 2); assert.equal(t.payments[0].note, 'Deposit');
  const over = totals(inv({ ...base, payments: [{ amount: 1000 }, { amount: 500 }] }));
  assert.equal(over.balance, 0); assert.equal(over.paid, 120000); assert.equal(over.overpaid, 30000);
  // An old saved invoice with one "paid" amount keeps it, as the first payment.
  const old = inv({ ...base, paid: 50 });
  assert.equal(old.paid, 0); assert.equal(old.payments.length, 1); assert.equal(totals(old).balance, 115000);
  // Junk in the list is dropped or made safe; a negative payment counts as nothing.
  const junk = inv({ ...base, payments: [null, 5, 'x', { amount: -20 }, { amount: 'abc', date: '31/02/2026', note: 'n'.repeat(500) }] });
  assert.equal(junk.payments.length, 2); assert.equal(junk.payments[1].date, ''); assert.equal(junk.payments[1].note.length, 80);
  assert.equal(totals(junk).paid, 0);
  assert.equal(inv({ payments: Array.from({ length: 80 }, () => ({ amount: 1 })) }).payments.length, 50);
  // Currencies with no decimals and with three.
  assert.equal(totals(inv({ currency: 'JPY', lines: [line('a', 1, 10000)], payments: [{ amount: 3333.4 }] })).balance, 6667);
  assert.equal(totals(inv({ currency: 'KWD', lines: [line('a', 1, 10.125)], payments: [{ amount: 0.0015 }] })).balance, 10123);
});

test('huge amounts stay exact up to what a number can hold, and say so past it', () => {
  const big = totals(inv({ lines: [line('Plant', 1, 999999999999.99), line('Refund', -1, 0.99)] }));
  assert.equal(big.total, 99999999999900);
  assert.equal(formatMoney(big.total, 'USD'), '$999,999,999,999.00');
  assert.ok(big.exact);
  const many = totals(inv({ lines: Array.from({ length: 500 }, () => line('Big', 1000, 999999999)) }));
  assert.equal(many.exact, false);
  // 500 small lines add up to the cent.
  const t = totals(inv({ lines: Array.from({ length: 500 }, (_, i) => line('Item ' + i, 1, 0.01 * ((i % 9) + 1))) }));
  assert.equal(t.total, Array.from({ length: 500 }, (_, i) => (i % 9) + 1).reduce((a, b) => a + b, 0));
});

test('the PDF: every payment on its own line, the balance due, and a signature picture over the line', async () => {
  const one = sampleInvoice(D);
  one.payments = [{ date: '2026-03-01', note: 'Deposit', amount: 1000 }, { date: '', note: '', amount: 500 }, { date: '2026-12-31', note: 'Second part, paid by bank transfer', amount: 0.01 }];
  one.signatureImage = { data: PNG, width: 1, height: 1 };
  const safe = normalize(one, D), { bytes } = await invoicePdf(safe, libs), text = await textOf(bytes);
  assert.match(text, /Paid 1 March 2026 \(Deposit\)/);
  assert.match(text, /-\$1,000\.00/);
  assert.match(text, /-\$500\.00/);
  assert.match(text, /Balance due/);
  assert.match(text, /\$4,308\.70/);
  assert.match(text, /bank transfer/, 'a long note wraps, it is not cut');
  assert.match(text, /Signature/);
  const raw = Buffer.from(bytes).toString('latin1');
  assert.ok(/\/Subtype\s*\/Image/.test(raw), 'the signature is a picture in the file');
  assert.ok(!/\/(Producer|Creator|CreationDate|ModDate|Author)\b/.test(raw));
  // A broken picture is left out, not fatal; and junk is never kept by normalize.
  assert.equal(normalize({ signatureImage: { data: 'data:image/png;base64,@@@' } }, D).signatureImage, null);
  assert.equal(normalize({ signatureImage: { data: 'data:image/svg+xml;base64,AAAA' } }, D).signatureImage, null);
  const bad = sampleInvoice(D); bad.signatureImage = { data: 'data:image/png;base64,AAAA', width: 10, height: 5 };
  assert.ok((await invoicePdf(normalize(bad, D), libs)).bytes.length > 1000);
  // A receipt and a quote with many payments still draw.
  for (const kind of ['receipt', 'quote']) { const k = sampleInvoice(D); k.kind = kind; k.payments = Array.from({ length: 12 }, (_, i) => ({ amount: 10, note: 'Part ' + (i + 1) })); assert.ok((await invoicePdf(normalize(k, D), libs)).pages >= 1); }
});

test('repeat dates: month ends, 29 February, year ends and weeks', () => {
  assert.equal(stepDate('2026-01-31', 'monthly', 1), '2026-02-28');
  assert.equal(stepDate('2026-01-31', 'monthly', 2), '2026-03-31', 'back to the 31st after February');
  assert.equal(stepDate('2028-01-31', 'monthly', 1), '2028-02-29');
  assert.equal(stepDate('2024-02-29', 'yearly', 1), '2025-02-28');
  assert.equal(stepDate('2024-02-29', 'yearly', 4), '2028-02-29');
  assert.equal(stepDate('2026-11-30', 'quarterly', 1), '2027-02-28');
  assert.equal(stepDate('2026-12-31', 'monthly', 1), '2027-01-31');
  assert.equal(stepDate('2026-12-31', 'quarterly', 4), '2027-12-31');
  assert.equal(stepDate('2026-12-29', 'weekly', 1), '2027-01-05');
  assert.equal(stepDate('2028-02-26', 'weekly', 1), '2028-03-04');
  assert.equal(stepDate('2026-03-09', 'monthly', 0), '2026-03-09');
  for (const bad of [['2026-02-30', 'monthly'], ['nope', 'monthly'], ['2026-03-09', 'daily'], ['2026-03-09', 'monthly', -1], ['2026-03-09', 'monthly', 1.5]]) assert.equal(stepDate(...bad), '', JSON.stringify(bad));
});

test('repeating invoices: due list, next number and date, terms carried, catching up one at a time', () => {
  const first = inv({ number: 'INV-0041', date: '2026-01-31', terms: 'net14', to: { name: 'Northwind' }, lines: [line('Retainer', 1, 1500)], payments: [{ amount: 100 }] });
  const r = makeRepeat(first, 'monthly', D);
  assert.equal(r.invoice.number, ''); assert.deepEqual(r.invoice.payments, []);
  assert.equal(nextDate(r), '2026-02-28');
  const list = dueList([r], '2026-03-09');
  assert.equal(list.length, 1); assert.ok(list[0].due);
  const a = fillRepeat(r, ['INV-0041'], D);
  assert.equal(a.invoice.number, 'INV-0042'); assert.equal(a.invoice.date, '2026-02-28'); assert.equal(a.invoice.due, '2026-03-14');
  assert.equal(a.invoice.to.name, 'Northwind'); assert.equal(totals(a.invoice).balance, 150000);
  // The invoice it was made from was never downloaded, so it isn't among the used numbers: its number still isn't given out twice.
  assert.equal(fillRepeat(r, [], D).invoice.number, 'INV-0042');
  assert.equal(fillRepeat(r, ['INV-0042', 'INV-0043'], D).invoice.number, 'INV-0044');
  assert.equal(fillRepeat(a.repeat, [], D).invoice.number, 'INV-0043', 'and the one after it follows the last one given out');
  assert.equal(cleanRepeats([JSON.parse(JSON.stringify(a.repeat))])[0].last, 'INV-0042');
  // Still behind: the next one is due too, on 31 March.
  assert.equal(nextDate(a.repeat), '2026-03-31');
  assert.equal(dueList([a.repeat], '2026-03-09')[0].due, false);
  // A picked due date keeps its distance from the invoice date.
  const custom = makeRepeat(inv({ date: '2026-03-09', terms: 'custom', due: '2026-03-19', lines: [line('x', 1, 1)] }), 'weekly', D);
  const b = fillRepeat(custom, [], D);
  assert.equal(b.invoice.date, '2026-03-16'); assert.equal(b.invoice.due, '2026-03-26');
  // Sorted soonest first; a broken one is left out of the list.
  const later = makeRepeat(inv({ date: '2026-03-01', lines: [line('x', 1, 1)] }), 'yearly', D);
  assert.deepEqual(dueList([later, r, { start: 'bad', every: 'monthly', made: 1 }], '2026-03-09').map((x) => x.next), ['2026-02-28', '2027-03-01']);
  assert.throws(() => makeRepeat(first, 'hourly', D));
  // A quote repeats with quote numbers.
  const q = makeRepeat(inv({ kind: 'quote', date: '2026-03-09', lines: [line('x', 1, 1)] }), 'quarterly', D);
  assert.equal(fillRepeat(q, ['QUO-0005', 'INV-0100'], D).invoice.number, 'QUO-0006');
});

test('repeats read back from storage drop anything broken', () => {
  const good = { id: 'r1', every: 'monthly', start: '2026-01-31', made: 1, invoice: {} };
  assert.deepEqual(cleanRepeats([good, null, 7, { ...good, every: 'daily' }, { ...good, start: '2026-02-30' }, { ...good, made: -1 }, { ...good, invoice: null }]), [{ ...good, last: '' }]);
  assert.deepEqual(cleanRepeats('nope'), []);
  assert.equal(cleanRepeats(Array.from({ length: 80 }, () => good)).length, MAX_REPEATS);
});

test('remind me: a calendar file for the due date with no clock time and no maker stamped in', () => {
  const one = sampleInvoice(D), ics = reminderIcs(normalize(one, D));
  const lines = ics.text.split('\r\n');
  assert.equal(lines[0], 'BEGIN:VCALENDAR');
  assert.ok(lines.includes('DTSTAMP:20260309T000000Z'), 'stamped with the invoice date at midnight UTC');
  assert.ok(lines.includes('DTSTART;VALUE=DATE:20260408'));
  assert.ok(lines.includes('DTEND;VALUE=DATE:20260409'));
  assert.ok(lines.includes('PRODID:-//Invoice reminder//EN'));
  assert.ok(!/docodile|whitewash/i.test(ics.text));
  assert.ok(lines.every((l) => new TextEncoder().encode(l).length <= 75), 'folded at 75 bytes');
  assert.match(ics.text.replace(/\r\n /g, ''), /SUMMARY:Payment due: Invoice INV-0042\\, Northwind Traders Inc\.\\, \$5\\,808\.71/);
  assert.equal(ics.name, 'Invoice INV-0042 due.ics');
  // The same invoice gives the same file: nothing from the clock.
  assert.equal(reminderIcs(normalize(one, new Date(2030, 0, 1))).text.replace(/DTSTAMP.*\r\n/, ''), ics.text.replace(/DTSTAMP.*\r\n/, ''));
  // Long non-Latin names fold without breaking a character; commas and new lines are escaped.
  const odd = sampleInvoice(D); odd.to.name = '株式会社さくら商事, 東京支店\n経理部'.repeat(3); odd.currency = 'JPY';
  const t2 = reminderIcs(normalize(odd, D)).text;
  assert.ok(t2.split('\r\n').every((l) => new TextEncoder().encode(l).length <= 75));
  assert.ok(new TextDecoder('utf-8', { fatal: true }).decode(new TextEncoder().encode(t2)));
  assert.match(t2.replace(/\r\n /g, ''), /さくら商事\\, 東京支店\\n経理部/);
  // A balance after a deposit is what the reminder asks for.
  const part = sampleInvoice(D); part.payments = [{ amount: 808.71 }];
  assert.match(reminderIcs(normalize(part, D)).text.replace(/\r\n /g, ''), /\$5\\,000\.00/);
  // No due date to be reminded of.
  const receipt = sampleInvoice(D); receipt.kind = 'receipt';
  assert.match(reminderIcs(normalize(receipt, D)).why, /no due date/);
  assert.match(reminderIcs(normalize({ ...sampleInvoice(D), terms: 'custom', due: '' }, D)).why, /due date/);
  // Year end and 29 February.
  const leap = normalize({ ...sampleInvoice(D), date: '2028-02-29', terms: 'custom', due: '2028-12-31' }, D);
  assert.ok(reminderIcs(leap).text.includes('DTEND;VALUE=DATE:20290101'));
});

// ---------- The store in the browser ----------
function storage({ limit = Infinity, locked = false } = {}) {
  const data = new Map();
  return { data, getItem: (k) => { if (locked) throw new Error('SecurityError'); return data.get(k) ?? null; }, setItem: (k, v) => { if (locked) throw new Error('SecurityError'); if (String(v).length > limit) { const e = new Error('quota'); e.name = 'QuotaExceededError'; throw e; } data.set(k, String(v)); }, removeItem: (k) => data.delete(k) };
}

test('the store: broken JSON or the wrong shape starts fresh, junk entries are dropped', () => {
  for (const bad of ['{nope', 'null', '[]', '"x"', '42', '{"clients":"x","items":{},"numbers":5}']) assert.deepEqual(parseStore(bad), emptyStore(), bad);
  const got = parseStore(JSON.stringify({ draft: 'text', drafts: { receipt: { number: 'REC-1' }, evil: {}, quote: [] }, clients: [null, { name: '' }, { name: 'Ann', address: 5, extra: 'x' }], items: [{ description: 'Tea', rate: '2.5' }, { description: 'Bad', rate: 'x' }, {}], numbers: ['A', 7, null, ''], repeats: [{ every: 'monthly' }] }));
  assert.equal(got.draft, null);
  assert.deepEqual(Object.keys(got.drafts), ['receipt']);
  assert.deepEqual(got.clients, [{ name: 'Ann', address: '5', email: '', phone: '', taxId: '' }]);
  assert.deepEqual(got.items, [{ description: 'Tea', rate: 2.5, unit: '' }]);
  assert.deepEqual(got.numbers, ['A', '7']);
  assert.deepEqual(got.repeats, []);
  assert.deepEqual(loadStore(storage({ locked: true })), emptyStore());
  assert.deepEqual(loadStore(undefined), emptyStore());
  // Whatever came back, a normalized draft from it is safe to draw.
  assert.doesNotThrow(() => totals(normalize(parseStore('{"draft":{"lines":[null,{"rate":"x"}],"payments":"no"}}').draft, D)));
});

test('the store: a full browser keeps the open draft and drops the rest first', () => {
  const draft = normalize(sampleInvoice(D), D), store = { ...emptyStore(), draft, clients: Array.from({ length: 200 }, (_, i) => ({ name: 'Customer ' + i, address: 'x'.repeat(200) })), numbers: Array.from({ length: 500 }, (_, i) => 'INV-' + i) };
  const roomy = storage();
  assert.equal(saveStore(roomy, store), 'saved');
  assert.equal(parseStore(roomy.data.get(STORE_KEY)).clients.length, 200);
  const tight = storage({ limit: JSON.stringify({ draft, drafts: {} }).length + 3000 });
  assert.equal(saveStore(tight, store), 'trimmed');
  const back = parseStore(tight.data.get(STORE_KEY));
  assert.equal(back.draft.number, 'INV-0042', 'the draft survived');
  assert.equal(back.draft.lines.length, 3);
  // So full that nothing fits: says so, and what was there before is left as it was.
  const full = storage({ limit: 10 });
  full.data.set(STORE_KEY, '{"draft":{"number":"OLD"}}');
  assert.equal(saveStore(full, store), 'failed');
  assert.equal(parseStore(full.data.get(STORE_KEY)).draft.number, 'OLD');
  assert.equal(saveStore(storage({ locked: true }), store), 'failed');
});
