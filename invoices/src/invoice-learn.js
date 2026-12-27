// What Invoices to Excel learns from a correction: per supplier, the right
// name, the customer, the currency, which way round the dates are, and where on
// the page a field sits when a person points at it. Kept in
// this browser only, under one key. Only the mapping is kept (with the names you gave fields of your own): never an amount,
// an invoice number or a date, and the supplier is known by a hash of its tax
// ID, IBAN or name, not by the text itself.
import { CURRENCIES } from './invoice-model.js';
import { supplierKey, textInSpot, valueFromText } from './invoice-read.js';

export const MEMORY_KEY = 'whitewash-invoice-read';
export const MEMORY_CAP = 200;
export const SPOT_FIELDS = ['seller', 'sellerAddress', 'number', 'date', 'due', 'buyer', 'buyerAddress', 'po', 'subtotal', 'tax', 'total'];
// A field of the person's own is known by its name, as 'x:Project'.
export const spotKey = (key) => SPOT_FIELDS.includes(key) || /^x:.{1,40}$/.test(key);
const empty = () => ({ v: 1, tick: 0, suppliers: [] });
const text = (v, max = 200) => typeof v === 'string' ? v.replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max) : '';

// Two 32-bit FNV-style hashes side by side: enough that two of 200 suppliers never meet.
function hash(s) {
  let a = 0x811c9dc5, b = 0x9747b28c;
  for (const ch of s) { const c = ch.codePointAt(0); a = Math.imul(a ^ c, 0x01000193) >>> 0; b = Math.imul(b ^ c, 0x5bd1e995) >>> 0; b = (b ^ (b >>> 15)) >>> 0; }
  return a.toString(36) + '.' + b.toString(36);
}
const plain = (v) => String(v ?? '').normalize('NFKC').toUpperCase().replace(/[^\p{L}\p{N}]+/gu, '');

// The ways to know a supplier again, from what was read off the paper (not from the corrections).
export function fingerprint(fields) {
  const vat = plain(fields?.sellerTaxId), iban = plain(fields?.iban), name = supplierKey(fields?.seller || '');
  const out = {};
  if (vat.length >= 4) out.vat = hash('vat:' + vat);
  if (iban.length >= 10) out.iban = hash('iban:' + iban);
  if (name) out.name = hash('name:' + name);
  return Object.keys(out).length ? out : null;
}

// The same supplier: a matching tax ID or IBAN; or the same name when neither tax IDs nor IBANs disagree.
function matches(entry, keys) {
  const k = entry.keys;
  if ((k.vat && keys.vat && k.vat !== keys.vat) || (k.iban && keys.iban && k.iban !== keys.iban)) return false;
  return !!((k.vat && k.vat === keys.vat) || (k.iban && k.iban === keys.iban) || (k.name && k.name === keys.name));
}
export function recall(memory, fields) {
  const keys = fingerprint(fields);
  if (!keys || !memory?.suppliers?.length) return null;
  // A tax ID or IBAN match beats a name match.
  return memory.suppliers.find((e) => matches(e, keys) && ((e.keys.vat && e.keys.vat === keys.vat) || (e.keys.iban && e.keys.iban === keys.iban))) || memory.suppliers.find((e) => matches(e, keys)) || null;
}

const cleanTaught = (t) => {
  const out = {};
  if (!t || typeof t !== 'object') return out;
  for (const k of ['seller', 'buyer']) if (text(t[k])) out[k] = text(t[k]);
  if (CURRENCIES.some((c) => c.code === t.currency)) out.currency = t.currency;
  if (t.dates === 'dmy' || t.dates === 'mdy') out.dates = t.dates;
  const spots = {};
  if (t.spots && typeof t.spots === 'object') for (const k of Object.keys(t.spots).filter(spotKey).slice(0, 30)) {
    const b = t.spots[k];
    if (b && ['x0', 'y0', 'x1', 'y1'].every((c) => Number.isFinite(b[c]) && b[c] >= 0 && b[c] <= 1) && b.x1 > b.x0 && b.y1 > b.y0) spots[k] = { page: Number.isInteger(b.page) && b.page >= 0 && b.page < 50 ? b.page : 0, x0: b.x0, y0: b.y0, x1: b.x1, y1: b.y1 };
  }
  if (Object.keys(spots).length) out.spots = spots;
  return out;
};
const cleanKeys = (k) => { const out = {}; if (k && typeof k === 'object') for (const n of ['vat', 'iban', 'name']) if (typeof k[n] === 'string' && /^[0-9a-z]{1,8}\.[0-9a-z]{1,8}$/.test(k[n])) out[n] = k[n]; return out; };

// Anything stored can be broken or old: a bad store is dropped quietly and the reader starts fresh.
export function loadMemory(storage) {
  let raw = null;
  try { raw = storage?.getItem(MEMORY_KEY) ?? null; } catch { return empty(); }
  if (!raw) return empty();
  try {
    const got = JSON.parse(raw);
    if (!got || typeof got !== 'object' || !Array.isArray(got.suppliers)) throw new Error('shape');
    const suppliers = got.suppliers.map((e) => e && typeof e === 'object' ? { keys: cleanKeys(e.keys), taught: cleanTaught(e.taught), at: Number.isFinite(e.at) ? e.at : 0 } : null)
      .filter((e) => e && Object.keys(e.keys).length && Object.keys(e.taught).length).sort((a, b) => b.at - a.at).slice(0, MEMORY_CAP);
    return { v: 1, tick: Math.max(Number.isFinite(got.tick) ? got.tick : 0, ...suppliers.map((e) => e.at), 0), suppliers };
  } catch {
    try { storage.removeItem(MEMORY_KEY); } catch { /* nothing more to do */ }
    return empty();
  }
}
// False when the browser refuses (private mode, storage full): the page carries on without remembering.
export function saveMemory(storage, memory) {
  try {
    if (!memory?.suppliers?.length) storage.removeItem(MEMORY_KEY);
    else storage.setItem(MEMORY_KEY, JSON.stringify({ v: 1, tick: memory.tick, suppliers: memory.suppliers }));
    return true;
  } catch { return false; }
}
export function forgetAll(storage) { try { storage?.removeItem(MEMORY_KEY); } catch { /* already gone or not allowed */ } return empty(); }

// read: { fields, alt, order }: the fields as the reader first gave them (before anything taught was put in),
// and the date reading in use now. now: the fields after the person's changes.
// Returns { memory, learned: ['seller', ...] }; the memory given is not changed.
export function learn(memory, read, now) {
  const base = memory && Array.isArray(memory.suppliers) ? memory : empty(), keys = fingerprint(read?.fields);
  if (!keys || !now) return { memory: base, learned: [] };
  const was = read.fields, taught = {};
  for (const k of ['seller', 'buyer']) { const v = text(now[k]); if (v && v !== text(was[k]) && v !== text(was.number)) taught[k] = v; }
  if (now.currency && now.currency !== was.currency && CURRENCIES.some((c) => c.code === now.currency)) taught.currency = now.currency;
  // A date put right to the other reading of 03/04 means this supplier writes the other way round.
  if (now.date && read.alt?.date && now.date === read.alt.date) taught.dates = read.order === 'mdy' ? 'dmy' : 'mdy';
  const learned = Object.keys(taught);
  if (!learned.length) return { memory: base, learned };
  const tick = (base.tick || 0) + 1, old = recall(base, read.fields);
  const entry = { keys: { ...(old?.keys || {}), ...keys }, taught: cleanTaught({ ...(old?.taught || {}), ...taught }), at: tick };
  const suppliers = [entry, ...base.suppliers.filter((e) => e !== old)].slice(0, MEMORY_CAP);
  return { memory: { v: 1, tick, suppliers }, learned };
}

// Puts what was taught into a fresh reading. reread(order) reads the same pages again with the dates
// the other way round; it is only called when that was taught. Each field changed is listed in `taught`.
export function applyMemory(memory, result, reread) {
  const entry = recall(memory, result?.fields);
  if (!entry) return result;
  let out = result;
  const taught = {};
  if (entry.taught.dates && entry.taught.dates !== result.order && typeof reread === 'function') {
    const again = reread(entry.taught.dates);
    if (again && again.fields) { out = { ...result, ...again }; taught.date = true; }
  }
  out = { ...out, fields: { ...out.fields }, flags: { ...out.flags } };
  if (taught.date) { if (out.flags.date === 'day or month first?') delete out.flags.date; }
  for (const k of ['seller', 'buyer', 'currency']) {
    const v = entry.taught[k];
    if (v && v !== out.fields[k]) { out.fields[k] = v; taught[k] = true; delete out.flags[k]; if (out.where) { out.where = { ...out.where }; delete out.where[k]; } }
  }
  return Object.keys(taught).length ? { ...out, taught } : out;
}

// ---------- Point and teach ----------

// The person drew a box round a field: the next invoice from this supplier is read there too.
export function learnSpot(memory, fields, key, spot) {
  const base = memory && Array.isArray(memory.suppliers) ? memory : empty(), keys = fingerprint(fields);
  if (!keys || !spotKey(key)) return { memory: base, learned: false };
  const tick = (base.tick || 0) + 1, old = recall(base, fields), taught = cleanTaught({ ...(old?.taught || {}), spots: { ...(old?.taught.spots || {}), [key]: spot } });
  if (!taught.spots?.[key]) return { memory: base, learned: false };
  const entry = { keys: { ...(old?.keys || {}), ...keys }, taught, at: tick };
  return { memory: { v: 1, tick, suppliers: [entry, ...base.suppliers.filter((e) => e !== old)].slice(0, MEMORY_CAP) }, learned: true };
}
// Reads the taught places on a new invoice. Names, numbers and dates pointed at are trusted over the guess;
// an amount is only filled in where none was found, because totals move down the page as lines are added.
export function applySpots(memory, result, pages) {
  const spots = recall(memory, result?.fields)?.taught.spots;
  if (!spots) return result;
  const out = { ...result, fields: { ...result.fields }, flags: { ...result.flags }, taught: { ...(result.taught || {}) } };
  if (result.extra) out.extra = { ...result.extra };
  for (const [key, spot] of Object.entries(spots)) {
    if (key.startsWith('x:')) {
      const name = key.slice(2), words = out.extra && Object.hasOwn(out.extra, name) ? valueFromText(key, textInSpot(pages[spot.page], spot)) : null;
      if (words && words !== out.extra[name]) { out.extra[name] = words; out.taught[key] = true; }
      continue;
    }
    const amount = ['subtotal', 'tax', 'total'].includes(key), have = out.fields[key];
    if (amount && have !== null && have !== undefined && !out.flags[key]) continue;
    const value = valueFromText(key, textInSpot(pages[spot.page], spot), { style: result.style, order: result.order });
    if (value === null || value === have) continue;
    out.fields[key] = value; delete out.flags[key]; out.taught[key] = true;
  }
  return Object.keys(out.taught).length ? out : result;
}
