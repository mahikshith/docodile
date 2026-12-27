// What the person sees of the login: the card in Settings, the offer on Home, and the messages.
import { el, icon, button, ask, toast } from './kit.js';
import { section } from './doc-bits.js';
import { formatDate, isoDate } from './invoice-model.js';
import { phone } from './save.js';
import { account, canLogIn, status, sync, logOut, deleteCopy, needsPress, onStatus } from './drive.js';

const counted = (n, one, many) => n + ' ' + (n === 1 ? one : many);
// Logs in the first time, and later opens Google's window again when it asks for it.
export const press = (app) => async () => {
  const before = account(app.lib);
  try {
    const got = await sync(app, { ask: true });
    if (!got) return;
    app.refresh();
    toast(got.docs ? 'Brought in ' + counted(got.docs, 'invoice', 'invoices') + ' from your Google Drive.' : before ? 'Everything is in your Google Drive.' : 'Logged in. Your invoices are in your Google Drive now.', { time: 7000 });
  } catch (error) { toast(error.message || 'That didn’t work.', { bad: true }); app.refresh(); }
};
const when = (at) => { const d = new Date(at), day = isoDate(d); return (day === isoDate(new Date()) ? 'today' : formatDate(day, 'long')) + ' at ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); };

export function accountCard(app) {
  if (!canLogIn()) return null;
  const { lib } = app, line = el('p', { class: 'soft', role: 'status' }), mine = account(lib);
  if (!mine) return section('Log in', el('div', { class: 'card' }, el('p', { class: 'soft' }, 'Keeps a copy of everything in your own Google Drive. Lose this ' + (phone() ? 'phone' : 'device') + ' or remove the app, log in again, and it all comes back. We never see it.'), el('div', { class: 'row' }, button('Log in with Google', press(app), { ic: 'lock' }))));
  const paint = () => {
    const now = account(lib); if (!now) return;
    line.className = status.problem ? 'is-late' : 'soft';
    line.textContent = status.busy ? 'Saving to your Google Drive…' : status.problem ? status.problem + ' Your invoices are safe on this device.' : (now.at ? 'Last saved to your Google Drive ' + when(now.at) + '.' : 'Not saved to your Google Drive yet.') + (now.dirty && needsPress(lib) ? ' Something changed since. Press “Save now”.' : '');
  };
  // Watches while the card is on the screen.
  const stop = onStatus(() => { if (line.isConnected) paint(); else if (line.dataset.shown) stop(); });
  requestAnimationFrame(() => { line.dataset.shown = '1'; }); paint();
  return section('Google account', el('div', { class: 'card' }, el('p', {}, el('strong', {}, mine.email)), line, el('div', { class: 'row' },
    button('Save now', press(app), { ic: 'save' }),
    button('Log out', async () => { if (account(lib)?.dirty && !await ask('Log out now?', 'Your last changes aren’t in your Google Drive yet. They stay on this device.', 'Log out')) return; await logOut(app); app.refresh(); toast('Logged out. Your invoices stay on this device and in your Google Drive.', { time: 7000 }); }, { kind: 'quiet' }),
    button('Delete the copy', async () => { if (!await ask('Delete the copy in your Google Drive?', 'Your invoices stay on this device only, and you are logged out. Other devices keep what they have.', 'Delete the copy', { danger: true })) return; try { if (!await deleteCopy(app)) return; app.refresh(); toast('The copy in your Google Drive is gone.'); } catch (error) { toast(error.message, { bad: true }); } }, { kind: 'quiet', ic: 'bin' }))));
}
// On Home, among what needs you: a press Google asks for, or the offer to log in once there is something to lose.
export function accountTodo(app, count) {
  if (!canLogIn()) return [];
  const { lib } = app, mine = account(lib), row = (ic, title, small, ...buttons) => [el('div', { class: 'todo' }, icon(ic), el('span', { class: 'todo-words' }, el('strong', {}, title), el('small', {}, small)), ...buttons)];
  if (mine) return needsPress(lib) ? row('lock', mine.dirty ? 'Save your last changes' : 'Get the newest from your Drive', 'Google asks for this now and then', button(mine.dirty ? 'Save' : 'Get it', press(app), { cls: 'btn-small' })) : [];
  if (count < 2 || lib.meta.prefs?.noLogin) return [];
  return row('lock', 'Don’t lose your invoices', 'Keep a copy in your Google Drive', button('Log in', press(app), { cls: 'btn-small' }), button('', async () => { await lib.setPrefs({ noLogin: true }); app.refresh(); toast('You can log in later, in Settings.'); }, { ic: 'close', kind: 'quiet', aria: 'Not now' }));
}
export const loginButton = (app) => canLogIn() && !account(app.lib) ? button('Used it before? Log in', press(app), { kind: 'quiet', ic: 'lock' }) : null;
