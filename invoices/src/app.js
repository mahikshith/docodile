// Docodile Invoices: starts the library, draws the bar, and shows the screen the address names.
//   #home  #invoices  #bills  #customers  #customer/<name>  #reports  #settings
//   #help  #work  #new/<kind>  #edit/<id>  #read  #read/<n>  #format  #scan
import { watch, note } from './log.js';
import { el, icon, toast, closeSheets, button } from './kit.js';
import { openLibrary } from './library.js';
import { loadStore } from './invoice-store.js';
import { isoDate, KINDS } from './invoice-model.js';
import { receiveFiles } from './handoff.js';
import { offerTour, leaveTour } from './tour.js';
import { canLogIn, watchDrive } from './drive.js';
import { moveTo } from './move.js';

watch();
const main = document.getElementById('main'), nav = document.getElementById('nav');
const TABS = [['home', 'Home', 'home'], ['invoices', 'Invoices', 'invoice'], ['bills', 'Bills', 'bill'], ['customers', 'Customers', 'people'], ['reports', 'Reports', 'chart'], ['settings', 'Settings', 'gear']];
const TAB_OF = { new: 'invoices', edit: 'invoices', read: 'bills', format: 'bills', scan: 'home', work: 'home', help: 'home', customer: 'customers' };
// Each screen is loaded when it is first opened, so Home is quick.
const SCREENS = {
  home: () => import('./home.js').then((m) => m.homeScreen), invoices: () => import('./books.js').then((m) => m.invoicesScreen), bills: () => import('./books.js').then((m) => m.billsScreen),
  customers: () => import('./people.js').then((m) => m.customersScreen), customer: () => import('./people.js').then((m) => m.customerScreen), reports: () => import('./reports.js').then((m) => m.reportsScreen), settings: () => import('./settings.js').then((m) => m.settingsScreen),
  notes: () => import('./notes.js').then((m) => m.notesScreen), work: () => import('./work.js').then((m) => m.workScreen), help: () => import('./help.js').then((m) => m.helpScreen),
  new: () => import('./maker.js').then((m) => m.newScreen), edit: () => import('./maker.js').then((m) => m.makerScreen), read: () => import('./reader.js').then((m) => m.readerScreen), format: () => import('./reformat.js').then((m) => m.formatScreen), scan: () => import('./scan-edit.js').then((m) => m.scanScreen),
};

const app = {
  lib: null, reads: [], handed: [],
  today: () => new Date(), iso: () => isoDate(new Date()),
  numbers: () => app.lib.meta.business?.settings?.numbers || 'en',
  go: (to) => { if (location.hash === '#' + to) show(); else location.hash = '#' + to; },
  swap: (to) => { history.replaceState(null, '', '#' + to); },
  refresh: () => show({ keep: true }),
};
// Where a screen lies: a deeper one comes from the right and goes back to the left, a tab comes from its own side.
const depth = (hash) => { const [name, arg] = hash.split('/'); return name === 'format' ? 3 : name === 'new' || name === 'edit' || name === 'read' && arg ? 2 : ['read', 'scan', 'work', 'notes', 'customer', 'settings', 'help'].includes(name) ? 1 : 0; };
const wayTo = (to, from) => { const deep = depth(to) - depth(from), tab = (h) => TABS.findIndex(([id]) => id === h.split('/')[0]); return deep > 0 ? 'deeper' : deep < 0 ? 'back' : tab(to) >= tab(from) ? 'right' : 'left'; };
let leave = null, run = 0, at = '', came = '';   // came: the screen this one was opened from, where Back goes

function drawNav(tab) {
  nav.replaceChildren(el('a', { class: 'nav-brand', href: '#home' }, el('img', { src: './mark.svg', width: 34, height: 34, alt: '' }), el('span', {}, 'Docodile Invoices')),
    ...TABS.map(([id, name, ic]) => el('a', { class: 'nav-tab' + (id === 'settings' ? ' nav-late' : ''), href: '#' + id, 'aria-current': id === tab ? 'page' : null }, id === tab ? el('i', { class: 'nav-plate' }) : null, icon(ic), el('span', {}, name))),
    el('a', { class: 'nav-more', href: '../' }, icon('box'), el('span', {}, 'More Docodile tools')));
}
// title, back link and buttons at the top of a screen.
app.top = (title, { back = '', actions = [], brand = false } = {}) => el('header', { class: 'top' + (brand ? ' top-brand' : '') }, back ? el('a', { class: 'btn btn-quiet btn-round', href: '#' + (came || back), 'aria-label': 'Back' }, icon('back')) : brand ? el('img', { class: 'top-mark off-rail', src: './mark.svg', width: 38, height: 38, alt: '' }) : null, el('h1', {}, brand ? [el('span', { class: 'off-rail' }, title), el('span', { class: 'on-rail' }, 'Home')] : title), el('div', { class: 'top-side' }, actions));

// The screen's main button floats above the thumb on a phone. On a wide screen it sits in the title bar.
const wide = matchMedia('(min-width:900px)');
function placeDock() { const dock = main.querySelector(':scope > .dock, .top-side > .dock'), side = main.querySelector('.top-side'); if (dock && side) (wide.matches ? side : main).append(dock); }
wide.addEventListener('change', placeDock);
// Screens fill the height there is. A short list leaves room, so the other things to do there come out of their menu as
// buttons that grow under it; a long one takes the room back, and on a wide screen they move beside it. Not while
// somebody searches: nothing should jump under their fingers.
const broad = matchMedia('(min-width:1200px)');
function fit() {
  const more = main.querySelector(':scope > .room'); if (!more || main.querySelector('.search input')?.value) return;
  main.classList.remove('beside'); main.classList.add('fitting'); more.hidden = true; const full = innerHeight - main.offsetHeight < 120; main.classList.remove('fitting');
  more.hidden = full && !broad.matches; main.classList.toggle('beside', full && broad.matches);
}
addEventListener('resize', fit);

async function show({ keep = false } = {}) {
  const mine = ++run, hash = location.hash.replace(/^#/, '') || 'home', cut = hash.indexOf('/'), name = cut < 0 ? hash : hash.slice(0, cut);
  let arg = cut < 0 ? '' : hash.slice(cut + 1);
  try { arg = decodeURIComponent(arg); } catch { /* a broken address is used as it is */ }
  if (!Object.hasOwn(SCREENS, name)) { location.replace('#home'); return; }
  try { await leave?.(); } catch (error) { note('error', 'Leaving a screen failed: ' + error.message); }
  leave = null;
  if (!keep) { closeSheets(); leaveTour(); }
  if (at && at !== hash) came = depth(at) < depth(hash) ? at : depth(at) > depth(hash) ? '' : came;
  try {
    const screen = await SCREENS[name]();
    if (mine !== run) return;
    const got = await screen(app, arg);
    if (mine !== run || !got) return;
    // Drawn again in place, what was open stays open.
    const y = window.scrollY, from = at, rows = () => [...main.querySelectorAll('.fold-row')], opened = keep && from === hash ? rows().filter((d) => d.open).map((d) => d.querySelector('.fold-name').textContent) : [], swap = () => {
      main.className = 'main main-' + name; main.replaceChildren(...[got.node].flat().filter(Boolean));
      for (const d of rows()) if (opened.includes(d.querySelector('.fold-name').textContent)) d.open = true;
      placeDock(); fit();
      drawNav(TAB_OF[name] || name);
      document.body.dataset.screen = name;
      if (keep && from === hash) window.scrollTo(0, y); else { window.scrollTo(0, 0); if (from) main.focus({ preventScroll: true }); }
      got.ready?.();
      offerTour(app, name, arg);
    };
    leave = got.leave || null; at = hash;
    document.title = (got.title ? got.title + ' · ' : '') + 'Docodile Invoices';
    if (keep || !from) swap(); else moveTo({ main, from, to: hash, way: wayTo(hash, from), swap });
  } catch (error) {
    if (mine !== run) return;
    note('error', 'A screen could not be drawn: ' + (error?.message || error), { screen: name });
    main.replaceChildren(app.top('That didn’t open'), el('p', { class: 'sheet-words' }, 'Your invoices are safe on this device. ' + (navigator.onLine === false ? 'You are offline, and this part was never opened before. Go online once to load it.' : 'Try again, and if it keeps happening copy the log in Settings.')), button('Try again', () => location.reload(), { kind: 'main' }));
    drawNav(name);
  }
}

async function start() {
  const local = (() => { try { return window.localStorage; } catch { return null; } })();
  app.lib = await openLibrary({ legacy: () => loadStore(local) });
  // A browser may clear a site's storage when the disk is full. Asking for it to be kept is quiet on most, and only done once there is something to keep.
  if (app.lib.docs.size && navigator.storage?.persist) navigator.storage.persisted().then((kept) => { if (!kept) return navigator.storage.persist(); }).catch(() => {});
  app.lib.onChange((what) => { if (what === 'problem' && app.lib.problem) toast(app.lib.problem + ' Save a backup in Settings before you close this page.', { bad: true, time: 12000 }); if (what !== 'problem') channel?.postMessage(what); });
  // The same app open in two tabs: the other one is told, so neither shows old amounts.
  const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel('docodile-invoices') : null;
  let soon = 0;
  if (channel) channel.onmessage = () => { clearTimeout(soon); soon = setTimeout(async () => { await app.lib.reload(false); if (document.body.dataset.screen !== 'edit' && document.body.dataset.screen !== 'new' && !document.querySelector('dialog[open]')) show({ keep: true }); }, 250); };
  addEventListener('hashchange', () => show());
  // The skip link and stray anchors must not count as a screen.
  document.querySelector('.skip').addEventListener('click', (event) => { event.preventDefault(); main.focus(); });
  addEventListener('dragover', (event) => { if ([...(event.dataTransfer?.types || [])].includes('Files')) event.preventDefault(); });
  addEventListener('drop', (event) => { if (event.defaultPrevented || !event.dataTransfer?.files.length) return; event.preventDefault(); app.handed = [...event.dataTransfer.files]; app.go('read'); });
  app.handed = await receiveFiles().catch(() => []);
  await show();
  if (canLogIn()) watchDrive(app);
  if (!app.lib.kept) toast('This browser won’t keep your invoices (private window?). Download what you make.', { bad: true, time: 12000 });
  if (!window.docodilePhone && (location.protocol === 'https:' || /^(localhost|127\.)/.test(location.hostname))) navigator.serviceWorker?.register('./sw.js').catch(() => {});
}
app.kinds = KINDS;
window.docodileInvoices = app;
start().catch((error) => { note('error', 'The app did not start: ' + error.message); main.replaceChildren(app.top('Your invoices couldn’t be opened'), el('p', { class: 'sheet-words' }, 'They are still on this device. Close other tabs of this app, then try again.'), button('Try again', () => location.reload(), { kind: 'main' })); });
