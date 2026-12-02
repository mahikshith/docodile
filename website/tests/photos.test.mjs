import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { photosToDocx, photosToPptx } from '../dist/photos.js';
import { jpegOrientation, verifyWiped } from '../dist/image-meta.js';
import { readZip, unpack } from '../dist/office-zip.js';

const fixture = (name) => new Uint8Array(readFileSync(new URL('./fixtures/' + name, import.meta.url)));
const GPS = fixture('gps.jpg'), TALL = fixture('portrait.png');
const photos = [{ bytes: GPS, type: 'image/jpeg' }, { bytes: TALL, type: 'image/png' }];
async function parts(bytes) {
  const out = {};
  for (const [name, entry] of await readZip(bytes)) out[name] = await unpack(entry);
  return out;
}
const text = (bytes) => new TextDecoder().decode(bytes);

test('reads the EXIF rotation of a JPEG', () => {
  assert.equal(jpegOrientation(fixture('rotated.jpg')), 6);
  assert.equal(jpegOrientation(GPS), 1);
  assert.equal(jpegOrientation(TALL), 1);
});

test('photos to Word: one picture per page, location data gone', async () => {
  const files = await parts(await photosToDocx(photos));
  const doc = text(files['word/document.xml']);
  assert.equal(doc.match(/<w:drawing>/g).length, 2);
  assert.equal(doc.match(/w:type="page"/g).length, 1);
  assert.match(doc, /<w:jc w:val="center"\/>/);
  const media = Object.keys(files).filter((n) => n.startsWith('word/media/'));
  assert.equal(media.length, 2);
  for (const name of media) assert.deepEqual(verifyWiped(files[name]), [], name + ' carries no GPS or camera data');
});

test('photos to PowerPoint: one centred photo per slide, inside the slide', async () => {
  const files = await parts(await photosToPptx(photos));
  assert.ok(files['ppt/slides/slide2.xml'] && !files['ppt/slides/slide3.xml']);
  const size = /<p:sldSz cx="(\d+)" cy="(\d+)"/.exec(text(files['ppt/presentation.xml'])).slice(1).map(Number);
  for (const n of [1, 2]) {
    const xml = text(files['ppt/slides/slide' + n + '.xml']).split('<p:pic>')[1];
    const [x, y] = /<a:off x="(-?\d+)" y="(-?\d+)"/.exec(xml).slice(1).map(Number), [w, h] = /<a:ext cx="(\d+)" cy="(\d+)"/.exec(xml).slice(1).map(Number);
    assert.ok(x >= 0 && y >= 0 && x + w <= size[0] + 1 && y + h <= size[1] + 1, 'slide ' + n + ' photo fits');
    assert.ok(Math.abs(x * 2 + w - size[0]) <= 2 && Math.abs(y * 2 + h - size[1]) <= 2, 'slide ' + n + ' photo is centred');
  }
  for (const name of Object.keys(files).filter((n) => n.startsWith('ppt/media/'))) assert.deepEqual(verifyWiped(files[name]), []);
});

test('photos to PowerPoint can shape the slides like the first photo', async () => {
  const files = await parts(await photosToPptx([photos[1], photos[0]], { shape: 'fit' }));
  const [cx, cy] = /<p:sldSz cx="(\d+)" cy="(\d+)"/.exec(text(files['ppt/presentation.xml'])).slice(1).map(Number);
  assert.ok(Math.abs(cx / cy - 0.5) < 0.01, 'tall slides for a tall photo');
});
