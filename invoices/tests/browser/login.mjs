// Log in with Google and the copy in Drive. Google's side is played here: its script, the account and the folder.
import assert from 'node:assert/strict';
import { gunzipSync, gzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';

const has = (text, ...words) => { for (const w of words) assert.ok(text.includes(w), 'no “' + w + '” in: ' + text.slice(0, 700)); };
const md5 = (b) => createHash('md5').update(b).digest('hex');
// One person's Drive, shared by every device in a case.
const newDrive = () => ({ email: 'me@oak.example', files: new Map(), writes: 0, reads: 0, big: 0, fail: 0, why: '', down: false, made: 0, open: (d) => JSON.parse(gunzipSync([...d.files.values()][0]).toString()) });
async function google(t, drive, page = t.page) {
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': 'location' };
  await page.route(t.url, async (r) => { const got = await r.fetch(); await r.fulfill({ response: got, body: (await got.text()).replace('name="google-client" content=""', 'name="google-client" content="test-id"') }); });
  await page.route('https://accounts.google.com/gsi/client', (r) => r.fulfill({ contentType: 'text/javascript', body: `window.asked = []; window.next ||= 'ok'; window.google = { accounts: { oauth2: { hasGrantedAllScopes: (got, s) => got.scope.includes(s), initTokenClient: (o) => ({ requestAccessToken: (more) => { window.asked.push({ id: o.client_id, scope: o.scope, hint: o.login_hint || '', ...more }); setTimeout(() => window.next === 'ok' ? o.callback({ access_token: 'key-1', expires_in: 3600, scope: o.scope }) : window.next === 'half' ? o.callback({ access_token: 'key-1', expires_in: 3600, scope: 'email' }) : o.error_callback({ type: window.next }), 20); } }) } } };` }));
  await page.route('https://openidconnect.googleapis.com/**', (r) => r.fulfill({ headers: cors, json: { email: drive.email } }));
  await page.route('https://www.googleapis.com/**', async (r) => {
    const q = r.request(), u = new URL(q.url()), how = q.method(), id = /files\/([^/?]+)/.exec(u.pathname)?.[1], about = (f) => ({ id: f, md5Checksum: md5(drive.files.get(f)) }), say = (json) => r.fulfill({ headers: cors, json });
    if (how === 'OPTIONS') return r.fulfill({ headers: cors });
    if (drive.down) return r.abort();
    if (q.headers().authorization !== 'Bearer key-1') return r.fulfill({ status: 401, headers: cors });
    if (drive.fail) return r.fulfill({ status: drive.fail, headers: cors, body: drive.why });
    const keep = (f, bytes) => { drive.files.set(f, bytes); drive.writes++; return say(about(f)); };
    if (u.pathname.startsWith('/upload/')) {
      if (u.searchParams.get('uploadType') === 'resumable') { drive.big++; return r.fulfill({ headers: { ...cors, location: 'https://www.googleapis.com/put/files/' + (id || 'f' + ++drive.made) } }); }
      const body = q.postDataBuffer(), at = body.indexOf('application/gzip\r\n\r\n') + 20, end = body.lastIndexOf('\r\n--'); return keep(id || 'f' + ++drive.made, Buffer.from(body.subarray(at, end)));
    }
    if (u.pathname.startsWith('/put/')) return keep(id, Buffer.from(q.postDataBuffer()));
    if (how === 'DELETE') { drive.files.delete(id); return r.fulfill({ status: 204, headers: cors }); }
    if (id) { drive.reads++; return r.fulfill({ headers: cors, body: drive.files.get(id) }); }
    assert.equal(u.searchParams.get('spaces'), 'appDataFolder'); return say({ files: [...drive.files.keys()].map(about) });
  });
}
async function device(t, drive, first = false) { const d = first ? t : await t.context({ open: false, allow: [/40[13]|50\d|ERR_/] }); await google(d, drive); await d.start(); await d.page.waitForFunction(() => document.body.dataset.screen === 'home'); return d; }
const sync = (d) => d.page.evaluate(async () => (await import('./drive.js')).sync(window.docodileInvoices, { ask: true }).then((x) => x, (e) => e.message));
const login = async (d) => { await d.go('settings'); await d.tap('Log in with Google'); await d.page.getByText('Last saved to your Google Drive').waitFor(); };
const numbers = (d) => d.lib(() => window.docodileInvoices.lib.list().map((x) => x.invoice.number).sort());
const mine = (d) => d.lib(() => window.docodileInvoices.lib.meta.google ?? null);
const open = { open: false, allow: [/40[13]|50\d|ERR_/] };

export const loginCases = [
  { name: 'Log in, lose the device, log in on another: everything comes back', with: { ...open }, limit: 60, run: async (t) => {
    const drive = newDrive(), a = await device(t, drive, true); assert.equal(await a.page.getByText('Used it before? Log in').count(), 1); assert.equal(await a.lib(() => typeof window.google), 'undefined', 'Google’s script came before it was asked for');
    const [id] = await a.seed([{ to: 'Pine Co', number: 'INV-1', from: { name: 'Oak Ltd' } }, { to: 'Elm', number: 'INV-2', state: 'draft' }]); await a.lib(async () => { const { lib } = window.docodileInvoices; await lib.rememberFrom(lib.list().find((d) => d.invoice.number === 'INV-1').invoice); });
    await a.go('customers'); await a.go('home'); await a.page.getByText('Don’t lose your invoices').scrollIntoViewIfNeeded(); await a.shot('login-home'); await login(a); await a.shot('login-settings');
    assert.equal(drive.files.size, 1); assert.equal(drive.open(drive).docs.length, 2); const [ask] = await a.lib(() => window.asked); assert.deepEqual([ask.id, ask.hint, ask.scope.includes('drive.appdata'), /auth\/drive( |$)/.test(ask.scope)], ['test-id', '', true, false]);
    // A change saves itself, once, and not again when nothing changed.
    await a.lib(async (x) => { const { lib } = window.docodileInvoices, d = lib.docs.get(x); for (const n of ['a', 'b', 'c']) await lib.saveDoc({ ...d, invoice: { ...d.invoice, notes: 'Thanks ' + n } }); }, id); assert.equal((await mine(a)).dirty, true);
    const before = drive.writes; await a.page.waitForFunction(() => window.docodileInvoices.lib.meta.google.dirty === false, null, { timeout: 15000 }); assert.equal(drive.writes, before + 1); assert.equal(drive.open(drive).docs.find((d) => d.id === id).invoice.notes, 'Thanks c'); await sync(a); assert.equal(drive.writes, before + 1); assert.equal(drive.reads, 0);
    const b = await device(t, drive); await b.tap('Used it before? Log in'); await b.page.getByText('Brought in 2 invoices').waitFor(); assert.deepEqual(await numbers(b), ['INV-1', 'INV-2']); has(await b.text(), 'Pine Co');
    assert.equal(await b.lib(() => window.docodileInvoices.lib.meta.business.from.name), 'Oak Ltd'); assert.equal(await b.lib(() => window.docodileInvoices.lib.freeNumber('invoice')), 'INV-3'); assert.equal(await b.lib(() => [...window.docodileInvoices.lib.clients.values()].map((c) => c.name).join()), 'Pine Co');
    const kept = await a.lib(async () => { const all = []; for (const { name } of await indexedDB.databases()) { const db = await new Promise((ok) => { const o = indexedDB.open(name); o.onsuccess = () => ok(o.result); }); for (const s of db.objectStoreNames) all.push(await new Promise((ok) => { const g = db.transaction(s).objectStore(s).getAll(); g.onsuccess = () => ok(g.result); })); db.close(); } return JSON.stringify([all, { ...localStorage }, { ...sessionStorage }]); });
    assert.ok(!kept.includes('key-1'), 'the key was kept'); assert.ok(!(await a.lib(async () => (await import('./log.js')).logText([]))).includes('oak.example'), 'the address is in the log'); assert.ok(!JSON.stringify(drive.open(drive)).includes('me@oak.example'));
  } },
  { name: 'Two devices with one Drive: the newest wins and nothing deleted comes back', with: { ...open }, limit: 60, run: async (t) => {
    const drive = newDrive(), a = await device(t, drive, true), [one, two] = await a.seed([{ to: 'Pine', number: 'INV-1' }, { to: 'Elm', number: 'INV-2' }]); await login(a);
    const b = await device(t, drive); await b.seed([{ to: 'Ash', number: 'INV-9' }]); await login(b); assert.deepEqual(await numbers(b), ['INV-1', 'INV-2', 'INV-9']); await sync(a); assert.deepEqual(await numbers(a), ['INV-1', 'INV-2', 'INV-9']);
    const edit = (d, id, notes) => d.lib(async ([id, notes]) => { const { lib } = window.docodileInvoices, x = lib.docs.get(id); await lib.saveDoc({ ...x, invoice: { ...x.invoice, notes } }); }, [id, notes]), notes = (d, id) => d.lib((x) => window.docodileInvoices.lib.docs.get(x)?.invoice.notes, id);
    // Both change the same one before either saves; one deletes the other invoice.
    await edit(a, one, 'older'); await a.page.waitForTimeout(20); await edit(b, one, 'newer'); await a.lib((x) => window.docodileInvoices.lib.removeDoc(x), two); await sync(b); await sync(a); await sync(b);
    for (const d of [a, b]) { assert.equal(await notes(d, one), 'newer'); assert.deepEqual(await numbers(d), ['INV-1', 'INV-9']); } assert.deepEqual(drive.open(drive).docs.map((d) => d.invoice.number).sort(), ['INV-1', 'INV-9']);
    // Changed on one after it was deleted on the other: the work is kept.
    await a.lib((x) => window.docodileInvoices.lib.removeDoc(x), one); await b.page.waitForTimeout(20); await edit(b, one, 'still needed'); await sync(a); await sync(b); await sync(a); assert.equal(await notes(a, one), 'still needed');
    // Both save at the same moment and one lands on top of the other: nothing is lost, the next round puts it back.
    await edit(a, one, 'from a'); const old = [...drive.files.entries()][0]; await sync(a); drive.files.set(...old); await b.lib(async () => { const { lib } = window.docodileInvoices; await lib.put('items', { description: 'From B', rate: 1 }); }); await sync(b); await sync(a); await sync(b); assert.equal(await notes(b, one), 'from a'); assert.equal(await a.lib(() => window.docodileInvoices.lib.items.size), await b.lib(() => window.docodileInvoices.lib.items.size));
    // Nothing new: no more saving back and forth.
    const w = drive.writes; await sync(b); await sync(a); await sync(b); assert.equal(drive.writes, w);
    // Two first logins at the same moment left two files: both are read and one stays.
    const c = await device(t, drive); await c.seed([{ to: 'Fir', number: 'INV-20' }]); const extra = drive.open(drive); extra.docs = [{ ...extra.docs[0], id: 'zz', invoice: { ...extra.docs[0].invoice, number: 'INV-30' } }]; drive.files.set('other', gzipSync(JSON.stringify(extra)));
    await login(c); assert.equal(drive.files.size, 1); assert.deepEqual(await numbers(c), ['INV-1', 'INV-20', 'INV-30', 'INV-9']);
  } },
  { name: 'Logging in when it goes wrong: turned back, blocked, full, damaged, offline, another account', with: { ...open }, limit: 60, run: async (t) => {
    const drive = newDrive(), a = await device(t, drive, true), { page } = a; await a.seed([{ to: 'Pine', number: 'INV-1' }]); await a.go('settings'); const press = () => a.tap('Log in with Google'), next = (v) => a.lib((x) => { window.next = x; }, v), said = (w) => page.locator('.toast').filter({ hasText: w }).last().waitFor();
    await next('popup_closed'); await press(); await page.waitForFunction(() => window.asked?.length === 1); await page.waitForTimeout(200); assert.equal(await page.locator('.toast-bad').count(), 0); assert.equal(await mine(a), null);
    await next('popup_failed_to_open'); await press(); await said('blocked Google’s window'); await next('half'); await press(); await said('tick the box'); assert.equal(drive.files.size, 0); await next('ok');
    // A copy that can't be read, or that a newer app made, is never written over.
    for (const [bytes, words] of [[Buffer.from('rubbish'), 'can’t be read'], [gzipSync(JSON.stringify({ docodileInvoicesBackup: 2, docs: [] })), 'newer version'], [gzipSync('[]'), 'can’t be read']]) { drive.files.set('f1', bytes); await a.lib(() => document.querySelectorAll('.toast').forEach((t) => t.remove())); await press(); await said(words); assert.equal(drive.files.get('f1'), bytes); assert.equal(await mine(a), null); } drive.files.clear();
    await login(a); const words = async (w) => { await page.waitForFunction((x) => document.querySelector('#main').innerText.includes(x), w); has(await a.text(), 'safe on this device'); };
    const change = () => a.lib(async () => { const { lib } = window.docodileInvoices; await lib.saveDoc(lib.list()[0]); });
    await change(); drive.fail = 403; drive.why = '{"error":{"errors":[{"reason":"storageQuotaExceeded"}]}}'; has(await sync(a), 'Drive is full'); await words('Drive is full'); assert.equal((await mine(a)).dirty, true); drive.fail = 503; has(await sync(a), 'has a problem'); drive.fail = 0; drive.down = true; has(await sync(a), 'didn’t answer'); drive.down = false; assert.equal((await sync(a)).docs, 0); assert.equal((await mine(a)).dirty, false);
    drive.fail = 401; has(await sync(a), 'log in again'); drive.fail = 0; drive.email = 'someone@else.example'; has(await sync(a), 'another Google account'); assert.equal((await mine(a)).email, 'me@oak.example'); drive.email = 'me@oak.example'; assert.equal((await a.lib(() => window.asked)).at(-1).hint, 'me@oak.example');
    // After a restart the web needs one press, and says so.
    await change(); await page.waitForTimeout(100); await page.reload(); await page.waitForFunction(() => document.body.dataset.screen === 'settings'); has(await a.text(), 'Press “Save now”'); await a.go('home'); has(await a.text(), 'Save your last changes'); await a.tap('Save'); await said('Everything is in your Google Drive'); assert.ok(!(await a.text()).includes('Save your last changes'));
  } },
  { name: 'Log out, delete the copy, delete everything, and a copy with many photos', with: { ...open }, limit: 90, run: async (t) => {
    const drive = newDrive(), a = await device(t, drive, true), { page } = a; const [id] = await a.seed([{ to: 'Pine', number: 'INV-1' }]);
    await a.lib(async (x) => { const { lib } = window.docodileInvoices, d = lib.docs.get(x), photos = []; for (let i = 0; i < 8; i++) { const bytes = new Uint8Array(1_050_000); for (let j = 0; j < bytes.length; j += 65536) crypto.getRandomValues(bytes.subarray(j, j + 65536)); let s = ''; for (let j = 0; j < bytes.length; j += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(j, j + 0x8000)); photos.push({ id: 'p' + i, data: 'data:image/jpeg;base64,' + btoa(s), width: 900, height: 600, note: 'P' + i }); } await lib.saveDoc({ ...d, invoice: { ...d.invoice, photos } }); }, id);
    const size = await a.lib((x) => JSON.stringify(window.docodileInvoices.lib.docs.get(x)).length, id); await login(a); assert.ok(size > 9e6, size); assert.equal(drive.big, 1, 'a big copy goes in the way Google asks for'); assert.equal(JSON.stringify(drive.open(drive).docs[0]).length, size);
    await a.tap('Log out'); await page.getByText('Logged out.').waitFor(); assert.equal(await mine(a), null); assert.deepEqual(await numbers(a), ['INV-1']); assert.equal(drive.files.size, 1); const w = drive.writes; await a.lib(async () => { const { lib } = window.docodileInvoices; await lib.saveDoc(lib.list()[0]); }); await page.waitForTimeout(300); assert.equal(drive.writes, w);
    await login(a); await a.tap('Delete everything'); has(await page.locator('dialog[open]').innerText(), 'the copy in your Google Drive stays'); await a.tap('Delete it all'); await page.waitForFunction(() => window.docodileInvoices.lib.docs.size === 0 && document.body.dataset.screen === 'home'); assert.equal(await mine(a) ?? null, null); assert.equal(drive.open(drive).docs.length, 1);
    await a.tap('Used it before? Log in'); await page.getByText('Brought in 1 invoice ').waitFor(); await a.go('settings'); await a.tap('Delete the copy'); await a.tap('Delete the copy', page.locator('dialog[open]')); await page.getByText('The copy in your Google Drive is gone.').waitFor(); assert.equal(drive.files.size, 0); assert.deepEqual(await numbers(a), ['INV-1']);
    return Math.round(size / 1e6) + ' MB';
  } },
  { name: 'Without a Google client nothing about logging in shows', run: async (t) => { await t.seed([{ to: 'A' }, { to: 'B' }, { to: 'C' }]); await t.go('settings'); assert.ok(!/Google|Log in/.test(await t.text())); await t.go('home'); assert.ok(!/Google|Log in/.test(await t.text())); } },
];
