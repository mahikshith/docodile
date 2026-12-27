// The invoice maker: the form on one side, the real page on the other. Every
// change is saved as you type. Sums come from invoice-model.js, the page from
// invoice-pdf.js, the Design tab from design.js; this file is the form.
import { el, icon, button, field, text, number, pick, tick, segments, sheet, menu, note, toast, redraw, filePicker } from './kit.js';
import { KINDS, MAX_PHOTOS, CURRENCIES, TERMS, emptyInvoice, emptyLine, normalize, totals, formatMoney, dueFor, kindOf, payString, payUrl, currencyOf, isoDate, formatDate, formatRate } from './invoice-model.js';
import { statusOf, makeId, holdUnsaved } from './library.js';
import { chip, docMenu, markSent, takePayment, chase } from './doc-bits.js';
import { paper } from './paper.js';
import { designPanel } from './design.js';
import { savePanel, checksFor } from './saving.js';
import { einvoiceSection, takesEinvoice } from './einvoice-form.js';
import { linesFrom, toBill } from './work-log.js';
import { idTrouble, idName, landRules, landOfId, landOfMoney, moneyOf, wantsPortal, portalWords, settleGst, setGst, gstRates, GST_RATES, STATES, ABROAD, placeOf, placeName, sellerState, betweenStates, readGov } from './tax-rules.js';
import { COUNTRIES, countryName, guessAddress } from './einvoice.js';
import { pictureFrom, photoFrom, signSheet } from './pictures.js';
import { notesAt } from './note-book.js';
import { notesPart, aboutDoc } from './notes.js';
import { habitOf, habitWords } from './pay-habit.js';

const E_LANDS = new Set('AT BE BG CY CZ DE DK EE ES FI FR GR HR HU IE IT LT LU LV MT NL PL PT RO SE SI SK GB NO IS LI CH AU NZ SG'.split(' '));
const SIGNS = { money: 'money', details: 'clock', from: 'people', words: 'link', photos: 'camera', notes: 'note', einvoice: 'check' };
// Starting points only: tax rates change, so every rate stays editable.
const TAXES = [['No tax', [['Tax', 0]]], ['US sales tax (type your rate)', [['Sales tax', 0]]], ['UK VAT 20%', [['VAT', 20]]], ['Germany USt 19%', [['USt', 19]]], ['France TVA 20%', [['TVA', 20]]], ['Spain IVA 21%', [['IVA', 21]]], ['Italy IVA 22%', [['IVA', 22]]], ['Netherlands btw 21%', [['btw', 21]]], ['Ireland VAT 23%', [['VAT', 23]]], ['EU VAT (type your rate)', [['VAT', 0]]],
  ['India GST 18% (CGST + SGST)', [['CGST', 9], ['SGST', 9]]], ['India IGST 18%', [['IGST', 18]]], ['Canada GST 5%', [['GST', 5]]], ['Canada HST 13%', [['HST', 13]]], ['Canada GST 5% + PST 7%', [['GST', 5], ['PST', 7]]], ['Australia GST 10%', [['GST', 10]]], ['New Zealand GST 15%', [['GST', 15]]], ['Singapore GST 9%', [['GST', 9]]], ['South Africa VAT 15%', [['VAT', 15]]], ['UAE VAT 5%', [['VAT', 5]]]];

// A new one starts from what you used last: your details, look, taxes and wording. The device's own region picks the first currency and paper.
export function freshInvoice(app, kind = 'invoice') {
  const inv = emptyInvoice(app.today()), b = app.lib.meta.business;
  if (b) Object.assign(inv, { from: b.from, logo: b.logo, signatureImage: b.signatureImage, taxes: b.taxes, currency: b.currency, taxMode: b.taxMode, payment: b.payment, pay: b.pay, termsText: b.termsText, notes: b.notes, terms: b.terms, settings: b.settings, land: b.land || landOfId(b.from?.taxId) || guessAddress(b.from?.address).country || landOfMoney(b.currency) });
  else {
    const region = (/[-_]([A-Z]{2})\b/.exec(navigator.language || '') || [])[1] || '', home = { US: 'USD', GB: 'GBP', IN: 'INR', CA: 'CAD', AU: 'AUD', NZ: 'NZD', SG: 'SGD', CH: 'CHF', JP: 'JPY', ZA: 'ZAR', AE: 'AED', BR: 'BRL', MX: 'MXN', SE: 'SEK', NO: 'NOK', DK: 'DKK', PL: 'PLN' }[region] || (/^(DE|FR|ES|IT|NL|IE|AT|BE|PT|FI|GR|LU|SK|SI|EE|LV|LT|MT|CY|HR)$/.test(region) ? 'EUR' : 'USD');
    inv.currency = home; inv.land = region;
    if (/^(US|CA|MX|PH)$/.test(region)) { inv.settings.page = 'Letter'; inv.settings.dates = 'us-long'; }
    if (region === 'IN') inv.settings.numbers = 'in'; else if (/^(DE|ES|IT|NL|PT|BR|AT|BE)$/.test(region)) inv.settings.numbers = 'eu';
  }
  inv.kind = KINDS.some((k) => k.id === kind) ? kind : 'invoice'; inv.number = app.lib.freeNumber(inv.kind);
  if (inv.kind === 'quote' || inv.kind === 'estimate') inv.termsText = '';
  if (inv.kind === 'credit') inv.notes = '';
  // Asked for from a customer's page or a kept bill: that part is filled in.
  if (app.newWith) { const { to, lines, currency } = app.newWith; app.newWith = null; if (to) inv.to = { ...inv.to, ...to }; if (lines) inv.lines = lines; if (currency) inv.currency = currency; }
  const ready = normalize(inv, app.today()); settleGst(ready); return ready;
}
export const newScreen = (app, kind) => makerScreen(app, '', { id: '', invoice: freshInvoice(app, kind || 'invoice'), state: 'draft', sent: '', made: Date.now(), from: '', next: '' });

export function makerScreen(app, id, fresh = null) {
  const { lib } = app;
  let doc = fresh || lib.docs.get(id);
  if (!doc) { toast('That invoice isn’t on this device any more.', { bad: true }); app.go('invoices'); return null; }
  doc = JSON.parse(JSON.stringify(doc));
  let inv = doc.invoice, saving = 0, savedAt = doc.changed || 0, tab = 'form';
  const snapshot = () => normalize(JSON.parse(JSON.stringify(inv)), app.today());
  // Written half a second after the last key, and at once when the page is left or hidden.
  async function keep() {
    clearTimeout(saving); saving = 0;
    const there = doc.id ? lib.docs.get(doc.id) : null;
    if (doc.id && !there && !fresh) return;   // deleted meanwhile
    if (there && savedAt && there.changed > savedAt) toast('This one was also changed in another tab. The change you just made here is the one kept.', { bad: true });
    const first = /^#new\//.test(location.hash), saved = await lib.saveDoc({ ...doc, invoice: snapshot() });
    if (!saved) return;
    doc.id = saved.id; doc.state = saved.state; doc.sent = saved.sent; savedAt = saved.changed; fresh = null;
    if (first) app.swap('edit/' + doc.id);
  }
  const flush = () => { if (saving) return keep(); };
  // The database may not finish while a tab closes, so what was just typed is also put where writing is instant (library.js picks it up).
  const parting = () => { if (!saving || doc.id && !fresh && !lib.docs.get(doc.id)) return; doc.id ||= makeId(); fresh ||= doc; holdUnsaved({ ...doc, invoice: snapshot() }); keep().then(() => holdUnsaved(null)); };
  const hidden = () => { if (document.visibilityState === 'hidden') parting(); };
  addEventListener('pagehide', parting); document.addEventListener('visibilitychange', hidden);

  const form = el('div', { class: 'form' }), page = paper({ get: snapshot, onPart: openPart }), sums = el('div', { class: 'sums' }), head = el('div', { class: 'maker-head' }), sum = el('div', { class: 'maker-sum' }), warn = el('div', { class: 'maker-warn' });
  const amounts = [], open = { to: !inv.to.name.trim(), lines: true, money: false, details: false, from: !inv.from.name.trim(), words: false, photos: false, notes: false, einvoice: false, toAll: !fresh && !!inv.to.name.trim() };
  const money = (v) => formatMoney(v, inv.currency, inv.settings.numbers);

  function changed(again = false) {
    if (inv.terms !== 'custom') inv.due = dueFor(inv);
    clearTimeout(saving); saving = setTimeout(keep, 500);
    if (again) redraw(form, paint); else paintSums();
    paintPay(); paintHead(); page.soon();
  }
  // The status shown follows what is typed, before it is saved.
  const now = () => ({ ...doc, invoice: inv });
  function paintHead() {
    const status = statusOf(now(), app.iso()), t = totals(inv);
    sum.replaceChildren(el('span', {}, t.paid ? 'Balance due' : 'Total'), el('strong', {}, inv.kind === 'delivery' ? '' : money(t.paid ? t.balance : t.total)));
    head.hidden = status === 'draft'; head.replaceChildren(chip(status),
      el('div', { class: 'row maker-acts' }, ['sent', 'part', 'overdue'].includes(status) && !['quote', 'estimate', 'order', 'credit', 'delivery'].includes(inv.kind) ? button('Money received', () => flushThen(() => takePayment(app, now(), reload)), { ic: 'money', cls: 'btn-small' }) : null, status === 'overdue' ? button('Remind', () => chase(app, now()), { ic: 'mail', cls: 'btn-small' }) : null));
    const said = [];
    if (inv.number && lib.numberTaken(inv.number, doc.id)) said.push(el('div', { class: 'note note-bad' }, icon('alert'), el('span', {}, 'You already have one numbered ' + inv.number + '. '), button('Use ' + lib.freeNumber(inv.kind), () => { inv.number = lib.freeNumber(inv.kind); changed(true); }, { cls: 'btn-small' })));
    if (doc.state !== 'draft' && doc.state !== 'void' && doc.sent) said.push(note('Sent on ' + formatDate(doc.sent, 'short') + '. If you change it now, send it again.'));
    if (doc.state === 'void') said.push(note('Cancelled. It counts for nothing in your totals.'));
    warn.replaceChildren(...said);
  }
  const flushThen = async (run) => { await flush(); run(); };
  // After a sheet changed the saved one (a payment, a status): take that as the truth.
  function reload() { const got = lib.docs.get(doc.id); if (!got) return; doc = JSON.parse(JSON.stringify(got)); inv = doc.invoice; savedAt = doc.changed; redraw(form, paint); paintHead(); page.soon(0); }

  // ---------- Parts of the form ----------
  // With a sign it is a small tile, two beside each other, until it is opened.
  function part(key, title, brief, ...kids) {
    const node = el('details', { class: 'card fold' + (SIGNS[key] ? ' fold-tile' : ''), 'data-part': key }, el('summary', {}, SIGNS[key] ? icon(SIGNS[key]) : null, el('span', { class: 'fold-name' }, title), el('span', { class: 'fold-brief' }, open[key] ? '' : brief || ''), icon('down', 'fold-arrow')), el('div', { class: 'fold-body' }, kids));
    node.open = !!open[key]; node.firstChild.addEventListener('click', () => { open[key] = !node.open; });   // before the browser says so: a redraw may come first
    node.addEventListener('toggle', () => { open[key] = node.open; node.querySelector('.fold-brief').textContent = node.open ? '' : brief || ''; });
    return node;
  }
  function openPart(name) {
    if (name === 'look') { setTab('design'); return; }
    const key = { pay: 'words' }[name] || name;
    open[key] = true;
    if (tab !== 'form') setTab('form'); else redraw(form, paint);
    const node = form.querySelector('[data-part="' + key + '"]');
    node?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    node?.querySelector('.fold-body input:not([type=checkbox]):not([type=file]), .fold-body textarea, .fold-body select')?.focus({ preventScroll: true });
  }
  const set = (obj, key, again = false) => (v) => { obj[key] = v; changed(again); };
  // For what decides between CGST + SGST and IGST: drawn again only when the taxes became other ones.
  const settle = (obj, key) => (v) => { obj[key] = v; changed(settleGst(inv)); };

  function toPart() {
    const india = inv.land === 'IN' && !!inv.from.taxId.trim(), more = open.toMore || india || inv.to.taxId || inv.shipTo || inv.kind === 'delivery', names = el('datalist', { id: 'clients' }, [...lib.clients.values()].map((c) => el('option', { value: c.name })));
    const name = text(inv.to.name, (v) => {
      const before = waiting().length; inv.to.name = v;
      // Picking a saved customer fills in the rest, but never over something typed for someone new.
      const known = [...lib.clients.values()].find((c) => c.name === v);
      if (known && !inv.to.address.trim() && !inv.to.email.trim()) { Object.assign(inv.to, { address: known.address, email: known.email, phone: known.phone, taxId: known.taxId }); settleGst(inv); changed(true); return; }
      changed(waiting().length !== before);   // work noted for them brings its button
    }, { k: 'to.name', list: 'clients', placeholder: 'Customer or company', autocapitalize: 'words' });
    const habit = inv.kind === 'invoice' ? habitWords(habitOf(lib.docs.values(), inv.to.name)) : '';
    // A name is enough to start: the lines stay in sight. The rest is one press away, and there at once on a saved invoice.
    const to = inv.to, filled = [to.address.trim().split('\n')[0], to.email.trim()].filter(Boolean).join(', '), all = open.toAll ||= !!inv.shipTo || inv.kind === 'delivery';
    return part('to', { order: 'Supplier' }[inv.kind] || 'Bill to', to.name, names, field('Name', name, '', [all ? '' : filled, habit].filter(Boolean).join('. ')),
      !all ? el('div', { class: 'row' }, button(filled ? 'Change details' : 'Address, email, tax ID', () => { open.toAll = open.toMore = true; changed(true); form.querySelector('[data-k="to.address"]')?.focus(); }, { ic: filled ? 'pencil' : 'plus', kind: 'quiet' })) : [
        field('Address', text(to.address, settle(to, 'address'), { rows: 1, k: 'to.address' })),
        el('div', { class: 'grid2' }, field('Email', text(to.email, set(to, 'email'), { type: 'email', k: 'to.email', inputmode: 'email' })), more ? field(inv.land === 'IN' ? 'Their GSTIN, if they have one' : 'Their tax ID', text(to.taxId, settle(to, 'taxId'), { k: 'to.tax' })) : null),
        more ? field('Ship to, if different', text(inv.shipTo, settle(inv, 'shipTo'), { rows: 1, k: 'shipTo' })) : el('div', { class: 'row' }, button('Tax ID, delivery', () => { open.toMore = true; changed(true); form.querySelector('[data-k="to.tax"]')?.focus(); }, { ic: 'plus', kind: 'quiet' }))]);
  }

  function linesPart() {
    amounts.length = 0;
    const s = inv.settings, known = [...lib.items.values()], items = el('datalist', { id: 'items' }, known.map((i) => el('option', { value: i.description }))), sign = currencyOf(inv.currency).sign.trim();
    const rows = inv.lines.map((l, i) => {
      const amount = el('output', { class: 'line-amount' }); amounts.push(amount);
      const what = text(l.description, (v) => { l.description = v; const k = known.find((x) => x.description === v); if (k && !l.rate) { l.rate = k.rate; l.unit ||= k.unit; l.code ||= k.code || ''; l.details ||= k.details; changed(true); } else changed(); }, { k: 'l.what.' + l.id, list: 'items', placeholder: 'What you sold or did', 'aria-label': 'Description', class: 'input line-what' });
      return el('div', { class: 'line' }, el('div', { class: 'line-top' }, what, button('', () => lineMenu(i), { ic: 'more', kind: 'quiet', aria: 'Line ' + (i + 1) + ' options' })),
        s.showDetails && (l.details || open['d' + l.id]) ? text(l.details, set(l, 'details'), { rows: 1, k: 'l.more.' + l.id, placeholder: 'More detail', 'aria-label': 'Details', class: 'input line-more' }) : null,
        el('div', { class: 'line-nums' }, s.showCode ? field(inv.land === 'IN' ? 'HSN/SAC' : 'Code', text(l.code, set(l, 'code'), { k: 'l.c.' + l.id, maxlength: 40, ...(inv.land === 'IN' ? { inputmode: 'numeric' } : {}) })) : null, field('Qty', number(l.quantity, set(l, 'quantity'), { k: 'l.q.' + l.id, signed: true, zero: true })), s.showUnit ? field('Unit', text(l.unit, set(l, 'unit'), { k: 'l.u.' + l.id, placeholder: 'hours', maxlength: 20 })) : null, field('Price, ' + sign, number(l.rate, set(l, 'rate'), { k: 'l.p.' + l.id, signed: true })),
          s.showLineDiscount ? field('Discount', el('span', { class: 'pair' }, number(l.discount, set(l, 'discount'), { k: 'l.d.' + l.id }), pick([['percent', '%'], ['amount', sign]], l.discountType, set(l, 'discountType'), { 'aria-label': 'Percent or amount' }))) : null,
          s.showLineTax ? field('Tax', pick([['', gstRates(inv).length > 1 ? 'GST ' + gstRates(inv)[0] + '%' : 'All taxes'], ['none', 'No tax'], ...gstRates(inv).map((r) => ['gst' + r, 'GST ' + r + '%']), ...inv.taxes.filter((t) => !t.group).map((t) => [t.id, t.name + ' ' + t.rate + '%'])], l.tax === null ? '' : l.tax, (v) => { l.tax = v === '' ? null : v; changed(); }, { k: 'l.t.' + l.id })) : null,
          el('div', { class: 'field line-sum' }, el('span', { class: 'field-name' }, 'Amount'), amount)));
    });
    return part('lines', 'What for', inv.lines.length + (inv.lines.length === 1 ? ' line' : ' lines'), items, rows,
      el('div', { class: 'row' }, button('Add a line', () => { if (inv.lines.length >= 500) { toast('Up to 500 lines on one invoice.', { bad: true }); return; } inv.lines.push(emptyLine()); changed(true); form.querySelector('.line:last-of-type .line-what')?.focus(); }, { ic: 'plus' }), waiting().length ? button('Add work not billed yet, ' + waiting().length, addWork, { ic: 'clock' }) : null, known.length ? button('Saved items', () => pickItems(known), { ic: 'box', kind: 'quiet' }) : null),
      sums);
  }
  // What a line can also carry: turned on from any line's own menu.
  function lineColumns() {
    const s = inv.settings;
    sheet('What a line shows', [tick(inv.land === 'IN' ? 'HSN or SAC code' : 'Item code', s.showCode, (v) => { s.showCode = v; changed(true); }), tick('Unit (hours, pieces)', s.showUnit, (v) => { s.showUnit = v; changed(true); }), tick('Discount on a line', s.showLineDiscount, (v) => { s.showLineDiscount = v; if (!v) for (const l of inv.lines) l.discount = 0; changed(true); }), tick('Tax on a line', s.showLineTax, (v) => { s.showLineTax = v; if (!v) for (const l of inv.lines) l.tax = null; changed(true); }), tick('A second line for details', s.showDetails, (v) => { s.showDetails = v; changed(true); })], { foot: (close) => button('Done', close, { kind: 'main' }) });
  }
  // Hours, costs and trips noted for this customer (work.js) that are on no invoice yet.
  const waiting = () => inv.to.name.trim() && ['invoice', 'proforma'].includes(inv.kind) ? toBill(lib.entries.values(), lib.docs, inv.to.name, inv.currency) : [];
  async function addWork() {
    if (!doc.id || saving) await keep();
    const list = waiting().slice(0, 500 - inv.lines.length), s = inv.settings, prefs = lib.meta.prefs || {};
    if (!doc.id || !list.length) return;
    const lines = linesFrom(list, { step: Number(prefs.workStep) || 0, join: !!prefs.workJoin, dates: s.dates, language: s.language });
    if (inv.lines.length === 1 && !inv.lines[0].description.trim() && !inv.lines[0].rate) inv.lines.pop();
    inv.lines.push(...lines); s.showUnit = true; s.showDetails = true;
    for (const e of list) await lib.put('entries', { ...e, invoiced: doc.id });
    changed(true); toast(list.length === 1 ? 'Added. It counts as billed now.' : 'Added ' + list.length + '. They count as billed now.');
  }
  function lineMenu(i) {
    const l = inv.lines[i], move = (to) => { inv.lines.splice(to, 0, inv.lines.splice(i, 1)[0]); changed(true); };
    menu(l.description || 'Line ' + (i + 1), [!l.details && ['text', 'Add details', () => { inv.settings.showDetails = true; open['d' + l.id] = true; changed(true); form.querySelector('[data-k="l.more.' + l.id + '"]')?.focus(); }], i > 0 && ['up', 'Move up', () => move(i - 1)], i < inv.lines.length - 1 && ['down', 'Move down', () => move(i + 1)], ['copy', 'Copy the line', () => { inv.lines.splice(i + 1, 0, { ...l, id: emptyLine().id }); changed(true); }], ['sheet', 'Unit, code, tax', lineColumns],
      ['bin', 'Remove', () => { const [gone] = inv.lines.splice(i, 1); if (!inv.lines.length) inv.lines.push(emptyLine()); changed(true); toast('Line removed.', { action: 'Undo', run: () => { inv.lines.splice(i, 0, gone); changed(true); } }); }, { danger: true }]]);
  }
  function pickItems(known) {
    sheet('Saved items', el('div', { class: 'menu' }, known.slice(0, 300).map((it) => el('button', { type: 'button', class: 'menu-row', onclick: (e) => { const blank = inv.lines.length === 1 && !inv.lines[0].description.trim() && !inv.lines[0].rate; if (blank) inv.lines.pop(); inv.lines.push({ ...emptyLine(), description: it.description, details: it.details, rate: it.rate, unit: it.unit, code: it.code || '' }); e.currentTarget.classList.add('menu-on'); changed(true); } }, icon('plus'), el('span', { class: 'menu-words' }, el('strong', {}, it.description), el('small', {}, formatRate(it.rate, inv.currency, inv.settings.numbers) + (it.unit ? ' a ' + it.unit : '')))))), { foot: (close) => button('Done', close, { kind: 'main' }) });
  }

  function paintSums() {
    const t = totals(inv), row = (name, value, strong) => el('div', { class: 'sum' + (strong ? ' sum-strong' : '') }, el('span', {}, name), el('span', {}, value));
    amounts.forEach((cell, i) => { if (t.lines[i]) cell.textContent = money(t.lines[i].net); });
    // One number needs no sum: the total is in the bar below already.
    if (t.total === t.subtotal && !t.paid && !t.taxes.length && t.exact) sums.replaceChildren(); else sums.replaceChildren(row('Subtotal', money(t.subtotal)), ...(t.discount ? [row('Discount', money(-t.discount))] : []), ...(t.shipping ? [row('Shipping', money(t.shipping))] : []), ...t.taxes.map((x) => row(x.name + ' ' + x.rate + '%' + (inv.taxMode === 'inclusive' ? ' (included)' : ''), money(x.amount))), ...(t.rounding ? [row('Rounding', money(t.rounding))] : []), row('Total', money(t.total), !t.paid), ...(t.paid ? [row('Paid', money(-t.paid)), row('Balance due', money(t.balance), true)] : []),
      ...(t.overpaid ? [note('The payments are ' + money(t.overpaid) + ' more than the total.', true)] : []), ...(t.exact ? [] : [note('Amounts this large can’t be added up to the cent. Check the total.', true)]));
  }
  function moneyPart() {
    const sign = currencyOf(inv.currency).sign.trim();
    // Your own country's rates come first.
    const mine = { GB: 'UK', US: 'US', AE: 'UAE' }[inv.land] || countryName(inv.land), near = ([name]) => mine && name.startsWith(mine) ? 0 : 1, india = inv.land === 'IN' && gstRates(inv).length > 0;
    const preset = pick([['', 'Pick your tax…'], ...TAXES.map((x, i) => [String(i), x[0], near(x)]).sort((a, b) => a[2] - b[2])], '', (v) => { if (v === '') return; inv.taxes = TAXES[Number(v)][1].map(([name, rate], i) => ({ id: 't' + (i + 1), name, rate })); for (const l of inv.lines) if (l.tax && l.tax !== 'none') l.tax = null; settleGst(inv); changed(true); }, { k: 'preset' });
    // What few people need waits behind one button, and shows by itself once it is used.
    const more = open.moneyMore ||= inv.taxMode === 'inclusive' || inv.reverseCharge || inv.shippingTaxed || inv.roundTo > 0;
    return part('money', 'Tax, discount', [inv.taxes.filter((t) => t.rate).map((t) => t.name + ' ' + t.rate + '%').join(' + '), inv.discount ? 'discount' : '', inv.payments.length ? 'payments' : ''].filter(Boolean).join(', '),
      india ? gstPart() : field('Tax', preset, '', 'Rates change. Check yours.'),
      inv.taxes.map((t, i) => t.group ? null : el('div', { class: 'taxrow' }, field('Name', text(t.name, set(t, 'name'), { k: 'tax.n.' + t.id, maxlength: 40 })), field('Rate %', number(t.rate, (v) => { t.rate = Math.min(100, v); changed(); }, { k: 'tax.r.' + t.id })), inv.taxes.length > 1 ? button('', () => { inv.taxes.splice(i, 1); for (const l of inv.lines) if (l.tax === t.id) l.tax = null; changed(true); }, { ic: 'close', kind: 'quiet', aria: 'Remove this tax' }) : null, i ? tick('On top of the taxes above', t.compound, (v) => { if (v) t.compound = true; else delete t.compound; changed(); }) : null)),
      el('div', { class: 'row' }, inv.taxes.length < 6 ? button(india ? 'Add a cess' : 'Another tax', () => { inv.taxes.push({ id: 't' + Date.now().toString(36), name: india ? 'Cess' : 'Tax', rate: 0 }); changed(true); }, { kind: 'quiet', ic: 'plus' }) : null, inv.land === 'IN' && inv.from.taxId.trim() && !inv.gov.qr ? govButton() : null),
      inv.land === 'IN' && inv.gov.qr ? govRow() : null,
      more && segments([['exclusive', 'Add tax on top'], ['inclusive', 'Prices include tax']], inv.taxMode, (v) => { inv.taxMode = v; changed(true); }, { label: 'Prices', k: 'taxMode' }),
      more && tick('Reverse charge: the customer pays the ' + (landRules(inv.land)?.tax || 'VAT'), inv.reverseCharge, set(inv, 'reverseCharge', true), { k: 'reverse' }),
      el('div', { class: 'grid2 grid-tight' }, field('Discount', el('span', { class: 'pair' }, number(inv.discount, set(inv, 'discount'), { k: 'discount' }), pick([['percent', '%'], ['amount', sign]], inv.discountType, set(inv, 'discountType'), { 'aria-label': 'Percent or amount' }))), field('Shipping, ' + sign, number(inv.shipping, set(inv, 'shipping'), { k: 'shipping' }))),
      more ? el('div', { class: 'grid2' }, tick('Tax the shipping too', inv.shippingTaxed, set(inv, 'shippingTaxed')), field('Round the total', pick([['0', 'No rounding'], ['0.05', 'To 0.05'], ['0.1', 'To 0.10'], ['1', 'To a whole number']], String(inv.roundTo || 0), (v) => { inv.roundTo = Number(v); changed(); }))) : el('div', { class: 'row' }, button('More tax options', () => { open.moneyMore = true; changed(true); }, { ic: 'plus', kind: 'quiet' })),
      inv.payments.length ? el('h3', { class: 'minor' }, 'Money already received') : null,
      inv.payments.map((p, i) => el('div', { class: 'payrow' }, field('Date', text(p.date, set(p, 'date'), { type: 'date', k: 'p.d.' + p.id })), field('Amount', number(p.amount, (v) => { p.amount = Math.max(0, v); changed(); }, { k: 'p.a.' + p.id })), field('Note', text(p.note, (v) => { p.note = v.slice(0, 80); changed(); }, { k: 'p.n.' + p.id, placeholder: i ? 'Part payment' : 'Deposit', maxlength: 80 })), button('', () => { inv.payments.splice(i, 1); changed(true); }, { ic: 'close', kind: 'quiet', aria: 'Remove this payment' }))),
      el('div', { class: 'row' }, inv.payments.length < 50 ? button('Add a deposit or payment', () => { inv.payments.push({ id: 'p' + Date.now().toString(36), date: isoDate(app.today()), note: '', amount: 0 }); changed(true); }, { kind: 'quiet', ic: 'plus' }) : null));
  }
  // India: one rate to press, and the split follows from the two states.
  function gstPart() {
    const rates = gstRates(inv), from = sellerState(inv), auto = placeOf({ ...inv, place: '' }), short = (code) => STATES[code] || '';
    const rate = (r) => el('button', { type: 'button', class: 'rate' + (rates.includes(r) ? ' rate-on' : ''), 'aria-pressed': String(rates.includes(r)), 'data-k': 'gst.' + r, onclick: () => { const next = open.twoRates ? (rates.includes(r) ? rates.filter((x) => x !== r) : [rates[0], r]) : [r]; if (!next.length) return; setGst(inv, next); if (next.length > 1) inv.settings.showLineTax = true; changed(true); } }, r + '%');
    if (rates.length > 1) open.twoRates = true;
    const why = placeOf(inv) === ABROAD ? 'IGST, because it leaves India. At 0% it says “under bond or letter of undertaking”.' : !from ? 'Add your GSTIN or your state under “From you”, and the app picks CGST + SGST or IGST.' : betweenStates(inv) ? 'IGST: from ' + short(from) + ' to ' + short(placeOf(inv)) + '.' : 'CGST + ' + (inv.taxes.find((t) => /^(S|UT)GST$/.test(t.name))?.name || 'SGST') + ': you and the customer are both in ' + short(from) + '.';
    return [tick('Bill of supply: no GST on this one', inv.noGst, (v) => { inv.noGst = v; changed(true); }, { k: 'noGst' }),
      inv.noGst ? el('p', { class: 'field-hint' }, 'For exempt goods or the composition scheme. In that scheme also write “Composition taxable person, not eligible to collect tax on supplies” under Notes.') : [
        el('div', { class: 'rate-box' }, el('span', { class: 'field-name' }, 'GST rate'), el('div', { class: 'rates', role: 'group', 'aria-label': 'GST rate' }, GST_RATES.map(rate)), rates.length > 1 ? el('span', { class: 'field-hint' }, 'Lines take ' + rates[0] + '% unless you pick ' + rates[1] + '% on a line.') : null),
        el('div', { class: 'row' }, open.twoRates ? (rates.length > 1 ? null : el('p', { class: 'field-hint' }, 'Now press the second rate.')) : button('A second rate on some lines', () => { open.twoRates = true; changed(true); }, { kind: 'quiet', ic: 'plus' })),
        field('Place of supply', pick([['', auto ? placeName(auto) + ', worked out' : 'Not clear yet'], ...Object.keys(STATES).sort().map((c) => [c, placeName(c)]), [ABROAD, 'Outside India (export)']], inv.place, (v) => { inv.place = v; settleGst(inv); changed(true); }, { k: 'place' }), '', why)]];
  }
  const govRow = () => el('div', { class: 'todo' }, icon('check'), el('span', { class: 'todo-words' }, el('strong', {}, 'Government QR code added'), el('small', {}, 'IRN ' + inv.gov.irn.slice(0, 12) + '…')), button('Remove', () => { inv.gov = { irn: '', ack: '', qr: '' }; changed(true); }, { cls: 'btn-small' }));
  function govButton() {
    return button('Add the government QR code', () => {
      let typed = ''; const problem = el('div', {});
      const use = (text, close) => { const got = readGov(text); if (!got) { problem.replaceChildren(note('There is no signed QR code in that. Use the JSON file the portal gives back, or the long text of its signed QR code.', true)); return; } inv.gov = got; close(); changed(true); toast('It prints on the PDF now.'); };
      let shut = null; const file = filePicker('.json,.txt,application/json,text/plain', async ([f]) => use(await f.text(), shut));
      const box = sheet('Government QR code', [el('p', {}, 'Only for a business with a turnover above ₹5 crore, on sales to other businesses and exports. The e-invoice portal gives the code after you register the invoice there. No app can make it up.'), el('div', { class: 'row' }, file, button('Open the portal’s JSON file', () => file.click(), { ic: 'upload' })), field('Or paste what it gave you', text('', (v) => { typed = v; }, { rows: 4, k: 'gov' })), problem], { foot: (close) => [button('Cancel', close), button('Add it', () => use(typed, close), { kind: 'main' })] }); shut = box.close;
    }, { kind: 'quiet', ic: 'plus' });
  }
  // The file some customers must have: offered where it is used, and one press away for everyone else.
  const offersEinvoice = () => takesEinvoice(inv) && (!!inv.einvoice || open.einvoice || !inv.land || E_LANDS.has(inv.land));
  function detailsPart() {
    const due = text(inv.due, set(inv, 'due'), { type: 'date', k: 'due' }); due.disabled = inv.terms !== 'custom';
    const quote = inv.kind === 'quote' || inv.kind === 'estimate';
    return part('details', 'Number, dates', inv.date && formatDate(inv.date, 'short'),
      el('div', { class: 'grid2 grid-tight' }, field('Number', text(inv.number, set(inv, 'number'), { k: 'number', maxlength: 60 })), field('Type', pick(KINDS.map((k) => [k.id, k.name]), inv.kind, (v) => { const own = lib.numberTaken(inv.number, doc.id) || KINDS.some((k) => inv.number.startsWith(k.prefix)); inv.kind = v; if (own && doc.state === 'draft') inv.number = lib.freeNumber(v); changed(true); }, { k: 'kind' }))),
      el('div', { class: 'grid2 grid-tight' }, field('Date', text(inv.date, (v) => { if (v) { inv.date = v; if (inv.terms !== 'custom') due.value = dueFor(inv); changed(); } }, { type: 'date', k: 'date' })), field(quote ? 'Good for' : 'Terms', pick(TERMS.map((t) => [t.id, t.name]), inv.terms, set(inv, 'terms', true), { k: 'terms' }))),
      el('div', { class: 'grid2 grid-tight' }, field(quote ? 'Good until' : 'Due', due), field('Currency', pick(CURRENCIES.map((c) => [c.code, c.code + '  ' + c.sign.trim()]), inv.currency, set(inv, 'currency', true), { k: 'currency' }))),
      el('div', { class: 'grid2 grid-tight' }, field('Their PO number', text(inv.po, set(inv, 'po'), { k: 'po' })), field('Day of the work', text(inv.supplied, set(inv, 'supplied'), { type: 'date', k: 'supplied' }), '', 'If another day')),
      el('h3', { class: 'minor' }, 'Your own fields'), inv.extra.map((x, i) => el('div', { class: 'taxrow' }, field('Name', text(x.name, set(x, 'name'), { k: 'x.n.' + i, placeholder: 'Project', maxlength: 40 })), field('Says', text(x.value, set(x, 'value'), { k: 'x.v.' + i, maxlength: 120 })), button('', () => { inv.extra.splice(i, 1); changed(true); }, { ic: 'close', kind: 'quiet', aria: 'Remove this field' }))),
      inv.extra.length < 6 ? el('div', { class: 'row' }, button('Add a field', () => { inv.extra.push({ name: '', value: '' }); changed(true); form.querySelector('[data-k="x.n.' + (inv.extra.length - 1) + '"]')?.focus(); }, { kind: 'quiet', ic: 'plus' })) : null,
      takesEinvoice(inv) && !offersEinvoice() ? el('div', { class: 'row' }, button('E-invoice for Europe', () => { open.einvoice = true; changed(true); openPart('einvoice'); }, { kind: 'quiet', ic: 'check' })) : null);
  }
  // The country decides what the number is called, what the page says and what is checked before it goes out.
  function taxIdPart() {
    const f = inv.from, rules = landRules(inv.land), wrong = el('div', { role: 'status' }), say = () => { const why = idTrouble(inv.land, f.taxId); if (wrong.textContent !== why) wrong.replaceChildren(...(why ? [note(why, true)] : [])); };
    // On the very first invoice the money follows the country too.
    const pickLand = (v) => { inv.land = v; if (!lib.meta.business && moneyOf(v)) { inv.currency = moneyOf(v); if (v === 'IN') inv.settings.numbers = 'in'; } if (v !== 'IN') { inv.place = ''; inv.noGst = false; if (gstRates(inv).length) inv.taxes = [{ id: 't1', name: landRules(v)?.tax || 'Tax', rate: 0 }]; } else if (f.taxId.trim()) inv.settings.showCode = true; settleGst(inv); const [t] = inv.taxes; if (inv.taxes.length === 1 && !t.rate && landRules(v)) t.name = landRules(v).tax; changed(true); };
    const typed = (v) => { f.taxId = v; say(); const seen = landOfId(v); if (seen && seen !== inv.land) { pickLand(seen); return; } const code = inv.land === 'IN' && seen === 'IN' && !inv.settings.showCode; if (code) inv.settings.showCode = true; changed(settleGst(inv) || code); };
    say();
    return [el('div', { class: 'grid2' }, field('Country', pick([['', 'Pick yours'], ...COUNTRIES.map((c) => [c.code, c.name])], inv.land, pickLand, { k: 'land' })), field(inv.land === 'US' ? 'Tax ID, if you want one' : 'Your ' + idName(inv.land, 'tax ID').replace(/\.$/, ''), text(f.taxId, typed, { k: 'from.tax', placeholder: rules?.like || '' }))), wrong,
      wantsPortal(inv.land) ? el('p', { class: 'field-hint' }, portalWords(countryName(inv.land))) : null];
  }
  function fromPart() {
    const f = inv.from, logo = filePicker('image/*,.heic,.svg', async ([file]) => { try { inv.logo = await pictureFrom(file); changed(true); } catch (error) { toast(error.message, { bad: true }); } });
    return part('from', 'From you', f.name || 'Not filled in', field('Business or your name', text(f.name, set(f, 'name'), { k: 'from.name', autocapitalize: 'words' })), field('Address', text(f.address, settle(f, 'address'), { rows: 2, k: 'from.address' })), taxIdPart(),
      el('div', { class: 'grid2' }, field('Email', text(f.email, set(f, 'email'), { type: 'email', k: 'from.email' })), field('Phone', text(f.phone, set(f, 'phone'), { type: 'tel', k: 'from.phone' }))), field('Website', text(f.website, set(f, 'website'), { k: 'from.web' })),
      el('div', { class: 'row' }, logo, inv.logo ? el('img', { class: 'logo-show', src: inv.logo.data, alt: 'Your logo' }) : null, button(inv.logo ? 'Change logo' : 'Add your logo', () => logo.click(), { ic: 'upload' }), inv.logo ? button('Remove', () => { inv.logo = null; changed(true); }, { kind: 'quiet' }) : null));
  }
  // Why there is no code yet: said again after every key, because a name or an address elsewhere can be the reason.
  const whyPay = el('div', {});
  function paintPay() {
    const pay = inv.pay, why = pay.type === 'none' ? '' : pay.type === 'link' ? (pay.url.trim() && !payUrl(inv) ? 'That isn’t a web address. It should start with https://' : '') : payString(inv).why;
    if (whyPay.textContent !== why) whyPay.replaceChildren(...(why ? [note(why, true)] : []));
  }
  function wordsPart() {
    const pay = inv.pay, sign = filePicker('image/*,.heic', async ([file]) => { try { inv.signatureImage = await pictureFrom(file, 600, 200); inv.settings.signature = true; changed(true); } catch (error) { toast(error.message, { bad: true }); } });
    return part('words', 'Payment', [inv.payment.trim() || inv.pay.type !== 'none' ? 'Filled in' : '', inv.signatureImage ? 'signed' : ''].filter(Boolean).join(', ') || 'Bank, terms, notes',
      field('How to pay', text(inv.payment, set(inv, 'payment'), { rows: 3, k: 'payment', placeholder: 'Bank, account number, sort code' })),
      field('A code or link to pay', pick([['none', 'None'], ['link', 'My payment link (PayPal, Stripe, Wise…)'], ['epc', 'Bank transfer in euros (SEPA code)'], ['swiss', 'Swiss QR-bill'], ['upi', 'UPI (India)'], ['pix', 'Pix (Brazil)']], pay.type, set(pay, 'type', true), { k: 'pay.type' })),
      pay.type === 'link' ? field('Your payment link', text(pay.url, set(pay, 'url'), { k: 'pay.url', type: 'url', inputmode: 'url', placeholder: 'https://paypal.me/you' }), '', '{amount} and {number} in the link are filled in for you.') : null,
      pay.type === 'epc' ? [el('div', { class: 'grid2' }, field('IBAN', text(pay.iban, set(pay, 'iban'), { k: 'pay.iban' })), field('BIC, if you have it', text(pay.bic, set(pay, 'bic'), { k: 'pay.bic' }))), field('Name on the account', text(pay.name, set(pay, 'name'), { k: 'pay.name', placeholder: inv.from.name }))] : null,
      pay.type === 'upi' ? el('div', { class: 'grid2' }, field('UPI ID', text(pay.upi, set(pay, 'upi'), { k: 'pay.upi', placeholder: 'name@bank' })), field('Name', text(pay.name, set(pay, 'name'), { k: 'pay.name', placeholder: inv.from.name }))) : null,
      pay.type === 'swiss' ? [el('div', { class: 'grid2' }, field('Your IBAN', text(pay.iban, set(pay, 'iban'), { k: 'pay.iban', placeholder: 'CH…' })), field('Name on the account', text(pay.name, set(pay, 'name'), { k: 'pay.name', placeholder: inv.from.name }))), note('The payment slip goes at the foot of the last page. Your address comes from “From you”.')] : null,
      pay.type === 'pix' ? [field('Pix key', text(pay.pix, set(pay, 'pix'), { k: 'pay.pix', placeholder: 'CPF, CNPJ, e-mail, +55 phone or random key' })), el('div', { class: 'grid2' }, field('Name on the account', text(pay.name, set(pay, 'name'), { k: 'pay.name', placeholder: inv.from.name })), field('Your city', text(pay.city, set(pay, 'city'), { k: 'pay.city' })))] : null,
      whyPay,
      field('Notes', text(inv.notes, set(inv, 'notes'), { rows: 2, k: 'notes', placeholder: 'Thank you for your business.' })), field('Terms', text(inv.termsText, set(inv, 'termsText'), { rows: 2, k: 'termsText', placeholder: 'Payment is due within 30 days.' })),
      el('div', { class: 'row' }, sign, inv.signatureImage ? el('img', { class: 'logo-show', src: inv.signatureImage.data, alt: 'Your signature' }) : null, button(inv.signatureImage ? 'Sign again' : 'Sign it', () => signSheet((pic) => { inv.signatureImage = pic; inv.settings.signature = true; changed(true); }), { ic: 'pencil' }), button('Use a picture', () => sign.click(), { kind: 'quiet' }), inv.signatureImage ? button('Remove', () => { inv.signatureImage = null; inv.settings.signature = false; changed(true); }, { kind: 'quiet' }) : null),
      tick('A line for a signature', inv.settings.signature, (v) => { inv.settings.signature = v; if (!v) inv.signatureImage = null; changed(true); }));
  }
  function photosPart() {
    const add = async (files) => {
      const room = MAX_PHOTOS - inv.photos.length, failed = [];
      for (const file of files.slice(0, room)) { try { inv.photos.push(await photoFrom(file)); } catch (error) { failed.push(error.message); } }
      changed(true);
      if (failed.length) toast(failed.length === 1 ? failed[0] : failed.length + ' pictures couldn’t be read.', { bad: true }); else if (files.length > room) toast('Up to ' + MAX_PHOTOS + ' photos on one invoice. The rest were left out.', { bad: true });
    };
    const chooser = filePicker('image/*,.heic', add, { multiple: true }), move = (i, to) => { inv.photos.splice(to, 0, inv.photos.splice(i, 1)[0]); changed(true); };
    return part('photos', 'Photos', inv.photos.length ? inv.photos.length + (inv.photos.length === 1 ? ' photo' : ' photos') : '', chooser,
      inv.photos.map((p, i) => el('div', { class: 'photorow' }, el('img', { src: p.data, alt: p.caption || 'Photo ' + (i + 1) }), field('Words under it', text(p.caption, set(p, 'caption'), { k: 'ph.' + i, maxlength: 200, placeholder: 'Before' })), el('span', { class: 'photo-acts' }, i ? button('', () => move(i, i - 1), { ic: 'up', kind: 'quiet', aria: 'Move photo ' + (i + 1) + ' up' }) : null, button('', () => { const [gone] = inv.photos.splice(i, 1); changed(true); toast('Photo removed.', { action: 'Undo', run: () => { inv.photos.splice(i, 0, gone); changed(true); } }); }, { ic: 'close', kind: 'quiet', aria: 'Remove photo ' + (i + 1) })))),
      inv.photos.length < MAX_PHOTOS ? el('div', { class: 'row' }, button('Add photos', () => chooser.click(), { ic: 'camera' })) : null, note('Printed on the last page.'));
  }
  // For yourself, never on the page.
  function notesPiece() {
    const at = () => [doc.id && 'doc:' + doc.id], n = notesAt(lib.notes.values(), ...at()).length, again = () => { if (tab === 'form') paint(); };
    return part('notes', 'My notes', n ? n + (n === 1 ? ' note' : ' notes') : '', notesPart(app, at, async () => { if (!doc.id || saving) await keep(); return doc.id ? { at: 'doc:' + doc.id, about: aboutDoc(now()) } : null; }, { title: '', after: again }));
  }
  const ctx = { app, get: () => inv, changed, snapshot, part, open, openPart: (k) => openPart(k), form };
  function paint() {
    if (tab === 'design') { form.replaceChildren(...[designPanel(ctx)].flat(2).filter(Boolean)); return; }
    form.replaceChildren(...[toPart(), linesPart(), moneyPart(), detailsPart(), fromPart(), wordsPart(), photosPart(), notesPiece(), offersEinvoice() ? einvoiceSection(ctx) : null].filter(Boolean));
    paintSums(); paintPay();
  }

  // ---------- The frame ----------
  const two = el('div', { class: 'two', data: { tab } }, form, el('div', { class: 'two-side' }, page.node));
  const tabs = segments([['form', 'Details', 'pencil'], ['design', 'Design', 'brush'], ['page', 'Preview', 'eye']], tab, (v) => setTab(v), { label: 'Show', cls: 'maker-tabs' });
  function setTab(next) { tab = next; two.dataset.tab = next; tabs.paint(next); if (next !== 'page') paint(); if (next !== 'form') page.soon(0); window.scrollTo(0, 0); }
  const blank = () => !inv.lines.some((l) => l.description.trim() || l.rate) && !inv.to.name.trim();
  const save = button('Save or send', () => flushThen(async () => { if (!doc.id && !blank()) await keep(); savePanel(app, { doc: now(), invoice: snapshot(), checks: checksFor(app, now()), done: async (sent) => { if (sent && doc.state === 'draft') await markSent(app, lib.docs.get(doc.id) || now(), true); if (doc.id) reload(); } }); }), { kind: 'main', ic: 'sent' });
  const more = button('', () => flushThen(async () => { if (!doc.id) await keep(); docMenu(app, lib.docs.get(doc.id) || now()); }), { ic: 'more', kind: 'quiet', aria: 'More' });
  const node = [app.top(kindOf(inv).name + ' ' + (inv.number || ''), { back: 'invoices', actions: [more] }), warn, head, tabs, two, el('div', { class: 'dock dock-bar' }, sum, save)];
  paint(); paintHead();
  return { node, title: kindOf(inv).name, ready: () => { page.draw(); if (fresh && matchMedia('(hover: hover)').matches) form.querySelector('[data-k="to.name"]')?.focus({ preventScroll: true }); },
    leave: async () => { await flush(); page.stop(); removeEventListener('pagehide', parting); document.removeEventListener('visibilitychange', hidden); } };
}
