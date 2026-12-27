// Tax by country: what the maker asks, what it works out and what the page says.
import assert from 'node:assert/strict';

const has = (text, ...words) => { for (const w of words) assert.ok(text.replace(/\s+/g, ' ').includes(w), 'missing "' + w + '" in: ' + text.replace(/\s+/g, ' ').slice(0, 500)); };
const MH = '27AAPFU0939F1ZV', KA = (t) => t.lib(async (s) => { const { idTrouble } = await import('./tax-rules.js'); return [...'0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ'].map((c) => s + c).find((x) => !idTrouble('IN', x)); }, '29AAPFU0939F1Z');

export const lands = [
  { name: 'India: a GSTIN typed makes it a tax invoice, and the states pick the tax', limit: 90, run: async (t) => {
    const { page } = t; await t.go('new/invoice'); await t.type('to.name', 'Patel Traders'); await t.type('l.what', 'Office chairs'); await t.type('l.p', '4500'); await t.open('from'); await t.type('from.name', 'Rao Furniture'); await t.type('from.address', '12 Linking Road, Mumbai'); await t.type('from.tax', MH.slice(0, -1) + 'X');
    await page.locator('[data-k="land"]').selectOption('IN'); has(await page.locator('[data-part=from]').innerText(), 'Check this GSTIN for a slip'); await t.type('from.tax', MH); await page.locator('[data-k^="l.c."]').waitFor(); assert.ok(!(await page.locator('[data-part=from]').innerText()).includes('slip'));
    await t.type('l.c', '9401'); await t.open('money'); await page.getByRole('button', { name: '18%', exact: true }).click(); has(await page.locator('.sums').innerText(), 'CGST 9%', 'SGST 9%', '405.00'); has(await page.locator('[data-part=money]').innerText(), 'both in Maharashtra'); await t.shot('india-tax');
    await t.tap('Address, email, tax ID'); await t.type('to.tax', await KA(t)); await page.waitForFunction(() => /IGST 18%/.test(document.querySelector('.sums').innerText)); has(await page.locator('[data-part=money]').innerText(), 'from Maharashtra to Karnataka'); await page.locator('[data-part=lines]').scrollIntoViewIfNeeded(); await t.shot('india-lines');
    await t.tap('Save or send'); has(await page.locator('.checks').innerText(), 'signature'); await page.waitForTimeout(500); await t.shot('india-send'); await page.keyboard.press('Escape'); await page.waitForTimeout(400);
    for (const [name, kind] of [['PDF', 'pdf'], ['Word', 'docx'], ['Excel', 'xlsx']]) { const words = await t.words((await t.saveAs(name)).bytes, kind); has(words.toLowerCase(), 'tax invoice', 'gstin', '9401', 'place of supply', 'karnataka', 'igst'); }
  } },
  { name: 'India: the government code prints, and nonsense is refused', limit: 60, run: async (t) => {
    const { page } = t, [id] = await t.seed([{ to: 'Patel', land: 'IN', currency: 'INR', from: { name: 'Rao', taxId: MH } }]); await t.go('edit/' + id); await t.open('money'); await t.tap('Add the government QR code'); await page.locator('dialog textarea').fill('hello'); await t.tap('Add it'); has(await page.locator('dialog').innerText(), 'no signed QR code');
    const irn = 'cd'.repeat(32), b = (o) => Buffer.from(JSON.stringify(o)).toString('base64url'), qr = b({ alg: 'RS256' }) + '.' + b({ data: JSON.stringify({ Irn: irn, SellerGstin: MH, BuyerGstin: MH, DocNo: 'INV-1', DocTyp: 'INV', DocDt: '27/12/2026', TotInvVal: 118, ItemCnt: 1, MainHsnCode: '9401', IrnDt: '2026-12-27 10:00:00' }) }) + '.' + 'sQ9'.repeat(114);
    await page.locator('dialog textarea').fill(JSON.stringify({ Irn: irn, AckNo: 11201, SignedQRCode: qr })); await t.tap('Add it'); await page.getByText('Government QR code added').waitFor(); const f = await t.saveAs('PDF'); has((await t.words(f.bytes, 'pdf')).replace(/\s/g, ''), irn, '11201');
  } },
  { name: 'Other countries: Australia, the UK, Italy and a Social Security number', run: async (t) => {
    const { page } = t; await t.go('new/invoice'); await t.type('l.what', 'Work'); await t.type('l.p', '500'); await t.open('from'); await page.locator('[data-k="land"]').selectOption('AU'); has(await page.locator('[data-part=from]').innerText(), 'Your ABN'); await t.type('from.tax', '51 824 753 556');
    await t.open('money'); assert.match(await page.locator('[data-k="preset"] option').nth(1).innerText(), /Australia/); await page.locator('[data-k="preset"]').selectOption({ label: 'Australia GST 10%' }); has((await t.words((await t.saveAs('PDF')).bytes, 'pdf')).toLowerCase(), 'tax invoice', 'abn');
    await page.locator('[data-k="land"]').selectOption('IT'); has(await page.locator('[data-part=from]').innerText(), 'approved software'); await page.locator('[data-k="land"]').selectOption('US'); await t.type('from.tax', '123-45-6789'); has(await page.locator('[data-part=from]').innerText(), 'Social Security'); await page.locator('[data-k="land"]').selectOption('IN'); await page.locator('.rate').first().waitFor(); await page.locator('[data-k="land"]').selectOption('GB'); assert.equal(await page.locator('.rate').count(), 0);
  } },
];
