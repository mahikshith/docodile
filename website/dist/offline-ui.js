// "Use offline": shows what this browser has kept (see sw.js) and downloads
// the rest, engine by engine, into the same cache the service worker uses.
import { formatBytes } from './images.js';

const $ = (id) => document.getElementById(id);
// Same name as in sw.js: the preview at /next/ keeps its own copy.
const ENGINES = /\/next\//.test(location.pathname) ? 'ww-next-engines' : 'ww-engines';
let list = null, busy = false;

export function showOffline(tool) {
  if (!tool) return;
  $('offline-title').textContent = tool.title;
  $('offline-description').textContent = tool.description;
  refresh();
}

function fail(message) { $('offline-error').textContent = message || ''; $('offline-error').hidden = !message; }

async function refresh() {
  fail('');
  if (!('caches' in window) || !('serviceWorker' in navigator)) { $('offline-status').textContent = 'This browser can’t keep an offline copy. Try Chrome, Edge, Firefox or Safari.'; $('offline-get').hidden = true; return; }
  try { list = list || await (await fetch('./offline.json', { cache: 'no-cache' })).json(); }
  catch { $('offline-status').textContent = 'You’re offline right now. What was saved before still works.'; $('offline-get').hidden = true; return; }
  const cache = await caches.open(ENGINES);
  const kept = new Set((await cache.keys()).map((r) => new URL(r.url).pathname));
  const has = (file) => kept.has(new URL(file, location.href).pathname);
  let missing = 0;
  $('offline-groups').replaceChildren(...list.engines.map((group) => {
    const done = group.files.every(has);
    if (!done) missing += group.bytes;
    const row = document.createElement('li');
    const name = document.createElement('strong'); name.textContent = group.name;
    const info = document.createElement('span'); info.textContent = formatBytes(group.bytes) + (done ? ' · ready offline' : group.files.some(has) ? ' · partly saved' : ' · downloads when first used');
    row.append(name, info);
    return row;
  }));
  const site = !!navigator.serviceWorker.controller;
  $('offline-status').textContent = (site ? 'The site itself works offline in this browser. ' : 'The site will work offline after the next reload. ') + (missing ? 'Download the tools below (' + formatBytes(missing) + ') to use every one of them offline too.' : 'Every tool is saved for offline use.');
  $('offline-get').hidden = !missing;
  $('offline-get').textContent = 'Download everything (' + formatBytes(missing) + ')';
  $('offline-clear').hidden = !kept.size;
}

async function download() {
  if (busy || !list) return;
  busy = true; fail('');
  const button = $('offline-get'); button.disabled = true;
  try {
    // Ask the browser not to clear this copy when space runs low.
    await navigator.storage?.persist?.().catch(() => false);
    const cache = await caches.open(ENGINES);
    const files = list.engines.flatMap((g) => g.files);
    for (const [i, file] of files.entries()) {
      if (!(await cache.match(file))) {
        const response = await fetch(file, { cache: 'no-cache' });
        if (!response.ok) throw new Error('Couldn’t download ' + file.replace('./vendor/', '') + '. Check your connection and try again.');
        await cache.put(file, response);
      }
      button.textContent = 'Downloading… ' + Math.round(((i + 1) / files.length) * 100) + '%';
    }
  } catch (error) { fail(error.name === 'QuotaExceededError' ? 'Not enough space on this device for the offline copy.' : error.message); }
  finally { busy = false; button.disabled = false; refresh(); }
}

$('offline-get').addEventListener('click', download);
$('offline-clear').addEventListener('click', async () => { await caches.delete(ENGINES); refresh(); });
