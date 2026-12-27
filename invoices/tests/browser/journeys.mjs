// Whole journeys, from the first tap to the file in your hand. Each says how many taps it took.
import assert from 'node:assert/strict';

const has = (words_, ...words) => { const text = words_.replace(/\s+/g, ' '); for (const w of words) assert.ok(text.includes(w), 'missing "' + w + '" in: ' + text.replace(/\s+/g, ' ').slice(0, 260)); };
const SCREENS = ['home', 'invoices', 'bills', 'customers', 'reports', 'settings', 'read', 'scan', 'new/invoice', 'new/quote', 'work', 'notes'];

export const journeys = [
  { name: 'First invoice, from an empty app to a PDF', run: async (t) => {
    let taps = 0; const tap = async (l) => { taps++; await l.click(); }, { page } = t;
    await tap(page.getByRole('link', { name: 'New invoice' }));
    await t.type('to.name', 'Harbour & Pine'); await t.type('l.what', 'Logo design'); await t.type('l.q', '2'); await t.type('l.p', '450');
    await t.open('from'); taps += 0; await t.type('from.name', 'Rowan Studio');
    assert.match(await page.locator('.maker-sum').innerText(), /\$900\.00/);
    await tap(page.getByRole('button', { name: 'Save or send' }));
    const f = await t.file(async () => { await tap(page.locator('.save-tile').filter({ hasText: 'PDF' }).first()); });
    assert.equal(f.name, 'Invoice INV-0001.pdf'); assert.equal(f.bytes.subarray(0, 5).toString(), '%PDF-');
    has(await t.words(f.bytes, 'pdf'), 'Harbour & Pine', 'Logo design', 'Rowan Studio', '900.00', 'INV-0001');
    await page.keyboard.press('Escape'); await page.waitForTimeout(300); await t.go('home');
    has(await t.text(), 'Harbour & Pine');
    return taps + ' taps, 5 things typed';
  } },
  { name: 'Second invoice for a customer you know', run: async (t) => {
    await t.seed([{ to: 'Northlight Bakery', lines: [['Menu design', 6, 85]], from: { name: 'Rowan Studio' } }]);
    await t.lib(() => { const a = window.docodileInvoices, c = [...a.lib.clients.values()][0]; return a.lib.put('clients', { ...(c || { name: 'Northlight Bakery' }), address: '4 Mill Lane' }); });
    await t.go('new/invoice'); await t.type('to.name', 'Northlight Bakery');
    has(await t.page.locator('[data-part="to"]').innerText(), '4 Mill Lane');
    assert.match(await t.page.locator('h1').innerText(), /INV-0002/);
    return 'address and next number filled in';
  } },
  { name: 'Quote to invoice to paid to receipt', run: async (t) => {
    const { page } = t; await t.go('new/quote'); await t.type('to.name', 'Olive Dental'); await t.type('l.what', 'Website'); await t.type('l.p', '1200'); await page.waitForTimeout(700);
    await t.tap('More'); await t.tap(/Make it an invoice/); await page.waitForFunction(() => /^Invoice INV/.test(document.querySelector('h1')?.textContent));
    await t.tap('More'); await t.tap(/Mark as sent/); await page.locator('.maker-head .chip-sent').waitFor();
    await t.tap('Money received'); await page.locator('[data-k=amount]').fill('500'); await t.tap('Save payment'); await page.locator('.maker-head .chip-part').waitFor();
    assert.match(await page.locator('.maker-sum').innerText(), /700\.00/);
    await t.tap('Money received'); await t.tap('Save payment'); await page.locator('.maker-head .chip-paid').waitFor();
    await t.tap('More'); await t.tap(/Make a receipt/); await page.waitForFunction(() => /^Receipt/.test(document.querySelector('h1')?.textContent));
    await t.go('invoices/quotes'); has(await t.text(), 'Accepted'); await t.go('home'); has(await t.text(), 'Everything is paid');
  } },
  { name: 'Every way to save an invoice says the same total', limit: 90, run: async (t) => {
    const [id] = await t.seed([{ lines: [['Bricks', 120, 1.35], ['Labour', 7.5, 42]], taxes: [{ id: 't1', name: 'VAT', rate: 20 }], discount: 5, currency: 'GBP', from: { name: 'Rowan Building Ltd' } }]);
    await t.go('edit/' + id);
    const sum = '543.78'; // (162 + 315) less 5%, plus 20%
    for (const [name, kind] of [['PDF', 'pdf'], ['Word', 'docx'], ['Excel', 'xlsx']]) { const f = await t.saveAs(name); assert.ok(f.name.endsWith('.' + kind), f.name); has(await t.words(f.bytes, kind), sum, 'Bricks', 'Labour'); }
    return 'PDF, Word and Excel all £' + sum;
  } },
  { name: 'A late invoice is asked for, with a late fee', run: async (t) => {
    await t.seed([{ days: -60, to: 'Slow Payer Ltd', lines: [['Work', 1, 1000]], from: { name: 'Rowan' } }]); await t.go('home'); has(await t.text(), '1 overdue', '46 days late');
    await t.tap('Remind'); const box = t.page.getByRole('textbox', { name: 'Message' }); has(await box.inputValue(), 'Slow Payer Ltd', '$1,000.00', '46 days');
    await t.page.getByRole('radio', { name: 'Friendly' }).click(); await t.page.locator('dialog .input-num').fill('2'); has(await box.inputValue(), 'hope you are well', '$30.67', '$1,030.67');
  } },
  { name: 'Read a PDF bill, check it, keep it, see it in Reports', run: async (t) => {
    const b = await t.bill({ number: 'BX-771', lines: [{ description: 'Paper A4', quantity: 10, rate: 4.5 }, { description: 'Toner', quantity: 2, rate: 61.25 }], discount: 0, shipping: 0, payments: [] });
    has(await t.read([{ name: 'bill.pdf', bytes: b.bytes }]), 'Sums agree');
    const vals = await t.page.locator('.two-proof input').evaluateAll((l) => l.map((n) => n.value)); for (const v of ['Brightside Studio LLC', 'BX-771', '2026-05-12', 'Paper A4', 'Toner']) assert.ok(vals.includes(v), v + ' not in ' + vals.join('|'));
    assert.ok(vals.some((v) => Number(v) === b.total), 'total ' + b.total + ' not in ' + vals.join('|'));
    await t.go('read'); await t.tap('Keep in Bills'); await t.go('bills'); has(await t.text(), 'Brightside', 'To pay'); await t.go('reports'); has(await t.text(), 'Bills'); 
  } },
  { name: 'A photo of a bill, read on the device', limit: 120, run: async (t) => {
    const b = await t.bill({ number: 'INV-2291', logo: null, signatureImage: null }), pic = await t.photo(b.bytes, { turn: 1.5 });
    const at = Date.now(); await t.read([{ name: 'photo.jpg', type: 'image/jpeg', bytes: pic }], 100000); const took = Date.now() - at;
    const got = await t.lib(() => { const r = window.docodileInvoices.reads[0]; return { ...r.fields, n: r.lines.length, status: r.status }; });
    assert.equal(got.number, 'INV-2291'); assert.equal(got.total, b.total); assert.equal(got.date, '2026-05-12'); assert.equal(got.n, b.inv.lines.length); assert.match(got.seller, /Brightside/);
    return (took / 1000).toFixed(1) + ' s, number, date, seller, total and ' + got.n + ' lines right';
  } },
  { name: 'Turn a bill into Word, Excel and PDF', limit: 90, run: async (t) => {
    const b = await t.bill({ number: 'Z-9' }); await t.read([{ name: 'z.pdf', bytes: b.bytes }]); await t.tap(/Save as/);
    const total = b.total.toFixed(2), got = [];
    for (const [name, ext] of [['Word', 'docx'], ['Excel', 'xlsx'], ['PDF', 'pdf']]) { await t.page.locator('.save-tile').filter({ hasText: name }).first().click(); await t.page.waitForTimeout(500); const f = await t.file(() => t.page.locator('.dock .btn-main').click()); assert.ok(f.name.endsWith('.' + ext), f.name + ' for ' + name); has((await t.words(f.bytes, ext)).replace(/(\d),(\d)/g, '$1$2'), total.replace(/\.?0+$/, ''), 'Z-9'); got.push(f.name); }
    return got.join(', ');
  } },
  { name: 'The same bill in your own design', limit: 90, run: async (t) => {
    const b = await t.bill({ number: 'Z-10' }); await t.read([{ name: 'z.pdf', bytes: b.bytes }]); await t.tap(/Save as/);
    await t.page.locator('.save-tile').filter({ hasText: 'PDF' }).first().click(); await t.page.getByRole('radio', { name: 'Use my design' }).click(); await t.page.waitForTimeout(400);
    const f = await t.file(() => t.page.locator('.dock .btn-main').click()); has(await t.words(f.bytes, 'pdf'), 'Brightside Studio', 'Z-10');
  } },
  { name: 'Five bills into one Excel file, then a sixth added to it', limit: 90, run: async (t) => {
    const files = []; for (let i = 0; i < 6; i++) files.push({ name: 'b' + i + '.pdf', bytes: (await t.bill({ number: 'N-' + i })).bytes });
    has(await t.read(files.slice(0, 5)), '5 bills read'); await t.tap(/Save as/); await t.page.locator('.save-tile').filter({ hasText: 'Excel' }).click(); await t.page.waitForTimeout(300);
    const book = await t.file(() => t.page.locator('.dock .btn-main').click()); has(await t.words(book.bytes, 'xlsx'), 'N-0', 'N-4');
    await t.read(files.slice(5)); await t.tap(/Save as/); await t.page.locator('.save-tile').filter({ hasText: 'Excel' }).click();
    const again = await t.file(async () => { const [c] = await Promise.all([t.page.waitForEvent('filechooser'), t.tap(/Add to my Excel/)]); await c.setFiles({ name: book.name, mimeType: 'application/octet-stream', buffer: book.bytes }); }); has(await t.words(again.bytes, 'xlsx'), 'N-0', 'N-4', 'N-5');
  } },
  { name: 'Edit a scan: change a word, save Word, PDF and Excel', limit: 100, run: async (t) => {
    const b = await t.bill({ number: 'SC-1' }); await t.go('scan'); const [c] = await Promise.all([t.page.waitForEvent('filechooser'), t.tap('Choose a file')]); await c.setFiles({ name: 'page.pdf', mimeType: 'application/pdf', buffer: b.bytes });
    const cell = t.page.locator('.words').filter({ hasText: 'Brightside' }).first(); await cell.waitFor({ timeout: 60000 }); await cell.fill('Moonlit Studio Ltd'); await t.page.waitForTimeout(500);
    for (const [name, ext] of [['Word', 'docx'], ['PDF', 'pdf'], ['Excel', 'xlsx']]) { await t.tap(/Save as/); const f = await t.file(() => t.page.locator('.menu-row').filter({ hasText: name }).first().click()); const w = await t.words(f.bytes, ext); has(w, ext === 'xlsx' ? 'Qty' : 'Moonlit Studio Ltd'); await t.page.waitForTimeout(250); }
  } },
  { name: 'Customer statement as PDF and Excel', run: async (t) => {
    await t.seed([{ days: -80, to: 'Pine Co', lines: [['A', 1, 500]], payments: [{ id: 'p', date: '2026-11-01', amount: 200 }] }, { days: -10, to: 'Pine Co', lines: [['B', 1, 90]] }]); await t.go('customer/Pine%20Co'); has(await t.text(), 'Balance due', '$390.00');
    for (const [name, ext] of [['PDF', 'pdf'], ['Word', 'docx'], ['Excel', 'xlsx']]) { const f = await t.file(() => t.tap(name)); has(await t.words(f.bytes, ext), 'Pine Co', '390'); }
  } },
  { name: 'Backup, delete everything, bring it back', run: async (t) => {
    await t.seed([{ to: 'Åsa' }, { to: 'Zoë', kind: 'quote' }, { to: '李雷', currency: 'JPY' }]); const all = () => t.lib(() => JSON.stringify([...window.docodileInvoices.lib.docs.values()].map((d) => [d.id, d.invoice.number, d.invoice.to.name, d.state]).sort())), before = await all();
    await t.setting('Backup'); const f = await t.file(() => t.tap('Save a backup')); await t.tap('Delete everything'); await t.tap('Delete it all'); await t.page.waitForTimeout(400); assert.equal(await all(), '[]');
    await t.setting('Backup'); const [c] = await Promise.all([t.page.waitForEvent('filechooser'), t.tap('Bring one back')]); await c.setFiles({ name: f.name, mimeType: 'application/json', buffer: f.bytes }); await t.page.waitForTimeout(600); assert.equal(await all(), before);
    await t.page.reload(); await t.page.waitForTimeout(500); assert.equal(await all(), before);
  } },
  { name: '200 invoices from one sheet', limit: 90, run: async (t) => {
    const csv = 'Customer,Description,Quantity,Price,Tax %\n' + Array.from({ length: 200 }, (_, i) => `Client ${i},Work ${i},${i % 7 + 1},${(i * 1.37).toFixed(2)},20`).join('\n');
    await t.go('invoices'); await t.tap('More'); const [c] = await Promise.all([t.page.waitForEvent('filechooser'), t.tap(/Many invoices/)]); await c.setFiles({ name: 'many.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) }); await t.page.getByText('200 invoices added').waitFor({ timeout: 20000 });
    const n = await t.lib(() => { const d = [...window.docodileInvoices.lib.docs.values()]; return [d.length, new Set(d.map((x) => x.invoice.number)).size]; }); assert.deepEqual(n, [200, 200]);
  } },
  { name: 'A repeating invoice comes due and is filled in', run: async (t) => {
    const [id] = await t.seed([{ days: -40, to: 'Rent Co', lines: [['Rent', 1, 800]] }]); await t.go('edit/' + id); await t.tap('More'); await t.tap(/Repeat it/); await t.tap('Repeat it', t.page.locator('dialog .sheet-foot')); await t.page.waitForTimeout(400);
    await t.go('home'); has(await t.text(), 'Rent Co', 'Fill it in'); await t.tap('Fill it in'); await t.page.waitForFunction(() => /INV-0002/.test(document.querySelector('h1')?.textContent)); assert.match(await t.page.locator('.maker-sum').innerText(), /800/);
  } },
  { name: 'Make a design, keep it, use it on another invoice', limit: 90, run: async (t) => {
    const [a, b] = await t.seed([{ to: 'One' }, { to: 'Two' }]); await t.go('edit/' + a); await t.page.locator('.maker-tabs [data-v=design]').click(); await t.page.locator('[data-k="look:sidebar"], .look-pick').nth(3).click(); await t.page.getByRole('button', { name: 'Colour #B91C1C' }).click();
    await t.tap(/Keep/); await t.page.locator('dialog input').fill('Red one'); await t.tap('Keep it', t.page.locator('dialog')); await t.page.waitForTimeout(400);
    await t.go('edit/' + b); await t.page.locator('.maker-tabs [data-v=design]').click(); await t.page.locator('.look-pick').filter({ hasText: 'Red one' }).click(); await t.page.waitForTimeout(700); assert.equal(await t.lib((x) => window.docodileInvoices.lib.docs.get(x).invoice.settings.accent, b), 'B91C1C');
  } },
  { name: 'An e-invoice (XRechnung) and a ZUGFeRD PDF', limit: 90, run: async (t) => {
    const [id] = await t.seed([{ to: 'Stadt Köln', currency: 'EUR', from: { name: 'Rowan GmbH', email: 'a@example.com', phone: '+49 221 1', taxId: 'DE123456789' }, taxes: [{ id: 't1', name: 'USt', rate: 19 }] }]); await t.go('edit/' + id); await t.open('einvoice'); await t.tap('Make it an e-invoice too'); await t.page.waitForTimeout(600); has(await t.text(), 'needed');
  } },
  { name: 'Works with no internet after the first visit', with: { sw: true, allow: [/Failed to load resource|ERR_INTERNET|ERR_FAILED/] }, limit: 90, run: async (t) => {
    await t.page.waitForFunction(() => navigator.serviceWorker.controller || navigator.serviceWorker.ready.then(() => true)); await t.page.waitForTimeout(800); await t.setting('Use it offline'); await t.page.getByRole('button', { name: /Get it all/ }).click(); await t.page.getByText('works without internet').waitFor({ timeout: 60000 });
    await t.ctx.setOffline(true); await t.page.reload(); await t.page.locator('.nav-tab').first().waitFor({ state: 'attached' }); await t.go('new/invoice'); await t.type('to.name', 'Offline Ltd'); await t.type('l.what', 'Boat trip'); await t.type('l.p', '75'); const f = await t.saveAs('PDF'); has(await t.words(f.bytes, 'pdf'), 'Offline Ltd', '75.00');
    const b = await t.bill({ number: 'OFF-1' }), pic = await t.photo(b.bytes); await t.read([{ name: 'p.jpg', type: 'image/jpeg', bytes: pic }], 60000); assert.equal(await t.lib(() => window.docodileInvoices.reads[0].fields.number), 'OFF-1');
    return 'made a PDF and read a photo, offline';
  } },
  ...[320, 360, 390, 768, 1024, 1440].map((width) => ({ name: 'Every screen fits and can be tapped at ' + width + ' px', with: { width, height: width > 900 ? 860 : 780 }, limit: 90, run: async (t) => {
    const ids = await t.seed([{ days: -40, to: 'A customer with a rather long name, Incorporated', lines: [['A long description that goes on for quite a while', 3, 123456.78]] }, { to: 'B', state: 'draft' }, { to: 'C', kind: 'quote' }]); let looked = 0;
    for (const route of [...SCREENS, 'edit/' + ids[0], 'customer/B']) {
      await t.go(route); await t.page.waitForTimeout(150);
      const bad = await t.page.evaluate(() => {
        const out = []; if (document.documentElement.scrollWidth > innerWidth) out.push('wider than the screen by ' + (document.documentElement.scrollWidth - innerWidth));
        for (const n of document.querySelectorAll('button, a[href], input:not([type=file]):not([type=checkbox]), select, textarea, .tick')) {
          if (n.closest('[hidden], details:not([open]) .fold-body') || n.matches('.skip, .paper-spot, .gone, .about a, .table a')) continue; const r0 = (n.closest('label') || n).getBoundingClientRect();   /* a field is pressed anywhere in its label */ if (!r0.width || getComputedStyle(n).visibility === 'hidden') continue;
          if (r0.height < 39.5) out.push('too small to tap (' + Math.round(r0.height) + '): ' + (n.textContent || n.getAttribute('aria-label') || n.dataset.k).trim().slice(0, 30));
        }
        return out;
      }); assert.deepEqual(bad, [], route + ': ' + bad.join('; ')); looked++;
    }
    // The fields must really be under the finger, not under the preview (that broke in the redesign preview once).
    await t.go('edit/' + ids[0]); await t.page.waitForFunction(() => !document.documentElement.dataset.way); await t.open('to'); for (const k of ['l.what', 'to.name', 'l.p']) { const n = t.page.locator('[data-k^="' + k + '"]').first(); await n.scrollIntoViewIfNeeded(); await n.evaluate((x) => x.scrollIntoView({ block: 'center' })); assert.ok(await n.evaluate((x) => { const r = x.getBoundingClientRect(), at = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return at === x; }), k + ' is covered'); }
    await t.shot('fit-' + width); return looked + ' screens';
  } })),
];
