// The croc at work: it chews through the pages while the real progress shows
// underneath. The shapes are the logo's; every part moves only by transform and
// opacity, so it keeps chewing while the reader keeps the page busy.
import { el, reducedMotion } from './kit.js';

const NS = 'http://www.w3.org/2000/svg';
const shape = (tag, attrs, ...kids) => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); n.append(...kids); return n; };
export function chewer() {
  const upper = shape('g', { class: 'croc-upper' }, shape('path', { class: 'croc-skin', d: 'M7 40.6V32q0-7 8-7h30l11 11v4.6Z' }), shape('circle', { class: 'croc-skin', cx: 20.5, cy: 25, r: 8.5 }), shape('path', { class: 'croc-tooth', d: 'M52 40l-2.5 3.6L47 40ZM43 40l-2.5 3.6L38 40ZM34 40l-2.5 3.6L29 40Z' }), shape('circle', { class: 'croc-eye', cx: 22, cy: 24, r: 3 }));
  const lower = shape('g', { class: 'croc-lower' }, shape('path', { class: 'croc-tooth', d: 'M43.8 40l1.2-2.6 1.2 2.6ZM34.8 40l1.2-2.6 1.2 2.6Z' }), shape('path', { class: 'croc-jaw', d: 'M7 40h49v2q0 7-7 7H15q-8 0-8-7Z' }));
  const page = shape('g', { class: 'croc-page' }, shape('rect', { class: 'croc-paper', x: 60, y: 26, width: 20, height: 26, rx: 3 }), shape('path', { class: 'croc-ink', d: 'M64 33h12M64 38h12M64 43h8' }));
  const svg = shape('svg', { viewBox: '0 8 92 50', class: 'croc', 'aria-hidden': 'true' }, page, lower, upper), words = el('p', { class: 'croc-words', role: 'status' }), fill = el('i'), bar = el('div', { class: 'croc-bar', role: 'progressbar', 'aria-label': 'Reading', 'aria-valuemin': '0', 'aria-valuemax': '100' }, fill);
  if (!reducedMotion()) svg.classList.add('croc-go');
  let far = 0;
  return { node: el('section', { class: 'card croc-card' }, svg, words, bar), set: (text, part) => { words.textContent = text; far = Math.max(far, Math.min(1, part || 0)); fill.style.transform = 'scaleX(' + Math.max(0.04, far) + ')'; bar.setAttribute('aria-valuenow', String(Math.round(far * 100))); }, stop: () => svg.classList.remove('croc-go') };
}
