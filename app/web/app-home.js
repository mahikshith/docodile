// Only in the Android app (<html data-app="android">, set by scripts/copy-site.mjs).
// The app opens on five tabs of hand-picked tools instead of the website's
// landing page. Tabs live at #app-scan, #app-pdf… so the phone's back button
// walks the address history. The website's own files are not changed: this
// file runs after app.js and adjusts the page around it.
import { tabCards, appScope, HOME_TAB, WEBSITE, tabHash } from './app-tools.js';
import { flowMark, icon } from './flow.js';
import { filterFromHash } from './catalog.js';
import { searchAll, closest, POPULAR } from './search.js';
import { recentTools } from './menu.js';
import { limitJobs } from './actions.js';
import { tools } from './tools.js';
import { FORMATS } from './convert.js';
import { routeNote } from './notes.js';
import * as island from './island.js';

const $ = (id) => document.getElementById(id);
const el = (tag, className, text) => { const n = document.createElement(tag); if (className) n.className = className; if (text) n.textContent = text; return n; };
const firstLine = (text) => String(text || '').split(/(?<=\.)\s/)[0];

if (document.documentElement.dataset.app === 'android') start();

function start() {
  const scope = appScope();
  const tabs = tabCards();
  // "What do you want to do?" after a file comes in lists only the app's jobs.
  limitJobs(scope.keepJob);

  // Website section pages, if anything links to one, open the matching tab.
  const SECTION_TAB = { pdf: 'pdf', files: 'convert', word: 'convert', excel: 'convert', powerpoint: 'convert', images: 'images', invoices: 'invoices' };
  const LEAVE = ['all', 'use-cases', 'formats', 'developers'];
  let lastTab = HOME_TAB, previous = '', current = location.hash, incoming = false;

  // ---------- The tab page and the tab bar ----------
  const view = el('main', 'page app-tab'); view.id = 'app-tab-view'; view.hidden = true;
  $('content').append(view);
  const bar = el('nav', 'app-tabs'); bar.id = 'app-tabs'; bar.setAttribute('aria-label', 'Tools'); bar.hidden = true;
  for (const tab of tabs) {
    const link = el('a', 'app-tab-link'); link.href = tabHash(tab.id); link.dataset.tab = tab.id;
    link.append(icon(tab.icon), el('span', '', tab.label));
    bar.append(link);
  }
  document.body.append(bar);
  // Switching tabs doesn't pile up history, so back leaves the app from a tab.
  bar.addEventListener('click', (event) => {
    const link = event.target.closest('a[data-tab]');
    if (!link) return;
    event.preventDefault();
    if (location.hash === link.hash) window.scrollTo(0, 0); else location.replace(link.hash);
  });

  function toolRow(card) {
    const link = el('a', 'app-tool'); link.href = card.href;
    const words = el('span', 'app-tool-words');
    words.append(el('strong', '', card.title), el('small', '', firstLine(card.description)));
    const go = icon('arrow-right'); go.classList.add('app-tool-go');
    link.append(flowMark(card.flow, card.icon), words, go);
    const li = el('li'); li.append(link);
    return li;
  }

  function moreRow() {
    const nav = el('nav', 'app-more'); nav.setAttribute('aria-label', 'More');
    const help = el('a', '', 'Help'); help.href = '#help';
    const privacy = el('a', '', 'Privacy'); privacy.href = '#privacy';
    const log = el('button', '', 'Log'); log.type = 'button';
    log.addEventListener('click', () => $('open-log')?.click());
    const web = el('a', 'app-web', 'More tools on the website'); web.href = WEBSITE; web.target = '_blank'; web.rel = 'noopener';
    nav.append(help, privacy, log, web);
    return nav;
  }

  function showTab(tab) {
    lastTab = tab.id;
    const head = el('header', 'app-tab-head');
    head.append(el('h1', '', tab.heading), el('p', '', tab.lede));
    const list = el('ul', 'app-tools'); list.setAttribute('aria-label', tab.heading + ' tools');
    list.append(...tab.cards.map(toolRow));
    view.replaceChildren(head, list, moreRow());
    view.hidden = false; bar.hidden = false;
    $('notfound-view').hidden = true;
    for (const link of bar.querySelectorAll('a')) {
      if (link.dataset.tab === tab.id) link.setAttribute('aria-current', 'page'); else link.removeAttribute('aria-current');
    }
    document.title = tab.heading + ' · Docodile';
  }

  // The tab a tool page goes back to: the one you came from if it has the tool.
  function tabFor(hash) {
    const plain = hash.split('?')[0];
    const has = (tab) => tab.cards.some((card) => card.href === hash || card.href === plain);
    return tabs.find((tab) => tab.id === lastTab && has(tab)) || tabs.find(has) || tabs.find((tab) => tab.id === lastTab);
  }

  const hasFile = () => $('hub-view').classList.contains('has-file');
  const atHome = () => ['', '#home'].includes(location.hash);

  // Runs after app.js has drawn the page for the address.
  function fix() {
    const path = location.hash.split('?')[0].replace(/^#/, '');
    const tab = tabs.find((t) => 'app-' + t.id === path);
    if (tab) { showTab(tab); return; }
    view.hidden = true; bar.hidden = true;
    if (path === '' || path === 'home') {
      // The homepage only shows here with a file on it ("What do you want to do?").
      if (!location.hash) location.replace(tabHash(lastTab));
      else setTimeout(() => { if (atHome() && !hasFile() && !incoming) location.replace(tabHash(lastTab)); }, 0);
      return;
    }
    if (filterFromHash(location.hash) || LEAVE.includes(path)) { location.replace(tabHash(SECTION_TAB[path] || lastTab)); return; }
    if (!$('notfound-view').hidden) { location.replace(tabHash(lastTab)); return; }
    // A tool page: its back button goes to the tab.
    const home = tabFor(location.hash);
    for (const back of document.querySelectorAll('.back-link')) {
      back.href = tabHash(home.id);
      back.lastChild.textContent = ' ' + home.label;
    }
  }
  window.addEventListener('hashchange', () => { previous = current; current = location.hash; fix(); });
  fix();
  // "Start over" on the file's jobs: back to the tab.
  new MutationObserver(() => { if (atHome() && !hasFile() && !incoming) location.replace(tabHash(lastTab)); })
    .observe($('hub-view'), { attributes: true, attributeFilter: ['class'] });

  // The back button on a tool page steps back if you came from that tab,
  // so the phone's back button doesn't return you to the tool afterwards.
  document.addEventListener('click', (event) => {
    const back = event.target.closest?.('.back-link');
    if (!back || !back.hash.startsWith('#app-')) return;
    event.preventDefault();
    if (previous === back.hash) history.back(); else location.replace(back.hash);
  }, true);

  // The logo opens the app's first tab, not the website's homepage.
  for (const brand of document.querySelectorAll('a.brand')) brand.href = tabHash(HOME_TAB);

  // ---------- Search: the app's tools, then the website ----------
  const results = $('menu-results'), input = $('menu-search');
  const cardByHref = new Map(tabs.flatMap((tab) => tab.cards.map((card) => [card.href, card])));
  const tabOf = (href) => tabs.find((tab) => tab.cards.some((card) => card.href === href));
  let count = 0;
  function palRow(href, iconName, title, line, external) {
    const link = el('a', 'pal-item'); link.href = href; link.id = 'app-pal-' + (count++);
    link.setAttribute('role', 'option'); link.setAttribute('aria-selected', 'false'); link.tabIndex = -1;
    if (external) { link.target = '_blank'; link.rel = 'noopener'; link.classList.add('app-web'); }
    const pic = el('span', 'pal-icon'); pic.append(icon(iconName));
    const body = el('span', 'pal-body'); body.append(el('strong', '', title), el('small', '', line));
    link.append(pic, body);
    const tab = !external && tabOf(href);
    if (tab) link.append(el('span', 'pal-tag', tab.label));
    return link;
  }
  const rowForTool = (tool) => {
    const card = cardByHref.get('#' + tool.id);
    return palRow('#' + tool.id, card?.icon || tool.icon, card?.title || tool.title, firstLine(card?.description || tool.description));
  };
  const rowForHref = (href) => {
    const card = cardByHref.get(href);
    if (card) return palRow(card.href, card.icon, card.title, firstLine(card.description));
    const tool = tools.find((t) => '#' + t.id === href && t.state === 'ready' && scope.toolIds.has(t.id));
    return tool ? rowForTool(tool) : null;
  };
  const rowForRoute = (from, to) => palRow('#convert?from=' + from + '&to=' + to, 'swap', FORMATS[from].label + ' to ' + FORMATS[to].label, routeNote(from, to).rows[0]?.[1] || 'Convert on this device');
  function group(title, items) {
    const box = el('div', 'pal-group'); box.setAttribute('role', 'group');
    const head = el('p', 'pal-head', title); head.id = 'app-palh-' + (count++);
    box.setAttribute('aria-labelledby', head.id);
    box.append(head, ...items);
    return box;
  }
  const website = () => group('Not here?', [palRow(WEBSITE, 'arrow-right', 'Find more tools on the website', 'Opens in your browser', true)]);

  function drawSearch() {
    count = 0;
    const q = input.value.trim();
    const parts = [];
    if (!q) {
      const recent = recentTools().filter(scope.inApp).map(rowForHref).filter(Boolean);
      if (recent.length) parts.push(group('Recent', recent));
      parts.push(group('Popular', POPULAR.filter((id) => scope.toolIds.has(id)).slice(0, 6).map((id) => tools.find((t) => t.id === id)).filter(Boolean).map(rowForTool)));
      const chips = el('div', 'pal-cats');
      chips.append(...tabs.map((tab) => { const a = el('a', 'chip', tab.label); a.href = tabHash(tab.id); return a; }));
      const box = group('Tabs', []); box.append(chips); parts.push(box);
    } else {
      const found = searchAll(q, 60).filter((r) => r.kind === 'route' || scope.toolIds.has(r.tool.id)).slice(0, 8);
      if (found.length) parts.push(group(found.length === 1 ? '1 result' : found.length + ' results', found.map((r) => r.kind === 'tool' ? rowForTool(r.tool) : rowForRoute(r.from, r.to))));
      else {
        const near = closest(q, 60).filter((t) => scope.toolIds.has(t.id)).slice(0, 5);
        const list = near.length ? near : POPULAR.filter((id) => scope.toolIds.has(id)).slice(0, 5).map((id) => tools.find((t) => t.id === id)).filter(Boolean);
        parts.push(el('p', 'pal-none', 'No exact match for “' + q + '”.'), group(near.length ? 'Closest tools' : 'Popular tools', list.map(rowForTool)));
      }
    }
    parts.push(website());
    parts[0].dataset.app = 'results';
    results.replaceChildren(...parts);
    const first = results.querySelector('.pal-item');
    if (first) { first.setAttribute('aria-selected', 'true'); input.setAttribute('aria-activedescendant', first.id); }
  }
  // menu.js draws its results; this draws the app's over them straight after.
  new MutationObserver(() => { if (results.firstElementChild?.dataset.app !== 'results') drawSearch(); })
    .observe(results, { childList: true });

  // ---------- Links to tools that aren't in the app ----------
  // "Every tool for this file" and "Often next" keep only the app's tools, and
  // the Done view says where the app saved the file.
  function tidy(root) {
    for (const card of root.querySelectorAll('#hub-tools .tool-card[href]')) if (!scope.inApp(card.getAttribute('href'))) card.remove();
    for (const grid of root.querySelectorAll('#hub-tools .tool-group')) if (!grid.querySelector('.tool-card')) grid.remove();
    for (const link of root.querySelectorAll('.aside-links a[href]')) if (!scope.inApp(link.getAttribute('href'))) link.closest('li')?.remove();
    for (const box of root.querySelectorAll('.aside-links')) if (box.querySelector('ul') && !box.querySelector('li')) box.remove();
    for (const title of root.querySelectorAll('.done-title')) {
      const tail = title.lastChild;
      if (tail?.nodeType === 3 && tail.textContent === ' to your downloads') tail.textContent = ' in Documents › Docodile';
    }
  }
  new MutationObserver((changes) => {
    for (const change of changes) for (const node of change.addedNodes) if (node.nodeType === 1) tidy(node.parentElement || node);
  }).observe(document.body, { childList: true, subtree: true });
  tidy(document.body);

  // ---------- Files shared into the app, or opened with it ----------
  const cap = window.Capacitor;
  const Shared = cap?.isNativePlatform?.() === true ? cap.Plugins?.SharedFiles : null;
  const seen = new Set();
  async function receive(data) {
    const fresh = (data?.files || []).filter((f) => f?.path && !seen.has(f.path));
    if (data?.skipped && !fresh.length) island.fail('That’s too big to open here', 'Files shared at once can be up to 500 MB in all.');
    if (!fresh.length) return;
    for (const f of fresh) seen.add(f.path);
    const files = [];
    for (const f of fresh) {
      try {
        const response = await fetch(cap.convertFileSrc('file://' + f.path));
        if (!response.ok) throw new Error('not read');
        const blob = await response.blob();
        files.push(new File([blob], f.name || 'file', { type: f.type || blob.type }));
      } catch { /* told below */ }
    }
    Shared.clear({ paths: fresh.map((f) => f.path) }).catch(() => {});
    if (files.length) openFiles(files);
    else island.fail('Couldn’t open that file', 'Try sharing it again, or open it from the tool.');
  }
  // The same path as choosing a file on the website's homepage: the file's
  // likely jobs as big cards, then "More you can do".
  function openFiles(files) {
    incoming = true;
    const load = () => {
      const picker = $('hub-input'), list = new DataTransfer();
      for (const file of files) list.items.add(file);
      picker.files = list.files;
      picker.dispatchEvent(new Event('change'));
      incoming = false;
    };
    if (location.hash === '#home') { load(); return; }
    const arrive = () => { if (location.hash !== '#home') return; window.removeEventListener('hashchange', arrive); load(); };
    window.addEventListener('hashchange', arrive);
    location.hash = 'home';
  }
  if (Shared) {
    Shared.addListener('shared', receive);
    Shared.getShared().then(receive).catch(() => {});
  }
}
