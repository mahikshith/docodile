// The app's small component kit: elements, icons from the sprite, press ripples,
// haptics, bottom sheets, snackbars, screen transitions and the history layers
// that make the phone's back button close a sheet before it leaves a screen.
export const cap = window.Capacitor;
export const native = cap?.isNativePlatform?.() === true;
export const plugins = cap?.Plugins || {};
const NS = 'http://www.w3.org/2000/svg';
export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
// A bouncy spring, sampled (the same curve as --spring-bouncy in app.css).
export const SPRING = 'linear(0, 0.045, 0.155, 0.3, 0.456, 0.606, 0.741, 0.853, 0.94, 1.004, 1.047, 1.072, 1.082, 1.083, 1.076, 1.065, 1.052, 1.039, 1.027, 1.017, 1.008, 1.002, 0.998, 0.995, 0.993, 0.993, 0.993, 0.994, 0.995, 0.996, 0.997, 0.998, 1)';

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
// Every .press answers the finger at once (pointerdown, not the delayed :active):
// it sinks a little and a ripple starts where the finger is. Lifting, scrolling
// or sliding away lets it spring back and the ripple fade.
let held = null;
function release() {
  if (!held) return;
  const { target, dot } = held;
  held = null;
  target.classList.remove('pressed');
  if (dot) dot.animate([{ opacity: 0.12 }, { opacity: 0 }], { duration: 260, easing: 'linear', fill: 'forwards' }).finished.then(() => dot.remove(), () => dot.remove());
}
document.addEventListener('pointerdown', (event) => {
  const target = event.target.closest?.('.press');
  if (!target || target.disabled || event.button > 0) return;
  release();
  target.classList.add('pressed');
  let dot = null;
  if (!target.matches('.tile, .no-ripple') && !reducedMotion()) {
    const box = target.getBoundingClientRect();
    const size = Math.hypot(box.width, box.height) * 2;
    dot = document.createElement('span');
    dot.className = 'ripple';
    dot.style.width = dot.style.height = size + 'px';
    dot.style.left = event.clientX - box.left - size / 2 + 'px';
    dot.style.top = event.clientY - box.top - size / 2 + 'px';
    target.append(dot);
    dot.animate([{ transform: 'scale(0)' }, { transform: 'scale(1)' }], { duration: 420, easing: 'cubic-bezier(.05, .7, .1, 1)', fill: 'forwards' });
  }
  held = { target, dot };
}, { passive: true });
for (const type of ['pointerup', 'pointercancel', 'dragstart']) document.addEventListener(type, release, { passive: true });
document.addEventListener('scroll', release, { passive: true, capture: true });
document.addEventListener('pointermove', (event) => {
  if (!held) return;
  const r = held.target.getBoundingClientRect();
  if (event.clientX < r.left - 16 || event.clientX > r.right + 16 || event.clientY < r.top - 16 || event.clientY > r.bottom + 16) release();
}, { passive: true });

// ---------- Haptics: a small vocabulary, the phone only ----------
//   tick     a choice changed (tabs, chips, segmented buttons, radio cards, steppers)
//   press    a primary action or a tile that opens something
//   snap     a dragged sheet passes the point where letting go closes it
//   success  a job finished and its file is saved
//   warning  some files were left out; error: the job failed
//   thud     something heavy and final (a file deleted)
// Never on scroll or during an animation nobody touched. The app's Feel plugin
// plays Android's own tuned clicks; without it, the Haptics plugin's vibrations.
const FALLBACK = { tick: ['impact', 'LIGHT'], press: ['impact', 'LIGHT'], snap: ['impact', 'LIGHT'], thud: ['impact', 'MEDIUM'], success: ['notification', 'SUCCESS'], warning: ['notification', 'WARNING'], error: ['notification', 'ERROR'] };
let lastBuzz = 0, lastKind = '';
export function haptic(kind = 'press') {
  if (!native || !FALLBACK[kind]) return;
  const now = performance.now();
  if (kind === lastKind && now - lastBuzz < 60) return; // one press, one click
  lastBuzz = now; lastKind = kind;
  const h = plugins.Haptics, feel = plugins.Feel;
  const fallback = () => {
    if (!h) return;
    const [method, value] = FALLBACK[kind];
    return method === 'impact' ? h.impact({ style: value }) : h.notification({ type: value });
  };
  Promise.resolve(feel ? feel.play({ kind }) : fallback()).catch(() => (feel ? Promise.resolve(fallback()).catch(() => {}) : null));
}

// Primary actions and anything that opens a tool answer with a click.
document.addEventListener('click', (event) => {
  if (event.target.closest?.('.btn-filled, .btn-danger, .scan-cta, .tile, .quick, .open-card')) haptic('press');
}, { passive: true });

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

// Gives an element a view-transition name for the next screen change only.
export function named(node, name, ms = 700) {
  if (!node) return;
  node.style.viewTransitionName = name;
  setTimeout(() => { node.style.viewTransitionName = ''; }, ms);
}

// ---------- Live region ----------
export function say(text) { const live = document.getElementById('live'); if (live) { live.textContent = ''; setTimeout(() => { live.textContent = text; }, 30); } }

// ---------- Snackbar ----------
// Rises from the bottom edge with a spring, leaves by fading down.
let snackTimer = null;
export function snack(text, { action, onAction, timeout = 5000 } = {}) {
  document.querySelector('.snackbar')?.remove();
  const bar = el('div', { class: 'snackbar', role: 'status' }, el('span', { text }));
  if (action) bar.append(button({ class: 'btn btn-text', text: action, onclick: () => { hide(); onAction?.(); } }));
  document.body.append(bar);
  bar.animate?.([{ transform: 'translateY(24px) scale(.94)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: reducedMotion() ? 1 : 420, easing: SPRING });
  const hide = () => {
    if (!bar.isConnected) return;
    const out = bar.animate?.([{ opacity: 1 }, { transform: 'translateY(12px) scale(.98)', opacity: 0 }], { duration: reducedMotion() ? 1 : 180, easing: 'cubic-bezier(.3, 0, .8, .15)', fill: 'forwards' });
    if (out) out.finished.then(() => bar.remove(), () => bar.remove()); else bar.remove();
  };
  clearTimeout(snackTimer); snackTimer = setTimeout(hide, timeout);
  return hide;
}

// ---------- Numbers that count ----------
// Shows `format(value)` going from `from` to `to`, quick at first and settling.
export function countUp(node, from, to, format, duration = 900) {
  if (reducedMotion() || from === to) { node.textContent = format(to); return; }
  const start = performance.now();
  const frame = (now) => {
    const t = Math.min(1, (now - start) / duration), eased = 1 - Math.pow(1 - t, 3);
    node.textContent = format(from + (to - from) * eased);
    if (t < 1 && node.isConnected) requestAnimationFrame(frame);
  };
  node.textContent = format(from);
  requestAnimationFrame(frame);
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

  function closeNow() {
    if (!isOpen) return;
    isOpen = false;
    panel.classList.add('closing'); panel.classList.remove('open'); scrim.classList.remove('open');
    panel.style.removeProperty('--drag'); scrim.style.opacity = '';
    setTimeout(() => { scrim.remove(); panel.remove(); }, reducedMotion() ? 0 : 240);
    if (opener?.isConnected) opener.focus?.({ preventScroll: true });
    onClose?.();
    resolveClosed();
  }
  pushLayer(closeNow);
  const close = () => isOpen ? dropLayer().then(() => closed) : closed;
  scrim.addEventListener('click', close);
  panel.addEventListener('keydown', (event) => { if (event.key === 'Escape') { event.stopPropagation(); close(); } });

  // Drag to dismiss: from the grip and header, or from the content when it's
  // scrolled to the top. It follows the finger, resists being pulled up, dims the
  // scrim as it goes, and on release looks at where the flick would carry it.
  let startY = 0, dragging = false, fromContent = false, past = false, samples = [];
  const resist = (dy) => (dy >= 0 ? dy : -28 * (1 - Math.exp(dy / 90)));
  const begin = (event, content) => {
    if (event.button > 0) return;
    if (content && (scroller.scrollTop > 0 || event.target.closest('input, textarea, select, canvas, .range'))) return;
    dragging = true; fromContent = content; startY = event.clientY; past = false; samples = [[event.timeStamp, event.clientY]];
  };
  const limit = () => Math.min(160, panel.offsetHeight * 0.35);
  const move = (event) => {
    if (!dragging) return;
    const dy = event.clientY - startY;
    if (fromContent && dy < 6 && !panel.classList.contains('dragging')) return;
    if (!panel.classList.contains('dragging')) { panel.classList.add('dragging'); scrim.classList.add('dragging'); panel.setPointerCapture?.(event.pointerId); release(); }
    samples.push([event.timeStamp, event.clientY]); if (samples.length > 6) samples.shift();
    panel.style.setProperty('--drag', resist(dy) + 'px');
    scrim.style.opacity = String(0.38 * Math.max(0, 1 - Math.max(0, dy) / panel.offsetHeight));
    if ((dy > limit()) !== past) { past = dy > limit(); if (past) haptic('snap'); }
  };
  const end = (event) => {
    if (!dragging) return;
    dragging = false;
    const dy = event.clientY - startY;
    const was = panel.classList.contains('dragging');
    panel.classList.remove('dragging'); scrim.classList.remove('dragging');
    if (!was) return;
    const [t0, y0] = samples[0];
    const speed = (event.clientY - y0) / Math.max(16, event.timeStamp - t0); // px per ms
    const landing = dy + speed * 220;
    if (landing > limit() || speed > 0.9) {
      // Leave at the flick's own speed.
      panel.style.setProperty('--close-ms', Math.round(Math.max(140, Math.min(280, (panel.offsetHeight - dy) / Math.max(1.2, speed)))) + 'ms');
      close();
    } else {
      panel.style.setProperty('--drag', '0px'); scrim.style.opacity = '';
    }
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
    input.addEventListener('change', () => haptic('tick'));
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
      if (b.getAttribute('aria-pressed') === 'true') return;
      for (const other of box.children) other.setAttribute('aria-pressed', String(other === b));
      haptic('tick'); onChange(option.value);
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
