// The everyday phrases from the December 2026 UI review (fable-review.md,
// section 3), plus the synonyms the palette promises. Search must take a
// sentence, forgive a typo and never strand someone.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { searchAll, closest, nearlyEqual, POPULAR } from '../dist/search.js';

const ids = (q, n = 6) => searchAll(q, n).map((r) => (r.kind === 'tool' ? r.tool.id : r.from + '>' + r.to));
const first = (q) => ids(q)[0];

test('compress a PDF, in any words', () => {
  for (const q of ['compress pdf', 'shrink pdf', 'pdf smaller', 'make my pdf smaller', 'reduce pdf size', 'compres pdf']) assert.equal(first(q), 'pdf-compress', q);
});

test('turn a photo into text: OCR comes first', () => {
  for (const q of ['photo to text', 'picture to text', 'image to text', 'turn a photo into text', 'ocr', 'screenshot to text']) assert.equal(first(q), 'ocr', q);
});

test('make an invoice', () => {
  for (const q of ['invoice', 'make an invoice', 'bill', 'create invoice']) assert.equal(first(q), 'invoice', q);
});

test('cite a website: the citation generator', () => {
  for (const q of ['cite a website', 'cite website', 'citation', 'apa', 'reference', 'how do i cite a book']) assert.equal(first(q), 'cite', q);
});

test('a HEIC photo: the HEIC routes, JPG first', () => {
  for (const q of ['convert a heic photo', 'iphone photo', 'heic', 'heic to jpg']) {
    const got = ids(q);
    assert.equal(got[0], 'heic>jpg', q);
    if (!q.includes(' to ')) assert.ok(got.every((id) => id.startsWith('heic>')), q + ': ' + got);
  }
});

test('mp3 leads with audio conversions, not the metadata wiper', () => {
  const got = ids('mp3');
  assert.ok(['audio-convert', 'video-to-audio'].includes(got[0]) || got[0].startsWith('mp3>'), got[0]);
  assert.ok(got.indexOf('metadata') === -1 || got.indexOf('metadata') > 2);
  assert.ok(got.includes('mp3>wav'));
});

test('shrink and smaller mean compress', () => {
  for (const q of ['shrink', 'smaller']) assert.ok(['pdf-compress', 'image-compress'].includes(first(q)), q);
  assert.equal(first('shrink photos'), 'image-compress');
  const shrink = searchAll('shrink pdf')[0];
  assert.deepEqual(shrink.via, ['shrink'], 'the palette can say which word matched');
});

test('hand-set weights put the common tool first', () => {
  assert.equal(first('merge'), 'pdf-merge');
  assert.equal(first('split'), 'pdf-split');
  assert.equal(first('sign a pdf'), 'pdf-sign');
  assert.equal(first('unzip'), 'archives');
});

test('one wrong, missing or swapped letter is forgiven in longer words', () => {
  assert.equal(first('mrege pdf'), 'pdf-merge');
  assert.equal(first('sgin pdf'), 'pdf-sign');
  assert.ok(nearlyEqual('compress', 'compres') && nearlyEqual('merge', 'mrege') && !nearlyEqual('pdf', 'pdg'));
});

test('any word may match: an extra word does not empty the list', () => {
  assert.equal(first('please merge these pdf files together'), 'pdf-merge');
  assert.ok(ids('rotate my holiday photos').includes('image-rotate'));
});

test('never a dead end: nonsense gets the closest tools or the popular ones', () => {
  assert.deepEqual(ids('qwxzv'), []);
  const near = closest('qwxzv');
  assert.equal(near.length, 5);
  assert.deepEqual(near.map((t) => t.id), POPULAR.slice(0, 5));
  assert.ok(closest('merj pdfs').some((t) => t.id === 'pdf-merge'));
});
