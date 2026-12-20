// Checks the app's phone screens (www/index.html) and the site pages it opens
// (www/site.html) in Chromium, with Capacitor faked: an in-memory Filesystem,
// Share, Haptics, Feel, SystemBars and SharedFiles (phone.mjs). Real jobs run on real files and
// the saved bytes are opened again with the site's own readers.
//   npm run copy-site && node scripts/check-app.mjs [folder for screenshots]
// Needs Playwright: PLAYWRIGHT=/path/to/playwright/index.mjs if it isn't installed here.
// APP_URL=http://localhost:port/ uses a server that is already running (it must
// send the page's CSP as a header); SAMPLES=/folder adds bigger real-world files.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { serve, fake } from './phone.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const www = path.resolve(here, '../www'), site = path.resolve(here, '../../website/dist');
const shots = process.argv[2];
if (shots) fs.mkdirSync(shots, { recursive: true });
const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright');
const { GROUPS, QUICK, allTools } = await import(path.join(www, 'app-tools.js'));
const log = (...a) => console.log('·', ...a);

// ---------- The tool list matches the site's cards ----------
{
  const { allCards } = await import(path.join(site, 'catalog.js'));
  const cards = allCards();
  for (const tool of allTools()) {
    const card = cards.find((c) => c.title === tool.title);
    assert.ok(card, 'no card on the site called ' + tool.title);
    assert.equal(card.href, tool.href, tool.title + ': href matches the card');
  }
  for (const title of QUICK) assert.ok(allTools().some((t) => t.title === title), 'quick tool ' + title);
  log(allTools().length + ' tools match the site’s cards');
}

// ---------- Files to work on ----------
const samples = process.env.SAMPLES || '/home/claude/samples/dl';
const pick = (...names) => names.map((n) => [path.join(samples, n), path.join(site, 'samples', n), path.join(site, '../tests/fixtures', n)].find((p) => fs.existsSync(p))).filter(Boolean);
const PDFS3 = pick('google-doc-document.pdf', 'test.pdf', 'tracemonkey.pdf').length === 3 ? pick('google-doc-document.pdf', 'test.pdf', 'tracemonkey.pdf') : pick('sample.pdf', 'sample-2.pdf', 'own-font-chromium.pdf');
const BIG_PDF = pick('GeoTopo.pdf', 'sample.pdf')[0];
const SPLIT_PDF = pick('TAMReview.pdf', 'sample.pdf')[0];
const DOCX = pick('SampleDoc.docx', 'sample.docx')[0];
const TEXT_PDF = pick('google-doc-document.pdf', 'sample.pdf')[0];
const PHOTOS = pick('sample-photo.jpg', 'sample-scan.png', 'rotated.jpg');
const SHARED = { 'sample.pdf': path.join(site, 'samples/sample.pdf'), 'sample-photo.jpg': path.join(site, 'samples/sample-photo.jpg') };

const own = process.env.APP_URL ? null : await serve(www);
const appUrl = process.env.APP_URL || own.url;
const web = await serve(site);
const browser = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
const problems = [], saved = [];
const timings = {};

async function open({ welcomed = true, shared, url = appUrl, ...options } = {}) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, permissions: ['camera'], ...options });
  const page = await context.newPage();
  page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text()); });
  page.on('pageerror', (e) => problems.push(e.message));
  await page.addInitScript(fake);
  if (welcomed) await page.addInitScript(() => localStorage.setItem('docodile-app-welcomed', '1'));
  if (shared) await page.addInitScript((list) => { if (!sessionStorage.getItem('shared-done')) { sessionStorage.setItem('shared', JSON.stringify(list)); sessionStorage.setItem('shared-done', '1'); } }, shared);
  await context.route('**/_capacitor_file_/**', async (route) => {
    const p = decodeURIComponent(new URL(route.request().url()).pathname.replace('/_capacitor_file_', ''));
    if (p.startsWith('/shared/')) return route.fulfill({ body: fs.readFileSync(SHARED[path.basename(p)]) });
    const from = route.request().frame()?.page() || page;
    const b64 = await from.evaluate((k) => window.__fs.get(k)?.data, p.replace('/storage/Documents/', '')).catch(() => null);
    return b64 ? route.fulfill({ body: Buffer.from(b64, 'base64') }) : route.fulfill({ status: 404, body: '' });
  });
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.waitForSelector('#app .screen');
  return { page, context };
}
const blocked = async (page) => assert.deepEqual(await page.evaluate(() => window.__csp), [], 'CSP violations');
const shot = async (page, name) => { if (!shots) return; await page.waitForTimeout(450); await page.screenshot({ path: path.join(shots, name) }); saved.push(name); };
const noSideScroll = async (page, where) => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 0.5), where + ': no sideways scroll');
const at = (page, hash) => page.waitForFunction((h) => location.hash === h && !!document.querySelector('#app .screen'), hash, { timeout: 30000 });
const tab = async (page, id) => { await page.click('.nav-item[data-tab="' + id + '"]'); await at(page, '#' + id); await page.waitForTimeout(350); };
const savedNames = (page) => page.evaluate(() => [...window.__fs.keys()].map((k) => k.replace('Docodile/', '')));
async function choose(page, trigger, files) {
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.click(trigger)]);
  await chooser.setFiles(files);
}
const sheetOpen = async (page) => { await page.waitForSelector('.sheet.open'); await page.waitForTimeout(550); };
const sheetGone = (page) => page.waitForFunction(() => !document.querySelector('.sheet'));
async function result(page) { await page.waitForSelector('.result .done-mark', { timeout: 180000 }); return page.textContent('.result'); }
// Opens a saved file again with the site's readers, in the page.
const pdfPages = (page, name) => page.evaluate(async (n) => {
  const bin = atob(window.__fs.get('Docodile/' + n).data), bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  const { pageCount } = await import('/conv-pdf.js');
  return { pages: await pageCount(bytes), head: bin.slice(0, 5), size: bytes.length };
}, name);
const pdfText = (page, name) => page.evaluate(async (n) => {
  const bin = atob(window.__fs.get('Docodile/' + n).data), bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  const { textPages } = await import('/conv-pdf.js');
  return (await textPages(bytes)).map((p) => p.items.map((i) => i.str).join(' ')).join(' ');
}, name);
async function backTo(page, hash) { await page.evaluate(() => history.back()); await at(page, hash); }
async function tile(page, title) { await page.click('.tile[aria-label="' + title + '"]'); }

// ---------- First launch, Home, Tools, Settings ----------
{
  const { page, context } = await open({ welcomed: false });
  await page.waitForSelector('.welcome');
  await shot(page, '01-welcome-1.png');
  assert.equal(await page.locator('.welcome .slide').count(), 3, 'three welcome screens');
  for (let i = 0; i < 3; i++) { await page.click('.welcome-foot .btn'); await page.waitForTimeout(500); }
  await page.waitForSelector('.welcome', { state: 'detached' });
  assert.equal(await page.evaluate(() => localStorage.getItem('docodile-app-welcomed')), '1');
  assert.equal(new URL(page.url()).hash, '#home');
  assert.equal(await page.evaluate(() => navigation.canGoBack), false, 'Home is the first history entry: back leaves the app');
  assert.deepEqual(await page.locator('.quick span:last-child').allTextContents(), QUICK.map((t) => allTools().find((x) => x.title === t).short || t), 'quick tools');
  assert.match(await page.textContent('.empty-inline'), /Files you make/);
  await page.waitForSelector('#launch', { state: 'detached', timeout: 4000 });
  await shot(page, '02-home.png');
  // The living logo bites when tapped; a press shows at once and lets go.
  await page.click('.topbar .brand');
  assert.ok(await page.evaluate(() => document.querySelector('.bm-upper').getAnimations().length > 0), 'the logo chomps when tapped');
  const tileBox = await page.locator('.quick >> nth=0').boundingBox();
  await page.mouse.move(tileBox.x + 20, tileBox.y + 20); await page.mouse.down();
  assert.ok(await page.evaluate(() => document.querySelector('.quick').classList.contains('pressed')), 'pressed at once on pointerdown');
  await page.mouse.move(tileBox.x + 20, tileBox.y - 200); await page.mouse.up();
  assert.ok(await page.evaluate(() => !document.querySelector('.pressed')), 'sliding off lets go');
  // Pull Home down: the logo opens its jaws, past the point it ticks, letting go refreshes with a bite.
  const pull = await page.evaluate(async () => {
    window.__haptics.length = 0;
    const target = document.querySelector('.hero');
    const touch = (type, y) => window.dispatchEvent(new TouchEvent(type, { bubbles: true, touches: type === 'touchend' ? [] : [new Touch({ identifier: 1, target, clientX: 200, clientY: y })], changedTouches: [new Touch({ identifier: 1, target, clientX: 200, clientY: y })] }));
    touch('touchstart', 100); touch('touchmove', 200); touch('touchmove', 420);
    const open = document.querySelector('.bm-upper').style.transform;
    const moved = document.querySelector('#app .screen').style.transform;
    touch('touchend', 420);
    return { open, moved, buzz: [...window.__haptics], after: document.querySelector('#app .screen').style.transform };
  });
  assert.match(pull.open, /rotate\(-\d/, 'the jaws open as Home is pulled');
  assert.match(pull.moved, /translateY/);
  assert.deepEqual(pull.buzz, ['snap'], 'one snap past the refresh point');
  assert.equal(pull.after, '', 'Home springs back');

  await tab(page, 'tools');
  const groups = await page.$$eval('.group', (gs) => gs.map((g) => ({ label: g.querySelector('h2').firstChild.textContent, titles: [...g.querySelectorAll('.tile')].map((t) => t.getAttribute('aria-label')) })));
  assert.deepEqual(groups, GROUPS.map((g) => ({ label: g.label, titles: g.tools.map((t) => t.title) })), 'every group and tool, in order');
  await shot(page, '03-tools.png');
  for (const [q, first] of [['merge', 'Merge PDFs'], ['shrink pdf', 'Compress a PDF'], ['signature', 'Sign a PDF'], ['jpg to pdf', 'Images to PDF'], ['docx', 'Word to PDF'], ['qr', 'Make a QR code']]) {
    await page.fill('.search input', q);
    assert.equal(await page.getAttribute('.search-results .tile >> nth=0', 'aria-label'), first, 'search ' + q);
  }
  await page.fill('.search input', 'invoice');
  await shot(page, '04-tools-search.png');
  await page.fill('.search input', 'zzzz');
  assert.match(await page.textContent('.no-match'), /No tool here/);
  await page.click('.search .icon-btn');
  assert.equal(await page.isVisible('.groups, .group'), true);

  await tab(page, 'files');
  await page.waitForSelector('.empty .art');
  await shot(page, '05-files-empty.png');
  await tab(page, 'settings');
  await shot(page, '07-settings.png');
  await page.evaluate(() => { window.__haptics.length = 0; });
  await page.click('.seg button:has-text("Dark")');
  assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'dark');
  assert.deepEqual(await page.evaluate(() => window.__haptics), ['tick'], 'a choice ticks once, through the Feel plugin');
  assert.equal(await page.evaluate(() => window.__bars.at(-1)), 'DARK', 'status bar icons follow the theme');
  await page.click('.seg button:has-text("System")');
  await page.click('text=Licences');
  await at(page, '#licences');
  await page.click('.row:has-text("pdf-lib")');
  await sheetOpen(page);
  assert.match(await page.textContent('.licence-text'), /MIT|Permission/i, 'licence text');
  await page.evaluate(() => history.back());
  await sheetGone(page);
  assert.equal(new URL(page.url()).hash, '#licences', 'back closes the sheet first');
  await backTo(page, '#settings');
  // Home → Tools → Files → Home leaves no history behind.
  await tab(page, 'home');
  assert.equal(await page.evaluate(() => navigation.canGoBack), false, 'tabs pile up no history');
  await blocked(page);
  await context.close();
  log('welcome, home, tools, search, settings, licences');
}

// ---------- Real jobs ----------
const jobs = await open();
{
  const { page } = jobs;
  // Merge three PDFs, from Home's quick tools.
  await page.click('.quick:has-text("Merge PDFs")');
  await at(page, '#tool/merge');
  await choose(page, '.dock .btn-filled', PDFS3);
  await page.waitForSelector('.picked li:nth-child(3)');
  await page.click('.picked li:nth-child(2) [aria-label^="Move"][aria-label$="up"]');
  const order = await page.$$eval('.picked strong', (n) => n.map((x) => x.textContent));
  assert.equal(order[0], path.basename(PDFS3[1]), 'reordered');
  const before = await page.$$eval('.picked small', (n) => n.map((x) => Number(/(\d+) page/.exec(x.textContent)[1])));
  let t = Date.now();
  await page.click('.dock .btn-filled');
  const merged = await result(page);
  timings.merge = Date.now() - t;
  assert.match(merged, /Merged into one PDF/);
  const buzz = await page.evaluate(() => window.__haptics);
  assert.ok(buzz.includes('press') && buzz.at(-1) === 'success', 'press on the quick tool, success when saved: ' + buzz.join(' '));
  assert.ok(await page.locator('.result .burst').count(), 'the result has its burst');
  const m = await pdfPages(page, 'merged.pdf');
  assert.equal(m.head, '%PDF-');
  assert.equal(m.pages, before.reduce((a, b) => a + b, 0), 'merged page count');
  log('merge: ' + PDFS3.length + ' PDFs → ' + m.pages + ' pages, ' + m.size + ' bytes, ' + timings.merge + ' ms');
  await shot(page, '11-result-merge.png');
  await backTo(page, '#home');

  // Compress: options in a sheet; back closes the sheet before the tool.
  await tab(page, 'tools');
  await tile(page, 'Compress a PDF');
  await at(page, '#tool/compress');
  await choose(page, '.dock .btn-filled', [BIG_PDF]);
  await sheetOpen(page);
  await shot(page, '09-compress-options.png');
  // Drag: a short pull springs back, a long one closes the sheet (and steps the address back).
  const grip = await page.locator('.sheet-grip').boundingBox();
  const drag = async (dy) => { await page.mouse.move(grip.x + grip.width / 2, grip.y + 10); await page.mouse.down(); await page.mouse.move(grip.x + grip.width / 2, grip.y + 10 + dy, { steps: 8 }); await page.mouse.up(); await page.waitForTimeout(600); };
  await drag(40);
  assert.equal(await page.locator('.sheet.open').count(), 1, 'a short drag springs back');
  await drag(420);
  await sheetGone(page);
  assert.equal(new URL(page.url()).hash, '#tool/compress', 'dragged shut, still on the tool');
  await page.click('.dock .btn-filled');
  await sheetOpen(page);
  await page.evaluate(() => history.back());
  await sheetGone(page);
  assert.equal(new URL(page.url()).hash, '#tool/compress', 'back closed the sheet, not the tool');
  await page.click('.dock .btn-filled');
  await sheetOpen(page);
  await page.click('.choice:has-text("As small as it gets")');
  t = Date.now();
  await page.click('.sheet-foot .btn-filled');
  await page.waitForSelector('.working');
  await page.waitForFunction(() => /Photo \d+ of \d+/.test(document.querySelector('.working .step')?.textContent || ''), null, { timeout: 60000 }).catch(() => {});
  if (shots) { await page.screenshot({ path: path.join(shots, '10-working.png') }); saved.push('10-working.png'); }
  // The croc chews with real progress in words; it moves only by transform and opacity.
  const motion = await page.evaluate(() => {
    const anims = document.getAnimations().filter((a) => a.effect?.target?.closest?.('.cr-stage'));
    const props = new Set();
    for (const a of anims) for (const k of a.effect.getKeyframes()) for (const p of Object.keys(k)) if (!['offset', 'computedOffset', 'easing', 'composite'].includes(p)) props.add(p);
    return { running: anims.filter((a) => a.playState === 'running').length, props: [...props].sort(), heading: document.querySelector('.working h2').textContent };
  });
  assert.ok(motion.running >= 8, 'the croc is chewing (' + motion.running + ' animations)');
  assert.deepEqual(motion.props, ['opacity', 'transform'], 'only transform and opacity move');
  assert.match(motion.heading, /Chewing through photo \d+ of \d+|Squeezing your PDF/);
  const compressed = await result(page);
  timings.compress = Date.now() - t;
  assert.match(compressed, /MB|KB/);
  assert.match(compressed, /→/, 'before → after');
  const cname = path.basename(BIG_PDF).replace(/\.pdf$/, '') + '-compressed.pdf';
  const c = await pdfPages(page, cname);
  const original = fs.statSync(BIG_PDF).size;
  assert.ok(c.size <= original, 'not bigger');
  await page.waitForTimeout(1300);
  const sizeText = (n) => (n < 1000 ? n + ' B' : n < 1_000_000 ? Math.round(n / 1000) + ' KB' : (n / 1_000_000).toFixed(1) + ' MB');
  assert.equal(await page.textContent('.result .big .after'), sizeText(c.size), 'the new size counts down to the real one');
  log('compress: ' + original + ' → ' + c.size + ' bytes (' + c.pages + ' pages), ' + timings.compress + ' ms; says: ' + (await page.textContent('.result h2')) + ' ' + (await page.textContent('.result .big')));
  await shot(page, '11-result-compress.png');
  await backTo(page, '#tools');

  // Split: keep some pages, then every page on its own.
  await tile(page, 'Split a PDF');
  await at(page, '#tool/split');
  await choose(page, '.dock .btn-filled', [SPLIT_PDF]);
  await sheetOpen(page);
  await page.fill('.sheet input[type="text"]', '1-2');
  await page.click('.sheet-foot .btn-filled');
  await result(page);
  const sname = path.basename(SPLIT_PDF).replace(/\.pdf$/, '') + '-pages.pdf';
  assert.equal((await pdfPages(page, sname)).pages, 2, 'kept two pages');
  await page.click('.again .btn');
  await choose(page, '.dock .btn-filled', [SPLIT_PDF]);
  await sheetOpen(page);
  await page.click('.choice:has-text("Every page on its own")');
  await page.click('.sheet-foot .btn-filled');
  const splitText = await result(page);
  const total = (await pdfPages(page, sname)).pages;
  const splitFiles = (await savedNames(page)).filter((n) => n.includes('-page-') || n.endsWith('.zip'));
  assert.ok(splitFiles.length >= 1, 'split saved its parts');
  log('split: pages 1-2 → 2 pages; every page → ' + splitFiles.length + ' file(s): ' + splitText.match(/Split into [^.]+?files?/)?.[0]);
  await backTo(page, '#tools');

  // Word to PDF runs as soon as the file is in.
  await tile(page, 'Word to PDF');
  t = Date.now();
  await choose(page, '.dock .btn-filled', [DOCX]);
  await result(page);
  timings.wordPdf = Date.now() - t;
  const wname = path.basename(DOCX).replace(/\.docx$/, '.pdf');
  const w = await pdfPages(page, wname);
  const wtext = await pdfText(page, wname);
  assert.ok(w.pages >= 1 && wtext.trim().length > 20, 'the PDF has text');
  log('word → pdf: ' + w.pages + ' pages, ' + w.size + ' bytes, text "' + wtext.trim().slice(0, 40) + '…", ' + timings.wordPdf + ' ms');
  await backTo(page, '#tools');

  // PDF to Word: read the .docx back with the site's reader.
  await tile(page, 'PDF to Word');
  t = Date.now();
  await choose(page, '.dock .btn-filled', [TEXT_PDF]);
  await result(page);
  timings.pdfWord = Date.now() - t;
  const dname = path.basename(TEXT_PDF).replace(/\.pdf$/, '.docx');
  const blocks = await page.evaluate(async (n) => {
    const bin = atob(window.__fs.get('Docodile/' + n).data), bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    const { readDocument } = await import('/convert.js');
    const doc = await readDocument(new File([bytes], n));
    const blocks = doc.blocks || doc;
    return { count: blocks.length, head: bin.slice(0, 2) };
  }, dname);
  assert.equal(blocks.head, 'PK');
  assert.ok(blocks.count > 3, 'the Word file has paragraphs');
  log('pdf → word: ' + blocks.count + ' blocks read back, ' + timings.pdfWord + ' ms');
  await backTo(page, '#tools');

  // Images to PDF, three photos.
  await tile(page, 'Images to PDF');
  await choose(page, '.dock .btn-filled', PHOTOS);
  await page.waitForSelector('.picked li:nth-child(' + PHOTOS.length + ')');
  await page.click('.dock .btn-filled');
  await sheetOpen(page);
  await page.click('.choice:has-text("A4 pages")');
  await page.click('.sheet-foot .btn-filled');
  await result(page);
  assert.equal((await pdfPages(page, 'photos.pdf')).pages, PHOTOS.length, 'one page per photo');
  log('images → pdf: ' + PHOTOS.length + ' photos → ' + PHOTOS.length + ' pages');
  await backTo(page, '#tools');

  // Compress images.
  await tile(page, 'Compress images');
  await choose(page, '.dock .btn-filled', PHOTOS.slice(0, 2));
  await page.waitForSelector('.picked li:nth-child(2)');
  await page.click('.dock .btn-filled');
  await sheetOpen(page);
  await page.click('.sheet-foot .btn-filled');
  const imgText = await result(page);
  const small = (await savedNames(page)).filter((n) => /-small\.(jpe?g|png|webp)$/.test(n));
  assert.equal(small.length, 2, 'two smaller photos');
  const decoded = await page.evaluate(async (names) => Promise.all(names.map(async (n) => {
    const bin = atob(window.__fs.get('Docodile/' + n).data), bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    const b = await createImageBitmap(new Blob([bytes])); return [n, b.width, b.height, bytes.length];
  })), small);
  log('compress images: ' + decoded.map((d) => d.join(' ')).join('; ') + ' — ' + (await page.textContent('.result .big')));
  assert.match(imgText, /→/);
  await backTo(page, '#tools');

  // Sign: draw, place, save.
  await tile(page, 'Sign a PDF');
  await at(page, '#tool/sign');
  await page.waitForSelector('.dock .btn-filled');
  await choose(page, '.dock .btn-filled', [TEXT_PDF]);
  await sheetOpen(page);
  const pad = await page.locator('.pad').boundingBox();
  await page.mouse.move(pad.x + 30, pad.y + pad.height * 0.6);
  await page.mouse.down();
  for (let i = 1; i <= 24; i++) await page.mouse.move(pad.x + 30 + i * 9, pad.y + pad.height * (0.6 - Math.sin(i / 3) * 0.25));
  await page.mouse.up();
  await page.click('.sheet-foot .btn-filled');
  await sheetGone(page);
  await page.waitForSelector('.sign-stage .ghost');
  await shot(page, '12-sign.png');
  await page.click('.dock .btn-filled');
  await result(page);
  const signedName = path.basename(TEXT_PDF).replace(/\.pdf$/, '-signed.pdf');
  const sg = await pdfPages(page, signedName);
  assert.ok(sg.size > fs.statSync(TEXT_PDF).size, 'the signature is in the file');
  log('sign: ' + signedName + ' ' + sg.pages + ' pages, ' + sg.size + ' bytes');
  await backTo(page, '#tools');

  // Scan with Chromium's fake camera: two shots, one PDF.
  await tab(page, 'home');
  await page.waitForSelector('.scan-cta');
  await page.click('.scan-cta');
  await page.waitForSelector('.scanner .shutter:not([disabled])', { timeout: 20000 });
  await page.waitForTimeout(800);
  await shot(page, '13-scan-camera.png');
  await page.click('.shutter'); await page.waitForTimeout(300); await page.click('.shutter');
  await page.waitForFunction(() => document.querySelector('.stack .count')?.textContent === '2');
  await page.click('.done-btn');
  await page.waitForSelector('.pages-grid .page-card:nth-child(2)');
  assert.equal(await page.locator('.scanner').count(), 0, 'camera closed');
  await shot(page, '14-scan-review.png');
  await page.click('.dock .btn-filled');
  await sheetOpen(page);
  await page.click('.sheet-foot .btn-filled');
  await result(page);
  const scanName = (await savedNames(page)).find((n) => n.startsWith('Scan '));
  assert.equal((await pdfPages(page, scanName)).pages, 2, 'two scanned pages');
  log('scan (fake camera): 2 shots → ' + scanName);
  await shot(page, '11-result-scan.png');
  await backTo(page, '#home');

  // Files: the list, sort, a file's sheet, rename, delete, preview.
  await tab(page, 'files');
  await page.waitForSelector('.file-row');
  const count = await page.locator('.file-row').count();
  assert.equal(count, (await savedNames(page)).length, 'Files lists every saved file');
  // PDFs and photos get a picture of their first page.
  await page.waitForFunction(() => [...document.querySelectorAll('.file-row .thumb')].filter((t) => /kind-(pdf|image)/.test(t.className)).slice(0, 6).every((t) => t.querySelector('img')), null, { timeout: 15000 })
    .catch(async () => { throw new Error('thumbnails missing: ' + JSON.stringify(await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('docodile-app-thumbs') || '{}'))))); });
  await shot(page, '06-files.png');
  await page.click('.seg button:has-text("Type")');
  assert.ok((await page.$$eval('.day', (d) => d.map((x) => x.textContent))).includes('PDF'));
  await page.click('.file-item:has-text("merged.pdf") [aria-label^="More"]');
  await sheetOpen(page);
  await shot(page, '08-sheet-file.png');
  await page.click('.sheet .row:has-text("Share")');
  assert.deepEqual(await page.evaluate(() => window.__shares.at(-1).files), ['file:///storage/Documents/Docodile/merged.pdf'], 'share hands the file to the phone');
  await page.click('.sheet .row:has-text("Rename")');
  await page.waitForSelector('.sheet .text-input');
  await page.fill('.sheet .text-input', 'Contract pack');
  await page.click('.sheet-foot .btn-filled');
  await page.waitForFunction(() => window.__fs.has('Docodile/Contract pack.pdf') && !window.__fs.has('Docodile/merged.pdf'));
  await page.waitForSelector('.file-row:has-text("Contract pack.pdf")');
  await page.click('.file-item:has-text("photos.pdf") [aria-label^="More"]');
  await page.click('.sheet .row:has-text("Delete")');
  await page.click('.sheet-foot .btn-danger');
  await page.waitForFunction(() => !window.__fs.has('Docodile/photos.pdf'));
  await page.click('.file-row:has-text("Contract pack.pdf")');
  await page.waitForSelector('.preview canvas');
  assert.match(await page.textContent('.preview-meta'), /pages?/);
  await shot(page, '15-preview.png');
  await backTo(page, '#files');
  log('files: ' + count + ' listed, sorted by type, shared, renamed, deleted, previewed');

  // Home's Recent shows the latest files.
  await tab(page, 'home');
  await page.waitForSelector('.recent-card');
  assert.ok((await page.locator('.recent-card').count()) <= 8);
  await page.evaluate(() => { document.querySelector('.snackbar')?.remove(); document.querySelector('.recent-card').scrollIntoView({ block: 'center' }); });
  await page.waitForFunction(() => document.querySelectorAll('.recent-card .thumb img').length >= 3, null, { timeout: 10000 });
  await shot(page, '02b-home-recent.png');

  // A tool with no app screen yet opens its site page, in app chrome; back returns.
  await tab(page, 'tools');
  await tile(page, 'Add a watermark');
  await page.waitForURL(/site\.html#pdf-watermark/);
  await page.waitForSelector('.app-bar h1');
  await page.waitForFunction(() => document.querySelector('.app-bar h1').textContent === 'Add a watermark');
  assert.equal(await page.isVisible('.header'), false, 'no website menu');
  assert.equal(await page.isVisible('#landing'), false);
  await noSideScroll(page, 'site tool page');
  await shot(page, '16-site-tool.png');
  await page.click('.app-back');
  await page.waitForURL(/index\.html#tools|\/#tools/);
  await page.waitForSelector('.group');
  await blocked(page);
  await jobs.context.close();
}

// ---------- A PDF shared into the app ----------
{
  const { page, context } = await open({ shared: [{ name: 'Lease.pdf', type: 'application/pdf', size: 44953, path: '/shared/sample.pdf' }] });
  await sheetOpen(page);
  assert.match(await page.textContent('.sheet-file'), /Lease\.pdf/);
  const offered = await page.$$eval('.sheet .tile', (t) => t.map((x) => x.getAttribute('aria-label')));
  assert.deepEqual(offered.slice(0, 4), ['Sign a PDF', 'Merge PDFs', 'Split a PDF', 'Compress a PDF'], 'the app’s own screens first');
  await shot(page, '17-shared-sheet.png');
  await page.click('.sheet .tile[aria-label="Compress a PDF"]');
  await at(page, '#tool/compress');
  await sheetOpen(page);
  assert.match(await page.textContent('.picked'), /Lease\.pdf/, 'the shared file is loaded');
  // Back: sheet, then tool, then Home, then nothing left.
  await page.evaluate(() => history.back()); await sheetGone(page);
  await backTo(page, '#home');
  assert.equal(await page.evaluate(() => navigation.canGoBack), false, 'back from Home leaves the app');
  // Another file shared while the app is open, sent on to a site page with the file.
  await page.evaluate(() => window.__share([{ name: 'photo.jpg', type: 'image/jpeg', size: 1, path: '/shared/sample-photo.jpg' }]));
  await sheetOpen(page);
  assert.match(await page.textContent('.sheet-file'), /photo\.jpg/);
  await page.click('.sheet .row:has-text("Resize images")');
  await page.waitForURL(/site\.html#image-resize/);
  await page.waitForFunction(() => document.querySelector('#image-stage')?.dataset.stage === 'loaded' || document.querySelector('#image-view .stage')?.dataset.stage === 'loaded' || [...document.querySelectorAll('[data-stage]')].some((s) => s.dataset.stage === 'loaded'), null, { timeout: 20000 });
  log('shared file: sheet, compress screen with the file, back ×3; live share → site page with the file loaded');
  await blocked(page);
  await context.close();
}

// ---------- Sizes, themes, reduced motion, touch targets ----------
for (const [w, h] of [[360, 640], [390, 844], [412, 915]]) {
  for (const scheme of ['light', 'dark']) {
    const { page, context } = await open({ viewport: { width: w, height: h }, colorScheme: scheme, reducedMotion: w === 360 ? 'reduce' : 'no-preference' });
    assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), scheme);
    for (const id of ['home', 'tools', 'files', 'settings']) {
      if (id !== 'home') await tab(page, id);
      await noSideScroll(page, w + ' ' + scheme + ' ' + id);
      const small = await page.evaluate(() => [...document.querySelectorAll('button, a, input, [role="switch"]')].filter((n) => {
        const r = n.getBoundingClientRect(); if (!r.width || !r.height || n.closest('[hidden]') || r.bottom < 0 || r.top > innerHeight) return false;
        const extended = n.matches('.chip, .seg button'); // a 48 px hit area from ::after
        return extended ? r.height < 40 : Math.min(r.width, r.height) < 47.5 && !n.matches('.search input');
      }).map((n) => (n.getAttribute('aria-label') || n.textContent).trim().slice(0, 30) + ' ' + Math.round(n.getBoundingClientRect().width) + 'x' + Math.round(n.getBoundingClientRect().height)));
      assert.deepEqual(small, [], w + ' ' + scheme + ' ' + id + ': targets of 48 px');
    }
    if (w === 360) {
      const d = await page.evaluate(() => getComputedStyle(document.querySelector('.nav-item .pill'), '::before').transitionDuration);
      assert.ok(parseFloat(d) < 0.01, 'reduced motion: no springs (' + d + ')');
      // The croc stays still: real progress in words and a track, no chewing.
      const calm = await page.evaluate(async () => {
        const { chewer } = await import('./ui/croc.js');
        const c = chewer('merge'); document.body.append(c.el); c.set({ heading: 'x', text: 'Page 1 of 2', fraction: 0.5 });
        const n = document.getAnimations().filter((a) => a.effect?.target?.closest?.('.cr-stage') && a.playState === 'running').length;
        c.stop(); c.el.remove(); return n;
      });
      assert.equal(calm, 0, 'reduced motion: the croc keeps still');
    }
    if (w === 390 && scheme === 'dark') { await tab(page, 'home'); await shot(page, '18-home-dark.png'); }
    if (w === 360 && scheme === 'light') { await tab(page, 'home'); await shot(page, '19-home-360.png'); }
    await blocked(page);
    await context.close();
  }
}
log('360×640, 390×844, 412×915 in light and dark: no sideways scroll, targets ≥ 48 px, reduced motion honoured');

// ---------- The website is unchanged ----------
{
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  page.on('pageerror', (e) => problems.push('website: ' + e.message));
  await page.goto(web.url, { waitUntil: 'networkidle' });
  assert.equal(await page.evaluate(() => document.documentElement.dataset.app), undefined);
  assert.ok(await page.locator('#landing').isVisible(), 'website shows its landing page');
  assert.equal(await page.locator('.app-bar').count(), 0, 'website has no app bar');
  await context.close();
}

await browser.close();
own?.server.close(); web.server.close();
assert.deepEqual(problems, [], 'console errors');
console.log('App checks passed. Console errors: 0. CSP violations: 0.' + (saved.length ? '\nScreenshots: ' + saved.join(', ') : ''));
