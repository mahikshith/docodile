// Only in the Android app, on site.html (the website's page, packed by
// scripts/copy-site.mjs). The app's own screens are index.html; tools that
// don't have an app screen yet open their website page here, inside app chrome:
// a top bar with back to the app, no website menu, landing page or footer.
// The website's own files are not changed: this runs after app.js.
import { GROUPS } from './app-tools.js';
import { limitJobs } from './actions.js';

const $ = (id) => document.getElementById(id);
if (document.documentElement.dataset.app === 'android') start();

function start() {
  const hrefs = new Set(GROUPS.flatMap((g) => g.tools.map((t) => t.href)));
  const toolIds = new Set([...hrefs].map((h) => h.replace(/^#/, '').split('?')[0]));
  const inApp = (href) => hrefs.has(href) || href.split('?')[0] === '#convert' || toolIds.has(href.replace(/^#/, '').split('?')[0]);
  // "What do you want to do?" with a file lists only the app's jobs.
  limitJobs((job) => (job.tool ? toolIds.has(job.tool) : !!(job.to || job.convert || job.wipe)));
  const PAGES = ['help', 'privacy', 'security', 'log', 'offline'];

  // ---------- The app bar ----------
  const back = document.createElement('button');
  back.type = 'button'; back.className = 'app-back'; back.setAttribute('aria-label', 'Back');
  back.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12H5M11 6l-6 6 6 6"/></svg>';
  const title = document.createElement('h1');
  const bar = document.createElement('header');
  bar.className = 'app-bar'; bar.append(back, title);
  document.body.prepend(bar);
  const leave = () => { if (history.length > 1) history.back(); else location.replace('./index.html#tools'); };
  back.addEventListener('click', leave);
  for (const brand of document.querySelectorAll('a.brand')) brand.href = './index.html';

  const seen = new IntersectionObserver(([entry]) => bar.classList.toggle('quiet', entry.isIntersecting), { rootMargin: '-64px 0px 0px 0px' });
  const hasFile = () => $('hub-view')?.classList.contains('has-file');
  let incoming = false;
  function fix() {
    const path = location.hash.split('?')[0].replace(/^#/, '');
    // The website's landing, section and list pages belong to the app's screens.
    if ((path === '' || path === 'home') && !hasFile() && !incoming) { setTimeout(() => { if (!hasFile() && !incoming && !$('log-dialog')?.open) leave(); }, 0); return; }
    if (['all', 'use-cases', 'formats', 'developers', 'pdf', 'images', 'files', 'word', 'excel', 'powerpoint', 'invoices'].includes(path) || !$('notfound-view')?.hidden) { leave(); return; }
    setTimeout(() => {
      const view = [...document.querySelectorAll('main')].find((m) => !m.hidden && m.offsetParent !== null);
      const h1 = view?.querySelector('h1');
      const heading = h1?.textContent?.trim();
      title.textContent = path === 'log' ? 'Log' : path === 'home' ? 'Your file' : heading || 'Docodile';
      document.title = title.textContent + ' · Docodile';
      // The page shows its own big title; the bar's title comes in once that scrolls away.
      seen.disconnect();
      bar.classList.toggle('quiet', !!heading);
      if (heading) seen.observe(h1);
    }, 30);
  }
  window.addEventListener('hashchange', fix);
  fix();
  new MutationObserver(() => { if (['', '#home'].includes(location.hash) && !hasFile() && !incoming && !$('log-dialog')?.open) leave(); })
    .observe($('hub-view'), { attributes: true, attributeFilter: ['class'] });

  // ---------- Links to tools that aren't in the app ----------
  function tidy(root) {
    for (const card of root.querySelectorAll('#hub-tools .tool-card[href]')) if (!inApp(card.getAttribute('href'))) card.remove();
    for (const grid of root.querySelectorAll('#hub-tools .tool-group')) if (!grid.querySelector('.tool-card')) grid.remove();
    for (const link of root.querySelectorAll('.aside-links a[href]')) if (!inApp(link.getAttribute('href'))) link.closest('li')?.remove();
    for (const box of root.querySelectorAll('.aside-links')) if (box.querySelector('ul') && !box.querySelector('li')) box.remove();
    for (const done of root.querySelectorAll('.done-title')) {
      const tail = done.lastChild;
      if (tail?.nodeType === 3 && tail.textContent === ' to your downloads') tail.textContent = ' to your phone, in Documents › Docodile';
    }
  }
  new MutationObserver((changes) => { for (const c of changes) for (const n of c.addedNodes) if (n.nodeType === 1) tidy(n.parentElement || n); })
    .observe(document.body, { childList: true, subtree: true });
  tidy(document.body);

  // ---------- A file handed over by the app's screens (IndexedDB) ----------
  const open = indexedDB.open('docodile-app', 1);
  open.onupgradeneeded = () => open.result.createObjectStore('handoff');
  open.onsuccess = () => {
    const db = open.result, tx = db.transaction('handoff', 'readwrite'), store = tx.objectStore('handoff');
    const get = store.get('pending');
    get.onsuccess = () => {
      const item = get.result;
      store.delete('pending');
      if (!item || Date.now() - item.time > 5 * 60_000 || item.hash.split('?')[0] !== location.hash.split('?')[0]) return;
      const files = item.files.map((f) => new File([f.blob], f.name, { type: f.type }));
      incoming = true;
      setTimeout(() => load(files), 120);
    };
    tx.oncomplete = () => db.close();
  };
  // Into the tool page's own file picker, the same as choosing the files there.
  function load(files) {
    const view = [...document.querySelectorAll('main')].find((m) => !m.hidden && m.offsetParent !== null);
    const input = (location.hash === '#home' ? $('hub-input') : null) || view?.querySelector('input[type="file"]:not([capture])');
    incoming = false;
    if (!input) return;
    const list = new DataTransfer();
    for (const file of input.multiple ? files : files.slice(0, 1)) list.items.add(file);
    input.files = list.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }
}
