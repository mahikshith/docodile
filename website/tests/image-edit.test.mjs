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

test('looks change colours as named and leave see-through alone', async () => {
  const { applyLook, frameShape } = await import('../dist/image-edit.js');
  const px = (r, g, b, a = 255) => new Uint8ClampedArray([r, g, b, a]);
  assert.deepEqual([...applyLook(px(200, 100, 50), {})], [200, 100, 50, 255]);
  const grey = applyLook(px(200, 100, 50, 128), { look: 'bw' });
  assert.equal(grey[0], grey[1]); assert.equal(grey[1], grey[2]); assert.equal(grey[3], 128);
  assert.deepEqual([...applyLook(px(0, 255, 10), { look: 'negative' })], [255, 0, 245, 255]);
  const sepia = applyLook(px(120, 120, 120), { look: 'sepia' });
  assert.ok(sepia[0] > sepia[1] && sepia[1] > sepia[2], 'sepia is warm: red over green over blue');
  assert.ok(applyLook(px(100, 100, 100), { brightness: 50 })[0] === 150);
  assert.ok(applyLook(px(200, 100, 100), { contrast: 50 })[0] > 200);
  assert.ok(applyLook(px(60, 100, 100), { contrast: 50 })[0] < 60);
  const flat = applyLook(px(200, 100, 50), { saturation: -100 });
  assert.equal(flat[0], flat[2]);
  assert.deepEqual([...applyLook(px(250, 250, 250), { brightness: 100 })].slice(0, 3), [255, 255, 255], 'never past white');
  assert.deepEqual(frameShape(1000, 500, { border: 'medium', corners: 'round' }), { inner: { width: 1000, height: 500 }, pad: 25, width: 1050, height: 550, radius: 66 });
  const circle = frameShape(1000, 500, { corners: 'circle' });
  assert.deepEqual([circle.width, circle.height, circle.radius], [500, 500, 250]);
});
