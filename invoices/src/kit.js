// The app's small set of parts: elements, icons, buttons, form fields, sheets
// that slide up, and the messages at the bottom. No screen logic lives here.
import { typedNumber } from './invoice-model.js';
import { croc, bite } from './croc.js';

const NS = 'http://www.w3.org/2000/svg';
export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export function el(tag, attrs = {}, ...kids) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs || {})) {
    if (value === null || value === undefined || value === false) continue;
    if (key === 'class') node.className = value;
    else if (key.startsWith('on') && typeof value === 'function') node.addEventListener(key.slice(2), value);
    else if (key === 'data') Object.assign(node.dataset, value);
    else node.setAttribute(key, value === true ? '' : value);
  }
  node.append(...kids.flat(3).filter((k) => k !== null && k !== undefined && k !== false));
  return node;
}

// Line icons on a 24 grid, round ends, one stroke width.
const ICONS = {
  help: 'M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17zM9.6 9.7a2.4 2.4 0 1 1 3.6 2.1c-.8.5-1.2 1-1.2 1.9M12 16.6v.1', home: 'M4 11 12 4l8 7v8a1 1 0 0 1-1 1h-4v-5h-6v5H5a1 1 0 0 1-1-1z', invoice: 'M6 3.5h12v17l-3-2-3 2-3-2-3 2zM9.5 8.5h5M9.5 12h5', people: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20c0-3.5 2.9-5.5 6.5-5.5s6.5 2 6.5 5.5M16 4.3a3.5 3.5 0 0 1 0 6.4M18 14.9c2.2.7 3.5 2.4 3.5 5.1',
  spark: 'M12 3.5c.7 4.6 2.9 6.8 7.5 7.5-4.6.7-6.8 2.9-7.5 7.5-.7-4.6-2.9-6.8-7.5-7.5 4.6-.7 6.8-2.9 7.5-7.5zM19 17v4M17 19h4',
  bill: 'M4.5 13v5a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-5h-4.2l-1.3 2.2h-4L8.7 13zM4.5 13l2.2-7.6A2 2 0 0 1 8.6 4h6.8a2 2 0 0 1 1.9 1.4L19.5 13',
  chart: 'M5 20v-8M12 20V4M19 20v-5', gear: 'M4 7.5h8.5M17.5 7.5H20M4 16.5h2.5M11.5 16.5H20M15 10a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM9 19a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z', plus: 'M12 5v14M5 12h14', camera: 'M4 8.5A1.5 1.5 0 0 1 5.5 7H8l1.5-2.5h5L16 7h2.5A1.5 1.5 0 0 1 20 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17.5zM12 16a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4z',
  sent: 'M20.5 3.5 3.5 10l7 3.5 3.5 7zM10.5 13.5l4-4', clock: 'M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17zM12 7.5V12l3 2', check: 'm5 12.5 4.5 4.5L19 7.5', half: 'M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17zM12 3.5v17M12 8h5.5M12 12h8M12 16h5.5', pencil: 'M4 20l1-4.5L16 4.5l3.5 3.5L8.5 19zM13.5 7l3.5 3.5', close: 'M6 6l12 12M18 6 6 18', more: 'M5.5 12h.01M12 12h.01M18.5 12h.01',
  grip: 'M5 9h14M5 15h14', down: 'm6 9.5 6 6 6-6', up: 'm6 14.5 6-6 6 6', back: 'M19 12H5M11 6l-6 6 6 6', next: 'm9.5 6 6 6-6 6', save: 'M12 4v11M7 10.5l5 5 5-5M5 20h14', upload: 'M12 16V5M7 9.5l5-5 5 5M5 20h14', word: 'M6 3.5h8l4.5 4.5v12.5H6zM14 3.5V8h4.5M9 12.5l1.2 5 1.8-4 1.8 4 1.2-5', print: 'M7 9V4h10v5M7 17H4.5V9h15v8H17M7 14h10v6H7z', pdf: 'M6 3.5h8l4.5 4.5v12.5H6zM14 3.5V8h4.5M9 13h6M9 16.5h4', sheet: 'M4.5 5h15v14h-15zM4.5 10h15M4.5 14.5h15M10 10v9',
  search: 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM15.5 15.5 20 20', bin: 'M5 7h14M9.5 7V4.5h5V7M7 7l1 13h8l1-13M10.5 11v5.5M13.5 11v5.5', copy: 'M8.5 8.5h11v11h-11zM15.5 8.5v-4h-11v11h4', mail: 'M4 6h16v12.5H4zM4 7l8 6 8-6', share: 'M12 15V4M8 7.5 12 3.5l4 4M6 11.5v8h12v-8', repeat: 'M5 11V9.5A2.5 2.5 0 0 1 7.5 7H19M16 4l3 3-3 3M19 13v1.5a2.5 2.5 0 0 1-2.5 2.5H5M8 20l-3-3 3-3', bell: 'M6.5 16V11a5.5 5.5 0 0 1 11 0v5l1.5 2H5zM10 20.5h4',
  text: 'M5 6h14M5 10.5h14M5 15h9M5 19.5h6', eye: 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM12 14.8a2.8 2.8 0 1 0 0-5.6 2.8 2.8 0 0 0 0 5.6z', brush: 'M20 4c-5 1.5-9 5-10.5 8.5l2 2C15 13 18.5 9 20 4zM8.5 13.5C6 13.5 5 15.5 5 17.5c0 1-.5 2-1.5 2.5 4 .8 7-.5 7-4', money: 'M3.5 7h17v10.5h-17zM12 15a2.7 2.7 0 1 0 0-5.4 2.7 2.7 0 0 0 0 5.4zM6.5 12.2h.01M17.5 12.2h.01', alert: 'M12 4 2.8 19.5h18.4zM12 10v4M12 16.8h.01', point: 'M12 3v4M12 17v4M3 12h4M17 12h4M12 14.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
  note: 'M5 4.5h14v9.5l-5.5 5.5H5zM19 14h-5.5v5.5M8.5 9h7M8.5 12.5h4',
  pin: 'M12 20.5c-4-4.2-6-7.3-6-10a6 6 0 0 1 12 0c0 2.7-2 5.8-6 10zM12 12.7a2.2 2.2 0 1 0 0-4.4 2.2 2.2 0 0 0 0 4.4z', link: 'M10 14a4 4 0 0 0 6 .4l3-3a4 4 0 0 0-5.7-5.7l-1.2 1.2M14 10a4 4 0 0 0-6-.4l-3 3a4 4 0 0 0 5.7 5.7l1.2-1.2', lock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3', sun: 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M18.7 5.3l-1.4 1.4M6.7 17.3l-1.4 1.4', moon: 'M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z', scissors: 'M6 8.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM6 20.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM8 7.5 20 17M8 16.5 20 7', stop: 'M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17zM6 6l12 12', undo: 'M8 5 4 9l4 4M4 9h10a5.5 5.5 0 0 1 0 11H9', box: 'M4 8l8-4 8 4v8.5l-8 4-8-4zM4 8l8 4 8-4M12 12v8.5',
};
export function icon(name, cls = '') {
  const svg = document.createElementNS(NS, 'svg'), path = document.createElementNS(NS, 'path');
  svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('class', 'ic ' + cls + (name === 'more' ? ' ic-dots' : '')); svg.setAttribute('aria-hidden', 'true');
  path.setAttribute('d', ICONS[name] || ''); svg.append(path);
  return svg;
}

// kind: main (one per screen), plain, quiet, danger. A button's job can be async: it shows it is busy and can't be pressed twice.
export function button(label, run, { kind = 'plain', ic = '', tip = '', cls = '', aria = '', type = 'button', k = '' } = {}) {
  const node = el('button', { type, class: 'btn btn-' + kind + (label ? '' : ' btn-round') + (cls ? ' ' + cls : ''), title: tip || null, 'aria-label': aria || null, 'data-k': k || null }, ic ? icon(ic) : null, label ? el('span', {}, label) : null);
  if (run) node.addEventListener('click', async (event) => {
    if (node.getAttribute('aria-busy') === 'true') return;
    const job = run(event, node);
    if (!job || typeof job.then !== 'function') return;
    node.setAttribute('aria-busy', 'true');
    try { await job; } finally { node.removeAttribute('aria-busy'); }
  });
  return node;
}

// ---------- Form fields. `k` names a field so the cursor finds it again after the form is drawn anew. ----------
export const field = (label, control, cls = '', hint = '') => el('label', { class: 'field ' + cls }, el('span', { class: 'field-name' }, label), control, hint ? el('span', { class: 'field-hint' }, hint) : null);
export function text(value, set, { rows, k, ...props } = {}) {
  const node = el(rows ? 'textarea' : 'input', { ...(rows ? { rows } : { type: 'text' }), autocomplete: 'off', class: 'input', 'data-k': k || null, ...props });
  node.value = value ?? '';
  const fit = () => { if (!rows || !node.isConnected) return; node.style.height = 'auto'; node.style.height = Math.min(420, node.scrollHeight + 2) + 'px'; };
  node.addEventListener('input', () => { set(node.value, node); fit(); });
  if (rows) requestAnimationFrame(fit);
  return node;
}
// Numbers as people type them anywhere: 1,234.56 or 1.234,56. A minus only counts where it makes sense.
export const number = (value, set, { signed = false, zero = false, ...props } = {}) => text(value || value === 0 && zero ? String(value) : '', (v) => { const n = typedNumber(v) ?? 0; set(signed ? n : Math.abs(n)); }, { inputmode: signed ? 'text' : 'decimal', placeholder: '0', ...props, class: 'input input-num ' + (props.class || '') });
export function pick(options, value, set, { k, ...props } = {}) {
  const node = el('select', { class: 'input', 'data-k': k || null, ...props }, options.map(([v, name]) => el('option', { value: v }, name)));
  node.value = value; node.addEventListener('change', () => set(node.value));
  return node;
}
export function tick(label, value, set, { k } = {}) {
  const box = el('input', { type: 'checkbox', 'data-k': k || null });
  box.checked = !!value; box.addEventListener('change', () => set(box.checked));
  return el('label', { class: 'tick' }, box, el('span', { class: 'tick-box' }, icon('check')), el('span', {}, label));
}
// A row of choices where one is on, drawn as one rounded control. The plate under it slides to the one picked.
export function segments(options, value, set, { label = '', k = '', cls = '' } = {}) {
  const row = el('div', { class: 'seg ' + cls, role: 'radiogroup', 'aria-label': label || null }), plate = el('i', { class: 'seg-plate' }), all = () => [...row.querySelectorAll('.seg-one')];
  const slide = () => { const on = row.querySelector('[aria-checked="true"]'); if (!on?.offsetWidth) return; const first = !plate.style.width; if (first) plate.style.transition = 'none'; plate.style.width = on.offsetWidth + 'px'; plate.style.transform = 'translateX(' + on.offsetLeft + 'px)'; if (first) { plate.getBoundingClientRect(); plate.style.transition = ''; } };
  const paint = (now) => { for (const b of all()) { const on = b.dataset.v === String(now); b.setAttribute('aria-checked', on); b.tabIndex = on ? 0 : -1; } slide(); };
  new ResizeObserver(slide).observe(row);
  row.append(plate, ...options.map(([v, name, ic]) => el('button', { type: 'button', role: 'radio', class: 'seg-one', 'data-v': v, 'data-k': k ? k + ':' + v : null, onclick: () => { paint(v); set(v); } }, ic ? icon(ic) : null, el('span', {}, name))));
  row.addEventListener('keydown', (event) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const list = all(), next = list[(list.indexOf(document.activeElement) + step + list.length) % list.length];
    next.focus(); next.click();
  });
  paint(value); row.paint = paint;
  return row;
}
export function filePicker(accept, onFiles, { multiple = false, capture = false } = {}) {
  const node = el('input', { type: 'file', accept, multiple, capture: capture ? 'environment' : null, hidden: true, tabindex: -1 });
  node.addEventListener('change', () => { const list = [...node.files]; node.value = ''; if (list.length) onFiles(list); });
  return node;
}
export function dropZone(node, onFiles) {
  let depth = 0;
  const has = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
  node.addEventListener('dragenter', (e) => { if (has(e)) { depth++; node.classList.add('drop-on'); } });
  node.addEventListener('dragover', (e) => { if (has(e)) e.preventDefault(); });
  node.addEventListener('dragleave', () => { depth = Math.max(0, depth - 1); if (!depth) node.classList.remove('drop-on'); });
  node.addEventListener('drop', (e) => { if (!has(e)) return; e.preventDefault(); depth = 0; node.classList.remove('drop-on'); const list = [...e.dataTransfer.files]; if (list.length) onFiles(list); });
}

// ---------- Sheets ----------
// A panel that comes up from the bottom on a phone, where it can be pulled down again, and sits in the
// middle on a wide screen. pop: there it opens beside the button that asked for it instead. It is a real
// dialog, so Esc and Android's back button close it and the page behind can't be tabbed into.
// still and leave: for a sheet that something else on the screen turns into, and back again (move.js).
export function sheet(title, body, { foot = null, wide = false, pop = false, still = false, leave = null, onClose = null } = {}) {
  const from = document.activeElement, big = innerWidth >= 700, spot = pop && big && from && from !== document.body && from.id !== 'main' && !from.closest('dialog') ? from.getBoundingClientRect() : null;
  const node = el('dialog', { class: 'sheet' + (wide ? ' sheet-wide' : '') + (spot ? ' sheet-pop' : '') + (still ? ' sheet-still' : ''), 'aria-label': title });
  const close = () => { if (!node.open || node.classList.contains('sheet-out')) return; if (leave && !node.style.getPropertyValue('--drag')) { leave(() => node.close()); return; } node.classList.add('sheet-out'); const end = () => { if (node.open) node.close(); }; if (reducedMotion()) end(); else setTimeout(end, big ? 130 : 230); };
  const head = spot ? null : el('header', { class: 'sheet-head' }, el('h2', {}, title), button('', close, { ic: 'close', kind: 'quiet', aria: 'Close' }));
  if (head && !big) pullDown(node, head, close);
  node.append(el('div', { class: 'sheet-in' }, head, el('div', { class: 'sheet-body' }, typeof body === 'function' ? body(close) : body), foot ? el('footer', { class: 'sheet-foot' }, typeof foot === 'function' ? foot(close) : foot) : null));
  node.addEventListener('cancel', (event) => { event.preventDefault(); close(); });
  node.addEventListener('click', (event) => { if (event.target === node) close(); });
  node.addEventListener('close', () => { const messages = node.querySelector('#toasts'); if (messages) document.body.append(messages); node.remove(); onClose?.(); if (from?.isConnected) from.focus?.({ preventScroll: true }); });
  document.body.append(node);
  node.showModal();
  if (spot) {
    const w = node.offsetWidth, h = node.offsetHeight, left = Math.min(innerWidth - w - 10, Math.max(10, spot.left + spot.width / 2 > innerWidth / 2 ? spot.right - w : spot.left)), under = spot.bottom + 8 + h < innerHeight - 10, top = under ? spot.bottom + 8 : Math.max(10, Math.min(spot.top - 8 - h, innerHeight - h - 10));
    Object.assign(node.style, { left: left + 'px', top: top + 'px', transformOrigin: (spot.left + spot.width / 2 - left) + 'px ' + (under ? '0' : '100%') });
  }
  node.close_ = close;
  return { node, close };
}
// Pull a sheet down by its head to put it away: far enough, or with a flick.
function pullDown(node, head, close) {
  let from = 0, at = 0, then = 0, on = false;
  head.addEventListener('pointerdown', (e) => { if (e.target.closest('button')) return; on = true; from = e.clientY; at = 0; then = e.timeStamp; head.setPointerCapture(e.pointerId); node.style.animation = 'none'; node.style.transition = 'none'; });
  head.addEventListener('pointermove', (e) => { if (!on) return; at = Math.max(0, e.clientY - from); node.style.transform = 'translateY(' + at + 'px)'; });
  const end = (e) => {
    if (!on) return; on = false;
    if (e.type === 'pointerup' && (at > 110 || at > 24 && at / Math.max(1, e.timeStamp - then) > 0.5)) { node.style.setProperty('--drag', at + 'px'); node.style.animation = ''; node.style.transform = ''; close(); return; }
    node.style.transition = 'transform .3s cubic-bezier(.32,.72,0,1)'; node.style.transform = '';
  };
  head.addEventListener('pointerup', end); head.addEventListener('pointercancel', end);
}
export const closeSheets = () => document.querySelectorAll('dialog.sheet[open]').forEach((d) => d.close());
// A list of things to do: [icon, label, run, { note, danger }]. Empty entries are skipped.
export function menu(title, entries, opts) {
  return sheet(title, (close) => el('div', { class: 'menu' }, entries.filter(Boolean).map(([ic, label, run, more = {}]) => el('button', { type: 'button', class: 'menu-row' + (more.danger ? ' menu-danger' : ''), onclick: () => { close(); setTimeout(run, reducedMotion() ? 0 : 60); } }, icon(ic), el('span', { class: 'menu-words' }, el('strong', {}, label), more.note ? el('small', {}, more.note) : null)))), { pop: true, ...opts });
}
export function ask(title, words, yes, { danger = false, no = 'Cancel' } = {}) {
  return new Promise((done) => {
    let answer = false;
    sheet(title, el('p', { class: 'sheet-words' }, words), { foot: (close) => [button(no, close), button(yes, () => { answer = true; close(); }, { kind: danger ? 'danger' : 'main' })], onClose: () => done(answer) });
  });
}

// ---------- Messages ----------
// One short line at the bottom, with an Undo when there is something to undo. Never holds names or amounts: the log keeps these lines.
// croc: the moments worth one, such as an invoice paid in full.
export function toast(words, { bad = false, croc: glad = false, action = '', run = null, time = 0 } = {}) {
  const box = document.getElementById('toasts');
  if (!box) return;
  const node = el('div', { class: 'toast' + (bad ? ' toast-bad' : '') + (glad ? ' toast-big' : ''), role: bad ? 'alert' : 'status' }, glad ? bite() : icon(bad ? 'alert' : 'check'), el('span', {}, words), action ? button(action, () => { gone(); run?.(); }, { kind: 'quiet' }) : null);
  const gone = () => { if (!node.isConnected || node.classList.contains('toast-out')) return; node.classList.add('toast-out'); setTimeout(() => node.remove(), 220); };
  while (box.children.length > 1) box.firstChild.remove();
  // A message about a job done in a sheet has to be seen above it: the top layer is the dialog's.
  const top = [...document.querySelectorAll('dialog[open]')].pop();
  (top || document.body).append(box);
  box.append(node);
  setTimeout(gone, time || (action ? 8000 : bad ? 7000 : 4200));
  return gone;
}
export const note = (words, bad = false) => el('p', { class: 'note' + (bad ? ' note-bad' : '') }, bad ? icon('alert') : null, el('span', {}, words));
// A screen with nothing on it: the croc in one of its poses (croc.js), what goes here, and the way to start.
export const empty = (pose, title, words, ...actions) => el('div', { class: 'empty' }, croc(pose), el('h2', {}, title), words ? el('p', {}, words) : null, actions.length ? el('div', { class: 'row row-mid' }, actions) : null);
export const disc = (ic, cls = '', words = '') => el('span', { class: 'disc ' + cls, 'aria-hidden': 'true' }, words || icon(ic));
export const initials = (name) => { const w = String(name).trim().split(/\s+/).filter((x) => /[\p{L}\p{N}]/u.test(x)).map((x) => [...x.replace(/^[^\p{L}\p{N}]+/u, '')][0]); return ((w[0] || '?') + (w.length > 1 ? w[1] : '')).toUpperCase(); };
// A row that opens something: { to } a screen, or a function to run.
export const goRow = (ic, name, words, act, { danger = false } = {}) => el(typeof act === 'string' ? 'a' : 'button', { class: 'go-row' + (danger ? ' go-danger' : ''), ...(typeof act === 'string' ? { href: act } : { type: 'button', onclick: act }) }, disc(ic), el('span', { class: 'menu-words' }, el('strong', {}, name), words ? el('small', {}, words) : null), icon('next', 'go-arrow'));

// A small square that opens something, for a grid of them: a sign and one or two words.
export const tile = (ic, name, act) => el(typeof act === 'string' ? 'a' : 'button', { class: 'tile', ...(typeof act === 'string' ? { href: act } : { type: 'button', onclick: act }) }, icon(ic), el('span', {}, name));
// More to do, shown while a screen has room for it: under a short list on a phone, beside the list on a wide screen (fit in app.js).
export const room = (...tiles) => el('aside', { class: 'room', 'aria-label': 'More' }, el('div', { class: 'tiles' }, tiles));
// A row that opens in place: a sign, a name, and how it stands now.
export const foldRow = (ic, name, brief, body, { open = false, late = false } = {}) => el('details', { class: 'fold fold-row', open }, el('summary', {}, disc(ic), el('span', { class: 'fold-name' }, name), el('span', { class: 'fold-brief' + (late ? ' is-late' : '') }, brief), icon('down', 'fold-arrow')), el('div', { class: 'fold-body' }, body));

// Draws a part of a form again and puts the cursor back where it was.
export function redraw(root, paint) {
  const at = document.activeElement, k = root.contains(at) ? at.dataset?.k : '', from = k && 'selectionStart' in at ? [at.selectionStart, at.selectionEnd] : null, top = document.scrollingElement?.scrollTop;
  paint();
  if (!k) return;
  const again = root.querySelector('[data-k="' + CSS.escape(k) + '"]');
  if (!again) return;
  again.focus({ preventScroll: true });
  if (from) try { again.setSelectionRange(...from); } catch { /* not a text box */ }
  if (top !== undefined) document.scrollingElement.scrollTop = top;
}
