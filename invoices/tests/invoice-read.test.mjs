import { readFile } from 'node:fs/promises';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readInvoice, rowsFromText, rowsFromItems, rowsFromOcr, parseDate, amountOf, summaryKind, ibanOk, invoiceBooks, appendToBook, toMakerInvoice, INVOICE_COLUMNS } from '../dist/invoice-read.js';
import { sampleInvoice, normalize, totals, emptyLine } from '../dist/invoice-model.js';
import { invoicePdf } from '../dist/invoice-pdf.js';
import * as libs from './helpers/node-libs.mjs';

const read = (text, options) => readInvoice(text.split('\f').map(rowsFromText), options);

const PLAIN = `
Brightside Studio LLC                                   INVOICE
48 Harbor Street
Portland, OR 97204                         Invoice No:    INV-0042
billing@brightside.example                 Invoice Date:  03/09/2026
                                           Due Date:      04/08/2026
Bill To:                                   PO Number:     PO-7781
Northwind Traders Inc.
200 Market Avenue
Seattle, WA 98101

Description                      Qty      Unit Price        Amount
Website redesign                   1       $4,200.00     $4,200.00
Copywriting                       12          $85.00     $1,020.00
Stock photography licence          3          $49.50       $148.50

                                           Subtotal      $5,368.50
                                           Sales Tax (8.5%)  $456.32
                                           Total         $5,824.82
`;

test('reads a plain US invoice and proves the sums', () => {
  const r = read(PLAIN);
  assert.equal(r.fields.number, 'INV-0042');
  assert.equal(r.fields.date, '2026-03-09');
  assert.equal(r.fields.due, '2026-04-08');
  assert.equal(r.fields.po, 'PO-7781');
  assert.equal(r.fields.seller, 'Brightside Studio LLC');
  assert.equal(r.fields.buyer, 'Northwind Traders Inc.');
  assert.match(r.fields.buyerAddress, /200 Market Avenue, Seattle/);
  assert.equal(r.fields.currency, 'USD');
  assert.equal(r.fields.subtotal, 5368.5);
  assert.equal(r.fields.tax, 456.32);
  assert.equal(r.fields.taxRate, 8.5);
  assert.equal(r.fields.total, 5824.82);
  assert.equal(r.fields.email, 'billing@brightside.example');
  assert.deepEqual(r.lines.map((l) => [l.description, l.quantity, l.rate, l.amount]), [['Website redesign', 1, 4200, 4200], ['Copywriting', 12, 85, 1020], ['Stock photography licence', 3, 49.5, 148.5]]);
  assert.equal(r.status, 'ok');
  assert.ok(r.checks.every((c) => c.ok));
});

const GERMAN = `
Müller & Söhne GmbH
Hauptstraße 12 · 80331 München
USt-IdNr.: DE123456789

Rechnung an:
Beispiel AG
Bahnhofstraße 5
8001 Zürich

RECHNUNG
Rechnungsnummer: 2026-0317          Rechnungsdatum: 09.03.2026
Bestellnummer: B-5521               Zahlbar bis: 23.03.2026

Pos   Bezeichnung                 Menge    Einzelpreis      Betrag
1     Beratung vor Ort            8 Std       120,00 €     960,00 €
2     Softwarelizenz              1         1.234,56 €   1.234,56 €
3     Anfahrt                     2            45,50 €      91,00 €

                                    Zwischensumme       2.285,56 €
                                    zzgl. MwSt. 19 %      434,26 €
                                    Gesamtbetrag        2.719,82 €

IBAN: DE89 3704 0044 0532 0130 00
`;

test('reads a German invoice: decimal commas, dotted dates, MwSt, IBAN', () => {
  const r = read(GERMAN);
  assert.equal(r.style, 'eu');
  assert.equal(r.fields.number, '2026-0317');
  assert.equal(r.fields.date, '2026-03-09');
  assert.equal(r.fields.due, '2026-03-23');
  assert.equal(r.fields.po, 'B-5521');
  assert.equal(r.fields.seller, 'Müller & Söhne GmbH');
  assert.equal(r.fields.buyer, 'Beispiel AG');
  assert.equal(r.fields.sellerTaxId, 'DE123456789');
  assert.equal(r.fields.currency, 'EUR');
  assert.equal(r.fields.subtotal, 2285.56);
  assert.equal(r.fields.tax, 434.26);
  assert.equal(r.fields.taxRate, 19);
  assert.equal(r.fields.total, 2719.82);
  assert.equal(r.fields.iban, 'DE89370400440532013000');
  assert.equal(r.lines.length, 3);
  assert.deepEqual([r.lines[0].quantity, r.lines[0].unit, r.lines[0].rate, r.lines[0].amount], [8, 'Std', 120, 960]);
  assert.equal(r.lines[1].amount, 1234.56);
  assert.equal(r.status, 'ok');
});

const FRENCH = `
Atelier Dupont SARL
12 rue de la Paix, 75002 Paris
TVA FR 40 123456789

FACTURE
Facture n° F2026-015
Date de facturation : 9 mars 2026
Échéance : 8 avril 2026

Facturé à
Société Exemple SAS
3 avenue Victor Hugo
69002 Lyon

Désignation               Quantité     Prix unitaire     Montant HT
Conception graphique         2            350,00           700,00
Impression                  500             0,42           210,00

                                      Total HT              910,00
                                      TVA 20 %              182,00
                                      Total TTC           1 092,00
`;

test('reads a French invoice: month names, thin-space thousands, HT and TTC', () => {
  const r = read(FRENCH);
  assert.equal(r.fields.number, 'F2026-015');
  assert.equal(r.fields.date, '2026-03-09');
  assert.equal(r.fields.due, '2026-04-08');
  assert.equal(r.fields.seller, 'Atelier Dupont SARL');
  assert.equal(r.fields.buyer, 'Société Exemple SAS');
  assert.equal(r.fields.subtotal, 910);
  assert.equal(r.fields.tax, 182);
  assert.equal(r.fields.total, 1092);
  assert.equal(r.fields.taxRate, 20);
  assert.equal(r.lines.length, 2);
  assert.equal(r.lines[1].rate, 0.42);
  assert.equal(r.status, 'ok');
});

test('long descriptions that wrap, a subtotal inside the table, and a second page', () => {
  const r = read(`
Acme Tools Ltd
Invoice # 7781
Date: 15 Jan 2026
Bill to: Jo Bloggs

Item                              Qty     Price      Total
Cordless drill with two           1      89.00      89.00
batteries and a carry case
Masonry bits, set of 10           2      12.50      25.00
Subtotal tools                                     114.00
Page 1 of 2
\fAcme Tools Ltd                      Invoice # 7781
Item                              Qty     Price      Total
continued
On-site fitting                   3      40.00     120.00
Delivery to site                  1      15.00      15.00

Subtotal                                           249.00
VAT 20%                                             49.80
Total                                              298.80
Amount paid                                       -100.00
Balance due                                        198.80
`);
  assert.equal(r.lines.length, 4);
  assert.equal(r.lines[0].description, 'Cordless drill with two batteries and a carry case');
  assert.deepEqual(r.lines.map((l) => l.amount), [89, 25, 120, 15]);
  assert.equal(r.lines[2].page, 2);
  assert.equal(r.fields.number, '7781');
  assert.equal(r.fields.date, '2026-01-15');
  assert.equal(r.fields.buyer, 'Jo Bloggs');
  assert.equal(r.fields.subtotal, 249);
  assert.equal(r.fields.total, 298.8);
  assert.equal(r.fields.paid, 100);
  assert.equal(r.fields.balance, 198.8);
  assert.equal(r.status, 'ok');
});

test('second heading lines, notes under a line and a repeated letterhead never become lines or sums', () => {
  const r = read(`
Hosting AG - Uferweg 40 - 63571 Gelnhausen
Rechnung                                              Seite 1
Rechnungsnr.     30064443      Kundennr.    47774
Rechnungsdatum   7. Mai 2014

Pos.   Menge   Beschreibung                    Rabatt %    VK-Preis    Zeilenbetrag
                                                           Ohne        Ohne MwSt.
                                                           MwSt.
1      1       Small Business Exchange                     3,89        3,89
               Grundgebühr pro Einheit
               01.05.14-31.05.14
2      2       Quality Exchange                            5,39        10,78
               Grundgebühr pro Einheit

Hosting AG        Vorstand: C. Heit        Bankverbindung
\fHosting AG - Uferweg 40 - 63571 Gelnhausen
Rechnung                                              Seite 2
Rechnungsnr.     30064443      Kundennr.    47774
Pos.   Menge   Beschreibung                    Rabatt %    VK-Preis    Zeilenbetrag
3      1       Small Business Exchange                     3,89        3,89
Total EUR                                                              18,56
Zahlungsziel     21.05.14
`);
  assert.equal(r.fields.number, '30064443');
  assert.equal(r.fields.date, '2014-05-07');
  assert.equal(r.fields.due, '2014-05-21');
  assert.equal(r.fields.total, 18.56);
  assert.equal(r.fields.tax, null);
  assert.equal(r.fields.buyer, '');
  assert.deepEqual(r.lines.map((l) => [l.code, l.quantity, l.rate, l.amount]), [['1', 1, 3.89, 3.89], ['2', 2, 5.39, 10.78], ['3', 1, 3.89, 3.89]]);
  assert.match(r.lines[0].description, /^Small Business Exchange Grundgebühr pro Einheit/);
  assert.equal(r.lines[2].description, 'Small Business Exchange');
  assert.equal(r.status, 'ok');
});

test('headings set so close they read as one, a name beside its label, labels in a row above their values', () => {
  const r = read(`
Factuuradres            Afleveradres
Strategic Corp          bosd
Fakestreet 46           Fakestreet 46

Klant          Order          Factuur datum     Factuur          Vervaldatum
SC0303         SC0444         8-9-2022          VF1005193039     22-9-2022

Artikel     Omschrijving                 Prijs     BTW Hoeveelheid     Bedrag
E103184     Onderhoudsset CA6707         49,99     21 %    1 PCS       49,99
E103560     Flyer                        0,00      21 %    1 PCS       0,00
Prijzen zijn inclusief BTW               Factuur totaal EUR            49,99
BTW %       Grondslag       BTW bedrag       Totaal
21 %        41,31           8,68             49,99
`);
  assert.equal(r.fields.number, 'VF1005193039');
  assert.equal(r.fields.date, '2022-09-08');
  assert.equal(r.fields.due, '2022-09-22');
  assert.equal(r.flags.date, undefined);
  assert.equal(r.fields.buyer, 'Strategic Corp');
  assert.equal(r.fields.total, 49.99);
  assert.equal(r.fields.tax, 8.68);
  assert.deepEqual(r.lines.map((l) => [l.code, l.description, l.quantity, l.unit, l.amount]), [['E103184', 'Onderhoudsset CA6707', 1, 'PCS', 49.99], ['E103560', 'Flyer', 1, 'PCS', 0]]);
  assert.equal(r.status, 'ok');
});

test('a tax note under a line does not end the table; a total with a date in its label is still the total', () => {
  const r = read(`
Sammy Maystone
Invoice Number: 881
Invoice Date:  August 3 , 2014
TOTAL AMOUNT DUE ON August 3 , 2014        $127.50
Item            Quantity     Rate       Amount
Service A          12       $10.00     $120.00
Tax: 0.2%
Service B           5        $1.50       $7.50
Tax: 0.4%
Subtotal:                              $127.50
Tax (0%):                                $0.00
Total:                                 $127.50
`);
  assert.equal(r.fields.date, '2014-08-03');
  assert.equal(r.lines.length, 2);
  assert.equal(r.fields.total, 127.5);
  assert.equal(r.fields.balance, 127.5);
  assert.equal(r.fields.tax, 0);
  assert.equal(r.status, 'ok');
});

test('says so when the sums on the paper do not agree', () => {
  const r = read(PLAIN.replace('$5,824.82', '$5,924.82'));
  assert.equal(r.status, 'check');
  assert.ok(r.checks.some((c) => c.id === 'sum' && !c.ok));
  const lost = read(PLAIN.replace('12          $85.00     $1,020.00', '12          $85.00     $1,200.00'));
  assert.equal(lost.status, 'check');
  assert.ok(lost.checks.some((c) => c.id === 'rows' && !c.ok));
  assert.ok(lost.checks.some((c) => c.id === 'lines' && !c.ok));
});

test('a date that can be read two ways is settled by the paper, or flagged', () => {
  // 03/04 then 13/04: only day-first makes sense.
  const uk = read('Smith Ltd\nInvoice No: 12\nInvoice date: 03/04/2026\nDue date: 13/04/2026\nTotal £50.00');
  assert.equal(uk.fields.date, '2026-04-03');
  assert.equal(uk.fields.due, '2026-04-13');
  // Dollars and nothing else to go on: month first, and flagged.
  const us = read('Smith Inc\nInvoice No: 12\nInvoice date: 03/04/2026\nTotal $50.00');
  assert.equal(us.fields.date, '2026-03-04');
  assert.equal(us.flags.date, 'day or month first?');
  // A due date before the invoice date flips both.
  const flip = read('Smith\nInvoice No: 9\nInvoice date: 05/01/2026\nDue date: 04/02/2026\nTotal 10.00 USD');
  assert.equal(flip.fields.date, '2026-01-05');
  assert.equal(flip.fields.due, '2026-02-04');
  // Told which way: no flag.
  const told = read('Smith Inc\nInvoice No: 12\nInvoice date: 03/04/2026\nTotal $50.00', { dates: 'dmy' });
  assert.equal(told.fields.date, '2026-04-03');
  assert.equal(told.flags.date, undefined);
});

test('dates in many shapes', () => {
  const d = (t, o) => parseDate(t, o)?.iso;
  assert.equal(d('2026-03-09'), '2026-03-09');
  assert.equal(d('9 March 2026'), '2026-03-09');
  assert.equal(d('March 9, 2026'), '2026-03-09');
  assert.equal(d('09-Mar-26'), '2026-03-09');
  assert.equal(d('9. März 2026'), '2026-03-09');
  assert.equal(d('9 de marzo de 2026'), '2026-03-09');
  assert.equal(d('1er août 2026'), '2026-08-01');
  assert.equal(d('31/12/2026'), '2026-12-31');
  assert.equal(d('12/31/2026'), '2026-12-31');
  assert.equal(d('02/03/2026', 'mdy'), '2026-02-03');
  assert.equal(d('02/03/2026', 'dmy'), '2026-03-02');
  assert.equal(d('31/02/2026'), undefined);
  assert.equal(d('Order 123456'), undefined);
});

test('numbers the way each country writes them', () => {
  assert.equal(amountOf('1,234.56'), 1234.56);
  assert.equal(amountOf('1.234,56'), 1234.56);
  assert.equal(amountOf('1 234,56'), 1234.56);
  assert.equal(amountOf("1'234.50"), 1234.5);
  assert.equal(amountOf('1.234', 'eu'), 1234);
  assert.equal(amountOf('1,234'), 1234);
  assert.equal(amountOf('1,5', 'eu'), 1.5);
  assert.equal(amountOf('12,50'), 12.5);
  assert.equal(amountOf('(45.00)'), -45);
  assert.equal(amountOf('-$45.00'), -45);
  assert.equal(amountOf('€ 0,99'), 0.99);
  assert.equal(amountOf('abc'), null);
});

test('summary labels are told from line descriptions', () => {
  assert.equal(summaryKind('Sales Tax (8.5%)'), 'tax');
  assert.equal(summaryKind('zzgl. MwSt. 19 %'), 'tax');
  assert.equal(summaryKind('Total TTC'), 'total');
  assert.equal(summaryKind('Total HT'), 'subtotal');
  assert.equal(summaryKind('Total excl. VAT'), 'subtotal');
  assert.equal(summaryKind('Amount Due'), 'balance');
  assert.equal(summaryKind('TOTAL USD'), 'total');
  assert.equal(summaryKind('Tax consulting'), null);
  assert.equal(summaryKind('Total Quality Management workshop'), null);
  assert.equal(summaryKind('VAT No: GB123456789'), null);
  assert.equal(summaryKind('Shipping & Handling'), 'shipping');
});

test('a till receipt with no table headings is read as lines, and proved by the total', () => {
  const r = read(`
CORNER CAFE
12 High Street
Receipt No: 004512
09/03/2026

Flat white            3.40
Almond croissant      2.95
Sparkling water  2    3.00

TOTAL                 9.35
VAT 20% included      1.56
`);
  assert.equal(r.fields.seller, 'CORNER CAFE');
  assert.equal(r.fields.kind, 'Invoice');
  assert.equal(r.fields.number, '004512');
  assert.equal(r.lines.length, 3);
  assert.equal(r.lines[2].quantity, 2);
  assert.equal(r.fields.total, 9.35);
  assert.equal(r.fields.tax, 1.56);
  assert.equal(r.status, 'ok');
});

test('sums laid out side by side, two taxes, discount and shipping', () => {
  const r = read(`
Maple Goods Inc.
Invoice Number: A-100
Date: 2026-03-09
Customer: Pine Co

Description        Quantity     Rate      Amount
Widgets               10       20.00      200.00

Subtotal      Discount      Shipping      GST 5%      PST 7%      Total
200.00         20.00         10.00         9.00       12.60       211.60
`);
  assert.equal(r.fields.subtotal, 200);
  assert.equal(r.fields.discount, 20);
  assert.equal(r.fields.shipping, 10);
  assert.equal(r.fields.tax, 21.6);
  assert.equal(r.fields.taxRate, 12);
  assert.equal(r.fields.total, 211.6);
  assert.equal(r.fields.buyer, 'Pine Co');
  assert.equal(r.status, 'ok');
});

test('a scan: words with boxes, an O for a zero, rows that drift a little', () => {
  const w = (text, x0, y0) => ({ text, x0, x1: x0 + text.length * 14, y0, y1: y0 + 24 });
  const line = (...words) => ({ words });
  const page = rowsFromOcr([
    line(w('Harbor', 80, 60), w('Supplies', 180, 61), w('Ltd', 310, 60)),
    line(w('Invoice', 80, 130), w('No:', 190, 131), w('H-2O19', 250, 130)),
    line(w('Date:', 80, 170), w('14/03/2026', 190, 171)),
    line(w('Description', 80, 260)), line(w('Qty', 620, 262)), line(w('Price', 760, 259)), line(w('Amount', 930, 261)),
    line(w('Rope', 80, 300), w('10m', 150, 301)), line(w('4', 634, 302)), line(w('12.5O', 760, 300)), line(w('5O.00', 944, 301)),
    line(w('Anchor', 80, 340)), line(w('1', 634, 341)), line(w('80.00', 760, 340)), line(w('80.00', 944, 342)),
    line(w('Total', 760, 420)), line(w('130.00', 930, 421)),
  ]);
  const r = readInvoice([page]);
  assert.equal(r.fields.seller, 'Harbor Supplies Ltd');
  assert.equal(r.fields.number, 'H-2O19');
  assert.equal(r.fields.date, '2026-03-14');
  assert.deepEqual(r.lines.map((l) => [l.description, l.quantity, l.rate, l.amount]), [['Rope 10m', 4, 12.5, 50], ['Anchor', 1, 80, 80]]);
  assert.equal(r.fields.total, 130);
  assert.equal(r.status, 'ok');
});

test('nothing useful on the page is reported as empty, not invented', () => {
  const r = read('Dear Sam,\nThank you for lunch last week.\nBest wishes');
  assert.equal(r.status, 'empty');
  assert.equal(r.fields.total, null);
  assert.equal(r.lines.length, 0);
  assert.equal(readInvoice([]).status, 'empty');
});

test('IBAN check digits', () => {
  assert.ok(ibanOk('DE89 3704 0044 0532 0130 00'));
  assert.ok(ibanOk('GB82WEST12345698765432'));
  assert.ok(!ibanOk('DE89 3704 0044 0532 0130 01'));
  assert.ok(!ibanOk('INVOICE12345'));
});

// pdf.js text items of a PDF, the way the page gets them in the browser.
async function itemsOf(bytes) {
  const warn = console.log;
  console.log = () => {};
  try {
    const pdfjs = await import('../dist/vendor/pdfjs/pdf.min.mjs');
    pdfjs.GlobalWorkerOptions.workerSrc = new URL('../dist/vendor/pdfjs/pdf.worker.min.mjs', import.meta.url).pathname;
    const doc = await pdfjs.getDocument({ data: new Uint8Array(bytes), isEvalSupported: false, verbosity: 0 }).promise, pages = [];
    for (let n = 1; n <= doc.numPages; n++) { const content = await (await doc.getPage(n)).getTextContent(); pages.push(content.items.filter((i) => 'str' in i).map((i) => ({ str: i.str, x: i.transform[4], y: i.transform[5], size: Math.hypot(i.transform[2], i.transform[3]) || i.height, width: i.width }))); }
    await doc.destroy();
    return pages;
  } finally { console.log = warn; }
}

test('every template the maker draws is read back with the same numbers', async () => {
  const D = new Date(2026, 2, 9);
  for (const template of ['classic', 'modern', 'minimal', 'bold', 'elegant', 'compact', 'ledger', 'friendly']) {
    const inv = sampleInvoice(D);
    inv.settings.template = template;
    const t = totals(inv), { bytes } = await invoicePdf(inv, libs);
    const r = readInvoice((await itemsOf(bytes)).map(rowsFromItems));
    assert.equal(r.fields.number, 'INV-0042', template);
    assert.equal(r.fields.date, '2026-03-09', template);
    assert.equal(r.fields.due, '2026-04-08', template);
    assert.equal(r.fields.po, 'PO-7781', template);
    assert.equal(r.fields.seller, 'Brightside Studio LLC', template);
    assert.equal(r.fields.buyer, 'Northwind Traders Inc.', template);
    assert.equal(r.fields.total, t.total / 100, template);
    assert.equal(r.fields.subtotal, t.subtotal / 100, template);
    assert.equal(r.fields.tax, t.tax / 100, template);
    assert.equal(r.lines.length, 3, template);
    assert.equal(r.lines[1].description, 'Copywriting', template);
    assert.equal(r.status, 'ok', template + ': ' + JSON.stringify(r.checks));
  }
});

test('a 63-line invoice over four pages comes back whole', async () => {
  const D = new Date(2026, 2, 9), inv = sampleInvoice(D);
  inv.settings.template = 'compact'; inv.currency = 'EUR'; inv.settings.numbers = 'eu'; inv.settings.showLineDiscount = false;
  inv.lines = Array.from({ length: 63 }, (_, i) => ({ ...emptyLine(), description: 'Part number ' + (i + 1) + (i % 9 === 0 ? ' with a much longer description that has to wrap onto a second line in the table to fit the column' : ''), quantity: (i % 4) + 1, rate: 10 + i * 1.25 }));
  const safe = normalize(inv, D), t = totals(safe), { bytes, pages } = await invoicePdf(safe, libs);
  assert.ok(pages >= 3);
  const r = readInvoice((await itemsOf(bytes)).map(rowsFromItems));
  assert.equal(r.style, 'eu');
  assert.equal(r.lines.length, 63);
  assert.match(r.lines[9].description, /second line in the table to fit the column$/);
  assert.equal(r.fields.total, t.total / 100);
  assert.equal(r.fields.currency, 'EUR');
  assert.equal(r.status, 'ok', JSON.stringify(r.checks));
});

test('Excel layouts: one book, one flat sheet, a tab each, a file each', () => {
  const a = { ...read(PLAIN), file: 'a.pdf' }, b = { ...read(GERMAN), file: 'b.pdf' };
  const [book] = invoiceBooks([a, b], 'book');
  assert.deepEqual(book.sheets.map((s) => s.name), ['Invoices', 'Lines']);
  assert.equal(book.sheets[0].rows.length, 3);
  assert.equal(book.sheets[1].rows.length, 7);
  assert.equal(book.sheets[0].rows[1][INVOICE_COLUMNS.indexOf('Total')], 5824.82);
  assert.equal(book.sheets[0].rows[1][INVOICE_COLUMNS.indexOf('Checked')], 'Sums agree');
  const [flat] = invoiceBooks([a, b], 'flat');
  assert.equal(flat.sheets.length, 1);
  assert.equal(flat.sheets[0].rows.length, 7);
  assert.equal(flat.sheets[0].rows[4][flat.sheets[0].rows[0].indexOf('Description')], 'Beratung vor Ort');
  assert.deepEqual(invoiceBooks([a, b], 'tabs')[0].sheets.map((s) => s.name), ['INV-0042', '2026-0317']);
  assert.deepEqual(invoiceBooks([a, b], 'each').map((f) => f.name), ['INV-0042.xlsx', '2026-0317.xlsx']);
});

test('adding to a workbook made earlier keeps its rows, its column order, and skips repeats', () => {
  const a = { ...read(PLAIN), file: 'a.pdf' }, b = { ...read(GERMAN), file: 'b.pdf' };
  const [first] = invoiceBooks([a], 'book');
  // The owner moved a column and added one of their own.
  const head = first.sheets[0].rows[0], moved = first.sheets[0].rows.map((row) => [row[head.indexOf('Total')], ...row.filter((_, i) => i !== head.indexOf('Total')), row === head ? 'Booked by' : 'Sam']);
  const { book, added, skipped } = appendToBook({ sheets: [{ name: 'Invoices', rows: moved }, first.sheets[1]] }, [a, b]);
  assert.equal(added, 1);
  assert.equal(skipped, 1);
  assert.equal(book.sheets[0].rows.length, 3);
  assert.equal(book.sheets[0].rows[2][0], 2719.82);
  assert.equal(book.sheets[0].rows[1].at(-1), 'Sam');
  assert.equal(book.sheets[0].rows[2].at(-1), '');
  assert.equal(book.sheets[1].rows.length, 7);
  const fresh = appendToBook({ sheets: [{ name: 'Sheet1', rows: [['Something', 'else']] }] }, [a]);
  assert.deepEqual(fresh.book.sheets.map((s) => s.name), ['Sheet1', 'Invoices', 'Lines']);
});

test('what was read opens in the maker and adds up the same', () => {
  const inv = normalize(toMakerInvoice(read(PLAIN), new Date(2026, 2, 9)), new Date(2026, 2, 9));
  assert.equal(inv.number, 'INV-0042');
  assert.equal(inv.to.name, 'Northwind Traders Inc.');
  assert.equal(inv.currency, 'USD');
  assert.equal(totals(inv).total, 582482);
});

test('a German table with Pos, Produkt and Beschreibung keeps the words, not the position number', () => {
  // The shape of a real hosting invoice: the product and its description sit under two headings set so close they read as one, with a second line below.
  const items = [];
  const row = (y, cells) => { for (const [x, str] of cells) items.push({ str, x, y: 842 - y, size: 9, width: str.length * 4.4 }); };
  row(100, [[57, 'Muster Hosting GmbH']]);
  row(130, [[57, 'Rechnungsnummer: R0001234']]); row(142, [[57, 'Rechnungsdatum: 19.01.2026']]);
  row(200, [[66, 'Pos'], [172, 'Produkt Beschreibung'], [426, 'Menge'], [476, 'Preis'], [540, 'Netto']]);
  row(214, [[75, '1'], [183, 'EQ4 #57811, 30 TB'], [448, '1'], [463, '41,1765 €'], [538, '41,18 €']]);
  row(224, [[206, '(17.01.2026 - 16.02.2026)']]);
  row(238, [[75, '2'], [155, 'zusätzliche IP, Server #57811'], [448, '1'], [467, '0,8403 €'], [542, '0,84 €']]);
  row(248, [[206, '(17.01.2026 - 16.02.2026)']]);
  row(270, [[476, 'Netto'], [532, '42,02 €']]); row(284, [[450, 'USt. (19 %)'], [538, '7,98 €']]); row(298, [[474, 'Brutto'], [532, '50,00 €']]);
  const r = readInvoice([rowsFromItems(items)]);
  assert.deepEqual(r.lines.map((l) => [l.code, l.description, l.amount]), [['1', 'EQ4 #57811, 30 TB (17.01.2026 - 16.02.2026)', 41.18], ['2', 'zusätzliche IP, Server #57811 (17.01.2026 - 16.02.2026)', 0.84]]);
  assert.equal(r.fields.total, 50);
});

// ---- Long bill tables ----
const table = (body) => read(`
Harbour Supplies Ltd
Invoice No: HS-2041        Invoice date: 12 March 2026
Bill to: Oakfield Joinery Ltd
${body}`);
const got = (r) => r.lines.map((l) => [l.quantity, l.rate, l.amount]);

test('a tax rate named inside each line does not end the table', () => {
  const r = table(`
Description            Unit price     Qty        VAT            Amount
Oak boards             9.90           20 pcs     20% VAT        198.00
Brass hinges           5.50           50 pcs     20% VAT        275.00
Children's workbook    8.00           10 pcs     0% VAT         80.00

                                      Subtotal                  553.00
                                      VAT (20%)                 94.60
                                      Total                     647.60
`);
  assert.deepEqual(got(r), [[20, 9.9, 198], [50, 5.5, 275], [10, 8, 80]]);
  assert.equal(r.fields.tax, 94.6);
  assert.equal(r.fields.total, 647.6);
});

test('a line of tax with its own base and rate is still the tax, not something bought', () => {
  const r = table(`
Description            Qty        Unit price     Amount
Oak boards             20         9.90           198.00
VAT                    20%        198.00         39.60
Total                                            237.60
`);
  assert.deepEqual(got(r), [[20, 9.9, 198]]);
  assert.equal(r.fields.tax, 39.6);
});

test('headings broken over two rows, and three headings that ran together', () => {
  const r = table(`
Pos Art-Nr Beschreibung          Nettopreis     Menge       Positions-
                                                            betrag
Trennblätter A4                  9,90           20          198,00
Joghurt Banane                   5,50           50          275,00
Zahlbetrag                                                  473,00
`);
  assert.deepEqual(got(r), [[20, 9.9, 198], [50, 5.5, 275]]);
});

test('the table of taxes and the notes on a price under a line are not lines', () => {
  const r = table(`
Beschreibung           Menge       Nettopreis     Gesamtpreis
Gelierzucker           50          1,45           72,50
Bruttopreis: 1,50      2           1,00
Bierbrau Pils          15          12,00          180,00

Steuersatz             Basisbetrag                Steuerbetrag
7 %                    72,50                      5,08
19 %                   180,00                     34,20
Bruttosumme                                       291,78
`);
  assert.deepEqual(got(r), [[50, 1.45, 72.5], [15, 12, 180]]);
  assert.equal(r.fields.tax, 39.28);
});

test('the name of what was sold is a heading in the second row, and its words come after the numbers', () => {
  const r = table(`
GTIN              Art-Nr-Lieferant         Menge       Nettopreis     Nettowert
Art-Nr-Kunde      Artikelbezeichnung
4123456000014     ZS997                    100         1,00           100,00
                  Zitronensäure 100ml
4123456000021     GZ250                    50          1,45           72,50
                  Gelierzucker Extra
Endbetrag                                                             172,50
`);
  assert.deepEqual(got(r), [[100, 1, 100], [50, 1.45, 72.5]]);
  assert.match(r.lines[0].description, /Zitronensäure/);
});

test('a line total with no heading of its own is still the line total', () => {
  const r = table(`
                Description       Quantity     Unit price
Nougat 250g                       8            4.55              36.40
Biscuits 300g                     20           3.20              64.00
Total                                                            100.40
`);
  assert.deepEqual(r.lines.map((l) => l.amount), [36.4, 64]);
});

// Made-up bills in the shapes US, UK, Canadian and Australian firms use, printed to PDF and read back into rows with their places.
const BILLS = JSON.parse(await readFile(new URL('./fixtures/us-uk-bills.json', import.meta.url), 'utf8'));
for (const { name, want, pages } of BILLS) test('reads every field and line of the ' + name + ' bill', () => {
  const r = readInvoice(pages), said = (x) => typeof x === 'string' ? x.replace(/’/g, "'") : x || null;
  for (const [key, value] of Object.entries(want)) {
    if (key === 'lines') assert.deepEqual(r.lines.map((l) => l.amount), value);
    else assert.equal(said(r.fields[key]), said(value), key);
  }
});
