// What screens share about invoices: how one looks in a list, and everything
// that can be done with it (mark it sent, take a payment, chase it, copy it).
import { el, icon, button, sheet, menu, ask, toast, field, text, number, pick, segments, note, tick, disc } from './kit.js';
import { totals, formatMoney, formatDate, dueFor, kindOf, normalize, newId, currencyOf } from './invoice-model.js';
import { statusOf, STATUS_WORDS, deriveDoc, daysBetween } from './library.js';
import { EVERY, makeRepeat, dueList, fillRepeat, reminderIcs, MAX_REPEATS } from './invoice-plan.js';
import { download, copyText, safeName, saved } from './save.js';
import { openMail, emailFor } from './send.js';
import { noteMark } from './notes.js';

const STATUS_ICONS = { draft: 'pencil', sent: 'sent', part: 'half', paid: 'check', overdue: 'clock', accepted: 'check', declined: 'close', expired: 'clock', void: 'stop' };
export const chip = (status) => el('span', { class: 'chip chip-' + status }, icon(STATUS_ICONS[status]), STATUS_WORDS[status]);
export const nameOf = (doc) => doc.invoice.to.name.trim() || 'No customer yet';
export const titleFor = (doc) => (kindOf(doc.invoice).name + ' ' + doc.invoice.number).trim();
export const fileNameFor = (inv, ext) => safeName((kindOf(inv).name + ' ' + (inv.number || '')).trim()) + '.' + ext;
export const money = (app, minor, currency) => formatMoney(minor, currency, app.numbers());
export const shortDate = (iso, today = '') => iso ? formatDate(iso, 'short').replace(today && iso.slice(0, 4) === today.slice(0, 4) ? / \d{4}$/ : /$^/, '') : '';

export function whenWords(app, doc) {
  const inv = doc.invoice, today = app.iso(), status = statusOf(doc, today), due = dueFor(inv), late = due ? daysBetween(due, today) : 0, last = inv.payments.map((p) => p.date).filter(Boolean).sort().pop();
  if (status === 'overdue') return late + (late === 1 ? ' day late' : ' days late');
  if (status === 'paid') return last ? 'paid ' + shortDate(last, today) : shortDate(inv.date, today);
  if (status === 'sent' || status === 'part') return !due || inv.kind === 'credit' ? shortDate(inv.date, today) : due === today ? 'due today' : (['quote', 'estimate'].includes(inv.kind) ? 'until ' : 'due ') + shortDate(due, today);
  return shortDate(inv.date, today);
}
// theirs: on a customer's own page their name says nothing new, so the row says what it was for.
export function docRow(app, doc, { theirs = false } = {}) {
  const inv = doc.invoice, t = totals(inv), status = statusOf(doc, app.iso()), amount = status === 'part' || status === 'overdue' ? t.balance : t.total;
  return el('a', { class: 'line-row', href: '#edit/' + doc.id }, disc(STATUS_ICONS[status], 'is-' + status), el('span', { class: 'line-main' }, el('strong', {}, theirs && inv.lines.find((l) => l.description.trim())?.description || nameOf(doc), noteMark(app, 'doc:' + doc.id)), el('small', {}, (inv.kind === 'invoice' ? '' : kindOf(inv).name + ' ') + (inv.number || 'No number') + ', ' + whenWords(app, doc))),
    el('span', { class: 'line-side' }, el('strong', { class: 'amount' + (status === 'void' ? ' amount-void' : '') }, inv.kind === 'delivery' ? '' : money(app, inv.kind === 'credit' ? -amount : amount, t.currency)), el('span', { class: 'state is-' + status }, STATUS_WORDS[status])));
}
export const list = (...rows) => el('div', { class: 'card card-list' }, rows);
export const section = (title, ...kids) => el('section', { class: 'part' }, title ? el('h2', { class: 'part-title' }, title) : null, kids);

// ---------- Things to do with one ----------

export const isQuote = (inv) => ['quote', 'estimate', 'order'].includes(inv.kind);
const owes = (doc) => !['quote', 'estimate', 'order', 'delivery', 'credit', 'receipt'].includes(doc.invoice.kind);

export async function markSent(app, doc, quiet = false) {
  const was = doc.state, saved = await app.lib.saveDoc({ ...doc, state: 'sent', sent: app.iso() });
  if (!quiet) toast('Marked as sent.', { action: 'Undo', run: () => app.lib.saveDoc({ ...app.lib.docs.get(doc.id), state: was, sent: doc.sent }).then(app.refresh) });
  return saved;
}
export function takePayment(app, doc, after) {
  const inv = doc.invoice, t = totals(inv), k = 10 ** t.decimals, pay = { amount: Math.max(0, t.balance) / k, date: app.iso(), note: '' };
  const problem = el('div', {}), sign = currencyOf(inv.currency).sign.trim();
  sheet('Money received', [
    el('p', { class: 'sheet-words' }, 'Still to pay on ' + (inv.number || 'this invoice') + ': ' + money(app, t.balance, t.currency)),
    field('Amount, in ' + sign, number(pay.amount, (v) => { pay.amount = v; }, { k: 'amount' })),
    el('div', { class: 'grid2' }, field('Date', text(pay.date, (v) => { pay.date = v; }, { type: 'date' })), field('Note', text('', (v) => { pay.note = v.slice(0, 80); }, { placeholder: 'Bank transfer', maxlength: 80 }))), problem,
  ], { foot: (close) => [button('Cancel', close), button('Save payment', async () => {
    if (!(pay.amount > 0)) { problem.replaceChildren(note('Type the amount you received.', true)); return; }
    const next = normalize({ ...inv, payments: [...inv.payments, { id: newId(), date: pay.date, note: pay.note, amount: pay.amount }] });
    await app.lib.saveDoc({ ...doc, invoice: next, state: 'sent', sent: doc.sent || app.iso() });
    const over = totals(next).overpaid;
    close(); toast(over ? 'Saved. That is more than was owed.' : totals(next).balance <= 0 ? 'Paid in full.' : 'Payment saved.', { croc: !over && totals(next).balance <= 0, action: 'Undo', run: () => app.lib.saveDoc(doc).then(() => (after || app.refresh)()) });
    (after || app.refresh)();
  }, { kind: 'main' })] });
}
export async function makeFrom(app, doc, kind) {
  const made = deriveDoc(doc, kind, app.lib.freeNumber(kind === 'copy' ? doc.invoice.kind : kind), app.today());
  await app.lib.saveDoc(made);
  if (kind === 'invoice') await app.lib.saveDoc({ ...app.lib.docs.get(doc.id), state: 'accepted', next: made.id });
  app.go('edit/' + made.id);
  toast({ copy: 'A copy, with its own number and today’s date.', invoice: 'Made into an invoice. Check it, then send it.', credit: 'A credit note for the whole amount. Change it if you credit less.', receipt: 'A receipt for it.' }[kind]);
}
export async function removeDoc(app, doc) {
  const sent = doc.state !== 'draft';
  if (sent && !await ask('Delete this one?', 'It was already sent. Many countries want you to keep every invoice you sent: cancelling it keeps it on your list instead.', 'Delete', { danger: true })) return;
  await app.lib.removeDoc(doc.id);
  app.go('invoices');
  toast('Deleted.', { action: 'Undo', run: () => app.lib.saveDoc(doc).then(app.refresh) });
}
export function repeatIt(app, doc) {
  let every = 'monthly';
  if (app.lib.meta.repeats.length >= MAX_REPEATS) { toast('Up to ' + MAX_REPEATS + ' repeating invoices. Stop one first.', { bad: true }); return; }
  sheet('Repeat this', [el('p', { class: 'sheet-words' }, 'When the next one is due it shows on Home, filled in with its own number and date. Nothing is sent without you.'), segments(EVERY.map(([id, name]) => [id, name.replace('Every ', '').replace(/^./, (c) => c.toUpperCase())]), every, (v) => { every = v; }, { label: 'How often' })],
    { foot: (close) => [button('Cancel', close), button('Repeat it', async () => { const r = makeRepeat(doc.invoice, every, app.today()); await app.lib.setMeta('repeats', [...app.lib.meta.repeats, r]); close(); toast('Saved. The next one is due ' + formatDate(dueList([r], '')[0]?.next || '', 'short') + '.'); app.refresh(); }, { kind: 'main' })] });
}
export async function fillFromRepeat(app, repeat) {
  const got = fillRepeat(repeat, app.lib.allNumbers(), app.today());
  if (!got) { toast('That one is broken. Stop it and set it up again.', { bad: true }); return; }
  got.invoice.number = app.lib.numberTaken(got.invoice.number) ? app.lib.freeNumber(got.invoice.kind) : got.invoice.number;
  const made = await app.lib.saveDoc({ id: '', invoice: got.invoice, state: 'draft', made: Date.now() });
  await app.lib.setMeta('repeats', app.lib.meta.repeats.map((r) => r.id === repeat.id ? { ...got.repeat, last: got.invoice.number } : r));
  app.go('edit/' + made.id);
  toast('Filled in. Check it, then send it.');
}
export function remindMe(doc) {
  const got = reminderIcs(doc.invoice);
  if (got.why) { toast(got.why, { bad: true }); return; }
  download(got.text, safeName(got.name, 'reminder.ics'));
  saved('Saved. Open the file to put the date in your calendar.');
}

// ---------- Asking for the money ----------

const TONES = [['soft', 'Friendly'], ['firm', 'Firm'], ['last', 'Last call']];
export function chaseText(doc, { tone = 'soft', fee = 0, numbers = 'en', today = '' } = {}) {
  const inv = doc.invoice, t = totals(inv), due = dueFor(inv), late = due ? daysBetween(due, today) : 0, say = (v) => formatMoney(v, t.currency, inv.settings.numbers || numbers), day = due ? formatDate(due, inv.settings.dates, 'en') : '';
  const months = Math.max(0, late) / 30, extra = fee > 0 && late > 0 ? Math.round(t.balance * fee / 100 * months) : 0, me = inv.from.name.trim();
  const open = { soft: late > 0 ? 'I hope you are well. A quick reminder that invoice ' + inv.number + ' for ' + say(t.balance) + ' was due on ' + day + '.' : 'I hope you are well. Invoice ' + inv.number + ' for ' + say(t.balance) + (due ? ' is due on ' + day : ' is still open') + '.',
    firm: 'Invoice ' + inv.number + ' for ' + say(t.balance) + (late > 0 ? ' is now ' + late + (late === 1 ? ' day' : ' days') + ' late. It was due on ' + day + '.' : ' is still open.'),
    last: 'Invoice ' + inv.number + ' for ' + say(t.balance) + (late > 0 ? ' was due on ' + day + ' and is ' + late + (late === 1 ? ' day' : ' days') + ' late,' : ' is still open,') + ' and my earlier reminders have not been answered.' }[tone];
  const then = { soft: 'If you have already paid, thank you, and please ignore this. If not, could you let me know when to expect it?', firm: 'Please pay it within 7 days, or tell me if something about the invoice is wrong.', last: 'Please pay it within 7 days. After that I will have to take further steps to collect it.' }[tone];
  const feeLine = extra ? '\n\nAs agreed in my terms, a late fee of ' + fee + '% a month applies: ' + say(extra) + ' so far, which makes ' + say(t.balance + extra) + ' in all.' : '';
  return { subject: (tone === 'last' ? 'Final reminder: invoice ' : 'Reminder: invoice ') + inv.number + (me ? ' from ' + me : ''), body: 'Hello' + (inv.to.name.trim() ? ' ' + inv.to.name.trim() : '') + ',\n\n' + open + feeLine + '\n\n' + then + (inv.payment.trim() ? '\n\nHow to pay:\n' + inv.payment.trim() : '') + '\n\nThank you' + (me ? ',\n' + me : ''), extra };
}
export function chase(app, doc) {
  const today = app.iso(), late = dueFor(doc.invoice) ? daysBetween(dueFor(doc.invoice), today) : 0;
  let tone = late > 30 ? 'last' : late > 10 ? 'firm' : 'soft', fee = 0, words = chaseText(doc, { tone, today });
  const box = text(words.body, (v) => { words.body = v; }, { rows: 11, 'aria-label': 'Message' });
  const again = () => { words = chaseText(doc, { tone, fee, today }); box.value = words.body; };
  sheet('Ask for the money', [segments(TONES, tone, (v) => { tone = v; again(); }, { label: 'Tone' }), box, late > 0 ? field('Late fee, % a month', number(0, (v) => { fee = Math.min(100, v); again(); }, { placeholder: 'None' }), '', 'Only if your terms say so. Check what your country allows.') : null], {
    foot: [button('Copy', async () => { toast(await copyText(words.body) ? 'Copied.' : 'Couldn’t copy. Select the text instead.'); }, { ic: 'copy' }), navigator.share ? button('Share', () => navigator.share({ title: words.subject, text: words.body }).catch(() => {}), { ic: 'share' }) : null, button('Email', () => openMail(app, { to: emailFor(app.lib, doc.invoice.to), ...words }), { ic: 'mail', kind: 'main' })] });
}

// Everything else, in one menu.
export function docMenu(app, doc) {
  const inv = doc.invoice, status = statusOf(doc, app.iso()), quote = isQuote(inv), set = (state, words) => async () => { const was = doc.state; await app.lib.saveDoc({ ...app.lib.docs.get(doc.id), state }); app.refresh(); toast(words, { action: 'Undo', run: () => app.lib.saveDoc({ ...app.lib.docs.get(doc.id), state: was }).then(app.refresh) }); };
  menu(titleFor(doc), [
    status === 'draft' && ['sent', 'Mark as sent', () => markSent(app, doc).then(app.refresh)],
    owes(doc) && ['money', 'Money received', () => takePayment(app, doc)],
    owes(doc) && ['sent', 'part', 'overdue'].includes(status) && ['mail', 'Ask for the money', () => chase(app, doc), { note: 'A message ready to send' }],
    quote && status !== 'accepted' && ['check', 'Accepted', set('accepted', 'Marked as accepted.')],
    quote && status !== 'declined' && ['close', 'Declined', set('declined', 'Marked as declined.')],
    (quote || inv.kind === 'proforma') && ['invoice', 'Make it an invoice', () => makeFrom(app, doc, 'invoice')],
    ['copy', 'Make a copy', () => makeFrom(app, doc, 'copy'), { note: 'Next number, today’s date' }],
    inv.kind === 'invoice' && ['invoice', 'Make a receipt', () => makeFrom(app, doc, 'receipt')],
    inv.kind === 'invoice' && status !== 'draft' && ['undo', 'Make a credit note', () => makeFrom(app, doc, 'credit'), { note: 'To take back all or part of it' }],
    ['repeat', 'Repeat it', () => repeatIt(app, doc)],
    dueFor(inv) && owes(doc) && ['bell', 'Calendar reminder', () => remindMe(doc)],
    status !== 'draft' && ['pencil', 'Back to draft', set('draft', 'It is a draft again.')],
    status !== 'void' && status !== 'draft' && ['stop', 'Cancel it', set('void', 'Cancelled. It stays on your list and counts for nothing.')],
    ['bin', 'Delete', () => removeDoc(app, doc), { danger: true }],
  ]);
}
