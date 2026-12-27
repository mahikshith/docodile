// The invoice data model and its sums. Plain data, the same in Node and the
// browser. Money is counted in the currency's smallest unit (cents) as whole
// numbers, so totals never drift the way 0.1 + 0.2 does.
import { swissCode, pixCode } from './pay-codes.js';
import { LABEL_WORDS, KIND_WORDS, MONTH_WORDS, knownLanguage, pageWord } from './invoice-words.js';
import { idLine, landTitle, landFacts, setGst, settleGst } from './tax-rules.js';

export const KINDS = [
  { id: 'invoice', name: 'Invoice', prefix: 'INV-' },
  { id: 'quote', name: 'Quote', prefix: 'QUO-' },
  { id: 'estimate', name: 'Estimate', prefix: 'EST-' },
  { id: 'proforma', name: 'Pro forma invoice', prefix: 'PRO-' },
  { id: 'receipt', name: 'Receipt', prefix: 'REC-' },
  { id: 'credit', name: 'Credit note', prefix: 'CN-' },
  { id: 'order', name: 'Purchase order', prefix: 'PO-' },
  { id: 'delivery', name: 'Delivery note', prefix: 'DN-' },
];

export const TEMPLATES = [
  { id: 'classic', name: 'Classic', note: 'Title on the right, ruled table. Safe everywhere.', accent: '1F2937', font: 'sans' },
  { id: 'modern', name: 'Modern', note: 'Coloured band across the top.', accent: '1D4ED8', font: 'sans' },
  { id: 'minimal', name: 'Minimal', note: 'No boxes, lots of air.', accent: '111827', font: 'sans' },
  { id: 'bold', name: 'Bold', note: 'Big title and a filled table header.', accent: 'B91C1C', font: 'sans' },
  { id: 'elegant', name: 'Elegant', note: 'Serif type, thin rules, centred name.', accent: '7C2D12', font: 'serif' },
  { id: 'compact', name: 'Compact', note: 'Small type for long lists of items.', accent: '0F766E', font: 'sans' },
  { id: 'ledger', name: 'Ledger', note: 'Striped rows, typewriter numbers.', accent: '374151', font: 'mono' },
  { id: 'friendly', name: 'Friendly', note: 'Soft colour block behind the totals.', accent: '7C3AED', font: 'sans' },
  { id: 'column', name: 'Column', note: 'Your details in a coloured column down the side.', accent: '134E4A', font: 'sans' },
  { id: 'headline', name: 'Headline', note: 'The amount to pay, big, at the top.', accent: '3730A3', font: 'sans' },
];

// The layout choices of the Design panel. '' means "as the look has it", so a
// saved invoice keeps following its look until a person changes something.
export const LAYOUT_CHOICES = {
  logo: [['', 'As the look'], ['left', 'Left'], ['center', 'Middle'], ['right', 'Right']],
  logoSize: [['s', 'Small'], ['', 'Medium'], ['l', 'Large']],
  margin: [['narrow', 'Narrow'], ['', 'Normal'], ['wide', 'Wide']],
  size: [['s', 'Small'], ['', 'Normal'], ['l', 'Large']],
  table: [['', 'As the look'], ['lines', 'Thin lines'], ['stripes', 'Stripes'], ['grid', 'Grid'], ['open', 'Open']],
  head: [['', 'As the look'], ['line', 'Underlined'], ['filled', 'Filled'], ['soft', 'Soft tint']],
  parties: [['', 'As the look'], ['stack', 'One under the other'], ['side', 'Side by side'], ['swap', 'Customer first']],
  notes: [['', 'Beside the total'], ['below', 'Under the total'], ['above', 'Above the lines']],
  paper: [['', 'White'], ['tint', 'A hint of colour']],
};
export const LETTERS = [['', 'As the look'], ['sans', 'Plain'], ['serif', 'Classic serif'], ['mono', 'Typewriter'], ['lato', 'Lato'], ['roboto', 'Roboto'], ['opensans', 'Open Sans'], ['source', 'Source Sans'], ['garamond', 'Garamond'], ['notoserif', 'Noto Serif'], ['carlito', 'Carlito (like Calibri)'], ['caladea', 'Caladea (like Cambria)']];
export const COLUMN_KEYS = ['item', 'code', 'qty', 'unit', 'rate', 'discount', 'tax', 'amount'];
// The parts under the lines, in the order they are printed.
export const PART_KEYS = ['notes', 'payment', 'terms', 'code', 'signature', 'photos'];
export const emptyLayout = () => ({ ...Object.fromEntries(Object.keys(LAYOUT_CHOICES).map((k) => [k, ''])), columns: [...COLUMN_KEYS], order: [...PART_KEYS], hide: [], footer: '', stamp: false });
export function cleanLayout(raw) {
  const out = emptyLayout(), src = raw && typeof raw === 'object' ? raw : {};
  for (const [key, list] of Object.entries(LAYOUT_CHOICES)) if (list.some(([id]) => id === src[key])) out[key] = src[key];
  // Every column once, in the person's order; the description always stays.
  const ordered = (list, keys) => { const mine = (Array.isArray(list) ? list : []).filter((k, i, all) => keys.includes(k) && all.indexOf(k) === i); for (const k of keys) if (!mine.includes(k)) { const at = mine.indexOf(keys[keys.indexOf(k) - 1]); mine.splice(at < 0 ? mine.length : at + 1, 0, k); } return mine; };
  out.columns = ordered(src.columns, COLUMN_KEYS); out.order = ordered(src.order, PART_KEYS);
  out.hide = (Array.isArray(src.hide) ? src.hide : []).filter((k, i, all) => ['qty', 'rate', 'amount'].includes(k) && all.indexOf(k) === i);
  out.footer = str(src.footer).slice(0, 200); out.stamp = !!src.stamp;
  return out;
}

// Currencies people invoice in: code, sign, and how many decimals it has.
export const CURRENCIES = [
  ['USD', '$', 2], ['EUR', '€', 2], ['GBP', '£', 2], ['INR', '₹', 2], ['CAD', 'CA$', 2], ['AUD', 'A$', 2], ['NZD', 'NZ$', 2], ['SGD', 'S$', 2], ['HKD', 'HK$', 2],
  ['JPY', '¥', 0], ['CNY', 'CN¥', 2], ['KRW', '₩', 0], ['CHF', 'CHF', 2], ['SEK', 'kr', 2], ['NOK', 'kr', 2], ['DKK', 'kr', 2], ['PLN', 'zł', 2], ['CZK', 'Kč', 2], ['HUF', 'Ft', 2],
  ['AED', 'AED', 2], ['SAR', 'SAR', 2], ['QAR', 'QAR', 2], ['KWD', 'KD', 3], ['BHD', 'BD', 3], ['OMR', 'OMR', 3], ['ILS', '₪', 2], ['TRY', '₺', 2], ['ZAR', 'R', 2], ['NGN', '₦', 2], ['KES', 'KSh', 2], ['EGP', 'E£', 2],
  ['BRL', 'R$', 2], ['MXN', 'MX$', 2], ['ARS', 'AR$', 2], ['CLP', 'CLP$', 0], ['COP', 'COL$', 2], ['PHP', '₱', 2], ['IDR', 'Rp', 2], ['MYR', 'RM', 2], ['THB', '฿', 2], ['VND', '₫', 0], ['PKR', 'Rs', 2], ['BDT', '৳', 2], ['LKR', 'Rs', 2],
].map(([code, sign, decimals]) => ({ code, sign, decimals }));
export const currencyOf = (code) => CURRENCIES.find((c) => c.code === String(code || '').toUpperCase()) || { code: String(code || 'USD').toUpperCase().slice(0, 3) || 'USD', sign: String(code || '').toUpperCase().slice(0, 3) + ' ', decimals: 2 };

// How numbers are written: 1,234.56 or 1.234,56 or 1 234,56 or 1,23,456.78.
export const NUMBER_STYLES = [
  { id: 'en', name: '1,234.56', group: ',', point: '.' },
  { id: 'eu', name: '1.234,56', group: '.', point: ',' },
  { id: 'space', name: '1 234,56', group: ' ', point: ',' },
  { id: 'in', name: '1,23,456.78', group: ',', point: '.', lakh: true },
  { id: 'ch', name: "1'234.56", group: "'", point: '.' },
];
export const DATE_STYLES = [
  { id: 'iso', name: '2026-03-09' }, { id: 'dmy', name: '09/03/2026' }, { id: 'mdy', name: '03/09/2026' }, { id: 'dmy-dot', name: '09.03.2026' },
  { id: 'long', name: '9 March 2026' }, { id: 'us-long', name: 'March 9, 2026' }, { id: 'short', name: '9 Mar 2026' },
];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export const TERMS = [
  { id: 'receipt', name: 'Due on receipt', days: 0 }, { id: 'net7', name: 'Net 7', days: 7 }, { id: 'net14', name: 'Net 14', days: 14 }, { id: 'net15', name: 'Net 15', days: 15 },
  { id: 'net30', name: 'Net 30', days: 30 }, { id: 'net45', name: 'Net 45', days: 45 }, { id: 'net60', name: 'Net 60', days: 60 }, { id: 'net90', name: 'Net 90', days: 90 }, { id: 'eom', name: 'End of month', days: -1 }, { id: 'custom', name: 'Pick a date', days: null },
];

// Words printed on the page. A user can change any of them (a "Tax" that is
// called GST or VAT, a "Bill to" that is "Customer").
export const LABELS = {
  from: 'From', to: 'Bill to', shipTo: 'Ship to', number: 'No.', date: 'Date', due: 'Due date', po: 'PO number', terms: 'Terms',
  supplied: 'Supply date', item: 'Description', code: 'Code', qty: 'Qty', unit: 'Unit', rate: 'Rate', discount: 'Discount', tax: 'Tax', amount: 'Amount',
  subtotal: 'Subtotal', shipping: 'Shipping', total: 'Total', paid: 'Paid', balance: 'Balance due', notes: 'Notes', payment: 'Payment details', termsText: 'Terms', taxId: 'Tax ID', page: 'Page',
  inclusive: 'Prices include tax', reverse: 'Reverse charge: customer to account for VAT',
};

const str = (v) => v === null || v === undefined ? '' : String(v);
const num = (v) => { const n = typeof v === 'number' ? v : Number(str(v).replace(/[^\d.,-]/g, '').replace(/,(?=\d{3}(\D|$))/g, '').replace(',', '.')); return Number.isFinite(n) ? n : 0; };
let seed = 0;
export const newId = () => 'l' + Date.now().toString(36) + (seed++).toString(36);

export function emptyLine() { return { id: newId(), description: '', details: '', quantity: 1, unit: '', rate: 0, discount: 0, discountType: 'percent', tax: null, code: '' }; }

export function emptyInvoice(today = new Date()) {
  const iso = isoDate(today);
  return {
    kind: 'invoice', number: 'INV-0001', date: iso, terms: 'net30', due: addDays(iso, 30), po: '', currency: 'USD',
    from: { name: '', address: '', email: '', phone: '', website: '', taxId: '' },
    to: { name: '', address: '', email: '', phone: '', taxId: '' },
    shipTo: '', logo: null, signatureImage: null, photos: [], extra: [],
    lines: [emptyLine()],
    taxes: [{ id: 't1', name: 'Tax', rate: 0 }],
    taxMode: 'exclusive', discount: 0, discountType: 'percent', shipping: 0, shippingTaxed: false, paid: 0, payments: [], reverseCharge: false, roundTo: 0,
    // The country whose tax rules it follows, and what only some of them ask (tax-rules.js).
    land: '', place: '', supplied: '', noGst: false, gov: { irn: '', ack: '', qr: '' },
    notes: '', termsText: '', payment: '',
    pay: { type: 'none', name: '', iban: '', bic: '', upi: '', reference: '', url: '', pix: '', city: '' },
    settings: { template: 'classic', accent: '', font: '', page: 'A4', numbers: 'en', dates: 'long', showUnit: false, showCode: false, showLineDiscount: false, showLineTax: false, showDetails: true, signature: false, labels: {}, language: 'en', layout: emptyLayout() },
  };
}

export function sampleInvoice(today = new Date()) {
  const inv = emptyInvoice(today);
  Object.assign(inv, {
    number: 'INV-0042', po: 'PO-7781',
    from: { name: 'Brightside Studio LLC', address: '48 Harbor Street\nPortland, OR 97204\nUnited States', email: 'billing@brightside.example', phone: '+1 555 010 4477', website: 'brightside.example', taxId: 'EIN 12-3456789' },
    to: { name: 'Northwind Traders Inc.', address: 'Attn: Accounts Payable\n200 Market Avenue\nSeattle, WA 98101', email: 'ap@northwind.example', phone: '', taxId: '' },
    lines: [
      { ...emptyLine(), description: 'Website redesign', details: 'Home, pricing and contact pages', quantity: 1, unit: 'project', rate: 4200 },
      { ...emptyLine(), description: 'Copywriting', details: '', quantity: 12, unit: 'hours', rate: 85 },
      { ...emptyLine(), description: 'Stock photography licence', details: '', quantity: 3, unit: 'pcs', rate: 49.5, discount: 10 },
    ],
    taxes: [{ id: 't1', name: 'Sales tax', rate: 8.5 }],
    notes: 'Thank you for your business.', termsText: 'Payment is due within 30 days. Late payments may be charged 1.5% a month.', payment: 'Bank: First Pacific Bank\nAccount: 0012 3456 789\nRouting: 123000456',
  });
  inv.settings.showUnit = true; inv.settings.showLineDiscount = true;
  return inv;
}

export const MAX_PHOTOS = 12;
// The e-invoice details (einvoice.js): addresses split into parts, IDs and the format. Every value a short string.
export const EINVOICE_KEYS = ['format', 'sellerStreet', 'sellerCity', 'sellerPostcode', 'sellerCountry', 'sellerVatId', 'sellerRegistration', 'sellerContact', 'sellerPhone', 'sellerEmail', 'sellerEndpoint',
  'buyerStreet', 'buyerCity', 'buyerPostcode', 'buyerCountry', 'buyerVatId', 'buyerReference', 'buyerEndpoint', 'deliveryDate', 'zeroCategory', 'exemptReason', 'payMeans'];

// Makes any saved or imported object safe to draw: every field present and of the right kind.
export function normalize(raw, today = new Date()) {
  const base = emptyInvoice(today), src = raw && typeof raw === 'object' ? raw : {};
  const out = { ...base };
  for (const key of ['kind', 'number', 'date', 'terms', 'due', 'po', 'currency', 'shipTo', 'taxMode', 'discountType', 'notes', 'termsText', 'payment']) if (key in src) out[key] = str(src[key]).slice(0, 8000);
  if (!KINDS.some((k) => k.id === out.kind)) out.kind = 'invoice';
  if (!['exclusive', 'inclusive'].includes(out.taxMode)) out.taxMode = 'exclusive';
  if (!['percent', 'amount'].includes(out.discountType)) out.discountType = 'percent';
  if (!isIso(out.date)) out.date = base.date;
  if (out.due && !isIso(out.due)) out.due = '';
  out.currency = currencyOf(out.currency).code;
  for (const key of ['discount', 'shipping', 'paid', 'roundTo']) out[key] = Math.max(0, num(src[key]));
  out.shippingTaxed = !!src.shippingTaxed; out.reverseCharge = !!src.reverseCharge;
  out.land = /^[A-Z]{2}$/.test(src.land) ? src.land : ''; out.place = out.land === 'IN' && /^\d\d$/.test(src.place) ? src.place : ''; out.noGst = out.land === 'IN' && !!src.noGst;
  out.supplied = isIso(src.supplied) ? src.supplied : ''; out.gov = { irn: str(src.gov?.irn).slice(0, 64), ack: str(src.gov?.ack).slice(0, 40), qr: str(src.gov?.qr).slice(0, 2500) };
  for (const side of ['from', 'to']) { out[side] = { ...base[side] }; for (const key of Object.keys(base[side])) if (src[side] && key in src[side]) out[side][key] = str(src[side][key]).slice(0, 2000); }
  const picture = (p, max) => p && typeof p.data === 'string' && p.data.length <= max && /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(p.data) ? { data: p.data, width: Math.max(1, num(p.width) || 1), height: Math.max(1, num(p.height) || 1) } : null;
  out.logo = picture(src.logo, 3_000_000);
  out.signatureImage = picture(src.signatureImage, 1_000_000);
  out.photos = (Array.isArray(src.photos) ? src.photos : []).slice(0, MAX_PHOTOS).map((p) => { const pic = picture(p, 1_500_000); return pic && { ...pic, caption: str(p.caption).slice(0, 200) }; }).filter(Boolean);
  // Money already received: a list of payments (a deposit, part payments). An old single "paid" amount becomes the first.
  out.payments = (Array.isArray(src.payments) ? src.payments : []).filter((p) => p && typeof p === 'object').slice(0, 50).map((p) => ({ id: str(p.id) || newId(), date: isIso(p.date) ? p.date : '', note: str(p.note).slice(0, 80), amount: Math.max(0, num(p.amount)) }));
  if (out.paid > 0 && !out.payments.length) out.payments = [{ id: newId(), date: '', note: '', amount: out.paid }];
  out.paid = 0;
  out.taxes = (Array.isArray(src.taxes) ? src.taxes : base.taxes).slice(0, 6).map((t, i) => ({ id: str(t?.id) || 't' + (i + 1), name: str(t?.name).slice(0, 40) || 'Tax', rate: Math.max(0, Math.min(100, num(t?.rate))), ...(t?.compound ? { compound: true } : {}), ...(t?.group ? { group: str(t.group).slice(0, 20) } : {}) }));
  if (!out.taxes.length) out.taxes = base.taxes;
  out.lines = (Array.isArray(src.lines) ? src.lines : base.lines).slice(0, 500).map((l) => ({
    id: str(l?.id) || newId(), description: str(l?.description).slice(0, 2000), details: str(l?.details).slice(0, 4000), quantity: num(l?.quantity ?? 1), unit: str(l?.unit).slice(0, 20), rate: num(l?.rate),
    discount: Math.max(0, num(l?.discount)), discountType: l?.discountType === 'amount' ? 'amount' : 'percent',
    tax: l?.tax === null || l?.tax === undefined || l?.tax === '' ? null : l.tax === 'none' ? 'none' : str(l.tax), code: str(l?.code).slice(0, 40),
  }));
  out.pay = { ...base.pay }; for (const key of Object.keys(base.pay)) if (src.pay && key in src.pay) out.pay[key] = str(src.pay[key]).slice(0, key === 'url' ? 500 : 140);
  if (!['none', 'epc', 'upi', 'link', 'swiss', 'pix'].includes(out.pay.type)) out.pay.type = 'none';
  // Lines of your own beside the number and dates: a project, a job number, a cost centre.
  out.extra = (Array.isArray(src.extra) ? src.extra : []).filter((x) => x && typeof x === 'object').slice(0, 6).map((x) => ({ name: str(x.name).slice(0, 40), value: str(x.value).slice(0, 120) }));
  if (src.einvoice && typeof src.einvoice === 'object') out.einvoice = Object.fromEntries(EINVOICE_KEYS.filter((k) => k in src.einvoice).map((k) => [k, str(src.einvoice[k]).slice(0, k === 'exemptReason' ? 300 : 200)]));
  out.settings = { ...base.settings, ...(src.settings && typeof src.settings === 'object' ? src.settings : {}) };
  if (!TEMPLATES.some((t) => t.id === out.settings.template)) out.settings.template = 'classic';
  if (!NUMBER_STYLES.some((s) => s.id === out.settings.numbers)) out.settings.numbers = 'en';
  if (!DATE_STYLES.some((s) => s.id === out.settings.dates)) out.settings.dates = 'long';
  if (!['A4', 'Letter'].includes(out.settings.page)) out.settings.page = 'A4';
  if (!LETTERS.some(([id]) => id === out.settings.font)) out.settings.font = '';
  out.settings.language = knownLanguage(out.settings.language);
  out.settings.layout = cleanLayout(out.settings.layout);
  out.settings.accent = /^[0-9a-f]{6}$/i.test(out.settings.accent) ? out.settings.accent.toUpperCase() : '';
  out.settings.labels = Object.fromEntries(Object.entries(out.settings.labels && typeof out.settings.labels === 'object' ? out.settings.labels : {}).filter(([k, v]) => Object.hasOwn(LABELS, k) && str(v).trim()).map(([k, v]) => [k, str(v).slice(0, 60)]));
  return out;
}

const IN_INDIA = { code: 'HSN/SAC', reverse: 'Tax is payable on reverse charge' };
export const labelOf = (inv, key) => inv.settings?.labels?.[key] || (inv.land === 'IN' && IN_INDIA[key]) || LABEL_WORDS[inv.settings?.language]?.[key] || LABELS[key];
// "Invoice", "Rechnung", "Facture": the kind of document as the page says it.
export const titleOf = (inv) => KIND_WORDS[inv.settings?.language]?.[inv.kind] || landTitle(inv) || kindOf(inv).name;
// A tax number with its name, for the page and every file.
export const taxIdLine = (inv, side) => idLine(inv, side, labelOf(inv, 'taxId'));
// The facts a country asks for beside the number and dates, as [name, words].
export const lawFacts = (inv, day = (d) => d) => [...(inv.supplied ? [[labelOf(inv, 'supplied'), day(inv.supplied)]] : []), ...landFacts(inv)];
export function termText(inv) { const t = TERMS.find((x) => x.id === inv.terms), lang = inv.settings?.language; return !t || t.days === null ? '' : t.id === 'receipt' || t.id === 'eom' ? pageWord(lang, t.id) : pageWord(lang, 'net').replace('{n}', t.days); }
export const kindOf = (inv) => KINDS.find((k) => k.id === inv.kind) || KINDS[0];
export const templateOf = (inv) => TEMPLATES.find((t) => t.id === inv.settings.template) || TEMPLATES[0];

// ---------- Dates ----------
const isIso = (s) => /^\d{4}-\d{2}-\d{2}$/.test(str(s)) && !Number.isNaN(Date.parse(s + 'T00:00:00Z'));
export const isoDate = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
export function addDays(iso, days) {
  if (!isIso(iso)) return '';
  const d = new Date(iso + 'T00:00:00Z');
  if (days === -1) return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).toISOString().slice(0, 10);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
export function dueFor(inv) { const t = TERMS.find((x) => x.id === inv.terms); return !t || t.days === null ? inv.due : addDays(inv.date, t.days); }
// Three letters, unless two months would look the same (juin and juillet, March and May in German).
const shortMonth = (months, i) => { const cut = months[i].slice(0, 3); return months.filter((m) => m.startsWith(cut)).length > 1 ? months[i].slice(0, 4) : cut; };
export function formatDate(iso, style = 'long', language = 'en') {
  if (!isIso(iso)) return str(iso);
  const months = MONTH_WORDS[language] || MONTHS;
  const [y, m, d] = iso.split('-').map(Number), dd = String(d).padStart(2, '0'), mm = String(m).padStart(2, '0');
  return style === 'iso' ? iso : style === 'dmy' ? dd + '/' + mm + '/' + y : style === 'mdy' ? mm + '/' + dd + '/' + y : style === 'dmy-dot' ? dd + '.' + mm + '.' + y
    : style === 'us-long' && months === MONTHS ? MONTHS[m - 1] + ' ' + d + ', ' + y : style === 'short' ? d + ' ' + shortMonth(months, m - 1) + ' ' + y
    : language === 'de' ? d + '. ' + months[m - 1] + ' ' + y : language === 'es' || language === 'pt' ? d + ' de ' + months[m - 1] + ' de ' + y : d + ' ' + months[m - 1] + ' ' + y;
}

// ---------- Money ----------
// A number of units as a whole count of the smallest unit, rounded half away from zero.
export function toMinor(value, decimals = 2) {
  const n = num(value), k = 10 ** decimals, scaled = n * k;
  // Lift values such as 1.005 * 100 = 100.49999999999999 back to the half they stand for.
  return Math.sign(scaled) * Math.round(Math.abs(scaled) + 1e-7);
}
const roundHalf = (v) => Math.sign(v) * Math.round(Math.abs(v) + 1e-7);
export function formatNumber(value, decimals = 2, style = 'en') {
  const s = NUMBER_STYLES.find((x) => x.id === style) || NUMBER_STYLES[0];
  const fixed = Math.abs(value) < 1e21 ? Math.abs(value).toFixed(decimals) : String(BigInt(Math.round(Math.abs(value)))), [whole, part] = fixed.split('.');
  const grouped = s.lakh ? whole.replace(/(\d)(?=(\d\d)+\d$)/g, '$1' + s.group) : whole.replace(/\B(?=(\d{3})+(?!\d))/g, s.group);
  return (value < 0 && Number(fixed) !== 0 ? '-' : '') + grouped + (part ? s.point + part : '');
}
export function formatMoney(minor, currency = 'USD', style = 'en') {
  const c = currencyOf(currency), text = formatNumber(Math.abs(minor) / 10 ** c.decimals, c.decimals, style);
  const sign = /^[A-Za-z]{2,}\$?$/.test(c.sign) && !c.sign.endsWith('$') ? c.sign + ' ' : c.sign;
  return (minor < 0 ? '-' : '') + (/\s$/.test(c.sign) ? c.sign : sign) + text;
}
// A price for one, with the extra decimals it was typed with: $0.1432 stays $0.1432.
export const ratePlaces = (rate, decimals = 2) => Math.max(decimals, Math.min(6, (/\.(\d+)$/.exec(Math.abs(num(rate)).toFixed(6).replace(/0+$/, '')) || ['', ''])[1].length));
export function formatRate(rate, currency = 'USD', style = 'en') {
  const c = currencyOf(currency), places = ratePlaces(rate, c.decimals), whole = formatMoney(toMinor(rate, c.decimals), currency, style);
  return places === c.decimals ? whole : (num(rate) < 0 ? '-' : '') + formatMoney(0, currency, style).replace(/[\d.,'\s\u00a0\u202f]+$/, (m) => /^\s/.test(m) ? ' ' : '') + formatNumber(Math.abs(num(rate)), places, style);
}
export const formatQuantity = (q, style = 'en') => { const n = num(q); return formatNumber(n, Number.isInteger(n) ? 0 : Math.min(4, (String(n).split('.')[1] || '').length), style); };

// The taxes on a line that says nothing else: all of them, or with GST rates side by side (groups) the first rate's.
export const usualTaxes = (inv) => inv.taxes.filter((t) => t.rate > 0 && (!t.group || t.group === inv.taxes.find((x) => x.group).group));

// Every sum on the invoice, in the smallest unit. One place, so the page, the
// PDF and the spreadsheet can never disagree.
export function totals(invoice) {
  const inv = invoice, c = currencyOf(inv.currency), d = c.decimals;
  const rateOf = (line) => {
    if (line.tax === 'none' || inv.reverseCharge || inv.noGst) return [];
    if (line.tax === null || line.tax === undefined) return usualTaxes(inv);
    return inv.taxes.filter((t) => (t.id === line.tax || (t.group && t.group === line.tax)) && t.rate > 0);
  };
  const lines = inv.lines.map((line) => {
    // The price as typed, not rounded first: 1,000 kWh at 0.1432 is 143.20, not 140.
    const gross = roundHalf(num(line.quantity) * num(line.rate) * 10 ** d);
    const cut = line.discountType === 'amount' ? Math.min(Math.abs(gross), toMinor(line.discount, d)) * Math.sign(gross || 1) : roundHalf(gross * Math.min(100, num(line.discount)) / 100);
    return { id: line.id, gross, discount: cut, net: gross - cut, taxes: rateOf(line) };
  });
  const lineSum = lines.reduce((n, l) => n + l.net, 0);
  // The discount on the whole invoice is shared over the lines by size, so each tax is charged on what was really paid for.
  const overall = inv.discountType === 'amount' ? Math.min(Math.max(0, lineSum), toMinor(inv.discount, d)) : roundHalf(lineSum * Math.min(100, num(inv.discount)) / 100);
  let left = overall;
  lines.forEach((l, i) => { const share = i === lines.length - 1 ? left : (lineSum ? roundHalf(overall * l.net / lineSum) : 0); l.share = share; left -= share; l.base = l.net - share; });
  const shipping = toMinor(inv.shipping, d);
  const byTax = new Map(inv.taxes.map((t) => [t.id, { id: t.id, name: t.name, rate: t.rate, base: 0, amount: 0 }]));
  const parts = [...lines.map((l) => ({ base: l.base, taxes: l.taxes })), ...(shipping && inv.shippingTaxed && !inv.reverseCharge && !inv.noGst ? [{ base: shipping, taxes: usualTaxes(inv) }] : [])];
  let included = 0;
  for (const part of parts) {
    if (!part.taxes.length) continue;
    const simple = part.taxes.filter((t) => !t.compound), compound = part.taxes.filter((t) => t.compound);
    const simpleRate = simple.reduce((n, t) => n + t.rate, 0) / 100, compoundRate = compound.reduce((n, t) => n + t.rate, 0) / 100;
    // With prices that include tax, the price before tax is worked back out.
    const before = inv.taxMode === 'inclusive' ? part.base / ((1 + simpleRate) * (1 + compoundRate)) : part.base;
    for (const t of simple) { const row = byTax.get(t.id); row.base += before; row.amount += before * t.rate / 100; }
    for (const t of compound) { const row = byTax.get(t.id), on = before * (1 + simpleRate); row.base += on; row.amount += on * t.rate / 100; }
  }
  const taxes = [...byTax.values()].filter((t) => t.rate > 0 && (t.base || t.amount)).map((t) => ({ ...t, base: roundHalf(t.base), amount: roundHalf(t.amount) }));
  const tax = taxes.reduce((n, t) => n + t.amount, 0);
  if (inv.taxMode === 'inclusive') included = tax;
  const subtotal = lineSum;
  let total = subtotal - overall + shipping + (inv.taxMode === 'inclusive' ? 0 : tax);
  let rounding = 0;
  const step = toMinor(inv.roundTo, d);
  if (step > 0) { const snapped = roundHalf(total / step) * step; rounding = snapped - total; total = snapped; }
  // Payments are shown as they were made; what counts as paid never goes past the total.
  const payments = (Array.isArray(inv.payments) ? inv.payments : []).map((p) => ({ id: p.id, date: p.date || '', note: p.note || '', amount: Math.max(0, toMinor(p.amount, d)) })).filter((p) => p.amount > 0);
  const given = Math.max(0, toMinor(inv.paid, d)) + payments.reduce((n, p) => n + p.amount, 0);
  const paid = Math.min(given, Math.max(0, total));
  // Past this the sums can no longer be counted exactly in a JavaScript number.
  const exact = [subtotal, total, given, ...lines.map((l) => l.gross)].every((v) => Math.abs(v) <= Number.MAX_SAFE_INTEGER);
  return { currency: c.code, decimals: d, lines, subtotal, lineDiscounts: lines.reduce((n, l) => n + l.discount, 0), discount: overall, shipping, taxes, tax, included, net: total - tax, rounding, total, paid, payments, overpaid: Math.max(0, given - Math.max(0, total)), balance: total - paid, exact };
}

// "INV-0009" gives "INV-0010"; "2026/099" gives "2026/100"; no number gives a 1 on the end.
export function nextNumber(number) {
  const s = str(number).trim();
  if (!s) return '1';
  const m = /^(.*?)(\d+)(\D*)$/.exec(s);
  if (!m) return s + '-1';
  const next = String(BigInt(m[2]) + 1n).padStart(m[2].length, '0');
  return m[1] + next + m[3];
}

// The next number for a kind of document, from the numbers already used on this device:
// receipts go on from the last REC- number, quotes from the last QUO-, and invoices from the last
// number that is not another kind's.
export function numberFor(numbers, kind = 'invoice') {
  const k = KINDS.find((x) => x.id === kind) || KINDS[0], others = KINDS.filter((x) => x.id !== k.id).map((x) => x.prefix);
  const mine = (Array.isArray(numbers) ? numbers : []).map(str).filter((n) => n.trim() && (n.startsWith(k.prefix) || (k.id === 'invoice' && !others.some((p) => n.startsWith(p)))));
  return mine.length ? nextNumber(mine[mine.length - 1]) : k.prefix + '0001';
}

// ---------- Spreadsheets ----------
export const LINE_COLUMNS = ['Description', 'Details', 'Quantity', 'Unit', 'Rate', 'Discount', 'Tax', 'Amount', 'Code'];
// The invoice as two sheets: what it says on top, and its lines.
export function toSheets(invoice) {
  const inv = invoice, t = totals(inv), k = 10 ** t.decimals, money = (v) => v / k;
  const summary = [['Field', 'Value'], ['Type', kindOf(inv).name], ['Number', inv.number], ['Date', inv.date], ['Due', dueFor(inv)], ['PO number', inv.po], ['Currency', t.currency],
    ['From', inv.from.name], ['From address', inv.from.address], ['From tax ID', inv.from.taxId], ['To', inv.to.name], ['To address', inv.to.address], ['To tax ID', inv.to.taxId],
    ['Subtotal', money(t.subtotal)], ['Discount', money(t.discount)], ['Shipping', money(t.shipping)], ...t.taxes.map((x) => [x.name + ' ' + x.rate + '%', money(x.amount)]), ['Total', money(t.total)], ['Paid', money(t.paid)], ['Balance due', money(t.balance)], ['Notes', inv.notes]];
  const lines = [LINE_COLUMNS, ...inv.lines.map((l, i) => [l.description, l.details, l.quantity, l.unit, l.rate, l.discount ? (l.discountType === 'amount' ? l.discount : l.discount + '%') : '', t.lines[i].taxes.map((x) => x.rate + '%').join(' + '), money(t.lines[i].net), l.code])];
  return { sheets: [{ name: 'Invoice', rows: summary }, { name: 'Lines', rows: lines }] };
}

const HEADS = {
  description: /^(description|item|items?\s*name|product|service|particulars|name|title|article|bezeichnung|designation|descripci[oó]n|artikel)$/i,
  details: /^(details?|notes?|comment|remarks?)$/i,
  quantity: /^(qty|quantity|qnty|hours|hrs|units|count|menge|quantit[eé]|cantidad|pcs|nos?)\.?$/i,
  unit: /^(unit|uom|unit of measure|einheit|unit[eé])$/i,
  rate: /^(rate|price|unit\s*price|unit\s*cost|cost|price\s*each|each|preis|prix|precio|mrp|amount\s*each|u\.?\s*price)$/i,
  discount: /^(discount|disc\.?|rabatt|remise|descuento)(\s*%)?$/i,
  tax: /^(tax|vat|gst|tax\s*%|vat\s*%|gst\s*%|tax\s*rate|mwst|tva|iva)$/i,
  amount: /^(amount|total|line\s*total|sum|net|betrag|montant|importe)$/i,
  code: /^((hsn|sac)([\s/]*(sac|code))*|sku|(item|product)?\s*code|item no\.?)$/i,
};
// Lines out of a spreadsheet or CSV. The header row is found by its words, so
// columns can come in any order and under everyday names; with no header the
// columns are taken as description, quantity, rate.
export function linesFromRows(rows) {
  const table = (rows || []).map((r) => (r || []).map((c) => str(c).trim())).filter((r) => r.some(Boolean));
  if (!table.length) return { lines: [], skipped: 0, columns: {} };
  let head = -1, map = {};
  for (let r = 0; r < Math.min(table.length, 15) && head < 0; r++) {
    const found = {};
    table[r].forEach((cell, c) => { for (const [key, re] of Object.entries(HEADS)) if (!(key in found) && re.test(cell)) { found[key] = c; break; } });
    if ('description' in found && ('quantity' in found || 'rate' in found || 'amount' in found)) { head = r; map = found; }
  }
  if (head < 0) map = { description: 0, quantity: 1, rate: 2 };
  const lines = [];
  let skipped = 0;
  for (const row of table.slice(head + 1)) {
    const description = row[map.description] || '';
    const total = /^(sub\s*-?total|total|grand total|tax|vat|gst|shipping|discount|balance|amount due)\b/i.test(description);
    const quantity = 'quantity' in map ? parseNumber(row[map.quantity]) : null, rate = 'rate' in map ? parseNumber(row[map.rate]) : null, amount = 'amount' in map ? parseNumber(row[map.amount]) : null;
    if (!description || total || (quantity === null && rate === null && amount === null)) { if (row.some(Boolean)) skipped++; continue; }
    const q = quantity ?? 1, price = rate ?? (amount !== null && q ? amount / q : 0);
    const disc = 'discount' in map ? row[map.discount] : '', tax = 'tax' in map ? parseNumber(row[map.tax]) : null;
    lines.push({ ...emptyLine(), description, details: 'details' in map ? row[map.details] || '' : '', quantity: q, unit: 'unit' in map ? row[map.unit] || '' : '', code: 'code' in map ? row[map.code] || '' : '', rate: Math.round(price * 1e6) / 1e6,
      discount: Math.abs(parseNumber(disc) ?? 0), discountType: /%/.test(disc) || (parseNumber(disc) ?? 0) <= 100 && !/[.,]\d{2}$/.test(disc) ? 'percent' : 'amount', ...(tax !== null ? { taxRate: tax } : {}) });
  }
  return { lines, skipped, columns: map };
}

// A number as people type it in any country: "1,234.56", "1.234,56", "1 234,56", "(45.00)", "$1,200", "12%".
// What people type in a number box: 1,234.56 or 1.234,56, digits of any script, a fraction (1/2), a small sum (3*45+20).
export function typedNumber(text) {
  const s = str(text).trim().replace(/\p{Nd}/gu, (c) => { let z = c.codePointAt(0); while (/\p{Nd}/u.test(String.fromCodePoint(z - 1)) && c.codePointAt(0) - z < 9) z--; return String(c.codePointAt(0) - z); }).replace(/\u066b/g, '.').replace(/\u066c/g, ',');
  if (/^\d+(\.\d+)?e\d{1,2}$/i.test(s)) return Number(s);
  const part = '\\d[\\d.,\u2019\' ]*|[.,]\\d+', sum = new RegExp('^(' + part + ')(\\s*[-+*x×/÷]\\s*(' + part + '))+$', 'i');
  if (!sum.test(s) || /^\d+[-/]\d+[-/]\d+$/.test(s)) return parseNumber(s);
  // Times and divide first, then plus and minus.
  const bits = s.split(/([-+*x×/÷])/i), n = (t) => parseNumber(t) ?? 0, out = [n(bits[0])];
  for (let i = 1; i < bits.length; i += 2) { const op = bits[i].toLowerCase(), v = n(bits[i + 1]); if (op === '+') out.push(v); else if (op === '-') out.push(-v); else if (op === '/' || op === '÷') out.push(v ? out.pop() / v : 0 * out.pop()); else out.push(out.pop() * v); }
  return Math.round(out.reduce((a, b) => a + b, 0) * 1e8) / 1e8;
}
export function parseNumber(text) {
  let s = str(text).trim();
  if (!s) return null;
  const negative = /^\(.*\)$/.test(s) || /^[-−–]/.test(s) || /[-−]$/.test(s) || /\bCR\b/i.test(s);
  s = s.replace(/[^\d.,'  ]/g, '').replace(/[ ' ]/g, '');
  if (!/\d/.test(s)) return null;
  const lastDot = s.lastIndexOf('.'), lastComma = s.lastIndexOf(',');
  let point = '';
  if (lastDot >= 0 && lastComma >= 0) point = lastDot > lastComma ? '.' : ',';
  else if (lastComma >= 0) point = (s.match(/,/g).length === 1 && !/,\d{3}$/.test(s)) || /^0,/.test(s) ? ',' : '';
  else if (lastDot >= 0) point = s.match(/\./g).length === 1 && !(/^\d{1,3}\.\d{3}$/.test(s) && !/^0\./.test(s)) ? '.' : s.match(/\./g).length === 1 ? '?' : '';
  // "1.234" alone is a guess; a thousand is far more common on an invoice than three decimals.
  if (point === '?') point = '';
  const clean = point ? s.slice(0, s.lastIndexOf(point)).replace(/[.,]/g, '') + '.' + s.slice(s.lastIndexOf(point) + 1) : s.replace(/[.,]/g, '');
  const n = Number(clean);
  return Number.isFinite(n) ? (negative ? -n : n) : null;
}

// The text inside a pay-by-phone QR code, or '' when it cannot be made (and why).
// 'epc' is the European bank-transfer code (SEPA, euros only); 'upi' is India's; 'swiss' is the QR-bill
// (its slip is drawn from `bill`) and 'pix' is Brazil's.
export function payString(invoice) {
  const inv = invoice, pay = inv.pay || {}, t = totals(inv), due = (t.paid ? t.balance : t.total) / 10 ** t.decimals;
  const name = (pay.name || inv.from.name || '').trim(), ref = (pay.reference || inv.number || '').trim();
  if (pay.type === 'epc') {
    const iban = str(pay.iban).replace(/\s/g, '').toUpperCase();
    if (t.currency !== 'EUR') return { text: '', why: 'A SEPA code only works for euros.' };
    if (!/^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(iban) || !name) return { text: '', why: 'Add the account name and a full IBAN.' };
    if (due <= 0 || due > 999999999.99) return { text: '', why: 'There is nothing left to pay.' };
    return { text: ['BCD', '002', '1', 'SCT', str(pay.bic).replace(/\s/g, '').toUpperCase().slice(0, 11), name.slice(0, 70), iban, 'EUR' + due.toFixed(2), '', '', ref.slice(0, 140)].join('\n').replace(/\n+$/, ''), why: '' };
  }
  if (pay.type === 'upi') {
    const id = str(pay.upi).trim();
    if (t.currency !== 'INR') return { text: '', why: 'A UPI code only works for rupees.' };
    if (!/^[\w.\-]{2,}@[A-Za-z][\w.\-]{1,}$/.test(id) || !name) return { text: '', why: 'Add the name and a UPI ID like name@bank.' };
    if (due <= 0) return { text: '', why: 'There is nothing left to pay.' };
    const q = (v) => encodeURIComponent(v).replace(/%40/g, '@');
    return { text: 'upi://pay?pa=' + q(id) + '&pn=' + q(name.slice(0, 50)) + '&am=' + due.toFixed(2) + '&cu=INR&tn=' + q(ref.slice(0, 50)), why: '' };
  }
  if (pay.type === 'swiss') return swissCode({ iban: pay.iban, name, address: inv.from.address, to: inv.to, number: ref, message: (titleOf(inv) + ' ' + inv.number).trim(), amount: due, currency: t.currency });
  if (pay.type === 'pix') return pixCode({ key: pay.pix, name, city: pay.city, number: ref, amount: due, currency: t.currency });
  if (pay.type === 'link') {
    const url = payUrl(inv);
    return url ? { text: url, why: '' } : { text: '', why: 'Paste a payment link that starts with https://' };
  }
  return { text: '', why: '' };
}
// A payment link as typed (PayPal.me, Stripe, a bank's page), or '' when it isn't a safe web address.
export function payUrl(inv) {
  let url = str(inv.pay?.url).trim();
  // {amount} and {number} in the link stand for what is still to pay and the invoice's number.
  if (/\{(amount|number)\}/i.test(url)) { const t = totals(inv); url = url.replace(/\{amount\}/gi, (Math.max(0, t.balance) / 10 ** t.decimals).toFixed(t.decimals)).replace(/\{number\}/gi, encodeURIComponent(inv.number)); }
  if (url && !/^[a-z][a-z\d+.-]*:/i.test(url)) url = 'https://' + url;
  try { const u = new URL(url); return u.protocol === 'https:' && u.hostname.includes('.') && !u.username ? u.href : ''; } catch { return ''; }
}

// Many invoices out of one sheet: a row per line, with the invoice number and the customer beside it.
// Rows with the same invoice number become one invoice; with no number column, each customer gets one.
const SHEET_HEADS = {
  number: /^(invoice\s*(no|number|num|#|nr|id)?\.?|inv\.?\s*(no|#)?\.?|number|no\.?|rechnungsnummer|facture)$/i,
  customer: /^(customer|client|bill\s*to|buyer|company|customer\s*name|client\s*name|kunde|cliente)$/i,
  address: /^((customer|client|billing)?\s*address|adresse|direcci[oó]n)$/i,
  email: /^((customer|client)?\s*e-?mail)$/i,
  taxId: /^((customer|client)?\s*(tax|vat|gst)\s*(id|no|number)|gstin|vat\s*id)$/i,
  date: /^((invoice)?\s*date|datum|fecha)$/i,
  due: /^(due(\s*date)?|pay\s*by|fällig)$/i,
  po: /^(p\.?o\.?(\s*(no|number|#))?|purchase\s*order|order\s*(no|number|#))$/i,
  currency: /^(currency|curr\.?|währung|moneda|devise)$/i,
  notes: /^(invoice\s*)?(notes?|memo|message)$/i,
};
export function invoicesFromRows(rows, base, today = new Date()) {
  const table = (rows || []).map((r) => (r || []).map((c) => str(c).trim())).filter((r) => r.some(Boolean));
  let head = -1, map = {};
  for (let r = 0; r < Math.min(table.length, 15) && head < 0; r++) {
    const found = {};
    table[r].forEach((cell, c) => { for (const [key, re] of Object.entries(SHEET_HEADS)) if (!(key in found) && re.test(cell)) { found[key] = c; return; } });
    if (('number' in found || 'customer' in found) && table[r].some((cell) => HEADS.description.test(cell))) { head = r; map = found; }
  }
  if (head < 0) return { invoices: [], why: 'The sheet needs a heading row with Customer or Invoice number, and Description with Quantity and Price.' };
  // The line columns are read by the same code that reads a pasted price list, one group of rows at a time.
  const groups = new Map(), meta = new Set(Object.values(map)), headRow = table[head].map((cell, c) => meta.has(c) ? '' : cell);
  let last = '';
  for (const row of table.slice(head + 1)) {
    const id = ('number' in map ? row[map.number] : '') || ('customer' in map && !('number' in map) ? row[map.customer] : '') || last;
    if (!id) continue;
    last = id;
    if (!groups.has(id)) groups.set(id, []);
    groups.get(id).push(row);
  }
  const model = normalize(base, today), invoices = [];
  let number = model.number;
  const dateOf = (text) => { if (isIso(text)) return text; const m = /^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/.exec(text); if (!m) return ''; const [a, b] = [Number(m[1]), Number(m[2])]; const iso = a > 12 ? m[3] + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0') : b > 12 || /^(mdy|us-long)$/.test(model.settings.dates) ? m[3] + '-' + m[1].padStart(2, '0') + '-' + m[2].padStart(2, '0') : m[3] + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0'); return isIso(iso) ? iso : ''; };
  for (const [id, group] of groups) {
    const get = (key) => key in map ? group.map((r) => r[map[key]]).find(Boolean) || '' : '';
    const { lines } = linesFromRows([headRow, ...group.map((r) => r.map((cell, c) => meta.has(c) ? '' : cell))]);
    if (!lines.length) continue;
    const inv = JSON.parse(JSON.stringify(model));
    inv.number = 'number' in map ? id : number;
    number = nextNumber(number);
    inv.to = { ...inv.to, name: get('customer') || ('customer' in map ? '' : inv.to.name), address: get('address').replace(/\s*[;|]\s*/g, '\n'), email: get('email'), taxId: get('taxId') };
    const date = dateOf(get('date')); if (date) inv.date = date;
    const due = dateOf(get('due')); if (due) { inv.terms = 'custom'; inv.due = due; } else if (inv.terms !== 'custom') inv.due = dueFor(inv);
    if (get('po')) inv.po = get('po');
    if (get('currency')) inv.currency = currencyOf(get('currency')).code;
    if (get('notes')) inv.notes = get('notes');
    if (inv.land === 'IN') { const rates = [...new Set(lines.map((l) => l.taxRate).filter((x) => x > 0))]; if (rates.length) setGst(inv, rates, []); else settleGst(inv); }
    // A tax rate on a line picks the tax with that rate, or adds one.
    inv.lines = lines.map(({ taxRate, ...line }) => {
      if (taxRate === undefined) return line;
      if (!taxRate) return { ...line, tax: 'none' };
      if (inv.taxes.some((t) => t.group === 'gst' + taxRate)) return { ...line, tax: 'gst' + taxRate };
      let tax = inv.taxes.find((t) => t.rate === taxRate);
      if (!tax) { if (inv.taxes.length === 1 && !inv.taxes[0].rate) { inv.taxes[0].rate = taxRate; tax = inv.taxes[0]; } else if (inv.taxes.length < 6) { tax = { id: 't' + (inv.taxes.length + 1) + taxRate, name: inv.taxes[0]?.name || 'Tax', rate: taxRate }; inv.taxes.push(tax); } }
      return { ...line, tax: tax ? tax.id : null };
    });
    invoices.push(normalize(inv, today));
  }
  return { invoices, why: invoices.length ? '' : 'No lines with a description and a price were found.' };
}

// The sample sheet for many invoices at once: a row per line, rows with the same number belong together.
export const SAMPLE_ROWS = [['Invoice number', 'Customer', 'Address', 'Email', 'Date', 'Due date', 'Description', 'Quantity', 'Unit', 'Price', 'Tax'],
  ['INV-0101', 'Northwind Traders Inc.', '200 Market Avenue; Seattle, WA 98101', 'ap@northwind.example', '2026-03-09', '2026-04-08', 'Website redesign', 1, 'project', 4200, '8.5%'],
  ['INV-0101', '', '', '', '', '', 'Copywriting', 12, 'hours', 85, '8.5%'],
  ['INV-0102', 'Pine & Co', '3 Mill Lane; Leeds LS1 4AB', 'accounts@pine.example', '2026-03-09', '', 'Monthly retainer', 1, 'month', 1500, '8.5%']];
