// Home: what you are owed and when it should come, an invoice in one line, what needs you today, and
// the two things people come for just above the thumb.
import { el, icon, button, menu, filePicker, toast, disc, goRow } from './kit.js';
import { croc } from './croc.js';
import { docRow, list, section, money, chase, fillFromRepeat, nameOf, shortDate } from './doc-bits.js';
import { owedSummary, statusOf, daysBetween } from './library.js';
import { dueList } from './invoice-plan.js';
import { KINDS, sampleInvoice, dueFor, formatDate, emptyLine, normalize, totals } from './invoice-model.js';
import { settleGst } from './tax-rules.js';
import { readLine } from './quick-line.js';
import { wanting } from './note-book.js';
import { noteRow } from './notes.js';
import { expected, habitWords, habitOf } from './pay-habit.js';
import { freshInvoice } from './maker.js';
import { toBill, groupWork, cleanTimer, ranFor, clock } from './work-log.js';
import { importSheet, sampleSheet } from './sheet-import.js';
import { accountTodo, loginButton } from './account.js';

export const link = (label, href, { kind = 'plain', ic = '', cls = '' } = {}) => el('a', { class: 'btn btn-' + kind + ' ' + cls, href }, ic ? icon(ic) : null, el('span', {}, label));
export function newMenu(app) {
  const names = { invoice: 'Ask to be paid', quote: 'A price before the work', estimate: 'A rough price', proforma: 'A bill before the goods', receipt: 'Proof you were paid', credit: 'Take money back off a bill', order: 'Order from a supplier', delivery: 'What is in the box' };
  menu('What do you need?', KINDS.map((k) => ['invoice', k.name, () => app.go('new/' + k.id), { note: names[k.id] }]));
}

// An invoice typed or spoken in one line. What was understood shows while typing; Enter opens it, filled in.
function quickLine(app) {
  const { lib } = app, clients = [...new Set([...[...lib.clients.values()].map((c) => c.name), ...[...lib.docs.values()].map((d) => d.invoice.to.name.trim())])].filter(Boolean), items = [...lib.items.values()], heard = el('div', { class: 'quick-heard', role: 'status' });
  const input = el('input', { type: 'text', class: 'quick-in', enterkeyhint: 'go', autocomplete: 'off', placeholder: 'Harbor Coffee, kitchen refit 1280', maxlength: 1000 }), go = button('', () => make(), { ic: 'up', kind: 'main', aria: 'Make this invoice', cls: 'quick-go' });
  const built = () => {
    const got = readLine(input.value, { clients, items }); if (!got.to && !got.lines.length) return null;
    const inv = freshInvoice(app), known = [...lib.clients.values()].find((c) => c.name === got.to) || [...lib.docs.values()].find((d) => d.invoice.to.name.trim() === got.to)?.invoice.to;
    inv.to = { ...inv.to, name: got.to, ...(known ? { address: known.address || '', email: known.email || '', phone: known.phone || '', taxId: known.taxId || '' } : {}) };
    if (got.lines.length) inv.lines = got.lines.map((l) => ({ ...emptyLine(), ...l }));
    if (got.lines.some((l) => l.unit)) inv.settings.showUnit = true;
    if (got.tax) inv.taxes = [{ id: 't1', ...got.tax }];
    settleGst(inv);
    if (got.discount) { inv.discount = got.discount; inv.discountType = 'percent'; }
    if (got.days !== null) { inv.terms = 'custom'; const d = new Date(inv.date + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + got.days); inv.due = d.toISOString().slice(0, 10); }
    return { got, inv: normalize(inv, app.today()) };
  };
  const draw = () => {
    const made = input.value.trim() ? built() : null; go.hidden = !made; heard.hidden = !made;
    if (!made) return;
    const t = totals(made.inv), bit = (name, value) => el('div', { class: 'sum' }, el('span', {}, name), el('span', {}, value));
    heard.replaceChildren(...[made.got.to && el('p', { class: 'quick-to' }, 'For ', el('strong', {}, made.got.to)), ...made.got.lines.slice(0, 6).map((l, i) => bit((l.quantity === 1 ? '' : l.quantity + (l.unit ? ' ' + l.unit + ', ' : ' × ')) + l.description, l.rate ? money(app, t.lines[i].net, t.currency) : 'No price yet')), made.got.lines.length > 6 && el('small', {}, 'And ' + (made.got.lines.length - 6) + ' more'), made.got.discount ? bit('Discount ' + made.got.discount + '%', money(app, -t.discount, t.currency)) : null, ...t.taxes.map((x) => bit(x.name + ' ' + x.rate + '%', money(app, x.amount, t.currency))), made.got.lines.length ? el('div', { class: 'sum sum-strong' }, el('span', {}, 'Total'), el('span', {}, money(app, t.total, t.currency))) : null].filter(Boolean));
  };
  async function make() { const made = built(); if (!made) return; const doc = await lib.saveDoc({ id: '', invoice: made.inv, state: 'draft', made: Date.now() }); app.go('edit/' + doc.id); toast('Filled in. Check it, then send it.'); }
  input.addEventListener('input', draw); draw();
  return el('form', { class: 'quick', onsubmit: (e) => { e.preventDefault(); if (!go.hidden) go.click(); } }, el('div', { class: 'quick-row' }, icon('spark'), el('label', { class: 'quick-ask' }, el('span', { class: 'field-name' }, 'An invoice in one line'), input), go), heard);
}

export function homeScreen(app) {
  const { lib } = app, today = app.iso(), docs = lib.list(), owed = owedSummary(docs, today), picker = filePicker('.xlsx,.xlsm,.ods,.csv,.tsv', ([file]) => importSheet(app, file));
  const doors = el('div', { class: 'dock doors' }, link('Read a bill', '#read', { ic: 'camera' }), link('New invoice', '#new/invoice', { kind: 'main', ic: 'plus' }));
  const other = section('More to do here', el('div', { class: 'card card-list' }, goRow('invoice', 'Quote, receipt and more', 'Estimates, credit notes, delivery notes', () => newMenu(app)), goRow('clock', 'Time and costs', 'Hours, spending and trips, billed later', '#work'), goRow('note', 'Notes', 'For yourself: words, photos and files', '#notes'), goRow('text', 'Edit a scan', 'Turn a photo or PDF into text you can change', '#scan'), goRow('sheet', 'Many invoices from a sheet', 'One Excel or CSV file, all of them at once', () => menu('Many invoices from a sheet', [['upload', 'Choose my sheet', () => picker.click(), { note: 'Excel or CSV, one row per line' }], ['save', 'Get a sample to fill in', () => sampleSheet()]]))), picker);
  const node = [app.top('Docodile Invoices', { brand: true, actions: [el('a', { class: 'btn btn-quiet btn-round off-rail', href: '#settings', 'aria-label': 'Settings' }, icon('gear'))] })];
  // Work that waits for an invoice, and a timer that is still running.
  const todoRow = (sign, name, words, ...buttons) => el('div', { class: 'todo' }, sign, el('span', { class: 'todo-words' }, el('strong', {}, name), el('small', {}, words)), ...buttons);
  const timer = cleanTimer(lib.meta.timer), waiting = groupWork(toBill(lib.entries.values(), lib.docs)), work = [
    ...wanting(lib.notes.values(), today).slice(0, 3).map((n) => noteRow(app, n)),
    ...(timer ? [todoRow(disc('clock', 'is-sent'), 'A timer is running', [timer.client, clock(Math.floor(ranFor(timer))) + ' h so far'].filter(Boolean).join(', '), button('See it', () => app.go('work'), { cls: 'btn-small' }))] : []),
    ...waiting.slice(0, 2).map((g) => todoRow(disc('money', 'is-paid'), g.client || 'Work with no customer', money(app, g.total, g.currency) + ' not billed yet', button('Bill it', () => app.go('work'), { cls: 'btn-small' })))];

  if (!docs.length) {
    node.push(el('section', { class: 'card hero' }, croc('hungry'), el('p', { class: 'hero-big' }, 'Your first invoice takes about a minute.'), el('p', {}, 'Say who it’s for and what you did. No account, and it all stays on this device.')), quickLine(app), el('div', { class: 'row row-mid' },
      button('Look at an example first', async () => { const doc = await lib.saveDoc({ invoice: { ...sampleInvoice(app.today()), number: lib.freeNumber('invoice') }, state: 'draft' }); app.go('edit/' + doc.id); toast('An example to play with. Delete it when you are done.'); }, { kind: 'quiet', ic: 'eye' }), loginButton(app)), work.length ? section('Needs you', el('div', { class: 'card card-list' }, work)) : null, other, doors);
    return { node, title: 'Home' };
  }

  if (owed.length) {
    const top = owed[0], part = (n, amount, word, cls, ic, to) => n ? el('a', { class: 'owed-part', href: '#invoices/' + to }, icon(ic, cls), el('span', {}, el('strong', {}, money(app, amount, top.currency)), el('small', {}, n + ' ' + word))) : null;
    const next = expected(docs, today)[0], more = owed.slice(1, 4).map((o) => money(app, o.waiting + o.overdue, o.currency)).join(', ') + (owed.length > 4 ? ' and more' : '');
    node.push(el('section', { class: 'card owed' }, el('a', { class: 'owed-top', href: '#invoices/unpaid' }, el('span', { class: 'owed-label' }, 'You are owed'), el('strong', { class: 'owed-sum' }, money(app, top.waiting + top.overdue, top.currency)), more ? el('span', { class: 'owed-words' }, 'And ' + more) : null),
      el('div', { class: 'owed-parts' }, part(top.waitingCount, top.waiting, 'waiting', 'is-sent', 'sent', 'unpaid'), part(top.overdueCount, top.overdue, 'overdue', 'is-overdue', 'clock', 'overdue')),
      // From what this customer did before, not just from the date on the paper.
      next ? el('a', { class: 'owed-next', href: '#edit/' + next.doc.id }, el('span', {}, el('strong', {}, nameOf(next.doc)), next.sure ? ' should pay about ' : ' is due ', el('strong', {}, next.day === today ? 'today' : shortDate(next.day, today))), next.sure ? el('small', {}, habitWords(habitOf(docs, nameOf(next.doc)))) : null) : null));
  } else node.push(el('section', { class: 'card owed owed-none' }, el('div', { class: 'owed-top' }, el('span', { class: 'owed-label' }, 'You are owed'), el('strong', { class: 'owed-sum' }, 'Nothing'), el('span', { class: 'owed-words' }, docs.some((d) => d.state === 'draft' && d.invoice.kind === 'invoice') ? 'Send a draft and it shows here.' : 'Everything is paid.'))));
  const first = [node.pop(), quickLine(app)];

  // What needs you: late money first, then repeats that are due, then drafts left lying.
  const late = docs.filter((d) => statusOf(d, today) === 'overdue' && d.invoice.kind === 'invoice').sort((a, b) => dueFor(a.invoice).localeCompare(dueFor(b.invoice))), due = dueList(lib.meta.repeats, today).filter((x) => x.due);
  const todo = [...late.slice(0, 3).map((d) => { const n = daysBetween(dueFor(d.invoice), today); return todoRow(disc('clock', 'is-overdue'), nameOf(d), d.invoice.number + ', ' + n + (n === 1 ? ' day late' : ' days late'), button('Ask for it', () => chase(app, d), { cls: 'btn-small' })); }),
    ...due.slice(0, 3).map((x) => todoRow(disc('repeat', 'is-sent'), x.repeat.invoice?.to?.name || 'Repeating invoice', 'Due to send since ' + formatDate(x.next, 'short'), button('Fill it in', () => fillFromRepeat(app, x.repeat), { cls: 'btn-small' }))), ...work, ...accountTodo(app, docs.length)];
  if (todo.length) first.push(section('Needs you', el('div', { class: 'card card-list' }, todo)));
  // Side by side where there is room, one under the other on a phone.
  node.push(el('div', { class: 'half' }, first), el('div', { class: 'half' }, section('Recent', list([...docs].sort((a, b) => b.changed - a.changed).slice(0, 6).map((d) => docRow(app, d))), docs.length > 6 ? el('div', { class: 'row row-mid' }, link('See all ' + docs.length, '#invoices', { kind: 'quiet' })) : null), other), doors);
  return { node, title: 'Home' };
}
