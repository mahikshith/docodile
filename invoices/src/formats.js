// "Change the format": an invoice (made here, or read from a photo or PDF) as
// an Excel sheet, a Word document, or rows for one big spreadsheet. The PDF is
// invoice-pdf.js. Sums on a sheet are formulas wherever the paper's own sums
// agree with them; where they don't, the printed number is kept as it was.
import { landRemark } from './tax-rules.js';
import { totals, labelOf, taxIdLine, lawFacts, titleOf, kindOf, dueFor, templateOf, currencyOf, formatMoney, formatDate, formatQuantity, formatRate, ratePlaces, payUrl, termText } from './invoice-model.js';
import { invoiceRow, lineRows, lineExtras, INVOICE_COLUMNS, READ_LINE_COLUMNS } from './invoice-read.js';
import { columnName } from './sheet-write.js';
import { pageWord } from './invoice-words.js';
import { REST, otherKey, otherValue, restOf, sharedOthers } from './own-fields.js';

const accentOf = (inv) => inv.settings.accent || templateOf(inv).accent;

// ---------- An invoice as a sheet that looks like one ----------

export function invoiceSheet(inv) {
  const t = totals(inv), k = 10 ** t.decimals, L = (key) => labelOf(inv, key), lang = inv.settings.language, cur = t.currency;
  const money = (minor, extra = {}) => ({ v: minor / k, kind: 'money', currency: cur, ...extra }), label = (v) => ({ v, style: 'label' });
  const rows = [], put = (r, c, v) => { while (rows.length <= r) rows.push([]); while (rows[r].length <= c) rows[r].push(''); rows[r][c] = v; };
  const address = (side) => [inv[side].name, ...String(inv[side].address || '').split('\n'), inv[side].email, inv[side].phone, inv[side].website, taxIdLine(inv, side)].filter((x) => String(x || '').trim());
  put(0, 0, { v: titleOf(inv), style: 'title' });
  const due = dueFor(inv), facts = [[L('number'), inv.number], [L('date'), inv.date], ...(due ? [[L('due'), due]] : []), ...lawFacts(inv), ...(inv.po ? [[L('po'), inv.po]] : []), ...(inv.extra || []).filter((x) => x.name && x.value).map((x) => [x.name, x.value])];
  facts.forEach(([a, b], i) => { put(2 + i, 4, label(a)); put(2 + i, 5, { v: b, kind: /^\d{4}-\d\d-\d\d$/.test(b) ? 'date' : 'text' }); });
  let r = 2;
  put(r++, 0, label(L('from'))); for (const x of address('from')) put(r++, 0, { v: x, kind: 'text', style: 'plain' });
  r++; put(r++, 0, label(L('to'))); for (const x of address('to')) put(r++, 0, { v: x, kind: 'text', style: 'plain' });
  r = Math.max(r, 2 + facts.length) + 1;
  // Description, quantity, unit, price, discount, amount: the amount is worked out by Excel.
  const headRow = r;
  [L('item'), L('qty'), L('unit'), L('rate'), L('discount'), L('amount')].forEach((h, c) => put(r, c, { v: h, style: 'head', kind: c === 0 || c === 2 ? 'text' : 'money' }));
  // The code goes last, so the sums keep their columns.
  const codes = inv.settings.showCode && inv.lines.some((l) => l.code);
  if (codes) put(r, 6, { v: L('code'), style: 'head', kind: 'text' });
  r++;
  const first = r + 1;
  inv.lines.forEach((l, i) => {
    const row = r + 1, sums = t.lines[i];
    put(r, 0, { v: l.description + (l.details ? '\n' + l.details : ''), kind: 'text' }); put(r, 1, { v: Number(l.quantity) || 0, kind: 'number' }); put(r, 2, { v: l.unit, kind: 'text' }); put(r, 3, { v: Number(l.rate) || 0, kind: 'money', currency: cur, places: ratePlaces(l.rate, t.decimals) });
    if (l.discount > 0) put(r, 4, l.discountType === 'amount' ? money(sums.discount) : { v: Number(l.discount), kind: 'percent' });
    const gross = 'B' + row + '*D' + row, f = !(l.discount > 0) ? 'ROUND(' + gross + ',' + t.decimals + ')' : l.discountType === 'amount' ? 'ROUND(' + gross + ',' + t.decimals + ')-E' + row : 'ROUND(' + gross + '*(1-E' + row + '/100),' + t.decimals + ')';
    // Rounding can part by a cent (a discount rounded on its own): then the invoice's own number is written, not a formula that disagrees with it.
    const q = Number(l.quantity) || 0, p = Number(l.rate) || 0, dec = (v) => Math.sign(v) * Math.round(Math.abs(v) * k + 1e-7), works = !(l.discount > 0) ? dec(q * p) : l.discountType === 'amount' ? dec(q * p) - sums.discount : dec(q * p * (1 - l.discount / 100));
    put(r, 5, money(sums.net, works === sums.net ? { f } : {}));
    if (codes) put(r, 6, { v: l.code, kind: 'text' });
    r++;
  });
  const last = r;
  const sum = (name, minor, f, style = 'total') => { put(r, 4, { v: name, style, kind: 'text' }); put(r, 5, money(minor, { style, ...(f ? { f } : {}) })); return ++r; };
  const cell = {};
  cell.subtotal = 'F' + sum(L('subtotal'), t.subtotal, 'SUM(F' + first + ':F' + last + ')');
  if (t.discount) cell.discount = 'F' + sum(L('discount') + (inv.discountType === 'percent' ? ' ' + inv.discount + '%' : ''), -t.discount, inv.discountType === 'percent' ? '-ROUND(' + cell.subtotal + '*' + Math.min(100, inv.discount) + '/100,' + t.decimals + ')' : null);
  if (t.shipping) cell.shipping = 'F' + sum(L('shipping'), t.shipping);
  // One plain tax on everything can be a formula; mixed, compound and included taxes keep the invoice's own sum.
  const taxed = [cell.subtotal, cell.discount, inv.shippingTaxed && cell.shipping].filter(Boolean).join('+'), base = t.subtotal - t.discount + (inv.shippingTaxed ? t.shipping : 0);
  const taxCells = t.taxes.map((x) => 'F' + sum(x.name + ' ' + x.rate + '%' + (inv.taxMode === 'inclusive' ? ' (' + pageWord(lang, 'included') + ')' : ''), x.amount, inv.taxMode !== 'inclusive' && x.base === base && Math.round(base * x.rate / 100 + 1e-7) === x.amount ? 'ROUND((' + taxed + ')*' + x.rate + '/100,' + t.decimals + ')' : null));
  if (t.rounding) cell.rounding = 'F' + sum(pageWord(lang, 'rounding'), t.rounding);
  cell.total = 'F' + sum(L('total'), t.total, [cell.subtotal, cell.discount, cell.shipping, ...(inv.taxMode === 'inclusive' ? [] : taxCells), cell.rounding].filter(Boolean).join('+'), t.paid ? 'total' : 'big');
  if (t.paid) { cell.paid = 'F' + sum(L('paid'), -t.paid); sum(L('balance'), t.balance, cell.total + '+' + cell.paid, 'big'); }
  r++;
  for (const [h, text] of [[L('notes'), inv.notes], [L('payment'), inv.payment], [L('termsText'), inv.termsText], [pageWord(lang, 'payOnline'), inv.pay.type === 'link' ? payUrl(inv) : ''], ['', landRemark(inv)]]) if (String(text).trim()) { put(r++, 0, label(h)); for (const line of String(text).split('\n')) put(r++, 0, { v: line, kind: 'text', style: 'plain' }); r++; }
  return { sheets: [{ name: (kindOf(inv).name + ' ' + inv.number).trim(), rows, widths: [44, 9, 10, 14, 24, 17, ...(codes ? [12] : [])], currency: cur, gridlines: false, headRow }], accent: accentOf(inv), dates: inv.settings.dates };
}

// ---------- An invoice as a Word document ----------

export function invoiceDoc(inv) {
  const t = totals(inv), L = (key) => labelOf(inv, key), lang = inv.settings.language, money = (v) => formatMoney(v, inv.currency, inv.settings.numbers), day = (d) => formatDate(d, inv.settings.dates, lang), accent = accentOf(inv), s = inv.settings;
  const run = (text, more = {}) => ({ text: String(text), ...more }), cell = (text, more) => text ? [run(text, more)] : [];
  const party = (head, side, p = inv[side]) => [run(head.toUpperCase() + '\n', { b: true, size: 8, color: '6B7280' }), ...(p.name ? [run(p.name + '\n', { b: true })] : []), run([p.address, p.email, p.phone, p.website, taxIdLine(inv, side)].filter(Boolean).join('\n'))];
  const due = dueFor(inv), facts = [[L('number'), inv.number], [L('date'), day(inv.date)], ...(due && !['receipt', 'credit', 'delivery'].includes(inv.kind) ? [[L('due'), day(due)]] : []), ...lawFacts(inv, day), ...(inv.po ? [[L('po'), inv.po]] : []), ...(termText(inv) && inv.kind === 'invoice' ? [[L('terms'), termText(inv)]] : []), ...(inv.extra || []).filter((x) => x.name && x.value).map((x) => [x.name, x.value])].filter(([, v]) => v);
  const unit = s.showUnit && inv.lines.some((l) => l.unit), disc = inv.lines.some((l) => l.discount > 0), tax = s.showLineTax && t.taxes.length > 0;
  const codes = s.showCode && inv.lines.some((l) => l.code);
  const heads = [L('item'), ...(codes ? [L('code')] : []), L('qty'), ...(unit ? [L('unit')] : []), L('rate'), ...(disc ? [L('discount')] : []), ...(tax ? [L('tax')] : []), L('amount')];
  const lines = inv.lines.map((l, i) => [[run(l.description), ...(l.details ? [run('\n' + l.details, { size: 9, color: '6B7280' })] : [])], ...(codes ? [cell(l.code)] : []), cell(formatQuantity(l.quantity, s.numbers)), ...(unit ? [cell(l.unit)] : []), cell(formatRate(l.rate, inv.currency, s.numbers)), ...(disc ? [cell(l.discount > 0 ? (l.discountType === 'amount' ? money(t.lines[i].discount) : l.discount + '%') : '')] : []), ...(tax ? [cell(t.lines[i].taxes.map((x) => x.rate + '%').join(' + '))] : []), cell(money(t.lines[i].net))]);
  const rest = heads.length - 1, first = 0.42;
  const sums = [[L('subtotal'), t.subtotal], ...(t.discount ? [[L('discount'), -t.discount]] : []), ...(t.shipping ? [[L('shipping'), t.shipping]] : []), ...t.taxes.map((x) => [x.name + ' ' + x.rate + '%' + (inv.taxMode === 'inclusive' ? ' (' + pageWord(lang, 'included') + ')' : ''), x.amount]), ...(t.rounding ? [[pageWord(lang, 'rounding'), t.rounding]] : []), [L('total'), t.total], ...(t.paid ? [[L('paid'), -t.paid], [L('balance'), t.balance]] : [])];
  const url = inv.pay.type === 'link' ? payUrl(inv) : '';
  const say = (h, text) => String(text).trim() ? [...(h ? [{ t: 'p', runs: [run(h, { b: true, color: '6B7280' })] }] : []), { t: 'p', runs: [run(text)] }] : [];
  const parts = {
    notes: say(L('notes'), inv.notes), payment: say(L('payment'), inv.payment), terms: say(L('termsText'), inv.termsText),
    code: url ? [{ t: 'p', runs: [run(pageWord(lang, 'payOnline'), { href: url })] }] : [],
    photos: inv.photos.length ? [{ t: 'h', level: 2, runs: [run(pageWord(lang, 'photos'))], color: accent }, ...inv.photos.flatMap((p) => [{ t: 'img', bytes: Uint8Array.from(atob(p.data.split(',')[1]), (c) => c.charCodeAt(0)), mime: /^data:image\/png/.test(p.data) ? 'image/png' : 'image/jpeg', width: Math.round(p.width * Math.min(1, 460 / p.width, 380 / p.height)), height: Math.round(p.height * Math.min(1, 460 / p.width, 380 / p.height)), alt: p.caption }, ...(p.caption.trim() ? [{ t: 'p', runs: [run(p.caption, { size: 9, color: '6B7280' })] }] : [])])] : [],
  };
  const order = s.layout.order, last = Math.max(...['notes', 'payment', 'terms'].map((k) => order.indexOf(k)));
  return { title: titleOf(inv) + ' ' + inv.number, font: 'Calibri', page: inv.settings.page === 'Letter' ? { width: 612, height: 792, top: 54, right: 54, bottom: 54, left: 54 } : { width: 595.3, height: 841.9, top: 54, right: 54, bottom: 54, left: 54 }, blocks: [
    { t: 'h', level: 1, runs: [run(titleOf(inv) + ' ' + inv.number)], color: accent },
    { t: 'table', head: 0, widths: [0.38, 0.38, 0.24], rows: [[party(L('from'), 'from'), party(L('to'), 'to'), facts.flatMap(([a, b], i) => [run((i ? '\n' : '') + a + ': ', { color: '6B7280' }), run(b, { b: true })])]] },
    ...(inv.shipTo.trim() ? [{ t: 'p', runs: [run(L('shipTo') + ': ', { b: true }), run(inv.shipTo.replace(/\n/g, ', '))] }] : []),
    { t: 'p', runs: [run(' ')] },
    { t: 'table', head: 1, widths: [first, ...Array(rest).fill((1 - first) / rest)], align: heads.map((_, i) => i === 0 || codes && i === 1 || unit && i === (codes ? 3 : 2) ? 'left' : 'right'), rows: [heads.map((h) => cell(h)), ...lines] },
    { t: 'p', runs: [run(' ')] },
    { t: 'table', head: 0, widths: [0.72, 0.28], align: ['right', 'right'], rows: sums.map(([a, b], i) => [cell(a, i === sums.length - 1 ? { b: true } : {}), cell(money(b), i === sums.length - 1 ? { b: true } : {})]) },
    ...order.flatMap((key, i) => [...(parts[key] || []), ...(i === last ? [...(inv.reverseCharge ? say('', L('reverse')) : []), ...say('', landRemark(inv))] : [])]),
  ] };
}

// ---------- Many read invoices as one workbook ----------

// Every column a person can pick for the sheet of invoices, and how it is shown.
const VALUE = Object.fromEntries(INVOICE_COLUMNS.map((name, i) => [name, (r) => invoiceRow(r)[i]]));
VALUE['Seller address'] = (r) => r.fields.sellerAddress || '';
VALUE['Pages read from'] = (r) => ({ scan: 'Scan', photo: 'Photo', einvoice: 'E-invoice data', text: 'PDF text' })[r.via] || '';
const OWN = 'x:';   // a field of the person's own (own-fields.js), as 'x:Project'
// `shown` are the names that have a column or were turned off: everything else said on the bill goes into Other details.
const valueOf = (key, r, shown = []) => key.startsWith(OWN) ? r.extra?.[key.slice(2)] || otherValue(r, key.slice(2)) : key === REST ? restOf(r, shown) : VALUE[key](r);
export const shownNames = (columns, off = []) => [...columns.map((c) => c.key), ...off].filter((k) => k.startsWith(OWN)).map((k) => k.slice(2));
// The columns for these bills: the ones picked before (or the usual ones), and new ones for what the bills say and have no column for,
// unless they were turned off. Put before the last column, which says if the sums agree.
export function columnsFor(list, { picked = null, off = [], own = [] } = {}) {
  const names = [...own, ...list.flatMap((r) => (r.others || []).map((o) => o.name)).filter((n, i, all) => all.findIndex((x) => otherKey(x) === otherKey(n)) === i && !own.some((o) => otherKey(o) === otherKey(n)))];
  const columns = Array.isArray(picked) && picked.length ? cleanColumns(picked, names) : defaultColumns(own), have = (key) => off.includes(key) || columns.some((c) => c.key === key);
  const put = (key, name) => { const at = columns.findIndex((c) => c.key === 'Checked'); columns.splice(at < 0 ? columns.length : at, 0, { key, name }); };
  for (const name of sharedOthers(list)) if (names.includes(name) && !have(OWN + name)) put(OWN + name, name);
  if (!have(REST) && list.some((r) => restOf(r, shownNames(columns, off)))) put(REST, REST);
  return { columns, names };
}
export const columnValue = (key, r, columns, off) => valueOf(key, r, shownNames(columns, off));
export const PICKABLE = [...INVOICE_COLUMNS.slice(0, 7), 'Seller address', ...INVOICE_COLUMNS.slice(7), REST, 'Pages read from'];
export const pickable = (own = []) => [...PICKABLE, ...own.map((name) => OWN + name)];
export const defaultColumns = (own = []) => { const all = INVOICE_COLUMNS.map((key) => ({ key, name: key })); all.splice(-1, 0, ...own.map((name) => ({ key: OWN + name, name }))); return all; };
// A saved column layout made safe: known columns once each, in order, with a name.
// `own` names the fields of the person's own; without it any are let through.
export function cleanColumns(list, own = null) {
  const known = (key) => PICKABLE.includes(key) || typeof key === 'string' && key.startsWith(OWN) && (!own || own.includes(key.slice(2)));
  const out = (Array.isArray(list) ? list : []).filter((c, i, all) => c && known(c.key) && all.findIndex((x) => x && x.key === c.key) === i).map((c) => ({ key: c.key, name: String(c.name || c.key).slice(0, 60) }));
  return out.length ? out : defaultColumns(own || []);
}
const MONEY = new Set(['Subtotal', 'Discount', 'Shipping', 'Tax', 'Total', 'Paid', 'Balance due']), DATE = new Set(['Invoice date', 'Due date']);
const typed = (key, v, currency) => MONEY.has(key) ? { v: v === '' ? '' : Number(v), kind: 'money', currency } : DATE.has(key) ? { v, kind: /^\d{4}-\d\d-\d\d$/.test(v) ? 'date' : 'text' } : key === 'Tax rate %' ? { v, kind: typeof v === 'number' ? 'percent' : 'text' } : { v, kind: 'text' };

// layout as in invoiceBooks ('book', 'flat', 'tabs', 'each'), styled, with sums under the columns that can be added up.
export function readBooks(list, { layout = 'book', columns = defaultColumns(), off = [] } = {}) {
  columns = cleanColumns(columns);
  const shown = shownNames(columns, off), more = lineExtras(list).filter((n) => !off.includes('l:' + n));
  const one = [...new Set(list.map((r) => r.fields.currency))].length === 1;
  const sheetOfInvoices = () => {
    const rows = [columns.map((c) => ({ v: c.name, style: 'head', kind: MONEY.has(c.key) ? 'money' : 'text' })), ...list.map((r) => columns.map((c) => typed(c.key, valueOf(c.key, r, shown), r.fields.currency)))];
    const last = rows.length;
    // Different currencies can't be added up, so the sum row is only there when they are all the same.
    if (one && list.length > 1 && columns.some((c) => MONEY.has(c.key))) { rows.push(columns.map((c, i) => MONEY.has(c.key) ? { f: 'SUM(' + columnName(i) + '2:' + columnName(i) + last + ')', v: Math.round(list.reduce((n, r) => n + (Number(valueOf(c.key, r, shown)) || 0), 0) * 1000) / 1000, kind: 'money', currency: list[0].fields.currency, style: 'total' } : { v: i === columns.findIndex((x) => !MONEY.has(x.key)) ? 'Total' : '', style: 'total', kind: 'text' })); }
    return { name: 'Invoices', rows, freeze: 1, filter: 'A1:' + columnName(columns.length - 1) + last };
  };
  const lineCells = (r, row) => { const q = r.lines[row], n = lineRows(r, more)[row]; return n.map((v, i) => i === 7 || i === 9 ? { v: v === '' ? '' : Number(v), kind: 'money', currency: r.fields.currency } : i === 5 ? { v, kind: typeof v === 'number' ? 'number' : 'text' } : i === 8 ? { v, kind: typeof v === 'number' ? 'percent' : 'text' } : i === 2 ? { v, kind: 'int' } : { v, kind: 'text' }).map((c, i) => i === 9 && Number.isFinite(q.quantity) && Number.isFinite(q.rate) && Number.isFinite(q.amount) && Math.abs(q.quantity * q.rate - q.amount) < 0.005 ? { ...c, product: true } : c); };
  // The amount is price times quantity as a formula, where that is what the paper says.
  const place = (cells, rowNumber, shift) => cells.map((c) => c.product ? { v: c.v, kind: c.kind, currency: c.currency, f: 'ROUND(' + columnName(5 + shift) + rowNumber + '*' + columnName(7 + shift) + rowNumber + ',' + currencyOf(c.currency).decimals + ')' } : c);
  const headLines = (from = 0) => [...READ_LINE_COLUMNS, ...more].slice(from).map((h, i) => ({ v: h, style: 'head', kind: [5, 7, 8, 9].includes(i + from) ? 'money' : 'text' }));
  if (layout === 'flat') {
    const keep = columns, rows = [[...keep.map((c) => ({ v: c.name, style: 'head' })), ...headLines(2)]];
    for (const r of list) { const head = keep.map((c) => typed(c.key, valueOf(c.key, r, shown), r.fields.currency)); if (!r.lines.length) rows.push(head); r.lines.forEach((_, i) => rows.push([...head, ...place(lineCells(r, i), rows.length + 1, keep.length - 2).slice(2)])); }
    return [{ name: 'invoices.xlsx', sheets: [{ name: 'Invoice lines', rows, freeze: 1, filter: 'A1:' + columnName(rows[0].length - 1) + rows.length }] }];
  }
  if (layout === 'tabs' || layout === 'each') {
    const nameOf = (r, i) => (r.fields.number || (r.file || '').replace(/\.[^.]+$/, '') || 'Invoice ' + (i + 1)).replace(/[\\/?*[\]:<>|"]/g, '-').slice(0, 28);
    const single = (r, i) => {
      const rows = [[{ v: (r.fields.kind || 'Invoice') + ' ' + r.fields.number, style: 'title' }], [], ...columns.map((c) => [{ v: c.name, style: 'label' }, typed(c.key, valueOf(c.key, r, shown), r.fields.currency)]), []];
      if (r.lines.length) { rows.push(headLines(2)); const first = rows.length + 1; r.lines.forEach((_, n) => rows.push(place(lineCells(r, n), rows.length + 1, -2).slice(2))); rows.push([...Array(6).fill({ v: '', style: 'total' }), { v: 'Total', style: 'total' }, { f: 'SUM(H' + first + ':H' + rows.length + ')', v: Math.round(r.lines.reduce((n, l) => n + (l.amount || 0), 0) * 1000) / 1000, kind: 'money', currency: r.fields.currency, style: 'total' }]); }
      return { name: nameOf(r, i), rows, widths: [16, 40, 22, 11, 10, 14, 10, 14] };
    };
    return layout === 'tabs' ? [{ name: 'invoices.xlsx', sheets: list.map(single) }] : list.map((r, i) => ({ name: nameOf(r, i) + '.xlsx', sheets: [single(r, i)] }));
  }
  const lines = [headLines()];
  for (const r of list) r.lines.forEach((_, i) => lines.push(place(lineCells(r, i), lines.length + 1, 0)));
  return [{ name: 'invoices.xlsx', sheets: [sheetOfInvoices(), ...(lines.length > 1 ? [{ name: 'Lines', rows: lines, freeze: 1, filter: 'A1:' + columnName(lines[0].length - 1) + lines.length }] : [])] }];
}

// ---------- File names made from what was read ----------

export const NAME_PARTS = [['date', 'Date'], ['seller', 'Seller'], ['buyer', 'Customer'], ['number', 'Number'], ['total', 'Total'], ['kind', 'Type']];
export function nameFor(r, parts = ['date', 'seller', 'number']) {
  const f = r.fields, value = { date: f.date, seller: f.seller, buyer: f.buyer, number: f.number, total: f.total === null || f.total === undefined ? '' : f.currency + ' ' + Number(f.total).toFixed(currencyOf(f.currency).decimals), kind: f.kind };
  const safe = (v) => String(v || '').normalize('NFC').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '-').replace(/\s+/g, '-').replace(/-{2,}/g, '-').replace(/^[-.\s]+|[-.\s]+$/g, '').slice(0, 60);
  const name = parts.map((p) => safe(value[p])).filter(Boolean).join('_');
  const ext = (/\.([a-z0-9]{1,5})$/i.exec(r.file || '') || [])[1];
  // A device name Windows keeps for itself can't be a file name.
  return (/^(con|prn|aux|nul|com\d|lpt\d)$/i.test(name) ? '_' + name : name || safe((r.file || '').replace(/\.[^.]+$/, '')) || 'invoice') + (ext ? '.' + ext.toLowerCase() : '');
}

// ---------- Reports and statements ----------

export function statementDoc(st, business, inv, todayIso) {
  const money = (v) => formatMoney(v, st.currency, inv.settings.numbers), day = (d) => d ? formatDate(d, inv.settings.dates, inv.settings.language) : '', run = (text, more = {}) => ({ text: String(text), ...more });
  const rows = st.rows.map((r) => [[run(day(r.date))], [run(r.what)], [run(day(r.due))], [run(r.charge ? money(r.charge) : '')], [run(r.credit ? money(r.credit) : '')], [run(money(r.balance))]]);
  return { title: 'Statement ' + st.name, font: 'Calibri', blocks: [
    { t: 'h', level: 1, runs: [run('Statement of account')], color: accentOf(inv) },
    { t: 'p', runs: [run(business?.from?.name || '', { b: true }), run(business?.from?.address ? '\n' + business.from.address : '')] },
    { t: 'p', runs: [run('For ' + st.name, { b: true }), run('\n' + day(todayIso) + ', in ' + st.currency)] },
    { t: 'table', head: 1, widths: [0.15, 0.29, 0.15, 0.14, 0.13, 0.14], align: ['left', 'left', 'left', 'right', 'right', 'right'], rows: [['Date', 'What', 'Due', 'Charged', 'Received', 'Balance'].map((h) => [run(h)]), ...(st.opening ? [[[run('')], [run('Balance brought forward')], [run('')], [run('')], [run('')], [run(money(st.opening))]]] : []), ...rows] },
    { t: 'h', level: 2, runs: [run((st.balance < 0 ? 'In credit: ' : 'Balance due: ') + money(Math.abs(st.balance)))] },
    ...(business?.payment ? [{ t: 'p', runs: [run('How to pay\n', { b: true }), run(business.payment)] }] : []),
  ] };
}
export function statementSheet(st) {
  const k = 10 ** currencyOf(st.currency).decimals, money = (v, more = {}) => ({ v: v / k, kind: 'money', currency: st.currency, ...more });
  const rows = [[{ v: 'Statement for ' + st.name, style: 'title' }], [{ v: 'All amounts in ' + st.currency }], [], ['Date', 'What', 'Due', 'Charged', 'Received', 'Balance'].map((v, i) => ({ v, style: 'head', kind: i > 2 ? 'money' : 'text' })), [{ v: '' }, { v: 'Balance brought forward', kind: 'text' }, '', '', '', money(st.opening)]];
  for (const r of st.rows) { const n = rows.length + 1; rows.push([{ v: r.date, kind: 'date' }, { v: r.what, kind: 'text' }, { v: r.due, kind: r.due ? 'date' : 'text' }, r.charge ? money(r.charge) : '', r.credit ? money(r.credit) : '', money(r.balance, { f: 'F' + (n - 1) + '+D' + n + '-E' + n })]); }
  return { sheets: [{ name: 'Statement', rows, freeze: 4 }] };
}
export function reportSheet(rows, currency, aged, ages) {
  const k = 10 ** currencyOf(currency).decimals, money = (v, more = {}) => ({ v: v / k, kind: 'money', currency, ...more }), keys = ['invoiced', 'tax', 'received', 'bills', 'billTax'], last = rows.length + 1;
  const months = [['Month', 'Invoiced', 'Tax on it', 'Received', 'Bills', 'Tax on bills', 'Tax to pay'].map((v, i) => ({ v, style: 'head', kind: i ? 'money' : 'text' })), ...rows.map((r, i) => [{ v: r.month, kind: 'text' }, ...keys.map((x) => money(r[x])), money(r.tax - r.billTax, { f: 'C' + (i + 2) + '-F' + (i + 2) })]), [{ v: 'Total', style: 'total' }, ...[...keys, 'net'].map((x, i) => money(rows.reduce((n, r) => n + (x === 'net' ? r.tax - r.billTax : r[x]), 0), { style: 'total', f: 'SUM(' + columnName(i + 1) + '2:' + columnName(i + 1) + last + ')' }))]];
  const owed = aged.filter((a) => a.currency === currency), who = [['Customer', ...ages.map(([, n]) => n), 'Total'].map((v, i) => ({ v, style: 'head', kind: i ? 'money' : 'text' })), ...owed.map((a, i) => [{ v: a.name, kind: 'text' }, ...ages.map(([x]) => money(a[x])), money(a.total, { f: 'SUM(B' + (i + 2) + ':' + columnName(ages.length) + (i + 2) + ')' })])];
  return { sheets: [{ name: 'By month', rows: months, freeze: 1 }, ...(owed.length ? [{ name: 'Who owes you', rows: who, freeze: 1 }] : [])] };
}
