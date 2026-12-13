// What the site did on this device, so a problem can be traced afterwards:
// pages opened, each tool's status lines, files taken and saved (kind and
// size), lookups, errors, and requests the page's security policy refused.
//
// The log lives in this browser only (memory and localStorage). Nothing sends
// it anywhere: the person copies it themselves from the Log window. It keeps
// no file names (only their endings), no file contents and nothing typed:
// anything in quotation marks is cut out, and so are addresses' queries.
const KEY = 'whitewash-log', MAX = 300, LONG = 240, MAX_BYTES = 120_000;

let entries = null, writer = null;
const names = new Set();
const storage = () => { try { return globalThis.localStorage || null; } catch { return null; } };

function load() {
  if (entries) return entries;
  entries = [];
  try {
    const kept = JSON.parse(storage()?.getItem(KEY) || '[]');
    if (Array.isArray(kept)) entries = kept.filter((e) => e && typeof e.t === 'number' && typeof e.a === 'string' && typeof e.m === 'string').slice(-MAX);
  } catch { /* an unreadable log starts again */ }
  return entries;
}
function keep() {
  const s = storage();
  if (!s) return;
  try {
    let text = JSON.stringify(entries);
    while (text.length > MAX_BYTES && entries.length > 1) { entries.splice(0, Math.ceil(entries.length / 4)); text = JSON.stringify(entries); }
    s.setItem(KEY, text);
  } catch { /* a full or closed store: the log stays in memory */ }
}
const keepSoon = () => { if (writer === null && typeof setTimeout === 'function') writer = setTimeout(() => { writer = null; keep(); }, 400); };

// A file's name, as far as the log is concerned, is its ending.
const ending = (name) => { const m = /\.([A-Za-z0-9]{1,8})$/.exec(String(name || '')); return m ? m[1].toLowerCase() : ''; };
const FILES = 'pdf|docx?|xlsx?|pptx?|od[tsp]|rtf|txt|md|csv|tsv|epub|jpe?g|png|gif|webp|hei[cf]|avif|bmp|tiff?|svg|mp[34]|wav|flac|m4a|aac|ogg|mov|mkv|webm|zip|rar|7z|tar|tex|bib|ris|enw|nbib|xml|ya?ml|toml|eml|msg|ics|pages|numbers|key';
const NAMED = new RegExp('[^\\s"\'“”‘’«»()<>\\\\/:[\\]]+\\.(' + FILES + ')(?=$|[\\s"\'“”‘’«»().,;:!?…])', 'gi');
export function hideName(name) { const n = String(name || '').trim(); if (n.length > 2) names.add(n); }

// Text made safe to keep: file names this page was given become "[file].pdf",
// anything else that ends like a document, picture or recording too (the
// site's own script files stay, a trace needs them), quoted words and e-mail
// addresses go, and a web address is cut down to the site's name (or to the
// script it names).
export function scrub(text) {
  let out = String(text ?? '');
  for (const name of [...names].sort((a, b) => b.length - a.length)) if (out.includes(name)) out = out.split(name).join('[file]' + (ending(name) ? '.' + ending(name) : ''));
  return out
    .replace(/“[^”]*”|"[^"\n]*"|‘[^’\n]{2,}’/g, '“…”')
    .replace(/[^\s@<>()[\]]+@[^\s@<>()[\]]+\.[A-Za-z]{2,}/g, '[email]')
    .replace(/https?:\/\/([^\s/?#"']+)([^\s?#"']*)(?:[?#][^\s"']*)?/g, (m, host, path) => /\.(?:m?js|css|wasm|json|gz|ttf|woff2?|html)$/i.test(path) ? host + path : host)
    .replace(NAMED, (m, ext) => m.startsWith('[file]') ? m : '[file].' + ext.toLowerCase())
    .replace(/\s+/g, ' ').trim();
}
const short = (text, n = LONG) => { const s = scrub(text); return s.length > n ? s.slice(0, n - 1) + '…' : s; };

// Details are small facts only: numbers, yes or no, and short words.
function facts(detail) {
  if (!detail || typeof detail !== 'object') return undefined;
  const out = {};
  for (const [key, value] of Object.entries(detail).slice(0, 12)) {
    if (typeof value === 'number' && Number.isFinite(value)) out[key] = Math.round(value * 100) / 100;
    else if (typeof value === 'boolean') out[key] = value;
    else if (typeof value === 'string' && value) out[key] = short(value, 100);
  }
  return Object.keys(out).length ? out : undefined;
}

const shape = (m) => m.replace(/\d+(?:[.,]\d+)?/g, '#');
// One line in the log. `area` says where it came from ('page', 'status',
// 'error', 'lookup', 'save', …); `what` is a short sentence; `detail` holds
// small facts. A status line that only counts up replaces the one before it.
export function note(area, what, detail) {
  try {
    const list = load(), m = short(what), d = facts(detail), a = String(area || 'note').slice(0, 16);
    if (!m) return;
    const last = list[list.length - 1];
    if (last && last.a === a && (a === 'status' || a === 'progress') && shape(last.m) === shape(m) && Date.now() - last.t < 60_000) { last.m = m; last.t = Date.now(); last.n = (last.n || 1) + 1; if (d) last.d = d; }
    else if (last && last.a === a && last.m === m && JSON.stringify(last.d) === JSON.stringify(d) && Date.now() - last.t < 10_000) last.n = (last.n || 1) + 1;
    else { list.push({ t: Date.now(), a, m, ...(d ? { d } : {}) }); if (list.length > MAX) list.splice(0, list.length - MAX); }
    keepSoon();
  } catch { /* the log must never break the page */ }
}

// Runs a job and writes down how it went and how long it took.
export async function timed(area, what, run, detail) {
  const from = Date.now();
  try {
    const result = await run();
    note(area, what, { ...(typeof detail === 'function' ? detail(result) : detail), ms: Date.now() - from });
    return result;
  } catch (error) {
    note(area, what + ' failed: ' + (error?.message || error), { ...(typeof detail === 'function' ? {} : detail), ms: Date.now() - from, where: whereOf(error) });
    throw error;
  }
}

// The first lines of an error's trace, as script names and line numbers.
export function whereOf(error) {
  const stack = String(error?.stack || '');
  return stack.split('\n').map((l) => /([\w.-]+\.m?js):(\d+):(\d+)/.exec(l)).filter(Boolean).slice(0, 4).map((m) => m[1] + ':' + m[2]).join(' < ');
}

export function clearLog() { entries = []; try { storage()?.removeItem(KEY); } catch { /* nothing to clear */ } }
export const logEntries = () => load().map((e) => ({ ...e }));

const two = (n) => String(n).padStart(2, '0');
const stamp = (t) => { const d = new Date(t); return two(d.getUTCMonth() + 1) + '-' + two(d.getUTCDate()) + ' ' + two(d.getUTCHours()) + ':' + two(d.getUTCMinutes()) + ':' + two(d.getUTCSeconds()); };
// The log as text to copy. `about` is a list of [name, value] lines for the top.
export function logText(about = []) {
  const head = ['Docodile log', ...about.filter((row) => row && row[1] !== undefined && row[1] !== '').map(([name, value]) => name + ': ' + value), 'Times are UTC.', ''];
  const lines = load().map((e) => stamp(e.t) + '  ' + e.a.padEnd(8) + ' ' + e.m + (e.n > 1 ? ' (×' + e.n + ')' : '') + (e.d ? '  ' + Object.entries(e.d).map(([k, v]) => k + '=' + v).join(' ') : ''));
  return head.concat(lines.length ? lines : ['Nothing yet.']).join('\n');
}

// ---------- Watching the page ----------

// A status line is one short line of the site's own words. Whole regions that
// announce themselves (a preview, a result, a tool's page) are not: they can
// hold what the person typed.
const STATUS = '[role="status"], [role="alert"], .dev-note, .pe-status';
const PLAIN = /^(?:A|B|STRONG|EM|I|CODE|SPAN|BR)$/;
let watching = false;
// Starts the log for this visit. Safe to call once per page; does nothing outside a browser.
export function watch(win = globalThis.window) {
  if (watching || !win || !win.document) return;
  watching = true;
  const doc = win.document, here = () => (win.location.hash || '#').split('?')[0];
  note('page', 'Opened the site at ' + here(), { online: win.navigator.onLine !== false, wide: win.innerWidth, tall: win.innerHeight, offline_copy: !!win.navigator.serviceWorker?.controller });
  win.fetch?.('./offline.json').then((r) => r.ok ? r.json() : null).then((list) => { if (list?.version) { version = String(list.version); note('page', 'Site version ' + version); } }).catch(() => {});

  win.addEventListener('hashchange', () => note('page', 'Opened ' + here()));
  win.addEventListener('online', () => note('page', 'Back online'));
  win.addEventListener('offline', () => note('page', 'Went offline'));
  win.addEventListener('pagehide', keep);

  // Script errors, files that would not load, and promises nobody caught.
  win.addEventListener('error', (event) => {
    const target = event.target;
    if (target && target !== win && (target.src || target.href)) { note('error', 'Could not load ' + pathOf(target.src || target.href, win), { tag: String(target.tagName || '').toLowerCase() }); return; }
    note('error', event.message || 'Script error', { at: (String(event.filename || '').split('/').pop() || '') + ':' + (event.lineno || 0), where: whereOf(event.error), tool: here() });
  }, true);
  win.addEventListener('unhandledrejection', (event) => {
    const reason = event.reason;
    note('error', 'Unhandled: ' + (reason?.message || String(reason)), { name: reason?.name || '', where: whereOf(reason), tool: here() });
  });
  // A request the page's security policy refused: which rule, and which site (never the full address).
  doc.addEventListener('securitypolicyviolation', (event) => {
    note('blocked', 'The security policy refused ' + pathOf(event.blockedURI, win), { rule: event.violatedDirective || event.effectiveDirective || '', at: (String(event.sourceFile || '').split('/').pop() || '') + ':' + (event.lineNumber || 0), tool: here() });
  });

  // What the status pill said, and what each tool's status line said.
  doc.addEventListener('whitewash:done', (event) => note('done', [event.detail?.title, event.detail?.detail].filter(Boolean).join(': '), { tool: here() }));
  doc.addEventListener('whitewash:fail', (event) => note('failed', [event.detail?.title, event.detail?.detail].filter(Boolean).join(': '), { tool: here() }));
  if (win.MutationObserver) {
    const said = new WeakMap();
    new win.MutationObserver((changes) => {
      const seen = new Set();
      for (const change of changes) {
        const node = change.target.nodeType === 1 ? change.target : change.target.parentElement;
        const line = node?.closest?.(STATUS);
        if (!line || seen.has(line) || line.closest('#log-dialog, #island')) continue;
        seen.add(line);
        if ([...line.children].some((child) => !PLAIN.test(child.tagName) || child.children.length)) continue;
        const text = (line.textContent || '').trim();
        if (!text || text.length > 200 || said.get(line) === text) continue;
        said.set(line, text);
        note(line.matches('.dev-bad, .bad, [role="alert"]') ? 'problem' : 'status', text, { tool: here() });
      }
    }).observe(doc.documentElement, { subtree: true, childList: true, characterData: true });
  }

  // Files given to the page: how many, what kind, how big. Their names are remembered only to keep them out of the log.
  const took = (files, how) => {
    const list = [...(files || [])];
    if (!list.length) return;
    for (const f of list) hideName(f.name);
    note('file', 'Took ' + list.length + (list.length === 1 ? ' file' : ' files') + ' (' + how + ')', { kinds: [...new Set(list.map((f) => ending(f.name) || f.type || '?'))].slice(0, 6).join(','), bytes: list.reduce((n, f) => n + (f.size || 0), 0), tool: here() });
  };
  doc.addEventListener('change', (event) => { if (event.target?.type === 'file') took(event.target.files, 'chosen'); }, true);
  doc.addEventListener('drop', (event) => took(event.dataTransfer?.files, 'dropped'), true);
  doc.addEventListener('paste', (event) => took(event.clipboardData?.files, 'pasted'), true);

  // Warnings and errors the libraries print.
  for (const level of ['error', 'warn']) {
    const real = win.console?.[level];
    if (typeof real !== 'function') continue;
    win.console[level] = (...parts) => { try { note(level === 'error' ? 'error' : 'warning', parts.map((p) => p?.message || (typeof p === 'string' ? p : '')).filter(Boolean).join(' ') || level, { tool: here() }); } catch { /* keep printing */ } real.apply(win.console, parts); };
  }
  let copy = !!win.navigator.serviceWorker?.controller;
  win.navigator.serviceWorker?.addEventListener?.('controllerchange', () => { note('page', copy ? 'The offline copy of the site was replaced by a newer one' : 'An offline copy of the site is now kept'); copy = true; });
}
let version = '';
export const siteVersion = () => version;

// An address as the log keeps it: this site's own files by path, any other site by its name only.
function pathOf(address, win) {
  const text = String(address || '');
  try {
    const url = new URL(text, win.location.href);
    if (url.origin === win.location.origin) return url.pathname.split('/').slice(-2).join('/');
    return url.protocol === 'data:' || url.protocol === 'blob:' ? url.protocol.slice(0, -1) + ' data' : url.host;
  } catch { return /^[a-z-]+$/i.test(text) ? text : 'something'; }
}
