// The invoice maker page: the form on the left, the real PDF on the right,
// redrawn as you type. Sums come from invoice-model.js and the page from
// invoice-pdf.js; this file is only the form. Your details, customers and
// items are remembered in this browser and nowhere else.
import * as libs from './libs.js';
import { saveBlob } from './island.js';
import { KINDS, TEMPLATES, CURRENCIES, NUMBER_STYLES, DATE_STYLES, TERMS, LABELS, emptyInvoice, emptyLine, sampleInvoice, normalize, totals, formatMoney, dueFor, nextNumber, numberFor, toSheets, linesFromRows, invoicesFromRows, payString, isoDate, kindOf, templateOf, parseNumber, formatDate } from './invoice-model.js';
import { invoicePdf } from './invoice-pdf.js';
import { loadStore, saveStore } from './invoice-store.js';
import { EVERY, makeRepeat, dueList, fillRepeat, reminderIcs } from './invoice-plan.js';
import { einvoicePanel, takesEinvoice } from './einvoice-ui.js';
import { readEinvoice, makerFromEinvoice } from './einvoice.js';

// Starting points only: tax rates change, so every rate stays editable.
const TAX_PRESETS = [
  ['No tax', [['Tax', 0]]], ['US sales tax (type your rate)', [['Sales tax', 0]]], ['UK VAT 20%', [['VAT', 20]]], ['Germany USt 19%', [['USt', 19]]], ['France TVA 20%', [['TVA', 20]]], ['EU VAT (type your rate)', [['VAT', 0]]],
  ['India GST 18% (CGST + SGST)', [['CGST', 9], ['SGST', 9]]], ['India IGST 18%', [['IGST', 18]]], ['Canada GST 5%', [['GST', 5]]], ['Canada HST 13%', [['HST', 13]]], ['Canada GST 5% + PST 7%', [['GST', 5], ['PST', 7]]], ['Australia GST 10%', [['GST', 10]]], ['New Zealand GST 15%', [['GST', 15]]],
];
const SAMPLE_SHEET = [['Invoice number', 'Customer', 'Address', 'Email', 'Date', 'Due date', 'Description', 'Quantity', 'Unit', 'Price', 'Tax'],
  ['INV-0101', 'Northwind Traders Inc.', '200 Market Avenue; Seattle, WA 98101', 'ap@northwind.example', '2026-03-09', '2026-04-08', 'Website redesign', 1, 'project', 4200, '8.5%'],
  ['INV-0101', '', '', '', '', '', 'Copywriting', 12, 'hours', 85, '8.5%'],
  ['INV-0102', 'Pine & Co', '3 Mill Lane; Leeds LS1 4AB', 'accounts@pine.example', '2026-03-09', '', 'Monthly retainer', 1, 'month', 1500, '8.5%']];

// The invoice reader hands over what it read: "Open in the invoice maker".
// A page that was built earlier and then replaced by another tool is no longer on screen: it must not take the invoice.
let waiting = null, receive = null, onScreen = () => false;
export function handToInvoice(invoice) { if (receive && onScreen()) receive(invoice); else waiting = invoice; }

const browserStore = () => { try { return window.localStorage; } catch { return null; } };

export async function rowsOfSheet(file) {
  const ext = (file.name.split('.').pop() || '').toLowerCase(), bytes = new Uint8Array(await file.arrayBuffer()), data = await import('./conv-data.js');
  if (ext === 'xlsx' || ext === 'xlsm') return (await data.readXlsx(bytes)).sheets[0].rows;
  if (ext === 'ods') return (await data.readOds(bytes)).sheets[0].rows;
  return data.parseDelimited(new TextDecoder().decode(bytes));
}

// kind: 'receipt' or 'quote' opens the same maker with that type chosen (the Receipt maker and Quote maker cards).
// Each of those keeps its own draft, so moving between the three never overwrites another one.
// The open page's "save what is waiting" (one page at a time), called when the tab is hidden or closed.
let leaving = null;
if (typeof addEventListener === 'function') for (const name of ['pagehide', 'visibilitychange']) addEventListener(name, () => { if (name === 'pagehide' || document.visibilityState === 'hidden') leaving?.(); });

export function invoicePage({ el, button, note, pickFile, onDrop, kind = 'invoice' }) {
  const now = () => new Date(), storage = browserStore(), slot = KINDS.some((k) => k.id === kind) && kind !== 'invoice' ? kind : '';
  let store = loadStore(storage), warned = false;
  // A new invoice starts from what you used last: your details, look, taxes and wording.
  const fresh = () => {
    const inv = emptyInvoice(now()), b = store.business;
    if (b) Object.assign(inv, { from: b.from, logo: b.logo, signatureImage: b.signatureImage, taxes: b.taxes, currency: b.currency, taxMode: b.taxMode, payment: b.payment, pay: b.pay, termsText: b.termsText, notes: b.notes, terms: b.terms, settings: b.settings });
    inv.kind = slot || 'invoice';
    inv.number = numberFor(store.numbers, inv.kind);
    return normalize(inv, now());
  };
  const saved = slot ? store.drafts[slot] : store.draft;
  let inv = saved ? normalize(saved, now()) : fresh();
  let saveTimer = 0, drawTimer = 0, run = 0, urls = [];
  const status = el('p', { class: 'dev-note inv-status', role: 'status' }, '');
  const say = (text, bad = false) => { status.textContent = text; status.classList.toggle('dev-bad', bad); };
  const keepNow = () => {
    saveTimer = 0;
    if (slot) store.drafts = { ...store.drafts, [slot]: inv }; else store.draft = inv;
    // A full or locked storage never stops the page: the open draft is kept first, and you are told once.
    const done = storage ? saveStore(storage, store) : 'failed';
    if (done !== 'saved' && !warned) { warned = true; say(done === 'trimmed' ? 'This browser’s storage is full: your draft is kept, but older customers and items may not be. Save to reopen later to be safe.' : 'This browser won’t keep your draft. Use “Save to reopen later” before you leave.', true); }
  };
  const keep = () => { clearTimeout(saveTimer); saveTimer = setTimeout(keepNow, 500); };
  // Closing or reloading the tab within that half second must not lose the last thing typed.
  leaving = () => { if (saveTimer) { clearTimeout(saveTimer); keepNow(); } };
  const snapshot = () => normalize(JSON.parse(JSON.stringify(inv)), now());
  const fileName = (i) => (kindOf(i).name + ' ' + (i.number || '')).trim().replace(/[^\p{L}\p{N}.\- ]+/gu, '-');

  const form = el('div', { class: 'inv-form' }), pages = el('div', { class: 'inv-pages', 'aria-label': 'Preview' }), sums = el('div', { class: 'inv-sums' });
  const amounts = [];

  function paintSums() {
    const t = totals(inv), m = (v) => formatMoney(v, inv.currency, inv.settings.numbers), row = (name, value, strong) => el('div', { class: 'inv-sum' + (strong ? ' inv-sum-strong' : '') }, el('span', {}, name), el('span', {}, value));
    amounts.forEach((cell, i) => { if (t.lines[i]) cell.textContent = m(t.lines[i].net); });
    sums.replaceChildren(row('Subtotal', m(t.subtotal)), ...(t.discount ? [row('Discount', m(-t.discount))] : []), ...(t.shipping ? [row('Shipping', m(t.shipping))] : []), ...t.taxes.map((x) => row(x.name + ' ' + x.rate + '%' + (inv.taxMode === 'inclusive' ? ' (included)' : ''), m(x.amount))), ...(t.rounding ? [row('Rounding', m(t.rounding))] : []), row('Total', m(t.total), !t.paid), ...(t.paid ? [row('Paid', m(-t.paid)), row('Balance due', m(t.balance), true)] : []),
      ...(t.overpaid ? [note('The payments are ' + m(t.overpaid) + ' more than the total.', true)] : []), ...(t.exact ? [] : [note('Amounts this large can’t be added up to the cent. Check the total.', true)]));
  }
  async function draw() {
    const mine = ++run;
    try {
      const { bytes, pages: count } = await invoicePdf(snapshot(), libs);
      const { renderPages } = await import('./conv-pdf.js');
      const { images } = await renderPages(bytes.slice(), { scale: 1.7, type: 'image/png', pages: Array.from({ length: Math.min(count, 3) }, (_, i) => i + 1) });
      if (mine !== run) return;
      urls.forEach((u) => URL.revokeObjectURL(u));
      urls = [];
      pages.replaceChildren(...images.map((p) => { const u = URL.createObjectURL(p.blob); urls.push(u); return el('img', { src: u, alt: 'Page ' + p.page + ' of the invoice' }); }), ...(count > 3 ? [note(count + ' pages. The first 3 are shown; the PDF has them all.')] : []));
    } catch (error) { if (mine === run) say('The preview couldn’t be drawn: ' + (error.message || 'unknown problem'), true); }
  }
  function changed(rebuild = false) {
    if (inv.terms !== 'custom') inv.due = dueFor(inv);
    keep();
    if (rebuild) render(); else { paintSums(); einv.refresh(); }
    clearTimeout(drawTimer); drawTimer = setTimeout(draw, 350);
  }

  // ---------- Form pieces ----------
  const field = (label, control, cls = '') => el('label', { class: 'inv-field ' + cls }, el('span', {}, label), control);
  const text = (value, set, props = {}) => { const node = el(props.rows ? 'textarea' : 'input', { ...(props.rows ? {} : { type: 'text' }), autocomplete: 'off', ...props }); node.value = value ?? ''; node.addEventListener('input', () => { set(node.value); changed(); }); return node; };
  const number = (value, set, props = {}) => text(value || value === 0 && props.zero ? String(value) : '', (v) => set(Math.abs(parseNumber(v) ?? 0) * (props.signed && /^\s*-/.test(v) ? -1 : 1)), { inputmode: 'decimal', class: 'inv-num', placeholder: '0', ...props });
  const pick = (options, value, set, rebuild = false) => { const node = el('select', {}, options.map(([v, name]) => el('option', { value: v }, name))); node.value = value; node.addEventListener('change', () => { set(node.value); changed(rebuild); }); return node; };
  const tick = (label, value, set, rebuild = false) => { const box = el('input', { type: 'checkbox' }); box.checked = !!value; box.addEventListener('change', () => { set(box.checked); changed(rebuild); }); return el('label', { class: 'inv-tick' }, box, label); };
  const group = (title, open, ...children) => { const d = el('details', { class: 'inv-group' }, el('summary', {}, title), el('div', { class: 'inv-group-body' }, children)); d.open = open; d.addEventListener('toggle', () => { opened[title] = d.open; }); return d; };
  const opened = { 'From (you)': true, 'Bill to': true, 'Lines': true };
  const isOpen = (title) => !!opened[title];
  const einv = einvoicePanel({ el, button, field, text, pick, group, isOpen, opened, get: () => inv, changed: (rebuild) => changed(rebuild), render: () => render(), say, saveBlob, snapshot, remember: (done) => remember(done), hybridPdf: (done, hybrid) => invoicePdf(done, libs, { hybrid }) });

  async function setLogo(file) {
    try {
      const bmp = await createImageBitmap(file), k = Math.min(1, 600 / Math.max(bmp.width, bmp.height)), canvas = el('canvas', {});
      canvas.width = Math.max(1, Math.round(bmp.width * k)); canvas.height = Math.max(1, Math.round(bmp.height * k));
      const c = canvas.getContext('2d'); c.drawImage(bmp, 0, 0, canvas.width, canvas.height);
      let data = canvas.toDataURL('image/png');
      if (data.length > 600_000) { c.globalCompositeOperation = 'destination-over'; c.fillStyle = '#fff'; c.fillRect(0, 0, canvas.width, canvas.height); data = canvas.toDataURL('image/jpeg', 0.9); }
      inv.logo = { data, width: canvas.width, height: canvas.height };
      changed(true);
    } catch { say('That picture couldn’t be read. Use a PNG or JPG logo.', true); }
  }
  // A signature: a picture of one, or drawn here with a finger or the mouse. Kept small, with its see-through background.
  function keepSignature(source, w, h) {
    const k = Math.min(1, 600 / w, 200 / h), canvas = el('canvas', {});
    canvas.width = Math.max(1, Math.round(w * k)); canvas.height = Math.max(1, Math.round(h * k));
    canvas.getContext('2d').drawImage(source, 0, 0, canvas.width, canvas.height);
    const data = canvas.toDataURL('image/png');
    if (data.length > 900_000) throw new Error('too big');
    inv.signatureImage = { data, width: canvas.width, height: canvas.height }; inv.settings.signature = true;
    changed(true);
  }
  async function setSignature(file) {
    try { const bmp = await createImageBitmap(file); keepSignature(bmp, bmp.width, bmp.height); say('Signature added. It is drawn above the signature line.'); }
    catch { say('That picture couldn’t be used. Use a PNG or JPG of your signature, ideally on white or see-through.', true); }
  }
  let padOpen = false;
  function signPad() {
    const pad = el('canvas', { class: 'inv-pad', width: 600, height: 200, 'aria-label': 'Draw your signature here' }), c = pad.getContext('2d');
    let drawing = false, any = false;
    c.lineWidth = 3; c.lineCap = 'round'; c.lineJoin = 'round'; c.strokeStyle = '#111';
    const at = (e) => { const r = pad.getBoundingClientRect(); return [(e.clientX - r.left) * pad.width / (r.width || 1), (e.clientY - r.top) * pad.height / (r.height || 1)]; };
    pad.addEventListener('pointerdown', (e) => { drawing = true; any = true; pad.setPointerCapture?.(e.pointerId); c.beginPath(); c.moveTo(...at(e)); c.lineTo(...at(e)); c.stroke(); e.preventDefault(); });
    pad.addEventListener('pointermove', (e) => { if (!drawing) return; c.lineTo(...at(e)); c.stroke(); e.preventDefault(); });
    for (const end of ['pointerup', 'pointercancel', 'pointerleave']) pad.addEventListener(end, () => { drawing = false; });
    return el('div', { class: 'inv-pad-box' }, pad, el('div', { class: 'dev-row' },
      button('Use this signature', () => { if (!any) { say('Draw your signature in the box first.', true); return; } padOpen = false; keepSignature(pad, pad.width, pad.height); say('Signature added. It is drawn above the signature line.'); }),
      button('Clear', () => { c.clearRect(0, 0, pad.width, pad.height); any = false; }), button('Cancel', () => { padOpen = false; render(); })));
  }

  function render() {
    amounts.length = 0;
    const currencySign = () => CURRENCIES.find((c) => c.code === inv.currency)?.sign.trim() || inv.currency;
    const s = inv.settings, logoInput = pickFile('image/png,image/jpeg,image/webp', setLogo);
    const look = group('Type and look', isOpen('Type and look'),
      el('div', { class: 'inv-grid' },
        field('Type', pick(KINDS.map((k) => [k.id, k.name]), inv.kind, (v) => { inv.kind = v; }, true)),
        field('Look', pick(TEMPLATES.map((t) => [t.id, t.name]), s.template, (v) => { s.template = v; s.accent = ''; }, true)),
        field('Colour', (() => { const c = el('input', { type: 'color', class: 'dev-swatch' }); c.value = '#' + (s.accent || templateOf(inv).accent); c.addEventListener('input', () => { s.accent = c.value.slice(1).toUpperCase(); changed(); }); return c; })()),
        field('Letters', pick([['', 'As the look has it'], ['sans', 'Plain'], ['serif', 'Classic serif'], ['mono', 'Typewriter']], s.font || '', (v) => { s.font = v; })),
        field('Paper', pick([['A4', 'A4'], ['Letter', 'US Letter']], s.page, (v) => { s.page = v; }))));

    const from = group('From (you)', isOpen('From (you)'),
      el('div', { class: 'inv-grid' },
        field('Business or your name', text(inv.from.name, (v) => { inv.from.name = v; }), 'inv-wide'),
        field('Address', text(inv.from.address, (v) => { inv.from.address = v; }, { rows: 3 }), 'inv-wide'),
        field('Email', text(inv.from.email, (v) => { inv.from.email = v; }, { type: 'email' })), field('Phone', text(inv.from.phone, (v) => { inv.from.phone = v; })),
        field('Website', text(inv.from.website, (v) => { inv.from.website = v; })), field('Tax ID (VAT, GSTIN, EIN…)', text(inv.from.taxId, (v) => { inv.from.taxId = v; }))),
      el('div', { class: 'dev-row' }, logoInput, button(inv.logo ? 'Change logo' : 'Add logo', () => logoInput.click()), inv.logo ? button('Remove logo', () => { inv.logo = null; changed(true); }) : null));

    const clientPick = store.clients.length ? pick([['', 'Saved customers…'], ...store.clients.map((c, i) => [String(i), c.name])], '', (v) => { if (v !== '') inv.to = { ...emptyInvoice().to, ...store.clients[Number(v)] }; }, true) : null;
    const to = group('Bill to', isOpen('Bill to'),
      clientPick ? el('div', { class: 'dev-row' }, clientPick, button('Forget this customer', () => { store.clients = store.clients.filter((c) => c.name !== inv.to.name); changed(true); })) : null,
      el('div', { class: 'inv-grid' },
        field('Customer', text(inv.to.name, (v) => { inv.to.name = v; }), 'inv-wide'),
        field('Address', text(inv.to.address, (v) => { inv.to.address = v; }, { rows: 3 }), 'inv-wide'),
        field('Email', text(inv.to.email, (v) => { inv.to.email = v; }, { type: 'email' })), field('Their tax ID', text(inv.to.taxId, (v) => { inv.to.taxId = v; })),
        field('Ship to, if different', text(inv.shipTo, (v) => { inv.shipTo = v; }, { rows: 2 }), 'inv-wide')));

    const dueBox = text(inv.due, (v) => { inv.due = v; }, { type: 'date' });
    dueBox.disabled = inv.terms !== 'custom';
    const used = store.numbers.includes(inv.number) ? note('You have already downloaded ' + inv.number + ' on this device. “Next invoice” gives a new number.') : null;
    const details = group('Number and dates', isOpen('Number and dates'),
      el('div', { class: 'inv-grid' },
        field('Number', text(inv.number, (v) => { inv.number = v; })), field('Date', text(inv.date, (v) => { if (v) inv.date = v; }, { type: 'date' })),
        field('Terms', pick(TERMS.map((t) => [t.id, t.name]), inv.terms, (v) => { inv.terms = v; }, true)), field('Due', dueBox),
        field('PO number', text(inv.po, (v) => { inv.po = v; })), field('Currency', pick(CURRENCIES.map((c) => [c.code, c.code + '  ' + c.sign.trim()]), inv.currency, (v) => { inv.currency = v; }, true))), used);

    // Lines: a table, one row each.
    const items = el('datalist', { id: 'inv-items' }, store.items.map((i) => el('option', { value: i.description })));
    const taxChoices = [['', 'All taxes'], ['none', 'No tax'], ...inv.taxes.map((t) => [t.id, t.name + ' ' + t.rate + '%'])];
    const head = ['Description', 'Qty', ...(s.showUnit ? ['Unit'] : []), 'Price', ...(s.showLineDiscount ? ['Discount'] : []), ...(s.showLineTax ? ['Tax'] : []), 'Amount', ''];
    const rows = inv.lines.map((line, i) => {
      const what = text(line.description, (v) => { line.description = v; }, { list: 'inv-items', placeholder: 'What you sold or did', 'aria-label': 'Description', class: 'inv-what' });
      what.addEventListener('change', () => { const known = store.items.find((x) => x.description === line.description); if (known && !line.rate) { line.rate = known.rate; line.unit = line.unit || known.unit || ''; changed(true); } });
      const amount = el('output', { class: 'inv-amount' }, '');
      amounts.push(amount);
      const disc = () => { const type = el('button', { type: 'button', class: 'text-button inv-mini', 'data-tip': 'Switch between percent and an amount', onclick: () => { line.discountType = line.discountType === 'percent' ? 'amount' : 'percent'; changed(true); } }, line.discountType === 'percent' ? '%' : currencySign()); return el('span', { class: 'inv-pair' }, number(line.discount, (v) => { line.discount = v; }, { 'aria-label': 'Discount' }), type); };
      return el('tr', {},
        el('td', {}, what, s.showDetails ? text(line.details, (v) => { line.details = v; }, { placeholder: 'More detail (optional)', 'aria-label': 'Details', class: 'inv-details' }) : null),
        el('td', {}, number(line.quantity, (v) => { line.quantity = v; }, { 'aria-label': 'Quantity', signed: true, zero: true })),
        s.showUnit ? el('td', {}, text(line.unit, (v) => { line.unit = v; }, { 'aria-label': 'Unit', class: 'inv-unit', placeholder: 'hours' })) : null,
        el('td', {}, number(line.rate, (v) => { line.rate = v; }, { 'aria-label': 'Price', signed: true })),
        s.showLineDiscount ? el('td', {}, disc()) : null,
        s.showLineTax ? el('td', {}, pick(taxChoices, line.tax === null ? '' : line.tax, (v) => { line.tax = v === '' ? null : v; })) : null,
        el('td', { class: 'inv-amount-cell' }, amount),
        el('td', { class: 'inv-line-buttons' },
          i ? el('button', { type: 'button', class: 'text-button inv-mini', 'aria-label': 'Move line up', 'data-tip': 'Move up', onclick: () => { inv.lines.splice(i - 1, 0, inv.lines.splice(i, 1)[0]); changed(true); } }, '↑') : null,
          el('button', { type: 'button', class: 'text-button inv-mini', 'aria-label': 'Remove line', 'data-tip': 'Remove this line', onclick: () => { inv.lines.splice(i, 1); if (!inv.lines.length) inv.lines.push(emptyLine()); changed(true); } }, '✕')));
    });
    const lines = group('Lines', isOpen('Lines'), items,
      el('div', { class: 'inv-scroll' }, el('table', { class: 'inv-lines' }, el('thead', {}, el('tr', {}, head.map((h) => el('th', {}, h)))), el('tbody', {}, rows))),
      el('div', { class: 'dev-row' }, button('Add a line', () => { inv.lines.push(emptyLine()); changed(true); form.querySelector('.inv-lines tbody tr:last-child .inv-what')?.focus(); }),
        tick('Unit', s.showUnit, (v) => { s.showUnit = v; }, true), tick('Discount per line', s.showLineDiscount, (v) => { s.showLineDiscount = v; }, true), tick('Tax per line', s.showLineTax, (v) => { s.showLineTax = v; }, true), tick('Details', s.showDetails, (v) => { s.showDetails = v; }, true)),
      sums);

    const preset = pick([['', 'Tax presets…'], ...TAX_PRESETS.map(([name], i) => [String(i), name])], '', (v) => { if (v === '') return; inv.taxes = TAX_PRESETS[Number(v)][1].map(([name, rate], i) => ({ id: 't' + (i + 1), name, rate })); for (const l of inv.lines) if (l.tax && l.tax !== 'none') l.tax = null; }, true);
    const taxRows = inv.taxes.map((t, i) => el('div', { class: 'dev-row' },
      field('Tax name', text(t.name, (v) => { t.name = v; })), field('Rate %', number(t.rate, (v) => { t.rate = Math.min(100, v); })),
      i ? tick('On top of the taxes above', t.compound, (v) => { if (v) t.compound = true; else delete t.compound; }) : null,
      inv.taxes.length > 1 ? button('Remove', () => { inv.taxes.splice(i, 1); for (const l of inv.lines) if (l.tax === t.id) l.tax = null; changed(true); }) : null));
    const money = group('Tax, discount and payments', isOpen('Tax, discount and payments'),
      el('div', { class: 'dev-row' }, preset, note('Rates change. Check yours.')), ...taxRows,
      el('div', { class: 'dev-row' }, inv.taxes.length < 6 ? button('Add another tax', () => { inv.taxes.push({ id: 't' + Date.now().toString(36), name: 'Tax', rate: 0 }); changed(true); }) : null,
        field('Prices', pick([['exclusive', 'Tax is added on top'], ['inclusive', 'Prices already include tax']], inv.taxMode, (v) => { inv.taxMode = v; })),
        tick('Reverse charge (customer pays the VAT)', inv.reverseCharge, (v) => { inv.reverseCharge = v; })),
      el('div', { class: 'inv-grid' },
        field('Discount on the whole invoice', el('span', { class: 'inv-pair' }, number(inv.discount, (v) => { inv.discount = v; }), pick([['percent', '%'], ['amount', currencySign()]], inv.discountType, (v) => { inv.discountType = v; }))),
        field('Shipping', el('span', { class: 'inv-pair' }, number(inv.shipping, (v) => { inv.shipping = v; }), tick('taxed', inv.shippingTaxed, (v) => { inv.shippingTaxed = v; }))),
        field('Round the total', pick([['0', 'No rounding'], ['0.05', 'To 0.05'], ['0.1', 'To 0.10'], ['1', 'To a whole number']], String(inv.roundTo || 0), (v) => { inv.roundTo = Number(v); }))),
      // Money already received: a deposit and part payments, each on its own line of the PDF, then the balance due.
      ...inv.payments.map((p, i) => el('div', { class: 'dev-row inv-paid-row' },
        field('Paid on', text(p.date, (v) => { p.date = v; }, { type: 'date' })), field('Note', text(p.note, (v) => { p.note = v.slice(0, 80); }, { placeholder: i ? 'Part payment' : 'Deposit', maxlength: 80 })),
        field('Amount', number(p.amount, (v) => { p.amount = Math.max(0, v); })), button('Remove', () => { inv.payments.splice(i, 1); changed(true); }))),
      el('div', { class: 'dev-row' }, inv.payments.length < 50 ? button(inv.payments.length ? 'Add another payment' : 'Add a deposit or payment', () => { inv.payments.push({ id: 'p' + Date.now().toString(36), date: isoDate(now()), note: '', amount: 0 }); changed(true); }) : null));

    const pay = inv.pay, why = payString(inv).why, signInput = pickFile('image/png,image/jpeg,image/webp', setSignature);
    const words = group('Notes and how to pay', isOpen('Notes and how to pay'),
      el('div', { class: 'inv-grid' },
        field('Notes', text(inv.notes, (v) => { inv.notes = v; }, { rows: 2, placeholder: 'Thank you for your business.' }), 'inv-wide'),
        field('Payment details', text(inv.payment, (v) => { inv.payment = v; }, { rows: 3, placeholder: 'Bank, account number, or a payment link' }), 'inv-wide'),
        field('Terms', text(inv.termsText, (v) => { inv.termsText = v; }, { rows: 2, placeholder: 'Payment is due within 30 days.' }), 'inv-wide'),
        field('Scan-to-pay code', pick([['none', 'None'], ['epc', 'Bank transfer in euros (SEPA)'], ['upi', 'UPI (India)']], pay.type, (v) => { pay.type = v; }, true)),
        ...(pay.type === 'epc' ? [field('Account name', text(pay.name, (v) => { pay.name = v; }, { placeholder: inv.from.name })), field('IBAN', text(pay.iban, (v) => { pay.iban = v; })), field('BIC (optional)', text(pay.bic, (v) => { pay.bic = v; }))] : []),
        ...(pay.type === 'upi' ? [field('Name', text(pay.name, (v) => { pay.name = v; }, { placeholder: inv.from.name })), field('UPI ID', text(pay.upi, (v) => { pay.upi = v; }, { placeholder: 'name@bank' }))] : [])),
      pay.type !== 'none' ? note(why || 'The code holds the account, the amount still to pay and the invoice number. The customer checks them in their own app before paying.', !!why) : null,
      el('div', { class: 'dev-row' }, tick('Signature line', s.signature || !!inv.signatureImage, (v) => { s.signature = v; if (!v) inv.signatureImage = null; }, true), signInput,
        button(inv.signatureImage ? 'Change signature picture' : 'Add a signature picture', () => signInput.click()), button('Draw it', () => { padOpen = true; opened['Notes and how to pay'] = true; render(); }),
        inv.signatureImage ? button('Remove signature', () => { inv.signatureImage = null; changed(true); }) : null),
      inv.signatureImage ? el('img', { class: 'inv-sign', src: inv.signatureImage.data, alt: 'Your signature' }) : null,
      padOpen ? signPad() : null);

    const wording = group('Wording and number style', isOpen('Wording and number style'),
      el('div', { class: 'inv-grid' },
        field('Numbers', pick(NUMBER_STYLES.map((n) => [n.id, n.name]), s.numbers, (v) => { s.numbers = v; })),
        field('Dates', pick(DATE_STYLES.map((d) => [d.id, formatDate(inv.date, d.id)]), s.dates, (v) => { s.dates = v; }))),
      note('Change any word printed on the page: call Tax “GST”, or Bill to “Customer”.'),
      el('div', { class: 'inv-grid inv-labels' }, Object.keys(LABELS).filter((k) => !['inclusive', 'reverse', 'page'].includes(k)).map((k) => field(LABELS[k], text(s.labels[k] || '', (v) => { if (v.trim()) s.labels[k] = v; else delete s.labels[k]; }, { placeholder: LABELS[k] })))));

    form.replaceChildren(look, from, to, details, lines, money, words, ...[einv.section()].filter(Boolean), wording);
    einvButton.hidden = !takesEinvoice(inv);
    paintSums();
  }

  // ---------- Saving and opening ----------
  function remember(done) {
    // A repeat moves on only now, when its invoice is really saved: filling one in and walking away must not skip a month.
    if (pending && (done.number === pending.number || done.date === pending.date)) { store.repeats = store.repeats.map((r) => r.id === pending.id ? { ...pending.repeat, last: done.number || pending.repeat.last } : r); pending = null; paintDue(); }
    if (done.number && !store.numbers.includes(done.number)) store.numbers = [...store.numbers, done.number].slice(-500);
    if (done.to.name.trim()) store.clients = [done.to, ...store.clients.filter((c) => c.name !== done.to.name)].slice(0, 200);
    for (const l of done.lines) if (l.description.trim() && l.rate) store.items = [{ description: l.description, rate: l.rate, unit: l.unit }, ...store.items.filter((x) => x.description !== l.description)].slice(0, 300);
    store.business = { from: done.from, logo: done.logo, signatureImage: done.signatureImage, taxes: done.taxes, currency: done.currency, taxMode: done.taxMode, payment: done.payment, pay: done.pay, termsText: done.termsText, notes: done.notes, terms: done.terms, settings: done.settings };
    keep();
  }
  const blank = () => !inv.lines.some((l) => l.description.trim() || l.rate);
  async function savePdf() {
    if (blank()) { say('Add at least one line first.', true); return null; }
    say('Writing the PDF…');
    try {
      const done = snapshot(), { bytes, pages: count } = await invoicePdf(done, libs);
      saveBlob(new Blob([bytes], { type: 'application/pdf' }), fileName(done) + '.pdf');
      remember(done);
      say('Saved ' + fileName(done) + '.pdf, ' + count + (count === 1 ? ' page' : ' pages') + '. The text in it is real: it can be searched and copied.');
      render();
      return done;
    } catch (error) { say('That didn’t work: ' + (error.message || 'unknown problem'), true); return null; }
  }
  async function saveExcel() {
    if (blank()) { say('Add at least one line first.', true); return; }
    const { writeXlsx } = await import('./conv-data.js'), done = snapshot();
    saveBlob(new Blob([await writeXlsx(toSheets(done))], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), fileName(done) + '.xlsx');
    say('Saved ' + fileName(done) + '.xlsx: one sheet for the invoice, one for its lines.');
  }
  function saveFile() { const done = snapshot(); saveBlob(new Blob([JSON.stringify({ docodileInvoice: 1, invoice: done }, null, 1)], { type: 'application/json' }), fileName(done) + '.json'); say('Saved. Open this file here later to carry on or to copy the invoice.'); }
  async function many(list) {
    say('Making ' + list.length + ' invoices…');
    const { saveAll } = await import('./files.js'), out = [];
    for (const one of list) { const { bytes } = await invoicePdf(one, libs); out.push({ blob: new Blob([bytes], { type: 'application/pdf' }), name: fileName(one) + '.pdf' }); }
    await saveAll(out, 'invoices.zip');
    say('Made ' + list.length + ' invoices from the sheet, in invoices.zip. They use your details, look and taxes from this page.');
  }
  async function open(file) {
    const ext = (file.name.split('.').pop() || '').toLowerCase();
    try {
      if (file.size > 20_000_000) throw new Error('That file is over 20 MB.');
      if (ext === 'json') {
        const got = JSON.parse(await file.text());
        inv = normalize(got.invoice || got, now());
        changed(true); say('Opened ' + file.name + '.');
        return;
      }
      if (ext === 'xml') {
        const got = readEinvoice(new Uint8Array(await file.arrayBuffer()));
        if (!got) throw new Error('That XML file isn’t an e-invoice this page can read (UBL or CII).');
        inv = normalize(makerFromEinvoice(got, now()), now());
        changed(true); say('Opened the e-invoice. Check it, then download.');
        return;
      }
      if (!['xlsx', 'xlsm', 'ods', 'csv', 'tsv', 'txt'].includes(ext)) throw new Error('Open an invoice saved here (.json), an e-invoice (.xml), or a sheet of lines (Excel or CSV). To read a PDF or a photo of an invoice, use Invoices to Excel.');
      const rows = await rowsOfSheet(file), batch = invoicesFromRows(rows, snapshot(), now());
      if (batch.invoices.length > 1) { await many(batch.invoices); return; }
      if (batch.invoices.length === 1) { inv = batch.invoices[0]; changed(true); say('Opened one invoice from ' + file.name + '.'); return; }
      const { lines, skipped } = linesFromRows(rows);
      if (!lines.length) throw new Error('No lines found. The sheet needs a Description column and a Quantity or Price column.');
      const kept = inv.lines.filter((l) => l.description.trim() || l.rate);
      inv.lines = [...kept, ...lines.map(({ taxRate, ...l }) => l)].slice(0, 500);
      changed(true); say('Added ' + lines.length + (lines.length === 1 ? ' line' : ' lines') + ' from ' + file.name + (skipped ? ' (' + skipped + ' rows such as totals were left out).' : '.'));
    } catch (error) { say(error.message || 'That file couldn’t be opened.', true); }
  }
  async function sampleSheet() { const { writeXlsx } = await import('./conv-data.js'); saveBlob(new Blob([await writeXlsx({ sheets: [{ name: 'Invoices', rows: SAMPLE_SHEET }] })]), 'invoices-sample.xlsx'); say('Fill in this sheet, one row per line, then use Open: each invoice number becomes its own PDF.'); }
  function next() { const copy = snapshot(); copy.number = store.numbers.includes(copy.number) || !store.numbers.length ? nextNumber(copy.number) : numberFor(store.numbers, copy.kind); copy.date = isoDate(now()); copy.paid = 0; copy.payments = []; inv = normalize(copy, now()); changed(true); say('A copy with the next number and today’s date. Change what is different this time.'); }

  // ---------- Dates ahead ----------
  function remind() {
    const got = reminderIcs(snapshot());
    if (got.why) { say(got.why, true); return; }
    saveBlob(new Blob([got.text], { type: 'text/calendar' }), got.name);
    say('Saved ' + got.name + '. Open it to put the due date in your calendar.');
  }
  let every = 'monthly', pending = null;   // pending: the repeat whose next invoice is filled in but not saved yet
  const dueBox = el('div', { class: 'inv-due', hidden: true });
  function paintDue() {
    const list = dueList(store.repeats, isoDate(now()));
    dueBox.hidden = !list.length;
    if (!list.length) { dueBox.replaceChildren(); return; }
    const name = (r) => (r.invoice?.to?.name || '').trim() || 'No customer yet';
    const label = (x) => name(x.repeat) + ' · ' + (EVERY.find(([id]) => id === x.repeat.every)?.[1] || '').toLowerCase() + ' · ' + (x.due ? 'due ' : 'next ') + formatDate(x.next, 'short');
    dueBox.replaceChildren(el('strong', {}, 'Due to send'),
      el('ul', { class: 'inv-due-list' }, list.slice(0, 8).map((x) => el('li', { class: x.due ? 'inv-due-now' : '' },
        button(label(x), () => fillFrom(x.repeat), { tip: 'Fill in the next one: next number, its date' }),
        el('button', { type: 'button', class: 'text-button inv-mini', 'aria-label': 'Stop repeating', 'data-tip': 'Stop repeating this', onclick: () => { store.repeats = store.repeats.filter((r) => r.id !== x.repeat.id); keep(); paintDue(); say('Stopped. Invoices already made are not touched.'); } }, '✕')))),
      ...(list.length > 8 ? [note('And ' + (list.length - 8) + ' more later.')] : []),
      note('Nothing is sent anywhere: this list is a reminder in this browser.'));
  }
  function fillFrom(repeat) {
    const got = fillRepeat(repeat, store.numbers, now());
    if (!got) { say('That repeat is broken. Remove it with ✕ and set it up again.', true); return; }
    pending = { id: repeat.id, repeat: got.repeat, number: got.invoice.number, date: got.invoice.date };
    inv = got.invoice; changed(true); paintDue();
    say('Filled in ' + kindOf(inv).name.toLowerCase() + ' ' + inv.number + ' dated ' + formatDate(inv.date, inv.settings.dates) + '. Check it, then download: it stays on this list until you do.');
  }
  function repeatThis() {
    if (blank()) { say('Add at least one line first.', true); return; }
    if (store.repeats.length >= 50) { say('Up to 50 repeating invoices. Stop one you no longer need first.', true); return; }
    const r = makeRepeat(snapshot(), every, now());
    store.repeats = [...store.repeats, r]; keep(); paintDue();
    say('Saved. It shows under Due to send from ' + formatDate(dueList([r], '')[0]?.next || '', inv.settings.dates) + '.');
  }
  async function email() {
    const done = await savePdf();
    if (!done) return;
    const t = totals(done), due = dueFor(done), amount = formatMoney(t.paid ? t.balance : t.total, done.currency, done.settings.numbers);
    const body = 'Hello' + (done.to.name ? ' ' + done.to.name : '') + ',\n\nPlease find attached ' + kindOf(done).name.toLowerCase() + ' ' + done.number + ' for ' + amount + (due ? ', due ' + formatDate(due, done.settings.dates) : '') + '.\n\nThank you,\n' + done.from.name;
    location.href = 'mailto:' + encodeURIComponent(done.to.email || '') + '?subject=' + encodeURIComponent(kindOf(done).name + ' ' + done.number + (done.from.name ? ' from ' + done.from.name : '')) + '&body=' + encodeURIComponent(body);
    say('The PDF is in your downloads and your mail app has a message ready. Attach the PDF: a web page isn’t allowed to attach it for you.');
  }

  const opener = pickFile('.json,.xml,.xlsx,.xlsm,.ods,.csv,.tsv', open);
  const word = kind === 'invoice' ? 'invoice' : kind;
  // Starting points sit at the head of the form: New, Next, Open and an example.
  const head = el('div', { class: 'inv-formhead inv-bar' }, opener,
    el('h2', {}, 'Your ' + word),
    el('div', { class: 'inv-starts' },
      button('New', () => { inv = fresh(); changed(true); say('A new ' + word + ' with your details.'); }, { tip: 'Start an empty ' + word + ' with your details kept' }),
      button('Next ' + word, next, { tip: 'A copy with the next number and today’s date' }),
      button('Open', () => opener.click(), { tip: 'An invoice saved here, an e-invoice (.xml), or an Excel or CSV sheet of lines or of many invoices' }),
      button('Show an example', () => { const keepFrom = inv.from.name ? inv.from : null; inv = sampleInvoice(now()); if (keepFrom) inv.from = keepFrom; changed(true); say('An example to look at. “New” clears it.'); }, { tip: 'Fill the form with a made-up ' + word + ' to see how it looks' })));
  for (const b of head.querySelectorAll('.inv-starts button')) b.classList.add('small');
  const einvButton = button('E-invoice', () => einv.start(), { tip: 'XRechnung, Peppol, ZUGFeRD data: the file a public office or a business in Europe may ask for' });
  const everySel = (() => { const node = el('select', { 'aria-label': 'How often' }, EVERY.map(([id, name]) => el('option', { value: id }, name))); node.value = every; node.addEventListener('change', () => { every = node.value; }); return node; })();
  // Under the preview: one primary button, then every other way out in one row.
  const saveBtn = button('Download PDF', savePdf, { primary: true });
  saveBtn.classList.add('large');
  const actions = el('div', { class: 'inv-actions bottom-action' },
    saveBtn,
    el('div', { class: 'inv-outputs', role: 'group', 'aria-label': 'Other ways to save it' },
      button('Excel', saveExcel, { tip: 'The ' + word + ' and its lines as a spreadsheet' }), einvButton,
      button('Email it', email, { tip: 'Downloads the PDF and opens your mail app with the message written' }),
      button('Save to reopen later', saveFile, { tip: 'A small file you can open here again' })),
    el('div', { class: 'inv-repeat' },
      el('label', {}, el('span', {}, 'Repeat'), everySel),
      button('Repeat this ' + word, repeatThis, { tip: 'Keep it as a template; it shows under Due to send when the next one is due' }),
      button('Remind me', remind, { tip: 'A calendar file for the due date' })),
    el('p', { class: 'inv-more' }, button('Sample sheet for many invoices', sampleSheet, { tip: 'Fill it in, then Open it: every invoice number becomes a PDF' })));
  for (const b of actions.querySelectorAll('.inv-outputs button, .inv-repeat button')) b.classList.add('small');
  actions.querySelector('.inv-more button').className = 'link-button';

  onScreen = () => form.isConnected;
  receive = (given) => { inv = normalize(given, now()); changed(true); say('Opened what was read from your file. Check it, then download.'); };
  onDrop?.((file) => open(file));
  render();
  paintDue();
  // The site can build this page twice in one move between tools, so what was handed over stays on offer for a moment.
  if (waiting) { const given = waiting; setTimeout(() => { if (waiting === given) waiting = null; }, 2000); receive(given); } else setTimeout(draw, 0);
  return [el('div', { class: 'inv-two' }, el('div', { class: 'inv-main' }, head, status, dueBox, form), el('div', { class: 'inv-side' }, pages, actions)), note('Your details, customers and items are remembered in this browser only. Nothing is uploaded.')];
}
