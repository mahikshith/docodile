// A second check of the e-invoice engine: random invoices, beyond the fixed ones in invoices.mjs.
//   node fuzz.mjs <outDir> <count> [seed]
// Writes outDir/<rules>/<n>-<format>.xml for every invoice the engine accepts and
// prints why the others were stopped. Also checks, without the engine's own
// reader, that the payable amount and the VAT in the file equal what the PDF shows.
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
const DIST = new URL('../../dist/', import.meta.url).href;
const { FORMATS, einvoiceXml } = await import(DIST + 'einvoice.js');
const { emptyInvoice, emptyLine, normalize, totals } = await import(DIST + 'invoice-model.js');

const out = process.argv[2], count = Number(process.argv[3] || 200);
let s = Number(process.argv[4] || 20261213) >>> 0;
const rnd = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
const pick = (list) => list[Math.floor(rnd() * list.length)];
const chance = (p) => rnd() < p;
const money = (max, dec = 2) => Math.round(rnd() * max * 10 ** dec) / 10 ** dec;

const WORDS = ['Consulting', 'Übersetzung & Lektorat', 'Hosting <basic>', 'Café "crème"', 'Wartung', 'Écran 27"', "O'Brien's fee", 'Licence – annual', 'Schulung 👩‍🏫', 'Reisekosten', '日本語の項目', 'Item\twith tab', 'Line\nbreak', '   ', 'x'.repeat(300)];
const UNITS = ['', 'h', 'hours', 'Std', 'pcs', 'Stück', 'day', 'month', 'kg', 'm²', 'project', 'box', 'licences', 'km', 'Seiten'];
const PARTIES = {
  DE: { name: 'Muster & Söhne GmbH', street: 'Hauptstraße 5', city: 'Berlin', post: '10115', vat: 'DE123456789', peppol: '9930:DE123456789' },
  FR: { name: 'Société Générale d’Édition SARL', street: '12 rue de la Paix', city: 'Paris', post: '75001', vat: 'FR12345678901', peppol: '9957:FR12345678901' },
  NL: { name: 'Van der Berg B.V.', street: 'Keizersgracht 100', city: 'Amsterdam', post: '1015 AA', vat: 'NL123456789B01', peppol: '0106:12345678' },
  GB: { name: 'Smith <& Sons> Ltd', street: '1 High Street', city: 'London', post: 'SW1A 1AA', vat: 'GB123456789', peppol: '9932:GB123456789' },
  US: { name: 'Brightside "Studio" LLC', street: '48 Harbor Street', city: 'Portland, OR', post: '97204', vat: '', peppol: '0060:123456789' },
  AT: { name: 'Österreichische Beispiel AG', street: 'Ring 1', city: 'Wien', post: '1010', vat: 'ATU12345678', peppol: '9914:ATU12345678' },
  IE: { name: 'Ó Murchú Teoranta', street: '5 Grafton Street', city: 'Dublin 2', post: 'D02 AF30', vat: 'IE1234567T', peppol: '9935:IE1234567T' },
  BE: { name: 'Exemple SPRL', street: 'Rue Neuve 1', city: 'Bruxelles', post: '1000', vat: 'BE0123456749', peppol: '0208:0123456749' },
};

function invoice(i) {
  const inv = emptyInvoice(new Date('2026-06-15T12:00:00Z'));
  const sc = pick(['DE', 'DE', 'FR', 'NL', 'GB', 'AT', 'IE', 'BE', 'US']), bc = pick(Object.keys(PARTIES));
  const S = PARTIES[sc], B = PARTIES[bc];
  const currency = pick(['EUR', 'EUR', 'EUR', 'USD', 'GBP', 'JPY', 'CHF', 'SEK']);
  const big = currency === 'JPY' ? 100 : 1;
  const zero = pick(['Z', 'E', 'AE', 'K', 'G', 'O', 'Z', 'E']);
  const allZero = chance(0.25);
  const rates = allZero ? [0] : pick([[19], [19, 7], [20], [21, 9, 0], [8.5], [25], [20, 5], [7.7], [19, 0]]);
  inv.taxes = rates.map((rate, k) => ({ id: 't' + (k + 1), name: 'VAT ' + rate, rate }));
  const nLines = pick([1, 1, 2, 3, 5, 8, 20, 60]);
  inv.lines = Array.from({ length: nLines }, (_, k) => {
    const neg = chance(0.06);
    const qty = pick([1, 1, 2, 3, 7.5, 0.25, 12, 100, 1.333, 1000, 0.001]) * (chance(0.04) ? -1 : 1);
    const l = { ...emptyLine(), id: 'f' + i + '_' + k, description: pick(WORDS), details: chance(0.3) ? pick(WORDS) : '', quantity: qty, unit: pick(UNITS), rate: (neg ? -1 : 1) * money(pick([5, 50, 500, 5000]) * big, currency === 'JPY' ? 0 : pick([2, 2, 2, 3, 0])) };
    if (chance(0.25)) { l.discountType = pick(['percent', 'amount']); l.discount = l.discountType === 'percent' ? pick([5, 10, 12.5, 33.333, 100]) : money(20 * big); }
    l.tax = chance(0.1) ? 'none' : pick(inv.taxes).id;
    if (inv.taxes.length === 1 && chance(0.6)) l.tax = null;
    return l;
  });
  Object.assign(inv, {
    kind: chance(0.15) ? 'credit' : 'invoice', number: pick(['INV-', 'RE/2026/', '№ ', 'A&B-']) + (1000 + i), date: '2026-06-15', terms: pick(['net30', 'net14', 'receipt', 'custom']), po: chance(0.5) ? 'PO-' + i : '', currency,
    taxMode: chance(0.3) ? 'inclusive' : 'exclusive', reverseCharge: !allZero && chance(0.05),
    discount: chance(0.3) ? pick([5, 7.5, 10, 2.25]) : 0, discountType: 'percent',
    shipping: chance(0.3) ? money(30 * big, currency === 'JPY' ? 0 : 2) : 0, shippingTaxed: chance(0.5),
    roundTo: chance(0.1) ? pick([0.05, 1]) : 0,
    payments: chance(0.2) ? [{ id: 'p1', date: '2026-06-16', note: 'deposit', amount: money(40 * big, currency === 'JPY' ? 0 : 2) }] : [],
    notes: chance(0.5) ? 'Thank you.\n#Note <with> & marks' : '', termsText: chance(0.4) ? '#SKONTO#TAGE=14#PROZENT=2.00#\nPay within 30 days & no later.' : '',
    from: { name: S.name, address: `${S.street}\n${S.post} ${S.city}\n${sc}`, email: 'billing@seller.example', phone: '+49 30 1234567', website: '', taxId: S.vat },
    to: { name: B.name, address: `${B.street}\n${B.post} ${B.city}`, email: 'ap@buyer.example', phone: '', taxId: B.vat },
    pay: { type: 'none', name: S.name, iban: 'DE89370400440532013000', bic: 'COBADEFFXXX', upi: '', reference: '' },
  });
  if (inv.discount && chance(0.4)) { inv.discountType = 'amount'; inv.discount = money(15 * big, currency === 'JPY' ? 0 : 2); }
  inv.einvoice = { format: 'en-ubl', sellerStreet: S.street, sellerCity: S.city, sellerPostcode: S.post, sellerCountry: sc, sellerVatId: zero === 'O' && allZero ? '' : (S.vat || 'DE811111111'), sellerRegistration: sc === 'NL' ? '12345678' : 'REG ' + (100 + i),
    sellerContact: 'A. Seller', sellerPhone: '+49 30 1234567', sellerEmail: 'billing@seller.example', sellerEndpoint: 'billing@seller.example',
    buyerStreet: B.street, buyerCity: B.city, buyerPostcode: B.post, buyerCountry: bc, buyerVatId: zero === 'O' && allZero ? '' : (B.vat || (zero === 'AE' || zero === 'K' ? 'FR99999999999' : '')), buyerReference: '04011000-12345-03', buyerEndpoint: 'ap@buyer.example',
    deliveryDate: chance(0.7) ? '2026-06-10' : '', zeroCategory: zero, exemptReason: chance(0.5) ? 'Exempt under § 19 "small business" & more' : '', payMeans: pick(['58', '58', '30', '10', '1']) };
  return { inv: normalize(inv, new Date('2026-06-15T12:00:00Z')), S, B };
}

rmSync(out, { recursive: true, force: true });
const why = new Map(), made = {}, wrong = [];
let threw = 0;
for (let i = 0; i < count; i++) {
  const { inv, S, B } = invoice(i);
  for (const f of FORMATS) {
    const copy = structuredClone(inv);
    copy.einvoice.format = f.id;
    if (f.id === 'peppol') { copy.einvoice.sellerEndpoint = S.peppol; copy.einvoice.buyerEndpoint = B.peppol; }
    let got;
    try { got = einvoiceXml(copy); } catch (e) { threw++; console.log('THREW', i, f.id, e.message); continue; }
    if (!got.xml && process.env.DEBUG_SUMS && f.id === 'en-ubl' && got.problems.some((p) => String(p.rule).startsWith('BR-CO') && /sums/.test(p.text))) { const t = totals(copy); const { buildEinvoice } = await import(DIST + 'einvoice.js'); const m = buildEinvoice(copy).model; console.log('SUMS', i, got.problems.filter((p) => /sums/.test(p.text)).map((p) => p.rule).join(','), 'mode', copy.taxMode, copy.currency, 'rc', copy.reverseCharge, 'disc', copy.discount, copy.discountType, 'ship', copy.shipping, copy.shippingTaxed, 'round', copy.roundTo, 'zero', copy.einvoice.zeroCategory, 'taxes', JSON.stringify(t.taxes.map((x) => [x.rate, x.base, x.amount])), 'tot', t.total, 'bal', t.balance, 'vat', JSON.stringify((m.vat || []).map((v) => [v.cat, v.rate, v.taxable, v.tax])), 'rounding', m.rounding, 'lines', copy.lines.length); }
    if (!got.xml) { for (const p of got.problems) { const k = f.id + ' | ' + (p.rule || '?') + ' | ' + p.text.slice(0, 90); why.set(k, (why.get(k) || 0) + 1); } continue; }
    const dir = join(out, f.rules); mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, String(i).padStart(4, '0') + '-' + f.id + '.xml'), got.xml);
    made[f.id] = (made[f.id] || 0) + 1;
    // Independent of the engine's reader: payable and VAT in the file against the PDF's sums.
    const t = totals(copy), d = t.decimals, want = (t.balance / 10 ** d).toFixed(d), wantTax = (t.tax / 10 ** d).toFixed(d);
    const pay = got.xml.match(/<(?:cbc:PayableAmount|ram:DuePayableAmount)[^>]*>([^<]+)</)?.[1];
    const tax = f.syntax === 'cii' ? got.xml.match(/<ram:TaxTotalAmount[^>]*>([^<]+)</)?.[1] : got.xml.match(/<cac:TaxTotal>\s*<cbc:TaxAmount[^>]*>([^<]+)</)?.[1];
    if (Number(pay) !== Number(want)) wrong.push(`${i} ${f.id}: payable ${pay} but the invoice says ${want}`);
    if (Number(tax) !== Number(wantTax)) wrong.push(`${i} ${f.id}: VAT ${tax} but the invoice says ${wantTax}`);
    if (/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(got.xml)) wrong.push(`${i} ${f.id}: control character in the file`);
  }
}
console.log('made', JSON.stringify(made), 'threw', threw);
console.log('sum mismatches:', wrong.length); for (const w of wrong.slice(0, 25)) console.log('  ' + w);
console.log('stopped, by reason:'); for (const [k, n] of [...why].sort((a, b) => b[1] - a[1]).slice(0, 60)) console.log('  ' + n + '  ' + k);
