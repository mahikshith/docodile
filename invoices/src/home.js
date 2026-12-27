// Home: what you are owed, the two things people come for, and what needs you today.
import { el, icon, button, menu, filePicker, empty, toast } from './kit.js';
import { docRow, list, section, money, chase, fillFromRepeat, nameOf } from './doc-bits.js';
import { owedSummary, statusOf, daysBetween } from './library.js';
import { dueList } from './invoice-plan.js';
import { KINDS, sampleInvoice, dueFor, formatDate } from './invoice-model.js';
import { toBill, groupWork, cleanTimer, ranFor, clock } from './work-log.js';
import { importSheet, sampleSheet } from './sheet-import.js';
import { startTour } from './tour.js';
import { accountTodo, loginButton } from './account.js';

export const link = (label, href, { kind = 'plain', ic = '', cls = '' } = {}) => el('a', { class: 'btn btn-' + kind + ' ' + cls, href }, ic ? icon(ic) : null, el('span', {}, label));
export function newMenu(app) {
  const names = { invoice: 'Ask to be paid', quote: 'A price before the work', estimate: 'A rough price', proforma: 'A bill before the goods', receipt: 'Proof you were paid', credit: 'Take money back off a bill', order: 'Order from a supplier', delivery: 'What is in the box' };
  menu('What do you need?', KINDS.map((k) => ['invoice', k.name, () => app.go('new/' + k.id), { note: names[k.id] }]));
}

export function homeScreen(app) {
  const { lib } = app, today = app.iso(), docs = lib.list(), owed = owedSummary(docs, today), picker = filePicker('.xlsx,.xlsm,.ods,.csv,.tsv', ([file]) => importSheet(app, file));
  const doors = el('div', { class: 'doors' }, link('New invoice', '#new/invoice', { kind: 'main', ic: 'invoice', cls: 'btn-big' }), link('Read a bill', '#read', { ic: 'camera', cls: 'btn-big' }));
  const other = section('Also here', el('div', { class: 'tiles' }, ...[['invoice', 'Quote, receipt and more', () => newMenu(app)], ['clock', 'Time and costs', () => app.go('work')], ['text', 'Edit a scan', () => app.go('scan')], ['sheet', 'Many invoices from a sheet', () => menu('Many invoices from a sheet', [['upload', 'Choose my sheet', () => picker.click(), { note: 'Excel or CSV, one row per line' }], ['save', 'Get a sample to fill in', () => sampleSheet()]])], ['help', 'Tutorial', () => startTour(app, 'home')]].map(([ic, name, run]) => el('button', { type: 'button', class: 'tile', onclick: run }, icon(ic), el('span', {}, name)))), picker);
  const node = [app.top('Docodile Invoices', { brand: true })];
  // Work that waits for an invoice, and a timer that is still running.
  const timer = cleanTimer(lib.meta.timer), waiting = groupWork(toBill(lib.entries.values(), lib.docs)), work = [
    ...(timer ? [el('div', { class: 'todo' }, icon('clock'), el('span', { class: 'todo-words' }, el('strong', {}, 'A timer is running'), el('small', {}, [timer.client, clock(Math.floor(ranFor(timer))) + ' h so far'].filter(Boolean).join(', '))), button('See it', () => app.go('work'), { cls: 'btn-small' }))] : []),
    ...waiting.slice(0, 2).map((g) => el('div', { class: 'todo' }, icon('money'), el('span', { class: 'todo-words' }, el('strong', {}, g.client || 'Work with no customer'), el('small', {}, money(app, g.total, g.currency) + ' not billed yet')), button('Bill it', () => app.go('work'), { cls: 'btn-small' })))];

  if (!docs.length) {
    node.push(el('section', { class: 'card hero' }, el('p', { class: 'hero-big' }, 'Your first invoice takes about a minute.'), el('p', {}, 'Type who it’s for and what you did. Save it as PDF, Word or Excel. No account, and it all stays on this device.'), doors,
      button('Look at an example first', async () => { const doc = await lib.saveDoc({ invoice: { ...sampleInvoice(app.today()), number: lib.freeNumber('invoice') }, state: 'draft' }); app.go('edit/' + doc.id); toast('An example to play with. Delete it when you are done.'); }, { kind: 'quiet', ic: 'eye' }), loginButton(app)), work.length ? section('Needs you', el('div', { class: 'card card-list' }, work)) : null, other);
    return { node, title: 'Home' };
  }

  if (owed.length) {
    const top = owed[0], all = top.waiting + top.overdue, bar = el('div', { class: 'owed-bar', 'aria-hidden': 'true' });
    for (const [part, cls] of [[top.waiting, 'owed-sent'], [top.overdue, 'owed-late']]) if (part > 0) { const piece = el('i', { class: cls }); piece.style.flexGrow = String(Math.max(0.04, part / all)); bar.append(piece); }
    const words = [top.waitingCount ? top.waitingCount + ' waiting' : '', top.overdueCount ? top.overdueCount + ' overdue' : ''].filter(Boolean).join(', ');
    node.push(el('a', { class: 'card owed', href: '#invoices/' + (top.overdueCount ? 'overdue' : 'unpaid') }, el('span', { class: 'owed-label' }, 'You are owed'), el('strong', { class: 'owed-sum' }, money(app, all, top.currency)), bar, el('span', { class: 'owed-words' }, words),
      owed.length > 1 ? el('span', { class: 'owed-words' }, 'And ' + owed.slice(1, 4).map((o) => money(app, o.waiting + o.overdue, o.currency)).join(', ') + (owed.length > 4 ? ' and more' : '')) : null));
  } else node.push(el('div', { class: 'card owed owed-none' }, el('span', { class: 'owed-label' }, 'You are owed'), el('strong', { class: 'owed-sum' }, 'Nothing'), el('span', { class: 'owed-words' }, docs.some((d) => d.state === 'draft' && d.invoice.kind === 'invoice') ? 'Send a draft and it shows here.' : 'Everything is paid.')));
  node.push(doors);

  // What needs you: late money first, then repeats that are due, then drafts left lying.
  const late = docs.filter((d) => statusOf(d, today) === 'overdue' && d.invoice.kind === 'invoice').sort((a, b) => dueFor(a.invoice).localeCompare(dueFor(b.invoice))), due = dueList(lib.meta.repeats, today).filter((x) => x.due);
  const todo = [...late.slice(0, 3).map((d) => el('div', { class: 'todo' }, icon('clock', 'ic-late'), el('span', { class: 'todo-words' }, el('strong', {}, nameOf(d)), el('small', {}, d.invoice.number + ', ' + daysBetween(dueFor(d.invoice), today) + ' days late')), button('Ask for it', () => chase(app, d), { cls: 'btn-small' }))),
    ...due.slice(0, 3).map((x) => el('div', { class: 'todo' }, icon('repeat'), el('span', { class: 'todo-words' }, el('strong', {}, x.repeat.invoice?.to?.name || 'Repeating invoice'), el('small', {}, 'Due to send since ' + formatDate(x.next, 'short'))), button('Fill it in', () => fillFromRepeat(app, x.repeat), { cls: 'btn-small' }))), ...work, ...accountTodo(app, docs.length)];
  if (todo.length) node.push(section('Needs you', el('div', { class: 'card card-list' }, todo)));
  node.push(section('Recent', list([...docs].sort((a, b) => b.changed - a.changed).slice(0, 6).map((d) => docRow(app, d))), docs.length > 6 ? link('See all ' + docs.length, '#invoices', { kind: 'quiet' }) : null), other);
  return { node, title: 'Home' };
}
