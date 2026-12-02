import test from 'node:test';
import assert from 'node:assert/strict';
import { inputBudget, fitFiles, photoSide, MAX_PHOTOS } from '../dist/limits.js';

test('the budget follows the device memory', () => {
  assert.equal(inputBudget(2), 150_000_000);
  assert.equal(inputBudget(4), 300_000_000);
  assert.equal(inputBudget(8), 600_000_000);
  assert.equal(inputBudget(undefined), 300_000_000);
});

test('files past the count or the budget are left out, with a reason', () => {
  assert.deepEqual(fitFiles([1, 1, 1], { max: 5 }), { take: 3, note: '' });
  const many = fitFiles(Array(10).fill(1), { have: 498, max: MAX_PHOTOS, noun: 'photos' });
  assert.equal(many.take, 2); assert.match(many.note, /Up to 500 photos/);
  const heavy = fitFiles([100e6, 100e6, 100e6, 100e6], { budget: 300e6 });
  assert.equal(heavy.take, 3); assert.match(heavy.note, /300 MB/);
  assert.equal(fitFiles([50e6], { haveBytes: 280e6, budget: 300e6 }).take, 0);
});

test('best fit keeps a small pile of photos and shrinks a big one', () => {
  assert.equal(photoSide('fit', 20e6), 0);
  assert.equal(photoSide('fit', 900e6), 2400);
  assert.equal(photoSide('original', 900e6), 0);
  assert.equal(photoSide('small', 1), 1600);
});
