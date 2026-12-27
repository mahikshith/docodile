// The croc: Docodile's own mark, drawn in parts so its jaw can move. It works while files are read
// (converter), stands in for a picture where a screen has nothing to show (croc), and bites a tick
// when something is finished (bite). Every loop moves only by transform and opacity, so it keeps
// going while the reader keeps the page busy.
import { el, reducedMotion } from './kit.js';

const NS = 'http://www.w3.org/2000/svg';
const shape = (tag, attrs, ...kids) => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); n.append(...kids); return n; };
const g = (cls, ...kids) => shape('g', { class: cls }, ...kids), path = (cls, d) => shape('path', { class: cls, d });
let count = 0;

// The two halves of the head. skin and jaw are what they are painted with.
const upper = (skin, shut) => g('croc-upper',
  shape('path', { ...skin, d: 'M8 40.4V33q0-8 8-8h28.6q1.7 0 2.9 1.2l7.6 7.6q.9.9.9 2.2v4.4Z' }), shape('circle', { ...skin, cx: 20.5, cy: 25, r: 8.5 }),
  path('croc-tooth', 'M52.4 40l-2.6 3.8L47.2 40ZM43.4 40l-2.6 3.8L38.2 40ZM34.4 40l-2.6 3.8L29.2 40Z'), shut ? path('croc-lid', 'M18.6 24.6q3.2 2.6 6.4 0') : shape('circle', { class: 'croc-eye', cx: 22, cy: 24, r: 3 }));
const lower = (jaw) => g('croc-lower', path('croc-tooth', 'M44.4 40.4l1.5-2.8 1.5 2.8ZM35.4 40.4l1.5-2.8 1.5 2.8Z'), shape('path', { ...jaw, d: 'M8 40h48v2.4q0 7.6-7.6 7.6H16q-8 0-8-8Z' }));
const sheetOf = (cls, x, y) => g(cls, shape('rect', { class: 'croc-paper', x, y, width: 17, height: 22, rx: 3.5 }), path('croc-ink', `M${x + 4} ${y + 6.5}h9M${x + 4} ${y + 11}h9M${x + 4} ${y + 15.5}h5.5`));

// Poses for screens with nothing on them: rest (nothing yet), hungry (give it a file), spit (it can't
// eat that), look (nothing matches), done (all finished).
export function croc(pose = 'rest') {
  const skin = { class: 'croc-skin' }, extra = {
    rest: () => [path('croc-z', 'M58 22h5l-5 6h5M67 12h6.5L67 20h6.5')],
    hungry: () => [sheetOf('croc-page', 62, 27)],
    spit: () => [sheetOf('croc-page', 64, 24), path('croc-no', 'M76 20l6 6M82 20l-6 6')],
    look: () => [shape('circle', { class: 'croc-glass', cx: 67, cy: 32, r: 8 }), path('croc-glass', 'M73 38l6 6')],
    done: () => [path('croc-tick', 'M61 33l5 5 10-11')],
  }[pose]();
  return shape('svg', { viewBox: '-2 6 92 52', class: 'croc croc-' + pose, 'aria-hidden': 'true' }, shape('ellipse', { class: 'croc-floor', cx: 34, cy: 55, rx: 27, ry: 2.4 }), ...extra, lower({ class: 'croc-jaw' }), upper(skin, pose === 'rest'));
}
// The head biting on a tick: beside "Paid in full" and the like.
export const bite = () => { const svg = shape('svg', { viewBox: '2 10 60 48', class: 'croc croc-bite', 'aria-hidden': 'true' }, path('croc-tick', 'M34 38l5 5 11-12'), lower({ class: 'croc-jaw' }), upper({ class: 'croc-skin' })); return svg; };

const SLOW = 6000, SHOW = 320, END = 760;
// While files are read or made: the croc eats the page (the person's own picture when there is one) and
// the ring closes with the real progress. A job that is over in a moment never shows it.
// set(words, part), page(blob), done() when it worked, stop() when it didn't.
export function converter({ label = 'Reading', foot = null } = {}) {
  const id = 'croc-page-' + ++count, still = reducedMotion(), ring = shape('circle', { class: 'ring-on', cx: 60, cy: 60, r: 54, pathLength: 100 });
  const food = sheetOf('croc-page', 53, 25), clip = shape('clipPath', { id }, shape('rect', { x: 53, y: 25, width: 17, height: 22, rx: 3.5 }));
  const head = shape('g', { class: 'croc-head', transform: 'translate(24.5 21.5) scale(1.12)' }, food, path('croc-tick', 'M34 37l5 5 11-12'), lower({ class: 'croc-jaw' }), upper({ class: 'croc-skin' }));
  const svg = shape('svg', { viewBox: '0 0 120 120', class: 'croc-work' + (still ? '' : ' croc-go'), 'aria-hidden': 'true' }, shape('defs', {}, clip), shape('circle', { class: 'ring-off', cx: 60, cy: 60, r: 54 }), ring, head);
  const words = el('p', { class: 'croc-words', role: 'status' }), left = el('p', { class: 'croc-left' }), bar = el('div', { class: 'croc-face', role: 'progressbar', 'aria-label': label, 'aria-valuemin': '0', 'aria-valuemax': '100' }, svg);
  const node = el('section', { class: 'croc-card' }, bar, words, left, foot), began = performance.now();
  let far = 0, over = false, url = '';
  node.classList.add('croc-wait');
  const timer = setTimeout(() => node.classList.remove('croc-wait'), SHOW);
  const rise = (part) => { far = Math.max(far, Math.min(1, part || 0)); bar.setAttribute('aria-valuenow', String(Math.round(far * 100))); ring.style.strokeDashoffset = String(100 - far * 100); };
  const free = () => { if (url) URL.revokeObjectURL(url); url = ''; };
  const stop = () => { over = true; clearTimeout(timer); svg.classList.remove('croc-go'); free(); };
  return {
    node, stop,
    // The very picture that is being read goes into the mouth. Anything that is no picture stays a drawn page.
    page(file) {
      food.querySelector('image')?.remove(); free();
      if (!/^image\/(png|jpe?g|webp)$/.test(file?.type || '') || file.size > 12e6) return;
      url = URL.createObjectURL(file); food.append(shape('image', { href: url, x: 53, y: 25, width: 17, height: 22, preserveAspectRatio: 'xMidYMid slice', 'clip-path': 'url(#' + id + ')' }));
    },
    set(text, part) {
      if (over) return;
      words.textContent = text; rise(part);
      // How long still, once it has run long enough to tell. In steps people can use, never a jumping count.
      const ran = performance.now() - began, rest = far > 0.12 ? ran / far * (1 - far) / 1000 : 0;
      left.textContent = ran > SLOW && rest > 4 ? (rest > 90 ? 'About ' + Math.round(rest / 60) + ' minutes left' : 'About ' + Math.ceil(rest / 10) * 10 + ' seconds left') : '';
    },
    // The ring closes and the jaw shuts on a tick: three quarters of a second, and only for a job people saw.
    async done(text = 'Done') {
      if (over) return;
      const seen = !node.classList.contains('croc-wait') && !still && node.isConnected;
      rise(1); stop(); if (!seen) return;
      words.textContent = text; left.textContent = ''; svg.classList.add('croc-end');
      await new Promise((ok) => setTimeout(ok, END));
    },
  };
}

// The ghost finger of the tutorial. Its tip is the top left of the box it is drawn in.
export const finger = () => shape('svg', { viewBox: '0 0 46 58', width: 40, height: 50, class: 'finger' }, shape('path', { d: 'M20 2a5.5 5.5 0 0 1 5.5 5.5V25l11.5 3.1a7 7 0 0 1 5.1 7.9l-1.9 12.2A8.5 8.5 0 0 1 31.8 55.5H22.4a9 9 0 0 1-7.3-3.7L5 37.9a4.6 4.6 0 0 1 6.7-6.2l2.8 2.5V7.5A5.5 5.5 0 0 1 20 2z' }));
