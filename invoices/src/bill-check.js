// Is this a bill at all? People pick the wrong picture: a selfie, a menu, a bank
// statement. This looks for what bills have (the word, a number, a labelled
// total, tax) and for what other papers call themselves. It only ever asks; the
// person can always say it is a bill. Plain data, the same in Node and the browser.

const word = (list) => new RegExp('(?<![\\p{L}])(?:' + list + ')(?![\\p{L}])', 'iu');
// What a bill calls itself, in the languages the reader knows.
const BILL = word('(?:tax |vat |sales |commercial )?invoices?|inv(?:oice)? ?(?:no|nr|#|number)|receipt|(?:monthly |your |hotel |final |electricity |water |gas |phone )?bill|billing|cash ?(?:bill|sale|memo)|credit note|statement of charges|(?!lohn|gehalt|entgelt|verdienst|bezüge)[\\p{L}-]*rechnung(?:s-?\\p{L}+)?|gutschrift|quittung|kassenbon|beleg(?:-?nr)?|bon-?nr|facture|avoir|re[çc]u|ticket de caisse|note de frais|factura|recibo|ticket de compra|nota de cr[ée]dito|fattura|ricevuta|scontrino|nota di credito|factuur\\p{L}*|kassabon|creditnota|fatura|nota fiscal|cupom fiscal|faktura|paragon|rachunek|quote|quotation|estimate|pro ?forma|angebot|devis|presupuesto|preventivo|offerte|or[çc]amento');
const TOTAL = word('(?:grand |net |sub ?|order |invoice )?total(?:e|es)?|totaal|amount (?:due|payable|to pay|paid)|balance (?:due|to pay)|total due|to pay|summe|gesamt\\p{L}*|(?:rechnungs|end|brutto|zahl)betrag|zu zahlen\\p{L}*|montant|net [àa] payer|ttc|importe|a pagar|da pagare|te betalen|razem|do zapłaty|suma|rounding|change|cash|r[üu]ckgeld|bar');
const TAX = word('vat|gst|sst|hst|pst|qst|sales tax|tax|mwst|ust|umsatzsteuer|tva|iva|btw|ptu|cgst|sgst|igst');
const PAID = word('visa|mastercard|debit card|credit card|card payment|paid|cash|change|bar|iban|bic|swift|sort code|payable|payment terms|due date|due|fällig\\p{L}*|zahlbar|zahlungsziel|échéance|vencimiento|scadenza|betaal\\p{L}*');
// Papers that are something else, by the name they carry; the first words end "This looks like …". true: its
// words are on real bills too (a restaurant's receipt), so a labelled total with a date beats them.
const OTHERS = [
  ['a bank statement', word('(?:account|bank) statement|statement period|opening balance|closing balance|kontoauszug|alter kontostand|neuer kontostand|relev[ée] (?:de compte|bancaire)|extracto (?:bancario|de cuenta)|estratto conto|rekeningafschrift|extrato banc[áa]rio|wyci[ąa]g bankowy')],
  ['a payslip', word('pay ?slip|payslip|pay ?stub|earnings statement|gross pay|net pay|lohnabrechnung|gehaltsabrechnung|entgeltabrechnung|nettolohn|bulletin de (?:paie|salaire)|fiche de paie|n[óo]mina|busta paga|loonstrook|recibo de vencimento|pasek wynagrodzenia')],
  ['a menu', word('menu|starters|appetizers|main courses|mains|desserts|speisekarte|vorspeisen|hauptgerichte|la carte|entr[ée]es|plats|carta|entrantes|men[úu]|antipasti|primi piatti|menukaart|voorgerechten|ementa|card[áa]pio'), true],
  ['a price list', word('price ?list|preisliste|liste de prix|tarifs|lista de precios|listino(?: prezzi)?|prijslijst|tabela de pre[çc]os|cennik'), true],
  ['a shopping basket', word('(?:your |shopping )(?:basket|cart|bag)|add to (?:cart|basket)|proceed to checkout|checkout|warenkorb|panier|carrito|carrello|winkelwagen')],
  ['a boarding pass or ticket', word('boarding(?: pass)?|bordkarte|carte d.embarquement|tarjeta de embarque|carta d.imbarco|admit one|doors open|eintrittskarte'), true],
  ['a delivery note', word('delivery note|packing (?:slip|list)|lieferschein|bon de livraison|albar[áa]n|documento di trasporto|pakbon|guia de remessa')],
  ['a contract', word('agreement|contract|mietvertrag|vertrag|contrat|contrato|contratto|overeenkomst|umowa')],
  ['an identity document', word('driving licen[cs]e|driver.?s licen[cs]e|identity card|passport|personalausweis|reisepass|f[üu]hrerschein|carte d.identit[ée]|permis de conduire|documento nacional|patente di guida|rijbewijs')],
  ['a prescription', word('prescription|rezept|ordonnance|receta m[ée]dica|ricetta medica')],
  ['a CV', word('curriculum vitae|r[ée]sum[ée]|lebenslauf|work experience|education')],
  ['a food label', word('nutrition facts|nährwert\\p{L}*|valeurs? nutritionnelles?|informaci[óo]n nutricional')],
];

const MAIL = /^\s*(?:subject|betreff|objet|asunto|oggetto|onderwerp|assunto|temat)\s*:/iu;

const cellsOf = (pages) => (pages || []).flatMap((p) => p.rows || []).flatMap((r) => r.cells || []).map((c) => String(c.text || ''));
const MONEY = /(?<!\d)\d{1,3}(?:[.,\s]\d{3})*[.,]\d{2}(?!\d)|[$€£¥₹]\s?\d/u;

// pages: what was read; r: what readInvoice made of it. Gives { is: 'bill' | 'other' | 'blank', what, points }.
export function lookAt(pages, r) {
  const cells = cellsOf(pages), all = cells.join('\n'), letters = (all.match(/\p{L}{2,}/gu) || []).length, f = r?.fields || {};
  if (letters < 4 && !MONEY.test(all)) return { is: 'blank', what: '', points: 0 };
  // A label is short; the same word in the middle of a sentence says little.
  const short = cells.filter((t) => t.length <= 60), says = (re) => short.some((t) => re.test(t)), money = cells.filter((t) => MONEY.test(t)).length;
  let points = 0;
  if (says(BILL)) points += 3;
  if (f.number) points += 2;
  if (money && says(TOTAL)) points += 2;
  if (money && says(TAX)) points += 1;
  if (f.sellerTaxId || f.iban) points += 1;
  if (says(PAID)) points += 1;
  if (f.date) points += 1;
  if (r?.status === 'ok') points += 2;
  if (!money && f.total === null && !says(BILL)) points -= 2;   // a bill has an amount on it
  const other = OTHERS.map(([what, re, soft]) => [what, short.filter((t) => re.test(t)).length, soft]).filter(([, n]) => n).sort((a, b) => b[1] - a[1])[0];
  // Another paper's own name weighs against it, unless it also calls itself a bill.
  if (other && !says(BILL) && !(other[2] && f.date && money && says(TOTAL))) points -= 3 + Math.min(2, other[1] - 1);
  // A mail that only talks about an invoice; one that holds a receipt has its total too.
  if (short.some((t) => MAIL.test(t)) && !(money && says(TOTAL))) return { is: 'other', what: 'an email', points: Math.min(points, 0) };
  return points >= 3 ? { is: 'bill', what: '', points } : { is: 'other', what: other?.[0] || '', points };
}

// Set aside until the person says it is a bill: not counted, not saved, not kept.
export const isDoubtful = (r) => !!r?.look && r.look.is !== 'bill' && !r.sure;
export const lookWords = (look) => look.is === 'blank' ? 'No words could be read in it.' : look.what ? 'It looks like ' + look.what + '.' : 'It has no invoice number, total or tax that could be found.';
