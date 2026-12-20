// The file comes first: a file opened with "Open a file", shared into the app
// from another app (Share › Docodile, Open with › Docodile), or picked from
// Files lands on a sheet of the jobs that fit it.
import * as kit from './kit.js';
import { el, button, icon, plural } from './kit.js';
import { suggestionsFor, kindsOf, tile, openTool } from './open.js';
import { thumbEl } from './screens.js';

export const ACCEPT_ANY = '.pdf,application/pdf,image/*,.heic,.heif,.docx,.xlsx,.pptx,.csv,.txt';

// A file picker that resolves with the chosen files ([] when cancelled).
export function pickFiles({ accept = ACCEPT_ANY, multiple = false, capture = null } = {}) {
  return new Promise((resolve) => {
    const input = el('input', { type: 'file', accept, multiple, capture, hidden: true });
    document.body.append(input);
    const done = (files) => { input.remove(); resolve(files); };
    input.addEventListener('change', () => done([...input.files]));
    input.addEventListener('cancel', () => done([]));
    input.click();
  });
}

export function offer(files, { title = 'What do you want to do?' } = {}) {
  const kinds = kindsOf(files);
  const found = suggestionsFor(kinds);
  const one = files[0];
  const size = files.reduce((n, f) => n + f.size, 0);
  const top = el('div', { class: 'sheet-file' }, thumbEl(one),
    el('div', {}, el('strong', { text: files.length === 1 ? one.name : plural(files.length, 'file') }), el('small', { text: (files.length === 1 ? '' : one.name + ' and more, ') + kit.bytes(size) })));
  const pick = async (tool) => { await s.close(); openTool(tool, files); };
  const body = el('div');
  if (!found.length) body.append(el('p', { class: 'sheet-head', text: 'There’s no tool in the app for this kind of file yet. The website converts many more.' }));
  else {
    body.append(el('div', { class: 'suggest' }, found.slice(0, 4).map((t) => tile(t, { onClick: pick }))));
    const rest = found.slice(4);
    if (rest.length) body.append(el('p', { class: 'card-head suggest-more', text: 'More for ' + (files.length === 1 ? 'this file' : 'these files') }),
      el('ul', { class: 'list' }, rest.map((t) => el('li', {}, button({ class: 'row', onclick: () => pick(t) }, el('span', { class: 'lead' }, icon(t.icon)), el('span', { class: 'words' }, el('strong', { text: t.title })), icon('chevron', 'ic trail'))))));
  }
  const s = kit.sheet({ title, top, body });
  return s;
}

// Files shared into the app: SharedFilesPlugin copies them into the app's cache;
// this reads the copies, clears them, and offers the jobs.
export function startIncoming() {
  const cap = kit.cap;
  const Shared = kit.native ? kit.plugins.SharedFiles : null;
  if (!Shared) return;
  const seen = new Set();
  async function receive(data) {
    const fresh = (data?.files || []).filter((f) => f?.path && !seen.has(f.path));
    if (data?.skipped && !fresh.length) kit.snack('That’s too much at once. Files shared together can be up to 500 MB.');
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
    if (!files.length) { kit.snack('Couldn’t open that file. Try sharing it again.'); return; }
    if (kit.hasLayer()) await kit.dropAllLayers();
    offer(files);
  }
  Shared.addListener('shared', receive);
  Shared.getShared().then(receive).catch(() => {});
}
