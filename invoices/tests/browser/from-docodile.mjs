// The way in from Docodile: its cards, its search, a file dropped on its homepage, and both sites offline.
import assert from 'node:assert/strict';

const arrived = (page, screen) => page.waitForFunction((s) => /\/invoices\//.test(location.pathname) && document.body.dataset.screen === s, screen);

export const fromDocodile = [
  { name: 'Docodile’s invoice cards open this app, and Back returns', run: async (t) => {
    const { page } = t;
    for (const [id, screen, words] of [['invoice', 'new', 'INV-0001'], ['quote', 'new', 'QUO-0001'], ['receipt', 'new', 'REC-0001'], ['invoice-to-excel', 'read', 'Read']]) {
      await page.goto(t.site + '#home'); await page.locator('#hub-pick').waitFor();
      await page.evaluate((x) => { location.hash = x; }, id); await arrived(page, screen);
      assert.ok((await page.locator('main').innerText()).includes(words), id + ' opened something else');
      await page.goBack(); await page.waitForURL((u) => !u.pathname.includes('/invoices/')); assert.equal(new URL(page.url()).hash, '#home'); assert.ok(await page.locator('#hub-pick').isVisible(), 'Docodile’s homepage is not back');
    }
    return '4 cards';
  } },
  { name: 'A bill dropped on Docodile is read here', run: async (t) => {
    const { bytes } = await t.bill({ number: 'NW-0815' }), { page } = t;
    await page.goto(t.site + '#home'); await page.locator('#hub-pick').waitFor();
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.locator('#hub-pick').click()]);
    await chooser.setFiles({ name: 'Müller & Söhne 100%.pdf', mimeType: 'application/pdf', buffer: bytes });
    await page.getByRole('button', { name: /^Invoice to Excel/ }).click();
    await arrived(page, 'read'); await page.waitForFunction(() => /NW-0815/.test(document.querySelector('main').innerText + [...document.querySelectorAll('main input')].map((i) => i.value).join(' ')));
    assert.equal(await page.evaluate(() => caches.has('docodile-handoff')), false, 'the file was left behind in the browser');
    return 'number read, nothing left behind';
  } },
  { name: 'What the old maker kept on Docodile is here', run: async (t) => {
    const { page } = t;
    await page.goto(t.site + 'offline.json');
    await page.evaluate(() => localStorage.setItem('whitewash-invoice', JSON.stringify({ draft: { kind: 'invoice', number: 'INV-0031', to: { name: 'Copperfield Dental' }, lines: [{ description: 'Checkup posters', quantity: 2, rate: 40 }] }, clients: [{ name: 'Copperfield Dental', address: '9 Elm Row' }], items: [], numbers: ['INV-0030'] })));
    await page.goto(t.site + 'invoices/#invoices'); await arrived(page, 'invoices'); assert.ok((await page.locator('main').innerText()).includes('Copperfield Dental'), 'the open draft did not come over');
    await page.goto(t.site + 'invoices/#new/invoice'); await arrived(page, 'new'); assert.match(await page.locator('h1').innerText(), /INV-0032/);
    await page.evaluate(() => { location.hash = 'customers'; }); await arrived(page, 'customers'); assert.ok((await page.locator('main').innerText()).includes('Copperfield Dental'), 'the customer did not come over');
    return 'draft, customer and numbering';
  } },
  { name: 'Docodile and this app both open with no internet', sw: true, run: async (t) => {
    const u = await t.context({ sw: true, open: false, allow: [/net::ERR/] }), { page } = u;
    try {
      await page.goto(u.site); await page.evaluate(() => navigator.serviceWorker.ready);
      await page.goto(u.site + 'invoices/'); await page.waitForFunction(() => /\/invoices\/sw\.js$/.test(navigator.serviceWorker.controller?.scriptURL || ''));
      await page.waitForFunction(async () => !!await caches.match('./vendor/pdf-lib.esm.min.js') && !!await caches.match('./vendor/pdfjs/pdf.worker.min.mjs'));
      await u.ctx.setOffline(true);
      await page.goto(u.site); assert.ok(await page.locator('#hub-pick').isVisible(), 'Docodile did not open offline'); assert.match(await page.title(), /Docodile/);
      await page.goto(u.site + 'invoices/#new/invoice'); await arrived(page, 'new'); assert.match(await page.title(), /Docodile Invoices/);
      // Never made a PDF here before, and still can.
      await u.type('to.name', 'Island Ltd'); await u.type('l.what', 'Ferry'); await u.type('l.p', '20'); await page.getByRole('button', { name: 'Save or send' }).click();
      const f = await u.file(async () => { await page.locator('.save-tile').filter({ hasText: 'PDF' }).first().click(); }); assert.equal(f.bytes.subarray(0, 5).toString(), '%PDF-');
    } finally { await u.ctx.setOffline(false); await u.ctx.close(); }
    return 'both, and a first PDF';
  } },
];
