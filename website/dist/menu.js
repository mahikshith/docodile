// The search palette: one place that reaches every tool and every "x to y"
// conversion. Ctrl+K, "/" or the search field in the top bar opens it. Empty,
// it shows your recent tools (kept on this device only, never in the log),
// the popular ones and the categories. It never ends in a blank: when nothing
// matches it offers the closest tools and the full list.
import { FORMATS } from './convert.js';
import { searchAll, closest, POPULAR } from './search.js';
import { routeNote } from './notes.js';
import { categoryOf, sectionOf, allCards, SECTIONS } from './catalog.js';
import { tools } from './tools.js';

const $ = (id) => document.getElementById(id);
const RECENT_KEY = 'whitewash-recent';
const SVG = 'http://www.w3.org/2000/svg';
const LIMIT = 8;
let active = -1;

function iconFor(name) {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('aria-hidden', 'true'); svg.setAttribute('viewBox', '0 0 24 24');
  const use = document.createElementNS(SVG, 'use'); use.setAttribute('href', '#' + name); svg.append(use);
  return svg;
}
const el = (tag, className, text) => { const n = document.createElement(tag); if (className) n.className = className; if (text) n.textContent = text; return n; };

// Which shelf a result sits on, shown as a small tag at the right.
function shelf(href) {
  const group = categoryOf(href);
  const section = group && sectionOf(group.id);
  return section ? section.title : href.startsWith('#convert') ? 'Convert' : '';
}

let count = 0;
function row(href, iconName, title, line, note) {
  const link = el('a', 'pal-item'); link.href = href;
  link.id = 'pal-' + (count++); link.setAttribute('role', 'option'); link.setAttribute('aria-selected', 'false'); link.tabIndex = -1;
  const pic = el('span', 'pal-icon'); pic.append(iconFor(iconName));
  const body = el('span', 'pal-body');
  body.append(el('strong', '', title), el('small', '', line));
  if (note) body.lastChild.append(el('em', 'pal-via', ' · ' + note));
  link.append(pic, body);
  const tag = shelf(href);
  if (tag) link.append(el('span', 'pal-tag', tag));
  link.addEventListener('pointermove', () => setActive([...$('menu-results').querySelectorAll('.pal-item')].indexOf(link), false));
  return link;
}
const toolRow = (tool, note) => row('#' + tool.id, tool.icon, tool.title, tool.description.split(/(?<=\.)\s/)[0], note);
const routeRow = (from, to) => row('#convert?from=' + from + '&to=' + to, 'swap', FORMATS[from].label + ' to ' + FORMATS[to].label, routeNote(from, to).rows[0]?.[1] || 'Convert on this device');
const byHref = (href) => {
  const card = allCards().find((c) => c.href === href);
  if (card) return row(card.href, card.icon, card.title, card.description.split(/(?<=\.)\s/)[0]);
  const tool = tools.find((t) => '#' + t.id === href && t.state === 'ready');
  return tool ? toolRow(tool) : null;
};

function group(title, items) {
  const box = el('div', 'pal-group'); box.setAttribute('role', 'group');
  const head = el('p', 'pal-head', title); head.id = 'palh-' + (count++);
  box.setAttribute('aria-labelledby', head.id);
  box.append(head, ...items);
  return box;
}

// Recent tools: the last three tool pages opened in this browser. Only the
// address is kept, in localStorage; it is never written to the log.
export function recentTools() {
  try { const list = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]'); return Array.isArray(list) ? list.filter((h) => typeof h === 'string' && /^#[\w-]+(\?[\w=&-]*)?$/.test(h)).slice(0, 3) : []; } catch { return []; }
}
export function rememberTool(href) {
  if (!/^#[\w-]+(\?[\w=&-]*)?$/.test(href)) return;
  try { localStorage.setItem(RECENT_KEY, JSON.stringify([href, ...recentTools().filter((h) => h !== href)].slice(0, 3))); } catch { /* not kept; fine */ }
}

function emptyState() {
  const parts = [];
  const recent = recentTools().map(byHref).filter(Boolean);
  if (recent.length) parts.push(group('Recent', recent));
  parts.push(group('Popular', POPULAR.slice(0, 6).map((id) => tools.find((t) => t.id === id)).filter(Boolean).map((t) => toolRow(t))));
  const cats = el('div', 'pal-cats');
  cats.append(...SECTIONS.map((s) => { const a = el('a', 'chip', s.title); a.href = '#' + s.id; return a; }));
  const all = el('a', 'chip', 'All tools'); all.href = '#all'; cats.append(all);
  const box = group('Categories', []); box.append(cats); parts.push(box);
  return parts;
}

function showResults(query) {
  count = 0; active = -1;
  const box = $('menu-results');
  const q = query.trim();
  if (!q) { box.replaceChildren(...emptyState()); setActive(-1); return; }
  const results = searchAll(q, LIMIT);
  if (results.length) {
    box.replaceChildren(group(results.length === 1 ? '1 result' : results.length + ' results', results.map((r) => r.kind === 'tool'
      ? toolRow(r.tool, r.via?.length && !r.tool.title.toLowerCase().includes(r.via[0]) ? 'matched “' + r.via[0] + '”' : '')
      : routeRow(r.from, r.to))));
    if (results.length < 4) box.append(browseAll('Not what you need?'));
    setActive(0);
    return;
  }
  const near = closest(q);
  const fallback = near.every((t, i) => t.id === POPULAR[i]);
  box.replaceChildren(el('p', 'pal-none', 'No exact match for “' + q + '”.'), group(fallback ? 'Popular tools' : 'Closest tools', near.map((t) => toolRow(t))), browseAll('Or look through every tool:'));
  setActive(0);
}

function browseAll(text) {
  const box = el('p', 'pal-more', text + ' ');
  const a = el('a', 'link-button', 'Browse all ' + allCards().length + ' tools'); a.href = '#all';
  box.append(a);
  return box;
}

function setActive(i, scroll = true) {
  const items = [...$('menu-results').querySelectorAll('.pal-item')];
  active = items.length ? Math.max(-1, Math.min(items.length - 1, i)) : -1;
  items.forEach((item, n) => item.setAttribute('aria-selected', String(n === active)));
  const on = items[active];
  if (on) { $('menu-search').setAttribute('aria-activedescendant', on.id); if (scroll) on.scrollIntoView({ block: 'nearest' }); }
  else $('menu-search').removeAttribute('aria-activedescendant');
}

export function closeSearch() { if ($('palette').open) $('palette').close(); }

export function openSearch(text = '') {
  const dialog = $('palette');
  if (!dialog.open) dialog.showModal();
  $('menu-search').value = text;
  showResults(text);
  $('menu-search').focus();
  const end = text.length; $('menu-search').setSelectionRange(end, end);
}

export function initMenu() {
  const input = $('menu-search');
  input.addEventListener('input', () => showResults(input.value));
  input.addEventListener('keydown', (event) => {
    const items = $('menu-results').querySelectorAll('.pal-item');
    if (event.key === 'ArrowDown') { event.preventDefault(); setActive(active + 1 >= items.length ? 0 : active + 1); }
    else if (event.key === 'ArrowUp') { event.preventDefault(); setActive(active <= 0 ? items.length - 1 : active - 1); }
    else if (event.key === 'Enter') { const on = items[active] || items[0]; if (on) { event.preventDefault(); on.click(); } }
  });
  $('menu-results').addEventListener('click', (event) => { if (event.target.closest('a')) closeSearch(); });
  $('palette').addEventListener('click', (event) => { if (event.target === $('palette')) closeSearch(); });
  $('palette-close').addEventListener('click', closeSearch);
  $('search-open').addEventListener('click', () => openSearch());
  document.addEventListener('keydown', (event) => {
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName) || document.activeElement?.isContentEditable;
    if ((event.key.toLowerCase() === 'k' && (event.metaKey || event.ctrlKey)) || (event.key === '/' && !typing)) { event.preventDefault(); openSearch(); }
  });
  // The count in the search field is the real one.
  const n = allCards().length;
  $('search-label').textContent = 'Search ' + n + ' tools';
  input.placeholder = 'Search ' + n + ' tools and conversions';
  if (/Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent)) for (const kbd of document.querySelectorAll('#search-open kbd')) kbd.textContent = '⌘ K';
}
