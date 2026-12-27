// The text inside two pay-by-phone codes: the Swiss QR-bill (SIX Implementation
// Guidelines 2.4, structured addresses only) and Brazil's Pix (a static BR Code).
// Plain data, the same in Node and the browser; swiss-slip.js draws the slip.

const plain = (v) => String(v ?? '').replace(/\s+/g, ' ').trim();
// The rest of a long number divided by 97, a digit at a time: the check behind IBANs and RF references.
const rest97 = (text) => { let r = 0; for (const c of text.toUpperCase()) for (const d of /\d/.test(c) ? c : String(c.charCodeAt(0) - 55)) r = (r * 10 + Number(d)) % 97; return r; };
export const ibanGood = (iban) => /^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(iban) && rest97(iban.slice(4) + iban.slice(0, 4)) === 1;

// ---------- Addresses ----------

const COUNTRIES = [['CH', /^(ch|switzerland|schweiz|suisse|svizzera)$/i], ['LI', /^(li|fl|f[uü]rstentum liechtenstein|liechtenstein)$/i], ['DE', /^(de|germany|deutschland|allemagne|germania)$/i], ['AT', /^(at|austria|[oö]sterreich|autriche)$/i], ['FR', /^(fr|france|frankreich|francia)$/i], ['IT', /^(it|italy|italia|italien|italie)$/i]];
const PREFIX = { CH: 'CH', FL: 'LI', LI: 'LI', D: 'DE', DE: 'DE', A: 'AT', AT: 'AT', F: 'FR', FR: 'FR', I: 'IT', IT: 'IT' };
// An address as people type it ("Bahnhofstrasse 1a / 8001 Zürich / Schweiz") in the parts a Swiss code wants.
// Null when no postcode and town can be told apart: a wrong address is worse than none.
export function addressParts(name, text) {
  const lines = String(text || '').split(/\n|,/).map(plain).filter(Boolean);
  let country = '';
  const last = lines[lines.length - 1] || '', named = COUNTRIES.find(([, re]) => re.test(last));
  if (named) { country = named[0]; lines.pop(); }
  let at = -1, m = null;
  for (let i = lines.length - 1; i >= 0 && !m; i--) { m = /^(?:([A-Z]{1,2})\s?-\s?)?(\d{4,5})\s+(\D.*)$/.exec(lines[i]); at = i; }
  if (!m || !plain(name)) return null;
  country = (m[1] && PREFIX[m[1]]) || country || (m[2].length === 4 ? 'CH' : '');
  if (!country) return null;
  const line = at > 0 ? lines[at - 1] : '', house = /^(.*\S)\s+(\d+\s?[a-zA-Z]?(?:\s?[-/]\s?\d+\s?[a-zA-Z]?)?)$/.exec(line);
  return { name: plain(name), street: house ? house[1] : line, house: house ? house[2] : '', postcode: m[2], town: m[3], country };
}

// ---------- Switzerland ----------

// QR-IBANs carry a bank number from 30000 to 31999 and go with a 27-digit reference; other IBANs with an RF one.
export const isQrIban = (iban) => { const bank = Number(iban.slice(4, 9)); return bank >= 30000 && bank <= 31999; };
const TABLE = [0, 9, 4, 6, 8, 2, 7, 1, 3, 5];
export function qrReference(number) {
  const digits = String(number || '').replace(/\D/g, '').slice(-26);
  if (!Number(digits)) return '';
  const base = digits.padStart(26, '0');
  let carry = 0; for (const d of base) carry = TABLE[(carry + Number(d)) % 10];
  return base + (10 - carry) % 10;
}
export function rfReference(number) {
  const body = String(number || '').normalize('NFD').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(-21);
  return body ? 'RF' + String(98 - rest97(body + 'RF00')).padStart(2, '0') + body : '';
}
// Only the letters the standard allows; anything else is written without its accent, or left out.
const swissText = (v, max) => Array.from(Array.from(plain(v)).map((c) => /[\u0020-\u007e\u00a0-\u017f\u0218-\u021b\u20ac]/.test(c) ? c : ({ '’': "'", '‘': "'", '“': '"', '”': '"', '–': '-', '—': '-', '…': '...' })[c] ?? c.normalize('NFD').replace(/[^\u0020-\u007e]/g, '')).join('').replace(/ {2,}/g, ' ').trim()).slice(0, max).join('').trim();
const swissParty = (p) => p && { name: swissText(p.name, 70), street: swissText(p.street, 70), house: swissText(p.house, 16), postcode: swissText(p.postcode, 16), town: swissText(p.town, 35), country: p.country };

// { iban, name, address, to: { name, address }, number, message, amount, currency }: { text, why, bill }, where `bill` is what the slip prints.
export function swissCode({ iban, name, address, to, number, message, amount, currency }) {
  iban = String(iban || '').replace(/\s/g, '').toUpperCase();
  const no = (why) => ({ text: '', why, bill: null });
  if (!['CHF', 'EUR'].includes(currency)) return no('A Swiss QR-bill only works for francs and euros.');
  if (!/^(CH|LI)[0-9A-Z]{19}$/.test(iban) || !ibanGood(iban)) return no('Add your full Swiss IBAN. It starts with CH or LI and has 21 characters.');
  if (isQrIban(iban) && currency === 'EUR') return no('This is a QR-IBAN, which only takes francs. Use your normal IBAN for euros.');
  const from = swissParty(addressParts(name, address));
  if (!from || !from.name) return no('Under “From you”, add your name, street, and postcode with town, each on its own line.');
  if (!(amount > 0)) return no('There is nothing left to pay.');
  if (amount > 999999999.99) return no('The amount is too large for a QR-bill.');
  const type = isQrIban(iban) ? 'QRR' : rfReference(number) ? 'SCOR' : 'NON', reference = type === 'QRR' ? qrReference(number) : type === 'SCOR' ? rfReference(number) : '';
  if (type === 'QRR' && !reference) return no('With a QR-IBAN, the invoice number needs a digit in it.');
  const payer = swissParty(addressParts(to?.name, to?.address)), says = swissText(message, 140);
  const party = (p) => p ? ['S', p.name, p.street, p.house, p.postcode, p.town, p.country] : ['', '', '', '', '', '', ''];
  const text = ['SPC', '0200', '1', iban, ...party(from), ...party(null), amount.toFixed(2), currency, ...party(payer), type, reference, says, 'EPD'].join('\n');
  return { text, why: '', bill: { iban, from, payer, amount, currency, type, reference, message: says } };
}

// ---------- Brazil ----------

export function crc16(text) {
  let crc = 0xffff;
  for (const byte of new TextEncoder().encode(text)) { crc ^= byte << 8; for (let i = 0; i < 8; i++) crc = (crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1) & 0xffff; }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}
// The two check digits at the end of a CPF or CNPJ. Letters in the new CNPJs count as their code less 48.
function taxCheck(text, sizes) {
  if (/^(.)\1+$/.test(text)) return false;
  const digit = (part, top) => { let n = 0, w = 2; for (let i = part.length - 1; i >= 0; i--) { n += (part.charCodeAt(i) - 48) * w; w = w === top ? 2 : w + 1; } const r = n % 11; return r < 2 ? '0' : String(11 - r); };
  const body = text.slice(0, -2), one = digit(body, sizes), two = digit(body + one, sizes);
  return text.endsWith(one + two);
}
// A Pix key as typed, in the form the bank keeps it, or '' when it isn't one: an e-mail, a random key, a phone, a CPF or a CNPJ.
export function pixKey(typed) {
  const s = String(typed || '').trim();
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)) return s.length <= 77 ? s.toLowerCase() : '';
  if (/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(s)) return s.toLowerCase();
  if (/^\+/.test(s)) { const n = s.replace(/[^\d]/g, ''); return /^55\d{10,11}$/.test(n) ? '+' + n : ''; }
  const bare = s.toUpperCase().replace(/[.\-/\s]/g, '');
  if (/^\d{11}$/.test(bare) && taxCheck(bare, 11)) return bare;
  if (/^[0-9A-Z]{12}\d{2}$/.test(bare) && taxCheck(bare, 9)) return bare;
  // A phone without +55: only when it is written like one, because eleven bare digits could be a mistyped CPF.
  if (/^\(\d{2}\)\s?\d{4,5}[-\s]?\d{4}$/.test(s)) return '+55' + s.replace(/\D/g, '');
  return '';
}
const simple = (v, max) => plain(plain(v).normalize('NFD').replace(/[^\u0020-\u007e]/g, '')).slice(0, max).trim();
export function pixCode({ key, name, city, number, amount, currency }) {
  const no = (why) => ({ text: '', why });
  if (currency !== 'BRL') return no('A Pix code only works for reais.');
  const good = pixKey(key);
  if (!good) return no('Add your Pix key: CPF, CNPJ, e-mail, phone with +55, or a random key.');
  if (!simple(name, 25) || !simple(city, 15)) return no('Add the name on the account and your city.');
  if (!(amount > 0)) return no('There is nothing left to pay.');
  const f = (id, value) => id + String(value.length).padStart(2, '0') + value, ref = String(number || '').replace(/[^A-Za-z0-9]/g, '').slice(-25) || '***';
  if (amount.toFixed(2).length > 13) return no('The amount is too large for a Pix code.');
  const body = f('00', '01') + f('26', f('00', 'br.gov.bcb.pix') + f('01', good)) + f('52', '0000') + f('53', '986') + f('54', amount.toFixed(2)) + f('58', 'BR') + f('59', simple(name, 25)) + f('60', simple(city, 15)) + f('62', f('05', ref)) + '6304';
  return { text: body + crc16(body), why: '' };
}
