// Settings: colours, your details, a backup, working offline, and the log.
import { el, icon, button, field, text, pick, tick, segments, sheet, ask, toast, filePicker, disc, goRow, initials } from './kit.js';
import { forgetTour } from './tour.js';
import { section } from './doc-bits.js';
import { CURRENCIES, NUMBER_STYLES, DATE_STYLES, TERMS, emptyInvoice, normalize, formatDate } from './invoice-model.js';
import { OCR_LANGUAGES, ocrLanguage, setOcrLanguage } from './ocr-note.js';
import { forgetAll } from './invoice-learn.js';
import { download, copyText, phone, saved } from './save.js';
import { logText, clearLog, siteVersion } from './log.js';
import { dueList } from './invoice-plan.js';
import { COUNTRIES } from './einvoice.js';
import { landOfId } from './tax-rules.js';
import { accountCard } from './account.js';
import { account, logOut } from './drive.js';

const PALETTES = [['emerald', 'Emerald Vault', ['#051C15', '#184638', '#E9BC58', '#9AF5C4']], ['aubergine', 'Aubergine Dusk', ['#190B22', '#412852', '#FFAB7D', '#D3AEFF']], ['lagoon', 'Deep Lagoon', ['#031A25', '#144657', '#4FE0D3', '#FFB199']]];
export const backupName = (iso) => 'docodile-invoices-backup-' + iso + '.json';
export async function saveBackup(app) { if (await download(JSON.stringify(app.lib.backup()), backupName(app.iso())) === false) return; await app.lib.setPrefs({ backedUp: app.iso() }); saved('Saved. Keep that file somewhere safe.'); }

export function settingsScreen(app) {
  const { lib } = app, look = window.docodileLook, b = normalize({ ...emptyInvoice(app.today()), ...(lib.meta.business || {}) }), prefs = lib.meta.prefs || {};
  let timer = 0;
  const keep = () => { clearTimeout(timer); timer = setTimeout(() => { timer = 0; return write(); }, 400); };
  const write = () => lib.setMeta('business', { ...(lib.meta.business || {}), from: b.from, logo: b.logo, signatureImage: b.signatureImage, taxes: b.taxes, currency: b.currency, taxMode: b.taxMode, payment: b.payment, pay: b.pay, termsText: b.termsText, notes: b.notes, terms: b.terms, land: b.land, settings: b.settings });
  const colours = el('div', { class: 'palettes', role: 'radiogroup', 'aria-label': 'Colours' }), paint = () => colours.replaceChildren(...PALETTES.map(([id, name, dots]) => el('button', { type: 'button', role: 'radio', 'aria-checked': String(look.get().palette === id), class: 'palette', onclick: () => { look.set({ palette: id }); paint(); } }, el('span', { class: 'palette-dots' }, dots.map((c) => { const d = el('i'); d.style.background = c; return d; })), el('span', {}, look.get().palette === id ? icon('check') : null, name))));
  paint();
  const set = (o, key) => (v) => { o[key] = v; keep(); };
  const restore = filePicker('.json,application/json', async ([file]) => {
    try {
      if (file.size > 300_000_000) throw new Error('That file is too big to be a backup.');
      let raw; try { raw = JSON.parse(await file.text()); } catch { throw new Error('That file is damaged or isn’t a backup.'); }
      const added = await lib.restore(raw), n = Object.values(added).reduce((x, y) => x + y, 0);
      app.refresh(); toast(n ? 'Brought back ' + added.docs + ' invoices, ' + added.clients + ' customers, ' + added.bills + ' bills and ' + added.items + ' items.' : 'Everything in that file was here already.', { time: 8000 });
    } catch (error) { toast(error.message || 'That backup couldn’t be read.', { bad: true }); }
  });
  const count = lib.docs.size + lib.bills.size + lib.clients.size + lib.entries.size, repeats = dueList(lib.meta.repeats, app.iso());
  // Kept as it is typed; the row behind says the new words when the sheet goes.
  const shut = async () => { clearTimeout(timer); timer = 0; await write(); if (document.body.dataset.screen === 'settings') app.refresh(); }, done = (close) => button('Done', close, { kind: 'main' });
  function you() { sheet('Your details', [field('Business or your name', text(b.from.name, set(b.from, 'name'))), field('Address', text(b.from.address, set(b.from, 'address'), { rows: 2 })), el('div', { class: 'grid2' }, field('Email', text(b.from.email, set(b.from, 'email'), { type: 'email' })), field('Phone', text(b.from.phone, set(b.from, 'phone'), { type: 'tel' })), field('Country', pick([['', 'Pick yours'], ...COUNTRIES.map((c) => [c.code, c.name])], b.land, set(b, 'land'))), field('Tax number (GSTIN, VAT, ABN)', text(b.from.taxId, (v) => { b.from.taxId = v; b.land ||= landOfId(v); keep(); }))), field('How to pay you', text(b.payment, set(b, 'payment'), { rows: 2 })), el('p', { class: 'soft' }, 'On every new invoice. Your logo, tax and look come from the last one you saved.')], { foot: done, onClose: shut }); }
  function formats() { sheet('Currency, dates and paper', el('div', { class: 'grid2' }, field('Currency', pick(CURRENCIES.map((c) => [c.code, c.code + '  ' + c.sign.trim()]), b.currency, set(b, 'currency'))), field('Numbers', pick(NUMBER_STYLES.map((n) => [n.id, n.name]), b.settings.numbers, set(b.settings, 'numbers'))), field('Dates', pick(DATE_STYLES.map((d) => [d.id, d.name]), b.settings.dates, set(b.settings, 'dates'))), field('Paper', pick([['A4', 'A4'], ['Letter', 'US Letter']], b.settings.page, set(b.settings, 'page'))), field('Time to pay', pick(TERMS.filter((t) => t.id !== 'custom').map((t) => [t.id, t.name]), b.terms === 'custom' ? 'net30' : b.terms, set(b, 'terms')))), { foot: done, onClose: shut }); }
  const node = [app.top('Settings', { back: 'home' }),
    el('div', { class: 'card card-list' }, el('button', { type: 'button', class: 'go-row me', onclick: you }, b.logo ? el('img', { class: 'me-logo', src: b.logo.data, alt: '' }) : disc('', '', b.from.name.trim() ? initials(b.from.name) : '?'), el('span', { class: 'menu-words' }, el('strong', {}, b.from.name.trim() || 'Add your details'), el('small', {}, b.from.email || 'They go on every new invoice')), icon('next', 'go-arrow')),
      goRow('money', 'Currency, dates and paper', [b.currency, formatDate(app.iso(), b.settings.dates), b.settings.page === 'Letter' ? 'US Letter' : 'A4'].join(', '), formats)),
    accountCard(app),
    section('Backup', el('div', { class: 'card' }, el('p', { class: lib.kept ? '' : 'is-late' }, lib.kept ? (account(lib) ? 'Besides the copy in your Google Drive, you can keep a file of your own. ' : 'Everything is kept on this device only. ') + (phone() ? 'Removing the app' : 'Clearing your browser') + (account(lib) ? ' clears what is on this device.' : ' clears it, so save a backup now and then.') : 'This browser won’t keep anything (a private window, perhaps). Save a backup before you close it.'), el('p', { class: 'soft' }, prefs.backedUp ? 'Last backup: ' + formatDate(prefs.backedUp, 'long') + '.' : count ? 'No backup yet.' : 'Nothing to back up yet.'), el('div', { class: 'row' }, button('Save a backup', () => saveBackup(app), { ic: 'save' }), button('Bring one back', () => restore.click(), { ic: 'upload' }), restore), el('p', { class: 'soft' }, 'Also the way to move to another phone or computer.'))),
    repeats.length ? section('Repeating', el('div', { class: 'card card-list' }, repeats.map((x) => el('div', { class: 'todo' }, disc('repeat'), el('span', { class: 'todo-words' }, el('strong', {}, x.repeat.invoice?.to?.name || 'No customer'), el('small', {}, x.repeat.every + ', next ' + formatDate(x.next, 'short'))), button('Stop', async () => { const was = lib.meta.repeats; await lib.setMeta('repeats', was.filter((r) => r.id !== x.repeat.id)); app.refresh(); toast('Stopped.', { action: 'Undo', run: () => lib.setMeta('repeats', was).then(app.refresh) }); }, { cls: 'btn-small' }))))) : null,
    phone() ? section('Reminders', el('div', { class: 'card' }, tick('Tell me when an invoice is due', prefs.remind, async (on) => { if (!await phone().remind(on)) { toast('Your phone blocks messages from this app. Allow them in its settings first.', { bad: true }); app.refresh(); } }), el('p', { class: 'soft' }, 'At nine on the day, a week later if it’s still unpaid, and when a repeating invoice should go out.'))) : null,
    section('Colours', el('div', { class: 'card' }, colours, segments([['night', 'Night', 'moon'], ['day', 'Day', 'sun'], ['auto', 'Auto', 'gear']], look.get().mode, (v) => look.set({ mode: v }), { label: 'Night or day' }))),
    section('Reading bills', el('div', { class: 'card' }, field('Language on photos and scans', pick(OCR_LANGUAGES, ocrLanguage(), setOcrLanguage)), el('div', { class: 'row' }, button('Forget what I taught it', () => { let s = null; try { s = localStorage; } catch { /* none */ } forgetAll(s); toast('Forgotten. Bills are read as they come.'); }, { ic: 'undo' })))),
    phone() ? null : section('Use it offline', offline()),
    section('Help', el('div', { class: 'card card-list' }, goRow('help', 'Start the tutorial', '', () => { forgetTour(); app.go('home'); }), goRow('text', 'See the log', '', showLog), goRow('bin', 'Delete everything', '', async () => { if (await ask('Delete everything?', 'Every invoice, bill, customer and design on this device goes. There is no undo. A backup file you saved still works.' + (account(lib) ? ' You are logged out, and the copy in your Google Drive stays until you delete it there.' : ''), 'Delete it all', { danger: true })) { await logOut(app); await lib.wipe(); app.reads = []; app.go('home'); toast('Everything is gone from this device.'); } }, { danger: true }))),
    el('p', { class: 'soft about' }, 'Docodile Invoices ' + (siteVersion() || '') + '. Free, no account needed, ' + (account(lib) ? 'only your own Google Drive gets a copy. ' : 'nothing is uploaded. '), phone() ? null : el('a', { href: '../' }, 'More Docodile tools'))];
  return { node, title: 'Settings', leave: () => { if (timer) { clearTimeout(timer); return write(); } } };
}
function showLog() {
  const about = [['App', 'Docodile Invoices ' + (siteVersion() || '')], ['Copied', new Date().toISOString()], ['Browser', navigator.userAgent], ['Window', innerWidth + ' x ' + innerHeight], ['Online', navigator.onLine === false ? 'no' : 'yes']], pre = el('pre', { class: 'log', tabindex: 0 }, logText(about));
  sheet('Log', [el('p', { class: 'soft' }, 'What the app did, without your names, amounts or file names. It stays here unless you copy it.'), pre], { wide: true, foot: [button('Clear', () => { clearLog(); pre.textContent = logText(about); }, { kind: 'quiet' }), button('Save', () => download(logText(about), 'docodile-invoices-log.txt'), { ic: 'save' }), button('Copy', async () => { if (await copyText(logText(about))) toast('Copied.'); }, { ic: 'copy', kind: 'main' })] });
  pre.scrollTop = pre.scrollHeight;
}
// The app works offline after the first visit; the engines for PDFs and photos can be fetched ahead.
function offline() {
  const box = el('div', { class: 'card' }), size = (n) => (n / 1e6).toFixed(n > 1e7 ? 0 : 1) + ' MB';
  if (!('serviceWorker' in navigator) || !window.caches) { box.append(el('p', { class: 'soft' }, 'This browser can’t keep the app for offline use.')); return box; }
  box.append(el('p', { class: 'soft' }, 'Looking at what is here…'));
  (async () => {
    try {
      const list = await (await fetch('./offline.json')).json(), draw = async () => {
        const have = await caches.open('docinv-engines'), rows = [];
        for (const g of list.engines) { let got = 0; const kept = new Set((await have.keys()).map((r) => new URL(r.url).pathname)); for (const f of g.files) if (kept.has(new URL(f, location.href).pathname)) got++; rows.push([g, got]); }
        const missing = rows.filter(([g, got]) => got < g.files.length), bytes = missing.reduce((n, [g]) => n + g.bytes, 0), said = el('p', { class: 'soft', role: 'status' }, missing.length ? 'You can already make invoices without internet. Get the rest to read photos and use every font offline too.' : 'Everything is on this device. It all works without internet.');
        box.replaceChildren(said, el('ul', { class: 'why' }, rows.map(([g, got]) => el('li', { class: got >= g.files.length ? 'why-ok' : '' }, icon(got >= g.files.length ? 'check' : 'save'), el('span', {}, g.name + ', ' + size(g.bytes))))), missing.length ? el('div', { class: 'row' }, button('Get it all, ' + size(bytes), async () => {
          const files = missing.flatMap(([g]) => g.files); let done = 0, failed = 0;
          for (let i = 0; i < files.length; i += 6) { await Promise.all(files.slice(i, i + 6).map(async (f) => { try { if (!await have.match(f)) { const r = await fetch(f); if (!r.ok) throw new Error(String(r.status)); await have.put(f, r); } } catch { failed++; } done++; })); said.textContent = 'Getting it: ' + Math.round(done / files.length * 100) + '%'; }
          await draw(); if (failed) toast('Some of it didn’t arrive. Try again when the connection is better.', { bad: true });
        }, { ic: 'save' })) : null);
      };
      await draw();
    } catch { box.replaceChildren(el('p', { class: 'soft' }, 'You are offline. Your invoices still open.')); }
  })();
  return box;
}
