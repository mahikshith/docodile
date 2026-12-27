// The tutorial: it finds people the first time, points at what is really there, can be skipped, and can be had again.
import assert from 'node:assert/strict';

const box = (page) => page.locator('dialog.tour[open]'), name = (page) => page.locator('#tour-name').innerText(), next = (page) => page.locator('.tour-next').click();
// Walks to the end and checks at each step that the words are on the screen and do not cover what they are about.
async function walk(page, settle = 380, most = 9) {
  const names = [];
  while (await box(page).count()) {
    assert.ok(names.length < most, 'the tutorial does not end'); names.push(await name(page)); await page.waitForTimeout(settle);
    const look = () => page.evaluate(() => {
      const c = document.querySelector('.tour-card').getBoundingClientRect(), h = document.querySelector('.tour-hole').getBoundingClientRect(), plain = !!document.querySelector('.tour-plain');
      return [c.left < 0 || c.top < 0 || c.right > innerWidth + 1 || c.bottom > innerHeight + 1 ? 'the words are off the screen' : '', !plain && (h.bottom < 10 || h.top > innerHeight - 10 || h.width < 20) ? 'the light is off the screen' : '', !plain && h.left < c.right - 1 && h.right > c.left + 1 && h.top < c.bottom - 1 && h.bottom > c.top + 1 ? 'the words cover the light' : ''].filter(Boolean).join(', ');
    });
    // While a page still settles the light is a frame behind it, more so on a busy machine: it gets a moment to catch up.
    let bad = await look(); for (let i = 0; bad && i < 10; i++) { await page.waitForTimeout(50); bad = await look(); }
    assert.equal(bad, '', names.at(-1)); await next(page);
  }
  return names;
}
const again = async (t) => { await t.page.reload(); await t.page.locator('.nav-tab').first().waitFor({ state: 'attached' }); await t.page.waitForTimeout(200); };

export const tutorial = [
  ...[[390, 844], [360, 640], [1280, 860]].map(([width, height]) => ({ name: 'Tutorial: the ghost finger leads to a first invoice at ' + width + ' by ' + height, with: { tour: true, width, height }, run: async (t) => {
    const { page } = t; await box(page).waitFor(); assert.equal(await name(page), 'Welcome'); await t.tap('Show me');
    // Where the finger points is where the press goes, on the page itself.
    const at = async (title) => { await page.waitForFunction((x) => document.querySelector('#tour-name')?.textContent === x && !document.querySelector('.tour-wait'), title); await page.waitForTimeout(500); assert.ok(await page.evaluate(() => { const c = document.querySelector('.tour-card').getBoundingClientRect(); return c.left >= 0 && c.top >= 0 && c.right <= innerWidth + 1 && c.bottom <= innerHeight + 1; }), title + ': the words are off the screen'); };
    const finger = async () => { const h = await page.evaluate(() => { const r = document.querySelector('.tour-hand').getBoundingClientRect(); return [r.left, r.top]; }); await page.mouse.click(...h); };
    await at('Press here'); await page.mouse.click(4, height / 2); assert.equal(await page.evaluate(() => document.body.dataset.screen), 'home', 'a press in the dark did something'); await finger();
    await at('Who is it for?'); await page.keyboard.type('Harbour & Pine'); await page.keyboard.press('Enter');
    await at('What did you do?'); await finger(); await page.keyboard.type('Refit'); await next(page);
    await at('Your price'); await page.keyboard.type('250'); await next(page);
    await at('And you?'); await page.keyboard.type('Rowan'); await page.keyboard.press('Enter');
    await at('That’s it. Press here'); await finger();
    await at('Send it'); await next(page); assert.equal(await box(page).count(), 0); assert.ok(await page.getByRole('dialog', { name: 'Save or send' }).isVisible()); assert.match(await page.locator('.shown').innerText(), /Harbour & Pine[^]*250\.00/);
    await page.keyboard.press('Escape'); await t.go('home'); await again(t); assert.equal(await box(page).count(), 0, 'it came back by itself'); await t.go('new/quote'); assert.equal(await box(page).count(), 0);
    return '7 steps, then nothing more by itself';
  } })),
  { name: 'Tutorial: left alone or left behind, a guide gets out of the way', with: { tour: true }, run: async (t) => {
    const { page } = t; await box(page).waitFor(); await t.tap('Show me'); await page.waitForTimeout(400); await next(page); await page.waitForFunction(() => document.body.dataset.screen === 'new'); await page.waitForTimeout(500);
    await page.goBack(); await page.waitForFunction(() => document.body.dataset.screen === 'home'); await page.waitForFunction(() => !document.querySelector('.tour'), null, { timeout: 7000 });
    await t.go('help'); await t.tap('Keep a copy'); await page.waitForTimeout(700); await page.keyboard.press('Escape'); assert.equal(await box(page).count(), 0);
    await t.go('help'); await t.tap('Change the colours'); await page.waitForTimeout(700); await t.tap('Skip'); assert.equal(await box(page).count(), 0); await page.locator('#main summary').filter({ hasText: 'Colours' }).click(); return 'Back, Escape and Skip';
  } },
  { name: 'Tutorial: every guide in Help reaches its end', with: { reducedMotion: 'reduce' }, run: async (t) => {
    const { page } = t; await t.seed([{ to: 'Olive Tree Dental', lines: [['Posters', 2, 40]] }]); await t.go('help'); const all = await page.locator('#main .go-row strong').allInnerTexts(); assert.equal(all.length, 10);
    for (const job of all) {
      await page.evaluate(() => document.querySelectorAll('dialog.sheet[open]').forEach((d) => d.close())); await t.go('help'); await page.locator('#main .go-row').filter({ hasText: job }).click(); await page.waitForFunction(() => document.querySelector('.tour') && !document.querySelector('.tour-wait'));
      const total = Number((await page.locator('.tour-dots').getAttribute('aria-label').catch(() => '1 of 1', { timeout: 300 })).split(' of ')[1]); let done = 0;
      while (await box(page).count()) { assert.ok(done < 9, job + ' does not end'); await page.waitForFunction(() => !document.querySelector('.tour-wait'), null, { timeout: 6000 }); done++; await next(page); await page.waitForTimeout(60); }
      assert.equal(done, total, job);
    }
    return all.length + ' guides';
  } },
  { name: 'Tutorial: skipped, and then wanted after all', with: { tour: true }, run: async (t) => {
    const { page } = t; await box(page).waitFor(); await t.tap('Skip'); assert.equal(await box(page).count(), 0);
    await t.go('new/invoice'); assert.equal(await box(page).count(), 0, 'Skip was not taken as skip'); await again(t); await t.go('home'); assert.equal(await box(page).count(), 0);
    await page.locator('#main .help').click(); await page.waitForFunction(() => document.body.dataset.screen === 'help');
    await t.tap('Look around'); await box(page).waitFor(); assert.equal(await name(page), 'Make an invoice'); await page.keyboard.press('Escape'); assert.equal(await box(page).count(), 0);
    await t.go('settings'); await page.locator('#main a[href="#help"]').click(); await page.waitForFunction(() => document.body.dataset.screen === 'help'); return 'from Home and from Settings';
  } },
  { name: 'Tutorial: a tap on the lit button does its job, the Back key closes it', with: { tour: true }, run: async (t) => {
    const { page } = t; await box(page).waitFor(); await page.mouse.click(5, 5); assert.equal(await name(page), 'Welcome', 'a stray tap started it'); await t.tap('Skip');
    await t.go('help'); await t.tap('Look around'); await box(page).waitFor(); await page.waitForTimeout(380); const b = await page.locator('.doors a[href="#new/invoice"]').boundingBox(); await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
    await page.waitForFunction(() => document.body.dataset.screen === 'new'); await page.locator('#main .help').click(); await box(page).waitFor(); assert.equal(await name(page), 'Who is it for?');
    await page.goBack(); await page.waitForFunction(() => document.body.dataset.screen !== 'new'); assert.equal(await box(page).count(), 0);
    return 'opened a new invoice';
  } },
  { name: 'Tutorial: by keyboard alone', with: { tour: true, width: 1280, height: 860 }, run: async (t) => {
    const { page } = t; await box(page).waitFor(); await page.keyboard.press('Escape'); await t.go('help'); await t.tap('Look around'); await box(page).waitFor(); assert.equal(await name(page), 'Make an invoice');
    await page.keyboard.press('ArrowRight'); assert.equal(await name(page), 'Got a bill?'); await page.keyboard.press('ArrowLeft'); assert.equal(await name(page), 'Make an invoice');
    for (let i = 0; i < 6; i++) { await page.keyboard.press('Tab'); assert.ok(await page.evaluate(() => document.activeElement === document.body || !!document.activeElement.closest('.tour')), 'Tab went behind the tutorial'); }
    await page.keyboard.press('Escape'); assert.equal(await box(page).count(), 0); return 'Enter, arrows, Tab, Escape';
  } },
  { name: 'Tutorial: with storage switched off it shows once and gets out of the way', with: { tour: true, before: () => { Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('denied', 'SecurityError'); } }); } }, run: async (t) => {
    const { page } = t; await box(page).waitFor(); await t.tap('Skip'); await t.go('new/invoice'); await t.go('home'); assert.equal(await box(page).count(), 0); return 'once';
  } },
  ...[[320, 568], [390, 844], [844, 390], [1280, 860]].map(([width, height]) => ({ name: 'Tutorial: every screen at ' + width + ' by ' + height, with: { width, height, reducedMotion: 'reduce' }, run: async (t) => {
    const { page } = t, ids = await t.seed([{ to: 'Northlight Bakery', days: -60, lines: [['Menu design', 6, 85]], from: { name: 'Rowan Studio' } }, { to: 'Olive Tree Dental', lines: [['Posters', 2, 40]] }]); let steps = 0;
    await t.read([{ name: 'bill.pdf', bytes: (await t.bill({ number: 'NW-7' })).bytes }]); await page.waitForFunction(() => /^#read\/0/.test(location.hash));
    const screens = ['read/0', 'read', 'home', 'invoices', 'bills', 'customers', 'customer/Northlight%20Bakery', 'reports', 'settings', 'scan', 'work', 'notes', 'edit/' + ids[0], 'new/quote'];
    for (const route of screens) { await t.go(route === 'home' ? 'help' : route); if (route === 'home') { await t.tap('Look around'); await box(page).waitFor(); } else await page.locator('#main .help').click(); assert.ok(await box(page).count(), route + ' has nothing to show'); steps += (await walk(page, 60)).length; }
    await t.go('read/0'); await t.tap('Save as…'); await page.waitForFunction(() => document.body.dataset.screen === 'format'); await page.locator('#main .help').click(); steps += (await walk(page, 60)).length;
    await t.go('read/0'); await page.waitForTimeout(500); await t.shot('tour-bill-' + width);
    return screens.length + 1 + ' screens, ' + steps + ' steps';
  } })),
];
