// The app's small component kit: elements, icons from the sprite, press ripples,
// haptics, bottom sheets, snackbars, screen transitions and the history layers
// that make the phone's back button close a sheet before it leaves a screen.
export const cap = window.Capacitor;
export const native = cap?.isNativePlatform?.() === true;
export const plugins = cap?.Plugins || {};
const NS = 'http://www.w3.org/2000/svg';
export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- Elements ----------
export function el(tag, attrs = {}, ...kids) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs || {})) {
    if (value == null || value === false) continue;
    if (key === 'class') node.className = value;
    else if (key === 'text') node.textContent = value;
    else if (key.startsWith('on') && typeof value === 'function') node.addEventListener(key.slice(2), value);
    else if (key === 'dataset') Object.assign(node.dataset, value);
    else node.setAttribute(key, value === true ? '' : value);
  }
  node.append(...kids.flat().filter((kid) => kid != null && kid !== false));
  return node;
}
export const button = (attrs, ...kids) => el('button', { type: 'button', ...attrs, class: 'press ' + (attrs.class || '') }, ...kids);

// ---------- Icons: the sprite is read once, each icon is a real inline SVG ----------
let sprite = null;
export async function loadSprite() {
  const text = await (await fetch('./ui/icons.svg')).text();
  sprite = new DOMParser().parseFromString(text, 'image/svg+xml');
}
export function icon(id, className = 'ic') {
  const svg = document.createElementNS(NS, 'svg');
  const symbol = sprite?.getElementById(id);
  svg.setAttribute('viewBox', symbol?.getAttribute('viewBox') || '0 0 24 24');
  svg.setAttribute('class', className);
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  if (symbol) for (const child of symbol.childNodes) svg.append(document.importNode(child, true));
  return svg;
}
export const art = (id) => icon(id, 'art');

// ---------- Press feedback ----------
document.addEventListener('pointerdown', (event) => {
  const target = event.target.closest?.('.press');
  if (!target || target.disabled) return;
  const box = target.getBoundingClientRect();
  const size = Math.hypot(box.width, box.height) * 2;
  const dot = document.createElement('span');
  dot.className = 'ripple';
  dot.style.width = dot.style.height = size + 'px';
  dot.style.left = event.clientX - box.left - size / 2 + 'px';
  dot.style.top = event.clientY - box.top - size / 2 + 'px';
  target.append(dot);
  setTimeout(() => dot.remove(), 600);
}, { passive: true });

// ---------- Haptics (the phone only) ----------
export function haptic(kind = 'light') {
  const h = plugins.Haptics;
  if (!native || !h) return;
  const call = kind === 'success' ? h.notification({ type: 'SUCCESS' })
    : kind === 'error' ? h.notification({ type: 'ERROR' })
    : kind === 'select' ? h.selectionChanged()
    : h.impact({ style: kind === 'medium' ? 'MEDIUM' : 'LIGHT' });
  Promise.resolve(call).catch(() => {});
}

// ---------- History layers: sheets and overlays sit on their own history entry ----------
const layers = [];
let waiters = [];
export function pushLayer(close) {
  layers.push({ close });
  history.pushState({ layer: layers.length }, '', location.href);
}
// After the address moves back: closes every layer above the entry we landed on.
export function popLayers() {
  const depth = history.state?.layer || 0;
  let closed = false;
  while (layers.length > depth) { layers.pop().close(); closed = true; }
  const done = waiters; waiters = [];
  done.forEach((resolve) => resolve());
  return closed;
}
export const hasLayer = () => layers.length > 0;
// Closing from the screen (a button, the scrim, a drag) goes back one entry, so
// the back button and the screen always agree.
export function dropLayer(count = 1) {
  const n = Math.min(count, layers.length);
  if (!n) return Promise.resolve();
  return new Promise((resolve) => { waiters.push(resolve); history.go(-n); });
}
export const dropAllLayers = () => dropLayer(layers.length);

// ---------- Screen changes ----------
export function transition(update, { back = false } = {}) {
  if (!document.startViewTransition || reducedMotion()) { update(); return Promise.resolve(); }
  document.documentElement.classList.toggle('nav-back', back);
  const vt = document.startViewTransition(update);
  vt.finished.finally(() => document.documentElement.classList.remove('nav-back'));
  return vt.updateCallbackDone;
}

// ---------- Live region ----------
export function say(text) { const live = document.getElementById('live'); if (live) { live.textContent = ''; setTimeout(() => { live.textContent = text; }, 30); } }

// ---------- Snackbar ----------
let snackTimer = null;
export function snack(text, { action, onAction, timeout = 5000 } = {}) {
  document.querySelector('.snackbar')?.remove();
  const bar = el('div', { class: 'snackbar', role: 'status' }, el('span', { text }));
  if (action) bar.append(button({ class: 'btn btn-text', text: action, onclick: () => { hide(); onAction?.(); } }));
  document.body.append(bar);
  requestAnimationFrame(() => requestAnimationFrame(() => bar.classList.add('show')));
  const hide = () => { bar.classList.remove('show'); setTimeout(() => bar.remove(), 300); };
  clearTimeout(snackTimer); snackTimer = setTimeout(hide, timeout);
  return hide;
}

// ---------- Bottom sheet ----------
// sheet({ title, subtitle, top, body, foot, label }) opens at once. Drag the grip
// or the header down, tap the scrim, press Escape or the back button to close.
export function sheet({ title, subtitle, top, body, foot, label, onClose } = {}) {
  const opener = document.activeElement;
  const scrim = el('div', { class: 'scrim' });
  const heading = title ? el('h2', { id: 'sheet-' + Date.now(), text: title }) : null;
  const head = title ? el('div', { class: 'sheet-head' }, el('div', {}, heading, subtitle ? el('p', { text: subtitle }) : null)) : null;
  const grip = el('div', { class: 'sheet-grip', 'aria-hidden': 'true' }, el('span'));
  const scroller = el('div', { class: 'sheet-body' }, body);
  const panel = el('section', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', tabindex: '-1', 'aria-labelledby': heading?.id, 'aria-label': heading ? null : label || 'Options' },
    grip, head, top, scroller, foot ? el('div', { class: 'sheet-foot' }, foot) : null);
  document.body.append(scrim, panel);
  let isOpen = true, resolveClosed;
  const closed = new Promise((resolve) => { resolveClosed = resolve; });
  requestAnimationFrame(() => requestAnimationFrame(() => { scrim.classList.add('open'); panel.classList.add('open'); panel.focus({ preventScroll: true }); }));
  haptic('light');

  function closeNow() {
    if (!isOpen) return;
    isOpen = false;
    panel.classList.add('closing'); panel.classList.remove('open'); scrim.classList.remove('open');
    panel.style.removeProperty('--drag');
    setTimeout(() => { scrim.remove(); panel.remove(); }, reducedMotion() ? 0 : 240);
    if (opener?.isConnected) opener.focus?.({ preventScroll: true });
    onClose?.();
    resolveClosed();
  }
  pushLayer(closeNow);
  const close = () => isOpen ? dropLayer().then(() => closed) : closed;
  scrim.addEventListener('click', close);
  panel.addEventListener('keydown', (event) => { if (event.key === 'Escape') { event.stopPropagation(); close(); } });

  // Drag to dismiss: from the grip and header, or from the content when it's scrolled to the top.
  let startY = 0, lastY = 0, lastT = 0, speed = 0, dragging = false, fromContent = false;
  const begin = (event, content) => {
    if (event.button > 0) return;
    if (content && (scroller.scrollTop > 0 || event.target.closest('input, textarea, select, canvas, .range'))) return;
    dragging = true; fromContent = content; startY = lastY = event.clientY; lastT = event.timeStamp; speed = 0;
  };
  const move = (event) => {
    if (!dragging) return;
    const dy = event.clientY - startY;
    if (fromContent && dy < 6) return;
    if (!panel.classList.contains('dragging')) { panel.classList.add('dragging'); panel.setPointerCapture?.(event.pointerId); }
    speed = (event.clientY - lastY) / Math.max(1, event.timeStamp - lastT); lastY = event.clientY; lastT = event.timeStamp;
    panel.style.setProperty('--drag', Math.max(0, dy) + 'px');
  };
  const end = (event) => {
    if (!dragging) return;
    dragging = false;
    const dy = event.clientY - startY;
    const was = panel.classList.contains('dragging');
    panel.classList.remove('dragging');
    if (!was) return;
    if (dy > Math.min(140, panel.offsetHeight * 0.3) || speed > 0.7) close();
    else panel.style.setProperty('--drag', '0px');
  };
  for (const zone of [grip, head].filter(Boolean)) zone.addEventListener('pointerdown', (event) => begin(event, false));
  scroller.addEventListener('pointerdown', (event) => begin(event, true));
  panel.addEventListener('pointermove', move);
  panel.addEventListener('pointerup', end);
  panel.addEventListener('pointercancel', end);
  return { panel, body: scroller, close, closed, isOpen: () => isOpen };
}

// ---------- Choices for sheets ----------
// choices('level', [{ value, label, hint, tag }], selected) → a radio group of big cards.
export function choices(name, options, selected, legend) {
  const box = el('fieldset', { class: 'choices' }, legend ? el('legend', { text: legend }) : null);
  for (const option of options) {
    const input = el('input', { type: 'radio', name, value: option.value, checked: option.value === selected });
    input.addEventListener('change', () => haptic('select'));
    box.append(el('label', { class: 'choice press' }, input, el('span', { class: 'dot' }),
      el('span', {}, el('strong', { text: option.label }), option.hint ? el('small', { text: option.hint }) : null),
      option.tag ? el('span', { class: 'tag', text: option.tag }) : null));
  }
  box.value = () => box.querySelector('input:checked')?.value;
  return box;
}
export function segmented(options, selected, onChange, label) {
  const box = el('div', { class: 'seg', role: 'group', 'aria-label': label });
  for (const option of options) {
    const b = el('button', { type: 'button', 'aria-pressed': String(option.value === selected), dataset: { value: option.value } }, option.icon ? icon(option.icon) : null, option.label);
    b.addEventListener('click', () => {
      for (const other of box.children) other.setAttribute('aria-pressed', String(other === b));
      haptic('select'); onChange(option.value);
    });
    box.append(b);
  }
  return box;
}

// ---------- Words and numbers ----------
export function bytes(n) {
  if (n < 1000) return n + ' B';
  if (n < 1_000_000) return Math.round(n / 1000) + ' KB';
  return (n / 1_000_000).toFixed(1) + ' MB';
}
export const plural = (n, one, many = one + 's') => n + ' ' + (n === 1 ? one : many);
const EXT_KIND = { pdf: 'pdf', jpg: 'image', jpeg: 'image', png: 'image', webp: 'image', gif: 'image', heic: 'image', heif: 'image', bmp: 'image', avif: 'image', docx: 'word', doc: 'word', odt: 'word', xlsx: 'sheet', xls: 'sheet', csv: 'sheet', ods: 'sheet', pptx: 'slides', ppt: 'slides', zip: 'zip', txt: 'text', md: 'text', json: 'text', svg: 'image' };
export const extOf = (name) => (/\.([a-z0-9]{1,6})$/i.exec(name || '')?.[1] || '').toLowerCase();
export const kindOf = (name) => EXT_KIND[extOf(name)] || 'other';
export const MIME = { pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', heic: 'image/heic', svg: 'image/svg+xml', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', zip: 'application/zip', txt: 'text/plain', csv: 'text/csv', json: 'application/json' };
export const mimeOf = (name) => MIME[extOf(name)] || 'application/octet-stream';
export function when(time) {
  if (!time) return '';
  const d = new Date(time), now = new Date();
  const minutes = Math.round((now - d) / 60000);
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return minutes + ' min ago';
  const day = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((day(now) - day(d)) / 86400000);
  const clock = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  if (days === 0) return 'Today, ' + clock;
  if (days === 1) return 'Yesterday, ' + clock;
  return d.toLocaleDateString([], { day: 'numeric', month: 'short', year: d.getFullYear() === now.getFullYear() ? undefined : 'numeric' });
}
export function dayLabel(time) {
  const label = when(time);
  return /^(Just now|\d+ min ago|Today)/.test(label) ? 'Today' : label.startsWith('Yesterday') ? 'Yesterday' : label;
}
