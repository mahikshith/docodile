// What the citation generator keeps in this browser: named lists of
// references, the chosen style and the half-typed entry. Reading never throws
// (a broken store starts fresh, a broken entry is dropped on its own) and a
// full storage gives up the half-typed entry before any list.
import { normalize, emptyRecord } from './cite-model.js';
import { STYLE_IDS } from './cite-styles.js';

export const STORE_KEY = 'whitewash-citations';
export const MAX_LISTS = 50, MAX_ENTRIES = 20000;
const obj = (v) => v && typeof v === 'object' && !Array.isArray(v) ? v : null;
const name = (v, fallback) => typeof v === 'string' && v.trim() ? v.replace(/\s+/g, ' ').trim().slice(0, 80) : fallback;
export const newId = () => 'l' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

export function emptyStore() { const id = newId(); return { style: 'apa7', current: id, lists: [{ id, name: 'My references', records: [] }], draft: null, double: false, annotations: true }; }

export function parseStore(text) {
  let got;
  try { got = JSON.parse(text || 'null'); } catch { return emptyStore(); }
  if (!obj(got)) return emptyStore();
  const lists = (Array.isArray(got.lists) ? got.lists : []).filter(obj).slice(0, MAX_LISTS).map((l, i) => ({
    id: typeof l.id === 'string' && l.id ? l.id.slice(0, 40) : newId() + i,
    name: name(l.name, 'List ' + (i + 1)),
    records: (Array.isArray(l.records) ? l.records : []).filter(obj).slice(0, MAX_ENTRIES).map((r) => { try { return normalize(r); } catch { return null; } }).filter(Boolean),
  }));
  const ids = new Set();
  for (const l of lists) { if (ids.has(l.id)) l.id = newId() + ids.size; ids.add(l.id); }
  if (!lists.length) return { ...emptyStore(), style: STYLE_IDS.includes(got.style) ? got.style : 'apa7' };
  return {
    style: STYLE_IDS.includes(got.style) ? got.style : 'apa7',
    current: lists.some((l) => l.id === got.current) ? got.current : lists[0].id,
    lists,
    draft: obj(got.draft) ? { record: normalize(got.draft.record || emptyRecord()), editing: Number.isInteger(got.draft.editing) ? got.draft.editing : -1 } : null,
    double: got.double === true,
    annotations: got.annotations !== false,
  };
}

export function loadStore(storage) {
  let text = null;
  try { text = storage?.getItem(STORE_KEY) ?? null; } catch { return emptyStore(); }
  return parseStore(text);
}

// 'saved', 'trimmed' (the lists are kept, the half-typed entry was not) or 'failed'.
export function saveStore(storage, store) {
  if (!storage) return 'failed';
  for (const [i, attempt] of [store, { ...store, draft: null }].entries()) {
    try { storage.setItem(STORE_KEY, JSON.stringify(attempt)); return i === 0 ? 'saved' : 'trimmed'; } catch { /* full or blocked: try less */ }
  }
  return 'failed';
}

// A new list made somewhere else (the citation checker) becomes the one shown next time the generator opens.
// Returns 'saved', 'trimmed', 'full' (already MAX_LISTS lists) or 'failed'.
export function addList(storage, listName, records, style) {
  const store = loadStore(storage);
  if (store.lists.length >= MAX_LISTS) return 'full';
  const id = newId();
  store.lists.push({ id, name: name(listName, 'List ' + (store.lists.length + 1)), records: (Array.isArray(records) ? records : []).filter(obj).slice(0, MAX_ENTRIES).map((r) => { try { return normalize(r); } catch { return null; } }).filter(Boolean) });
  store.current = id;
  if (STYLE_IDS.includes(style)) store.style = style;
  return saveStore(storage, store);
}
