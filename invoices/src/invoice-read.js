// Reads an invoice somebody else made: number, dates, who it is from and for,
// the sums and the lines. No templates and no guessing machine: labels are
// found by their words in several languages, values by their place next to or
// under the label, and the sums are then checked against each other. What
// does not add up is flagged, never silently "fixed".
//
// Everything here works on plain rows of cells, so the same code reads a PDF
// with text, a scan after OCR, and pasted text.
import { CURRENCIES, currencyOf, emptyInvoice, emptyLine } from './invoice-model.js';

// ---------- Rows of cells ----------

const cut = (cells) => cells.flatMap((c) => {
  // One drawn string can hold a whole row ("Widget      2     10.00"): three or more spaces start a new cell.
  if (!/\s{3,}/.test(c.text)) return [c];
  const unit = (c.right - c.x) / (c.text.length || 1), out = [];
  for (const m of c.text.matchAll(/\S(?:.*?\S)??(?=\s{3,}|$)/g)) out.push({ text: m[0], x: c.x + m.index * unit, right: c.x + (m.index + m[0].length) * unit, y0: c.y0, y1: c.y1 });
  return out;
});

// Every page also carries `frame`: the whole sheet of paper in the same units as its cells
// ({ x0, y0, x1, y1 }, y growing down), so a place on it can be drawn over a picture of the page.
const frameOf = (rows, given) => {
  if (given) return given;
  const cells = rows.flatMap((r) => r.cells);
  if (!cells.length) return { x0: 0, y0: 0, x1: 1, y1: 1 };
  return { x0: Math.min(0, ...cells.map((c) => c.x)), y0: Math.min(...cells.map((c) => c.y0)), x1: Math.max(...cells.map((c) => c.right)), y1: Math.max(...cells.map((c) => c.y1)) };
};
const sizeOk = (view) => view && Number(view.width) > 0 && Number(view.height) > 0;

// items: [{ str, x, y, size, width }] as pdf.js gives them, y measured up from the foot of the page.
// view: { width, height } of the page in the same units, when known.
export function rowsFromItems(items, view) {
  const live = (items || []).filter((i) => i.str && i.str.trim()).map((i) => ({ ...i, size: i.size || 10 }));
  const lines = [];
  for (const item of [...live].sort((a, b) => b.y - a.y || a.x - b.x)) {
    const home = lines.find((l) => Math.abs(l.y - item.y) < Math.max(l.size, item.size) * 0.45);
    if (home) home.items.push(item); else lines.push({ y: item.y, size: item.size, items: [item] });
  }
  let width = 0;
  const rows = lines.map((line) => {
    const cells = [];
    let prev = null;
    for (const item of line.items.sort((a, b) => a.x - b.x)) {
      const lead = item.str.length - item.str.trimStart().length, text = item.str.trim(), per = item.width / (item.str.length || 1);
      const x = item.x + lead * per, right = x + text.length * per, gap = prev ? x - prev.right : 0, last = cells[cells.length - 1];
      const y0 = -item.y - item.size * 0.85, y1 = -item.y + item.size * 0.25;
      if (last && gap < item.size * 0.75) { last.text += (gap > item.size * 0.12 || /\s$/.test(prev.str) || lead ? ' ' : '') + text; last.right = Math.max(last.right, right); last.y0 = Math.min(last.y0, y0); last.y1 = Math.max(last.y1, y1); }
      else cells.push({ text, x, right, y0, y1 });
      prev = { right, str: item.str };
      width = Math.max(width, right);
    }
    return { y: -line.y, size: line.size, cells: cut(cells) };
  });
  return { rows, width: width || 600, frame: frameOf(rows, sizeOk(view) ? { x0: 0, y0: -view.height, x1: view.width, y1: 0 } : null) };
}

// lines: [{ words: [{ text, x0, x1, y0, y1 }] }] from the scan reader, y measured down.
// view: { width, height } of the picture the words were read from, when known.
export function rowsFromOcr(lines, view) {
  // A table rule is often read as a stray | or _ : those are not words.
  const words = (lines || []).flatMap((l) => l.words || []).map((w) => ({ ...w, text: String(w.text || '').replace(/^[|_~]+|[|_~]+$/g, '').trim() })).filter((w) => w.text);
  const heights = words.map((w) => w.y1 - w.y0).sort((a, b) => a - b), h = heights[heights.length >> 1] || 12;
  const groups = [];
  for (const w of [...words].sort((a, b) => (a.y0 + a.y1) - (b.y0 + b.y1))) {
    const cy = (w.y0 + w.y1) / 2, home = groups.find((g) => Math.abs(g.y - cy) < h * 0.55);
    if (home) { home.words.push(w); home.y = (home.y * (home.words.length - 1) + cy) / home.words.length; } else groups.push({ y: cy, words: [w] });
  }
  let width = 0;
  const rows = groups.map((g) => {
    const cells = [];
    for (const w of g.words.sort((a, b) => a.x0 - b.x0)) {
      const last = cells[cells.length - 1];
      if (last && w.x0 - last.right < h * 1.1) { last.text += ' ' + w.text.trim(); last.right = w.x1; last.y0 = Math.min(last.y0, w.y0); last.y1 = Math.max(last.y1, w.y1); } else cells.push({ text: w.text.trim(), x: w.x0, right: w.x1, y0: w.y0, y1: w.y1 });
      width = Math.max(width, w.x1);
    }
    return { y: g.y, size: h, cells };
  });
  return { rows, width: width || 1000, frame: frameOf(rows, sizeOk(view) ? { x0: 0, y0: 0, x1: view.width, y1: view.height } : null) };
}

// Pasted text: a tab or two spaces start a new cell.
export function rowsFromText(text) {
  let width = 0;
  const rows = String(text || '').replace(/\r/g, '').split('\n').map((line, n) => {
    const cells = [];
    for (const m of line.replace(/\t/g, '    ').matchAll(/\S(?:.*?\S)??(?=\s{2,}|$)/g)) { cells.push({ text: m[0], x: m.index, right: m.index + m[0].length, y0: n * 12 - 10, y1: n * 12 + 2 }); width = Math.max(width, m.index + m[0].length); }
    return { y: n * 12, size: 10, cells };
  }).filter((r) => r.cells.length);
  return { rows, width: Math.max(width, 60), frame: frameOf(rows, null) };
}

// ---------- Dates ----------

const MONTH_WORDS = ['jan january januar janvier enero gennaio januari janeiro jän', 'feb february februar février fevrier febrero febbraio februari fevereiro', 'mar march märz maerz mars marzo maart março marco mrz',
  'apr april avril abril aprile', 'may mai mayo maggio mei maio', 'jun june juni juin junio giugno junho', 'jul july juli juillet julio luglio julho', 'aug august août aout agosto augustus ago',
  'sep sept september septembre septiembre settembre setembro set', 'oct october okt oktober octobre octubre ottobre outubro out', 'nov november novembre noviembre novembro', 'dec december dez dezember déc décembre decembre diciembre dic dicembre dezembro'];
const MONTHS = new Map(MONTH_WORDS.flatMap((words, i) => words.split(' ').map((w) => [w, i + 1])));
const iso = (y, m, d) => { y = Number(y); m = Number(m); d = Number(d); if (y < 100) y += y < 70 ? 2000 : 1900; if (!(y > 1900 && y < 2200 && m >= 1 && m <= 12 && d >= 1 && d <= new Date(y, m, 0).getDate())) return null; return y + '-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0'); };
const DATE_SHAPES = [
  [/(?<!\d)(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?!\d)/u, (m) => ({ iso: iso(m[1], m[2], m[3]) })],
  [/(?<![\d.,])(\d{1,2})([-/.])\s?(\d{1,2})\2\s?(\d{4}|\d{2})(?![\d])/u, (m, order) => {
    const a = Number(m[1]), b = Number(m[3]);
    if (a > 12 && b <= 12) return { iso: iso(m[4], b, a) };
    if (b > 12 && a <= 12) return { iso: iso(m[4], a, b) };
    // 03/04/2026 could be either: read it the way the rest of the paper says, and say it was a choice.
    return { iso: order === 'mdy' ? iso(m[4], a, b) : iso(m[4], b, a), other: order === 'mdy' ? iso(m[4], b, a) : iso(m[4], a, b), ambiguous: a !== b, sep: m[2] };
  }],
  [/(?<![\d\p{L}])(\d{1,2})(?:st|nd|rd|th|\.|er)?[\s-]+(?:de\s+|of\s+)?(\p{L}{3,})\.?,?[\s-]+(?:de\s+)?(\d{4}|\d{2})(?!\d)/u, (m) => MONTHS.has(m[2].toLowerCase()) ? { iso: iso(m[3], MONTHS.get(m[2].toLowerCase()), m[1]) } : null],
  [/(?<!\p{L})(\p{L}{3,})\.?\s+(\d{1,2})(?:st|nd|rd|th)?\s?,?\s+(\d{4})(?!\d)/u, (m) => MONTHS.has(m[1].toLowerCase()) ? { iso: iso(m[3], MONTHS.get(m[1].toLowerCase()), m[2]) } : null],
];
// The first date in a piece of text, or null. { iso, ambiguous?, other?, index, length }
export function parseDate(text, order = 'dmy') {
  let best = null;
  for (const [re, make] of DATE_SHAPES) {
    const m = re.exec(String(text || ''));
    if (!m) continue;
    const got = make(m, order);
    if (got && got.iso && (!best || m.index < best.index)) best = { ...got, index: m.index, length: m[0].length };
  }
  return best;
}
const stripDates = (text) => { let s = String(text); for (let k = 0; k < 4; k++) { const d = parseDate(s); if (!d) break; s = s.slice(0, d.index) + ' '.repeat(d.length) + s.slice(d.index + d.length); } return s; };

// ---------- Numbers ----------

const NUMBER = /(?<![\p{L}\d/#]-?)(?<![\p{L}\d/#.,])[(]?[-−–]?\s?(?:[$€£₹¥]\s?)?(?:\d{1,3}(?:[.,'’]\d{3})+|\d+)(?:[.,]\d{1,4})?\)?(?:\s?%)?(?![\p{L}\d/]|[-.,]\d)/gu;
const NUMBER_SPACED = /(?<![\p{L}\d/#]-?)(?<![\p{L}\d/#.,])[(]?[-−–]?\s?(?:[$€£₹¥]\s?)?(?:\d{1,3}(?:[.,'’   ]\d{3})+|\d+)(?:[.,]\d{1,4})?\)?(?:\s?%)?(?![\p{L}\d/]|[-.,]\d)/gu;
// One written number as a value. style 'eu' reads "1.234" as a thousand and "1,5" as one and a half.
export function amountOf(token, style = 'en') {
  let s = String(token || '').trim();
  const negative = /^\(.*\)$/.test(s) || /^[-−–]/.test(s.replace(/^[($€£₹¥\s]+/, (m) => m.replace(/[^-−–]/g, ''))) || /[-−]$/.test(s) || /\bCR\b/.test(s);
  s = s.replace(/[^\d.,]/g, '');
  if (!/\d/.test(s)) return null;
  const dots = (s.match(/\./g) || []).length, commas = (s.match(/,/g) || []).length;
  let point = '';
  if (dots && commas) point = s.lastIndexOf('.') > s.lastIndexOf(',') ? '.' : ',';
  else if (dots + commas === 1) {
    const sep = dots ? '.' : ',', after = s.length - s.lastIndexOf(sep) - 1, thousands = style === 'eu' ? '.' : ',';
    point = after === 3 && sep === thousands && !/^0/.test(s) ? '' : after === 3 && style !== 'eu' && sep === '.' ? '.' : after === 3 && sep === ',' && style === 'eu' ? ',' : after === 3 ? '' : sep;
  }
  const at = point ? s.lastIndexOf(point) : -1;
  const n = Number(at < 0 ? s.replace(/[.,]/g, '') : s.slice(0, at).replace(/[.,]/g, '') + '.' + s.slice(at + 1));
  return Number.isFinite(n) ? (negative ? -n : n) : null;
}
// A scan often reads 0 as O and 1 as l: put them right only where the cell is plainly a number.
const fixDigits = (text) => /\d/.test(text) && /^[\dOoIl|SsBZ.,'’\s$€£₹¥%()-]+$/.test(text) ? text.replace(/[Oo]/g, '0').replace(/[Il|]/g, '1').replace(/[Ss]/g, '5').replace(/B/g, '8').replace(/Z/g, '2') : text;
function numbersIn(text, style, spaced = false) {
  const out = [];
  for (const m of stripDates(fixDigits(text)).matchAll(spaced ? NUMBER_SPACED : NUMBER)) {
    const value = amountOf(m[0], style);
    if (value !== null) out.push({ value, percent: /%\s*$/.test(m[0]), index: m.index, text: m[0].trim() });
  }
  return out;
}
const money = (list) => list.filter((n) => !n.percent);
const round2 = (n) => Math.round(n * 100) / 100;
const near = (a, b, slack = 0.011) => Math.abs(a - b) <= slack + 1e-9;

// ---------- Labels ----------

const letters = (text) => String(text).toLowerCase().replace(/\(.*?\)/g, ' ').replace(/[\d%$€£₹¥.,:;#*()/\\+=|_-]+/g, ' ').replace(/\b(usd|eur|gbp|inr|chf|cad|aud)\b/g, ' ').replace(/\s+/g, ' ').trim();
// Some PDFs set letters so loosely after an r that a space is read there: "Br uttosumme".
const unkern = (words) => words.replace(/r (?=\p{Ll})/gu, 'r');
const SUMMARY = [
  ['subtotal', /^((goods|merchandise|parts and labou?r) total|before (vat|tax)|total before (vat|tax)|sub ?total( \w+){0,2}|exclusief btw|excl btw|wartość netto|net (amount|total|value|sum)|total (net|excl\w*|before|ex|without)( \w+){0,3}|taxable (amount|value)|amount before tax|zwischensumme|nettobetrag|netto(summe)?|summe netto|total h ?t|sous total|montant h ?t|total hors taxes?|base imponible|imponibile|subtotaal|positionssumme|summe der positionen|nettosumme|rechnungssumme (netto|ohne (ust|umsatzsteuer|mwst))|gesamt(betrag|summe)? netto|summe ohne (ust|mwst)|netto gesamt|totaal excl\w*( \w+)?)$/],
  ['balance', /^((patient |your |new |current )?balance due|(total )?amount due( on( \w+)?)?|total due|due payable|somme à payer|montant à payer|należność ogółem|do zapłaty|balance|amount payable|net payable|total payable|amount to pay|please pay|pay this amount|offener betrag|fälliger betrag|restbetrag|noch zu zahlen|zahlbetrag|zu zahlen|net à payer|reste à payer|solde( dû)?|saldo|importe a pagar|total a pagar|te betalen)$/],
  ['paid', /^((insurance |card |cash )payments?|amount paid|paid|paid to date|payments?( received)?|less (payment|deposit)s?|deposit( paid| received)?|(erhaltene |geleistete )?anzahlung(en)?|bereits (be)?zahlt|abzüglich anzahlung(en)?|bezahlt|acompte|déjà payé|payé|pagado|pagato|betaald)$/],
  ['total', /^(grand total|totals|total charges|to pay|total to pay|total cost|total price|total invoice|invoice amount|total including vat|total inc vat|invoice total|total for this invoice|total facture|factuur totaal|totaal factuur|rechnungssumme|razem|total amount|total (incl\w*|inc|with)( \w+){0,3}|total t ?t ?c|montant t ?t ?c|gesamtbetrag( brutto)?|gesamtsumme( brutto)?|bruttosumme|rechnungssumme brutto|brutto gesamt|gesamt brutto|summe brutto|gesamtbetrag (inkl\w*|mit) (ust|mwst|umsatzsteuer)|rechnungsbetrag|endbetrag|bruttobetrag|gesamt|summe|brutto|totale|totaal( incl\w*( \w+)?)?|importe total|total factura|total( \w{3})?)$/],
  ['tax', /^((total |sales |state |local |output )?(tax|vat|v a t|gst|hst|pst|qst|cgst|sgst|igst|ust|mwst|umsatzsteuer|mehrwertsteuer|tva|t v a|iva|i v a|btw|imposto|impuestos?)( amount| total| bedrag| betrag| montant)?( incl\w*| included)?|kwota vat|total taxes|(summe|gesamtbetrag|betrag) (der )?(umsatzsteuer|mehrwertsteuer|steuern?|ust|mwst)|steuer(betrag|summe)( in)?|umsatzsteuerbetrag|(ust|mwst|umsatzsteuer) gesamt|(zzgl|inkl|incl|plus|dont|davon) (mwst|ust|tva|iva|btw|vat|umsatzsteuer|mehrwertsteuer)|(tax|vat|gst|tva|iva|mwst|btw) (on|at|sur|auf)( \w+)?)$/],
  ['discount', /^((total |less )?(discount|rabatt|remise|descuento|sconto|korting|desconto|nachlass)s?|gesamtbetrag der abschläge|(abzgl |abzüglich )?(sonder)?(nachlass|rabatt))$/],
  ['shipping', /^(gesamtbetrag der zuschläge|zzgl versandkosten|shipping( (and|&) handling)?|shipping cost|delivery( fee| charge)?|freight|postage|carriage|p & p|handling|versand(kosten)?|porto|livraison|frais de (port|livraison)|env[ií]o|gastos de env[ií]o|spedizione|verzendkosten)$/],
];
// What a summary cell is about ("Sales tax (8.5%)" is tax; "Tax consulting" is nothing).
export function summaryKind(text) {
  if (/\b(id|no|number|nr|reg|registration|nummer|identification|numéro)\b|gstin/i.test(String(text).replace(/[\d.,%]+/g, ' ')) && /\b(tax|vat|gst|tva|iva|ust|mwst|btw)\b/i.test(text)) return null;
  // A line of small print can run straight into the sum beside it.
  if (/\p{L}rechnungssumme brutto|\drechnungssumme brutto/iu.test(text)) return 'total';
  const clean = letters(text);
  if (!clean || clean.length > 40) return null;
  for (const words of [clean, unkern(clean)]) for (const [kind, re] of SUMMARY) if (re.test(words)) return kind;
  return null;
}

const HEADS = [
  ['code', /^(gtin|ean|upc|item (no|code|number)|sku|code|art ?nr|artikel ?nr|artikelnummer|product code|part (no|number)|hsn( sac)?|ref|pos|no|s no|sr no|sl no|line|position|référence|reference)$/],
  ['description', /^(description|title|detail|charges?|charge description|service description|what|services? provided|professional services|to professional services|for professional services|procedure|treatment|work performed|labou?r parts|parts labou?r|parts and labou?r|parts|labou?r|materials?|nazwa towaru|lp nazwa towaru|item|items|item description|product|products|product name|produkt|produkte|produit|produits|producto|productos|prodotto|prodotti|produto|produtos|producten|service|services|particulars|details|name|article|artikelbeschreibung|leistungsbeschreibung|positionsbeschreibung|artikelbezeichnung|produktbezeichnung|warenbezeichnung|bezeichnung|beschreibung|leistung|artikel|désignation|designation|libellé|descripci[oó]n|concepto|descrizione|omschrijving|descri[cç][aã]o|description of (goods|services|work)( \w+){0,3}|goods|work|task|activity)$/],
  ['quantity', /^(qty|quantity|how many|day|hours? worked|qty hrs|hrs qty|shipped|qty shipped|qnty|hoeveelheid|nombre|ilość|hours|hrs|units|count|menge|anzahl|quantité|qté|cantidad|cant|quantità|aantal|qtd|pcs|days|nos)$/],
  ['unit', /^(unit|uom|einheit|unité|unidad)$/],
  ['rate', /^(rate|price|day rate|daily rate|each|hourly|price unit|net price|vk preis|verkaufspreis|prijs per stuk|stukprijs|cena|unit price|unit cost|cost|price each|each|einzelpreis( netto)?|netto ?preis|netto einzelpreis|preis einheit|preis|e preis|stückpreis|prix( unitaire)?|p u( h ?t)?|precio( unitario)?|prezzo( unitario)?|prijs|stuksprijs|pre[cç]o( unit[aá]rio)?|unit rate|hourly rate|mrp|net price|list price)$/],
  ['discount', /^(discount|disc|rabatt|rabat|remise|descuento|sconto|korting)$/],
  ['tax', /^((tax|taxes|vat|gst|mwst|ust|tva|iva|btw)( rate| satz)?|steuersatz|steuer)$/],
  ['amount', /^(amount|total|charges|extended amount|extension|line amount|total net|fees?|cost total|zeilenbetrag|gesamtpreis|prijs( incl\w*( btw)?)?|totaalprijs|wartość brutto|line total|sum|net|net amount|subtotal|sub total|betrag|gesamt(preis)?|summe|montant( h ?t)?|total h ?t|importe|importo|totale|bedrag|totaal|valor|nettobetrag|nettowert|positionsbetrag( ohne ust)?|betrag netto|gesamt netto|gesamtbetrag|entgelt|extended( price)?|ext price|value|total price|price total)$/],
];
const headKind = (text) => { if (/^\(?[£$€]\)?$/.test(String(text).trim())) return 'amount'; const clean = letters(text); if (!clean || clean.length > 36) return null; for (const words of [clean, unkern(clean)]) for (const [kind, re] of HEADS) if (re.test(words)) return kind; return null; };

// "DATE" and "Date" are one column.
const headName = (text) => { const t = text.replace(/[\s:]+$/, ''); return /\p{Ll}/u.test(t) || t.length <= 3 ? t[0].toUpperCase() + t.slice(1) : t[0] + t.slice(1).toLowerCase(); };

const L = {
  number: /(?<![\p{L}])(?:(?:tax\s+)?invoice|inv|bill|receipt|credit\s*note|facture|avoir|(?:\p{L}{2,18})?rechnungs?(?:\s+de[sr]\s+\p{L}{3,20})?|rechnungskor ?rektur|gutschrift|factura|fattura|factuur|fatura|faktura|document|beleg)\s*(?:\([^)]{1,60}\)\s*){0,2}[-.]?\s*(?:(?:no|nos|num|number|nr|nummer|numéro|numero|número|id)(?![\p{L}\d])\.?|n[°º])|\b(?:invoice|inv|facture|rechnung|factura)\s*#|^(?:invoice|receipt|bill|estimate|quote)\s*:(?=\s*#?[A-Z]{0,6}[-\/]?\d)|\b(?:rechnungsnummer|rechnungsnr|factuurnummer|belegnummer|fakturanummer)(?![\p{L}\d])\.?/iu,
  numberBare: /^(?:no|number|nr|#|n[°º]|invoice|factuur|rechnung|facture|factura|fattura)\.?\s*:?$/i,
  // Hotels, tickets and shops number the booking or the order, and print no invoice number at all.
  numberOther: /\b(?:folio|statement|booking|reservation|confirmation|order|ticket|transaction|bestel|bestell|commande|pedido)\s*[-.]?\s*(?:(?:no|num|number|nr|nummer|numéro|numero|número|id|ref|reference|code)(?![\p{L}\d])\.?|n[°º]|#)|^our\s*ref(?:erence)?\.?(?=\s*:)/iu,
  numberLoose: /\b(?:invoice|rechnung|rechnungskorrektur|gutschrift|credit note|avoir|facture|factura|fattura|receipt)[ \t]+#?[ \t]?([A-Z]{0,6}[-/]?\d[\w\-/]*)/i,
  date: /(?<![\p{L}\d])(?:invoice\s*date|date\s*of\s*(?:issue|invoice)|issue\s*date|issued(?:\s*on)?|bill(?:ing)?\s*date|receipt\s*date|rechnungsdatum|belegdatum|date\s*de\s*(?:la\s*)?factur(?:e|ation)|date\s*d[’']émission|fecha\s*de\s*(?:emisi[oó]n|factura)|data\s*(?:fattura|de\s*emiss[aã]o|emissione|documento)|factuur\s*datum|data\s*wystawienia|dated)(?![\p{L}\d])/iu,
  dateWeak: /(?<![\p{L}])(?:date|datum|fecha|data)(?![\p{L}\d])/iu,
  notInvoiceDate: /(?<![\p{L}\d])(?:due|deliver\w*|ship\w*|order|payment|fällig\w*|liefer\w*|échéance|venc\w*|scadenza|period|from|to|until|service)(?![\p{L}\d])/iu,
  due: /(?<![\p{L}\d])(?:due\s*date|date\s*limite(?:\s*de\s*paiement)?|termin\s*płatności|payment\s*due(?:\s*date)?|date\s*due|due\s*(?:by|on)|pay\s*by|payable\s*by|due|fällig(?:keit)?(?:sdatum)?(?:\s*am)?|zahlbar\s*bis|zahlungsziel|(?:date\s*d[’'])?échéance|echeance|(?:fecha\s*de\s*)?vencimiento|scadenza|vervaldatum|vencimento)(?![\p{L}\d])/iu,
  po: /(?<![\p{L}\d])(?:p\.?\s?o\.?\s*(?:number|no|nr|#)|p\.?o\.?(?=\s*[:#])|purchase\s*order(?:\s*(?:number|no|#))?|order\s*(?:number|no|nr|#|ref(?:erence)?)|your\s*(?:order|ref(?:erence)?)|bestellnummer|bestell-?nr|bon\s*de\s*commande|n[°º]\s*de\s*commande|n[°º]\s*pedido|ordine)(?![\p{L}\d])\.?/iu,
  buyer: /^(?:bill(?:ed)?\s*to|billing\s*address|invoice\s*address|rechnungsanschrift|invoice(?:d)?\s*to|sold\s*to|customer(?:\s*name)?|client(?:\s*name)?|recipient|to|buyer|guest(?:\s*name)?|patient(?:\s*name)?|(?:prepared\s*|invoice\s*)?for(?=\s*:)|rechnung\s*an|rechnungsadresse|rechnungsempfänger|käufer(?:\s*\/\s*leistungsempfänger)?|leistungsempfänger|kunde|facturé\s*à|facturer\s*à|destinataire|adressé\s*à|facturar\s*a|cliente|destinatario|aan|klant|para|nabywca|factuuradres)(?![\p{L}])(?:\s*address)?\s*:?\s*/iu,
  seller: /^(?:from|seller|vendor|supplier|issued\s*by|sold\s*by|payee|remit\s*to|von|absender|ver\s?käufer|rechnungssteller|rechnungsersteller|lieferant|de|émetteur|vendeur|proveedor|emisor|fornitore|van|sprzedawca)\s*:\s*|^(?:from|seller|vendor|supplier|issued\s*by|sold\s*by|absender|ver\s?käufer|rechnungssteller|rechnungsersteller|lieferant|émetteur|vendeur|proveedor|emisor|fornitore)$/iu,
  shipTo: /^(?:ship(?:ped|ping)?\s*to|deliver(?:ed|y)?\s*to|(?:shipping|delivery)\s*address|lieferadresse|lieferanschrift|afleveradres|adresse\s*de\s*livraison|livr[ée]\s*à|direcci[oó]n\s*de\s*env[ií]o|enviar\s*a)\s*:?\s*$/iu,
  attn: /^(?:attn|attention|for\s*the\s*attention\s*of|t\.?\s?a\.?\s?v|z\.?\s?hd?|zu\s*händen(?:\s*von)?|c\/o|à\s*l[’']attention\s*de|a\s*la\s*atenci[oó]n\s*de)\.?\s*:?\s+/iu,
  legal: /(?<![\p{L}])(?:si[èe]ge\s*social|registered\s*(?:office|address|in)|regd\.?\s*office|au\s*capital|share\s*capital|rcs|siret|siren|hrb|hra|handelsregister|registergericht|amtsgericht|kvk|company\s*(?:no|number|reg\w*)|cin|gesch[äa]ftsf[üu]hr\w*|vorstand)(?![\p{L}])/iu,
  kind: /^(?:tax\s*invoice|invoice|proforma(?:\s*invoice)?|pro\s*forma(?:\s*invoice)?|(?:payment\s*)?receipt|credit\s*note|quote|quotation|estimate|rechnung|gutschrift|angebot|facture|avoir|devis|factura|presupuesto|fattura|preventivo|factuur|offerte|fatura|original|copy|page\s*\d+.*)$/iu,
  company: /\b(?:inc|llc|ltd|limited|gmbh|ag|s\.?a\.?s?|s\.?r\.?l|s\.?l|pty|plc|corp(?:oration)?|co|company|b\.?v|oy|ab|kg|ug|sarl|pvt|llp|lda|e\.?k|ohg)(?![\p{L}\d])\.?/iu,
  taxId: /\b(?:VAT|TVA|USt\.?-?\s?Id\.?(?:-?\s?Nr\.?)?|UID|GSTIN|GST|ABN|ACN|EIN|TIN|NIF|CIF|NIP|P\.?\s?IVA|Partita\s*IVA|BTW|Steuernummer|Steuer-?Nr\.?|St\.?-?Nr\.?|Tax\s*(?:ID|No|Number|Reg\w*)|SIRET|SIREN|CNPJ|RFC|Company\s*(?:No|Number|Reg\w*))\b[\s.:#\-–A-Za-zÀ-ÿ°]{0,24}?((?:[A-Z]{2}\s?)?\d[\dA-Z .\-/]{5,20}[\dA-Z]|\d{2}[A-Z]{5}\d{4}[A-Z]\d[A-Z\d]{2})/u,
  iban: /\b([A-Z]{2}\d{2}(?:[ ]?[A-Z0-9]{4}){2,7}(?:[ ]?[A-Z0-9]{1,4})?)\b/,
  email: /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/,
  skipRow: /^(?:page\s*\d+(\s*(?:of|\/)\s*\d+)?|seite\s*\d+.*|continued.*|carried\s*(?:forward|over).*|brought\s*forward.*|übertrag.*|report.*|à\s*reporter.*|suma\s*y\s*sigue.*)$/iu,
};

// What a label on the paper leads to: 'sum', 'who' and 'kind' are always read; 'value' is read into a field when it fits there.
export function labelKind(text) {
  const t = String(text).trim();
  if (summaryKind(t)) return 'sum';
  if ([L.buyer, L.seller, L.shipTo].some((re) => !(t + ':').replace(re, '')) || L.attn.test(t + ' ')) return 'who';
  if (L.kind.test(t) || L.numberBare.test(t)) return 'kind';
  return L.number.test(t) || L.date.test(t) || L.dateWeak.test(t) || L.due.test(t) || L.po.test(t) ? 'value' : '';
}
export const isLineHead = (text) => !!headKind(text);

export function ibanOk(text) {
  const s = String(text).replace(/\s/g, '').toUpperCase();
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(s)) return false;
  let rem = 0;
  for (const ch of s.slice(4) + s.slice(0, 4)) for (const d of String(/[A-Z]/.test(ch) ? ch.charCodeAt(0) - 55 : ch)) rem = (rem * 10 + Number(d)) % 97;
  return rem === 1;
}

const SIGNS = [['€', 'EUR'], ['£', 'GBP'], ['₹', 'INR'], ['¥', 'JPY'], ['₩', 'KRW'], ['₽', 'RUB'], ['₺', 'TRY'], ['₪', 'ILS'], ['₫', 'VND'], ['฿', 'THB'], ['zł', 'PLN'], ['R$', 'BRL'], ['CA$', 'CAD'], ['C$', 'CAD'], ['AU$', 'AUD'], ['A$', 'AUD'], ['S$', 'SGD'], ['HK$', 'HKD'], ['NZ$', 'NZD'], ['Rs.', 'INR'], ['Rs ', 'INR'], ['CHF', 'CHF'], ['Fr.', 'CHF']];
function currencyIn(text) {
  const votes = new Map(), add = (code, n) => votes.set(code, (votes.get(code) || 0) + n);
  for (const c of CURRENCIES) { const n = (text.match(new RegExp('(?<![A-Za-z])' + c.code + '(?![A-Za-z])', 'g')) || []).length; if (n) add(c.code, n * 2); }
  for (const [sign, code] of SIGNS) { const n = text.split(sign).length - 1; if (n) add(code, n * (sign.length > 1 ? 2 : 1)); }
  const dollars = text.split('$').length - 1;
  if (dollars && ![...votes.keys()].some((k) => ['CAD', 'AUD', 'SGD', 'HKD', 'NZD', 'BRL', 'MXN', 'USD'].includes(k))) add('USD', dollars);
  return [...votes].sort((a, b) => b[1] - a[1])[0]?.[0] || '';
}

// ---------- Reading ----------

// "Oakland CA 94607": a paper with an American address and no currency sign writes the month first.
const US_ZIP = /\b(?:A[KLRZ]|C[AOT]|D[CE]|FL|GA|HI|I[ADLN]|K[SY]|LA|M[ADEINOST]|N[CDEHJMVY]|O[HKR]|PA|RI|S[CD]|T[NX]|UT|V[AT]|W[AIVY]),? \d{5}(?:-\d{4})?\b/;
const textOf = (row) => row.cells.map((c) => c.text).join('  ');
// Where a cell sits: its page and box, in the units of the cells.
const boxOf = (row, cell) => ({ page: row.page, x0: cell.x, y0: cell.y0 ?? row.y - row.size, x1: cell.right, y1: cell.y1 ?? row.y + row.size * 0.3 });
const rowBox = (row) => row.cells.length ? row.cells.map((c) => boxOf(row, c)).reduce(union) : null;
// Two boxes as one; a box on another page is left out (the first one wins).
function union(a, b) {
  if (!a) return b || null;
  if (!b || b.page !== a.page) return a;
  return { page: a.page, x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1) };
}
const anchor = (a, b) => Math.min(Math.abs(a.x - b.x), Math.abs(a.right - b.right), Math.abs((a.x + a.right) / 2 - (b.x + b.right) / 2));

// pages: [{ rows, width }] from one of the builders above. options.dates: 'auto' | 'dmy' | 'mdy'.
export function readInvoice(pages, options = {}) {
  pages = (pages || []).filter((p) => p && p.rows && p.rows.length);
  const flags = {}, checks = [], fields = { kind: 'Invoice', number: '', date: '', due: '', po: '', seller: '', sellerAddress: '', sellerTaxId: '', buyer: '', buyerAddress: '', buyerTaxId: '', email: '', iban: '', currency: '', subtotal: null, discount: null, shipping: null, tax: null, taxRate: null, total: null, paid: null, balance: null };
  const where = { lines: [] };
  if (!pages.length) return { fields, lines: [], checks, flags: { total: 'missing' }, status: 'empty', where };
  const all = pages.flatMap((p, n) => p.rows.map((row, i) => ({ ...row, page: n, index: i, width: p.width })));
  const whole = all.map(textOf).join('\n');

  // How this paper writes numbers: 1,234.56 or 1.234,56.
  const tails = { en: (whole.match(/\d\.\d{2}(?!\d)/g) || []).length, eu: (whole.match(/\d,\d{2}(?!\d)/g) || []).length };
  const style = options.numbers && options.numbers !== 'auto' ? options.numbers : tails.eu > tails.en ? 'eu' : 'en';

  // Which way round 03/04/2026 is. A date that can only be read one way settles it for the page.
  let order = options.dates && options.dates !== 'auto' ? options.dates : '', sure = !!order;
  if (!order) {
    let dmy = 0, mdy = 0;
    for (const m of whole.matchAll(/(?<![\d.,])(\d{1,2})([-/.])(\d{1,2})\2(\d{4}|\d{2})(?!\d)/g)) { const a = Number(m[1]), b = Number(m[3]); if (a > 12 && b <= 12) dmy++; else if (b > 12 && a <= 12) mdy++; else if (m[2] === '.') dmy += 0.5; }
    const code = currencyIn(whole);
    sure = mdy !== dmy;
    order = mdy > dmy ? 'mdy' : dmy > mdy ? 'dmy' : (code === 'USD' || !code && US_ZIP.test(whole)) && /\d\/\d/.test(whole) ? 'mdy' : 'dmy';
  }
  fields.currency = currencyIn(whole);
  if (fields.currency) {
    const marks = [fields.currency, ...SIGNS.filter(([, code]) => code === fields.currency).map(([sign]) => sign.trim()), ...(fields.currency === 'USD' ? ['$'] : [])];
    const re = new RegExp('(?<![A-Za-z])' + fields.currency + '(?![A-Za-z])');
    found: for (const row of all) for (const cell of row.cells) if (re.test(cell.text) || marks.slice(1).some((m) => cell.text.includes(m))) { where.currency = boxOf(row, cell); break found; }
  }

  // ---- The lines table ----
  const used = new Set(), key = (row) => row.page + ':' + row.index;
  // The table of taxes under the lines has headings much like theirs.
  const isTaxTable = (row) => /steuer ?betrag|basisbetrag|(?:ust|mwst)\.?.{0,2}betrag|\b(?:vat|tax|gst) am(?:ou|o)?nt|tax(?:able)? base|base imponible|montant de (?:la )?tva/i.test(textOf(row)) && !row.cells.some((c) => /^(?:qty|quantity|menge|anzahl|quantité|cantidad|hours|units)\b/i.test(c.text));
  const headerOf = (row) => {
    const cols = [], odd = [], add = (kind, x, right) => {
      if (kind === 'description' && cols.some((c) => c.key === 'description') && !cols.some((c) => c.key === 'code')) cols.find((c) => c.key === 'description').key = 'code';
      if (kind && !cols.some((c) => c.key === kind)) cols.push({ key: kind, x, right });
    };
    // "Total charges  463.96" is a sum, however much its words look like headings.
    if (row.cells.some((c) => summaryKind(c.text)) && row.cells.some((c) => money(numbersIn(c.text, style, true)).length)) return null;
    const plain = row.cells.filter((c) => headKind(c.text)).length;
    for (const cell of row.cells) {
      let kind = headKind(cell.text);
      // A heading broken over two rows: "Positions-" with "betrag" under it.
      if (!kind && plain && /\p{L}{3}[-‐]$/u.test(cell.text)) { const under = all.slice(all.indexOf(row) + 1).slice(0, 2).filter((r) => r.page === row.page).flatMap((r) => r.cells).find((c) => Math.min(c.right, cell.right) - Math.max(c.x, cell.x) > 0 && /^\p{L}/u.test(c.text)); if (under) kind = headKind(cell.text.slice(0, -1) + under.text.toLowerCase()); }
      // "Charges" names what was sold when it comes first, and the money when it comes after.
      if (kind === 'description' && cols.length && /^charges?$/i.test(cell.text.trim())) kind = 'amount';
      if (kind) { add(kind, cell.x, cell.right); continue; }
      // Two headings set so close that they came out as one cell ("Disc.% Taxes"): try every place to cut it.
      const words = cell.text.split(/\s+/), per = (cell.right - cell.x) / (cell.text.length || 1), had = cols.length;
      for (let k = 1; k < words.length; k++) {
        const left = words.slice(0, k).join(' '), right = words.slice(k).join(' '), a = headKind(left), b = headKind(right);
        if (a && b) { add(a, cell.x, cell.x + left.length * per); add(b, cell.right - right.length * per, cell.right); break; }
        // Next to other headings, the last words of a longer one are enough: "Pos Art-No Description".
        if (b === 'description' && plain >= 2 && k === words.length - 1 && !/^(?:date|datum|fecha|data)\b/i.test(cell.text)) add(b, cell.right - right.length * per, cell.right);
      }
      if (cols.length === had && /\p{L}{2}/u.test(cell.text) && cell.text.length <= 30 && !/[-‐]$|€|total|amount|betrag|preis|price|netto?|brutto|montant|prix|importe|precio|importo|prezzo|bedrag|prijs|kwota|valor|\bex\b|\binc/i.test(cell.text)) odd.push({ name: headName(cell.text), x: cell.x, right: cell.right });
    }
    if (isTaxTable(row)) return null;
    // "Amount  Product  Price  Total": the first amount is how many.
    const cells = row.cells.map((c) => [headKind(c.text), c]), what = cells.find(([k]) => k === 'description'), sums = cells.filter(([k]) => k === 'amount');
    if (what && sums.length === 2 && sums[0][1].x < what[1].x && !cols.some((c) => c.key === 'quantity')) { const first = cols.find((c) => c.key === 'amount'); first.key = 'quantity'; cols.push({ key: 'amount', x: sums[1][1].x, right: sums[1][1].right }); }
    const has = (k) => cols.some((c) => c.key === k);
    // "Week ending  Candidate  Days  Rate  Total": every column of money has its heading, so the words left over head what was sold.
    if (!has('description') && has('quantity') && has('rate') && has('amount')) { const first = Math.min(...cols.filter((c) => c.key !== 'code').map((c) => c.x)), c = row.cells.filter((x) => !headKind(x.text) && x.right < first && /\p{L}{3}/u.test(x.text)).pop(); if (c) { add('description', c.x, c.right); cols.sort((a, b) => a.x - b.x); } }
    // Headings in two rows, with what was sold named in the second.
    if (plain >= 3 && !has('description')) { const next = all[all.indexOf(row) + 1], c = next && next.page === row.page && next.y - row.y < row.size * 2.2 && next.cells.find((x) => headKind(x.text) === 'description'); if (c) { add('description', c.x, c.right); cols.sort((a, b) => a.x - b.x); } }
    // Headings that mean nothing here (a size, a batch) are kept as columns of their own, under the name the paper gives them.
    cols.odd = odd.filter((o) => !cols.some((c) => c.x < o.right && c.right > o.x));
    return (has('description') || has('code')) && (has('amount') || has('rate')) && cols.length >= 2 || (has('quantity') && has('rate') && has('amount')) ? cols : null;
  };
  const lines = [];
  let cols = null, ended = false, pending = '', pendingBox = null, tableStart = -1, lastPage = -1;
  const slack = (row) => row.width * 0.09;
  for (let i = 0; i < all.length && !ended; i++) {
    let row = all[i];
    if (cols && lastPage >= 0 && i && all[i - 1].page !== row.page) {
      // A new page: letterhead and addresses come before the table carries on. If the headings are printed again, go straight to them.
      pending = ''; pendingBox = null;
      const again = all.findIndex((r, k) => k >= i && k < i + 25 && r.page === row.page && headerOf(r));
      if (again > i) { i = again; row = all[i]; }
    }
    const head = headerOf(row);
    if (!head && cols && lines.length && row.cells.length > 2 && isTaxTable(row)) { ended = true; break; }
    if (head) { if (!cols) tableStart = i; cols = head; used.add(key(row)); pending = ''; lastPage = row.page; continue; }
    if (!cols) continue;
    const text = textOf(row).trim();
    if (L.skipRow.test(text)) { used.add(key(row)); continue; }
    const hasMoney = row.cells.some((c) => money(numbersIn(c.text, style, true)).length);
    // "Paper  9.90  20 pcs  19 % VAT  198.00" is a line that names its tax, not the sum of the tax: words come first, with two more numbers beside the tax.
    const named = row.cells.map((c) => summaryKind(c.text)), at = named.findIndex((k) => k === 'tax'), wordy = row.cells.findIndex((c, k) => !named[k] && /\p{L}{3}/u.test(c.text));
    const isLine = at > 0 && wordy >= 0 && wordy < at && named.every((k) => !k || k === 'tax') && row.cells.filter((c, k) => !named[k] && k > wordy && numbersIn(c.text, style, true).length).length >= 2, kinds = isLine ? [] : named;
    if (kinds.some((k) => k === 'total' || k === 'balance') || (hasMoney && kinds.some((k) => k === 'tax' || k === 'paid'))) { ended = true; break; }
    if (hasMoney && kinds.some(Boolean)) continue;
    // How the price of the line above came about: "Gross price 1.50  Allowance 2 %".
    if (lines.length && /^(?:brutto ?preis|gross price|artikel(?:gesamt)?rabatt|rechnungsrabatt|basisbetrag|basis)\s*\d?\s*:/i.test(text)) { used.add(key(row)); continue; }
    // Everything else between the headings and the sums belongs to the table (second heading lines, notes under a line): it is never a sum.
    used.add(key(row));
    // Each cell goes to the heading it lines up with: by its left edge, its right edge or its middle.
    const got = {}, odd = {};
    for (const cell of row.cells) {
      let best = null, bestD = Infinity;
      for (const c of cols) { const d = anchor(cell, c); if (d < bestD) { best = c; bestD = d; } }
      const wide = cols.find((c) => c.key === 'description');
      const own = (cols.odd || []).filter((o) => o.x < cell.right && o.right > cell.x && anchor(cell, o) < bestD).sort((a, b) => anchor(cell, a) - anchor(cell, b))[0];
      if (own) { odd[own.name] = odd[own.name] ? odd[own.name] + ' ' + cell.text : cell.text; continue; }
      // Under a heading set in the middle of a wide first column, the words start far to its left.
      const first = wide && cols.every((c) => c === wide || c.x > wide.x);
      if (wide && (first || cell.x >= wide.x - slack(row) * 0.3) && cell.right <= Math.min(...cols.filter((c) => c.x > wide.x).map((c) => c.x)) - 1 && best.key !== 'code') best = wide, bestD = 0;
      if (bestD > slack(row)) { if (cell === row.cells[row.cells.length - 1] && !cols.some((c) => c.key === 'amount') && cols.every((c) => c.right < cell.x) && numbersIn(cell.text, style, true).length) got.amount = cell.text; continue; }
      got[best.key] = got[best.key] ? got[best.key] + ' ' + cell.text : cell.text;
    }
    const n = (k) => { if (!got[k]) return null; const list = numbersIn(got[k], style, true); return list.length ? list[list.length - 1] : null; };
    // Text that isn't lined up under its headings (a skewed photo, a pasted text): when a row has one cell per heading and
    // only that order makes quantity times price come out at the amount, the order is right and the positions are not.
    if (row.cells.length === cols.length && ['quantity', 'rate', 'amount'].every((k) => cols.some((c) => c.key === k))) {
      const agrees = () => { const [q, p, a] = [n('quantity'), n('rate'), n('amount')]; return q && p && a && near(q.value * p.value, a.value, 0.011 + Math.abs(a.value) * 0.0005); };
      if (!agrees()) { const was = { ...got }, inOrder = [...cols].sort((a, b) => a.x - b.x); for (const k of Object.keys(got)) delete got[k]; inOrder.forEach((c, k) => { got[c.key] = row.cells[k].text; }); if (!agrees()) { for (const k of Object.keys(got)) delete got[k]; Object.assign(got, was); } }
    }
    const qty = n('quantity'), rate = n('rate'), amount = n('amount'), tax = n('tax'), disc = n('discount');
    // On a row that is no line of its own, whatever stands there is more of the words above.
    if (!(amount || (qty && rate))) for (const more of Object.values(odd)) got.description = got.description ? got.description + ' ' + more : more;
    const words = (got.description || '').trim(), code = (got.code || '').trim();
    if ((amount || (qty && rate)) && (words || code || pending)) {
      const unitIn = got.quantity ? (got.quantity.replace(/[\d.,\s]+/, '').trim().match(/^\p{L}[\p{L}.]{0,8}$/u) || [''])[0] : '';
      const line = { description: (pending ? pending + ' ' : '') + (words || code), code: words ? code : '', quantity: qty ? qty.value : 1, unit: (got.unit || unitIn || '').trim(), rate: rate ? rate.value : null, discount: disc ? got.discount.trim() : '', tax: tax ? tax.value : null, amount: amount ? amount.value : null, page: row.page + 1, ...(Object.keys(odd).length ? { more: odd } : {}) };
      if (line.rate === null && line.amount !== null) line.rate = line.quantity ? round2(line.amount / line.quantity) : line.amount;
      if (line.amount === null) line.amount = round2(line.quantity * line.rate);
      lines.push(line); where.lines.push(union(pendingBox && pendingBox.page === row.page ? pendingBox : null, rowBox(row))); used.add(key(row)); pending = ''; pendingBox = null; lastPage = row.page;
    } else if (words && !qty && !rate && !amount && Object.keys(got).every((k) => k === 'description' || k === 'code')) {
      // Words with no numbers: the rest of a long description, or a description written above its numbers.
      const prev = lines[lines.length - 1], before = all[i - 1];
      if (row.page !== lastPage && !lines.length) continue;
      if (prev && before && used.has(key(before)) && before.page === row.page && row.y - before.y < row.size * 3.2) { prev.description += ' ' + words; where.lines[lines.length - 1] = union(where.lines[lines.length - 1], rowBox(row)); used.add(key(row)); }
      else if (row.page === lastPage || lines.length) { pending = words; pendingBox = rowBox(row); used.add(key(row)); }
    }
  }
  // No headed table: take rows that end in money, between the top and the sums, if they look like lines.
  if (!lines.length) {
    const firstSum = all.findIndex((row) => row.cells.some((c) => summaryKind(c.text)));
    const body = all.slice(0, firstSum < 0 ? all.length : firstSum).filter((row) => row.cells.length >= 2 && !L.kind.test(row.cells[0].text));
    const loose = [];
    for (const row of body) {
      const last = row.cells[row.cells.length - 1], first = row.cells[0];
      const tail = money(numbersIn(last.text, style, true));
      if (!tail.length || !/[.,]\d{2}\)?$/.test(last.text.replace(/[^\d.,)]/g, '')) || !/\p{L}{2}/u.test(first.text) || parseDate(textOf(row)) || L.number.test(first.text) || L.due.test(first.text) || L.po.test(first.text)) continue;
      const mid = row.cells.slice(1, -1).flatMap((c) => money(numbersIn(c.text, style, true))), amount = tail[tail.length - 1].value;
      const q = mid.length >= 2 ? mid[0].value : mid.length === 1 && Number.isInteger(mid[0].value) && mid[0].value < 1000 ? mid[0].value : 1, rate = mid.length >= 2 ? mid[mid.length - 1].value : q ? round2(amount / q) : amount;
      loose.push({ row, line: { description: first.text + row.cells.slice(1, -1).filter((c) => !numbersIn(c.text, style).length).map((c) => ' ' + c.text).join(''), code: '', quantity: q, unit: '', rate, discount: '', tax: null, amount, page: row.page + 1 } });
    }
    if (loose.length) { for (const { row, line } of loose) { lines.push(line); where.lines.push(rowBox(row)); used.add(key(row)); } flags.lines = 'guess'; }
  }

  // ---- Sums ----
  // A row of the tax table is not something that was bought.
  if (lines.some((l) => /\p{L}{2}/u.test(l.description) && summaryKind(l.description) !== 'tax')) for (let k = lines.length - 1; k >= 0; k--) { const d = String(lines[k].description || ''); if (/^(?:steuerbasisbetrag|umsatzsteuerbefreit|iban)|^(?:umsatzsteuer|mehrwertsteuer|ust|mwst|vat|tva|iva|btw|gst|sales tax)\b[^\p{L}]*\p{L}{0,2}[^\p{L}]*$/iu.test(d) || d && !/\p{L}{2}/u.test(d) && /[€$£%]/.test(d)) { lines.splice(k, 1); where.lines.splice(k, 1); } }
  const found = { subtotal: [], total: [], tax: [], discount: [], shipping: [], paid: [], balance: [] };
  for (let i = 0; i < all.length; i++) {
    const row = all[i];
    if (used.has(key(row))) continue;
    row.cells.forEach((cell, c) => {
      const kind = summaryKind(cell.text);
      // "VAT %" with no number is the heading of a column of rates.
      if (!kind || kind === 'tax' && /^[^\d]*%\s*\]?$/.test(cell.text)) return;
      const own = numbersIn(cell.text, style, true), rate = own.find((n) => n.percent);
      // The amount is to the right, up to the next label; failing that, in the label's own cell; failing that, straight below.
      let value = null, box = null;
      for (let k = c + 1; k < row.cells.length; k++) { if (summaryKind(row.cells[k].text)) break; const got = money(numbersIn(row.cells[k].text, style, true)).pop(); if (got) { value = got; box = boxOf(row, row.cells[k]); } }
      if (!value) { value = money(own).pop(); box = boxOf(row, cell); }
      if (!value) for (let d = 1; d <= 2 && !value; d++) { const below = all[i + d]; if (!below || below.page !== row.page) break; for (const b of below.cells.filter((x) => anchor(x, cell) < slack(row) * 0.6)) { const under = /\p{L}{4}/u.test(b.text) ? null : money(numbersIn(b.text, style, true)).pop(); if (under) { value = under; box = boxOf(below, b); break; } } }
      const rightRate = rate || row.cells.slice(c + 1).flatMap((x) => numbersIn(x.text, style)).find((n) => n.percent);
      if (value) found[kind].push({ value: Math.abs(value.value) === 0 ? 0 : value.value, rate: rightRate ? rightRate.value : null, at: i, box });
    });
  }
  // Each sum keeps the place it was read from.
  const pick = (k, how, sign = (v) => v) => { if (!found[k].length) return null; const e = how(found[k]); where[k] = e.box; return sign(e.value); };
  fields.subtotal = pick('subtotal', (l) => l[l.length - 1]);
  fields.discount = pick('discount', (l) => l[0], Math.abs);
  fields.shipping = pick('shipping', (l) => l[0]);
  fields.paid = pick('paid', (l) => l[l.length - 1], Math.abs);
  fields.total = pick('total', (l) => l.reduce((a, b) => b.value > a.value ? b : a));
  fields.balance = pick('balance', (l) => l[l.length - 1]);
  if (fields.total === null && fields.balance !== null) { fields.total = round2(fields.balance + (fields.paid || 0)); }
  const lineSum = lines.length ? round2(lines.reduce((s, l) => s + (l.amount || 0), 0)) : null;
  if (found.tax.length) {
    // Each rate, and then their sum: the sum is the tax, not twice as much.
    if (found.tax.length > 1) { const every = found.tax.reduce((n, t) => n + t.value, 0), whole_ = [...found.tax].reverse().find((t) => t.value && near(t.value * 2, every, 0.03)); if (whole_) found.tax = [whole_]; }
    const sum = round2(found.tax.reduce((s, t) => s + t.value, 0)), base = fields.subtotal ?? lineSum;
    const need = fields.total !== null && base !== null ? round2(fields.total - base - (fields.shipping || 0) + (fields.discount || 0)) : null;
    const one = need !== null ? found.tax.find((t) => near(t.value, need, 0.02)) : null;
    fields.tax = need === null || near(sum, need, 0.02) ? sum : one ? one.value : found.tax[0].value;
    where.tax = fields.tax === sum ? found.tax.map((t) => t.box).reduce(union, null) : (one || found.tax[0]).box;
    const rates = [...new Set(found.tax.map((t) => t.rate).filter((r) => r !== null))];
    fields.taxRate = rates.length === 1 ? rates[0] : rates.length > 1 && near(sum, fields.tax) ? round2(rates.reduce((a, b) => a + b, 0)) : null;
  }

  // The table of taxes settles it: "129.37  7 %  9.06" and "64.40  19 %  12.24" are what is taxed, the rate and the tax,
  // and when they add up to the total there is nothing left to guess.
  if (fields.total !== null && !(fields.tax !== null && fields.subtotal !== null && near(fields.subtotal - (fields.discount || 0) + (fields.shipping || 0) + fields.tax, fields.total, 0.021))) {
    const parts = [];
    for (const row of all) {
      if (used.has(key(row))) continue;
      const got = row.cells.flatMap((c) => numbersIn(c.text, style, true).map((n) => ({ ...n, cell: c }))), sums = got.filter((n) => !n.percent);
      let hit = null;
      for (const rate of got.filter((n) => n.value > 0 && n.value <= 30)) for (let i = 0; i < sums.length && !hit; i++) for (let k = i + 1; k < sums.length && !hit; k++) if (sums[i] !== rate && sums[k] !== rate && sums[i].value && near(sums[k].value, sums[i].value * rate.value / 100, 0.011)) hit = { base: sums[i].value, tax: sums[k].value, rate: rate.value, row, cell: sums[k].cell };
      if (hit && !parts.some((p) => p.base === hit.base && p.rate === hit.rate)) parts.push(hit);
    }
    const base = round2(parts.reduce((n, p) => n + p.base, 0)), tax = round2(parts.reduce((n, p) => n + p.tax, 0));
    if (parts.length && near(base + tax, fields.total, 0.021)) {
      fields.tax = tax; where.tax = parts.map((p) => boxOf(p.row, p.cell)).reduce(union, null); fields.taxRate = parts.length === 1 ? parts[0].rate : null;
      if (fields.subtotal === null || !near(fields.subtotal - (fields.discount || 0) + (fields.shipping || 0) + tax, fields.total, 0.021)) fields.subtotal = base;
    }
  }

  if (found.subtotal.length > 1 && fields.total !== null) { const fit = found.subtotal.find((c) => near(c.value + (fields.tax || 0) + (fields.shipping || 0) - (fields.discount || 0), fields.total, 0.021)); if (fit) { fields.subtotal = fit.value; where.subtotal = fit.box; } }
  // ---- Do the sums agree? ----
  const tol = (n) => 0.011 * Math.max(1, n);
  if (lines.length) {
    const bad = lines.filter((l) => l.rate !== null && l.amount !== null && !near(l.quantity * l.rate, l.amount, 0.011 + Math.abs(l.amount) * 0.0005) && !l.discount).length;
    const base = fields.subtotal ?? (fields.total !== null ? round2(fields.total - (fields.tax || 0) - (fields.shipping || 0) + (fields.discount || 0)) : null);
    let added = null;
    if (base !== null) {
      const gross = fields.total !== null && near(lineSum, fields.total, tol(lines.length));
      added = near(lineSum, base, tol(lines.length)) || gross || (fields.discount !== null && near(lineSum - fields.discount, base, tol(lines.length)));
      checks.push({ id: 'lines', ok: added, text: added ? 'The lines add up' : 'The lines add up to ' + lineSum.toFixed(2) + ', the paper says ' + (fields.total !== null && Math.abs(lineSum - fields.total) < Math.abs(lineSum - base) ? fields.total : base).toFixed(2) });
    }
    // A line that is not quantity times price is normal when it carries a discount or tax; it only matters if the lines don't add up either.
    if (bad && !added) checks.push({ id: 'rows', ok: false, text: bad + (bad === 1 ? ' line does' : ' lines do') + ' not equal quantity times price' });
  }
  if (fields.subtotal === null && lineSum !== null && (fields.total === null || lineSum <= fields.total + 0.011)) { fields.subtotal = lineSum; flags.subtotal = 'worked out'; }
  if (fields.total !== null && fields.subtotal !== null) {
    const rest = round2(fields.total - fields.subtotal - (fields.shipping || 0) + (fields.discount || 0));
    if (fields.tax === null) {
      if (near(rest, 0, 0.011)) fields.tax = null;
      else if (rest > 0 && rest < fields.subtotal * 0.5) { fields.tax = rest; flags.tax = 'worked out'; }
    }
    const ok = near(fields.subtotal - (fields.discount || 0) + (fields.shipping || 0) + (fields.tax || 0), fields.total, 0.021) || (fields.tax !== null && near(fields.subtotal, fields.total, 0.021));
    checks.push({ id: 'sum', ok, text: ok ? 'Subtotal, tax and total agree' : 'Subtotal, tax and total do not agree' });
    if (fields.tax && fields.taxRate === null && fields.subtotal > 0) { const r = fields.tax / (fields.subtotal - (fields.discount || 0)) * 100, snap = Math.round(r * 4) / 4; if (Math.abs(r - snap) < 0.06 && snap > 0 && snap <= 40) { fields.taxRate = snap; flags.taxRate = 'worked out'; } }
  } else if (fields.total === null && fields.subtotal !== null) { fields.total = round2(fields.subtotal - (fields.discount || 0) + (fields.shipping || 0) + (fields.tax || 0)); flags.total = 'worked out'; }
  if (fields.balance === null && fields.total !== null && fields.paid !== null) fields.balance = round2(fields.total - fields.paid);

  // ---- Number, dates, order number ----
  const candidates = (i, c, match) => {
    const row = all[i], cell = row.cells[c], out = [];
    const rest = cell.text.slice(match.index + match[0].length).replace(/^[\s:#.\-–]+/, '');
    if (rest) out.push({ text: rest, box: boxOf(row, cell) });
    for (let k = c + 1; k < row.cells.length; k++) out.push({ text: row.cells[k].text, box: boxOf(row, row.cells[k]) });
    for (let d = 1; d <= 2; d++) { const below = all[i + d]; if (!below || below.page !== row.page) break; for (const b of below.cells) if (anchor(b, cell) < slack(row) * 0.6) out.push({ text: b.text, box: boxOf(below, b) }); }
    return out;
  };
  // The first value a label leads to, and the place it was read from (kept in `where` under `name`).
  const seek = (re, test, { skip, name } = {}) => {
    for (let i = 0; i < all.length; i++) for (let c = 0; c < all[i].cells.length; c++) {
      const cell = all[i].cells[c], m = re.exec(cell.text);
      if (!m || (skip && skip(cell.text, m, all[i]))) continue;
      for (const cand of candidates(i, c, m)) { const got = test(cand.text); if (got) { if (name) where[name] = cand.box; return got; } }
    }
    return null;
  };
  const placeOf = (text) => { for (const row of all) for (const cell of row.cells) if (text && cell.text.includes(text)) return boxOf(row, cell); return null; };
  const token = (text) => { const t = String(text).replace(/^[#:\s]+/, ''); if (parseDate(t) && parseDate(t).index === 0) return null; const m = /^(?:[A-Z]{1,3} )?[A-Z0-9][\w\-/.]*\d[\w\-/]*|^\d+/i.exec(t); return m && m[0].length <= 30 ? m[0].replace(/[.]+$/, '') : null; };
  const loose = (L.numberLoose.exec(whole) || [])[1] || '';
  fields.number = seek(L.number, token, { name: 'number' }) || (loose && !(parseDate(loose)?.index === 0) ? (where.number = placeOf(loose), loose) : '') || seek(L.numberBare, token, { name: 'number' }) || seek(L.numberOther, token, { name: 'number' }) || '';
  if (!fields.number) { flags.number = 'missing'; delete where.number; }
  const dated = (text) => parseDate(text, order);
  const notes = [];
  const mainDate = seek(L.date, dated, { name: 'date' }) || seek(L.dateWeak, dated, { name: 'date', skip: (text, m, row) => used.has(key(row)) || L.notInvoiceDate.test(text.slice(0, m.index)) || L.due.test(text.slice(Math.max(0, m.index - 14), m.index + m[0].length + 24)) });
  const dueDate = seek(L.due, dated, { name: 'due' });
  let first = mainDate;
  // "Rechnung Nr. 471102 vom 05.06.2018": the date said with the number beats any other on the page.
  if (fields.number && where.date === undefined || fields.number && !seek(L.date, dated)) { const at = whole.indexOf(fields.number), after = at < 0 ? '' : whole.slice(at + fields.number.length, at + fields.number.length + 40), m = /^[^\n]{0,6}?\s(?:vom|von|from|of|du|del|van|dated|issued at|issued on)\s+(.*)/i.exec(after), d = m && dated(m[1]); if (d) { first = d; where.date = placeOf(fields.number); } }
  if (!first) { for (const row of all.slice(0, 40)) { if (used.has(key(row))) continue; const d = dated(textOf(row)); if (d && !L.due.test(textOf(row))) { first = d; flags.date = 'guess'; where.date = boxOf(row, row.cells.find((c) => dated(c.text)) || row.cells[0]); break; } } }
  if (first) fields.date = first.iso; else flags.date = 'missing';
  if (dueDate) fields.due = dueDate.iso;
  // A due date before the invoice date means the day and month were read the wrong way round.
  if (first && dueDate && fields.due < fields.date && (first.other || dueDate.other)) {
    const a = first.other || first.iso, b = dueDate.other || dueDate.iso;
    if (b >= a) { fields.date = a; fields.due = b; notes.push('swapped'); }
  }
  if ((first && first.ambiguous) || (dueDate && dueDate.ambiguous)) { if (!sure && !notes.length) flags.date = flags.date || 'day or month first?'; }
  fields.po = seek(L.po, (text) => { if (/^\s*box\b/i.test(text)) return null; const m = /^[#:\s]*([\w\-/.]*\d[\w\-/]*)/.exec(text); return m ? m[1] : null; }, { name: 'po' }) || '';

  // ---- Who it is from and for ----
  const top = all.filter((row) => row.page === 0 && (tableStart < 0 || row.index < all[tableStart].index || all[tableStart].page > 0));
  const zone = top.length ? top : all.filter((row) => row.page === 0).slice(0, 25);
  const isLabel = (text) => L.number.test(text) || L.date.test(text) || L.due.test(text) || L.po.test(text) || L.dateWeak.test(text) || summaryKind(text) || /^(?:net \d+$|due (?:on|upon) receipt|kunden-?\s?(?:nummer|nr)|customer (?:no|number|id)|betr[aä]ge? in|hinweis|terms|payment terms|currency|page|tel|phone|fax|email|e-mail|web|www|ship\s*to|deliver\s*to|lieferadresse|afleveradres|factuuradres|(?:delivery|shipping|billing|invoice)\s*address|nip|adres)\b/i.test(text);
  const column = (i, c, name) => {
    const row = zone[i], cell = row.cells[c], out = [], boxes = [];
    if (name) { out.push(name); boxes.push(boxOf(row, cell)); }
    let prevY = row.y;
    for (let d = i + 1; d < zone.length && out.length < 6; d++) {
      const below = zone[d];
      if (below.y - prevY > below.size * 3.4) break;
      let b = below.cells.find((x) => Math.abs(x.x - cell.x) < slack(row) * 0.5);
      if (!b) { if (out.length) break; continue; }
      // A block set out as "Number: 471", "Name: Pine Co": the numbers are passed over, the name and address are taken without their labels.
      const said = /^(?:(?:globale\s*)?nummer|gln|kunden-?\s*nr\.?|lief(?:eranten)?-?\s*nr\.?|(?:customer|supplier|account)\s*(?:no|number|id)\.?|id)(?![\p{L}])/iu.test(b.text), named = /^(?:name|firma|company|anschrift|address|adresse)\s*:\s*(.*)$/iu.exec(b.text);
      if (said && !out.length) { prevY = below.y; continue; }
      if (named) { const next = below.cells[below.cells.indexOf(b) + 1]; if (named[1]) b = { ...b, text: named[1] }; else if (next) b = next; else { prevY = below.y; continue; } }
      if (isLabel(b.text) || L.buyer.test(b.text) && b.text.length < 30) { if (out.length) break; prevY = below.y; continue; }
      out.push(b.text); boxes.push(boxOf(below, b)); prevY = below.y;
    }
    out.boxes = boxes;
    return out;
  };
  let buyerCell = null;
  const inBuyer = (row, cell) => buyerCell && buyerCell.texts.includes(cell.text);
  outer: for (let i = 0; i < zone.length; i++) for (let c = 0; c < zone[i].cells.length; c++) {
    const cell = zone[i].cells[c], m = L.buyer.exec(cell.text);
    if (!m || (/^to\s*:?\s*/i.test(m[0]) && !/^to\s*:?\s*$/i.test(cell.text) && !/^to\s*:/i.test(cell.text))) continue;
    const rest = cell.text.slice(m[0].length).trim(), beside = zone[i].cells[c + 1];
    // The name can sit beside the label ("Customer:  Pine Co") with the address under the name.
    const side = !rest && beside && /\p{L}{2}/u.test(beside.text) && !isLabel(beside.text) && !L.buyer.test(beside.text) && !parseDate(beside.text);
    if (/^\/|^(?:number|no|nr|id|ref|reference|account|code)\b/i.test(rest)) continue;   // "Client/Matter: 2210", "Customer number: 850"
    if (rest && !/\p{L}{2}/u.test(rest)) continue;   // "Customer: 2" is their number, not their name
    const got = side ? column(i, c + 1, beside.text) : column(i, c, rest && !isLabel(rest) ? rest : '');
    if (got.length) { fields.buyer = got[0]; where.buyer = got.boxes[0]; fields.buyerAddress = got.slice(1).filter((t) => !L.taxId.test(t) && !L.email.test(t)).join(', '); buyerCell = { x: cell.x, from: zone[i].y, to: zone[i].y + (got.length + 1) * zone[i].size * 2.2, texts: got }; break outer; }
  }
  // A delivery address is neither who pays nor who sells.
  const shipped = new Set();
  for (let i = 0; i < zone.length; i++) zone[i].cells.forEach((cell, c) => { if (L.shipTo.test(cell.text.trim())) for (const t of column(i, c, '')) shipped.add(t); });
  const nameLike = (t) => /\p{L}{2}/u.test(t) && !/^\d/.test(t) && t.length <= 70 && !isLabel(t) && !L.kind.test(t.trim()) && !/^(?:tax\s+)?(?:invoice|receipt|rechnung|facture|factura|fattura|factuur|faktura|kopie|copy)(?![\p{L}])/iu.test(t.trim()) && !L.buyer.test(t) && !L.shipTo.test(t) && !parseDate(t) && !L.email.test(t) && !/^(?:www\.|https?:)/i.test(t) && !/^\+?[\d\s()./-]{7,}$/.test(t)
    // A bare heading word or a code is not a name.
    && !/^(?:order|klant|kunde|client|customer|account|reference|ref|code|provider|artikel|item|guest|hotel details|(?:vat|tax|customer|client|account|order)\s*(?:no|number|id)|kunden ?nummer|.{0,20}nummer|rechnungs-?\s?korrektur|gutschrift|avoir)\.?\s*:?$/i.test(t.trim()) && !/https?:|www\.|\+?\d{2,}(?:[ ./-]?\d{2,}){3,}/.test(t) && !(/\d/.test(t) && !/\s/.test(t.trim()));
  let seller = '', how = '';
  const take = (row, cell, text, kind) => { seller = text; how = kind; where.seller = boxOf(row, cell); };
  for (let i = 0; i < zone.length && !seller; i++) for (let c = 0; c < zone[i].cells.length && !seller; c++) {
    const cell = zone[i].cells[c], m = L.seller.exec(cell.text);
    if (!m) continue;
    const rest = cell.text.slice(m[0].length).trim(), got = column(i, c, rest);
    seller = got[0] || ''; where.seller = got.boxes[0]; how = 'label';
    // A look that prints the name elsewhere leaves the address first under From: that is not a name.
    if (/^\d/.test(seller) || !/\p{L}{2}/u.test(seller)) { seller = ''; delete where.seller; }
  }
  // The small sender line over a letter's address window: "Firm AG - Street 4 - 12345 Town". The address under it is the customer's.
  let sender = null;
  for (let i = 0; i < Math.min(zone.length, 10) && !sender; i++) zone[i].cells.forEach((cell, c) => {
    const parts = cell.text.split(/\s+[-–—·|•]\s+|\s*[|•·]\s*/).map((t) => t.trim()).filter(Boolean);
    if (!sender && parts.length >= 3 && nameLike(parts[0]) && !/\d/.test(parts[0]) && parts.slice(1).some((t) => /\d/.test(t))) sender = { i, c, name: parts[0] };
  });
  if (!seller && sender) take(zone[sender.i], zone[sender.i].cells[sender.c], sender.name, 'sender');
  if (sender && !fields.buyer) {
    const got = column(sender.i, sender.c, '').map((t, k, list) => ({ t, box: list.boxes[k] })).filter((x) => !shipped.has(x.t));
    if (got.length && nameLike(got[0].t)) { fields.buyer = got[0].t; where.buyer = got[0].box; fields.buyerAddress = got.slice(1).map((x) => x.t).filter((t) => !L.taxId.test(t) && !L.email.test(t)).join(', '); buyerCell = { x: zone[sender.i].cells[sender.c].x, texts: got.map((x) => x.t) }; flags.buyer = 'guess'; }
  }
  const pool = zone.slice(0, 18).flatMap((row) => row.cells.filter((cell) => nameLike(cell.text) && !inBuyer(row, cell) && !shipped.has(cell.text)).map((cell) => ({ cell, row })));
  if (!seller) {
    const sizes = zone.map((r) => r.size).sort((a, b) => a - b), usual = sizes[sizes.length >> 1] || 10;
    const firm = pool.filter((p) => p.row.index < 12).find((p) => L.company.test(p.cell.text)), big = [...pool].filter((p) => p.row.size > usual * 1.25).sort((a, b) => b.row.size - a.row.size)[0];
    const chosen = firm || big;
    if (chosen) take(chosen.row, chosen.cell, chosen.cell.text, firm ? 'firm' : 'big');
  }
  // The legal line at the foot of the page names the firm: "Pine SAS au capital de…", or the name just above "Registered office…".
  if (!seller) {
    const foot = [0, pages.length - 1].filter((n, k, list) => list.indexOf(n) === k).flatMap((n) => all.filter((r) => r.page === n).slice(-14));
    outer: for (let k = 0; k < foot.length; k++) for (const cell of foot[k].cells) {
      if (!L.legal.test(cell.text)) continue;
      const lead = /^(.{2,60}?)\s+(?:au\s+capital|share\s+capital)/iu.exec(cell.text) || /^(?:regd\.?\s*office|registered\s*office)\s*:\s*([^,]{2,60}?(?:limited|ltd\.?|gmbh|inc\.?|llc|s\.?a\.?s?|b\.?v\.?|ag|plc|pvt\.?\s*ltd\.?))\s*,/iu.exec(cell.text);
      if (lead && nameLike(lead[1])) { take(foot[k], cell, lead[1].trim(), 'foot'); break outer; }
      for (let up = 1; up <= 2 && k - up >= 0; up++) {
        const above = foot[k - up];
        if (above.page !== foot[k].page) break;
        const name = above.cells.find((x) => nameLike(x.text) && !/\d/.test(x.text) && x.text.split(/\s+/).length <= 5 && !/[.!?]$/.test(x.text) && !L.legal.test(x.text) && (L.company.test(x.text) || /^[\p{Lu}\s&.'’-]+$/u.test(x.text.trim())));
        if (name) { take(above, name, name.text, 'foot'); break outer; }
      }
    }
  }
  // Address blocks at the top: a name with lines under it, one of them with a number (a street, a postcode).
  // How far apart the lines of one paragraph are here; a wider gap starts another block.
  const gaps = zone.flatMap((r, i) => r.cells.map((c) => { const next = zone.slice(i + 1, i + 4).find((n) => n.cells.some((x) => Math.abs(x.x - c.x) < 3)); return next ? (next.y - r.y) / r.size : 0; })).filter((g) => g > 0.9).sort((a, b) => a - b), leading = gaps[Math.floor(gaps.length * 0.25)] || 1.2;
  const blocks = [], claimed = new Set(), height = (cell, row) => (cell.y1 ?? row.y + row.size * 0.3) - (cell.y0 ?? row.y - row.size);
  for (let i = 0; i < zone.length; i++) for (const cell of zone[i].cells) {
    if (claimed.has(cell) || !nameLike(cell.text) || inBuyer(zone[i], cell) || shipped.has(cell.text)) continue;
    const h = height(cell, zone[i]), members = [{ row: zone[i], cell }];
    let last = zone[i];
    for (let d = i + 1; d < zone.length && members.length < 7; d++) {
      const r = zone[d];
      if (r.y - last.y > Math.min(Math.max(h * 0.8, r.size) * 2.6, r.size * leading * 1.8)) break;
      const b = r.cells.find((x) => Math.abs(x.x - cell.x) < Math.max(3, h * 0.6) && Math.abs(height(x, r) - h) < h * 0.35);
      if (!b) continue;
      if (isLabel(b.text) || L.buyer.test(b.text) || L.shipTo.test(b.text)) break;
      members.push({ row: r, cell: b }); last = r;
    }
    if (members.length >= 2 && members.slice(1).some((m) => /\d/.test(m.cell.text) && /\p{L}{2}/u.test(m.cell.text))) { members.forEach((m) => claimed.add(m.cell)); blocks.push(members); }
  }
  const words = (t) => new Set(String(t).toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length >= 3));
  const sharesWord = (a, b) => { const x = words(b); return [...words(a)].some((w) => x.has(w)); };
  const ofSeller = (block) => seller && (block.some((m) => m.cell.text === seller || (where.seller && m.row.page === where.seller.page && boxOf(m.row, m.cell).x0 === where.seller.x0 && boxOf(m.row, m.cell).y0 === where.seller.y0)) || sharesWord(block[0].cell.text, seller));
  if (!seller && blocks.length) { const b = blocks[0][0]; take(b.row, b.cell, b.cell.text, 'block'); }
  if (!fields.buyer) {
    const block = blocks.find((b) => !ofSeller(b));
    if (block) { fields.buyer = block[0].cell.text; where.buyer = boxOf(block[0].row, block[0].cell); fields.buyerAddress = block.slice(1).map((m) => m.cell.text).filter((t) => !L.taxId.test(t) && !L.email.test(t)).join(', '); buyerCell = { x: block[0].cell.x, texts: block.map((m) => m.cell.text) }; flags.buyer = 'guess'; }
  }
  if (!seller && pool.length) take(pool[0].row, pool[0].cell, pool[0].cell.text, 'first');
  if (seller && (how === 'block' || how === 'first')) flags.seller = 'guess';
  // "Attn: Pine Co" names the company; the words in front are only the way of writing to it.
  if (fields.buyer && L.attn.test(fields.buyer) && fields.buyer.replace(L.attn, '').trim()) fields.buyer = fields.buyer.replace(L.attn, '').trim();
  fields.seller = seller.replace(/\s+(?:tax\s+)?(?:invoice|rechnung|facture|factura)$/i, '').replace(/[,;:]+$/, '');
  if (!seller) flags.seller = 'missing';
  // Name and address on one line: "Pine Co, 1500 Mill Rd, Dayton": the name ends where the street number starts.
  for (const who of ['seller', 'buyer']) { const m = /^(.{2,60}?),\s+((?:\d+[\w-]*\s+\p{L}|p\.?\s?o\.?\s?box\s).*)$/iu.exec(fields[who]); if (m) { fields[who] = m[1]; fields[who + 'Address'] = [m[2], fields[who + 'Address']].filter(Boolean).join(', '); } }
  // The seller's address: the lines set under the name, as far as they are an address and not the customer's.
  if (seller && where.seller) {
    const at = zone.findIndex((row) => row.page === where.seller.page && row.cells.some((c) => { const b = boxOf(row, c); return b.x0 === where.seller.x0 && b.y0 === where.seller.y0; }));
    const c = at < 0 ? -1 : zone[at].cells.findIndex((x) => boxOf(zone[at], x).x0 === where.seller.x0);
    if (c >= 0) fields.sellerAddress = column(at, c, seller).slice(1).filter((t) => t !== fields.buyer && !(buyerCell?.texts || []).includes(t) && !L.taxId.test(t) && !L.email.test(t) && !L.kind.test(t.trim()) && !/^(?:www\.|https?:)/i.test(t) && !/^\+?[\d\s()./-]{7,}$/.test(t)).join(', ');
  }
  if (!fields.buyer) flags.buyer = 'missing'; else if (flags.buyer === 'missing') delete flags.buyer;
  for (const row of all) for (const cell of row.cells) {
    const id = L.taxId.exec(cell.text);
    if (id) { const value = id[1].trim().replace(/[\s.]+$/, ''); if (inBuyer(row, cell)) fields.buyerTaxId ||= value; else if (!fields.sellerTaxId) fields.sellerTaxId = value; else if (!fields.buyerTaxId && value !== fields.sellerTaxId && buyerCell && Math.abs(cell.x - buyerCell.x) < slack(row)) fields.buyerTaxId = value; }
    const bank = L.iban.exec(cell.text.toUpperCase());
    if (bank && !fields.iban && ibanOk(bank[1])) { fields.iban = bank[1].replace(/\s/g, ''); where.iban = boxOf(row, cell); }
    const mail = L.email.exec(cell.text);
    if (mail && !fields.email && !inBuyer(row, cell)) fields.email = mail[0];
  }
  const kind = zone.slice(0, 12).flatMap((r) => r.cells).map((c) => c.text.trim()).find((t) => L.kind.test(t) && !/^(page|original|copy)/i.test(t));
  if (kind) fields.kind = /credit|gutschrift|avoir/i.test(kind) ? 'Credit note' : /receipt/i.test(kind) ? 'Receipt' : /quot|estimate|angebot|devis|presupuesto|preventivo|offerte/i.test(kind) ? 'Quote' : /pro\s*forma/i.test(kind) ? 'Proforma' : 'Invoice';

  if (fields.total === null) flags.total = 'missing';
  const failed = checks.filter((c) => !c.ok).length, proved = checks.some((c) => c.ok);
  const status = fields.total === null && !lines.length ? 'empty' : failed || fields.total === null || flags.number || flags.date === 'missing' || flags.lines === 'guess' && !proved ? 'check' : proved ? 'ok' : 'check';
  if (!checks.length && fields.total !== null) checks.push({ id: 'none', ok: false, text: 'Only a total was found, so nothing could be checked against it' });
  for (const k of Object.keys(where)) if (k !== 'lines' && (!where[k] || (k in fields && (fields[k] === '' || fields[k] === null)))) delete where[k];
  return { fields, lines, checks, flags, status, style, order, where, alt: { date: altOf(first, fields.date), due: altOf(dueDate, fields.due) } };
}

// A box from `where` as parts of its page (0 to 1 from the top-left), for drawing over a picture of
// any size. Null when the box or the page's frame is missing or makes no sense.
export function boxOnPage(box, frame) {
  if (!box || !frame) return null;
  const w = frame.x1 - frame.x0, h = frame.y1 - frame.y0;
  if (!(w > 0 && h > 0) || ![box.x0, box.x1, box.y0, box.y1].every(Number.isFinite)) return null;
  const clip = (v) => Math.min(1, Math.max(0, v));
  const left = clip((Math.min(box.x0, box.x1) - frame.x0) / w), right = clip((Math.max(box.x0, box.x1) - frame.x0) / w);
  const top = clip((Math.min(box.y0, box.y1) - frame.y0) / h), bottom = clip((Math.max(box.y0, box.y1) - frame.y0) / h);
  return right > left && bottom > top ? { left, top, width: right - left, height: bottom - top } : null;
}

// The other way to read an ambiguous date (03/04 as 3 April or 4 March), given the one in use.
const altOf = (d, used) => !d || !d.other ? '' : used === d.iso ? d.other : used === d.other ? d.iso : '';

// ---------- Out to a spreadsheet ----------

export const INVOICE_COLUMNS = ['File', 'Type', 'Invoice number', 'Invoice date', 'Due date', 'PO number', 'Seller', 'Seller tax ID', 'Buyer', 'Buyer address', 'Buyer tax ID', 'Currency', 'Subtotal', 'Discount', 'Shipping', 'Tax', 'Tax rate %', 'Total', 'Paid', 'Balance due', 'IBAN', 'Email', 'Checked'];
export const READ_LINE_COLUMNS = ['File', 'Invoice number', 'Line', 'Code', 'Description', 'Quantity', 'Unit', 'Unit price', 'Tax %', 'Amount'];
const blank = (v) => v === null || v === undefined ? '' : v;
const verdict = (r) => r.status === 'ok' ? 'Sums agree' : r.status === 'empty' ? 'Nothing found' : 'Check: ' + ([...r.checks.filter((c) => !c.ok).map((c) => c.text), ...Object.entries(r.flags).map(([k, v]) => k + ' ' + v)].join('; ') || 'not proven');
export const invoiceRow = (r) => { const f = r.fields; return [r.file || '', f.kind, f.number, f.date, f.due, f.po, f.seller, f.sellerTaxId, f.buyer, f.buyerAddress, f.buyerTaxId, f.currency, blank(f.subtotal), blank(f.discount), blank(f.shipping), blank(f.tax), blank(f.taxRate), blank(f.total), blank(f.paid), blank(f.balance), f.iban, f.email, verdict(r)]; };
export const lineRows = (r, more = []) => r.lines.map((l, i) => [r.file || '', r.fields.number, i + 1, l.code || '', l.description, blank(l.quantity), l.unit || '', blank(l.rate), blank(l.tax), blank(l.amount), ...more.map((name) => l.more?.[name] || '')]);
// The columns a bill's own table has that no other bill's need have: "Size", "Batch".
export const lineExtras = (list) => [...new Set(list.flatMap((r) => r.lines.flatMap((l) => Object.keys(l.more || {}))))].slice(0, 20);

// layout 'book': one workbook, an Invoices sheet and a Lines sheet. 'flat': one sheet, a row per line with the invoice beside it.
// 'tabs': one workbook, a sheet per invoice. 'each': a workbook per invoice (returns several).
export function invoiceBooks(list, layout = 'book') {
  const single = (r) => [['Field', 'Value'], ...INVOICE_COLUMNS.map((name, i) => [name, invoiceRow(r)[i]]), [], READ_LINE_COLUMNS.slice(2), ...lineRows(r).map((row) => row.slice(2))];
  const nameOf = (r, i) => (r.fields.number || (r.file || '').replace(/\.[^.]+$/, '') || 'Invoice ' + (i + 1)).replace(/[\\/?*[\]:]/g, '-').slice(0, 28);
  if (layout === 'each') return list.map((r, i) => ({ name: nameOf(r, i) + '.xlsx', sheets: [{ name: 'Invoice', rows: single(r) }] }));
  if (layout === 'tabs') return [{ name: 'invoices.xlsx', sheets: list.map((r, i) => ({ name: nameOf(r, i), rows: single(r) })) }];
  if (layout === 'flat') {
    const keep = INVOICE_COLUMNS.slice(0, -1), rows = [[...keep, ...READ_LINE_COLUMNS.slice(2), 'Checked']];
    for (const r of list) { const head = invoiceRow(r), body = lineRows(r); for (const line of body.length ? body : [Array(READ_LINE_COLUMNS.length).fill('')]) rows.push([...head.slice(0, -1), ...line.slice(2), head[head.length - 1]]); }
    return [{ name: 'invoices.xlsx', sheets: [{ name: 'Invoice lines', rows }] }];
  }
  return [{ name: 'invoices.xlsx', sheets: [{ name: 'Invoices', rows: [INVOICE_COLUMNS, ...list.map(invoiceRow)] }, { name: 'Lines', rows: [READ_LINE_COLUMNS, ...list.flatMap((r) => lineRows(r))] }] }];
}

// ---------- Files an accounting package imports ----------
// Supplier invoices as the CSV that Xero's "Import bills" and QuickBooks Online's "Import bills" take.
// Xero's headings are its template's, in its order, and must not be renamed; QuickBooks lets the person
// match columns by hand, so its headings are the field names its import screen shows.
// Xero's optional Total is left empty: Xero adds the bill up itself, and a figure that differed by a cent from its sum is a risk with no gain.
export const ACCOUNTING = [['xero', 'Xero bills'], ['quickbooks', 'QuickBooks bills']];
export const XERO_BILL_COLUMNS = ['*ContactName', 'EmailAddress', 'POAddressLine1', 'POAddressLine2', 'POAddressLine3', 'POAddressLine4', 'POCity', 'PORegion', 'POPostalCode', 'POCountry', '*InvoiceNumber', '*InvoiceDate', '*DueDate', 'Total', 'InventoryItemCode', 'Description', '*Quantity', '*UnitAmount', '*AccountCode', '*TaxType', 'TaxAmount', 'TrackingName1', 'TrackingOption1', 'TrackingName2', 'TrackingOption2', 'Currency'];
export const quickbooksBillColumns = (vendor = 'Supplier') => ['Bill no.', vendor, 'Bill Date', 'Due Date', 'Account', 'Line Description', 'Line Amount', 'Line Tax Code', 'Line Tax Amount', 'Currency'];
const ACCOUNTING_LIMITS = { xero: { lines: 500, bills: Infinity }, quickbooks: { lines: 1000, bills: 100 } };

// What one bill is made of, every amount before tax: its lines when they add up to the amount before tax,
// else one line for the whole bill; shipping as a line; a discount as a line below zero, or (where the
// package takes no line below zero) taken off a single line. Tax is the paper's, shared over the lines.
// Whether a package that multiplies quantity by price itself lands on the paper's amount: the price has at
// most four decimals (what the packages keep), and the product is not on a half cent, where rounding rules differ.
function timesTo(q, r, a) {
  if (Math.abs(r * 1e4 - Math.round(r * 1e4)) > 1e-6 || Math.abs(q * 1e4 - Math.round(q * 1e4)) > 1e-6) return false;
  const hundred = Math.round(q * r * 1e8) / 1e6, part = Math.abs(hundred) % 1;
  return Math.abs(part - 0.5) > 1e-4 && Math.round(hundred) === Math.round(a * 100);
}
export function billItems(result, { negative = true } = {}) {
  const v = (x) => x === null || x === undefined || x === '' || !Number.isFinite(Number(x)) ? null : Number(x);
  const f = result.fields, total = v(f.total), tax = v(f.tax) || 0, ship = v(f.shipping) || 0, disc = v(f.discount) || 0;
  if (total === null) return null;
  // The amount before tax, shipping and discount, worked back from the total, which is what is owed: a paper
  // whose own sums are a cent apart still gives a bill of exactly its total.
  const net = round2(total - tax - ship + disc);
  const lines = result.lines.filter((l) => v(l.amount) !== null), sum = round2(lines.reduce((n, l) => n + v(l.amount), 0));
  const whole = !lines.length || !near(sum, net, 0.011 * Math.max(1, lines.length)) || (disc && !negative) || lines.some((l) => !negative && v(l.amount) < 0);
  const label = 'Invoice ' + (f.number || '');
  let items = whole ? [{ description: label.trim(), quantity: 1, unit: disc && !negative ? round2(net - disc) : net, amount: disc && !negative ? round2(net - disc) : net, rate: v(f.taxRate) }]
    : lines.map((l) => { const q = v(l.quantity), r = v(l.rate), a = v(l.amount), fits = q !== null && r !== null && q !== 0 && timesTo(q, r, a); return { description: String(l.description || label).replace(/\s*\n\s*/g, ' ').slice(0, 4000), quantity: fits ? q : 1, unit: fits ? r : a, amount: a, rate: v(l.tax) ?? v(f.taxRate) }; });
  if (!whole) { const off = round2(net - sum); if (off) items[items.length - 1] = { ...items[items.length - 1], quantity: 1, unit: round2(items[items.length - 1].amount + off), amount: round2(items[items.length - 1].amount + off) }; }
  if (ship) items.push({ description: 'Shipping', quantity: 1, unit: ship, amount: ship, rate: v(f.taxRate) });
  if (disc && negative) items.push({ description: 'Discount', quantity: 1, unit: -disc, amount: -disc, rate: v(f.taxRate) });
  // Tax per line: by its own rate where one is known, and the cents that are left go on the largest line, so the bill's tax is the paper's.
  // A paper that shows no tax gets a tax of 0 on every line, so the package does not add its own on top of the total.
  {
    const known = items.every((i) => i.rate !== null);
    let parts = known ? items.map((i) => round2(i.amount * i.rate / 100)) : null;
    if (!parts || !near(parts.reduce((n, x) => n + x, 0), tax, 0.011 * items.length + 0.011)) { const base = round2(items.reduce((n, i) => n + Math.max(0, i.amount), 0)); parts = items.map((i) => base > 0 && i.amount > 0 ? round2(tax * i.amount / base) : 0); } // no rate fits: shared by size over the lines above zero
    const off = round2(tax - parts.reduce((n, x) => n + x, 0));
    if (off) { let big = 0; items.forEach((i, k) => { if (Math.abs(i.amount) > Math.abs(items[big].amount)) big = k; }); parts[big] = round2(parts[big] + off); }
    items = items.map((i, k) => ({ ...i, tax: parts[k] }));
  }
  return items;
}

// `options`: account (Xero: the account's code; QuickBooks: its name), tax (the tax rate's name there),
// dates 'dmy' or 'mdy' (as the package is set), vendor (QuickBooks calls a supplier a vendor in the US).
// Gives { files: [{ name, rows }], bills, lines, left: [{ file, number, why }], gross (amounts hold their tax),
// mixed (bills with more than one tax rate: one tax name was typed, so those lines need a look),
// untaxed (bills whose paper shows no tax: written with a tax of 0) }.
export function accountingFiles(list, target = 'xero', options = {}) {
  const xero = target !== 'quickbooks', limit = ACCOUNTING_LIMITS[xero ? 'xero' : 'quickbooks'];
  const day = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || ''); return !m ? '' : options.dates === 'mdy' ? m[2] + '/' + m[3] + '/' + m[1] : m[3] + '/' + m[2] + '/' + m[1]; };
  const account = String(options.account ?? '').trim(), taxName = String(options.tax ?? '').trim();
  const head = xero ? XERO_BILL_COLUMNS : quickbooksBillColumns(options.vendor || (options.dates === 'mdy' ? 'Vendor' : 'Supplier'));
  const money = (n) => n === null || n === undefined ? '' : (Math.round(n * 100) / 100).toFixed(2);
  // QuickBooks with no tax code (a US book, where tax paid is part of the cost): amounts with their tax in them.
  const gross = !xero && !taxName;
  // Words come from other people's invoices and the file may be opened in a spreadsheet first, where a cell
  // that starts with = + - or @ is run as a formula: such a start is taken off, and line breaks become spaces.
  const safe = (t) => String(t ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/^[\s=+\-@]+/, '').trim();
  const left = [], bills = [], seen = new Map();
  let mixed = 0, untaxed = 0;
  for (const r of list) {
    if (!r || !r.fields || r.problem || r.status === 'empty') { left.push({ file: r?.file || '', number: '', why: 'not read as an invoice' }); continue; }
    const f = r.fields, out = (why) => left.push({ file: r.file || '', number: f.number || '', why });
    if (f.kind === 'Credit note') { out('a credit note'); continue; }
    if (f.kind && f.kind !== 'Invoice') { out('not an invoice'); continue; }
    const seller = safe(f.seller), number = safe(f.number);
    if (!seller) { out('no supplier name'); continue; }
    if (!number) { out('no invoice number'); continue; }
    if (!day(f.date)) { out('no date'); continue; }
    const items = billItems(r, { negative: xero });
    if (!items) { out('no total'); continue; }
    if (Number(f.total) < 0) { out('a total below zero'); continue; }
    // Both packages make one bill of the rows that share a number, so two suppliers' bills with the same number
    // would be merged: the second goes into a file of its own round.
    // The same supplier's same number is the same invoice read twice: it goes in once.
    const key = number.toLowerCase(), earlier = seen.get(key) || [], round = earlier.length;
    if (earlier.some((e) => sameInvoice(e, f))) { out('the same invoice twice'); continue; }
    seen.set(key, [...earlier, f]);
    const rows = items.map((i) => xero
      ? [seller, safe(f.email), '', '', '', '', '', '', '', '', number, day(f.date), day(f.due) || day(f.date), '', '', safe(i.description) || 'Invoice ' + number, String(i.quantity), String(i.unit), account, taxName, money(i.tax), '', '', '', '', safe(f.currency)]
      : [number, seller, day(f.date), day(f.due) || day(f.date), account, safe(i.description) || 'Invoice ' + number, money(gross ? i.amount + i.tax : i.amount), taxName, gross ? '' : money(i.tax), safe(f.currency)]);
    if (new Set(items.map((i) => i.rate).filter((x) => x !== null)).size > 1) mixed++;
    if (f.tax === null || f.tax === undefined || f.tax === '') untaxed++;
    bills.push(Object.assign(rows, { round }));
  }
  // Each package asks for files of a limited size; a bill is never cut in two.
  const files = [];
  let rows = [], count = 0;
  const close = () => { if (rows.length) files.push(rows); rows = []; count = 0; };
  for (let round = 0; bills.some((b) => b.round === round); round++) {
    for (const b of bills.filter((x) => x.round === round)) { if (rows.length && (rows.length + b.length > limit.lines || count + 1 > limit.bills)) close(); rows.push(...b); count++; }
    close();
  }
  const base = (xero ? 'xero-bills' : 'quickbooks-bills');
  return { files: files.map((body, i) => ({ name: base + (files.length > 1 ? '-' + (i + 1) : '') + '.csv', rows: [head, ...body] })), bills: bills.length, lines: bills.reduce((n, b) => n + b.length, 0), left, gross, mixed, untaxed };
}

// ---------- The same invoice twice ----------
// One rule for the review list and for adding to a workbook: the same supplier and the same number,
// or, when neither has a number, the same supplier, date and total.
const fold = (v) => String(v ?? '').normalize('NFKC').toLowerCase();
const compact = (v) => fold(v).replace(/[^\p{L}\p{N}]+/gu, '');
const SUFFIX = /(?:\s+(?:inc|llc|ltd|limited|gmbh|ag|sa|sas|sarl|srl|sl|bv|nv|pty|plc|corp|corporation|co|company|oy|ab|kg|ug|pvt|llp|lda|ek|ohg|spa|s\.?p\.?a|kft|as|aps|sp z o ?o))+$/u;
// A supplier's name made comparable: case, accents' composed forms, punctuation and a trailing company form do not count.
export function supplierKey(name) {
  const words = fold(name).replace(/[^\p{L}\p{N}&]+/gu, ' ').replace(/\s+/g, ' ').trim();
  return words.replace(SUFFIX, '').replace(/\s+/g, '') || words.replace(/\s+/g, '');
}
// a, b: { seller, sellerTaxId, iban }. A seller that is undefined is unknown and matches any name.
export function sameSupplier(a, b) {
  const ta = compact(a?.sellerTaxId), tb = compact(b?.sellerTaxId), ia = compact(a?.iban), ib = compact(b?.iban);
  if ((ta && tb && ta !== tb) || (ia && ib && ia !== ib)) return false;
  if ((ta && ta === tb) || (ia && ia === ib)) return true;
  if (a?.seller === undefined || b?.seller === undefined) return true;
  return supplierKey(a.seller) === supplierKey(b.seller);
}
const cash = (v) => { if (v === null || v === undefined || v === '') return null; const n = typeof v === 'number' ? v : amountOf(v); return Number.isFinite(n) ? n : null; };
export function sameInvoice(a, b) {
  if (!a || !b || !sameSupplier(a, b)) return false;
  const na = compact(a.number), nb = compact(b.number);
  if (na || nb) return na === nb;
  const ta = cash(a.total), tb = cash(b.total), da = String(a.date ?? '').trim();
  return !!da && da === String(b.date ?? '').trim() && ta !== null && tb !== null && Math.abs(ta - tb) < 0.005;
}
// For each result, the places of the others in the list that look like the same invoice.
export function findCopies(list) {
  const live = (r) => r && r.fields && !r.problem && r.status !== 'empty';
  return (list || []).map((r, i) => live(r) ? list.map((o, j) => j !== i && live(o) && sameInvoice(r.fields, o.fields) ? j : -1).filter((j) => j >= 0) : []);
}

// Adds new invoices to a workbook made here before (or any sheet whose first row uses these column names, in any order).
// An invoice already in the sheet (same seller and number) is left out and counted.
// `own` are more columns, as { name, of(r) } or a name in `extra`; one the sheet lacks is added at its right end when a bill has something for it.
export function appendToBook(book, list, own = []) {
  own = own.map((o) => typeof o === 'string' ? { name: o, of: (r) => r.extra?.[o] || '' } : o);
  const sheets = (book?.sheets || []).map((s) => ({ name: s.name, rows: s.rows.map((r) => [...r]) }));
  const norm = (v) => String(v ?? '').trim().toLowerCase();
  const find = (columns, must) => sheets.find((s) => { const head = (s.rows[0] || []).map(norm); return must.every((m) => head.includes(norm(m))); });
  let main = find(INVOICE_COLUMNS, ['Invoice number', 'Total']), detail = sheets.find((s) => s !== main && (s.rows[0] || []).map(norm).includes('description') && (s.rows[0] || []).map(norm).includes('invoice number'));
  if (!main) { main = { name: 'Invoices', rows: [[...INVOICE_COLUMNS]] }; sheets.push(main); }
  if (!detail) { detail = { name: 'Lines', rows: [[...READ_LINE_COLUMNS]] }; sheets.push(detail); }
  const more = lineExtras(list), widen = (sheet, name) => { if (!sheet.rows[0].map(norm).includes(norm(name))) sheet.rows[0].push(name); };
  for (const o of own) if (list.some((r) => o.of(r))) widen(main, o.name);
  for (const name of more) widen(detail, name);
  const place = (sheet, names, row) => { const head = sheet.rows[0].map(norm), out = Array(head.length).fill(''); names.forEach((name, i) => { const at = head.indexOf(norm(name)); if (at >= 0) out[at] = row[i]; }); return out; };
  const head = main.rows[0].map(norm), at = (name) => head.indexOf(name), get = (row, name) => at(name) >= 0 ? row[at(name)] : undefined;
  // A sheet with no seller column compares on the number alone, as it always has.
  const seen = main.rows.slice(1).map((row) => ({ number: get(row, 'invoice number') ?? '', seller: at('seller') >= 0 ? String(row[at('seller')] ?? '') : undefined, sellerTaxId: get(row, 'seller tax id'), iban: get(row, 'iban'), date: get(row, 'invoice date'), total: get(row, 'total') }));
  let added = 0, skipped = 0;
  for (const r of list) {
    const mine = at('seller') >= 0 ? r.fields : { ...r.fields, seller: undefined };
    if (seen.some((old) => sameInvoice(mine, old))) { skipped++; continue; }
    seen.push(mine); added++;
    main.rows.push(place(main, [...INVOICE_COLUMNS, ...own.map((o) => o.name)], [...invoiceRow(r), ...own.map((o) => o.of(r))]));
    for (const line of lineRows(r, more)) detail.rows.push(place(detail, [...READ_LINE_COLUMNS, ...more], line));
  }
  return { book: { sheets }, added, skipped };
}

// What was read, as an invoice the maker can open and change. Line tax, item codes and a line's discount
// come along, and prices with tax inside stay that way, so the total comes out as it was printed.
export function toMakerInvoice(result, today = new Date()) {
  const f = result.fields, inv = emptyInvoice(today), d = currencyOf(f.currency).decimals, near = (a, b) => Math.abs(a - b) <= 1.5 / 10 ** d;
  const kinds = { 'Credit note': 'credit', Receipt: 'receipt', Quote: 'quote', Proforma: 'proforma' };
  Object.assign(inv, { kind: kinds[f.kind] || 'invoice', number: f.number || inv.number, date: f.date || inv.date, terms: 'custom', due: f.due || '', po: f.po, currency: f.currency || inv.currency });
  inv.from.name = f.seller; inv.from.address = String(f.sellerAddress || '').replace(/, /g, '\n'); inv.from.taxId = f.sellerTaxId; inv.from.email = f.email;
  inv.to.name = f.buyer; inv.to.address = f.buyerAddress.replace(/, /g, '\n'); inv.to.taxId = f.buyerTaxId;
  if (f.iban) inv.payment = 'IBAN: ' + f.iban;
  inv.extra = [...Object.entries(result.extra || {}), ...(result.others || []).filter((o) => !o.contact).map((o) => [o.name, o.value.slice(0, 120)])].filter(([name, v], i, all) => v && all.findIndex(([n]) => n.toLowerCase() === name.toLowerCase()) === i).slice(0, 6).map(([name, value]) => ({ name, value }));
  const rates = [...new Set(result.lines.map((l) => l.tax).filter((x) => Number.isFinite(x) && x > 0))];
  // Several rates on the lines: each line keeps its own. Otherwise one rate for the whole invoice.
  const several = rates.length > 1 || rates.length === 1 && result.lines.some((l) => l.tax === 0);
  inv.taxes = several ? rates.slice(0, 6).map((rate, i) => ({ id: 't' + (i + 1), name: 'Tax', rate })) : [{ id: 't1', name: 'Tax', rate: f.taxRate ?? rates[0] ?? 0 }];
  inv.lines = result.lines.length ? result.lines.map((l) => {
    const quantity = l.quantity ?? 1, rate = l.rate ?? (l.amount !== null && l.amount !== undefined && quantity ? Math.round(l.amount / quantity * 1e6) / 1e6 : 0);
    const cut = Number.isFinite(l.amount) && l.rate !== null && l.rate !== undefined ? quantity * rate - l.amount : 0;
    return { ...emptyLine(), description: l.description, code: l.code || '', details: Object.entries(l.more || {}).map(([name, v]) => name + ': ' + v).join(', '), quantity, unit: l.unit || '', rate, ...(cut > 1.5 / 10 ** d && l.amount >= 0 ? { discount: Math.round(cut * 10 ** d) / 10 ** d, discountType: 'amount' } : {}), tax: several ? (l.tax > 0 ? 't' + (rates.indexOf(l.tax) + 1) : l.tax === 0 ? 'none' : null) : null };
  }) : [{ ...emptyLine(), description: 'Total as read', quantity: 1, rate: f.subtotal ?? f.total ?? 0 }];
  if (several) inv.settings.showLineTax = true;
  if (inv.lines.some((l) => l.code)) inv.settings.showCode = true;
  if (inv.lines.some((l) => l.unit)) inv.settings.showUnit = true;
  if (inv.lines.some((l) => l.discount)) inv.settings.showLineDiscount = true;
  inv.shipping = f.shipping || 0; inv.discount = f.discount || 0; inv.discountType = 'amount'; inv.paid = f.paid || 0;
  const sum = result.lines.reduce((n, l) => n + (Number.isFinite(l.amount) ? l.amount : 0), 0);
  if (f.tax > 0 && f.total !== null && result.lines.length && near(sum - inv.discount + inv.shipping, f.total) && !near(sum, f.subtotal ?? NaN)) inv.taxMode = 'inclusive';
  return inv;
}

// ---------- Reading a spot a person pointed at ----------

// The words inside a box, given as shares of the page (0 to 1 from the top-left), read line by line.
export function textInSpot(page, spot) {
  const f = page?.frame;
  if (!f || !spot) return '';
  const w = f.x1 - f.x0, h = f.y1 - f.y0, x0 = f.x0 + spot.x0 * w, x1 = f.x0 + spot.x1 * w, y0 = f.y0 + spot.y0 * h, y1 = f.y0 + spot.y1 * h;
  return page.rows.map((row) => row.cells.filter((c) => {
    const top = c.y0 ?? row.y - row.size, bottom = c.y1 ?? row.y + row.size * 0.3, mid = (top + bottom) / 2;
    return mid >= y0 && mid <= y1 && Math.min(c.right, x1) - Math.max(c.x, x0) > Math.min(c.right - c.x, x1 - x0) * 0.4;
  }).map((c) => c.text).join('  ')).filter(Boolean).join('\n');
}
const MONEY_FIELDS = ['subtotal', 'discount', 'shipping', 'tax', 'total', 'paid', 'balance'];
// A field's value out of such words, or null when they don't hold one.
export function valueFromText(key, text, { style = 'en', order = 'dmy' } = {}) {
  text = String(text || '').trim();
  if (!text) return null;
  if (key === 'date' || key === 'due') return parseDate(text, order)?.iso || null;
  if (MONEY_FIELDS.includes(key)) return money(numbersIn(text, style, true)).pop()?.value ?? null;
  if (key === 'currency') return currencyIn(text) || null;
  if (key === 'buyerAddress' || key === 'sellerAddress') return text.split('\n').map((t) => t.trim()).join(', ');
  const first = (key.startsWith('x:') ? text.split('\n').slice(0, 3).join(' ') : text.split('\n')[0]).replace(/^[^:]{2,30}:\s*(?=\S)/, '').trim();
  return first.slice(0, 120) || null;
}

// ---------- One long PDF with many invoices in it ----------

// Where each invoice starts: a page with another invoice number, or one that says it is page 1. Returns lists of page indexes.
export function splitBundle(pages, options = {}) {
  const groups = [];
  let current = '';
  (pages || []).forEach((page, i) => {
    const text = (page?.rows || []).map(textOf).join('\n'), first = /\b(?:page|seite|p[áa]gina|pagina|blad)\s*:?\s*1\s*(?:of|von|de|di|van|sur|\/)\s*\d/i.test(text), later = /\b(?:page|seite|p[áa]gina|pagina|blad)\s*:?\s*(?:[2-9]|\d{2,})\s*(?:of|von|de|di|van|sur|\/)\s*\d/i.test(text);
    const got = readInvoice([page], options), number = got.flags.number ? '' : got.fields.number;
    const starts = !groups.length || first || !later && number && number !== current && (current !== '' || got.fields.total !== null);
    if (starts) { groups.push([i]); current = number; } else { groups[groups.length - 1].push(i); current ||= number; }
  });
  return groups;
}

// After a person corrects a field: do the sums agree now? Changes nothing but checks and status.
export function audit(result) {
  const v = (x) => x === null || x === undefined || x === '' || !Number.isFinite(Number(x)) ? null : Number(x);
  const f = result.fields, lines = result.lines, checks = [], total = v(f.total), subtotal = v(f.subtotal), tax = v(f.tax), ship = v(f.shipping) || 0, disc = v(f.discount) || 0;
  const tol = 0.011 * Math.max(1, lines.length), sum = lines.length ? round2(lines.reduce((n, l) => n + (v(l.amount) || 0), 0)) : null;
  if (lines.length) {
    const bad = lines.filter((l) => v(l.rate) !== null && v(l.amount) !== null && !near(v(l.quantity) * v(l.rate), v(l.amount), 0.011 + Math.abs(v(l.amount)) * 0.0005) && !l.discount).length;
    if (bad) checks.push({ id: 'rows', ok: false, text: bad + (bad === 1 ? ' line does' : ' lines do') + ' not equal quantity times price' });
    const base = subtotal ?? (total !== null ? round2(total - (tax || 0) - ship + disc) : null);
    if (base !== null) { const ok = near(sum, base, tol) || (total !== null && near(sum, total, tol)) || (disc && near(sum - disc, base, tol)); checks.push({ id: 'lines', ok: !!ok, text: ok ? 'The lines add up' : 'The lines add up to ' + sum.toFixed(2) + ', the paper says ' + (total !== null && Math.abs(sum - total) < Math.abs(sum - base) ? total : base).toFixed(2) }); }
  }
  if (total !== null && subtotal !== null) { const ok = near(subtotal - disc + ship + (tax || 0), total, 0.021) || (tax !== null && near(subtotal, total, 0.021)); checks.push({ id: 'sum', ok, text: ok ? 'Subtotal, tax and total agree' : 'Subtotal, tax and total do not agree' }); }
  if (!checks.length && total !== null) checks.push({ id: 'none', ok: false, text: 'Only a total was found, so nothing could be checked against it' });
  const flags = { ...result.flags };
  if (f.number) delete flags.number; else flags.number = 'missing';
  if (f.date) { if (flags.date === 'missing') delete flags.date; } else flags.date = 'missing';
  if (total !== null) delete flags.total; else flags.total = 'missing';
  if (f.seller) delete flags.seller;
  if (f.buyer) delete flags.buyer;
  const failed = checks.some((c) => !c.ok), proved = checks.some((c) => c.ok);
  const status = total === null && !lines.length ? 'empty' : failed || total === null || flags.number || flags.date === 'missing' ? 'check' : proved ? 'ok' : 'check';
  return { ...result, checks, flags, status };
}
