// Photos, pay codes, fields of your own, time and costs, and the sales files, the way a person uses them.
import assert from 'node:assert/strict';
import { unzipSync } from '../../../website/dist/vendor/fflate.mjs';

const has = (text, ...words) => { for (const w of words) assert.ok(text.includes(w), 'no “' + w + '” in: ' + text.slice(0, 700)); };
const picture = (t, w, h, color) => t.page.evaluate(([w, h, color]) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.fillStyle = color; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.fillRect(w / 4, h / 4, w / 2, h / 2); return c.toDataURL('image/jpeg', .8).split(',')[1]; }, [w, h, color]).then((b) => Buffer.from(b, 'base64'));
const addTime = async (t, { client, what, long, rate }) => { await t.tap('Add time'); const d = t.page.locator('dialog[open]'); await d.locator('[data-k=client]').fill(client); await d.locator('[data-k=what]').fill(what); await d.locator('[data-k=long]').fill(long); if (rate) await d.locator('[data-k=rate]').fill(rate); await t.tap('Save', d); await d.waitFor({ state: 'detached' }); };

// Where a link would lead, instead of leaving for a mail site.
const links = (t) => t.lib(() => { window.went = []; const real = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function () { if (this.download) return real.call(this); window.went.push(this.href); }; });

export const extras = [
  { name: 'Email an invoice: type an address, the rest is written, and it is remembered', with: { width: 1280, height: 860 }, run: async (t) => {
    const { page } = t, [id] = await t.seed([{ to: 'Pine & Co', state: 'draft', number: 'INV-7', from: { name: 'Oak Ltd' }, lines: [['Work', 1, 120]] }]); await links(t); await t.go('edit/' + id);
    await t.tap('Save or send'); await t.shot('send-1'); await t.tap(/^Email it/); const d = page.locator('dialog[aria-label="Email it"]'); await d.waitFor(); assert.equal(await d.getByText('sent from here').count(), 0); const go = () => d.getByRole('button', { name: 'Open my email' }).click(); await d.waitFor(); await page.waitForTimeout(400); await t.shot('send-2');
    await d.locator('[data-k="mail.to"]').fill('Nobody'); await go(); has(await d.innerText(), 'isn’t an email address'); assert.deepEqual(await t.lib(() => window.went), []);
    await d.locator('[data-k="mail.to"]').fill('pay@pine.example'); const f = await t.file(go); assert.equal(f.name, 'Invoice INV-7.pdf'); assert.equal(f.bytes.subarray(0, 5).toString(), '%PDF-'); await d.waitFor({ state: 'detached' });
    const u = new URL((await t.lib(() => window.went))[0]); assert.equal(u.host, 'mail.google.com'); assert.equal(u.searchParams.get('to'), 'pay@pine.example'); assert.equal(u.searchParams.get('su'), 'Invoice INV-7 from Oak Ltd'); has(u.searchParams.get('body'), 'Hello Pine & Co', '$120.00');
    await page.waitForFunction((x) => window.docodileInvoices.lib.docs.get(x).state === 'sent', id);
    // The next one for them has the address, and a customer's name works as one. The mail site stays picked.
    const [next] = await t.seed([{ to: 'Pine & Co', state: 'draft' }]); await t.go('edit/' + next); await t.tap('Save or send'); await t.tap(/^Email it/); await d.waitFor(); assert.equal(await d.locator('[data-k="mail.to"]').inputValue(), 'pay@pine.example');
    await d.locator('[data-k="mail.to"]').fill('pine & co'); await d.locator('[data-k="mail.via"]').selectOption('outlook'); await t.file(go); await d.waitFor({ state: 'detached' }); const o = new URL((await t.lib(() => window.went))[1]); assert.equal(o.host, 'outlook.live.com'); assert.equal(o.searchParams.get('to'), 'pay@pine.example');
    await page.reload(); await page.locator('.nav-tab').first().waitFor({ state: 'attached' }); assert.equal(await t.lib(() => window.docodileInvoices.lib.meta.prefs.mailer), 'outlook');
  } },
  { name: 'Connect Gmail and send with the PDF attached; refused, blocked, dropped and expired', limit: 90, with: { width: 1280, height: 860, open: false, allow: [/40[13]|ERR_FAILED/] }, run: async (t) => {
    const { page } = t, sent = []; let answer = 200, drop = false;
    // Google's side, played here: its script, who signed in, and Gmail's answer.
    await page.route(t.url, async (r) => { const got = await r.fetch(); await r.fulfill({ response: got, body: (await got.text()).replace('name="google-client" content=""', 'name="google-client" content="test-id"') }); });
    await page.route('https://accounts.google.com/gsi/client', (r) => r.fulfill({ contentType: 'text/javascript', body: `window.asked = []; window.next = 'ok'; window.google = { accounts: { oauth2: { hasGrantedAllScopes: (got, s) => got.scope.includes(s), revoke: (k) => { window.revoked = k; }, initTokenClient: (o) => ({ requestAccessToken: (more) => { window.asked.push({ id: o.client_id, scope: o.scope, hint: o.login_hint || '', ...more }); setTimeout(() => window.next === 'ok' ? o.callback({ access_token: 'key-' + window.asked.length, expires_in: 3600, scope: o.scope }) : window.next === 'half' ? o.callback({ access_token: 'k', expires_in: 3600, scope: 'email' }) : o.error_callback({ type: window.next }), 20); } }) } } };` }));
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization,content-type' };
    await page.route('https://openidconnect.googleapis.com/**', (r) => r.fulfill({ headers: cors, json: { email: 'me@oak.example' } }));
    await page.route('https://gmail.googleapis.com/**', (r) => { if (r.request().method() === 'OPTIONS') return r.fulfill({ headers: cors }); if (drop) return r.abort(); if (answer === 200) sent.push({ key: r.request().headers().authorization, raw: r.request().postDataBuffer()?.toString('latin1') || '' }); return r.fulfill({ status: answer, headers: cors, json: {} }); });
    await t.start(); const [id] = await t.seed([{ to: 'Zoë Café', state: 'draft', number: 'INV-7', from: { name: 'Oak Ltd' } }]); await t.go('edit/' + id); await t.tap('Save or send'); await t.tap(/^Email it/);
    const d = page.locator('dialog[aria-label="Email it"]'), tap = (name) => d.getByRole('button', { name, exact: true }).click(), state = () => t.lib((x) => window.docodileInvoices.lib.docs.get(x).state, id); await d.waitFor(); await page.waitForTimeout(300); await t.shot('gmail-1');
    assert.equal(await t.lib(() => typeof window.google), 'undefined', 'Google’s script came before it was asked for');
    await t.lib(() => { window.addEventListener('securitypolicyviolation', (e) => { window.csp = e.blockedURI; }); }); await tap('Connect Gmail'); await d.getByRole('button', { name: 'Send', exact: true }).waitFor(); has(await d.innerText(), 'Goes from me@oak.example'); await t.shot('gmail-2'); assert.equal(await t.lib(() => window.csp), undefined);
    const [ask] = await t.lib(() => window.asked); assert.deepEqual([ask.id, ask.hint], ['test-id', '']); assert.ok(ask.scope.endsWith('/gmail.send') && !ask.scope.includes('readonly'));
    await tap('Send'); has(await d.innerText(), 'Type who it goes to first'); await d.locator('[data-k="mail.to"]').fill('pay@pine.example');
    answer = 403; await tap('Send'); await d.getByText('Gmail refused it').waitFor(); drop = true; await tap('Send'); await d.getByText('Look in Gmail under Sent').waitFor(); drop = false; assert.equal(await state(), 'draft');
    answer = 401; await tap('Send'); await d.getByText('sign in again').waitFor(); answer = 200; await t.lib(() => { window.next = 'popup_failed_to_open'; }); await tap('Send'); await d.getByText('blocked Google’s window').waitFor();
    await t.lib(() => { window.next = 'half'; }); await tap('Send'); await d.getByText('tick “Send email on your behalf”').waitFor(); await t.lib(() => { window.next = 'popup_closed'; }); await tap('Send'); await page.waitForTimeout(200); assert.equal(await d.locator('.note-bad').count(), 0); assert.equal(sent.length, 0);
    await t.lib(() => { window.next = 'ok'; }); let files = 0; page.on('download', () => files++); await tap('Send'); await d.waitFor({ state: 'detached' }); assert.equal(sent.length, 1); assert.equal(files, 0); assert.equal((await t.lib(() => window.asked)).at(-1).hint, 'me@oak.example');
    has(sent[0].raw, 'To: pay@pine.example', 'From: "Oak Ltd" <me@oak.example>', 'filename="Invoice INV-7.pdf"', Buffer.from('%PDF-1').toString('base64').slice(0, 6)); await page.waitForFunction((x) => window.docodileInvoices.lib.docs.get(x).state === 'sent', id);
    const kept = await t.lib(async () => JSON.stringify([window.docodileInvoices.lib.backup(), { ...localStorage }, (await import('./log.js')).logText([])])); assert.ok(!/key-\d/.test(kept), 'the key was kept somewhere'); assert.ok(!(await t.lib(async () => (await import('./log.js')).logText([]))).includes('@'), 'an address is in the log');
    await t.go('settings'); has(await t.text(), 'go from me@oak.example', 'except what you send with Gmail'); await t.tap('Disconnect'); await page.waitForFunction(() => window.revoked && !document.querySelector('#main').innerText.includes('me@oak.example')); assert.equal(await t.lib(() => window.docodileInvoices.lib.meta.prefs.gmail), '');
  } },
  { name: 'Email a statement and a reminder', with: { width: 1280, height: 860 }, run: async (t) => {
    const { page } = t, [id] = await t.seed([{ to: 'Ash Ltd', days: -60, number: 'INV-3' }]); await links(t); await t.lib(() => window.docodileInvoices.lib.put('clients', { name: 'Ash Ltd', address: '', email: 'ash@x.example', phone: '', taxId: '', note: '' }));
    await t.go('customer/Ash%20Ltd'); await t.tap('Email it'); const d = page.locator('dialog[aria-label="Email it"]'); await d.waitFor(); assert.equal(await d.locator('[data-k="mail.to"]').inputValue(), 'ash@x.example');
    const f = await t.file(() => d.getByRole('button', { name: 'Open my email' }).click()); assert.match(f.name, /^Statement Ash Ltd .*\.pdf$/); await d.waitFor({ state: 'detached' }); has(new URL((await t.lib(() => window.went))[0]).searchParams.get('body'), 'The balance due is $100.00');
    await t.go('edit/' + id); await t.tap('Ask for it'); await t.tap('Email', page.locator('dialog[open]')); await page.waitForFunction(() => window.went.length === 2); const u = new URL((await t.lib(() => window.went))[1]); assert.equal(u.host, 'mail.google.com'); assert.equal(u.searchParams.get('to'), 'ash@x.example'); has(u.searchParams.get('body'), 'INV-3');
  } },
  { name: 'Message an invoice: the share sheet gets the PDF and the words, WhatsApp gets the words without one', run: async (t) => {
    const { page } = t, [a, b] = await t.seed([{ to: 'Elm', state: 'draft', number: 'INV-8' }, { to: 'Fir', state: 'draft', number: 'INV-9' }]); await links(t);
    await t.lib(() => { navigator.canShare = () => true; navigator.share = async (o) => { if (window.no) throw new DOMException('no', 'AbortError'); window.shared = { name: o.files[0].name, type: o.files[0].type, text: o.text }; }; window.no = true; });
    await t.go('edit/' + a); await t.tap('Save or send'); await t.tap(/^Message it/); await page.waitForTimeout(1500); assert.equal(await page.locator('.note-bad').count(), 0); assert.equal(await t.lib((x) => window.docodileInvoices.lib.docs.get(x).state, a), 'draft');
    await t.lib(() => { window.no = false; }); await t.tap(/^Message it/); await page.waitForFunction(() => window.shared); const s = await t.lib(() => window.shared); assert.deepEqual([s.name, s.type], ['Invoice INV-8.pdf', 'application/pdf']); has(s.text, 'Hello Elm', 'INV-8');
    await t.lib(() => { navigator.canShare = () => false; }); await page.locator('dialog[open]').waitFor({ state: 'detached' }); await t.go('edit/' + b); await t.tap('Save or send'); const f = await t.file(() => t.tap(/^Message it/)); assert.equal(f.name, 'Invoice INV-9.pdf'); await page.waitForFunction(() => window.went.length === 1);
    const u = new URL((await t.lib(() => window.went))[0]); assert.equal(u.host, 'wa.me'); has(u.searchParams.get('text'), 'Hello Fir', 'INV-9');
  } },
  { name: 'Photos on an invoice: in the PDF, in Word, after a reload', limit: 90, run: async (t) => {
    const { page } = t, [id] = await t.seed([{ to: 'Bakery', lines: [['Repair', 1, 100]], from: { name: 'Rowan' } }]); await t.go('edit/' + id); await t.open('photos');
    const [c] = await Promise.all([page.waitForEvent('filechooser'), t.tap('Add photos')]);
    await c.setFiles([{ name: 'wide.jpg', mimeType: 'image/jpeg', buffer: await picture(t, 4000, 1200, '#145') }, { name: 'tall.jpg', mimeType: 'image/jpeg', buffer: await picture(t, 900, 3000, '#514') }, { name: 'broken.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('no picture') }]);
    await page.locator('.photorow').nth(1).waitFor(); assert.equal(await page.locator('.photorow').count(), 2); await t.type('ph.0', 'Before'); await t.type('ph.1', 'After'); await page.waitForTimeout(4500); await page.locator('.photorow').first().evaluate((n) => n.scrollIntoView({ block: 'center' })); await page.waitForTimeout(300); await t.shot('extra-photos');
    const pdf = await t.saveAs('PDF'); has(await t.words(pdf.bytes, 'pdf'), 'Before', 'After'); assert.ok(pdf.bytes.length < 900000, pdf.bytes.length + ' bytes');
    const word = await t.saveAs('Word'); assert.equal(Object.keys(unzipSync(new Uint8Array(word.bytes))).filter((n) => /media\//.test(n)).length, 2);
    await page.reload(); await page.waitForTimeout(600); await t.open('photos'); assert.equal(await page.locator('.photorow').count(), 2);
    return Math.round(pdf.bytes.length / 1024) + ' KB PDF';
  } },
  { name: 'Swiss QR-bill and Pix: it says what is missing, then draws it', limit: 90, run: async (t) => {
    const { page } = t, [id] = await t.seed([{ to: 'Pia Rutschmann', currency: 'CHF', lines: [['Arbeit', 1, 100]], from: { name: 'Muster AG', address: 'Musterstrasse 12a\n8000 Zürich' } }]); await t.go('edit/' + id); await t.open('words');
    await page.locator('[data-k="pay.type"]').selectOption('swiss'); has(await page.locator('.form').innerText(), 'IBAN'); await t.type('pay.iban', 'CH58 0079 1123 0008 8901 3'); assert.ok(await page.locator('.form .note-bad').count(), 'a wrong IBAN was taken');
    await t.type('pay.iban', 'CH58 0079 1123 0008 8901 2'); await page.waitForTimeout(500); assert.equal(await page.locator('.form .note-bad').count(), 0); await page.locator('[data-k="pay.iban"]').evaluate((n) => n.scrollIntoView({ block: 'center' })); await page.waitForTimeout(300); await t.shot('extra-swiss');
    const f = await t.saveAs('PDF'); has(await t.words(f.bytes, 'pdf'), 'CH58 0079 1123 0008 8901 2', 'Musterstrasse 12a');
    await page.keyboard.press('Escape'); await page.waitForTimeout(300); await page.locator('[data-k="pay.type"]').selectOption('pix'); await t.type('pay.pix', 'x'); assert.ok(await page.locator('.form .note-bad').count());
  } },
  { name: 'A field of your own: found, corrected, kept, in Excel, dropped', limit: 90, run: async (t) => {
    const { page } = t, b = await t.bill({ number: 'OW-1', extra: [{ name: 'Project', value: 'Blue Harbour' }] }), c = await t.bill({ number: 'OW-2', extra: [{ name: 'Project', value: 'Red Hill' }] });
    await t.read([{ name: 'a.pdf', bytes: b.bytes }]); await t.tap('Add a field'); let d = page.locator('dialog[open]'); await t.tap('Look for it', d); has(await d.innerText(), 'Give it a name.');
    await d.locator('input').first().fill('Total'); await t.tap('Look for it', d); has(await d.innerText(), 'read already'); await d.locator('input').first().fill('Project'); await t.tap('Look for it', d); await d.waitFor({ state: 'detached' });
    assert.equal(await page.locator('[data-k="own.Project"]').inputValue(), 'Blue Harbour'); await page.waitForTimeout(400); await t.shot('extra-own');
    await t.read([{ name: 'a.pdf', bytes: b.bytes }, { name: 'c.pdf', bytes: c.bytes }]); await t.go('read/1'); assert.equal(await page.locator('[data-k="own.Project"]').inputValue(), 'Red Hill'); await page.locator('[data-k="own.Project"]').fill('Red Hill 2');
    await t.go('read'); await page.locator('.dock .btn-main').click(); await page.waitForFunction(() => document.body.dataset.screen === 'format'); await page.locator('.save-tile').filter({ hasText: 'Excel' }).first().click();
    const f = await t.file(() => page.locator('.dock .btn-main').click()); has(await t.words(f.bytes, 'xlsx'), 'Project', 'Blue Harbour', 'Red Hill 2');
    await t.go('read/0'); await page.getByRole('button', { name: 'Stop looking for Project' }).click(); await page.waitForTimeout(250); assert.equal(await page.locator('[data-k="own.Project"]').count(), 0); await t.tap('Undo'); await page.waitForTimeout(250); assert.equal(await page.locator('[data-k="own.Project"]').count(), 1);
  } },
  { name: 'A timer runs on through a reload, and becomes an invoice once', limit: 90, run: async (t) => {
    const { page } = t; await t.seed([{ to: 'Bakery' }]); await t.go('work'); await t.tap('Start a timer'); await page.locator('[data-k="t.client"]').fill('Bakery'); await page.locator('[data-k="t.what"]').fill('Site visit'); await page.waitForTimeout(600);
    await t.lib(() => { const l = window.docodileInvoices.lib; return l.setMeta('timer', { ...l.meta.timer, start: Date.now() - 95 * 60000 }); });
    await page.reload(); await page.waitForTimeout(500); await t.go('home'); has(await t.text(), 'A timer is running', '1:35 h so far'); await t.go('work'); assert.match(await page.locator('.timer-face').innerText(), /^1:35:\d\d$/); await t.shot('extra-timer');
    await t.tap('Stop'); const d = page.locator('dialog[open]'); assert.equal(await d.locator('[data-k=long]').inputValue(), '1:35'); assert.equal(await d.locator('[data-k=client]').inputValue(), 'Bakery'); await d.locator('[data-k=rate]').fill('60'); has(await d.innerText(), '$94.80'); await t.tap('Save', d); await d.waitFor({ state: 'detached' });
    assert.equal(await page.locator('.timer-face').count(), 0); await t.tap('Add cost'); const e = page.locator('dialog[open]'); await e.locator('[data-k=client]').fill('Bakery'); await e.locator('[data-k=what]').fill('Paint'); await t.tap('Save', e); has(await e.innerText(), 'What did it cost?'); await e.locator('[data-k=rate]').fill('12.50'); await t.tap('Save', e); await e.waitFor({ state: 'detached' });
    await page.setViewportSize({ width: 1280, height: 860 }); await page.waitForTimeout(400); await t.shot('extra-work'); await t.go('home'); await t.shot('extra-home'); await page.setViewportSize({ width: 390, height: 844 }); await t.shot('extra-home-m'); await t.go('work'); await t.tap('Make an invoice'); const s = page.locator('dialog[open]'); await s.locator('[data-k=step]').selectOption('15'); has(await s.innerText(), '117.50'); await page.waitForTimeout(400); await t.shot('extra-bill-it'); await t.tap('Make the invoice', s);
    await page.waitForFunction(() => document.body.dataset.screen === 'edit'); await page.waitForTimeout(400); assert.match(await page.locator('.maker-sum').innerText(), /117\.50/); assert.equal(await page.locator('[data-k="to.name"]').first().inputValue(), 'Bakery');
    await t.go('work'); has(await t.text(), 'Everything is billed'); await t.lib(() => { const l = window.docodileInvoices.lib, e = [...l.entries.values()][0]; return l.remove('docs', e.invoiced); }); await t.go('home'); has(await t.text(), 'not billed yet');
    return '1:35 rounded up to 1.75 h';
  } },
  { name: 'Hours noted for a customer are offered in the maker', run: async (t) => {
    const { page } = t; await t.go('work'); await addTime(t, { client: 'Olive Dental', what: 'Fitting', long: '2h', rate: '50' }); await addTime(t, { client: 'Someone else', what: 'Other', long: '1' });
    await t.go('new/invoice'); await t.type('to.name', 'Olive Dental'); await page.locator('[data-k="to.name"]').first().press('Tab'); await page.waitForTimeout(300); await t.tap(/Add work not billed yet, 1/); await page.waitForTimeout(400);
    assert.match(await page.locator('.maker-sum').innerText(), /100\.00/); assert.equal(await page.getByRole('button', { name: /Add work not billed yet/ }).count(), 0); await t.go('work'); has(await t.text(), 'Someone else', 'Already billed'); assert.ok(!(await t.text()).includes('Olive Dental'));
    const f = await t.file(async () => { await t.tap('More'); await t.tap(/Save it all to Excel/); }); has(await t.words(f.bytes, 'xlsx'), 'Fitting', 'Other', 'Billed', 'To bill');
  } },
  { name: 'Time is in the backup and gone after Delete everything', run: async (t) => {
    const { page } = t; await t.go('work'); await addTime(t, { client: '李雷', what: '<b>x</b>', long: '0:45', rate: '10' }); const count = () => t.lib(() => window.docodileInvoices.lib.entries.size);
    await t.go('settings'); const f = await t.file(() => t.tap('Save a backup')); await t.tap('Delete everything'); await t.tap('Delete it all'); await page.waitForTimeout(400); assert.equal(await count(), 0);
    await t.go('settings'); await t.choose(() => t.tap('Bring one back'), f.name, 'application/json', f.bytes); await page.waitForTimeout(500); assert.equal(await count(), 1); await t.go('work'); has(await t.text(), '李雷', '<b>x</b>');
  } },
  { name: 'Invoices kept by the version before time and costs are still there', with: { open: false }, run: async (t) => {
    const { page } = t; await page.goto(t.url + 'mark.svg');
    await page.evaluate(() => new Promise((ok, no) => { const r = indexedDB.open('docodile-invoices', 1); r.onerror = () => no(r.error); r.onupgradeneeded = () => { for (const s of ['docs', 'bills', 'clients', 'items', 'designs', 'meta']) r.result.createObjectStore(s, { keyPath: 'id' }); }; r.onsuccess = () => { const tx = r.result.transaction('docs', 'readwrite'); tx.objectStore('docs').put({ id: 'old', state: 'sent', invoice: { number: 'INV-77', to: { name: 'Old Friend' }, lines: [{ description: 'Work', quantity: 1, rate: 10 }] } }); tx.oncomplete = () => { r.result.close(); ok(); }; }; }));
    await t.start(); await t.go('invoices'); has(await t.text(), 'Old Friend', 'INV-77'); await t.go('work'); await addTime(t, { client: 'Old Friend', what: 'New', long: '1', rate: '5' }); await page.reload(); await page.waitForTimeout(500); await t.go('work'); has(await t.text(), 'New');
  } },
  { name: 'Sales for Xero and QuickBooks', limit: 90, run: async (t) => {
    const { page } = t; await t.seed([{ to: 'Bakery', state: 'sent', currency: 'GBP', lines: [['Work', 3, 33.33]], taxes: [{ id: 'v', name: 'VAT', rate: 20 }] }, { to: 'Bakery', state: 'draft' }]); await t.go('invoices'); await t.tap('More'); await t.tap(/For Xero or QuickBooks/);
    const d = page.locator('dialog[open]').filter({ hasText: 'Period' }); await d.waitFor(); has(await d.innerText(), '1 sent invoice.'); await t.tap('Save', d); has(await d.innerText(), 'Type the account code'); await d.locator('[data-k=account]').fill('200'); await t.tap('Save', d); has(await d.innerText(), 'VAT 20%” is called'); await d.locator('[data-k=tax]').fill('20% (VAT on Income)'); await t.shot('extra-books');
    const f = await t.file(() => t.tap('Save', d)), rows = f.bytes.toString('utf8').trim().split(/\r?\n/); assert.equal(f.name, 'xero-sales.csv'); assert.equal(rows.length, 2); assert.ok(rows[0].replace(/^\ufeff/, '').startsWith('*ContactName,EmailAddress')); has(rows[1], 'Bakery', '33.33', '200', '20% (VAT on Income)', '20.00');
    has(await page.locator('dialog[open]').last().innerText(), 'Saved for Xero', 'tax exclusive'); await t.tap('Done'); await t.tap('More'); await t.tap(/For Xero or QuickBooks/); const e = page.locator('dialog[open]').filter({ hasText: 'Period' }); assert.equal(await e.locator('[data-k=account]').inputValue(), '200'); await e.getByRole('radio', { name: 'QuickBooks' }).click();
    const q = await t.file(() => t.tap('Save', e)); has(q.bytes.toString('utf8'), 'Sales tax', '99.99', '20.00');
  } },
];
