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

// The notes under the converter, for routes that used to describe the wrong thing.
test('notes: developer data keeps its shape, a document gives its tables to a spreadsheet, and "a" or "an" fits the name', () => {
  const get = (from, to, label = 'You get') => routeNote(from, to).rows.find((r) => r[0] === label)?.[1] || '';
  assert.equal(get('json', 'yaml'), 'The same data as YAML');
  assert.match(get('json', 'xml', 'Keeps'), /Nesting/);
  assert.match(get('xml', 'json', 'Keeps'), /@/);
  assert.match(get('yaml', 'json', 'Drops'), /Comments/);
  assert.match(get('json', 'sql'), /INSERT/);
  assert.match(get('pdf', 'xlsx'), /Every table/);
  assert.match(get('docx', 'csv'), /Every table/);
  assert.doesNotMatch(get('pdf', 'xlsx', 'Drops'), /Word/);
  assert.match(get('pdf', 'docx'), /^An editable Word document/);
  assert.equal(get('docx', 'html'), 'A web page');
  assert.equal(get('csv', 'xlsx'), 'An Excel workbook with every sheet');
  assert.match(get('png', 'webp'), /^A WebP image/);
  // No note starts with "A" before a vowel sound.
  for (const from of ['docx', 'pdf', 'md', 'csv', 'xlsx', 'json', 'png', 'zip', 'html']) for (const to of ['docx', 'odt', 'html', 'epub', 'xlsx', 'ods', 'xml', 'rtf', 'md', 'txt', 'ico', 'avif']) {
    const text = get(from, to);
    assert.doesNotMatch(text, /\bA (?:[AEIO][a-z]|[FHLMNRSX][A-Z])/, from + ' to ' + to + ': ' + text);
  }
});
