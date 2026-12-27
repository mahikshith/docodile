import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyInvoice, emptyLine, normalize, totals, titleOf, taxIdLine, lawFacts, invoicesFromRows } from '../dist/invoice-model.js';
import { idTrouble, settleGst, setGst, gstRates, placeOf, betweenStates, landChecks, landRemark, readGov, landOfId } from '../dist/tax-rules.js';
import { invoiceSheet, invoiceDoc } from '../dist/formats.js';

const D = new Date(2026, 11, 27), MH = '27AAPFU0939F1ZV';
// The last sign of a GSTIN worked out here, so the tests can have one of any state.
const gstin = (start) => [...'0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ'].map((c) => start + c).find((s) => !idTrouble('IN', s));
const make = (land, over = {}) => normalize({ ...emptyInvoice(D), land, ...over, from: { ...emptyInvoice(D).from, name: 'Me', address: 'Mumbai, Maharashtra', ...over.from }, to: { ...emptyInvoice(D).to, name: 'You', ...over.to }, lines: over.lines || [{ ...emptyLine(), description: 'Work', quantity: 1, rate: 1000, code: '9983' }] }, D);
const india = (over = {}) => { const inv = make('IN', { currency: 'INR', from: { taxId: MH }, ...over }); setGst(inv, over.rates || [18], []); settleGst(inv); return inv; };
const names = (inv) => totals(inv).taxes.map((t) => t.name + ' ' + t.rate + ' ' + t.amount);

test('tax numbers: real ones pass, one changed sign is caught', () => {
  for (const [land, id] of [['IN', MH], ['GB', 'GB 980 7806 84'], ['AU', '51 824 753 556'], ['NZ', '49-091-850'], ['NZ', '136410132'], ['CA', '12302 6635 RT0001'], ['CH', 'CHE-100.155.212 MWST'], ['DE', 'DE123456789'], ['FR', 'FR 40 303 265 045'], ['ZA', '4123456789'], ['AE', '100123456789003'], ['IN', 'GSTIN: ' + MH], ['AU', 'ABN 51824753556'], ['JP', 'T1234'], ['', 'anything']]) assert.equal(idTrouble(land, id), '', land + ' ' + id);
  for (const [land, id] of [['IN', '27AAPFU0939F1ZO'], ['IN', '99AAPFU0939F1ZV'], ['GB', '980780685'], ['AU', '51824753557'], ['NZ', '136410133'], ['CA', '123026636'], ['CH', 'CHE-100.155.213'], ['DE', 'DE12'], ['US', '123-45-6789']]) assert.ok(idTrouble(land, id), land + ' ' + id);
  assert.equal(idTrouble('US', '12-3456789'), ''); assert.equal(landOfId(MH), 'IN'); assert.equal(landOfId('hello'), '');
});
test('India: the two states decide between CGST + SGST and IGST', () => {
  assert.deepEqual(names(india()), ['CGST 9 9000', 'SGST 9 9000']);
  assert.deepEqual(names(india({ to: { taxId: gstin('29AAPFU0939F1Z') } })), ['IGST 18 18000']);
  assert.deepEqual(names(india({ to: { address: '4 MG Road\nBengaluru, Karnataka 560001' } })), ['IGST 18 18000']);
  assert.deepEqual(names(india({ from: { taxId: gstin('04AAPFU0939F1Z') } })), ['CGST 9 9000', 'UTGST 9 9000']);
  assert.deepEqual(names(india({ place: '96' })), ['IGST 18 18000']);
  const inv = india({ to: { taxId: gstin('29AAPFU0939F1Z') } }); inv.place = '27'; assert.equal(settleGst(inv), true); assert.equal(settleGst(inv), false); assert.deepEqual(names(inv), ['CGST 9 9000', 'SGST 9 9000']);
  assert.equal(placeOf(india()), '27'); assert.equal(betweenStates(india()), false);
  assert.deepEqual(names(india({ rates: [0.25] })), ['CGST 0.125 125', 'SGST 0.125 125']);
});
test('India: two rates side by side, a cess on top, and taxes typed before the country was picked', () => {
  const inv = india({ rates: [18, 5], lines: [{ ...emptyLine(), description: 'a', quantity: 1, rate: 100 }, { ...emptyLine(), description: 'b', quantity: 1, rate: 100, tax: 'gst5' }, { ...emptyLine(), description: 'c', quantity: 1, rate: 100, tax: 'none' }] });
  assert.deepEqual(names(inv), ['CGST 9 900', 'SGST 9 900', 'CGST 2.5 250', 'SGST 2.5 250']); assert.equal(totals(inv).total, 32300);
  inv.to.taxId = gstin('29AAPFU0939F1Z'); settleGst(inv); assert.deepEqual(names(inv), ['IGST 18 1800', 'IGST 5 500']); assert.deepEqual(gstRates(normalize(inv, D)), [18, 5]);
  inv.taxes.push({ id: 'c', name: 'Cess', rate: 1 }); settleGst(inv); assert.equal(inv.taxes.at(-1).name, 'Cess'); assert.equal(totals(inv).taxes.at(-1).amount, 100);
  for (const [old, want] of [[[{ id: 'a', name: 'CGST', rate: 9 }, { id: 'b', name: 'SGST', rate: 9 }], [18]], [[{ id: 'a', name: 'GST', rate: 5 }], [5]], [[{ id: 'a', name: 'Tax', rate: 0 }], [0]], [[{ id: 'a', name: 'Luxury', rate: 7 }], []]]) { const i = make('IN', { taxes: old }); settleGst(i); assert.deepEqual(gstRates(i), want); }
});
test('the title, the number’s name and the facts follow the country', () => {
  assert.equal(titleOf(india()), 'Tax invoice'); assert.equal(titleOf(india({ noGst: true })), 'Bill of supply'); assert.equal(totals(india({ noGst: true })).tax, 0);
  assert.equal(titleOf(india({ from: { taxId: '' } })), 'Invoice'); assert.equal(taxIdLine(india(), 'from'), 'GSTIN: ' + MH);
  assert.deepEqual(lawFacts(india()), [['Place of supply', 'Maharashtra (27)'], ['Reverse charge', 'No']]);
  assert.match(landRemark(india({ place: '96', rates: [0] })), /bond or letter of undertaking/); assert.equal(titleOf(india({ place: '96', rates: [0] })), 'Tax invoice');
  const au = make('AU', { from: { taxId: '51 824 753 556' }, taxes: [{ id: 't', name: 'GST', rate: 10 }] }); assert.equal(titleOf(au), 'Tax invoice'); au.taxes[0].rate = 0; assert.equal(titleOf(au), 'Invoice');
  assert.equal(taxIdLine(make('GB', { from: { taxId: 'GB 980 7806 84' } }), 'from'), 'VAT No.: GB 980 7806 84'); assert.equal(taxIdLine(make('', { from: { taxId: 'EIN 12-3456789' } }), 'from'), 'EIN 12-3456789'); assert.equal(taxIdLine(make('US', { from: { taxId: '12-3456789' } }), 'from'), 'Tax ID: 12-3456789');
  assert.equal(taxIdLine(make('IN', { to: { taxId: 'DE123456789' } }), 'to'), 'Tax ID: DE123456789');
  // An invoice from before there were countries is left as it was.
  const old = normalize({ ...emptyInvoice(D), land: undefined, from: { taxId: MH }, taxes: [{ id: 'a', name: 'CGST', rate: 9 }] }, D); assert.equal(titleOf(old), 'Invoice'); assert.equal(taxIdLine(old, 'from'), 'Tax ID: ' + MH); assert.deepEqual(lawFacts(old), []);
});
test('what is missing is said, and only what that country asks', () => {
  const say = (inv) => landChecks(inv, totals(inv)).join(' | ');
  assert.equal(say(india({ settings: { signature: true } })), ''); assert.match(say(india()), /signature/);
  assert.match(say(india({ lines: [{ ...emptyLine(), description: 'x', quantity: 1, rate: 1 }] })), /HSN or SAC/); assert.match(say(india({ number: 'INVOICE-2026-000001' })), /at most 16/);
  assert.match(say(india({ lines: [{ ...emptyLine(), description: 'x', quantity: 1, rate: 60000, code: '1' }] })), /customer’s address/); assert.match(say(india({ rates: [0] })), /Bill of supply/);
  assert.match(say(make('GB', { taxes: [{ id: 't', name: 'VAT', rate: 20 }] })), /charges VAT but your VAT No is missing/); assert.equal(say(make('US', { taxes: [{ id: 't', name: 'Sales tax', rate: 8 }] })), '');
  assert.match(say(make('US', { from: { taxId: '123-45-6789' } })), /Social Security/); assert.equal(say(make('', {})), ''); assert.equal(say({ ...india(), kind: 'quote' }), '');
});
test('the government code: from the portal’s JSON or its signed text, nothing else', async () => {
  const irn = 'ab'.repeat(32), b = (o) => Buffer.from(JSON.stringify(o)).toString('base64url'), qr = b({ alg: 'RS256' }) + '.' + b({ data: JSON.stringify({ Irn: irn, SellerGstin: MH }) }) + '.' + 's'.repeat(342);
  assert.deepEqual(readGov(qr), { irn, ack: '', qr }); assert.deepEqual(readGov(JSON.stringify([{ AckNo: 112010036563310, Irn: irn, SignedQRCode: qr }])), { irn, ack: '112010036563310', qr });
  for (const bad of ['', 'hello', '{}', '{"Irn":"12"}', 'a.b.c', '[[[[[[[[1]]]]]]]]']) assert.equal(readGov(bad), null);
});
test('a sheet with GST rates keeps the pair for each rate', () => {
  const { invoices: [inv] } = invoicesFromRows([['Customer', 'Description', 'HSN/SAC', 'Quantity', 'Price', 'Tax'], ['A', 'x', '8471', '1', '100', '18%'], ['A', 'y', '1006', '1', '100', '5%']], india(), D);
  assert.deepEqual(names(inv), ['CGST 9 900', 'SGST 9 900', 'CGST 2.5 250', 'SGST 2.5 250']); assert.deepEqual(inv.lines.map((l) => l.code), ['8471', '1006']);
});
test('Word and Excel say the same as the page', () => {
  const inv = india({ supplied: '2026-12-20', settings: { showCode: true } }), all = JSON.stringify(invoiceDoc(inv)), sheet = JSON.stringify(invoiceSheet(inv));
  for (const w of ['Tax invoice', 'GSTIN: ' + MH, 'Place of supply', 'HSN/SAC', '9983', 'Supply date']) { assert.ok(all.includes(w), 'Word: ' + w); assert.ok(sheet.includes(w), 'Excel: ' + w); }
});
