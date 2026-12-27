// The tutorial: a light moves from one real button to the next, with a line on what each is for.
// It starts by itself on Home, in the maker and on the first bill, once each. "Skip" stops all of
// that for good, and the ? at the top of a screen brings its own walk back at any time.
import { el, button } from './kit.js';

const KEY = 'docodile-invoices-tour', AUTO = ['home', 'maker', 'bill'];
let kept = null;
const seen = () => {
  if (kept) return kept;
  try { const got = JSON.parse(localStorage.getItem(KEY) || '{}'); kept = { off: got?.off === true, seen: Array.isArray(got?.seen) ? got.seen.filter((x) => typeof x === 'string') : [] }; } catch { kept = { off: false, seen: [] }; }
  return kept;
};
const keep = (change) => { kept = { ...seen(), ...change }; try { localStorage.setItem(KEY, JSON.stringify(kept)); } catch { /* remembered until the page closes */ } };
export const forgetTour = () => keep({ off: false, seen: [] });

// Each step: what to point at (the first that shows), a heading, one or two short sentences. A step whose part is not on the screen is left out.
const part = (name) => '.form details[data-part="' + name + '"]', heading = (words) => () => [...document.querySelectorAll('#main .part-title')].find((h) => h.textContent === words)?.parentElement;
const row = (words) => () => [...document.querySelectorAll('#main .fold-row')].find((d) => d.querySelector('.fold-name').textContent === words);
const labelled = (words, root = '#main') => () => [...document.querySelectorAll(root + ' button, ' + root + ' a')].find((b) => b.textContent.trim() === words);
const WALKS = {
  home: [
    [null, 'Welcome', 'A quick look around? Ten seconds.'],
    ['.doors a[href="#new/invoice"]', 'Make an invoice', 'Who it is for, what you did. Done.'],
    ['.doors a[href="#read"]', 'Got a bill?', 'Take a photo. It gets typed up for you.'],
    [heading('Tools'), 'There is more', 'Quotes, hours, notes, and Excel both ways.'],
    ['.help', 'Lost?', 'Press this on any screen.'],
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
const doubt = () => !!document.querySelector('#main .doubt');
const walkOf = (screen, arg) => screen === 'read' && arg && doubt() ? '' : screen === 'new' || screen === 'edit' ? 'maker' : screen === 'read' && arg ? 'bill' : screen;
const target = ([find]) => { const node = typeof find === 'function' ? find() : find ? document.querySelector(find) : null; return node && node.getClientRects().length ? node : null; };
const stepsOn = (walk) => (WALKS[walk] || []).filter((step) => !step[0] || target(step));

let open = null;
export const endTour = () => open?.();

// The ? at the top of a screen, and the first walk by itself.
export function offerTour(app, screen, arg) {
  const walk = walkOf(screen, arg), side = document.querySelector('#main .top-side');
  if (!side || !WALKS[walk]) return;
  side.prepend(button('', () => startTour(app, walk), { ic: 'help', kind: 'quiet', cls: 'help', aria: 'Show me around this screen', tip: 'Show me around' }));
  if (AUTO.includes(walk) && !seen().off && !seen().seen.includes(walk) && !document.querySelector('dialog[open]')) startTour(app, walk, true);
}

export function startTour(app, walk, first = false) {
  endTour();
  const steps = stepsOn(walk); if (!steps.length) return;
  const from = document.activeElement, hole = el('div', { class: 'tour-hole', 'aria-hidden': 'true' }), card = el('div', { class: 'tour-card' }), node = el('dialog', { class: 'tour', 'aria-labelledby': 'tour-name', 'aria-describedby': 'tour-words' }, hole, card);
  let at = 0, frame = 0, was = '';
  keep({ seen: [...new Set([...seen().seen, walk])] });
  const end = (after) => { if (open !== quit) return; open = null; cancelAnimationFrame(frame); const messages = node.querySelector('#toasts'); if (messages) document.body.append(messages); node.close(); node.remove(); if (typeof after === 'function') after(); else if (from?.isConnected) from.focus?.({ preventScroll: true }); };
  const quit = () => end(), skip = () => { if (first) keep({ off: true }); end(); };
  const go = (to) => { if (to >= steps.length) return end(); at = Math.max(0, to); draw(); };

  // Follows its target while the page settles, scrolls or turns. The words go under it, over it or beside it, wherever there is room.
  function place() {
    const thing = target(steps[at]), W = innerWidth, H = innerHeight, w = card.offsetWidth, h = card.offsetHeight, gap = 14, edge = 12;
    let x = (W - w) / 2, y = (H - h) / 2, box = null;
    if (thing) {
      const r = thing.getBoundingClientRect(), pad = 6, top = Math.max(edge / 2, r.top - pad), left = Math.max(edge / 2, r.left - pad), right = Math.min(W - edge / 2, r.right + pad), tall = Math.max(60, H - h - gap - 2 * edge);
      box = { left, top, right, bottom: Math.min(H - edge / 2, r.bottom + pad, top + tall), round: Math.min(34, (parseFloat(getComputedStyle(thing).borderTopLeftRadius) || 16) + pad) };
      const middle = (from_, to, size, all) => Math.min(Math.max(edge, (from_ + to - size) / 2), Math.max(edge, all - size - edge));
      if (H - box.bottom >= h + gap + edge) { x = middle(left, right, w, W); y = box.bottom + gap; }
      else if (box.top >= h + gap + edge) { x = middle(left, right, w, W); y = box.top - gap - h; }
      else if (W - right >= w + gap + edge) { x = right + gap; y = middle(box.top, box.bottom, h, H); }
      else if (left >= w + gap + edge) { x = left - gap - w; y = middle(box.top, box.bottom, h, H); }
      else {
        // Too big to stand beside: light the end that leaves the most of it to see.
        const low = H - h - edge - gap, high = edge + h + gap;
        if (low - box.top >= box.bottom - high) { x = (W - w) / 2; y = H - h - edge; box.bottom = Math.max(box.top + 24, low); } else { x = (W - w) / 2; y = edge; box.top = Math.min(box.bottom - 24, high); }
      }
    } else if (steps[at][0]) { go(at + 1); return; }   // it went away meanwhile
    const now = [x, y, box && [box.left, box.top, box.right, box.bottom]].flat().map((n) => Math.round(n || 0)).join();
    if (now !== was) {
      was = now;
      card.style.transform = 'translate(' + Math.round(x) + 'px,' + Math.round(y) + 'px)';
      node.classList.toggle('tour-plain', !box);
      if (box) { hole.style.transform = 'translate(' + box.left + 'px,' + box.top + 'px)'; hole.style.width = box.right - box.left + 'px'; hole.style.height = box.bottom - box.top + 'px'; hole.style.borderRadius = box.round + 'px'; }
    }
    if (open === quit) frame = requestAnimationFrame(place);
  }
  function draw() {
    cancelAnimationFrame(frame); was = '';
    const [find, name, words] = steps[at], thing = target(steps[at]), last = at === steps.length - 1, hello = !find;
    if (thing) { const r = thing.getBoundingClientRect(); if (getComputedStyle(thing).position !== 'fixed' && !thing.closest('.nav') && (r.top < 90 || r.bottom > innerHeight - 110)) scrollTo({ top: scrollY + r.top - (r.height > innerHeight * .4 || innerHeight < 560 ? 84 : (innerHeight - r.height) / 2), behavior: 'instant' }); }
    const shown = steps.filter((s) => s[0]), mine = shown.indexOf(steps[at]);
    const begin = last && walk === 'home' && !app.lib.docs.size;   // nothing made yet: the last word is an invitation
    const next = begin ? button('Make my first invoice', () => end(() => app.go('new/invoice')), { kind: 'main', cls: 'tour-next' }) : button(hello ? 'Show me around' : last ? 'Done' : 'Next', () => go(at + 1), { kind: 'main', cls: 'tour-next' });
    card.replaceChildren(...[hello ? el('img', { class: 'tour-mark', src: './mark.svg', width: 56, height: 56, alt: '' }) : null, el('h2', { id: 'tour-name' }, name), el('p', { id: 'tour-words' }, words),
      hello || shown.length < 2 ? null : el('div', { class: 'tour-dots', role: 'img', 'aria-label': (mine + 1) + ' of ' + shown.length }, shown.map((_, i) => el('i', { class: i === mine ? 'on' : '' }))),
      el('div', { class: 'tour-foot' }, begin ? button('Done', quit, { kind: 'quiet', cls: 'tour-skip' }) : last ? null : button(hello || first ? 'Skip' : 'Close', skip, { kind: 'quiet', cls: 'tour-skip' }), el('span', { class: 'grow' }), at > 0 && !begin && steps[at - 1][0] ? button('', () => go(at - 1), { ic: 'back', aria: 'Back one step' }) : null, next)].filter(Boolean));
    card.classList.remove('tour-in'); void card.offsetWidth; card.classList.add('tour-in');
    place(); next.focus({ preventScroll: true });
  }
  node.addEventListener('cancel', (event) => { event.preventDefault(); skip(); });
  node.addEventListener('keydown', (event) => { if (event.key === 'ArrowRight' && at < steps.length - 1) go(at + 1); else if (event.key === 'ArrowLeft' && at > 0) go(at - 1); });
  // A tap on the lit part does what that part does; a tap in the dark goes on. The welcome waits for an answer.
  node.addEventListener('click', (event) => {
    if (event.target !== node || !steps[at][0]) return;
    const thing = target(steps[at]), r = hole.getBoundingClientRect(), hit = event.clientX >= r.left && event.clientX <= r.right && event.clientY >= r.top && event.clientY <= r.bottom;
    if (hit && thing?.matches('a, button:not(.help)')) end(() => thing.click()); else go(at + 1);
  });
  document.body.append(node); open = quit; node.showModal(); draw();
}
