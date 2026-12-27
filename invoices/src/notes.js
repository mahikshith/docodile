// My notes: words, photos and files for yourself, on an invoice, a bill, a customer or on their own.
// The same card and the same sheet everywhere. What a note is lives in note-book.js.
import { el, icon, button, field, text, sheet, toast, empty, filePicker, disc } from './kit.js';
import { cleanNote, notesAt, newest, lineOf, isPicture, MAX_FILES, MAX_FILE, MAX_WORDS } from './note-book.js';
import { makeId } from './library.js';
import { list, section, shortDate, titleFor, nameOf } from './doc-bits.js';
import { photoFrom } from './pictures.js';
import { download } from './save.js';
import { become } from './move.js';

export const aboutDoc = (doc) => [titleFor(doc), doc.invoice.to.name.trim()].filter(Boolean).join(', ');
export const aboutBill = (b) => [b.fields.seller || b.file || 'A bill', b.fields.number].filter(Boolean).join(', ');
// Where a note's subject is now: { name, to }. A deleted one keeps the name it had.
function placeOf(app, n) {
  const [kind, id] = [n.at.slice(0, n.at.indexOf(':')), n.at.slice(n.at.indexOf(':') + 1)];
  if (kind === 'doc' && app.lib.docs.has(id)) return { name: aboutDoc(app.lib.docs.get(id)), to: 'edit/' + id };
  if (kind === 'bill' && app.lib.bills.has(id)) return { name: aboutBill(app.lib.bills.get(id)), to: 'bills/' + id };
  if (kind === 'who') return { name: id, to: 'customer/' + encodeURIComponent(id) };
  return { name: n.about, to: '' };
}
const asData = (file) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(r.error); r.readAsDataURL(file); });
const looksLikePicture = (file) => /^image\/(?!svg)/.test(file.type) || /\.(heic|heif|jpe?g|png|webp)$/i.test(file.name);
async function attach(file) {
  if (looksLikePicture(file)) return { name: file.name || 'Photo', data: (await photoFrom(file)).data };
  if (file.size > MAX_FILE) throw new Error('A file can be up to ' + MAX_FILE / 1e6 + ' MB.');
  if (!file.size) throw new Error('That file is empty.');
  return { name: file.name || 'file', data: (await asData(file)).replace(/^data:;/, 'data:application/octet-stream;') };
}
async function seeFile(f, small) {
  if (!isPicture(f)) { download(blobFrom(f.data), f.name); return; }
  const big = el('img', { class: 'seen', src: f.data, alt: f.name }), was = [[() => small, 'page']], is = [[() => big, 'page']];
  await big.decode().catch(() => {});
  become(() => sheet(f.name, big, { wide: true, still: true, leave: (shut) => become(shut, is, was) }), was, is);
}
// A data address back into a file, without asking the network for it.
const blobFrom = (data) => { const [head, body] = data.split(',', 2), raw = atob(body), bytes = new Uint8Array(raw.length); for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i); return new Blob([bytes], { type: head.slice(5).replace(/;base64$/, '') }); };
const tile = (f, ...more) => { const pic = isPicture(f), node = el('button', { type: 'button', class: 'clip' + (pic ? ' clip-pic' : ''), 'aria-label': (pic ? 'See ' : 'Save ') + f.name, title: f.name, onclick: (e) => { e.stopPropagation(); seeFile(f, node); } }, pic ? el('img', { src: f.data, alt: '' }) : [icon('pdf'), el('span', {}, f.name)]); return more.length ? el('span', { class: 'clip-box' }, node, more) : node; };

// Write or change one. It is saved when the sheet closes, however it is closed, so nothing typed is lost.
export function noteSheet(app, start, after = app.refresh) {
  const was = start.id ? app.lib.notes.get(start.id) : null, n = { id: makeId('n'), at: '', about: '', words: '', on: '', done: false, made: Date.now(), ...start, files: [...(start.files || [])] }, before = JSON.stringify(n);
  let gone = false, busy = 0;
  const said = el('div', { role: 'status' }), clips = el('div', { class: 'clips' });
  const draw = () => clips.replaceChildren(...n.files.map((f, i) => tile(f, button('', () => { n.files.splice(i, 1); draw(); }, { ic: 'close', cls: 'clip-off', aria: 'Take off ' + f.name }))));
  const add = async (files) => {
    const room = MAX_FILES - n.files.length, wrong = []; busy++;
    for (const f of files.slice(0, room)) { try { n.files.push(await attach(f)); draw(); } catch (error) { wrong.push(error.message); } }
    busy--;
    if (files.length > room) wrong.push('Up to ' + MAX_FILES + ' on one note.');
    if (wrong.length) toast(wrong[0], { bad: true });
    if (gone === 'closed') store();
  };
  const store = async () => {
    if (busy) return;
    if (JSON.stringify(n) === before) return;
    const good = cleanNote(n);
    if (good) await app.lib.put('notes', n); else if (was) await app.lib.remove('notes', n.id); else return;
    after();
    if (!good) toast('Note deleted.', { action: 'Undo', run: () => app.lib.put('notes', was).then(after) });
  };
  const chooser = filePicker('', add, { multiple: true }), camera = filePicker('image/*', add, { capture: true }), touch = matchMedia('(pointer: coarse)').matches;
  const box = text(n.words, (v) => { n.words = v; }, { rows: 5, maxlength: MAX_WORDS, placeholder: 'Agreed a discount on the next job…', k: 'note', 'aria-label': 'Note' });
  // A note on its own can be put with a customer.
  const names = [...new Set([...[...app.lib.clients.values()].map((c) => c.name), ...app.lib.list().map((d) => d.invoice.to.name.trim())])].filter(Boolean).sort((a, b) => a.localeCompare(b));
  const free = !n.at || n.at.startsWith('who:') && start.free, who = free ? field('Customer', text(n.at.slice(4), (v) => { n.at = v.trim() ? 'who:' + v.trim() : ''; n.about = v.trim(); }, { list: 'note-who', placeholder: 'If it is about one', maxlength: 200 })) : null;
  draw(); delete n.free;
  sheet(was ? 'Note' : 'New note', [el('label', { class: 'field' }, box), clips, chooser, camera, el('div', { class: 'row' }, touch ? button('Take a photo', () => camera.click(), { ic: 'camera' }) : null, button(touch ? 'Attach' : 'Attach a photo or file', () => chooser.click(), { ic: 'link' })),
    who, who ? el('datalist', { id: 'note-who' }, names.map((value) => el('option', { value }))) : null,
    field('Remind me on', text(n.on, (v) => { n.on = v; n.done = false; }, { type: 'date' })), el('p', { class: 'soft private' }, icon('lock'), n.at.startsWith('bill:') ? 'Only you see this. In Excel it gets its own column, which you can switch off.' : 'Only you see this. It is never printed or sent.'), said],
  { foot: (close) => [was ? button('Delete', async () => { gone = true; close(); await app.lib.remove('notes', n.id); after(); toast('Note deleted.', { action: 'Undo', run: () => app.lib.put('notes', was).then(after) }); }, { kind: 'quiet', ic: 'bin' }) : null, button('Done', close, { kind: 'main' })], onClose: () => { if (gone) return; gone = 'closed'; store(); } });
  if (!was) box.focus();
}
const settle = async (app, n, after) => { await app.lib.put('notes', { ...n, done: !n.done }); after(); if (!n.done) toast('Done.', { action: 'Undo', run: () => app.lib.put('notes', n).then(after) }); };

function row(app, n, { where = true, after }) {
  const at = where ? placeOf(app, n) : null, today = app.iso(), day = n.on && !n.done ? (n.on < today ? 'since ' : '') + (n.on === today ? 'today' : shortDate(n.on, today)) : '';
  return el('article', { class: 'noted' }, el('button', { type: 'button', class: 'noted-open', onclick: () => noteSheet(app, { ...n, free: true }, after) }, el('span', { class: 'noted-words' }, n.words.trim() || lineOf(n)), el('small', {}, shortDate(new Date(n.made).toLocaleDateString('sv'), today), day ? el('span', { class: 'noted-day' + (n.on <= today ? ' is-late' : '') }, icon('bell'), day) : null)),
    n.files.length ? el('div', { class: 'clips' }, n.files.map((f) => tile(f))) : null, at?.name ? at.to ? el('a', { class: 'noted-at', href: '#' + at.to }, at.name, icon('next')) : el('p', { class: 'noted-at' }, at.name) : null);
}
// The notes about one thing, with the button to add another. ready() may first save what they hang on; it gives { at, about }.
export function notesPart(app, places, ready, { title = 'My notes', where = false, after = null } = {}) {
  const node = el('div', { class: 'notes' });
  const draw = () => {
    const all = notesAt(app.lib.notes.values(), ...places());
    node.replaceChildren(...all.map((n) => row(app, n, { where: where && n.at !== places()[0], after: again })), el('div', { class: 'row' }, button('Add a note', async () => { const to = await ready(); if (to) noteSheet(app, to, again); }, { ic: 'plus', kind: all.length ? 'quiet' : 'plain' }), all.length ? null : el('span', { class: 'soft private' }, icon('lock'), 'Only you see these.')));
  };
  const again = () => { draw(); after?.(); };
  draw();
  return title ? section(title, el('div', { class: 'card' }, node)) : node;
}
// A small mark in a list on anything that has a note.
export const noteMark = (app, at) => { for (const n of app.lib.notes.values()) if (n.at === at) return el('span', { class: 'has-note', role: 'img', 'aria-label': 'Has a note' }, icon('note')); return null; };
export const noteRow = (app, n) => el('div', { class: 'todo' }, disc('note', 'is-sent'), el('button', { type: 'button', class: 'todo-words todo-open', onclick: () => noteSheet(app, { ...n, free: true }) }, el('strong', {}, lineOf(n)), el('small', {}, [placeOf(app, n).name, n.on === app.iso() ? 'today' : 'since ' + shortDate(n.on, app.iso())].filter(Boolean).join(', '))), button('Done', () => settle(app, n, app.refresh), { cls: 'btn-small' }));

export function notesScreen(app) {
  const all = newest(app.lib.notes.values()), rows = el('div', {}), fold = (s) => String(s).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase(), add = () => noteSheet(app, { free: true });
  let find = '', shown = 60;
  const draw = () => {
    const words = fold(find).split(/\s+/).filter(Boolean), got = all.filter((n) => { const t = fold([n.words, placeOf(app, n).name, ...n.files.map((f) => f.name)].join(' ')); return words.every((w) => t.includes(w)); });
    rows.replaceChildren(...(got.length ? [list(got.slice(0, shown).map((n) => row(app, n, { after: app.refresh }))), got.length > shown ? button('Show more', () => { shown += 200; draw(); }, { kind: 'quiet' }) : null].filter(Boolean) : [find ? empty('look', 'Nothing matches', 'Try another word.') : empty('rest', 'No notes yet', 'What was agreed, a photo of the site, a file you’ll need again. Only you see them.')]));
  };
  draw();
  return { node: [app.top('Notes', { back: 'home' }), all.length ? el('label', { class: 'search' }, icon('search'), el('input', { type: 'search', placeholder: 'Words, customer or file', 'aria-label': 'Search notes', oninput: (e) => { find = e.target.value; shown = 60; draw(); } })) : null, rows, el('div', { class: 'dock dock-end' }, button('Add a note', add, { kind: 'main', ic: 'plus' }))], title: 'Notes' };
}
