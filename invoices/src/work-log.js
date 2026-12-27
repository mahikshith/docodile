// Hours worked, money spent and miles driven for a customer, kept until they
// are put on an invoice. Plain data and sums, the same in Node and the browser;
// the screen is work.js.
import { currencyOf, emptyLine, formatDate, toMinor } from './invoice-model.js';

export const WORK_KINDS = [['time', 'Time'], ['cost', 'Cost'], ['trip', 'Trip']];
export const STEPS = [['0', 'As it is'], ['6', 'Up to 6 minutes'], ['15', 'Up to 15 minutes'], ['30', 'Up to half an hour'], ['60', 'Up to the hour']];
const MAX_MINUTES = 1000 * 60;
const str = (v, max) => v === null || v === undefined ? '' : String(v).slice(0, max), isIso = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || '') && !Number.isNaN(Date.parse(s + 'T00:00:00Z'));
const amount = (v, max = 1e9) => { const n = Number(v); return Number.isFinite(n) ? Math.min(max, Math.max(0, n)) : 0; };

// time: `minutes` at `rate` an hour. cost: `rate` is what it cost. trip: `distance` in `unit` at `rate` each.
export function cleanEntry(raw) {
  if (!raw || typeof raw !== 'object' || !WORK_KINDS.some(([k]) => k === raw.kind) || !isIso(raw.date)) return null;
  return { id: str(raw.id, 60) || 'w' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8), kind: raw.kind, date: raw.date, client: str(raw.client, 200).trim(), what: str(raw.what, 500).trim(), minutes: raw.kind === 'time' ? Math.round(amount(raw.minutes, MAX_MINUTES)) : 0, distance: raw.kind === 'trip' ? Math.round(amount(raw.distance, 1e6) * 100) / 100 : 0,
    unit: raw.kind === 'time' ? 'hours' : raw.kind === 'trip' ? (raw.unit === 'km' ? 'km' : 'mi') : '', rate: amount(raw.rate), currency: currencyOf(raw.currency).code, bill: raw.bill !== false, invoiced: str(raw.invoiced, 60), added: Number(raw.added) || Date.now() };
}

// "1:30", "1h 30m", "90 min", "1.5" and "1,5" are all an hour and a half. Null when it isn't a length of time.
export function minutesFrom(text) {
  const s = String(text ?? '').trim().toLowerCase().replace(/,/g, '.'), n = (v) => Number(v || 0);
  let m;
  if ((m = /^(\d{1,3}):([0-5]?\d)$/.exec(s))) return n(m[1]) * 60 + n(m[2]);
  if ((m = /^(\d*\.?\d+)\s*(?:h|hr|hrs|hours?|std|stunden?)\s*(?:(\d{1,3})\s*(?:m|min|mins|minutes?|minuten)?)?$/.exec(s))) return cap(n(m[1]) * 60 + n(m[2]));
  if ((m = /^(\d{1,5})\s*(?:m|min|mins|minutes?|minuten)$/.exec(s))) return cap(n(m[1]));
  if (/^\d*\.?\d+$/.test(s)) return cap(n(s) * 60);
  return null;
}
const cap = (minutes) => minutes <= MAX_MINUTES ? Math.round(minutes) : null;
export const clock = (minutes) => Math.floor(minutes / 60) + ':' + String(Math.round(minutes) % 60).padStart(2, '0');

// Hours as they are billed: rounded up to a step if asked, then to the two decimals the invoice prints, so quantity times price is the amount.
export const hoursOf = (minutes, step = 0) => Math.round((step > 0 ? Math.ceil(minutes / step) * step : minutes) / 60 * 100) / 100;
export const quantityOf = (e, step = 0) => e.kind === 'time' ? hoursOf(e.minutes, step) : e.kind === 'trip' ? e.distance : 1;
export const worth = (e, step = 0) => toMinor(quantityOf(e, step) * e.rate, currencyOf(e.currency).decimals);

// Billed means the invoice it went on is still there and not cancelled; delete or cancel that and it can be billed again.
export const isBilled = (e, docs) => { const doc = e.invoiced && docs.get(e.invoiced); return !!doc && doc.state !== 'void'; };
const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
export const toBill = (entries, docs, client = null, currency = '') => [...entries].filter((e) => e.bill && !isBilled(e, docs) && (client === null || same(e.client, client)) && (!currency || e.currency === currency)).sort((a, b) => a.date.localeCompare(b.date) || a.added - b.added);
// What is waiting to be billed: a group per customer and currency, the largest first.
export function groupWork(entries) {
  const by = new Map();
  for (const e of entries) { const key = e.currency + '|' + e.client.trim().toLowerCase(); if (!by.has(key)) by.set(key, { client: e.client, currency: e.currency, entries: [], total: 0 }); const g = by.get(key); g.entries.push(e); g.total += worth(e); }
  return [...by.values()].sort((a, b) => b.total - a.total || a.client.localeCompare(b.client));
}

const NAMES = { time: 'Work', cost: 'Costs', trip: 'Travel' };
// The lines an invoice gets. join: one line for each thing done at the same price, instead of one for every entry.
export function linesFrom(entries, { step = 0, join = false, dates = 'short', language = 'en' } = {}) {
  const day = (iso) => formatDate(iso, dates, language), line = (e, quantity, details) => ({ ...emptyLine(), description: e.what || NAMES[e.kind], details, quantity, unit: e.unit, rate: e.rate });
  if (!join) return entries.map((e) => line(e, quantityOf(e, step), day(e.date)));
  const by = new Map();
  for (const e of entries) { const key = [e.kind, e.what.toLowerCase(), e.rate, e.unit].join('|'); if (!by.has(key)) by.set(key, []); by.get(key).push(e); }
  return [...by.values()].map((list) => {
    const dated = list.map((e) => e.date).sort(), first = dated[0], last = dated[dated.length - 1], total = Math.round(list.reduce((n, e) => n + quantityOf(e, step), 0) * 100) / 100;
    return line(list[0], total, first === last ? day(first) : day(first) + ' – ' + day(last));
  });
}

// ---------- A timer that outlives the tab ----------

export const cleanTimer = (t) => t && Number.isFinite(t.start) && t.start > 0 ? { start: t.start, client: str(t.client, 200), what: str(t.what, 500) } : null;
// Never below zero, when the device's clock was set back meanwhile.
export const ranFor = (timer, now = Date.now()) => Math.max(0, now - timer.start) / 60000;

// Everything as a sheet: a mileage log and a time sheet in one.
export function workSheet(entries, docs) {
  const k = (e) => 10 ** currencyOf(e.currency).decimals, one = new Set(entries.map((e) => e.currency)).size === 1, last = entries.length + 1;
  const head = ['Date', 'Kind', 'Customer', 'What', 'Hours', 'Distance', 'Unit', 'Price', 'Amount', 'Currency', 'Where it stands', 'Invoice'];
  const rows = entries.map((e, i) => [{ v: e.date, kind: 'date' }, WORK_KINDS.find(([id]) => id === e.kind)[1], { v: e.client, kind: 'text' }, { v: e.what, kind: 'text' }, e.kind === 'time' ? { v: hoursOf(e.minutes), kind: 'number' } : '', e.kind === 'trip' ? { v: e.distance, kind: 'number' } : '', e.kind === 'trip' ? e.unit : '', { v: e.rate, kind: 'money', currency: e.currency },
    { v: worth(e) / k(e), kind: 'money', currency: e.currency, f: 'ROUND(' + (e.kind === 'cost' ? '' : (e.kind === 'time' ? 'E' : 'F') + (i + 2) + '*') + 'H' + (i + 2) + ',' + currencyOf(e.currency).decimals + ')' }, e.currency, !e.bill ? 'Not to bill' : isBilled(e, docs) ? 'Billed' : 'To bill', { v: isBilled(e, docs) ? docs.get(e.invoiced).invoice.number : '', kind: 'text' }]);
  const sum = (col, v, kind, currency) => ({ f: 'SUM(' + col + '2:' + col + last + ')', v: Math.round(v * 1000) / 1000, kind, currency, style: 'total' });
  if (entries.length > 1) rows.push(head.map((_, i) => i === 0 ? { v: 'Total', style: 'total' } : i === 4 ? sum('E', entries.reduce((n, e) => n + (e.kind === 'time' ? hoursOf(e.minutes) : 0), 0), 'number') : i === 8 && one ? sum('I', entries.reduce((n, e) => n + worth(e) / k(e), 0), 'money', entries[0].currency) : { v: '', style: 'total' }));
  return { sheets: [{ name: 'Time and costs', rows: [head.map((v, i) => ({ v, style: 'head', kind: [4, 5, 7, 8].includes(i) ? 'money' : 'text' })), ...rows], freeze: 1, filter: 'A1:L' + last }] };
}
