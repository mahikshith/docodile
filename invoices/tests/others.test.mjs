// What a bill says beyond the usual columns: nothing found is lost when a pile goes into one Excel file.
import test from 'node:test';
import assert from 'node:assert/strict';
import { rowsFromItems, appendToBook } from '../dist/invoice-read.js';
import { readPages } from '../dist/reading.js';
import { columnsFor, readBooks } from '../dist/formats.js';
import { sharedOthers, restOf, cleanOthers } from '../dist/own-fields.js';
import { cleanBill } from '../dist/library.js';

// A page set out in columns: [x, y, words].
const page = (cells) => rowsFromItems(cells.map(([x, y, str]) => ({ str, x, y: 800 - y, size: 10, width: str.length * 5 })), { width: 600, height: 800 });
const bill = (n, extra = [], heads = [], values = []) => { const r = readPages([page([[40, 40, 'Pine Supplies Ltd'], [40, 54, '4 Mill Lane'], [40, 68, 'Leeds LS1 4AB'], [380, 40, 'Invoice No: P-' + n], [380, 54, 'Invoice Date: 0' + n + '/03/2026'], ...extra, [40, 120, 'Bill To:'], [40, 134, 'Oak Ltd'], [40, 148, '9 High Street'],
  [40, 220, 'Description'], [330, 220, 'Qty'], [400, 220, 'Price'], [500, 220, 'Amount'], ...heads, [40, 236, 'Shirts'], [330, 236, '2'], [400, 236, '10.00'], [500, 236, '20.00'], ...values, [400, 290, 'Total'], [500, 290, '20.00']])], { suppliers: [] }); return { ...r, file: n + '.pdf', status: 'ok' }; };
const cells = (book, sheet = 0) => book[0].sheets[sheet].rows.map((row) => row.map((c) => c?.v ?? c));

test('a label with no column is kept with its words, and what was read already is not said twice', () => {
  const r = bill(1, [[380, 68, 'Project: Harbour'], [380, 82, 'Vehicle:'], [440, 82, 'LK21 ABC'], [380, 96, 'Tel: 0113 496 0000']]);
  assert.deepEqual(r.others.map((o) => [o.name, o.value]), [['Project', 'Harbour'], ['Vehicle', 'LK21 ABC'], ['Tel', '0113 496 0000']]);
  assert.equal(r.fields.number, 'P-1'); assert.equal(r.fields.total, 20);
});

test('ten bills, some with a detail the others lack: shared ones get a column, single ones go under Other details', () => {
  const list = Array.from({ length: 10 }, (_, i) => bill(i, i < 2 ? [[380, 68, i ? 'PROJECT: Quay' : 'Project: Harbour']] : i === 5 ? [[380, 68, 'Driver: Sam']] : []));
  assert.deepEqual(sharedOthers(list), ['Project']);
  const { columns } = columnsFor(list), [head, ...rows] = cells(readBooks(list, { columns })), at = (name) => head.indexOf(name);
  assert.ok(at('Project') > 0 && at('Other details') > 0 && head.at(-1) === 'Checked', head.join());
  assert.deepEqual(rows.slice(0, 3).map((r) => r[at('Project')]), ['Harbour', 'Quay', '']);
  assert.equal(rows[5][at('Other details')], 'Driver: Sam'); assert.equal(rows[0][at('Other details')], '');
  assert.equal(rows.length, 11, 'ten bills and their sum');
});

test('a column turned off stays away, and its words do not turn up under Other details', () => {
  const list = [bill(1, [[380, 68, 'Project: Harbour']]), bill(2, [[380, 68, 'Project: Quay'], [380, 82, 'Driver: Sam']])], off = ['x:Project'], { columns } = columnsFor(list, { off });
  assert.ok(!columns.some((c) => c.key === 'x:Project'));
  const [head, , second] = cells(readBooks(list, { columns, off })); assert.equal(second[head.indexOf('Other details')], 'Driver: Sam');
  assert.ok(!columnsFor(list, { off: ['x:Project', 'Other details'] }).columns.some((c) => /^x:|Other/.test(c.key)));
  // Bills with nothing more to say get the usual columns and no empty ones.
  assert.ok(!columnsFor([bill(3), bill(4)]).columns.some((c) => /^x:|Other/.test(c.key)));
});

test('a column of the table nobody knows (a size, a batch) keeps its place on the line and leaves the numbers alone', () => {
  const list = [bill(1, [], [[250, 220, 'Size']], [[250, 236, '12']]), bill(2)];
  assert.deepEqual(list[0].lines[0].more, { Size: '12' }); assert.equal(list[0].lines[0].quantity, 2); assert.equal(list[0].lines[0].description, 'Shirts');
  for (const layout of ['book', 'flat', 'tabs', 'each']) assert.ok(JSON.stringify(readBooks(list, { layout })).includes('"Size"'), layout);
  const lines = cells(readBooks(list), 1); assert.equal(lines[0].at(-1), 'Size'); assert.deepEqual(lines.slice(1).map((r) => r.at(-1)), ['12', '']);
  assert.ok(!JSON.stringify(readBooks(list, { off: ['l:Size'] })).includes('"Size"'));
});

test('adding to an Excel file made earlier: a column it lacks is added at its right end', () => {
  const book = { sheets: [{ name: 'Mine', rows: [['Total', 'Invoice number', 'My notes'], [5, 'OLD-1', 'keep me']] }] }, r = bill(1, [[380, 68, 'Project: Harbour']], [[250, 220, 'Size']], [[250, 236, '12']]);
  const got = appendToBook(book, [r], [{ name: 'Project', of: (x) => restOf(x).split(': ')[1] || '' }, { name: 'Empty', of: () => '' }]);
  assert.deepEqual(got.book.sheets[0].rows, [['Total', 'Invoice number', 'My notes', 'Project'], [5, 'OLD-1', 'keep me'], [20, 'P-1', '', 'Harbour']]);
  assert.equal(got.book.sheets[1].rows[0].at(-1), 'Size');
});

test('a kept bill keeps them, and broken ones are dropped', () => {
  const r = bill(1, [[380, 68, 'Project: Harbour']], [[250, 220, 'Size']], [[250, 236, '12']]), kept = cleanBill(JSON.parse(JSON.stringify(r)));
  assert.deepEqual(kept.others, r.others); assert.deepEqual(kept.lines[0].more, { Size: '12' });
  assert.deepEqual(cleanOthers([null, {}, { name: 'A' }, { name: '  ', value: 'x' }, 5]), []); assert.deepEqual(cleanBill({ fields: {} }).others, []);
});
