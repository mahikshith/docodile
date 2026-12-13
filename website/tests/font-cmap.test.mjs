// The character-map patch the PDF editor gives a file's own font (font-cmap.js),
// checked with fontkit as an independent reader.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readCmap, withLetters } from '../dist/font-cmap.js';
import * as nodeLibs from './helpers/node-libs.mjs';

const font = async (name = 'LiberationSans-Regular.ttf') => new Uint8Array(await nodeLibs.fontBytes(name));
const open = async (bytes) => (await nodeLibs.fontkit()).create(Buffer.from(bytes));

test('the font\'s own map is read the way fontkit reads it', async () => {
  const bytes = await font(), kit = await open(bytes), read = readCmap(bytes);
  assert.ok(read.glyphs.size > 500);
  for (const ch of 'AfZaz09 é€—') assert.equal(read.glyphs.get(ch.codePointAt(0)), kit.glyphForCodePoint(ch.codePointAt(0)).id, ch);
});

test('a letter is given the glyph of another code point, and every other letter keeps its own', async () => {
  const bytes = await font(), before = await open(bytes);
  // "f" draws the glyph of "Q"; a private code draws "A"; a letter outside the 16-bit range draws "é".
  const out = withLetters(bytes, [[0x66, 0x51], [0xE123, 0x41], [0x1F600, 0xE9]]);
  assert.ok(out instanceof Uint8Array && out.length > 1000);
  const after = await open(out);
  assert.equal(after.glyphForCodePoint(0x66).id, before.glyphForCodePoint(0x51).id);
  assert.equal(after.glyphForCodePoint(0xE123).id, before.glyphForCodePoint(0x41).id);
  assert.equal(after.glyphForCodePoint(0x1F600).id, before.glyphForCodePoint(0xE9).id);
  for (const cp of before.characterSet) if (cp !== 0x66) assert.equal(after.glyphForCodePoint(cp).id, before.glyphForCodePoint(cp).id, 'U+' + cp.toString(16));
  // The glyphs themselves, and their widths, are the same bytes as before.
  assert.equal(after.numGlyphs, before.numGlyphs);
  assert.equal(after.glyphForCodePoint(0x66).advanceWidth, before.glyphForCodePoint(0x51).advanceWidth);
  assert.equal(after.unitsPerEm, before.unitsPerEm);
});

test('the patched font is still a font the next patch can read, and a patch that changes nothing gives null', async () => {
  const bytes = await font('LiberationSerif-Italic.ttf');
  assert.equal(withLetters(bytes, [[0x41, 0x41]]), null);
  assert.equal(withLetters(bytes, [[0x41, 0xF0000]]), null, 'a code point the font has no glyph for');
  const once = withLetters(bytes, [[0x66, 0x51]]), twice = withLetters(once, [[0x67, 0x52]]);
  const kit = await open(twice), first = await open(bytes);
  assert.equal(kit.glyphForCodePoint(0x66).id, first.glyphForCodePoint(0x51).id);
  assert.equal(kit.glyphForCodePoint(0x67).id, first.glyphForCodePoint(0x52).id);
  // Table records: in order, on 4-byte boundaries, inside the file.
  const view = new DataView(twice.buffer), n = view.getUint16(4);
  for (let i = 0; i < n; i++) { const at = view.getUint32(12 + i * 16 + 8), len = view.getUint32(12 + i * 16 + 12); assert.equal(at % 4, 0); assert.ok(at + len <= twice.length); }
});

test('bytes that are not a font, a cut-off font and wild pairs never throw', async () => {
  const bytes = await font();
  for (const bad of [new Uint8Array(0), new Uint8Array(11), new Uint8Array(64).fill(255), bytes.subarray(0, 300), bytes.subarray(0, bytes.length - 5000), new TextEncoder().encode('%PDF-1.7 not a font at all, just some text that is long enough')]) {
    assert.doesNotThrow(() => withLetters(bad, [[0x66, 0x51]]));
    assert.doesNotThrow(() => readCmap(bad));
  }
  for (const pairs of [[], [[NaN, 0x41]], [[-1, 0x41]], [[0x110000, 0x41]], [[0x66, NaN]], [[5, 0x41]], [['f', 'Q']]]) assert.equal(withLetters(bytes, pairs), null);
  // Thousands of scattered letters (a font for Chinese): the 16-bit table may not fit; the font still reads.
  const many = []; for (let c = 0x4E00; c < 0x4E00 + 20000; c += 2) many.push([c, 0x41 + (c % 26)]);
  const big = withLetters(bytes, many), kit = await open(big);
  assert.equal(kit.glyphForCodePoint(0x4E00).id, (await open(bytes)).glyphForCodePoint(0x41).id);
});
