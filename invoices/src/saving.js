// "Save or send": one sheet with every way an invoice leaves the app, and a
// short list of what looks wrong before it does. Nothing on that list stops you.
import { el, icon, button, sheet, note, toast, tick, segments } from './kit.js';
import { thumbnail, paper } from './paper.js';
import * as libs from './libs.js';
import { invoicePdf } from './invoice-pdf.js';
import { totals, dueFor, kindOf, formatMoney } from './invoice-model.js';
import { invoiceSheet, invoiceDoc } from './formats.js';
import { fileNameFor } from './doc-bits.js';
import { emailPanel, messageIt, invoiceWords, emailFor } from './send.js';
import { download, canShare, blobOf, phone, saved } from './save.js';
import { einvoiceXml, formatOf, countryName } from './einvoice.js';
import { landChecks, wantsPortal, portalWords } from './tax-rules.js';
import { become } from './move.js';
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
  out.push(...landChecks(inv, t));
  if (inv.kind === 'invoice' && wantsPortal(inv.land)) out.push(portalWords(countryName(inv.land)));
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
  const said = el('div', { role: 'status' });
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
  const words = invoiceWords(invoice), known = emailFor(app.lib, invoice.to);
  let left = false;
  const email = () => { if (left) return; left = true; close(); emailPanel(app, { words: { to: known, ...words }, make: () => FILES.pdf(invoice), sent: async (to) => { if (doc.id) await app.lib.rememberFrom({ ...invoice, to: { ...invoice.to, email: known || to } }); await done(mark); } }); };
  const way = (ic, name, small, act, main) => { const b = el('button', { type: 'button', class: 'save-tile' + (main ? ' save-main' : '') }, icon(ic), el('span', { class: 'menu-words' }, el('strong', {}, name), el('small', {}, small))); b.addEventListener('click', async () => { if (b.getAttribute('aria-busy') === 'true') return; b.setAttribute('aria-busy', 'true'); await act(); b.removeAttribute('aria-busy'); }); return b; };
  // The page as it will arrive, small. A tap shows it full size.
  const shot = el('img', { alt: '' }), t = totals(invoice);
  thumbnail(invoice).then((src) => { shot.src = src; shot.classList.add('thumb-on'); }).catch(() => {});
  const frame = el('span', { class: 'shown-page' }, shot);
  const seen = el('button', { type: 'button', class: 'shown', onclick: () => seePage(invoice, frame) }, frame, el('span', { class: 'shown-words' }, el('strong', {}, (kindOf(invoice).name + ' ' + invoice.number).trim()), el('span', {}, invoice.to.name.trim() || 'No customer yet'), invoice.kind === 'delivery' ? null : el('span', { class: 'soft' }, formatMoney(t.paid ? t.balance : t.total, t.currency, invoice.settings.numbers)), el('span', { class: 'shown-see' }, icon('eye'), 'See the page')));
  const { close } = sheet('Save or send', [
    seen,
    checks.length ? el('div', { class: 'checks' }, el('strong', {}, 'Before you send it'), el('ul', {}, checks.map((c) => el('li', {}, c)))) : null,
    el('div', { class: 'save-tiles' }, way('mail', 'Email it', 'Subject and message are filled in', email, true), way('share', 'Message it', canShare() ? 'WhatsApp, texts and more' : 'WhatsApp', run('pdf', (file) => messageIt(file, words, canShare())))),
    el('h3', { class: 'part-title' }, 'Or save it'),
    el('div', { class: 'save-tiles save-files' }, kinds.map((kind) => way(...NAMES[kind], save(kind)))),
    phone() ? null : el('div', { class: 'row' }, button('Print', run('pdf', (file) => printPdf(blobOf(file.data, file.name))), { ic: 'pdf' })),
    doc.state === 'draft' ? tick('Mark it as sent', mark, (v) => { mark = v; }) : null, said]);
}
// The finished page, as large as the screen gives, or the Excel file as a table. The small page grows into it and goes back.
async function seePage(invoice, small) {
  const src = small.querySelector('img').src, first = src ? el('img', { src, alt: '' }) : null;
  await first?.decode().catch(() => {});
  const page = paper({ get: () => invoice, first }), box = el('div', {}, page.node), pair = [[() => small, 'page']], big = [[() => page.node.isConnected ? page.node.firstElementChild : null, 'page']];
  const show = async (as) => {
    if (as === 'pdf') { box.replaceChildren(page.node); page.draw(); return; }
    box.replaceChildren(sheetTable(invoiceSheet(invoice).sheets[0].rows));
  };
  become(() => sheet('How it looks', [segments([['pdf', 'PDF', 'pdf'], ['excel', 'Excel', 'sheet']], 'pdf', show, { label: 'Show as' }), box], { wide: true, still: true, leave: (shut) => become(shut, big, pair), onClose: page.stop }), pair, big);
  page.draw();
}
// Rows for an Excel file, drawn as a table.
export const sheetTable = (rows, most = 60) => el('div', { class: 'sheet-look', tabindex: 0 }, el('table', {}, rows.slice(0, most).map((row) => el('tr', {}, row.slice(0, 30).map((c) => { const cell = c && typeof c === 'object' ? c : { v: c }; return el(cell.style === 'head' ? 'th' : 'td', { class: [cell.style === 'total' ? 'is-total' : '', ['money', 'number', 'percent'].includes(cell.kind) ? 'is-num' : ''].join(' ') }, cell.v === null || cell.v === undefined ? '' : cell.kind === 'money' && typeof cell.v === 'number' ? cell.v.toFixed(2) : String(cell.v)); })))));
// The browser's own print window, on the PDF itself, so paper and screen are the same page.
export function printPdf(blob) {
  const url = URL.createObjectURL(blob), tab = window.open(url, '_blank');
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  if (!tab) { download(blob, 'invoice.pdf'); toast('Your browser blocked the print window, so the PDF is in your downloads.'); }
}
