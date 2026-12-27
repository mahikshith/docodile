// The lists: what you sent (with where each one stands) and the bills you kept.
import { el, icon, button, segments, sheet, menu, toast, empty, disc, tile, room } from './kit.js';
import { docRow, list, section, money } from './doc-bits.js';
import { statusOf } from './library.js';
import { totals, kindOf, formatDate, normalize } from './invoice-model.js';
import { toMakerInvoice } from './invoice-read.js';
import { billMoney } from './reader.js';
import { sheetPicker, fromSheet, sampleSheet } from './sheet-import.js';
import { newMenu, link, example } from './home.js';
import { booksOut } from './books-out.js';
import { download, saved } from './save.js';
import { wordsAt } from './note-book.js';
import { noteMark, notesPart, aboutBill } from './notes.js';

const FILTERS = [['all', 'All'], ['unpaid', 'Unpaid'], ['overdue', 'Overdue'], ['draft', 'Drafts'], ['paid', 'Paid'], ['quotes', 'Quotes']];
const fits = (doc, filter, today) => { const s = statusOf(doc, today), quote = ['quote', 'estimate', 'order'].includes(doc.invoice.kind); return { all: true, unpaid: !quote && ['sent', 'part', 'overdue'].includes(s) && ['invoice', 'proforma'].includes(doc.invoice.kind), overdue: s === 'overdue', draft: s === 'draft', paid: s === 'paid', quotes: quote }[filter] ?? true; };
// Everything a person might type to find one: the customer, the number, a line, an amount with or without its commas.
const wordsOf = (app, doc) => { const inv = doc.invoice, t = totals(inv); return [inv.to.name, inv.to.email, inv.number, inv.po, kindOf(inv).name, inv.date, formatDate(inv.date, 'long'), money(app, t.total, t.currency), String(t.total / 10 ** t.decimals), ...inv.lines.map((l) => l.description), ...inv.extra.map((x) => x.value), wordsAt(app.lib.notes.values(), 'doc:' + doc.id)].join(' ').toLowerCase(); };
export const fold = (s) => String(s).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

export function invoicesScreen(app, arg) {
  const docs = app.lib.list(), today = app.iso(), picker = sheetPicker(app);
  let filter = FILTERS.some(([id]) => id === arg) ? arg : 'all', find = app.find || '', shown = 60;
  const rows = el('div', { class: 'rows' }), search = el('label', { class: 'search' }, icon('search'), el('input', { type: 'search', placeholder: 'Search', 'aria-label': 'Search invoices', value: find, oninput: (e) => { find = app.find = e.target.value; shown = 60; draw(); } }));
  const index = new Map(docs.map((d) => [d.id, fold(wordsOf(app, d))]));
  function draw() {
    const words = fold(find).split(/\s+/).filter(Boolean), got = docs.filter((d) => fits(d, filter, today) && words.every((w) => index.get(d.id).includes(w)));
    const sums = new Map(); for (const d of got) { const t = totals(d.invoice), s = statusOf(d, today); if (s === 'void' || d.invoice.kind === 'delivery') continue; sums.set(t.currency, (sums.get(t.currency) || 0) + (d.invoice.kind === 'credit' ? -1 : 1) * (['unpaid', 'overdue'].includes(filter) ? t.balance : t.total)); }
    rows.replaceChildren(...(got.length ? [el('p', { class: 'soft count' }, got.length + ' in all, ' + [...sums].map(([c, v]) => money(app, v, c)).slice(0, 3).join(' and ')), list(got.slice(0, shown).map((d) => docRow(app, d))), got.length > shown ? button('Show more', () => { shown += 200; draw(); }, { kind: 'quiet' }) : null].filter(Boolean)
      : [empty(find || filter !== 'all' ? 'look' : 'rest', find || filter !== 'all' ? 'Nothing matches' : 'No invoices yet', '', find || filter !== 'all' ? button('Show all', () => { app.find = ''; app.go('invoices'); }) : link('New invoice', '#new/invoice', { kind: 'main', ic: 'plus' }))]));
  }
  draw();
  const more = button('', () => menu('Invoices', [['invoice', 'Quote, receipt or another type', () => newMenu(app)], ['upload', 'Many invoices from a sheet', () => picker.click(), { note: 'Excel or CSV, one row per line' }], ['save', 'Get a sample sheet to fill in', () => sampleSheet()], docs.length && ['sheet', 'Save to Excel', () => saveList(app, docs)], docs.length && ['box', 'For Xero or QuickBooks', () => booksOut(app), {}]]), { ic: 'more', kind: 'quiet', aria: 'More' });
  return { node: [app.top('Invoices', { actions: [more] }), el('div', { class: 'half' }, docs.length ? search : null, !docs.length ? null : segments(FILTERS, filter, (v) => { filter = v; shown = 60; app.swap('invoices' + (v === 'all' ? '' : '/' + v)); draw(); }, { label: 'Show', cls: 'seg-scroll' }), rows, picker), room(tile('invoice', 'Quote or receipt', () => newMenu(app)), tile('sheet', 'Excel to invoices', () => fromSheet(picker)), tile('clock', 'Time and costs', '#work'), docs.length ? tile('save', 'Save to Excel', () => saveList(app, docs)) : tile('eye', 'See an example', () => example(app))), docs.length ? el('div', { class: 'dock dock-end' }, link('New invoice', '#new/invoice', { kind: 'main', ic: 'plus' })) : null], title: 'Invoices' };
}
async function saveList(app, docs) {
  const { writeStyledXlsx } = await import('./sheet-write.js'), head = ['Number', 'Type', 'Status', 'Date', 'Due', 'Customer', 'Currency', 'Before tax', 'Tax', 'Total', 'Paid', 'Balance'];
  const rows = docs.map((d) => { const inv = d.invoice, t = totals(inv), k = 10 ** t.decimals, sign = inv.kind === 'credit' ? -1 : 1, m = (v) => ({ v: sign * v / k, kind: 'money', currency: t.currency }); return [{ v: inv.number, kind: 'text' }, kindOf(inv).name, statusOf(d, app.iso()), { v: inv.date, kind: 'date' }, { v: inv.due, kind: inv.due ? 'date' : 'text' }, { v: inv.to.name, kind: 'text' }, t.currency, m(t.net), m(t.tax), m(t.total), m(t.paid), m(t.balance)]; });
  download(await writeStyledXlsx({ sheets: [{ name: 'Invoices', rows: [head.map((v, i) => ({ v, style: 'head', kind: i > 6 ? 'money' : 'text' })), ...rows], freeze: 1, filter: 'A1:L' + (rows.length + 1) }] }), 'my-invoices-' + app.iso() + '.xlsx');
  saved();
}

export function billsScreen(app, arg) {
  const bills = [...app.lib.bills.values()].sort((a, b) => (b.fields.date || '').localeCompare(a.fields.date || '') || b.added - a.added), picked = new Set(), rows = el('div', { class: 'rows' }), dock = el('div', { class: 'dock' });
  let find = '';
  const search = el('label', { class: 'search' }, icon('search'), el('input', { type: 'search', placeholder: 'Search', 'aria-label': 'Search bills', oninput: (e) => { find = e.target.value; draw(); } }));
  function paintDock() { if (bills.length) dock.replaceChildren(...(picked.size ? [button('Clear', () => { picked.clear(); draw(); }, { kind: 'quiet' }), button('Save ' + picked.size + ' as…', () => { app.format = { bills: [...picked] }; app.go('format'); }, { kind: 'main', ic: 'sheet' })] : [bills.length ? button('Save all as…', () => { app.format = { bills: bills.map((b) => b.id) }; app.go('format'); }, { ic: 'sheet' }) : null, link('Read a bill', '#read', { kind: 'main', ic: 'camera' })].filter(Boolean))); }
  function draw() {
    const words = fold(find).split(/\s+/).filter(Boolean), got = bills.filter((b) => { const f = b.fields, t = fold([f.seller, f.number, f.date, f.total, f.buyer, ...b.lines.map((l) => l.description), ...Object.values(b.extra || {}), wordsAt(app.lib.notes.values(), 'bill:' + b.id)].join(' ')); return words.every((w) => t.includes(w)); });
    rows.replaceChildren(got.length ? list(got.map((b) => { const f = b.fields, box = el('input', { type: 'checkbox', 'aria-label': 'Pick ' + (f.seller || 'this bill') }); box.checked = picked.has(b.id); box.addEventListener('change', () => { if (box.checked) picked.add(b.id); else picked.delete(b.id); paintDock(); }); return el('div', { class: 'line-row' }, el('label', { class: 'tick tick-only' }, box, el('span', { class: 'tick-box' }, icon('check'))), el('button', { type: 'button', class: 'line-link', onclick: () => billSheet(app, b) }, el('span', { class: 'line-main' }, el('strong', {}, f.seller || b.file || 'Bill', noteMark(app, 'bill:' + b.id)), el('small', {}, [f.number, f.date].filter(Boolean).join(', '))), el('span', { class: 'line-side' }, el('strong', { class: 'amount' }, billMoney(app, f.total, f.currency)), el('span', { class: 'state' + (b.paid ? ' is-paid' : '') }, b.paid ? 'Paid' : 'To pay')))); }))
      : empty(find ? 'look' : 'hungry', find ? 'Nothing matches' : 'No bills kept yet', find ? '' : 'Read one, then press “Keep in Bills”.', find ? null : link('Read a bill', '#read', { kind: 'main', ic: 'camera' })));
    paintDock();
  }
  draw();
  return { node: [app.top('Bills', {}), el('div', { class: 'half' }, bills.length ? search : null, rows), room(tile('sheet', 'Bills to Excel', '#read'), tile('text', 'Edit a scan', '#scan'), tile('chart', 'Tax to pay', '#reports'), tile('note', 'Notes', '#notes')), bills.length ? dock : null], title: 'Bills', ready: () => { const b = arg && app.lib.bills.get(arg); if (b) { app.swap('bills'); billSheet(app, b); } } };
}
function billSheet(app, b) {
  const f = b.fields, row = (name, value) => value === '' || value === null || value === undefined ? null : el('div', { class: 'sum' }, el('span', {}, name), el('span', {}, value)), m = (v) => billMoney(app, v, f.currency);
  sheet(f.seller || 'Bill', (close) => [el('div', { class: 'sums' }, row('Number', f.number), row('Date', f.date), row('Due', f.due), row('Billed to', f.buyer), row('Subtotal', m(f.subtotal)), row('Tax', m(f.tax)), row('Total', m(f.total)), Object.entries(b.extra || {}).filter(([, v]) => v).map(([k, v]) => row(k, v)), (b.others || []).map((o) => row(o.name, o.value))), b.lines.length ? section('Lines', el('div', { class: 'sums' }, b.lines.slice(0, 100).map((l) => row(l.description || 'Line', m(l.amount) || '')))) : null,
    section('My notes', notesPart(app, () => ['bill:' + b.id], () => ({ at: 'bill:' + b.id, about: aboutBill(b) }), { title: '' })),
    el('div', { class: 'row' }, button(b.paid ? 'Not paid after all' : 'I paid it', async () => { await app.lib.put('bills', { ...b, paid: !b.paid, paidOn: b.paid ? '' : app.iso() }); close(); app.refresh(); }, { ic: 'check' }), button('Save as…', () => { app.format = { bills: [b.id] }; close(); app.go('format'); }, { ic: 'sheet' }), button('Bill it on', async () => { const src = normalize(toMakerInvoice({ ...b, via: 'kept' }, app.today())); close(); app.newWith = { lines: src.lines.map((l) => ({ ...l, tax: null })), currency: src.currency }; app.go('new/invoice'); }, { ic: 'invoice', tip: 'A new invoice of yours with the same lines' }), button('Delete', async () => { await app.lib.remove('bills', b.id); close(); app.refresh(); toast('Deleted.', { action: 'Undo', run: () => app.lib.put('bills', b).then(app.refresh) }); }, { kind: 'quiet', ic: 'bin' }))]);
}
