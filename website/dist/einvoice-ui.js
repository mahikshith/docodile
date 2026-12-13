// The E-invoice part of the invoice maker: the extra details an EN 16931 file needs, what is still missing, and the download.
// The engine is einvoice.js; this file only draws the fields and calls it.
import { FORMATS, formatOf, ZERO_KINDS, PAY_MEANS, COUNTRIES, prefillEinvoice, buildEinvoice, einvoiceXml } from './einvoice.js';
import { note as logNote } from './log.js';

export const takesEinvoice = (inv) => inv.kind === 'invoice' || inv.kind === 'credit';

// ctx: { el, button, field, text, pick, group, isOpen, opened, get, changed, render, say, saveBlob, snapshot, remember, hybridPdf }
export function einvoicePanel(ctx) {
  const { el, button, field, text, pick, group, isOpen, opened, get, render, say, saveBlob, snapshot, remember, hybridPdf } = ctx;
  const needed = el('ul', { class: 'einv-needed' });
  // aria-live off: the page around it announces changes, and this list changes on every key.
  const neededBox = el('div', { class: 'einv-needed-box', 'aria-live': 'off' }, el('strong', {}, 'Still needed'), needed);
  let sectionNode = null;

  function refresh() {
    const inv = get();
    if (!inv.einvoice || !takesEinvoice(inv)) return;
    const { problems } = buildEinvoice(snapshot());
    needed.replaceChildren(...problems.slice(0, 20).map((p) => el('li', {}, p.text)), ...(problems.length > 20 ? [el('li', {}, 'And ' + (problems.length - 20) + ' more.')] : []));
    neededBox.hidden = !problems.length;
  }

  function start() {
    const inv = get();
    if (!takesEinvoice(inv)) { say('E-invoices are for invoices and credit notes. Change the type first.', true); return; }
    const got = prefillEinvoice(inv);
    inv.einvoice = got.einvoice; inv.pay = { ...inv.pay, ...got.pay };
    opened['E-invoice'] = true;
    ctx.changed(true);
    sectionNode?.scrollIntoView?.({ block: 'start', behavior: 'smooth' });
    say('Check the e-invoice details, then use “Download e-invoice”.');
  }

  function section() {
    const inv = get();
    if (!inv.einvoice || !takesEinvoice(inv)) { sectionNode = null; return null; }
    const e = inv.einvoice, pay = inv.pay, fmt = formatOf(e.format), xr = fmt.rules === 'xrechnung';
    const box = (key, label, props = {}, cls = '') => field(label, text(e[key], (v) => { e[key] = v; }, props), cls);
    const country = (key, label) => field(label, pick([['', 'Pick a country'], ...COUNTRIES.map((c) => [c.code, c.name])], e[key] || '', (v) => { e[key] = v; }));
    sectionNode = group('E-invoice', isOpen('E-invoice'),
      el('div', { class: 'inv-grid' },
        field('Format', pick(FORMATS.map((f) => [f.id, f.name]), fmt.id, (v) => { e.format = v; }, true), 'inv-wide')),
      el('p', { class: 'einv-hint' }, fmt.note),
      el('h3', { class: 'einv-head' }, 'You'),
      el('div', { class: 'inv-grid' },
        box('sellerStreet', 'Street and number', {}, 'inv-wide'), box('sellerPostcode', 'Postcode'), box('sellerCity', 'City'), country('sellerCountry', 'Country'),
        box('sellerVatId', 'VAT ID', { placeholder: 'DE123456789' }), box('sellerRegistration', 'Company registration number'),
        box('sellerContact', 'Contact name'), box('sellerPhone', 'Contact phone'), box('sellerEmail', 'Contact e-mail', { type: 'email' }),
        box('sellerEndpoint', fmt.id === 'peppol' ? 'Your Peppol ID' : 'Your electronic address', { placeholder: fmt.id === 'peppol' ? '0088:1234567890123' : 'you@example.com' })),
      el('h3', { class: 'einv-head' }, 'Customer'),
      el('div', { class: 'inv-grid' },
        box('buyerStreet', 'Street and number', {}, 'inv-wide'), box('buyerPostcode', 'Postcode'), box('buyerCity', 'City'), country('buyerCountry', 'Country'),
        box('buyerVatId', 'Their VAT ID'), box('buyerReference', xr ? 'Leitweg-ID' : 'Buyer reference', { placeholder: xr ? '04011000-12345-03' : '' }),
        box('buyerEndpoint', fmt.id === 'peppol' ? 'Their Peppol ID' : 'Their electronic address', { placeholder: fmt.id === 'peppol' ? '0088:1234567890123' : 'them@example.com' })),
      el('h3', { class: 'einv-head' }, 'Tax and payment'),
      el('div', { class: 'inv-grid' },
        box('deliveryDate', 'Delivery or service date', { type: 'date' }),
        field('Lines without tax are', pick(ZERO_KINDS, e.zeroCategory || 'Z', (v) => { e.zeroCategory = v; }, true)),
        ...(e.zeroCategory === 'E' ? [box('exemptReason', 'Why exempt', { placeholder: 'The reason, as your tax rules word it' }, 'inv-wide')] : []),
        field('Paid by', pick(PAY_MEANS, e.payMeans || '1', (v) => { e.payMeans = v; }, true)),
        ...(e.payMeans === '58' || e.payMeans === '30' ? [
          field('IBAN', text(pay.iban, (v) => { pay.iban = v; })), field('BIC', text(pay.bic, (v) => { pay.bic = v; })),
          field('Account name', text(pay.name, (v) => { pay.name = v; }, { placeholder: inv.from.name }))] : [])),
      neededBox,
      el('div', { class: 'dev-row' }, button('Download e-invoice', download)));
    refresh();
    return sectionNode;
  }

  async function download() {
    const done = snapshot();
    if (!done.einvoice) { start(); return; }
    const got = einvoiceXml(done);
    if (!got.xml) {
      opened['E-invoice'] = true; render();
      const n = got.problems.length;
      say('Not yet: ' + got.problems[0].text + (n > 1 ? ' And ' + (n - 1) + ' more, listed under Still needed.' : ''), true);
      return;
    }
    const fmt = formatOf(done.einvoice.format);
    if (fmt.hybrid) {
      // The invoice's own PDF with the data inside it: one file for people and for software.
      try { const { bytes } = await hybridPdf(done, { xml: got.xml, date: done.date }); saveBlob(new Blob([bytes], { type: 'application/pdf' }), got.name); }
      catch (error) { logNote('invoice', 'An e-invoice PDF could not be made', { format: fmt.id }); say('The PDF could not be made' + (error?.message ? ': ' + error.message : '.'), true); return; }
    } else saveBlob(new Blob([got.xml], { type: 'application/xml' }), got.name);
    remember(done);
    logNote('invoice', 'Made an e-invoice', { format: fmt.id, lines: done.lines.filter((l) => String(l.description || '').trim() || l.rate).length });
    say(fmt.hybrid ? 'Saved the e-invoice: a PDF to read, with the EN 16931 data inside (ZUGFeRD / Factur-X).' : 'Saved the e-invoice (.xml): ' + fmt.name + '.' + (fmt.id === 'peppol' ? ' It follows EN 16931; sending it over Peppol needs an access point.' : ''));
  }

  return { start, section, refresh, download };
}
