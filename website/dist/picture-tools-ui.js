// Pages for making a barcode, joining pictures into one and cutting a picture
// into tiles. Built by dev-ui.js, which passes its small DOM helpers in.
import { KINDS, barRuns, barcodeWidth, barcodeSvg } from './barcode.js';
import { joinLayout, splitTiles, piecesFor, tileName, MAX_JOIN_IMAGES } from './image-layout.js';
import { openImage } from './heic.js';
import { checkImage } from './images.js';
import { saveAll, formatBytes } from './files.js';
import { saveBlob } from './island.js';
import { dropCard } from './stage.js';

const ACCEPT = 'image/jpeg,image/png,image/webp,image/gif,image/bmp,image/avif,.heic,.heif';
const toBlob = (canvas, type, quality = 0.92) => new Promise((resolve, reject) => canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('This picture is too big for the browser to save. Try fewer or smaller pictures.')), type, quality));
const EXTENSION = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

export function barcodePage({ el, button, note }) {
  let made = null;
  const kind = el('select', {}, Object.entries(KINDS).map(([value, { label }]) => new Option(label, value)));
  const text = el('input', { class: 'text-input dev-wide', value: KINDS.code128.sample, maxlength: 80, spellcheck: false, 'aria-label': 'What the barcode says' });
  const showText = el('input', { type: 'checkbox', checked: true });
  const canvas = el('canvas', { 'aria-label': 'Barcode preview' });
  const status = note('');
  const savePng = button('Save PNG', async () => made && saveBlob(await toBlob(canvas, 'image/png'), 'barcode.png'), { primary: true });
  const saveSvg = button('Save SVG', () => made && saveBlob(new Blob([barcodeSvg(made, { showText: showText.checked })], { type: 'image/svg+xml' }), 'barcode.svg'), { tip: 'Sharp at any size, for print' });
  const draw = () => {
    try { made = KINDS[kind.value].make(text.value.trim()); }
    catch (error) { made = null; status.textContent = error.message; status.classList.add('dev-bad'); canvas.hidden = true; savePng.disabled = saveSvg.disabled = true; return; }
    savePng.disabled = saveSvg.disabled = false;
    const unit = 3, height = 150, label = showText.checked ? 44 : 14;
    canvas.hidden = false; canvas.width = barcodeWidth(made.modules) * unit; canvas.height = height + label + 12;
    const c = canvas.getContext('2d');
    c.fillStyle = '#fff'; c.fillRect(0, 0, canvas.width, canvas.height); c.fillStyle = '#000';
    for (const [x, width] of barRuns(made.modules)) c.fillRect(x * unit, 12, width * unit, height);
    if (showText.checked) { c.font = '26px ui-monospace, Menlo, Consolas, monospace'; c.textAlign = 'center'; c.textBaseline = 'top'; c.fillText(made.text, canvas.width / 2, height + 20, canvas.width - 24); }
    const typed = text.value.trim().replace(/[\s-]/g, kind.value === 'code128' || kind.value === 'code39' ? '$&' : '');
    status.textContent = made.text === typed ? 'Ready. Print it at least 3 cm wide so scanners can read it.' : kind.value === 'code39' ? 'Ready. Code 39 only has capital letters, so it reads ' + made.text + '.' : 'Ready. The full number is ' + made.text + ', with the check digit added.';
    status.classList.remove('dev-bad');
  };
  kind.addEventListener('change', () => { text.value = KINDS[kind.value].sample; draw(); });
  text.addEventListener('input', draw); showText.addEventListener('change', draw);
  draw();
  return [el('div', { class: 'dev-row' }, el('label', {}, 'Kind ', kind), el('label', { class: 'check' }, showText, ' Show the text underneath')), text,
    el('div', { class: 'dev-qr dev-barcode' }, canvas, status, el('div', { class: 'dev-row' }, savePng, saveSvg))];
}

// A small copy for the preview, so thirty phone photos don't sit in memory.
async function thumb(bitmap, longest = 900) {
  const scale = Math.min(1, longest / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale)); canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas;
}

export function imageJoinPage({ el, button, note, onDrop }) {
  let items = [], busy = false, round = 0;
  const hint = 'Two or more pictures: JPG, PNG, WebP or HEIC. They are joined in the order shown.';
  const status = note('');
  const list = el('ol', { class: 'join-list' });
  const input = el('input', { type: 'file', accept: ACCEPT, multiple: true, hidden: true, onchange: () => { add([...input.files]); input.value = ''; } });
  const way = el('select', {}, new Option('Side by side', 'side'), new Option('One under another', 'stack'), new Option('Grid', 'grid'));
  const columns = el('select', {}, [2, 3, 4, 5].map((n) => new Option(n + ' across', n)));
  const columnsLabel = el('label', { hidden: true }, 'Grid ', columns);
  const gap = el('select', {}, new Option('None', 'none'), new Option('Thin', 'thin'), new Option('Wide', 'wide'));
  const colour = el('input', { type: 'color', value: '#ffffff', class: 'dev-swatch', 'aria-label': 'Gap colour' });
  const colourLabel = el('label', { hidden: true }, 'Gap colour ', colour);
  const format = el('select', {}, new Option('JPG', 'image/jpeg'), new Option('PNG', 'image/png'), new Option('WebP', 'image/webp'));
  const preview = el('canvas', { class: 'pic-preview', hidden: true, 'aria-label': 'Preview of the joined picture' });
  const pick = button('Add pictures', () => input.click(), { primary: true });
  const run = button('Join and save', () => join(), { primary: true });
  const options = el('div', { class: 'dev-row', hidden: true }, el('label', {}, 'Layout ', way), columnsLabel, el('label', {}, 'Gap ', gap), colourLabel, el('label', {}, 'Save as ', format));
  const runRow = el('div', { class: 'dev-row bottom-action', hidden: true }, run);
  const card = dropCard(pick, hint, { many: true });
  card.append(input);

  const say = (text, bad = false) => { status.textContent = text; status.classList.toggle('dev-bad', bad); };
  const settings = () => ({ way: way.value, columns: Number(columns.value), gap: gap.value });
  function paint(canvas, layout, sources, scale = 1) {
    canvas.width = Math.max(1, Math.round(layout.width * scale)); canvas.height = Math.max(1, Math.round(layout.height * scale));
    const c = canvas.getContext('2d');
    c.fillStyle = colour.value; c.fillRect(0, 0, canvas.width, canvas.height);
    c.imageSmoothingQuality = 'high';
    layout.spots.forEach((spot, i) => sources[i] && c.drawImage(sources[i], spot.x * scale, spot.y * scale, spot.width * scale, spot.height * scale));
  }
  function draw() {
    list.replaceChildren(...items.map((item, i) => {
      const move = (by) => () => { const to = i + by; if (to < 0 || to >= items.length || busy) return; [items[i], items[to]] = [items[to], items[i]]; draw(); };
      return el('li', {}, el('span', { class: 'join-name' }, item.file.name), el('span', { class: 'dev-note' }, item.width + ' × ' + item.height + ' · ' + formatBytes(item.file.size)),
        el('span', { class: 'join-buttons' }, button('↑', move(-1), { tip: 'Move up' }), button('↓', move(1), { tip: 'Move down' }), button('Remove', () => { if (busy) return; items.splice(i, 1); draw(); })));
    }));
    const ready = items.length >= 2;
    options.hidden = runRow.hidden = preview.hidden = !ready;
    columnsLabel.hidden = way.value !== 'grid'; colourLabel.hidden = gap.value === 'none';
    card.compact(items.length > 0, 'Add more');
    if (!ready) { if (!busy) say(items.length ? 'Add at least one more picture.' : ''); return; }
    const layout = joinLayout(items, settings());
    paint(preview, layout, items.map((item) => item.small), Math.min(1, 1200 / layout.width, 2400 / layout.height));
    if (!busy) say('The result will be ' + layout.width.toLocaleString() + ' × ' + layout.height.toLocaleString() + ' pixels' + (layout.shrunk ? ', made smaller so it fits in the browser.' : '.'));
  }
  async function add(files) {
    const mine = ++round; let problem = '';
    for (const file of files) {
      if (items.length >= MAX_JOIN_IMAGES) { problem = 'Up to ' + MAX_JOIN_IMAGES + ' pictures at a time. The rest were left out.'; break; }
      try {
        checkImage(file);
        const bitmap = await openImage(file);
        const item = { file, width: bitmap.width, height: bitmap.height, small: await thumb(bitmap) };
        bitmap.close();
        if (mine !== round) return;
        items.push(item); draw();
      } catch (error) { problem = /JPG, PNG|over 40 MB/.test(error.message) ? error.message : 'Couldn’t open ' + file.name + '. It may be damaged.'; }
    }
    draw();
    if (problem) say(problem, true);
  }
  async function join() {
    if (busy || items.length < 2) return;
    busy = true; run.disabled = true;
    try {
      const layout = joinLayout(items, settings()), canvas = document.createElement('canvas');
      canvas.width = layout.width; canvas.height = layout.height;
      const c = canvas.getContext('2d');
      if (!c) throw new Error('This picture is too big for the browser to save. Try fewer or smaller pictures.');
      c.fillStyle = colour.value; c.fillRect(0, 0, canvas.width, canvas.height); c.imageSmoothingQuality = 'high';
      for (const [i, item] of items.entries()) {
        run.textContent = 'Adding picture ' + (i + 1) + ' of ' + items.length + '…';
        const bitmap = await openImage(item.file), spot = layout.spots[i];
        c.drawImage(bitmap, spot.x, spot.y, spot.width, spot.height); bitmap.close();
      }
      const blob = await toBlob(canvas, format.value), name = (items[0].file.name.replace(/\.[^.]+$/, '') || 'pictures') + '-joined.' + EXTENSION[format.value];
      canvas.width = canvas.height = 0;
      saveBlob(blob, name);
      busy = false;
      say('Saved ' + name + ' · ' + layout.width.toLocaleString() + ' × ' + layout.height.toLocaleString() + ' · ' + formatBytes(blob.size));
    } catch (error) { busy = false; say(error.message || 'Couldn’t join these pictures.', true); }
    run.disabled = false; run.textContent = 'Join and save';
  }
  for (const control of [way, columns, gap, colour]) control.addEventListener('input', draw);
  onDrop?.((first, all) => add(all || [first]));
  return [card, status, list, options, preview, runRow];
}

const PRESETS = [['3x1', '3 across (wide post)'], ['2x1', '2 across'], ['3x3', '3 × 3 grid'], ['3x2', '3 across, 2 down'], ['1x2', '2 down'], ['pages', 'Pages from a long screenshot'], ['custom', 'Your own numbers']];
export function imageSplitPage({ el, button, note, onDrop }) {
  let file = null, bitmap = null, busy = false, round = 0;
  const hint = 'One picture to cut into equal tiles, or a long screenshot to cut into pages.';
  const status = note('');
  const input = el('input', { type: 'file', accept: ACCEPT, hidden: true, onchange: () => { if (input.files[0]) load(input.files[0]); input.value = ''; } });
  const preset = el('select', {}, PRESETS.map(([value, label]) => new Option(label, value)));
  const across = el('input', { type: 'number', min: 1, max: 10, value: 3, class: 'text-input dev-num', 'aria-label': 'Tiles across' });
  const down = el('input', { type: 'number', min: 1, max: 50, value: 1, class: 'text-input dev-num', 'aria-label': 'Tiles down' });
  const own = el('span', { class: 'dev-row', hidden: true }, el('label', {}, 'Across ', across), el('label', {}, 'Down ', down));
  const preview = el('canvas', { class: 'pic-preview', hidden: true, 'aria-label': 'Preview with cut lines' });
  const pick = button('Choose a picture', () => input.click(), { primary: true });
  const run = button('Cut and save', () => cut(), { primary: true });
  const options = el('div', { class: 'dev-row', hidden: true }, el('label', {}, 'Cut into ', preset), own);
  const runRow = el('div', { class: 'dev-row bottom-action', hidden: true }, run);
  const card = dropCard(pick, hint);
  card.append(input);

  const say = (text, bad = false) => { status.textContent = text; status.classList.toggle('dev-bad', bad); };
  const grid = () => {
    if (preset.value === 'pages') return [1, piecesFor(bitmap.width, bitmap.height, 1.414)];
    if (preset.value === 'custom') return [Number(across.value), Number(down.value)];
    return preset.value.split('x').map(Number);
  };
  function draw() {
    options.hidden = runRow.hidden = preview.hidden = !bitmap;
    own.hidden = preset.value !== 'custom';
    if (!bitmap) return;
    const scale = Math.min(1, 1200 / bitmap.width, 3000 / bitmap.height);
    preview.width = Math.max(1, Math.round(bitmap.width * scale)); preview.height = Math.max(1, Math.round(bitmap.height * scale));
    const c = preview.getContext('2d');
    c.drawImage(bitmap, 0, 0, preview.width, preview.height);
    let tiles;
    try { tiles = splitTiles(bitmap.width, bitmap.height, ...grid()); }
    catch (error) { run.disabled = true; say(preset.value === 'pages' ? 'This picture already fits on one page. Pick another way to cut it.' : error.message, true); return; }
    run.disabled = busy;
    c.lineWidth = Math.max(2, preview.width / 300);
    for (const tile of tiles) for (const [colour, dash] of [['#fff', []], ['#111', [8, 8]]]) { c.strokeStyle = colour; c.setLineDash(dash); c.strokeRect(tile.x * scale, tile.y * scale, tile.width * scale, tile.height * scale); }
    if (!busy) say(tiles.length + ' tiles, each about ' + tiles[0].width.toLocaleString() + ' × ' + tiles[0].height.toLocaleString() + ' pixels. They are saved together in a ZIP.');
  }
  async function load(next) {
    const mine = ++round;
    try { checkImage(next); const opened = await openImage(next); if (mine !== round) { opened.close(); return; } bitmap?.close(); bitmap = opened; file = next; }
    catch (error) { say(/JPG, PNG|over 40 MB/.test(error.message) ? error.message : 'Couldn’t open ' + next.name + '. It may be damaged.', true); return; }
    card.compact(true, 'Choose a different picture');
    draw();
  }
  async function cut() {
    if (busy || !bitmap) return;
    busy = true; run.disabled = true;
    try {
      const [columns, rows] = grid(), tiles = splitTiles(bitmap.width, bitmap.height, columns, rows);
      const type = EXTENSION[file.type] ? file.type : 'image/png', canvas = document.createElement('canvas'), c = canvas.getContext('2d'), outputs = [];
      for (const [i, tile] of tiles.entries()) {
        run.textContent = 'Cutting tile ' + (i + 1) + ' of ' + tiles.length + '…';
        canvas.width = tile.width; canvas.height = tile.height;
        c.drawImage(bitmap, tile.x, tile.y, tile.width, tile.height, 0, 0, tile.width, tile.height);
        outputs.push({ blob: await toBlob(canvas, type, 0.95), name: tileName(file.name, tile, columns, rows) + '.' + EXTENSION[type] });
      }
      const saved = await saveAll(outputs, (file.name.replace(/\.[^.]+$/, '') || 'picture') + '-tiles.zip');
      busy = false;
      say('Saved ' + tiles.length + ' tiles in ' + saved.name + ' · ' + formatBytes(saved.blob.size));
    } catch (error) { busy = false; say(error.message || 'Couldn’t cut this picture.', true); }
    run.disabled = false; run.textContent = 'Cut and save';
  }
  for (const control of [preset, across, down]) control.addEventListener('input', draw);
  onDrop?.((first) => load(first));
  return [card, status, options, preview, runRow];
}
