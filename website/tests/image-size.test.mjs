import test from 'node:test';
import assert from 'node:assert/strict';
import { searchSize } from '../dist/images.js';

// A fake encoder: size grows with quality and with the square of the scale.
const fake = (full) => {
  const calls = [];
  const encode = async (quality, scale) => { calls.push([quality, scale]); return { size: Math.round(full * scale * scale * (0.2 + quality)) }; };
  return { encode, calls };
};

test('the best quality that fits is found at full size', async () => {
  const { encode } = fake(100_000);
  const found = await searchSize(encode, 80_000);
  assert.equal(found.scale, 1);
  assert.ok(found.blob.size <= 80_000);
  assert.ok(found.quality > 0.55 && found.quality <= 0.6, String(found.quality));
});

test('a picture that already fits keeps top quality', async () => {
  const { encode, calls } = fake(10_000);
  const found = await searchSize(encode, 80_000);
  assert.equal(found.quality, 0.95);
  assert.equal(calls.length, 1);
});

test('when low quality is still too big, the picture is made smaller', async () => {
  const { encode } = fake(1_000_000);
  const found = await searchSize(encode, 50_000);
  assert.ok(found.scale < 1);
  assert.ok(found.blob.size <= 50_000);
});

test('lossless formats only shrink', async () => {
  const { encode, calls } = fake(500_000);
  const found = await searchSize(encode, 100_000, { lossy: false });
  assert.ok(found.blob.size <= 100_000);
  assert.ok(calls.every(([q]) => q === 1));
});

test('an impossible target returns the smallest try', async () => {
  const encode = async () => ({ size: 5000 });
  const found = await searchSize(encode, 100);
  assert.equal(found.blob.size, 5000);
});
