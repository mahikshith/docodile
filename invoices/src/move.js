// Moving from screen to screen: what was pressed travels and becomes the thing it opens (the browser's
// own view transitions). Three things can travel: the croc, an amount, and the panel a row or a button
// opens into. Where the browser has no such thing, or less motion is asked for, screens just change.
import { reducedMotion } from './kit.js';

const able = () => typeof document.startViewTransition === 'function' && !reducedMotion() && document.visibilityState === 'visible';
const shows = (node) => { if (!node) return null; const r = node.getBoundingClientRect(); return r.width && r.height && r.bottom > 0 && r.top < innerHeight ? node : null; };
let pressed = null, last = null, early = false;
// While things move the browser gives every press to the page as a whole. So a press ends the motion at
// once, and what lies under the finger gets it: motion never costs anyone a tap.
addEventListener('pointerdown', () => { early = !!last; last?.skipTransition(); }, true);
addEventListener('click', (event) => {
  if (!early || event.target !== document.documentElement) return;
  early = false; event.stopImmediatePropagation();
  requestAnimationFrame(() => { const node = document.elementFromPoint(event.clientX, event.clientY)?.closest('a, button, label, input, textarea, select, summary'); if (!node) return; node.focus({ preventScroll: true }); node.click(); });
}, true);
addEventListener('click', (event) => { pressed = { node: event.target.closest?.('a[href^="#"], button'), at: event.timeStamp }; }, true);

// What on this screen answers to each name. The same name on the old and the new screen makes one thing move.
const crocOn = (main) => shows([...main.querySelectorAll('.croc-work, .drop .croc, .hero .croc, .top-mark')].find((n) => n.getClientRects().length));
function name(main, given) {
  const tags = [], tag = (node, as) => { if (node && !tags.some(([n]) => n === node)) { node.style.viewTransitionName = as; tags.push([node, as]); } };
  tag(crocOn(main), 'croc'); tag(shows(given?.panel), 'panel'); tag(shows(given?.amount), 'amount');
  return () => { for (const [node] of tags) node.style.viewTransitionName = ''; };
}
const rowFor = (main, hash) => hash ? [...main.querySelectorAll('a[href]')].find((a) => a.getAttribute('href') === '#' + hash) : null;

// swap() puts the new screen in place. from and to are the addresses, way says which way it lies.
export function moveTo({ main, from, to, way, swap }) {
  if (!able()) { swap(); return; }
  const root = document.documentElement, hit = pressed && performance.now() - pressed.at < 1500 && pressed.node?.isConnected ? pressed.node : null; pressed = null;
  last?.skipTransition(); root.dataset.way = way;
  const invoice = (h) => /^(edit|new)\//.test(h), back = way === 'back' && invoice(from), row = way === 'deeper' && hit?.matches('.line-row, .btn-main, .owed-next, .go-row') ? hit : null;
  const clean = name(main, back ? { amount: main.querySelector('.maker-sum strong') } : { panel: row?.matches('.btn-main, .line-row, .owed-next') ? row : null, amount: row?.querySelector('.amount') });
  let tidy = () => {};
  const go = document.startViewTransition(() => {
    clean(); swap();
    const home = back ? rowFor(main, from) : null;
    tidy = name(main, invoice(to) ? { amount: main.querySelector('.maker-sum strong'), panel: row && row.matches('.btn-main, .line-row, .owed-next') ? main.querySelector('.form .card') : null } : { amount: home?.querySelector('.amount'), panel: row ? main.querySelector('.card') : null });
  });
  last = go;
  go.finished.finally(() => { tidy(); if (last === go) { last = null; delete root.dataset.way; } });
  for (const p of [go.ready, go.updateCallbackDone]) p.catch(() => {});   // skipped by a quicker tap: the screen is there anyway
}
// One thing becoming another on the same screen: the croc walking into its ring, a small page growing.
// before and after are lists of [find, name]; after is the same list when the same places answer.
export function become(change, before = [], after = before) {
  if (!able() || last) { change(); return; }
  const mark = (list) => list.map(([find, as]) => { const node = find(); if (node) node.style.viewTransitionName = as; return node; }), clear = (nodes) => nodes.forEach((node) => { if (node) node.style.viewTransitionName = ''; });
  const root = document.documentElement, old = mark(before); let now = []; root.dataset.way = 'same';
  const go = document.startViewTransition(() => { clear(old); change(); now = mark(after); });
  last = go; go.ready.catch(() => {}); go.updateCallbackDone.catch(() => {}); go.finished.finally(() => { clear(now); if (last === go) { last = null; delete root.dataset.way; } });
}
