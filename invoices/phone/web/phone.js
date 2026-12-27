// Only in the Android app: what a web page can't do by itself on a phone. It is loaded before the app
// and gives it `docodilePhone`. Files go to Documents › Docodile Invoices, the share sheet gets the
// real file, reminders are kept by the phone, and bills shared from other apps open in the reader.
import { toast, closeSheets } from './kit.js';
import { note } from './log.js';
import { blobOf } from './save.js';
import { notices } from './notices.js';
import { isOwed } from './library.js';
import { dueList } from './invoice-plan.js';
import { dueFor } from './invoice-model.js';
import { lineOf } from './note-book.js';

const cap = window.Capacitor, { Filesystem, Share, LocalNotifications, SharedFiles, SystemBars, Mail, Google } = cap?.Plugins || {};
const FOLDER = 'Docodile Invoices', CHUNK = 3 * 1024 * 1024; // a multiple of 3, so every piece is whole base64
const app = () => window.docodileInvoices;

const base64 = (bytes) => { let text = ''; for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(text); };
async function write(blob, path, directory) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  await Filesystem.writeFile({ path, directory, recursive: true, data: base64(bytes.subarray(0, CHUNK)) });
  for (let i = CHUNK; i < bytes.length; i += CHUNK) await Filesystem.appendFile({ path, directory, data: base64(bytes.subarray(i, i + CHUNK)) });
  return (await Filesystem.getUri({ path, directory })).uri;
}
async function freeName(name) {
  const dot = name.lastIndexOf('.'), stem = dot > 0 ? name.slice(0, dot) : name, ext = dot > 0 ? name.slice(dot) : '';
  for (let n = 1; n < 1000; n++) { const out = n > 1 ? stem + ' (' + n + ')' + ext : name; try { await Filesystem.stat({ path: FOLDER + '/' + out, directory: 'DOCUMENTS' }); } catch { return out; } }
  return stem + ' ' + Date.now() + ext;
}
const clean = (name) => String(name || 'file').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '-').slice(0, 150);
const shareUris = (files, words) => Share.share({ files, ...words }).catch((error) => { if (/cancel/i.test(error?.message || '')) throw new DOMException('closed', 'AbortError'); throw error; });

// The web's own share call, on the phone's share sheet. The copy it hands over sits in the app's cache.
navigator.canShare = () => true;
async function handOver(files) {
  const uris = [];
  await Filesystem.rmdir({ path: 'send', directory: 'CACHE', recursive: true }).catch(() => {});
  for (const file of files) uris.push(await write(file, 'send/' + clean(file.name), 'CACHE'));
  return uris;
}
navigator.share = async ({ files = [], title, text } = {}) => {
  const uris = await handOver(files);
  await (uris.length ? shareUris(uris, { title, text }) : Share.share({ title, text }).catch((error) => { if (!/cancel/i.test(error?.message || '')) throw error; }));
};

// ---------- Reminders ----------
const wanted = () => !!app()?.lib?.meta.prefs?.remind;
let timer = 0;
async function plan() {
  if (!LocalNotifications || !app()?.lib) return;
  const { lib } = app(), today = app().iso(), held = (await LocalNotifications.getPending()).notifications;
  if (held.length) await LocalNotifications.cancel({ notifications: held.map(({ id }) => ({ id })) });
  if (!wanted()) return;
  const list = notices({
    invoices: lib.list().filter((d) => isOwed(d, today)).map((d) => ({ id: d.id, number: d.invoice.number, client: d.invoice.to.name.trim(), due: dueFor(d.invoice) })),
    repeats: dueList(lib.meta.repeats, today).map((x) => ({ client: x.repeat.invoice?.to?.name || '', next: x.next })),
    notes: [...lib.notes.values()].filter((n) => n.on && !n.done).map((n) => ({ line: lineOf(n), on: n.on })),
  });
  if (list.length) await LocalNotifications.schedule({ notifications: list.map((n) => ({ id: n.id, title: n.title, body: n.body, extra: { go: n.go }, isExactNotification: false, schedule: { at: n.when, allowWhileIdle: true } })) });
}
const replan = () => { clearTimeout(timer); timer = setTimeout(() => plan().catch((error) => note('error', 'Reminders were not set: ' + error.message)), 800); };

window.docodilePhone = {
  // Saved, or the reason why not: this says so itself, once the file is really there.
  async save(blob, name) {
    try { const file = await freeName(clean(name)), uri = await write(blob, FOLDER + '/' + file, 'DOCUMENTS'); toast('Saved in Documents, ' + FOLDER + '.', { action: 'Share', run: () => shareUris([uri]).catch(() => {}) }); return true; }
    catch (error) { note('error', 'Saving on the phone failed: ' + error.message); toast('Couldn’t save it. Check that the phone has free space, then try again.', { bad: true }); return false; }
  },
  // The mail app, with the address, subject, words and file in place. Without a mail app, the share sheet.
  async mail({ to, subject, body }, file) {
    const [uri] = file ? await handOver([new File([blobOf(file.data, file.name)], file.name)]) : [];
    try { await Mail.compose({ to: to.split(',').filter(Boolean), subject, body, uri }); return true; }
    catch (error) {
      if (error?.code !== 'NO_APP') throw error;
      try { await (uri ? shareUris([uri], { title: subject, text: body }) : Share.share({ title: subject, text: body })); return true; } catch (closed) { if (closed?.name === 'AbortError' || /cancel/i.test(closed?.message || '')) return false; throw closed; }
    }
  },
  // Google's key for the copy in Drive. Asks only when `ask` is set; null when the person has to be asked first or turned back.
  async google({ scopes, email, ask }) {
    try { const { token } = await Google.authorize({ scopes, email, ask }); return token ? { value: token } : null; }
    catch (error) { if (error?.code === 'CLOSED') return null; note('error', 'Google login: ' + error?.message); throw new Error(error?.code === 'NOT_SET_UP' ? 'This copy of the app isn’t registered with Google yet.' : 'Google didn’t let you in. Try again in a moment.'); }
  },
  forgetGoogle: (token) => { Google.forget({ token }).catch(() => {}); },
  // Turns reminders on or off; false when the phone doesn't allow them.
  async remind(on) {
    if (on && (await LocalNotifications.requestPermissions()).display !== 'granted') return false;
    await app().lib.setPrefs({ remind: on });
    await plan();
    return true;
  },
  // The phone's back button: closes what is open, steps back, and leaves from Home.
  back() {
    const top = [...document.querySelectorAll('dialog[open]')].pop();
    if (top) { if (top.dispatchEvent(new Event('cancel', { cancelable: true }))) top.close(); return 'done'; }
    return /^#?(home)?$/.test(location.hash) ? 'leave' : 'back';
  },
};

// ---------- Bills shared from another app ----------
const seen = new Set();
async function receive(data) {
  const fresh = (data?.files || []).filter((f) => f?.path && !seen.has(f.path)), files = [];
  for (const f of fresh) {
    seen.add(f.path);
    try { const response = await fetch(cap.convertFileSrc('file://' + f.path)); if (!response.ok) throw new Error(String(response.status)); const blob = await response.blob(); files.push(new File([blob], f.name || 'bill', { type: f.type || blob.type })); } catch (error) { note('error', 'A shared file was not read: ' + error.message); }
  }
  if (fresh.length) SharedFiles.clear({ paths: fresh.map((f) => f.path) }).catch(() => {});
  if (files.length) { closeSheets(); app().handed = files; app().go('read'); }
  else if (fresh.length || data?.skipped) toast('Couldn’t open that file. Try sharing it again.', { bad: true });
}

// The clock and battery stay readable on the app's colours.
const bars = () => SystemBars?.setStyle({ style: document.documentElement.dataset.mode === 'day' ? 'LIGHT' : 'DARK' }).catch(() => {});
new MutationObserver(bars).observe(document.documentElement, { attributes: true, attributeFilter: ['data-mode'] });
bars();

// The app starts after this file; its library takes a moment to open.
(async () => {
  for (let i = 0; i < 600 && !(app()?.lib && document.body.dataset.screen); i++) await new Promise((ok) => setTimeout(ok, 50));
  if (!app()?.lib) return;
  app().lib.onChange(replan); replan();
  LocalNotifications?.addListener('localNotificationActionPerformed', ({ notification }) => { const go = notification?.extra?.go || 'home'; closeSheets(); app().go(/^edit\//.test(go) && !app().lib.docs.has(go.slice(5)) ? 'home' : go); });
  if (SharedFiles) { SharedFiles.addListener('shared', receive); SharedFiles.getShared().then(receive).catch(() => {}); }
})();
