// A copy of everything in the person's own Google Drive, so a lost phone or a removed app loses nothing.
// It is one file, in a folder only this app can open. After a change it is saved again by itself. Two
// devices share it: what the other one saved is brought in first, and the newest of each thing wins.
// PLACE is the only part that knows about Google; another cloud needs the same four jobs.
import { keyFor, forgetKey, hasKey, clientId } from './google.js';
import { phone } from './save.js';
import { note } from './log.js';

const NAME = 'docodile-invoices.json.gz', API = 'https://www.googleapis.com/drive/v3/files', UP = 'https://www.googleapis.com/upload/drive/v3/files', FIELDS = 'id,md5Checksum', SMALL = 5_000_000;
async function call(key, url, options = {}) {
  let response;
  try { response = await fetch(url, { ...options, headers: { Authorization: 'Bearer ' + key.value, ...(options.headers || {}) } }); } catch { throw new Error(navigator.onLine === false ? 'You are offline.' : 'Google Drive didn’t answer.'); }
  if (response.ok) return response;
  if (response.status === 401) forgetKey(key.value);
  const why = response.status === 403 ? await response.text().catch(() => '') : '';
  throw Object.assign(new Error(response.status === 401 ? 'Google asks you to log in again.' : /storageQuotaExceeded/.test(why) ? 'Your Google Drive is full. Make some room there.' : /insufficient|SCOPE/i.test(why) ? 'Google Drive said no. Log out and in again.' : 'Google Drive has a problem right now.'), { status: response.status });
}
const PLACE = {
  list: async (key) => (await (await call(key, API + '?spaces=appDataFolder&orderBy=modifiedTime%20desc&pageSize=10&fields=files(' + FIELDS + ')&q=' + encodeURIComponent('name = \'' + NAME + '\' and trashed = false'))).json()).files || [],
  read: async (key, id) => new Uint8Array(await (await call(key, API + '/' + encodeURIComponent(id) + '?alt=media')).arrayBuffer()),
  async write(key, id, bytes) {
    const about = JSON.stringify(id ? {} : { name: NAME, parents: ['appDataFolder'] }), to = UP + (id ? '/' + encodeURIComponent(id) : ''), method = id ? 'PATCH' : 'POST', json = 'application/json; charset=UTF-8';
    if (bytes.length > SMALL) {
      const place = (await call(key, to + '?uploadType=resumable&fields=' + FIELDS, { method, headers: { 'Content-Type': json, 'X-Upload-Content-Type': 'application/gzip' }, body: about })).headers.get('location');
      if (place) return (await call(key, place, { method: 'PUT', body: new Blob([bytes]) })).json();
    }
    const edge = 'docodile-' + crypto.randomUUID();
    return (await call(key, to + '?uploadType=multipart&fields=' + FIELDS, { method, headers: { 'Content-Type': 'multipart/related; boundary=' + edge }, body: new Blob(['--' + edge + '\r\nContent-Type: ' + json + '\r\n\r\n' + about + '\r\n--' + edge + '\r\nContent-Type: application/gzip\r\n\r\n', bytes, '\r\n--' + edge + '--']) })).json();
  },
  remove: (key, id) => call(key, API + '/' + encodeURIComponent(id), { method: 'DELETE' }).catch((error) => { if (error.status !== 404) throw error; }),
};
const through = async (data, stream) => new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(stream)).arrayBuffer());
const pack = (value) => through(JSON.stringify(value), new CompressionStream('gzip'));
async function unpack(bytes) { try { return JSON.parse(new TextDecoder().decode(await through(bytes, new DecompressionStream('gzip')))); } catch { throw new Error('The copy in your Google Drive can’t be read. It was left as it is.'); } }

// Is there anything here that the copy doesn't have? It happens when two devices saved at the same moment.
const marks = (all) => [...['docs', 'bills', 'clients', 'items', 'designs', 'entries', 'notes'].flatMap((s) => (Array.isArray(all[s]) ? all[s] : []).map((x) => s + ' ' + x?.id + ' ' + (x?.changed || 0))), ...Object.keys(all.meta?.gone || {}), ...Object.entries(all.meta?.when || {}).map(String)];
const lacks = (theirs, ours) => { const has = new Set(marks(theirs)); return marks(ours).some((m) => !has.has(m)); };

// ---------- What the app sees ----------
export const canLogIn = () => !!clientId() && typeof CompressionStream === 'function';
// { email, file, sum, at, dirty }: kept on this device only.
export const account = (lib) => lib.meta.google?.email ? lib.meta.google : null;
export const status = { busy: false, problem: '' };
const watchers = new Set(), tell = () => { for (const fn of watchers) fn(); };
export const onStatus = (fn) => { watchers.add(fn); return () => watchers.delete(fn); };
// The web can't renew the hour by itself: the person presses once.
export const needsPress = (lib) => !!account(lib) && !phone() && !hasKey();
const alone = (job) => navigator.locks ? navigator.locks.request('docodile-drive', job) : job();

// fresh: something changed after the last copy was packed.
let running = null, again = 0, tries = 0, fresh = false;
// Brings in what another device saved, then saves what is new here. False when a press is needed first.
export function sync(app, { ask = false } = {}) {
  return running ||= (async () => {
    const { lib } = app, was = account(lib);
    if (!was && !ask) return false;
    let done = false;
    status.busy = true; status.problem = ''; tell();
    try {
      const key = await keyFor(was?.email || '', ask);
      if (!key) return false;
      const added = await alone(() => exchange(app, key));
      tries = 0; done = true;
      return added;
    } catch (error) {
      if (error.quiet) return false;
      note('error', 'Google Drive: ' + error.message);
      status.problem = error.message;
      if (account(lib)) later(app, Math.min(30, 2 ** tries++) * 60_000);
      throw error;
    } finally { status.busy = false; running = null; if (done && account(lib)?.dirty) later(app, 3000); tell(); }
  })();
}
async function exchange({ lib }, key) {
  const was = account(lib) || { email: key.email, file: '', sum: '', at: 0, dirty: true }, files = await PLACE.list(key), added = { docs: 0, all: 0 };
  let more = was.dirty || files.length !== 1;
  // Two devices that logged in at the same moment may each have made a file. All are read, one is kept.
  for (const f of files) if (f.id !== was.file || f.md5Checksum !== was.sum) {
    const theirs = await unpack(await PLACE.read(key, f.id)), got = await lib.merge(theirs, { first: !was.at });
    more ||= lacks(theirs, lib.backup());
    added.docs += got.docs; added.all += Object.values(got).reduce((a, b) => a + b, 0);
  }
  let now = { ...was, file: files[0]?.id || '', sum: files[0]?.md5Checksum || '' };
  if (more) {
    // What changes from here on belongs to the next round. `dirty` stays set until the copy is there, in case the app is closed halfway.
    fresh = false;
    const made = await PLACE.write(key, now.file, await pack(lib.backup())); now = { ...now, file: made.id, sum: made.md5Checksum || '' };
    for (const f of files.slice(1)) await PLACE.remove(key, f.id);
  }
  await lib.setMeta('google', { ...now, at: Date.now(), dirty: fresh });
  return added;
}
function later(app, wait) { clearTimeout(again); again = setTimeout(() => { again = 0; if (account(app.lib)) sync(app).then((got) => arrived(app, got)).catch(() => {}); }, wait); }
// New things from the other device show at once, unless something is being typed.
function arrived(app, got) { if (got?.all && !['edit', 'new'].includes(document.body.dataset.screen) && !document.querySelector('dialog[open]')) app.refresh(); }
export async function logOut(app) { clearTimeout(again); again = 0; await running?.catch(() => {}); forgetKey(); status.problem = ''; await app.lib.setMeta('google', null); tell(); }
export async function deleteCopy(app) {
  await running?.catch(() => {});
  const key = await keyFor(account(app.lib).email, true);
  if (!key) return false;
  for (const f of await PLACE.list(key)) await PLACE.remove(key, f.id);
  await logOut(app); return true;
}
// From the start of the app on: a change is saved a few seconds after the last one.
export function watchDrive(app) {
  app.lib.onChange((what, id) => {
    if (['problem', 'all', 'merge'].includes(what) || (what === 'meta' && !['business', 'numbers', 'repeats'].includes(id))) return;
    fresh = true;
    const mine = account(app.lib); if (!mine) return;
    if (!mine.dirty) app.lib.setMeta('google', { ...mine, dirty: true });
    later(app, 6000);
  });
  const look = () => { if (account(app.lib)) later(app, 300); };
  addEventListener('online', look);
  let seen = Date.now(); document.addEventListener('visibilitychange', () => { if (document.hidden) { seen = Date.now(); if (account(app.lib)?.dirty) later(app, 0); } else if (Date.now() - seen > 120_000) look(); });
  look();
}
