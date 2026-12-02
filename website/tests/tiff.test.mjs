import test from 'node:test';
import assert from 'node:assert/strict';
import { lzw, encodeTIFFPages } from '../dist/image-codecs.js';
import { comicPages, targets } from '../dist/convert.js';

// A plain TIFF LZW decoder written from the spec, to check the encoder.
function unlzw(bytes) {
  let pos = 0, width = 9, table = [], prev = null;
  const out = [];
  const read = () => { let code = 0; for (let i = 0; i < width; i++) { const bit = (bytes[(pos >> 3)] >> (7 - (pos & 7))) & 1; code = (code << 1) | bit; pos++; } return code; };
  const reset = () => { table = Array.from({ length: 258 }, (_, i) => (i < 256 ? [i] : null)); width = 9; prev = null; };
  reset();
  while (pos + width <= bytes.length * 8) {
    const code = read();
    if (code === 257) break;
    if (code === 256) { reset(); continue; }
    let entry;
    if (code < table.length && table[code]) entry = table[code];
    else if (code === table.length && prev) entry = [...prev, prev[0]];
    else throw new Error('bad code ' + code + ' at ' + table.length);
    out.push(...entry);
    if (prev) table.push([...prev, entry[0]]);
    prev = entry;
    // Early change: widen one code before the table would need it.
    if (table.length + 1 >= 1 << width && width < 12) width++;
  }
  return Uint8Array.from(out);
}

test('LZW packs and unpacks byte for byte, across table resets', () => {
  const samples = [new Uint8Array(0), Uint8Array.from([7]), new Uint8Array(5000).fill(255), Uint8Array.from({ length: 70000 }, (_, i) => (i * 31 + (i >> 7)) & 255), Uint8Array.from({ length: 20000 }, () => Math.random() * 256 | 0)];
  for (const sample of samples) assert.deepEqual(unlzw(lzw(sample)), sample, 'length ' + sample.length);
  assert.ok(lzw(new Uint8Array(100000).fill(255)).length < 3000, 'white space shrinks a lot');
});

test('a multi-page TIFF chains its pages', () => {
  const page = (w, h, v) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4).fill(v) });
  const tif = encodeTIFFPages([page(10, 8, 200), page(4, 3, 30), page(6, 6, 255)]);
  const dv = new DataView(tif.buffer);
  assert.deepEqual([...tif.slice(0, 4)], [0x49, 0x49, 42, 0]);
  let at = dv.getUint32(4, true), sizes = [];
  while (at) {
    const n = dv.getUint16(at, true), tag = (id) => { for (let k = 0; k < n; k++) { const e = at + 2 + k * 12; if (dv.getUint16(e, true) === id) return dv.getUint16(e + 2, true) === 3 ? dv.getUint16(e + 8, true) : dv.getUint32(e + 8, true); } };
    sizes.push([tag(256), tag(257), tag(259)]);
    const strip = tif.slice(tag(273), tag(273) + tag(279));
    assert.equal(unlzw(strip).length, tag(256) * tag(257) * 3);
    at = dv.getUint32(at + 2 + n * 12, true);
  }
  assert.deepEqual(sizes, [[10, 8, 5], [4, 3, 5], [6, 6, 5]]);
});

test('comic pages read in natural order and PDFs reach TIFF and CBZ', () => {
  assert.deepEqual(comicPages(['10.jpg', '2.jpg', '__MACOSX/._1.jpg', 'notes.txt', 'Page 1.png', '.hidden.jpg']), ['2.jpg', '10.jpg', 'Page 1.png']);
  assert.ok(targets('pdf').includes('tiff') && targets('pdf').includes('cbz'));
  assert.deepEqual(targets('cbz'), ['pdf']);
});
