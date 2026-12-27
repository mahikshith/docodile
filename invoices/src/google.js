// "Log in with Google". It is only used to keep a copy of everything in the person's own Google Drive
// (drive.js). On the web Google's own sign-in script is fetched when the button is pressed, not before; in
// the Android app the phone does it. The key Google gives lasts an hour and is kept in memory alone.
import { el } from './kit.js';
import { phone } from './save.js';

// A folder in Drive that only this app can open. Their other files can't be seen with it.
const SCOPES = ['https://www.googleapis.com/auth/drive.appdata', 'https://www.googleapis.com/auth/userinfo.email'], SCRIPT = 'https://accounts.google.com/gsi/client';
// Whose Google project this is: <meta name="google-client"> in index.html. Empty, and no login is offered. See docs/google-login.md.
export const clientId = () => globalThis.document?.querySelector('meta[name="google-client"]')?.content.trim() || '';

const google = () => globalThis.google?.accounts?.oauth2, quiet = (words = '') => Object.assign(new Error(words), { quiet: true });
let key = null, script = null, asking = null; // key: { value, until, email }
const loadScript = () => google() ? Promise.resolve() : script ||= new Promise((ok, no) => {
  const node = el('script', { src: SCRIPT, async: true }), fail = () => { script = null; node.remove(); no(new Error('Google’s sign-in didn’t load. Check your internet, or a blocker that stops it.')); };
  node.addEventListener('load', () => google() ? ok() : fail()); node.addEventListener('error', fail);
  document.head.append(node);
});
const onWeb = async (email) => {
  await loadScript();
  return new Promise((ok, no) => {
    const refused = (type) => no(type === 'popup_closed' || type === 'access_denied' ? quiet() : new Error(type === 'popup_failed_to_open' ? 'Your browser blocked Google’s window. Press the button again, or allow pop-ups for this page.' : 'Google didn’t let you in. Try again in a moment.'));
    google().initTokenClient({
      client_id: clientId(), scope: SCOPES.join(' '), ...(email ? { login_hint: email } : {}), error_callback: (error) => refused(error?.type),
      callback: (got) => got.error ? refused(got.error) : google().hasGrantedAllScopes(got, SCOPES[0]) ? ok({ value: got.access_token, seconds: Number(got.expires_in) || 0 }) : no(new Error('Google didn’t get your permission to keep the copy. Press the button again and tick the box about its own data in your Google Drive.')),
    }).requestAccessToken({ prompt: email ? '' : 'select_account' });
  });
};
// The key, or null when the person has to press something first. `ask` may open Google's window.
export async function keyFor(email, ask) {
  if (key && key.until > Date.now() + 60_000 && (!email || key.email === email)) return key;
  if (!ask && !phone()) return null;
  return asking ||= (async () => {
    const got = phone() ? await phone().google({ scopes: SCOPES, email, ask }) : await onWeb(email);
    if (!got) return null;
    const response = await fetch('https://openidconnect.googleapis.com/v1/userinfo', { headers: { Authorization: 'Bearer ' + got.value } }), who = response.ok ? String((await response.json()).email || '') : '';
    if (!who) { forgetKey(got.value); throw new Error('Google didn’t say which account this is. Try again.'); }
    // One account at a time, so one person's invoices never end up in another's Drive.
    if (email && who !== email) throw new Error('That is another Google account. Log out first to change accounts.');
    return key = { value: got.value, until: Date.now() + (got.seconds || 3000) * 1000, email: who };
  })().finally(() => { asking = null; });
}
// Forgets the key. The permission itself stays: taking that away could make Google delete the copy.
export function forgetKey(value = key?.value) { key = null; if (value) phone()?.forgetGoogle?.(value); }
export const hasKey = () => !!key && key.until > Date.now() + 60_000;
