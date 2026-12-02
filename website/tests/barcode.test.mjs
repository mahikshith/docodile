import test from 'node:test';
import assert from 'node:assert/strict';
import { code128Values, code128, ean13, ean8, upca, code39, checkDigit, barRuns, barcodeWidth, barcodeSvg, KINDS } from '../dist/barcode.js';

test('Code 128 picks digit pairs for runs of digits and plain characters elsewhere', () => {
  assert.deepEqual(code128Values('1234'), [105, 12, 34, (105 + 12 + 34 * 2) % 103, 106]);
  assert.deepEqual(code128Values('AB'), [104, 33, 34, (104 + 33 + 34 * 2) % 103, 106]);
  // Odd run at the start: one digit as a character, then pairs.
  assert.deepEqual(code128Values('12345').slice(0, 5), [104, 17, 99, 23, 45]);
  // Digits at the end of text switch to pairs; a short run in the middle does not.
  assert.deepEqual(code128Values('AB1234').slice(0, 6), [104, 33, 34, 99, 12, 34]);
  assert.deepEqual(code128Values('A12B').slice(0, 5), [104, 33, 17, 18, 34]);
  assert.deepEqual(code128Values('123456AB').slice(0, 7), [105, 12, 34, 56, 100, 33, 34]);
  assert.throws(() => code128Values('café'), /plain letters/);
  assert.throws(() => code128Values(''), /Type something/);
});

test('every Code 128 sign is 11 modules wide and starts with a bar', () => {
  const { modules } = code128('Hello-123456');
  assert.equal((modules.length - 13) % 11, 0);
  assert.ok(modules.startsWith('11010010000') && modules.endsWith('1100011101011'));
});

test('retail barcodes add or check the last digit', () => {
  assert.equal(checkDigit('590123412345'), '7');
  assert.equal(ean13('590123412345').text, '5901234123457');
  assert.equal(ean13('5901234123457').modules.length, 95);
  assert.throws(() => ean13('5901234123450'), /should be 7/);
  assert.throws(() => ean13('12345'), /needs 12 digits/);
  assert.throws(() => ean13('59012341234a'), /digits only/);
  assert.equal(upca('03600029145').text, '036000291452');
  assert.equal(upca('036000291452').modules, ean13('0036000291452').modules);
  assert.equal(ean8('9638507').text, '96385074');
  assert.equal(ean8('96385074').modules.length, 67);
});

test('Code 39 takes capitals, wraps the text in start and stop signs', () => {
  const { modules, text } = code39('ab-1');
  assert.equal(text, 'AB-1');
  assert.equal(modules.length, 6 * 15 + 5); // six signs of 15 modules with a gap between
  assert.throws(() => code39('a_b'), /capital letters/);
});

test('bars are drawn with a quiet zone, and the SVG is safe', () => {
  assert.deepEqual(barRuns('1101'), [[10, 2], [13, 1]]);
  assert.equal(barcodeWidth('1101'), 24);
  const svg = barcodeSvg(code128('<A&B>'));
  assert.ok(svg.includes('&lt;A&amp;B&gt;') && !svg.includes('<A&B>'));
  for (const kind of Object.values(KINDS)) assert.ok(kind.make(kind.sample).modules.length > 40);
});
