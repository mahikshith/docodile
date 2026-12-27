import test from 'node:test';
import assert from 'node:assert/strict';
import { readLine } from '../dist/quick-line.js';
import { habitOf, habitWords, expected } from '../dist/pay-habit.js';
import { emptyInvoice, emptyLine, normalize } from '../dist/invoice-model.js';

const L = (r) => r.lines.map((l) => [l.quantity, l.description, l.rate, l.unit].filter((x) => x !== '').join('|'));
test('an invoice from one line: who, what, how many, how much', () => {
  const cases = [
    ['Harbor Coffee, kitchen refit 1280, 3 materials at 45', 'Harbor Coffee', ['1|Kitchen refit|1280', '3|Materials|45']],
    ['Harbor Coffee, kitchen refit $1,280.50, 2.5 hours of painting at $40', 'Harbor Coffee', ['1|Kitchen refit|1280.5', '2.5|Painting|40|hours']],
    ['invoice for Lucy Alvarez: garden tidy 180', 'Lucy Alvarez', ['1|Garden tidy|180']],
    ['Garden tidy 180 for Lucy Alvarez', 'Lucy Alvarez', ['1|Garden tidy|180']],
    ['Pine & Sons; oak shelving £640; delivery 25', 'Pine & Sons', ['1|Oak shelving|640', '1|Delivery|25']],
    ['Meridian Dental, website 1.234,56 €, hosting 12 months at 9,99', 'Meridian Dental', ['1|Website|1234.56', '12|Hosting|9.99|months']],
    ['Bob, logs 3 x 45', 'Bob', ['3|Logs|45']],
    ['Bob, 3x logs @ 45 each', 'Bob', ['3|Logs|45']],
    ['Bob, 4 hours at 60', 'Bob', ['4|Work|60|hours']],
    ['Bob, $300 for roof repair', 'Bob', ['1|Roof repair|300']],
    ['Bob, paint and brushes 60', 'Bob', ['1|Paint and brushes|60']],
    ['Bob, refit 1280 and 3 materials at 45', 'Bob', ['1|Refit|1280', '3|Materials|45']],
    ['Smith and Co, refit 1280', 'Smith and Co', ['1|Refit|1280']],
    ['Bob, still to agree', 'Bob', ['1|Still to agree|0']],
    ['3 Brothers Ltd, tiles 90', '3 Brothers Ltd', ['1|Tiles|90']],
    ['', '', []], ['   ,,, ;; ', '', []], ['💚', '💚', []],
  ];
  for (const [typed, to, lines] of cases) { const got = readLine(typed); assert.equal(got.to, to, typed); assert.deepEqual(L(got), lines, typed); }
});
test('one line: known customers and saved items, tax, discount and days to pay', () => {
  const clients = ['Harbor Coffee Co', 'Pine & Sons Joinery Ltd'], items = [{ description: 'Site visit', rate: 75, unit: '' }];
  let r = readLine('harbor coffee co kitchen refit 1280 and 3 materials at 45', { clients, items }); assert.equal(r.to, 'Harbor Coffee Co'); assert.deepEqual(L(r), ['1|Kitchen refit|1280', '3|Materials|45']);
  r = readLine('Harbor Coffee, site visit, 10% off, VAT 20%, due in 14 days', { clients, items }); assert.equal(r.to, 'Harbor Coffee Co'); assert.deepEqual(L(r), ['1|Site visit|75']); assert.equal(r.discount, 10); assert.deepEqual(r.tax, { name: 'VAT', rate: 20 }); assert.equal(r.days, 14);
  r = readLine('Create an invoice for Harbor Coffee Co, refit 100, 8.25% sales tax, net 30', { clients }); assert.equal(r.to, 'Harbor Coffee Co'); assert.deepEqual(r.tax, { name: 'Sales tax', rate: 8.25 }); assert.equal(r.days, 30);
  assert.equal(readLine('x'.repeat(100000)).to.length <= 2000, true);
  const t = Date.now(); readLine('a 1 '.repeat(500)); readLine('1 a at '.repeat(280)); assert.ok(Date.now() - t < 1500, 'slow on nonsense: ' + (Date.now() - t));
});
const doc = (name, due, paid, amount = 100, state = 'sent') => ({ id: name + due, state, invoice: normalize({ ...emptyInvoice(new Date(2026, 0, 1)), number: due, date: '2026-01-01', terms: 'custom', due, to: { name, address: '', email: '', phone: '', taxId: '' }, lines: [{ ...emptyLine(), description: 'x', quantity: 1, rate: amount }], payments: paid ? [{ id: 'p', date: paid, amount, note: '' }] : [] }, new Date(2026, 0, 1)) });
test('who pays on time: from two paid invoices on, the middle one', () => {
  const docs = [doc('Late Ltd', '2026-02-01', '2026-02-13'), doc('late ltd ', '2026-03-01', '2026-03-11'), doc('Late Ltd', '2026-04-01', '2026-06-30'), doc('Once', '2026-02-01', '2026-02-20'), doc('Early', '2026-02-10', '2026-02-01'), doc('Early', '2026-03-10', '2026-03-05'), doc('Late Ltd', '2026-07-01'), doc('Once', '2026-07-05'), doc('Late Ltd', '2026-01-02')];
  assert.equal(habitWords(habitOf(docs, 'Late Ltd')), 'Usually pays 12 days late'); assert.equal(habitOf(docs, 'Once'), null); assert.equal(habitWords(habitOf(docs, 'Early')), 'Usually pays 7 days early'); assert.equal(habitOf(docs, ''), null);
  assert.equal(habitWords({ days: 0 }), 'Usually pays on time');
  const next = expected(docs, '2026-06-30'); assert.deepEqual(next.map((x) => [x.doc.invoice.to.name, x.day, x.sure]), [['Once', '2026-07-05', false], ['Late Ltd', '2026-07-13', true]]);
});
