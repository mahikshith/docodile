import { note } from './log.js';
// The small status pill at the bottom of the screen. A page that shows the
// job itself (the homepage drop card, a tool's stage) claims the progress,
// done and fail events by calling preventDefault, and the pill stays hidden:
// the pill is only for pages that have no place of their own for the result.
const $ = (id) => document.getElementById(id);
let timer, saved = null;

// The button that started the work shows it too: a spinner while it runs,
// a tick when it's done, a shake if it failed.
let lastClicked = null, clickedAt = 0;
document.addEventListener('click', (event) => {
  const b = event.target instanceof Element ? event.target.closest('button,.job,.tool-card') : null;
  if (b && !b.closest('#island')) { lastClicked = b; clickedAt = Date.now(); }
}, true);
function mark(state) {
  const b = lastClicked;
  if (!b || !b.isConnected || Date.now() - clickedAt > 120000) return;
  b.classList.remove('is-working', 'is-done', 'is-failed');
  if (state === 'working') { b.classList.add('is-working'); b.setAttribute('aria-busy', 'true'); return; }
  b.removeAttribute('aria-busy');
  void b.offsetWidth; // restart the animation
  b.classList.add(state === 'done' ? 'is-done' : 'is-failed');
  setTimeout(() => b.classList.remove('is-done', 'is-failed'), 1400);
  lastClicked = null;
}
const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function show(state, title, detail = '') {
  const box = $('island');
  const wasHidden = box.hidden;
  clearTimeout(timer);
  box.hidden = false;
  box.dataset.state = state;
  $('island-title').textContent = title;
  $('island-detail').textContent = detail;
  $('island-action').hidden = true;
  $('island-next').hidden = true;
  if (wasHidden && !reduced() && box.animate) {
    box.animate([{ transform: 'translate(-50%, 12px)', opacity: 0 }, { transform: 'translate(-50%, 0)', opacity: 1 }],
      { duration: 200, easing: 'cubic-bezier(.2, .8, .2, 1)' });
  }
}

// Lets a page show the job in place. Returns true when a page took it.
const claimed = (name, detail) => !document.dispatchEvent(new CustomEvent(name, { detail, cancelable: true }));

export function progress(title, detail, fraction = null) {
  mark('working');
  if (claimed('whitewash:progress', { title, detail, fraction })) { if (!$('island').hidden) hide(); return; }
  show('working', title, detail);
  $('island-bar').style.setProperty('--progress', fraction === null ? '35%' : Math.round(fraction * 100) + '%');
  $('island-bar').classList.toggle('indeterminate', fraction === null);
}

export function done(title, detail, action) {
  mark('done');
  if (claimed('whitewash:done', { title, detail, action })) { hide(); return; }
  show('done', title, detail);
  $('island-bar').style.setProperty('--progress', '100%');
  $('island-bar').classList.remove('indeterminate');
  if (action) {
    $('island-action').hidden = false;
    $('island-action').textContent = action.label;
    $('island-action').onclick = action.run;
  }
  // A file that was just saved can go straight into another tool.
  const fresh = saved && Date.now() - saved.at < 5000;
  $('island-next').hidden = !fresh;
  timer = setTimeout(hide, fresh ? 10000 : 7000);
}

export function fail(title, detail) {
  mark('failed');
  if (claimed('whitewash:fail', { title, detail })) { hide(); return; }
  show('failed', title, detail);
}

// A tiny confirmation such as "Copied", gone after a moment.
export function toast(title) {
  show('done', title, '');
  timer = setTimeout(hide, 2600);
}

export function hide() {
  clearTimeout(timer);
  const box = $('island');
  if (box.hidden) return;
  if (reduced() || !box.animate) { box.hidden = true; return; }
  box.animate([{ opacity: 1 }, { transform: 'translate(-50%, 8px)', opacity: 0 }], { duration: 160, easing: 'ease-in' })
    .finished.then(() => { box.hidden = true; }, () => { box.hidden = true; });
}

document.addEventListener('DOMContentLoaded', () => {
  $('island-close').addEventListener('click', hide);
  $('island-next').addEventListener('click', () => { hide(); if (saved) document.dispatchEvent(new CustomEvent('whitewash:continue', { detail: saved })); });
  $('island').addEventListener('pointerenter', () => clearTimeout(timer));
  $('island').addEventListener('pointerleave', () => { if ($('island').dataset.state === 'done') timer = setTimeout(hide, 3000); });
});

// The last file this page saved, so it can be handed to another tool.
export const lastSaved = () => saved;

export function saveBlob(blob, name) {
  if (lastClicked?.classList.contains('is-working')) mark('done');
  saved = { blob, name, at: Date.now() };
  note('save', 'Saved a file', { kind: (/\.([A-Za-z0-9]{1,8})$/.exec(String(name || '')) || [])[1] || blob?.type || '', bytes: blob?.size || 0, tool: location.hash.split('?')[0] });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a'); link.href = url; link.download = name;
  document.body.append(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
