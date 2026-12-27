// "Save or send": one sheet with every way an invoice leaves the app, and a
// short list of what looks wrong before it does. Nothing on that list stops you.
import { el, icon, button, sheet, note, toast, tick } from './kit.js';
import * as libs from './libs.js';
import { invoicePdf } from './invoice-pdf.js';
import { totals, formatMoney, formatDate, dueFor, kindOf } from './invoice-model.js';
import { invoiceSheet, invoiceDoc } from './formats.js';
import { fileNameFor, mailto } from './doc-bits.js';
import { download, shareFile, canShare, blobOf, phone, saved } from './save.js';
import { einvoiceXml, formatOf } from './einvoice.js';
import { note as log } from './log.js';

export function checksFor(app, doc) {
  const inv = doc.invoice, t = totals(inv), due = dueFor(inv), out = [];
  if (!inv.lines.some((l) => l.description.trim() || l.rate)) out.push('There are no lines on it yet.');
  if (!inv.from.name.trim()) out.push('Your own name or business is missing.');
  if (!inv.to.name.trim()) out.push('It doesn’t say who it is for.');
  if (!inv.number.trim()) out.push('It has no number.');
  if (app.lib.numberTaken(inv.number, doc.id)) out.push('You already have one with this number.');
  if (due && due < inv.date) out.push('The due date is before its own date.');
  if (inv.lines.some((l) => l.description.trim()) && t.total === 0 && inv.kind !== 'delivery') out.push('The total is zero.');
  if (t.total < 0 && inv.kind !== 'credit') out.push('The total is below zero. For money back, use a credit note.');
  if (inv.kind === 'invoice' && !inv.payment.trim() && inv.pay.type === 'none') out.push('It doesn’t say how to pay you.');
  return out;
}
// Each format's file: { data, name }.
export const FILES = {
  pdf: async (inv) => ({ data: (await invoicePdf(inv, libs)).bytes, name: fileNameFor(inv, 'pdf') }),
  word: async (inv) => { const { toDocx } = await import('./docx-write.js'); return { data: await toDocx(invoiceDoc(inv)), name: fileNameFor(inv, 'docx') }; },
  excel: async (inv) => { const { writeStyledXlsx } = await import('./sheet-write.js'); return { data: await writeStyledXlsx(invoiceSheet(inv)), name: fileNameFor(inv, 'xlsx') }; },
  einvoice: async (inv) => {
    const got = einvoiceXml(inv);
    if (!got.xml) throw new Error('The e-invoice still needs: ' + got.problems[0].text);
    if (formatOf(inv.einvoice.format).hybrid) return { data: (await invoicePdf(inv, libs, { hybrid: { xml: got.xml, date: inv.date } })).bytes, name: fileNameFor(inv, 'pdf') };
    return { data: got.xml, name: fileNameFor(inv, 'xml') };
  },
};
export const NAMES = { pdf: ['pdf', 'PDF', 'To send or print'], word: ['word', 'Word', 'Every word can be changed'], excel: ['sheet', 'Excel', 'Sums stay live'], einvoice: ['check', 'E-invoice', 'For software and public offices'] };

export function savePanel(app, { doc, invoice, checks, done }) {
  let mark = doc.state === 'draft';
  const said = el('div', { role: 'status' }), t = totals(invoice), word = kindOf(invoice).name.toLowerCase();
  const run = (kind, act) => async () => {
    said.replaceChildren();
    try {
      const file = await FILES[kind](invoice);
      if (await act(file) === false) return;
      if (doc.id) await app.lib.rememberFrom(invoice);
      close(); await done(mark);
      log('invoice', 'Saved an invoice', { as: kind, lines: invoice.lines.length, look: invoice.settings.template });
      return true;
    } catch (error) { log('error', 'Saving as ' + kind + ' failed: ' + error.message); said.replaceChildren(note(navigator.onLine === false && /load/i.test(error.message) ? 'You are offline and that part isn’t on this device yet. Settings, “Use it offline” fetches it next time you are online.' : 'That didn’t work: ' + (error.message || 'unknown problem'), true)); }
  };
  const save = (kind) => run(kind, (file) => { download(file.data, file.name); saved(); });
  const kinds = ['pdf', 'word', 'excel', ...(invoice.einvoice ? ['einvoice'] : [])];
  const tile = (kind) => { const [ic, name, words] = NAMES[kind], b = el('button', { type: 'button', class: 'save-tile' + (kind === 'pdf' ? ' save-main' : '') }, icon(ic), el('span', { class: 'menu-words' }, el('strong', {}, name), el('small', {}, words)), icon('save', 'save-go')); b.addEventListener('click', async () => { if (b.getAttribute('aria-busy') === 'true') return; b.setAttribute('aria-busy', 'true'); await save(kind)(); b.removeAttribute('aria-busy'); }); return b; };
  const mail = run('pdf', async (file) => {
    const due = dueFor(invoice), amount = formatMoney(t.paid ? t.balance : t.total, invoice.currency, invoice.settings.numbers), me = invoice.from.name.trim();
    const body = 'Hello' + (invoice.to.name.trim() ? ' ' + invoice.to.name.trim() : '') + ',\n\nPlease find attached ' + word + ' ' + invoice.number + (invoice.kind === 'delivery' ? '' : ' for ' + amount) + (due && !['receipt', 'credit', 'delivery'].includes(invoice.kind) ? (['quote', 'estimate'].includes(invoice.kind) ? ', good until ' : ', due ') + formatDate(due, invoice.settings.dates) : '') + '.\n\nThank you' + (me ? ',\n' + me : '');
    const subject = kindOf(invoice).name + ' ' + invoice.number + (me ? ' from ' + me : '');
    // The phone's share sheet takes the PDF and the words together: pick the mail app there.
    if (phone()) return shareFile(file.data, file.name, { title: subject, text: body });
    download(file.data, file.name);
    location.href = mailto(invoice.to.email, subject, body);
    toast('The PDF is in your downloads and the message is written. Attach the PDF to it.');
  });
  const { close } = sheet('Save or send', [
    checks.length ? el('div', { class: 'checks' }, el('strong', {}, 'Before you send it'), el('ul', {}, checks.map((c) => el('li', {}, c)))) : null,
    el('div', { class: 'save-tiles' }, kinds.map(tile)),
    el('div', { class: 'row' }, canShare() ? button('Share the PDF', run('pdf', (file) => shareFile(file.data, file.name, { title: kindOf(invoice).name + ' ' + invoice.number })), { ic: 'share' }) : null, button('Email it', mail, { ic: 'mail' }), phone() ? null : button('Print', run('pdf', (file) => printPdf(blobOf(file.data, file.name))), { ic: 'pdf' })),
    doc.state === 'draft' ? tick('Mark it as sent', mark, (v) => { mark = v; }) : null, said]);
}
// The browser's own print window, on the PDF itself, so paper and screen are the same page.
export function printPdf(blob) {
  const url = URL.createObjectURL(blob), tab = window.open(url, '_blank');
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  if (!tab) { download(blob, 'invoice.pdf'); toast('Your browser blocked the print window, so the PDF is in your downloads.'); }
}
