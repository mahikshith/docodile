// Home, Tools, Files, Settings, a file's preview, Licences and the welcome.
import * as kit from './kit.js';
import { el, icon, art, button, bytes, when, dayLabel, extOf } from './kit.js';
import { brandMark, peekingCroc } from './croc.js';
import * as store from './store.js';
import { GROUPS, QUICK, WEBSITE, toolByTitle } from '../app-tools.js';
import { go, goTab, back } from './nav.js';
import { openTool, tile, tools, groupOf, suggestionsFor, byScreen } from './open.js';
import { offer, pickFiles } from './incoming.js';

// ---------- Shared pieces ----------
const KIND_LABEL = { pdf: 'PDF', image: 'Image', word: 'Word', sheet: 'Sheet', slides: 'Slides', zip: 'ZIP', text: 'Text', other: 'File' };
export const extLabel = (name) => (extOf(name) || 'file').toUpperCase().slice(0, 4);
export function thumbEl(file, extra = '') {
  const box = el('div', { class: 'thumb kind-' + kit.kindOf(file.name) + (extra ? ' ' + extra : '') }, el('span', { class: 'badge', text: extLabel(file.name) }));
  const fill = (url) => { if (url) box.prepend(el('img', { src: url, alt: '' })); };
  if (file instanceof Blob) store.makeThumb(file, file.name).then(fill).catch(() => {});
  else store.thumbOf(file.name).then(fill);
  return box;
}
export const fileLine = (file) => [KIND_LABEL[file.kind || kit.kindOf(file.name)], bytes(file.size || 0), when(file.time)].filter(Boolean).join(', ');

function topbar(title, { backButton = false, actions = [] } = {}) {
  const bar = el('header', { class: 'topbar' },
    backButton ? button({ class: 'icon-btn', 'aria-label': 'Back', onclick: back }, icon('back')) : null,
    el('h1', { text: title }), ...actions);
  return bar;
}
// The top bar takes a tone when the page scrolls under it.
function watchScroll(screen, bar) {
  const onScroll = () => bar.classList.toggle('scrolled', window.scrollY > 4);
  window.addEventListener('scroll', onScroll, { passive: true });
  const leave = screen.leave;
  screen.leave = () => { window.removeEventListener('scroll', onScroll); leave?.(); };
  return screen;
}

// ---------- Home ----------
// The logo in the app bar is alive: it blinks now and then, bites when tapped,
// and opens its jaws as you pull the page down (let go far enough to refresh).
function brandBar() {
  const logo = brandMark();
  const brand = button({ class: 'brand no-ripple', 'aria-label': 'Docodile' }, logo.svg, el('span', { text: 'Docodile', 'aria-hidden': 'true' }));
  brand.addEventListener('click', () => { logo.chomp(); kit.haptic('tick'); window.scrollTo({ top: 0, behavior: kit.reducedMotion() ? 'auto' : 'smooth' }); });
  return { bar: el('header', { class: 'topbar' }, brand), logo };
}
function pullToRefresh(screen, logo, refresh) {
  const node = screen.el;
  let start = null, pulled = 0, armed = false;
  const LIMIT = 72;
  const onStart = (e) => { start = window.scrollY <= 0 && e.touches.length === 1 && !e.target.closest?.('.rail, .sheet, .welcome') ? e.touches[0].clientY : null; pulled = 0; armed = false; };
  const onMove = (e) => {
    if (start == null) return;
    const dy = e.touches[0].clientY - start;
    if (dy <= 0 || window.scrollY > 0) { if (pulled) settle(); start = dy <= 0 ? start : null; return; }
    pulled = LIMIT * 1.6 * (1 - Math.exp(-dy / (LIMIT * 2.2)));
    node.style.transform = 'translateY(' + pulled + 'px)';
    logo.open(pulled / LIMIT);
    if ((pulled >= LIMIT) !== armed) { armed = pulled >= LIMIT; if (armed) kit.haptic('snap'); }
  };
  const settle = () => {
    node.animate?.([{ transform: node.style.transform || 'none' }, { transform: 'none' }], { duration: 420, easing: kit.SPRING });
    node.style.transform = ''; logo.open(0); pulled = 0;
  };
  const onEnd = () => {
    if (start == null) return;
    start = null;
    if (!pulled) return;
    if (armed) { logo.chomp(); refresh(); }
    settle();
  };
  window.addEventListener('touchstart', onStart, { passive: true });
  window.addEventListener('touchmove', onMove, { passive: true });
  window.addEventListener('touchend', onEnd, { passive: true });
  window.addEventListener('touchcancel', onEnd, { passive: true });
  const leave = screen.leave;
  screen.leave = () => { for (const [t, f] of [['touchstart', onStart], ['touchmove', onMove], ['touchend', onEnd], ['touchcancel', onEnd]]) window.removeEventListener(t, f); leave?.(); };
  return screen;
}

export function home() {
  const first = !sessionStorage.getItem('app-home-seen');
  sessionStorage.setItem('app-home-seen', '1');
  const scanTool = toolByTitle('Scan pages with your phone');
  // The one product moment: a page under the scanner's corners, the one green card.
  const scan = button({ class: 'btn scan-cta' }, icon('camera'), 'Scan a document');
  scan.addEventListener('click', () => openTool(scanTool));
  const paper = el('div', { class: 'hero-art', 'aria-hidden': 'true' }, el('span', { class: 'hero-page' }, el('i'), el('i'), el('i'), el('i')), el('span', { class: 'hero-frame' }), el('span', { class: 'hero-beam' }));
  const hero = el('section', { class: 'hero' + (first ? ' first' : '') }, paper,
    el('h2', {}, el('span', { text: 'Paper in,' }), ' ', el('span', { text: 'clean PDF out' })),
    el('p', { text: 'Docodile finds the edges and straightens each page.' }),
    scan);

  const openFile = button({ class: 'open-card no-ripple' }, el('span', { class: 'lead' }, icon('files')),
    el('span', { class: 'words' }, el('strong', { text: 'Open a file' }), el('small', { text: 'PDF, photo, Word, Excel or PowerPoint' })), icon('chevron', 'ic trail'));
  openFile.addEventListener('click', async () => { const files = await pickFiles({ multiple: true }); if (files.length) offer(files); });

  const quick = el('div', { class: 'quick-grid', role: 'list', 'aria-label': 'Quick tools' }, QUICK.map(toolByTitle).filter(Boolean).map((tool) => {
    const b = button({ class: 'quick g-' + groupOf(tool), role: 'listitem' }, el('span', { class: 'orb' }, icon(tool.icon)), el('span', { text: tool.short || tool.title }));
    b.addEventListener('click', () => openTool(tool, null, b));
    return b;
  }));

  const recentBox = el('div');
  const seeAll = button({ class: 'btn btn-text', onclick: () => goTab('files') }, 'See all');
  const recentHead = el('div', { class: 'section-head' }, el('h2', { text: 'Recent' }), seeAll);
  const loadRecent = () => store.recent(8).then((files) => {
    seeAll.hidden = !files.length;
    if (!files.length) { recentBox.replaceChildren(el('p', { class: 'empty-inline', text: 'Nothing here yet. Files you make land here, newest first.' })); return; }
    recentBox.replaceChildren(el('div', { class: 'rail', role: 'list', 'aria-label': 'Recent files' }, files.map((file) => {
      const card = button({ class: 'recent-card no-ripple', role: 'listitem', 'aria-label': file.name + ', ' + when(file.time) }, thumbEl(file), el('span', { class: 'name', text: file.name }), el('span', { class: 'when', text: when(file.time) }));
      card.addEventListener('click', () => { kit.named(card.querySelector('.thumb'), 'file-page'); go('#file/' + encodeURIComponent(file.name)); });
      return card;
    })));
  });
  loadRecent();

  const { bar, logo } = brandBar();
  const screen = watchScroll({ title: '', el: el('div', { class: 'screen home' }, bar, hero, el('div', { class: 'home-actions' }, openFile),
    el('div', { class: 'section-head' }, el('h2', { text: 'Quick tools' }), button({ class: 'btn btn-text', onclick: () => goTab('tools') }, 'All tools')), quick,
    recentHead, recentBox) }, bar);
  return pullToRefresh(screen, logo, loadRecent);
}

// ---------- Tools ----------
const norm = (text) => text.toLowerCase().normalize('NFKD').replace(/[^\w\s]/g, ' ');
function matches(tool, query) {
  const hay = norm(tool.title + ' ' + (tool.short || '') + ' ' + tool.words + ' ' + groupOf(tool));
  const words = norm(query).split(/\s+/).filter((w) => w.length > 1 && !['a', 'to', 'my', 'the', 'an', 'into', 'of'].includes(w));
  if (!words.length) return 0;
  let score = 0;
  for (const word of words) {
    if (hay.includes(word)) score += norm(tool.title).includes(word) ? 3 : 1;
    else if (word.length > 3 && hay.split(/\s+/).some((h) => h.startsWith(word.slice(0, -1)))) score += 0.5;
    else return 0;
  }
  return score + (tool.screen ? 0.2 : 0);
}
export function toolsScreen() {
  const input = el('input', { type: 'search', placeholder: 'Search ' + tools.length + ' tools', 'aria-label': 'Search tools', enterkeyhint: 'search', autocomplete: 'off' });
  const clear = button({ class: 'icon-btn', 'aria-label': 'Clear search', hidden: true }, icon('close'));
  const search = el('label', { class: 'search' }, icon('search'), input, clear);
  const chips = el('div', { class: 'chips', role: 'group', 'aria-label': 'Jump to' });
  const groups = el('div');
  const results = el('div', { class: 'search-results', hidden: true });
  for (const group of GROUPS) {
    const section = el('section', { class: 'group', id: 'g-' + group.id, 'aria-labelledby': 'h-' + group.id },
      el('h2', { id: 'h-' + group.id }, group.label, el('small', { text: kit.plural(group.tools.length, 'tool') })),
      el('div', { class: 'tiles' }, group.tools.map((tool) => tile({ ...tool, group: group.id }))));
    groups.append(section);
    const chip = button({ class: 'chip g-' + group.id, 'aria-pressed': 'false' }, el('span', { class: 'dot', 'aria-hidden': 'true' }), group.label);
    chip.addEventListener('click', () => {
      for (const c of chips.children) c.setAttribute('aria-pressed', String(c === chip));
      kit.haptic('tick');
      section.scrollIntoView({ behavior: kit.reducedMotion() ? 'auto' : 'smooth', block: 'start' });
    });
    chips.append(chip);
  }
  const web = el('a', { class: 'web-link press', href: WEBSITE, target: '_blank', rel: 'noopener' }, icon('external'),
    el('span', {}, el('strong', { text: 'More tools on the website' }), 'Resumes, audio, text and more. Opens your browser.'), icon('chevron'));
  function draw() {
    const q = input.value.trim();
    clear.hidden = !q;
    groups.hidden = !!q; chips.hidden = !!q; results.hidden = !q;
    if (!q) return;
    const found = tools.map((t) => [t, matches(t, q)]).filter(([, s]) => s > 0).sort((a, b) => b[1] - a[1]).map(([t]) => t);
    results.replaceChildren(found.length
      ? el('div', { class: 'tiles' }, found.map((t) => tile(t)))
      : el('p', { class: 'no-match', text: 'No tool here for “' + q + '”. Try another word, or look on the website: it has more.' }));
    kit.say(found.length ? kit.plural(found.length, 'tool') + ' found' : 'No tools found');
  }
  input.addEventListener('input', draw);
  clear.addEventListener('click', () => { input.value = ''; draw(); input.focus(); });
  const bar = el('header', { class: 'topbar tab' }, el('h1', { text: 'Tools' }));
  const screen = { title: 'Tools', el: el('div', { class: 'screen' }, bar, search, chips, results, groups, web) };
  return watchScroll(screen, bar);
}

// ---------- Files ----------
export function filesScreen() {
  let sort = sessionStorage.getItem('app-files-sort') || 'date';
  const body = el('div');
  const count = el('span', { class: 'count' });
  const seg = kit.segmented([{ value: 'date', label: 'Newest', icon: 'sort' }, { value: 'type', label: 'Type' }], sort, (value) => { sort = value; sessionStorage.setItem('app-files-sort', value); draw(); }, 'Sort files');
  const head = el('div', { class: 'files-head' }, count, seg);
  let files = [];
  async function load() { files = await store.list(); draw(); }
  function draw() {
    head.hidden = !files.length;
    count.textContent = kit.plural(files.length, 'file');
    if (!files.length) {
      const scan = button({ class: 'btn btn-filled' }, icon('scan'), 'Scan a document');
      scan.addEventListener('click', () => openTool(toolByTitle('Scan pages with your phone')));
      body.replaceChildren(el('div', { class: 'empty' }, art('m-empty'), el('h2', { text: 'Nothing saved yet' }),
        el('p', { text: 'Everything you make lands here, and in ' + store.WHERE + ' on your phone. Start with a scan.' }), scan));
      return;
    }
    const sorted = [...files];
    const groupsOf = new Map();
    if (sort === 'type') sorted.sort((a, b) => a.kind.localeCompare(b.kind) || b.time - a.time);
    for (const file of sorted) {
      const key = sort === 'type' ? KIND_LABEL[file.kind] : dayLabel(file.time);
      if (!groupsOf.has(key)) groupsOf.set(key, []);
      groupsOf.get(key).push(file);
    }
    body.replaceChildren(...[...groupsOf].flatMap(([label, list]) => [el('h2', { class: 'day', text: label }), el('ul', { class: 'list' }, list.map(row))]));
  }
  function row(file) {
    const open = button({ class: 'row file-row', 'aria-label': file.name + ', ' + fileLine(file) }, thumbEl(file), el('span', { class: 'words' }, el('strong', { text: file.name }), el('small', { text: fileLine(file) })));
    open.addEventListener('click', () => { kit.named(open.querySelector('.thumb'), 'file-page'); go('#file/' + encodeURIComponent(file.name)); });
    const more = button({ class: 'icon-btn', 'aria-label': 'More for ' + file.name }, icon('more'));
    more.addEventListener('click', () => fileSheet(file, load));
    return el('li', { class: 'file-item' }, el('div', { class: 'row-wrap' }, open, more));
  }
  load();
  const bar = el('header', { class: 'topbar tab' }, el('h1', { text: 'Files' }));
  return watchScroll({ title: 'Files', el: el('div', { class: 'screen' }, bar, head, body), shown: () => {} }, bar);
}

// Open, Share, Do more, Rename, Delete — for one saved file.
export function fileSheet(file, changed) {
  const top = el('div', { class: 'sheet-file' }, thumbEl(file), el('div', {}, el('strong', { text: file.name }), el('small', { text: fileLine(file) })));
  const item = (iconName, label, run, danger) => el('li', {}, button({ class: 'row' + (danger ? ' danger' : ''), onclick: run }, el('span', { class: 'lead' }, icon(iconName)), el('span', { class: 'words' }, el('strong', { text: label }))));
  const s = kit.sheet({ label: file.name, top, body: el('ul', { class: 'list' },
    item('open', 'Open', async () => { await s.close(); go('#file/' + encodeURIComponent(file.name)); }),
    item('share', 'Share', () => store.share([file.name]).catch((e) => kit.snack(e.message))),
    item('tools', 'Do more with this file', async () => { await s.close(); doMore(file); }),
    item('rename', 'Rename', async () => { await s.close(); renameSheet(file, changed); }),
    item('trash', 'Delete', async () => { await s.close(); deleteSheet(file, changed); }, true)) });
}
async function doMore(file) {
  try { offer([await store.fileOf(file.name)], { title: 'Do more with this file' }); }
  catch { kit.snack('Couldn’t open that file.'); }
}
function renameSheet(file, changed) {
  const dot = file.name.lastIndexOf('.');
  const input = el('input', { class: 'text-input', type: 'text', value: dot > 0 ? file.name.slice(0, dot) : file.name, 'aria-label': 'New name', enterkeyhint: 'done', autocomplete: 'off' });
  const error = el('p', { class: 'note', hidden: true });
  const save = button({ class: 'btn btn-filled btn-wide' }, 'Save name');
  const s = kit.sheet({ title: 'Rename', body: el('div', {}, el('label', { class: 'field' }, el('span', { text: 'Name' }), input), error), foot: save });
  setTimeout(() => { input.focus(); input.select(); }, 350);
  const run = async () => {
    const name = input.value.trim();
    if (!name) return;
    try {
      const to = await store.rename(file.name, name + (dot > 0 ? file.name.slice(dot) : ''));
      await s.close(); kit.snack('Renamed to ' + to); kit.haptic('success'); changed?.(to);
    } catch (e) { error.textContent = e.message; error.hidden = false; }
  };
  save.addEventListener('click', run);
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') run(); });
}
function deleteSheet(file, changed) {
  const yes = button({ class: 'btn btn-danger btn-wide' }, icon('trash'), 'Delete');
  const no = button({ class: 'btn btn-text btn-wide' }, 'Keep it');
  const s = kit.sheet({ title: 'Delete this file?', subtitle: file.name + ' will be removed from your phone.', foot: [yes, no] });
  no.addEventListener('click', () => s.close());
  yes.addEventListener('click', async () => {
    try { await store.remove(file.name); await s.close(); kit.haptic('thud'); kit.snack('Deleted ' + file.name); changed?.(null); }
    catch { kit.snack('Couldn’t delete that file.'); }
  });
}

// ---------- A file's preview ----------
export function preview({ arg: name }) {
  const file = { name, kind: kit.kindOf(name), size: 0, time: 0 };
  const meta = el('p', { class: 'preview-meta' });
  // The page shows at once from its thumbnail (the row's picture grows into it),
  // then sharpens when the page is drawn.
  const early = store.thumbNow(name);
  const placeholder = ['pdf', 'image'].includes(file.kind) ? el('div', { class: 'page-ph' }, early ? el('img', { src: early, alt: '' }) : null) : null;
  if (placeholder) kit.named(placeholder, 'file-page');
  const body = el('div', { class: 'preview', 'aria-live': 'polite' }, placeholder);
  const more = button({ class: 'icon-btn', 'aria-label': 'More' }, icon('more'));
  const bar = topbar(name, { backButton: true, actions: [more] });
  const share = button({ class: 'btn btn-tonal', 'aria-label': 'Share' }, icon('share'), 'Share');
  const next = button({ class: 'btn btn-filled' }, icon('tools'), 'Do more');
  share.addEventListener('click', () => store.share([name]).catch((e) => kit.snack(e.message)));
  next.addEventListener('click', () => doMore(file));
  let url = null;
  (async () => {
    const info = (await store.list()).find((f) => f.name === name);
    if (!info) { body.replaceChildren(el('div', { class: 'fallback' }, el('p', { text: 'This file isn’t here any more.' }))); share.disabled = next.disabled = true; return; }
    Object.assign(file, info);
    more.addEventListener('click', () => fileSheet(file, (renamed) => (renamed ? go('#file/' + encodeURIComponent(renamed), { replace: true }) : back())));
    meta.textContent = fileLine(file) + '. In ' + store.WHERE + '.';
    const blob = await store.blobOf(name);
    if (file.kind === 'image') { url = URL.createObjectURL(blob); body.replaceChildren(el('img', { src: url, alt: 'The picture in ' + name })); return; }
    if (file.kind === 'pdf') {
      const data = new Uint8Array(await blob.arrayBuffer());
      const width = Math.min(1200, Math.round(Math.min(window.innerWidth, 640) * Math.min(2, devicePixelRatio || 1)));
      try {
        const first = await store.pageImage(data.slice(), width, 1);
        first.canvas.setAttribute('aria-label', 'Page 1 of ' + first.pages); body.replaceChildren(first.canvas);
        meta.textContent = kit.plural(first.pages, 'page') + ', ' + meta.textContent;
        for (let n = 2; n <= Math.min(first.pages, 6) && body.isConnected; n++) { const p = await store.pageImage(data.slice(), width, n); p.canvas.setAttribute('aria-label', 'Page ' + n); body.append(p.canvas); }
        if (first.pages > 6) body.append(el('p', { class: 'preview-meta', text: 'The first 6 pages are shown. Share it to read the rest in another app.' }));
      } catch { body.replaceChildren(fallback()); }
      return;
    }
    body.replaceChildren(fallback());
  })().catch(() => body.replaceChildren(fallback()));
  const fallback = () => el('div', { class: 'fallback' }, el('span', { class: 'badge kind-' + file.kind, text: extLabel(name) }), el('p', { text: 'Share it to open it in another app, like Word or your email.' }));
  return { title: name, el: el('div', { class: 'screen full' }, bar, meta, body, el('div', { class: 'dock' }, el('div', { class: 'pair' }, share, next))), leave: () => url && URL.revokeObjectURL(url) };
}

// ---------- Settings ----------
export function settings() {
  const theme = kit.segmented([{ value: 'auto', label: 'System', icon: 'phone' }, { value: 'light', label: 'Light', icon: 'sun' }, { value: 'dark', label: 'Dark', icon: 'moon' }], window.appTheme?.get() || 'auto', (value) => window.appTheme?.set(value), 'Colour theme');
  theme.classList.add('wide');
  const fact = (iconName, title, text) => el('div', { class: 'fact' }, el('span', { class: 'lead row-lead' }, icon(iconName)), el('div', {}, el('strong', { text: title }), el('span', { text })));
  const link = (iconName, label, href, external) => el('li', {}, el('a', { class: 'row press', href, target: external ? '_blank' : null, rel: external ? 'noopener' : null },
    el('span', { class: 'lead' }, icon(iconName)), el('span', { class: 'words' }, el('strong', { text: label })), icon(external ? 'external' : 'chevron', 'ic trail')));
  const licences = el('li', {}, button({ class: 'row', onclick: () => go('#licences') }, el('span', { class: 'lead' }, icon('licence')), el('span', { class: 'words' }, el('strong', { text: 'Licences' }), el('small', { text: 'The open-source parts inside' })), icon('chevron', 'ic trail')));
  const bar = el('header', { class: 'topbar tab' }, el('h1', { text: 'Settings' }));
  return watchScroll({ title: 'Settings', el: el('div', { class: 'screen' }, bar,
    el('h2', { class: 'card-head', text: 'Look' }), el('div', { class: 'card theme-pick' }, theme),
    el('h2', { class: 'card-head', text: 'Your privacy' }), el('div', { class: 'card' },
      fact('offline', 'Works without internet', 'Every tool is inside the app.'),
      fact('shield', 'Never uploads your files', 'The work happens on this phone. Nothing is sent anywhere.'),
      fact('heart', 'Free, no account', 'No sign-up and no watermarks.')),
    el('h2', { class: 'card-head', text: 'Help' }), el('div', { class: 'card' }, el('ul', { class: 'list' },
      link('help', 'How to use the tools', './site.html#help'),
      link('shield', 'Privacy details', './site.html#privacy'),
      link('info', 'Activity log', './site.html#log'),
      link('external', 'More tools on the website', WEBSITE, true))),
    el('h2', { class: 'card-head', text: 'About' }), el('div', { class: 'card' },
      el('div', { class: 'about' }, el('img', { src: './mark.svg', alt: '' }), el('div', {}, el('strong', { text: 'Docodile' }), el('span', { text: 'Version 1.0. File tools that never upload.' }))),
      el('ul', { class: 'list' }, licences, link('external', 'Source code', 'https://github.com/mahikshith/docodile', true)))) }, bar);
}

// ---------- Licences ----------
const LICENCES = [
  ['Capacitor (the app shell)', 'ui/licenses/capacitor-core.txt'], ['Capacitor Android', 'ui/licenses/capacitor-android.txt'], ['Capacitor Filesystem', 'ui/licenses/capacitor-filesystem.txt'], ['Capacitor Share', 'ui/licenses/capacitor-share.txt'], ['Capacitor Haptics', 'ui/licenses/capacitor-haptics.txt'],
  ['Inter font', 'fonts/inter-OFL.txt'], ['Bricolage Grotesque font', 'fonts/OFL.txt'], ['PDF.js', 'vendor/licenses/pdfjs.txt'], ['pdf-lib', 'vendor/licenses/pdf-lib.txt'], ['qpdf', 'vendor/licenses/qpdf.txt'], ['qpdf-wasm', 'vendor/licenses/qpdf-wasm.txt'],
  ['Tesseract.js', 'vendor/licenses/tesseract.js.txt'], ['Tesseract core', 'vendor/licenses/tesseract-core.txt'], ['Tesseract language data', 'vendor/licenses/tessdata.txt'], ['jSquash', 'vendor/licenses/jsquash.txt'], ['MozJPEG', 'vendor/licenses/mozjpeg.txt'], ['OxiPNG', 'vendor/licenses/oxipng.txt'],
  ['libheif', 'vendor/licenses/libheif.txt'], ['fflate', 'vendor/licenses/fflate.txt'], ['fontkit', 'vendor/licenses/fontkit.txt'], ['marked', 'vendor/licenses/marked.txt'], ['MathJax', 'vendor/licenses/mathjax.txt'], ['Mediabunny', 'vendor/licenses/mediabunny.txt'],
  ['libarchive.js', 'vendor/licenses/libarchive.js.txt'], ['QR code generator', 'vendor/licenses/qrcode-generator.txt'], ['jsQR', 'vendor/licenses/jsqr.txt'], ['UTIF', 'vendor/licenses/utif.txt'], ['yaml', 'vendor/licenses/yaml.txt'], ['smol-toml', 'vendor/licenses/smol-toml.txt'],
  ['Noto fonts', 'vendor/licenses/noto-fonts-OFL.txt'], ['Resume fonts', 'vendor/licenses/resume-fonts-OFL.txt'], ['LAME', 'vendor/licenses/lame-COPYING.txt'], ['libFLAC', 'vendor/licenses/libflac-COPYING.Xiph.txt'], ['AAC encoder (FFmpeg)', 'vendor/licenses/aac-encoder-ffmpeg-LICENSE.md.txt'],
];
export function licences() {
  const rows = LICENCES.map(([name, file]) => el('li', {}, button({ class: 'row', onclick: async () => {
    const text = await fetch('./' + file).then((r) => (r.ok ? r.text() : 'Not found.')).catch(() => 'Couldn’t read the licence.');
    kit.sheet({ title: name, body: el('pre', { class: 'licence-text', text }) });
  } }, el('span', { class: 'lead' }, icon('licence')), el('span', { class: 'words' }, el('strong', { text: name })), icon('chevron', 'ic trail'))));
  const bar = topbar('Licences', { backButton: true });
  return watchScroll({ title: 'Licences', el: el('div', { class: 'screen full' }, bar, el('p', { class: 'preview-meta', text: 'Docodile is built with these open-source parts. Tap one to read its licence.' }), el('ul', { class: 'list' }, rows)) }, bar);
}

// ---------- Welcome: three short screens on first launch ----------
export function welcome() {
  if (localStorage.getItem('docodile-app-welcomed')) return;
  const SLIDES = [
    ['croc', 'Meet Docodile', 'It scans, signs, shrinks and converts your documents. All of it happens right here on your phone.'],
    ['m-private', 'Your files never leave', 'Nothing is uploaded, so nobody else sees your documents. It works with no internet too, even on a plane.'],
    ['m-free', 'Free, with no account', 'No sign-up and no watermarks. Open it and get going.'],
  ];
  const slides = el('div', { class: 'slides', 'aria-roledescription': 'carousel' }, SLIDES.map(([pic, title, text], i) =>
    el('section', { class: 'slide' + (i ? '' : ' intro'), 'aria-roledescription': 'slide', 'aria-label': (i + 1) + ' of 3' }, pic === 'croc' ? peekingCroc() : art(pic), el('h1', { text: title }), el('p', { text }))));
  const dots = el('div', { class: 'dots', 'aria-hidden': 'true' }, SLIDES.map((_, i) => el('span', { class: i ? '' : 'on' })));
  const next = button({ class: 'btn btn-filled' }, 'Next');
  const skip = button({ class: 'btn btn-text' }, 'Skip');
  const box = el('div', { class: 'welcome', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Welcome to Docodile' }, el('div', { class: 'welcome-top' }, skip), slides, el('div', { class: 'welcome-foot' }, dots, next));
  document.body.append(box);
  const index = () => Math.round(slides.scrollLeft / slides.clientWidth);
  const sync = () => { const i = index(); [...dots.children].forEach((d, n) => d.classList.toggle('on', n === i)); next.textContent = i === SLIDES.length - 1 ? 'Start' : 'Next'; skip.hidden = i === SLIDES.length - 1; };
  slides.addEventListener('scroll', () => requestAnimationFrame(sync), { passive: true });
  const finish = () => {
    localStorage.setItem('docodile-app-welcomed', '1'); kit.haptic('press');
    box.animate?.([{ opacity: 1 }, { opacity: 0, transform: 'scale(1.04)' }], { duration: kit.reducedMotion() ? 1 : 260, easing: 'cubic-bezier(0.3, 0, 0.8, 0.15)' }).finished.then(() => box.remove()).catch(() => box.remove());
    document.getElementById('app').querySelector('.hero')?.classList.add('first');
  };
  next.addEventListener('click', () => {
    const i = index();
    if (i >= SLIDES.length - 1) finish();
    else { kit.haptic('tick'); slides.scrollTo({ left: (i + 1) * slides.clientWidth, behavior: kit.reducedMotion() ? 'auto' : 'smooth' }); }
  });
  skip.addEventListener('click', finish);
  box.tabIndex = -1; box.focus({ preventScroll: true });
  return box;
}
export { suggestionsFor, byScreen };
