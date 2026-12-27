// Dates ahead for the invoice maker: invoices that repeat (a monthly retainer,
// a yearly licence) and a calendar file for the day an invoice falls due.
// Plain data, the same in Node and the browser. Nothing is sent anywhere: the
// repeat list is a reminder kept with the drafts in this browser.
import { normalize, totals, formatMoney, formatDate, dueFor, kindOf, numberFor, nextNumber, addDays } from './invoice-model.js';

export const EVERY = [['weekly', 'Every week'], ['monthly', 'Every month'], ['quarterly', 'Every 3 months'], ['yearly', 'Every year']];
const MONTHS = { monthly: 1, quarterly: 3, yearly: 12 };
const isIso = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s + 'T00:00:00Z')) && new Date(s + 'T00:00:00Z').toISOString().slice(0, 10) === s;
const iso = (d) => d.toISOString().slice(0, 10);
export const MAX_REPEATS = 50;

// The date `n` periods after `start`. The day of the month is kept from the start, so 31 January
// gives 28 or 29 February and then 31 March, and 29 February gives 28 February in other years.
export function stepDate(start, every, n = 1) {
  if (!isIso(start) || !Number.isInteger(n) || n < 0 || n > 100000) return '';
  const [y, m, d] = start.split('-').map(Number);
  if (every === 'weekly') return iso(new Date(Date.UTC(y, m - 1, d + 7 * n)));
  const step = MONTHS[every];
  if (!step) return '';
  const months = m - 1 + step * n, year = y + Math.floor(months / 12), month = months % 12, last = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  if (year > 9999) return '';
  return iso(new Date(Date.UTC(year, month, Math.min(d, last))));
}

// A repeat keeps a copy of the invoice (without its number and payments) and counts the invoices made from it.
export function makeRepeat(invoice, every, today = new Date()) {
  if (!MONTHS[every] && every !== 'weekly') throw new Error('Pick how often it repeats.');
  const inv = normalize(JSON.parse(JSON.stringify(invoice)), today);
  const template = { ...inv, number: '', payments: [], paid: 0, photos: [], supplied: '', gov: { irn: '', ack: '', qr: '' } };
  return { id: 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), every, start: inv.date, made: 1, last: String(inv.number || ''), invoice: template };
}
export const nextDate = (repeat) => stepDate(repeat.start, repeat.every, repeat.made);

// Every repeat with its next date, soonest first; `due` is true from that date on.
export function dueList(repeats, todayIso) {
  return (Array.isArray(repeats) ? repeats : []).map((repeat) => ({ repeat, next: nextDate(repeat) })).filter((x) => x.next)
    .map((x) => ({ ...x, due: x.next <= todayIso })).sort((a, b) => a.next.localeCompare(b.next));
}

// The next invoice of a repeat: the next number for its kind, its date, the same terms. The repeat moves on by one.
export function fillRepeat(repeat, numbers, today = new Date()) {
  const date = nextDate(repeat);
  if (!date) return null;
  const base = repeat.invoice || {}, gap = isIso(base.date) && isIso(base.due) ? Math.round((Date.parse(base.due) - Date.parse(base.date)) / 86400000) : 0;
  // Never the number of the invoice it was made from, nor one already used: an invoice that was
  // never downloaded isn't in `numbers`, so the last number this repeat gave out is kept with it.
  const used = new Set((Array.isArray(numbers) ? numbers : []).map(String));
  let number = numberFor([repeat.last, ...used].filter(Boolean), base.kind);
  for (let i = 0; i < 1000 && (number === repeat.last || used.has(number)); i++) { const next = nextNumber(number); if (next === number) break; number = next; }
  const inv = normalize({ ...JSON.parse(JSON.stringify(base)), number, date, payments: [], paid: 0 }, today);
  inv.due = inv.terms === 'custom' ? (base.due ? addDays(date, gap) : '') : dueFor(inv);
  return { invoice: inv, repeat: { ...repeat, made: repeat.made + 1, last: number } };
}

// Repeats read back from storage: anything broken is dropped, never fixed by guessing.
export function cleanRepeats(list) {
  return (Array.isArray(list) ? list : []).filter((r) => r && typeof r === 'object' && (MONTHS[r.every] || r.every === 'weekly') && isIso(r.start) && Number.isInteger(r.made) && r.made >= 0 && r.made < 100000 && r.invoice && typeof r.invoice === 'object')
    .slice(0, MAX_REPEATS).map((r) => ({ id: String(r.id || '').slice(0, 40) || 'r' + r.start, every: r.every, start: r.start, made: r.made, last: typeof r.last === 'string' ? r.last.slice(0, 60) : '', invoice: r.invoice }));
}

// ---------- A calendar reminder (.ics) ----------
const esc = (text) => String(text ?? '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
// Lines longer than 75 bytes are folded, never inside a character.
function fold(line) {
  const enc = new TextEncoder(), out = [];
  let cur = '', size = 0;
  for (const ch of line) {
    const n = enc.encode(ch).length;
    if (size + n > (out.length ? 74 : 75)) { out.push(cur); cur = ''; size = 0; }
    cur += ch; size += n;
  }
  out.push(cur);
  return out.join('\r\n ');
}
const compactDate = (d) => d.replace(/-/g, '');
function hash(s) { let a = 0x811c9dc5, b = 0x9747b28c; for (const ch of s) { const c = ch.codePointAt(0); a = Math.imul(a ^ c, 0x01000193) >>> 0; b = Math.imul(b ^ c, 0x5bd1e995) >>> 0; b = (b ^ (b >>> 15)) >>> 0; } return a.toString(36) + b.toString(36); }

// { text, name } for a calendar event on the due date, or { why } when there is no date to remind of.
// No clock time is written: the stamp the format needs is the invoice's own date at midnight UTC.
export function reminderIcs(invoice) {
  const inv = invoice, kind = kindOf(inv);
  if (['receipt', 'credit', 'delivery'].includes(inv.kind)) return { why: 'A ' + kind.name.toLowerCase() + ' has no due date to be reminded of.' };
  const due = dueFor(inv);
  if (!isIso(due) || !isIso(inv.date)) return { why: 'Pick a due date first.' };
  const t = totals(inv), amount = formatMoney(t.paid ? t.balance : t.total, inv.currency, inv.settings?.numbers), who = (inv.to?.name || '').trim();
  const what = (kind.name + ' ' + (inv.number || '')).trim();
  const summary = (['quote', 'estimate', 'order'].includes(inv.kind) ? 'Follow up: ' : 'Payment due: ') + what + (who ? ', ' + who : '') + ', ' + amount;
  const text = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Invoice reminder//EN', 'CALSCALE:GREGORIAN', 'BEGIN:VEVENT',
    'UID:' + hash([inv.number, inv.date, due, inv.from?.name, who].join('|')) + '-' + compactDate(due) + '@invoice-reminder',
    'DTSTAMP:' + compactDate(inv.date) + 'T000000Z', 'DTSTART;VALUE=DATE:' + compactDate(due), 'DTEND;VALUE=DATE:' + compactDate(addDays(due, 1)),
    'SUMMARY:' + esc(summary), 'DESCRIPTION:' + esc(what + ' dated ' + formatDate(inv.date, inv.settings?.dates) + (who ? ' to ' + who : '') + ': ' + amount + (['quote', 'estimate', 'order'].includes(inv.kind) ? '.' : ' due.')), 'TRANSP:TRANSPARENT',
    'BEGIN:VALARM', 'ACTION:DISPLAY', 'TRIGGER:PT9H', 'DESCRIPTION:' + esc(summary), 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].map(fold).join('\r\n') + '\r\n';
  return { text, name: what.replace(/[^\p{L}\p{N}.\- ]+/gu, '-') + ' due.ics' };
}
