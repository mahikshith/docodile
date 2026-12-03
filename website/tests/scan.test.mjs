import test from 'node:test';
import assert from 'node:assert/strict';
import { findPage, warp, clean, sheetSize, homography, rotate, fullQuad, otsu, hull, fourSides } from '../dist/scan.js';

const inside = (q, x, y) => {
  let hit = false;
  for (let i = 0, j = 3; i < 4; j = i++) {
    const [xi, yi] = q[i], [xj, yj] = q[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
};
// A tilted sheet of paper on a dark desk, lit unevenly, with a dark band of "text".
function photo(quad, w = 640, h = 480) {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4, light = 0.75 + 0.25 * (x / w);
    let v = inside(quad, x, y) ? 235 * light : 60 + ((x * 7 + y * 13) % 17);
    data[i] = v; data[i + 1] = v; data[i + 2] = v * 0.92; data[i + 3] = 255;
  }
  return { data, width: w, height: h };
}
const near = (a, b, tol) => Math.hypot(a[0] - b[0], a[1] - b[1]) <= tol;

test('finds the four corners of a tilted sheet', () => {
  const quad = [[150, 60], [500, 90], [470, 430], [120, 400]];
  const found = findPage(photo(quad));
  assert.ok(found, 'a sheet was found');
  found.forEach((p, i) => assert.ok(near(p, quad[i], 6), 'corner ' + i + ' ' + p + ' vs ' + quad[i]));
});

test('no clear sheet means the whole photo is used', () => {
  const flat = { data: new Uint8ClampedArray(200 * 100 * 4).fill(200), width: 200, height: 100 };
  assert.equal(findPage(flat), null);
});

test('the homography sends the page corners to the quad', () => {
  const quad = [[10, 20], [300, 5], [320, 400], [0, 380]];
  const H = homography(quad, 200, 300);
  const map = (x, y) => { const z = H[6] * x + H[7] * y + H[8]; return [(H[0] * x + H[1] * y + H[2]) / z, (H[3] * x + H[4] * y + H[5]) / z]; };
  [[0, 0], [200, 0], [200, 300], [0, 300]].forEach((p, i) => assert.ok(near(map(...p), quad[i], 1e-6)));
});

test('warping a sheet leaves only paper, and cleaning makes it white', () => {
  const quad = [[150, 60], [500, 90], [470, 430], [120, 400]];
  const img = photo(quad);
  const size = sheetSize(quad);
  assert.ok(size.width > 330 && size.height > 330);
  const flat = warp(img, findPage(img), size.width, size.height);
  const centre = (flat.height >> 1) * flat.width * 4 + (flat.width >> 1) * 4;
  assert.ok(flat.data[centre] > 150, 'paper in the middle');
  const white = clean(flat, 'colour');
  const left = ((flat.height >> 1) * flat.width + 20) * 4, right = ((flat.height >> 1) * flat.width + flat.width - 20) * 4;
  assert.ok(white.data[left] >= 245 && white.data[right] >= 245, 'both sides of the uneven light end up white: ' + white.data[left] + ', ' + white.data[right]);
  const bw = clean(flat, 'bw');
  assert.ok([0, 255].includes(bw.data[centre]));
});

test('ink stays dark after cleaning', () => {
  const w = 300, h = 200, data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4, ink = y >= 95 && y < 105 && x > 50 && x < 250;
    const v = ink ? 40 : 200 - x / 6; data[i] = data[i + 1] = data[i + 2] = v; data[i + 3] = 255;
  }
  const out = clean({ data, width: w, height: h }, 'grey');
  assert.ok(out.data[(100 * w + 150) * 4] < 60, 'ink');
  assert.ok(out.data[(30 * w + 280) * 4] > 240, 'paper');
});

test('quarter turns and helpers', () => {
  const img = { data: new Uint8ClampedArray([1, 0, 0, 255, 2, 0, 0, 255]), width: 2, height: 1 };
  const r = rotate(img, 1);
  assert.equal(r.width, 1); assert.equal(r.height, 2);
  assert.equal(r.data[0], 1); assert.equal(r.data[4], 2);
  assert.deepEqual(rotate(img, 4), img);
  assert.deepEqual(fullQuad(4, 3), [[0, 0], [4, 0], [4, 3], [0, 3]]);
  assert.ok(otsu(new Float32Array([10, 10, 10, 200, 200, 200])) >= 10);
});

test('a corner lost in shadow comes back where the edges meet', () => {
  // A 100×140 sheet with its bottom-right corner cut off by a shadow.
  const cut = [[0, 0], [100, 0], [100, 110], [70, 140], [0, 140]];
  assert.deepEqual(fourSides(hull(cut), 200).map((p) => p.map(Math.round)), [[0, 0], [100, 0], [100, 140], [0, 140]]);
});

test('a page with a rule across it is still one sheet', () => {
  const quad = [[100, 50], [520, 50], [520, 440], [100, 440]];
  const img = photo(quad);
  for (let y = 240; y < 246; y++) for (let x = 100; x < 520; x++) { const i = (y * 640 + x) * 4; img.data[i] = img.data[i + 1] = img.data[i + 2] = 10; }
  const found = findPage(img);
  found.forEach((p, i) => assert.ok(near(p, quad[i], 6), 'corner ' + i + ' ' + p));
});
