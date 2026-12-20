// Checks the app's web layer in Chromium, with Capacitor faked: the tabs, back,
// search, a file shared into the app, and that the website itself is unchanged.
//   npm run copy-site && node scripts/check-app.mjs [folder for screenshots]
// Needs Playwright: PLAYWRIGHT=/path/to/playwright/index.mjs if it isn't installed here.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const here = path.dirname(fileURLToPath(import.meta.url));
const www = path.resolve(here, '../www'), site = path.resolve(here, '../../website/dist');
const shots = process.argv[2];
const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright');
const { TABS, WEBSITE, tabCards, appScope } = await import(path.join(www, 'app-tools.js'));
const scope = appScope();

// Every title in the tab list is a real card.
for (const tab of tabCards()) assert.deepEqual(tab.missing, [], tab.id + ' tab: titles with no card');

// A small server that sends the page's CSP, like the live site. /__shared/ is a
// stand-in for the app's cache folder, where shared files are copied.
const types = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.wasm': 'application/wasm', '.json': 'application/json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
function serve(root) {
  const csp = /http-equiv="Content-Security-Policy" content="([^"]+)"/.exec(fs.readFileSync(path.join(root, 'index.html'), 'utf8'))[1];
  const server = http.createServer((req, res) => {
    const url = decodeURIComponent(req.url.split('?')[0]);
    const file = url.startsWith('/__shared/') ? path.join(site, 'samples', path.basename(url)) : path.join(root, url.replace(/\/$/, '/index.html'));
    if (!file.startsWith(root) && !file.startsWith(path.join(site, 'samples'))) { res.writeHead(403); return res.end(); }
    fs.readFile(file, (error, data) => {
      if (error) { res.writeHead(404); return res.end(); }
      res.writeHead(200, { 'content-type': types[path.extname(file)] || 'application/octet-stream', 'content-security-policy': csp });
      res.end(data);
    });
  });
  return new Promise((resolve) => server.listen(0, () => resolve({ server, url: 'http://localhost:' + server.address().port + '/' })));
}

// Capacitor as the app sees it: Filesystem and Share record what they were asked,
// SharedFiles hands over whatever the test put in window.__shared.
const fake = () => {
  window.__writes = []; window.__shares = []; window.__csp = []; window.__cleared = [];
  document.addEventListener('securitypolicyviolation', (e) => window.__csp.push(e.violatedDirective + ' ' + e.blockedURI));
  const listeners = [];
  window.__share = (files) => listeners.forEach((cb) => cb({ files }));
  window.Capacitor = {
    isNativePlatform: () => true,
    convertFileSrc: (u) => u.replace('file:///shared/', '/__shared/'),
    Plugins: {
      Filesystem: {
        stat: async () => { throw new Error('none'); },
        writeFile: async (o) => { window.__writes.push({ path: o.path, length: o.data.length }); },
        appendFile: async (o) => { window.__writes.push({ path: o.path, length: o.data.length }); },
        getUri: async (o) => ({ uri: 'file:///docs/' + o.path }),
      },
      Share: { share: async (o) => { window.__shares.push(o); } },
      SharedFiles: {
        getShared: async () => ({ files: JSON.parse(sessionStorage.getItem('shared') || '[]') }),
        addListener: (name, cb) => { if (name === 'shared') listeners.push(cb); return Promise.resolve({ remove() {} }); },
        clear: async (o) => { window.__cleared.push(...(o?.paths || [])); sessionStorage.removeItem('shared'); },
      },
    },
  };
};

const app = await serve(www), web = await serve(site);
const browser = await chromium.launch();
const problems = [];
const saved = [];
async function open(options = {}, shared) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, ...options });
  const page = await context.newPage();
  page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text()); });
  page.on('pageerror', (e) => problems.push(e.message));
  await page.addInitScript(fake);
  if (shared) await page.addInitScript((list) => sessionStorage.setItem('shared', JSON.stringify(list)), shared);
  await page.goto(app.url, { waitUntil: 'networkidle' });
  return { page, context };
}
const blocked = async (page) => assert.deepEqual(await page.evaluate(() => window.__csp), [], 'CSP violations');
const shot = async (page, name) => { if (!shots) return; await page.screenshot({ path: path.join(shots, name) }); saved.push(name); };
const noSideScroll = async (page, where) => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), where + ': no sideways scroll');
// Wait for an address, then for the page to be drawn for it (hashchange comes a moment later).
async function at(page, hash, extra) {
  await page.waitForFunction(({ h, e }) => location.hash === h && (!e || !!document.querySelector(e)), { h: hash, e: extra || null }, { timeout: 60000 });
  await page.evaluate(() => new Promise((r) => setTimeout(r, 60)));
}
// Tap a tab and wait until its page is drawn (the address changes before that).
async function goTab(page, id) {
  await page.click('#app-tabs a[data-tab="' + id + '"]');
  await page.waitForSelector('#app-tabs a[aria-current="page"][data-tab="' + id + '"]');
}
const visible = (page, selector) => page.locator(selector).first().isVisible();

// ---------- Tabs ----------
{
  const { page, context } = await open();
  assert.equal(new URL(page.url()).hash, '#app-pdf', 'opens on the PDF tab');
  assert.equal(await visible(page, '#landing'), false, 'no landing page');
  assert.equal(await visible(page, '#hub-view'), false, 'no homepage');
  assert.equal(await visible(page, '.footer'), false, 'no footer');
  assert.equal(await visible(page, '.top-nav'), false, 'no website menu');
  assert.ok(await visible(page, '#app-tabs'), 'tab bar');
  await shot(page, 'app-tab-pdf.png');
  for (const tab of TABS) {
    await goTab(page, tab.id);
    const titles = await page.locator('#app-tab-view .app-tool strong').allTextContents();
    assert.deepEqual(titles, tab.titles, tab.id + ' tab lists its tools');
    assert.equal(await page.getAttribute('#app-tabs a[aria-current="page"]', 'data-tab'), tab.id, tab.id + ' is marked');
    const box = await page.locator('#app-tabs a[data-tab="' + tab.id + '"]').boundingBox();
    assert.ok(box.height >= 44 && box.width >= 44, 'tab target is 44 px or more');
    await noSideScroll(page, tab.id + ' tab');
    if (tab.id === 'scan') await shot(page, 'app-tab-scan.png');
    if (tab.id === 'invoices') await shot(page, 'app-tab-invoices.png');
  }
  // A tool from a tab, then the phone's back button.
  await goTab(page, 'pdf');
  await page.click('#app-tab-view a[href="#pdf-compress"]');
  await at(page, '#pdf-compress');
  assert.equal(await visible(page, '#app-tabs'), false, 'no tab bar on a tool page');
  assert.equal(await page.getAttribute('#pdf-view .back-link', 'href'), '#app-pdf', 'back link goes to the tab');
  await noSideScroll(page, 'tool page');
  await page.evaluate(() => history.back());
  await at(page, '#app-pdf');
  assert.ok(await visible(page, '#app-tab-view'), 'back returns to the tab');
  // The page's own back link steps back instead of piling up history.
  await goTab(page, 'images');
  await page.click('#app-tab-view a[href="#image-compress"]');
  await at(page, '#image-compress');
  const depth = await page.evaluate(() => history.length);
  await page.click('#image-view .back-link');
  await at(page, '#app-images');
  assert.equal(await page.evaluate(() => history.length), depth, 'back link adds no history');
  // Section addresses and the old homepage open a tab.
  for (const [hash, tab] of [['#pdf', '#app-pdf'], ['#files', '#app-convert'], ['#all', '#app-convert'], ['#home', '#app-convert'], ['#nowhere', '#app-convert']]) {
    await page.evaluate((h) => { location.hash = h; }, hash);
    await at(page, tab);
    assert.equal(await visible(page, '#landing'), false, hash + ': no landing');
  }
  // Logo goes to the first tab.
  assert.equal(await page.getAttribute('.header a.brand', 'href'), '#app-pdf');

  // ---------- Search ----------
  await page.click('#search-open');
  await page.waitForSelector('#menu-results [data-app="results"]');
  const groups = await page.locator('#menu-results .pal-head').allTextContents();
  assert.ok(!groups.includes('Categories'), 'no website categories');
  await shot(page, 'app-search.png');
  for (const q of ['merge', 'compress', 'resume', 'humanize', 'heic to jpg', 'zzzz']) {
    await page.fill('#menu-search', q);
    await page.waitForFunction(() => document.querySelector('#menu-results')?.firstElementChild?.dataset.app === 'results');
    const rows = await page.$$eval('#menu-results .pal-item', (items) => items.map((a) => ({ href: a.getAttribute('href'), target: a.target, title: a.querySelector('strong').textContent })));
    const last = rows.pop();
    assert.equal(last.href, WEBSITE, q + ': ends with the website');
    assert.equal(last.target, '_blank');
    for (const row of rows) assert.ok(scope.inApp(row.href), q + ': ' + row.title + ' is in the app');
    if (q === 'merge') assert.equal(rows[0].title, 'Merge PDFs');
    if (q === 'resume') await shot(page, 'app-search-website.png');
  }
  await page.keyboard.press('Escape');
  await blocked(page);
  await context.close();
}

// ---------- A PDF shared into the app ----------
{
  const pdf = fs.statSync(path.join(site, 'samples/sample.pdf')).size;
  const { page, context } = await open({}, [{ name: 'Lease.pdf', type: 'application/pdf', size: pdf, path: '/shared/sample.pdf' }]);
  await page.waitForFunction(() => location.hash === '#home' && document.querySelector('#hub-view.has-file'));
  assert.equal(await page.textContent('#hub-file'), 'Lease.pdf');
  assert.deepEqual(await page.evaluate(() => window.__cleared), ['/shared/sample.pdf'], 'the copy is cleared');
  const jobs = await page.locator('#hub-jobs button strong').allTextContents();
  for (const word of ['Humanize', 'Edit the text', 'Repair', 'Pack into a ZIP']) assert.ok(!jobs.includes(word), 'no ' + word + ' job in the app');
  assert.deepEqual(jobs.slice(0, 4), ['Compress', 'Convert to Word', 'Edit', 'Sign']);
  const every = await page.$$eval('#hub-tools .tool-card', (cards) => cards.map((c) => c.getAttribute('href')));
  for (const href of every) assert.ok(scope.inApp(href), 'Every tool for this file: ' + href);
  assert.equal(await visible(page, '#app-tabs'), false, 'no tab bar on the file page');
  await noSideScroll(page, 'shared file');
  await shot(page, 'app-shared-pdf.png');
  // A job runs and the bridge saves its result.
  await page.click('#hub-jobs button:has-text("Convert to Word")');
  await page.waitForFunction(() => window.__writes.length > 0, null, { timeout: 60000 });
  await page.waitForSelector('#app-saved:not([hidden])');
  await page.waitForSelector('#hub-result:not([hidden]) .done-title');
  assert.match(await page.textContent('#hub-result .done-title'), /in Documents › Docodile$/);
  assert.match((await page.evaluate(() => window.__writes[0].path)), /^Docodile\/sample.*\.docx$|^Docodile\/Lease.*\.docx$/);
  assert.equal(await visible(page, '#island'), false, 'one message, not two');
  for (const link of await page.$$eval('#hub-result .next-card strong', (n) => n.map((x) => x.textContent))) assert.ok(!['Humanize', 'Edit the text'].includes(link));
  await shot(page, 'app-shared-saved.png');
  // Another share while the app is open.
  await page.evaluate(() => { location.hash = '#app-scan'; });
  await at(page, '#app-scan');
  await page.evaluate(() => window.__share([{ name: 'photo.jpg', type: 'image/jpeg', size: 1, path: '/shared/sample-photo.jpg' }]));
  await page.waitForFunction(() => location.hash === '#home' && document.querySelector('#hub-file')?.textContent === 'photo.jpg');
  await page.evaluate(() => history.back());
  await at(page, '#app-scan');
  await blocked(page);
  await context.close();
}

// ---------- Small phone, dark theme ----------
{
  const { page, context } = await open({ viewport: { width: 360, height: 640 }, colorScheme: 'dark' });
  assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'dark');
  for (const tab of TABS) {
    await goTab(page, tab.id);
    await noSideScroll(page, '360 ' + tab.id);
  }
  await goTab(page, 'pdf');
  await shot(page, 'app-small-dark.png');
  await page.click('#app-tab-view a[href="#pdf-sign"]');
  await at(page, '#pdf-sign');
  await noSideScroll(page, '360 tool page');
  await blocked(page);
  await context.close();
}

// ---------- The website is unchanged ----------
{
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  page.on('pageerror', (e) => problems.push('website: ' + e.message));
  await page.goto(web.url, { waitUntil: 'networkidle' });
  assert.equal(await page.evaluate(() => document.documentElement.dataset.app), undefined);
  assert.ok(await page.locator('#landing').isVisible(), 'website shows its landing page');
  assert.equal(await page.locator('#app-tabs').count(), 0, 'website has no tab bar');
  await context.close();
}

await browser.close();
app.server.close(); web.server.close();
assert.deepEqual(problems, [], 'console errors');
console.log('App checks passed.' + (saved.length ? ' Screenshots: ' + saved.join(', ') : ''));
