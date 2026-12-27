// What the app keeps on this device: invoices, bills that were read, customers,
// items and your details. Kept in the browser's database (IndexedDB), which
// holds far more than the small storage the old maker used. Everything is also
// held in memory, so screens draw at once; a change is written straight away.
import { normalize, totals, dueFor, kindOf, isoDate, addDays, currencyOf, numberFor, nextNumber } from './invoice-model.js';
import { cleanRepeats } from './invoice-plan.js';
import { cleanEntry } from './work-log.js';
import { cleanOthers } from './own-fields.js';
import { cleanNote } from './note-book.js';

export const DB_NAME = 'docodile-invoices', STORES = ['docs', 'bills', 'clients', 'items', 'designs', 'entries', 'notes', 'meta'];
let seed = 0;
export const makeId = (prefix = 'd') => prefix + Date.now().toString(36) + (seed++).toString(36) + Math.random().toString(36).slice(2, 6);
const copy = (v) => typeof structuredClone === 'function' ? structuredClone(v) : JSON.parse(JSON.stringify(v));
const str = (v, max = 2000) => v === null || v === undefined ? '' : String(v).slice(0, max);
const isIso = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || '') && !Number.isNaN(Date.parse(s + 'T00:00:00Z'));

// ---------- Where it is written ----------

export function memoryStore() {
  const data = Object.fromEntries(STORES.map((s) => [s, new Map()]));
  return { kept: false, all: async (s) => [...data[s].values()].map(copy), put: async (s, v) => { data[s].set(v.id, copy(v)); }, remove: async (s, id) => { data[s].delete(id); }, clear: async (s) => { data[s].clear(); } };
}
export function browserStore(idb = globalThis.indexedDB) {
  const ask = (request) => new Promise((resolve, reject) => { request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
  return new Promise((resolve, reject) => {
    if (!idb) { reject(new Error('no database')); return; }
    const open = idb.open(DB_NAME, 3);
    open.onupgradeneeded = () => { for (const s of STORES) if (!open.result.objectStoreNames.contains(s)) open.result.createObjectStore(s, { keyPath: 'id' }); };
    open.onerror = () => reject(open.error); open.onblocked = () => reject(new Error('blocked'));
    open.onsuccess = () => {
      const db = open.result, use = (s, mode) => db.transaction(s, mode).objectStore(s);
      db.onversionchange = () => db.close();
      const finish = (s, act) => new Promise((ok, no) => { const tx = db.transaction(s, 'readwrite'); tx.oncomplete = () => ok(); tx.onerror = tx.onabort = () => no(tx.error || new Error('not saved')); act(tx.objectStore(s)); });
      resolve({ kept: true, all: (s) => ask(use(s, 'readonly').getAll()), put: (s, v) => finish(s, (o) => o.put(v)), remove: (s, id) => finish(s, (o) => o.delete(id)), clear: (s) => finish(s, (o) => o.clear()) });
    };
  });
}

// ---------- Cleaning what comes back ----------

export const STATES = ['draft', 'sent', 'accepted', 'declined', 'void'];
export function cleanDoc(raw, today = new Date()) {
  if (!raw || typeof raw !== 'object' || !raw.invoice) return null;
  return { id: str(raw.id, 60) || makeId(), invoice: normalize(raw.invoice, today), state: STATES.includes(raw.state) ? raw.state : 'draft', sent: isIso(raw.sent) ? raw.sent : '', made: Number(raw.made) || Date.now(), changed: Number(raw.changed) || Date.now(), from: str(raw.from, 60), next: str(raw.next, 60), ...(raw.untouched ? { untouched: true } : {}) };
}
export const cleanClient = (c) => c && str(c.name).trim() ? { id: str(c.id, 60) || makeId('c'), name: str(c.name), address: str(c.address), email: str(c.email), phone: str(c.phone), taxId: str(c.taxId), note: str(c.note) } : null;
export const cleanItem = (i) => i && str(i.description).trim() && Number.isFinite(Number(i.rate)) ? { id: str(i.id, 60) || makeId('i'), description: str(i.description), details: str(i.details), rate: Number(i.rate), unit: str(i.unit, 20), code: str(i.code, 40) } : null;
export function cleanBill(b) {
  if (!b || typeof b !== 'object' || !b.fields || typeof b.fields !== 'object') return null;
  const money = (v) => v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v), f = b.fields, fields = {};
  for (const k of ['kind', 'number', 'date', 'due', 'po', 'seller', 'sellerAddress', 'sellerTaxId', 'buyer', 'buyerAddress', 'buyerTaxId', 'email', 'iban', 'currency']) fields[k] = str(f[k]);
  for (const k of ['subtotal', 'discount', 'shipping', 'tax', 'taxRate', 'total', 'paid', 'balance']) fields[k] = money(f[k]);
  const lines = (Array.isArray(b.lines) ? b.lines : []).slice(0, 2000).map((l) => ({ code: str(l?.code, 100), description: str(l?.description), quantity: money(l?.quantity), unit: str(l?.unit, 20), rate: money(l?.rate), tax: money(l?.tax), amount: money(l?.amount), ...(l?.more && typeof l.more === 'object' ? { more: Object.fromEntries(Object.entries(l.more).slice(0, 10).map(([k, v]) => [str(k, 40), str(v, 200)])) } : {}) }));
  return { id: str(b.id, 60) || makeId('b'), file: str(b.file, 200), fields, lines, status: ['ok', 'check', 'empty'].includes(b.status) ? b.status : 'check', paid: !!b.paid, paidOn: isIso(b.paidOn) ? b.paidOn : '', extra: Object.fromEntries(Object.entries(b.extra && typeof b.extra === 'object' ? b.extra : {}).slice(0, 12).map(([k, v]) => [str(k, 40), str(v, 200)])), others: cleanOthers(b.others), added: Number(b.added) || Date.now(), category: str(b.category, 60) };
}
const cleanDesign = (d) => d && str(d.name).trim() && d.settings ? { id: str(d.id, 60) || makeId('s'), name: str(d.name, 60), settings: normalize({ settings: d.settings }).settings } : null;
const CLEAN = { docs: cleanDoc, clients: cleanClient, items: cleanItem, bills: cleanBill, designs: cleanDesign, entries: cleanEntry, notes: cleanNote, meta: (m) => m && m.id ? m : null };

// ---------- Status ----------

const QUOTES = ['quote', 'estimate', 'order'], NO_MONEY = ['delivery', ...QUOTES];
// One word for where a document stands: draft, sent, part, paid, overdue, accepted, declined, expired or void.
export function statusOf(doc, todayIso) {
  const inv = doc.invoice;
  if (doc.state === 'void') return 'void';
  if (QUOTES.includes(inv.kind)) return doc.state === 'accepted' || doc.state === 'declined' ? doc.state : doc.state === 'sent' ? (dueFor(inv) && dueFor(inv) < todayIso ? 'expired' : 'sent') : 'draft';
  if (inv.kind === 'delivery' || inv.kind === 'credit') return doc.state === 'draft' ? 'draft' : 'sent';
  if (doc.state === 'draft') return 'draft';
  const t = totals(inv);
  // Nothing left to pay is paid, also when the whole invoice comes to nothing or less.
  if (inv.kind === 'receipt' || t.balance <= 0) return 'paid';
  return dueFor(inv) && dueFor(inv) < todayIso ? 'overdue' : t.paid > 0 ? 'part' : 'sent';
}
export const STATUS_WORDS = { draft: 'Draft', sent: 'Sent', part: 'Part paid', paid: 'Paid', overdue: 'Overdue', accepted: 'Accepted', declined: 'Declined', expired: 'Expired', void: 'Void' };
export const isOwed = (doc, todayIso) => ['sent', 'part', 'overdue'].includes(statusOf(doc, todayIso)) && doc.invoice.kind === 'invoice';
export const daysBetween = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000);

// ---------- Sums over many documents, one set per currency ----------

const group = (map, code, make) => { if (!map.has(code)) map.set(code, make()); return map.get(code); };
export function owedSummary(docs, todayIso) {
  const by = new Map();
  for (const doc of docs) if (isOwed(doc, todayIso)) { const t = totals(doc.invoice), g = group(by, t.currency, () => ({ currency: t.currency, waiting: 0, overdue: 0, waitingCount: 0, overdueCount: 0 })); if (statusOf(doc, todayIso) === 'overdue') { g.overdue += t.balance; g.overdueCount++; } else { g.waiting += t.balance; g.waitingCount++; } }
  return [...by.values()].sort((a, b) => b.waiting + b.overdue - a.waiting - a.overdue);
}
export const AGES = [['current', 'Not due yet'], ['d30', '1 to 30 days late'], ['d60', '31 to 60'], ['d90', '61 to 90'], ['old', 'Over 90']];
// Who owes what, and for how long: a row per customer and currency.
export function agedOwed(docs, todayIso) {
  const by = new Map();
  for (const doc of docs) if (isOwed(doc, todayIso)) {
    const t = totals(doc.invoice), name = doc.invoice.to.name.trim() || 'No name', due = dueFor(doc.invoice), late = due ? daysBetween(due, todayIso) : 0;
    const g = group(by, t.currency + '|' + name, () => ({ name, currency: t.currency, total: 0, ...Object.fromEntries(AGES.map(([k]) => [k, 0])) }));
    g[late <= 0 ? 'current' : late <= 30 ? 'd30' : late <= 60 ? 'd60' : late <= 90 ? 'd90' : 'old'] += t.balance; g.total += t.balance;
  }
  return [...by.values()].sort((a, b) => a.currency.localeCompare(b.currency) || b.total - a.total);
}
export const billed = (doc, todayIso) => ['invoice', 'receipt', 'credit'].includes(doc.invoice.kind) && !['draft', 'void'].includes(statusOf(doc, todayIso));
// Invoiced, tax on it, received, and bills that came in, month by month. A credit note counts against its month.
export function monthly(docs, bills, currency, todayIso, months = 12) {
  const [y, m] = todayIso.split('-').map(Number), rows = [], at = new Map();
  for (let i = months - 1; i >= 0; i--) { const d = new Date(Date.UTC(y, m - 1 - i, 1)), key = d.toISOString().slice(0, 7), row = { month: key, invoiced: 0, tax: 0, received: 0, bills: 0, billTax: 0 }; rows.push(row); at.set(key, row); }
  const k = 10 ** currencyOf(currency).decimals;
  for (const doc of docs) {
    if (doc.invoice.currency !== currency || !billed(doc, todayIso)) continue;
    const t = totals(doc.invoice), sign = doc.invoice.kind === 'credit' ? -1 : 1, row = at.get(doc.invoice.date.slice(0, 7));
    if (row) { row.invoiced += sign * t.total; row.tax += sign * t.tax; }
    if (doc.invoice.kind === 'receipt') { if (row) row.received += t.total; } else if (sign > 0) for (const p of t.payments) { const paid = at.get((p.date || doc.invoice.date).slice(0, 7)); if (paid) paid.received += p.amount; }
  }
  for (const b of bills) if ((b.fields.currency || currency) === currency) { const row = at.get((b.fields.date || '').slice(0, 7)); if (row) { const sign = b.fields.kind === 'Credit note' ? -1 : 1; row.bills += sign * Math.round(Math.abs(b.fields.total || 0) * k); row.billTax += sign * Math.round(Math.abs(b.fields.tax || 0) * k); } }
  return rows;
}
export function currenciesUsed(docs, bills) {
  const n = new Map();
  for (const d of docs) n.set(d.invoice.currency, (n.get(d.invoice.currency) || 0) + 1);
  for (const b of bills) if (b.fields.currency) n.set(b.fields.currency, (n.get(b.fields.currency) || 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1]).map(([c]) => c);
}
// A customer's account: each invoice, credit and payment with the balance after it. One currency at a time.
export function statementFor(docs, name, currency, todayIso, from = '') {
  const rows = [];
  for (const doc of docs) {
    const inv = doc.invoice;
    if (inv.to.name.trim() !== name || inv.currency !== currency || !['invoice', 'credit'].includes(inv.kind) || ['draft', 'void'].includes(statusOf(doc, todayIso))) continue;
    const t = totals(inv), sign = inv.kind === 'credit' ? -1 : 1;
    rows.push({ date: inv.date, what: kindOf(inv).name + ' ' + inv.number, due: sign > 0 ? dueFor(inv) : '', charge: sign > 0 ? t.total : 0, credit: sign < 0 ? t.total : 0, order: 0 });
    if (sign > 0) for (const p of t.payments) rows.push({ date: p.date || inv.date, what: 'Payment for ' + inv.number + (p.note ? ' (' + p.note + ')' : ''), due: '', charge: 0, credit: p.amount, order: 1 });
  }
  rows.sort((a, b) => a.date.localeCompare(b.date) || a.order - b.order);
  let balance = 0, opening = 0;
  const out = [];
  for (const r of rows) { balance += r.charge - r.credit; if (from && r.date < from) { opening = balance; continue; } out.push({ ...r, balance }); }
  return { name, currency, opening, rows: out, balance };
}

// ---------- The library ----------

// The last words typed before a tab closed. The small storage writes at once; the database might not.
const UNSAVED = 'docodile-invoices-unsaved';
export function holdUnsaved(doc) {
  try {
    if (!doc) { localStorage.removeItem(UNSAVED); return; }
    const all = { ...doc, changed: Date.now() };
    // Photos don't fit in the small storage. The words are held without them, and the database's own photos are put back.
    try { localStorage.setItem(UNSAVED, JSON.stringify(all)); } catch { localStorage.setItem(UNSAVED, JSON.stringify({ ...all, noPhotos: true, invoice: { ...all.invoice, photos: [] } })); }
  } catch { /* storage off or full: the database is the first choice anyway */ }
}
function takeUnsaved(docs) { try { const got = JSON.parse(localStorage.getItem(UNSAVED) || 'null'); localStorage.removeItem(UNSAVED); if (got?.noPhotos) got.invoice.photos = docs.get(got.id)?.invoice.photos || []; return cleanDoc(got); } catch { return null; } }

// gone: what was deleted and when, so a copy from another device doesn't bring it back. when: when your details and the repeats were last changed.
const META = { business: null, numbers: [], repeats: [], prefs: {}, gone: {}, when: {} }, MOST_GONE = 5000;
const plain = (v) => v && typeof v === 'object' && !Array.isArray(v) ? v : {};
// A row as it is kept: cleaned, with the moment it was last changed.
const rowOf = (s, raw) => { const v = CLEAN[s](raw); return v && s !== 'docs' && s !== 'meta' ? { ...v, changed: Number(raw.changed) || 0 } : v; };
export async function openLibrary({ store, legacy = null, today = () => new Date() } = {}) {
  let disk = store;
  if (!disk) { try { disk = await browserStore(); } catch { disk = memoryStore(); } }
  const lib = { kept: disk.kept !== false, problem: '', docs: new Map(), bills: new Map(), clients: new Map(), items: new Map(), designs: new Map(), entries: new Map(), meta: { ...META } };
  const listeners = new Set();
  const tell = (what, id) => { for (const fn of listeners) fn(what, id); };
  lib.onChange = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
  const load = async () => {
    for (const s of STORES) { const rows = await disk.all(s); if (s === 'meta') { lib.meta = { ...META }; for (const m of rows) lib.meta[m.id] = m.value; lib.meta.repeats = cleanRepeats(lib.meta.repeats); if (!Array.isArray(lib.meta.numbers)) lib.meta.numbers = []; lib.meta.gone = plain(lib.meta.gone); lib.meta.when = plain(lib.meta.when); } else { lib[s] = new Map(); for (const raw of rows) { const v = rowOf(s, raw); if (v) lib[s].set(v.id, v); } } }
  };
  await load();
  const write = async (job) => { try { await job(); lib.problem = ''; return true; } catch (error) { lib.problem = /quota/i.test((error?.name || '') + error?.message) ? 'This device is out of room.' : 'This browser won’t keep it.'; tell('problem'); return false; } };
  const note = (id, value) => { lib.meta[id] = value; return write(() => disk.put('meta', { id, value: copy(value) })); };
  lib.put = async (s, value) => {
    const v = rowOf(s, value); if (!v) return null;
    const back = v.id in lib.meta.gone;
    if (back || s !== 'docs') v.changed = Date.now();
    if (back) { const { [v.id]: _, ...gone } = lib.meta.gone; await note('gone', gone); }
    lib[s].set(v.id, v); tell(s); await write(() => disk.put(s, v)); return v;
  };
  lib.remove = async (s, id) => { const was = lib[s].get(id); lib[s].delete(id); if (was) note('gone', Object.fromEntries([...Object.entries(lib.meta.gone), [id, Date.now()]].slice(-MOST_GONE))); tell(s); await write(() => disk.remove(s, id)); return was; };
  lib.setMeta = async (id, value) => { lib.meta[id] = value; if (id === 'business' || id === 'repeats') note('when', { ...lib.meta.when, [id]: Date.now() }); tell('meta', id); return write(() => disk.put('meta', { id, value: copy(value) })); };
  lib.setPrefs = (change) => lib.setMeta('prefs', { ...(lib.meta.prefs || {}), ...change });

  // The old maker kept its things under one key in the small storage of the same site: bring them over once.
  if (legacy && !lib.meta.moved) {
    // Whatever is wrong with the old store, the app still opens.
    let old = null; try { old = legacy(); } catch { old = null; }
    try { if (old) {
      for (const c of old.clients || []) if (![...lib.clients.values()].some((x) => x.name === c.name)) await lib.put('clients', c);
      for (const i of old.items || []) if (![...lib.items.values()].some((x) => x.description === i.description)) await lib.put('items', i);
      if (old.business && !lib.meta.business) await lib.setMeta('business', old.business);
      if (old.numbers?.length) await lib.setMeta('numbers', [...new Set([...old.numbers, ...lib.meta.numbers])].slice(-2000));
      if (old.repeats?.length) await lib.setMeta('repeats', old.repeats);
      for (const d of [old.draft, ...Object.values(old.drafts || {})]) if (d && ((Array.isArray(d.lines) ? d.lines : []).some((l) => str(l?.description).trim() || Number(l?.rate)) || str(d.to?.name).trim())) await lib.put('docs', { invoice: d, state: 'draft' });
    } } catch { /* the rest of it can't be read */ }
    await lib.setMeta('moved', true);
  }

  // ---- Documents ----
  const left = store ? null : takeUnsaved(lib.docs), there = left && lib.docs.get(left.id);
  if (left && (!there || there.changed < left.changed)) await lib.put('docs', left);
  lib.list = () => [...lib.docs.values()].sort((a, b) => b.invoice.date.localeCompare(a.invoice.date) || b.changed - a.changed);
  lib.allNumbers = () => { const byMade = [...lib.docs.values()].sort((a, b) => a.made - b.made).map((d) => d.invoice.number); return [...lib.meta.numbers, ...byMade]; };
  // The next free number of a kind. A number from the old maker or a deleted invoice is never given out twice.
  lib.freeNumber = (kind) => { const all = lib.allNumbers(), used = new Set(all); let n = numberFor(all, kind); for (let i = 0; i < 5000 && used.has(n); i++) n = nextNumber(n); return n; };
  lib.numberTaken = (number, exceptId) => !!number && [...lib.docs.values()].some((d) => d.id !== exceptId && d.invoice.number === number && d.state !== 'void');
  lib.saveDoc = (doc) => lib.put('docs', { ...doc, changed: Date.now() });
  lib.removeDoc = async (id) => { const was = await lib.remove('docs', id); if (was && was.state !== 'draft' && was.invoice.number) await lib.setMeta('numbers', [...new Set([...lib.meta.numbers, was.invoice.number])].slice(-2000)); return was; };
  // Your details, look and wording, from the last invoice you finished.
  lib.rememberFrom = async (inv) => {
    const b = { from: inv.from, logo: inv.logo, signatureImage: inv.signatureImage, taxes: inv.taxes, currency: inv.currency, taxMode: inv.taxMode, payment: inv.payment, pay: inv.pay, termsText: inv.termsText, notes: inv.notes, terms: inv.terms === 'custom' ? 'net30' : inv.terms, land: inv.land, settings: inv.settings };
    await lib.setMeta('business', copy(b));
    if (inv.to.name.trim()) { const old = [...lib.clients.values()].find((c) => c.name === inv.to.name); await lib.put('clients', { ...(old || {}), ...Object.fromEntries(Object.entries(inv.to).filter(([, v]) => !old || v)) }); }
    for (const l of inv.lines) if (l.description.trim() && l.rate) { const old = [...lib.items.values()].find((x) => x.description === l.description); if (!old || old.rate !== l.rate || old.unit !== l.unit || (l.code && old.code !== l.code)) await lib.put('items', { ...(old || {}), description: l.description, details: l.details, rate: l.rate, unit: l.unit, code: l.code || old?.code || '' }); }
  };

  // ---- One file with everything ----
  lib.backup = () => ({ docodileInvoicesBackup: 1, saved: isoDate(today()), docs: [...lib.docs.values()], bills: [...lib.bills.values()], clients: [...lib.clients.values()], items: [...lib.items.values()], designs: [...lib.designs.values()], entries: [...lib.entries.values()], notes: [...lib.notes.values()], meta: Object.fromEntries(Object.entries(lib.meta).filter(([k]) => ['business', 'numbers', 'repeats', 'prefs', 'gone', 'when'].includes(k))) });
  // Adds what the file has. Where both have the same thing, the one changed last is kept, so nothing newer is lost.
  lib.restore = async (raw) => {
    if (!raw || typeof raw !== 'object' || !raw.docodileInvoicesBackup) throw new Error('That isn’t a Docodile Invoices backup.');
    const added = { docs: 0, bills: 0, clients: 0, items: 0, designs: 0, entries: 0, notes: 0 };
    const same = { clients: (a, b) => a.name === b.name, items: (a, b) => a.description === b.description };
    for (const s of Object.keys(added)) for (const row of (Array.isArray(raw[s]) ? raw[s] : []).slice(0, 20000)) {
      const v = CLEAN[s](row);
      if (!v) continue;
      const here = lib[s].get(v.id) || (same[s] ? [...lib[s].values()].find((x) => same[s](x, v)) : null);
      if (here && (s !== 'docs' || here.changed >= v.changed)) continue;
      await lib.put(s, v); added[s]++;
    }
    const m = raw.meta && typeof raw.meta === 'object' ? raw.meta : {};
    if (!lib.meta.business && m.business && typeof m.business === 'object') await lib.setMeta('business', m.business);
    if (Array.isArray(m.numbers)) await lib.setMeta('numbers', [...new Set([...m.numbers.map((n) => str(n, 60)).filter(Boolean), ...lib.meta.numbers])].slice(-2000));
    const repeats = cleanRepeats(m.repeats).filter((r) => !lib.meta.repeats.some((x) => x.id === r.id));
    if (repeats.length) await lib.setMeta('repeats', [...lib.meta.repeats, ...repeats].slice(0, 50));
    return added;
  };
  // The copy another device saved. Unlike a backup someone brings back by hand, it also says what was deleted, and
  // the newest of each thing wins. first: this device has never seen the copy, so repeats of both are kept.
  lib.merge = async (raw, { first = false } = {}) => {
    if (!raw || typeof raw !== 'object' || !raw.docodileInvoicesBackup) throw new Error('The copy in your Google Drive can’t be read. It was left as it is.');
    if (raw.docodileInvoicesBackup > 1) throw new Error('A newer version of the app saved the copy in your Google Drive. Update this one first.');
    const added = { docs: 0, bills: 0, clients: 0, items: 0, designs: 0, entries: 0, notes: 0 }, m = plain(raw.meta), gone = { ...lib.meta.gone };
    for (const [id, at] of Object.entries(plain(m.gone))) if (Number(at)) gone[id] = Math.max(Number(at), gone[id] || 0);
    const drop = async (s, id) => { lib[s].delete(id); await write(() => disk.remove(s, id)); };
    for (const s of Object.keys(added)) {
      const key = { clients: 'name', items: 'description' }[s], named = key ? new Map([...lib[s].values()].map((x) => [x[key], x])) : null;
      for (const row of Array.isArray(raw[s]) ? raw[s] : []) {
        const v = rowOf(s, row);
        if (!v || gone[v.id] >= v.changed) continue;
        const here = lib[s].get(v.id) || named?.get(v[key]);
        // The same customer saved on both devices: one stays, and both devices pick the same id for it.
        if (here && here.id !== v.id) {
          const id = here.id < v.id ? here.id : v.id;
          if (here.changed >= v.changed) { if (id === here.id) continue; Object.assign(v, here); }
          v.id = id; if (id !== here.id) await drop(s, here.id);
        } else if (here && here.changed >= v.changed) continue;
        lib[s].set(v.id, v); named?.set(v[key], v); await write(() => disk.put(s, v)); added[s]++;
      }
      for (const v of [...lib[s].values()]) if (gone[v.id] >= v.changed) { await drop(s, v.id); added[s]++; }
    }
    await note('gone', Object.fromEntries(Object.entries(gone).filter(([id]) => !Object.keys(added).some((s) => lib[s].has(id))).sort((a, b) => a[1] - b[1]).slice(-MOST_GONE)));
    const theirs = plain(m.when), mine = lib.meta.when, when = { ...mine }, newer = (id) => Number(theirs[id] || 0) > Number(mine[id] || 0);
    if (m.business && typeof m.business === 'object' && (!lib.meta.business || newer('business'))) { await note('business', m.business); when.business = Number(theirs.business) || 0; }
    const repeats = cleanRepeats(m.repeats);
    if (first) { const more = repeats.filter((r) => !lib.meta.repeats.some((x) => x.id === r.id)); if (more.length) { await note('repeats', [...lib.meta.repeats, ...more].slice(0, 50)); when.repeats = Date.now(); } }
    else if (newer('repeats')) { await note('repeats', repeats); when.repeats = Number(theirs.repeats); }
    if (Array.isArray(m.numbers)) await note('numbers', [...new Set([...m.numbers.map((n) => str(n, 60)).filter(Boolean), ...lib.meta.numbers])].slice(-2000));
    await note('when', when); tell('merge');
    return added;
  };
  lib.wipe = async () => { for (const s of STORES) await write(() => disk.clear(s)); await load(); await lib.setMeta('moved', true); tell('all'); };
  lib.reload = async (say = true) => { await load(); if (say) tell('all'); };
  return lib;
}

// ---------- Turning one document into another ----------

// 'copy': the same again with a new number and today's date. 'invoice': a quote that was accepted. 'credit': a credit note for an invoice. 'receipt': proof it was paid.
export function deriveDoc(doc, kind, number, today = new Date()) {
  const src = doc.invoice, date = isoDate(today), inv = normalize({ ...copy(src), number, date, payments: [], paid: 0, supplied: '', gov: null }, today);
  if (kind !== 'copy') inv.kind = kind;
  // Photos show one job: they go with a quote that became its invoice, not onto the next bill.
  if (kind !== 'invoice') inv.photos = [];
  if (inv.terms === 'custom') { const gap = src.due ? daysBetween(src.date, src.due) : 30; inv.due = addDays(date, Math.max(0, gap)); } else inv.due = dueFor(inv);
  for (const l of inv.lines) l.id = makeId('l');
  if (kind === 'invoice') inv.po ||= src.kind === 'quote' || src.kind === 'estimate' ? src.number : '';
  if (kind === 'credit') { inv.notes = 'Credit for ' + kindOf(src).name.toLowerCase() + ' ' + src.number + '.'; inv.termsText = ''; inv.due = ''; delete inv.einvoice; }
  if (kind === 'receipt') { const t = totals(src), k = 10 ** t.decimals; inv.payments = src.payments.length ? copy(src.payments) : []; if (!inv.payments.length) inv.payments = [{ id: makeId('p'), date, note: '', amount: t.total / k }]; inv.notes = 'Received for invoice ' + src.number + '. Thank you.'; }
  return { id: makeId(), invoice: inv, state: 'draft', sent: '', made: Date.now(), changed: Date.now(), from: doc.id, next: '' };
}
