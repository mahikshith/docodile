// The Docodile croc, alive: the working screen (the croc chews through the
// pages while real progress shows underneath), the logo in the app bar (an
// occasional blink, a chomp when tapped or pulled), the launch moment (the
// splash logo flies into the app bar) and the welcome's first slide.
//
// Drawn from website/dist/mark.svg's shapes, on the mark's 64-unit grid. Every
// moving part is its own small layer and moves only by transform and opacity
// through the Web Animations API, so the compositor keeps the croc chewing
// smoothly even while an engine keeps the main thread busy.
import { reducedMotion } from './kit.js';

const NS = 'http://www.w3.org/2000/svg';
const svgOf = (viewBox, markup, className) => {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', viewBox); svg.setAttribute('aria-hidden', 'true'); svg.setAttribute('focusable', 'false');
  if (className) svg.setAttribute('class', className);
  svg.innerHTML = markup;
  return svg;
};
const div = (className, ...kids) => { const d = document.createElement('div'); d.className = className; d.append(...kids); return d; };
const box = (node, x, y, w, h) => { Object.assign(node.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' }); return node; };

// ---------- The mark's shapes, split at the mouth ----------
// The jaw hinge is at (14, 40). Upper jaw: the head above the mouth, the eye
// bump, the folded corner and three teeth. Lower jaw: below, with two teeth.
const UPPER = '<path class="cr-skin" d="M7 40.6V32q0-7 8-7h30l11 11v4.6Z"/><circle class="cr-skin" cx="20.5" cy="25" r="8.5"/>'
  + '<ellipse class="cr-sheen" cx="22" cy="21" rx="6" ry="3.4"/><path class="cr-fold" d="M45 25v8q0 3 3 3h8Z"/>'
  + '<path class="cr-tooth" d="M52 40l-2.5 3.6L47 40ZM43 40l-2.5 3.6L38 40ZM34 40l-2.5 3.6L29 40Z"/>'
  + '<path class="cr-lip" d="M56 40H29M29 40h-6q-3.5 0-5-3.5"/>';
const LOWER = '<path class="cr-tooth" d="M43.8 40l1.2-2.6 1.2 2.6ZM34.8 40l1.2-2.6 1.2 2.6Z"/><path class="cr-jaw" d="M7 40h49v2q0 7-7 7H15q-8 0-8-7Z"/>';
// The open mouth: a wedge that lines up with the jaws when they are fully open.
const MOUTH = '<path class="cr-mouth" d="M14 40L51.5 23.5Q54 35 54 46.5Z"/><ellipse class="cr-tongue" cx="38" cy="44.6" rx="10" ry="2.4"/>';
const EYE = '<g class="cr-open"><circle class="cr-white" cx="22" cy="24" r="4.4"/><circle class="cr-pupil" cx="23" cy="24.4" r="2.2"/><circle class="cr-glint" cx="23.8" cy="23.4" r=".7"/></g>'
  + '<path class="cr-happy" d="M18.6 25.4q3.4-4.2 6.8 0"/>';

// A croc head of layers at scale s (CSS px per mark unit). Returns the parts.
export function crocHead(s, { slot } = {}) {
  const part = (cls, x, y, w, h, markup) => box(div('cr-part ' + cls, svgOf(`${x} ${y} ${w} ${h}`, markup)), x * s, y * s, w * s, h * s);
  const hinge = (node, x, y) => { node.style.transformOrigin = (14 - x) * s + 'px ' + (40 - y) * s + 'px'; return node; };
  const mouth = hinge(part('cr-mouth-l', 14, 22, 41, 26, MOUTH), 14, 22);
  const lower = hinge(part('cr-lower', 7, 37, 49, 12, LOWER), 7, 37);
  const upper = hinge(part('cr-upper', 6, 16, 51, 28, UPPER), 6, 16);
  const eye = box(div('cr-eye', svgOf('17 19 10 10', EYE)), 11 * s, 3 * s, 10 * s, 10 * s);
  const flash = box(div('cr-flash'), 9 * s, 1 * s, 14 * s, 14 * s);
  upper.append(flash, eye);
  const head = div('cr-head', mouth, ...(slot ? [slot] : []), lower, upper);
  box(head, 0, 0, 64 * s, 52 * s);
  return { head, upper, lower, mouth, eye, flash };
}

// ---------- Pages the croc eats and makes ----------
const LINES = '<path class="pg-line" d="M7 13h17M7 18h22M7 23h20M7 28h14"/>';
const sheet = (body = LINES) => '<path class="pg-paper" d="M3 1h22l8 8v34a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V3a2 2 0 0 1 2-2Z"/><path class="pg-fold" d="M25 1v6a2 2 0 0 0 2 2h6Z"/>' + body;
const badge = (kind, label) => `<rect class="pg-badge ${kind}" x="4" y="33" width="19" height="9" rx="2.2"/><text class="pg-label" x="13.5" y="39.9">${label}</text>`;
const PAGES = {
  pdf: sheet() + badge('pdf', 'PDF'),
  doc: sheet() + badge('doc', 'DOC'),
  signed: sheet('<path class="pg-line" d="M7 13h17M7 18h22"/><path class="pg-ink" d="M6 29c3-6 4-9 6-9s0 7 2 7 3-4 5-4 1 3 3 3 3-2 5-2"/>') + badge('pdf', 'PDF'),
  photo: '<rect class="pg-photo" x="1" y="5" width="32" height="36" rx="4"/><path class="pg-hill" d="M1 34l9-10 7 7 5-4 11 9v1a4 4 0 0 1-4 4H5a4 4 0 0 1-4-4Z"/><circle class="pg-sun" cx="24" cy="14" r="3.5"/>',
  paper: '<rect class="pg-table" x="0" y="3" width="34" height="40" rx="4"/><path class="pg-paper" d="M8 8l19 2-2 28-18-2Z"/><path class="pg-line" d="M11 15l11 1M10.6 20l12 1.2M10.3 25l9 .9"/>',
  stack: '<g transform="translate(-4 4) rotate(-8 17 23)">' + sheet() + '</g><g transform="translate(3 2) rotate(6 17 23)">' + sheet() + '</g>' + sheet() + badge('pdf', 'PDF'),
  thick: '<path class="pg-paper pg-under" d="M7 5h22l4 4v36a2 2 0 0 1-2 2H7Z"/><path class="pg-paper pg-under" d="M5 3h22l6 6v35a2 2 0 0 1-2 2H5Z"/>' + sheet() + badge('pdf', 'PDF'),
  two: '<g transform="translate(-6 6) scale(.62)">' + sheet() + badge('pdf', 'PDF') + '</g><g transform="translate(16 6) scale(.62)">' + sheet() + badge('pdf', 'PDF') + '</g>',
};
// What goes in and what comes out, per tool screen. squeeze: the page comes out smaller.
const VARIANTS = {
  compress: { in: 'pdf', out: 'pdf', squeeze: true },
  'image-compress': { in: 'photo', out: 'photo', squeeze: true },
  merge: { in: 'stack', out: 'thick' },
  split: { in: 'pdf', out: 'two' },
  'word-to-pdf': { in: 'doc', out: 'pdf' },
  'pdf-to-word': { in: 'pdf', out: 'doc' },
  'images-to-pdf': { in: 'photo', out: 'pdf' },
  scan: { in: 'paper', out: 'pdf', shutter: true },
  sign: { in: 'pdf', out: 'signed' },
};
const page = (kind, cls) => div('cr-page ' + cls, svgOf('-2 0 38 48', PAGES[kind] || PAGES.pdf));

// ---------- The working screen ----------
// Stage: 320 x 200 CSS px. The head sits in the middle facing right; pages slide
// in from the right into its mouth and come out of the back, changed.
const S = 3, HX = 64, HY = 4; // head scale and where its (0, 0) sits on the stage
const T = 1150; // one bite, ms
const SPRING = 'linear(0, 0.045, 0.155, 0.3, 0.456, 0.606, 0.741, 0.853, 0.94, 1.004, 1.047, 1.072, 1.082, 1.083, 1.076, 1.065, 1.052, 1.039, 1.027, 1.017, 1.008, 1.002, 0.998, 0.995, 0.993, 0.993, 0.993, 0.994, 0.995, 0.996, 0.997, 0.998, 1)';
const loop = (node, frames, options = {}) => node.animate(frames, { duration: T, iterations: Infinity, ...options });

export function chewer(screen) {
  const v = VARIANTS[screen] || VARIANTS.compress;
  const pageIn = page(v.in, 'cr-in');
  const headParts = crocHead(S, { slot: pageIn });
  const { head, upper, lower, mouth, eye, flash } = headParts;
  box(head, HX, HY, 64 * S, 52 * S);
  // The page meets the teeth at x = 47 on the mark, centred on the mouth line.
  box(pageIn, (47 - 0) * S - 4, 40 * S - 23, 38, 48);
  const pageOut = box(page(v.out, 'cr-out' + (v.squeeze ? ' squeezed' : '')), HX + 22 * S, HY + 40 * S - 23, 38, 48);
  const pop = box(page(v.out, 'cr-pop'), HX + 40 * S - 19, HY + 30 * S - 24, 38, 48);
  const pile = box(div('cr-pile', svgOf('-2 0 38 48', '<g transform="translate(3 4) rotate(-6 17 23)">' + sheet() + '</g>' + sheet())), 14, HY + 40 * S - 18, 38, 48);
  const halo = div('cr-halo');
  const shadow = div('cr-shadow');
  const stage = div('cr-stage', halo, shadow, pile, pageOut, head, pop);
  stage.setAttribute('aria-hidden', 'true');

  const anims = [];
  const calm = reducedMotion();
  if (!calm) {
    const shut = 'cubic-bezier(.55, 0, .9, .35)', open = 'cubic-bezier(.2, 0, 0, 1)';
    anims.push(
      loop(upper, [{ offset: 0, transform: 'rotate(0deg)', easing: open }, { offset: .3, transform: 'rotate(-25deg)' }, { offset: .43, transform: 'rotate(-25deg)', easing: shut }, { offset: .52, transform: 'rotate(2.5deg)', easing: 'ease-out' }, { offset: .6, transform: 'rotate(0deg)' }, { offset: 1, transform: 'rotate(0deg)' }]),
      loop(lower, [{ offset: 0, transform: 'rotate(0deg)', easing: open }, { offset: .3, transform: 'rotate(8deg)' }, { offset: .43, transform: 'rotate(8deg)', easing: shut }, { offset: .52, transform: 'rotate(-1deg)', easing: 'ease-out' }, { offset: .6, transform: 'rotate(0deg)' }, { offset: 1, transform: 'rotate(0deg)' }]),
      loop(mouth, [{ offset: 0, transform: 'scaleY(.06)', easing: open }, { offset: .3, transform: 'scaleY(1)' }, { offset: .43, transform: 'scaleY(1)', easing: shut }, { offset: .52, transform: 'scaleY(.06)' }, { offset: 1, transform: 'scaleY(.06)' }]),
      // The chew: the whole head squashes a little as the jaws meet (more when squeezing).
      loop(head, [{ offset: 0, transform: 'none' }, { offset: .5, transform: 'none', easing: 'ease-out' }, { offset: .56, transform: v.squeeze ? 'scale(1.04, .9)' : 'scale(1.02, .95)', easing: 'cubic-bezier(.3, 0, .2, 1)' }, { offset: .72, transform: 'none' }, { offset: 1, transform: 'none' }]),
      loop(shadow, [{ offset: 0, transform: 'scaleX(1)' }, { offset: .52, transform: 'scaleX(1)' }, { offset: .58, transform: 'scaleX(1.08)' }, { offset: .74, transform: 'scaleX(1)' }, { offset: 1, transform: 'scaleX(1)' }]),
      loop(pageIn, [{ offset: 0, transform: 'translateX(150px)', opacity: 1, easing: 'cubic-bezier(.2, 0, 0, 1)' }, { offset: .4, transform: 'translateX(0px) rotate(-4deg)', opacity: 1, easing: shut }, { offset: .52, transform: 'translateX(-34px) rotate(0deg) scale(.9)', opacity: 1 }, { offset: .53, transform: 'translateX(-34px) scale(.9)', opacity: 0 }, { offset: 1, transform: 'translateX(150px)', opacity: 0 }]),
      loop(pageOut, [{ offset: 0, transform: 'translateX(0px)', opacity: 0 }, { offset: .54, transform: 'translateX(0px)', opacity: 1, easing: 'cubic-bezier(.2, 0, 0, 1)' }, { offset: .84, transform: 'translateX(-104px) rotate(-6deg)', opacity: 1, easing: 'ease-in' }, { offset: .94, transform: 'translateX(-108px) translateY(6px) rotate(-6deg)', opacity: 1 }, { offset: 1, transform: 'translateX(-108px) translateY(8px) rotate(-6deg)', opacity: 0 }]),
      // A blink every third bite, between pages.
      eye.animate([{ offset: 0, transform: 'scaleY(1)' }, { offset: .78, transform: 'scaleY(1)' }, { offset: .8, transform: 'scaleY(.1)' }, { offset: .83, transform: 'scaleY(1)' }, { offset: 1, transform: 'scaleY(1)' }], { duration: T * 3, iterations: Infinity }),
    );
    anims.push(pile.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 240, delay: T * .9, fill: 'both' }));
    // Scanning: the eye is the shutter. It winks and flashes as each page goes in.
    if (v.shutter) anims.push(loop(flash, [{ offset: 0, opacity: 0, transform: 'scale(.4)' }, { offset: .44, opacity: 0, transform: 'scale(.4)' }, { offset: .48, opacity: .95, transform: 'scale(1)' }, { offset: .62, opacity: 0, transform: 'scale(1.3)' }, { offset: 1, opacity: 0, transform: 'scale(1.3)' }]));
  } else {
    pile.style.opacity = '1';
  }

  // ---------- Real progress, in words and a track ----------
  const fill = div('chew-fill'), shimmer = div('chew-shimmer');
  const track = div('chew-track', fill, shimmer);
  track.setAttribute('role', 'progressbar'); track.setAttribute('aria-label', 'Progress');
  const title = document.createElement('h2');
  const stepText = document.createElement('p'); stepText.className = 'step';
  const pct = document.createElement('span'); pct.className = 'pct';
  const line = div('chew-line', stepText, pct);
  const el = div('working', stage, div('chew-words', title, track, line));
  let shimmerAnim = null;
  const indeterminate = (on) => {
    track.classList.toggle('indeterminate', on);
    if (on && !shimmerAnim && !calm) shimmerAnim = shimmer.animate([{ transform: 'translateX(-100%)' }, { transform: 'translateX(260%)' }], { duration: 1300, iterations: Infinity, easing: 'cubic-bezier(.4, 0, .2, 1)' });
    if (!on && shimmerAnim) { shimmerAnim.cancel(); shimmerAnim = null; }
  };
  indeterminate(true);

  return {
    el,
    // title: the big line; text: the engine's own words ("Photo 3 of 17"); fraction 0–1 or null.
    set({ heading, text, fraction }) {
      if (heading != null) title.textContent = heading;
      if (text != null) stepText.textContent = text;
      const known = typeof fraction === 'number' && isFinite(fraction);
      indeterminate(!known);
      pct.textContent = known ? Math.round(Math.min(1, fraction) * 100) + '%' : '';
      if (known) {
        const f = Math.min(1, Math.max(0.02, fraction));
        fill.style.transform = 'scaleX(' + f + ')';
        track.setAttribute('aria-valuenow', String(Math.round(f * 100)));
      } else track.removeAttribute('aria-valuenow');
    },
    // The finish: one last bite, a grin, and the result page pops out with a spring.
    async finish() {
      indeterminate(false);
      fill.style.transform = 'scaleX(1)'; pct.textContent = '100%'; title.textContent = 'Done'; stepText.textContent = 'All chewed up';
      if (calm) return;
      for (const a of anims) a.cancel();
      const grin = { duration: 420, easing: SPRING, fill: 'forwards' };
      upper.animate([{ transform: 'rotate(0deg)' }, { transform: 'rotate(-12deg)' }], grin);
      lower.animate([{ transform: 'rotate(0deg)' }, { transform: 'rotate(4deg)' }], grin);
      mouth.animate([{ transform: 'scaleY(.06)' }, { transform: 'scaleY(.55)' }], grin);
      eye.classList.add('happy');
      head.animate([{ transform: 'none' }, { transform: 'translateY(-4px)' }, { transform: 'none' }], { duration: 420, easing: 'ease-out' });
      pile.style.opacity = '1';
      const out = pop.animate([{ transform: 'translate(0, 10px) scale(.3)', opacity: 0 }, { transform: 'translate(46px, -58px) rotate(8deg) scale(1.2)', opacity: 1 }], { duration: 560, easing: SPRING, fill: 'forwards' });
      await out.finished.catch(() => {});
      pop.style.viewTransitionName = 'done-mark';
    },
    stop() { for (const a of anims) a.cancel(); shimmerAnim?.cancel(); },
  };
}

// The big line for the working screen: "Chewing through photo 3 of 17" when the
// engine counts, otherwise the tool's own phrase.
export function headingFor(text, fallback) {
  const m = /\b(photo|page|file)s? (\d+) of (\d+)/i.exec(text || '');
  if (m) return 'Chewing through ' + m[1].toLowerCase() + ' ' + m[2] + ' of ' + m[3];
  if (/^Saving/.test(text || '')) return 'Saving to your phone';
  return fallback;
}

// ---------- The logo in the app bar ----------
// The mark itself (a green tile, a white croc), split at the mouth so it can bite.
const MARK = '<defs><linearGradient id="bm-grad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1bb36a"/><stop offset="1" stop-color="#0a7a44"/></linearGradient></defs><rect fill="url(#bm-grad)" width="64" height="64" rx="15"/><g transform="translate(0 .5)"><path class="bm-mouth" d="M14 40L58 26v20Z"/>'
  + '<g class="bm-lower"><path class="bm-croc" d="M8 40h48v2q0 7-7 7H15q-7 0-7-7Z"/></g>'
  + '<g class="bm-upper"><path class="bm-croc" d="M8 40.6V32q0-7 7-7h30l11 11v4.6Z"/><circle class="bm-croc" cx="20.5" cy="25" r="8.5"/>'
  + '<path class="bm-fold" d="M45 25v8q0 3 3 3h8Z"/><path class="bm-line" d="M56 40h-4l-2.5 3.6L47 40h-4l-2.5 3.6L38 40h-4l-2.5 3.6L29 40h-6q-3.5 0-5-3.5"/>'
  + '<circle class="bm-eye" cx="22" cy="24" r="3.1"/></g></g>';
export function brandMark() {
  const svg = svgOf('0 0 64 64', MARK, 'brand-mark');
  const upper = svg.querySelector('.bm-upper'), lower = svg.querySelector('.bm-lower'), mouth = svg.querySelector('.bm-mouth'), eyeDot = svg.querySelector('.bm-eye');
  let timer = 0;
  const live = () => svg.isConnected && !document.hidden && !reducedMotion();
  const blink = () => { if (live()) eyeDot.animate([{ transform: 'scaleY(1)' }, { transform: 'scaleY(.1)' }, { transform: 'scaleY(1)' }], { duration: 170, easing: 'ease-in-out' }); };
  // Now and then, never on a rhythm: between 5 and 12 seconds.
  const schedule = () => { clearTimeout(timer); timer = setTimeout(() => { if (!svg.isConnected) return; blink(); schedule(); }, 5000 + Math.random() * 7000); };
  const open = (amount) => {
    const a = Math.max(0, Math.min(1, amount));
    upper.style.transform = 'rotate(' + (-22 * a) + 'deg)';
    lower.style.transform = 'rotate(' + (6 * a) + 'deg)';
    mouth.style.transform = 'scaleY(' + Math.max(0.05, a) + ')';
  };
  const chomp = () => {
    if (!live()) return;
    const k = [{ transform: 'rotate(0deg)' }, { transform: 'rotate(-24deg)', offset: .35 }, { transform: 'rotate(3deg)', offset: .7 }, { transform: 'rotate(0deg)' }];
    upper.animate(k, { duration: 360, easing: 'cubic-bezier(.3, 0, .2, 1)' });
    lower.animate([{ transform: 'rotate(0deg)' }, { transform: 'rotate(7deg)', offset: .35 }, { transform: 'rotate(0deg)', offset: .7 }, { transform: 'rotate(0deg)' }], { duration: 360 });
    mouth.animate([{ transform: 'scaleY(.05)' }, { transform: 'scaleY(1)', offset: .35 }, { transform: 'scaleY(.05)', offset: .7 }, { transform: 'scaleY(.05)' }], { duration: 360 });
    setTimeout(blink, 420);
  };
  open(0);
  schedule();
  return { svg, blink, chomp, open };
}

// ---------- Launch: the splash's logo settles into the app bar ----------
// index.html draws #launch in the first frame, matching the phone's splash (the
// mark in the middle of a #f7f8fa screen). Here the mark flies to the logo in
// the app bar and the screen behind fades in. CSS removes #launch on its own
// after 3 s if this never runs.
export function launch() {
  const veil = document.getElementById('launch');
  if (!veil) return;
  const first = !sessionStorage.getItem('app-launched');
  sessionStorage.setItem('app-launched', '1');
  const mark = veil.querySelector('img');
  const target = document.querySelector('.welcome') ? null : document.querySelector('#app .topbar .brand-mark');
  const gone = () => veil.remove();
  if (!first || reducedMotion() || !mark || !target || !veil.animate) { veil.animate?.([{ opacity: 1 }, { opacity: 0 }], { duration: reducedMotion() ? 120 : 200 }).finished.then(gone, gone) ?? gone(); return; }
  const from = mark.getBoundingClientRect(), to = target.getBoundingClientRect();
  const dx = to.left + to.width / 2 - (from.left + from.width / 2), dy = to.top + to.height / 2 - (from.top + from.height / 2);
  target.style.opacity = '0';
  mark.animate([{ transform: 'none' }, { transform: 'translate(' + dx + 'px, ' + dy + 'px) scale(' + to.width / from.width + ')' }], { duration: 620, delay: 120, easing: SPRING, fill: 'forwards' });
  veil.querySelector('i')?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 380, delay: 220, easing: 'ease-out', fill: 'forwards' });
  document.getElementById('app').animate([{ opacity: 0, transform: 'translateY(12px)' }, { opacity: 1, transform: 'none' }], { duration: 460, delay: 240, easing: 'cubic-bezier(.05, .7, .1, 1)', fill: 'backwards' });
  setTimeout(() => { target.style.opacity = ''; gone(); }, 760);
}

// ---------- Welcome: the croc peeks in over the edge of a page ----------
export function peekingCroc() {
  const s = 3.2;
  const { head, upper, lower, mouth, eye } = crocHead(s);
  const edge = div('peek-edge');
  const scene = div('peek', div('peek-halo'), div('peek-mask', head), edge);
  scene.setAttribute('aria-hidden', 'true');
  if (!reducedMotion()) {
    head.animate([{ transform: 'translateY(105%)' }, { transform: 'translateY(105%)', offset: .25 }, { transform: 'none' }], { duration: 1000, easing: SPRING, fill: 'backwards' });
    eye.animate([{ transform: 'scaleY(1)' }, { transform: 'scaleY(.1)' }, { transform: 'scaleY(1)' }], { duration: 180, delay: 1250 });
    const bite = { duration: 420, delay: 1650, easing: 'cubic-bezier(.3, 0, .2, 1)' };
    upper.animate([{ transform: 'rotate(0deg)' }, { transform: 'rotate(-22deg)', offset: .4 }, { transform: 'rotate(2deg)', offset: .75 }, { transform: 'rotate(0deg)' }], bite);
    lower.animate([{ transform: 'rotate(0deg)' }, { transform: 'rotate(7deg)', offset: .4 }, { transform: 'rotate(0deg)', offset: .75 }, { transform: 'rotate(0deg)' }], bite);
    mouth.animate([{ transform: 'scaleY(.06)' }, { transform: 'scaleY(1)', offset: .4 }, { transform: 'scaleY(.06)', offset: .75 }, { transform: 'scaleY(.06)' }], bite);
  }
  return scene;
}
