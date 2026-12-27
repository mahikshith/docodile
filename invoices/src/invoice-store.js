// What the invoice maker keeps in this browser: the open drafts, your details,
// customers, items, the numbers already used and the invoices that repeat.
// Reading never throws (a broken store starts fresh) and writing never loses
// the open draft to a full storage: less is kept instead, the draft first.
import { cleanRepeats } from './invoice-plan.js';

export const STORE_KEY = 'whitewash-invoice';
const DRAFT_KINDS = ['receipt', 'quote'];
const obj = (v) => v && typeof v === 'object' && !Array.isArray(v) ? v : null;
const str = (v, max = 2000) => typeof v === 'string' ? v.slice(0, max) : typeof v === 'number' && Number.isFinite(v) ? String(v) : '';

export function emptyStore() { return { draft: null, drafts: {}, business: null, clients: [], items: [], numbers: [], repeats: [] }; }

export function parseStore(text) {
  let got;
  try { got = JSON.parse(text || '{}'); } catch { return emptyStore(); }
  if (!obj(got)) return emptyStore();
  const drafts = {};
  for (const k of DRAFT_KINDS) if (obj(got.drafts?.[k])) drafts[k] = got.drafts[k];
  return {
    draft: obj(got.draft), drafts, business: obj(got.business),
    clients: (Array.isArray(got.clients) ? got.clients : []).filter((c) => obj(c) && str(c.name).trim()).slice(0, 200).map((c) => ({ name: str(c.name), address: str(c.address), email: str(c.email), phone: str(c.phone), taxId: str(c.taxId) })),
    items: (Array.isArray(got.items) ? got.items : []).filter((i) => obj(i) && str(i.description).trim() && Number.isFinite(Number(i.rate))).slice(0, 300).map((i) => ({ description: str(i.description), rate: Number(i.rate), unit: str(i.unit, 20) })),
    numbers: (Array.isArray(got.numbers) ? got.numbers : []).map((n) => str(n, 60)).filter(Boolean).slice(-500),
    repeats: cleanRepeats(got.repeats),
  };
}

export function loadStore(storage) {
  let text = null;
  try { text = storage?.getItem(STORE_KEY) ?? null; } catch { return emptyStore(); }
  return parseStore(text);
}

// Tries the whole store, then smaller and smaller ones. 'saved', 'trimmed' (the drafts are kept, older
// lists or pictures in your saved details were left out this time) or 'failed' (the browser refused even the drafts).
export function saveStore(storage, store) {
  const pictureless = (b) => b ? { ...b, logo: null, signatureImage: null } : b;
  const tries = [
    store,
    { ...store, clients: store.clients.slice(0, 50), items: store.items.slice(0, 50), numbers: store.numbers.slice(-200) },
    { ...store, business: pictureless(store.business), clients: store.clients.slice(0, 20), items: store.items.slice(0, 20), numbers: store.numbers.slice(-100) },
    { draft: store.draft, drafts: store.drafts, numbers: store.numbers.slice(-50), repeats: store.repeats },
    { draft: store.draft, drafts: store.drafts },
  ];
  for (const [i, attempt] of tries.entries()) {
    try { storage.setItem(STORE_KEY, JSON.stringify(attempt)); return i === 0 ? 'saved' : 'trimmed'; } catch { /* too big or not allowed: try less */ }
  }
  return 'failed';
}
