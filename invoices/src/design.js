// The Design tab: pick a look, a colour and letters, then change how the page
// is laid out. What you settle on can be kept as "My design" and used again.
import { el, icon, button, field, text, pick, tick, segments, sheet, note, toast, ask, filePicker } from './kit.js';
import { TEMPLATES, LETTERS, LAYOUT_CHOICES, COLUMN_KEYS, LABELS, NUMBER_STYLES, DATE_STYLES, emptyLayout, templateOf, labelOf, formatDate, normalize } from './invoice-model.js';
import { LANGUAGES } from './invoice-words.js';
import { makeId } from './library.js';
import { thumbnail } from './paper.js';
import { pictureFrom } from './pictures.js';

const COLOURS = ['0B4A37', '0F766E', '134E4A', '1D4ED8', '3730A3', '6D28D9', '86198F', 'B91C1C', 'C2410C', '92400E', '374151', '111827'];
const FIELD_NAMES = { logo: 'Logo place', logoSize: 'Logo size', margin: 'Margins', size: 'Letter size', table: 'Lines table', head: 'Table heading', parties: 'You and the customer', notes: 'Notes', paper: 'Paper' };
export const designOf = (settings) => { const { signature, ...rest } = settings; return JSON.parse(JSON.stringify(rest)); };
let watcher = null;
// A list to put in order: drag a row by its handle, or press the arrows.
function orderList(keys, { row, name, words, done }) {
  const move = (from, to) => { if (to < 0 || to >= keys.length || from === to) return; keys.splice(to, 0, keys.splice(from, 1)[0]); done(); };
  const list = el('ul', { class: 'order' }, keys.map((key, i) => {
    const grip = el('span', { class: 'order-grip', 'aria-hidden': 'true' }, icon('grip')), step = (to, k, ic, way) => button('', () => move(i, to), { ic, kind: 'quiet', aria: 'Move ' + name(key) + ' ' + way, k: k + ':' + key, cls: to >= 0 && to < keys.length ? '' : 'gone' });
    const node = el('li', { class: 'order-row' }, grip, row(key), el('span', { class: 'order-move' }, step(i - 1, 'up', 'up', words[0]), step(i + 1, 'down', 'down', words[1])));
    grip.addEventListener('pointerdown', (event) => {
      event.preventDefault(); grip.setPointerCapture(event.pointerId);
      const rows = [...list.children], start = event.clientY, tall = node.offsetHeight; let to = i;
      node.classList.add('order-held');
      const drag = (e) => { const by = e.clientY - start; to = Math.min(rows.length - 1, Math.max(0, i + Math.round(by / tall))); node.style.transform = 'translateY(' + by + 'px)'; rows.forEach((r, n) => { if (r !== node) r.style.transform = n > i && n <= to ? 'translateY(' + -tall + 'px)' : n < i && n >= to ? 'translateY(' + tall + 'px)' : ''; }); };
      const end = (e) => { grip.removeEventListener('pointermove', drag); for (const r of rows) r.style.transform = ''; node.classList.remove('order-held'); if (e.type === 'pointerup') move(i, to); };
      grip.addEventListener('pointermove', drag); grip.addEventListener('pointerup', end, { once: true }); grip.addEventListener('pointercancel', end, { once: true });
    });
    return node;
  }));
  return list;
}

export function designPanel(ctx) {
  const { app, get, changed, snapshot } = ctx, inv = get(), s = inv.settings, lay = s.layout, designs = [...app.lib.designs.values()];
  const setLay = (key) => (v) => { lay[key] = v; changed(true); };
  watcher?.disconnect();
  // Real pictures of this very invoice in each look, drawn when they come into view.
  const jobs = []; let working = false;
  const work = async () => { if (working) return; working = true; while (jobs.length) { const job = jobs.shift(); if (!job.img.isConnected) continue; try { job.img.src = await thumbnail(job.inv()); job.img.classList.add('thumb-on'); } catch { /* the name under it still says which look it is */ } } working = false; };
  watcher = new IntersectionObserver((seen) => { for (const x of seen) if (x.isIntersecting) { watcher.unobserve(x.target); jobs.push(x.target.job); work(); } }, { rootMargin: '200px' });
  const card = (name, on, make, run, k, tools = null) => { const img = el('img', { class: 'thumb', alt: '' }); img.job = { img, inv: make }; const node = el('div', { class: 'look' + (on ? ' look-on' : '') }, el('button', { type: 'button', class: 'look-pick', 'aria-pressed': String(on), 'data-k': k, onclick: run }, el('span', { class: 'thumb-box' }, img), el('span', { class: 'look-name' }, on ? icon('check') : null, name)), tools); requestAnimationFrame(() => img.isConnected && watcher.observe(img)); return node; };
  const looks = el('div', { class: 'looks' }, TEMPLATES.map((t) => card(t.name, s.template === t.id, () => normalize({ ...snapshot(), settings: { ...snapshot().settings, template: t.id, accent: '' } }), () => { s.template = t.id; s.accent = ''; changed(true); }, 'look:' + t.id)));
  const mine = designs.length ? el('div', { class: 'looks' }, designs.map((d) => card(d.name, JSON.stringify(designOf(normalize({ settings: d.settings }).settings)) === JSON.stringify(designOf(s)), () => normalize({ ...snapshot(), settings: { ...d.settings, signature: s.signature } }), () => { inv.settings = normalize({ settings: { ...d.settings, signature: s.signature } }).settings; changed(true); }, 'mine:' + d.id,
    button('', async () => { if (await ask('Delete this design?', 'Invoices that use it keep their look.', 'Delete', { danger: true })) { await app.lib.remove('designs', d.id); changed(true); } }, { ic: 'bin', kind: 'quiet', aria: 'Delete ' + d.name, cls: 'look-bin' })))) : null;
  const accent = s.accent || templateOf(inv).accent, own = el('input', { type: 'color', class: 'swatch-own', 'aria-label': 'Any colour', title: 'Any colour', 'data-k': 'colour' });
  own.value = '#' + accent; own.addEventListener('input', () => { s.accent = own.value.slice(1).toUpperCase(); changed(); }); own.addEventListener('change', () => changed(true));
  const colours = el('div', { class: 'swatches', role: 'group', 'aria-label': 'Colour' }, COLOURS.map((c) => { const b = el('button', { type: 'button', class: 'swatch', 'aria-label': 'Colour #' + c, 'aria-pressed': String(accent === c), 'data-k': 'c:' + c, onclick: () => { s.accent = c; changed(true); } }, accent === c ? icon('check') : null); b.style.background = '#' + c; return b; }), own);
  const logo = filePicker('image/*,.heic,.svg', async ([file]) => { try { inv.logo = await pictureFrom(file); changed(true); } catch (error) { toast(error.message, { bad: true }); } });

  // Columns: tick the ones to show and put them in order.
  const shown = (key) => key === 'item' ? true : key === 'code' ? s.showCode : key === 'unit' ? s.showUnit : key === 'discount' ? s.showLineDiscount : key === 'tax' ? s.showLineTax : !lay.hide.includes(key);
  const show = (key, on) => { if (key === 'code') s.showCode = on; else if (key === 'unit') s.showUnit = on; else if (key === 'discount') s.showLineDiscount = on; else if (key === 'tax') s.showLineTax = on; else lay.hide = on ? lay.hide.filter((k) => k !== key) : [...lay.hide, key]; changed(true); };
  const columns = orderList(lay.columns, { name: (key) => labelOf(inv, key), words: ['left', 'right'], done: () => changed(true), row: (key) => tick(labelOf(inv, key), shown(key), (on) => { if (key === 'item') { changed(true); toast('The description always shows.'); } else show(key, on); }, { k: 'col:' + key }) });
  const partName = (key) => ({ notes: labelOf(inv, 'notes'), payment: labelOf(inv, 'payment'), terms: labelOf(inv, 'termsText'), code: 'Code or link to pay', signature: 'Signature', photos: 'Photos' })[key];
  const parts = orderList(lay.order, { name: partName, words: ['up', 'down'], done: () => changed(true), row: (key) => el('span', { class: 'order-name' }, partName(key)) });
  const choice = (key) => field(FIELD_NAMES[key], pick(LAYOUT_CHOICES[key], lay[key], setLay(key), { k: 'lay:' + key }));
  const keepIt = () => {
    let name = '';
    const problem = el('div', {});
    sheet('Keep this design', [field('Its name', text('', (v) => { name = v; }, { placeholder: 'My design', maxlength: 40 })), problem], { foot: (close) => [button('Cancel', close), button('Keep it', async () => { if (designs.length >= 30) { problem.replaceChildren(note('Up to 30 designs. Delete one first.', true)); return; } await app.lib.put('designs', { id: makeId('s'), name: name.trim() || 'My design ' + (designs.length + 1), settings: designOf(snapshot().settings) }); close(); changed(true); toast('Kept. It is under My designs.'); }, { kind: 'main' })] });
  };
  const simple = JSON.stringify(lay) === JSON.stringify(emptyLayout());

  return [
    el('section', { class: 'card' }, mine ? [el('h3', { class: 'minor' }, 'My designs'), mine] : null, el('h3', { class: 'minor' }, 'Look'), looks, el('h3', { class: 'minor' }, 'Colour'), colours,
      el('div', { class: 'grid2' }, field('Letters', pick(LETTERS, s.font || '', (v) => { s.font = v; changed(true); }, { k: 'font' })), field('Page size', pick([['A4', 'A4'], ['Letter', 'US Letter']], s.page, (v) => { s.page = v; changed(true); }, { k: 'page' }))),
      el('div', { class: 'row' }, logo, button(inv.logo ? 'Change logo' : 'Add your logo', () => logo.click(), { ic: 'upload' }), button('Keep as my design', keepIt, { ic: 'save' }))),
    ctx.part('layout', 'Layout', simple ? 'As the look has it' : 'Changed by you', el('div', { class: 'grid2' }, Object.keys(LAYOUT_CHOICES).map(choice)), field('Footer on every page', text(lay.footer, (v) => { lay.footer = v.slice(0, 200); changed(); }, { k: 'footer', placeholder: 'Company number, registered office', maxlength: 200 })),
      tick('A PAID stamp when it is paid', lay.stamp, (v) => { lay.stamp = v; changed(true); }, { k: 'stamp' }), simple ? null : el('div', { class: 'row' }, button('Put it back as the look has it', () => { s.layout = emptyLayout(); changed(true); }, { kind: 'quiet', ic: 'undo' }))),
    ctx.part('columns', 'Columns', 'Show, hide and reorder', columns),
    ctx.part('order', 'Order on the page', 'Under the lines', el('p', { class: 'soft' }, 'Drag them into the order you want.'), parts),
    ctx.part('language', 'Language and words', (LANGUAGES.find(([id]) => id === s.language) || ['', 'English'])[1], el('div', { class: 'grid2' }, field('Language on the page', pick(LANGUAGES, s.language, (v) => { s.language = v; changed(true); }, { k: 'language' })), field('Dates', pick(DATE_STYLES.map((d) => [d.id, formatDate(inv.date, d.id, s.language)]), s.dates, (v) => { s.dates = v; changed(true); }, { k: 'dates' })), field('Numbers', pick(NUMBER_STYLES.map((n) => [n.id, n.name]), s.numbers, (v) => { s.numbers = v; changed(true); }, { k: 'numbers' }))),
      note('Any word on the page can be yours: call Tax “GST”, or Bill to “Client”.'), el('div', { class: 'grid2' }, Object.keys(LABELS).filter((k) => !['inclusive', 'reverse', 'page'].includes(k)).map((k) => { const plain = labelOf({ settings: { language: s.language, labels: {} } }, k); return field(plain, text(s.labels[k] || '', (v) => { if (v.trim()) s.labels[k] = v; else delete s.labels[k]; changed(); }, { placeholder: plain, k: 'w:' + k, maxlength: 60 })); }))),
  ];
}
