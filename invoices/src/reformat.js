// Change the format: bills that were read, saved as PDF, Word or Excel. Either
// the page as it came (made searchable, or turned into Word) or the same
// invoice in one of your designs. Also CSV, Xero, QuickBooks and renamed files.
import { el, icon, button, field, text, pick, segments, tick, sheet, note, toast, filePicker, empty } from './kit.js';
import * as libs from './libs.js';
import { invoicePdf } from './invoice-pdf.js';
import { toMakerInvoice, appendToBook, lineExtras, accountingFiles, ACCOUNTING } from './invoice-read.js';
import { makerFromEinvoice } from './einvoice.js';
import { TEMPLATES, normalize } from './invoice-model.js';
import { invoiceDoc, invoiceSheet, readBooks, cleanColumns, columnsFor, columnValue, pickable, nameFor, NAME_PARTS } from './formats.js';
import { downloadAll, safeName, phone, TYPES } from './save.js';
import { pagesOf } from './paper.js';
import { ocrLanguage } from './ocr-note.js';
import { cleanOwn, REST } from './own-fields.js';
import { stateChip, storage, billAt } from './reader.js';
import { wordsAt } from './note-book.js';
import { sheetTable } from './saving.js';
import { note as log } from './log.js';

const LAYOUTS = [['book', 'One file: a sheet of invoices and a sheet of lines'], ['flat', 'One file, one sheet: a row per line'], ['tabs', 'One file, a tab per invoice'], ['each', 'A file per invoice']];
const stem = (r) => safeName((r.file || '').replace(/\.[^.]+$/, '') || r.fields.number, 'bill');
const isPdf = (f) => /\.pdf$/i.test(f?.name || '') || f?.type === 'application/pdf';

// The words of a scan or photo with their places, read once and kept for this visit.
async function ocrOf(r, tell) {
  if (r.ocr) return r.ocr;
  const { recognize, pdfPagesForOcr } = await import('./conv-ocr.js');
  let sources = [r.original];
  if (isPdf(r.original)) { sources = await pdfPagesForOcr(new Uint8Array(await r.original.arrayBuffer())); if (r.only) sources = r.only.map((i) => sources[i]); }
  r.ocr = (await recognize(sources, { pdf: true, lang: ocrLanguage(), onPage: (n, of) => tell('Reading page ' + n + ' of ' + of) })).pages;
  return r.ocr;
}
export const hasPage = (r) => !!r.original && (isPdf(r.original) || r.via === 'photo' || r.via === 'scan');
// The page as it came. PDF: the same page with text that can be searched. Word: its words and tables, to change.
export async function originalAs(r, kind, tell = () => {}) {
  if (!hasPage(r)) throw new Error('there is no page to keep. Use my design');
  if (kind === 'pdf') {
    if (r.via === 'text' || r.via === 'einvoice') { const bytes = new Uint8Array(await r.original.arrayBuffer()); if (!r.only) return bytes; const { pickPages } = await import('./conv-pdf.js'); return pickPages(bytes, r.only); }
    const pages = await ocrOf(r, tell), { joinPdfs } = await import('./conv-ocr.js');
    return joinPdfs(pages.map((p) => p.pdf), pages.map((p) => p.pageWidth));
  }
  const { toDocx } = await import('./docx-write.js');
  if (r.via === 'text' || r.via === 'einvoice') { const { extractPages, blocksFromPdfPages } = await import('./pdf-extract.js'), all = await extractPages(new Uint8Array(await r.original.arrayBuffer())); return toDocx(blocksFromPdfPages(r.only ? r.only.map((i) => all[i]) : all)); }
  const { blocksFromOcr } = await import('./conv-ocr.js');
  return toDocx(blocksFromOcr(await ocrOf(r, tell)));
}
const NOTE = 'My note';
// The same invoice in a design of yours. It is a copy of someone's document, and says so at the foot.
export function redesigned(from, settings, today) {
  const { [NOTE]: _, ...extra } = from.extra || {}, r = { ...from, extra };   // what you wrote for yourself stays off the page
  const inv = normalize(r.einvoice ? makerFromEinvoice(r, today) : toMakerInvoice(r, today), today), own = inv.settings;
  inv.settings = normalize({ settings: { ...settings, signature: false, showUnit: own.showUnit, showCode: own.showCode, showLineTax: own.showLineTax, showLineDiscount: own.showLineDiscount } }).settings;
  if (!inv.settings.layout.footer) inv.settings.layout.footer = 'Copy, laid out anew from the original' + (r.fields.number ? ' ' + r.fields.number : '');
  return inv;
}

export function formatScreen(app) {
  const chosen = app.format?.bills ? app.format.bills.map((id) => app.lib.bills.get(id)).filter(Boolean).map((b) => ({ ...b, checks: [], flags: {}, via: 'kept' })) : (app.format?.which || []).map((i) => app.reads[i]).filter(Boolean);
  // What you wrote about a bill goes with it, in a column you can switch off.
  for (const [i, r] of chosen.entries()) { const words = wordsAt(app.lib.notes.values(), app.format.bills ? 'bill:' + r.id : billAt(r)); if (words) chosen[i] = { ...r, extra: { ...(r.extra || {}), [NOTE]: words } }; }
  const back = app.format?.bills ? 'bills' : chosen.length === 1 && app.reads.length === 1 ? 'read/0' : 'read';
  if (!chosen.length) return { node: [app.top('Change the format', { back: 'read' }), empty('hungry', 'Nothing chosen yet', 'Read a bill first, then save it as something else.', button('Read a bill', () => app.go('read'), { kind: 'main' }))], title: 'Change the format' };
  const prefs = app.lib.meta.prefs || {}, keeps = chosen.every(hasPage), many = chosen.length > 1;
  // Your own fields: the ones asked for now, and any an older kept bill still carries.
  const own = [...new Set([...cleanOwn(prefs.ownFields).map((f) => f.name), ...chosen.flatMap((r) => Object.keys(r.extra || {}).filter((k) => r.extra[k]))])];
  // And what else these bills say: a column when two or more say it, the rest together in Other details.
  const off = Array.isArray(prefs.columnsOff) ? prefs.columnsOff : [], fit = (picked, without) => columnsFor(chosen, { picked, off: without, own }), known = fit(null, []).names;
  const pref = { look: keeps ? prefs.formatLook || 'original' : 'mine', as: prefs.formatAs || 'pdf', layout: LAYOUTS.some(([id]) => id === prefs.formatLayout) ? prefs.formatLayout : 'book', design: prefs.formatDesign || 'mine', columns: fit(prefs.columns, off).columns, off };
  const save_ = (change) => { Object.assign(pref, change); app.lib.setPrefs({ formatLook: keeps ? pref.look : prefs.formatLook, formatAs: pref.as, formatLayout: pref.layout, formatDesign: pref.design, ...(change.columns ? { columns: pref.columns, columnsOff: pref.off } : {}) }); draw(); };
  const designs = [['mine', 'The one I used last'], ...[...app.lib.designs.values()].map((d) => ['d:' + d.id, d.name]), ...TEMPLATES.map((t) => ['t:' + t.id, t.name])];
  const settingsOf = () => { const base = app.lib.meta.business?.settings || {}; if (pref.design.startsWith('d:')) return app.lib.designs.get(pref.design.slice(2))?.settings || base; return pref.design.startsWith('t:') ? { ...base, template: pref.design.slice(2), accent: '' } : base; };
  const status = el('p', { class: 'soft', role: 'status' }), choice = el('div', {}), preview = el('div', { class: 'paper' }), say = (words, bad) => { status.textContent = words; status.className = bad ? 'note note-bad' : 'soft'; };
  const sheetBlob = async (book) => { const { writeStyledXlsx } = await import('./sheet-write.js'); return writeStyledXlsx({ sheets: book.sheets, accent: '0B4A37', dates: app.lib.meta.business?.settings?.dates || 'iso' }); };

  async function save() {
    try {
      const out = [], today = app.today(), day = app.iso();
      if (pref.as === 'excel' && pref.look === 'original') for (const b of readBooks(chosen, { layout: pref.layout, columns: pref.columns, off: pref.off })) out.push({ data: await sheetBlob(b), name: pref.layout === 'each' ? b.name : (many ? 'invoices-' + day : stem(chosen[0])) + '.xlsx' });
      else for (const [i, r] of chosen.entries()) {
        const part = many ? 'Bill ' + (i + 1) + ' of ' + chosen.length + '. ' : ''; say(part + 'Working on it…');
        if (pref.look === 'original') out.push({ data: await originalAs(r, pref.as, (w) => say(part + w)), name: stem(r) + (pref.as === 'pdf' ? r.via === 'text' ? '' : '-searchable' : '') + (pref.as === 'pdf' ? '.pdf' : '.docx') });
        else { const inv = redesigned(r, settingsOf(), today); out.push({ data: pref.as === 'pdf' ? (await invoicePdf(inv, libs)).bytes : pref.as === 'word' ? await (await import('./docx-write.js')).toDocx(invoiceDoc(inv)) : await (await import('./sheet-write.js')).writeStyledXlsx(invoiceSheet(inv)), name: stem(r) + '-copy.' + { pdf: 'pdf', word: 'docx', excel: 'xlsx' }[pref.as] }); }
      }
      await downloadAll(out, 'bills-' + day + '.zip');
      if (!shown) { shown = true; look(); }
      log('invoice', 'Changed the format', { as: pref.as, look: pref.look, bills: chosen.length });
      say(phone() ? 'Saved on this phone.' : 'Saved. Look in your downloads.');
    } catch (error) { log('error', 'Changing the format failed: ' + error.message); say('That didn’t work: ' + (error.message || 'unknown problem') + '.', true); }
  }
  let run = 0, urls = [], shown = !many;
  // One bill is shown before it is saved. A pile goes straight through: its Excel is shown once it is made, or when asked for.
  async function look() {
    const mine = ++run;
    if (!shown) { preview.replaceChildren(el('div', { class: 'paper-wait' }, button('Preview', () => { shown = true; look(); }, { ic: 'eye' }))); return; }
    preview.replaceChildren(el('p', { class: 'paper-wait' }, 'Drawing the preview…'));
    const r = chosen[0];
    try {
      if (pref.as === 'excel' && pref.look === 'original') {
        const rows = readBooks(chosen, { layout: pref.layout, columns: pref.columns, off: pref.off })[0].sheets[0].rows.slice(0, 40);
        preview.replaceChildren(sheetTable(rows)); return;
      }
      let images = [];
      if (pref.look === 'mine') images = (await pagesOf((await invoicePdf(redesigned(r, settingsOf(), app.today()), libs)).bytes, 1.4, 1)).images.map((x) => x.blob); else images = (r.pictures || []).slice(0, 1);
      if (mine !== run || !preview.isConnected) return;
      const old = urls; urls = images.map((b) => URL.createObjectURL(b)); setTimeout(() => old.forEach((u) => URL.revokeObjectURL(u)), 500);
      preview.replaceChildren(...urls.map((u) => el('div', { class: 'paper-page' }, el('img', { src: u, alt: pref.look === 'mine' ? 'The bill in your design' : 'The page as it came' }))));
    } catch (error) { if (mine === run) preview.replaceChildren(note('The preview couldn’t be drawn: ' + error.message, true)); }
  }
  const NAMES = { pdf: ['pdf', 'PDF', pref_ => pref_ === 'original' ? 'The same page, with text you can search' : 'Your design, ready to print'], word: ['word', 'Word', (p) => p === 'original' ? 'Its words and tables, to change' : 'Your design, every word to change'], excel: ['sheet', 'Excel', (p) => p === 'original' ? 'A list of them, sums stay live' : 'Laid out like an invoice, sums stay live'] };
  function draw() {
    choice.replaceChildren(...[
      keeps || pref.as === 'excel' ? el('div', {}, el('h2', { class: 'part-title' }, 'Look'), segments(pref.as === 'excel' ? [['original', 'As a list'], ['mine', 'Like an invoice']] : [['original', 'Keep the original'], ['mine', 'Use my design']], pref.look, (v) => save_({ look: v }), { label: 'Look' })) : null,
      el('h2', { class: 'part-title' }, 'Save as'), el('div', { class: 'save-tiles', role: 'radiogroup', 'aria-label': 'Save as' }, Object.entries(NAMES).map(([id, [ic, name, words]]) => el('button', { type: 'button', role: 'radio', class: 'save-tile' + (pref.as === id ? ' save-on' : ''), 'aria-checked': String(pref.as === id), onclick: () => save_({ as: id, ...(!keeps ? { look: id === 'excel' ? 'original' : 'mine' } : {}) }) }, icon(ic), el('span', { class: 'menu-words' }, el('strong', {}, name), el('small', {}, words(pref.look))), pref.as === id ? icon('check', 'save-go') : null))),
      pref.look === 'mine' ? field('Design', pick(designs, designs.some(([id]) => id === pref.design) ? pref.design : 'mine', (v) => save_({ design: v }))) : null,
      pref.as === 'excel' && pref.look === 'original' ? el('div', {}, field('Put them in', pick(LAYOUTS, pref.layout, (v) => save_({ layout: v }))), el('div', { class: 'row' }, button('Choose columns', columns, { ic: 'sheet' }), button('Add to my Excel file', () => book.click(), { ic: 'plus', kind: 'quiet' }))) : null,
    ].filter(Boolean));
    look();
  }
  // Which columns, under which names, in which order: kept for next time.
  function columns() {
    let cols = pref.columns.map((c) => ({ ...c })), gone = pref.off.filter((k) => k.startsWith('l:'));
    const more = lineExtras(chosen);
    const box = el('ul', { class: 'order' }), paint = () => box.replaceChildren(...[...cols, ...pickable(known).filter((k) => !cols.some((c) => c.key === k)).map((key) => ({ key, name: key.replace(/^x:/, ''), off: true }))].map((c, i) => el('li', { class: 'order-row' }, tick('', !c.off, (on) => { if (on) cols.push({ key: c.key, name: c.name }); else if (cols.length > 1) cols = cols.filter((x) => x.key !== c.key); paint(); }), text(c.name, (v) => { const it = cols.find((x) => x.key === c.key); if (it) it.name = v || c.key; }, { 'aria-label': 'Name of the column ' + c.key, disabled: c.off || null, maxlength: 60 }),
      el('span', { class: 'order-move' }, button('', () => { cols.splice(i - 1, 0, cols.splice(i, 1)[0]); paint(); }, { ic: 'up', kind: 'quiet', aria: 'Move ' + c.key + ' left', cls: !c.off && i ? '' : 'gone' }), button('', () => { cols.splice(i + 1, 0, cols.splice(i, 1)[0]); paint(); }, { ic: 'down', kind: 'quiet', aria: 'Move ' + c.key + ' right', cls: !c.off && i < cols.length - 1 ? '' : 'gone' })))));
    paint();
    const lines = el('div', {}), paintLines = () => lines.replaceChildren(...(more.length ? [el('h3', { class: 'minor' }, 'On each line'), ...more.map((n) => tick(n, !gone.includes('l:' + n), (on) => { gone = on ? gone.filter((k) => k !== 'l:' + n) : [...gone, 'l:' + n]; }))] : []));
    paintLines();
    // Turned off is remembered by name, so a column that isn't wanted stays away on the next pile too.
    const use = () => { const here = [REST, ...known.map((n) => 'x:' + n)], on = cols.map((c) => c.key), kept = pref.off.filter((k) => !k.startsWith('l:') && !here.includes(k) || k.startsWith('l:') && !more.includes(k.slice(2)));
      save_({ columns: cleanColumns(cols, known), off: [...new Set([...kept, ...here.filter((k) => !on.includes(k) && fresh.has(k)), ...gone])].slice(0, 200) }); };
    // Only what would come up by itself counts as turned off; a detail of one bill that was never a column stays in Other details.
    const fresh = new Set([...fit(null, []).columns.map((c) => c.key), ...pref.columns.map((c) => c.key), ...pref.off]);
    sheet('Columns', [box, lines], { foot: (close) => [button('Put back', () => { cols = fit(null, []).columns; gone = []; paint(); paintLines(); }, { kind: 'quiet' }), button('Use these', () => { use(); close(); }, { kind: 'main' })] });
  }
  const book = filePicker('.xlsx', async ([file]) => {
    try {
      const { readXlsx, writeXlsx } = await import('./conv-data.js'), { book: merged, added, skipped } = appendToBook(await readXlsx(new Uint8Array(await file.arrayBuffer())), chosen, pref.columns.filter((c) => c.key.startsWith('x:') || c.key === REST).map((c) => ({ name: c.name, of: (r) => columnValue(c.key, r, pref.columns, pref.off) })));
      await downloadAll([{ data: await writeXlsx(merged), name: safeName(file.name.replace(/\.xlsx$/i, '')) + '-updated.xlsx' }], 'x.zip');
      say('Added ' + added + (added === 1 ? ' bill' : ' bills') + ' to a copy of your file' + (skipped ? '; ' + skipped + ' already in it were left out' : '') + '. Your columns are kept; colours and formulas in the old file are not.');
    } catch (error) { say(error.message || 'That Excel file couldn’t be read.', true); }
  });
  async function csv() { const { writeDelimited } = await import('./conv-data.js'), [flat] = readBooks(chosen, { layout: 'flat', columns: pref.columns, off: pref.off }), rows = flat.sheets[0].rows.map((row) => row.map((c) => c && typeof c === 'object' ? c.v ?? '' : c)); await downloadAll([{ data: '\ufeff' + writeDelimited(rows, ',', { safe: true }), name: 'invoices-' + app.iso() + '.csv' }], 'x.zip'); say('Saved a CSV with a row per line.'); }
  // For Xero or QuickBooks: their own import layout. What is typed here is kept on this device and never put in a message.
  function books() {
    const KEY = 'whitewash-invoice-accounting', kept = (() => { try { const got = JSON.parse(storage()?.getItem(KEY) || '{}'); return got && typeof got === 'object' ? got : {}; } catch { return {}; } })();
    let target = kept.target === 'quickbooks' ? 'quickbooks' : 'xero';
    const body = el('div', { class: 'stack' }), of = () => ({ account: '', tax: '', dates: /^en-(US|CA|PH)$/i.test(navigator.language || '') ? 'mdy' : 'dmy', ...(kept[target] && typeof kept[target] === 'object' ? kept[target] : {}) }), keep = (change) => { kept.target = target; kept[target] = { ...of(), ...change }; try { storage()?.setItem(KEY, JSON.stringify(kept)); } catch { /* used for this visit */ } };
    const said = el('div', {}), paint = () => { const o = of(), xero = target === 'xero'; body.replaceChildren(segments(ACCOUNTING, target, (v) => { target = v; keep({}); paint(); }, { label: 'For' }), field(xero ? 'Account code' : 'Account', text(o.account, (v) => keep({ account: v.slice(0, 120) }), { placeholder: xero ? '429' : 'Purchases' })), field(xero ? 'Tax rate name' : 'Tax code, if you use tax', text(o.tax, (v) => keep({ tax: v.slice(0, 120) }), { placeholder: xero ? '20% (VAT on Expenses)' : '' })), field('Dates', pick([['dmy', 'Day first'], ['mdy', 'Month first']], o.dates, (v) => keep({ dates: v }))), said); };
    paint();
    sheet('For accounting software', body, { foot: (close) => [button('Cancel', close), button('Save', async () => {
      const o = of(), xero = target === 'xero', name = xero ? 'Xero' : 'QuickBooks';
      if (!String(o.account).trim() || xero && !String(o.tax).trim()) { said.replaceChildren(note(xero ? 'Type the account code and the tax rate’s name as they are in your Xero.' : 'Type the account’s name as it is in your QuickBooks.', true)); return; }
      const { writeDelimited } = await import('./conv-data.js'), got = accountingFiles(chosen, target, o), why = [...new Set(got.left.map((x) => x.why))].join(', ');
      if (!got.files.length) { said.replaceChildren(note('Nothing to save' + (why ? ': ' + why : '') + '.', true)); return; }
      await downloadAll(got.files.map((f) => ({ data: writeDelimited(f.rows, ',', { safe: true }), name: f.name })), target + '-bills-' + app.iso() + '.zip'); close();
      say('Saved for ' + name + ': ' + got.bills + (got.bills === 1 ? ' bill' : ' bills') + (got.files.length > 1 ? ', in ' + got.files.length + ' files to import one after another' : '') + '. ' + (got.gross ? 'Amounts have their tax in them, as no tax code was typed.' : 'Amounts are before tax: pick ' + (xero ? '“Tax Exclusive” when Xero asks.' : '“Exclusive” when QuickBooks asks.')) + (got.mixed && !got.gross ? ' ' + got.mixed + (got.mixed === 1 ? ' bill has' : ' bills have') + ' more than one tax rate: set those in ' + name + '.' : '') + (got.untaxed && !got.gross ? ' ' + got.untaxed + ' without tax on the paper got a tax of 0.' : '') + (got.left.length ? ' ' + got.left.length + ' left out (' + why + ').' : ''));
    }, { kind: 'main' })] });
  }
  // The files as they came, named after what is on them.
  function rename() {
    let parts = Array.isArray(prefs.nameParts) ? prefs.nameParts.filter((p) => NAME_PARTS.some(([id]) => id === p)) : ['date', 'seller', 'number'], folders = false;
    const show = el('p', { class: 'file-name' }), paint = () => { show.textContent = nameFor(chosen[0], parts); };
    paint();
    sheet('Rename the files', [el('p', { class: 'sheet-words' }, 'The first one would be called'), show, el('div', { class: 'ticks' }, NAME_PARTS.map(([id, name]) => tick(name, parts.includes(id), (on) => { parts = on ? [...parts, id] : parts.filter((p) => p !== id); paint(); }))), many ? tick('A folder for each seller', false, (v) => { folders = v; }) : null], { foot: (close) => [button('Cancel', close), button('Save them', async () => {
      const files = [];
      for (const r of chosen) { const data = r.only ? await originalAs(r, 'pdf') : r.original; files.push({ data, name: (folders ? safeName(r.fields.seller, 'No name') + '/' : '') + nameFor({ ...r, file: r.only ? 'x.pdf' : r.original.name }, parts) }); }
      app.lib.setPrefs({ nameParts: parts }); close(); await downloadAll(files, 'bills-' + app.iso() + '.zip'); say('Saved with their new names.');
    }, { kind: 'main' })] });
  }
  draw();
  const files = chosen.every((r) => r.original), main = button('Save', save, { kind: 'main', ic: 'save' });
  const node = [app.top('Change the format', { back }), el('div', { class: 'two two-format' }, el('div', { class: 'form' }, el('section', { class: 'card chosen' }, el('strong', {}, many ? chosen.length + ' bills' : [chosen[0].fields.seller || chosen[0].file, chosen[0].fields.number].filter(Boolean).join(', ')), many ? null : stateChip(chosen[0])), choice, status,
    el('h2', { class: 'part-title' }, 'Or'), el('div', { class: 'row' }, button('CSV', csv, { ic: 'text' }), button('Xero or QuickBooks', books, { ic: 'box' }), files ? button('Rename the files', rename, { ic: 'pencil' }) : null, book)), el('div', { class: 'two-side' }, preview)), el('div', { class: 'dock' }, main)];
  return { node, title: 'Change the format', leave: () => { run++; urls.forEach((u) => URL.revokeObjectURL(u)); } };
}
