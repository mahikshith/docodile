// "Gmail, sent from here": the person signs in with Google once, and the invoice goes from this device
// straight to their own Gmail with the PDF attached. There is no server of ours in between. The only
// permission asked for is to send; their mail can't be read. The key Google gives lasts an hour and is
// kept in memory alone. Google's sign-in script is fetched when the person presses the button, not before.
import { el } from './kit.js';
import { note as log } from './log.js';

const SEND = 'https://www.googleapis.com/auth/gmail.send', SCRIPT = 'https://accounts.google.com/gsi/client', MOST = 25_000_000;
// Whose Google project this is: <meta name="google-client"> in index.html. Empty, and nothing here is offered. See docs/connect-gmail.md.
export const clientId = () => globalThis.document?.querySelector('meta[name="google-client"]')?.content.trim() || '';

// ---------- The message ----------
const utf8 = (s) => new TextEncoder().encode(s);
function base64(bytes) { let out = ''; for (let i = 0; i < bytes.length; i += 0x8000) out += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(out); }
const wrapped = (bytes) => base64(bytes).replace(/.{76}/g, '$&\r\n');
const oneLine = (s) => String(s ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').trim();
// A heading's words: as they are when plain, else in pieces of at most 45 bytes that never cut a letter in two.
function words(s) {
  const line = oneLine(s);
  if (/^[\x20-\x7e]*$/.test(line) && line.length < 60 && !line.includes('=?')) return line;
  const out = ['']; for (const ch of line) { if (utf8(out.at(-1) + ch).length > 45) out.push(''); out[out.length - 1] += ch; }
  return out.map((p) => '=?UTF-8?B?' + base64(utf8(p)) + '?=').join('\r\n ');
}
const named = (s) => { const w = words(s); return w.startsWith('=?') ? w : '"' + w.replace(/["\\]/g, '\\$&') + '"'; };
export function mime({ from, name = '', to, subject, body }, file = null, edge = 'docodile-' + crypto.randomUUID()) {
  const head = ['From: ' + (name.trim() ? named(name) + ' ' : '') + '<' + oneLine(from) + '>', 'To: ' + to.split(',').map(oneLine).join(',\r\n '), 'Subject: ' + words(subject), 'MIME-Version: 1.0'];
  const part = ['Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: base64', '', wrapped(utf8(String(body).replace(/\r?\n/g, '\r\n')))];
  if (!file) return [...head, ...part, ''].join('\r\n');
  const plain = oneLine(file.name).replace(/[^\x20-\x7e]|["\\%]/g, '_'), full = encodeURIComponent(oneLine(file.name)).replace(/['()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());
  return [...head, 'Content-Type: multipart/mixed; boundary="' + edge + '"', '', '--' + edge, ...part, '--' + edge, 'Content-Type: application/pdf', 'Content-Disposition: attachment; filename="' + plain + '";\r\n filename*=UTF-8\'\'' + full, 'Content-Transfer-Encoding: base64', '', wrapped(new Uint8Array(file.data)), '--' + edge + '--', ''].join('\r\n');
}

// ---------- Signing in ----------
let key = null, script = null; // key: { value, until, from }
const google = () => globalThis.google?.accounts?.oauth2;
export function ready() {
  if (google()) return Promise.resolve();
  return script ||= new Promise((ok, no) => {
    const node = el('script', { src: SCRIPT, async: true }), fail = () => { script = null; node.remove(); no(new Error('Google’s sign-in didn’t load. Check your internet, or a blocker that stops it.')); };
    node.addEventListener('load', () => google() ? ok() : fail()); node.addEventListener('error', fail);
    document.head.append(node);
  });
}
const signIn = (hint) => new Promise((ok, no) => {
  const refused = (type) => no(Object.assign(new Error({ popup_failed_to_open: 'Your browser blocked Google’s window. Press the button again, or allow pop-ups for this page.', popup_closed: '', access_denied: '' }[type] ?? 'Google didn’t let you in. Try again in a moment.'), { quiet: type === 'popup_closed' || type === 'access_denied', type }));
  google().initTokenClient({
    client_id: clientId(), scope: 'email ' + SEND, ...(hint ? { login_hint: hint } : {}),
    callback: (got) => got.error ? refused(got.error) : google().hasGrantedAllScopes(got, SEND) ? ok(got) : no(new Error('Google didn’t get your permission to send. Press the button again and tick “Send email on your behalf”.')),
    error_callback: (error) => refused(error?.type),
  }).requestAccessToken(hint ? { prompt: '' } : { prompt: 'select_account' });
});
export const connectedAs = (lib) => clientId() ? lib.meta.prefs?.gmail || '' : '';
export async function connect(lib) {
  await ready();
  const got = await signIn(connectedAs(lib)), response = await fetch('https://openidconnect.googleapis.com/v1/userinfo', { headers: { Authorization: 'Bearer ' + got.access_token } });
  const from = response.ok ? oneLine((await response.json()).email) : '';
  if (!from) throw new Error('Google didn’t say which address is yours. Try again.');
  key = { value: got.access_token, until: Date.now() + (Number(got.expires_in) || 0) * 1000, from };
  await lib.setPrefs({ gmail: from });
  log('invoice', 'Connected Gmail');
  return from;
}
export async function disconnect(lib) {
  if (key && google()) google().revoke(key.value, () => {});
  key = null; await lib.setPrefs({ gmail: '' });
}

// ---------- Sending ----------
const REASONS = { 400: 'Gmail didn’t accept that address or message. Check the address.', 403: 'Gmail refused it. Your account may not allow sending from other apps, or has sent too many today.', 413: 'This PDF is too big for Gmail. Its limit is 25 MB.', 429: 'Gmail is busy or you have sent a lot at once. Wait a minute and try again.' };
export async function sendMail(lib, mail, file) {
  if (/[^\x20-\x7e]/.test(mail.to)) throw new Error('Gmail can’t send to an address with accents or other scripts from here.');
  if (navigator.onLine === false) throw new Error('You are offline. Nothing was sent.');
  const was = connectedAs(lib);
  if (!key || key.from !== was || key.until < Date.now() + 60_000) { const now = await connect(lib); if (now !== was) throw new Error('You signed in as ' + now + ' this time. Press Send to send from there.'); }
  const message = new Blob([mime({ ...mail, from: key.from }, file)]);
  if (message.size > MOST) throw new Error(REASONS[413]);
  let response;
  try { response = await fetch('https://gmail.googleapis.com/upload/gmail/v1/users/me/messages/send?uploadType=media', { method: 'POST', headers: { Authorization: 'Bearer ' + key.value, 'Content-Type': 'message/rfc822' }, body: message }); }
  catch { throw new Error('The connection dropped before Gmail answered. Look in Gmail under Sent before you send it again.'); }
  if (response.ok) return;
  log('error', 'Gmail said no', { status: response.status });
  if (response.status === 401) { key = null; throw new Error('Google asks you to sign in again. Nothing was sent. Press Send once more.'); }
  throw new Error(REASONS[response.status] || (response.status >= 500 ? 'Gmail has a problem right now. Look under Sent before you try again.' : 'Gmail didn’t take it (' + response.status + ').'));
}
