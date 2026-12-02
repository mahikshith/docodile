import test from 'node:test';
import assert from 'node:assert/strict';
import { buildIco, readIco, manifest, snippet, fitSquare, ICON_FILES } from '../dist/favicon.js';

test('an .ico holds each PNG at the right size and offset', () => {
  const png = (n, fill) => new Uint8Array(n).fill(fill);
  const ico = buildIco([{ size: 16, bytes: png(40, 1) }, { size: 32, bytes: png(70, 2) }, { size: 256, bytes: png(10, 3) }]);
  assert.equal(ico.length, 6 + 16 * 3 + 120);
  const back = readIco(ico);
  assert.deepEqual(back.map((i) => i.size), [16, 32, 256]);
  assert.deepEqual([...back[1].bytes], [...png(70, 2)]);
  assert.equal(ico[6 + 32], 0); // 256 is written as 0
});

test('the manifest and snippet point at the files we make', () => {
  const app = JSON.parse(manifest({ name: 'Plant Shop & Café', color: '#204030' }));
  assert.equal(app.short_name, 'Plant Shop &');
  assert.equal(app.theme_color, '#204030');
  const html = snippet({ svg: true, color: '#204030' });
  for (const file of ['favicon.ico', 'favicon.svg', 'apple-touch-icon.png', 'site.webmanifest']) assert.match(html, new RegExp(file.replace('.', '\\.')));
  assert.ok(!snippet().includes('svg'));
  for (const { name } of ICON_FILES.filter((f) => f.size === 192 || f.size === 512)) assert.ok(manifest().includes(name));
});

test('a wide picture is centred in the square', () => {
  assert.deepEqual(fitSquare(200, 100, 100), { x: 0, y: 25, w: 100, h: 50 });
  const padded = fitSquare(100, 100, 100, 0.1);
  assert.equal(Math.round(padded.w), 80); assert.equal(Math.round(padded.x), 10);
});
