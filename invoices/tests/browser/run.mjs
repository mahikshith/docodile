// End-to-end tests in a real browser: whole journeys, and the things that break apps.
//   npm run e2e            every case
//   npm run e2e -- "photo|backup"   only cases whose name has one of these
// Needs Playwright (npm i -D playwright, or one that is already installed). The files it reads are made
// by the app itself or drawn on a canvas, so nothing private sits in the repository.
import http from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { join, normalize } from 'node:path';
import { journeys } from './journeys.mjs';
import { loginCases } from './login.mjs';
import { nasties } from './nasties.mjs';
import { fromDocodile } from './from-docodile.mjs';
import { tutorial } from './tutorial.mjs';
import { extras } from './extras.mjs';
import { fresh } from './fresh.mjs';
import { lands } from './lands.mjs';
import { unzipSync, strFromU8 } from '../../../website/dist/vendor/fflate.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const DIST = fileURLToPath(new URL('../../dist/', import.meta.url)), SHOTS = process.env.SHOTS || '';
const TYPES = { html: 'text/html', js: 'text/javascript', mjs: 'text/javascript', css: 'text/css', json: 'application/json', svg: 'image/svg+xml', png: 'image/png', woff2: 'font/woff2', wasm: 'application/wasm', webmanifest: 'application/manifest+json' };
const SITE = join(DIST, '../../website/dist');
async function serve(place) {
  const server = http.createServer(async (q, r) => {
    try { const path = normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname)).replace(/\/$/, '/index.html'), body = await readFile(place(path)); r.writeHead(200, { 'content-type': TYPES[path.split('.').pop()] || 'application/octet-stream' }); r.end(body); } catch { r.writeHead(404); r.end(); }
  });
  await new Promise((ok) => server.listen(0, ok));
  return { url: 'http://localhost:' + server.address().port + '/' };
}
// The app alone, and the whole site as it is published: Docodile at the top, this app at /invoices/.
const { url } = await serve((path) => join(DIST, path)), { url: site } = await serve((path) => path.startsWith('/invoices/') ? join(DIST, path.slice(9)) : join(SITE, path));
const browser = await chromium.launch();
const only = process.argv.slice(2).filter((a) => !a.startsWith('-')).join(' ').toLowerCase(), cases = [...journeys, ...extras, ...fresh, ...lands, ...fromDocodile, ...tutorial, ...nasties, ...loginCases].filter((c) => only.split('|').some((w) => c.name.toLowerCase().includes(w)));
if (SHOTS) await mkdir(SHOTS, { recursive: true });

// What each case gets: a fresh browser profile with the app open, and short ways to do what a person does.
async function make({ width = 390, height = 844, before = null, allow = [], sw = false, hash = '', open = true, tour = false, ...context } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, serviceWorkers: sw ? 'allow' : 'block', acceptDownloads: true, locale: 'en-US', ...context }), faults = [];
  const watch = (page) => {
    page.on('pageerror', (e) => faults.push('page error: ' + e.message)); page.on('dialog', (d) => { faults.push('a browser dialog opened: ' + d.message()); d.dismiss().catch(() => {}); });
    page.on('console', (m) => { if (m.type() === 'error' && !allow.some((a) => a.test(m.text()))) faults.push('console: ' + m.text().slice(0, 240)); });
    page.setDefaultTimeout(8000);
  };
  // The tutorial would stand in front of everything else; its own cases ask for it.
  if (!tour) await ctx.addInitScript(() => { try { localStorage.getItem('docodile-invoices-tour') || localStorage.setItem('docodile-invoices-tour', '{"off":true}'); } catch { /* no storage in this case */ } });
  if (before) await ctx.addInitScript(before);
  const page = await ctx.newPage(); watch(page);
  const t = {
    url, site, ctx, page, faults, watch, context: make,
    async start(p = page) { await p.goto(url + hash); await p.locator('.nav-tab').first().waitFor({ state: 'attached' }); },
    go: async (route, p = page) => { await p.evaluate((x) => { location.hash = x; }, route); await p.waitForTimeout(250); },
    lib: (fn, arg) => page.evaluate(fn, arg),
    text: () => page.locator('#main').innerText(),
    tap: (name, root = page) => root.getByRole('button', { name, exact: typeof name === 'string' }).first().click(),
    file: async (act) => { const [d] = await Promise.all([page.waitForEvent('download', { timeout: 45000 }), act()]); const path = await d.path(); return { name: d.suggestedFilename(), bytes: await readFile(path) }; },
    // Opens the part a field sits in first, as a person would.
    type: async (k, value) => { const field = page.locator('[data-k^="' + k + '"]').first(), shut = page.locator('details:not([open])').filter({ has: field }); if (await shut.count()) await shut.first().locator('summary').first().click(); await field.fill(value); },
    // A row in Settings that opens in place.
    setting: async (name) => { await t.go('settings'); const row = page.locator('.fold-row').filter({ has: page.locator('.fold-name', { hasText: name }) }); if (!await row.evaluate((n) => n.open)) await row.locator('summary').click(); },
    open: async (part) => { const d = page.locator('details[data-part="' + part + '"]'); if (!await d.evaluate((n) => n.open)) await d.locator('summary').click(); },
    // The words of a saved file: PDFs read back with the app's own reader, Word and Excel straight from their parts.
    words: async (bytes, kind) => {
      if (kind !== 'pdf') { const parts = unzipSync(new Uint8Array(bytes)); return Object.entries(parts).filter(([n]) => /\.xml$/.test(n)).map(([, v]) => strFromU8(v)).join('\n'); }
      return page.evaluate(async (b) => { const { textPages } = await import('./conv-pdf.js'), got = await textPages(Uint8Array.from(atob(b), (c) => c.charCodeAt(0))); return got.map((p) => p.items.map((i) => i.str).join('')).join(' ') + ' ' + got.map((p) => p.items.map((i) => i.str).join(' ')).join(' '); }, Buffer.from(bytes).toString('base64'));
    },
    parts: (bytes) => Object.fromEntries(Object.entries(unzipSync(new Uint8Array(bytes))).map(([n, v]) => [n, v])),
    drop: (files) => page.evaluate(async (list) => { const data = new DataTransfer(); for (const f of list) data.items.add(new File([Uint8Array.from(atob(f.b64), (c) => c.charCodeAt(0))], f.name, { type: f.type || '' })); document.querySelector('#main').dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: data })); }, files.map((f) => ({ name: f.name, type: f.type, b64: Buffer.from(f.bytes).toString('base64') }))),
    // Drops files on the reader and waits until all are read. One good bill opens its own page; the rest stay a list.
    read: async (files, wait = 40000) => { await page.evaluate(() => { window.docodileInvoices.reads = []; location.hash = 'home'; }); await page.waitForTimeout(150); await t.go('read'); await t.drop(files); await page.waitForFunction((n) => window.docodileInvoices.reads.length >= n && !document.querySelector('.croc-card'), files.length, { timeout: wait }); await page.waitForTimeout(250); return t.text(); },
    saveAs: async (name) => { if (!await page.locator('dialog .save-tile').count()) { await page.waitForFunction(() => !document.querySelector('dialog[open]')); await t.tap('Save or send'); } const f = await t.file(() => page.locator('dialog .save-tile').filter({ hasText: name }).first().click()); await page.waitForFunction(() => !document.querySelector('dialog[open]')); return f; },
    choose: async (act, name, mimeType, buffer) => { const [c] = await Promise.all([page.waitForEvent('filechooser'), act()]); await c.setFiles({ name, mimeType, buffer }); },
    // A bill as a PDF, made with the app's own maker in a given look, and the same as a photo.
    bill: (change = {}) => page.evaluate(async (c) => { const M = await import('./invoice-model.js'), { invoicePdf } = await import('./invoice-pdf.js'), libs = await import('./libs.js'); const inv = M.normalize({ ...M.sampleInvoice(new Date(2026, 4, 12)), ...c }); const { bytes } = await invoicePdf(inv, libs); let s = ''; for (const x of bytes) s += String.fromCharCode(x); const T = M.totals(inv); return { b64: btoa(s), inv, total: T.total / 10 ** T.decimals }; }, change).then((r) => ({ ...r, bytes: Buffer.from(r.b64, 'base64') })),
    photo: (pdf, { scale = 2.2, turn = 0 } = {}) => page.evaluate(async ([b, scale, turn]) => { const { renderPages } = await import('./conv-pdf.js'), data = Uint8Array.from(atob(b), (c) => c.charCodeAt(0)), { images } = await renderPages(data, { scale, type: 'image/png', pages: [1] }), pic = await createImageBitmap(images[0].blob), c = new OffscreenCanvas(pic.width + 160, pic.height + 160), g = c.getContext('2d'); g.fillStyle = '#6d6a63'; g.fillRect(0, 0, c.width, c.height); g.translate(c.width / 2, c.height / 2); g.rotate(turn * Math.PI / 180); g.filter = 'contrast(.86) brightness(.96)'; g.drawImage(pic, -pic.width / 2, -pic.height / 2); const out = new Uint8Array(await (await c.convertToBlob({ type: 'image/jpeg', quality: 0.8 })).arrayBuffer()); let s = ''; for (let i = 0; i < out.length; i += 8192) s += String.fromCharCode(...out.subarray(i, i + 8192)); return btoa(s); }, [Buffer.from(pdf).toString('base64'), scale, turn]).then((s) => Buffer.from(s, 'base64')),
    // Puts documents straight into the library, for cases that are about something later.
    seed: (docs) => page.evaluate(async (list) => { const app = window.docodileInvoices, M = await import('./invoice-model.js'), out = []; for (const d of list) { const day = new Date(); day.setDate(day.getDate() + (d.days || 0)); const { state = 'sent', days, lines = [['Work', 1, 100]], to = 'Customer', ...rest } = d, base = M.emptyInvoice(day); const inv = M.normalize({ ...base, terms: 'net14', number: app.lib.freeNumber(d.kind || 'invoice'), ...rest, to: { ...base.to, name: to }, lines: lines.map(([description, quantity, rate]) => ({ ...M.emptyLine(), description, quantity, rate })) }); if (inv.terms !== 'custom') inv.due = M.dueFor(inv); out.push((await app.lib.saveDoc({ invoice: inv, state, sent: state === 'draft' ? '' : inv.date })).id); } app.refresh(); return out; }, docs),
    shot: (name) => SHOTS ? page.screenshot({ path: join(SHOTS, name + '.png') }) : null,
  };
  if (open) await t.start();
  return t;
}

const results = [], queue = cases.map((c, i) => [c, i]);
async function worker() {
  while (queue.length) {
    const [c, i] = queue.shift(), began = Date.now(), made = [];
    let why = '', said = '';
    const track = async (o) => { const t = await make(o); made.push(t); t.context = track; return t; };
    try { const t = await track(c.with || {}); said = await Promise.race([c.run(t), new Promise((_, no) => setTimeout(() => no(new Error('took longer than ' + (c.limit || 60) + ' s')), (c.limit || 60) * 1000))]) || ''; const faults = made.flatMap((x) => x.faults); if (faults.length) why = [...new Set(faults)].slice(0, 3).join(' | '); }
    catch (error) { why = String(error.message || error).split('\n').slice(0, 4).join(' ') + (made.flatMap((x) => x.faults).length ? ' || ' + made.flatMap((x) => x.faults).slice(0, 2).join(' | ') : ''); if (SHOTS) await made[0]?.page.screenshot({ path: join(SHOTS, 'fail-' + i + '.png') }).catch(() => {}); }
    for (const t of made) await t.ctx.close().catch(() => {});
    results[i] = { name: c.name, ok: !why, why, said, ms: Date.now() - began };
    console.log((why ? 'FAIL ' : 'ok   ') + c.name + ' (' + ((Date.now() - began) / 1000).toFixed(1) + ' s)' + (said ? ': ' + said : '') + (why ? '\n     ' + why : ''));
  }
}
const at = Date.now();
await Promise.all([worker(), worker(), worker(), worker()]);
await browser.close();
const bad = results.filter((r) => !r.ok);
console.log('\n' + (results.length - bad.length) + ' of ' + results.length + ' passed in ' + Math.round((Date.now() - at) / 1000) + ' s' + (bad.length ? '. Failed: ' + bad.map((r) => r.name).join('; ') : ''));
process.exit(bad.length ? 1 : 0);
