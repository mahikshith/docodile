// Pages with their own address: All tools (#all), Security, Privacy, Help,
// For AI apps and developers (#developers) and the not-found page. The All tools page is where "nothing hidden" lives:
// every card on the site, in its section and group, with a filter.
import { SECTIONS, allCards } from './catalog.js';
import { flowMark, icon } from './flow.js';
import { openSearch } from './menu.js';
import { fillPolicy, popularCards } from './landing.js';

const $ = (id) => document.getElementById(id);
const el = (tag, className, text) => { const n = document.createElement(tag); if (className) n.className = className; if (text) n.textContent = text; return n; };
const normal = (s) => String(s || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let rows = [];

function row(card, section, group) {
  const a = el('a', 'tool-row'); a.href = card.href;
  const body = el('span', 'tool-row-body');
  body.append(el('strong', '', card.title), el('small', '', String(card.description || '').split(/(?<=\.)\s/)[0]));
  a.append(flowMark(card.flow, card.icon), body);
  rows.push({ node: a, text: normal([card.title, card.description, card.tags, group.title, section.title].join(' ')) });
  return a;
}

function drawAll() {
  if ($('all-list').childElementCount) return;
  rows = [];
  const total = allCards().length;
  $('all-count').textContent = 'All ' + total + ' tools and conversions on the site, in one list. Type to narrow it.';
  $('all-chips').replaceChildren(...SECTIONS.map((s) => {
    const b = el('button', 'chip', s.title); b.type = 'button';
    b.addEventListener('click', () => { const t = $('all-' + s.id); t.scrollIntoView({ behavior: reduced.matches ? 'auto' : 'smooth' }); t.focus({ preventScroll: true }); });
    return b;
  }));
  $('all-list').replaceChildren(...SECTIONS.map((s) => {
    const box = el('section', 'all-section'); box.id = 'all-' + s.id; box.tabIndex = -1;
    const head = el('div', 'all-section-head');
    const h = el('h2', '', s.heading); const count = el('span', 'num', s.groups.reduce((n, g) => n + g.cards.length, 0) + ' tools');
    const open = el('a', 'link-button', 'Open the ' + s.title + ' page'); open.href = '#' + s.id;
    head.append(h, count, open);
    box.append(head, ...s.groups.map((g) => {
      const part = el('div', 'all-group');
      const list = el('div', 'tool-rows');
      list.append(...g.cards.map((c) => row(c, s, g)));
      part.append(el('h3', '', g.title), list);
      return part;
    }));
    return box;
  }));
  filter();
}

function filter() {
  const words = normal($('all-filter').value).split(/\s+/).filter(Boolean);
  let shown = 0;
  for (const r of rows) { const on = words.every((w) => r.text.includes(w)); r.node.hidden = !on; if (on) shown++; }
  for (const part of $('all-list').querySelectorAll('.all-group, .all-section')) part.hidden = !part.querySelector('.tool-row:not([hidden])');
  $('all-shown').textContent = words.length ? shown + (shown === 1 ? ' tool matches' : ' tools match') : '';
  $('all-none').hidden = shown > 0;
}

// Opening #all?q=scan starts with the filter filled in.
export function showAll(hash) {
  drawAll();
  const q = new URLSearchParams(hash.split('?')[1] || '').get('q');
  if (q !== null) { $('all-filter').value = q.slice(0, 80); filter(); }
}

export function showNotFound() {
  if (!$('notfound-popular').childElementCount) $('notfound-popular').replaceChildren(...popularCards());
}

export function initPages() {
  $('all-filter').addEventListener('input', filter);
  $('all-search').addEventListener('click', () => openSearch($('all-filter').value));
  $('notfound-search').addEventListener('click', () => openSearch());
  fillPolicy($('csp-security'));
  // In-page jumps on the Security page, without changing the address.
  document.addEventListener('click', (event) => {
    // "Copy" beside a code sample (the connector settings on #developers).
    const copy = event.target.closest('[data-copy]');
    if (copy) {
      const text = $(copy.dataset.copy).textContent;
      (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject(new Error('no clipboard'))).then(() => { copy.textContent = 'Copied'; setTimeout(() => { copy.textContent = 'Copy'; }, 2000); }, () => getSelection().selectAllChildren($(copy.dataset.copy)));
      return;
    }
    const jump = event.target.closest('[data-jump]');
    if (jump) { event.preventDefault(); const t = $(jump.dataset.jump); t.scrollIntoView({ behavior: reduced.matches ? 'auto' : 'smooth' }); t.focus({ preventScroll: true }); return; }
    const home = event.target.closest('[data-goto-home]');
    if (home) { event.preventDefault(); location.hash = 'home'; setTimeout(() => { const t = $(home.dataset.gotoHome); t?.scrollIntoView(); t?.focus({ preventScroll: true }); }, 60); }
  });
}
