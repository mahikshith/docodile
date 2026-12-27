// The one-line invoice, who pays on time, notes for yourself, and the motion between screens.
import assert from 'node:assert/strict';

const has = (text, ...words) => { for (const w of words) assert.ok(text.replace(/\s+/g, ' ').includes(w), 'missing "' + w + '" in: ' + text.replace(/\s+/g, ' ').slice(0, 400)); };
const photo = async (t) => Buffer.from(await t.lib(() => { const c = document.createElement('canvas'); c.width = 320; c.height = 240; const g = c.getContext('2d'); g.fillStyle = '#7a5230'; g.fillRect(0, 0, 320, 240); g.fillStyle = '#d9b38c'; g.fillRect(40, 60, 240, 30); return c.toDataURL('image/png').split(',')[1]; }), 'base64');
const day = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString('sv'); };

export const fresh = [
  { name: 'An invoice in one line, typed on Home', run: async (t) => {
    const { page } = t; await t.seed([{ to: 'Harbor Coffee Co' }]); await t.go('home'); await page.locator('.quick-in').fill('harbor coffee, kitchen refit 1280, 3 hours of painting at 45');
    has(await page.locator('.quick').innerText(), 'Harbor Coffee Co', '1,280.00', '135.00'); await page.locator('.quick-in').press('Enter');
    await page.waitForFunction(() => document.body.dataset.screen === 'edit'); assert.equal(await page.locator('[data-k="to.name"]').inputValue(), 'Harbor Coffee Co'); has(await page.locator('.maker-sum').innerText(), '1,415.00');
  } },
  { name: 'Who really pays on time: on Home and on the customer', run: async (t) => {
    const paid = (n) => ({ to: 'Slow & Co', days: -120 + n * 10, terms: 'net30', lines: [['Work', 1, 100]], payments: [{ id: 'p' + n, date: day(-120 + n * 10 + 42), amount: 100 }] });
    await t.seed([paid(0), paid(1), paid(2), { to: 'Slow & Co', days: -5, terms: 'net30' }]); await t.go('customer/Slow%20%26%20Co'); has(await t.text(), '12 days late'); await t.go('home'); has(await t.page.locator('.owed').innerText(), 'should pay about');
  } },
  { name: 'My notes: on an invoice with a photo and a file, on Home on the day, never in what is sent', limit: 90, run: async (t) => {
    const { page } = t, [id] = await t.seed([{ to: 'Pine & Sons', number: 'INV-7', from: { name: 'Oak' } }]); await t.go('edit/' + id); await t.open('notes'); await t.tap('Add a note'); await page.locator('dialog textarea').fill('Secret handshake\nCall about the deposit');
    const pick = (name, mimeType, buffer) => t.choose(() => page.locator('dialog').getByRole('button', { name: /^Attach/ }).click(), name, mimeType, buffer);
    await pick('site.png', 'image/png', await photo(t)); await page.locator('.clip-pic').waitFor(); await pick('contract.pdf', 'application/pdf', Buffer.from('%PDF-1.4 hello')); await page.locator('.clip', { hasText: 'contract.pdf' }).waitFor();
    await page.locator('dialog input[type=date]').fill(day(0)); await page.keyboard.press('Escape'); await page.locator('[data-part=notes] .noted').waitFor(); has(await t.text(), 'Secret handshake', '1 note'.slice(2));
    const f = await t.file(() => page.locator('.noted .clip', { hasText: 'contract.pdf' }).click()); assert.equal(f.name, 'contract.pdf'); assert.equal(f.bytes.toString(), '%PDF-1.4 hello');
    await page.locator('.noted .clip-pic').click(); await page.locator('dialog .seen').waitFor(); await page.waitForTimeout(450); await page.keyboard.press('Escape'); await page.waitForFunction(() => !document.querySelector('dialog'));
    for (const [name, kind] of [['PDF', 'pdf'], ['Word', 'docx'], ['Excel', 'xlsx']]) assert.ok(!(await t.words((await t.saveAs(name)).bytes, kind)).includes('Secret'), name + ' holds the note');
    await t.go('home'); has(await t.text(), 'Needs you', 'Secret handshake', 'today'); assert.equal(await page.locator('.line-row .has-note').count(), 1); await t.shot('note-home'); await page.locator('.todo').getByRole('button', { name: 'Done', exact: true }).click(); await page.waitForFunction(() => !/Secret/.test(document.querySelector('#main').innerText));
    await t.go('invoices'); await page.locator('.search input').fill('handshake'); assert.equal(await page.locator('.line-row').count(), 1);
    await t.go('customer/Pine%20%26%20Sons'); has(await t.text(), 'My notes', 'Secret handshake', 'INV-7'); await t.go('notes'); has(await t.text(), 'Secret handshake'); await page.reload(); await page.locator('.noted').waitFor(); assert.equal(await page.locator('.noted .clip').count(), 2);
    await page.locator('.noted-open').click(); await t.tap('Delete', page.locator('dialog')); await page.waitForFunction(() => /No notes yet/.test(document.querySelector('#main').innerText)); await t.tap('Undo'); await page.locator('.noted').waitFor();
    assert.ok(!(await t.lib(async () => (await import('./log.js')).logText([]))).includes('Secret'));
  } },
  { name: 'My notes: a bill, before it is kept and after, and its own column in Excel', limit: 90, run: async (t) => {
    const { page } = t, b = await t.bill({ number: 'NB-1' }); await t.read([{ name: 'a.pdf', bytes: b.bytes }]); await page.waitForFunction(() => /^#read\/0/.test(location.hash)); await t.tap('Add a note'); await page.locator('dialog textarea').fill('Paid from the petty cash'); await t.tap('Done', page.locator('dialog')); await page.locator('.noted').waitFor();
    await t.tap('Save as…'); await page.waitForFunction(() => document.body.dataset.screen === 'format'); await page.getByRole('radio', { name: 'Excel' }).click(); const x = await t.file(() => page.locator('.dock .btn-main').click()); has(await t.words(x.bytes, 'xlsx'), 'My note', 'Paid from the petty cash');
    await t.go('read/0'); await t.tap('More'); await page.getByRole('button', { name: 'Keep in Bills' }).click(); await page.waitForTimeout(300); await t.go('bills'); assert.equal(await page.locator('.has-note').count(), 1); await page.locator('.line-link').click(); has(await page.locator('dialog').innerText(), 'Paid from the petty cash');
  } },
  { name: 'My notes: nothing written is lost, nothing empty is kept, a bad file is refused', run: async (t) => {
    const { page } = t; await t.go('notes'); has(await t.text(), 'No notes yet'); await t.tap('Add a note'); await page.keyboard.press('Escape'); await page.waitForFunction(() => !document.querySelector('dialog')); has(await t.text(), 'No notes yet');
    await t.tap('Add a note'); await t.choose(() => page.locator('dialog').getByRole('button', { name: /^Attach/ }).click(), 'big.zip', 'application/zip', Buffer.alloc(4_200_000)); await page.locator('.toast-bad').waitFor(); has(await page.locator('#toasts').innerText(), '4 MB');
    await page.locator('dialog textarea').fill('<b>half</b> typed'); await page.locator('dialog input[list]').fill('Nobody Yet'); await page.mouse.click(5, 5); await page.locator('.noted').waitFor(); has(await t.text(), '<b>half</b> typed', 'Nobody Yet');
  } },
  { name: 'The small page grows to the whole page, as PDF and as Excel, and goes back', run: async (t) => {
    const { page } = t, [id] = await t.seed([{ to: 'Pine', from: { name: 'Oak' }, lines: [['Oak shelves', 2, 40]] }]); await t.go('edit/' + id); await t.tap('Save or send'); await page.locator('.shown .thumb-on').waitFor(); await page.locator('.shown').click(); await page.locator('dialog .paper-page img').waitFor(); await page.getByRole('radio', { name: 'Excel' }).click(); has(await page.locator('.sheet-look').innerText(), 'Oak shelves'); await page.keyboard.press('Escape'); await page.waitForFunction(() => document.querySelectorAll('dialog').length === 1); assert.ok(await page.locator('.save-tile').first().isVisible());
  } },
  { name: 'Motion never costs a tap: pressing on while screens still move', run: async (t) => {
    const { page } = t; await t.seed([{ to: 'Fast' }]); await t.go('home'); await page.waitForTimeout(600); const spot = async (n) => { const b = await page.locator('.nav-tab').nth(n).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
    const at = await Promise.all([1, 2, 3, 4].map(spot)); for (const p of at) { await page.mouse.click(...p); await page.waitForTimeout(60); }
    await page.waitForFunction(() => document.body.dataset.screen === 'reports'); await page.waitForFunction(() => !document.documentElement.dataset.way); assert.equal(await page.locator('.nav-tab[aria-current]').innerText(), 'Reports');
  } },
  { name: 'Back goes to where you came from: Home, a customer, a filtered list', run: async (t) => {
    const { page } = t, back = () => page.locator('.top a[aria-label=Back]').click(), at = (hash) => page.waitForFunction((h) => location.hash === h, hash); await t.seed([{ to: 'Pine' }]); await t.go('home'); await page.locator('.line-row').first().click(); await page.waitForFunction(() => document.body.dataset.screen === 'edit'); await back(); await at('#home');
    await t.go('customer/Pine'); await page.locator('.line-row').first().click(); await page.waitForFunction(() => document.body.dataset.screen === 'edit'); await back(); await at('#customer/Pine'); await back(); await at('#customers');
    await t.go('invoices/unpaid'); await page.locator('.line-row').first().click(); await page.waitForFunction(() => document.body.dataset.screen === 'edit'); await back(); await at('#invoices/unpaid');
  } },
  { name: 'Few words: every screen stays under its count', run: async (t) => {
    // Words of ours and theirs in sight before any scrolling, with three invoices in the library. A new line of help has to earn its place.
    const ids = await t.seed([{ to: 'Late Ltd', days: -40 }, { to: 'Waiting Ltd', days: -2 }, { to: 'Draft Ltd', state: 'draft' }]), most = { home: 50, invoices: 45, bills: 30, customers: 35, reports: 45, settings: 50, read: 30, scan: 25, work: 30, notes: 25, 'new/invoice': 45, ['edit/' + ids[0]]: 50 }, said = [];
    for (const [route, limit] of Object.entries(most)) {
      await t.go(route); await t.page.waitForTimeout(250);
      const n = await t.page.evaluate(() => { let n = 0; const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); for (let x; x = w.nextNode();) { const e = x.parentElement; if (e.closest('.skip, option, datalist, svg, script, .paper') || !e.checkVisibility({ visibilityProperty: true })) continue; const r = document.createRange(); r.selectNode(x); const b = r.getBoundingClientRect(); if (b.width > 1 && b.top < innerHeight) n += x.textContent.split(/\s+/).filter((y) => /\p{L}/u.test(y)).length; } return n; });
      said.push(route.split('/')[0] + ' ' + n); assert.ok(n <= limit, route + ' shows ' + n + ' words, more than ' + limit);
    }
    return said.join(', ');
  } },
  ...[[390, 844], [430, 932], [820, 1180], [1440, 900]].map(([width, height]) => ({ name: 'No empty screens at ' + width + ' by ' + height, with: { width, height }, run: async (t) => {
    // How much of the screen lies bare under the last thing on it, with nothing in the library and with one invoice.
    const { page } = t, bare = () => page.evaluate(() => { let last = 0; for (const e of document.querySelectorAll('#main *')) { if (e.closest('.dock, .top')) continue; const r = e.getBoundingClientRect(); if (r.width > 1 && r.height > 1 && (e.matches('a, button, input, summary') || getComputedStyle(e).backgroundColor !== 'rgba(0, 0, 0, 0)' || !e.children.length)) last = Math.max(last, r.bottom + scrollY); } const bars = innerWidth < 900 ? [...document.querySelectorAll('#main > .dock, .nav')].filter((e) => e.offsetHeight).map((e) => e.getBoundingClientRect().top) : []; return Math.round((Math.min(innerHeight, ...bars) - last) / innerHeight * 100); });
    let worst = ['', 0]; const look = async (route, tag) => { await t.go(route); await page.waitForTimeout(120); const n = await bare(); if (n > worst[1]) worst = [tag + route, n]; assert.ok(n <= 15, tag + route + ' leaves ' + n + '% bare'); };
    for (const route of ['home', 'invoices', 'bills', 'customers', 'reports', 'read', 'scan', 'work', 'notes', 'format']) await look(route, 'empty ');
    await t.seed([{ to: 'Olive Tree Dental' }]); for (const route of ['home', 'invoices', 'customers', 'reports']) await look(route, 'one ');
    // With a long list the extra buttons step back.
    await t.seed(Array.from({ length: 14 }, (_, i) => ({ to: 'Customer ' + i }))); await t.go('invoices'); await page.waitForTimeout(120); assert.equal(await page.locator('.room').isVisible(), width >= 1200);
    return 'at most ' + worst[1] + '%' + (worst[0] ? ', ' + worst[0] : '');
  } })),
];
