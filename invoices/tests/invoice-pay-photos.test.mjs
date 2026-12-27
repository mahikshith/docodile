// Swiss QR-bill, Pix and photos: the codes against the published examples, and the page they are drawn on.
import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyInvoice, sampleInvoice, normalize, emptyLine, payString, totals, MAX_PHOTOS } from '../dist/invoice-model.js';
import { addressParts, qrReference, rfReference, ibanGood, isQrIban, crc16, pixKey } from '../dist/pay-codes.js';
import { invoicePdf } from '../dist/invoice-pdf.js';
import { invoiceDoc } from '../dist/formats.js';
import { toDocx } from '../dist/docx-write.js';
import { deriveDoc } from '../dist/library.js';
import { makeRepeat } from '../dist/invoice-plan.js';
import { unzipSync } from '../dist/vendor/fflate.mjs';
import * as libs from './helpers/node-libs.mjs';
import { pdfPages } from './helpers/pdf-pages.mjs';

const D = new Date(2026, 2, 9);
const line = (description, quantity, rate) => ({ ...emptyLine(), description, quantity, rate });
const swiss = (over = {}, pay = {}) => normalize({ ...emptyInvoice(D), number: 'INV-0042', currency: 'CHF', from: { name: 'Muster & Söhne', address: 'Musterstrasse 12a\n8000 Zürich' }, to: { name: 'Simon Glarner', address: 'Bächliwis 55\n8184 Bachenbülach' }, lines: [line('Beratung', 3, 526.5)], ...over, pay: { type: 'swiss', iban: 'CH58 0079 1123 0008 8901 2', ...pay } }, D);
const textOf = async (bytes) => (await pdfPages(bytes)).map((p) => p.lines.map((l) => l.spans.map((x) => x.text).join(' ')).join('\n'));
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

test('references: the examples printed in the Swiss guidelines', () => {
  assert.equal(qrReference('21000000000313947143000901'), '210000000003139471430009017');
  assert.equal(rfReference('539007547034'), 'RF18539007547034');
  assert.equal(qrReference('no digits'), ''); assert.equal(qrReference('INV-0000'), '', 'all zeros is not allowed');
  assert.equal(rfReference('---'), '');
  assert.ok(rfReference('R-' + '9'.repeat(40)).length <= 25);
  assert.ok(ibanGood('CH5800791123000889012')); assert.ok(!ibanGood('CH5800791123000889013'));
  assert.ok(isQrIban('CH4431999123000889012')); assert.ok(!isQrIban('CH5800791123000889012'));
});

test('addresses: split the way people type them, and never guessed', () => {
  assert.deepEqual(addressParts('A', 'Bahnhofstrasse 1a\n8001 Zürich'), { name: 'A', street: 'Bahnhofstrasse', house: '1a', postcode: '8001', town: 'Zürich', country: 'CH' });
  assert.equal(addressParts('A', 'z. Hd. Frau Keller\nSeeweg 5-7, CH-6003 Luzern, Schweiz').house, '5-7');
  assert.equal(addressParts('A', 'FL-9490 Vaduz').country, 'LI');
  assert.equal(addressParts('A', 'Hauptstr. 3\n78462 Konstanz\nDeutschland').country, 'DE');
  assert.equal(addressParts('A', 'Hauptstr. 3\n78462 Konstanz'), null, 'five digits and no country: which one is not known');
  assert.equal(addressParts('A', '10 Downing Street\nLondon SW1A 2AA'), null);
  assert.equal(addressParts('', '8001 Zürich'), null); assert.equal(addressParts('A', ''), null);
});

test('swiss code: every line in its place', () => {
  const got = payString(swiss()), rows = got.text.split('\n');
  assert.equal(got.why, ''); assert.equal(rows.length, 31); assert.equal(rows[30], 'EPD');
  assert.deepEqual(rows.slice(0, 11), ['SPC', '0200', '1', 'CH5800791123000889012', 'S', 'Muster & Söhne', 'Musterstrasse', '12a', '8000', 'Zürich', 'CH']);
  assert.deepEqual(rows.slice(11, 18), Array(7).fill(''));
  assert.deepEqual(rows.slice(18, 27), ['1579.50', 'CHF', 'S', 'Simon Glarner', 'Bächliwis', '55', '8184', 'Bachenbülach', 'CH']);
  assert.equal(rows[27], 'SCOR'); assert.match(rows[28], /^RF\d\dINV0042$/); assert.equal(rows[29], 'Invoice INV-0042');
  const qrr = payString(swiss({}, { iban: 'CH4431999123000889012' })).text.split('\n');
  assert.equal(qrr[27], 'QRR'); assert.equal(qrr[28].length, 27);
  assert.deepEqual(payString(swiss({ to: { name: 'Someone', address: 'Paris' } })).text.split('\n').slice(20, 27), Array(7).fill(''), 'a payer we can’t place is left for them to write in');
});

test('swiss code: says what is missing instead of making a bad code', () => {
  for (const [inv, why] of [[swiss({ currency: 'USD' }), /francs and euros/], [swiss({}, { iban: 'CH00' }), /full Swiss IBAN/], [swiss({}, { iban: 'DE89370400440532013000' }), /full Swiss IBAN/], [swiss({ from: { name: 'A', address: 'Zürich' } }), /postcode with town/], [swiss({ currency: 'EUR' }, { iban: 'CH4431999123000889012' }), /only takes francs/], [swiss({ lines: [line('x', 1, 0)] }), /nothing left/], [swiss({ number: 'ABC' }, { iban: 'CH4431999123000889012' }), /needs a digit/]]) { const got = payString(inv); assert.equal(got.text, ''); assert.match(got.why, why); }
  assert.ok(payString(swiss({ currency: 'EUR' })).text);
  const odd = payString(swiss({ from: { name: 'Łódź 你好 “Shop”', address: 'Weg 1\n8000 Zürich' } })).text.split('\n')[5];
  assert.equal(odd, 'Łódź "Shop"');
});

test('swiss slip: on the page when it fits, else on a page of its own, in the invoice’s language', async () => {
  const one = await invoicePdf(swiss(), libs); assert.equal(one.pages, 1);
  const [words] = await textOf(one.bytes); for (const w of ['Payment part', 'Receipt', 'Account / Payable to', 'CH58 0079 1123 0008 8901 2', '1 579.50', 'Acceptance point', 'Payable by', 'Simon Glarner']) assert.ok(words.includes(w), w);
  assert.ok(one.areas.some((a) => a.part === 'pay'));
  const full = swiss({ lines: Array.from({ length: 24 }, (_, i) => line('Line ' + i, 1, 10)) }); full.settings.language = 'de';
  const two = await invoicePdf(full, libs); assert.equal(two.pages, 2); assert.match((await textOf(two.bytes))[1], /Zahlteil/);
  for (const change of [{ page: 'Letter' }, { template: 'column' }, { layout: { paper: 'tint' } }]) { const inv = swiss(); inv.settings = normalize({ settings: { ...inv.settings, ...change } }).settings; assert.equal((await invoicePdf(inv, libs)).pages, 2, JSON.stringify(change)); }
  // A long name, a font of its own and no payer to print.
  const long = swiss({ from: { name: 'Gesellschaft für ausserordentlich lange Namen und Dienstleistungen AG Zürich', address: 'Musterstrasse 12a\n8000 Zürich' }, to: { name: '', address: '' }, number: 'Ž-77' }); long.settings.font = 'lato';
  assert.match((await textOf((await invoicePdf(long, libs)).bytes)).join('\n'), /Payable by \(name\/address\)/);
});

test('pix: the checksum, the keys and the fields', () => {
  assert.equal(crc16('123456789'), '29B1');
  assert.equal(crc16('00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-4266554400005204000053039865802BR5913Fulano de Tal6008BRASILIA62070503***6304'), '1D3D');
  assert.equal(pixKey('529.982.247-25'), '52998224725'); assert.equal(pixKey('529.982.247-26'), ''); assert.equal(pixKey('11.222.333/0001-81'), '11222333000181');
  assert.equal(pixKey('+55 (11) 98765-4321'), '+5511987654321'); assert.equal(pixKey('(11) 98765-4321'), '+5511987654321'); assert.equal(pixKey('11987654321'), '', 'could be a mistyped CPF');
  assert.equal(pixKey('Eu@Banco.com.br'), 'eu@banco.com.br'); assert.equal(pixKey('123E4567-E12B-12D1-A456-426655440000'), '123e4567-e12b-12d1-a456-426655440000'); assert.equal(pixKey('12.ABC.345/01DE-35'), '12ABC34501DE35');
  const inv = normalize({ ...emptyInvoice(D), number: 'INV-0042', currency: 'BRL', from: { name: 'Padaria São João e Irmãos Ltda' }, lines: [line('Pão', 2, 12.5)], pay: { type: 'pix', pix: 'eu@banco.com.br', city: 'São Paulo' } }, D), { text } = payString(inv);
  assert.ok(text.includes('540525.00')); assert.ok(text.includes('5925Padaria Sao Joao e Irmaos')); assert.ok(text.includes('6009Sao Paulo')); assert.ok(text.includes('0507INV0042')); assert.equal(crc16(text.slice(0, -4)), text.slice(-4));
  assert.match(payString({ ...inv, currency: 'USD' }).why, /reais/); assert.match(payString({ ...inv, pay: { ...inv.pay, city: '' } }).why, /city/);
});

test('photos: cleaned, drawn, in Word, and only where they belong', async () => {
  const photo = { data: PNG, width: 1200, height: 900, caption: 'Before the work' }, inv = normalize({ ...sampleInvoice(D), photos: [photo, { ...photo, caption: 'After' }, { ...photo, caption: '' }, { data: 'javascript:alert(1)' }, null] }, D);
  assert.equal(inv.photos.length, 3); assert.equal(normalize({ photos: Array(40).fill(photo) }).photos.length, MAX_PHOTOS); assert.deepEqual(normalize({ photos: 'x' }).photos, []);
  const got = await invoicePdf(inv, libs), words = (await textOf(got.bytes)).join('\n'); assert.match(words, /Before the work/); assert.ok(got.areas.some((a) => a.part === 'photos')); assert.equal(totals(inv).total, totals(sampleInvoice(D)).total);
  const many = await invoicePdf(normalize({ ...sampleInvoice(D), photos: Array(12).fill(photo) }, D), libs); assert.ok(many.pages >= 3 && many.pages <= 5, String(many.pages));
  const files = Object.keys(unzipSync(await toDocx(invoiceDoc(inv)))); assert.equal(files.filter((f) => /media\//.test(f)).length, 3);
  const doc = { id: 'a', invoice: { ...inv, kind: 'quote' } };
  assert.equal(deriveDoc(doc, 'invoice', 'INV-9', D).invoice.photos.length, 3); for (const kind of ['copy', 'credit', 'receipt']) assert.equal(deriveDoc(doc, kind, 'X-1', D).invoice.photos.length, 0, kind);
  assert.equal(makeRepeat(inv, 'monthly', D).invoice.photos.length, 0);
});
