// Time and costs: a timer, hours, money spent and trips, each for a customer,
// until "Make an invoice" turns them into lines. Sums are in work-log.js.
import { el, icon, button, field, text, number, pick, tick, sheet, menu, note, toast, empty, segments } from './kit.js';
import { section, money } from './doc-bits.js';
import { WORK_KINDS, STEPS, minutesFrom, clock, toBill, groupWork, linesFrom, worth, quantityOf, isBilled, cleanTimer, ranFor, workSheet } from './work-log.js';
import { CURRENCIES, currencyOf, formatDate, formatQuantity, normalize } from './invoice-model.js';
import { freshInvoice } from './maker.js';
import { download } from './save.js';

const ICONS = { time: 'clock', cost: 'money', trip: 'link' };
const homeCurrency = (app) => app.lib.meta.business?.currency || freshInvoice(app).currency;
const clientsList = (app) => el('datalist', { id: 'work-clients' }, [...new Set([...[...app.lib.clients.values()].map((c) => c.name), ...[...app.lib.entries.values()].map((e) => e.client)].filter(Boolean))].map((name) => el('option', { value: name })));
// The price asked last time: for this customer first, then for anyone.
function lastPrice(app, kind, client) {
  const list = [...app.lib.entries.values()].filter((e) => e.kind === kind && e.rate > 0).sort((a, b) => b.added - a.added);
  return list.find((e) => client && e.client.toLowerCase() === client.toLowerCase()) || list[0] || null;
}
const brief = (e, numbers) => e.kind === 'time' ? clock(e.minutes) + ' h' : e.kind === 'trip' ? formatQuantity(e.distance, numbers) + ' ' + e.unit : 'Cost';

export function entrySheet(app, start, after = app.refresh) {
  const isNew = !start.id, kind = start.kind, last = isNew && kind !== 'cost' ? lastPrice(app, kind, start.client || '') : null;
  const e = { date: app.iso(), client: '', what: '', minutes: 0, distance: 0, unit: last?.unit === 'km' || (!last && !/-(US|GB)$/i.test(navigator.language || '')) ? 'km' : 'mi', rate: last?.rate || 0, currency: last?.currency || homeCurrency(app), bill: true, invoiced: '', ...start };
  let typed = e.minutes ? clock(e.minutes) : '', priced = !isNew || !!start.rate;
  const said = el('div', {}), sum = el('div', { class: 'sum sum-strong' }), sign = () => currencyOf(e.currency).sign.trim();
  const price = number(e.rate, (v) => { e.rate = v; priced = true; total(); }, { 'data-k': 'rate' });
  const total = () => sum.replaceChildren(el('span', {}, 'Comes to'), el('span', {}, money(app, worth({ ...e, minutes: minutesFrom(typed) || 0 }), e.currency)));
  const who = text(e.client, (v) => { e.client = v; const known = !priced && kind !== 'cost' && lastPrice(app, kind, v.trim()); if (known) { e.rate = known.rate; price.value = String(known.rate); total(); } }, { list: 'work-clients', placeholder: 'Customer or company', 'data-k': 'client' });
  const priceName = { time: 'Price an hour', cost: 'What it cost', trip: 'Price for each ' }[kind], priceField = field(kind === 'trip' ? priceName + (e.unit === 'km' ? 'km' : 'mile') : priceName, price);
  total();
  sheet((isNew ? 'Add ' : 'Change ') + { time: 'time', cost: 'a cost', trip: 'a trip' }[kind], [clientsList(app), start.warn ? note(start.warn, true) : null, field('Customer', who),
    field({ time: 'What you did', cost: 'What you bought', trip: 'Where to and why' }[kind], text(e.what, (v) => { e.what = v; }, { placeholder: { time: 'Site visit', cost: 'Paint and brushes', trip: 'Office to site and back' }[kind], maxlength: 500, 'data-k': 'what' })),
    el('div', { class: 'grid2' }, kind === 'time' ? field('How long', text(typed, (v) => { typed = v; total(); }, { placeholder: '1:30', 'data-k': 'long' }), '', '1:30, 1.5 or 90 min') : null,
      kind === 'trip' ? field('How far', el('span', { class: 'pair' }, number(e.distance, (v) => { e.distance = v; total(); }, { 'data-k': 'far' }), pick([['mi', 'miles'], ['km', 'km']], e.unit, (v) => { e.unit = v; priceField.querySelector('.field-name').textContent = priceName + (v === 'km' ? 'km' : 'mile'); }, { 'aria-label': 'Miles or kilometres' }))) : null,
      priceField, field('Currency', pick(CURRENCIES.map((c) => [c.code, c.code + '  ' + c.sign.trim()]), e.currency, (v) => { e.currency = v; total(); })), field('Date', text(e.date, (v) => { e.date = v; }, { type: 'date' }))),
    tick('Charge the customer for this', e.bill, (v) => { e.bill = v; }), sum, said],
  { foot: (close) => [isNew ? button('Cancel', close) : button('Delete', async () => { const was = await app.lib.remove('entries', e.id); close(); after(); toast('Deleted.', { action: 'Undo', run: () => app.lib.put('entries', was).then(app.refresh) }); }, { kind: 'quiet', ic: 'bin' }), button('Save', async () => {
    const minutes = kind === 'time' ? minutesFrom(typed) : 0;
    const why = !e.date ? 'Pick a date.' : kind === 'time' && !minutes ? 'How long was it? Type 1:30, 1.5 or 90 min.' : kind === 'trip' && !e.distance ? 'How far was it?' : kind === 'cost' && !e.rate ? 'What did it cost?' : '';
    if (why) { said.replaceChildren(note(why, true)); return; }
    const saved = await app.lib.put('entries', { ...e, minutes });
    if (!saved) { said.replaceChildren(note('That didn’t save. Check the date.', true)); return; }
    if (start.fromTimer) await app.lib.setMeta('timer', null);
    close(); after(); toast('Saved.');
  }, { kind: 'main' })] });
}
export const startTimer = async (app, from = {}) => { await app.lib.setMeta('timer', { start: Date.now(), client: from.client || '', what: from.what || '' }); };
export function stopTimer(app) {
  const t = cleanTimer(app.lib.meta.timer); if (!t) return;
  const ran = ranFor(t), minutes = Math.max(1, Math.round(ran)), d = new Date(t.start), p = (n) => String(n).padStart(2, '0');
  entrySheet(app, { kind: 'time', client: t.client, what: t.what, minutes: Math.min(minutes, 59999), date: d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()), fromTimer: true, warn: ran > 12 * 60 ? 'It ran for ' + Math.round(ran / 60) + ' hours. If you forgot to stop it, type the real time.' : '' });
}

// Pick what goes on it, then it opens in the maker as a draft.
function invoiceSheet(app, group) {
  const picked = new Set(group.entries.map((e) => e.id)), prefs = app.lib.meta.prefs || {}, said = el('div', {}), sum = el('div', { class: 'sum sum-strong' });
  let step = STEPS.some(([id]) => id === prefs.workStep) ? prefs.workStep : '0', join = !!prefs.workJoin;
  const chosen = () => group.entries.filter((e) => picked.has(e.id)), hasTime = group.entries.some((e) => e.kind === 'time');
  const total = () => sum.replaceChildren(el('span', {}, 'Comes to, before tax'), el('span', {}, money(app, chosen().reduce((n, e) => n + worth(e, Number(step)), 0), group.currency)));
  total();
  sheet('Invoice for ' + (group.client || 'no customer yet'), [el('div', { class: 'ticks ticks-one' }, group.entries.map((e) => tick(formatDate(e.date, 'short') + ', ' + (e.what || brief(e)) + ', ' + money(app, worth(e), e.currency), true, (on) => { if (on) picked.add(e.id); else picked.delete(e.id); total(); }))),
    hasTime ? field('Round each time', pick(STEPS, step, (v) => { step = v; total(); }, { 'data-k': 'step' })) : null, tick('Add up the same work into one line', join, (v) => { join = v; }), sum, said],
  { foot: (close) => [button('Cancel', close), button('Make the invoice', async () => {
    const list = chosen(); if (!list.length) { said.replaceChildren(note('Tick at least one.', true)); return; }
    if (list.length > 500) { said.replaceChildren(note('Up to 500 lines on one invoice. Untick some, or add up the same work.', true)); if (!join) return; }
    const known = [...app.lib.clients.values()].find((c) => c.name.toLowerCase() === group.client.toLowerCase()), inv = freshInvoice(app, 'invoice');
    inv.to = { ...inv.to, ...(known ? { name: known.name, address: known.address, email: known.email, phone: known.phone, taxId: known.taxId } : { name: group.client }) };
    inv.currency = group.currency; inv.settings.showUnit = true; inv.settings.showDetails = true;
    inv.lines = linesFrom(list, { step: Number(step), join, dates: inv.settings.dates, language: inv.settings.language });
    const doc = await app.lib.saveDoc({ id: '', invoice: normalize(inv, app.today()), state: 'draft', made: Date.now() });
    for (const e of list) await app.lib.put('entries', { ...e, invoiced: doc.id });
    await app.lib.setPrefs({ workStep: step, workJoin: join });
    close(); app.go('edit/' + doc.id); toast('Filled in. Check it, then send it.');
  }, { kind: 'main' })] });
}
// For the maker: what this customer has not been billed for yet, put on the invoice that is open.
export const waitingFor = (app, client, currency) => client.trim() ? toBill(app.lib.entries.values(), app.lib.docs, client, currency) : [];

export function workScreen(app) {
  const { lib } = app, all = [...lib.entries.values()], waiting = toBill(all, lib.docs), groups = groupWork(waiting), done = all.filter((e) => e.bill && isBilled(e, lib.docs)), own = all.filter((e) => !e.bill), newest = (a, b) => b.date.localeCompare(a.date) || b.added - a.added;
  let timer = cleanTimer(lib.meta.timer), ticking = 0, saving = 0;
  const row = (e, more = null) => el('div', { class: 'line-row' }, el('button', { type: 'button', class: 'line-link', onclick: () => entrySheet(app, e) }, icon(ICONS[e.kind]), el('span', { class: 'line-main' }, el('strong', {}, e.what || WORK_KINDS.find(([k]) => k === e.kind)[1]), el('small', {}, formatDate(e.date, 'short') + ', ' + brief(e, app.numbers()))), el('span', { class: 'line-side' }, el('strong', { class: 'amount' }, money(app, worth(e), e.currency)))), more || (e.kind === 'time' && !timer ? button('', async () => { await startTimer(app, e); app.refresh(); }, { ic: 'repeat', kind: 'quiet', aria: 'Start a timer for ' + (e.what || 'this') + ' again', tip: 'Start a timer for this again' }) : null));
  const face = el('strong', { class: 'timer-face', role: 'timer' }), show = () => { if (!timer) return; const s = Math.floor(ranFor(timer) * 60); face.textContent = Math.floor(s / 3600) + ':' + String(Math.floor(s / 60) % 60).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); };
  // What is typed beside a running timer is kept with it, a moment after the last key.
  const keep = () => { clearTimeout(saving); saving = setTimeout(() => { saving = 0; lib.setMeta('timer', timer); }, 400); }, flush = async () => { if (saving) { clearTimeout(saving); saving = 0; await lib.setMeta('timer', timer); } };
  const timerCard = timer ? el('section', { class: 'card timer' }, el('div', { class: 'timer-top' }, icon('clock'), face, button('Stop', async () => { await flush(); stopTimer(app); }, { kind: 'main', ic: 'stop' })), clientsList(app), el('div', { class: 'grid2' }, field('Customer', text(timer.client, (v) => { timer.client = v; keep(); }, { list: 'work-clients', placeholder: 'Customer or company', k: 't.client' })), field('What you are doing', text(timer.what, (v) => { timer.what = v; keep(); }, { placeholder: 'Site visit', k: 't.what' }))),
    el('div', { class: 'row' }, button('Throw it away', async () => { const was = timer; clearTimeout(saving); saving = 0; await lib.setMeta('timer', null); app.refresh(); toast('The timer is gone.', { action: 'Undo', run: () => lib.setMeta('timer', was).then(app.refresh) }); }, { kind: 'quiet' })), note('It keeps counting when you close this page.')) : null;
  show(); if (timer) ticking = setInterval(show, 1000);
  const adds = el('div', { class: 'row' }, !timer ? button('Start a timer', async () => { await startTimer(app); app.refresh(); }, { kind: 'main', ic: 'clock' }) : null, button('Add time', () => entrySheet(app, { kind: 'time' }), { ic: 'plus' }), button('Add a cost', () => entrySheet(app, { kind: 'cost' }), { ic: 'money' }), button('Add a trip', () => entrySheet(app, { kind: 'trip' }), { ic: 'link' }));
  const save = async () => { const { writeStyledXlsx } = await import('./sheet-write.js'); download(await writeStyledXlsx({ ...workSheet([...all].sort((a, b) => a.date.localeCompare(b.date) || a.added - b.added), lib.docs), dates: lib.meta.business?.settings?.dates || 'iso' }), 'time-and-costs-' + app.iso() + '.xlsx'); toast('Saved. Look in your downloads.'); };
  const fold = (title, list, make) => list.length ? el('details', { class: 'card fold' }, el('summary', {}, el('span', { class: 'fold-name' }, title), el('span', { class: 'fold-brief' }, String(list.length)), icon('down', 'fold-arrow')), el('div', { class: 'fold-body' }, el('div', { class: 'card-list' }, [...list].sort(newest).slice(0, 200).map(make)))) : null;
  const node = [app.top('Time and costs', { back: 'home', actions: all.length ? [button('', () => menu('Time and costs', [['sheet', 'Save it all to Excel', save, { note: 'A time sheet and a mileage log' }]]), { ic: 'more', kind: 'quiet', aria: 'More' })] : [] }), timerCard, adds,
    ...groups.map((g) => section(g.client || 'No customer yet', el('div', { class: 'card' }, el('div', { class: 'card-list' }, g.entries.map((e) => row(e))), el('div', { class: 'sum sum-strong' }, el('span', {}, 'To bill'), el('span', {}, money(app, g.total, g.currency))), el('div', { class: 'row' }, button('Make an invoice', () => invoiceSheet(app, g), { kind: groups[0] === g && !timer ? 'main' : 'plain', ic: 'invoice' }))))),
    !waiting.length ? el('section', { class: 'card' }, empty('clock', all.length ? 'Everything is billed' : 'Nothing here yet', 'Note your hours, what you spent and how far you drove. They wait here for each customer until you make the invoice.')) : null,
    fold('Already billed', done, (e) => row(e, button('', () => menu(e.what || 'This one', [['invoice', 'Open its invoice', () => app.go('edit/' + e.invoiced)], ['undo', 'Bill it again', async () => { await lib.put('entries', { ...e, invoiced: '' }); app.refresh(); toast('Back in the list to bill.'); }, { note: 'It is not taken off the invoice it is on' }]]), { ic: 'more', kind: 'quiet', aria: 'More for ' + (e.what || 'this one') }))),
    fold('Not for billing', own, (e) => row(e))];
  return { node, title: 'Time and costs', leave: async () => { clearInterval(ticking); await flush(); } };
}
