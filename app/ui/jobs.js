// The app's own tool screens. Every tool follows one flow:
//   pick (or receive) files → options in a bottom sheet → working, with real
//   progress → result (sizes, Open, Share, "Do more with this file").
// The work itself is done by the website's engines, imported as they are.
import * as kit from './kit.js';
import { el, icon, button, bytes, plural, choices } from './kit.js';
import * as store from './store.js';
import { back, go } from './nav.js';
import { takePending, byScreen, groupOf, suggestionsFor, tile, openTool, kindsOf } from './open.js';
import { pickFiles } from './incoming.js';
import { thumbEl, fileLine } from './screens.js';
import { sitePage, toolByTitle } from '../app-tools.js';

const PDF = '.pdf,application/pdf', IMAGES = 'image/*,.heic,.heif', WORD = '.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const isPdf = (f) => /\.pdf$/i.test(f.name) || f.type === 'application/pdf';
const isImage = (f) => /^image\//.test(f.type) || /\.(jpe?g|png|webp|gif|bmp|avif|heic|heif)$/i.test(f.name);
const isWord = (f) => /\.docx$/i.test(f.name);
const base = (item) => item.file.name.replace(/\.[^.]+$/, '') || 'file';
const pdfBlob = (data) => new Blob([data], { type: 'application/pdf' });

async function pdfItem(file) {
  const pdf = await import('../conv-pdf.js');
  const data = new Uint8Array(await file.arrayBuffer());
  return { file, bytes: data, pages: await pdf.pageCount(data), detail: (n) => plural(n, 'page') };
}
const plainItem = async (file) => ({ file });

// A photo ready for a PDF page: upright, and smaller when asked. The same steps
// as the website's Images to PDF page (pdf-ui.js), which can't be imported on
// its own because it draws that page.
async function photoBytes(file, side) {
  const { jpegOrientation } = await import('../image-meta.js');
  const { isHeic, openImage } = await import('../heic.js');
  const data = new Uint8Array(await file.arrayBuffer());
  const jpeg = data[0] === 0xff && data[1] === 0xd8;
  const upright = !jpeg || jpegOrientation(data) === 1;
  const sniffed = jpeg ? 'image/jpeg' : data[0] === 0x89 && data[1] === 0x50 ? 'image/png' : null;
  if (sniffed && upright && !side) return { bytes: data, type: sniffed };
  const bitmap = await openImage(file);
  const scale = side ? Math.min(1, side / Math.max(bitmap.width, bitmap.height)) : 1;
  if (sniffed && upright && scale === 1) { bitmap.close(); return { bytes: data, type: sniffed }; }
  const canvas = new OffscreenCanvas(Math.max(1, Math.round(bitmap.width * scale)), Math.max(1, Math.round(bitmap.height * scale)));
  const c = canvas.getContext('2d');
  const type = jpeg || isHeic(file) || scale < 1 ? 'image/jpeg' : 'image/png';
  if (type === 'image/jpeg') { c.fillStyle = '#fff'; c.fillRect(0, 0, canvas.width, canvas.height); }
  c.imageSmoothingQuality = 'high';
  c.drawImage(bitmap, 0, 0, canvas.width, canvas.height); bitmap.close();
  const blob = await canvas.convertToBlob({ type, quality: scale < 1 ? 0.85 : 0.92 });
  return { bytes: new Uint8Array(await blob.arrayBuffer()), type };
}

// ---------- The tools ----------
const DEFS = {
  merge: {
    accept: PDF, multiple: true, ok: isPdf, wrong: 'Only PDFs can be merged. The rest were left out.', min: 2,
    lede: 'Join PDFs into one file, in the order you choose.', points: ['Keeps every page', 'Reorder first'],
    pick: 'Choose PDFs', more: 'Add more PDFs', prepare: pdfItem, reorder: true,
    action: (items) => (items.length < 2 ? 'Add one more PDF' : 'Merge ' + items.length + ' PDFs'),
    working: 'Joining your PDFs',
    async run(items, _o, step) {
      const pdf = await import('../conv-pdf.js');
      step('Joining ' + plural(items.length, 'file'), null);
      const out = await pdf.merge(items.map((i) => i.bytes));
      const pages = items.reduce((n, i) => n + i.pages, 0);
      return { outputs: [{ blob: pdfBlob(out), name: 'merged.pdf' }], title: 'Merged into one PDF', big: plural(pages, 'page'), sub: plural(items.length, 'file') + ' joined, ' + bytes(out.length) };
    },
  },
  compress: {
    accept: PDF, ok: isPdf, wrong: 'That isn’t a PDF.', lede: 'Make a PDF small enough to email.', points: ['Text stays sharp', 'Shrinks the photos inside'],
    pick: 'Choose a PDF', prepare: pdfItem, sheetTitle: 'How much smaller?',
    options() {
      const level = choices('level', [
        { value: 'light', label: 'A little', hint: 'Photos stay sharp' },
        { value: 'balanced', label: 'Good for email', hint: 'Smaller, photos still clear', tag: 'Best' },
        { value: 'strong', label: 'As small as it gets', hint: 'Softer photos' },
      ], 'balanced');
      return { body: level, read: () => ({ level: level.value() }) };
    },
    action: () => 'Compress PDF', working: 'Compressing',
    async run([item], { level }, step) {
      const more = await import('../conv-pdf-more.js');
      step('Looking inside', null);
      const r = await more.compress(item.bytes, level, (n, total) => step('Photo ' + n + ' of ' + total, n / total));
      const saved = Math.round((1 - r.after / r.before) * 100);
      return { outputs: [{ blob: pdfBlob(r.bytes), name: base(item) + '-compressed.pdf' }],
        title: saved > 0 ? saved + '% smaller' : 'Already as small as it gets', big: bytes(r.before) + ' → ' + bytes(r.after),
        sub: saved > 0 ? (r.images ? plural(r.images, 'photo') + ' shrunk. Text is untouched.' : 'Tidied up inside. Text is untouched.') : 'Shrinking it more would spoil it, so this is the same file.' };
    },
  },
  split: {
    accept: PDF, ok: isPdf, wrong: 'That isn’t a PDF.', lede: 'Take out the pages you need, or cut a PDF into parts.', points: ['Pick pages', 'Or one file per page'],
    pick: 'Choose a PDF', prepare: pdfItem, sheetTitle: 'How do you want it split?',
    options([item]) {
      const how = choices('how', [
        { value: 'pick', label: 'Keep some pages', hint: 'One new PDF with just those' },
        { value: 'every', label: 'Every page on its own', hint: plural(item.pages, 'file') },
        { value: 'chunks', label: 'Every few pages', hint: 'Equal parts' },
        { value: 'oddeven', label: 'Odd and even pages', hint: 'Two files' },
      ], 'pick');
      const pages = el('input', { type: 'text', inputmode: 'numeric', placeholder: 'For example 1-3, 5', autocomplete: 'off', 'aria-describedby': 'split-help' });
      const pagesField = el('label', { class: 'field' }, el('span', { text: 'Pages to keep' }), pages, el('small', { id: 'split-help', text: 'This PDF has ' + plural(item.pages, 'page') + '. Use commas and dashes.' }));
      let n = Math.min(2, Math.max(1, item.pages - 1));
      const out = el('output', { text: String(n) });
      const set = (d) => { n = Math.max(1, Math.min(item.pages, n + d)); out.textContent = String(n); kit.haptic('select'); };
      const chunkField = el('div', { class: 'field' }, el('span', { text: 'Pages in each file' }), el('div', { class: 'stepper' },
        button({ class: 'icon-btn tonal', 'aria-label': 'Fewer', onclick: () => set(-1) }, el('span', { text: '−' })), out,
        button({ class: 'icon-btn tonal', 'aria-label': 'More', onclick: () => set(1) }, icon('plus'))));
      const sync = () => { pagesField.hidden = how.value() !== 'pick'; chunkField.hidden = how.value() !== 'chunks'; };
      how.addEventListener('change', sync); sync();
      return { body: el('div', {}, how, pagesField, chunkField), read: () => ({ how: how.value(), pages: pages.value, every: n }) };
    },
    action: () => 'Split PDF', working: 'Splitting',
    async run([item], { how, pages, every }, step) {
      const pdf = await import('../conv-pdf.js');
      const name = base(item), wide = String(item.pages).length, pad = (x) => String(x).padStart(wide, '0');
      if (how === 'pick') {
        const picked = pdf.parseRanges(pages, item.pages);
        step('Copying ' + plural(picked.length, 'page'), null);
        const out = await pdf.pickPages(item.bytes, picked);
        return { outputs: [{ blob: pdfBlob(out), name: name + '-pages.pdf' }], title: 'Your pages are ready', big: plural(picked.length, 'page'), sub: 'From a ' + item.pages + '-page PDF, ' + bytes(out.length) };
      }
      let parts;
      if (how === 'every') {
        const src = await pdf.openPdf(item.bytes);
        parts = [];
        for (const index of src.getPageIndices()) { step('Page ' + (index + 1) + ' of ' + item.pages, (index + 1) / item.pages); parts.push({ bytes: await pdf.pickPages(item.bytes, [index]), from: index + 1, to: index + 1 }); }
      } else {
        const more = await import('../conv-pdf-pages.js');
        step('Splitting', null);
        parts = how === 'chunks' ? await more.splitChunks(item.bytes, every) : await more.splitOddEven(item.bytes);
      }
      const outputs = parts.map((p) => ({ blob: pdfBlob(p.bytes), name: name + '-' + (p.name || (p.from === p.to ? 'page-' + pad(p.from) : 'pages-' + pad(p.from) + '-' + pad(p.to))) + '.pdf' }));
      return { outputs, title: 'Split into ' + plural(outputs.length, 'file'), big: plural(outputs.length, 'PDF'), sub: 'From a ' + item.pages + '-page PDF' };
    },
  },
  'word-to-pdf': {
    accept: WORD, ok: isWord, wrong: 'Pick a Word file that ends in .docx.', lede: 'Turn a Word file into a PDF with real, selectable text.', points: ['Headings, lists and tables', 'Links still work'],
    pick: 'Choose a Word file', prepare: plainItem, working: 'Making your PDF',
    async run([item], _o, step) {
      const { convertFile } = await import('../convert.js');
      const out = await convertFile(item.file, 'pdf', (text) => step(text, fractionOf(text)));
      return { outputs: out, title: 'Your PDF is ready', big: bytes(out[0].blob.size), sub: 'From ' + item.file.name };
    },
  },
  'pdf-to-word': {
    accept: PDF, ok: isPdf, wrong: 'That isn’t a PDF.', lede: 'Get the text and headings into a Word file you can edit.', points: ['Headings and lists', 'Tables and pictures'],
    pick: 'Choose a PDF', prepare: pdfItem, working: 'Reading the PDF',
    async run([item], _o, step) {
      const { convertFile } = await import('../convert.js');
      const out = await convertFile(item.file, 'docx', (text) => step(text, fractionOf(text)));
      return { outputs: out, title: 'Your Word file is ready', big: bytes(out[0].blob.size), sub: 'From a ' + item.pages + '-page PDF' };
    },
  },
  'images-to-pdf': {
    accept: IMAGES, multiple: true, ok: isImage, wrong: 'Only photos and pictures can go in. The rest were left out.', min: 1, camera: true,
    lede: 'Put photos into one PDF, one per page.', points: ['JPG, PNG and HEIC', 'Turned the right way up'],
    pick: 'Choose photos', more: 'Add more photos', prepare: plainItem, reorder: true, sheetTitle: 'Make your PDF',
    options() {
      const size = choices('size', [{ value: 'fit', label: 'Same as each photo', hint: 'No borders' }, { value: 'a4', label: 'A4 pages', hint: 'For printing' }, { value: 'letter', label: 'US Letter pages', hint: 'For printing' }], 'fit', 'Page size');
      const photo = choices('photo', [{ value: 'fit', label: 'Best fit', hint: 'Shrinks only a very big pile', tag: 'Best' }, { value: 'small', label: 'Smaller, for email', hint: 'Photos up to 1600 px' }, { value: 'original', label: 'Full size', hint: 'Biggest file' }], 'fit', 'Photo size');
      const margin = el('input', { type: 'checkbox', class: 'switch', role: 'switch' });
      return { body: el('div', {}, size, el('div', { class: 'field' }), photo, el('label', { class: 'switch-row' }, el('span', {}, el('strong', { text: 'White border' }), el('small', { text: 'A margin around each photo' })), margin)),
        read: () => ({ size: size.value(), photo: photo.value(), margin: margin.checked ? 24 : 0 }) };
    },
    action: (items) => (items.length > 1 ? 'Make a ' + items.length + '-page PDF' : 'Make PDF'), working: 'Making your PDF',
    async run(items, { size, photo, margin }, step) {
      const { photoSide } = await import('../limits.js');
      const pdf = await import('../conv-pdf.js');
      const side = photoSide(photo, items.reduce((n, i) => n + i.file.size, 0));
      const images = [];
      for (const [n, item] of items.entries()) { step('Photo ' + (n + 1) + ' of ' + items.length, n / items.length); images.push(await photoBytes(item.file, side)); }
      step('Putting the pages together', 0.98);
      const out = await pdf.imagesToPdf(images, { size, margin });
      return { outputs: [{ blob: pdfBlob(out), name: (items.length === 1 ? base(items[0]) : 'photos') + '.pdf' }], title: 'Your PDF is ready', big: plural(items.length, 'page'), sub: bytes(out.length) };
    },
  },
  'image-compress': {
    accept: IMAGES, multiple: true, ok: isImage, wrong: 'Only photos and pictures can go in. The rest were left out.', min: 1,
    lede: 'Make photos much smaller to send or upload.', points: ['Location removed', 'Many at once'],
    pick: 'Choose photos', more: 'Add more photos', prepare: plainItem, sheetTitle: 'How much smaller?',
    options() {
      const level = choices('level', [
        { value: 'light', label: 'A little', hint: 'Looks the same' },
        { value: 'balanced', label: 'Good for sharing', hint: 'Much smaller, still sharp', tag: 'Best' },
        { value: 'strong', label: 'As small as it gets', hint: 'Fine on a phone screen' },
      ], 'balanced');
      return { body: level, read: () => ({ level: level.value() }) };
    },
    action: (items) => 'Compress ' + plural(items.length, 'photo'), working: 'Compressing',
    async run(items, { level }, step) {
      const { convertImage } = await import('../images.js');
      const { squeeze } = await import('../image-squeeze.js');
      const preset = { light: { quality: 0.85, longest: 3200 }, balanced: { quality: 0.72, longest: 2560 }, strong: { quality: 0.55, longest: 1600 } }[level];
      const outputs = []; let before = 0, after = 0; const failed = [];
      for (const [n, item] of items.entries()) {
        step('Photo ' + (n + 1) + ' of ' + items.length, n / items.length);
        try {
          const out = await convertImage(item.file, { type: 'keep', quality: preset.quality, longest: preset.longest, suffix: '-small' });
          out.blob = await squeeze(out.blob, preset.quality);
          // Never hand back a bigger file than the one that came in.
          if (out.blob.size >= item.file.size && out.blob.type === item.file.type) out.blob = item.file;
          outputs.push({ blob: out.blob, name: out.name }); before += item.file.size; after += out.blob.size;
        } catch (error) { failed.push(error.message); }
      }
      if (!outputs.length) throw new Error(failed[0] || 'Couldn’t read those photos.');
      const saved = Math.round((1 - after / before) * 100);
      return { outputs, title: saved > 0 ? saved + '% smaller' : 'Already small', big: bytes(before) + ' → ' + bytes(after), sub: plural(outputs.length, 'photo') + (failed.length ? ', ' + failed.length + ' couldn’t be read' : '') + '. Location and camera details removed.' };
    },
  },
};
const fractionOf = (text) => { const m = /(\d+) of (\d+)/.exec(text || ''); if (m) return Number(m[1]) / Number(m[2]); const p = /(\d+)%/.exec(text || ''); return p ? Number(p[1]) / 100 : null; };

// ---------- Saving: each file to Documents › Docodile; a big batch as one ZIP ----------
export async function saveOutputs(outputs, toolTitle) {
  if (outputs.length > 12) {
    const { replaceEntry, writeZip } = await import('../office-zip.js');
    const entries = new Map(), used = new Set();
    for (const o of outputs) {
      let name = o.name, n = 1;
      while (used.has(name)) name = o.name.replace(/(\.[^.]+)?$/, ' (' + n++ + ')$1');
      used.add(name);
      replaceEntry(entries, name, new Uint8Array(await o.blob.arrayBuffer()));
    }
    const zipName = outputs[0].name.replace(/-(page|pages)-.*$|\.[^.]+$/, '') + '.zip';
    return [await store.save(new Blob([writeZip(entries)], { type: 'application/zip' }), zipName, { tool: toolTitle })];
  }
  const saved = [];
  for (const o of outputs) saved.push(await store.save(o.blob, o.name, { tool: toolTitle }));
  return saved;
}

// ---------- The screen ----------
export function toolScreen({ arg }) {
  if (arg === 'scan' || arg === 'sign') return lazy(arg);
  if (arg === 'invoice') return invoiceScreen();
  const def = DEFS[arg];
  const tool = byScreen(arg);
  if (!def || !tool) { setTimeout(() => go('#tools', { replace: true })); return { el: el('div', { class: 'screen' }) }; }
  return flow(tool, def, takePending(arg));
}

// Scanner and Sign live in their own modules, loaded when opened.
function lazy(arg) {
  const tool = byScreen(arg);
  const holder = { el: el('div', { class: 'screen full g-' + groupOf(tool) }), title: tool.title, leave: null };
  const files = takePending(arg);
  let left = false;
  holder.leave = () => { left = true; inner?.leave?.(); };
  let inner = null;
  import(arg === 'scan' ? './scanner.js' : './sign.js').then((m) => {
    if (left) return;
    inner = m.screen(files, { tool, header: () => header(tool), finish: (saved, result) => showResult({ el: holder.el }, tool, saved, result) });
    holder.el.replaceChildren(inner.el);
    inner.shown?.();
  });
  return holder;
}

function header(tool, { onBack } = {}) {
  return el('header', { class: 'topbar' }, button({ class: 'icon-btn', 'aria-label': 'Back', onclick: onBack || back }, icon('back')), el('h1', { text: tool.title }));
}
function medal(tool, size) {
  const m = el('div', { class: 'medal g-' + groupOf(tool) }, icon(tool.icon));
  if (size) m.classList.add(size);
  m.style.viewTransitionName = 'hero';
  setTimeout(() => { m.style.viewTransitionName = ''; }, 700);
  return m;
}

function flow(tool, def, incoming) {
  const group = 'g-' + groupOf(tool);
  const root = el('div', { class: 'screen full ' + group });
  const stage = el('div');
  const dock = el('div', { class: 'dock' });
  root.append(header(tool), stage, dock);
  let items = [], state = 'empty', note = '', job = 0, sheetOpen = null;
  const alive = () => root.isConnected;

  async function add(files) {
    const good = files.filter(def.ok);
    note = good.length < files.length ? def.wrong : '';
    if (!good.length) { if (!items.length) state = 'empty'; draw(); kit.haptic('error'); return; }
    const taking = def.multiple ? good : good.slice(0, 1);
    if (!def.multiple && good.length > 1) note = 'This takes one file at a time. The first one is in.';
    state = 'reading'; draw();
    const added = [];
    for (const file of taking) {
      try { added.push(await def.prepare(file)); }
      catch (error) { note = file.name + ': ' + (error?.message || 'couldn’t be read.'); }
    }
    items = def.multiple ? items.concat(added) : added;
    state = items.length ? 'loaded' : 'empty';
    draw();
    if (!items.length) return;
    kit.haptic('light');
    // Tools with nothing to choose start at once; single files go straight to their options.
    if (!def.options && !def.multiple) run({});
    else if (def.options && !def.multiple) openOptions();
  }
  async function pick({ camera = false } = {}) {
    const files = await pickFiles({ accept: def.accept, multiple: !!def.multiple, capture: camera ? 'environment' : null });
    if (files.length) add(files);
  }

  function openOptions() {
    if (!def.options) return run({});
    const opts = def.options(items);
    const runButton = button({ class: 'btn btn-filled btn-wide' }, def.action(items));
    const s = kit.sheet({ title: def.sheetTitle || tool.title, body: opts.body, foot: runButton, onClose: () => { sheetOpen = null; } });
    sheetOpen = s;
    runButton.addEventListener('click', async () => {
      const values = opts.read();
      await s.close();
      run(values);
    });
  }

  async function run(values) {
    const mine = ++job;
    state = 'working'; draw();
    const ring = stage.querySelector('.ring'), stepText = stage.querySelector('.step'), pct = stage.querySelector('.pct'), fg = stage.querySelector('.fg');
    const step = (text, fraction) => {
      if (mine !== job) return;
      stepText.textContent = text || '';
      const known = typeof fraction === 'number' && isFinite(fraction);
      ring.classList.toggle('indeterminate', !known);
      pct.textContent = known ? Math.round(Math.min(1, fraction) * 100) + '%' : '';
      if (known) fg.style.strokeDashoffset = String(534 * (1 - Math.min(1, Math.max(0.02, fraction))));
    };
    try {
      const result = await def.run(items, values, step);
      step('Saving to your phone', 1);
      const saved = await saveOutputs(result.outputs, tool.title);
      if (mine !== job) return;
      kit.haptic('success');
      if (!alive()) { kit.snack('Saved ' + saved[0].name, { action: 'Open', onAction: () => go('#file/' + encodeURIComponent(saved[0].name)) }); return; }
      state = 'done';
      showResult({ el: root, stage, dock }, tool, saved, result);
    } catch (error) {
      if (mine !== job) return;
      kit.haptic('error');
      note = error?.message || 'Something went wrong. Try again.';
      state = items.length ? 'loaded' : 'empty';
      if (!alive()) { kit.snack(tool.title + ': ' + note); return; }
      draw();
    }
  }

  function draw() {
    stage.replaceChildren(); dock.replaceChildren(); dock.hidden = false;
    const noteEl = note ? el('p', { class: 'note', role: 'alert', text: note }) : null;
    if (state === 'empty') {
      stage.append(el('section', { class: 'tool-hero' }, medal(tool), el('h2', { text: tool.title }), el('p', { text: def.lede }),
        el('div', { class: 'tool-points' }, def.points.map((p) => el('span', {}, icon('check'), p)), el('span', {}, icon('shield'), 'Stays on your phone'))), noteEl || '');
      const main = button({ class: 'btn btn-filled btn-wide' }, icon('plus'), def.pick);
      main.addEventListener('click', () => pick());
      if (def.camera) {
        const cam = button({ class: 'btn btn-tonal', 'aria-label': 'Take a photo' }, icon('camera'));
        cam.addEventListener('click', () => pick({ camera: true }));
        dock.append(el('div', { class: 'pair' }, cam, main));
      } else dock.append(main);
      return;
    }
    if (state === 'reading' || state === 'working') {
      stage.append(el('section', { class: 'working', 'aria-live': 'polite' },
        el('div', { class: 'ring indeterminate' }, track(), el('div', { class: 'core' }, icon(tool.icon))),
        el('span', { class: 'pct' }),
        el('h2', { text: state === 'reading' ? 'Opening your files' : def.working }),
        el('p', { class: 'step', text: state === 'reading' ? 'Reading' : 'Starting' })));
      dock.hidden = true;
      return;
    }
    // Loaded: the files, in order, then the one action.
    const list = el('ol', { class: 'picked', 'aria-label': 'Your files' });
    items.forEach((item, i) => {
      const detail = [item.pages ? plural(item.pages, 'page') : null, bytes(item.file.size)].filter(Boolean).join(', ');
      const controls = [];
      if (def.reorder && items.length > 1) {
        controls.push(button({ class: 'icon-btn', 'aria-label': 'Move ' + item.file.name + ' up', disabled: i === 0, onclick: () => move(i, -1) }, icon('up')));
        controls.push(button({ class: 'icon-btn', 'aria-label': 'Move ' + item.file.name + ' down', disabled: i === items.length - 1, onclick: () => move(i, 1) }, icon('down')));
      }
      controls.push(button({ class: 'icon-btn', 'aria-label': 'Remove ' + item.file.name, onclick: () => { items.splice(i, 1); note = ''; state = items.length ? 'loaded' : 'empty'; kit.haptic('light'); draw(); } }, icon('close')));
      list.append(el('li', {}, def.multiple && items.length > 1 ? el('span', { class: 'n', text: String(i + 1) }) : null, thumbEl(item.file, isImage(item.file) ? 'square' : ''),
        el('span', { class: 'words' }, el('strong', { text: item.file.name }), el('small', { text: detail })), ...controls));
    });
    stage.append(el('section', { class: 'tool-hero' }, el('h2', { text: def.multiple ? plural(items.length, 'file') + ' ready' : 'Ready when you are' }), el('p', { text: def.reorder && items.length > 1 ? 'They’ll go in this order.' : def.lede })), ...[noteEl].filter(Boolean), list);
    if (def.multiple) {
      const more = button({ class: 'btn btn-outlined add-more' }, icon('plus'), def.more);
      more.addEventListener('click', () => pick());
      stage.append(el('div', { class: 'home-actions' }, more));
    }
    const enough = items.length >= (def.min || 1);
    const action = button({ class: 'btn btn-filled btn-wide', disabled: !enough }, def.options ? def.action(items) : def.action?.(items) || 'Start');
    action.addEventListener('click', () => (def.options ? openOptions() : run({})));
    dock.append(action);
  }
  function move(i, d) { const j = i + d; [items[i], items[j]] = [items[j], items[i]]; kit.haptic('select'); draw(); }

  draw();
  if (incoming?.length) setTimeout(() => add(incoming), 50);
  return { title: tool.title, el: root };
}
const track = () => {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'track'); svg.setAttribute('viewBox', '0 0 184 184'); svg.setAttribute('aria-hidden', 'true');
  for (const cls of ['bg', 'fg']) { const c = document.createElementNS('http://www.w3.org/2000/svg', 'circle'); c.setAttribute('class', cls); c.setAttribute('cx', '92'); c.setAttribute('cy', '92'); c.setAttribute('r', '85'); svg.append(c); }
  return svg;
};
export const ringTrack = track;

// ---------- Result ----------
export function showResult(view, tool, saved, result, titleOverride) {
  const root = view.el;
  const stage = view.stage || el('div'), dock = view.dock || el('div', { class: 'dock' });
  if (!view.stage) root.replaceChildren(header(tool), stage, dock);
  stage.replaceChildren(); dock.replaceChildren(); dock.hidden = false;
  const first = saved[0];
  const open = button({ class: 'btn btn-filled' }, icon('open'), 'Open');
  open.addEventListener('click', () => go('#file/' + encodeURIComponent(first.name)));
  const share = button({ class: 'btn btn-tonal' }, icon('share'), 'Share');
  share.addEventListener('click', () => store.share(saved.map((s) => s.name), tool.title).catch((e) => kit.snack(e.message)));
  const rows = saved.slice(0, 4).map((s) => el('li', {}, button({ class: 'row file-row', onclick: () => go('#file/' + encodeURIComponent(s.name)) }, thumbEl({ name: s.name }), el('span', { class: 'words' }, el('strong', { text: s.name }), el('small', { text: fileLine({ name: s.name, size: s.size }) })), icon('chevron', 'ic trail'))));
  if (saved.length > 4) rows.push(el('li', { class: 'saved', text: 'and ' + (saved.length - 4) + ' more in Files' }));
  stage.append(el('section', { class: 'result', 'aria-live': 'polite' },
    el('div', { class: 'done-mark' }, icon('check')),
    el('h2', { text: titleOverride || result.title }),
    result.big ? el('div', { class: 'big' }, ...bigParts(result.big)) : null,
    result.sub ? el('p', { class: 'sub', text: result.sub }) : null,
    el('span', { class: 'saved' }, icon('check'), 'Saved to your phone, in ' + store.WHERE),
    el('ul', { class: 'out-files' }, rows),
    el('div', { class: 'result-actions' }, open, share)));
  // Do more with this file: the jobs that take what was just made.
  if (saved.length === 1) {
    const next = suggestionsFor(kindsOf([first]), { exclude: [tool.title] }).slice(0, 4);
    if (next.length) {
      stage.append(el('h2', { class: 'more-head', text: 'Do more with this file' }), el('div', { class: 'tiles' }, next.map((t) => tile(t, {
        onClick: async (picked, from) => { try { openTool(picked, [await store.fileOf(first.name)], from); } catch { kit.snack('Couldn’t open that file.'); } },
      }))));
    }
  }
  // Start again sits at the end of the page, not in a fixed dock over the tiles.
  const again = button({ class: 'btn btn-text' }, icon('rotate'), 'Start again');
  again.addEventListener('click', rerender);
  stage.append(el('div', { class: 'again' }, again));
  dock.hidden = true; root.classList.add('no-dock');
  kit.say((titleOverride || result.title) + '. Saved to your phone.');
  window.scrollTo(0, 0);
}
const rerender = () => import('./nav.js').then((n) => n.render({ force: true }));
function bigParts(text) {
  const parts = String(text).split(' → ');
  if (parts.length !== 2) return [text];
  return [parts[0] + ' ', el('span', { class: 'arrow', text: '→' }), ' ' + parts[1]];
}

// ---------- Invoice maker: the app's way in to the site's invoice workspace ----------
function invoiceScreen() {
  const tool = toolByTitle('Invoice maker');
  const start = (title) => () => { kit.haptic('light'); location.href = sitePage(toolByTitle(title)); };
  const main = button({ class: 'btn btn-filled btn-wide' }, icon('invoice'), 'Make an invoice');
  main.addEventListener('click', start('Invoice maker'));
  const other = (title, label, iconName) => button({ class: 'btn btn-tonal btn-wide', onclick: start(title) }, icon(iconName), label);
  const root = el('div', { class: 'screen full g-invoices' }, header(tool),
    el('section', { class: 'tool-hero' }, medal(tool), el('h2', { text: 'Invoices, quotes and receipts' }), el('p', { text: 'Add your logo, your client and the items. Taxes and totals add up for you.' }),
      el('div', { class: 'tool-points' }, ['Your logo', 'Taxes and discounts', 'PDF ready to send'].map((p) => el('span', {}, icon('check'), p)))),
    el('div', { class: 'home-actions' }, el('div', { class: 'choices' }, other('Quote maker', 'Make a quote', 'quote'), other('Receipt maker', 'Make a receipt', 'receipt'))),
    el('p', { class: 'preview-meta', text: 'Your details are kept on this phone for next time. The PDF is saved to ' + store.WHERE + '.' }),
    el('div', { class: 'dock' }, main));
  return { title: tool.title, el: root };
}
