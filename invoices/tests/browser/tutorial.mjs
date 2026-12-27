// The tutorial: it finds people the first time, points at what is really there, can be skipped, and can be had again.
import assert from 'node:assert/strict';

const box = (page) => page.locator('dialog.tour[open]'), name = (page) => page.locator('#tour-name').innerText(), next = (page) => page.locator('.tour-next').click();
// Walks to the end and checks at each step that the words are on the screen and do not cover what they are about.
async function walk(page, settle = 380, most = 9) {
  const names = [];
  while (await box(page).count()) {
    assert.ok(names.length < most, 'the tutorial does not end'); names.push(await name(page)); await page.waitForTimeout(settle);
    const bad = await page.evaluate(() => {
      const c = document.querySelector('.tour-card').getBoundingClientRect(), h = document.querySelector('.tour-hole').getBoundingClientRect(), plain = !!document.querySelector('.tour-plain');
      return [c.left < 0 || c.top < 0 || c.right > innerWidth + 1 || c.bottom > innerHeight + 1 ? 'the words are off the screen' : '', !plain && (h.bottom < 10 || h.top > innerHeight - 10 || h.width < 20) ? 'the light is off the screen' : '', !plain && h.left < c.right - 1 && h.right > c.left + 1 && h.top < c.bottom - 1 && h.bottom > c.top + 1 ? 'the words cover the light' : ''].filter(Boolean).join(', ');
    });
    assert.equal(bad, '', names.at(-1)); await next(page);
  }
  return names;
}
const again = async (t) => { await t.page.reload(); await t.page.locator('.nav-tab').first().waitFor({ state: 'attached' }); await t.page.waitForTimeout(200); };

export const tutorial = [
  { name: 'Tutorial: the first time, to a first invoice', with: { tour: true }, run: async (t) => {
    const { page } = t; await box(page).waitFor();
    assert.equal(await name(page), 'Welcome to Docodile Invoices');
    for (let i = 0; i < 7; i++) await next(page);
    assert.equal(await page.locator('.tour-next').innerText(), 'Make my first invoice'); await next(page);
    await page.waitForFunction(() => document.body.dataset.screen === 'new'); await box(page).waitFor(); assert.equal(await name(page), 'Who is it for?');
    const steps = await walk(page); await t.type('to.name', 'Harbour & Pine');
    await t.go('home'); await again(t); assert.equal(await box(page).count(), 0, 'it came back by itself'); await t.go('new/quote'); assert.equal(await box(page).count(), 0);
    return '8 steps on Home, ' + steps.length + ' in the maker';
  } },
  { name: 'Tutorial: skipped, and then wanted after all', with: { tour: true }, run: async (t) => {
    const { page } = t; await box(page).waitFor(); await t.tap('Skip'); assert.equal(await box(page).count(), 0);
    await t.go('new/invoice'); assert.equal(await box(page).count(), 0, 'Skip was not taken as skip'); await again(t); await t.go('home'); assert.equal(await box(page).count(), 0);
    await t.tap('Show me around this screen'); assert.equal(await name(page), 'Welcome to Docodile Invoices'); await page.keyboard.press('Escape'); assert.equal(await box(page).count(), 0);
    await t.go('settings'); await t.tap('Start the tutorial'); await box(page).waitFor(); assert.equal(await name(page), 'Welcome to Docodile Invoices');
    return 'from Home and from Settings';
  } },
  { name: 'Tutorial: a tap on the lit button does its job, the Back key closes it', with: { tour: true }, run: async (t) => {
    const { page } = t; await box(page).waitFor(); await page.mouse.click(5, 5); assert.equal(await name(page), 'Welcome to Docodile Invoices', 'a stray tap started it');
    await next(page); await page.waitForTimeout(380); const b = await page.locator('.doors a[href="#new/invoice"]').boundingBox(); await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
    await page.waitForFunction(() => document.body.dataset.screen === 'new'); await box(page).waitFor(); assert.equal(await name(page), 'Who is it for?');
    await page.goBack(); await page.waitForFunction(() => document.body.dataset.screen === 'home'); assert.equal(await box(page).count(), 0);
    return 'opened a new invoice';
  } },
  { name: 'Tutorial: by keyboard alone', with: { tour: true, width: 1280, height: 860 }, run: async (t) => {
    const { page } = t; await box(page).waitFor(); await page.keyboard.press('Enter'); assert.equal(await name(page), 'Start here');
    await page.keyboard.press('ArrowRight'); assert.equal(await name(page), 'Or in one line'); await page.keyboard.press('ArrowLeft'); assert.equal(await name(page), 'Start here');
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
    for (const route of screens) { await t.go(route); await page.locator('#main .help').click(); assert.ok(await box(page).count(), route + ' has nothing to show'); steps += (await walk(page, 60)).length; }
    await t.go('read/0'); await t.tap('Save as…'); await page.waitForFunction(() => document.body.dataset.screen === 'format'); await page.locator('#main .help').click(); steps += (await walk(page, 60)).length;
    await t.go('read/0'); await page.waitForTimeout(500); await t.shot('tour-bill-' + width);
    return screens.length + 1 + ' screens, ' + steps + ' steps';
  } })),
];
