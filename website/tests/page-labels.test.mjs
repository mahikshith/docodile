import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers/node-libs.mjs';
import { roman, labelFor, tidyLabels, writeLabels, readLabels } from '../dist/conv-pdf-pages.js';
import { PDFDocument } from '../dist/vendor/pdf-lib.esm.min.js';

test('roman numerals and letters', () => {
  assert.equal(roman(4), 'iv'); assert.equal(roman(1994), 'mcmxciv');
  const ranges = [{ start: 0, style: 'r', first: 1 }, { start: 3, style: 'D', first: 1 }, { start: 6, style: 'A', prefix: 'App-', first: 1 }];
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7].map((i) => labelFor(i, ranges)), ['i', 'ii', 'iii', '1', '2', '3', 'App-A', 'App-B']);
  assert.equal(labelFor(27, [{ start: 0, style: 'a', first: 1 }]), 'bb');
});

test('the list always starts on page one and keeps one range per page', () => {
  const tidy = tidyLabels([{ start: 4, style: 'D' }, { start: 4, style: 'R' }, { start: 99, style: 'x' }], 10);
  assert.deepEqual(tidy.map((r) => [r.start, r.style]), [[0, 'D'], [4, 'R'], [9, 'D']]);
});

test('labels are written and read back, and plain numbering removes them', async () => {
  const doc = await PDFDocument.create(); for (let i = 0; i < 8; i++) doc.addPage([200, 200]);
  const bytes = await doc.save();
  const ranges = [{ start: 0, style: 'r', prefix: '', first: 1 }, { start: 4, style: 'D', prefix: 'A-', first: 5 }];
  const labelled = await writeLabels(bytes, ranges);
  assert.deepEqual(await readLabels(labelled), ranges);
  assert.match(new TextDecoder('latin1').decode(labelled), /\/PageLabels/);
  const plain = await writeLabels(labelled, [{ start: 0, style: 'D', first: 1 }]);
  assert.deepEqual(await readLabels(plain), []);
});
