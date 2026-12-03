import test from 'node:test';
import assert from 'node:assert/strict';
import { PDFDocument, StandardFonts, PDFName, PDFString, PDFArray, decodePDFRawStream, degrees } from '../dist/vendor/pdf-lib.esm.min.js';
import { pdfPages } from './helpers/pdf-pages.mjs';
import * as pages from '../dist/conv-pdf-pages.js';

// A small PDF whose pages say "Page 1", "Page 2"… so order can be read back.
async function make(count, { size = [595, 842], label = 'Page', rotate = 0 } = {}) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 1; i <= count; i++) {
    const page = doc.addPage(size);
    page.drawText(label + ' ' + i, { x: 60, y: size[1] - 100, size: 24, font });
    if (rotate) page.setRotation(degrees(rotate));
  }
  return doc.save();
}
const textOf = async (bytes) => (await pdfPages(bytes)).map((p) => p.lines.map((l) => l.spans.map((s) => s.text).join(' ')).join(' | '));
const load = (bytes) => PDFDocument.load(bytes);

test('N-up and booklets work with truly empty pages', async () => {
  const doc = await PDFDocument.create(); doc.addPage(); doc.addPage();
  const bytes = await doc.save();
  assert.equal((await load(await pages.pagesPerSheet(bytes, { per: 2 }))).getPageCount(), 1);
  assert.equal((await load(await pages.booklet(bytes))).getPageCount(), 2);
  assert.equal((await load(await pages.fitPageSize(bytes))).getPageCount(), 2);
});

test('reverse, blank pages and fronts-and-backs keep every page in the right order', async () => {
  assert.deepEqual(await textOf(await pages.reversePages(await make(3))), ['Page 3', 'Page 2', 'Page 1']);
  const blanks = await textOf(await pages.insertBlankPages(await make(2), [0, 1]));
  assert.deepEqual(blanks, ['', 'Page 1', '', 'Page 2']);
  await assert.rejects(pages.insertBlankPages(await make(2), [9]), /blank pages go/);
  const mixed = await textOf(await pages.interleave(await make(3, { label: 'Front' }), await make(3, { label: 'Back' })));
  assert.deepEqual(mixed, ['Front 1', 'Back 3', 'Front 2', 'Back 2', 'Front 3', 'Back 1']);
  const straight = await textOf(await pages.interleave(await make(2, { label: 'Front' }), await make(2, { label: 'Back' }), { reverseBacks: false }));
  assert.deepEqual(straight, ['Front 1', 'Back 1', 'Front 2', 'Back 2']);
});

test('crop margins sets a smaller visible box', async () => {
  const doc = await load(await pages.cropMargins(await make(1), { top: 10, right: 10, bottom: 10, left: 10 }));
  const box = doc.getPage(0).getCropBox();
  assert.ok(Math.abs(box.width - (595 - 2 * 10 * 72 / 25.4)) < 0.01);
  await assert.rejects(pages.cropMargins(await make(1), { left: 200, right: 200 }), /almost nothing/);
});

test('headers, footers and Bates numbers land on every page, upright', async () => {
  const out = await textOf(await pages.headerFooter(await make(2), 'Draft {page} of {total}', { position: 'top-right' }));
  assert.match(out[0], /Draft 1 of 2/); assert.match(out[1], /Draft 2 of 2/);
  const skipped = await textOf(await pages.headerFooter(await make(2), 'Confidential', { skipFirst: true }));
  assert.doesNotMatch(skipped[0], /Confidential/); assert.match(skipped[1], /Confidential/);
  const bates = await textOf(await pages.batesNumbers(await make(3), { prefix: 'ACME', start: 41, digits: 6 }));
  assert.match(bates[2], /ACME000043/);
  // On a page turned 90 degrees the stamp still reads left to right for the viewer.
  const turned = await pdfPages(await pages.batesNumbers(await make(1, { rotate: 90 }), { prefix: 'X', start: 1 }));
  assert.ok(turned[0].lines.some((l) => l.spans.some((s) => /X000001/.test(s.text))));
  assert.equal(pages.fillTokens('{page}/{total} {name}', { page: 2, total: 5, name: 'a.pdf' }), '2/5 a.pdf');
});

test('a letterhead goes under the page and N-up, booklet and page size lay pages out', async () => {
  const under = await pages.overlay(await make(2), await make(1, { label: 'Letterhead' }));
  const text = await textOf(under);
  assert.match(text[1], /Letterhead 1/); assert.match(text[1], /Page 2/);
  const doc = await load(under);
  const contents = doc.getPage(0).node.lookup(PDFName.of('Contents'));
  assert.ok(contents.size() >= 2, 'letterhead is a separate stream');

  const four = await load(await pages.pagesPerSheet(await make(5), { per: 4 }));
  assert.equal(four.getPageCount(), 2);
  const two = await load(await pages.pagesPerSheet(await make(4), { per: 2 }));
  const { width, height } = two.getPage(0).getSize();
  assert.ok(width > height, '2-up is landscape');
  await assert.rejects(pages.pagesPerSheet(await make(1), { per: 3 }), /2, 4, 6 or 9/);

  assert.deepEqual(pages.bookletOrder(4), [[3, 0], [1, 2]]);
  assert.deepEqual(pages.bookletOrder(5), [[null, 0], [1, null], [null, 2], [3, 4]]);
  const book = await textOf(await pages.booklet(await make(4)));
  assert.equal(book.length, 2);
  assert.match(book[0], /Page 4.*Page 1|Page 1.*Page 4/);

  const letter = await load(await pages.fitPageSize(await make(2, { size: [400, 400] }), { sheet: 'letter' }));
  assert.deepEqual(Object.values(letter.getPage(0).getSize()), [612, 792]);
  const turned = await load(await pages.fitPageSize(await make(1, { rotate: 90 }), { sheet: 'a4' }));
  const t = turned.getPage(0).getSize();
  assert.ok(t.width > t.height, 'a page shown sideways lands on a landscape sheet');
});

test('document details can be read, changed and cleared', async () => {
  const doc = await PDFDocument.create(); doc.addPage(); doc.setTitle('Old'); doc.setAuthor('Someone');
  const bytes = await pages.setDetails(await doc.save(), { title: 'Quarterly report', author: '', keywords: 'q3, sales' });
  const details = await pages.readDetails(bytes);
  assert.equal(details.title, 'Quarterly report');
  assert.equal(details.author, '');
  assert.match(details.keywords, /q3/);
});

test('forms list, fill and flatten', async () => {
  const doc = await PDFDocument.create(); const page = doc.addPage([400, 400]);
  const form = doc.getForm();
  form.createTextField('name').addToPage(page, { x: 20, y: 300, width: 200, height: 24 });
  form.createCheckBox('agree').addToPage(page, { x: 20, y: 250, width: 16, height: 16 });
  const dd = form.createDropdown('size'); dd.addOptions(['S', 'M', 'L']); dd.addToPage(page, { x: 20, y: 200, width: 100, height: 24 });
  const bytes = await doc.save();
  const fields = await pages.formFields(bytes);
  assert.deepEqual(fields.map((f) => f.kind), ['TextField', 'CheckBox', 'Dropdown']);
  assert.deepEqual(fields[2].options, ['S', 'M', 'L']);
  const filled = await pages.fillForm(bytes, { name: 'Ada Lovelace', agree: true, size: 'M' });
  const again = await pages.formFields(filled);
  assert.equal(again[0].value, 'Ada Lovelace'); assert.equal(again[1].value, true); assert.equal(again[2].value, 'M');
  const flat = await pages.fillForm(bytes, { name: 'Ada Lovelace' }, { flatten: true });
  assert.equal((await pages.formFields(flat)).length, 0);
  assert.match((await textOf(flat))[0], /Ada Lovelace/);
  await assert.rejects(pages.flattenForm(await make(1)), /no form/);
});

test('markup removal keeps links; the safety clean strips scripts, files and details', async () => {
  const doc = await PDFDocument.create(); const page = doc.addPage([300, 300]);
  const ctx = doc.context;
  const link = ctx.register(ctx.obj({ Type: 'Annot', Subtype: 'Link', Rect: [0, 0, 50, 50], A: { S: 'URI', URI: PDFString.of('https://example.com') } }));
  const note = ctx.register(ctx.obj({ Type: 'Annot', Subtype: 'Text', Rect: [60, 60, 80, 80], Contents: PDFString.of('hi') }));
  const evil = ctx.register(ctx.obj({ Type: 'Annot', Subtype: 'Link', Rect: [100, 100, 150, 150], A: { S: 'JavaScript', JS: PDFString.of('app.alert(1)') } }));
  page.node.set(PDFName.of('Annots'), ctx.obj([link, note, evil]));
  doc.catalog.set(PDFName.of('OpenAction'), ctx.obj({ S: 'JavaScript', JS: PDFString.of('app.alert(2)') }));
  doc.setAuthor('Leaky');
  const bytes = await doc.save();

  const { bytes: clean, removed } = await pages.removeMarkup(bytes);
  assert.equal(removed, 1);
  assert.equal((await load(clean)).getPage(0).node.lookup(PDFName.of('Annots')).size(), 2);

  const { bytes: safe, found } = await pages.sanitize(bytes);
  assert.ok(found.scripts >= 2, JSON.stringify(found));
  const raw = Buffer.from(safe).toString('latin1');
  assert.doesNotMatch(raw, /JavaScript|app\.alert|OpenAction/);
  assert.match(raw, /example\.com/, 'web links stay unless asked');
  assert.equal((await pages.readDetails(safe)).author, '');
  const { bytes: noLinks, found: f2 } = await pages.sanitize(bytes, { links: true });
  assert.ok(f2.links >= 1);
  assert.doesNotMatch(Buffer.from(noLinks).toString('latin1'), /example\.com/);
});

test('blank detection allows a little scanner noise', () => {
  const page = (dark) => { const d = new Uint8ClampedArray(100 * 100 * 4).fill(255); for (let i = 0; i < dark; i++) d.set([0, 0, 0, 255], i * 4); return d; };
  assert.equal(pages.blankFromPixels(page(0)), true);
  assert.equal(pages.blankFromPixels(page(8)), true);
  assert.equal(pages.blankFromPixels(page(40)), false);
});

test('pictures come out of a PDF as the original JPEG and as PNG', async () => {
  const { readFileSync } = await import('node:fs');
  const jpg = new Uint8Array(readFileSync(new URL('./fixtures/gps.jpg', import.meta.url)));
  const png = new Uint8Array(readFileSync(new URL('./fixtures/portrait.png', import.meta.url)));
  const doc = await PDFDocument.create(); const page = doc.addPage([600, 800]);
  const a = await doc.embedJpg(jpg), b = await doc.embedPng(png);
  page.drawImage(a, { x: 10, y: 10, width: 200, height: 150 }); page.drawImage(b, { x: 250, y: 10, width: 100, height: 200 });
  page.drawImage(a, { x: 10, y: 400, width: 100, height: 75 }); // the same picture twice comes out once
  const { images } = await pages.extractImages(await doc.save(), { minSide: 8 }); // the fixtures are tiny
  const jpegs = images.filter((i) => i.type === 'image/jpeg'), pngs = images.filter((i) => i.type === 'image/png');
  assert.equal(jpegs.length, 1);
  assert.deepEqual(Buffer.from(jpegs[0].bytes), Buffer.from(jpg), 'JPEG is byte for byte');
  assert.equal(pngs.length, 1);
  assert.deepEqual([...pngs[0].bytes.slice(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
  const { images: none } = await pages.extractImages(await make(1));
  assert.equal(none.length, 0);
});

test('a PNG written from raw pixels decodes back to the same pixels', async () => {
  const { unzlibSync } = await import('../dist/vendor/fflate.mjs');
  const pixels = new Uint8Array([255, 0, 0, 0, 255, 0, 0, 0, 255, 255, 255, 255]);
  const out = await pages.encodePng(2, 2, 3, pixels);
  const idat = Buffer.from(out).indexOf('IDAT');
  const len = new DataView(out.buffer).getUint32(idat - 4);
  const raw = unzlibSync(out.subarray(idat + 4, idat + 4 + len));
  assert.deepEqual([...raw], [0, 255, 0, 0, 0, 255, 0, 0, 0, 0, 255, 255, 255, 255]);
});

test('compare finds changed, added and removed pages, word by word', () => {
  const result = pages.comparePages(['Payment due in 30 days', 'Same page'], ['Payment due in 45 days', 'Same page', 'New annex']);
  assert.deepEqual(result.map((r) => r.status), ['changed', 'same', 'added']);
  assert.deepEqual(result[0].parts, [{ op: 'same', text: 'Payment due in' }, { op: 'removed', text: '30' }, { op: 'added', text: '45' }, { op: 'same', text: 'days' }]);
  assert.equal(pages.comparePages(['a', 'b'], ['a'])[1].status, 'removed');
});

test('pictures rebuild into a PDF at the original page size', async () => {
  const { readFileSync } = await import('node:fs');
  const jpg = new Uint8Array(readFileSync(new URL('./fixtures/gps.jpg', import.meta.url)));
  const doc = await load(await pages.picturesToPdf([{ bytes: jpg, type: 'image/jpeg', width: 595, height: 842 }]));
  assert.deepEqual(Object.values(doc.getPage(0).getSize()), [595, 842]);
});

test('bookmarks save, read back as a tree and survive a contents page', async () => {
  const bytes = await make(5);
  const items = [{ title: 'Intro', page: 0, level: 1 }, { title: 'Ünïcode part', page: 1, level: 2 }, { title: 'Deep', page: 2, level: 3 }, { title: 'Skip ahead', page: 3, level: 5 }, { title: 'End', page: 4, level: 1 }];
  const saved = await pages.writeOutline(bytes, items);
  const back = await pages.readOutline(saved);
  assert.deepEqual(back.map((b) => [b.title, b.page, b.level]), [['Intro', 0, 1], ['Ünïcode part', 1, 2], ['Deep', 2, 3], ['Skip ahead', 3, 4], ['End', 4, 1]]);
  assert.equal((await pages.readOutline(await pages.writeOutline(saved, []))).length, 0, 'an empty list removes them');
  const withToc = await pages.contentsPage(bytes, items);
  const doc = await load(withToc);
  assert.equal(doc.getPageCount(), 6);
  const text = await textOf(withToc);
  assert.match(text[0], /Contents/);
  assert.match(text[0], /Intro/);
  assert.match(text[1], /Page 1/);
  assert.equal(doc.getPage(0).node.lookup(PDFName.of('Annots')).size(), 5, 'each line is a link');
  const moved = await pages.readOutline(withToc);
  assert.deepEqual(moved.map((b) => b.page), [0, 1, 2, 3, 4, 5]);
});

test('bookmarks that use named destinations are read', async () => {
  const doc = await PDFDocument.create();
  for (let i = 0; i < 3; i++) doc.addPage();
  const ctx = doc.context, p = doc.getPages();
  const tree = ctx.obj({ Names: [PDFString.of('chap2'), ctx.obj([p[2].ref, PDFName.of('Fit')])] });
  doc.catalog.set(PDFName.of('Names'), ctx.obj({ Dests: ctx.register(tree) }));
  const rootRef = ctx.nextRef(), itemRef = ctx.nextRef();
  ctx.assign(itemRef, ctx.obj({ Title: PDFString.of('Chapter 2'), Parent: rootRef, Dest: PDFString.of('chap2') }));
  ctx.assign(rootRef, ctx.obj({ Type: 'Outlines', First: itemRef, Last: itemRef, Count: 1 }));
  doc.catalog.set(PDFName.of('Outlines'), rootRef);
  assert.deepEqual(await pages.readOutline(await doc.save()), [{ title: 'Chapter 2', page: 2, level: 1 }]);
});

test('headings are found by size', async () => {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const body = 'Plain body text that runs along the line at the usual size.';
  for (const [big, mid] of [['Chapter One', 'A smaller part'], ['Chapter Two', 'Another part']]) {
    const page = doc.addPage([595, 842]);
    page.drawText(big, { x: 60, y: 760, size: 24, font });
    page.drawText(mid, { x: 60, y: 720, size: 16, font });
    for (let i = 0; i < 12; i++) page.drawText(body, { x: 60, y: 680 - i * 16, size: 10, font });
  }
  const found = pages.findHeadings(await pdfPages(await doc.save()));
  assert.deepEqual(found.map((h) => [h.title, h.page, h.level]), [['Chapter One', 0, 1], ['A smaller part', 0, 2], ['Chapter Two', 1, 1], ['Another part', 1, 2]]);
});

test('a logo lands in the chosen corner on the chosen pages', async () => {
  const bytes = await make(3);
  const logo = await pages.encodePng(4, 2, 3, new Uint8Array(24).fill(200));
  const out = await load(await pages.stampImage(bytes, { bytes: logo }, { position: 'bottom-left', width: 0.2, pages: 'first' }));
  const ops = (i) => {
    const c = out.getPage(i).node.lookup(PDFName.of('Contents'));
    const parts = c instanceof PDFArray ? c.asArray().map((r) => out.context.lookup(r)) : [c];
    return parts.map((p) => new TextDecoder().decode(decodePDFRawStream(p).decode())).join('\n');
  };
  assert.match(ops(0), /\bDo\b/);
  assert.doesNotMatch(ops(1), /\bDo\b/);
  // 20% of 595 wide is 119; 2:1 picture is 59.5 tall; 28 from the left and bottom.
  assert.match(ops(0), /1 0 0 1 28 28 cm[\s\S]*119 0 0 59\.5 0 0 cm/);
  await assert.rejects(pages.stampImage(bytes, { bytes: new Uint8Array([1, 2, 3]) }), /PNG or JPG/);
});

test('files attach and read back out', async () => {
  const bytes = await make(1);
  const note = new TextEncoder().encode('hello attachment '.repeat(50));
  const out = await pages.addAttachments(bytes, [{ name: 'notes.txt', bytes: note }, { name: 'data.csv', bytes: new TextEncoder().encode('a,b\n1,2') }]);
  const list = await pages.listAttachments(out);
  assert.deepEqual(list.map((a) => a.name), ['notes.txt', 'data.csv']);
  assert.equal(new TextDecoder().decode(list[0].bytes), 'hello attachment '.repeat(50));
  assert.equal((await pages.listAttachments(bytes)).length, 0);
});

test('a scan’s tilt is measured and turned level', async () => {
  // Text-like dark bands, tilted 2.4° counter-clockwise on screen (y grows down).
  const w = 800, h = 600, gray = new Uint8Array(w * h).fill(255), tilt = 2.4 * Math.PI / 180;
  for (let x = 40; x < 760; x++) for (let line = 0; line < 12; line++) {
    if ((x >> 3) % 4 === 3) continue; // gaps between words
    const y0 = 60 + line * 40 - (x - 400) * Math.tan(tilt);
    for (let d = 0; d < 6; d++) { const y = Math.round(y0 + d); if (y >= 0 && y < h) gray[y * w + x] = 20; }
  }
  assert.ok(Math.abs(pages.skewAngle(gray, w, h) - 2.4) <= 0.1, 'found ' + pages.skewAngle(gray, w, h));
  const flipped = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) flipped[y * w + x] = gray[y * w + (w - 1 - x)];
  assert.ok(Math.abs(pages.skewAngle(flipped, w, h) + 2.4) <= 0.1, 'the other way');
  assert.equal(pages.skewAngle(new Uint8Array(w * h).fill(255), w, h), 0, 'a blank page has no tilt');

  const { bytes, turned } = await pages.straightenPages(await make(2), [2.4, 0]);
  assert.equal(turned, 1);
  const doc = await load(bytes);
  assert.equal(doc.getPageCount(), 2);
  assert.deepEqual(doc.getPage(0).getSize(), { width: 595, height: 842 });
  assert.match((await textOf(bytes))[1], /Page 2/);
});

test('split into chunks, ranges, odd and even, and at bookmarks', async () => {
  const bytes = await make(7);
  const chunks = await pages.splitChunks(bytes, 3);
  assert.deepEqual(chunks.map((c) => [c.from, c.to]), [[1, 3], [4, 6], [7, 7]]);
  assert.deepEqual(await textOf(chunks[1].bytes), ['Page 4', 'Page 5', 'Page 6']);
  await assert.rejects(pages.splitChunks(bytes, 0), /how many pages/);
  assert.deepEqual(pages.rangeGroups('1-2, 5, 6-', 7), [[0, 1], [4], [5, 6]]);
  assert.throws(() => pages.rangeGroups('3-9', 7), /has 7 pages/);
  assert.deepEqual(pages.rangeGroups('4-2', 7), [[3, 2, 1]]);
  const parts = await pages.splitGroups(bytes, pages.rangeGroups('1-2, 6-', 7));
  assert.deepEqual(await textOf(parts[1].bytes), ['Page 6', 'Page 7']);
  const [odd, even] = await pages.splitOddEven(bytes);
  assert.deepEqual(await textOf(odd.bytes), ['Page 1', 'Page 3', 'Page 5', 'Page 7']);
  assert.deepEqual(await textOf(even.bytes), ['Page 2', 'Page 4', 'Page 6']);
  const marked = await pages.writeOutline(bytes, [{ title: 'Intro', page: 1, level: 1 }, { title: 'Detail', page: 2, level: 2 }, { title: 'End: part 2', page: 4, level: 1 }]);
  const chapters = await pages.splitAtBookmarks(marked);
  assert.deepEqual(chapters.map((c) => [c.title, c.from, c.to]), [['Front pages', 1, 1], ['Intro', 2, 4], ['End: part 2', 5, 7]]);
  await assert.rejects(pages.splitAtBookmarks(bytes), /no bookmarks/);
});

test('split by size keeps every file under the limit and loses no pages', async () => {
  const plain = await make(40);
  const limit = Math.ceil(plain.length / 3);
  const parts = await pages.splitBySize(plain, Math.max(20000, limit));
  assert.ok(parts.length >= 1);
  assert.equal(parts.reduce((sum, p) => sum + (p.to - p.from + 1), 0), 40);
  assert.deepEqual(parts.map((p) => p.from), parts.map((p, i) => i ? parts[i - 1].to + 1 : 1));
  for (const part of parts) assert.ok(part.bytes.length <= Math.max(20000, limit) || part.to === part.from);
  await assert.rejects(pages.splitBySize(plain, 10), /at least/);
});

test('halving pages cuts each one in two, the right way round even when turned', async () => {
  const halves = await load(await pages.halvePages(await make(2, { size: [800, 600] })));
  assert.equal(halves.getPageCount(), 4);
  assert.deepEqual([halves.getPage(0).getMediaBox(), halves.getPage(1).getMediaBox()].map((b) => [b.x, b.y, b.width, b.height]), [[0, 0, 400, 600], [400, 0, 400, 600]]);
  const rtl = await load(await pages.halvePages(await make(1, { size: [800, 600] }), { rightFirst: true }));
  assert.equal(rtl.getPage(0).getMediaBox().x, 400);
  const stacked = await load(await pages.halvePages(await make(1, { size: [600, 800] }), { direction: 'stack' }));
  assert.deepEqual([stacked.getPage(0).getMediaBox().y, stacked.getPage(1).getMediaBox().y], [400, 0]);
  // Turned a quarter clockwise, the stored bottom half is what you see on the left.
  const turned = await load(await pages.halvePages(await make(1, { size: [600, 800], rotate: 90 })));
  assert.deepEqual([turned.getPage(0).getMediaBox(), turned.getPage(1).getMediaBox()].map((b) => [b.x, b.y, b.width, b.height]), [[0, 0, 600, 400], [0, 400, 600, 400]]);
});

test('rubber stamps go on the chosen pages and keep the text', async () => {
  const bytes = await make(3);
  const { bytes: out, pages: count } = await pages.rubberStamp(bytes, 'approved', { sub: '2 Dec 2026', colour: 'green', position: 'top-right' });
  assert.equal(count, 3);
  const text = await textOf(out);
  assert.ok(text.every((t) => /APPROVED/.test(t) && /2 Dec 2026/.test(t)));
  const first = await pages.rubberStamp(bytes, 'Paid', { pages: 'first' });
  assert.equal(first.pages, 1);
  assert.deepEqual((await textOf(first.bytes)).map((t) => /PAID/.test(t)), [true, false, false]);
  await assert.rejects(pages.rubberStamp(bytes, '   '), /word for the stamp/);
  await assert.doesNotReject(pages.rubberStamp(await make(1, { rotate: 90 }), 'A VERY LONG STAMP WORD THAT MUST SHRINK TO FIT THE PAGE', { position: 'center' }));
});
