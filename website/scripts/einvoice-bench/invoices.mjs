// Invoices made up for the e-invoice bench and tests: each one exercises a
// mapping decision in dist/einvoice.js. `forFormat` fills in what a format
// needs on top (Peppol IDs instead of e-mail addresses).
import { emptyInvoice, emptyLine, normalize } from '../../dist/invoice-model.js';

const day = new Date('2026-03-09T12:00:00Z');
let n = 0;
const line = (description, quantity, rate, more = {}) => ({ ...emptyLine(), id: 'L' + (++n), description, quantity, rate, ...more });

// A German seller and buyer with everything every format asks for.
export function baseInvoice(over = {}) {
  const inv = emptyInvoice(day);
  Object.assign(inv, {
    number: 'RE-2026-001', date: '2026-03-09', terms: 'net30', currency: 'EUR', po: 'PO-55',
    from: { name: 'Muster Software GmbH', address: 'Hauptstraße 5\n10115 Berlin\nGermany', email: 'rechnung@muster.example', phone: '+49 30 1234567', website: '', taxId: 'DE123456789' },
    to: { name: 'Stadtverwaltung Beispiel', address: 'Rathausplatz 1\n80331 München\nDeutschland', email: 'eingang@beispiel.example', phone: '', taxId: 'DE987654321' },
    taxes: [{ id: 't1', name: 'USt', rate: 19 }],
    lines: [line('Beratung', 10, 120, { unit: 'Stunden' })],
    pay: { type: 'none', name: 'Muster Software GmbH', iban: 'DE89370400440532013000', bic: 'COBADEFFXXX', upi: '', reference: '' },
  });
  inv.einvoice = { format: 'xrechnung-ubl', sellerStreet: 'Hauptstraße 5', sellerCity: 'Berlin', sellerPostcode: '10115', sellerCountry: 'DE', sellerVatId: 'DE123456789', sellerRegistration: 'HRB 12345',
    sellerContact: 'Erika Muster', sellerPhone: '+49 30 1234567', sellerEmail: 'rechnung@muster.example', sellerEndpoint: 'rechnung@muster.example',
    buyerStreet: 'Rathausplatz 1', buyerCity: 'München', buyerPostcode: '80331', buyerCountry: 'DE', buyerVatId: 'DE987654321', buyerReference: '04011000-12345-03', buyerEndpoint: 'eingang@beispiel.example',
    deliveryDate: '2026-03-02', zeroCategory: 'Z', exemptReason: '', payMeans: '58' };
  const out = { ...inv, ...over, einvoice: { ...inv.einvoice, ...(over.einvoice || {}) } };
  return normalize(out, day);
}

const foreign = (country, vat, extra = {}) => ({ to: { name: 'Client SARL', address: '12 rue de la Paix\n75001 Paris\nFrance', email: 'compta@client.example', phone: '', taxId: vat }, einvoice: { buyerStreet: '12 rue de la Paix', buyerCity: 'Paris', buyerPostcode: '75001', buyerCountry: country, buyerVatId: vat, ...extra } });

export const CASES = [
  ['basic', baseInvoice()],
  ['two-rates', baseInvoice({ taxes: [{ id: 't1', name: 'USt', rate: 19 }, { id: 't2', name: 'USt ermäßigt', rate: 7 }], lines: [line('Software', 3, 99.99, { tax: 't1', unit: 'pcs' }), line('Fachbuch', 2, 24.5, { tax: 't2', unit: 'Stück' })] })],
  ['line-discounts', baseInvoice({ lines: [line('Lizenz', 4, 250, { discount: 10, unit: 'pcs' }), line('Wartung', 1, 480, { discount: 30, discountType: 'amount', unit: 'month' }), line('Support', 7.5, 90, { unit: 'h' })] })],
  ['invoice-discount-percent', baseInvoice({ taxes: [{ id: 't1', name: 'USt', rate: 19 }, { id: 't2', name: 'USt 7', rate: 7 }], lines: [line('Workshop', 2, 1333.33, { tax: 't1', unit: 'day' }), line('Handbuch', 13, 17.99, { tax: 't2' }), line('Reise', 1, 211.4, { tax: 't1', unit: 'pauschal' })], discount: 7.5 })],
  ['invoice-discount-amount', baseInvoice({ lines: [line('Design', 1, 3999, { unit: 'project' }), line('Druck', 500, 0.37, { unit: 'pcs' })], discount: 150.55, discountType: 'amount' })],
  ['shipping-taxed', baseInvoice({ lines: [line('Monitor', 2, 289, { unit: 'pcs' })], shipping: 14.9, shippingTaxed: true })],
  ['shipping-untaxed', baseInvoice({ lines: [line('Kabel', 12, 4.99, { unit: 'pcs' })], shipping: 6.5, shippingTaxed: false })],
  ['inclusive', baseInvoice({ taxMode: 'inclusive', lines: [line('Kurs', 3, 119, { unit: 'Tage' }), line('Snacks', 7, 2.99)] })],
  ['inclusive-two-rates', baseInvoice({ taxMode: 'inclusive', taxes: [{ id: 't1', name: 'USt', rate: 19 }, { id: 't2', name: 'USt 7', rate: 7 }], lines: [line('Gerät', 1, 499.99, { tax: 't1' }), line('Buch', 3, 19.95, { tax: 't2' }), line('Zubehör', 2.5, 13.33, { tax: 't1', discount: 5 })], discount: 3, shipping: 4.95, shippingTaxed: false })],
  ['zero-rated', baseInvoice({ taxes: [{ id: 't1', name: 'VAT', rate: 0 }], lines: [line('Children’s books', 40, 6.25, { unit: 'pcs' })], einvoice: { zeroCategory: 'Z' } })],
  ['exempt', baseInvoice({ taxes: [{ id: 't1', name: 'USt', rate: 0 }], lines: [line('Heilbehandlung', 5, 80, { unit: 'h' })], einvoice: { zeroCategory: 'E', exemptReason: 'Steuerfrei nach § 4 Nr. 14 UStG' } })],
  ['reverse-charge', baseInvoice({ ...foreign('FR', 'FR40303265045'), reverseCharge: true, lines: [line('Cloud hosting', 1, 1200, { unit: 'month' }), line('Setup', 1, 300)] })],
  ['intra-community', baseInvoice({ ...foreign('FR', 'FR40303265045'), taxes: [{ id: 't1', name: 'USt', rate: 0 }], lines: [line('Maschine', 1, 18500, { unit: 'pcs' })], shipping: 350, einvoice: { ...foreign('FR', 'FR40303265045').einvoice, zeroCategory: 'K', deliveryDate: '2026-03-05' } })],
  ['export', baseInvoice({ to: { name: 'Acme Corp.', address: '200 Market Avenue\nSeattle, WA 98101', email: 'ap@acme.example', phone: '', taxId: '' }, currency: 'USD', taxes: [{ id: 't1', name: 'VAT', rate: 0 }], lines: [line('Spare parts', 25, 41.2, { unit: 'pcs' })],
    einvoice: { buyerStreet: '200 Market Avenue', buyerCity: 'Seattle, WA', buyerPostcode: '98101', buyerCountry: 'US', buyerVatId: '', zeroCategory: 'G', payMeans: '30' } })],
  ['not-subject', baseInvoice({ from: { name: 'Kleinunternehmer Weber', address: 'Gartenweg 3\n04109 Leipzig', email: 'weber@kleiner.example', phone: '+49 341 99887', website: '', taxId: '' }, to: { name: 'Familie Schmidt', address: 'Lindenstraße 8\n04109 Leipzig', email: 'schmidt@privat.example', phone: '', taxId: '' },
    taxes: [{ id: 't1', name: 'USt', rate: 0 }], lines: [line('Gartenpflege', 6, 35, { unit: 'Std' })], einvoice: { sellerVatId: '', buyerVatId: '', sellerRegistration: 'Steuernummer 231/123/45678', zeroCategory: 'O', sellerStreet: 'Gartenweg 3', sellerCity: 'Leipzig', sellerPostcode: '04109', buyerStreet: 'Lindenstraße 8', buyerCity: 'Leipzig', buyerPostcode: '04109' } })],
  ['negative-line', baseInvoice({ lines: [line('Jahreslizenz', 1, 1200), line('Gutschrift Vorjahr', 1, -200), line('Rücknahme', -2, 35, { unit: 'pcs' })] })],
  ['credit-note', baseInvoice({ kind: 'credit', number: 'GS-2026-004', lines: [line('Rückerstattung Lizenz', 2, 99, { unit: 'pcs' }), line('Kulanz', 1, 25)] })],
  ['payments', baseInvoice({ lines: [line('Projekt Phase 1', 1, 8000, { unit: 'project' })], payments: [{ id: 'p1', date: '2026-02-01', note: 'Anzahlung', amount: 2000 }, { id: 'p2', date: '2026-02-20', note: 'Teilzahlung', amount: 1520.5 }] })],
  ['rounding', baseInvoice({ lines: [line('Kaffee', 3, 2.33), line('Kuchen', 1, 3.17)], roundTo: 0.05 })],
  ['jpy', baseInvoice({ currency: 'JPY', lines: [line('Consulting', 3, 33333, { unit: 'h' }), line('Travel', 1, 12345)], taxes: [{ id: 't1', name: 'VAT', rate: 10 }], einvoice: { payMeans: '30' } })],
  ['many-lines', baseInvoice({ lines: Array.from({ length: 500 }, (_, i) => line('Position ' + (i + 1), (i % 7) + 1, 1.05 + (i % 13) * 3.17, { unit: ['h', 'pcs', 'kg', 'm', ''][i % 5] })), discount: 2 })],
  ['special-text', baseInvoice({ from: { name: 'Müller & Söhne <GmbH> "Qualität"', address: 'Hauptstraße 5\n10115 Berlin', email: 'a&b@muster.example', phone: '+49 30 1234567', website: '', taxId: 'DE123456789' },
    notes: 'Danke für Ihren Auftrag! 😀 Größen: 5 < 7 > 3, "Zitat" & \'Apostroph\'', termsText: 'Zahlbar ohne Abzug\n#kein Skonto', lines: [line('Café „Spezial“ & Kuchen <groß> 🍰', 2, 4.5, { details: 'Mit "Sahne" & \'Kirschen\'' })], einvoice: { sellerContact: 'Jürgen O\'Brien & Co' } })],
  ['fraction-fallback', baseInvoice({ lines: [line('Tiny item', 0.333, 0.1), line('Metered', 2.125, 13.37, { unit: 'kWh' }), line('Odd', 3, 33.335)] })],
  ['mixed-exempt', baseInvoice({ taxes: [{ id: 't1', name: 'USt', rate: 19 }], lines: [line('Software', 1, 500, { tax: 't1' }), line('Schulung (befreit)', 2, 150, { tax: 'none' })], shipping: 9.9, shippingTaxed: true, einvoice: { zeroCategory: 'E', exemptReason: 'Steuerfrei nach § 4 Nr. 21 UStG' } })],
  ['cash', baseInvoice({ lines: [line('Reparatur', 1, 89)], einvoice: { payMeans: '10' } })],
  ['not-stated', baseInvoice({ lines: [line('Reparatur', 1, 89)], einvoice: { payMeans: '1' } })],
  ['transfer-usd', baseInvoice({ currency: 'USD', lines: [line('Consulting', 12, 150, { unit: 'hours' })], pay: { type: 'none', name: 'Muster Software GmbH', iban: 'DE89370400440532013000', bic: '', upi: '', reference: '' }, einvoice: { payMeans: '30' } })],
  ['inclusive-negative', baseInvoice({ taxMode: 'inclusive', lines: [line('Gerät', 2, 59.99), line('Rabattgutschein', 1, -10)] })],
  ['discount-mixed-categories', baseInvoice({ taxes: [{ id: 't1', name: 'USt', rate: 19 }], lines: [line('Taxed', 3, 101.01, { tax: 't1' }), line('Zero', 2, 77.7, { tax: 'none' })], discount: 10, einvoice: { zeroCategory: 'Z' } })],
  ['fully-paid', baseInvoice({ lines: [line('Abo', 1, 49)], payments: [{ id: 'p1', date: '2026-03-09', note: '', amount: 58.31 }] })],
  ['credit-inclusive', baseInvoice({ kind: 'credit', number: 'GS-2026-005', taxMode: 'inclusive', lines: [line('Rückgabe', 1, 119)] })],
  ['nl-to-be', baseInvoice({ from: { name: 'Tulp Diensten B.V.', address: 'Keizersgracht 100\n1015 AA Amsterdam\nNetherlands', email: 'factuur@tulp.example', phone: '+31 20 555 0101', website: '', taxId: 'NL123456789B01' },
    to: { name: 'Brussels Trading NV', address: 'Rue Neuve 1\n1000 Brussels\nBelgium', email: 'ap@brussels.example', phone: '', taxId: 'BE0123456749' }, taxes: [{ id: 't1', name: 'BTW', rate: 0 }], reverseCharge: true, lines: [line('Advies', 16, 95, { unit: 'uur' })],
    einvoice: { sellerStreet: 'Keizersgracht 100', sellerCity: 'Amsterdam', sellerPostcode: '1015 AA', sellerCountry: 'NL', sellerVatId: 'NL123456789B01', sellerRegistration: '12345678', sellerContact: 'Sanne de Vries', sellerPhone: '+31 20 555 0101', sellerEmail: 'factuur@tulp.example',
      buyerStreet: 'Rue Neuve 1', buyerCity: 'Brussels', buyerPostcode: '1000', buyerCountry: 'BE', buyerVatId: 'BE0123456749', zeroCategory: 'AE' } })],
  ['uk-to-ie', baseInvoice({ currency: 'GBP', from: { name: 'Thames Widgets Ltd', address: '10 Downing Street\nLondon SW1A 2AA\nUnited Kingdom', email: 'accounts@thames.example', phone: '+44 20 7946 0000', website: '', taxId: 'GB123456789' },
    to: { name: 'Liffey Supplies Ltd', address: '1 Grafton Street\nDublin 2, D02 AF30\nIreland', email: 'ap@liffey.example', phone: '', taxId: 'IE6388047V' }, taxes: [{ id: 't1', name: 'VAT', rate: 20 }], lines: [line('Widgets', 100, 2.75, { unit: 'pcs' }), line('Gadgets', 3, 19.99)],
    einvoice: { sellerStreet: '10 Downing Street', sellerCity: 'London', sellerPostcode: 'SW1A 2AA', sellerCountry: 'GB', sellerVatId: 'GB123456789', sellerRegistration: '01234567', sellerContact: 'Jane Smith', sellerPhone: '+44 20 7946 0000', sellerEmail: 'accounts@thames.example',
      buyerStreet: '1 Grafton Street', buyerCity: 'Dublin 2', buyerPostcode: 'D02 AF30', buyerCountry: 'IE', buyerVatId: 'IE6388047V', payMeans: '30' } })],
  ['fr-seller', baseInvoice({ from: { name: 'Atelier Lumière SAS', address: '5 avenue des Champs\n75008 Paris\nFrance', email: 'factures@lumiere.example', phone: '+33 1 23 45 67 89', website: '', taxId: 'FR40303265045' },
    taxes: [{ id: 't1', name: 'TVA', rate: 20 }, { id: 't2', name: 'TVA 5,5', rate: 5.5 }], lines: [line('Lampe', 4, 89.9, { tax: 't1', unit: 'pièces' }), line('Livre', 2, 21.1, { tax: 't2' })], shipping: 12, shippingTaxed: false,
    einvoice: { sellerStreet: '5 avenue des Champs', sellerCity: 'Paris', sellerPostcode: '75008', sellerCountry: 'FR', sellerVatId: 'FR40303265045', sellerRegistration: '303265045', sellerContact: 'Claire Martin', sellerPhone: '+33 1 23 45 67 89', sellerEmail: 'factures@lumiere.example' } })],
  ['no-due-date', baseInvoice({ terms: 'custom', due: '', lines: [line('Sofort', 1, 10)] })],
];

// The same invoice with what a format needs: Peppol takes Peppol IDs, not e-mail addresses.
export function forFormat(invoice, format) {
  const inv = JSON.parse(JSON.stringify(invoice));
  inv.einvoice = { ...inv.einvoice, format };
  if (format === 'peppol') { inv.einvoice.sellerEndpoint = '0088:4000001000005'; inv.einvoice.buyerEndpoint = '0088:5412345678908'; }
  return inv;
}
