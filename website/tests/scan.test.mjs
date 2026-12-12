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

// ---------- What the text reader checks before it reads ----------
import { textBands, transposed, isDarkPage, invert, sheetStandsOut, skewAngle } from '../dist/scan.js';

// A white page with dark text lines (bars with gaps for words), optionally tilted.
function textPage(w = 400, h = 520, tilt = 0) {
  const gray = new Uint8Array(w * h).fill(255), t = Math.tan(tilt * Math.PI / 180);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const yy = y + (x - w / 2) * t;
    if (x > 40 && x < w - 40 && yy > 40 && yy < h - 40 && Math.floor(yy / 9) % 2 === 0 && yy % 9 < 6 && (x * 7919) % 13 > 2) gray[y * w + x] = 30;
  }
  return gray;
}
const rgba = (gray, w, h) => { const data = new Uint8ClampedArray(w * h * 4); for (let i = 0; i < w * h; i++) { data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = gray[i]; data[i * 4 + 3] = 255; } return { data, width: w, height: h }; };

test('text bands: lines across the page are sharp, the same page on its side is not', () => {
  const w = 400, h = 520, gray = textPage(w, h);
  const across = textBands(gray, w, h, { range: 20 }), down = textBands(transposed(gray, w, h), h, w, { range: 20 });
  assert.ok(Math.abs(across.angle) < 0.3, 'level page, found ' + across.angle);
  assert.ok(across.sharp > 1.25 * down.sharp, across.sharp + ' against ' + down.sharp);
  assert.ok(across.body >= 4 && across.body <= 8, 'letters about 6 high, found ' + across.body);
  // Turned on its side the comparison flips: that is how a sideways page is spotted.
  const side = transposed(gray, w, h), a2 = textBands(side, h, w, { range: 20 }), d2 = textBands(transposed(side, h, w), w, h, { range: 20 });
  assert.ok(d2.sharp > 1.25 * a2.sharp);
  assert.deepEqual(textBands(new Uint8Array(100 * 100).fill(255), 100, 100), { angle: 0, sharp: 1, body: 0 });
});

test('a tilt of up to 20 degrees is found either way', () => {
  for (const tilt of [-14, -7, -2, 3, 11]) {
    const w = 400, h = 520, found = skewAngle(textPage(w, h, tilt), w, h, { range: 20 });
    assert.ok(Math.abs(Math.abs(found) - Math.abs(tilt)) <= 0.4, 'tilt ' + tilt + ' found ' + found);
  }
});

test('a dark page with light writing is told from a sheet of paper on a dark desk', () => {
  const w = 400, h = 520;
  const dark = rgba(Uint8Array.from(textPage(w, h), (v) => 255 - v * 0.9), w, h);
  assert.equal(isDarkPage(dark), true);
  assert.equal(isDarkPage(invert(dark)), false, 'once turned light it is an ordinary page');
  assert.equal(isDarkPage(photo([[150, 60], [500, 90], [470, 430], [120, 400]])), false, 'paper on a desk is not a dark page');
  assert.equal(isDarkPage(rgba(new Uint8Array(w * h).fill(20), w, h)), true, 'a black frame has nothing bright in it');
  assert.equal(invert(dark).data[0], 255 - dark.data[0]);
});

test('a sheet is only cut out when it stands clear of the edge and nothing is written outside it', () => {
  const quad = [[150, 60], [500, 90], [470, 430], [120, 400]], shot = photo(quad);
  assert.equal(sheetStandsOut(shot, findPage(shot)), true);
  assert.equal(sheetStandsOut(shot, null), false);
  // A page with a dark banner across the top that has bright writing in it: the banner is part of the page.
  const w = 400, h = 520, gray = textPage(w, h);
  for (let y = 0; y < 90; y++) for (let x = 0; x < w; x++) gray[y * w + x] = (y > 30 && y < 60 && x > 40 && x < 300 && x % 9 < 6) ? 250 : 25;
  const banner = rgba(gray, w, h), found = findPage(banner);
  assert.equal(sheetStandsOut(banner, found), false, 'outline ' + JSON.stringify(found));
  // A sheet that fills the picture edge to edge is left alone.
  assert.equal(sheetStandsOut(rgba(textPage(w, h), w, h), [[0, 0], [w, 0], [w, h], [0, h]]), false);
});

test('a sheet half in shadow is still found whole', () => {
  const quad = [[150, 60], [500, 90], [470, 430], [120, 400]], shot = photo(quad), { data, width: w, height: h } = shot;
  // Everything right of a slanted line is in shadow: paper falls to about 110, the desk to about 30.
  // Lines of writing all over the sheet, as on a real page.
  for (let y = 90; y < 400; y++) for (let x = 170; x < 450; x++) if (y % 12 < 4 && x % 23 > 3 && inside(quad, x - 20, y) && inside(quad, x + 20, y)) { const i = (y * w + x) * 4; data[i] *= 0.3; data[i + 1] *= 0.3; data[i + 2] *= 0.3; }
  const blank = photo(quad);
  for (const img of [shot, blank]) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (x - 0.4 * y > 250) { const i = (y * w + x) * 4; img.data[i] *= 0.48; img.data[i + 1] *= 0.48; img.data[i + 2] *= 0.48; }
  // With nothing written in the shadow there is no telling paper from desk there: the lit part is taken, and no writing is lost.
  const lit = findPage(blank);
  assert.ok(lit && lit[1][0] < 320 && lit[0][0] > 140, 'the lit part only: ' + JSON.stringify(lit));
  const found = findPage(shot);
  assert.ok(found, 'a sheet was found');
  found.forEach((p, i) => assert.ok(near(p, quad[i], 9), 'corner ' + i + ' ' + p + ' vs ' + quad[i]));
  assert.ok(found.fill >= 0.93, 'fills its outline: ' + found.fill);
  assert.equal(sheetStandsOut(shot, found), true);
});
