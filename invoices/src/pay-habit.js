// How a customer really pays: the days between the due date and the day the last of the money came,
// over the invoices they paid. Said only from two on, because one payment is no habit.
import { totals, dueFor } from './invoice-model.js';
import { daysBetween, isOwed } from './library.js';

const addDays = (iso, n) => new Date(Date.parse(iso + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
// { days, from }: the middle one of the newest ten, so a single very late payment doesn't colour the rest. Below zero is early.
export function habitOf(docs, name) {
  if (!String(name || '').trim()) return null;
  const list = [];
  for (const { invoice: inv, state } of docs) {
    if (inv.kind !== 'invoice' || state === 'void' || !same(inv.to.name, name)) continue;
    const due = dueFor(inv), last = inv.payments.map((p) => p.date).filter(Boolean).sort().pop();
    if (due && last && totals(inv).balance <= 0 && totals(inv).total > 0) list.push({ last, days: daysBetween(due, last) });
  }
  if (list.length < 2) return null;
  const days = list.sort((a, b) => b.last.localeCompare(a.last)).slice(0, 10).map((x) => x.days).sort((a, b) => a - b), mid = days.length >> 1;
  return { days: Math.round(days.length % 2 ? days[mid] : (days[mid - 1] + days[mid]) / 2), from: list.length };
}
export function habitWords(habit) {
  if (!habit) return '';
  const n = Math.abs(habit.days), days = n === 1 ? ' day' : ' days';
  return n <= 1 ? 'Usually pays on time' : 'Usually pays ' + n + days + (habit.days > 0 ? ' late' : ' early');
}
// The payment to look out for next: [{ doc, day, sure }], soonest first. A day that has gone by is not promised again.
export function expected(docs, today) {
  const all = [...docs], known = new Map(), out = [];
  for (const doc of all) {
    if (!isOwed(doc, today)) continue;
    const due = dueFor(doc.invoice), name = doc.invoice.to.name.trim().toLowerCase();
    if (!due) continue;
    if (!known.has(name)) known.set(name, habitOf(all, name));
    const habit = known.get(name), day = addDays(due, habit ? habit.days : 0);
    if (day >= today) out.push({ doc, day, sure: !!habit });
  }
  return out.sort((a, b) => a.day.localeCompare(b.day));
}
