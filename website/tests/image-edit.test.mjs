import test from 'node:test';
import assert from 'node:assert/strict';
import { aspectBox, clampBox, turnedSize, rotatedSize, innerSize, watermarkSpots, watermarkSize, editedName, ASPECTS } from '../dist/image-edit.js';

test('a shape gives the biggest centred box', () => {
  assert.deepEqual(aspectBox(400, 300, 1), { x: 50, y: 0, w: 300, h: 300 });
  assert.deepEqual(aspectBox(400, 300, 16 / 9), { x: 0, y: 37.5, w: 400, h: 225 });
  assert.deepEqual(aspectBox(400, 300, 0), { x: 0, y: 0, w: 400, h: 300 });
  assert.ok(Math.abs(ASPECTS.a4 - 0.7071) < 0.001);
});

test('boxes stay inside the picture and keep their shape', () => {
  assert.deepEqual(clampBox({ x: 350, y: -10, w: 100, h: 100 }, 400, 300), { x: 300, y: 0, w: 100, h: 100 });
  const b = clampBox({ x: 0, y: 0, w: 300, h: 100 }, 400, 300, 1);
  assert.equal(b.w, b.h);
});

test('turning and straightening sizes', () => {
  assert.deepEqual(turnedSize(400, 300, 1), { width: 300, height: 400 });
  assert.deepEqual(turnedSize(400, 300, 2), { width: 400, height: 300 });
  assert.deepEqual(rotatedSize(400, 300, 90), { width: 300, height: 400 });
  const inner = innerSize(400, 300, 10);
  assert.ok(inner.width < 400 && inner.height < 300);
  assert.ok(Math.abs(inner.width / inner.height - 4 / 3) < 0.02, 'same shape as the photo');
  assert.deepEqual(innerSize(400, 300, 0), { width: 400, height: 300 });
});

test('watermarks sit inside the picture and tile all over', () => {
  const [corner] = watermarkSpots(1000, 800, 200, 40, 'bottom-right');
  assert.ok(corner.x + 100 <= 1000 && corner.y + 20 <= 800 && corner.x > 500);
  assert.ok(watermarkSpots(1000, 800, 200, 40, 'tiled').length > 10);
  assert.ok(watermarkSpots(1000, 800, 200, 40, 'diagonal')[0].angle < 0);
  assert.ok(watermarkSize(1000, 800, 'large') > watermarkSize(1000, 800, 'small'));
  assert.equal(editedName('IMG_1.HEIC', '-marked', 'jpg'), 'IMG_1-marked.jpg');
});
