import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { stripText, readContent, stripContent } from '../dist/pdf-strip.js';
import { PDFDocument, PDFName, PDFArray, StandardFonts, StandardFontEmbedder, degrees } from '../dist/vendor/pdf-lib.esm.min.js';
import * as nodeLibs from './helpers/node-libs.mjs';

// ---------- Reading the results back ----------
// Text through pdf.js (what search and copy see), word boxes through Poppler's
// pdftotext when it is installed (an independent reader, to check that kept words did not move).
let pdfjs;
async function textOf(bytes) {
  if (!pdfjs) {
    const warn = console.log;
    console.log = (...a) => { if (!/legacy/.test(a[0])) warn(...a); };
    pdfjs = await import('../dist/vendor/pdfjs/pdf.min.mjs');
    console.log = warn;
    pdfjs.GlobalWorkerOptions.workerSrc = new URL('../dist/vendor/pdfjs/pdf.worker.min.mjs', import.meta.url).pathname;
  }
  const doc = await pdfjs.getDocument({ data: new Uint8Array(bytes), isEvalSupported: false, verbosity: 0 }).promise;
  let all = '';
  for (let n = 1; n <= doc.numPages; n++) all += (await (await doc.getPage(n)).getTextContent()).items.map((i) => i.str).join(' ') + '\n';
  await doc.destroy();
  return all.replace(/\s+/g, ' ');
}
let poppler = true;
try { execFileSync('pdftotext', ['-v'], { stdio: 'ignore' }); } catch { poppler = false; }
function wordsOf(bytes) {
  const dir = mkdtempSync(join(tmpdir(), 'strip-'));
  try {
    writeFileSync(join(dir, 'a.pdf'), bytes);
    execFileSync('pdftotext', ['-bbox', join(dir, 'a.pdf'), join(dir, 'a.html')]);
    const html = execFileSync('cat', [join(dir, 'a.html')]).toString();
    return [...html.matchAll(/<word xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">([^<]*)<\/word>/g)].map((m) => ({ text: m[5].replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'"), x0: +m[1], y0: +m[2], x1: +m[3], y1: +m[4] }));
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
// Every word left after stripping is at the place it had before (±0.5 pt), and none of the gone words is left.
async function check(before, after, { gone = [], stay = [], partial = [] } = {}) {
  // pdf.js puts spaces between widely spaced letters, so the text is compared without any.
  const text = (await textOf(after)).replace(/\s+/g, '');
  for (const w of gone) assert.ok(!text.includes(w.replace(/\s+/g, '')), 'still in the file: ' + w + ' in ' + text);
  for (const w of stay) assert.ok(text.includes(w.replace(/\s+/g, '')), 'lost: ' + w + ' from ' + text);
  if (!poppler) return;
  const old = wordsOf(before), now = wordsOf(after);
  for (const w of now) {
    if (partial.includes(w.text)) continue;
    // A word may now stand alone where it was part of a longer one: then its edge that met the old word's edge must be where it was.
    const twin = old.find((o) => Math.abs(o.y0 - w.y0) <= 0.5 && (o.text === w.text ? Math.abs(o.x0 - w.x0) <= 0.5 && Math.abs(o.x1 - w.x1) <= 0.5
      : o.text.includes(w.text) && w.x0 >= o.x0 - 0.5 && w.x1 <= o.x1 + 0.5 && (!o.text.startsWith(w.text) || Math.abs(o.x0 - w.x0) <= 0.5) && (!o.text.endsWith(w.text) || Math.abs(o.x1 - w.x1) <= 0.5)));
    assert.ok(twin, 'moved or new: ' + JSON.stringify(w) + ' among ' + JSON.stringify(old));
  }
}

// ---------- Making inputs ----------
const helv = StandardFontEmbedder.for('Helvetica');
const width = (text, size, name = 'Helvetica') => StandardFontEmbedder.for(name).widthOfTextAtSize(text, size);
async function make(content, { size = [400, 400], rotate = 0, crop = null, fonts = ['Helvetica', 'Times-Roman'], prepare } = {}) {
  const doc = await PDFDocument.create({ updateMetadata: false });
  const page = doc.addPage(size);
  for (const [k, f] of fonts.entries()) page.node.setFontDictionary(PDFName.of('F' + (k + 1)), (await doc.embedFont(f)).ref);
  if (prepare) await prepare(doc, page);
  page.node.set(PDFName.of('Contents'), doc.context.register(doc.context.stream(content)));
  if (rotate) page.setRotation(degrees(rotate));
  if (crop) page.setCropBox(...crop);
  return doc.save();
}
async function strip(bytes, boxes, n = 0) {
  const doc = await PDFDocument.load(bytes, { updateMetadata: false });
  const result = stripText(doc, doc.getPage(n), boxes);
  return { result, bytes: await doc.save(), doc };
}
// The box around `word` in `line` set at (x, y) in Helvetica at `size`.
const around = (line, word, x, y, size, name = 'Helvetica') => { const at = line.indexOf(word); const x0 = x + width(line.slice(0, at), size, name); return { left: x0 - 0.5, right: x0 + width(word, size, name) + 0.5, bottom: y - size * 0.25, top: y + size * 0.9 }; };

test('the tokenizer reads strings, names, arrays, dictionaries, comments and inline images', () => {
  const src = '% a comment\n/Name#20x 12 -3.5 .5 (a \\(nested (par) \\) \\101\\n) <48 65 6c6> [1 (x) [2]] <</K /V /A [1 2]>> BDC\nBI /W 2 /H 1 /CS /G /BPC 8 ID \x45\x49 EI Q true false null op';
  const ops = readContent(new TextEncoder().encode(src));
  assert.deepEqual(ops.map((o) => o.op), ['BDC', 'BI', 'Q', 'op']);
  const [n, a, b, c, str, hex, arr, dict] = ops[0].args;
  assert.equal(Object.values(n)[0], undefined); // names are symbols-keyed objects
  assert.deepEqual([a, b, c], [12, -3.5, 0.5]);
  assert.equal(new TextDecoder().decode(str), 'a (nested (par) ) A\n');
  assert.deepEqual([...hex], [0x48, 0x65, 0x6c, 0x60]);
  assert.equal(arr.length, 3);
  assert.ok(dict instanceof Map && dict.has('K') && dict.has('A'));
  assert.equal(ops[3].args.length, 3);
});

test('Tj in a standard font with no widths written: the covered word goes, the rest stays put', async () => {
  const line = 'Keep this secret word here';
  const before = await make(`BT /F1 12 Tf 50 300 Td (${line}) Tj ET`);
  const { result, bytes } = await strip(before, [around(line, 'secret', 50, 300, 12)]);
  assert.equal(result.removed, 6);
  assert.equal(result.kept, line.length - 6);
  await check(before, bytes, { gone: ['secret'], stay: ['Keep this', 'word here'] });
});

test('TJ with kerning numbers, and a font with its own /Widths', async () => {
  const before = await make('BT /F3 14 Tf 40 200 Td [(Keep) -250 (this) 120 (sec) -30 (ret) (word) 400 (end)] TJ ET', {
    prepare: async (doc, page) => {
      // Helvetica again, but with every width written out, the way most files carry it.
      const widths = []; const names = {}; for (const [, [code, glyph]] of Object.entries(helv.encoding.unicodeMappings)) names[code] = glyph;
      for (let c = 32; c <= 255; c++) widths.push(names[c] ? helv.font.getWidthOfGlyph(names[c]) || 0 : 0);
      const dict = doc.context.obj({ Type: 'Font', Subtype: 'Type1', BaseFont: 'Helvetica', Encoding: 'WinAnsiEncoding', FirstChar: 32, LastChar: 255, Widths: widths });
      page.node.setFontDictionary(PDFName.of('F3'), doc.context.register(dict));
    },
  });
  const k = (n) => -n / 1000 * 14;
  const x0 = 40 + width('Keep', 14) + k(-250) + width('this', 14) + k(120);
  const box = { left: x0 - 0.5, right: x0 + width('sec', 14) + k(-30) + width('ret', 14) + 0.5, bottom: 195, top: 212 };
  const { result, bytes } = await strip(before, [box]);
  assert.equal(result.removed, 6);
  await check(before, bytes, { gone: ['secret', 'sec', 'ret'], stay: ['Keep', 'this', 'end'] });
});

test("' and \" are rewritten as their documented equivalents", async () => {
  const before = await make('BT /F1 12 Tf 16 TL 50 300 Td (first line) Tj (second secret) \' 4 1 (third secret line) " (fourth line) \' ET');
  // Line 3 is set with word spacing 4 and character spacing 1; its box needs that.
  const third = (t) => width(t, 12) + t.length * 1 + (t.split(' ').length - 1) * 4;
  const boxes = [around('second secret', 'secret', 50, 284, 12), { left: 50 + third('third ') - 0.5, right: 50 + third('third secret') - 0.5, bottom: 265, top: 280 }];
  const { result, bytes } = await strip(before, boxes);
  assert.equal(result.removed, 12);
  await check(before, bytes, { gone: ['secret'], stay: ['first line', 'second', 'third', 'line', 'fourth line'] });
});

test('character spacing, word spacing and horizontal scaling are counted in the gap', async () => {
  const line = 'Spaced out secret words stay';
  const before = await make(`BT /F1 11 Tf 2 Tc 5 Tw 80 Tz 30 250 Td (${line}) Tj ET`);
  const adv = (t) => (width(t, 11) + t.length * 2 + (t.split(' ').length - 1) * 5) * 0.8;
  const box = { left: 30 + adv('Spaced out ') - 0.3, right: 30 + adv('Spaced out secret') - 2 * 0.8 - 0.3, bottom: 245, top: 262 };
  const { result, bytes } = await strip(before, [box]);
  assert.equal(result.removed, 6);
  await check(before, bytes, { gone: ['secret'], stay: ['Spaced out', 'words stay'] });
});

test('text under a scaled and a turned cm is found where it is drawn', async () => {
  const before = await make('q 2 0 0 2 10 10 cm BT /F1 10 Tf 20 100 Td (Big secret text) Tj ET Q q 0.8660254 0.5 -0.5 0.8660254 200 60 cm BT /F1 10 Tf 0 0 Td (Tilted secret too) Tj ET Q');
  // Scaled: "secret" at x = 10 + 2 * (20 + w("Big ")), y = 10 + 2 * 100.
  const sx = 10 + 2 * (20 + width('Big ', 10)), sw = 2 * width('secret', 10);
  // Turned 30 degrees: a box that holds the middles of the letters of "secret" and not of the spaces beside it.
  const a = width('Tilted ', 10), b = a + width('secret', 10), X = (t) => 200 + t * 0.8660254 - 3 * 0.5, Y = (t) => 60 + t * 0.5 + 3 * 0.8660254;
  const boxes = [{ left: sx - 1, right: sx + sw + 1, bottom: 205, top: 225 }, { left: X(a + 0.6), right: X(b - 0.6), bottom: Y(a + 0.6), top: Y(b - 0.6) }];
  const { result, bytes } = await strip(before, boxes);
  assert.equal(result.removed, 12);
  await check(before, bytes, { gone: ['secret'], stay: ['Big', 'text', 'Tilted', 'too'] });
});

test('a page turned by /Rotate, and one with a CropBox away from the origin: boxes are in user space', async () => {
  for (const options of [{ rotate: 90 }, { rotate: 180 }, { rotate: 270 }, { crop: [50, 60, 300, 300] }]) {
    const line = 'Rotated page secret line';
    const before = await make(`BT /F1 12 Tf 80 200 Td (${line}) Tj ET`, options);
    const { result, bytes } = await strip(before, [around(line, 'secret', 80, 200, 12)]);
    assert.equal(result.removed, 6, JSON.stringify(options));
    await check(before, bytes, { gone: ['secret'], stay: ['Rotated page', 'line'] });
  }
});

test('two fonts on one line, hex strings, escaped brackets and octal escapes', async () => {
  const before = await make('BT /F1 12 Tf 30 300 Td <48656C6C6F> Tj ( and ) Tj /F2 12 Tf (a \\(secret\\) back\\\\slash \\101BC) Tj ET');
  const x = 30 + width('Hello and a (', 12) - width('a (', 12) + width('a (', 12, 'Times-Roman');
  const box = { left: x - 0.3, right: x + width('secret', 12, 'Times-Roman') - 0.3, bottom: 296, top: 310 };
  const { result, bytes } = await strip(before, [box]);
  assert.equal(result.removed, 6);
  await check(before, bytes, { gone: ['secret'], stay: ['Hello', 'and', 'back\\slash', 'ABC'], partial: ['a', '()', '(', ')'] });
});

test('Type0 Identity-H text in an embedded font (Cyrillic and Greek)', async () => {
  let font;
  const doc = await PDFDocument.create({ updateMetadata: false });
  doc.registerFontkit(await nodeLibs.fontkit());
  font = await doc.embedFont(await nodeLibs.fontBytes('LiberationSans-Regular.ttf'), { subset: false });
  const page = doc.addPage([400, 400]);
  page.drawText('Привет тайна мир', { x: 40, y: 300, size: 14, font });
  page.drawText('Γειά σου κόσμε', { x: 40, y: 270, size: 14, font });
  const original = await doc.save();
  const x = 40 + font.widthOfTextAtSize('Привет ', 14), box = { left: x - 0.5, right: x + font.widthOfTextAtSize('тайна', 14) + 0.5, bottom: 296, top: 312 };
  const gx = 40 + font.widthOfTextAtSize('Γειά ', 14), gbox = { left: gx - 0.5, right: gx + font.widthOfTextAtSize('σου', 14) + 0.5, bottom: 266, top: 282 };
  const { result, bytes } = await strip(original, [box, gbox]);
  assert.equal(result.removed, 8);
  await check(original, bytes, { gone: ['тайна', 'σου'], stay: ['Привет', 'мир', 'Γειά', 'κόσμε'] });
});

test('a box that cuts a word in half takes only the letters whose middles are in it', async () => {
  const line = 'Halfway word';
  const before = await make(`BT /F1 12 Tf 50 300 Td (${line}) Tj ET`);
  const x = 50 + width('Half', 12);
  const { result, bytes } = await strip(before, [{ left: x, right: 50 + width(line, 12) + 3, bottom: 295, top: 312 }]);
  assert.equal(result.removed, 'way word'.length);
  await check(before, bytes, { gone: ['way', 'word'], stay: ['Half'], partial: ['Half'] });
  if (poppler) {
    const [w] = wordsOf(bytes), [o] = wordsOf(before);
    assert.equal(w.text, 'Half');
    assert.ok(Math.abs(w.x0 - o.x0) <= 0.5);
  }
});

test('boxes that hit nothing leave the drawing exactly as it was', async () => {
  const before = await make('BT /F1 12 Tf 50 300 Td (Nothing here is covered) Tj ET 0 0 1 rg 10 10 50 50 re f');
  const doc = await PDFDocument.load(before, { updateMetadata: false });
  const contents = doc.getPage(0).node.get(PDFName.of('Contents'));
  const result = stripText(doc, doc.getPage(0), [{ left: 200, right: 300, bottom: 100, top: 150 }, { left: 10, right: 60, bottom: 10, top: 60 }]);
  assert.deepEqual(result, { removed: 0, kept: 23, untouchedForms: 0, unsure: 0 });
  assert.equal(doc.getPage(0).node.get(PDFName.of('Contents')), contents);
  await check(before, await doc.save(), { stay: ['Nothing here is covered'] });
});

test('an inline image whose data holds "EI" is passed through untouched', async () => {
  // 4 bytes of grey with " EI\n" inside; its length is known, so the false EI is skipped.
  const raw = 'q 20 0 0 20 300 300 cm BI /W 2 /H 2 /CS /G /BPC 8 ID \n EI\n EI Q BT /F1 12 Tf 50 300 Td (Picture then secret) Tj ET';
  const before = await make(raw);
  const { result, bytes } = await strip(before, [around('Picture then secret', 'secret', 50, 300, 12)]);
  assert.equal(result.removed, 6);
  await check(before, bytes, { gone: ['secret'], stay: ['Picture then'] });
  const doc = await PDFDocument.load(bytes);
  const { decodePDFRawStream } = await import('../dist/vendor/pdf-lib.esm.min.js');
  const out = decodePDFRawStream(doc.context.lookup(doc.getPage(0).node.get(PDFName.of('Contents')).get(0))).decode();
  assert.ok(new TextDecoder('latin1').decode(out).includes('ID \n EI\n EI Q'));
});

test('a broken stream leaves the page as it was and says so', async () => {
  for (const raw of ['BT /F1 12 Tf 50 300 Td (never closed Tj ET', 'BT /F1 12 Tf [(a) 1 Tj ET', 'BT <</A 1 Tj ET', 'BT /F1 12 Tf 50 300 Td <4G> Tj ET']) {
    const before = await make(raw);
    const doc = await PDFDocument.load(before, { updateMetadata: false });
    const contents = doc.getPage(0).node.get(PDFName.of('Contents'));
    assert.deepEqual(stripText(doc, doc.getPage(0), [{ left: 0, right: 400, bottom: 0, top: 400 }]), { failed: true }, raw);
    assert.equal(doc.getPage(0).node.get(PDFName.of('Contents')), contents);
  }
});

test('unknown operators pass through; text with no font set is left alone', async () => {
  const before = await make('BT 50 300 Td (no font) Tj ET xyz 1 2 abc BT /F1 12 Tf 50 200 Td (secret) Tj ET');
  const { result, bytes } = await strip(before, [{ left: 0, right: 400, bottom: 190, top: 320 }]);
  assert.equal(result.removed, 6);
  assert.equal(result.unsure, 7);
  const doc = await PDFDocument.load(bytes);
  const { decodePDFRawStream } = await import('../dist/vendor/pdf-lib.esm.min.js');
  const out = new TextDecoder().decode(decodePDFRawStream(doc.context.lookup(doc.getPage(0).node.get(PDFName.of('Contents')).get(0))).decode());
  assert.ok(out.includes('xyz 1 2 abc'));
});

test('invisible text (render mode 3, an OCR layer) and white-on-white text go too', async () => {
  const before = await make('BT 3 Tr /F1 12 Tf 50 300 Td (hidden secret) Tj ET 1 1 1 rg BT 0 Tr /F1 12 Tf 50 250 Td (white secret) Tj ET');
  const { result, bytes } = await strip(before, [around('hidden secret', 'secret', 50, 300, 12), around('white secret', 'secret', 50, 250, 12)]);
  assert.equal(result.removed, 12);
  await check(before, bytes, { gone: ['secret'], stay: ['hidden', 'white'] });
});

test('a page whose drawing starts with a non-identity cm and has two content streams', async () => {
  const doc = await PDFDocument.create({ updateMetadata: false });
  const page = doc.addPage([400, 400]);
  page.node.setFontDictionary(PDFName.of('F1'), (await doc.embedFont(StandardFonts.Helvetica)).ref);
  // The first stream flips nothing but moves everything; the second stream draws text. They split mid-way.
  const a = doc.context.register(doc.context.stream('0.5 0 0 0.5 100 100 cm BT /F1 20 Tf'));
  const b = doc.context.register(doc.context.stream('0 0 Td (Leading cm secret) Tj ET'));
  page.node.set(PDFName.of('Contents'), doc.context.obj([a, b]));
  const before = await doc.save();
  const x = 100 + 0.5 * width('Leading cm ', 20);
  const { result, bytes } = await strip(before, [{ left: x - 0.5, right: x + 0.5 * width('secret', 20) + 0.2, bottom: 98, top: 112 }]);
  assert.equal(result.removed, 6);
  await check(before, bytes, { gone: ['secret'], stay: ['Leading', 'cm'] });
  const out = await PDFDocument.load(bytes);
  assert.equal(out.getPage(0).node.get(PDFName.of('Contents')).size(), 1);
});

test('replacement text in marked content goes with the glyphs it stands for', async () => {
  const before = await make('/Span <</ActualText (secret) /MCID 3>> BDC BT /F1 12 Tf 50 300 Td (secret) Tj ET EMC BT /F1 12 Tf 50 250 Td (kept) Tj ET');
  const { bytes } = await strip(before, [{ left: 40, right: 120, bottom: 295, top: 312 }]);
  const doc = await PDFDocument.load(bytes);
  const { decodePDFRawStream } = await import('../dist/vendor/pdf-lib.esm.min.js');
  const out = new TextDecoder().decode(decodePDFRawStream(doc.context.lookup(doc.getPage(0).node.get(PDFName.of('Contents')).get(0))).decode());
  assert.ok(!out.includes('ActualText') && out.includes('/MCID 3'), out);
  await check(before, bytes, { gone: ['secret'], stay: ['kept'] });
});

const formWith = (doc, page, content, extra = {}) => doc.context.register(doc.context.stream(content, { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, 300, 100], Resources: { Font: { F1: page.node.Resources().lookup(PDFName.of('Font')).get(PDFName.of('F1')) }, ...(extra.XObject ? { XObject: extra.XObject } : {}) }, ...(extra.Matrix ? { Matrix: extra.Matrix } : {}) }));

test('words inside a form the page draws go too, and the rest of the form stays where it was', async () => {
  const before = await make('BT /F1 12 Tf 50 300 Td (page words) Tj ET q 1 0 0 1 50 50 cm /X1 Do Q', {
    prepare: async (doc, page) => { page.node.setXObject(PDFName.of('X1'), formWith(doc, page, 'BT /F1 12 Tf 10 40 Td (hidden inside) Tj ET BT /F1 12 Tf 10 10 Td (kept inside) Tj ET')); },
  });
  // The box is in the page's space: the form's "hidden inside" line is drawn at (60, 90).
  const { result, bytes } = await strip(before, [{ left: 55, right: 200, bottom: 85, top: 104 }]);
  assert.equal(result.untouchedForms, 0);
  assert.equal(result.removed, 'hiddeninside'.length + 1);
  await check(before, bytes, { gone: ['hidden'], stay: ['kept inside', 'page words'] });
  // Words a form clips away (outside its BBox) are not seen, but a cover over their place takes them out all the same.
  const clipped = await make('/X1 Do', { prepare: async (doc, page) => { page.node.setXObject(PDFName.of('X1'), formWith(doc, page, 'BT /F1 12 Tf 10 200 Td (clipped away) Tj ET BT /F1 12 Tf 10 10 Td (shown) Tj ET')); } });
  const cut = await strip(clipped, [{ left: 0, right: 200, bottom: 190, top: 220 }]);
  assert.equal(cut.result.removed, 'clippedaway'.length + 1);
  assert.ok(!(await textOf(cut.bytes)).includes('clipped'));
  const { result: far } = await strip(before, [{ left: 300, right: 400, bottom: 300, top: 400 }]);
  assert.deepEqual([far.untouchedForms, far.removed], [0, 0]);
});

test('a form shared by two pages loses its words only on the page that was changed', async () => {
  const doc = await PDFDocument.create({ updateMetadata: false });
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const one = doc.addPage([400, 400]), two = doc.addPage([400, 400]);
  one.node.setFontDictionary(PDFName.of('F1'), font.ref);
  const form = formWith(doc, one, 'BT /F1 12 Tf 10 10 Td (letterhead name) Tj ET');
  for (const page of [one, two]) { page.node.setXObject(PDFName.of('X1'), form); page.node.set(PDFName.of('Contents'), doc.context.register(doc.context.stream('q 1 0 0 1 50 50 cm /X1 Do Q'))); }
  const before = await doc.save();
  const again = await PDFDocument.load(before, { updateMetadata: false });
  const result = stripText(again, again.getPage(0), [{ left: 40, right: 300, bottom: 40, top: 120 }]);
  assert.equal(result.removed, 'letterheadname'.length + 1);
  const after = await again.save();
  const one1 = await PDFDocument.create(), two1 = await PDFDocument.create();
  const loaded = await PDFDocument.load(after);
  one1.addPage((await one1.copyPages(loaded, [0]))[0]); two1.addPage((await two1.copyPages(loaded, [1]))[0]);
  assert.ok(!(await textOf(await one1.save())).includes('letterhead'));
  assert.ok((await textOf(await two1.save())).includes('letterhead name'));
});

test('a form inside a form, scaled and moved, is reached through both', async () => {
  const before = await make('q 2 0 0 2 20 20 cm /X1 Do Q', {
    prepare: async (doc, page) => {
      const inner = formWith(doc, page, 'BT /F1 6 Tf 0 0 Td (deep secret) Tj ET BT /F1 6 Tf 0 20 Td (deep kept) Tj ET');
      page.node.setXObject(PDFName.of('X1'), formWith(doc, page, 'q 1 0 0 1 30 40 cm /In Do Q', { XObject: { In: inner }, Matrix: [1, 0, 0, 1, 5, 5] }));
    },
  });
  // "deep secret" starts at ((0 + 30 + 5) * 2 + 20, (0 + 40 + 5) * 2 + 20) = (90, 110) and is set at 12 points there.
  const { result, bytes } = await strip(before, [{ left: 85, right: 200, bottom: 106, top: 124 }]);
  assert.equal(result.removed, 'deepsecret'.length + 1);
  assert.equal(result.untouchedForms, 0);
  await check(before, bytes, { gone: ['secret'], stay: ['deep kept'] });
});

test('forms nested too deep to walk are counted, and a form that draws itself does not hang', async () => {
  const before = await make('/X1 Do', {
    prepare: async (doc, page) => {
      const form = formWith(doc, page, 'BT /F1 12 Tf 10 10 Td (loop) Tj ET /Me Do');
      doc.context.lookup(form).dict.get(PDFName.of('Resources')).set(PDFName.of('XObject'), doc.context.obj({ Me: form }));
      page.node.setXObject(PDFName.of('X1'), form);
    },
  });
  const { result } = await strip(before, [{ left: 0, right: 400, bottom: 0, top: 400 }]);
  assert.ok(result.failed || result.untouchedForms >= 1, JSON.stringify(result));
});

test('codes in MacRoman and in a Differences encoding get their right widths', async () => {
  const run = async (encoding) => {
    const before = await make('BT /F9 12 Tf 50 300 Td (Wide WWW secret) Tj ET', {
      prepare: async (doc, page) => page.node.setFontDictionary(PDFName.of('F9'), doc.context.register(doc.context.obj({ Type: 'Font', Subtype: 'Type1', BaseFont: 'Helvetica', Encoding: encoding }))),
    });
    const { result, bytes } = await strip(before, [around('Wide WWW secret', 'secret', 50, 300, 12)]);
    assert.equal(result.removed, 6);
    await check(before, bytes, { gone: ['secret'], stay: ['Wide', 'WWW'] });
  };
  await run('MacRomanEncoding');
  const doc = await PDFDocument.create();
  await run(doc.context.obj({ Type: 'Encoding', BaseEncoding: 'WinAnsiEncoding', Differences: [65, 'B'] }));
});

test('a long content stream is read in linear time', async () => {
  const line = 'BT /F1 9 Tf 20 20 Td (Some ordinary words \\(with escapes\\) in a line) Tj ET\n';
  const big = line.repeat(60000);   // about 4.6 MB
  const doc = await PDFDocument.create({ updateMetadata: false });
  const page = doc.addPage([400, 400]);
  page.node.setFontDictionary(PDFName.of('F1'), (await doc.embedFont(StandardFonts.Helvetica)).ref);
  page.node.set(PDFName.of('Contents'), doc.context.register(doc.context.stream(big)));
  const loaded = await PDFDocument.load(await doc.save());
  const started = Date.now();
  const result = stripText(loaded, loaded.getPage(0), [{ left: 0, right: 60, bottom: 15, top: 30 }]);
  const took = Date.now() - started;
  assert.ok(result.removed > 60000, JSON.stringify(result));
  assert.ok(took < 15000, 'took ' + took + ' ms');
  // A single string of 2 MB with nothing to cover.
  const one = new TextEncoder().encode('BT /F1 9 Tf (' + 'a'.repeat(2_000_000) + ') Tj ET');
  const t2 = Date.now();
  readContent(one);
  assert.ok(Date.now() - t2 < 5000);
});

test('stripContent never throws on random bytes', () => {
  let seed = 7;
  const rand = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  const alphabet = '()<>[]/%\\ BT ET Tj TJ Tf 12 -3.4 ID EI BI q Q cm \n\r';
  for (let n = 0; n < 300; n++) {
    let s = '';
    for (let k = 0; k < 200; k++) s += alphabet[Math.floor(rand() * alphabet.length)];
    try { stripContent({ lookup: () => null }, new TextEncoder().encode(s), null, { drop: () => true }); }
    catch (error) { assert.match(String(error.message), /stray|unbalanced|unclosed|bad hex|inline image/); }
  }
});
