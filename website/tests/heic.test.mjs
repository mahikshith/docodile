import test from 'node:test';
import assert from 'node:assert/strict';
import { detectFormat, targets } from '../dist/convert.js';
import { isHeic } from '../dist/heic.js';
import { outputType } from '../dist/images.js';
import { routeNote } from '../dist/notes.js';

test('HEIC and HEIF photos are recognised by name and type', () => {
  assert.equal(detectFormat({ name: 'IMG_0001.HEIC', type: '' }), 'heic');
  assert.equal(detectFormat({ name: 'photo.heif', type: '' }), 'heic');
  assert.equal(detectFormat({ name: 'photo', type: 'image/heif' }), 'heic');
  assert.ok(isHeic({ name: 'IMG_0001.HEIC' }));
  assert.ok(isHeic({ name: 'x', type: 'image/heic' }));
  assert.ok(!isHeic({ name: 'x.jpg', type: 'image/jpeg' }));
});

test('HEIC converts to the usual picture formats and PDF', () => {
  for (const to of ['jpg', 'png', 'webp', 'pdf']) assert.ok(targets('heic').includes(to), to);
});

test('keeping the format turns an iPhone photo into a JPG', () => {
  assert.equal(outputType('image/heic', 'keep'), 'image/jpeg');
  assert.equal(outputType('image/png', 'keep'), 'image/png');
});

test('the HEIC note says what is left behind', () => {
  assert.match(routeNote('heic', 'jpg').rows.find((r) => r[0] === 'Drops')[1], /Live Photo/);
});
