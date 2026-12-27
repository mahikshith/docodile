// The e-invoice part of the maker: the extra details an EN 16931 file needs and
// what is still missing. The engine is einvoice.js; this draws the fields.
import { el, button, field, text, pick, note } from './kit.js';
import { FORMATS, formatOf, ZERO_KINDS, PAY_MEANS, COUNTRIES, prefillEinvoice, buildEinvoice } from './einvoice.js';

export const takesEinvoice = (inv) => inv.kind === 'invoice' || inv.kind === 'credit';
export function einvoiceSection(ctx) {
  const inv = ctx.get(), { changed, snapshot, part, open } = ctx;
  if (!inv.einvoice) return part('einvoice', 'E-invoice', 'For public offices and firms in Europe', el('p', { class: 'soft' }, 'XRechnung, Peppol, ZUGFeRD and Factur-X: the file software reads by itself. Some customers in Europe must have one.'), el('div', { class: 'row' }, button('Make it an e-invoice too', () => { const got = prefillEinvoice(inv); inv.einvoice = got.einvoice; inv.pay = { ...inv.pay, ...got.pay }; open.einvoice = true; changed(true); }, { ic: 'check' })));
  const e = inv.einvoice, pay = inv.pay, fmt = formatOf(e.format), xr = fmt.rules === 'xrechnung', peppol = fmt.id === 'peppol';
  const needed = el('div', { class: 'checks', 'aria-live': 'off' });
  const refresh = () => { const { problems } = buildEinvoice(snapshot()); needed.hidden = !problems.length; needed.replaceChildren(el('strong', {}, 'Still needed'), el('ul', {}, problems.slice(0, 20).map((p) => el('li', {}, p.text)), problems.length > 20 ? el('li', {}, 'And ' + (problems.length - 20) + ' more.') : null)); };
  const box = (key, label, props = {}, hint = '') => field(label, text(e[key], (v) => { e[key] = v; changed(); refresh(); }, { k: 'e.' + key, ...props }), '', hint);
  const country = (key) => field('Country', pick([['', 'Pick a country'], ...COUNTRIES.map((c) => [c.code, c.name])], e[key] || '', (v) => { e[key] = v; changed(); refresh(); }, { k: 'e.' + key }));
  refresh();
  return part('einvoice', 'E-invoice', fmt.name, field('Format', pick(FORMATS.map((f) => [f.id, f.name]), fmt.id, (v) => { e.format = v; changed(true); }, { k: 'e.format' }), '', fmt.note), needed,
    el('h3', { class: 'minor' }, 'You'), box('sellerStreet', 'Street and number'), el('div', { class: 'grid2' }, box('sellerPostcode', 'Postcode'), box('sellerCity', 'City'), country('sellerCountry'), box('sellerVatId', 'VAT ID', { placeholder: 'DE123456789' }), box('sellerRegistration', 'Company number'), box('sellerContact', 'Contact name'), box('sellerPhone', 'Contact phone'), box('sellerEmail', 'Contact email', { type: 'email' })), box('sellerEndpoint', peppol ? 'Your Peppol ID' : 'Your electronic address', { placeholder: peppol ? '0088:1234567890123' : 'you@example.com' }),
    el('h3', { class: 'minor' }, 'Customer'), box('buyerStreet', 'Street and number'), el('div', { class: 'grid2' }, box('buyerPostcode', 'Postcode'), box('buyerCity', 'City'), country('buyerCountry'), box('buyerVatId', 'Their VAT ID')), box('buyerReference', xr ? 'Leitweg-ID' : 'Buyer reference', { placeholder: xr ? '04011000-12345-03' : '' }), box('buyerEndpoint', peppol ? 'Their Peppol ID' : 'Their electronic address', { placeholder: peppol ? '0088:1234567890123' : 'them@example.com' }),
    el('h3', { class: 'minor' }, 'Tax and payment'), el('div', { class: 'grid2' }, box('deliveryDate', 'Delivery or service date', { type: 'date' }), field('Lines without tax are', pick(ZERO_KINDS, e.zeroCategory || 'Z', (v) => { e.zeroCategory = v; changed(true); }, { k: 'e.zero' })), e.zeroCategory === 'E' ? box('exemptReason', 'Why exempt') : null, field('Paid by', pick(PAY_MEANS, e.payMeans || '1', (v) => { e.payMeans = v; changed(true); }, { k: 'e.means' }))),
    e.payMeans === '58' || e.payMeans === '30' ? el('div', { class: 'grid2' }, ...[['iban', 'IBAN'], ['bic', 'BIC'], ['name', 'Account name']].map(([key, label]) => field(label, text(pay[key], (v) => { pay[key] = v; changed(); refresh(); }, { k: 'ep.' + key })))) : null,
    note('It is under “Save or send” once nothing is needed.'), el('div', { class: 'row' }, button('No e-invoice', () => { delete inv.einvoice; changed(true); }, { kind: 'quiet', ic: 'close' })));
}
