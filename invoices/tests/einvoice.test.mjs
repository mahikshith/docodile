import test from 'node:test';
import assert from 'node:assert/strict';
import { DOMParser } from '@xmldom/xmldom';
import { FORMATS, FACTURX, buildEinvoice, einvoiceXml, readEinvoice, makerFromEinvoice, guessAddress, prefillEinvoice, toCii, vatIdOf, unitCode, countryCode } from '../dist/einvoice.js';
import { normalize, emptyInvoice } from '../dist/invoice-model.js';
import { CASES, baseInvoice, forFormat } from '../scripts/einvoice-bench/invoices.mjs';

globalThis.DOMParser = DOMParser;

const NS = {
  ubl: 'urn:oasis:names:specification:ubl:schema:xsd:Invoice-2',
  credit: 'urn:oasis:names:specification:ubl:schema:xsd:CreditNote-2',
  cii: 'urn:un:unece:uncefact:data:standard:CrossIndustryInvoice:100',
};
const cents = (n) => Math.round((n ?? 0) * 100);
const parse = (xml) => {
  let error = '';
  const doc = new DOMParser({ onError: (level, msg) => { if (level !== 'warning') error = msg; } }).parseFromString(xml, 'application/xml');
  assert.equal(error, '', 'parses');
  return doc;
};
// Every BR-CO sum, on the numbers read back out of the file.
function sumsHold(x, label) {
  const T = x.totals, sum = (list, f) => list.reduce((n, v) => n + cents(f(v)), 0);
  const allow = x.allowanceCharges.filter((c) => !c.charge), charge = x.allowanceCharges.filter((c) => c.charge);
  assert.equal(cents(T.lineNet), sum(x.lines, (l) => l.net), label + ' BR-CO-10');
  assert.equal(cents(T.allowances), sum(allow, (a) => a.amount), label + ' BR-CO-11');
  assert.equal(cents(T.charges), sum(charge, (c) => c.amount), label + ' BR-CO-12');
  assert.equal(cents(T.taxExclusive), cents(T.lineNet) - cents(T.allowances) + cents(T.charges), label + ' BR-CO-13');
  assert.equal(cents(T.tax), sum(x.vat, (v) => v.tax), label + ' BR-CO-14');
  assert.equal(cents(T.taxInclusive), cents(T.taxExclusive) + cents(T.tax), label + ' BR-CO-15');
  assert.equal(cents(T.payable), cents(T.taxInclusive) - cents(T.paid) + cents(T.rounding), label + ' BR-CO-16');
  for (const v of x.vat) {
    const same = (c) => c.cat === v.cat && (c.rate ?? 0) === (v.rate ?? 0);
    const base = sum(x.lines.filter(same), (l) => l.net) - sum(allow.filter(same), (a) => a.amount) + sum(charge.filter(same), (c) => c.amount);
    assert.equal(cents(v.taxable), base, label + ' BR-' + v.cat + '-08');
    if (v.cat === 'S') assert.ok(Math.abs(cents(v.tax) - cents(v.taxable) * v.rate / 100) < 100, label + ' BR-CO-17');
    else assert.equal(cents(v.tax), 0, label + ' zero tax in ' + v.cat);
  }
}

test('every bench invoice is written in every format, parses, has the right identifiers and sums', () => {
  let n = 0;
  for (const f of FORMATS) for (const [name, invoice] of CASES) {
    const label = f.id + ' ' + name, got = einvoiceXml(forFormat(invoice, f.id));
    assert.deepEqual(got.problems, [], label);
    assert.ok(got.name.endsWith('-' + f.id + (f.hybrid ? '.pdf' : '.xml')), label);
    const root = parse(got.xml).documentElement;
    const credit = invoice.kind === 'credit';
    assert.equal(root.namespaceURI, f.syntax === 'cii' ? NS.cii : credit ? NS.credit : NS.ubl, label);
    assert.ok(!/producer|creator|author/i.test(got.xml.slice(0, 400)), label + ' no stamp');
    const back = readEinvoice(got.xml);
    assert.ok(back, label + ' reads back');
    assert.equal(back.einvoice.spec, f.spec, label);
    if (f.process) assert.equal(back.einvoice.process, f.process, label);
    assert.equal(back.einvoice.typeCode, credit ? '381' : '380', label);
    assert.equal(back.fields.number, invoice.number, label);
    sumsHold(back.einvoice, label);
    n++;
  }
  assert.ok(n >= 25 * FORMATS.length);
});

test('special characters are escaped and come back as typed', () => {
  const name = 'Müller & Söhne <GmbH> "Qualität" \'x\' 🐊';
  const inv = baseInvoice({ from: { ...baseInvoice().from, name }, lines: [{ ...baseInvoice().lines[0], description: 'A < B & C > D "q" \'s\' 📦' }] });
  for (const f of FORMATS) {
    const got = einvoiceXml(forFormat(inv, f.id));
    assert.ok(got.xml.includes('&amp;') && got.xml.includes('&lt;'), f.id);
    const back = readEinvoice(got.xml);
    assert.equal(back.fields.seller, name, f.id);
    assert.equal(back.lines[0].description, 'A < B & C > D "q" \'s\' 📦', f.id);
  }
});

test('the Factur-X guideline can be put in a CII file', () => {
  const { model } = buildEinvoice(forFormat(baseInvoice(), 'en-cii'));
  assert.ok(toCii(model, { guideline: FACTURX.en16931 }).includes(FACTURX.en16931));
});

test('each needed field raises a problem and clears it', () => {
  const xr = (change) => { const inv = baseInvoice(); change(inv); return buildEinvoice(inv).problems; };
  assert.deepEqual(xr(() => {}), []);
  const cases = [
    ['sellerCity', (i) => { i.einvoice.sellerCity = ''; }], ['sellerPostcode', (i) => { i.einvoice.sellerPostcode = ''; }], ['sellerCountry', (i) => { i.einvoice.sellerCountry = ''; }],
    ['sellerContact', (i) => { i.einvoice.sellerContact = ''; }], ['sellerPhone', (i) => { i.einvoice.sellerPhone = ''; }], ['sellerEmail', (i) => { i.einvoice.sellerEmail = ''; }],
    ['sellerEndpoint', (i) => { i.einvoice.sellerEndpoint = ''; }], ['buyerEndpoint', (i) => { i.einvoice.buyerEndpoint = ''; }],
    ['buyerCity', (i) => { i.einvoice.buyerCity = ''; }], ['buyerPostcode', (i) => { i.einvoice.buyerPostcode = ''; }], ['buyerCountry', (i) => { i.einvoice.buyerCountry = ''; }],
    ['buyerReference', (i) => { i.einvoice.buyerReference = ''; }], ['from.name', (i) => { i.from.name = ''; }], ['to.name', (i) => { i.to.name = ''; }],
    ['iban', (i) => { i.pay.iban = ''; }], ['deliveryDate', (i) => { i.einvoice.deliveryDate = 'soon'; }], ['lines', (i) => { i.lines[0].description = ''; }],
    ['sellerVatId', (i) => { i.einvoice.sellerVatId = ''; i.einvoice.sellerRegistration = ''; i.from.taxId = ''; }],
    ['kind', (i) => { i.kind = 'quote'; }], ['currency', (i) => { i.currency = 'BHD'; }],
  ];
  for (const [field, change] of cases) {
    const inv = baseInvoice(), before = JSON.parse(JSON.stringify(inv));
    change(inv);
    const got = buildEinvoice(inv);
    assert.ok(got.problems.some((p) => p.field === field && p.text && p.rule), field + ' fires');
    assert.equal(einvoiceXml(inv).xml, '', field + ' stops the file');
    assert.deepEqual(buildEinvoice(before).problems, [], field + ' clears');
  }
  // Peppol: a buyer reference or an order number, and Peppol IDs rather than e-mails.
  const p = baseInvoice({ einvoice: { format: 'peppol' } });
  assert.ok(buildEinvoice(p).problems.some((x) => x.field === 'sellerEndpoint' && /Peppol ID/.test(x.text)));
  const ok = forFormat(baseInvoice(), 'peppol');
  assert.deepEqual(buildEinvoice(ok).problems, []);
  ok.po = ''; ok.einvoice.buyerReference = '';
  assert.ok(buildEinvoice(ok).problems.some((x) => x.rule === 'PEPPOL-EN16931-R003'));
  // Not subject to VAT: no VAT ID, so a registration number is needed.
  const o = CASES.find(([n]) => n === 'not-subject')[1];
  assert.deepEqual(buildEinvoice(o).problems, []);
  const o2 = JSON.parse(JSON.stringify(o)); o2.einvoice.sellerRegistration = '';
  assert.deepEqual(buildEinvoice(o2).problems.map((x) => x.rule), ['BR-CO-26']);
  // Intra-community supply needs the customer's VAT ID.
  const k = baseInvoice({ einvoice: { format: 'en-ubl', zeroCategory: 'K', buyerVatId: '' }, taxes: [{ id: 't1', name: 'VAT', rate: 0 }] });
  k.to.taxId = '';
  assert.ok(buildEinvoice(k).problems.some((x) => x.field === 'buyerVatId'));
});

test('an empty or incomplete invoice is stopped, with plain words', () => {
  for (const inv of [emptyInvoice(new Date()), { ...emptyInvoice(new Date()), einvoice: { format: 'xrechnung-cii' } }]) {
    const got = einvoiceXml(inv);
    assert.equal(got.xml, '');
    assert.ok(got.problems.length >= 3);
    for (const p of got.problems) assert.ok(/^[A-Z]/.test(p.text) && !/BR-|PEPPOL/.test(p.text), p.text);
  }
  const twoTaxes = baseInvoice({ taxes: [{ id: 't1', name: 'GST', rate: 5 }, { id: 't2', name: 'PST', rate: 7 }] });
  assert.ok(einvoiceXml(twoTaxes).problems.some((p) => p.rule === 'BR-CO-04'));
});

test('e-invoices read back into the maker and write the same sums again', () => {
  for (const [name, invoice] of CASES.filter(([n]) => ['basic', 'two-rates', 'line-discounts', 'shipping-taxed', 'credit-note', 'exempt', 'reverse-charge', 'payments', 'jpy'].includes(n))) {
    for (const id of ['xrechnung-ubl', 'xrechnung-cii', 'en-ubl', 'en-cii']) {
      const first = einvoiceXml(forFormat(invoice, id)), read = readEinvoice(first.xml);
      assert.equal(read.via, 'einvoice');
      assert.equal(read.status, 'ok', name + ' ' + id + ' ' + JSON.stringify(read.checks.filter((c) => !c.ok)));
      const maker = normalize(makerFromEinvoice(read, new Date('2026-03-01')), new Date('2026-03-01'));
      assert.equal(maker.einvoice.format, id, name + ' ' + id);
      assert.equal(maker.kind, invoice.kind === 'credit' ? 'credit' : 'invoice');
      const again = einvoiceXml(maker);
      assert.deepEqual(again.problems, [], name + ' ' + id);
      const a = read.einvoice.totals, b = readEinvoice(again.xml).einvoice.totals;
      for (const k of ['lineNet', 'tax', 'taxInclusive', 'payable']) assert.equal(cents(b[k]), cents(a[k]), name + ' ' + id + ' ' + k);
    }
  }
});

test('readEinvoice refuses what is not an invoice', () => {
  const good = einvoiceXml(baseInvoice()).xml;
  assert.equal(readEinvoice('<?xml version="1.0"?><!DOCTYPE x [<!ENTITY a "b">]>' + good.replace(/^<\?xml[^>]*>/, '')), null);
  assert.equal(readEinvoice(good.replace('<Invoice', '<!ENTITY x "y"><Invoice')), null);
  assert.equal(readEinvoice('<?xml version="1.0"?><note><to>x</to></note>'), null);
  assert.equal(readEinvoice('<root xmlns="urn:example">' + 'x'.repeat(10) + '</root>'), null);
  assert.equal(readEinvoice('<!doctype html><html><body><p>Invoice</p></body></html>'), null);
  assert.equal(readEinvoice('<html><body>Invoice 1</body></html>'), null);
  assert.equal(readEinvoice('not xml at all'), null);
  assert.equal(readEinvoice(''), null);
  assert.equal(readEinvoice('<a>' + ' '.repeat(20_000_001) + '</a>'), null);
});

test('guessAddress splits addresses from many countries', () => {
  const cases = [
    ['Hauptstraße 5\n10115 Berlin', 'Hauptstraße 5', '10115', 'Berlin', ''],
    ['Marienplatz 8, 80331 München, Deutschland', 'Marienplatz 8', '80331', 'München', 'DE'],
    ['12 rue de la Paix\n75001 Paris\nFrance', '12 rue de la Paix', '75001', 'Paris', 'FR'],
    ['500 SW 5th Ave\nPortland, OR 97204', '500 SW 5th Ave', '97204', 'Portland', 'US'],
    ['350 Fifth Avenue\nNew York, NY 10118', '350 Fifth Avenue', '10118', 'New York', 'US'],
    ['1600 Pennsylvania Avenue NW\nWashington, DC 20500\nUSA', '1600 Pennsylvania Avenue NW', '20500', 'Washington', 'US'],
    ['10 Downing Street\nLondon SW1A 2AA', '10 Downing Street', 'SW1A 2AA', 'London', 'GB'],
    ['221B Baker Street, London NW1 6XE, United Kingdom', '221B Baker Street', 'NW1 6XE', 'London', 'GB'],
    ['Keizersgracht 100\n1015 AA Amsterdam', 'Keizersgracht 100', '1015 AA', 'Amsterdam', 'NL'],
    ['Damrak 1, 1012 AB Amsterdam, Netherlands', 'Damrak 1', '1012 AB', 'Amsterdam', 'NL'],
    ['1 Grafton Street\nDublin 2, D02 AF30', '1 Grafton Street', 'D02 AF30', 'Dublin 2', 'IE'],
    ['Main Street\nGalway H91 E2K3\nIreland', 'Main Street', 'H91 E2K3', 'Galway', 'IE'],
    ['12 MG Road\nBengaluru 560001\nIndia', '12 MG Road', '560001', 'Bengaluru', 'IN'],
    ['Plot 4, Sector 18\nNoida, Uttar Pradesh 201301', 'Plot 4, Sector 18', '201301', 'Noida', 'IN'],
    ['1 Martin Place\nSydney NSW 2000\nAustralia', '1 Martin Place', '2000', 'Sydney', 'AU'],
    ['Collins Street 200\nMelbourne VIC 3000', 'Collins Street 200', '3000', 'Melbourne', 'AU'],
    ['100 Queen St W\nToronto, ON M5H 2N2\nCanada', '100 Queen St W', 'M5H 2N2', 'Toronto', 'CA'],
  ];
  for (const [text, street, postcode, city, country] of cases) {
    const g = guessAddress(text);
    assert.equal(g.street, street, text); assert.equal(g.postcode, postcode, text);
    assert.ok(g.city.startsWith(city), text + ' city ' + g.city); assert.equal(g.country, country, text);
  }
  assert.deepEqual(guessAddress(''), { street: '', city: '', postcode: '', country: '' });
});

test('prefill fills only what is empty, from the rest of the invoice', () => {
  const inv = baseInvoice();
  delete inv.einvoice;
  inv.payment = '';
  const { einvoice: e, pay } = prefillEinvoice(inv);
  assert.equal(e.sellerCity, 'Berlin'); assert.equal(e.sellerPostcode, '10115'); assert.equal(e.buyerCity, 'München');
  assert.equal(e.sellerVatId, 'DE123456789'); assert.equal(e.sellerEndpoint, inv.from.email); assert.equal(e.buyerEndpoint, inv.to.email);
  assert.equal(e.format, 'xrechnung-ubl'); assert.equal(e.payMeans, '58'); assert.equal(pay.iban, inv.pay.iban);
  inv.einvoice = { sellerCity: 'Potsdam' };
  assert.equal(prefillEinvoice(inv).einvoice.sellerCity, 'Potsdam');
  assert.equal(vatIdOf('EIN 12-3456789'), '');
  assert.equal(vatIdOf('VAT: GB 123 4567 89'), 'GB123456789');
  assert.equal(unitCode('hours'), 'HUR'); assert.equal(unitCode('pcs'), 'H87'); assert.equal(unitCode('widgets'), 'C62');
  assert.equal(countryCode('Deutschland'), 'DE'); assert.equal(countryCode('United States'), 'US');
});

test('normalize keeps the e-invoice details, as short strings', () => {
  const inv = normalize({ ...emptyInvoice(new Date()), einvoice: { format: 'peppol', sellerCity: 'x'.repeat(500), buyerReference: 42, junk: 'no', exemptReason: 'y'.repeat(400) } }, new Date());
  assert.equal(inv.einvoice.format, 'peppol');
  assert.equal(inv.einvoice.sellerCity.length, 200);
  assert.equal(inv.einvoice.exemptReason.length, 300);
  assert.equal(inv.einvoice.buyerReference, '42');
  assert.ok(!('junk' in inv.einvoice));
  assert.ok(!('einvoice' in normalize(emptyInvoice(new Date()), new Date())));
});

// Peppol's line rule (R120) allows 0.02 of slack in the currency's unit, not in its smallest coin: a yen
// price that only rounds to the right whole yen fails it.
test('a price worked back from an amount that includes tax is exact to a hundredth, also in yen', () => {
  for (const [quantity, rate] of [[12, 39664], [3, 19010], [7, 999], [1.333, 5000], [1000, 13]]) {
    const inv = baseInvoice({ currency: 'JPY', taxMode: 'inclusive', taxes: [{ id: 't1', name: 'Tax', rate: 10 }], lines: [{ id: 'y1', description: 'Item', quantity, rate, unit: 'pcs' }] });
    const got = einvoiceXml(forFormat(inv, 'peppol'));
    assert.deepEqual(got.problems, []);
    const x = readEinvoice(got.xml).einvoice;
    for (const l of x.lines) assert.ok(Math.abs(l.quantity * l.price - l.allowance - l.net) < 0.005, `${l.quantity} × ${l.price} is ${l.net}`);
  }
});

test('a file with a byte-order mark, or in another encoding, is read from its bytes', () => {
  const xml = einvoiceXml(baseInvoice({ from: { ...baseInvoice().from, name: 'Bäckerei Müßig & Söhne' } })).xml;
  const utf8 = new TextEncoder().encode(xml);
  assert.equal(readEinvoice(new Uint8Array([0xEF, 0xBB, 0xBF, ...utf8])).fields.seller, 'Bäckerei Müßig & Söhne');
  assert.equal(readEinvoice('﻿\n' + xml).fields.seller, 'Bäckerei Müßig & Söhne');
  const latin = xml.replace('encoding="UTF-8"', 'encoding="ISO-8859-1"');
  assert.notEqual(latin, xml);
  assert.equal(readEinvoice(Uint8Array.from(latin, (c) => c.charCodeAt(0))).fields.seller, 'Bäckerei Müßig & Söhne');
  const wide = new Uint8Array(2 + xml.length * 2); wide[0] = 0xFF; wide[1] = 0xFE;
  for (let i = 0; i < xml.length; i++) { wide[2 + i * 2] = xml.charCodeAt(i) & 255; wide[3 + i * 2] = xml.charCodeAt(i) >> 8; }
  assert.equal(readEinvoice(wide).fields.seller, 'Bäckerei Müßig & Söhne');
  assert.equal(readEinvoice(new Uint8Array(20_000_001)), null);
});

// ZUGFeRD 1.0 (2014): the same invoice under older element names and namespaces. Written for this test.
const ZF1 = `<?xml version="1.0" encoding="UTF-8"?>
<rsm:CrossIndustryDocument xmlns:rsm="urn:ferd:CrossIndustryDocument:invoice:1p0" xmlns:ram="urn:un:unece:uncefact:data:standard:ReusableAggregateBusinessInformationEntity:12" xmlns:udt="urn:un:unece:uncefact:data:standard:UnqualifiedDataType:15">
 <rsm:SpecifiedExchangedDocumentContext><ram:GuidelineSpecifiedDocumentContextParameter><ram:ID>urn:ferd:CrossIndustryDocument:invoice:1p0:comfort</ram:ID></ram:GuidelineSpecifiedDocumentContextParameter></rsm:SpecifiedExchangedDocumentContext>
 <rsm:HeaderExchangedDocument><ram:ID>R-2015-77</ram:ID><ram:Name>RECHNUNG</ram:Name><ram:TypeCode>380</ram:TypeCode><ram:IssueDateTime><udt:DateTimeString format="102">20150312</udt:DateTimeString></ram:IssueDateTime></rsm:HeaderExchangedDocument>
 <rsm:SpecifiedSupplyChainTradeTransaction>
  <ram:ApplicableSupplyChainTradeAgreement>
   <ram:SellerTradeParty><ram:Name>Holzwerk Nord KG</ram:Name><ram:PostalTradeAddress><ram:PostcodeCode>24103</ram:PostcodeCode><ram:LineOne>Kai 3</ram:LineOne><ram:CityName>Kiel</ram:CityName><ram:CountryID>DE</ram:CountryID></ram:PostalTradeAddress><ram:SpecifiedTaxRegistration><ram:ID schemeID="VA">DE111222333</ram:ID></ram:SpecifiedTaxRegistration></ram:SellerTradeParty>
   <ram:BuyerTradeParty><ram:Name>Tischlerei Süd</ram:Name><ram:PostalTradeAddress><ram:PostcodeCode>80331</ram:PostcodeCode><ram:LineOne>Tal 9</ram:LineOne><ram:CityName>München</ram:CityName><ram:CountryID>DE</ram:CountryID></ram:PostalTradeAddress></ram:BuyerTradeParty>
   <ram:BuyerOrderReferencedDocument><ram:ID>B-4411</ram:ID></ram:BuyerOrderReferencedDocument>
  </ram:ApplicableSupplyChainTradeAgreement>
  <ram:ApplicableSupplyChainTradeDelivery><ram:ActualDeliverySupplyChainEvent><ram:OccurrenceDateTime><udt:DateTimeString format="102">20150310</udt:DateTimeString></ram:OccurrenceDateTime></ram:ActualDeliverySupplyChainEvent></ram:ApplicableSupplyChainTradeDelivery>
  <ram:ApplicableSupplyChainTradeSettlement>
   <ram:InvoiceCurrencyCode>EUR</ram:InvoiceCurrencyCode>
   <ram:SpecifiedTradeSettlementPaymentMeans><ram:TypeCode>31</ram:TypeCode><ram:PayeePartyCreditorFinancialAccount><ram:IBANID>DE89370400440532013000</ram:IBANID></ram:PayeePartyCreditorFinancialAccount></ram:SpecifiedTradeSettlementPaymentMeans>
   <ram:ApplicableTradeTax><ram:CalculatedAmount currencyID="EUR">40.85</ram:CalculatedAmount><ram:TypeCode>VAT</ram:TypeCode><ram:BasisAmount currencyID="EUR">215.00</ram:BasisAmount><ram:CategoryCode>S</ram:CategoryCode><ram:ApplicablePercent>19.00</ram:ApplicablePercent></ram:ApplicableTradeTax>
   <ram:SpecifiedLogisticsServiceCharge><ram:Description>Versand</ram:Description><ram:AppliedAmount currencyID="EUR">15.00</ram:AppliedAmount><ram:AppliedTradeTax><ram:TypeCode>VAT</ram:TypeCode><ram:CategoryCode>S</ram:CategoryCode><ram:ApplicablePercent>19.00</ram:ApplicablePercent></ram:AppliedTradeTax></ram:SpecifiedLogisticsServiceCharge>
   <ram:SpecifiedTradePaymentTerms><ram:Description>30 Tage netto</ram:Description><ram:DueDateDateTime><udt:DateTimeString format="102">20150411</udt:DateTimeString></ram:DueDateDateTime></ram:SpecifiedTradePaymentTerms>
   <ram:SpecifiedTradeSettlementMonetarySummation><ram:LineTotalAmount currencyID="EUR">200.00</ram:LineTotalAmount><ram:ChargeTotalAmount currencyID="EUR">15.00</ram:ChargeTotalAmount><ram:AllowanceTotalAmount currencyID="EUR">0.00</ram:AllowanceTotalAmount><ram:TaxBasisTotalAmount currencyID="EUR">215.00</ram:TaxBasisTotalAmount><ram:TaxTotalAmount currencyID="EUR">40.85</ram:TaxTotalAmount><ram:GrandTotalAmount currencyID="EUR">255.85</ram:GrandTotalAmount><ram:DuePayableAmount currencyID="EUR">255.85</ram:DuePayableAmount></ram:SpecifiedTradeSettlementMonetarySummation>
  </ram:ApplicableSupplyChainTradeSettlement>
  <ram:IncludedSupplyChainTradeLineItem>
   <ram:AssociatedDocumentLineDocument><ram:LineID>1</ram:LineID></ram:AssociatedDocumentLineDocument>
   <ram:SpecifiedSupplyChainTradeAgreement><ram:NetPriceProductTradePrice><ram:ChargeAmount currencyID="EUR">25.0000</ram:ChargeAmount><ram:BasisQuantity unitCode="MTR">1</ram:BasisQuantity></ram:NetPriceProductTradePrice></ram:SpecifiedSupplyChainTradeAgreement>
   <ram:SpecifiedSupplyChainTradeDelivery><ram:BilledQuantity unitCode="MTR">8.0000</ram:BilledQuantity></ram:SpecifiedSupplyChainTradeDelivery>
   <ram:SpecifiedSupplyChainTradeSettlement><ram:ApplicableTradeTax><ram:TypeCode>VAT</ram:TypeCode><ram:CategoryCode>S</ram:CategoryCode><ram:ApplicablePercent>19.00</ram:ApplicablePercent></ram:ApplicableTradeTax><ram:SpecifiedTradeSettlementMonetarySummation><ram:LineTotalAmount currencyID="EUR">200.00</ram:LineTotalAmount></ram:SpecifiedTradeSettlementMonetarySummation></ram:SpecifiedSupplyChainTradeSettlement>
   <ram:SpecifiedTradeProduct><ram:SellerAssignedID>EI-40</ram:SellerAssignedID><ram:Name>Eichenbohle 40 mm</ram:Name></ram:SpecifiedTradeProduct>
  </ram:IncludedSupplyChainTradeLineItem>
  <ram:IncludedSupplyChainTradeLineItem><ram:AssociatedDocumentLineDocument><ram:IncludedNote><ram:Content>Vielen Dank.</ram:Content></ram:IncludedNote></ram:AssociatedDocumentLineDocument></ram:IncludedSupplyChainTradeLineItem>
 </rsm:SpecifiedSupplyChainTradeTransaction>
</rsm:CrossIndustryDocument>`;

test('a ZUGFeRD 1.0 file is read: older names, freight in its own group, a line of text only left out', () => {
  const r = readEinvoice(ZF1), f = r.fields;
  assert.deepEqual([f.number, f.date, f.due, f.po, f.seller, f.sellerTaxId, f.buyer, f.currency, f.iban], ['R-2015-77', '2015-03-12', '2015-04-11', 'B-4411', 'Holzwerk Nord KG', 'DE111222333', 'Tischlerei Süd', 'EUR', 'DE89370400440532013000']);
  assert.deepEqual([f.subtotal, f.shipping, f.tax, f.taxRate, f.total, f.balance], [200, 15, 40.85, 19, 255.85, 255.85]);
  assert.equal(r.lines.length, 1);
  assert.deepEqual([r.lines[0].description, r.lines[0].code, r.lines[0].quantity, r.lines[0].rate, r.lines[0].amount, r.lines[0].tax], ['Eichenbohle 40 mm', 'EI-40', 8, 25, 200, 19]);
  assert.equal(r.status, 'ok');
  assert.equal(makerFromEinvoice(r).lines.length, 1);
});

test('a file with totals only (the Minimum profile) gives its amount before tax as the subtotal, and no price is not a price of 0', () => {
  const min = `<?xml version="1.0" encoding="UTF-8"?><rsm:CrossIndustryInvoice xmlns:rsm="urn:un:unece:uncefact:data:standard:CrossIndustryInvoice:100" xmlns:ram="urn:un:unece:uncefact:data:standard:ReusableAggregateBusinessInformationEntity:100" xmlns:udt="urn:un:unece:uncefact:data:standard:UnqualifiedDataType:100">
<rsm:ExchangedDocumentContext><ram:GuidelineSpecifiedDocumentContextParameter><ram:ID>urn:factur-x.eu:1p0:minimum</ram:ID></ram:GuidelineSpecifiedDocumentContextParameter></rsm:ExchangedDocumentContext>
<rsm:ExchangedDocument><ram:ID>F-9</ram:ID><ram:TypeCode>380</ram:TypeCode><ram:IssueDateTime><udt:DateTimeString format="102">20260301</udt:DateTimeString></ram:IssueDateTime></rsm:ExchangedDocument>
<rsm:SupplyChainTradeTransaction><ram:ApplicableHeaderTradeAgreement><ram:SellerTradeParty><ram:Name>Moulin SARL</ram:Name></ram:SellerTradeParty><ram:BuyerTradeParty><ram:Name>Boutique SAS</ram:Name></ram:BuyerTradeParty></ram:ApplicableHeaderTradeAgreement><ram:ApplicableHeaderTradeDelivery/>
<ram:ApplicableHeaderTradeSettlement><ram:InvoiceCurrencyCode>EUR</ram:InvoiceCurrencyCode><ram:SpecifiedTradeSettlementHeaderMonetarySummation><ram:TaxBasisTotalAmount>500.00</ram:TaxBasisTotalAmount><ram:TaxTotalAmount currencyID="EUR">100.00</ram:TaxTotalAmount><ram:GrandTotalAmount>600.00</ram:GrandTotalAmount><ram:DuePayableAmount>600.00</ram:DuePayableAmount></ram:SpecifiedTradeSettlementHeaderMonetarySummation></ram:ApplicableHeaderTradeSettlement></rsm:SupplyChainTradeTransaction></rsm:CrossIndustryInvoice>`;
  const r = readEinvoice(min);
  assert.deepEqual([r.fields.subtotal, r.fields.tax, r.fields.total, r.lines.length, r.status], [500, 100, 600, 0, 'ok']);
  const noPrice = min.replace('<ram:ApplicableHeaderTradeAgreement>', '<ram:IncludedSupplyChainTradeLineItem><ram:AssociatedDocumentLineDocument><ram:LineID>1</ram:LineID></ram:AssociatedDocumentLineDocument><ram:SpecifiedTradeProduct><ram:Name>Farine</ram:Name></ram:SpecifiedTradeProduct><ram:SpecifiedLineTradeAgreement/><ram:SpecifiedLineTradeDelivery><ram:BilledQuantity unitCode="KGM">20</ram:BilledQuantity></ram:SpecifiedLineTradeDelivery><ram:SpecifiedLineTradeSettlement><ram:SpecifiedTradeSettlementLineMonetarySummation><ram:LineTotalAmount>500.00</ram:LineTotalAmount></ram:SpecifiedTradeSettlementLineMonetarySummation></ram:SpecifiedLineTradeSettlement></ram:IncludedSupplyChainTradeLineItem><ram:ApplicableHeaderTradeAgreement>');
  const one = readEinvoice(noPrice);
  assert.deepEqual([one.lines[0].rate, one.lines[0].amount, one.status], [null, 500, 'ok']);
});

test('the format first offered follows the seller’s country', () => {
  const start = (country, buyer = 'US') => { const inv = normalize({ ...emptyInvoice(), kind: 'invoice', from: { name: 'A', address: 'Street 1\n1000 Town\n' + country }, to: { name: 'B', address: 'Road 2\n2000 City\n' + buyer } }); return prefillEinvoice(inv).einvoice.format; };
  assert.deepEqual([start('Germany'), start('France'), start('Netherlands'), start('United Kingdom'), start('United States'), start('India'), start('United States', 'Germany')], ['xrechnung-ubl', 'facturx', 'peppol', 'peppol', 'en-ubl', 'en-ubl', 'xrechnung-ubl']);
});
