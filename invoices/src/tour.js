// The tutorial, in two kinds. A guide does a whole job with the person: a ghost finger shows where to press, they press
// the real thing, and it goes on over the next screen. A walk stays on one screen: a light moves from button to button
// with a line on what each is for. The first time, Home offers the guide to a first invoice; the maker and the first
// bill show their walk once. "Skip" stops all of that for good. The ? on a screen brings its walk back, and Help
// (help.js) has every guide.
import { el, button } from './kit.js';
import { finger } from './croc.js';

const KEY = 'docodile-invoices-tour', AUTO = ['hello', 'maker', 'bill'];
let kept = null;
const seen = () => {
  if (kept) return kept;
  try { const got = JSON.parse(localStorage.getItem(KEY) || '{}'); kept = { off: got?.off === true, seen: Array.isArray(got?.seen) ? got.seen.filter((x) => typeof x === 'string') : [] }; } catch { kept = { off: false, seen: [] }; }
  return kept;
};
const keep = (change) => { kept = { ...seen(), ...change }; try { localStorage.setItem(KEY, JSON.stringify(kept)); } catch { /* remembered until the page closes */ } };

// Each step: what to point at (the first that shows), a heading, one or two short sentences. A step whose part is not on the screen is left out.
const part = (name) => '.form details[data-part="' + name + '"]', heading = (words) => () => [...document.querySelectorAll('#main .part-title')].find((h) => h.textContent === words)?.parentElement;
const row = (words) => () => [...document.querySelectorAll('#main .fold-row')].find((d) => d.querySelector('.fold-name').textContent === words);
const labelled = (words, root = '#main') => () => [...document.querySelectorAll(root + ' button, ' + root + ' a')].find((b) => b.textContent.trim() === words);
const WALKS = {
  hello: [[null, 'Welcome', 'Make your first invoice with me. One minute.']],
  home: [
    ['.doors a[href="#new/invoice"]', 'Make an invoice', 'Who it is for, what you did. Done.'],
    ['.doors a[href="#read"]', 'Got a bill?', 'Take a photo. It gets typed up for you.'],
    [heading('Tools'), 'There is more', 'Quotes, hours, notes, and Excel both ways.'],
    ['.help', 'Lost?', 'Help is here, on every screen.'],
  ],
  maker: [
    [part('to'), 'Who is it for?', 'Next time it fills itself in.'],
    [part('lines'), 'What did you do?', 'A few words and a price.'],
    [part('from'), 'You, just once', 'Your name, address and logo.'],
    ['.maker-tabs', 'Make it yours', 'Looks, colours and language.'],
    [labelled('Money received', '.maker-head'), 'Been paid?', 'Press this.'],
    ['.dock .btn-main', 'Send it', 'By email or message, or save a file.'],
  ],
  bill: [
    ['.bill-state .chip', 'Do the sums agree?', 'If not, the reason is below.'],
    ['.pair .btn', 'Something wrong?', 'Type over it, or press this and point at the right words. It learns.'],
    ['.dock .btn-main', 'Save it', 'PDF, Word, Excel, Xero or QuickBooks.'],
  ],
  read: [
    ['.drop', 'Bring in your bills', 'Photos or PDFs, many at once.'],
    [() => [...document.querySelectorAll('.drop .btn-quiet')].pop(), 'Not in English?', 'Pick the language here.'],
    [() => document.querySelector('#main .line-row')?.closest('.card'), 'Check them', 'Open one to see it next to its page.'],
    ['.dock .btn-main', 'All in one go', 'Every bill in one Excel file.'],
  ],
  format: [
    [() => document.querySelector('.two-format .seg')?.parentElement, 'Which look?', 'As it came, or in your own design.'],
    ['.save-tiles', 'Pick a file', 'PDF to send, Word to edit, Excel for the numbers.'],
    ['.dock .btn-main', 'Save', 'Your original is never changed.'],
  ],
  invoices: [
    ['.search', 'Find any invoice', 'By customer, number, item or amount.'],
    ['.seg-scroll', 'Who has paid?', 'Unpaid and Overdue show who hasn’t.'],
    [() => document.querySelector('#main .line-row'), 'Open one', 'Mark it paid, send a reminder or copy it.'],
  ],
  bills: [
    [() => document.querySelector('#main .line-row')?.closest('.card') || document.querySelector('#main .empty'), 'Bills to pay', 'The ones you read and kept.'],
    ['.dock .btn-main', 'Add one', 'From a photo or a PDF.'],
  ],
  customers: [
    [() => document.querySelector('#main .line-row')?.closest('.card') || document.querySelector('#main .empty'), 'Your customers', 'Open one for a statement.'],
    [labelled('Add a customer'), 'Add one', 'Or just invoice them, and they appear.'],
  ],
  customer: [
    [labelled('New invoice'), 'Next invoice', 'Already filled in for them.'],
    [heading('Statement'), 'A statement', 'What you charged, what came in, what is owed.'],
  ],
  work: [
    [labelled('Start a timer'), 'Working now?', 'It counts even when the app is closed.'],
    ['.work-adds', 'Or note it later', 'Hours, costs and trips.'],
    [labelled('Make an invoice'), 'Then bill it', 'Tick what goes on.'],
  ],
  notes: [
    [labelled('Add a note'), 'Notes for yourself', 'Never printed or sent. Give one a day and Home reminds you.'],
    ['.noted', 'All in one place', 'From invoices, bills and customers too.'],
  ],
  reports: [
    ['.stats', 'Your money', 'Invoiced, received, bills and tax.'],
    [heading('Who owes you'), 'Who is late', 'Press a name to see their invoices.'],
    [labelled('Save to Excel'), 'For your accountant', 'All the numbers in one file.'],
    ['#main .empty', 'Nothing here yet', 'Send an invoice and it shows here.'],
  ],
  settings: [
    [() => document.querySelector('.me'), 'You, on every invoice', 'Fill it in once.'],
    [row('Backup'), 'Your safety net', 'One file. It also moves you to a new phone.'],
    [row('Colours'), 'Your colours', 'Four of them, night or day.'],
  ],
  scan: [
    ['.drop', 'Start with a page', 'Any photo, scan or PDF.'],
    ['.tools', 'How it looks', 'Letters, page size and margins.'],
    [() => document.querySelector('#main .block')?.closest('.card'), 'Change any word', 'Tap it and type.'],
    ['.dock .btn-main', 'Save it', 'As PDF, Word, Excel or text.'],
  ],
};
// A guide: its name, its sign, where it starts, and its steps. The fourth part of a step says what moves it on: press the
// thing, or type in it. A step with neither is only shown. A fifth part says when the step is needed at all.
const inFold = (words) => () => row(words)()?.querySelector('summary'), shows = (node) => !!node?.getClientRects().length, tileOf = (words) => () => [...document.querySelectorAll('#main .tile')].find((t) => t.textContent.trim() === words), inSheet = (find) => () => [...document.querySelectorAll('dialog.sheet[open]')].pop()?.querySelector(find);
const input = (k) => () => document.querySelector('.form [data-k' + k + ']')?.closest('.field, .line-what');
export const GUIDES = {
  invoice: { name: 'Make and send an invoice', ic: 'invoice', from: 'home', steps: [
    [() => [...document.querySelectorAll('#main a[href="#new/invoice"]')].find(shows), 'Press here', 'Every invoice starts here.', 'press'],
    [input('="to.name"'), 'Who is it for?', 'Type a name.', 'type'],
    [input('^="l.what."'), 'What did you do?', 'A few words will do.', 'type'],
    [input('^="l.p."'), 'Your price', 'The total adds itself up.', 'type'],
    [input('="from.name"'), 'And you?', 'Your name or business, just once.', 'type', (app) => !app.lib.meta.business?.from?.name?.trim()],
    ['.dock .btn-main', 'That’s it. Press here', 'Tax, dates and photos wait in the tiles.', 'press'],
    [inSheet('.save-main'), 'Send it', 'By email or message. Or save a file below.'],
  ] },
  bill: { name: 'Read a bill from a photo', ic: 'camera', from: 'home', steps: [
    ['.doors a[href="#read"]', 'Press here', 'The croc does the typing.', 'press'],
    ['.drop .btn-main', 'Pick the bill', 'A photo or a PDF. Then check it, and save.'],
  ] },
  excel: { name: 'Turn many bills into one Excel file', ic: 'sheet', from: 'home', steps: [
    [tileOf('Bills to Excel'), 'Press here', 'It takes many at once.', 'press'],
    ['.drop .btn-main', 'Pick them all', 'When they are read, press the button at the bottom.'],
  ] },
  paid: { name: 'Mark an invoice paid', ic: 'money', from: 'invoices/unpaid', needs: (app) => app.lib.list().some((d) => d.state === 'sent' && d.invoice.kind === 'invoice'), steps: [
    ['.rows .line-row', 'Open the invoice', 'Unpaid ones are listed here.', 'press'],
    [labelled('Money received', '.maker-head'), 'Press this when they pay', 'Late? “Remind” writes the message.'],
  ] },
  design: { name: 'Change how invoices look', ic: 'brush', from: 'new/invoice', steps: [
    [() => [...document.querySelectorAll('.maker-tabs [role="radio"]')].find((b) => b.dataset.v === 'design'), 'Press here', 'Looks, colours and language.', 'press'],
    ['.looks', 'Pick one', 'Your next invoices keep it.'],
  ] },
  quote: { name: 'Make a quote or a receipt', ic: 'text', from: 'home', steps: [
    [tileOf('Quote or receipt'), 'Press here', 'Eight kinds of papers.', 'press'],
    [inSheet('.menu-row'), 'Pick a kind', 'It works just like an invoice.'],
  ] },
  notes: { name: 'Keep a note or a photo', ic: 'note', from: 'notes', steps: [
    [labelled('Add a note'), 'Press here', 'Only you see your notes.', 'press'],
  ] },
  backup: { name: 'Keep a copy', ic: 'save', from: 'settings', steps: [
    [inFold('Backup'), 'Press here', 'So a lost phone loses nothing.', 'press'],
    [labelled('Save a backup'), 'Save the file', 'Keep it somewhere else, like your email.'],
  ] },
  colours: { name: 'Change the colours', ic: 'sun', from: 'settings', steps: [
    [inFold('Colours'), 'Press here', 'Black is only the start.', 'press'],
    ['.palettes', 'Pick yours', 'Night or day is just below.'],
  ] },
};
const doubt = () => !!document.querySelector('#main .doubt');
const walkOf = (screen, arg) => screen === 'read' && arg && doubt() ? '' : screen === 'new' || screen === 'edit' ? 'maker' : screen === 'read' && arg ? 'bill' : screen;
const target = ([find]) => { const node = typeof find === 'function' ? find() : find ? document.querySelector(find) : null; return node && node.getClientRects().length ? node : null; };
const stepsOn = (walk) => (WALKS[walk] || []).filter((step) => !step[0] || target(step));

let open = null, guiding = false;
export const endTour = () => open?.();
// The app went to another screen. A walk belongs to the one it was on; a guide goes along.
export const leaveTour = () => { if (!guiding) endTour(); };

// The ? at the top of a screen, and the first walk by itself.
export function offerTour(app, screen, arg) {
  const walk = walkOf(screen, arg), side = document.querySelector('#main .top-side');
  if (!side || !WALKS[walk]) return;
  side.prepend(walk === 'home' ? button('', () => app.go('help'), { ic: 'help', kind: 'quiet', cls: 'help', aria: 'Help', tip: 'Help' }) : button('', () => startTour(app, walk), { ic: 'help', kind: 'quiet', cls: 'help', aria: 'Show me around this screen', tip: 'Show me around' }));
  const by = walk === 'home' ? 'hello' : walk;
  if (AUTO.includes(by) && !seen().off && !seen().seen.includes(by) && !document.querySelector('dialog[open]')) startTour(app, by, true);
}
export async function startGuide(app, id, first = false) {
  const { from, steps } = GUIDES[id];
  endTour(); if (id === 'invoice') keep({ seen: [...new Set([...seen().seen, 'maker'])] });
  if (location.hash !== '#' + from && !(from === 'home' && !location.hash)) app.go(from);
  play(app, steps.filter((s) => !s[4] || s[4](app)), { first, guide: true });
}

export function startTour(app, walk, first = false) {
  endTour();
  const steps = stepsOn(walk); if (!steps.length) return;
  keep({ seen: [...new Set([...seen().seen, walk])] });
  play(app, steps, { first, hello: walk === 'hello' });
}

// A walk is a real dialog over the page. In a guide the page stays alive: only what is dark is out of reach.
function play(app, steps, { first = false, guide = false, hello = false } = {}) {
  const from = document.activeElement, hole = el('div', { class: 'tour-hole', 'aria-hidden': 'true' }), shade = el('div', { class: 'tour-shade' }), hand = el('div', { class: 'tour-hand', 'aria-hidden': 'true' }, el('i'), finger()), card = el('div', { class: 'tour-card', 'aria-live': guide ? 'polite' : null }), node = el('dialog', { class: 'tour' + (guide ? ' tour-guide' : ''), 'aria-labelledby': 'tour-name', 'aria-describedby': 'tour-words' }, guide ? shade : null, hole, card, hand);
  let at = 0, frame = 0, was = '', since = 0, met = false, lost = 0;
  const end = (after) => { if (open !== quit) return; open = null; guiding = false; cancelAnimationFrame(frame); for (const [name, run] of ears) document.removeEventListener(name, run, true); const messages = node.querySelector('#toasts'); if (messages) document.body.append(messages); node.close(); node.remove(); if (typeof after === 'function') after(); else if (!guide && from?.isConnected) from.focus?.({ preventScroll: true }); };
  const quit = () => end(), skip = () => { if (first) keep({ off: true }); end(); };
  const go = (to) => { if (to >= steps.length) return end(); at = Math.max(0, to); draw(); };
  const how = () => steps[at][3] || '';
  // What the person does on the page itself moves a guide on.
  const ears = guide ? [
    ['click', (event) => { if (how() === 'press' && target(steps[at])?.contains(event.target)) setTimeout(() => { if (open === quit) go(at + 1); }); }],
    ['keydown', (event) => { if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); skip(); } else if (event.key === 'Enter' && how() === 'type' && target(steps[at])?.contains(event.target)) { event.preventDefault(); go(at + 1); } }],
  ] : [];

  // Follows its target while the page settles, scrolls or turns. The words go under it, over it or beside it, wherever there is room.
  function place() {
    const thing = target(steps[at]), sight = window.visualViewport, W = innerWidth, H = Math.round(sight ? Math.min(innerHeight, sight.offsetTop + sight.height) : innerHeight), w = card.offsetWidth, h = card.offsetHeight, edge = 12;
    if (guide) {
      // The next screen may still be on its way. What was here and went means the person left.
      const now = performance.now();
      if (thing && !met) { met = true; meet(thing); }
      if (!thing) { lost ||= now; if (now - (met ? lost : since) > (met ? 600 : 5000)) { end(); return; } } else lost = 0;
      node.classList.toggle('tour-wait', !thing);
      if (!thing) { frame = requestAnimationFrame(place); return; }
    }
    let x = (W - w) / 2, y = (H - h) / 2, box = null, tip = null;
    if (thing) {
      const r = thing.getBoundingClientRect(), pad = 6, top = Math.max(edge / 2, r.top - pad), left = Math.max(edge / 2, r.left - pad), right = Math.min(W - edge / 2, r.right + pad);
      if (thing.matches('a, button, input, summary, .field')) tip = [r.left + r.width * (r.width > 160 ? .8 : .6), r.top + Math.min(r.height * .6, r.height - 8)];
      const gap = tip ? Math.max(14, tip[1] + 46 - r.bottom) : 14, tall = Math.max(60, H - h - gap - 2 * edge);
      box = { left, top, right, bottom: Math.min(H - edge / 2, r.bottom + pad, top + tall), round: Math.min(34, (parseFloat(getComputedStyle(thing).borderTopLeftRadius) || 16) + pad) };
      const middle = (from_, to, size, all) => Math.min(Math.max(edge, (from_ + to - size) / 2), Math.max(edge, all - size - edge));
      if (H - box.bottom >= h + gap + edge) { x = middle(left, right, w, W); y = box.bottom + gap; }
      else if (box.top >= h + 14 + edge) { x = middle(left, right, w, W); y = box.top - 14 - h; }
      else if (W - right >= w + gap + edge) { x = right + gap; y = middle(box.top, box.bottom, h, H); }
      else if (left >= w + gap + edge) { x = left - gap - w; y = middle(box.top, box.bottom, h, H); }
      else {
        // Too big to stand beside: light the end that leaves the most of it to see.
        const low = H - h - edge - gap, high = edge + h + gap;
        if (low - box.top >= box.bottom - high) { x = (W - w) / 2; y = H - h - edge; box.bottom = Math.max(box.top + 24, low); } else { x = (W - w) / 2; y = edge; box.top = Math.min(box.bottom - 24, high); }
      }
    } else if (steps[at][0]) { go(at + 1); return; }   // it went away meanwhile
    const now = [x, y, box && [box.left, box.top, box.right, box.bottom], W, H].flat().map((n) => Math.round(n || 0)).join();
    if (now !== was) {
      was = now;
      card.style.transform = 'translate(' + Math.round(x) + 'px,' + Math.round(y) + 'px)';
      node.classList.toggle('tour-plain', !box); hand.hidden = !tip;
      if (box) { hole.style.transform = 'translate(' + box.left + 'px,' + box.top + 'px)'; hole.style.width = box.right - box.left + 'px'; hole.style.height = box.bottom - box.top + 'px'; hole.style.borderRadius = box.round + 'px'; shade.style.clipPath = 'path(evenodd, "M0 0H' + W + 'V' + innerHeight + 'H0ZM' + box.left + ' ' + box.top + 'V' + box.bottom + 'H' + box.right + 'V' + box.top + 'Z")'; }
      if (tip) hand.style.transform = 'translate(' + Math.round(tip[0]) + 'px,' + Math.round(tip[1]) + 'px)';
    }
    if (open === quit) frame = requestAnimationFrame(place);
  }
  const reach = (thing) => { const r = thing.getBoundingClientRect(); if (getComputedStyle(thing).position !== 'fixed' && !thing.closest('.nav, .dock, dialog.sheet') && (r.top < 90 || r.bottom > innerHeight - 110)) scrollTo({ top: scrollY + r.top - (r.height > innerHeight * .4 || innerHeight < 560 ? 84 : (innerHeight - r.height) / 2), behavior: 'instant' }); };
  // The next thing of a guide is there: over a sheet the words have to be a dialog of their own.
  function meet(thing) {
    const over = !!thing.closest('dialog'); if (over !== node.matches(':modal')) { node.close(); if (over) node.showModal(); else node.show(); }
    reach(thing); if (how() === 'type') (thing.matches('input') ? thing : thing.querySelector('input, textarea'))?.focus({ preventScroll: true });
  }
  function draw() {
    cancelAnimationFrame(frame); was = ''; met = false; lost = 0; since = performance.now();
    const [find, name, words] = steps[at], thing = target(steps[at]), last = at === steps.length - 1;
    if (thing && !guide) reach(thing);
    const on = () => { if (hello) { end(() => startGuide(app, 'invoice', first)); return; } const now = how() === 'press' && target(steps[at]); if (now) now.click(); else go(at + 1); };
    const next = button(hello ? 'Show me' : last && !how() ? 'Done' : 'Next', on, { kind: 'main', cls: 'tour-next' });
    card.replaceChildren(...[hello ? el('img', { class: 'tour-mark', src: './mark.svg', width: 56, height: 56, alt: '' }) : null, el('h2', { id: 'tour-name' }, name), el('p', { id: 'tour-words' }, words),
      steps.length < 2 ? null : el('div', { class: 'tour-dots', role: 'img', 'aria-label': (at + 1) + ' of ' + steps.length }, steps.map((_, i) => el('i', { class: i === at ? 'on' : '' }))),
      el('div', { class: 'tour-foot' }, last && !hello && !how() ? null : button(hello || first || guide ? 'Skip' : 'Close', skip, { kind: 'quiet', cls: 'tour-skip' }), el('span', { class: 'grow' }), at > 0 && !guide ? button('', () => go(at - 1), { ic: 'back', aria: 'Back one step' }) : null, next)].filter(Boolean));
    card.classList.remove('tour-in'); void card.offsetWidth; card.classList.add('tour-in');
    place(); if (!guide) next.focus({ preventScroll: true });
  }
  node.addEventListener('cancel', (event) => { event.preventDefault(); skip(); });
  if (!guide) node.addEventListener('keydown', (event) => { if (event.key === 'ArrowRight' && at < steps.length - 1) go(at + 1); else if (event.key === 'ArrowLeft' && at > 0) go(at - 1); });
  // In a walk a tap on the lit part does what that part does; a tap in the dark goes on. The welcome waits for an answer.
  node.addEventListener('click', (event) => {
    if (event.target !== node || !steps[at][0]) return;
    const thing = target(steps[at]), r = hole.getBoundingClientRect(), hit = event.clientX >= r.left && event.clientX <= r.right && event.clientY >= r.top && event.clientY <= r.bottom;
    if (hit && thing?.matches('a, button:not(.help)')) end(() => thing.click()); else go(at + 1);
  });
  for (const [name, run] of ears) document.addEventListener(name, run, true);
  // In a guide a press in the dark points at the words again.
  shade.addEventListener('click', () => { card.classList.remove('tour-nudge'); void card.offsetWidth; card.classList.add('tour-nudge'); });
  document.body.append(node); open = quit; guiding = guide; if (guide) node.show(); else node.showModal(); draw();
}
