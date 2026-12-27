// Which reminders the phone should hold: nine in the morning on the day an invoice falls due,
// again a week later if it is still unpaid, on the day a repeating invoice should go out, and on the day a note asks for.
// Plain data in and out, so it can be tested without a phone.
//   notes: [{ id, line, on }] with a day to be reminded
//   invoices: [{ id, number, client, due }] still owed   repeats: [{ client, next }]
export const MOST = 60;
const at = (iso, days = 0) => { const [y, m, d] = String(iso || '').split('-').map(Number); return y && m && d ? new Date(y, m - 1, d + days, 9, 0, 0) : null; };
export function notices({ invoices = [], repeats = [], notes = [] }, now = new Date()) {
  const out = [], add = (when, title, body, go) => { if (when && when > now) out.push({ when, title, body, go }); };
  for (const { id, number, client, due } of invoices) {
    const what = ['Invoice', number].filter(Boolean).join(' '), who = client ? ' to ' + client : '';
    add(at(due), what + ' is due today', 'Sent' + who + '. Paid already? Mark it paid.', 'edit/' + id);
    add(at(due, 7), what + ' is a week late', 'Sent' + who + '. A reminder message is ready to send.', 'edit/' + id);
  }
  for (const { client, next } of repeats) add(at(next), 'Time to send an invoice', client ? 'The next one for ' + client + ' is ready to fill in.' : 'A repeating invoice is ready to fill in.', 'home');
  for (const { line, on } of notes) add(at(on), 'A note for today', line, 'notes');
  return out.sort((a, b) => a.when - b.when).slice(0, MOST).map((n, i) => ({ id: i + 1, ...n }));
}
