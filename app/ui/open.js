// Opening a tool: the app's own screen when it has one, otherwise the site's
// tool page (site.html) inside the app. A file can come along either way: to
// the app's screen in memory, to the site's page through IndexedDB.
import { el, icon, button, kindOf, named } from './kit.js';
import { GROUPS, allTools, sitePage } from '../app-tools.js';
import { go } from './nav.js';

const pending = new Map();
export const takePending = (screen) => { const files = pending.get(screen) || null; pending.delete(screen); return files; };
export const groupOf = (tool) => tool.group || GROUPS.find((g) => g.tools.some((t) => t.title === tool.title))?.id || 'pdf';
export const tools = allTools();
export const byScreen = (screen) => tools.find((t) => t.screen === screen);

export async function openTool(tool, files = null, from = null) {
  if (tool.screen && !(tool.screen === 'invoice' && files)) {
    if (files?.length) pending.set(tool.screen, files);
    // Container transform: the tile grows into the tool's hero and its icon into
    // the medal (view transitions; a plain cross-fade where there are none).
    if (from) { named(from, 'tool-card'); named(from.querySelector('.ic'), 'hero'); }
    return go('#tool/' + tool.screen);
  }
  if (files?.length) await handOff(files, tool.href);
  location.href = sitePage(tool);
}

// Files for a page of the site: kept in IndexedDB until app-site.js picks them up.
export function handOff(files, hash) {
  return new Promise((resolve) => {
    const open = indexedDB.open('docodile-app', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('handoff');
    open.onerror = () => resolve(false);
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction('handoff', 'readwrite');
      tx.objectStore('handoff').put({ hash, time: Date.now(), files: files.map((f) => ({ name: f.name, type: f.type, blob: f })) }, 'pending');
      tx.oncomplete = () => { db.close(); resolve(true); };
      tx.onerror = () => { db.close(); resolve(false); };
    };
  });
}

// A tool tile: a sheet of paper with a folded corner; its icon and fold in its group's colour.
export function tile(tool, { onClick, wide = false, label } = {}) {
  const b = button({ class: 'tile g-' + groupOf(tool) + (wide ? ' wide' : ''), 'aria-label': label || tool.title }, el('span', { class: 'tile-ic' }, icon(tool.icon)), el('span', { class: 't', text: tool.short || tool.title }));
  b.addEventListener('click', () => (onClick ? onClick(tool, b) : openTool(tool, null, b)));
  return b;
}

// The jobs that take a file, the app's own screens first.
export function suggestionsFor(kinds, { exclude = [] } = {}) {
  return tools.filter((t) => !exclude.includes(t.title) && kinds.length && kinds.every((k) => t.accepts.includes(k)))
    .sort((a, b) => (b.screen ? 1 : 0) - (a.screen ? 1 : 0));
}
export const kindsOf = (files) => [...new Set(files.map((f) => kindOf(f.name)))];
