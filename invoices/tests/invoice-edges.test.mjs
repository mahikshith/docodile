import test from 'node:test';
import assert from 'node:assert/strict';
import { typedNumber, formatRate, normalize, totals } from '../dist/invoice-model.js';
import { statusOf } from '../dist/library.js';
import { readInvoice, rowsFromText, summaryKind } from '../dist/invoice-read.js';

const read = (text) => readInvoice(text.split('\f').map(rowsFromText));

test('a typed amount means what a person means by it', () => {
  for (const [typed, value] of [['1,234.56', 1234.56], ['1.234,56', 1234.56], ['1/2', 0.5], ['2+3', 5], ['0.0045', 0.0045], ['١٢٫٥', 12.5], ['', 0]]) assert.equal(typedNumber(typed) || 0, value, JSON.stringify(typed));
});

test('a price under a cent is not rounded away', () => {
  const inv = normalize({ currency: 'USD', lines: [{ description: 'Clicks', quantity: 1000, rate: 0.0045 }] });
  assert.equal(totals(inv).total, 450);
  assert.match(formatRate(0.0045, 'USD'), /0\.0045/);
});

test('what is settled counts as paid, also at zero or below', () => {
  const doc = (rate, extra = {}) => ({ state: 'sent', invoice: normalize({ currency: 'USD', date: '2026-01-01', due: '2026-01-31', terms: 'custom', lines: [{ description: 'x', quantity: 1, rate }], ...extra }) });
  assert.equal(statusOf(doc(100), '2026-01-15'), 'sent');
  assert.equal(statusOf(doc(100), '2026-02-15'), 'overdue');
  assert.equal(statusOf(doc(0), '2026-02-15'), 'paid');
  assert.equal(statusOf(doc(-40), '2026-02-15'), 'paid');
});

test('a German invoice set out as labels and values, with a table of taxes', () => {
  const r = read(`
Rechnung (380) Nr. 471102 vom 05.03.2026
Verkäufer
Name:             Lieferant GmbH
Anschrift:        Lieferantenstraße 20
Käufer/Leistungsempfänger
Nummer:           GE2020211
Name:             Kunden AG Mitte
Anschrift:        Kundenstraße 15

Beschreibung            Nettopreis      Menge      Steuersatz      Nettobetrag
Trennblätter A4               9,90         20           19 %           198,00
Joghurt Banane                5,50         50            7 %           275,00

Art            Basisbetrag      Steuersatz      Steuerbetrag
Umsatzsteuer        275,00             7 %             19,25
Umsatzsteuer        198,00            19 %             37,62

Positionssumme                    473,00
Rechnungssumme ohne USt.          473,00
Steuerbetrag                       56,87
Bruttosumme                       529,87
Zahlbetrag                        529,87
`);
  const f = r.fields;
  assert.deepEqual([f.number, f.date, f.seller, f.buyer, f.subtotal, f.tax, f.total], ['471102', '2026-03-05', 'Lieferant GmbH', 'Kunden AG Mitte', 473, 56.87, 529.87]);
  assert.equal(r.lines.length, 2);
});

test('sums are known by their words, also with letters set too far apart', () => {
  assert.equal(summaryKind('Bruttosumme'), 'total');
  assert.equal(summaryKind('Br uttosumme'), 'total');
  assert.equal(summaryKind('Positionssumme'), 'subtotal');
  assert.equal(summaryKind('Tax consulting'), null);
});
