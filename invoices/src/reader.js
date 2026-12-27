// Read a bill: drop in PDFs, scans or photos, check what was read against a
// picture of each one, then save them as PDF, Word or Excel, keep them under
// Bills, or make an invoice of your own from one.
import { el, icon, button, field, text, pick, tick, filePicker, dropZone, sheet, menu, note, toast, empty } from './kit.js';
import { audit, findCopies, boxOnPage, toMakerInvoice, textInSpot, valueFromText, readInvoice } from './invoice-read.js';
import { loadMemory, saveMemory, forgetAll, learn, learnSpot, spotKey } from './invoice-learn.js';
import { makerFromEinvoice } from './einvoice.js';
import { OCR_LANGUAGES, ocrLanguage, setOcrLanguage } from './ocr-note.js';
import { isDoubtful, lookWords } from './bill-check.js';
import { cleanOwn, findOwn, nameTaken, ownKey, MAX_OWN } from './own-fields.js';
import { readFile, readPages, readable, ACCEPT, MAX_FILES } from './reading.js';
import { formatMoney, toMinor, currencyOf, normalize } from './invoice-model.js';
import { makeId } from './library.js';
import { list, section } from './doc-bits.js';
import { note as log } from './log.js';
import { converter, croc as pose } from './croc.js';
import { become } from './move.js';
import { notesAt } from './note-book.js';
import { notesPart, aboutBill } from './notes.js';

export const storage = () => { try { return window.localStorage; } catch { return null; } };
const FIELD_NAMES = { number: 'The invoice number', date: 'The date', due: 'The due date', currency: 'The currency', total: 'The total', subtotal: 'The subtotal', tax: 'The tax', taxRate: 'The tax rate', seller: 'Who it is from', buyer: 'Who it is billed to', lines: 'The lines (no table headings were found)' };
const FIELDS = [['seller', 'From'], ['sellerAddress', 'Their address'], ['number', 'Number'], ['date', 'Date', 'date'], ['due', 'Due', 'date'], ['buyer', 'Billed to'], ['buyerAddress', 'Customer address'], ['po', 'PO number'], ['currency', 'Currency'], ['subtotal', 'Subtotal', 'num'], ['tax', 'Tax', 'num'], ['total', 'Total', 'num']];
const STATE = { ok: ['check', 'Sums agree', 'paid'], check: ['alert', 'Check this one', 'overdue'], empty: ['alert', 'Nothing found', 'overdue'], doubt: ['help', 'Not a bill?', 'overdue'] };
export const stateChip = (r) => { const [ic, words, cls] = STATE[isDoubtful(r) ? 'doubt' : r.status] || STATE.check; return el('span', { class: 'chip chip-' + cls }, icon(ic), words); };
export const billMoney = (app, value, code) => value === null || value === undefined || value === '' ? '' : formatMoney(toMinor(value, currencyOf(code).decimals), code || 'USD', app.numbers());
const settings = { order: 'auto', split: 'auto' };
let busy = null, croc = null;
export const ownOf = (app) => cleanOwn(app.lib.meta.prefs?.ownFields);
// A field of your own, asked for once and then looked for on every bill, the ones already open too.
export function addOwn(app, after) {
  const f = { name: '', words: '' }, said = el('div', {});
  sheet('A field of your own', [el('p', { class: 'sheet-words' }, 'Something else you want off your bills. It is looked for on every bill and gets its own column in Excel.'), field('What to call it', text('', (v) => { f.name = v; }, { placeholder: 'Project', maxlength: 40 })), field('Other words the paper may use for it', text('', (v) => { f.words = v; }, { placeholder: 'Job, Site, Project no.', maxlength: 200 }), '', 'With a comma between them. Leave it empty if it is the same word.'), said],
    { foot: (close) => [button('Cancel', close), button('Look for it', async () => {
      const have = ownOf(app), name = f.name.trim();
      const why = !name ? 'Give it a name.' : nameTaken(name) ? 'That one is read already. Pick another name.' : have.some((x) => x.name.toLowerCase() === name.toLowerCase()) ? 'You have a field with that name.' : have.length >= MAX_OWN ? 'Up to ' + MAX_OWN + ' fields. Take one away first.' : '';
      if (why) { said.replaceChildren(note(why, true)); return; }
      const [mine] = cleanOwn([f]), prefs = app.lib.meta.prefs || {}, columns = Array.isArray(prefs.columns) && prefs.columns.length ? [...prefs.columns, { key: ownKey(mine.name), name: mine.name }] : prefs.columns;
      await app.lib.setPrefs({ ownFields: [...have, mine], columns });
      for (const r of app.reads) { const got = findOwn(r.source, [mine]); r.extra = { ...(r.extra || {}), ...got.extra }; if (r.where) Object.assign(r.where, got.where); }
      close(); after(mine);
    }, { kind: 'main' })] });
}
export async function dropOwn(app, name, after) {
  const was = app.lib.meta.prefs || {}, key = ownKey(name);
  await app.lib.setPrefs({ ownFields: ownOf(app).filter((f) => f.name !== name), columns: Array.isArray(was.columns) ? was.columns.filter((c) => c.key !== key) : was.columns });
  after(); toast('It is no longer looked for.', { action: 'Undo', run: async () => { await app.lib.setPrefs({ ownFields: was.ownFields, columns: was.columns }); after(); } });
}

// What notes about a reading hang on: the id it gets, or has, under Bills.
export const billAt = (r) => 'bill:' + (r.kept || (r.noteId ||= makeId('b')));
// What a reading becomes under Bills: the fields, never the picture.
export async function keepBill(app, r) {
  const same = [...app.lib.bills.values()].find((b) => b.fields.number && b.fields.number === r.fields.number && b.fields.seller === r.fields.seller && b.fields.total === r.fields.total);
  if (same) { for (const n of notesAt(app.lib.notes.values(), billAt(r))) await app.lib.put('notes', { ...n, at: 'bill:' + same.id }); r.kept = r.noteId = same.id; return false; }
  const b = await app.lib.put('bills', { id: billAt(r).slice(5), file: r.file, fields: r.fields, lines: r.lines, status: r.status, extra: r.extra, others: r.others });
  r.kept = b?.id || ''; return !!b;
}
export async function copyToMaker(app, r) {
  const mine = r.einvoice ? normalize(makerFromEinvoice(r, app.today()), app.today()) : normalize(toMakerInvoice(r, app.today()), app.today());
  // Someone else's bill, opened to be changed: it starts as a draft and says so, so it can't pass for the original by accident.
  const doc = await app.lib.saveDoc({ invoice: mine, state: 'draft' });
  app.go('edit/' + doc.id); toast('Opened as a draft. The original file is unchanged.');
}

export function readerScreen(app, arg) {
  const at = arg === '' ? -1 : Number(arg);
  if (at >= 0 && app.reads[at]) return reviewScreen(app, at);
  return listScreen(app);
}

function listScreen(app) {
  const reads = app.reads, work = el('div', {}), refused = el('div', {}), results = el('div', {}), chooser = filePicker(ACCEPT, (f) => add(f), { multiple: true }), camera = filePicker('image/*', (f) => add(f), { capture: true });
  let live = true;
  async function add(files) {
    const picked = files.length; files = files.filter(readable);
    if (!files.length) { refused.replaceChildren(el('section', { class: 'card refused', role: 'alert' }, pose('spit'), el('h2', {}, picked === 1 ? 'The croc can’t read that file' : 'The croc can’t read those files'), el('p', { class: 'soft' }, 'Use PDFs, e-invoices (XML) or pictures of bills (JPG, PNG, HEIC).'), el('div', { class: 'row row-mid' }, button('Choose another', () => chooser.click(), { kind: 'main', ic: 'upload' })))); drop.hidden = true; refused.firstChild.scrollIntoView({ block: 'nearest' }); return; }
    refused.replaceChildren(); drop.hidden = false;
    // A pick from the gallery can hold videos and more: say what was left out.
    if (files.length < picked) toast(picked - files.length + (picked - files.length === 1 ? ' file was' : ' files were') + ' left out. Only pictures, PDFs and e-invoices can be read.', { bad: true });
    if (busy) { busy.push(...files); toast('Added to the pile.'); return; }
    if (reads.length + files.length > MAX_FILES) { toast('Up to ' + MAX_FILES + ' at a time. Save or clear these first.', { bad: true }); return; }
    busy = [...files];
    croc = converter({ foot: files.length > 1 ? button('Stop', () => { if (busy) busy.length = 0; toast('It stops after this one.'); }, { kind: 'quiet' }) : null }); become(() => { work.replaceChildren(croc.node); drop.hidden = true; }, [[() => drop.hidden ? croc.node.querySelector('.croc-work') : drop.querySelector('.croc'), 'croc']]); window.scrollTo(0, 0);
    let done = 0, failed = 0, bundles = 0;
    while (busy.length) {
      const file = busy.shift(), all = done + busy.length + 1, tell = (words, part) => croc.set((all > 1 ? 'Bill ' + (done + 1) + ' of ' + all + '. ' : '') + words, (done + Math.min(0.95, part || 0.1)) / all);
      croc.page(file); tell('Opening it');
      try { const got = await readFile(file, { memory: loadMemory(storage()), ...settings, own: ownOf(app), tell }); if (got.length > 1) bundles += got.length; reads.push(...got); }
      catch (error) { failed++; reads.push({ ...readInvoice([]), file: file.name, source: [], via: 'failed', pictures: [], original: file, problem: error.message || 'could not be opened' }); log('invoice', 'A file could not be read: ' + (error.message || '')); }
      done++; if (live) draw(); else if (location.hash === '#read' && busy.length) app.refresh();
    }
    await (failed === done ? croc.stop() : croc.done(done > 1 ? 'All read' : 'Read'));
    if (busy.length) { const late = busy; busy = null; croc.node.remove(); croc = null; if (live) { drop.hidden = false; add(late); } else app.handed = late; return; }   // added while the ring closed
    busy = null; croc.node.remove(); croc = null; drop.hidden = false;
    if (live) draw(); else if (location.hash === '#read') app.refresh();   // came back while it was still reading
    if (bundles) toast('Found ' + bundles + ' invoices in one file and split them.', { action: 'Keep as one', run: async () => { const originals = [...new Set(reads.filter((r) => r.bundle).map((r) => r.original))]; app.reads = reads.splice(0).filter((r) => !r.bundle); settings.split = 'one'; app.refresh(); setTimeout(() => { app.handed = originals; app.refresh(); }, 50); } });
    // One bill goes straight to its page: that is where it is checked and saved.
    if (live && reads.length === 1 && !failed) { app.go('read/0'); return; }
    if (failed) toast(failed + (failed === 1 ? ' file' : ' files') + ' couldn’t be read. The reason is on the list.', { bad: true });
  }
  function row(r, i) {
    const f = r.fields;
    return el('div', { class: 'line-row' }, el('a', { class: 'line-link', href: '#read/' + i }, el('span', { class: 'line-main' }, el('strong', {}, isDoubtful(r) ? r.file : f.seller || r.file || 'Bill ' + (i + 1)), el('small', {}, isDoubtful(r) ? lookWords(r.look) : r.problem ? 'This file ' + r.problem + '.' : [f.number, f.date, copies[i] ? 'looks like a copy' : ''].filter(Boolean).join(', ') || r.file)),
      el('span', { class: 'line-side' }, el('strong', { class: 'amount' }, isDoubtful(r) ? '' : billMoney(app, f.total, f.currency)), stateChip(r))), button('', () => { reads.splice(i, 1); draw(); }, { ic: 'close', kind: 'quiet', aria: 'Take ' + (r.file || 'this bill') + ' off the list' }));
  }
  let copies = {};
  function draw() {
    copies = {}; Object.entries(findCopies(reads) || {}).forEach(([k, v]) => { if (v?.length) copies[k] = v; });
    const doubt = reads.filter(isDoubtful).length, bills = reads.length - doubt, usable = (r) => r.status !== 'empty' && !isDoubtful(r), ok = reads.filter((r) => r.status === 'ok' && !isDoubtful(r)).length, good = reads.filter(usable);
    drop.classList.toggle('drop-small', !!reads.length); drop.querySelector('.hero-big').textContent = reads.length ? 'More bills' : touch ? 'Feed it a bill' : 'Drop bills here';
    results.replaceChildren(...(reads.length ? [section(!good.length && !doubt ? 'Nothing could be read' : bills + (bills === 1 ? ' bill read' : ' bills read'), el('p', { class: 'soft' }, [!bills ? '' : !good.length ? 'Each line says why. A sharper photo often helps.' : ok === bills ? 'The sums agree on all of them.' : (ok || 'None') + ' with sums that agree. Open the others and check them.', doubt ? doubt + (doubt === 1 ? ' picture or page doesn’t look like a bill, so it is' : ' pictures or pages don’t look like bills, so they are') + ' not saved with the others.' : ''].filter(Boolean).join(' ')), list(reads.map(row))),
      el('div', { class: 'dock' }, button('', () => { app.reads = []; app.refresh(); }, { kind: 'quiet', ic: 'bin', aria: 'Clear the list', tip: 'Clear the list' }), good.length ? button('Keep in Bills', async () => { let n = 0; for (const r of good) if (await keepBill(app, r)) n++; toast(n ? n + (n === 1 ? ' bill' : ' bills') + ' kept.' + (n < good.length ? ' The rest were there already.' : '') : 'They were kept already.'); }, { ic: 'save' }) : null, good.length ? button('Save as…', () => { app.format = { which: reads.map((_, i) => i).filter((i) => usable(reads[i])) }; app.go('format'); }, { kind: 'main', ic: 'sheet' }) : null)] : []));
  }
  const language = () => (OCR_LANGUAGES.find(([c]) => c === ocrLanguage()) || ['', 'English'])[1];
  const options = () => sheet('How to read them', [field('Language on photos and scans', pick(OCR_LANGUAGES, ocrLanguage(), (v) => { setOcrLanguage(v); more.querySelector('span').textContent = language(); })), field('Dates like 03/04/2026', pick([['auto', 'Work it out'], ['dmy', 'Day first'], ['mdy', 'Month first']], settings.order, (v) => { settings.order = v; reread(); })), field('A PDF with many pages', pick([['auto', 'Find where each invoice starts'], ['each', 'Every page is its own invoice'], ['one', 'It is all one invoice']], settings.split, (v) => { settings.split = v; })),
    loadMemory(storage()).suppliers.length ? button('Forget what I taught it', () => { forgetAll(storage()); toast('Forgotten.'); }, { kind: 'quiet', ic: 'undo' }) : null], { foot: (close) => button('Done', close, { kind: 'main' }) });
  function reread() { const memory = loadMemory(storage()); app.reads.forEach((r, i) => { if (r.source?.length) { const { taught, ...rest } = r; app.reads[i] = { ...rest, ...readPages(r.source, memory, settings.order, ownOf(app)) }; } }); draw(); }
  const more = button(language(), options, { ic: 'gear', kind: 'quiet', tip: 'Language, dates and pages' });
  const touch = matchMedia('(pointer: coarse)').matches, drop = el('section', { class: 'card drop' }, pose('hungry'), el('p', { class: 'hero-big' }, touch ? 'Feed it a bill' : 'Drop bills here'), el('p', { class: 'soft' }, 'Photos, scans, PDFs and e-invoices. Many at once is fine.'), el('div', { class: 'row row-mid' }, button('Choose files', () => chooser.click(), { kind: touch ? 'plain' : 'main', ic: 'upload' }), touch ? button('Take a photo', () => camera.click(), { kind: 'main', ic: 'camera' }) : null), more, chooser, camera);
  if (busy && croc) { work.append(croc.node); drop.hidden = true; }
  dropZone(drop, add);
  const paste = (event) => { const files = [...(event.clipboardData?.files || [])]; if (files.length) { event.preventDefault(); add(files); } };
  addEventListener('paste', paste);
  draw();
  return { node: [app.top('Read a bill', { back: 'home' }), work, refused, drop, results, note('Read on this device by rules, not by an AI, and nothing is uploaded.')], title: 'Read a bill', ready: () => { if (app.handed.length) { const files = app.handed; app.handed = []; add(files); } }, leave: () => { live = false; removeEventListener('paste', paste); } };
}

// Not a bill, as far as can be seen. The person decides; until then it goes nowhere.
function doubtScreen(app, at) {
  const r = app.reads[at], blank = r.look.is === 'blank', url = r.pictures?.[0] ? URL.createObjectURL(r.pictures[0]) : '', drop = () => { app.reads.splice(at, 1); app.go('read'); };
  const node = [app.top('Is this a bill?', { back: 'read' }), el('section', { class: 'card doubt' }, url ? el('img', { class: 'doubt-pic', src: url, alt: 'What you chose: ' + r.file }) : null,
    el('div', { class: 'doubt-words' }, el('h2', {}, blank ? 'Nothing to read here' : 'This doesn’t look like a bill'), el('p', {}, lookWords(r.look)), el('p', { class: 'soft' }, blank ? 'If it is a bill, take it again: flat, close, in good light, the whole page in view.' : 'It is not saved or counted unless you say it is a bill. If it isn’t in English, pick its language first.'),
      el('div', { class: 'row' }, button('Choose another', drop, { kind: 'main', ic: 'camera' }), button('It is a bill', () => { r.sure = true; app.refresh(); }, { ic: 'check' }), blank ? null : button('Just get its text', () => { app.scanFiles = [r.original]; app.go('scan'); }, { ic: 'text', kind: 'quiet' }))))];
  return { node, title: 'Is this a bill?', leave: () => { if (url) URL.revokeObjectURL(url); } };
}

function reviewScreen(app, at) {
  if (isDoubtful(app.reads[at])) return doubtScreen(app, at);
  const reads = app.reads, urls = (reads[at].pictures || []).map((b) => URL.createObjectURL(b)), r0 = reads[at];
  let page = 0, pointing = '';
  const now = () => reads[at];
  const img = urls[0] ? el('img', { src: urls[0], alt: 'Page 1 of ' + r0.file, draggable: 'false' }) : null, spot = el('span', { class: 'spot', hidden: true }), caption = el('span', { class: 'soft' }), box = el('div', { class: 'proof-page' }, img, spot);
  const place = (node, p) => Object.assign(node.style, { left: p.left * 100 + '%', top: p.top * 100 + '%', width: p.width * 100 + '%', height: p.height * 100 + '%' });
  const turn = (n) => { if (!urls[n]) return; page = n; img.src = urls[n]; img.alt = 'Page ' + (n + 1) + ' of ' + r0.file; caption.textContent = urls.length > 1 ? 'Page ' + (n + 1) + ' of ' + Math.max(urls.length, r0.source?.length || 0) : ''; };
  const showAt = (where) => { spot.hidden = true; if (!img || !where || !urls[where.page]) return; if (where.page !== page) turn(where.page); const p = boxOnPage(where, now().source?.[where.page]?.frame); if (p) { place(spot, p); spot.hidden = false; } };

  // Point and teach: draw a box round a field, and the next bill from this supplier is read there too.
  const cover = el('div', { class: 'point-cover', hidden: true }, el('span', { class: 'spot spot-draw', hidden: true }));
  let from = null;
  const share = (e) => { const r = cover.getBoundingClientRect(); return [Math.min(1, Math.max(0, (e.clientX - r.left) / (r.width || 1))), Math.min(1, Math.max(0, (e.clientY - r.top) / (r.height || 1)))]; };
  const rect = (a, b) => ({ x0: Math.min(a[0], b[0]), y0: Math.min(a[1], b[1]), x1: Math.max(a[0], b[0]), y1: Math.max(a[1], b[1]) });
  cover.addEventListener('pointerdown', (e) => { from = share(e); try { cover.setPointerCapture(e.pointerId); } catch { /* lifted already */ } e.preventDefault(); });
  cover.addEventListener('pointermove', (e) => { if (!from) return; const b = rect(from, share(e)), d = cover.firstChild; place(d, { left: b.x0, top: b.y0, width: b.x1 - b.x0, height: b.y1 - b.y0 }); d.hidden = false; });
  cover.addEventListener('pointercancel', () => { from = null; cover.firstChild.hidden = true; });
  cover.addEventListener('pointerup', (e) => {
    if (!from) return;
    const b = rect(from, share(e)); from = null; cover.firstChild.hidden = true;
    if (b.x1 - b.x0 < 0.01 || b.y1 - b.y0 < 0.004) { toast('Draw a box round the words.', { bad: true }); return; }
    const r = now(), words = textInSpot(r.source?.[page], b), value = valueFromText(pointing, words, { style: r.style, order: r.order });
    if (value === null) { toast('Nothing that fits was read there. Try a slightly bigger box.', { bad: true }); return; }
    const got = learnSpot(loadMemory(storage()), r.read?.fields || r.fields, pointing, { page, ...b }), kept = got.learned && saveMemory(storage(), got.memory);
    if (pointing.startsWith('x:')) r.extra = { ...(r.extra || {}), [pointing.slice(2)]: value }; else r.fields[pointing] = value;
    if (r.flags) delete r.flags[pointing]; if (r.where) delete r.where[pointing];
    reads[at] = audit(r); point(''); drawFields();
    toast(kept ? 'Got it. The next bill from them is read there too.' : 'Filled in.');
  });
  const point = (key) => { pointing = key; cover.hidden = !key; box.classList.toggle('pointing', !!key); if (key) { toast('Draw a box round it on the picture.'); box.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } };
  if (img) box.append(cover);

  const why = el('ul', { class: 'why' }), chipBox = el('span', {}), fields = el('div', {}), mine = el('div', {}), also = el('div', {}), lines = el('div', {});
  const li = (ok, words) => el('li', { class: ok ? 'why-ok' : 'why-bad' }, icon(ok ? 'check' : 'alert'), el('span', {}, words));
  function drawWhy() {
    const r = now(), copies = (findCopies(reads) || {})[at] || [];
    chipBox.replaceChildren(stateChip(r));
    why.replaceChildren(...(r.problem ? [li(false, 'This file ' + r.problem + '.')] : [...copies.map((j) => li(false, 'Looks like a copy of ' + (reads[j].file || 'bill ' + (j + 1)) + '.')), ...Object.keys(r.taught || {}).map((k) => li(true, (FIELD_NAMES[k] || k.replace(/^x:/, '')) + ' is from what you taught it')), ...r.checks.map((c) => li(c.ok, c.text)), ...Object.entries(r.flags).map(([k, v]) => li(v === 'worked out', v === 'worked out' ? FIELD_NAMES[k] + ' is not printed on it: worked out from the other numbers' : v === 'guess' ? FIELD_NAMES[k] + ' is a best guess' : v === 'missing' ? FIELD_NAMES[k] + ' was not found' : FIELD_NAMES[k] + ': ' + v))]));
  }
  const toNumber = (v) => { const n = Number(String(v).replace(/\s/g, '').replace(',', '.')); return String(v).trim() === '' || !Number.isFinite(n) ? null : n; };
  const edited = () => { reads[at] = audit(now()); drawWhy(); };
  function teach() {
    const r = now(); if (!r.read) return;
    const got = learn(loadMemory(storage()), { fields: r.read.fields, alt: r.alt, order: r.order }, r.fields);
    if (got.learned.length && saveMemory(storage(), got.memory)) toast('Got it. The next bill from them gets the same fix.');
  }
  function drawFields() {
    const r = now();
    fields.replaceChildren(el('div', { class: 'grid2' }, FIELDS.map(([key, label, kind]) => {
      const input = text(r.fields[key] ?? '', (v) => { const x = now(); x.fields[key] = kind === 'num' ? toNumber(v) : key === 'currency' ? v.trim().toUpperCase().slice(0, 3) : v; if (x.where) delete x.where[key]; if (x.taught) delete x.taught[key]; input.classList.remove('input-flag'); spot.hidden = true; edited(); }, { type: kind === 'date' ? 'date' : 'text', k: 'f.' + key, ...(kind === 'num' ? { inputmode: 'decimal' } : {}) });
      if (r.flags[key]) input.classList.add('input-flag');
      input.addEventListener('focus', () => showAt(now().where?.[key]));
      if (['seller', 'buyer', 'currency', 'date'].includes(key)) input.addEventListener('change', teach);
      const can = img && r.source?.length && spotKey(key);
      return field(label, can ? el('span', { class: 'pair' }, input, button('', () => point(key), { ic: 'point', kind: 'quiet', aria: 'Point at ' + label.toLowerCase() + ' on the page', tip: 'Point at it on the page' })) : input, /address/i.test(key) ? 'field-wide' : '');
    })));
    drawOwn(); drawOthers(); drawLines(); drawWhy();
  }
  // What else the bill says. In Excel each becomes a column when other bills say it too, or goes under Other details.
  function drawOthers() {
    const list = now().others || [];
    also.replaceChildren(...(list.length ? [el('h3', { class: 'minor' }, 'Also on this bill'), ...list.map((o, i) => el('div', { class: 'ownrow' }, field(o.name, text(o.value, (v) => { now().others[i] = { ...now().others[i], value: v.slice(0, 200) }; }, { k: 'also.' + i, maxlength: 200 })), button('', () => { now().others.splice(i, 1); drawOthers(); }, { ic: 'close', kind: 'quiet', aria: 'Leave out ' + o.name })))] : []));
  }
  // Your own fields, under the ones every bill has.
  function drawOwn() {
    const list = ownOf(app);
    mine.replaceChildren(el('h3', { class: 'minor' }, 'Your own fields'), ...(list.length ? list.map(({ name }) => {
      const key = ownKey(name), input = text(now().extra?.[name] || '', (v) => { const x = now(); x.extra = { ...(x.extra || {}), [name]: v.slice(0, 200) }; if (x.where) delete x.where[key]; if (x.taught) delete x.taught[key]; spot.hidden = true; }, { k: 'own.' + name, maxlength: 200, placeholder: 'Not found on this one' });
      input.addEventListener('focus', () => showAt(now().where?.[key]));
      return el('div', { class: 'ownrow' }, field(name, input), img && now().source?.length ? button('', () => point(key), { ic: 'point', kind: 'quiet', aria: 'Point at ' + name + ' on the page', tip: 'Point at it on the page' }) : null, button('', () => dropOwn(app, name, drawOwn), { ic: 'close', kind: 'quiet', aria: 'Stop looking for ' + name }));
    }) : [el('p', { class: 'soft' }, 'A project, a job number, a service period: anything else you want in your Excel file.')]), el('div', { class: 'row' }, list.length < MAX_OWN ? button('Add a field', () => addOwn(app, () => { drawOwn(); drawWhy(); }), { ic: 'plus', kind: 'quiet' }) : null));
  }
  function drawLines() {
    const r = now(), cell = (line, key, num, i) => { const node = text(line[key] ?? '', (v) => { line[key] = num ? toNumber(v) : v; if (now().where?.lines) now().where.lines[i] = null; spot.hidden = true; edited(); }, { 'aria-label': key, class: 'input' + (num ? ' input-num' : ''), k: 'r.' + i + key, ...(num ? { inputmode: 'decimal' } : {}) }); node.addEventListener('focus', () => showAt(now().where?.lines?.[i])); return node; };
    lines.replaceChildren(section(r.lines.length + (r.lines.length === 1 ? ' line' : ' lines'), el('div', { class: 'readlines' }, r.lines.length ? el('div', { class: 'readline readline-head', 'aria-hidden': 'true' }, ['Description', 'Qty', 'Price', 'Amount', ''].map((h) => el('span', {}, h))) : null, r.lines.map((l, i) => el('div', { class: 'readline' }, cell(l, 'description', false, i), cell(l, 'quantity', true, i), cell(l, 'rate', true, i), cell(l, 'amount', true, i), button('', () => { now().lines.splice(i, 1); now().where?.lines?.splice(i, 1); reads[at] = audit(now()); drawFields(); }, { ic: 'close', kind: 'quiet', aria: 'Remove line ' + (i + 1) })))),
      button('Add a line', () => { now().lines.push({ description: '', code: '', quantity: 1, unit: '', rate: null, discount: '', tax: null, amount: null, page: 1 }); now().where?.lines?.push(null); drawFields(); lines.querySelector('.readline:last-child input')?.focus(); }, { ic: 'plus', kind: 'quiet' })));
  }
  drawFields(); if (img) turn(0);
  const more = button('', () => menu(r0.file || 'This bill', [['invoice', 'Make my own copy of it', () => copyToMaker(app, now()), { note: 'Opens it in the maker to change' }], ['save', 'Keep in Bills', async () => toast(await keepBill(app, now()) ? 'Kept under Bills.' : 'It was kept already.')], ['text', 'Edit its text instead', () => { app.scanFiles = [r0.original]; app.go('scan'); }], ['bin', 'Take it off the list', () => { reads.splice(at, 1); app.go('read'); }, { danger: true }]]), { ic: 'more', kind: 'quiet', aria: 'More' });
  const steps = reads.length > 1 ? el('div', { class: 'row steps' }, el('a', { class: 'btn btn-quiet' + (at ? '' : ' gone'), href: '#read/' + (at - 1) }, icon('back'), el('span', {}, 'Back')), el('span', { class: 'soft' }, (at + 1) + ' of ' + reads.length), el('a', { class: 'btn btn-quiet' + (at < reads.length - 1 ? '' : ' gone'), href: '#read/' + (at + 1) }, el('span', {}, 'Next'), icon('next'))) : null;
  const via = { scan: 'Read from a scan', photo: 'Read from a photo', einvoice: 'Read from the e-invoice data in the file', text: 'Read from the PDF’s own text' }[r0.via] || '';
  const node = [app.top(r0.fields.seller || 'Check this bill', { back: 'read', actions: [more] }), el('div', { class: 'row bill-state' }, chipBox), steps, el('div', { class: 'two two-proof' }, el('div', { class: 'proof' }, img ? el('div', { class: 'proof-box' }, box) : el('div', { class: 'card' }, empty('rest', r0.via === 'einvoice' ? 'An e-invoice' : 'No picture', r0.via === 'einvoice' ? 'It is data, so there is nothing to look at.' : 'This file has no page to show.')), el('div', { class: 'row row-mid' }, urls.length > 1 ? button('', () => turn(page - 1), { ic: 'back', kind: 'quiet', aria: 'Page before' }) : null, caption, urls.length > 1 ? button('', () => turn(page + 1), { ic: 'next', kind: 'quiet', aria: 'Next page' }) : null)),
    el('div', { class: 'form' }, el('section', { class: 'card' }, via ? el('p', { class: 'soft' }, via + '.') : null, why, fields, mine, also), el('section', { class: 'card' }, lines), notesPart(app, () => [billAt(now())], () => ({ at: billAt(now()), about: aboutBill(now()) })))),
  el('div', { class: 'dock' }, button('Make my own copy', () => copyToMaker(app, now()), { ic: 'pencil' }), button('Save as…', () => { app.format = { which: [at] }; app.go('format'); }, { kind: 'main', ic: 'save' }))];
  return { node, title: 'Check a bill', leave: () => urls.forEach((u) => URL.revokeObjectURL(u)) };
}
