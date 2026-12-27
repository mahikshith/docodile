// What an invoice has to say about tax in the country it is sent from: the name of the tax number and
// whether it can be right, the title, India's place of supply and its split of GST, and what is missing.
// Plain rules, the same in Node and the browser. Sources and dates are in docs/conversions.md, "Tax by country".

const str = (v) => String(v ?? ''), digitsOf = (s) => str(s).replace(/\D/g, '');
const weigh = (digits, weights) => weights.reduce((n, w, i) => n + w * Number(digits[i]), 0);

// ---------- Can this number be right? ----------
const LETTERS36 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
function gstinGood(s) {
  if (!/^\d{2}[0-9A-Z]{13}$/.test(s) || !STATES[s.slice(0, 2)]) return false;
  let sum = 0;
  for (let i = 0; i < 14; i++) { const v = LETTERS36.indexOf(s[i]) * (i % 2 ? 2 : 1); sum += Math.floor(v / 36) + v % 36; }
  return LETTERS36[(36 - sum % 36) % 36] === s[14];
}
function vatGbGood(s) {
  const m = /^(?:GB|XI)?(\d{9})(?:\d{3})?$/.exec(s);
  if (!m) return /^(?:GB|XI)?(GD[0-4]|HA[5-9])\d{2}$/.test(s);
  const sum = weigh(m[1], [8, 7, 6, 5, 4, 3, 2]) + Number(m[1].slice(7));
  return sum % 97 === 0 || (sum + 55) % 97 === 0;
}
const abnGood = (s) => /^\d{11}$/.test(s) && (weigh(s, [10, 1, 3, 5, 7, 9, 11, 13, 15, 17, 19]) - 10) % 89 === 0;
function irdGood(s) {
  if (!/^\d{8,9}$/.test(s) || Number(s) < 10000000) return false;
  const d = s.padStart(9, '0'), left = (w) => { const r = weigh(d, w) % 11; return r ? 11 - r : 0; };
  let check = left([3, 2, 7, 6, 5, 4, 3, 2]);
  if (check === 10) check = left([7, 4, 3, 2, 5, 2, 7, 6]);
  return check === Number(d[8]);
}
function bnGood(s) {
  const m = /^(\d{9})(?:RT\d{4})?$/.exec(s);
  return !!m && [...m[1]].reduce((n, c, i) => { const v = Number(c) * (i % 2 ? 2 : 1); return n + (v > 9 ? v - 9 : v); }, 0) % 10 === 0;
}
function uidGood(s) {
  const m = /^CHE(\d{9})(?:MWST|TVA|IVA|HR|RC)*$/.exec(s), r = m && weigh(m[1], [5, 4, 3, 2, 7, 6, 5, 4]) % 11;
  return !!m && (r ? 11 - r : 0) === Number(m[1][8]);
}
// The shape of a VAT number in the EU, without its two letters.
const EU = { AT: 'U\\d{8}', BE: '[01]\\d{9}', BG: '\\d{9,10}', HR: '\\d{11}', CY: '\\d{8}[A-Z]', CZ: '\\d{8,10}', DK: '\\d{8}', EE: '\\d{9}', FI: '\\d{8}', FR: '[0-9A-Z]{2}\\d{9}', DE: '\\d{9}', GR: '\\d{9}', HU: '\\d{8}', IE: '\\d[0-9A-Z+*]\\d{5}[A-Z]{1,2}', IT: '\\d{11}', LV: '\\d{11}', LT: '\\d{9}(\\d{3})?', LU: '\\d{8}', MT: '\\d{8}', NL: '\\d{9}B\\d{2}', PL: '\\d{10}', PT: '\\d{9}', RO: '\\d{2,10}', SK: '\\d{10}', SI: '\\d{8}', ES: '[0-9A-Z]\\d{7}[0-9A-Z]', SE: '\\d{12}' };

// ---------- Countries ----------
// id: what the number is called on the page. tax: what the tax is called. title: what a tax invoice is headed.
const LANDS = {
  IN: { id: 'GSTIN', tax: 'GST', title: 'Tax invoice', like: '27AAPFU0939F1ZV', good: gstinGood, buyer: 50000 },
  GB: { id: 'VAT No.', tax: 'VAT', like: 'GB 123 4567 82', good: vatGbGood, buyer: 250, address: true },
  AU: { id: 'ABN', tax: 'GST', title: 'Tax invoice', like: '51 824 753 556', good: abnGood, buyer: 1000 },
  NZ: { id: 'GST No.', tax: 'GST', like: '49-091-850', good: irdGood, buyer: 1000 },
  CA: { id: 'GST/HST No.', tax: 'GST/HST', like: '12345 6782 RT0001', good: bnGood, buyer: 500 },
  SG: { id: 'GST Reg. No.', tax: 'GST', title: 'Tax invoice', like: '201234567A', good: (s) => /^[A-Z0-9]{8,12}$/.test(s) },
  AE: { id: 'TRN', tax: 'VAT', title: 'Tax invoice', like: '100 1234 5678 9003', good: (s) => /^\d{15}$/.test(s), address: true },
  ZA: { id: 'VAT No.', tax: 'VAT', title: 'Tax invoice', like: '4123456789', good: (s) => /^4\d{9}$/.test(s), address: true, buyer: 5000 },
  SA: { id: 'VAT No.', tax: 'VAT', title: 'Tax invoice', like: '300000000000003', good: (s) => /^3\d{13}3$/.test(s), address: true },
  CH: { id: 'UID', tax: 'MWST', like: 'CHE-116.281.710 MWST', good: uidGood, address: true },
  US: { id: '', tax: 'Sales tax', free: true },
};
for (const [code, shape] of Object.entries(EU)) {
  const re = new RegExp('^(?:' + (code === 'GR' ? 'EL|GR' : code) + ')?' + shape + '$');
  LANDS[code] = { id: 'VAT No.', tax: 'VAT', address: true, eu: true, like: code === 'DE' ? 'DE123456789' : '', good: (s) => re.test(s) || (code === 'DE' && /^\d{10,13}$/.test(s)) };
}
// Where the state takes invoices in itself, or wants the software approved: a PDF alone may not count.
const PORTAL = new Set('AR BE BR CL CO EG ES GR HR HU IT MX MY PE PL PT RO RS SA TR'.split(' '));
export const landRules = (code) => LANDS[code] || null;
export const wantsPortal = (code) => PORTAL.has(code);

const bare = (id) => str(id).toUpperCase().replace(/^\s*(GSTIN|GST\/HST|GST|VAT|ABN|TRN|UST-?IDNR|TVA|IVA|BTW|NIF|REG|NO|NR|N°|ID)\b[\s.:#]*/g, '').replace(/^(REG|NO|NR|ID)\b[\s.:#]*/, '').replace(/[\s.\-/]/g, '');
// '' when the number can be right or nobody can tell; otherwise what is wrong with it.
export function idTrouble(land, id) {
  const s = bare(id), rules = LANDS[land];
  if (!s) return '';
  if (/^\s*\d{3}-\d{2}-\d{4}\s*$/.test(id) && (!rules || land === 'US')) return 'This looks like a Social Security number. Leave it off your invoices.';
  if (!rules?.good || rules.good(s)) return '';
  return 'Check this ' + rules.id.replace(/\.$/, '') + ' for a slip.' + (rules.like ? ' One looks like ' + rules.like + '.' : '');
}
// How a number is written on the page: "GSTIN: 27AAP…". A number typed with its own name in front keeps that.
export function idLine(inv, side, plain) {
  const id = str(inv[side].taxId).trim(), rules = LANDS[inv.land];
  if (!id) return '';
  const head = id.split(/\s/)[0].toUpperCase(), typed = /\s/.test(id) && /[A-Z]/.test(head) && !/\d/.test(head) && !LANDS[head] && !['EL', 'XI'].includes(head);
  if (typed) return id;
  // Theirs is called the same only when it can be one of ours. On a page in another language the EU number keeps that language's name.
  const ours = rules?.id && (side === 'from' || rules.eu || (inv.land !== 'SG' && rules.good(bare(id)))) && !(rules.eu && inv.settings?.language !== 'en');
  const name = inv.settings?.labels?.taxId || (ours ? rules.id : plain);
  return name + ': ' + id;
}
export const idName = (land, plain = 'Tax ID') => LANDS[land]?.id || plain;
const registered = (inv) => !!str(inv.from.taxId).trim() && !idTrouble(inv.land, inv.from.taxId);
// The heading the country wants, in English, on an invoice that charges tax. '' leaves the plain one.
export function landTitle(inv) {
  if (inv.kind !== 'invoice') return '';
  if (inv.land === 'IN' && inv.noGst) return 'Bill of supply';
  const rules = LANDS[inv.land];
  return rules?.title && registered(inv) && (inv.taxes.some((t) => t.rate > 0) || inv.reverseCharge || isExport(inv)) ? rules.title : '';
}

// The country a number or an address gives away, for people who never picked one.
export const landOfId = (id) => { const s = bare(id); return gstinGood(s) ? 'IN' : /^CHE\d{9}/.test(s) ? 'CH' : /^GB\d{9}/.test(s) && vatGbGood(s) ? 'GB' : EU[s.slice(0, 2)] && LANDS[s.slice(0, 2)].good(s) ? s.slice(0, 2) : ''; };
const BY_CURRENCY = { INR: 'IN', GBP: 'GB', AUD: 'AU', NZD: 'NZ', CAD: 'CA', SGD: 'SG', ZAR: 'ZA', AED: 'AE', SAR: 'SA', CHF: 'CH' };
export const landOfMoney = (currency) => BY_CURRENCY[currency] || '';
export const moneyOf = (land) => land === 'US' ? 'USD' : EU[land] && !['BG', 'CZ', 'DK', 'HU', 'PL', 'RO', 'SE'].includes(land) ? 'EUR' : Object.keys(BY_CURRENCY).find((c) => BY_CURRENCY[c] === land) || '';

// ---------- India ----------
export const STATES = { '01': 'Jammu and Kashmir', '02': 'Himachal Pradesh', '03': 'Punjab', '04': 'Chandigarh', '05': 'Uttarakhand', '06': 'Haryana', '07': 'Delhi', '08': 'Rajasthan', '09': 'Uttar Pradesh', 10: 'Bihar', 11: 'Sikkim', 12: 'Arunachal Pradesh', 13: 'Nagaland', 14: 'Manipur', 15: 'Mizoram', 16: 'Tripura', 17: 'Meghalaya', 18: 'Assam', 19: 'West Bengal', 20: 'Jharkhand', 21: 'Odisha', 22: 'Chhattisgarh', 23: 'Madhya Pradesh', 24: 'Gujarat', 26: 'Dadra and Nagar Haveli and Daman and Diu', 27: 'Maharashtra', 29: 'Karnataka', 30: 'Goa', 31: 'Lakshadweep', 32: 'Kerala', 33: 'Tamil Nadu', 34: 'Puducherry', 35: 'Andaman and Nicobar Islands', 36: 'Telangana', 37: 'Andhra Pradesh', 38: 'Ladakh', 97: 'Other Territory' };
export const ABROAD = '96';
// Union territories with no assembly of their own: UTGST in place of SGST.
const NO_ASSEMBLY = new Set(['04', '26', '31', '35', '38']);
export const GST_RATES = [0, 0.25, 3, 5, 18, 40];
const fold = (s) => str(s).toLowerCase().replace(/&/g, 'and').replace(/[^a-z]+/g, ' ');
const OLD = { orissa: '21', pondicherry: '34', uttaranchal: '05', 'new delhi': '07', 'daman and diu': '26' };
function stateIn(address) {
  const text = ' ' + fold(address) + ' ';
  let best = null;
  for (const [code, name] of [...Object.entries(STATES), ...Object.entries(OLD).map(([n, c]) => [c, n])]) { const at = text.lastIndexOf(' ' + fold(name).trim() + ' '); if (at >= 0 && (!best || at > best.at)) best = { at, code }; }
  return best?.code || '';
}
const stateOf = (party) => { const s = bare(party.taxId); return gstinGood(s) ? s.slice(0, 2) : stateIn(party.address); };
export const sellerState = (inv) => stateOf(inv.from);
// Where the supply counts as made: what the person picked, else the customer's state, else your own.
export const placeOf = (inv) => inv.land !== 'IN' ? '' : inv.place || stateOf(inv.to) || (inv.shipTo ? stateIn(inv.shipTo) : '') || sellerState(inv);
export const isExport = (inv) => inv.land === 'IN' && inv.place === ABROAD;
export const placeName = (code) => code === ABROAD ? 'Outside India' : STATES[code] ? STATES[code] + ' (' + code + ')' : '';
export const betweenStates = (inv) => { const a = sellerState(inv), b = placeOf(inv); return isExport(inv) || !!a && !!b && a !== b; };
// The taxes of one GST rate. They share a group, so a line can pick the rate and gets both halves.
const half = (rate) => Math.round(rate / 2 * 1000) / 1000;
export function gstTaxes(rate, inv) {
  const group = 'gst' + rate;
  if (betweenStates(inv)) return [{ id: group + 'i', name: 'IGST', rate, group }];
  return [{ id: group + 'c', name: 'CGST', rate: half(rate), group }, { id: group + 's', name: NO_ASSEMBLY.has(placeOf(inv)) ? 'UTGST' : 'SGST', rate: half(rate), group }];
}
export const gstRates = (inv) => [...new Set(inv.taxes.map((t) => /^gst([\d.]+)$/.exec(t.group || '')?.[1]).filter((x) => x !== undefined).map(Number))];
export const setGst = (inv, rates, more = inv.taxes.filter((t) => !t.group)) => { inv.taxes = [...rates.slice(0, 2).flatMap((r) => gstTaxes(r, inv)), ...more].slice(0, 6); for (const l of inv.lines) if (l.tax && l.tax !== 'none' && !inv.taxes.some((t) => t.group === l.tax)) l.tax = null; };
// Called after anything changed that decides the split. True when the taxes are other ones now.
export function settleGst(inv) {
  if (inv.land !== 'IN') return false;
  let rates = gstRates(inv), more;
  // Taxes typed before the country was known: one GST rate, or its two halves.
  if (!rates.length) { const old = inv.taxes; more = []; if (old.length === 1 && (/^i?gst$/i.test(old[0].name) || !old[0].rate)) rates = [old[0].rate]; else if (old.length === 2 && old[0].name === 'CGST' && old[1].rate === old[0].rate) rates = [old[0].rate * 2]; else return false; }
  const was = JSON.stringify(inv.taxes); setGst(inv, rates, more); return was !== JSON.stringify(inv.taxes);
}
// What India wants beside the number and dates, and the sentence for a sale abroad.
export function landFacts(inv) {
  if (inv.land !== 'IN' || !['invoice', 'credit', 'proforma'].includes(inv.kind) || !registered(inv)) return [];
  const place = placeName(placeOf(inv)), gov = inv.gov || {};
  return [...(place ? [['Place of supply', place]] : []), ['Reverse charge', inv.reverseCharge ? 'Yes' : 'No'], ...(gov.irn ? [['IRN', gov.irn]] : []), ...(gov.ack ? [['Ack. no.', gov.ack]] : [])];
}
export const landRemark = (inv) => !isExport(inv) || inv.kind !== 'invoice' ? '' : inv.taxes.some((t) => t.rate > 0) ? 'Supply meant for export on payment of integrated tax' : 'Supply meant for export under bond or letter of undertaking without payment of integrated tax';
// What the government portal gives back: its JSON file, or the text of its signed QR code. Null for anything else.
export function readGov(text) {
  const s = str(text).trim(), jwt = /^[\w-]{10,}\.[\w-]{20,}\.[\w-]{20,}$/, open = (qr) => { try { const d = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(qr.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)))); return typeof d.data === 'string' ? JSON.parse(d.data) : d; } catch { return {}; } };
  if (jwt.test(s)) { const irn = str(open(s).Irn); return /^[0-9a-f]{64}$/i.test(irn) ? { irn, ack: '', qr: s } : null; }
  let found = null;
  const walk = (v, depth) => { if (!v || typeof v !== 'object' || depth > 6 || found) return; const get = (k) => { const key = Object.keys(v).find((x) => x.toLowerCase() === k); return key ? str(v[key]) : ''; }; const irn = get('irn'), qr = get('signedqrcode'); if (/^[0-9a-f]{64}$/i.test(irn) && jwt.test(qr)) { found = { irn, ack: get('ackno').slice(0, 40), qr }; return; } for (const x of Object.values(v)) walk(x, depth + 1); };
  try { walk(JSON.parse(s), 0); } catch { return null; }
  return found;
}

// ---------- What is missing before it goes out ----------
// `t` is totals(inv). Short sentences; nothing here stops anyone.
export function landChecks(inv, t) {
  const rules = LANDS[inv.land], out = [], name = (rules?.id || 'tax number').replace(/\.$/, ''), total = t.total / 10 ** t.decimals;
  if (!['invoice', 'credit'].includes(inv.kind)) return out;
  const mine = idTrouble(inv.land, inv.from.taxId), has = !!str(inv.from.taxId).trim();
  if (mine) out.push(mine.startsWith('This looks') ? mine : 'Your ' + name + ' doesn’t look right.');
  if (!rules) return out;
  if (t.tax > 0 && !has && !rules.free && !(inv.land === 'CA' && total < 100)) out.push('It charges ' + rules.tax + ' but your ' + name + ' is missing.');
  if ((rules.address || inv.land === 'IN') && has && !str(inv.from.address).trim()) out.push('Your address is missing.');
  const small = rules.buyer && total < rules.buyer, wants = inv.land === 'IN' ? str(inv.to.taxId).trim() || !small : rules.address && !small;
  if (wants && has && !str(inv.to.address).trim()) out.push('The customer’s address is missing.');
  if (inv.land === 'IN' && has) {
    if (str(inv.number).length > 16 || /[^A-Za-z0-9/-]/.test(inv.number)) out.push('For GST a number has at most 16 letters, digits, dashes and slashes.');
    if (inv.lines.some((l) => l.description.trim() && !str(l.code).trim())) out.push('Some lines have no HSN or SAC code.');
    if (!sellerState(inv)) out.push('Your state isn’t clear, so CGST + SGST or IGST is a guess. Add your GSTIN or your state.');
    if (str(inv.to.taxId).trim() && !gstinGood(bare(inv.to.taxId)) && !isExport(inv)) out.push('The customer’s GSTIN doesn’t look right.');
    if (!inv.noGst && !t.tax && !inv.reverseCharge && !isExport(inv)) out.push('It has no GST. If that is right, tick “Bill of supply” under Tax.');
    if (!inv.settings.signature && !inv.signatureImage && !inv.gov?.qr) out.push('A GST invoice needs your signature. Sign it under “Notes and how to pay”.');
  }
  if (inv.land === 'DE' && has && !inv.supplied) out.push('Germany wants the day of the work or delivery on it. Add it under “Number and dates”.');
  return out;
}
export const portalWords = (name) => name + ' may want invoices sent through its own system or made with approved software. Ask your accountant before you send this one as the official invoice.';
