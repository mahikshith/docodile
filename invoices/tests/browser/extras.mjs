// Photos, pay codes, fields of your own, time and costs, and the sales files, the way a person uses them.
import assert from 'node:assert/strict';
import { unzipSync } from '../../../website/dist/vendor/fflate.mjs';

const has = (text, ...words) => { for (const w of words) assert.ok(text.includes(w), 'no “' + w + '” in: ' + text.slice(0, 700)); };
const picture = (t, w, h, color) => t.page.evaluate(([w, h, color]) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.fillStyle = color; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.fillRect(w / 4, h / 4, w / 2, h / 2); return c.toDataURL('image/jpeg', .8).split(',')[1]; }, [w, h, color]).then((b) => Buffer.from(b, 'base64'));
const addTime = async (t, { client, what, long, rate }) => { await t.tap('Add time'); const d = t.page.locator('dialog[open]'); await d.locator('[data-k=client]').fill(client); await d.locator('[data-k=what]').fill(what); await d.locator('[data-k=long]').fill(long); if (rate) await d.locator('[data-k=rate]').fill(rate); await t.tap('Save', d); await d.waitFor({ state: 'detached' }); };

// Where a link would lead, instead of leaving for a mail site.
const links = (t) => t.lib(() => { window.went = []; const real = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function () { if (this.download) return real.call(this); window.went.push(this.href); }; });

export const extras = [
  { name: 'Put the parts of the page in another order, by dragging and by the arrows', run: async (t) => {
    const { page } = t, [id] = await t.seed([{ to: 'Pine', state: 'draft', number: 'INV-1' }]); await t.lib(async (x) => { const { lib } = window.docodileInvoices, d = lib.docs.get(x); await lib.saveDoc({ ...d, invoice: { ...d.invoice, notes: 'Many thanks', payment: 'Sort code 1', termsText: 'Pay soon' } }); }, id);
    await t.go('edit/' + id); await page.getByRole('radio', { name: 'Design' }).click(); await page.locator('[data-part="order"] summary').click(); const rows = page.locator('[data-part="order"] .order-row'), said = () => rows.allInnerTexts().then((x) => x.map((w) => w.trim()));
    const first = await said(); assert.equal(first.length, 6); await rows.nth(2).scrollIntoViewIfNeeded(); await page.evaluate(() => scrollBy(0, 200)); await t.shot('order-1');
    const grip = await rows.nth(2).locator('.order-grip').boundingBox(), tall = (await rows.nth(2).boundingBox()).height, x = grip.x + 15, y = grip.y + 20; await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x, y - tall, { steps: 4 }); await page.mouse.move(x, y - 2 * tall, { steps: 4 }); await t.shot('order-2'); await page.mouse.up();
    await page.waitForFunction((n) => document.querySelector('[data-part="order"] .order-row').innerText.trim() === n, first[2]); assert.deepEqual(await said(), [first[2], first[0], first[1], ...first.slice(3)]);
    await page.getByRole('button', { name: 'Move ' + first[2] + ' down' }).click(); assert.deepEqual((await said()).slice(0, 3), [first[0], first[2], first[1]]);
    await page.waitForFunction((x) => window.docodileInvoices.lib.docs.get(x).invoice.settings.layout.order.join() === 'notes,terms,payment,code,signature,photos', id);
    await t.tap('Save or send'); const f = await t.file(() => page.locator('.save-tile').filter({ hasText: 'PDF' }).first().click()), words = await t.words(f.bytes, 'pdf'); assert.ok(words.indexOf('Many thanks') < words.indexOf('Pay soon') && words.indexOf('Pay soon') < words.indexOf('Sort code 1'), words);
  } },
  { name: 'The main button: in the title bar on a wide screen, floating on a phone, once', with: { width: 1280, height: 860 }, run: async (t) => {
    const { page } = t, [id] = await t.seed([{ to: 'Pine' }]);
    for (const to of ['edit/' + id, 'invoices', 'customers']) { await t.go(to); assert.equal(await page.locator('.top-side > .dock').count(), 1, to); }
    await t.go('edit/' + id); await page.evaluate(() => scrollTo(0, 5000)); await page.waitForTimeout(200); const at = await page.getByRole('button', { name: 'Save or send' }).boundingBox(); assert.ok(at.y >= 0 && at.y < 60, 'it scrolled away: ' + at.y);
    await page.setViewportSize({ width: 390, height: 844 }); await page.waitForFunction(() => document.querySelector('#main > .dock')); assert.equal(await page.locator('.dock').count(), 1);
    await t.go('reports'); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); assert.ok(await page.evaluate(() => [...document.querySelectorAll('.table-box')].filter((b) => b.offsetWidth).every((b) => b.scrollWidth <= b.clientWidth + 1)), 'a table is wider than the phone');
  } },
  { name: 'Email an invoice: type an address, the rest is written, and it is remembered', with: { width: 1280, height: 860 }, run: async (t) => {
    const { page } = t, [id] = await t.seed([{ to: 'Pine & Co', state: 'draft', number: 'INV-7', from: { name: 'Oak Ltd' }, lines: [['Work', 1, 120]] }]); await links(t); await t.go('edit/' + id);
    await t.tap('Save or send'); await t.shot('send-1'); await t.tap(/^Email it/); const d = page.locator('dialog[aria-label="Email it"]'), go = () => d.getByRole('button', { name: 'Open my email' }).click(); await d.waitFor(); await page.waitForTimeout(400); await t.shot('send-2');
    await d.locator('[data-k="mail.to"]').fill('Nobody'); await go(); has(await d.innerText(), 'isn’t an email address'); assert.deepEqual(await t.lib(() => window.went), []);
    await d.locator('[data-k="mail.to"]').fill('pay@pine.example'); const f = await t.file(go); assert.equal(f.name, 'Invoice INV-7.pdf'); assert.equal(f.bytes.subarray(0, 5).toString(), '%PDF-'); await d.waitFor({ state: 'detached' });
    const u = new URL((await t.lib(() => window.went))[0]); assert.equal(u.host, 'mail.google.com'); assert.equal(u.searchParams.get('to'), 'pay@pine.example'); assert.equal(u.searchParams.get('su'), 'Invoice INV-7 from Oak Ltd'); has(u.searchParams.get('body'), 'Hello Pine & Co', '$120.00');
    await page.waitForFunction((x) => window.docodileInvoices.lib.docs.get(x).state === 'sent', id);
    // The next one for them has the address, and a customer's name works as one. The mail site stays picked.
    const [next] = await t.seed([{ to: 'Pine & Co', state: 'draft' }]); await t.go('edit/' + next); await t.tap('Save or send'); await t.tap(/^Email it/); await d.waitFor(); assert.equal(await d.locator('[data-k="mail.to"]').inputValue(), 'pay@pine.example');
    await d.locator('[data-k="mail.to"]').fill('pine & co'); await d.locator('[data-k="mail.via"]').selectOption('outlook'); await t.file(go); await d.waitFor({ state: 'detached' }); const o = new URL((await t.lib(() => window.went))[1]); assert.equal(o.host, 'outlook.live.com'); assert.equal(o.searchParams.get('to'), 'pay@pine.example');
    await page.reload(); await page.locator('.nav-tab').first().waitFor({ state: 'attached' }); assert.equal(await t.lib(() => window.docodileInvoices.lib.meta.prefs.mailer), 'outlook');
  } },
  { name: 'Email a statement and a reminder', with: { width: 1280, height: 860 }, run: async (t) => {
    const { page } = t, [id] = await t.seed([{ to: 'Ash Ltd', days: -60, number: 'INV-3' }]); await links(t); await t.lib(() => window.docodileInvoices.lib.put('clients', { name: 'Ash Ltd', address: '', email: 'ash@x.example', phone: '', taxId: '', note: '' }));
    await t.go('customer/Ash%20Ltd'); await t.tap('Email it'); const d = page.locator('dialog[aria-label="Email it"]'); await d.waitFor(); assert.equal(await d.locator('[data-k="mail.to"]').inputValue(), 'ash@x.example');
    const f = await t.file(() => d.getByRole('button', { name: 'Open my email' }).click()); assert.match(f.name, /^Statement Ash Ltd .*\.pdf$/); await d.waitFor({ state: 'detached' }); has(new URL((await t.lib(() => window.went))[0]).searchParams.get('body'), 'The balance due is $100.00');
    await t.go('edit/' + id); await t.tap('Remind'); await t.tap('Email', page.locator('dialog[open]')); await page.waitForFunction(() => window.went.length === 2); const u = new URL((await t.lib(() => window.went))[1]); assert.equal(u.host, 'mail.google.com'); assert.equal(u.searchParams.get('to'), 'ash@x.example'); has(u.searchParams.get('body'), 'INV-3');
  } },
  { name: 'Message an invoice: the share sheet gets the PDF and the words, WhatsApp gets the words without one', run: async (t) => {
    const { page } = t, [a, b] = await t.seed([{ to: 'Elm', state: 'draft', number: 'INV-8' }, { to: 'Fir', state: 'draft', number: 'INV-9' }]); await links(t);
    await t.lib(() => { navigator.canShare = () => true; navigator.share = async (o) => { if (window.no) throw new DOMException('no', 'AbortError'); window.shared = { name: o.files[0].name, type: o.files[0].type, text: o.text }; }; window.no = true; });
    await t.go('edit/' + a); await t.tap('Save or send'); await t.tap(/^Message it/); await page.waitForTimeout(1500); assert.equal(await page.locator('.note-bad').count(), 0); assert.equal(await t.lib((x) => window.docodileInvoices.lib.docs.get(x).state, a), 'draft');
    await t.lib(() => { window.no = false; }); await t.tap(/^Message it/); await page.waitForFunction(() => window.shared); const s = await t.lib(() => window.shared); assert.deepEqual([s.name, s.type], ['Invoice INV-8.pdf', 'application/pdf']); has(s.text, 'Hello Elm', 'INV-8');
    await t.lib(() => { navigator.canShare = () => false; }); await page.locator('dialog[open]').waitFor({ state: 'detached' }); await t.go('edit/' + b); await t.tap('Save or send'); const f = await t.file(() => t.tap(/^WhatsApp/)); assert.equal(f.name, 'Invoice INV-9.pdf'); await page.waitForFunction(() => window.went.length === 1);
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
    await t.read([{ name: 'a.pdf', bytes: b.bytes }]); await t.tap('Add your own field'); let d = page.locator('dialog[open]'); await t.tap('Look for it', d); has(await d.innerText(), 'Give it a name.');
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
    await t.setting('Backup'); const f = await t.file(() => t.tap('Save a backup')); await t.tap('Delete everything'); await t.tap('Delete it all'); await page.waitForTimeout(400); assert.equal(await count(), 0);
    await t.setting('Backup'); await t.choose(() => t.tap('Bring one back'), f.name, 'application/json', f.bytes); await page.waitForTimeout(500); assert.equal(await count(), 1); await t.go('work'); has(await t.text(), '李雷', '<b>x</b>');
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
