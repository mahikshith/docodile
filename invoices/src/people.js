// Customers: their details, what each owes, and a statement to send them.
import { el, icon, button, field, text, sheet, menu, ask, toast, empty, pick, note, disc, initials, tile, room } from './kit.js';
import * as libs from './libs.js';
import { docRow, list, section, money } from './doc-bits.js';
import { emailPanel } from './send.js';
import { agedOwed, statementFor } from './library.js';
import { formatDate, emptyInvoice, normalize, addDays } from './invoice-model.js';
import { statementDoc, statementSheet } from './formats.js';
import { fold } from './books.js';
import { download, safeName, saved } from './save.js';
import { link } from './home.js';
import { sheetPicker, fromSheet } from './sheet-import.js';
import { habitOf, habitWords } from './pay-habit.js';
import { notesPart } from './notes.js';

// Saved customers and everyone an invoice was ever made for.
export function everyone(app) {
  const by = new Map([...app.lib.clients.values()].map((c) => [c.name.trim(), { name: c.name.trim(), saved: c, docs: [] }]));
  for (const d of app.lib.docs.values()) { const name = d.invoice.to.name.trim(); if (!name) continue; if (!by.has(name)) by.set(name, { name, saved: null, docs: [] }); by.get(name).docs.push(d); }
  return [...by.values()].sort((a, b) => a.name.localeCompare(b.name));
}
function edit(app, was, after) {
  const c = { name: '', address: '', email: '', phone: '', taxId: '', note: '', ...(was || {}) }, problem = el('div', {});
  sheet(was ? 'Customer details' : 'New customer', [field('Name', text(c.name, (v) => { c.name = v; })), field('Address', text(c.address, (v) => { c.address = v; }, { rows: 3 })), el('div', { class: 'grid2' }, field('Email', text(c.email, (v) => { c.email = v; }, { type: 'email' })), field('Phone', text(c.phone, (v) => { c.phone = v; }, { type: 'tel' }))), field('Tax ID', text(c.taxId, (v) => { c.taxId = v; })), c.note ? field('A note for yourself', text(c.note, (v) => { c.note = v; }, { rows: 1 })) : null, problem],
    { foot: (close) => [button('Cancel', close), button('Save', async () => {
      if (!c.name.trim()) { problem.replaceChildren(note('A customer needs a name.', true)); return; }
      const clash = [...app.lib.clients.values()].find((x) => x.name.trim() === c.name.trim() && x.id !== c.id);
      if (clash) { problem.replaceChildren(note('You already have a customer with that name.', true)); return; }
      const saved = await app.lib.put('clients', { ...c, name: c.name.trim() });
      // Drafts still carry the old name: they follow. What was sent stays as it was sent.
      if (was?.name && was.name !== saved.name) for (const d of app.lib.docs.values()) if (d.state === 'draft' && d.invoice.to.name === was.name) await app.lib.saveDoc({ ...d, invoice: { ...d.invoice, to: { ...d.invoice.to, name: saved.name } } });
      if (was?.name && was.name !== saved.name) for (const n of app.lib.notes.values()) if (n.at === 'who:' + was.name.trim()) await app.lib.put('notes', { ...n, at: 'who:' + saved.name, about: saved.name });
      close(); toast('Saved.'); after(saved);
    }, { kind: 'main' })] });
}
export function customersScreen(app) {
  const all = everyone(app), owed = agedOwed([...app.lib.docs.values()], app.iso()), rows = el('div', { class: 'rows' }), picker = sheetPicker(app);
  let find = '';
  const draw = () => { const words = fold(find).split(/\s+/).filter(Boolean), got = all.filter((c) => words.every((w) => fold([c.name, c.saved?.email, c.saved?.address, c.saved?.note].join(' ')).includes(w)));
    rows.replaceChildren(got.length ? list(got.slice(0, 500).map((c) => { const due = owed.filter((o) => o.name === c.name), late = due.some((o) => o.total > o.current); return el('a', { class: 'line-row', href: '#customer/' + encodeURIComponent(c.name) }, disc('', due.length ? late ? 'is-overdue' : 'is-sent' : '', initials(c.name)), el('span', { class: 'line-main' }, el('strong', {}, c.name), el('small', {}, c.docs.length ? c.docs.length + ' in all' : c.saved?.email || 'Nothing sent yet')), el('span', { class: 'line-side' }, due.length ? [el('strong', { class: 'amount' }, money(app, due[0].total, due[0].currency)), late ? el('small', { class: 'is-late' }, 'Late') : null] : c.docs.some((d) => d.state !== 'draft' && d.invoice.kind === 'invoice') ? el('small', {}, 'Paid up') : null)); }))
      : empty(find ? 'look' : 'rest', find ? 'Nobody matches' : 'No customers yet', find ? '' : 'Anyone you invoice lands here by itself.', button('Add a customer', () => edit(app, null, () => app.refresh()), { kind: 'main', ic: 'plus' }))); };
  draw();
  return { node: [app.top('Customers', {}), el('div', { class: 'half' }, all.length ? el('label', { class: 'search' }, icon('search'), el('input', { type: 'search', placeholder: 'Search', 'aria-label': 'Search customers', oninput: (e) => { find = e.target.value; draw(); } })) : null, rows, picker), room(tile('invoice', 'New invoice', '#new/invoice'), tile('sheet', 'Excel to invoices', () => fromSheet(picker)), tile('chart', 'Who owes you', '#reports'), tile('note', 'Notes', '#notes')), all.length ? el('div', { class: 'dock dock-end' }, button('Add a customer', () => edit(app, null, () => app.refresh()), { kind: 'main', ic: 'plus' })) : null], title: 'Customers' };
}
export function customerScreen(app, name) {
  const who = everyone(app).find((c) => c.name === name);
  if (!who) { app.go('customers'); return null; }
  const { lib } = app, docs = [...who.docs].sort((a, b) => b.invoice.date.localeCompare(a.invoice.date)), codes = [...new Set(docs.map((d) => d.invoice.currency))], c = who.saved || docs[0]?.invoice.to || {}, today = app.iso(), account = el('div', {});
  let code = codes[0] || '', from = '';
  const st = () => statementFor(docs, name, code, today, from), look = () => normalize({ ...emptyInvoice(app.today()), ...(lib.meta.business || {}) }), file = (ext) => safeName('Statement ' + name + ' ' + today) + '.' + ext;
  const as = { pdf: async () => (await import('./pdf-write.js')).toPdf(statementDoc(st(), lib.meta.business, look(), today), libs), docx: async () => (await import('./docx-write.js')).toDocx(statementDoc(st(), lib.meta.business, look(), today)), xlsx: async () => (await import('./sheet-write.js')).writeStyledXlsx(statementSheet(st())) };
  const save = async (ext) => { try { download(await as[ext](), file(ext)); saved(); } catch (error) { toast('That didn’t work: ' + error.message, { bad: true }); } };
  function drawAccount() {
    const s = st();
    account.replaceChildren(section('Statement', el('div', { class: 'card' }, el('div', { class: 'grid2' }, codes.length > 1 ? field('Currency', pick(codes.map((x) => [x, x]), code, (v) => { code = v; drawAccount(); })) : null, field('From', pick([['', 'The beginning'], [addDays(today, -30), 'Last 30 days'], [addDays(today, -90), 'Last 3 months'], [today.slice(0, 4) + '-01-01', 'This year']], from, (v) => { from = v; drawAccount(); }))),
      s.rows.length || s.opening ? el('div', { class: 'statement' }, s.opening ? el('div', { class: 'st-row' }, el('span', {}, 'Brought forward'), el('span', {}), el('strong', {}, money(app, s.opening, code))) : null, s.rows.slice(-40).map((r) => el('div', { class: 'st-row' }, el('span', {}, el('strong', {}, r.what.replace(/^Invoice /, '')), el('small', {}, formatDate(r.date, 'short'))), el('span', { class: r.credit ? 'st-in' : '' }, r.credit ? money(app, -r.credit, code) : money(app, r.charge, code)), el('strong', {}, money(app, r.balance, code)))), el('div', { class: 'sum sum-strong' }, el('span', {}, s.balance < 0 ? 'In credit' : 'Balance due'), el('span', {}, money(app, Math.abs(s.balance), code)))) : el('p', { class: 'soft' }, 'Nothing sent in this time.'),
      s.rows.length || s.opening ? el('div', { class: 'row' }, button('PDF', () => save('pdf'), { ic: 'pdf' }), button('Word', () => save('docx'), { ic: 'word' }), button('Excel', () => save('xlsx'), { ic: 'sheet' }), button('Email it', () => { const me = lib.meta.business?.from?.name?.trim() || ''; emailPanel(app, { words: { to: c.email || '', subject: 'Statement' + (me ? ' from ' + me : ''), body: 'Hello ' + name + ',\n\nPlease find attached your statement. ' + (s.balance > 0 ? 'The balance due is ' + money(app, s.balance, code) + '.' : 'Nothing is due.') + '\n\nThank you' + (me ? ',\n' + me : '') }, make: async () => ({ data: await as.pdf(), name: file('pdf') }) }); }, { ic: 'mail', kind: 'quiet' })) : null)));
  }
  if (docs.length) drawAccount();
  const habit = habitWords(habitOf(lib.docs.values(), name)), details = [habit && el('strong', {}, habit), c.email, c.phone, String(c.address || '').replace(/\n/g, ', '), c.taxId, c.note].filter(Boolean);
  const more = !who.saved ? null : button('', () => menu(name, [who.saved && ['bin', 'Forget this customer', async () => { if (!await ask('Forget this customer?', 'Their saved details go. Invoices you made for them stay.', 'Forget', { danger: true })) return; const was = who.saved; await lib.remove('clients', was.id); app.go('customers'); toast('Forgotten.', { action: 'Undo', run: () => lib.put('clients', was).then(app.refresh) }); }, { danger: true }]]), { ic: 'more', kind: 'quiet', aria: 'More' });
  return { node: [app.top(name, { back: 'customers', actions: [more] }), el('div', { class: 'card' }, details.length ? details.map((d) => el('p', { class: 'soft' }, d)) : el('p', { class: 'soft' }, 'No address or email yet.'), el('div', { class: 'row' }, button('New invoice', () => { app.newWith = { to: { name, address: c.address || '', email: c.email || '', phone: c.phone || '', taxId: c.taxId || '' } }; app.go('new/invoice'); }, { kind: 'main', ic: 'plus' }), button('Edit', () => edit(app, who.saved || { ...c, id: undefined, name }, (s) => app.go('customer/' + encodeURIComponent(s.name))), { ic: 'pencil', kind: 'quiet' }))), docs.length ? section('Invoices', list(docs.slice(0, 30).map((d) => docRow(app, d, { theirs: true })))) : null,
    notesPart(app, () => ['who:' + name, ...docs.map((d) => 'doc:' + d.id)], () => ({ at: 'who:' + name, about: name }), { where: true }), account], title: 'Customer' };
}
