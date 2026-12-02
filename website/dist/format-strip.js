// A row of every format near the top of the home page. Clicking one opens
// everything it turns into and everything that turns into it.
import { FORMATS, FORMAT_GROUPS } from './convert.js';
import { card } from './formats-page.js';

const $ = (id) => document.getElementById(id);
let open = null;

function toggle(id, button) {
  const panel = $('format-strip-panel');
  for (const b of document.querySelectorAll('#format-strip button')) b.setAttribute('aria-pressed', String(b === button && open !== id));
  if (open === id) { open = null; panel.hidden = true; return; }
  open = id;
  const box = card(id, { anchor: false });
  const close = document.createElement('button');
  close.type = 'button'; close.className = 'text-button format-strip-close'; close.textContent = 'Close'; close.dataset.tip = 'Hide these conversions';
  close.addEventListener('click', () => toggle(id, button));
  box.querySelector('header').append(close);
  panel.replaceChildren(box);
  panel.hidden = false;
}

export function initFormatStrip() {
  const ids = FORMAT_GROUPS.flatMap(([, list]) => list).filter((id, i, all) => FORMATS[id] && all.indexOf(id) === i);
  $('format-strip').replaceChildren(...ids.map((id) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'chip'; b.textContent = FORMATS[id].label;
    b.dataset.tip = FORMATS[id].name + ': see what it converts to';
    b.setAttribute('aria-pressed', 'false'); b.setAttribute('aria-controls', 'format-strip-panel');
    b.addEventListener('click', () => toggle(id, b));
    return b;
  }));
  const strip = $('format-strip');
  const ends = () => { for (const b of document.querySelectorAll('.strip-scroll')) b.disabled = b.dataset.dir < 0 ? strip.scrollLeft < 4 : strip.scrollLeft + strip.clientWidth > strip.scrollWidth - 4; };
  for (const b of document.querySelectorAll('.strip-scroll')) b.addEventListener('click', () => strip.scrollBy({ left: b.dataset.dir * strip.clientWidth * 0.8, behavior: 'smooth' }));
  strip.addEventListener('scroll', ends, { passive: true });
  addEventListener('resize', ends);
  requestAnimationFrame(ends);
}
