// The invoices you sent, as the CSV that Xero and QuickBooks Online import as
// sales. (Bills you got are accountingFiles in invoice-read.js.) Plain data in
// and out; the sheet that asks the questions is books-out.js.
import { totals, currencyOf } from './invoice-model.js';
import { billed } from './library.js';

// Xero's headings are its template's, in its order, and must not be renamed. QuickBooks asks which column is which.
export const XERO_SALES_COLUMNS = ['*ContactName', 'EmailAddress', 'POAddressLine1', 'POAddressLine2', 'POAddressLine3', 'POAddressLine4', 'POCity', 'PORegion', 'POPostalCode', 'POCountry', '*InvoiceNumber', 'Reference', '*InvoiceDate', '*DueDate', 'Total', 'InventoryItemCode', '*Description', '*Quantity', '*UnitAmount', 'Discount', '*AccountCode', '*TaxType', 'TaxAmount', 'TrackingName1', 'TrackingOption1', 'TrackingName2', 'TrackingOption2', 'Currency', 'BrandingTheme'];
export const QUICKBOOKS_SALES_COLUMNS = ['Invoice number', 'Customer', 'Invoice date', 'Due date', 'Item description', 'Item quantity', 'Item rate', 'Item amount', 'Item tax code', 'Item tax amount', 'Currency'];
const LIMITS = { xero: { rows: 500, sales: Infinity }, quickbooks: { rows: 1000, sales: 100 } };
const whole = (n) => Math.sign(n) * Math.round(Math.abs(n) + 1e-9) || 0, add = (list, of) => list.reduce((n, x) => n + of(x), 0);

// The taxes on one line as one name: "VAT 20%", "GST 5% + PST 7%", "No tax".
const taxLabel = (taxes, reverse) => taxes.length ? taxes.map((t) => t.name + ' ' + t.rate + '%').join(' + ') : reverse ? 'No tax, reverse charge' : 'No tax';
const typed = (n) => Math.abs(n * 1e4 - Math.round(n * 1e4)) < 1e-6; // four decimals are what the packages keep
// Whether quantity times price is the amount in a package that multiplies for itself, and not on a half cent, where rounding rules differ.
function timesTo(quantity, rate, amount, unit) {
  const got = Math.round(quantity * rate * unit * 1e6) / 1e6;
  return quantity > 0 && typed(quantity) && typed(rate) && Math.abs(Math.abs(got) % 1 - 0.5) > 1e-4 && Math.round(got) === amount;
}

// One invoice as lines before tax with their tax, in cents, that add up to exactly its total.
export function saleItems(invoice, { negative = true } = {}) {
  const t = totals(invoice), unit = 10 ** t.decimals, inclusive = invoice.taxMode === 'inclusive', all = invoice.taxes.filter((x) => x.rate > 0);
  const item = (description, base, taxes, more = {}) => {
    const simple = add(taxes.filter((x) => !x.compound), (x) => x.rate) / 100, compound = add(taxes.filter((x) => x.compound), (x) => x.rate) / 100, up = (1 + simple) * (1 + compound), net = inclusive ? base / up : base;
    return { description, amount: whole(net), tax: whole(net * (up - 1)), taxes, label: taxLabel(taxes, invoice.reverseCharge), quantity: 1, note: '', ...more };
  };
  let items = invoice.lines.map((l, i) => {
    const s = t.lines[i], words = [l.description, l.details].map((x) => String(x || '').trim()).filter(Boolean).join(', ') || 'Item', got = item(words, s.base, s.taxes);
    if (Number(l.quantity) === 1 || timesTo(Number(l.quantity), Number(l.rate), got.amount, unit)) got.quantity = Number(l.quantity);
    else if (Number(l.quantity)) got.note = l.quantity + ' × ' + l.rate + (s.discount || s.share ? ', less a discount' : inclusive && s.taxes.length ? ' with tax' : '');
    return got;
  }).filter((x) => x.amount || x.tax);
  if (t.shipping) items.push(item('Shipping', t.shipping, invoice.shippingTaxed && !invoice.reverseCharge ? all : []));
  if (t.rounding) items.push(item('Rounding', t.rounding, []));
  if (!items.length) return [];
  // Cents lost to rounding line by line go on the largest line (the largest taxed one, for tax).
  const largest = (list) => list.reduce((a, b) => Math.abs(b.amount) > Math.abs(a.amount) ? b : a), taxed = items.filter((x) => x.taxes.length);
  const lostTax = t.tax - add(items, (x) => x.tax); if (lostTax) largest(taxed.length ? taxed : items).tax += lostTax;
  const lost = t.total - t.tax - add(items, (x) => x.amount); if (lost) { const big = largest(items); big.amount += lost; }
  // No line below zero is taken: one line for each tax then, so what is taken off comes off the lines it belongs to.
  if (!negative && items.some((x) => x.amount < 0)) {
    const by = new Map();
    for (const x of items) { const y = by.get(x.label); if (y) { y.amount += x.amount; y.tax += x.tax; } else by.set(x.label, { ...x, description: 'Invoice ' + invoice.number, quantity: 1, note: '' }); }
    items = [...by.values()].filter((x) => x.amount || x.tax);
  }
  return items.map((x) => { const quantity = timesTo(x.quantity, Math.round(x.amount / unit / x.quantity * 1e4) / 1e4, x.amount, unit) ? x.quantity : 1; return { ...x, quantity, rate: Math.round(x.amount / unit / quantity * 1e4) / 1e4 }; });
}

const inPeriod = (doc, from, to) => (!from || doc.invoice.date >= from) && (!to || doc.invoice.date <= to);
// The sales of a period: sent, not cancelled, no quotes.
export const salesOf = (docs, today, { from = '', to = '' } = {}) => [...docs].filter((d) => billed(d, today) && inPeriod(d, from, to)).sort((a, b) => a.invoice.date.localeCompare(b.invoice.date) || a.invoice.number.localeCompare(b.invoice.number, 'en', { numeric: true }));
// Every tax those sales use, for the names it has in the package.
export const taxLabels = (docs) => [...new Set(docs.flatMap((d) => saleItems(d.invoice).map((x) => x.label)))].sort((a, b) => a.startsWith('No tax') - b.startsWith('No tax') || a.localeCompare(b, 'en', { numeric: true }));

// options: account (Xero: the sales account's code), taxes { label: name there }, dates 'dmy' or 'mdy'.
// Gives { files: [{ name, rows }], sales, left: [{ number, why }], split (tax is a line of its own) }.
export function salesFiles(docs, target = 'xero', options = {}) {
  const xero = target !== 'quickbooks', limit = LIMITS[xero ? 'xero' : 'quickbooks'], names = options.taxes || {};
  const day = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || ''); return !m ? '' : options.dates === 'mdy' ? m[2] + '/' + m[3] + '/' + m[1] : m[3] + '/' + m[2] + '/' + m[1]; };
  // A cell that starts with = + - or @ is run as a formula if the file is opened in a spreadsheet first.
  const safe = (t, max = 4000) => String(t ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/^[\s=+\-@]+/, '').trim().slice(0, max);
  const named = (label) => String(names[label] ?? '').trim(), split = !xero && !Object.values(names).some((v) => String(v).trim());
  const left = [], sales = [], seen = new Set();
  for (const { invoice } of docs) {
    const number = safe(invoice.number, 100), who = safe(invoice.to.name, 250), credit = invoice.kind === 'credit', out = (why) => left.push({ number: invoice.number, why }), c = currencyOf(invoice.currency), unit = 10 ** c.decimals, money = (v) => (v / unit).toFixed(c.decimals);
    if (credit && !xero) { out('credit notes'); continue; }
    if (!who) { out('no customer name'); continue; }
    if (!number) { out('no number'); continue; }
    if (!day(invoice.date)) { out('no date'); continue; }
    // Rows that share a number become one invoice there, so a second one with the same number can't go in.
    if (seen.has(number.toLowerCase())) { out('a number used twice'); continue; }
    const items = saleItems(invoice, { negative: xero }), total = totals(invoice).total;
    if (!items.length || total === 0) { out('nothing to pay'); continue; }
    if (total < 0) { out('a total below zero'); continue; }
    if (!xero && items.some((x) => x.amount < 0)) { out('an amount below zero'); continue; }
    seen.add(number.toLowerCase());
    const sign = credit ? -1 : 1, date = day(invoice.date), due = day(invoice.due) || date, words = (x) => safe(x.description + (x.note ? ' (' + x.note + ')' : '')) || 'Item';
    const rows = items.map((x) => xero
      ? [who, safe(invoice.to.email, 250), '', '', '', '', '', '', '', '', number, safe(invoice.po, 250), date, due, '', '', words(x), String(x.quantity), String(sign * x.rate), '', String(options.account ?? '').trim(), named(x.label), money(sign * x.tax), '', '', '', '', c.code, '']
      : [number, who, date, due, words(x), String(x.quantity), String(x.rate), money(x.amount), named(x.label), split ? '' : money(x.tax), c.code]);
    const tax = add(items, (x) => x.tax);
    if (split && tax > 0) rows.push([number, who, date, due, 'Sales tax', '1', money(tax), money(tax), '', '', c.code]);
    sales.push(rows);
  }
  // Each package takes files of a limited size; an invoice is never cut in two.
  const files = []; let rows = [], count = 0;
  const close = () => { if (rows.length) files.push(rows); rows = []; count = 0; };
  for (const sale of sales) { if (rows.length && (rows.length + sale.length > limit.rows || count + 1 > limit.sales)) close(); rows.push(...sale); count++; }
  close();
  return { files: files.map((body, i) => ({ name: (xero ? 'xero' : 'quickbooks') + '-sales' + (files.length > 1 ? '-' + (i + 1) : '') + '.csv', rows: [xero ? XERO_SALES_COLUMNS : QUICKBOOKS_SALES_COLUMNS, ...body] })), sales: sales.length, left, split };
}
