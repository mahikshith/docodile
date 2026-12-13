// The homepage below the drop zone: popular tools, the shelves, how it works,
// the trust section with its live request count, real jobs and questions.
// Everything shown is either the site's own data or read from this browser;
// nothing is invented and nothing is sent anywhere.
import { allCards } from './catalog.js';
import { tools } from './tools.js';
import { POPULAR } from './search.js';
import { USE_CASES, stepLink } from './usecases.js';
import { flowMark, icon } from './flow.js';
import { shelves } from './site-nav.js';
import { openSearch } from './menu.js';
import { loadHub } from './hubs.js';
import { logEntries } from './log.js';

const $ = (id) => document.getElementById(id);
const el = (tag, className, text) => { const n = document.createElement(tag); if (className) n.className = className; if (text) n.textContent = text; return n; };
const firstSentence = (text) => String(text || '').split(/(?<=\.)\s/)[0];
const reduced = matchMedia('(prefers-reduced-motion: reduce)');

const cardFor = (id) => allCards().find((c) => c.href === '#' + id) || (() => { const t = tools.find((x) => x.id === id); return t && { href: '#' + t.id, title: t.title, description: t.description, icon: t.icon, flow: null }; })();

// A large tool card: in-and-out picture, name, one line, an arrow on hover.
export function bigCard(card) {
  const a = el('a', 'tool-card big'); a.href = card.href;
  const arrow = icon('arrow-right'); arrow.classList.add('card-arrow');
  a.append(flowMark(card.flow, card.icon), el('strong', '', card.title), el('small', '', firstSentence(card.description)), arrow);
  return a;
}
export const popularCards = () => POPULAR.map(cardFor).filter(Boolean).map(bigCard);

// A use case: icon, title, one line, numbered steps that open the tools.
export function useCaseCard(item, level = 3) {
  const card = el('article', 'usecase');
  const head = el('div', 'usecase-head');
  head.append(icon(item.icon), el('h' + level, '', item.title));
  const steps = el('ol', 'usecase-steps'); steps.setAttribute('aria-label', 'Steps');
  steps.append(...item.steps.map(stepLink).filter(Boolean).map((step) => { const li = el('li'); const a = el('a', '', step.title); a.href = step.href; a.dataset.tip = step.tip; li.append(a); return li; }));
  card.append(head, el('p', '', item.line), steps);
  return card;
}

function tile(shelf) {
  const box = el('article', 'cat-tile');
  const head = el('div', 'cat-head');
  const pic = el('span', 'cat-icon'); pic.append(icon(shelf.icon));
  const name = el('div'); name.append(el('h3', '', shelf.title), el('span', 'cat-count num', shelf.count + (shelf.count === 1 ? ' tool' : ' tools')));
  head.append(pic, name);
  const list = el('ul');
  list.append(...shelf.items.map((item) => { const li = el('li'); const a = el('a', '', item.title); a.href = item.href; li.append(a); return li; }));
  const more = el('a', 'cat-all'); more.href = shelf.main.href; more.append(el('span', 'cat-all-text', shelf.main.label), icon('arrow-right'));
  box.append(head, list, more);
  return box;
}

const CHIPS = [['Merge PDFs', '#pdf-merge'], ['Compress a PDF', '#pdf-compress'], ['PDF to Word', '#pdf-to-word'], ['Photo to text', '#ocr'], ['Make an invoice', '#invoice'], ['HEIC to JPG', '#convert?from=heic&to=jpg']];
const EXAMPLES = ['merge two PDFs', 'photo to text', 'make an invoice', 'shrink a PDF for email', 'iPhone photo to JPG', 'sign a contract'];

// The page's own security policy, read from the page, so it can never drift from what is enforced.
export function fillPolicy(target) {
  const csp = document.querySelector('meta[http-equiv="Content-Security-Policy"]')?.content || '';
  target.textContent = csp.split(/;\s*/).filter(Boolean).join(';\n') + ';';
}

// "This page since you opened it": the browser's own Resource Timing list.
function live() {
  const entries = [...performance.getEntriesByType('navigation'), ...performance.getEntriesByType('resource')];
  const hosts = new Map();
  for (const e of entries) {
    let host; try { const u = new URL(e.name); if (!/^https?:$/.test(u.protocol)) continue; host = u.host; } catch { continue; }
    hosts.set(host, (hosts.get(host) || 0) + 1);
  }
  const total = [...hosts.values()].reduce((a, b) => a + b, 0);
  const other = [...hosts.keys()].filter((h) => h !== location.host).length;
  $('live-requests').textContent = total.toLocaleString();
  $('live-other').textContent = String(other);
  $('live-cookies').textContent = String(document.cookie ? document.cookie.split(';').length : 0);
  $('live-hosts').replaceChildren(...[...hosts].map(([host, n]) => {
    const li = el('li', host === location.host ? 'same' : 'other');
    li.append(el('span', '', host === location.host ? host + ' (this site)' : host), el('span', 'num', n + (n === 1 ? ' request' : ' requests')));
    return li;
  }));
}

function speedLine() {
  const last = logEntries().reverse().find((e) => e.d && typeof e.d.ms === 'number' && e.a !== 'error' && !/failed/i.test(e.m));
  if (!last) return;
  const s = last.d.ms < 100 ? 'under a tenth of a second' : (last.d.ms / 1000).toFixed(1) + ' seconds';
  $('speed-line').textContent = 'Your last job on this device took ' + s + '. Nothing had to be uploaded first.';
}

export function initLanding() {
  const n = allCards().length;
  $('fact-count').textContent = String(n);
  $('see-all').textContent = 'See all ' + n + ' tools';
  $('closing-all').textContent = 'Browse all ' + n + ' tools';
  $('hero-chips').replaceChildren(...CHIPS.map(([text, href]) => { const li = el('li'); const a = el('a', 'chip', text); a.href = href; li.append(a); return li; }));
  $('popular-grid').replaceChildren(...popularCards());
  $('category-grid').replaceChildren(...shelves().map(tile));
  $('landing-cases').replaceChildren(...USE_CASES.filter((u) => ['job', 'form', 'lease', 'expenses', 'email', 'share'].includes(u.id)).map((u) => useCaseCard(u)));
  fillPolicy($('csp-home'));

  // The hero search hands what you type to the palette.
  const hero = $('hero-search');
  const hand = () => { const text = hero.value; hero.value = ''; openSearch(text); };
  hero.addEventListener('input', hand);
  hero.addEventListener('click', hand);
  hero.addEventListener('keydown', (event) => { if (event.key === 'Enter') { event.preventDefault(); hand(); } });
  let at = 0;
  const cycle = () => { if (reduced.matches || document.activeElement === hero || $('hub-view').hidden) return; at = (at + 1) % EXAMPLES.length; hero.placeholder = 'Try “' + EXAMPLES[at] + '”'; };
  setInterval(cycle, 3200);

  // "How to check" and the like scroll to the trust section.
  document.addEventListener('click', (event) => {
    const go = event.target.closest('[data-goto]');
    if (!go) return;
    const target = $(go.dataset.goto);
    if (target && !target.closest('[hidden]')) { target.scrollIntoView({ behavior: reduced.matches ? 'auto' : 'smooth', block: 'start' }); target.focus({ preventScroll: true }); }
  });
  $('closing-pick').addEventListener('click', () => $('hub-input').click());
  $('hub-photo').addEventListener('click', () => $('hub-camera').click());
  $('hub-camera').addEventListener('change', () => { const list = [...$('hub-camera').files]; $('hub-camera').value = ''; if (list.length) loadHub(list); });

  // The live panel updates while it is on screen.
  try { performance.setResourceTimingBufferSize(5000); } catch { /* older browsers keep the default */ }
  live(); speedLine();
  let timer = null;
  new IntersectionObserver(([entry]) => {
    clearInterval(timer);
    if (entry.isIntersecting) { live(); timer = setInterval(live, 2000); }
  }).observe($('trust'));
}
