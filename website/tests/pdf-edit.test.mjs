import test from 'node:test';
import assert from 'node:assert/strict';
import { applyEdits, viewOf, untouchedOrder, fitsStandard, plainToTex } from '../dist/pdf-edit.js';
import { PDFDocument, PDFName, PDFString, PDFDict, degrees } from '../dist/vendor/pdf-lib.esm.min.js';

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

// ---------- Round two: words under covers leave the file, moved text exists once, turned pages, new pages ----------
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { turnItem, faceFor, FACES } from '../dist/pdf-edit.js';
import { StandardFonts, PDFArray } from '../dist/vendor/pdf-lib.esm.min.js';
import * as nodeLibs from './helpers/node-libs.mjs';

let pdfjsLib;
async function texts(bytes) {
  if (!pdfjsLib) {
    const warn = console.log;
    console.log = (...a) => { if (!/legacy/.test(a[0])) warn(...a); };
    pdfjsLib = await import('../dist/vendor/pdfjs/pdf.min.mjs');
    console.log = warn;
    pdfjsLib.GlobalWorkerOptions.workerSrc = new URL('../dist/vendor/pdfjs/pdf.worker.min.mjs', import.meta.url).pathname;
  }
  const doc = await pdfjsLib.getDocument({ data: new Uint8Array(bytes), isEvalSupported: false, verbosity: 0 }).promise;
  const pages = [];
  for (let n = 1; n <= doc.numPages; n++) pages.push((await (await doc.getPage(n)).getTextContent()).items.map((i) => i.str).join(' ').replace(/\s+/g, ' '));
  await doc.destroy();
  return pages;
}
let poppler = true;
try { execFileSync('pdftotext', ['-v'], { stdio: 'ignore' }); } catch { poppler = false; }
// Word boxes in the page as shown (Poppler turns them with the page), top-left origin.
function words(bytes, page = 1) {
  const dir = mkdtempSync(join(tmpdir(), 'pe-'));
  try {
    writeFileSync(join(dir, 'a.pdf'), bytes);
    execFileSync('pdftotext', ['-bbox', '-f', String(page), '-l', String(page), join(dir, 'a.pdf'), join(dir, 'a.html')]);
    return [...readFileSync(join(dir, 'a.html'), 'utf8').matchAll(/<word xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">([^<]*)<\/word>/g)].map((m) => ({ text: m[5], x0: +m[1], y0: +m[2], x1: +m[3], y1: +m[4] }));
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
const count = (text, word) => text.split(word).length - 1;

// A page with a heading, the paragraph that is changed, and text under it that must move down.
async function column({ rotate = 0, size = [300, 400] } = {}) {
  const doc = await PDFDocument.create({ updateMetadata: false });
  const page = doc.addPage(size);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  page.drawText('Heading stays', { x: 30, y: 360, size: 14, font });
  page.drawText('Old secret words', { x: 30, y: 330, size: 12, font });
  page.drawText('Pushed text below', { x: 30, y: 300, size: 12, font });
  page.drawText('Private number 12345', { x: 30, y: 200, size: 12, font });
  if (rotate) page.setRotation(degrees(rotate));
  return { bytes: await doc.save(), font };
}
// The edit, in the view of the unturned page (y from the top): cover the old
// paragraph, write the new one 20 points taller, push everything under it down by 20,
// and cover "12345" by hand.
const W = 300, H = 400;
const editItems = (page = 0) => [
  { type: 'shift', page, x: 0, y: H - 326, w: W, h: 326 - 40, dy: 20, fill: '#ffffff' },
  { type: 'whiteout', page, x: 28, y: H - 342, w: 200, h: 16, fill: '#ffffff' },
  { type: 'text', page, x: 30, y: H - 342, text: 'New words\nset over two lines', size: 12, font: 'sans', w: 200 },
  { type: 'whiteout', page, x: 30 + 82, y: H - 210 + 20, w: 40, h: 16, fill: '#ffffff' },
];

test('an edit takes the old words and the covered number out of the file, and the pushed text is there once, lower', async () => {
  const { bytes } = await column();
  const report = {};
  const out = await applyEdits([bytes], [{ src: 0, index: 0, turn: 0 }], editItems(), { report });
  const [text] = await texts(out);
  assert.ok(!text.includes('Old') && !text.includes('secret'), text);
  assert.ok(!text.includes('12345'), text);
  assert.equal(count(text, 'Pushed text below'), 1, text);
  assert.equal(count(text, 'Heading stays'), 1, text);
  assert.ok(text.includes('New words') && text.includes('Private number'), text);
  assert.ok(report.removed >= 'Oldsecretwords'.length + 5, JSON.stringify(report));
  assert.equal(report.failed, 0);
  if (poppler) {
    const before = words(bytes), after = words(out);
    const at = (list, w) => list.find((x) => x.text === w);
    assert.ok(Math.abs(at(after, 'Pushed').y0 - at(before, 'Pushed').y0 - 20) < 0.5);
    assert.ok(Math.abs(at(after, 'Pushed').x0 - at(before, 'Pushed').x0) < 0.5);
    assert.ok(Math.abs(at(after, 'Heading').y0 - at(before, 'Heading').y0) < 0.5);
    assert.ok(Math.abs(at(after, 'Private').y0 - at(before, 'Private').y0 - 20) < 0.5);
  }
});

test('the same edit on a page turned 90, 180 and 270 degrees in the editor', async () => {
  for (const turn of [0, 90, 180, 270]) {
    const rotate = 0;
    const { bytes } = await column();
    // The items are made for the page as the file shows it, then turned with it the way the editor does.
    const items = editItems().map((i) => turnItem(i, turn, W, H));
    const out = await applyEdits([bytes], [{ src: 0, index: 0, turn }], items, {});
    const [text] = await texts(out);
    const label = 'rotate ' + rotate + ' turn ' + turn;
    assert.ok(!text.includes('secret') && !text.includes('12345'), label + ': ' + text);
    assert.equal(count(text, 'Pushed text below'), 1, label + ': ' + text);
    assert.ok(text.includes('New words'), label);
    if (poppler) {
      const before = words(bytes), after = words(out);
      const b = before.find((x) => x.text === 'Pushed'), a = after.find((x) => x.text === 'Pushed');
      // Poppler shows the turned page: the word moved 20 points down the page as it reads.
      const t = turn % 360, [bw, bh] = [W, H];
      const expect = t === 0 ? [b.x0, b.y0 + 20] : t === 90 ? [bh - b.y1 - 20, b.x0] : t === 180 ? [bw - b.x1, bh - b.y1 - 20] : [b.y0 + 20, bw - b.x1];
      assert.ok(Math.abs(a.x0 - expect[0]) < 1 && Math.abs(a.y0 - expect[1]) < 1, label + ': ' + JSON.stringify(a) + ' expected ' + expect);
      const n = after.find((x) => x.text === 'New');
      assert.ok(n, label + ': the new text is written');
    }
  }
});

test('pages the file itself turns: items in the view land on the words shown there', async () => {
  for (const rotate of [90, 180, 270]) {
    const doc = await PDFDocument.create({ updateMetadata: false });
    const page = doc.addPage([W, H]);
    page.setRotation(degrees(rotate));
    const font = await doc.embedFont(StandardFonts.Helvetica);
    // Draw the words so they read upright in the view: map view points into the page's user space.
    const v = viewOf({ x: 0, y: 0, width: W, height: H }, rotate);
    const user = (x, y) => apply(v.matrix, x, v.height - y);
    const put = (text, x, y) => { const [ux, uy] = user(x, y); page.drawText(text, { x: ux, y: uy, size: 12, font, rotate: degrees(rotate) }); };
    put('Old secret words', 30, 70); put('Pushed text below', 30, 100); put('Private number 12345', 30, 200);
    const bytes = await doc.save();
    const items = [
      { type: 'shift', page: 0, x: 0, y: 74, w: v.width, h: v.height - 74 - 10, dy: 20, fill: '#ffffff' },
      { type: 'whiteout', page: 0, x: 28, y: 58, w: 200, h: 16 },
      { type: 'text', page: 0, x: 30, y: 58, text: 'New words', size: 12, font: 'sans' },
      { type: 'whiteout', page: 0, x: 30 + 82, y: 210 - 20 + 20 - 2, w: 40, h: 16 },
    ];
    const out = await applyEdits([bytes], [{ src: 0, index: 0, turn: 0 }], items, {});
    const [text] = await texts(out);
    assert.ok(!text.includes('secret') && !text.includes('12345'), rotate + ': ' + text);
    assert.equal(count(text, 'Pushed text below'), 1, rotate + ': ' + text);
    if (poppler) {
      const b = words(bytes).find((x) => x.text === 'Pushed'), a = words(out).find((x) => x.text === 'Pushed');
      assert.ok(Math.abs(a.y0 - b.y0 - 20) < 1 && Math.abs(a.x0 - b.x0) < 1, rotate + ': ' + JSON.stringify([b, a]));
    }
  }
});

test('text pushed past the bottom goes to the top of the next page, once', async () => {
  const doc = await PDFDocument.create({ updateMetadata: false });
  const page = doc.addPage([W, H]);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  page.drawText('Changed paragraph', { x: 30, y: 360, size: 12, font });
  page.drawText('Stays on the page', { x: 30, y: 200, size: 12, font });
  page.drawText('Last line moves on', { x: 40, y: 40, size: 12, font });
  const bytes = await doc.save();
  const out = await applyEdits([bytes], [{ src: 0, index: 0 }, { blank: { width: W, height: H } }], [
    { type: 'shift', page: 0, x: 0, y: 46, w: W, h: 300, dy: 30 },
    { type: 'shift', page: 0, x: 0, y: 346, w: W, h: 20, dy: 40 - 346, to: 1 },
    { type: 'whiteout', page: 0, x: 28, y: 26, w: 200, h: 16 },
    { type: 'text', page: 0, x: 30, y: 26, text: 'Changed paragraph, now longer\nand on two lines', size: 12 },
  ]);
  const [one, two] = await texts(out);
  assert.equal(count(one + two, 'Last line moves on'), 1);
  assert.ok(two.includes('Last line moves on'), two);
  assert.ok(one.includes('Stays on the page') && !two.includes('Stays'), one);
  if (poppler) {
    const a = words(out, 2).find((x) => x.text === 'Last'), b = words(bytes).find((x) => x.text === 'Last');
    assert.ok(Math.abs(a.x0 - b.x0) < 0.5 && Math.abs(a.y0 - (b.y0 - 306)) < 1, JSON.stringify([a, b]));
  }
});

test('turning an item with the page: boxes, text and the way a shift moves', () => {
  const box = { type: 'rect', x: 10, y: 20, w: 30, h: 40 };
  assert.deepEqual(turnItem(box, 90, 200, 300), { ...box, x: 300 - 60, y: 10, w: 40, h: 30 });
  assert.deepEqual(turnItem(box, 180, 200, 300), { ...box, x: 200 - 40, y: 300 - 60, w: 30, h: 40 });
  assert.deepEqual(turnItem(box, 270, 200, 300), { ...box, x: 20, y: 200 - 40, w: 40, h: 30 });
  assert.deepEqual(turnItem(box, 360, 200, 300), box);
  assert.deepEqual(turnItem({ type: 'text', x: 10, y: 20 }, 90, 200, 300), { type: 'text', x: 280, y: 10, rot: 90 });
  const s = turnItem({ type: 'shift', x: 0, y: 100, w: 200, h: 50, dy: 10 }, 90, 200, 300);
  assert.deepEqual([s.dx, s.dy], [-10, 0]);
  // Four quarter turns are no turn.
  let t = { type: 'image', x: 5, y: 7, w: 11, h: 13 }, size = [200, 300];
  for (let k = 0; k < 4; k++) { t = turnItem(t, 90, ...size); size = [size[1], size[0]]; }
  assert.deepEqual([t.x, t.y, t.w, t.h], [5, 7, 11, 13]);
});

test('the closest face for a PDF font, by name and then by kind', () => {
  assert.equal(faceFor('ABCDEF+Calibri-Bold'), 'carlito');
  assert.equal(faceFor('Cambria'), 'caladea');
  assert.equal(faceFor('ArialMT'), 'sans');
  assert.equal(faceFor('Helvetica-Oblique'), 'sans');
  assert.equal(faceFor('TimesNewRomanPSMT'), 'serif');
  assert.equal(faceFor('CourierNewPS-BoldMT'), 'mono');
  assert.equal(faceFor('EBGaramond-Italic'), 'garamond');
  assert.equal(faceFor('Garamond'), 'garamond');
  assert.equal(faceFor('Lato-Regular'), 'lato');
  assert.equal(faceFor('OpenSans-Semibold'), 'opensans');
  assert.equal(faceFor('Roboto-Medium'), 'roboto');
  assert.equal(faceFor('RobotoMono-Regular'), 'mono');
  assert.equal(faceFor('XYZABC+CMR10'), 'serif');
  assert.equal(faceFor('Unknown-Font', { serif: true }), 'serif');
  assert.equal(faceFor('Unknown-Font', { mono: true }), 'mono');
  assert.equal(faceFor(''), 'sans');
  for (const face of Object.values(FACES)) {
    assert.equal(face.files.length, 4);
    for (const file of face.files) readFileSync(new URL('../dist/vendor/fonts/' + file, import.meta.url));
  }
});

test('a face with no standard twin is put in the file, and text turned with the page is drawn turned', async () => {
  const doc = await PDFDocument.create({ updateMetadata: false });
  doc.addPage([300, 400]);
  const out = await applyEdits([await doc.save()], [{ src: 0, index: 0, turn: 90 }], [
    { type: 'text', page: 0, x: 380, y: 30, rot: 90, text: 'Carlito text here', size: 12, font: 'carlito' },
    { type: 'text', page: 0, x: 20, y: 30, text: 'Bold italic', size: 12, font: 'sans', bold: true, italic: true },
    { type: 'text', page: 0, x: 20, y: 60, text: 'Żółw bold italic', size: 12, font: 'sans', bold: true, italic: true },
  ], { libs: nodeLibs });
  const [text] = await texts(out);
  assert.ok(text.includes('Carlito text here') && text.includes('Żółw'), text);
  const names = [];
  const read = await PDFDocument.load(out);
  read.context.enumerateIndirectObjects().forEach(([, obj]) => { const base = obj?.get?.(PDFName.of('BaseFont')); if (base) names.push(base.decodeText()); });
  assert.ok(names.some((n) => /Carlito/.test(n)), names.join());
  assert.ok(names.some((n) => /LiberationSans-BoldItalic/.test(n)), names.join());
  if (poppler) {
    const w = words(out).find((x) => x.text === 'Carlito');
    // Turned a quarter: the word runs down the page from its corner.
    assert.ok(w && w.y1 - w.y0 > w.x1 - w.x0, JSON.stringify(w));
  }
});

test('a damaged or locked PDF fails with a plain message', async () => {
  await assert.rejects(applyEdits([new Uint8Array([1, 2, 3])], [{ index: 0 }], []), /damaged|isn’t a PDF/);
  const doc = await PDFDocument.create({ updateMetadata: false });
  doc.addPage([100, 100]);
  doc.context.trailerInfo.Encrypt = doc.context.obj({ Filter: 'Standard', V: 1, R: 2, O: '', U: '', P: -4 });
  await assert.rejects(applyEdits([await doc.save()], [{ index: 0 }], []), /password/);
});

test('a 300-page PDF opens and saves, and only the page with an edit is written again', async () => {
  const doc = await PDFDocument.create({ updateMetadata: false });
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 0; i < 300; i++) doc.addPage([300, 400]).drawText('Page ' + (i + 1) + ' secret', { x: 20, y: 300, size: 12, font });
  const bytes = await doc.save();
  const pages = Array.from({ length: 300 }, (_, i) => ({ src: 0, index: i }));
  const started = Date.now();
  const out = await applyEdits([bytes], pages, [{ type: 'whiteout', page: 150, x: 18, y: 86, w: 120, h: 18 }]);
  assert.ok(Date.now() - started < 20000);
  const read = await PDFDocument.load(out), orig = await PDFDocument.load(bytes);
  assert.equal(read.getPageCount(), 300);
  // Untouched pages keep their own content stream; page 151 got new ones.
  const ref = (d, n) => String(d.getPage(n).node.get(PDFName.of('Contents')));
  assert.equal(ref(read, 10), ref(orig, 10));
  assert.notEqual(ref(read, 150), ref(orig, 150));
  const all = await texts(out);
  assert.ok(!all[150].includes('secret') && all[149].includes('secret') && all[151].includes('secret'));
});

test('a footnote under a page painted white stays where it is when the text above grows', async () => {
  const doc = await PDFDocument.create({ updateMetadata: false });
  const page = doc.addPage([W, H]);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  // Many writers paint the whole page white first: a moved copy of the page carries that white with it.
  page.drawRectangle({ x: 0, y: 0, width: W, height: H, color: (await import('../dist/vendor/pdf-lib.esm.min.js')).rgb(1, 1, 1) });
  page.drawText('Old secret words', { x: 30, y: 330, size: 12, font });
  page.drawText('Pushed text below', { x: 30, y: 300, size: 12, font });
  page.drawText('Footnote stays here', { x: 30, y: 40, size: 8, font });
  const bytes = await doc.save();
  // The body ends 60 points from the bottom; what would land past that is dropped, not drawn over the foot.
  const items = [
    { type: 'shift', page: 0, x: 0, y: H - 326, w: W, h: 326 - 60 - 20, dy: 20, fill: '#ffffff' },
    { type: 'shift', page: 0, x: 0, y: H - 60 - 20, w: W, h: 20, dy: 20, fill: '#ffffff', drop: true },
    { type: 'whiteout', page: 0, x: 28, y: H - 342, w: 200, h: 16, fill: '#ffffff' },
    { type: 'text', page: 0, x: 30, y: H - 342, text: 'New words\nset over two lines', size: 12, font: 'sans', w: 200 },
  ];
  const out = await applyEdits([bytes], [{ src: 0, index: 0, turn: 0 }], items);
  const [text] = await texts(out);
  assert.equal(count(text, 'Footnote stays here'), 1, text);
  assert.equal(count(text, 'Pushed text below'), 1, text);
  if (poppler) {
    const before = words(bytes), after = words(out);
    const at = (list, w) => list.find((x) => x.text === w);
    assert.ok(Math.abs(at(after, 'Footnote').y0 - at(before, 'Footnote').y0) < 0.5);
    assert.ok(Math.abs(at(after, 'Pushed').y0 - at(before, 'Pushed').y0 - 20) < 0.5);
    // Nothing is painted over the footnote: the page drawn as a picture still has dark dots there.
    const dir = mkdtempSync(join(tmpdir(), 'pe-'));
    try {
      writeFileSync(join(dir, 'a.pdf'), out);
      execFileSync('pdftoppm', ['-r', '72', '-gray', '-f', '1', '-l', '1', join(dir, 'a.pdf'), join(dir, 'p')]);
      const pgm = readFileSync(join(dir, 'p-1.pgm'));
      // P5 header: three whitespace-separated fields after the magic, then the dots.
      const head = pgm.subarray(0, 40).toString('latin1').match(/^P5\s+(\d+)\s+(\d+)\s+(\d+)\s/);
      const [w, h] = [Number(head[1]), Number(head[2])], data = pgm.subarray(head[0].length);
      let dark = 0;
      for (let y = h - 50; y < h - 34; y++) for (let x = 28; x < 120; x++) if (data[y * w + x] < 128) dark++;
      assert.ok(dark > 20, 'dark dots where the footnote is: ' + dark);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  }
});

// ---------- Links, fields and comments move with their part of the page ----------

async function linked() {
  const doc = await PDFDocument.create({ updateMetadata: false });
  const page = doc.addPage([200, 300]), other = doc.addPage([200, 300]);
  page.drawText('A link here', { x: 20, y: 243, size: 10 });
  page.drawText('Stays', { x: 20, y: 280, size: 10 });
  other.drawText('Second page', { x: 20, y: 280, size: 10 });
  const add = (dict) => page.node.addAnnot(doc.context.register(doc.context.obj(dict)));
  add({ Type: 'Annot', Subtype: 'Link', Rect: [20, 240, 120, 255], Border: [0, 0, 0], P: page.ref, A: { Type: 'Action', S: 'URI', URI: PDFString.of('https://example.org/') } });
  add({ Type: 'Annot', Subtype: 'Highlight', Rect: [20, 240, 80, 255], QuadPoints: [20, 255, 80, 255, 20, 240, 80, 240] });
  add({ Type: 'Annot', Subtype: 'Link', Rect: [20, 275, 60, 290], Border: [0, 0, 0], A: { Type: 'Action', S: 'URI', URI: PDFString.of('https://example.org/stays') } });
  const field = doc.getForm().createTextField('name');
  field.addToPage(page, { x: 130, y: 240, width: 50, height: 15 });
  return doc.save();
}
const notesOn = (doc, n) => { const list = doc.getPage(n).node.Annots(); const out = []; for (let i = 0; list && i < list.size(); i++) { const d = list.lookup(i, PDFDict); out.push({ kind: d.lookup(PDFName.of('Subtype'), PDFName).decodeText(), rect: d.lookup(PDFName.of('Rect'), PDFArray).asArray().map((v) => Math.round(v.asNumber() * 100) / 100), quad: d.lookupMaybe(PDFName.of('QuadPoints'), PDFArray)?.asArray().map((v) => v.asNumber()), dict: d }); } return out; };

test('a link, a highlight and a form field slide down with the lines they sit on; a link above stays', async () => {
  const report = {};
  // The band from 40 to 62 points below the top (the linked line) moves 50 points down.
  const edited = await PDFDocument.load(await applyEdits([await linked()], [{ index: 0 }, { index: 1 }], [{ page: 0, type: 'shift', x: 10, y: 40, w: 180, h: 22, dy: 50 }], { report }), { updateMetadata: false });
  const notes = notesOn(edited, 0);
  assert.deepEqual(notes.map((n) => n.kind), ['Link', 'Highlight', 'Link', 'Widget']);
  assert.deepEqual(notes[0].rect, [20, 190, 120, 205]);
  assert.deepEqual(notes[1].rect, [20, 190, 80, 205]);
  assert.deepEqual(notes[1].quad, [20, 205, 80, 205, 20, 190, 80, 190]);
  assert.deepEqual(notes[2].rect, [20, 275, 60, 290]);
  // pdf-lib draws a field's box half a point wider than asked, for its border.
  assert.deepEqual(notes[3].rect, [129.5, 189.5, 180.5, 205.5]);
  assert.equal(report.links, 3);
  assert.equal(edited.getForm().getTextField('name').getName(), 'name');
});

test('a link whose lines go to another page goes with them, and one on a part that is taken away is removed', async () => {
  const pages = [{ index: 0 }, { index: 1 }];
  const sent = await PDFDocument.load(await applyEdits([await linked()], pages, [{ page: 0, type: 'shift', x: 10, y: 40, w: 100, h: 22, dy: -20, to: 1 }]), { updateMetadata: false });
  // The field at x 130 is outside the part and stays; the link and the highlight go to page two, 20 points higher.
  assert.deepEqual(notesOn(sent, 0).map((n) => n.kind), ['Link', 'Widget']);
  const there = notesOn(sent, 1);
  assert.deepEqual(there.map((n) => n.kind).sort(), ['Highlight', 'Link']);
  const link = there.find((n) => n.kind === 'Link');
  assert.deepEqual(link.rect, [20, 260, 120, 275]);
  assert.equal(link.dict.get(PDFName.of('P')), sent.getPage(1).ref);
  const gone = await PDFDocument.load(await applyEdits([await linked()], pages, [{ page: 0, type: 'shift', x: 10, y: 40, w: 180, h: 22, drop: true }]), { updateMetadata: false });
  // Only the link goes: a field or a comment is the reader's own and is left for them.
  assert.deepEqual(notesOn(gone, 0).map((n) => n.kind), ['Highlight', 'Link', 'Widget']);
  assert.deepEqual(notesOn(gone, 0)[1].rect, [20, 275, 60, 290]);
});

test('on a page the file shows turned, a link still lands on its lines', async () => {
  const doc = await PDFDocument.load(await linked(), { updateMetadata: false });
  doc.getPage(0).setRotation(degrees(90));
  // Turned a quarter: the view is 300 wide and 200 tall, and the linked line runs down the right-hand side.
  const edited = await PDFDocument.load(await applyEdits([await doc.save()], [{ index: 0 }, { index: 1 }], [{ page: 0, type: 'shift', x: 230, y: 0, w: 30, h: 200, dx: -40 }]), { updateMetadata: false });
  const notes = notesOn(edited, 0);
  // 40 points left in the view is 40 points down the file's own page.
  assert.deepEqual(notes[0].rect, [20, 200, 120, 215]);
  assert.deepEqual(notes[2].rect, [20, 275, 60, 290]);
});

