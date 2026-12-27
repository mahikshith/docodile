import test from 'node:test';
import assert from 'node:assert/strict';
import { invoicePdf } from '../dist/invoice-pdf.js';
import { invoiceDoc } from '../dist/formats.js';
import { sampleInvoice, normalize, cleanLayout, PART_KEYS, TEMPLATES } from '../dist/invoice-model.js';
import * as libs from './helpers/node-libs.mjs';

const full = (order, more = {}) => { const s = sampleInvoice(new Date(2026, 4, 1)); return normalize({ ...s, notes: 'NOTEWORDS', payment: 'PAYWORDS', termsText: 'TERMWORDS', reverseCharge: true, pay: { ...s.pay, type: 'link', url: 'https://pay.example/1' }, photos: [], settings: { ...s.settings, signature: true, ...more, layout: { ...s.settings.layout, ...(more.layout || {}), order } } }); };
const wordsOf = async (bytes) => { const pdf = await (await libs.pdfjs()).getDocument({ data: bytes, ...libs.pdfjsOptions() }).promise, out = []; for (let i = 1; i <= pdf.numPages; i++) for (const x of (await (await pdf.getPage(i)).getTextContent()).items) if (x.str.trim()) out.push({ str: x.str, page: i, y: x.transform[5] }); return out; };

test('an order with holes, doubles or rubbish becomes a whole one', () => {
  assert.deepEqual(cleanLayout({}).order, PART_KEYS); assert.deepEqual(cleanLayout({ order: ['photos', 'photos', 'x', null, 'notes'] }).order, ['photos', 'notes', 'payment', 'terms', 'code', 'signature']); assert.deepEqual(cleanLayout({ order: 'photos' }).order, PART_KEYS);
});
test('every look prints the parts in the chosen order, and none on top of another', async () => {
  for (const { id } of TEMPLATES) for (const notes of ['', 'below']) for (const order of [PART_KEYS, [...PART_KEYS].reverse(), ['signature', 'terms', 'photos', 'code', 'notes', 'payment']]) {
    const inv = full(order, { template: id, layout: { notes } }), { bytes, areas } = await invoicePdf(inv, libs), words = await wordsOf(bytes), at = (w) => { const x = words.find((i) => i.str.replace(/\s+/g, ' ').toLowerCase().includes(w.toLowerCase())); assert.ok(x, id + ': no ' + w); return x.page * 10000 - x.y; };
    const spots = { notes: at('NOTEWORDS'), payment: at('PAYWORDS'), terms: at('TERMWORDS'), code: at('Pay online'), signature: at('Signature') }, want = order.filter((k) => spots[k]);
    assert.deepEqual(Object.keys(spots).sort((a, b) => spots[a] - spots[b]), want, id + ' ' + order);
    const low = areas.filter((a) => ['words', 'pay'].includes(a.part)); for (const a of low) for (const b of low) if (a !== b && a.page === b.page && a.x < b.x + b.w && b.x < a.x + a.w) assert.ok(a.y >= b.y + b.h - 0.012 || b.y >= a.y + a.h - 0.012, id + ': parts overlap for ' + order);
  }
});
test('Word follows the same order', () => {
  const said = invoiceDoc(full(['terms', 'code', 'notes', 'payment', 'signature', 'photos'])).blocks.filter((b) => b.t === 'p').map((b) => b.runs.map((r) => r.text).join('')).join('|'); assert.match(said, /TERMWORDS.*Pay.*NOTEWORDS.*PAYWORDS/);
});
