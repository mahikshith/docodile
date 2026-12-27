// Tries the app's pages (www/) in Chromium with the phone's side faked: files, share sheet, reminders,
// and bills shared from another app. The real phone parts (Android's own windows) need a phone.
//   npm run check [-- folder for screenshots]
import http from 'node:http';
import assert from 'node:assert/strict';
import { readFile, mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { notices, MOST } from '../web/notices.js';

const WWW = fileURLToPath(new URL('../www/', import.meta.url)), shots = process.argv[2];
if (shots) await mkdir(shots, { recursive: true });
const { chromium } = createRequire(import.meta.url)('playwright');
const TYPES = { html: 'text/html', js: 'text/javascript', mjs: 'text/javascript', css: 'text/css', json: 'application/json', svg: 'image/svg+xml', png: 'image/png', woff2: 'font/woff2', wasm: 'application/wasm' };
const server = http.createServer(async (q, r) => { try { const path = decodeURIComponent(new URL(q.url, 'http://x').pathname).replace(/\/$/, '/index.html'); r.writeHead(200, { 'content-type': TYPES[path.split('.').pop()] || 'application/octet-stream' }); r.end(await readFile(WWW + path)); } catch { r.writeHead(404); r.end(); } });
await new Promise((ok) => server.listen(0, ok));
const url = 'http://localhost:' + server.address().port + '/';

function fake({ full = false, deny = false } = {}) {
  const files = new Map(), on = {}, gone = () => { throw new Error('File does not exist'); }, key = (o) => o.directory + ':' + o.path;
  window.__phone = { files, on, shares: [], mails: [], held: [], bars: [], shared: [], asks: [] };
  window.Capacitor = { isNativePlatform: () => true, convertFileSrc: (u) => u.replace('file://', location.origin + '/_file_'), Plugins: {
    Filesystem: {
      stat: async (o) => files.has(key(o)) ? {} : gone(), rmdir: async (o) => { for (const k of files.keys()) if (k.startsWith(key(o) + '/')) files.delete(k); },
      writeFile: async (o) => { if (full) throw new Error('No space left on device'); files.set(key(o), o.data); }, appendFile: async (o) => { files.set(key(o), files.get(key(o)) + o.data); }, getUri: async (o) => ({ uri: 'file:///' + key(o) }) },
    Share: { share: async (o) => { window.__phone.shares.push(o); if (window.__phone.cancel) throw new Error('Share canceled'); } },
    LocalNotifications: { requestPermissions: async () => ({ display: deny ? 'denied' : 'granted' }), getPending: async () => ({ notifications: window.__phone.held.map(({ id }) => ({ id })) }), cancel: async (o) => { const ids = o.notifications.map((n) => n.id); window.__phone.held = window.__phone.held.filter((n) => !ids.includes(n.id)); }, schedule: async (o) => { window.__phone.held.push(...o.notifications); }, addListener: (name, run) => { on[name] = run; } },
    Mail: { compose: async (o) => { if (window.__phone.noMail) throw Object.assign(new Error('No mail app'), { code: 'NO_APP' }); window.__phone.mails.push(o); } },
    Google: { forget: async () => {}, authorize: async (o) => { window.__phone.asks.push(o); const how = window.__phone.google; if (how) throw Object.assign(new Error('no'), { code: how }); return window.__phone.mustAsk && !o.ask ? {} : { token: 'key-1' }; } },
    SystemBars: { setStyle: async (o) => { window.__phone.bars.push(o.style); } },
    SharedFiles: { getShared: async () => ({ files: window.__phone.shared, skipped: 0 }), addListener: (name, run) => { on[name] = run; }, clear: async () => {} },
  } };
}
const browser = await chromium.launch();
let passed = 0; const failed = [];
async function check(name, run, options = {}) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, locale: 'en-US' }), page = await context.newPage(), faults = [];
  page.on('pageerror', (e) => faults.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') faults.push(m.text()); });
  await page.addInitScript(fake, options); await page.addInitScript(() => localStorage.setItem('docodile-invoices-tour', JSON.stringify({ off: true, seen: [] })));
  try {
    await page.goto(url); await page.waitForFunction(() => document.body.dataset.screen === 'home');
    await run(page); assert.deepEqual(faults, []); passed++; console.log('ok   ' + name);
  } catch (error) { failed.push(name); console.log('FAIL ' + name + '\n     ' + (error.stack || error).toString().split('\n').slice(0, 6).join('\n     ') + (faults.length ? '\n     page: ' + faults.join(' | ') : '')); if (shots) await page.screenshot({ path: shots + '/fail.png' }); }
  await context.close();
}
const day = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
// An invoice in the library, as the maker saves it.
const add = (page, invoice, state = 'sent') => page.evaluate(async ([invoice, state]) => { const app = window.docodileInvoices, { emptyInvoice, emptyLine, normalize } = await import('./invoice-model.js'); const base = emptyInvoice(new Date()); const doc = await app.lib.saveDoc({ invoice: normalize({ ...base, number: 'INV-7', to: { ...base.to, name: 'Pine Co', email: 'pay@pine.example' }, from: { ...base.from, name: 'Oak Ltd' }, lines: [{ ...emptyLine(), description: 'Work', quantity: 1, rate: 120 }], ...invoice }), state }); return doc.id; }, [invoice, state]);
const go = async (page, to, screen) => { await page.evaluate((to) => window.docodileInvoices.go(to), to); await page.waitForFunction((s) => document.body.dataset.screen === s, screen); };
const press = (page, name) => page.getByRole('button', { name, exact: true }).last().click();
const head = (page, k) => page.evaluate((k) => { const data = window.__phone.files.get(k); return data ? atob(data.slice(0, 8)).slice(0, 5) : null; }, k);
const names = (page) => page.evaluate(() => [...window.__phone.files.keys()]);

// ---------- The reminder list itself ----------
{
  const now = new Date(2026, 4, 10, 12, 0), list = notices({ invoices: [{ id: 'a', number: '7', client: 'Pine', due: '2026-05-20' }, { id: 'b', number: '8', client: '', due: '2026-05-05' }, { id: 'c', number: '9', client: 'Oak', due: '' }, { id: 'd', number: '10', client: 'Elm', due: '2026-05-10' }], repeats: [{ client: 'Fir', next: '2026-05-11' }] }, now);
  assert.deepEqual(list.map((n) => [n.id, n.go, n.when.getDate(), n.when.getHours()]), [[1, 'home', 11, 9], [2, 'edit/b', 12, 9], [3, 'edit/d', 17, 9], [4, 'edit/a', 20, 9], [5, 'edit/a', 27, 9]]);
  assert.equal(notices({ invoices: Array.from({ length: 500 }, (_, i) => ({ id: String(i), number: String(i), client: '', due: '2026-06-01' })) }, now).length, MOST);
}

// Settings, with one of its rows opened.
const setting = async (page, name) => { await go(page, 'settings', 'settings'); await page.locator('.fold-row').filter({ has: page.locator('.fold-name', { hasText: name }) }).locator('summary').click(); };
await check('Saves the PDF in Documents, and a second one beside it', async (page) => {
  const id = await add(page, {}); await go(page, 'edit/' + id, 'edit');
  for (let i = 0; i < 2; i++) { await press(page, 'Save or send'); await page.locator('.save-tile').filter({ hasText: 'PDF' }).click(); await page.getByText('Saved in Documents, Docodile Invoices.').first().waitFor(); await page.locator('dialog[open]').waitFor({ state: 'detached' }); }
  const kept = await names(page); assert.equal(kept.length, 2); assert.match(kept[1], /^DOCUMENTS:Docodile Invoices\/.* \(2\)\.pdf$/); assert.equal(await head(page, kept[0]), '%PDF-');
  if (shots) await page.screenshot({ path: shots + '/saved.png' });
  await page.locator('.toast').getByRole('button', { name: 'Share' }).last().click();
  assert.match((await page.evaluate(() => window.__phone.shares[0].files[0])), /Docodile Invoices/);
});
await check('Emails with the address, the words and the PDF in place; without a mail app the share sheet opens', async (page) => {
  const id = await add(page, {}, 'draft'), sheet = page.locator('dialog[aria-label="Email it"]'), state = () => page.evaluate((id) => window.docodileInvoices.lib.docs.get(id).state, id); await go(page, 'edit/' + id, 'edit');
  await page.evaluate(() => { window.__phone.cancel = true; window.__phone.noMail = true; }); await press(page, 'Save or send');
  assert.equal(await page.getByRole('button', { name: 'Print', exact: true }).count(), 0); await page.waitForTimeout(400);
  if (shots) await page.screenshot({ path: shots + '/send.png' });
  await page.getByRole('button', { name: /^Email it/ }).click(); await sheet.waitFor(); await page.waitForTimeout(400); assert.equal(await sheet.locator('select').count(), 0); if (shots) await page.screenshot({ path: shots + '/email.png' });
  await press(page, 'Open my email'); await page.waitForFunction(() => window.__phone.shares.length === 1); await page.waitForTimeout(300);
  assert.equal(await page.locator('.note-bad').count(), 0); assert.equal(await state(), 'draft');
  await page.evaluate(() => { window.__phone.noMail = false; }); await press(page, 'Open my email'); await page.waitForFunction(() => window.__phone.mails.length === 1);
  const [sent] = await page.evaluate(() => window.__phone.mails); assert.deepEqual(sent.to, ['pay@pine.example']); assert.match(sent.subject, /INV-7/); assert.match(sent.body, /Pine Co/); assert.match(sent.uri, /CACHE:send\/.*\.pdf$/); assert.equal(await head(page, sent.uri.replace('file:///', '')), '%PDF-');
  await sheet.waitFor({ state: 'detached' }); await page.waitForFunction((id) => window.docodileInvoices.lib.docs.get(id).state === 'sent', id);
});
await check('Sends by message with the PDF and the words', async (page) => {
  const id = await add(page, {}, 'draft'); await go(page, 'edit/' + id, 'edit'); await press(page, 'Save or send'); await page.getByRole('button', { name: /^Message it/ }).click(); await page.waitForFunction(() => window.__phone.shares.length === 1);
  const sent = await page.evaluate(() => window.__phone.shares[0]); assert.match(sent.text, /Pine Co/); assert.match(sent.files[0], /CACHE:send\/.*\.pdf$/);
});
await check('A full phone says so, and a backup that failed is not counted', async (page) => {
  await add(page, {}); await setting(page, 'Backup'); await press(page, 'Save a backup');
  await page.getByText('Couldn’t save it.').waitFor(); assert.equal(await page.evaluate(() => window.docodileInvoices.lib.meta.prefs?.backedUp || ''), '');
}, { full: true });
await check('Reminders: on, moved when an invoice is paid, off, and a tap opens the invoice', async (page) => {
  const id = await add(page, { terms: 'custom', due: day(5) }); await add(page, { number: 'INV-8', terms: 'custom', due: day(3) }, 'draft'); await setting(page, 'Reminders');
  assert.equal(await page.getByText('Use it offline').count(), 0); assert.equal(await page.evaluate(() => window.__phone.held.length), 0);
  await page.getByText('Tell me when an invoice is due').click(); await page.waitForFunction(() => window.__phone.held.length === 2);
  if (shots) { await page.getByText('Tell me when an invoice is due').scrollIntoViewIfNeeded(); await page.screenshot({ path: shots + '/reminders.png' }); }
  const [first] = await page.evaluate(() => window.__phone.held); assert.match(first.title, /INV-7 is due today/); assert.equal(first.isExactNotification, false);
  await page.evaluate((go) => window.__phone.on.localNotificationActionPerformed({ notification: { extra: { go } } }), 'edit/' + id); await page.waitForFunction(() => document.body.dataset.screen === 'edit');
  await page.evaluate(async (id) => { const { lib } = window.docodileInvoices, doc = lib.docs.get(id); await lib.saveDoc({ ...doc, invoice: { ...doc.invoice, payments: [{ date: doc.invoice.date, amount: 120, note: '' }] } }); }, id);
  await page.waitForFunction(() => window.__phone.held.length === 0);
  await page.evaluate(() => window.__phone.on.localNotificationActionPerformed({ notification: { extra: { go: 'edit/gone' } } })); await page.waitForFunction(() => document.body.dataset.screen === 'home');
});
await check('A phone that blocks reminders leaves the switch off', async (page) => {
  await setting(page, 'Reminders'); await page.getByText('Tell me when an invoice is due').click(); await page.getByText('Your phone blocks messages').waitFor();
  assert.equal(await page.getByRole('checkbox', { name: 'Tell me when an invoice is due' }).isChecked(), false);
}, { deny: true });
await check('The back button closes a sheet, steps back, and leaves from Home', async (page) => {
  const back = () => page.evaluate(() => window.docodilePhone.back());
  assert.equal(await back(), 'leave'); await go(page, 'invoices', 'invoices'); await press(page, 'More'); await page.locator('dialog[open]').waitFor();
  assert.equal(await back(), 'done'); await page.locator('dialog[open]').waitFor({ state: 'detached' }); assert.equal(await back(), 'back');
});
await check('A PDF bill shared from another app opens in the reader', async (page) => {
  const pdf = await page.evaluate(async () => { const { invoicePdf } = await import('./invoice-pdf.js'), libs = await import('./libs.js'), { sampleInvoice } = await import('./invoice-model.js'); return [...(await invoicePdf(sampleInvoice(new Date()), libs)).bytes]; });
  await page.route('**/_file_/**', (route) => route.fulfill({ body: Buffer.from(pdf), contentType: 'application/pdf' }));
  await page.evaluate(() => window.__phone.on.shared({ files: [{ name: 'bill.pdf', type: 'application/pdf', path: '/cache/shared/1' }], skipped: 0 }));
  await page.waitForFunction(() => document.body.dataset.screen === 'read'); await page.waitForFunction(() => window.docodileInvoices.reads.length === 1, null, { timeout: 60_000 });
  assert.ok(await page.evaluate(() => window.docodileInvoices.reads[0].fields.total > 0));
  await page.evaluate(() => window.__phone.on.shared({ files: [], skipped: 1 })); await page.getByText('Couldn’t open that file.').waitFor();
});
await check('Logs in with the phone’s own Google account, and saves again without a press', async (page) => {
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }; let file = null, saves = 0;
  await page.route('https://openidconnect.googleapis.com/**', (r) => r.fulfill({ headers: cors, json: { email: 'me@oak.example' } }));
  await page.route('https://www.googleapis.com/**', (r) => { const q = r.request(), about = () => ({ id: 'f1', md5Checksum: 'm' + saves }); if (q.method() === 'OPTIONS') return r.fulfill({ headers: cors }); if (q.url().includes('/upload/')) { file = q.postDataBuffer(); saves++; return r.fulfill({ headers: cors, json: about() }); } return r.fulfill({ headers: cors, json: { files: file ? [about()] : [] } }); });
  await page.route(url, async (r) => { const got = await r.fetch(); await r.fulfill({ response: got, body: (await got.text()).replace('name="google-client" content=""', 'name="google-client" content="test-id"') }); });
  await page.reload(); await page.waitForFunction(() => document.body.dataset.screen === 'home'); await add(page, {}); await setting(page, 'Google account');
  const how = (code) => page.evaluate((code) => { window.__phone.google = code; }, code), login = () => press(page, 'Log in with Google');
  await how('CLOSED'); await login(); await page.waitForFunction(() => window.__phone.asks.length === 1); await how('NOT_SET_UP'); await login(); await page.getByText('isn’t registered with Google yet').waitFor(); assert.equal(saves, 0);
  await how(''); await login(); await page.getByText('Last saved to your Google Drive').waitFor(); assert.equal(saves, 1); if (shots) { await page.getByText('me@oak.example').scrollIntoViewIfNeeded(); await page.screenshot({ path: shots + '/login.png' }); }
  // The app is closed and opened again: the phone renews the key by itself.
  await page.reload(); await page.waitForFunction(() => document.body.dataset.screen === 'settings'); await add(page, { number: 'INV-8' }); await page.waitForFunction(() => window.docodileInvoices.lib.meta.google.dirty === false, null, { timeout: 15000 }); assert.equal(saves, 2);
  assert.ok((await page.evaluate(() => window.__phone.asks)).every((o) => !o.ask && o.email === 'me@oak.example')); assert.equal(await page.evaluate(() => typeof window.google), 'undefined'); assert.ok(!(await page.locator('#main').innerText()).includes('Press “Save now”'));
});
await check('Night and day keep the clock readable', async (page) => {
  assert.equal(await page.evaluate(() => window.__phone.bars.at(-1)), 'DARK'); await page.evaluate(() => window.docodileLook.set({ mode: 'day' })); await page.waitForFunction(() => window.__phone.bars.at(-1) === 'LIGHT');
});
await browser.close(); server.close();
console.log('\n' + passed + ' of ' + (passed + failed.length) + ' passed'); process.exit(failed.length ? 1 : 0);
