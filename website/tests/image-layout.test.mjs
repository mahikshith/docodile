import test from 'node:test';
import assert from 'node:assert/strict';
import { joinLayout, splitTiles, piecesFor, tileName } from '../dist/image-layout.js';

const covered = (layout) => layout.spots.every((s) => s.x >= 0 && s.y >= 0 && s.x + s.width <= layout.width && s.y + s.height <= layout.height && s.width > 0 && s.height > 0);

test('side by side: one height, widths follow each picture’s shape', () => {
  const layout = joinLayout([{ width: 400, height: 200 }, { width: 300, height: 300 }]);
  assert.deepEqual(layout, { width: 600, height: 200, spots: [{ x: 0, y: 0, width: 400, height: 200 }, { x: 400, y: 0, width: 200, height: 200 }], shrunk: false });
});

test('stacked: one width, and gaps go around every picture', () => {
  const plain = joinLayout([{ width: 400, height: 200 }, { width: 800, height: 800 }], { way: 'stack' });
  assert.deepEqual([plain.width, plain.height, plain.spots[1]], [400, 600, { x: 0, y: 200, width: 400, height: 400 }]);
  const gapped = joinLayout([{ width: 1000, height: 500 }, { width: 1000, height: 500 }], { way: 'stack', gap: 'wide' });
  assert.equal(gapped.spots[0].x, 30); assert.equal(gapped.spots[0].y, 30);
  assert.equal(gapped.spots[1].y, gapped.spots[0].y + gapped.spots[0].height + 30);
  assert.equal(gapped.height, gapped.spots[1].y + gapped.spots[1].height + 30);
  assert.ok(covered(gapped));
});

test('grid: rows share a width, and a short last row keeps the cell size', () => {
  const square = { width: 500, height: 500 };
  const layout = joinLayout([square, square, square, square, square], { way: 'grid', columns: 2 });
  assert.equal(layout.width, 1000); assert.equal(layout.height, 1500);
  assert.deepEqual(layout.spots[4], { x: 0, y: 1000, width: 500, height: 500 });
  assert.ok(covered(joinLayout([{ width: 640, height: 480 }, { width: 300, height: 900 }, { width: 1200, height: 400 }], { way: 'grid', columns: 3, gap: 'thin' })));
});

test('a huge result is made smaller, and too few or too many pictures are refused', () => {
  const big = Array.from({ length: 30 }, () => ({ width: 4000, height: 3000 }));
  const layout = joinLayout(big);
  assert.ok(layout.shrunk && layout.width <= 16000 && layout.width * layout.height <= 100_000_000 && covered(layout));
  assert.throws(() => joinLayout([{ width: 10, height: 10 }]), /at least two/);
  assert.throws(() => joinLayout([...big, big[0]]), /Up to 30/);
});

test('tiles cover the picture exactly, with odd pixels in the last ones', () => {
  const tiles = splitTiles(1000, 301, 3, 2);
  assert.equal(tiles.length, 6);
  assert.deepEqual(tiles[0], { x: 0, y: 0, width: 333, height: 151, row: 1, column: 1 });
  assert.deepEqual(tiles[5], { x: 667, y: 151, width: 333, height: 150, row: 2, column: 3 });
  assert.equal(tiles.reduce((sum, t) => sum + t.width * t.height, 0), 1000 * 301);
  assert.throws(() => splitTiles(100, 100, 1, 1), /at least two/);
  assert.throws(() => splitTiles(2, 100, 3, 1), /too small/);
  assert.throws(() => splitTiles(100, 100, 11, 1), /Up to 10/);
});

test('long screenshots are cut into page-shaped pieces, and tiles are named in order', () => {
  assert.equal(piecesFor(1000, 1414, 1.414), 1);
  assert.equal(piecesFor(1000, 5000, 1.414), 4);
  assert.equal(piecesFor(100, 1_000_000, 1.414), 50);
  assert.equal(tileName('shot.png', { row: 3, column: 1 }, 1, 12), 'shot-03');
  assert.equal(tileName('pic.jpg', { row: 2, column: 3 }, 3, 3), 'pic-row2-3');
  assert.equal(tileName('pic.jpg', { row: 1, column: 2 }, 3, 1), 'pic-2');
});
