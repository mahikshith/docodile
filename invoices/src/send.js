// Sending by email: one sheet with the address, the subject and the message filled in. The mail leaves
// from the person's own mail account, so nothing goes through us and the answer comes back to them.
import { el, button, sheet, field, text, pick, note, toast } from './kit.js';
import { totals, formatMoney, formatDate, dueFor, kindOf } from './invoice-model.js';
import { download, shareFile, phone } from './save.js';
import { note as log } from './log.js';
import { clientId, connectedAs, connect, ready, sendMail } from './gmail.js';

const enc = (s) => encodeURIComponent(String(s ?? ''));
const lines = (s) => String(s).replace(/\r?\n/g, '\r\n');
export const MAILERS = {
  gmail: ['Gmail', (m) => 'https://mail.google.com/mail/?view=cm&fs=1&to=' + enc(m.to) + '&su=' + enc(m.subject) + '&body=' + enc(lines(m.body))],
  outlook: ['Outlook.com', (m) => 'https://outlook.live.com/mail/0/deeplink/compose?to=' + enc(m.to) + '&subject=' + enc(m.subject) + '&body=' + enc(lines(m.body))],
  office: ['Outlook for work', (m) => 'https://outlook.office.com/mail/deeplink/compose?to=' + enc(m.to) + '&subject=' + enc(m.subject) + '&body=' + enc(lines(m.body))],
  app: ['The mail app on this device', (m) => 'mailto:' + enc(m.to).replace(/%40/g, '@').replace(/%2C/g, ',') + '?subject=' + enc(m.subject) + '&body=' + enc(lines(m.body))],
};
export const mailUrl = (via, mail) => (Object.hasOwn(MAILERS, via) ? MAILERS[via] : MAILERS.app)[1](mail);
// The one used last; before that, a guess from the person's own address.
export function mailerFor(prefs, own = '', touch = false, direct = false) {
  if (direct && (prefs?.mailer === 'send' || !prefs?.mailer && (prefs?.gmail || /@(gmail|googlemail)\./i.test(own) || !own && !touch))) return 'send';
  if (Object.hasOwn(MAILERS, prefs?.mailer || '')) return prefs.mailer;
  if (/@(gmail|googlemail)\./i.test(own)) return 'gmail';
  if (/@(outlook|hotmail|live|msn)\./i.test(own)) return 'outlook';
  return touch ? 'app' : 'gmail';
}
// Customers with an email address: saved ones first, then those only an invoice knows. [{ name, email }]
export function contactsOf(lib) {
  const by = new Map(), add = (c) => { const name = c.name.trim(), email = c.email.trim(); if (name && email && !by.has(name.toLowerCase())) by.set(name.toLowerCase(), { name, email }); };
  for (const c of lib.clients.values()) add(c);
  for (const d of [...lib.docs.values()].sort((a, b) => b.changed - a.changed)) add(d.invoice.to);
  return [...by.values()].sort((a, b) => a.name.localeCompare(b.name));
}
// Where a customer's mail goes: the address on the invoice, or the one kept for them.
export const emailFor = (lib, to) => to.email.trim() || contactsOf(lib).find((c) => c.name.toLowerCase() === to.name.trim().toLowerCase())?.email || '';
// What was typed, as addresses. A customer's name counts as their address. { to: 'a@x.com,b@y.com', bad: 'the part that is neither' }
export function addressesIn(typed, contacts = []) {
  const known = (s) => contacts.find((c) => c.name.toLowerCase() === s.toLowerCase())?.email, whole = known(String(typed).trim()), out = [];
  for (const part of (whole || String(typed)).split(/[,;\n]+/).map((s) => s.trim()).filter(Boolean)) {
    const bare = (/<([^<>]+)>$/.exec(part)?.[1] || part).trim(), found = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>".]+$/.test(bare) ? bare : known(part);
    if (!found) return { to: '', bad: part };
    if (!out.includes(found)) out.push(found);
  }
  return { to: out.join(','), bad: '' };
}
export function invoiceWords(inv) {
  const t = totals(inv), due = dueFor(inv), name = kindOf(inv).name, me = inv.from.name.trim(), to = inv.to.name.trim(), what = [name.toLowerCase(), inv.number.trim()].filter(Boolean).join(' ');
  const amount = inv.kind === 'delivery' ? '' : ' for ' + formatMoney(t.paid ? t.balance : t.total, inv.currency, inv.settings.numbers);
  const until = !due || ['receipt', 'credit', 'delivery'].includes(inv.kind) ? '' : (['quote', 'estimate'].includes(inv.kind) ? ', good until ' : ', due ') + formatDate(due, inv.settings.dates);
  return { subject: [name, inv.number.trim()].filter(Boolean).join(' ') + (me ? ' from ' + me : ''), body: 'Hello' + (to ? ' ' + to : '') + ',\n\nPlease find attached ' + what + amount + until + '.\n\nThank you' + (me ? ',\n' + me : ''), name: me };
}
function follow(url) {
  const web = url.startsWith('https:'), a = el('a', { href: url, target: web ? '_blank' : null, rel: 'noopener noreferrer' });
  document.body.append(a); a.click(); a.remove();
}
// Opens the message, filled in. On the phone the file is attached; a web page may not attach one, so it is
// saved for the person to add. False when they turned back.
export async function openMail(app, mail, file = null, via = '') {
  if (phone()) return phone().mail(mail, file);
  if (file) download(file.data, file.name);
  follow(mailUrl(via || mailerFor(app.lib.meta.prefs, app.lib.meta.business?.from?.email, matchMedia('(pointer: coarse)').matches), mail));
  return true;
}
// words: { to, subject, body }; make: () => { data, name }; sent: (typed address) => after it was opened.
export function emailPanel(app, { words, make, sent = () => {} }) {
  const contacts = contactsOf(app.lib), mail = { ...words }, said = el('div', { role: 'status' }), onPhone = !!phone();
  const direct = !onPhone && !!clientId();
  let via = mailerFor(app.lib.meta.prefs, app.lib.meta.business?.from?.email, matchMedia('(pointer: coarse)').matches, direct);
  // Made while the person reads the message, so the mail page opens at once when they press the button.
  const file = make(); file.catch(() => {});
  const to = text(mail.to, (v) => { mail.to = v; said.replaceChildren(); }, { list: 'mail-names', inputmode: 'email', autocapitalize: 'none', spellcheck: 'false', placeholder: 'name@example.com', k: 'mail.to' });
  const own = () => via === 'send', bad = (words) => said.replaceChildren(note(words, true));
  const go = async () => {
    said.replaceChildren();
    if (own() && !connectedAs(app.lib)) { try { await connect(app.lib); } catch (error) { if (!error.quiet) bad(error.message); } paint(); return; }
    const got = addressesIn(mail.to, contacts);
    if (got.bad || own() && !got.to) { bad(got.bad ? '“' + got.bad + '” isn’t an email address or a customer whose address you saved.' : 'Type who it goes to first.'); to.focus(); return; }
    if (own()) {
      try { await sendMail(app.lib, { ...mail, to: got.to }, await file); } catch (error) { if (!error.quiet) bad(error.message || 'That didn’t work.'); paint(); return; }
      log('invoice', 'Sent an email', { via: 'gmail' }); await app.lib.setPrefs({ mailer: via }); close(); await sent(got.to); toast('Sent, with the PDF attached. It is in your Gmail under Sent.', { time: 7000 }); return;
    }
    try {
      if (await openMail(app, { ...mail, to: got.to }, await file, via) === false) return;
      log('invoice', 'Opened an email', { via: onPhone ? 'phone' : via });
      if (!onPhone) await app.lib.setPrefs({ mailer: via });
      close(); await sent(got.to);
      if (!onPhone) toast('Your message is open. Add the PDF from your downloads, then send it.', { time: 9000 });
    } catch (error) { log('error', 'Emailing failed: ' + error.message); bad('That didn’t work: ' + (error.message || 'unknown problem')); }
  };
  const send = button('Open my email', go, { kind: 'main', ic: 'mail' }), hint = el('p', { class: 'field-hint' });
  function paint() {
    const as = connectedAs(app.lib);
    send.querySelector('span').textContent = !own() ? 'Open my email' : as ? 'Send' : 'Connect Gmail';
    hint.textContent = !own() ? 'The PDF is saved to your downloads. Add it to the message before you send.' : as ? 'Goes from ' + as + ', with the PDF attached.' : 'Sends it with the PDF attached. Sign in with Google once; it can send for you but can’t read your mail. The invoice goes from this device to your Gmail.';
    if (own() && as) ready().catch(() => {});
  }
  const { close } = sheet('Email it', [
    field('To', to, '', 'An email address, or a customer’s name.'), el('datalist', { id: 'mail-names' }, contacts.slice(0, 500).map((c) => el('option', { value: c.email }, c.name))),
    field('Subject', text(mail.subject, (v) => { mail.subject = v; }, { k: 'mail.subject' })), field('Message', text(mail.body, (v) => { mail.body = v; }, { rows: 8, k: 'mail.body' })),
    onPhone ? null : field('Send with', pick([...(direct ? [['send', 'Gmail, sent from here']] : []), ...Object.entries(MAILERS).map(([id, [name]]) => [id, direct && id === 'gmail' ? 'Gmail, in a new tab' : name])], via, (v) => { via = v; said.replaceChildren(); paint(); }, { k: 'mail.via' })), onPhone ? null : hint, said,
  ], { foot: [send] });
  if (!onPhone) paint();
  if (!mail.to) to.focus();
}
// By WhatsApp, text message and the like: the share sheet takes the PDF and the words. Without one, WhatsApp opens with the words.
export async function messageIt(file, words, able) {
  if (able) return shareFile(file.data, file.name, { title: words.subject, text: words.body });
  download(file.data, file.name); follow('https://wa.me/?text=' + enc(words.body));
  toast('WhatsApp is open. Add the PDF from your downloads.', { time: 9000 });
  return true;
}
