// Writing changed text with the PDF's own embedded font, and links that follow
// their words inside a changed paragraph (pdf-edit.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { applyEdits, ownTable, plainFontName, learnSpacing, FACES } from '../dist/pdf-edit.js';
import { PDFDocument, PDFName, PDFDict, PDFArray, PDFString, PDFRef, StandardFonts } from '../dist/vendor/pdf-lib.esm.min.js';
import * as nodeLibs from './helpers/node-libs.mjs';

const LIBRE = new URL('./fixtures/own-font-libreoffice.pdf', import.meta.url);
let poppler = true;
try { execFileSync('pdffonts', ['-v'], { stdio: 'ignore' }); } catch { poppler = false; }

// The page read the way the editor reads it: pdf.js with fontExtraProperties.
// Returns the text items with the name of the font each is set in, and a
// reader for the font objects by pdf.js's own font id.
async function read(bytes, n = 1) {
  const pdfjs = await nodeLibs.pdfjs();
  const doc = await pdfjs.getDocument({ data: new Uint8Array(bytes), ...nodeLibs.pdfjsOptions(), fontExtraProperties: true }).promise;
  const page = await doc.getPage(n);
  await page.getOperatorList();
  const items = (await page.getTextContent()).items.filter((i) => i.str).map((i) => ({ str: i.str, fid: i.fontName, x: i.transform[4], y: i.transform[5], font: page.commonObjs.get(i.fontName) }));
  return { items, text: items.map((i) => i.str).join(' ').replace(/\s+/g, ' '), done: () => doc.destroy() };
}
// What the page hands the engine for the font of the item holding `word`.
async function ownOf(bytes, word, page = 0) {
  const r = await read(bytes, page + 1);
  const it = r.items.find((i) => i.str.includes(word));
  const table = ownTable(it.font);
  await r.done();
  return { name: it.font.name, page, two: table.two, codes: Object.fromEntries(table.codes) };
}
// Every font dictionary the pages' resources point at (forms included), by object.
function fontsIn(bytes) {
  return PDFDocument.load(bytes, { updateMetadata: false }).then((doc) => {
    const found = new Set();
    const walk = (res, depth = 0) => {
      if (!res || depth > 8) return;
      const fonts = res.lookupMaybe(PDFName.of('Font'), PDFDict);
      if (fonts) for (const [, v] of fonts.entries()) found.add(v instanceof PDFRef ? v.toString() : 'direct');
      const xo = res.lookupMaybe(PDFName.of('XObject'), PDFDict);
      if (xo) for (const [, v] of xo.entries()) { const d = doc.context.lookup(v)?.dict; if (d) walk(d.lookupMaybe(PDFName.of('Resources'), PDFDict), depth + 1); }
    };
    for (const p of doc.getPages()) walk(p.node.Resources());
    return found;
  });
}
function boxes(bytes) {
  const dir = mkdtempSync(join(tmpdir(), 'own-'));
  try {
    writeFileSync(join(dir, 'a.pdf'), bytes);
    return [...execFileSync('pdftotext', ['-bbox', join(dir, 'a.pdf'), '-']).toString().matchAll(/<word xMin="([\d.]+)" yMin="[\d.]+" xMax="([\d.]+)" yMax="[\d.]+">([^<]*)<\/word>/g)].map((m) => ({ text: m[3], x0: +m[1], x1: +m[2] }));
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
function pdffonts(bytes) {
  const dir = mkdtempSync(join(tmpdir(), 'own-'));
  try { writeFileSync(join(dir, 'a.pdf'), bytes); return execFileSync('pdffonts', [join(dir, 'a.pdf')]).toString().split('\n').slice(2).filter((l) => l.trim()).map((l) => l.split(/\s+/)[0]); }
  finally { rmSync(dir, { recursive: true, force: true }); }
}

// Type 0 with Identity-H: a page Chromium printed (a Liberation Serif subset, as
// Google Docs and Chrome write them), and a page pdf-lib writes with a whole
// font through fontkit. (pdf-lib's own subsets are not used: fontkit leaves
// glyphs of odd length unpadded, so pdf.js finds half of them broken.)
const CHROME = new URL('./fixtures/own-font-chromium.pdf', import.meta.url);
async function type0() { return readFileSync(CHROME); }
async function wholeFont() {
  const doc = await PDFDocument.create({ updateMetadata: false });
  doc.registerFontkit(await nodeLibs.fontkit());
  const font = await doc.embedFont(await nodeLibs.fontBytes('Lato-Regular.ttf'), { subset: false });
  const page = doc.addPage([300, 200]);
  page.drawText('Hello world band', { x: 20, y: 150, size: 14, font });
  page.drawText('Under the line', { x: 20, y: 120, size: 14, font });
  return doc.save();
}
// Where the line holding `word` is, in the page's view (points from the top).
async function lineOf(bytes, word) {
  const pdfjs = await nodeLibs.pdfjs();
  const doc = await pdfjs.getDocument({ data: new Uint8Array(bytes), ...nodeLibs.pdfjsOptions() }).promise;
  const page = await doc.getPage(1), H = page.getViewport({ scale: 1 }).height;
  const it = (await page.getTextContent()).items.find((i) => i.str.includes(word));
  await doc.destroy();
  return { x: it.transform[4], base: H - it.transform[5], size: Math.hypot(it.transform[2], it.transform[3]) };
}
// Replace the line holding "Hello" with `text`.
async function swap(bytes, text, own, face = 'serif') {
  const l = await lineOf(bytes, 'Hello'), base = FACES[face].base;
  return [
    { type: 'whiteout', page: 0, x: l.x - 2, y: l.base - l.size, w: 200, h: l.size * 1.3, fill: '#ffffff' },
    { type: 'text', page: 0, x: l.x, y: l.base - l.size * base, text, size: l.size, font: face, w: 260, own, base },
  ];
}

test('the table of what a font can write: lowest code per letter, one code point, glyphs only', () => {
  const font = { data: new Uint8Array(4), toUnicode: { _map: [] }, toFontChar: [], widths: [], defaultWidth: 500 };
  font.toUnicode._map[65] = 'A'; font.toFontChar[65] = 0xE000; font.widths[65] = 600;
  font.toUnicode._map[66] = 'A'; font.toFontChar[66] = 0xE001; font.widths[66] = 610;
  font.toUnicode._map[67] = 'ff'; font.toFontChar[67] = 0xE002;
  font.toUnicode._map[68] = 'D';
  font.toUnicode._map[69] = 'E'; font.toFontChar[69] = 0xE003;
  const t = ownTable(font);
  assert.equal(t.two, false);
  assert.deepEqual([...t.codes], [['A', [65, 600]], ['E', [69, 500]]]);
  assert.equal(ownTable({ ...font, isType3Font: true }), null);
  assert.equal(ownTable({ ...font, missingFile: true }), null);
  assert.equal(ownTable({ ...font, vertical: true }), null);
  assert.equal(ownTable({ ...font, toUnicode: null }), null);
  // Composite: only Identity-H (as pdf.js hands it over: no name, one 2-byte range over everything, nothing mapped).
  const identity = { codespaceRanges: [[], [0, 65535], [], []], numCodespaceRanges: 1, _map: [], name: '', vertical: false, useCMap: null };
  assert.equal(ownTable({ ...font, composite: true, cMap: identity }).two, true);
  assert.equal(ownTable({ ...font, composite: true, cMap: { ...identity, _map: [1, 2] } }), null);
  assert.equal(ownTable({ ...font, composite: true, cMap: { ...identity, name: 'UniJIS-UCS2-H' } }), null);
  assert.equal(plainFontName('ABCDEF+Calibri-Bold'), 'Calibri-Bold');
  // A space mapped to several white-space characters (Word does that) is a space, and needs no glyph.
  font.toUnicode._map[3] = '\t\r ';
  font.widths[3] = 226;
  assert.deepEqual(ownTable(font).codes.get(' '), [3, 226]);
});

test('how the page spaced a font: steady pair adjustments, and the word gap of a font with no space', () => {
  const OPS = { setFont: 1, showText: 2 };
  const g = (u) => ({ unicode: u, width: 500 });
  const list = { fnArray: [], argsArray: [] };
  const show = (font, glyphs) => { list.fnArray.push(OPS.setFont, OPS.showText); list.argsArray.push([font, 10], [glyphs]); };
  // "To" kerned by 80 every time; "ab" sometimes 0 and sometimes 30 (not steady); words set 333 apart with no space glyph.
  show('f1', [g('T'), 80, g('o'), -333, g('a'), g('b'), -333, g('T'), 80, g('o')]);
  show('f1', [g('a'), 30, g('b'), -340, g('T'), 80, g('o'), -320, g('x')]);
  show('f2', [g('T'), 500, g('o')]);
  const learnt = learnSpacing(list, OPS, 'f1');
  assert.deepEqual(learnt.kern, { To: -80 });
  assert.equal(learnt.gap, 333);
  assert.deepEqual(learnSpacing(list, OPS, 'f3'), { kern: {}, gap: 0 });
});

test('2-byte codes: the new words are written with the file’s own Type 0 font, and no font is added', async () => {
  const bytes = await type0();
  const own = await ownOf(bytes, 'Hello');
  assert.equal(own.two, true);
  const report = {};
  const out = await applyEdits([bytes], [{ index: 0 }], await swap(bytes, 'band Hello world', own), { report, libs: nodeLibs });
  assert.equal(report.own, 1);
  assert.equal(report.ownMissed, 0);
  const r = await read(out);
  assert.ok(r.text.includes('band Hello world'), r.text);
  assert.ok(!r.text.includes('Hello world band'), r.text);
  const item = r.items.find((i) => i.str.includes('band Hello'));
  assert.equal(item.font.name, own.name);
  assert.ok(/^[A-Z]{6}\+LiberationSerif$/.test(item.font.name), item.font.name);
  // Each word lands where its widths say: "band " is followed by "Hello" at the PDF's own advance.
  await r.done();
  assert.deepEqual([...await fontsIn(out)].sort(), [...await fontsIn(bytes)].sort());
  if (poppler) assert.deepEqual(pdffonts(out), pdffonts(bytes));
});

test('2-byte codes from a font pdf-lib put in whole through fontkit', async () => {
  const bytes = await wholeFont();
  const own = await ownOf(bytes, 'Hello');
  assert.equal(own.two, true);
  const report = {};
  const out = await applyEdits([bytes], [{ index: 0 }], await swap(bytes, 'band Hello world', own, 'lato'), { report, libs: nodeLibs });
  assert.equal(report.own, 1);
  const r = await read(out);
  assert.ok(r.text.includes('band Hello world'), r.text);
  assert.equal(r.items.find((i) => i.str.includes('band Hello')).font.name, own.name);
  await r.done();
  assert.deepEqual([...await fontsIn(out)].sort(), [...await fontsIn(bytes)].sort());
});

test('a letter the font lacks is written in the stand-in face, the rest still in the file’s font', async () => {
  const bytes = await type0();
  const own = await ownOf(bytes, 'Hello');
  assert.ok(!('Q' in own.codes));
  const report = {};
  const out = await applyEdits([bytes], [{ index: 0 }], await swap(bytes, 'Hello Qband', own), { report, libs: nodeLibs });
  assert.equal(report.own, 1);
  const r = await read(out);
  assert.ok(r.text.replace(/ /g, '').includes('HelloQband'), r.text);
  const q = r.items.find((i) => i.str.includes('Q')), rest = r.items.filter((i) => /Hello|band/.test(i.str));
  assert.ok(!/Hello|band/.test(q.str), 'Q is in a run of its own: ' + q.str);
  assert.notEqual(q.font.name, own.name);
  // The stand-in for a serif face is the standard Times when the letters fit it.
  assert.equal(q.font.name, 'Times-Roman');
  assert.ok(rest.length >= 2 && rest.every((i) => i.font.name === own.name), JSON.stringify(rest.map((i) => [i.str, i.font.name])));
  // "band" starts where "Hello " and "Q" end: the own widths and the stand-in's widths add up.
  const hello = r.items.find((i) => i.str.startsWith('Hello')), band = r.items.find((i) => i.str.includes('band'));
  // The space has no outline (pdf.js keeps no glyph for it) and is still written with the file's own code.
  assert.deepEqual(own.codes[' '], [3, 250]);
  const k = (await lineOf(bytes, 'Hello')).size / 1000, w = (s) => Array.from(s).reduce((sum, ch) => sum + own.codes[ch][1], 0) * k;
  assert.ok(Math.abs(q.x - (hello.x + w('Hello '))) < 0.05, q.x + ' vs ' + (hello.x + w('Hello ')));
  assert.ok(band.x > q.x + 6 && band.x < q.x + 13, 'Q is about 10 points wide: ' + (band.x - q.x));
  await r.done();
  assert.equal((await fontsIn(out)).size, (await fontsIn(bytes)).size + 1);
});

test('pair adjustments and a word gap are written as TJ numbers, and lines measure with them', async () => {
  const bytes = await type0();
  const own = await ownOf(bytes, 'Hello'), l = await lineOf(bytes, 'Hello');
  const k = l.size / 1000, w = (s) => Array.from(s).reduce((sum, ch) => sum + own.codes[ch][1], 0) * k;
  // No space in the font: the page set words 400 apart. And "He" was kerned by -50.
  const { [' ']: space, ...letters } = own.codes;
  void space;
  const out = await applyEdits([bytes], [{ index: 0 }], await swap(bytes, 'band Hello world', { ...own, codes: letters, kern: { He: -50 }, space: 400 }), { libs: nodeLibs });
  const r = await read(out);
  assert.ok(r.text.includes('band Hello world'), r.text);
  assert.ok(r.items.filter((i) => /band|Hello|world/.test(i.str)).every((i) => i.font.name === own.name));
  await r.done();
  if (poppler) {
    // Poppler's word boxes, from the left edge of the page.
    const at = Object.fromEntries(boxes(out).map((b) => [b.text, b.x0]));
    assert.ok(Math.abs(at.Hello - (at.band + w('band') + 400 * k)) < 0.05, 'Hello at ' + at.Hello);
    assert.ok(Math.abs(at.world - (at.band + w('band') + w('Hello') - 50 * k + 800 * k)) < 0.05, 'world at ' + at.world);
  }
  // A right-aligned line ends at the box's edge with the kerning counted.
  const right = await applyEdits([bytes], [{ index: 0 }], (await swap(bytes, 'Hello', { ...own, kern: { He: -50 } })).map((i) => i.type === 'text' ? { ...i, align: 'right' } : i), { libs: nodeLibs });
  const rr = await read(right), item = (await swap(bytes, 'Hello', own))[1];
  assert.ok(Math.abs(rr.items.find((i) => i.str.includes('Hello')).x - (item.x + item.w - (w('Hello') - 50 * k))) < 0.05);
  await rr.done();
});

test('a soft hyphen is dropped inside a line and shown where the line breaks at it', async () => {
  const bytes = await type0();
  const own = await ownOf(bytes, 'Hello');
  const items = await swap(bytes, 'Hel\u00ADlo world\u00ADband', own);
  items[1].lines = ['Hel\u00ADlo world\u00AD', 'band'];
  const r = await read(await applyEdits([bytes], [{ index: 0 }], items, { libs: nodeLibs }));
  assert.ok(r.text.replace(/ /g, '').includes('Helloworld-band'), r.text);
  assert.ok(!r.text.includes('\u00AD'), r.text);
  await r.done();
});

test('a font name that is not on the page falls back to the stand-in face and says so', async () => {
  const bytes = await type0();
  const own = await ownOf(bytes, 'Hello');
  for (const wrong of [{ ...own, name: 'QQQQQQ+Nothing' }, { ...own, two: false }, { ...own, page: 5 }]) {
    const report = {};
    const out = await applyEdits([bytes], [{ index: 0 }], await swap(bytes, 'band Hello world', wrong), { report, libs: nodeLibs });
    assert.equal(report.own, 0);
    assert.equal(report.ownMissed, 1);
    const r = await read(out);
    assert.ok(r.text.includes('band Hello world'), r.text);
    assert.notEqual(r.items.find((i) => i.str.includes('band Hello')).font.name, own.name);
    await r.done();
  }
});

test('1-byte codes: a LibreOffice TrueType subset writes the changed word with its own font', async () => {
  const bytes = readFileSync(LIBRE);
  const own = await ownOf(bytes, 'second');
  assert.equal(own.two, false);
  assert.equal(plainFontName(own.name), 'LiberationSerif');
  const r0 = await read(bytes);
  const line = r0.items.find((i) => i.str.includes('second'));
  const H = 841.89, size = 12, y = H - line.y - size * FACES.serif.base;
  await r0.done();
  const report = {};
  // "second" becomes "paragraph"-letters only: "praised".
  const items = [
    { type: 'whiteout', page: 0, x: line.x - 1, y: H - line.y - size, w: 200, h: size * 1.3, fill: '#ffffff' },
    { type: 'text', page: 0, x: line.x, y, text: 'A praised paragraph below it.', size, font: 'serif', w: 400, own, base: FACES.serif.base },
  ];
  const out = await applyEdits([bytes], [{ index: 0 }], items, { report, libs: nodeLibs });
  assert.equal(report.own, 1);
  const r = await read(out);
  assert.ok(r.text.includes('A praised paragraph below it.'), r.text);
  assert.ok(!r.text.includes('second'), r.text);
  assert.equal(r.items.find((i) => i.str.includes('praised')).font.name, own.name);
  await r.done();
  assert.deepEqual([...await fontsIn(out)].sort(), [...await fontsIn(bytes)].sort());
  if (poppler) assert.deepEqual(pdffonts(out), pdffonts(bytes));
  // Nothing is stamped into the file.
  const [a, b] = await Promise.all([bytes, out].map((x) => PDFDocument.load(x, { updateMetadata: false })));
  assert.equal(b.getProducer(), a.getProducer());
  assert.equal(String(b.getCreationDate()), String(a.getCreationDate()));
  assert.equal(String(b.getModificationDate()), String(a.getModificationDate()));
});

test('a 1-byte font whose widths do not match what the page read is not used', async () => {
  const bytes = readFileSync(LIBRE);
  const own = await ownOf(bytes, 'second');
  const [ch, [code, width]] = Object.entries(own.codes)[0];
  const report = {};
  await applyEdits([bytes], [{ index: 0 }], [{ type: 'text', page: 0, x: 50, y: 50, text: 'praised', size: 12, font: 'serif', own: { ...own, codes: { ...own.codes, [ch]: [code, width + 40] } }, base: FACES.serif.base }], { report, libs: nodeLibs });
  assert.equal(report.ownMissed, 1);
});

test('text continued on another page still uses the font, named in that page’s resources', async () => {
  const bytes = await type0();
  const own = await ownOf(bytes, 'Hello');
  const report = {};
  const out = await applyEdits([bytes], [{ index: 0 }, { blank: { width: 300, height: 200 } }], [{ type: 'text', page: 1, x: 20, y: 20, text: 'world band', size: 14, font: 'serif', own, base: FACES.serif.base }], { report, libs: nodeLibs });
  assert.equal(report.own, 1);
  const r = await read(out, 2);
  assert.equal(r.items.find((i) => i.str.includes('world band')).font.name, own.name);
  await r.done();
});

// ---------- Links on a changed paragraph follow their words ----------

async function linkedLine() {
  const doc = await PDFDocument.create({ updateMetadata: false });
  const page = doc.addPage([300, 200]);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  page.drawText('Read the manual first', { x: 20, y: 150, size: 12, font });
  page.drawText('Under the line', { x: 20, y: 100, size: 12, font });
  const add = (dict) => page.node.addAnnot(doc.context.register(doc.context.obj(dict)));
  add({ Type: 'Annot', Subtype: 'Link', Rect: [64, 147, 108, 160], QuadPoints: [64, 160, 108, 160, 64, 147, 108, 147], Border: [0, 0, 0], A: { Type: 'Action', S: 'URI', URI: PDFString.of('https://example.org/manual') } });
  add({ Type: 'Annot', Subtype: 'Link', Rect: [20, 97, 60, 110], Border: [0, 0, 0], A: { Type: 'Action', S: 'URI', URI: PDFString.of('https://example.org/under') } });
  return doc.save();
}
const linksOn = (doc) => { const list = doc.getPage(0).node.Annots(); const out = []; for (let i = 0; list && i < list.size(); i++) { const d = list.lookup(i, PDFDict); out.push({ uri: d.lookup(PDFName.of('A'), PDFDict).lookup(PDFName.of('URI')).decodeText(), rect: d.lookup(PDFName.of('Rect'), PDFArray).asArray().map((v) => Math.round(v.asNumber() * 100) / 100), quad: d.lookupMaybe(PDFName.of('QuadPoints'), PDFArray)?.asArray().map((v) => Math.round(v.asNumber() * 100) / 100) }); } return out; };

test('a link on a changed paragraph takes the box of its words, and goes when they go', async () => {
  const bytes = await linkedLine();
  // The words now sit 30 points further right and the line 10 points lower (y from the top: 40 to 53).
  const report = {};
  const moved = await PDFDocument.load(await applyEdits([bytes], [{ index: 0 }], [{ type: 'link', page: 0, from: [64, 147, 108, 160], x: 94, y: 50, w: 44, h: 13 }], { report }), { updateMetadata: false });
  const links = linksOn(moved);
  assert.deepEqual(links.find((l) => l.uri.endsWith('manual')).rect, [94, 137, 138, 150]);
  assert.deepEqual(links.find((l) => l.uri.endsWith('manual')).quad, [94, 150, 138, 150, 94, 137, 138, 137]);
  assert.deepEqual(links.find((l) => l.uri.endsWith('under')).rect, [20, 97, 60, 110]);
  assert.equal(report.links, 1);
  // A Rect that is off by more than 0.75 is another link: nothing changes.
  const near = linksOn(await PDFDocument.load(await applyEdits([bytes], [{ index: 0 }], [{ type: 'link', page: 0, from: [65, 147, 108, 160], x: 94, y: 50, w: 44, h: 13 }]), { updateMetadata: false }));
  assert.deepEqual(near.find((l) => l.uri.endsWith('manual')).rect, [64, 147, 108, 160]);
  const gone = linksOn(await PDFDocument.load(await applyEdits([bytes], [{ index: 0 }], [{ type: 'link', page: 0, from: [64.4, 147.3, 108, 160], drop: true }]), { updateMetadata: false }));
  assert.deepEqual(gone.map((l) => l.uri), ['https://example.org/under']);
});

test('a link already placed by its words is not moved again with the part of the page under it', async () => {
  const bytes = await linkedLine();
  // A part of the page around the linked line moves down 20; the link item puts the link where its words now are.
  const out = await PDFDocument.load(await applyEdits([bytes], [{ index: 0 }], [
    { type: 'shift', page: 0, x: 0, y: 30, w: 300, h: 30, dy: 20 },
    { type: 'link', page: 0, from: [64, 147, 108, 160], x: 70, y: 60, w: 44, h: 13 },
  ]), { updateMetadata: false });
  assert.deepEqual(linksOn(out).find((l) => l.uri.endsWith('manual')).rect, [70, 127, 114, 140]);
});

test('a page with a changed paragraph and no link items leaves its links exactly as they were', async () => {
  const bytes = await linkedLine();
  const before = linksOn(await PDFDocument.load(bytes, { updateMetadata: false }));
  const out = await applyEdits([bytes], [{ index: 0 }], [
    { type: 'whiteout', page: 0, x: 18, y: 38, w: 200, h: 16, fill: '#ffffff' },
    { type: 'text', page: 0, x: 20, y: 40, text: 'Read the manual first', size: 12, font: 'sans', w: 260 },
  ]);
  assert.deepEqual(linksOn(await PDFDocument.load(out, { updateMetadata: false })), before);
});
