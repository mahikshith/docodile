// Screens live at addresses (#home, #tools, #files, #settings, #tool/merge,
// #file/<name>, #licences), so the phone's back button walks them through the
// web view's history (MainActivity: canGoBack / goBack). Sheets add their own
// entry (kit.pushLayer), so back closes a sheet first. Switching tabs doesn't
// pile up history: Home sits underneath at most one tab, and back from Home
// leaves the app.
import * as kit from './kit.js';

export const TABS = [
  { id: 'home', label: 'Home', icon: 'home' },
  { id: 'tools', label: 'Tools', icon: 'tools' },
  { id: 'files', label: 'Files', icon: 'files' },
  { id: 'settings', label: 'Settings', icon: 'settings' },
];
const builders = {};
export const register = (map) => Object.assign(builders, map);

export function route() {
  const key = location.hash.replace(/^#/, '') || 'home';
  const [name, ...rest] = key.split('/');
  return { key, name, arg: rest.length ? decodeURIComponent(rest.join('/')) : '' };
}
const isTab = (name) => TABS.some((t) => t.id === name);

let renderedKey = null, current = null;
const scrolls = new Map();
const app = () => document.getElementById('app');
const bar = () => document.getElementById('navbar');

export function render({ back = false, force = false } = {}) {
  const r = route();
  if (r.key === renderedKey && !force) return;
  const build = builders[r.name];
  if (!build) { history.replaceState(null, '', '#home'); return render({ force: true }); }
  if (renderedKey) scrolls.set(renderedKey, window.scrollY);
  const previous = current;
  renderedKey = r.key;
  const screen = build(r);
  current = screen;
  const tab = isTab(r.name);
  return kit.transition(() => {
    previous?.leave?.();
    app().replaceChildren(screen.el);
    bar().hidden = !tab;
    document.body.classList.toggle('with-nav', tab);
    for (const item of bar().querySelectorAll('[data-tab]')) {
      if (item.dataset.tab === r.name) item.setAttribute('aria-current', 'page'); else item.removeAttribute('aria-current');
    }
    window.scrollTo(0, back ? scrolls.get(r.key) || 0 : 0);
    if (!document.startViewTransition || kit.reducedMotion()) { screen.el.classList.add('enter'); }
    screen.shown?.();
    document.title = (screen.title ? screen.title + ' · ' : '') + 'Docodile';
  }, { back });
}
export const currentKey = () => renderedKey;

export async function go(hash, { replace = false } = {}) {
  if (kit.hasLayer()) await kit.dropAllLayers();
  history[replace ? 'replaceState' : 'pushState'](null, '', hash);
  return render();
}

// Back from a screen: the history entry below if there is one, else Home.
export function back() {
  if (history.length > 1) history.back();
  else go('#home', { replace: true });
}

// Tabs: Home → a tab adds one entry; tab → tab replaces it; → Home goes back to it.
export async function goTab(id) {
  const from = route().name;
  if (from === id) { window.scrollTo({ top: 0, behavior: kit.reducedMotion() ? 'auto' : 'smooth' }); return; }
  kit.haptic('tick');
  if (kit.hasLayer()) await kit.dropAllLayers();
  const onHome = sessionStorage.getItem('app-tab-over-home') === '1';
  if (id === 'home') {
    if (isTab(from) && onHome) { sessionStorage.removeItem('app-tab-over-home'); history.back(); return; }
    return go('#home', { replace: true });
  }
  if (from === 'home') { sessionStorage.setItem('app-tab-over-home', '1'); return go('#' + id); }
  return go('#' + id, { replace: isTab(from) });
}

export function drawNavbar() {
  const nav = bar();
  nav.replaceChildren(...TABS.map((tab) => {
    const item = el('a', tab);
    item.addEventListener('click', (event) => { event.preventDefault(); goTab(tab.id); });
    return item;
  }));
  function el(tag, tab) {
    const a = document.createElement('a');
    a.className = 'nav-item'; a.href = '#' + tab.id; a.dataset.tab = tab.id;
    const pill = document.createElement('span'); pill.className = 'pill'; pill.append(kit.icon(tab.icon));
    const label = document.createElement('span'); label.textContent = tab.label;
    a.append(pill, label);
    return a;
  }
}

export function start() {
  drawNavbar();
  window.addEventListener('popstate', () => {
    const closed = kit.popLayers();
    if (route().key === 'home') sessionStorage.removeItem('app-tab-over-home');
    if (route().key !== renderedKey) render({ back: true });
    else if (closed) { /* only a sheet closed */ }
  });
  if (!location.hash) history.replaceState(null, '', '#home');
  return render();
}
