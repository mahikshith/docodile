// E-invoices (EN 16931): the invoice maker's invoice as structured XML in UBL
// or CII, and such files read back. Pure: no page, no network, the same in Node
// and the browser. Money stays in whole minor units (cents) until the text is
// written, and every sum rule of the standard is checked before a file is made.
//
// Rule sets checked against (see docs/conversions.md): CEN EN 16931 validation
// artefacts, XRechnung 3.0 schematron 2.6.0, Peppol BIS Billing 3.0.
import { totals, dueFor, currencyOf, kindOf, emptyLine, toMinor, EINVOICE_KEYS } from './invoice-model.js';
import { ibanOk, toMakerInvoice, audit } from './invoice-read.js';

// ---------- Formats ----------
const CIUS_XR = 'urn:cen.eu:en16931:2017#compliant#urn:xeinkauf.de:kosit:xrechnung_3.0';
const PEPPOL_SPEC = 'urn:cen.eu:en16931:2017#compliant#urn:fdc:peppol.eu:2017:poacc:billing:3.0';
const BILLING = 'urn:fdc:peppol.eu:2017:poacc:billing:01:1.0';
const EN = 'urn:cen.eu:en16931:2017';
export const FORMATS = [
  { id: 'xrechnung-ubl', name: 'XRechnung (UBL)', syntax: 'ubl', spec: CIUS_XR, process: BILLING, rules: 'xrechnung', note: 'For public offices in Germany.' },
  { id: 'xrechnung-cii', name: 'XRechnung (CII)', syntax: 'cii', spec: CIUS_XR, process: BILLING, rules: 'xrechnung', note: 'For public offices in Germany, in the CII syntax.' },
  { id: 'peppol', name: 'Peppol BIS Billing 3.0', syntax: 'ubl', spec: PEPPOL_SPEC, process: BILLING, rules: 'peppol', note: 'For buyers on the Peppol network (many public offices and firms in Europe).' },
  { id: 'en-ubl', name: 'EN 16931 (UBL)', syntax: 'ubl', spec: EN, process: '', rules: 'en', note: 'The European standard on its own, in UBL.' },
  { id: 'en-cii', name: 'EN 16931 (CII)', syntax: 'cii', spec: EN, process: '', rules: 'en', note: 'The European standard on its own, in CII.' },
  // A PDF, not an .xml: the invoice people read with the EN 16931 data (CII) inside it. Built by einvoice-pdf.js.
  { id: 'facturx', name: 'ZUGFeRD / Factur-X (PDF with the data inside)', syntax: 'cii', spec: EN, process: '', rules: 'en', hybrid: true, note: 'One PDF for people and software: what ZUGFeRD (Germany) and Factur-X (France) are.' },
];
export const formatOf = (id) => FORMATS.find((f) => f.id === id) || FORMATS[3];
// The Factur-X / ZUGFeRD guideline ids, for a later hybrid PDF: toCii(model, { guideline: FACTURX.en16931 }).
export const FACTURX = { en16931: EN, basic: 'urn:cen.eu:en16931:2017#compliant#urn:factur-x.eu:1p0:basic', extended: 'urn:cen.eu:en16931:2017#conformant#urn:factur-x.eu:1p0:extended' };

export const ZERO_KINDS = [['Z', 'Zero rated'], ['E', 'Exempt'], ['AE', 'Reverse charge'], ['K', 'Sale to another EU country'], ['G', 'Export outside the EU'], ['O', 'Not subject to VAT']];
export const PAY_MEANS = [['58', 'SEPA bank transfer'], ['30', 'Bank transfer'], ['10', 'Cash'], ['1', 'Not stated']];
const REASONS = { E: 'Exempt from VAT', AE: 'Reverse charge', K: 'Intra-community supply', G: 'Export outside the EU', O: 'Not subject to VAT' };
const VATEX = { AE: 'VATEX-EU-AE', K: 'VATEX-EU-IC', G: 'VATEX-EU-G', O: 'VATEX-EU-O' };

// ---------- Code lists (facts) ----------
// ISO 3166-1 alpha-2, as the EN 16931 code list has it.
const CODES = 'AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW'.split(' ');
const VAT_PREFIXES = new Set([...CODES, 'XI', '1A', 'EL']);
const regionName = (() => { try { const names = new Intl.DisplayNames(['en'], { type: 'region' }); return (c) => names.of(c) || c; } catch { return (c) => c; } })();
export const COUNTRIES = CODES.map((code) => ({ code, name: regionName(code) })).sort((a, b) => a.name.localeCompare(b.name, 'en'));
const fold = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const COUNTRY_WORDS = new Map([...COUNTRIES.map((c) => [fold(c.name), c.code]),
  ...Object.entries({ usa: 'US', 'u s a': 'US', 'u s': 'US', us: 'US', 'united states of america': 'US', america: 'US', uk: 'GB', 'u k': 'GB', 'great britain': 'GB', britain: 'GB', england: 'GB', scotland: 'GB', wales: 'GB', 'northern ireland': 'GB',
    deutschland: 'DE', allemagne: 'DE', 'the netherlands': 'NL', netherlands: 'NL', nederland: 'NL', holland: 'NL', eire: 'IE', 'republic of ireland': 'IE', bharat: 'IN', osterreich: 'AT', schweiz: 'CH', suisse: 'CH', svizzera: 'CH', espana: 'ES', italia: 'IT',
    belgie: 'BE', belgique: 'BE', polska: 'PL', danmark: 'DK', sverige: 'SE', norge: 'NO', suomi: 'FI', 'czech republic': 'CZ', 'south korea': 'KR', korea: 'KR', uae: 'AE', 'u a e': 'AE', 'hong kong': 'HK', luxemburg: 'LU', portugal: 'PT', frankreich: 'FR' })]);
export function countryCode(text) {
  const s = String(text || '').trim();
  if (/^[A-Za-z]{2}$/.test(s) && CODES.includes(s.toUpperCase())) return s.toUpperCase();
  return COUNTRY_WORDS.get(fold(s)) || '';
}
export const countryName = (code) => COUNTRIES.find((c) => c.code === code)?.name || code || '';

// Electronic address schemes (CEF EAS code list), and the ones Peppol takes (no EM).
const EAS = new Set('0002 0007 0009 0037 0060 0088 0096 0097 0106 0130 0135 0142 0147 0151 0154 0158 0170 0177 0183 0184 0188 0190 0191 0192 0193 0194 0195 0196 0198 0199 0200 0201 0202 0203 0204 0205 0208 0209 0210 0211 0212 0213 0215 0216 0217 0218 0221 0225 0230 0235 0240 0244 0242 0245 0246 0248 9910 9913 9914 9915 9918 9919 9920 9922 9923 9924 9925 9926 9927 9928 9929 9930 9931 9932 9933 9934 9935 9936 9937 9938 9939 9940 9941 9942 9943 9944 9945 9946 9947 9948 9949 9950 9951 9952 9953 9957 9959 9960 AN AQ AS AU EM'.split(' '));
const PEPPOL_EAS = new Set('0002 0007 0009 0060 0088 0096 0097 0106 0130 0135 0142 0151 0158 0183 0184 0188 0190 0191 0192 0195 0196 0198 0199 0200 0201 0204 0208 0209 0210 0211 0216 0218 0221 0225 0230 0235 0240 0242 0244 0245 0246 0248 9910 9913 9914 9915 9918 9919 9920 9922 9923 9924 9925 9926 9927 9928 9929 9930 9931 9932 9933 9934 9935 9936 9937 9938 9939 9940 9941 9942 9943 9944 9945 9946 9947 9948 9949 9950 9951 9952 9953 9957 9959'.split(' '));

// Everyday unit words to UN/ECE Recommendation 20 codes.
const UNIT_WORDS = [
  ['HUR', 'h hr hrs hour hours std std. stunde stunden heure heures hora horas'], ['DAY', 'day days d tag tage jour jours dia dias'], ['WEE', 'week weeks wk woche wochen semaine semaines semana semanas'],
  ['MON', 'month months mo monat monate mois mes meses'], ['ANN', 'year years yr jahr jahre an ans annee annees ano anos'], ['MIN', 'min mins minute minutes minuten minuto minutos'],
  ['H87', 'pc pcs piece pieces stk stk. stuck stueck piece pieces pieza piezas ud uds unidad unidades'], ['KGM', 'kg kgs kilo kilos kilogram kilograms'], ['GRM', 'g gram grams gramm'], ['TNE', 't tonne tonnes ton tons'],
  ['LTR', 'l litre litres liter liters'], ['MTR', 'm metre metres meter meters'], ['KMT', 'km kilometre kilometres kilometer kilometers'], ['MTK', 'm2 m² sqm sq m square metre square metres'], ['MTQ', 'm3 m³ cubic metre cubic metres'],
  ['KWH', 'kwh'], ['LS', 'project projects flat flat fee lump sum pauschal pauschale forfait forfaits'], ['SET', 'set sets'], ['PR', 'pair pairs paar paire paires par pares'],
];
const UNIT_MAP = new Map(UNIT_WORDS.flatMap(([code, words]) => [...words.split(' '), ...(code === 'MTK' ? ['square metre', 'square metres', 'sq m'] : code === 'MTQ' ? ['cubic metre', 'cubic metres'] : code === 'LS' ? ['flat fee', 'lump sum'] : [])].map((w) => [w, code])));
export function unitCode(text) {
  const raw = String(text || '').trim().toLowerCase(), s = raw.replace(/[²]/g, '2').replace(/[³]/g, '3');
  return UNIT_MAP.get(raw) || UNIT_MAP.get(s) || UNIT_MAP.get(s.replace(/\.$/, '')) || UNIT_MAP.get(fold(s)) || 'C62';
}
const UNIT_BACK = { HUR: 'hours', DAY: 'days', WEE: 'weeks', MON: 'months', ANN: 'years', MIN: 'minutes', H87: 'pcs', KGM: 'kg', GRM: 'g', TNE: 't', LTR: 'l', MTR: 'm', KMT: 'km', MTK: 'm²', MTQ: 'm³', KWH: 'kWh', LS: 'project', SET: 'set', PR: 'pair', C62: '', XPP: '', EA: '' };

// ---------- Small helpers ----------
const str = (v) => v === null || v === undefined ? '' : String(v);
const clean = (v) => str(v).replace(/[^\t\n\r\x20-퟿-�\u{10000}-\u{10FFFF}]/gu, '').trim();
const esc = (v) => clean(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const isIso = (s) => /^\d{4}-\d{2}-\d{2}$/.test(str(s)) && !Number.isNaN(Date.parse(s + 'T00:00:00Z'));
const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
// A number as a plain decimal string, never 1e-7.
export function decimal(n, max = 10) {
  const v = num(n);
  if (Number.isInteger(v)) return String(v);
  return v.toFixed(max).replace(/0+$/, '').replace(/\.$/, '');
}
// Minor units as text with the currency's decimals.
const money = (v, d) => { const a = Math.abs(v), k = 10 ** d, whole = Math.floor(a / k), part = a - whole * k; return (v < 0 ? '-' : '') + whole + (d ? '.' + String(part).padStart(d, '0') : ''); };
const sum = (list, f = (x) => x) => list.reduce((n, x) => n + f(x), 0);
// "DE 123.456.789" → "DE123456789", or '' when it isn't shaped like a VAT ID.
export function vatIdOf(text) {
  const s = str(text).trim().replace(/^(?:vat|tva|iva|btw|mwst|moms|uid|ust\.?-?\s?id\.?-?\s?nr\.?|ust-?idnr\.?|vat\s*(?:no|id|number|reg\w*)\.?)[\s.:#-]*(?=[A-Za-z]{2})/i, '').replace(/[\s.]/g, '').toUpperCase();
  return /^[A-Z]{2}[A-Z0-9]{2,13}$/.test(s) && VAT_PREFIXES.has(s.slice(0, 2)) ? s : '';
}
const vatClean = (text) => str(text).replace(/[\s.]/g, '').toUpperCase();
// "0088:1234567890123" → { scheme: '0088', id }; an e-mail address → EM.
export function endpointOf(text) {
  const s = clean(text);
  if (!s) return null;
  const m = /^([0-9]{4}|[A-Z]{2}):\s*(.+)$/.exec(s);
  if (m) return { scheme: m[1], id: m[2].trim() };
  return { scheme: 'EM', id: s };
}

// ---------- Addresses ----------
const US_STATES = new Set('AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY DC PR'.split(' '));
const CA_PROV = new Set('AB BC MB NB NL NS NT NU ON PE QC SK YT'.split(' '));
const AU_STATES = new Set('NSW VIC QLD WA SA TAS ACT NT'.split(' '));
const SHAPES = [
  // Portland, OR 97204 / Toronto, ON M5V 3L9
  [/^(.+?),?\s+([A-Z]{2})\s+(\d{5}(?:-\d{4})?)$/, (m) => US_STATES.has(m[2]) ? { city: m[1] + ', ' + m[2], postcode: m[3], country: 'US' } : null],
  [/^(.+?),?\s+([A-Z]{2})\s+([A-Z]\d[A-Z]\s?\d[A-Z]\d)$/i, (m) => CA_PROV.has(m[2].toUpperCase()) ? { city: m[1] + ', ' + m[2].toUpperCase(), postcode: m[3].toUpperCase(), country: 'CA' } : null],
  // Sydney NSW 2000
  [/^(.+?),?\s+(NSW|VIC|QLD|WA|SA|TAS|ACT|NT)\s+(\d{4})$/i, (m) => ({ city: m[1] + ' ' + m[2].toUpperCase(), postcode: m[3], country: 'AU' })],
  // Dublin 2, D02 AF30
  [/^(.+?),?\s+((?:[AC-FHKNPRTV-Y]\d{2}|D6W)\s?[0-9AC-FHKNPRTV-Y]{4})$/i, (m) => ({ city: m[1], postcode: m[2].toUpperCase(), country: 'IE' })],
  // London SW1A 1AA
  [/^(.+?),?\s+([A-Z]{1,2}\d[A-Z\d]?\s?\d[A-Z]{2})$/i, (m) => ({ city: m[1], postcode: m[2].toUpperCase(), country: 'GB' })],
  // 1012 AB Amsterdam
  [/^(\d{4}\s?[A-Z]{2})\s+(.+)$/, (m) => ({ city: m[2], postcode: m[1], country: 'NL' })],
  // 10115 Berlin, 75001 Paris, D-10115 Berlin
  [/^((?:[A-Z]{1,2}-)?\d{4,5})\s+(\D.*)$/, (m) => ({ city: m[2], postcode: m[1] })],
  // Mumbai 400001, Mumbai - 400 001, Bengaluru, Karnataka 560001
  [/^(.+?)[\s,]*[-–]?\s*(\d{3}\s?\d{3})$/, (m) => ({ city: m[1], postcode: m[2].replace(/\s/g, ''), country: 'IN' })],
  // Anything ending in a number of 4 or 5 digits
  [/^(.+?),?\s+(\d{4,5})$/, (m) => ({ city: m[1], postcode: m[2] })],
];
// A free-text address split into its parts. Only a starting value: every part stays editable.
export function guessAddress(text) {
  let lines = str(text).replace(/\r/g, '').split('\n').map((l) => l.trim()).filter(Boolean);
  if (lines.length === 1) lines = lines[0].split(/\s*,\s*/).reduce((out, part) => {
    // "Portland, OR 97204" and "Dublin 2, D02 AF30" are one line, not two.
    if (out.length && (/^[A-Z]{2}\s+\d{5}/.test(part) || /^[A-Z]{2}\s+[A-Z]\d[A-Z]/i.test(part) || /^(?:[AC-FHKNPRTV-Y]\d{2}|D6W)\s?[0-9AC-FHKNPRTV-Y]{4}$/i.test(part))) out[out.length - 1] += ', ' + part; else out.push(part);
    return out;
  }, []);
  lines = lines.filter((l) => !/^(?:attn|attention|c\/o|z\.?\s?hd\.?|zu händen|à l[’']attention)\b/i.test(l));
  const out = { street: '', city: '', postcode: '', country: '' };
  if (lines.length > 1 && countryCode(lines[lines.length - 1])) out.country = countryCode(lines.pop());
  let at = -1, got = null;
  for (let i = lines.length - 1; i >= 0 && !got; i--) {
    for (const [re, make] of SHAPES) { const m = re.exec(lines[i]); const g = m && make(m); if (g) { got = g; at = i; break; } }
  }
  // A UK or Irish postcode alone on its line, with the town above it.
  if (got && at > 0 && /^\s*$/.test(got.city || '')) { got.city = lines[at - 1]; at--; }
  if (got) {
    out.city = got.city.replace(/[,\s]+$/, ''); out.postcode = got.postcode; out.country ||= got.country || '';
    out.street = lines.slice(0, at).join(', ');
  } else if (lines.length) { out.city = lines.length > 1 ? lines[lines.length - 1] : ''; out.street = lines.slice(0, lines.length > 1 ? -1 : 1).join(', '); }
  return out;
}

// ---------- Starting values for the panel ----------
const IBAN_IN = /\b([A-Z]{2}\d{2}(?:[ ]?[A-Z0-9]{4}){2,7}(?:[ ]?[A-Z0-9]{1,4})?)\b/;
// Fills only what is empty: what the person typed is never replaced. Returns { einvoice, pay }.
export function prefillEinvoice(invoice) {
  const inv = invoice, e = { ...Object.fromEntries(EINVOICE_KEYS.map((k) => [k, ''])), ...(inv.einvoice || {}) }, pay = { ...(inv.pay || {}) };
  const set = (k, v) => { if (!str(e[k]).trim() && str(v).trim()) e[k] = str(v).trim(); };
  const from = guessAddress(inv.from?.address), to = guessAddress(inv.to?.address);
  set('sellerStreet', from.street); set('sellerCity', from.city); set('sellerPostcode', from.postcode); set('sellerCountry', from.country);
  set('buyerStreet', to.street); set('buyerCity', to.city); set('buyerPostcode', to.postcode); set('buyerCountry', to.country);
  set('sellerVatId', vatIdOf(inv.from?.taxId)); set('buyerVatId', vatIdOf(inv.to?.taxId));
  set('sellerContact', inv.from?.name); set('sellerPhone', inv.from?.phone); set('sellerEmail', inv.from?.email);
  set('sellerEndpoint', inv.from?.email); set('buyerEndpoint', inv.to?.email);
  if (!str(pay.iban).trim()) { const m = IBAN_IN.exec(str(inv.payment).toUpperCase()); if (m && ibanOk(m[1])) pay.iban = m[1].replace(/\s/g, ''); }
  if (!str(pay.name).trim() && str(pay.iban).trim()) pay.name = inv.from?.name || '';
  // Germany's public offices take XRechnung, France's businesses the CII data of Factur-X, and the countries where
  // Peppol is the everyday network take Peppol BIS; anywhere else the plain European standard is the safe start.
  set('format', e.sellerCountry === 'DE' || e.buyerCountry === 'DE' ? 'xrechnung-ubl' : e.sellerCountry === 'FR' ? 'facturx' : PEPPOL_LANDS.has(e.sellerCountry) ? 'peppol' : 'en-ubl');
  set('zeroCategory', inv.reverseCharge ? 'AE' : 'Z');
  set('deliveryDate', inv.supplied);
  set('payMeans', str(pay.iban).trim() ? (currencyOf(inv.currency).code === 'EUR' ? '58' : '30') : '1');
  return { einvoice: e, pay };
}

const PEPPOL_LANDS = new Set('AT BE DK EE FI GB IE IS IT LT LU LV NL NO PL PT SE'.split(' '));

// ---------- The model ----------
const problem = (field, text, rule) => ({ field, text, rule });
// Exact: is quantity × price (minor units) a whole number of minor units equal to `gross`? With BigInt, so 1.1 × 3 is not 3.3000000000000003.
function exactProduct(quantity, priceMinor, gross) {
  const q = decimal(Math.abs(quantity)), [w, f = ''] = q.split('.');
  if (f.length > 10) return false;
  const p = BigInt(w + f) * BigInt(Math.abs(priceMinor)), k = 10n ** BigInt(f.length);
  return p % k === 0n && p / k === BigInt(Math.abs(gross));
}
// The smallest-decimals price (up to 8) such that quantity × price is `net` to within half a hundredth of the
// currency's unit (both positive here). Half a hundredth whatever the currency's decimals: Peppol's line rule
// (R120) allows 0.02 of slack in the unit itself, so a yen price that only rounds to the right whole yen fails it.
function priceFor(quantity, net, d) {
  const q = decimal(Math.abs(quantity)), [w, f = ''] = q.split('.');
  if (!Number(q) || f.length > 10) return null;
  const qi = BigInt(w + f), qk = 10n ** BigInt(f.length), n = BigInt(Math.abs(net));
  for (let places = d; places <= 8; places++) {
    const scale = 10n ** BigInt(places - d);   // price in units of 10^-places
    const p = (n * scale * qk * 2n + qi) / (qi * 2n);   // rounded half up
    const back = qi * p, div = qk * scale, off = back > n * div ? back - n * div : n * div - back;
    if (off * 200n < div * 10n ** BigInt(d)) { const s = p.toString().padStart(places + 1, '0'); return places ? (s.slice(0, -places) + '.' + s.slice(-places)).replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '') : s; }
  }
  return null;
}
const priceText = (minor, d) => money(Math.abs(minor), d);

// The invoice in EN 16931 terms, with what is missing or cannot be written. { model, problems }
export function buildEinvoice(invoice) {
  const inv = invoice, e = { ...(inv.einvoice || {}) }, problems = [];
  const fmt = formatOf(e.format), xr = fmt.rules === 'xrechnung', peppol = fmt.rules === 'peppol';
  const add = (field, text, rule) => { if (!problems.some((p) => p.text === text)) problems.push(problem(field, text, rule)); };
  const kind = inv.kind;
  if (kind !== 'invoice' && kind !== 'credit') add('kind', 'An e-invoice can only be an invoice or a credit note. Change the type under Type and look.', 'BR-04');
  const cur = currencyOf(inv.currency), d = cur.decimals;
  if (d > 2) add('currency', 'E-invoice amounts have at most two decimals, so this currency can’t be used.', 'BR-DEC');
  if (!str(inv.number).trim()) add('number', 'Add the invoice number.', 'BR-02');

  // Lines with nothing in them are left out; they would only take the invoice discount's remainder.
  const kept = (inv.lines || []).filter((l) => str(l.description).trim() || num(l.rate) || str(l.details).trim());
  if (!kept.length) add('lines', 'Add at least one line.', 'BR-16');
  const base = { ...inv, lines: kept }, t = totals(base);
  if (!t.exact) add('lines', 'The sums of this invoice cannot be written as an e-invoice.', 'BR-CO');
  const zero = inv.reverseCharge ? 'AE' : ZERO_KINDS.some(([c]) => c === e.zeroCategory) ? e.zeroCategory : 'Z';
  const inclusive = inv.taxMode === 'inclusive';
  const catOf = (taxes, where) => {
    if (taxes.length > 1 || taxes.some((x) => x.compound)) { add('lines', 'An e-invoice holds one VAT rate per line. ' + where + ' has more than one tax: give it one.', 'BR-CO-04'); return null; }
    return taxes.length ? { cat: 'S', rate: taxes[0].rate } : { cat: zero, rate: 0 };
  };

  // ---- Lines ----
  const lines = kept.map((line, i) => {
    const tl = t.lines[i], n = i + 1, q = num(line.quantity), rateMinor = toMinor(line.rate, d);
    if (!str(line.description).trim()) add('lines', 'Line ' + n + ': add a description.', 'BR-25');
    const vat = catOf(tl.taxes, 'Line ' + n) || { cat: 'S', rate: 0 };
    return { n, name: clean(line.description) || clean(line.details), details: clean(line.details), quantity: q, unitText: line.unit, unit: unitCode(line.unit), rateMinor, gross: tl.gross, cut: tl.discount, net: tl.net, share: tl.share, base: tl.base, ...vat, rateText: decimal(line.rate), discountText: line.discount ? (line.discountType === 'amount' ? money(toMinor(line.discount, d), d) : decimal(line.discount) + '%') : '' };
  });
  const shipping = t.shipping;
  const shipVat = shipping ? (inv.shippingTaxed && !inv.reverseCharge ? catOf((inv.taxes || []).filter((x) => x.rate > 0), 'Shipping') : { cat: zero, rate: 0 }) : null;
  const key = (x) => x.cat + ':' + x.rate;
  const allowances = [], charges = [];
  const taxOfRate = (rate) => sum(t.taxes.filter((x) => x.rate === rate), (x) => x.amount);

  if (!inclusive) {
    for (const l of lines) {
      if (exactProduct(l.quantity, l.rateMinor, l.gross) && l.cut >= 0) {
        const neg = (l.rateMinor < 0) !== (l.quantity < 0);
        l.qty = (neg ? -1 : 1) * Math.abs(l.quantity); l.price = priceText(l.rateMinor, d); l.allowance = l.cut;
      } else fallback(l, l.net);
    }
    const groups = new Map();
    for (const l of lines) { const g = groups.get(key(l)) || { cat: l.cat, rate: l.rate, share: 0 }; g.share += l.share; groups.set(key(l), g); }
    for (const g of groups.values()) if (g.share) allowances.push({ amount: g.share, reason: 'Discount', cat: g.cat, rate: g.rate });
    if (shipping && shipVat) charges.push({ amount: shipping, reason: 'Shipping', cat: shipVat.cat, rate: shipVat.rate });
  } else {
    // Prices include tax: per VAT group, the tax is what the PDF shows and the rest is shared over the group's lines.
    const groups = new Map();
    const join = (k, member, cat, rate) => { const g = groups.get(k) || { cat, rate, members: [] }; g.members.push(member); groups.set(k, g); };
    if (shipping && shipVat) join(key(shipVat), { ship: true, base: shipping }, shipVat.cat, shipVat.rate);
    for (const l of lines) join(key(l), l, l.cat, l.rate);
    for (const g of groups.values()) {
      const gross = sum(g.members, (m) => m.base), tax = g.cat === 'S' ? taxOfRate(g.rate) : 0, taxable = gross - tax;
      let left = taxable;
      g.members.forEach((m, i) => { const part = i === g.members.length - 1 ? left : (gross ? Math.round(taxable * m.base / gross) : 0); left -= part; m.netOfTax = part; });
      for (const m of g.members) {
        if (m.ship) { charges.push({ amount: m.netOfTax, reason: 'Shipping', cat: g.cat, rate: g.rate }); continue; }
        m.net = m.netOfTax; m.allowance = 0;
        const p = m.quantity ? priceFor(m.quantity, m.net, d) : null;
        if (p !== null && m.net !== 0) { m.qty = (m.net < 0 ? -1 : 1) * Math.abs(m.quantity); m.price = p; }
        else if (!m.net && !m.quantity) { m.qty = 0; m.price = priceText(m.rateMinor, d); }
        else fallback(m, m.net);
      }
    }
  }
  function fallback(l, net) {
    l.qty = net < 0 ? -1 : 1; l.price = priceText(net, d); l.allowance = 0; l.net = net; l.unit = 'C62';
    l.details = [l.details, decimal(l.quantity) + ' × ' + l.rateText + (l.discountText ? ' less ' + l.discountText : '')].filter(Boolean).join('\n');
  }

  // ---- VAT breakdown ----
  const breakdown = new Map();
  const into = (x, amount) => { const k = key(x), b = breakdown.get(k) || { cat: x.cat, rate: x.rate, taxable: 0, tax: 0 }; b.taxable += amount; breakdown.set(k, b); };
  for (const l of lines) into(l, l.net);
  for (const a of allowances) into(a, -a.amount);
  for (const c of charges) into(c, c.amount);
  const vat = [...breakdown.values()].map((b) => ({ ...b, tax: b.cat === 'S' ? taxOfRate(b.rate) : 0, reason: b.cat === 'E' ? clean(e.exemptReason) || REASONS.E : REASONS[b.cat] || '', reasonCode: VATEX[b.cat] || '' }));
  const sumNet = sum(lines, (l) => l.net), sumAllow = sum(allowances, (a) => a.amount), sumCharge = sum(charges, (c) => c.amount), sumTax = sum(vat, (b) => b.tax);
  const taxExclusive = sumNet - sumAllow + sumCharge, taxInclusive = taxExclusive + sumTax, paid = t.paid;
  let rounding = t.rounding;
  rounding += t.balance - (taxInclusive - paid + rounding);
  const payable = taxInclusive - paid + rounding;
  // Every sum rule of the standard, on these exact numbers, before anything is written.
  const k = 10 ** d, sumsOk = vat.every((b) => b.cat !== 'S' || Math.abs(b.tax / k - Math.round(Math.abs(b.taxable) / k * b.rate) / 100 * Math.sign(b.taxable || 1)) < 1 - 1e-9)
    && vat.every((b) => b.cat === 'S' || b.tax === 0)
    && sumTax === t.tax && payable === t.balance && taxExclusive === sumNet - sumAllow + sumCharge && sum(vat, (b) => b.taxable) === taxExclusive
    && lines.every((l) => Number.isFinite(l.net) && l.price !== undefined && Number(l.price) >= 0);
  if (kept.length && !sumsOk && !problems.some((p) => p.rule === 'BR-CO-04')) add('lines', 'The sums of this invoice cannot be written as an e-invoice.', 'BR-CO');
  if (vat.some((b) => b.cat === 'S') && Math.abs(rounding) > k * 1000) add('lines', 'The sums of this invoice cannot be written as an e-invoice.', 'BR-CO-16');

  // ---- Parties ----
  const sellerVat = vatClean(e.sellerVatId), buyerVat = vatClean(e.buyerVatId);
  const seller = { name: clean(inv.from?.name), street: clean(e.sellerStreet), city: clean(e.sellerCity), postcode: clean(e.sellerPostcode), country: str(e.sellerCountry).toUpperCase(), vatId: sellerVat, registration: clean(e.sellerRegistration),
    contact: { name: clean(e.sellerContact), phone: clean(e.sellerPhone), email: clean(e.sellerEmail) }, endpoint: endpointOf(e.sellerEndpoint) };
  const buyer = { name: clean(inv.to?.name), street: clean(e.buyerStreet), city: clean(e.buyerCity), postcode: clean(e.buyerPostcode), country: str(e.buyerCountry).toUpperCase(), vatId: buyerVat, endpoint: endpointOf(e.buyerEndpoint) };
  const pay = inv.pay || {}, means = PAY_MEANS.some(([c]) => c === e.payMeans) ? e.payMeans : '1';
  const payment = { code: means, iban: ['58', '30'].includes(means) ? str(pay.iban).replace(/\s/g, '').toUpperCase() : '', name: ['58', '30'].includes(means) ? clean(pay.name) : '', bic: ['58', '30'].includes(means) ? str(pay.bic).replace(/\s/g, '').toUpperCase() : '' };
  const cats = new Set(vat.map((b) => b.cat));
  const due = dueFor(inv), deliveryDate = str(e.deliveryDate).trim();
  const lineDelivery = cats.has('K') ? { street: buyer.street, city: buyer.city, postcode: buyer.postcode, country: buyer.country } : null;
  const noteText = clean(inv.notes).replace(/^#+/, '');
  let terms = clean(inv.termsText);
  if (!terms && !isIso(due) && payable > 0) terms = 'Due on receipt';
  // A line starting with # is read as a cash-discount (Skonto) line by the German rules: keep the words, drop the mark.
  terms = terms.split('\n').map((l) => l.replace(/^\s*#+/, '')).join('\n').trim();

  const model = {
    format: fmt.id, syntax: fmt.syntax, spec: fmt.spec, process: fmt.process, typeCode: kind === 'credit' ? '381' : '380', number: clean(inv.number), issueDate: inv.date, dueDate: isIso(due) ? due : '', deliveryDate: isIso(deliveryDate) ? deliveryDate : '', currency: cur.code, decimals: d,
    note: noteText, terms, po: clean(inv.po), buyerReference: clean(e.buyerReference), seller, buyer, delivery: lineDelivery, payment,
    lines: lines.map((l) => ({ id: String(l.n), name: l.name, description: l.details, quantity: l.qty ?? 0, unit: l.unit, price: l.price ?? '0', net: l.net, allowance: l.allowance || 0, cat: l.cat, rate: l.rate })),
    allowances, charges, vat,
    totals: { lineNet: sumNet, allowances: sumAllow, charges: sumCharge, taxExclusive, tax: sumTax, taxInclusive, paid, rounding, payable },
  };
  checkEinvoice(model, fmt, add, { deliveryDateText: deliveryDate, zero, t });
  return { model, problems };
}

// ---------- What each format needs, in plain words ----------
const gln = (s) => /^\d{13}$/.test(s) && (10 - [...s.slice(0, 12)].reduce((n, c, i) => n + Number(c) * (i % 2 ? 3 : 1), 0) % 10) % 10 === Number(s[12]);
const mod11 = (s) => { const w = [3, 2, 7, 6, 5, 4, 3, 2], total = [...s.slice(0, 8)].reduce((n, c, i) => n + Number(c) * w[i], 0), r = 11 - (total % 11); return (r === 11 ? 0 : r) === Number(s[8]) && r !== 10; };
const luhn = (s) => { let total = 0; [...s].reverse().forEach((c, i) => { let v = Number(c); if (i % 2) { v *= 2; if (v > 9) v -= 9; } total += v; }); return total % 10 === 0; };
const abn = (s) => /^\d{11}$/.test(s) && [...s].reduce((n, c, i) => n + (Number(c) - (i ? 0 : 1)) * [10, 1, 3, 5, 7, 9, 11, 13, 15, 17, 19][i], 0) % 89 === 0;
const mod97be = (s) => /^[01]\d{9}$/.test(s) && 97 - (Number(s.slice(0, 8)) % 97) === Number(s.slice(8));
const PEPPOL_IDS = { '0088': gln, '0192': (s) => /^\d{9}$/.test(s) && mod11(s), '0184': (s) => /^DK\d{8}$/.test(s) || /^\d{8}$/.test(s) || /^\d{10}$/.test(s), '0096': (s) => /^\d{10}$/.test(s), '0198': (s) => /^DK\d{8}$/.test(s),
  '0208': mod97be, '0007': (s) => /^\d{10}$/.test(s) && luhn(s), '0151': abn, '0106': (s) => /^\d{8}$/.test(s), '0190': (s) => /^\d{20}$/.test(s), '9944': (s) => /^NL\d{9}B\d{2}$/.test(s), '0217': (s) => /^\d{12}$/.test(s) };

function checkEinvoice(m, fmt, add, { deliveryDateText, zero }) {
  const xr = fmt.rules === 'xrechnung', peppol = fmt.rules === 'peppol', s = m.seller, b = m.buyer, cats = new Set(m.vat.map((v) => v.cat));
  if (!s.name) add('from.name', 'Add your business name under From (you).', 'BR-06');
  if (!b.name) add('to.name', 'Add the customer’s name under Bill to.', 'BR-07');
  if (!CODES.includes(s.country)) add('sellerCountry', 'Pick your country.', 'BR-09');
  if (!CODES.includes(b.country)) add('buyerCountry', 'Pick the customer’s country.', 'BR-11');
  if (deliveryDateText && !isIso(deliveryDateText)) add('deliveryDate', 'The delivery date isn’t a date.', 'F001');
  // VAT IDs start with a country code.
  if (s.vatId && !(/^[A-Z]{2}[A-Z0-9]{2,13}$/.test(s.vatId) && VAT_PREFIXES.has(s.vatId.slice(0, 2)))) add('sellerVatId', 'Your VAT ID should start with its country code, like DE123456789.', 'BR-CO-09');
  if (b.vatId && !(/^[A-Z]{2}[A-Z0-9]{2,13}$/.test(b.vatId) && VAT_PREFIXES.has(b.vatId.slice(0, 2)))) add('buyerVatId', 'The customer’s VAT ID should start with its country code, like FR12345678901.', 'BR-CO-09');
  // What each kind of VAT needs.
  const needSellerVat = { S: 'BR-S-02', Z: 'BR-Z-02', E: 'BR-E-02', AE: 'BR-AE-02', K: 'BR-IC-02', G: 'BR-G-02' };
  const vatAsked = Object.entries(needSellerVat).find(([cat]) => cats.has(cat) && !s.vatId);
  if (vatAsked) add('sellerVatId', 'Add your VAT ID.', vatAsked[1]);
  if (cats.has('AE') && !b.vatId) add('buyerVatId', 'Reverse charge needs the customer’s VAT ID.', 'BR-AE-02');
  if (cats.has('K')) {
    if (!b.vatId) add('buyerVatId', 'A sale to another EU country needs the customer’s VAT ID.', 'BR-IC-02');
    if (!m.deliveryDate) add('deliveryDate', 'A sale to another EU country needs the delivery date.', 'BR-IC-11');
  }
  if (cats.has('O')) {
    if ([...cats].some((c) => c !== 'O')) add('zeroCategory', '“Not subject to VAT” can’t be mixed with taxed lines. Pick another choice for lines without tax.', 'BR-O-11');
    if (s.vatId) add('sellerVatId', '“Not subject to VAT” means no VAT ID: leave yours out, or pick another choice for lines without tax.', 'BR-O-02');
    if (b.vatId) add('buyerVatId', '“Not subject to VAT” means no VAT ID: leave the customer’s out, or pick another choice for lines without tax.', 'BR-O-02');
  }
  if (!s.vatId && !s.registration && !vatAsked) add('sellerRegistration', 'Add your VAT ID or your company registration number, so the buyer knows who you are.', 'BR-CO-26');
  // Payment.
  if (['58', '30'].includes(m.payment.code) && !m.payment.iban) add('iban', 'Add the account number (IBAN) for the bank transfer.', 'BR-61');
  if (m.payment.code === '58' && m.payment.iban && !ibanOk(m.payment.iban)) add('iban', 'The IBAN doesn’t add up: check it.', 'BR-DE-19');
  // Electronic addresses.
  for (const [who, ep, field] of [['Your', s.endpoint, 'sellerEndpoint'], ['The customer’s', b.endpoint, 'buyerEndpoint']]) {
    if (!ep) continue;
    if (!EAS.has(ep.scheme)) add(field, who + ' electronic address has a scheme before the colon that isn’t a known one.', 'BR-CL-25');
    else if (ep.scheme === 'EM' && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(ep.id)) add(field, who + ' electronic address should be an e-mail address, or a scheme and number like 0088:1234567890123.', 'BR-62');
  }
  // XRechnung, and Peppol between two German firms (DE-R-*), ask for the same things.
  const german = xr || (peppol && s.country === 'DE' && b.country === 'DE'), R = xr ? 'BR-DE-' : 'DE-R-00';
  if (german) {
    if (!s.city) add('sellerCity', 'Add your city.', R + '3');
    if (!s.postcode) add('sellerPostcode', 'Add your postcode.', R + '4');
    if (!b.city) add('buyerCity', 'Add the customer’s city.', R + '8');
    if (!b.postcode) add('buyerPostcode', 'Add the customer’s postcode.', R + '9');
    if (!s.contact.name) add('sellerContact', 'Add a contact name.', R + '5');
    if (!s.contact.phone) add('sellerPhone', 'Add a contact phone number.', R + '6');
    if (!s.contact.email) add('sellerEmail', 'Add a contact e-mail address.', R + '7');
    if (!m.buyerReference) add('buyerReference', xr ? 'Add the Leitweg-ID the customer gave you.' : 'Add the buyer reference the customer gave you.', xr ? 'BR-DE-15' : 'DE-R-015');
  }
  if (xr) {
    if (!s.endpoint) add('sellerEndpoint', 'Add your electronic address (usually your e-mail address).', 'XRechnung BT-34');
    if (!b.endpoint) add('buyerEndpoint', 'Add the customer’s electronic address (usually their e-mail address).', 'XRechnung BT-49');
  }
  if (peppol) {
    if (!m.buyerReference && !m.po) add('buyerReference', 'Add a buyer reference or a PO number.', 'PEPPOL-EN16931-R003');
    for (const [who, ep, field, rule] of [['your', s.endpoint, 'sellerEndpoint', 'PEPPOL-EN16931-R020'], ['the customer’s', b.endpoint, 'buyerEndpoint', 'PEPPOL-EN16931-R010']]) {
      if (!ep) add(field, 'Add ' + who + ' Peppol ID, like 0088:1234567890123.', rule);
      else if (ep.scheme === 'EM') add(field, 'Peppol needs ' + who + ' Peppol ID here, like 0088:1234567890123, not an e-mail address.', 'PEPPOL-EN16931-CL008');
      else if (!PEPPOL_EAS.has(ep.scheme)) add(field, 'Peppol doesn’t know the scheme in ' + who + ' Peppol ID.', 'PEPPOL-EN16931-CL008');
      else if (PEPPOL_IDS[ep.scheme] && !PEPPOL_IDS[ep.scheme](ep.id)) add(field, 'The number in ' + who + ' Peppol ID doesn’t have the right shape for its scheme.', 'PEPPOL-COMMON');
    }
    const sc = s.vatId ? s.vatId.slice(0, 2) : s.country, bc = b.vatId ? b.vatId.slice(0, 2) : b.country;
    if (sc === 'GR' || sc === 'EL') add('sellerCountry', 'Peppol invoices from Greece follow extra Greek rules this page doesn’t write. Use EN 16931 (UBL) instead.', 'GR-R-001');
    for (const [id, field] of [[s.vatId, 'sellerVatId'], [b.vatId, 'buyerVatId']]) if (id.startsWith('NL') && !/^NL\d{9}B\d{2}$/.test(id)) add(field, 'Dutch VAT IDs look like NL123456789B01.', 'PEPPOL-COMMON-R056-2');
    if (s.vatId.startsWith('NO') && !(/^NO\d{9}MVA$/.test(s.vatId) && mod11(s.vatId.slice(2, 11)))) add('sellerVatId', 'Norwegian VAT IDs are NO, the nine-digit organisation number and MVA.', 'NO-R-001');
    if (s.country === 'DK') {
      if (!s.registration) add('sellerRegistration', 'Danish sellers need their CVR number as the company registration.', 'DK-R-002');
      if (m.typeCode === '381' && b.country === 'DK' && m.totals.payable < 0) add('lines', 'A Danish credit note can’t have a negative total.', 'DK-R-016');
      if (b.country === 'DK' && m.payment.code === '30') add('payMeans', 'Between Danish businesses, Peppol takes SEPA bank transfer, not Bank transfer.', 'DK-R-005');
    }
    if (s.country === 'SE') {
      if (s.vatId.startsWith('SE') && !/^SE\d{12}$/.test(s.vatId)) add('sellerVatId', 'Swedish VAT IDs are SE and 12 digits.', 'SE-R-001');
      if (s.registration && !(/^\d{10}$/.test(s.registration) && luhn(s.registration))) add('sellerRegistration', 'A Swedish organisation number is 10 digits.', 'SE-R-004');
      if (s.vatId.startsWith('SE') && b.country === 'SE' && m.vat.some((v) => v.cat === 'S' && ![25, 12, 6].includes(v.rate))) add('lines', 'Between Swedish businesses, Peppol takes VAT of 25, 12 or 6% only.', 'SE-R-006');
    }
    if (s.country === 'NL') {
      if (!s.street) add('sellerStreet', 'Add your street.', 'NL-R-002');
      if (!s.city) add('sellerCity', 'Add your city.', 'NL-R-002');
      if (!s.postcode) add('sellerPostcode', 'Add your postcode.', 'NL-R-002');
      if (m.typeCode === '381') add('kind', 'A Dutch credit note on Peppol must name the invoice it corrects, which this page can’t add yet. Use EN 16931 (UBL) instead.', 'NL-R-001');
      if (s.registration && !/^(\d{8}|\d{20})$/.test(s.registration)) add('sellerRegistration', 'For a Dutch seller the company registration is the 8-digit KVK number (or a 20-digit OIN).', 'NL-R-003');
      if (b.country === 'NL') {
        if (!b.street || !b.city || !b.postcode) add('buyerStreet', 'Add the customer’s street, city and postcode.', 'NL-R-004');
        if (!['30', '58'].includes(m.payment.code)) add('payMeans', 'Between Dutch businesses, Peppol needs a bank transfer as the way to pay.', 'NL-R-008');
      }
    }
    if (s.country === 'IS') {
      if (!s.registration) add('sellerRegistration', 'Icelandic sellers need their kennitala as the company registration.', 'IS-R-002');
      if (!s.street || !s.postcode) add('sellerStreet', 'Add your street and postcode.', 'IS-R-003');
      if (b.country === 'IS') add('buyerCountry', 'Peppol invoices between Icelandic firms need the buyer’s kennitala, which this page can’t add yet. Use EN 16931 (UBL) instead.', 'IS-R-004');
    }
    if (sc === 'IT') { if (!s.street) add('sellerStreet', 'Add your street.', 'IT-R-002'); if (!s.city) add('sellerCity', 'Add your city.', 'IT-R-003'); if (!s.postcode) add('sellerPostcode', 'Add your postcode.', 'IT-R-004'); }
    void bc;
  }
  void zero;
}

// ---------- Writing ----------
const node = (name, attrs, ...kids) => ({ name, attrs: attrs || {}, kids: kids.flat(Infinity).filter((k) => k !== null && k !== undefined && k !== false && !(typeof k === 'string' && !clean(k))) });
function serialize(n, pad = '') {
  if (typeof n === 'string') return esc(n);
  const at = Object.entries(n.attrs).filter(([k, v]) => k !== 'keep' && str(v) !== '').map(([k, v]) => ' ' + k + '="' + esc(v) + '"').join('');
  if (n.kids.length === 1 && typeof n.kids[0] === 'string') return pad + '<' + n.name + at + '>' + esc(n.kids[0]) + '</' + n.name + '>';
  const inner = n.kids.filter((k) => typeof k !== 'string').map((k) => serialize(k, pad + '  ')).filter(Boolean);
  if (!inner.length) return n.attrs.keep ? pad + '<' + n.name + at + '/>' : '';
  return pad + '<' + n.name + at + '>\n' + inner.join('\n') + '\n' + pad + '</' + n.name + '>';
}
const xmlOf = (root) => '<?xml version="1.0" encoding="UTF-8"?>\n' + serialize(root) + '\n';
const pct = (rate) => decimal(rate, 4);

const NS = {
  inv: 'urn:oasis:names:specification:ubl:schema:xsd:Invoice-2', cn: 'urn:oasis:names:specification:ubl:schema:xsd:CreditNote-2',
  cac: 'urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2', cbc: 'urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2',
  rsm: 'urn:un:unece:uncefact:data:standard:CrossIndustryInvoice:100', ram: 'urn:un:unece:uncefact:data:standard:ReusableAggregateBusinessInformationEntity:100',
  qdt: 'urn:un:unece:uncefact:data:standard:QualifiedDataType:100', udt: 'urn:un:unece:uncefact:data:standard:UnqualifiedDataType:100',
};

export function toUbl(m) {
  const credit = m.typeCode === '381', d = m.decimals, cur = { currencyID: m.currency }, a = (v) => money(v, d);
  const vatScheme = node('cac:TaxScheme', null, node('cbc:ID', null, 'VAT'));
  const address = (p) => node('cac:PostalAddress', null, node('cbc:StreetName', null, p.street), node('cbc:CityName', null, p.city), node('cbc:PostalZone', null, p.postcode), node('cac:Country', null, node('cbc:IdentificationCode', null, p.country)));
  const party = (p, seller) => node('cac:Party', null,
    p.endpoint ? node('cbc:EndpointID', { schemeID: p.endpoint.scheme }, p.endpoint.id) : null,
    address(p),
    p.vatId ? node('cac:PartyTaxScheme', null, node('cbc:CompanyID', null, p.vatId), vatScheme) : null,
    node('cac:PartyLegalEntity', null, node('cbc:RegistrationName', null, p.name), seller && p.registration ? node('cbc:CompanyID', m.format === 'peppol' ? { schemeID: { DK: '0184', IS: '0196', NL: /^\d{8}$/.test(p.registration) ? '0106' : '0190' }[p.country] || '' } : null, p.registration) : null),
    seller ? node('cac:Contact', null, node('cbc:Name', null, p.contact.name), node('cbc:Telephone', null, p.contact.phone), node('cbc:ElectronicMail', null, p.contact.email)) : null);
  const allowanceCharge = (x, charge) => node('cac:AllowanceCharge', null, node('cbc:ChargeIndicator', null, charge ? 'true' : 'false'), node('cbc:AllowanceChargeReason', null, x.reason), node('cbc:Amount', cur, a(x.amount)),
    node('cac:TaxCategory', null, node('cbc:ID', null, x.cat), x.cat === 'O' ? null : node('cbc:Percent', null, pct(x.rate)), vatScheme));
  const T = m.totals;
  const root = node(credit ? 'CreditNote' : 'Invoice', { xmlns: credit ? NS.cn : NS.inv, 'xmlns:cac': NS.cac, 'xmlns:cbc': NS.cbc },
    node('cbc:CustomizationID', null, m.spec), node('cbc:ProfileID', null, m.process), node('cbc:ID', null, m.number), node('cbc:IssueDate', null, m.issueDate),
    credit ? null : node('cbc:DueDate', null, m.dueDate), node(credit ? 'cbc:CreditNoteTypeCode' : 'cbc:InvoiceTypeCode', null, m.typeCode), node('cbc:Note', null, m.note),
    node('cbc:DocumentCurrencyCode', null, m.currency), node('cbc:BuyerReference', null, m.buyerReference),
    m.po ? node('cac:OrderReference', null, node('cbc:ID', null, m.po)) : null,
    node('cac:AccountingSupplierParty', null, party(m.seller, true)), node('cac:AccountingCustomerParty', null, party(m.buyer, false)),
    m.deliveryDate || m.delivery ? node('cac:Delivery', null, node('cbc:ActualDeliveryDate', null, m.deliveryDate), m.delivery ? node('cac:DeliveryLocation', null, node('cac:Address', null, node('cbc:StreetName', null, m.delivery.street), node('cbc:CityName', null, m.delivery.city), node('cbc:PostalZone', null, m.delivery.postcode), node('cac:Country', null, node('cbc:IdentificationCode', null, m.delivery.country)))) : null) : null,
    node('cac:PaymentMeans', null, node('cbc:PaymentMeansCode', null, m.payment.code), credit ? node('cbc:PaymentDueDate', null, m.dueDate) : null,
      m.payment.iban ? node('cac:PayeeFinancialAccount', null, node('cbc:ID', null, m.payment.iban), node('cbc:Name', null, m.payment.name), m.payment.bic ? node('cac:FinancialInstitutionBranch', null, node('cbc:ID', null, m.payment.bic)) : null) : null),
    m.terms ? node('cac:PaymentTerms', null, node('cbc:Note', null, m.terms)) : null,
    m.allowances.map((x) => allowanceCharge(x, false)), m.charges.map((x) => allowanceCharge(x, true)),
    node('cac:TaxTotal', null, node('cbc:TaxAmount', cur, a(T.tax)), m.vat.map((v) => node('cac:TaxSubtotal', null, node('cbc:TaxableAmount', cur, a(v.taxable)), node('cbc:TaxAmount', cur, a(v.tax)),
      node('cac:TaxCategory', null, node('cbc:ID', null, v.cat), node('cbc:Percent', null, pct(v.rate)), v.reason ? [node('cbc:TaxExemptionReasonCode', null, v.reasonCode), node('cbc:TaxExemptionReason', null, v.reason)] : null, vatScheme)))),
    node('cac:LegalMonetaryTotal', null, node('cbc:LineExtensionAmount', cur, a(T.lineNet)), node('cbc:TaxExclusiveAmount', cur, a(T.taxExclusive)), node('cbc:TaxInclusiveAmount', cur, a(T.taxInclusive)),
      m.allowances.length ? node('cbc:AllowanceTotalAmount', cur, a(T.allowances)) : null, m.charges.length ? node('cbc:ChargeTotalAmount', cur, a(T.charges)) : null,
      T.paid ? node('cbc:PrepaidAmount', cur, a(T.paid)) : null, T.rounding ? node('cbc:PayableRoundingAmount', cur, a(T.rounding)) : null, node('cbc:PayableAmount', cur, a(T.payable))),
    m.lines.map((l) => node(credit ? 'cac:CreditNoteLine' : 'cac:InvoiceLine', null, node('cbc:ID', null, l.id), node(credit ? 'cbc:CreditedQuantity' : 'cbc:InvoicedQuantity', { unitCode: l.unit }, decimal(l.quantity)),
      node('cbc:LineExtensionAmount', cur, a(l.net)),
      l.allowance ? node('cac:AllowanceCharge', null, node('cbc:ChargeIndicator', null, 'false'), node('cbc:AllowanceChargeReason', null, 'Discount'), node('cbc:Amount', cur, a(l.allowance))) : null,
      node('cac:Item', null, node('cbc:Description', null, l.description), node('cbc:Name', null, l.name), node('cac:ClassifiedTaxCategory', null, node('cbc:ID', null, l.cat), l.cat === 'O' ? null : node('cbc:Percent', null, pct(l.rate)), vatScheme)),
      node('cac:Price', null, node('cbc:PriceAmount', cur, l.price)))));
  return xmlOf(root);
}

// options.guideline replaces the specification identifier (BT-24), for example FACTURX.basic for a Factur-X file.
export function toCii(m, options = {}) {
  const d = m.decimals, a = (v) => money(v, d), date = (iso) => node('udt:DateTimeString', { format: '102' }, str(iso).replace(/-/g, ''));
  const tax = (cat, rate, extra = {}) => node('ram:ApplicableTradeTax', null, extra.amount !== undefined ? node('ram:CalculatedAmount', null, a(extra.amount)) : null, node('ram:TypeCode', null, 'VAT'), node('ram:ExemptionReason', null, extra.reason),
    extra.basis !== undefined ? node('ram:BasisAmount', null, a(extra.basis)) : null, node('ram:CategoryCode', null, cat), node('ram:ExemptionReasonCode', null, extra.code), cat === 'O' && !extra.header ? null : node('ram:RateApplicablePercent', null, pct(rate)));
  const indicator = (charge) => node('ram:ChargeIndicator', null, node('udt:Indicator', null, charge ? 'true' : 'false'));
  const address = (p) => node('ram:PostalTradeAddress', null, node('ram:PostcodeCode', null, p.postcode), node('ram:LineOne', null, p.street), node('ram:CityName', null, p.city), node('ram:CountryID', null, p.country));
  const party = (tag, p, seller) => node(tag, null, node('ram:Name', null, p.name),
    seller && p.registration ? node('ram:SpecifiedLegalOrganization', null, node('ram:ID', null, p.registration)) : null,
    seller ? node('ram:DefinedTradeContact', null, node('ram:PersonName', null, p.contact.name), p.contact.phone ? node('ram:TelephoneUniversalCommunication', null, node('ram:CompleteNumber', null, p.contact.phone)) : null, p.contact.email ? node('ram:EmailURIUniversalCommunication', null, node('ram:URIID', null, p.contact.email)) : null) : null,
    address(p),
    p.endpoint ? node('ram:URIUniversalCommunication', null, node('ram:URIID', { schemeID: p.endpoint.scheme }, p.endpoint.id)) : null,
    p.vatId ? node('ram:SpecifiedTaxRegistration', null, node('ram:ID', { schemeID: 'VA' }, p.vatId)) : null);
  const T = m.totals;
  const root = node('rsm:CrossIndustryInvoice', { 'xmlns:rsm': NS.rsm, 'xmlns:ram': NS.ram, 'xmlns:qdt': NS.qdt, 'xmlns:udt': NS.udt },
    node('rsm:ExchangedDocumentContext', null, m.process ? node('ram:BusinessProcessSpecifiedDocumentContextParameter', null, node('ram:ID', null, m.process)) : null,
      node('ram:GuidelineSpecifiedDocumentContextParameter', null, node('ram:ID', null, options.guideline || m.spec))),
    node('rsm:ExchangedDocument', null, node('ram:ID', null, m.number), node('ram:TypeCode', null, m.typeCode), node('ram:IssueDateTime', null, date(m.issueDate)),
      m.note ? node('ram:IncludedNote', null, node('ram:Content', null, m.note)) : null),
    node('rsm:SupplyChainTradeTransaction', null,
      m.lines.map((l) => node('ram:IncludedSupplyChainTradeLineItem', null,
        node('ram:AssociatedDocumentLineDocument', null, node('ram:LineID', null, l.id)),
        node('ram:SpecifiedTradeProduct', null, node('ram:Name', null, l.name), node('ram:Description', null, l.description)),
        node('ram:SpecifiedLineTradeAgreement', null, node('ram:NetPriceProductTradePrice', null, node('ram:ChargeAmount', null, l.price))),
        node('ram:SpecifiedLineTradeDelivery', null, node('ram:BilledQuantity', { unitCode: l.unit }, decimal(l.quantity))),
        node('ram:SpecifiedLineTradeSettlement', null, tax(l.cat, l.rate),
          l.allowance ? node('ram:SpecifiedTradeAllowanceCharge', null, indicator(false), node('ram:ActualAmount', null, a(l.allowance)), node('ram:Reason', null, 'Discount')) : null,
          node('ram:SpecifiedTradeSettlementLineMonetarySummation', null, node('ram:LineTotalAmount', null, a(l.net)))))),
      node('ram:ApplicableHeaderTradeAgreement', null, node('ram:BuyerReference', null, m.buyerReference), party('ram:SellerTradeParty', m.seller, true), party('ram:BuyerTradeParty', m.buyer, false),
        m.po ? node('ram:BuyerOrderReferencedDocument', null, node('ram:IssuerAssignedID', null, m.po)) : null),
      node('ram:ApplicableHeaderTradeDelivery', { keep: true }, m.delivery ? node('ram:ShipToTradeParty', null, address(m.delivery)) : null,
        m.deliveryDate ? node('ram:ActualDeliverySupplyChainEvent', null, node('ram:OccurrenceDateTime', null, date(m.deliveryDate))) : null),
      node('ram:ApplicableHeaderTradeSettlement', null, node('ram:InvoiceCurrencyCode', null, m.currency),
        node('ram:SpecifiedTradeSettlementPaymentMeans', null, node('ram:TypeCode', null, m.payment.code),
          m.payment.iban ? node('ram:PayeePartyCreditorFinancialAccount', null, node('ram:IBANID', null, m.payment.iban), node('ram:AccountName', null, m.payment.name)) : null,
          m.payment.iban && m.payment.bic ? node('ram:PayeeSpecifiedCreditorFinancialInstitution', null, node('ram:BICID', null, m.payment.bic)) : null),
        m.vat.map((v) => tax(v.cat, v.rate, { amount: v.tax, basis: v.taxable, reason: v.reason, code: v.reasonCode, header: true })),
        [...m.allowances.map((x) => [x, false]), ...m.charges.map((x) => [x, true])].map(([x, charge]) => node('ram:SpecifiedTradeAllowanceCharge', null, indicator(charge), node('ram:ActualAmount', null, a(x.amount)), node('ram:Reason', null, x.reason),
          node('ram:CategoryTradeTax', null, node('ram:TypeCode', null, 'VAT'), node('ram:CategoryCode', null, x.cat), x.cat === 'O' ? null : node('ram:RateApplicablePercent', null, pct(x.rate))))),
        m.terms || m.dueDate ? node('ram:SpecifiedTradePaymentTerms', null, node('ram:Description', null, m.terms), m.dueDate ? node('ram:DueDateDateTime', null, date(m.dueDate)) : null) : null,
        node('ram:SpecifiedTradeSettlementHeaderMonetarySummation', null, node('ram:LineTotalAmount', null, a(T.lineNet)),
          m.charges.length ? node('ram:ChargeTotalAmount', null, a(T.charges)) : null, m.allowances.length ? node('ram:AllowanceTotalAmount', null, a(T.allowances)) : null,
          node('ram:TaxBasisTotalAmount', null, a(T.taxExclusive)), node('ram:TaxTotalAmount', { currencyID: m.currency }, a(T.tax)), T.rounding ? node('ram:RoundingAmount', null, a(T.rounding)) : null,
          node('ram:GrandTotalAmount', null, a(T.taxInclusive)), T.paid ? node('ram:TotalPrepaidAmount', null, a(T.paid)) : null, node('ram:DuePayableAmount', null, a(T.payable))))));
  return xmlOf(root);
}

// The XML for the invoice's chosen format, or no XML and the reasons. { xml, name, problems }
export function einvoiceXml(invoice) {
  const { model, problems } = buildEinvoice(invoice);
  const base = (kindOf(invoice).name + ' ' + (invoice.number || '')).trim().replace(/[^\p{L}\p{N}.\- ]+/gu, '-');
  const name = base + '-' + model.format + (formatOf(model.format).hybrid ? '.pdf' : '.xml');
  if (problems.length) return { xml: '', name, problems };
  return { xml: model.syntax === 'cii' ? toCii(model) : toUbl(model), name, problems };
}

// ---------- Reading ----------
const MAX_TEXT = 20_000_000;
const PREFIX = { cac: NS.cac, cbc: NS.cbc, ram: NS.ram, rsm: NS.rsm, udt: NS.udt };
// ZUGFeRD 1.0 used earlier editions of the same namespaces.
const ZF1 = { rsm: 'urn:ferd:CrossIndustryDocument:invoice:1p0', ram: 'urn:un:unece:uncefact:data:standard:ReusableAggregateBusinessInformationEntity:12', udt: 'urn:un:unece:uncefact:data:standard:UnqualifiedDataType:15' };
const kids = (el, step) => { if (!el) return []; const [p, local] = step.split(':'), ns = PREFIX[p], ns1 = ZF1[p]; const out = []; for (let c = el.firstChild; c; c = c.nextSibling) if (c.nodeType === 1 && (c.localName || c.nodeName.split(':').pop()) === local && (c.namespaceURI === ns || (ns1 && c.namespaceURI === ns1))) out.push(c); return out; };
const all = (el, path) => path.split('/').reduce((list, step) => list.flatMap((x) => kids(x, step)), el ? [el] : []);
const one = (el, path) => all(el, path)[0] || null;
const text = (el, path) => { const n = path ? one(el, path) : el; return n ? str(n.textContent).trim() : ''; };
const amount = (el, path) => { const s = text(el, path); if (s === '') return null; const n = Number(s); return Number.isFinite(n) ? n : null; };
const cdate = (s) => /^\d{8}$/.test(s) ? s.slice(0, 4) + '-' + s.slice(4, 6) + '-' + s.slice(6, 8) : s;
const r2 = (n) => Math.round(n * 100) / 100;

// The text of an XML file from its bytes: by its byte-order mark, else by the encoding its first line names
// (files from older billing programs are often ISO-8859-1 or Windows-1252), else UTF-8.
export function xmlString(bytes) {
  const b = bytes;
  if (b[0] === 0xFF && b[1] === 0xFE) return new TextDecoder('utf-16le').decode(b);
  if (b[0] === 0xFE && b[1] === 0xFF) return new TextDecoder('utf-16be').decode(b);
  if (b[0] === 0x3C && b[1] === 0x00) return new TextDecoder('utf-16le').decode(b);
  if (b[0] === 0x00 && b[1] === 0x3C) return new TextDecoder('utf-16be').decode(b);
  const head = new TextDecoder('latin1').decode(b.subarray(0, 200)), named = /^\uFEFF?\s*<\?xml[^>]*encoding\s*=\s*["']([\w.:-]+)["']/.exec(head.replace(/^\u00EF\u00BB\u00BF/, ''))?.[1];
  if (named && !/^utf-?8$/i.test(named)) { try { return new TextDecoder(named.toLowerCase()).decode(b); } catch { /* an encoding this browser does not know: read as UTF-8 */ } }
  return new TextDecoder().decode(b);
}

// A UBL Invoice, UBL CreditNote or CII invoice (text, or the file's bytes) as the result readInvoice gives, or null.
export function readEinvoice(xmlText) {
  if (xmlText instanceof Uint8Array && xmlText.length > MAX_TEXT) return null;
  const s = (xmlText instanceof Uint8Array ? xmlString(xmlText) : str(xmlText)).replace(/^\uFEFF/, '').trimStart();
  if (!s || s.length > MAX_TEXT || /<!DOCTYPE/i.test(s) || /<!ENTITY/i.test(s)) return null;
  let doc;
  try { doc = new DOMParser({ onError: () => {} }).parseFromString(s, 'application/xml'); } catch { return null; }
  const root = doc?.documentElement;
  if (!root || root.getElementsByTagName?.('parsererror')?.length) return null;
  const local = root.localName || root.nodeName.split(':').pop();
  let data = null;
  if (local === 'Invoice' && root.namespaceURI === NS.inv) data = readUbl(root, false);
  else if (local === 'CreditNote' && root.namespaceURI === NS.cn) data = readUbl(root, true);
  else if (local === 'CrossIndustryInvoice' && root.namespaceURI === NS.rsm) data = readCii(root);
  else if (local === 'CrossIndustryDocument' && root.namespaceURI === ZF1.rsm) data = readCii(root, true);
  if (!data) return null;
  return resultOf(data);
}

function readUbl(root, credit) {
  const party = (p) => p && {
    name: text(p, 'cac:PartyLegalEntity/cbc:RegistrationName') || text(p, 'cac:PartyName/cbc:Name'),
    street: [text(p, 'cac:PostalAddress/cbc:StreetName'), text(p, 'cac:PostalAddress/cbc:AdditionalStreetName')].filter(Boolean).join(', '),
    city: text(p, 'cac:PostalAddress/cbc:CityName'), postcode: text(p, 'cac:PostalAddress/cbc:PostalZone'), country: text(p, 'cac:PostalAddress/cac:Country/cbc:IdentificationCode'),
    vatId: (all(p, 'cac:PartyTaxScheme').find((x) => text(x, 'cac:TaxScheme/cbc:ID').toUpperCase() === 'VAT') ? text(all(p, 'cac:PartyTaxScheme').find((x) => text(x, 'cac:TaxScheme/cbc:ID').toUpperCase() === 'VAT'), 'cbc:CompanyID') : ''),
    registration: text(p, 'cac:PartyLegalEntity/cbc:CompanyID'),
    contact: { name: text(p, 'cac:Contact/cbc:Name'), phone: text(p, 'cac:Contact/cbc:Telephone'), email: text(p, 'cac:Contact/cbc:ElectronicMail') },
    endpoint: one(p, 'cbc:EndpointID') ? { scheme: one(p, 'cbc:EndpointID').getAttribute('schemeID') || '', id: text(p, 'cbc:EndpointID') } : null,
  };
  const cat = (el) => ({ cat: text(el, 'cbc:ID'), rate: amount(el, 'cbc:Percent') });
  const ac = (el) => ({ charge: text(el, 'cbc:ChargeIndicator') === 'true', amount: amount(el, 'cbc:Amount') || 0, reason: text(el, 'cbc:AllowanceChargeReason'), ...cat(one(el, 'cac:TaxCategory')) });
  const lines = all(root, credit ? 'cac:CreditNoteLine' : 'cac:InvoiceLine').map((l) => {
    const qEl = one(l, credit ? 'cbc:CreditedQuantity' : 'cbc:InvoicedQuantity'), base = amount(l, 'cac:Price/cbc:BaseQuantity') || 1;
    const acs = all(l, 'cac:AllowanceCharge').map(ac);
    return { id: text(l, 'cbc:ID'), name: text(l, 'cac:Item/cbc:Name'), description: text(l, 'cac:Item/cbc:Description'), note: text(l, 'cbc:Note'), code: text(l, 'cac:Item/cac:SellersItemIdentification/cbc:ID'),
      quantity: qEl ? Number(qEl.textContent) || 0 : 0, unit: qEl?.getAttribute('unitCode') || '', price: (amount(l, 'cac:Price/cbc:PriceAmount') ?? 0) / base, net: amount(l, 'cbc:LineExtensionAmount') ?? 0,
      allowance: sum(acs.filter((x) => !x.charge), (x) => x.amount), charge: sum(acs.filter((x) => x.charge), (x) => x.amount), ...cat(one(l, 'cac:Item/cac:ClassifiedTaxCategory')) };
  });
  const lm = one(root, 'cac:LegalMonetaryTotal'), pm = one(root, 'cac:PaymentMeans');
  return {
    syntax: 'ubl', spec: text(root, 'cbc:CustomizationID'), process: text(root, 'cbc:ProfileID'), typeCode: text(root, credit ? 'cbc:CreditNoteTypeCode' : 'cbc:InvoiceTypeCode') || (credit ? '381' : '380'), credit,
    number: text(root, 'cbc:ID'), issueDate: text(root, 'cbc:IssueDate'), dueDate: text(root, 'cbc:DueDate') || text(pm, 'cbc:PaymentDueDate'), deliveryDate: text(root, 'cac:Delivery/cbc:ActualDeliveryDate'),
    currency: text(root, 'cbc:DocumentCurrencyCode'), note: all(root, 'cbc:Note').map((n) => text(n)).join('\n'), terms: all(root, 'cac:PaymentTerms/cbc:Note').map((n) => text(n)).join('\n'),
    po: text(root, 'cac:OrderReference/cbc:ID'), buyerReference: text(root, 'cbc:BuyerReference'),
    seller: party(one(root, 'cac:AccountingSupplierParty/cac:Party')), buyer: party(one(root, 'cac:AccountingCustomerParty/cac:Party')),
    payment: { code: text(pm, 'cbc:PaymentMeansCode'), iban: text(pm, 'cac:PayeeFinancialAccount/cbc:ID'), name: text(pm, 'cac:PayeeFinancialAccount/cbc:Name'), bic: text(pm, 'cac:PayeeFinancialAccount/cac:FinancialInstitutionBranch/cbc:ID') },
    allowanceCharges: all(root, 'cac:AllowanceCharge').map(ac),
    vat: all(root, 'cac:TaxTotal/cac:TaxSubtotal').map((v) => ({ taxable: amount(v, 'cbc:TaxableAmount') ?? 0, tax: amount(v, 'cbc:TaxAmount') ?? 0, ...cat(one(v, 'cac:TaxCategory')), reason: text(v, 'cac:TaxCategory/cbc:TaxExemptionReason') })),
    totals: { lineNet: amount(lm, 'cbc:LineExtensionAmount'), allowances: amount(lm, 'cbc:AllowanceTotalAmount'), charges: amount(lm, 'cbc:ChargeTotalAmount'), taxExclusive: amount(lm, 'cbc:TaxExclusiveAmount'),
      tax: amount(all(root, 'cac:TaxTotal').find((x) => one(x, 'cac:TaxSubtotal')) || one(root, 'cac:TaxTotal'), 'cbc:TaxAmount'), taxInclusive: amount(lm, 'cbc:TaxInclusiveAmount'), paid: amount(lm, 'cbc:PrepaidAmount'), rounding: amount(lm, 'cbc:PayableRoundingAmount'), payable: amount(lm, 'cbc:PayableAmount') },
    lines,
  };
}

function readCii(root, old = false) {
  // ZUGFeRD 1.0 (2014) is the same tree under older names; `N` holds the names that differ.
  const N = old
    ? { tx: 'rsm:SpecifiedSupplyChainTradeTransaction', ag: 'ram:ApplicableSupplyChainTradeAgreement', dl: 'ram:ApplicableSupplyChainTradeDelivery', st: 'ram:ApplicableSupplyChainTradeSettlement', doc: 'rsm:HeaderExchangedDocument', ctx: 'rsm:SpecifiedExchangedDocumentContext',
      lineAg: 'ram:SpecifiedSupplyChainTradeAgreement', lineDl: 'ram:SpecifiedSupplyChainTradeDelivery', lineSt: 'ram:SpecifiedSupplyChainTradeSettlement', lineSum: 'ram:SpecifiedTradeSettlementMonetarySummation', sum: 'ram:SpecifiedTradeSettlementMonetarySummation', percent: 'ram:ApplicablePercent', po: 'ram:BuyerOrderReferencedDocument/ram:ID' }
    : { tx: 'rsm:SupplyChainTradeTransaction', ag: 'ram:ApplicableHeaderTradeAgreement', dl: 'ram:ApplicableHeaderTradeDelivery', st: 'ram:ApplicableHeaderTradeSettlement', doc: 'rsm:ExchangedDocument', ctx: 'rsm:ExchangedDocumentContext',
      lineAg: 'ram:SpecifiedLineTradeAgreement', lineDl: 'ram:SpecifiedLineTradeDelivery', lineSt: 'ram:SpecifiedLineTradeSettlement', lineSum: 'ram:SpecifiedTradeSettlementLineMonetarySummation', sum: 'ram:SpecifiedTradeSettlementHeaderMonetarySummation', percent: 'ram:RateApplicablePercent', po: 'ram:BuyerOrderReferencedDocument/ram:IssuerAssignedID' };
  const tx = one(root, N.tx), ag = one(tx, N.ag), st = one(tx, N.st);
  if (!tx || !st) return null;
  const party = (p) => p && {
    name: text(p, 'ram:Name'), street: [text(p, 'ram:PostalTradeAddress/ram:LineOne'), text(p, 'ram:PostalTradeAddress/ram:LineTwo')].filter(Boolean).join(', '),
    city: text(p, 'ram:PostalTradeAddress/ram:CityName'), postcode: text(p, 'ram:PostalTradeAddress/ram:PostcodeCode'), country: text(p, 'ram:PostalTradeAddress/ram:CountryID'),
    vatId: (() => { const r = all(p, 'ram:SpecifiedTaxRegistration/ram:ID').find((x) => x.getAttribute('schemeID') === 'VA'); return r ? text(r) : ''; })(),
    registration: text(p, 'ram:SpecifiedLegalOrganization/ram:ID') || (() => { const r = all(p, 'ram:SpecifiedTaxRegistration/ram:ID').find((x) => x.getAttribute('schemeID') === 'FC'); return r ? text(r) : ''; })(),
    contact: { name: text(p, 'ram:DefinedTradeContact/ram:PersonName'), phone: text(p, 'ram:DefinedTradeContact/ram:TelephoneUniversalCommunication/ram:CompleteNumber'), email: text(p, 'ram:DefinedTradeContact/ram:EmailURIUniversalCommunication/ram:URIID') },
    endpoint: one(p, 'ram:URIUniversalCommunication/ram:URIID') ? { scheme: one(p, 'ram:URIUniversalCommunication/ram:URIID').getAttribute('schemeID') || '', id: text(p, 'ram:URIUniversalCommunication/ram:URIID') } : null,
  };
  const ac = (el) => ({ charge: text(el, 'ram:ChargeIndicator/udt:Indicator') === 'true', amount: amount(el, 'ram:ActualAmount') || 0, reason: text(el, 'ram:Reason'), cat: text(el, 'ram:CategoryTradeTax/ram:CategoryCode'), rate: amount(el, 'ram:CategoryTradeTax/' + N.percent) });
  const lines = all(tx, 'ram:IncludedSupplyChainTradeLineItem').map((l) => {
    const q = one(l, N.lineDl + '/ram:BilledQuantity'), set = one(l, N.lineSt), acs = all(set, 'ram:SpecifiedTradeAllowanceCharge').map(ac);
    const base = amount(l, N.lineAg + '/ram:NetPriceProductTradePrice/ram:BasisQuantity') || 1;
    return { id: text(l, 'ram:AssociatedDocumentLineDocument/ram:LineID'), name: text(l, 'ram:SpecifiedTradeProduct/ram:Name'), description: text(l, 'ram:SpecifiedTradeProduct/ram:Description'), note: text(l, 'ram:AssociatedDocumentLineDocument/ram:IncludedNote/ram:Content'),
      code: text(l, 'ram:SpecifiedTradeProduct/ram:SellerAssignedID'), quantity: q ? Number(q.textContent) || 0 : 0, unit: q?.getAttribute('unitCode') || '',
      price: amount(l, N.lineAg + '/ram:NetPriceProductTradePrice/ram:ChargeAmount') === null ? null : amount(l, N.lineAg + '/ram:NetPriceProductTradePrice/ram:ChargeAmount') / base, net: amount(set, N.lineSum + '/ram:LineTotalAmount') ?? 0,
      allowance: sum(acs.filter((x) => !x.charge), (x) => x.amount), charge: sum(acs.filter((x) => x.charge), (x) => x.amount), cat: text(set, 'ram:ApplicableTradeTax/ram:CategoryCode'), rate: amount(set, 'ram:ApplicableTradeTax/' + N.percent) };
  // A ZUGFeRD 1.0 line with no quantity and no amount is a line of text only.
  }).filter((l) => !old || one(tx, 'ram:IncludedSupplyChainTradeLineItem') && (l.quantity || l.net || l.name));
  const ms = one(st, N.sum), pm = one(st, 'ram:SpecifiedTradeSettlementPaymentMeans'), currency = text(st, 'ram:InvoiceCurrencyCode');
  const taxTotal = all(ms, 'ram:TaxTotalAmount').find((x) => !x.getAttribute('currencyID') || x.getAttribute('currencyID') === currency);
  return {
    syntax: 'cii', spec: text(root, N.ctx + '/ram:GuidelineSpecifiedDocumentContextParameter/ram:ID'), process: text(root, N.ctx + '/ram:BusinessProcessSpecifiedDocumentContextParameter/ram:ID'),
    typeCode: text(root, N.doc + '/ram:TypeCode'), number: text(root, N.doc + '/ram:ID'), issueDate: cdate(text(root, N.doc + '/ram:IssueDateTime/udt:DateTimeString')),
    dueDate: cdate(text(st, 'ram:SpecifiedTradePaymentTerms/ram:DueDateDateTime/udt:DateTimeString')), deliveryDate: cdate(text(tx, N.dl + '/ram:ActualDeliverySupplyChainEvent/ram:OccurrenceDateTime/udt:DateTimeString')),
    currency, note: all(root, N.doc + '/ram:IncludedNote/ram:Content').map((n) => text(n)).join('\n'), terms: all(st, 'ram:SpecifiedTradePaymentTerms/ram:Description').map((n) => text(n)).join('\n'),
    po: text(ag, N.po), buyerReference: text(ag, 'ram:BuyerReference'),
    seller: party(one(ag, 'ram:SellerTradeParty')), buyer: party(one(ag, 'ram:BuyerTradeParty')),
    payment: { code: text(pm, 'ram:TypeCode'), iban: text(pm, 'ram:PayeePartyCreditorFinancialAccount/ram:IBANID') || text(pm, 'ram:PayeePartyCreditorFinancialAccount/ram:ProprietaryID'), name: text(pm, 'ram:PayeePartyCreditorFinancialAccount/ram:AccountName'), bic: text(pm, 'ram:PayeeSpecifiedCreditorFinancialInstitution/ram:BICID') },
    allowanceCharges: [...all(st, 'ram:SpecifiedTradeAllowanceCharge').map(ac),
      // ZUGFeRD 1.0 and the Extended profile hold freight in a group of its own.
      ...all(st, 'ram:SpecifiedLogisticsServiceCharge').map((c) => ({ charge: true, amount: amount(c, 'ram:AppliedAmount') || 0, reason: text(c, 'ram:Description'), cat: text(c, 'ram:AppliedTradeTax/ram:CategoryCode'), rate: amount(c, 'ram:AppliedTradeTax/' + N.percent) }))],
    vat: all(st, 'ram:ApplicableTradeTax').map((v) => ({ taxable: amount(v, 'ram:BasisAmount') ?? 0, tax: amount(v, 'ram:CalculatedAmount') ?? 0, cat: text(v, 'ram:CategoryCode'), rate: amount(v, N.percent), reason: text(v, 'ram:ExemptionReason') })),
    totals: { lineNet: amount(ms, 'ram:LineTotalAmount'), allowances: amount(ms, 'ram:AllowanceTotalAmount'), charges: amount(ms, 'ram:ChargeTotalAmount'), taxExclusive: amount(ms, 'ram:TaxBasisTotalAmount'),
      tax: taxTotal ? amount(taxTotal) : null, taxInclusive: amount(ms, 'ram:GrandTotalAmount'), paid: amount(ms, 'ram:TotalPrepaidAmount'), rounding: amount(ms, 'ram:RoundingAmount'), payable: amount(ms, 'ram:DuePayableAmount') },
    lines,
  };
}

// The read data in the shape of readInvoice, so cards, checks and spreadsheets work unchanged.
function resultOf(x) {
  const T = x.totals, s = x.seller || {}, b = x.buyer || {};
  const rates = [...new Set(x.vat.filter((v) => v.cat === 'S' && v.rate).map((v) => v.rate))];
  const lines = x.lines.map((l) => ({ description: l.name || l.description, code: l.code || '', quantity: l.quantity, unit: UNIT_BACK[l.unit] ?? l.unit, rate: l.price === null ? null : r2(l.price * 1e6) / 1e6 === l.price ? l.price : Math.round(l.price * 1e8) / 1e8,
    discount: l.allowance ? String(l.allowance) : '', tax: l.rate ?? null, amount: l.net }));
  const charges = x.allowanceCharges.filter((c) => c.charge), allowances = x.allowanceCharges.filter((c) => !c.charge);
  const fields = {
    kind: x.typeCode === '381' || x.credit ? 'Credit note' : 'Invoice', number: x.number, date: x.issueDate, due: x.dueDate, po: x.po,
    seller: s.name || '', sellerTaxId: s.vatId || s.registration || '', buyer: b.name || '', buyerAddress: [b.street, [b.postcode, b.city].filter(Boolean).join(' '), b.country ? countryName(b.country) : ''].filter(Boolean).join(', '), buyerTaxId: b.vatId || '',
    email: s.contact?.email || (s.endpoint?.scheme === 'EM' ? s.endpoint.id : ''), iban: x.payment.iban && ibanOk(x.payment.iban) ? x.payment.iban.replace(/\s/g, '') : (x.payment.iban || ''), currency: x.currency,
    subtotal: T.lineNet ?? (x.lines.length ? r2(sum(x.lines, (l) => l.net)) : T.taxExclusive), discount: T.allowances ?? (allowances.length ? r2(sum(allowances, (a) => a.amount)) : null), shipping: T.charges ?? (charges.length ? r2(sum(charges, (c) => c.amount)) : null),
    tax: T.tax ?? r2(sum(x.vat, (v) => v.tax)), taxRate: rates.length === 1 ? rates[0] : null, total: T.taxInclusive, paid: T.paid, balance: T.payable,
  };
  if (fields.discount === 0) fields.discount = null;
  if (fields.shipping === 0) fields.shipping = null;
  const result = { fields, lines, checks: [], flags: {}, status: 'check', style: 'en', order: 'dmy', where: { lines: [] }, alt: { date: '', due: '' }, via: 'einvoice', einvoice: x };
  return audit(result);
}

// What was read, as an invoice the maker can open, with its e-invoice details kept for the way back.
export function makerFromEinvoice(result, today = new Date()) {
  const x = result.einvoice, inv = toMakerInvoice(result, today), s = x.seller || {}, b = x.buyer || {};
  const addr = (p) => [p.street, [p.postcode, p.city].filter(Boolean).join(' '), p.country ? countryName(p.country) : ''].filter(Boolean).join('\n');
  inv.from = { ...inv.from, name: s.name || '', address: addr(s), email: s.contact?.email || '', phone: s.contact?.phone || '', taxId: s.vatId || '' };
  inv.to = { ...inv.to, name: b.name || '', address: addr(b), email: b.endpoint?.scheme === 'EM' ? b.endpoint.id : '', taxId: b.vatId || '' };
  const rates = [...new Set(x.lines.filter((l) => l.cat === 'S' && l.rate).map((l) => l.rate))];
  inv.taxes = rates.length ? rates.slice(0, 6).map((rate, i) => ({ id: 't' + (i + 1), name: 'VAT', rate })) : [{ id: 't1', name: 'VAT', rate: 0 }];
  const taxFor = (l) => { const t = l.cat === 'S' && inv.taxes.find((tx) => tx.rate === l.rate); return t ? t.id : 'none'; };
  inv.lines = x.lines.length ? x.lines.map((l) => ({ ...emptyLine(), description: l.name || l.description, details: l.name ? l.description : '', quantity: l.quantity, unit: UNIT_BACK[l.unit] ?? l.unit, rate: Math.round(l.price * 1e8) / 1e8, discount: l.allowance || 0, discountType: 'amount', tax: taxFor(l) })) : inv.lines;
  if (x.lines.some((l) => l.allowance)) { inv.settings.showLineDiscount = true; }
  if (rates.length > 1 || x.lines.some((l) => l.cat !== 'S')) inv.settings.showLineTax = true;
  if (x.lines.some((l) => l.unit && UNIT_BACK[l.unit] !== '')) inv.settings.showUnit = true;
  const charges = x.allowanceCharges.filter((c) => c.charge), allowances = x.allowanceCharges.filter((c) => !c.charge);
  inv.shipping = r2(sum(charges, (c) => c.amount)); inv.shippingTaxed = charges.some((c) => c.cat === 'S');
  inv.discount = r2(sum(allowances, (a) => a.amount)); inv.discountType = 'amount';
  inv.reverseCharge = x.lines.length > 0 && x.lines.every((l) => l.cat === 'AE');
  inv.notes = x.note || ''; inv.termsText = x.terms === 'Due on receipt' ? '' : x.terms || '';
  inv.po = x.po || ''; inv.paid = x.totals.paid || 0;
  if (x.dueDate) { inv.terms = 'custom'; inv.due = x.dueDate; } else { inv.terms = 'receipt'; inv.due = x.issueDate || inv.date; }
  const zeroCat = x.lines.map((l) => l.cat).find((c) => c && c !== 'S') || 'Z';
  const spec = x.spec || '', fmt = FORMATS.find((f) => f.syntax === x.syntax && f.spec === spec) || FORMATS.find((f) => f.syntax === x.syntax && spec.startsWith(f.spec) && f.rules !== 'en') || formatOf(x.syntax === 'cii' ? 'en-cii' : 'en-ubl');
  const ep = (e) => !e ? '' : e.scheme === 'EM' ? e.id : e.scheme + ':' + e.id;
  inv.einvoice = { format: fmt.id, sellerStreet: s.street || '', sellerCity: s.city || '', sellerPostcode: s.postcode || '', sellerCountry: s.country || '', sellerVatId: s.vatId || '', sellerRegistration: s.registration || '',
    sellerContact: s.contact?.name || '', sellerPhone: s.contact?.phone || '', sellerEmail: s.contact?.email || '', sellerEndpoint: ep(s.endpoint),
    buyerStreet: b.street || '', buyerCity: b.city || '', buyerPostcode: b.postcode || '', buyerCountry: b.country || '', buyerVatId: b.vatId || '', buyerReference: x.buyerReference || '', buyerEndpoint: ep(b.endpoint),
    deliveryDate: x.deliveryDate || '', zeroCategory: ZERO_KINDS.some(([c]) => c === zeroCat) ? zeroCat : 'Z', exemptReason: x.vat.find((v) => v.cat === 'E')?.reason === REASONS.E ? '' : x.vat.find((v) => v.cat === 'E')?.reason || '',
    payMeans: PAY_MEANS.some(([c]) => c === x.payment.code) ? x.payment.code : '1' };
  inv.pay = { ...inv.pay, iban: x.payment.iban || '', bic: x.payment.bic || '', name: x.payment.name || '' };
  if (x.payment.iban) inv.payment = '';
  if (x.typeCode === '381') inv.kind = 'credit';
  return inv;
}
