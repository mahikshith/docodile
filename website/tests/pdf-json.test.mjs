import test from 'node:test';
import assert from 'node:assert/strict';
import { pageJson } from '../dist/pdf-json.js';
import { targets } from '../dist/convert.js';
import { pdfPages } from './helpers/pdf-pages.mjs';
import { PDFDocument, StandardFonts } from '../dist/vendor/pdf-lib.esm.min.js';

test('PDF converts to JSON', () => assert.ok(targets('pdf').includes('json')));

test('a page becomes lines with position, size and font, plus links', async () => {
  const doc = await PDFDocument.create();
  const page = doc.addPage([400, 300]);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold), body = await doc.embedFont(StandardFonts.Helvetica);
  page.drawText('Invoice 42', { x: 40, y: 250, size: 20, font: bold });
  page.drawText('Total due: 120.00', { x: 40, y: 200, size: 11, font: body });
  const [layout] = await pdfPages(await doc.save());
  const links = [{ subtype: 'Link', url: 'https://example.com', rect: [40, 190, 140, 212] }, { subtype: 'Widget', rect: [0, 0, 1, 1] }];
  const view = { convertToViewportRectangle: ([a, b, c, d]) => [a, 300 - b, c, 300 - d] };
  const json = pageJson(1, 'i', layout, links, view);
  assert.equal(json.width, 400);
  assert.equal(json.label, 'i');
  assert.deepEqual(json.lines.map((l) => l.text), ['Invoice 42', 'Total due: 120.00']);
  assert.equal(json.lines[0].bold, true);
  assert.equal(json.lines[0].size, 20);
  assert.ok(Math.abs(json.lines[0].x - 40) < 1);
  assert.equal(json.text, 'Invoice 42\nTotal due: 120.00');
  assert.deepEqual(json.links, [{ url: 'https://example.com', x: 40, y: 88, width: 100, height: 22 }]);
  assert.equal(pageJson(2, '2', layout).label, undefined, 'a label equal to the number is left out');
});
