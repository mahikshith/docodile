// Styled runs in a changed paragraph (pdf-edit.js): each letter of a line has a
// style, and each style is written with its own font (the file's own when it
// has the letter, its stand-in otherwise), colour, size and rise.
import test from 'node:test';
import assert from 'node:assert/strict';
import { applyEdits, ownTable, FACES } from '../dist/pdf-edit.js';
import { PDFDocument, PDFDict, PDFName, StandardFonts } from '../dist/vendor/pdf-lib.esm.min.js';
import * as nodeLibs from './helpers/node-libs.mjs';

const blank = async () => { const doc = await PDFDocument.create({ updateMetadata: false }); doc.addPage([400, 300]); return doc.save(); };
// The page's text items as pdf.js reads them: string, font name, x, baseline (from the top), size, and the fill colour set before it.
async function read(bytes) {
  const pdfjs = await nodeLibs.pdfjs();
  const doc = await pdfjs.getDocument({ data: new Uint8Array(bytes), ...nodeLibs.pdfjsOptions(), fontExtraProperties: true }).promise;
  const page = await doc.getPage(1), H = page.getViewport({ scale: 1 }).height;
  const ops = await page.getOperatorList();
  const fills = [];
  let colour = null;
  for (let k = 0; k < ops.fnArray.length; k++) {
    if (ops.fnArray[k] === pdfjs.OPS.setFillRGBColor) colour = Array.from(ops.argsArray[k]).map((v) => v.toString(16).padStart(2, '0')).join('');
    if (ops.fnArray[k] === pdfjs.OPS.showText) fills.push({ text: ops.argsArray[k][0].map((g) => (typeof g === 'object' && g ? g.unicode : '')).join(''), colour });
  }
  const items = (await page.getTextContent()).items.filter((i) => i.str.trim()).map((i) => ({ str: i.str, fid: i.fontName, font: page.commonObjs.get(i.fontName), x: i.transform[4], y: H - i.transform[5], size: Math.hypot(i.transform[2], i.transform[3]) }));
  await doc.destroy();
  return { items, fills };
}
const text = (over) => ({ type: 'text', page: 0, x: 40, y: 50, size: 20, w: 300, font: 'sans', color: '#000000', ...over });

test('two styles on one line: each run in its own font, the second where the first one\'s width ends', async () => {
  const bytes = await blank();
  const out = await applyEdits([bytes], [{ index: 0 }], [text({ text: 'Hello World', lines: ['Hello World'], styles: [{}, { font: 'sans', bold: true }], runs: [[[6, 0], [5, 1]]] })], { libs: nodeLibs });
  const { items } = await read(out);
  const hello = items.find((i) => i.str.includes('Hello')), world = items.find((i) => i.str.includes('World'));
  assert.ok(hello && world, JSON.stringify(items.map((i) => i.str)));
  assert.match(hello.font.name, /^Helvetica$/);
  assert.match(world.font.name, /Helvetica-Bold/);
  const doc = await PDFDocument.create(), regular = await doc.embedFont(StandardFonts.Helvetica);
  assert.ok(Math.abs(world.x - (40 + regular.widthOfTextAtSize('Hello ', 20))) < 0.01, world.x);
  assert.ok(Math.abs(hello.y - world.y) < 0.01);
});

test('colour, size ratio and rise of a run are applied; the rest of the line keeps the item\'s', async () => {
  const bytes = await blank();
  const out = await applyEdits([bytes], [{ index: 0 }], [text({ text: 'note3 more', lines: ['note3 more'], color: '#112233', styles: [{}, { font: 'serif', italic: true, color: '#0044cc', k: 0.6, rise: 0.4 }], runs: [[[4, 0], [1, 1], [5, 0]]] })], { libs: nodeLibs });
  const { items, fills } = await read(out);
  const mark = items.find((i) => i.str === '3'), note = items.find((i) => i.str.includes('note')), more = items.find((i) => i.str.includes('more'));
  assert.ok(mark && note && more, JSON.stringify(items.map((i) => i.str)));
  assert.ok(Math.abs(mark.size - 12) < 0.01, 'size ' + mark.size);
  assert.ok(Math.abs(note.y - mark.y - 8) < 0.01, 'raised by 0.4 em: ' + (note.y - mark.y));
  assert.match(mark.font.name, /Times-Italic/);
  assert.equal(fills.find((f) => f.text === '3').colour, '0044cc');
  assert.equal(fills.find((f) => f.text.includes('note')).colour, '112233');
  assert.equal(fills.find((f) => f.text.includes('more')).colour, '112233');
  // The small mark's own width moves what follows: "more" starts after "note", the mark at 12 pt and a space.
  const doc = await PDFDocument.create(), h = await doc.embedFont(StandardFonts.Helvetica), t = await doc.embedFont(StandardFonts.TimesRomanItalic);
  assert.ok(Math.abs(more.x - (40 + h.widthOfTextAtSize('note', 20) + t.widthOfTextAtSize('3', 12) + h.widthOfTextAtSize(' ', 20))) < 0.01, more.x);
});

// A page drawn with two whole fonts through fontkit (Type 0, Identity-H, each with a ToUnicode).
async function twoFonts() {
  const doc = await PDFDocument.create({ updateMetadata: false });
  doc.registerFontkit(await nodeLibs.fontkit());
  const light = await doc.embedFont(await nodeLibs.fontBytes('Lato-Regular.ttf'), { subset: false });
  const heavy = await doc.embedFont(await nodeLibs.fontBytes('Lato-Bold.ttf'), { subset: false });
  const page = doc.addPage([400, 300]);
  page.drawText('Debarghya', { x: 20, y: 250, size: 24, font: light });
  page.drawText('Das', { x: 150, y: 250, size: 24, font: heavy });
  return doc.save();
}
async function ownOf(bytes, word) {
  const pdfjs = await nodeLibs.pdfjs();
  const doc = await pdfjs.getDocument({ data: new Uint8Array(bytes), ...nodeLibs.pdfjsOptions(), fontExtraProperties: true }).promise;
  const page = await doc.getPage(1);
  await page.getOperatorList();
  const it = (await page.getTextContent()).items.find((i) => i.str.includes(word)), font = page.commonObjs.get(it.fontName), table = ownTable(font);
  await doc.destroy();
  return { name: font.name, page: 0, two: table.two, codes: Object.fromEntries(table.codes) };
}

test('a run in a second own font is written with that font\'s codes, and no font is added', async () => {
  const bytes = await twoFonts();
  const light = await ownOf(bytes, 'Debarghya'), heavy = await ownOf(bytes, 'Das');
  assert.notEqual(light.name, heavy.name);
  const report = {};
  const items = [
    { type: 'whiteout', page: 0, x: 15, y: 20, w: 300, h: 40, fill: '#ffffff' },
    text({ x: 20, y: 50 - 24 * FACES.lato.base, size: 24, font: 'lato', text: 'Debargha Das', lines: ['Debargha Das'], own: light, styles: [{}, { own: heavy, font: 'lato', bold: true, color: '#000000', k: 1, rise: 0 }], runs: [[[9, 0], [3, 1]]] }),
  ];
  const out = await applyEdits([bytes], [{ index: 0 }], items, { report, libs: nodeLibs });
  assert.equal(report.own, 1);
  assert.equal(report.ownMissed, 0);
  const r = await read(out);
  const deb = r.items.find((i) => i.str.includes('Debargha')), das = r.items.find((i) => i.str === 'Das');
  assert.ok(deb && das, JSON.stringify(r.items.map((i) => i.str)));
  assert.equal(deb.font.name, light.name);
  assert.equal(das.font.name, heavy.name);
  // "Das" starts where "Debargha " ends in the first font's own widths.
  const w = Array.from('Debargha ').reduce((sum, ch) => sum + light.codes[ch][1], 0) * 24 / 1000;
  assert.ok(Math.abs(das.x - (20 + w)) < 0.01, das.x + ' vs ' + (20 + w));
  // The same font dictionaries as before: none was put in.
  const before = await PDFDocument.load(bytes), after = await PDFDocument.load(out);
  const count = (doc) => doc.context.enumerateIndirectObjects().filter(([, o]) => o instanceof PDFDict && o.get(PDFName.of('Type'))?.toString() === '/Font').length;
  assert.equal(count(after), count(before));
});

test('a run whose own font is not found falls back to its stand-in, and the item still counts as own', async () => {
  const bytes = await twoFonts();
  const light = await ownOf(bytes, 'Debarghya');
  const report = {};
  const out = await applyEdits([bytes], [{ index: 0 }], [{ type: 'whiteout', page: 0, x: 15, y: 20, w: 300, h: 40, fill: '#ffffff' }, text({ font: 'lato', text: 'Deb Das', lines: ['Deb Das'], own: light, styles: [{}, { own: { name: 'NoSuchFont', page: 0, two: true, codes: { D: [1, 500] } }, font: 'serif', bold: true }], runs: [[[4, 0], [3, 1]]] })], { report, libs: nodeLibs });
  assert.equal(report.own, 1);
  assert.equal(report.ownMissed, 0);
  const das = (await read(out)).items.find((i) => i.str === 'Das');
  assert.match(das.font.name, /Times-Bold/);
});

test('runs and styles that make no sense never throw: that line is written in style 0', async () => {
  const bytes = await blank();
  const plain = await applyEdits([bytes], [{ index: 0 }], [text({ text: 'Hello World', lines: ['Hello World', 'Second line'] })], { libs: nodeLibs });
  const bad = [
    { runs: [[[3, 0], [3, 1]], null] },
    { runs: [[[6, 0], [5, 7]], [[11, 0]]] },
    { runs: [[[6, 0], [5, -1]], 'x'] },
    { runs: [[['6', 0], [5, 1]], [[1.5, 0]]] },
    { runs: [[[6, 0], [5, 1]], [[11, 1]]], styles: [{}, { font: 'serif', k: NaN }] },
    { runs: [[[6, 0], [5, 1]], [[11, 1]]], styles: [{}, { font: 'serif', rise: Infinity }] },
    { runs: [[[6, 0], [5, 1]], [[11, 1]]], styles: [{}, { font: 'serif', color: 'red' }] },
    { runs: [[[6, 0], [5, 1]], [[11, 1]]], styles: [{}, null] },
    { runs: 'nope', styles: [{}, { font: 'serif' }] },
    { runs: [[[6, 0], [5, 1]]], styles: 'nope' },
  ];
  for (const b of bad) {
    const out = await applyEdits([bytes], [{ index: 0 }], [text({ text: 'Hello World', lines: ['Hello World', 'Second line'], styles: [{}, { font: 'serif', bold: true }], ...b })], { libs: nodeLibs });
    assert.deepEqual(Buffer.from(out), Buffer.from(plain), JSON.stringify(b));
  }
  // A good line next to a bad one: only the bad one falls back.
  const out = await applyEdits([bytes], [{ index: 0 }], [text({ text: 'x', lines: ['Hello World', 'Second line'], styles: [{}, { font: 'sans', bold: true }], runs: [[[6, 0], [5, 1]], [[3, 0], [99, 1]]] })], { libs: nodeLibs });
  const { items } = await read(out);
  assert.match(items.find((i) => i.str.includes('World')).font.name, /Helvetica-Bold/);
  assert.match(items.find((i) => i.str.includes('Second')).font.name, /^Helvetica$/);
});

test('a styled tail keeps its runs through justified lines, pinned word places and a soft hyphen', async () => {
  const bytes = await blank();
  const styles = [{}, { font: 'sans', bold: true }];
  const out = await applyEdits([bytes], [{ index: 0 }], [text({ size: 12, w: 200, justify: true, text: 'x', lines: ['Bold lead and the rest of a line', 'pinned Bold word', 'hyphen­ated last'], ends: [false, false, true], pinned: [null, { dx: 0, w: 150, at: [0, 60, 110] }], styles, runs: [[[4, 1], [28, 0]], [[7, 0], [4, 1], [5, 0]], [[7, 1], [9, 0]]] })], { libs: nodeLibs });
  const { items } = await read(out);
  const bold = (s) => /Bold/.test(items.find((i) => i.str.includes(s)).font.name);
  // The justified line: the bold lead-in, then the rest spread to the full width.
  const lead = items.find((i) => i.str === 'Bold' && Math.abs(i.x - 40) < 0.01), last = items.find((i) => i.str === 'line');
  assert.ok(lead && /Bold/.test(lead.font.name), JSON.stringify(items.map((i) => [i.str, i.font.name])));
  assert.ok(!bold('rest'));
  const doc = await PDFDocument.create(), h = await doc.embedFont(StandardFonts.Helvetica);
  assert.ok(Math.abs(last.x + h.widthOfTextAtSize('line', 12) - 240) < 0.01, 'justified to the right edge: ' + last.x);
  const pinned = items.find((i) => i.str === 'Bold' && Math.abs(i.x - 100) < 0.01);
  assert.ok(pinned && /Bold/.test(pinned.font.name), JSON.stringify(items.map((i) => [i.str, i.x])));
  assert.ok(items.some((i) => i.str.startsWith('hyphen') && /Bold/.test(i.font.name)));
});
