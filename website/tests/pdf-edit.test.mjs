import test from 'node:test';
import assert from 'node:assert/strict';
import { applyEdits, viewOf, untouchedOrder, fitsStandard, plainToTex } from '../dist/pdf-edit.js';
import { PDFDocument, PDFName, degrees } from '../dist/vendor/pdf-lib.esm.min.js';

async function sample(pages = 3) {
  const doc = await PDFDocument.create({ updateMetadata: false });
  for (let i = 0; i < pages; i++) doc.addPage([200 + i * 10, 300]).drawText('Page ' + (i + 1), { x: 20, y: 250, size: 12 });
  doc.setTitle('Kept title');
  return doc.save();
}
const apply = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];

test('the view of a page: its top-left corner lands where the file says, whichever way it is turned', () => {
  const box = { x: 10, y: 20, width: 200, height: 300 };
  // The view's top-left is (0, view height) with y up.
  const corner = (rot) => { const v = viewOf(box, rot); return [v.width, v.height, ...apply(v.matrix, 0, v.height)]; };
  assert.deepEqual(corner(0), [200, 300, 10, 320]);
  assert.deepEqual(corner(90), [300, 200, 10, 20]);
  assert.deepEqual(corner(180), [200, 300, 210, 20]);
  assert.deepEqual(corner(270), [300, 200, 210, 320]);
  assert.deepEqual(corner(-90), corner(270));
});

test('editing in place keeps the file’s details; a changed page list builds a new file', async () => {
  const bytes = await sample();
  const same = [{ index: 0 }, { index: 1 }, { index: 2 }];
  assert.equal(untouchedOrder(same, 3), true);
  const items = [
    { page: 0, type: 'text', text: 'Hello\nworld', x: 20, y: 40, size: 14, font: 'sans', bold: true, color: '#cc0000' },
    { page: 1, type: 'rect', x: 10, y: 10, w: 50, h: 30, stroke: '#0000ff', fill: '#eeeeee' },
    { page: 1, type: 'highlight', x: 10, y: 60, w: 80, h: 14 }, { page: 1, type: 'whiteout', x: 10, y: 90, w: 80, h: 14 },
    { page: 2, type: 'arrow', x: 20, y: 20, w: 60, h: 40, stroke: '#000000' }, { page: 2, type: 'check', x: 100, y: 20, w: 16, h: 16 },
    { page: 2, type: 'draw', x: 20, y: 100, w: 50, h: 50, strokes: [[[0, 0], [0.5, 1], [1, 0]]] }, { page: 2, type: 'ellipse', x: 100, y: 100, w: 40, h: 20, stroke: '#008800' },
  ];
  const edited = await PDFDocument.load(await applyEdits([bytes], same, items), { updateMetadata: false });
  assert.equal(edited.getPageCount(), 3);
  assert.equal(edited.getTitle(), 'Kept title');
  assert.equal(edited.getProducer(), undefined);

  // Reordered, one deleted, one turned, a blank page and a page from a second PDF.
  const other = await sample(1);
  const list = [{ index: 2 }, { index: 0, turn: 90 }, { blank: { width: 595, height: 842 } }, { src: 1, index: 0 }];
  assert.equal(untouchedOrder(list, 3), false);
  const built = await PDFDocument.load(await applyEdits([bytes, other], list, [{ page: 1, type: 'text', text: 'On the turned page', x: 10, y: 10, size: 10 }]), { updateMetadata: false });
  assert.deepEqual(built.getPages().map((p) => [Math.round(p.getWidth()), p.getRotation().angle]), [[220, 0], [200, 90], [595, 0], [200, 0]]);
  assert.equal(built.getProducer(), undefined);
  await assert.rejects(applyEdits([bytes], [], []), /no pages/);
  await assert.rejects(applyEdits([bytes], [{ index: 9 }], []), /missing/);
});

test('standard fonts are used only for text they can write', () => {
  assert.equal(fitsStandard('Café – “quoted” €5'), true);
  assert.equal(fitsStandard('Zażółć'), false);
  assert.equal(fitsStandard('日本'), false);
});

test('a moved part of the page is a clipped copy drawn lower, with the old place covered', async () => {
  const doc = await PDFDocument.create({ updateMetadata: false });
  const page = doc.addPage([300, 400]);
  page.drawText('upper', { x: 20, y: 350, size: 12 });
  page.drawText('lower', { x: 20, y: 250, size: 12 });
  const out = await PDFDocument.load(await applyEdits([await doc.save()], [{ src: 0, index: 0, turn: 0 }], [
    { type: 'shift', page: 0, x: 0, y: 100, w: 300, h: 300, dy: 30, fill: '#ffffff' },
    { type: 'text', page: 0, text: 'A line that is justified here', x: 20, y: 105, size: 10, w: 200, justify: true, lines: ['A line that is', 'justified here'], ends: [false, true] },
  ]), { updateMetadata: false });
  const forms = out.getPage(0).node.Resources().lookup(PDFName.of('XObject'));
  assert.equal(forms.entries().length, 1);
  const form = out.context.lookup(forms.entries()[0][1]);
  // The lower 300 points of the page, in the file's own axes.
  assert.deepEqual(form.dict.lookup(PDFName.of('BBox')).asArray().map((n) => n.asNumber()), [0, 0, 300, 300]);
  assert.equal(out.getTitle(), undefined);
  assert.equal(out.getProducer(), undefined);
});

test('a formula typed like on a calculator becomes LaTeX', () => {
  assert.equal(plainToTex('a/b'), String.raw`\frac{a}{b}`);
  assert.equal(plainToTex('x = (-b +- sqrt(b^2 - 4ac))/(2a)'), String.raw`x = \frac{-b \pm \sqrt{b^2 - 4ac}}{2a}`);
  assert.equal(plainToTex('sin(x)/x'), String.raw`\frac{\sin (x)}{x}`);
  assert.equal(plainToTex('x^10 <= pi'), String.raw`x^{10} \le \pi`);
  assert.equal(plainToTex(String.raw`\frac{1}{2}`), String.raw`\frac{1}{2}`);
  assert.equal(plainToTex('((((('), '(((((');
});

test('a table is drawn with its words and a file with one opens again', async () => {
  const doc = await PDFDocument.create({ updateMetadata: false });
  doc.addPage([300, 400]);
  const out = await PDFDocument.load(await applyEdits([await doc.save()], [{ src: 0, index: 0, turn: 0 }], [
    { type: 'table', page: 0, x: 20, y: 20, w: 200, h: 60, rows: 2, cols: 2, cells: [['Name', 'A very long cell that can not fit in its box at all'], ['', 'ž']], size: 10 },
  ]), { updateMetadata: false });
  assert.equal(out.getPageCount(), 1);
});
