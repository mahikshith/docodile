import * as pdf from './conv-pdf.js';
import { saveAll, readBytes, formatBytes, dropZone } from './files.js';
import { inputBudget, fitFiles, photoSide, MAX_PHOTOS, MAX_MERGE } from './limits.js';
import { fileKind } from './actions.js';
import { jpegOrientation } from './image-meta.js';
import { isHeic, openImage } from './heic.js';
import * as more from './conv-pdf-pages.js';
import { termsFrom } from './redact.js';
import { createStage, segmentSelects, sampleButton } from './stage.js';

const $ = (id) => document.getElementById(id);
let active = null, items = [], pages = [], last = null, generation = 0, onPolish = null;
// The photo tools share one page: pick photos, then make a PDF, Word file or deck.
const PHOTOS = { 'images-to-pdf': 'pdf', 'images-to-docx': 'docx', 'images-to-pptx': 'pptx' };
const MAKE = { pdf: 'Make PDF', docx: 'Make Word file', pptx: 'Make PowerPoint' };
const MULTI = { 'pdf-merge': true, 'images-to-pdf': true, 'images-to-docx': true, 'images-to-pptx': true, 'pdf-interleave': true, 'pdf-letterhead': true, 'pdf-compare': true };
// Tools that need exactly two PDFs, in a set order.
const PAIR = { 'pdf-interleave': ['Fronts', 'Backs'], 'pdf-letterhead': ['Your PDF', 'Letterhead'], 'pdf-compare': ['Old', 'New'] };
const RUN_LABEL = { 'pdf-protect': 'Add password', 'pdf-unlock': 'Unlock PDF', 'pdf-compress': 'Compress PDF', 'pdf-repair': 'Repair PDF', 'pdf-permissions': 'Save with limits', 'pdf-web': 'Optimise for web', 'pdf-sign': 'Sign and save', 'pdf-merge': 'Merge PDFs', 'pdf-split': 'Split PDF', 'pdf-organize': 'Save PDF', 'images-to-pdf': 'Make PDF', 'pdf-to-images': 'Save pages as images', 'pdf-polish': 'Polish the text', 'pdf-watermark': 'Add watermark', 'pdf-numbers': 'Add page numbers', 'pdf-reverse': 'Reverse pages', 'pdf-insert-blank': 'Add blank pages', 'pdf-interleave': 'Mix into one PDF', 'pdf-remove-blank': 'Remove blank pages', 'pdf-crop': 'Crop PDF', 'pdf-straighten': 'Straighten pages', 'pdf-header-footer': 'Add to every page', 'pdf-bates': 'Add Bates numbers', 'pdf-letterhead': 'Add letterhead', 'pdf-nup': 'Lay out pages', 'pdf-booklet': 'Make booklet', 'pdf-page-size': 'Resize pages', 'pdf-details': 'Save details', 'pdf-bookmarks': 'Save bookmarks', 'pdf-labels': 'Save page labels', 'pdf-form': 'Save filled form', 'pdf-flatten': 'Flatten PDF', 'pdf-remove-markup': 'Remove markup', 'pdf-sanitize': 'Make it safe', 'pdf-redact': 'Black out and save', 'pdf-logo': 'Add picture', 'pdf-attach': 'Attach and save', 'pdf-extract-images': 'Save pictures', 'pdf-greyscale': 'Make black and white', 'pdf-stamp': 'Stamp the PDF', 'pdf-halve': 'Cut pages in half', 'pdf-invert': 'Make dark version', 'pdf-compare': 'Compare' };
// A tool with no options runs as soon as the file lands and goes straight to
// Done. A tool with options shows them with good defaults and waits for its
// button, which names the action ("Compress PDF"); see ready() below.
const PHOTO_HINT = 'JPG, PNG, WebP, GIF, BMP or HEIC, as many as you like';
const HINT = { 'images-to-pdf': PHOTO_HINT, 'images-to-docx': PHOTO_HINT, 'images-to-pptx': PHOTO_HINT, 'pdf-merge': 'Two or more PDFs, up to 100 MB each', 'pdf-interleave': 'The fronts PDF first, then the backs', 'pdf-letterhead': 'Your PDF first, then the letterhead PDF', 'pdf-compare': 'The old version first, then the new one' };
// What the status line says while each kind of job runs.
const WORKING = { 'pdf-merge': 'Joining the PDFs', 'pdf-compress': 'Shrinking the photos', 'pdf-split': 'Splitting', 'pdf-to-images': 'Drawing the pages', 'pdf-organize': 'Saving your pages', 'pdf-protect': 'Locking the PDF', 'pdf-unlock': 'Unlocking', 'pdf-repair': 'Rebuilding the PDF', 'pdf-sign': 'Signing', 'pdf-polish': 'Reading the text', 'pdf-compare': 'Comparing the words' };

const stage = createStage($('pdf-stage'), { onStartOver: () => { items = []; pages = []; last = null; render(); }, onPick: () => $('pdf-input').click() });
const syncSegments = segmentSelects($('pdf-options'));
// The commonest jobs offer a small sample file to try first.
const SAMPLE = { 'pdf-merge': 'pdfs', 'pdf-compress': 'pdf', 'pdf-split': 'pdf' };
const samples = Object.fromEntries([...new Set(Object.values(SAMPLE))].map((kind) => [kind, sampleButton(kind, (files) => loadPdf(files))]));
document.querySelector('#pdf-stage .stage-drop').append(...Object.values(samples));
// Status from the engines: "Page 3 of 12" moves the bar to a quarter.
function step(text) {
  const m = /(\d+) of (\d+)/.exec(text);
  stage.working(text + '…', m ? Number(m[1]) / Number(m[2]) : null);
}
const hasOptions = () => [...document.querySelectorAll('#pdf-options [data-for]')].some((f) => !f.hidden);
const ready = () => !MULTI[active.id] && active.id !== 'pdf-organize' && !hasOptions();

export const setPolishHandler = (fn) => { onPolish = fn; };

let away = false;
export function showPdf(tool) {
  if (!tool) { if (active && !away) { away = true; generation++; } return; }
  if (away && ['done', 'error', 'working'].includes(stage.state)) { items = []; pages = []; last = null; stage.empty(); }
  away = false;
  if (active?.id !== tool.id) { items = []; pages = []; last = null; attachments = []; inside = []; $('pdf-error').hidden = true; $('pdf-previews').hidden = true; stage.empty(); }
  active = tool;
  $('pdf-title').textContent = tool.title;
  $('pdf-description').textContent = tool.description;
  $('pdf-hint').textContent = HINT[tool.id] || 'One PDF, up to 100 MB';
  for (const [kind, b] of Object.entries(samples)) b.hidden = SAMPLE[tool.id] !== kind;
  document.querySelector('#pdf-stage .drop-or').textContent = MULTI[tool.id] ? 'or drop them here' : 'or drop it here';
  $('pdf-input').multiple = !!MULTI[tool.id];
  $('pdf-input').accept = PHOTOS[tool.id] ? 'image/jpeg,image/png,image/webp,image/gif,image/bmp,.heic,.heif' : '.pdf,application/pdf';
  // Phones get a camera button; each shot is added to the list.
  $('pdf-camera').hidden = !PHOTOS[tool.id] || !matchMedia('(pointer: coarse)').matches;
  if (PHOTOS[tool.id]) $('pdf-make').value = PHOTOS[tool.id];
  fields();
  render();
}

// Which options show depends on the tool and, for photos, on what gets made.
function fields() {
  const make = PHOTOS[active.id] ? $('pdf-make').value : null;
  for (const field of document.querySelectorAll('#pdf-options [data-for]')) field.hidden = !field.dataset.for.split(' ').includes(active.id) || (!!field.dataset.make && field.dataset.make !== make) || (!!field.dataset.split && !field.dataset.split.split(' ').includes($('pdf-split-how').value)) || (field.id === 'pdf-stamp-own' && $('pdf-stamp-word').value !== '');
  $('pdf-ranges').placeholder = $('pdf-split-how').value === 'ranges' ? 'e.g. 1-3, 4-10 · one file for each' : 'e.g. 1-3, 5 · leave empty for every page';
  $('pdf-options').hidden = ![...document.querySelectorAll('#pdf-options [data-for]')].some((f) => !f.hidden);
  $('pdf-run').textContent = make ? MAKE[make] : RUN_LABEL[active.id];
  syncSegments();
}

function render() {
  const multi = MULTI[active?.id];
  const pair = PAIR[active?.id];
  $('pdf-pick').textContent = active?.action || 'Choose a PDF';
  const remove = (i) => () => { items.splice(i, 1); if (!items.length) pages = []; render(); };
  stage.files(active?.id === 'pdf-organize' ? [] : items.map((item, i) => ({
    file: item.file, label: pair?.[i],
    detail: (item.pages ? item.pages + (item.pages === 1 ? ' page · ' : ' pages · ') : '') + formatBytes(item.file.size),
    onUp: multi && !pair && i > 0 ? () => move(i, -1) : null,
    onDown: multi && !pair && i < items.length - 1 ? () => move(i, 1) : null,
    onRemove: remove(i),
  })), multi ? { onAdd: () => $('pdf-input').click(), addLabel: pair && items.length === 1 ? 'Add the ' + pair[1].toLowerCase() + ' PDF' : PHOTOS[active.id] ? 'Add more photos' : 'Add more PDFs' } : {});
  $('pdf-pages').hidden = active?.id !== 'pdf-organize' || !pages.length;
  $('pdf-run').disabled = !items.length || (active?.id === 'pdf-merge' && items.length < 2) || (PAIR[active?.id] && items.length !== 2) || (active?.id === 'pdf-organize' && !pages.some((p) => !p.deleted));
  // Working, Done and Error stay until the job ends or the person moves on.
  if (['empty', 'loaded'].includes(stage.state)) { if (items.length) stage.loaded(); else stage.empty(); }
}

function move(i, step) {
  const j = i + step;
  if (j < 0 || j >= items.length) return;
  [items[i], items[j]] = [items[j], items[i]];
  render();
}

export async function loadPdf(list) {
  const version = ++generation;
  $('pdf-error').hidden = true; $('pdf-previews').hidden = true; last = null;
  // A new file after a finished job starts a new job.
  if (['done', 'error'].includes(stage.state)) { items = []; pages = []; }
  if (!['empty', 'loaded'].includes(stage.state)) stage.loaded();
  const images = !!PHOTOS[active.id];
  const accepted = list.filter((file) => images ? fileKind(file) === 'image' : /\.pdf$/i.test(file.name) || file.type === 'application/pdf');
  if (accepted.length < list.length) showError(images ? 'Only images can go in. Skipped the rest.' : 'Only PDF files work here. Skipped the rest.');
  if (!accepted.length) { if (stage.state === 'loaded' && items.length) return; items = []; render(); {  $('pdf-error').hidden = true; stage.error(images ? 'That isn’t a picture this tool can read.' : 'That isn’t a PDF.', { tip: images ? 'Pick JPG, PNG, WebP, GIF, BMP or HEIC photos.' : 'Pick a file that ends in .pdf. To turn another file into a PDF, use Convert.' }); } return; }
  // Too much at once kills the tab, so the pile is trimmed here, with a reason.
  const multi = !!MULTI[active.id] && !PAIR[active.id];
  const fit = fitFiles(accepted.map((f) => f.size), images
    ? { have: items.length, max: MAX_PHOTOS, noun: 'photos' }
    : { have: multi ? items.length : 0, haveBytes: multi ? items.reduce((sum, i) => sum + i.file.size, 0) : 0, max: multi ? MAX_MERGE : Infinity, budget: inputBudget(), noun: 'PDFs' });
  if (fit.note) showError(fit.note);
  if (PAIR[active.id] && accepted.length > 2) showError('This takes two PDFs: ' + PAIR[active.id].join(', then ').toLowerCase() + '. Only the first two were used.');
  const added = [];
  for (const file of accepted.slice(0, PAIR[active.id] ? 2 : fit.take)) {
    if (file.size > 100_000_000) { showError(file.name + ' is over 100 MB.'); continue; }
    // Photos are read one at a time when the file is made, not all up front.
    const item = images ? { file } : { file, bytes: await readBytes(file) };
    if (!images && !['pdf-unlock', 'pdf-repair'].includes(active.id)) { try { item.pages = await pdf.pageCount(item.bytes); } catch (error) { showError(file.name + ': ' + error.message); continue; } }
    added.push(item);
  }
  if (version !== generation) return;
  items = MULTI[active.id] ? items.concat(added) : added.slice(0, 1);
  if (PAIR[active.id]) items = items.slice(-2);
  if (images && items.length > MAX_PHOTOS) items = items.slice(0, MAX_PHOTOS);
  if (!items.length && !$('pdf-error').hidden) { const why = $('pdf-error').textContent; $('pdf-error').hidden = true; stage.error(why, { tip: 'If it won’t open anywhere, try Repair a PDF. If it has a password, remove it first.' }); return; }
  if (active.id === 'pdf-details' && items[0]) fillDetails(items[0].bytes);
  if (active.id === 'pdf-form' && items[0]) await drawForm(items[0].bytes);
  if (active.id === 'pdf-bookmarks' && items[0]) await loadMarks(items[0].bytes, version);
  if (active.id === 'pdf-labels' && items[0]) await loadLabels(items[0].bytes, version);
  if (active.id === 'pdf-attach' && items[0]) await loadAttachments(items[0].bytes, version);
  if (active.id === 'pdf-organize' && items[0]) await thumbnails(items[0].bytes, version);
  if (active.id === 'pdf-sign' && items[0]) { $('sign-page').replaceChildren(...Array.from({ length: items[0].pages }, (_, i) => new Option('Page ' + (i + 1), i))); $('sign-page').value = items[0].pages - 1; await signPreview(); }
  render();
  if (items.length && ready()) run();
}

async function thumbnails(bytes, version) {
  $('pdf-pages').replaceChildren();
  pages = [];
  try {
    const { images } = await pdf.renderPages(bytes, { scale: 0.35, type: 'image/png', onPage: (n, total) => { $('pdf-pages').dataset.loading = 'Loading page ' + n + ' of ' + total + '…'; } });
    if (version !== generation) return;
    pages = images.map((image) => ({ index: image.page - 1, url: URL.createObjectURL(image.blob), rotation: 0, deleted: false }));
    drawPages();
  } catch (error) { showError(error.message); }
}

function drawPages() {
  $('pdf-pages').replaceChildren(...pages.map((page, i) => {
    const card = document.createElement('figure'); card.className = 'page-card' + (page.deleted ? ' deleted' : '');
    const img = document.createElement('img'); img.src = page.url; img.alt = 'Page ' + (page.index + 1); img.style.transform = 'rotate(' + page.rotation + 'deg)';
    const caption = document.createElement('figcaption'); caption.textContent = page.index + 1;
    const controls = document.createElement('div'); controls.className = 'page-controls';
    for (const [label, text, fn] of [
      ['Move left', '←', () => { if (i > 0) { [pages[i - 1], pages[i]] = [pages[i], pages[i - 1]]; drawPages(); } }],
      ['Rotate', '↻', () => { page.rotation = (page.rotation + 90) % 360; drawPages(); }],
      [page.deleted ? 'Put back' : 'Delete', page.deleted ? '↺' : '×', () => { page.deleted = !page.deleted; drawPages(); }],
      ['Move right', '→', () => { if (i < pages.length - 1) { [pages[i + 1], pages[i]] = [pages[i], pages[i + 1]]; drawPages(); } }],
    ]) { const b = document.createElement('button'); b.className = 'icon-button small'; b.textContent = text; b.setAttribute('aria-label', label + ', page ' + (page.index + 1)); b.addEventListener('click', fn); controls.append(b); }
    card.append(img, caption, controls);
    return card;
  }));
  render();
}

// What to try when a job fails, in a sentence.
function tipFor(tool) {
  if (tool === 'pdf-unlock') return 'Check the password and type it again. It is case-sensitive.';
  if (PHOTOS[tool]) return 'Try fewer photos, or set Photo size to Smaller.';
  if (tool === 'pdf-protect') return 'Type the same password in both boxes, at least four characters.';
  return 'Change a setting and try again, or check the PDF opens in your reader.';
}

function showError(message) { $('pdf-error').textContent = message; $('pdf-error').hidden = false; }

// `side` is the longest side to keep, in pixels; 0 leaves the picture as it is.
async function imageBytes(file, side = 0) {
  // Trust the bytes, not the name: a JPEG saved as .png is common.
  const bytes = await readBytes(file);
  const jpeg = bytes[0] === 0xff && bytes[1] === 0xd8;
  // A phone photo stored sideways with a "rotate me" tag would land sideways
  // in the PDF, Word file or deck, so those are redrawn upright.
  const upright = !jpeg || jpegOrientation(bytes) === 1;
  const sniffed = jpeg ? 'image/jpeg' : bytes[0] === 0x89 && bytes[1] === 0x50 ? 'image/png' : null;
  if (sniffed && upright && !side) return { bytes, type: sniffed };
  const heic = isHeic(file);
  const bitmap = await openImage(file);
  const scale = side ? Math.min(1, side / Math.max(bitmap.width, bitmap.height)) : 1;
  if (sniffed && upright && scale === 1) { bitmap.close(); return { bytes, type: sniffed }; }
  const canvas = document.createElement('canvas'); canvas.width = Math.max(1, Math.round(bitmap.width * scale)); canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const c = canvas.getContext('2d');
  // A shrunk photo is saved as JPG (small); see-through parts go white.
  const type = jpeg || heic || scale < 1 ? 'image/jpeg' : 'image/png';
  if (type === 'image/jpeg') { c.fillStyle = '#fff'; c.fillRect(0, 0, canvas.width, canvas.height); }
  c.imageSmoothingQuality = 'high';
  c.drawImage(bitmap, 0, 0, canvas.width, canvas.height); bitmap.close();
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, type, scale < 1 ? 0.85 : 0.92));
  canvas.width = canvas.height = 0;
  return { bytes: new Uint8Array(await blob.arrayBuffer()), type, shrunk: scale < 1 };
}

async function run() {
  if (!items.length) return;
  const version = ++generation, tool = active.id, source = items[0];
  $('pdf-error').hidden = true; $('pdf-compare').hidden = true; $('pdf-previews').hidden = true;
  stage.working((WORKING[tool] || 'Working') + '…', null, () => { generation++; stage.loaded(); });
  const base = source.file.name.replace(/\.[^.]+$/, '');
  const asPdf = (bytes, name) => [{ blob: new Blob([bytes], { type: 'application/pdf' }), name }];
  try {
    let outputs, summary;
    if (tool === 'pdf-merge') {
      let merged = await pdf.merge(items.map((i) => i.bytes));
      // One bookmark per file, so the joined PDF is easy to find your way around.
      if ($('pdf-merge-marks').checked) { let at = 0; merged = await more.writeOutline(merged, items.map((i) => { const mark = { title: i.file.name.replace(/\.pdf$/i, ''), page: at, level: 1 }; at += i.pages; return mark; })); }
      outputs = asPdf(merged, 'merged.pdf'); summary = 'Merged ' + items.length + ' PDFs';
    }
    else if (tool === 'pdf-split' && $('pdf-split-how').value !== 'pick') {
      const how = $('pdf-split-how').value, wide = String(source.pages).length;
      const span = (part) => part.from === part.to ? 'page-' + String(part.from).padStart(wide, '0') : 'pages-' + String(part.from).padStart(wide, '0') + '-' + String(part.to).padStart(wide, '0');
      let parts;
      if (how === 'ranges') parts = await more.splitGroups(source.bytes, more.rangeGroups($('pdf-ranges').value, source.pages));
      else if (how === 'chunks') parts = await more.splitChunks(source.bytes, $('pdf-split-n').value);
      else if (how === 'size') parts = await more.splitBySize(source.bytes, Number($('pdf-split-mb').value) * 1_000_000, (n, total) => { step('Page ' + n + ' of ' + total); });
      else if (how === 'marks') parts = await more.splitAtBookmarks(source.bytes);
      else parts = await more.splitOddEven(source.bytes);
      const clean = (title) => title.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
      outputs = parts.map((part, i) => ({ blob: new Blob([part.bytes], { type: 'application/pdf' }), name: base + '-' + (part.name || (part.title ? String(i + 1).padStart(2, '0') + '-' + (clean(part.title) || 'part') : span(part))) + '.pdf' }));
      const over = parts.filter((part) => part.over).length;
      summary = 'Split into ' + outputs.length + (outputs.length === 1 ? ' file' : ' files') + (over ? ' · ' + over + (over === 1 ? ' page is' : ' pages are') + ' bigger than the limit on their own. Compress the PDF first' : '');
    }
    else if (tool === 'pdf-stamp') {
      const word = $('pdf-stamp-word').value || $('pdf-stamp-text').value;
      const today = new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
      const made = await more.rubberStamp(source.bytes, word, { sub: $('pdf-stamp-date').checked ? today : '', colour: $('pdf-stamp-colour').value, position: $('pdf-stamp-pos').value, pages: $('pdf-stamp-pages').value, scale: Number($('pdf-stamp-size').value) });
      outputs = asPdf(made.bytes, base + '-stamped.pdf'); summary = 'Stamped ' + made.pages + (made.pages === 1 ? ' page' : ' pages');
    }
    else if (tool === 'pdf-halve') {
      outputs = asPdf(await more.halvePages(source.bytes, { direction: $('pdf-halve-way').value, rightFirst: $('pdf-halve-rtl').checked }), base + '-halves.pdf');
      summary = source.pages + (source.pages === 1 ? ' page' : ' pages') + ' became ' + source.pages * 2;
    }
    else if (tool === 'pdf-invert') {
      const scale = 2, look = $('pdf-invert-look').value;
      const filter = look === 'negative' ? 'invert(1)' : look === 'sepia' ? 'sepia(0.55) brightness(0.97)' : 'invert(1) hue-rotate(180deg)';
      const { images } = await pdf.renderPages(source.bytes, { scale, type: 'image/jpeg', onPage: (n, total) => { step('Page ' + n + ' of ' + total); } });
      const pictures = [];
      for (const image of images) {
        const bitmap = await createImageBitmap(image.blob);
        const canvas = new OffscreenCanvas(bitmap.width, bitmap.height), ctx = canvas.getContext('2d');
        ctx.filter = filter; ctx.drawImage(bitmap, 0, 0);
        const jpeg = new Uint8Array(await (await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.85 })).arrayBuffer());
        pictures.push({ bytes: jpeg, type: 'image/jpeg', width: bitmap.width / scale, height: bitmap.height / scale });
        bitmap.close();
      }
      outputs = asPdf(await more.picturesToPdf(pictures), base + (look === 'sepia' ? '-warm.pdf' : '-dark.pdf')); summary = 'Made ' + pictures.length + (pictures.length === 1 ? ' page' : ' pages') + (look === 'sepia' ? ' warm' : ' dark');
    }
    else if (tool === 'pdf-split') {
      const ranges = $('pdf-ranges').value.trim();
      if (ranges) { const picked = pdf.parseRanges(ranges, source.pages); outputs = asPdf(await pdf.pickPages(source.bytes, picked), base + '-pages.pdf'); summary = 'Saved ' + picked.length + (picked.length === 1 ? ' page' : ' pages'); }
      else { outputs = (await pdf.splitEvery(source.bytes)).map((bytes, i) => ({ blob: new Blob([bytes], { type: 'application/pdf' }), name: base + '-page-' + String(i + 1).padStart(String(source.pages).length, '0') + '.pdf' })); summary = 'Split into ' + outputs.length + (outputs.length === 1 ? ' file' : ' files'); }
    } else if (tool === 'pdf-organize') {
      const kept = pages.filter((p) => !p.deleted);
      outputs = asPdf(await pdf.pickPages(source.bytes, kept.map((p) => p.index), Object.fromEntries(kept.map((p) => [p.index, p.rotation]))), base + '-edited.pdf');
      summary = 'Saved ' + kept.length + (kept.length === 1 ? ' page' : ' pages');
    } else if (PHOTOS[tool]) {
      const make = $('pdf-make').value, name = items.length === 1 ? base : 'photos';
      const total = items.reduce((sum, i) => sum + i.file.size, 0), side = photoSide($('pdf-photo-size').value, total);
      if (!side && total > inputBudget()) throw new Error('These photos add up to ' + formatBytes(total) + ', too much to keep at full size. Set Photo size to Best fit or Smaller.');
      const images = [];
      for (const [n, item] of items.entries()) { step('Photo ' + (n + 1) + ' of ' + items.length); images.push(await imageBytes(item.file, side)); }
      const shrunk = images.filter((i) => i.shrunk).length;
      if (make === 'pdf') { outputs = asPdf(await pdf.imagesToPdf(images, { size: $('pdf-size').value, margin: Number($('pdf-margin').value) }), name + '.pdf'); summary = 'Made a ' + images.length + '-page PDF'; }
      else {
        const { photosToDocx, photosToPptx } = await import('./photos.js');
        const bytes = make === 'docx' ? await photosToDocx(images) : await photosToPptx(images, { shape: $('pdf-slide').value });
        const type = make === 'docx' ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' : 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
        outputs = [{ blob: new Blob([bytes], { type }), name: name + '.' + make }];
        summary = make === 'docx' ? 'Made a ' + images.length + '-page Word file' : 'Made ' + images.length + (images.length === 1 ? ' slide' : ' slides');
      }
      if (shrunk) summary += ' · ' + (shrunk === images.length ? 'photos' : shrunk + ' big photos') + ' shrunk to ' + side + ' px';
    } else if (tool === 'pdf-to-images') {
      const type = $('pdf-image-type').value, ext = type === 'image/png' ? 'png' : 'jpg';
      const { images } = await pdf.renderPages(source.bytes, { type, scale: Number($('pdf-image-scale').value), onPage: (n, total) => { step('Page ' + n + ' of ' + total); } });
      outputs = images.map((image) => ({ blob: image.blob, name: base + '-page-' + String(image.page).padStart(String(images.length).length, '0') + '.' + ext }));
      summary = 'Saved ' + outputs.length + (outputs.length === 1 ? ' image' : ' images');
    } else if (tool === 'pdf-watermark') {
      const text = $('pdf-wm-text').value.trim();
      if (!text) throw new Error('Type the watermark text first.');
      outputs = asPdf(await pdf.watermark(source.bytes, text, { opacity: Number($('pdf-wm-opacity').value) / 100 }), base + '-watermarked.pdf'); summary = 'Watermark added';
    } else if (tool === 'pdf-numbers') {
      outputs = asPdf(await pdf.pageNumbers(source.bytes, { position: $('pdf-num-pos').value, format: $('pdf-num-format').value }), base + '-numbered.pdf'); summary = 'Page numbers added';
    } else if (tool === 'pdf-reverse') { outputs = asPdf(await more.reversePages(source.bytes), base + '-reversed.pdf'); summary = 'Reversed ' + source.pages + (source.pages === 1 ? ' page' : ' pages');
    } else if (tool === 'pdf-insert-blank') {
      const after = $('pdf-blank-after').value.split(/[,\s]+/).filter(Boolean).map(Number);
      if (!after.length || after.some((n) => !Number.isInteger(n))) throw new Error('Type page numbers, like 0, 3, 5.');
      if (after.some((n) => n > source.pages)) throw new Error('This PDF has ' + source.pages + (source.pages === 1 ? ' page' : ' pages') + '. Use numbers from 0 to ' + source.pages + '.');
      outputs = asPdf(await more.insertBlankPages(source.bytes, after), base + '-with-blanks.pdf'); summary = 'Added ' + new Set(after).size + ' blank ' + (new Set(after).size === 1 ? 'page' : 'pages');
    } else if (tool === 'pdf-interleave') { outputs = asPdf(await more.interleave(items[0].bytes, items[1].bytes, { reverseBacks: $('pdf-mix-reverse').checked }), base + '-double-sided.pdf'); summary = 'Mixed ' + (items[0].pages + items[1].pages) + ' pages';
    } else if (tool === 'pdf-remove-blank') {
      const blank = await findBlankPages(source.bytes, (n, total) => { step('Checking page ' + n + ' of ' + total); });
      if (!blank.length) throw new Error('No blank pages found. Nothing to remove.');
      if (blank.length === source.pages) throw new Error(source.pages === 1 ? 'This one page looks blank, so there’s nothing to keep.' : 'Every page looks blank, so nothing was removed.');
      const keep = Array.from({ length: source.pages }, (_, i) => i).filter((i) => !blank.includes(i));
      outputs = asPdf(await pdf.pickPages(source.bytes, keep), base + '-no-blanks.pdf'); summary = 'Removed ' + blank.length + ' blank ' + (blank.length === 1 ? 'page' : 'pages') + ' (' + blank.map((i) => i + 1).join(', ') + ')';
    } else if (tool === 'pdf-straighten') {
      let angles;
      if ($('pdf-tilt-mode').value === 'set') angles = Array(source.pages).fill(Number($('pdf-tilt-deg').value) || 0);
      else angles = await findTilts(source.bytes, (n, total) => { step('Measuring page ' + n + ' of ' + total); });
      const { bytes, turned } = await more.straightenPages(source.bytes, angles);
      if (!turned) throw new Error('Every page already looks straight.');
      outputs = asPdf(bytes, base + '-straight.pdf');
      summary = 'Straightened ' + turned + (turned === 1 ? ' page' : ' pages') + (turned < source.pages ? '. The rest were already level' : '');
    } else if (tool === 'pdf-crop') {
      const mm = Number($('pdf-crop-mm').value), sides = $('pdf-crop-sides').value;
      outputs = asPdf(await more.cropMargins(source.bytes, { top: sides === 'lr' ? 0 : mm, bottom: sides === 'lr' ? 0 : mm, left: sides === 'tb' ? 0 : mm, right: sides === 'tb' ? 0 : mm }), base + '-cropped.pdf'); summary = 'Trimmed ' + mm + ' mm';
    } else if (tool === 'pdf-header-footer') { outputs = asPdf(await more.headerFooter(source.bytes, $('pdf-hf-text').value, { position: $('pdf-hf-pos').value, name: source.file.name, skipFirst: $('pdf-hf-skip').checked }), base + '-stamped.pdf'); summary = 'Added to every page';
    } else if (tool === 'pdf-bates') {
      const prefix = $('pdf-bates-prefix').value.trim(), start = Number($('pdf-bates-start').value) || 0;
      outputs = asPdf(await more.batesNumbers(source.bytes, { prefix, start, position: $('pdf-bates-pos').value }), base + '-bates.pdf'); summary = prefix + String(start).padStart(6, '0') + ' to ' + prefix + String(start + source.pages - 1).padStart(6, '0');
    } else if (tool === 'pdf-letterhead') { outputs = asPdf(await more.overlay(items[0].bytes, items[1].bytes, { over: $('pdf-lh-over').checked }), base + '-letterhead.pdf'); summary = 'Letterhead added to ' + items[0].pages + (items[0].pages === 1 ? ' page' : ' pages');
    } else if (tool === 'pdf-nup') { const per = Number($('pdf-nup-per').value); outputs = asPdf(await more.pagesPerSheet(source.bytes, { per, sheet: $('pdf-sheet').value }), base + '-' + per + '-up.pdf'); summary = per + ' pages per sheet, ' + Math.ceil(source.pages / per) + (Math.ceil(source.pages / per) === 1 ? ' sheet' : ' sheets');
    } else if (tool === 'pdf-booklet') { outputs = asPdf(await more.booklet(source.bytes, { sheet: $('pdf-sheet').value }), base + '-booklet.pdf'); summary = 'Booklet ready. Print double-sided, flip on the short edge, then fold';
    } else if (tool === 'pdf-page-size') { outputs = asPdf(await more.fitPageSize(source.bytes, { sheet: $('pdf-sheet').value }), base + '-' + $('pdf-sheet').value + '.pdf'); summary = 'Every page is now ' + ($('pdf-sheet').value === 'a4' ? 'A4' : 'US Letter');
    } else if (tool === 'pdf-details') { outputs = asPdf(await more.setDetails(source.bytes, { title: $('pdf-meta-title').value, author: $('pdf-meta-author').value, subject: $('pdf-meta-subject').value, keywords: $('pdf-meta-keywords').value }), source.file.name); summary = 'Details saved';
    } else if (tool === 'pdf-labels') {
      outputs = asPdf(await more.writeLabels(source.bytes, labels), base + '-labelled.pdf');
      const tidy = more.tidyLabels(labels, source.pages);
      summary = tidy.length === 1 && tidy[0].style === 'D' && !tidy[0].prefix && tidy[0].first === 1 ? 'Labels removed; pages read 1, 2, 3' : 'Pages now read ' + labelSample(source.pages);
    } else if (tool === 'pdf-bookmarks') {
      const list = marks.filter((m) => m.title.trim());
      if ($('pdf-marks-toc').checked) { outputs = asPdf(await more.contentsPage(source.bytes, list), base + '-contents.pdf'); summary = 'Contents page and ' + list.length + (list.length === 1 ? ' bookmark' : ' bookmarks') + ' added'; }
      else { outputs = asPdf(await more.writeOutline(source.bytes, list), base + '-bookmarks.pdf'); summary = list.length ? 'Saved ' + list.length + (list.length === 1 ? ' bookmark' : ' bookmarks') : 'Bookmarks removed'; }
    } else if (tool === 'pdf-form') {
      const values = {};
      for (const input of document.querySelectorAll('#pdf-form-fields [data-field]')) values[input.dataset.field] = input.type === 'checkbox' ? input.checked : input.value;
      if (!Object.keys(values).length) throw new Error('This PDF has no form fields to fill.');
      outputs = asPdf(await more.fillForm(source.bytes, values, { flatten: $('pdf-form-flatten').checked }), base + '-filled.pdf'); summary = $('pdf-form-flatten').checked ? 'Form filled and flattened' : 'Form filled. It can still be edited';
    } else if (tool === 'pdf-flatten') { outputs = asPdf(await more.flattenForm(source.bytes), base + '-flat.pdf'); summary = 'Form flattened';
    } else if (tool === 'pdf-remove-markup') {
      const result = await more.removeMarkup(source.bytes, { keepLinks: $('pdf-keep-links').checked });
      if (!result.removed) throw new Error('No comments, highlights or drawings found.');
      outputs = asPdf(result.bytes, base + '-clean.pdf'); summary = 'Removed ' + result.removed + (result.removed === 1 ? ' mark' : ' marks');
    } else if (tool === 'pdf-logo') {
      if (!logo) throw new Error('Choose the picture to put on the pages.');
      const where = $('pdf-logo-pages').value;
      outputs = asPdf(await more.stampImage(source.bytes, logo, { position: $('pdf-logo-pos').value, width: Number($('pdf-logo-size').value), opacity: Number($('pdf-logo-opacity').value) / 100, pages: where }), base + '-stamped.pdf');
      summary = where === 'all' ? 'Picture added to every page' : 'Picture added to the ' + where + ' page';
    } else if (tool === 'pdf-attach') {
      if (!attachments.length) throw new Error('Add the files to tuck inside first.');
      outputs = asPdf(await more.addAttachments(source.bytes, attachments), base + '-with-files.pdf');
      summary = 'Attached ' + attachments.length + (attachments.length === 1 ? ' file' : ' files') + '. Open the attachments panel in your PDF reader to see them';
      inside = inside.concat(attachments); attachments = []; drawAttachments();
    } else if (tool === 'pdf-redact') {
      const options = { terms: termsFrom($('pdf-redact-terms').value), emails: $('pdf-redact-emails').checked, phones: $('pdf-redact-phones').checked, numbers: $('pdf-redact-numbers').checked };
      if (!options.terms.length && !options.emails && !options.phones && !options.numbers) throw new Error('Type the words to hide, or tick what to look for.');
      const { redact } = await import('./redact.js');
      const result = await redact(source.bytes, options, { onPage: (n, total) => { step('Checking page ' + n + ' of ' + total); } });
      if (!result.found) throw new Error('Nothing matched, so nothing was hidden. Scanned pages need Make PDF searchable first.');
      outputs = asPdf(result.bytes, base + '-redacted.pdf');
      summary = 'Blacked out ' + result.found + (result.found === 1 ? ' match' : ' matches') + ' on ' + (result.pages.length === 1 ? 'page ' : 'pages ') + result.pages.join(', ');
      drawPreviews(result.previews, 'Those pages are now pictures, so the hidden words can’t be copied or searched.');
    } else if (tool === 'pdf-sanitize') {
      const { bytes, found } = await more.sanitize(source.bytes, { links: $('pdf-strip-links').checked, details: $('pdf-strip-details').checked });
      const parts = [found.scripts && found.scripts + (found.scripts === 1 ? ' script or action' : ' scripts and actions'), found.files && found.files + (found.files === 1 ? ' attachment' : ' attachments'), found.links && found.links + (found.links === 1 ? ' link' : ' links'), found.details && 'the details'].filter(Boolean);
      outputs = asPdf(bytes, base + '-safe.pdf'); summary = parts.length ? 'Removed ' + parts.join(', ') : 'Nothing risky found. Saved a clean copy anyway';
    } else if (tool === 'pdf-extract-images') {
      const { images, skipped } = await more.extractImages(source.bytes);
      if (!images.length) throw new Error(skipped ? 'This PDF’s pictures are stored in a way that can’t be pulled out. Try PDF to images instead.' : 'No pictures found in this PDF.');
      outputs = images.map((image) => ({ blob: new Blob([image.bytes], { type: image.type }), name: base + '-' + image.name }));
      summary = 'Saved ' + images.length + (images.length === 1 ? ' picture' : ' pictures') + (skipped ? ' (' + skipped + ' couldn’t be pulled out)' : '');
    } else if (tool === 'pdf-greyscale') {
      const scale = 2;
      const { images } = await pdf.renderPages(source.bytes, { scale, type: 'image/jpeg', onPage: (n, total) => { step('Page ' + n + ' of ' + total); } });
      const pictures = [];
      for (const image of images) {
        const bitmap = await createImageBitmap(image.blob);
        const canvas = new OffscreenCanvas(bitmap.width, bitmap.height), ctx = canvas.getContext('2d');
        ctx.filter = 'grayscale(1)'; ctx.drawImage(bitmap, 0, 0);
        const jpeg = new Uint8Array(await (await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.85 })).arrayBuffer());
        pictures.push({ bytes: jpeg, type: 'image/jpeg', width: bitmap.width / scale, height: bitmap.height / scale });
      }
      outputs = asPdf(await more.picturesToPdf(pictures), base + '-black-and-white.pdf'); summary = 'Made ' + pictures.length + (pictures.length === 1 ? ' page' : ' pages') + ' black and white';
    } else if (tool === 'pdf-compare') {
      const read = async (item, label) => (await pdf.textPages(item.bytes, (n, total) => { step(label + ' page ' + n + ' of ' + total); })).map((p) => p.items.map((i) => i.str).join(' '));
      const result = more.comparePages(await read(items[0], 'Old'), await read(items[1], 'New'));
      if (version !== generation) return;
      drawCompare(result);
      stage.loaded();
      return;
    } else if (tool === 'pdf-protect') {
      const more = await import('./conv-pdf-more.js');
      if ($('pdf-pass').value !== $('pdf-pass2').value) throw new Error('The two passwords don’t match.');
      outputs = asPdf(await more.protect(source.bytes, $('pdf-pass').value, { allowPrint: $('pdf-allow-print').checked, allowCopy: $('pdf-allow-copy').checked }), base + '-protected.pdf');
      summary = 'Password added (AES-256). Keep it somewhere safe: it can’t be recovered';
    } else if (tool === 'pdf-unlock') {
      const more = await import('./conv-pdf-more.js');
      if (!more.isEncrypted(source.bytes)) throw new Error('This PDF has no password to remove.');
      outputs = asPdf(await more.unlock(source.bytes, $('pdf-unlock-pass').value), base + '-unlocked.pdf'); summary = 'Password removed';
    } else if (tool === 'pdf-permissions') {
      const more = await import('./conv-pdf-more.js');
      const allowed = { allowPrint: $('pdf-allow-print').checked, allowCopy: $('pdf-allow-copy').checked, allowEdit: $('pdf-allow-edit').checked };
      outputs = asPdf(await more.restrict(source.bytes, allowed), base + '-limited.pdf');
      summary = 'Opens for anyone. ' + ['printing', 'copying', 'changes'].filter((_, i) => !Object.values(allowed)[i]).join(', ').replace(/^./, (c) => c.toUpperCase()) + ' blocked in readers that respect it';
    } else if (tool === 'pdf-web') {
      const more = await import('./conv-pdf-more.js');
      outputs = asPdf(await more.linearize(source.bytes), base + '-web.pdf'); summary = 'Optimised for fast web view: the first page shows while the rest loads';
    } else if (tool === 'pdf-repair') {
      const more = await import('./conv-pdf-more.js');
      outputs = asPdf(await more.repair(source.bytes), base + '-repaired.pdf'); summary = 'Rebuilt the PDF’s structure';
    } else if (tool === 'pdf-compress') {
      const more = await import('./conv-pdf-more.js');
      const result = await more.compress(source.bytes, $('pdf-level').value, (n, total) => { step('Image ' + n + ' of ' + total); });
      outputs = asPdf(result.bytes, base + '-compressed.pdf');
      const saved = Math.round((1 - result.after / result.before) * 100);
      summary = saved > 0 ? formatBytes(result.before) + ' → ' + formatBytes(result.after) + ', ' + saved + '% smaller' + (result.images ? ' (' + result.images + (result.images === 1 ? ' photo' : ' photos') + ' shrunk)' : '') : 'Already as small as it gets without hurting quality. You get the original back';
    } else if (tool === 'pdf-sign') {
      const more = await import('./conv-pdf-more.js');
      if (!signed) throw new Error('Draw your signature first.');
      if (!placed) throw new Error('Click the page where the signature should go.');
      const png = new Uint8Array(await (await new Promise((r) => trimmed().toBlob(r, 'image/png'))).arrayBuffer());
      outputs = asPdf(await more.sign(source.bytes, png, { page: Number($('sign-page').value), x: placed.x, y: placed.y, width: Number($('sign-size').value) / 100 }), base + '-signed.pdf');
      summary = 'Signed on page ' + (Number($('sign-page').value) + 1);
    } else if (tool === 'pdf-polish') {
      const { extractText } = await import('./convert.js');
      const text = await extractText(source.file, (text) => { step(text); });
      if (version !== generation) return;
      stage.loaded();
      onPolish?.(text, base + '.txt');
      return;
    }
    if (version !== generation) return;
    last = await saveAll(outputs, base + '-pages.zip');
    stage.done({ name: last.name, blob: last.blob, headline: summary + (tool === 'pdf-compress' ? '' : ' · ' + formatBytes(last.blob.size)) + (outputs.length > 1 ? ' · ' + outputs.length + ' files in one ZIP' : ''), adjust: hasOptions() });
  } catch (error) { if (version === generation) stage.error(error?.message || String(error) || 'Something went wrong.', { tip: tipFor(tool), retry: { label: 'Back to your file' } }); }
  finally { if (version === generation) { fields(); render(); } }
}

$('pdf-pick').addEventListener('click', () => $('pdf-input').click());
$('pdf-input').addEventListener('change', () => { const list = [...$('pdf-input').files]; $('pdf-input').value = ''; if (list.length) loadPdf(list); });
$('pdf-camera').addEventListener('click', () => $('pdf-camera-input').click());
$('pdf-camera-input').addEventListener('change', () => { const list = [...$('pdf-camera-input').files]; $('pdf-camera-input').value = ''; if (list.length) loadPdf(list); });
$('pdf-make').addEventListener('change', () => { fields(); render(); });
for (const id of ['pdf-split-how', 'pdf-stamp-word']) $(id).addEventListener('change', () => { if (active) fields(); });
$('pdf-run').addEventListener('click', run);
dropZone($('pdf-view'), loadPdf);



// ---------- Compare ----------

function drawCompare(result) {
  const changed = result.filter((r) => r.status !== 'same');
  const box = $('pdf-compare');
  const head = document.createElement('h2');
  head.textContent = changed.length ? changed.length + (changed.length === 1 ? ' page changed' : ' pages changed') + ' out of ' + result.length : 'No text changes. The words on every page match';
  const list = changed.map((r) => {
    const card = document.createElement('article'); card.className = 'compare-page';
    const title = document.createElement('h3'); title.textContent = 'Page ' + r.page + (r.status === 'added' ? ' (new page)' : r.status === 'removed' ? ' (page removed)' : '');
    const body = document.createElement('p');
    // Long unchanged runs are shortened to their first and last few words.
    for (const part of r.parts) {
      const words = part.text.split(' ');
      const text = part.op === 'same' && words.length > 16 ? words.slice(0, 6).join(' ') + ' … ' + words.slice(-6).join(' ') : part.text;
      const span = document.createElement(part.op === 'added' ? 'ins' : part.op === 'removed' ? 'del' : 'span');
      span.textContent = text + ' ';
      body.append(span);
    }
    card.append(title, body);
    return card;
  });
  const note = document.createElement('p'); note.className = 'compare-note'; note.textContent = 'Compares the words, not the layout or pictures. Green was added, red with a line through was removed.';
  box.replaceChildren(head, ...list, note);
  box.hidden = false;
}

// ---------- Details, forms and blank pages ----------

async function fillDetails(bytes) {
  try {
    const d = await more.readDetails(bytes);
    $('pdf-meta-title').value = d.title; $('pdf-meta-author').value = d.author; $('pdf-meta-subject').value = d.subject; $('pdf-meta-keywords').value = d.keywords;
  } catch (error) { showError(error.message); }
}

async function drawForm(bytes) {
  const box = $('pdf-form-fields');
  let fields = [];
  try { fields = await more.formFields(bytes); } catch (error) { showError(error.message); }
  if (!fields.length) { const p = document.createElement('p'); p.className = 'form-empty'; p.textContent = 'No fillable fields in this PDF. Try Sign a PDF to write on it instead.'; box.replaceChildren(p); return; }
  box.replaceChildren(...fields.map((field) => {
    const label = document.createElement('label'); label.className = field.kind === 'CheckBox' ? 'check' : '';
    const name = document.createElement('span'); name.textContent = field.name.replace(/[._]+/g, ' ');
    let input;
    if (field.kind === 'CheckBox') { input = document.createElement('input'); input.type = 'checkbox'; input.checked = !!field.value; }
    else if (field.options) { input = document.createElement('select'); input.append(new Option('—', ''), ...field.options.map((o) => new Option(o, o))); input.value = field.value || ''; }
    else if (field.multiline) { input = document.createElement('textarea'); input.className = 'text-input'; input.rows = 3; input.value = field.value || ''; }
    else { input = document.createElement('input'); input.className = 'text-input'; input.value = field.value || ''; }
    input.dataset.field = field.name; input.disabled = field.readOnly;
    if (field.kind === 'CheckBox') label.append(input, name); else label.append(name, input);
    return label;
  }));
}

function drawPreviews(list, note) {
  const box = $('pdf-previews');
  const p = document.createElement('p'); p.textContent = note;
  const row = document.createElement('div'); row.className = 'preview-row';
  row.append(...list.map((item) => { const fig = document.createElement('figure'); const img = document.createElement('img'); img.src = URL.createObjectURL(item.blob); img.alt = 'Page ' + item.page + ' after redaction'; const cap = document.createElement('figcaption'); cap.textContent = 'Page ' + item.page; fig.append(img, cap); return fig; }));
  box.replaceChildren(p, row); box.hidden = false;
}

// ---------- Logo and attachments ----------

let logo = null, attachments = [], inside = [];

$('pdf-logo-pick').addEventListener('click', () => $('pdf-logo-input').click());
$('pdf-logo-input').addEventListener('change', async () => {
  const file = $('pdf-logo-input').files[0]; $('pdf-logo-input').value = '';
  if (!file) return;
  logo = { bytes: await readBytes(file), name: file.name };
  $('pdf-logo-name').textContent = file.name;
  $('pdf-logo-pick').textContent = 'Choose a different picture';
});

async function loadAttachments(bytes, version) {
  inside = [];
  try { inside = await more.listAttachments(bytes); } catch (error) { showError(error.message); }
  if (version !== generation) return;
  drawAttachments();
}

function drawAttachments() {
  const saved = inside.filter((f) => f.bytes);
  $('pdf-attach-note').textContent = inside.length ? 'Already inside: ' + inside.map((f) => f.name).join(', ') + '.' : 'Nothing attached yet. Add files to tuck inside.';
  $('pdf-attach-save').hidden = !saved.length;
  $('pdf-attach-save').textContent = saved.length === 1 ? 'Save ' + saved[0].name : 'Save the ' + saved.length + ' files inside';
  $('pdf-attach-list').replaceChildren(...attachments.map((file, i) => {
    const row = document.createElement('li');
    const name = document.createElement('strong'); name.textContent = file.name;
    const info = document.createElement('span'); info.textContent = formatBytes(file.bytes.length);
    const remove = document.createElement('button'); remove.type = 'button'; remove.className = 'icon-button small'; remove.textContent = '×'; remove.setAttribute('aria-label', 'Remove ' + file.name);
    remove.addEventListener('click', () => { attachments.splice(i, 1); drawAttachments(); });
    row.append(name, info, remove);
    return row;
  }));
}

$('pdf-attach-pick').addEventListener('click', () => $('pdf-attach-input').click());
$('pdf-attach-input').addEventListener('change', async () => {
  const list = [...$('pdf-attach-input').files]; $('pdf-attach-input').value = '';
  for (const file of list) { if (file.size > 50_000_000) { showError(file.name + ' is over 50 MB.'); continue; } attachments.push({ name: file.name, bytes: await readBytes(file) }); }
  drawAttachments();
});
$('pdf-attach-save').addEventListener('click', async () => {
  const saved = inside.filter((f) => f.bytes);
  await saveAll(saved.map((f) => ({ blob: new Blob([f.bytes]), name: f.name })), (items[0]?.file.name || 'pdf').replace(/\.[^.]+$/, '') + '-attachments.zip');
});

// ---------- Page labels ----------

let labels = [];

async function loadLabels(bytes, version) {
  let found = [];
  try { found = await more.readLabels(bytes); } catch (error) { showError(error.message); }
  if (version !== generation) return;
  labels = found.length ? found : [{ start: 0, style: 'D', prefix: '', first: 1 }];
  drawLabels();
}

function labelSample(total) {
  const shown = Array.from({ length: Math.min(total, 12) }, (_, i) => more.labelFor(i, more.tidyLabels(labels, total)) || '(blank)');
  return shown.join(', ') + (total > 12 ? ' … ' + more.labelFor(total - 1, more.tidyLabels(labels, total)) : '');
}

function drawLabels() {
  const total = items[0]?.pages || 1;
  $('pdf-labels').replaceChildren(...labels.map((range, i) => {
    const row = document.createElement('li'); row.className = 'mark label-range';
    const field = (text, input) => { const l = document.createElement('label'); l.className = 'mark-page'; l.append(text, input); return l; };
    const from = document.createElement('input'); from.type = 'number'; from.min = 1; from.max = total; from.value = range.start + 1; from.className = 'text-input'; from.disabled = i === 0;
    from.addEventListener('change', () => { range.start = Math.max(0, Math.min(total - 1, (Number(from.value) || 1) - 1)); labels.sort((a, b) => a.start - b.start); drawLabels(); });
    const style = document.createElement('select');
    for (const [value, text] of Object.entries(more.LABEL_STYLES)) style.append(new Option(text, value));
    style.value = range.style;
    style.addEventListener('change', () => { range.style = style.value; drawLabels(); });
    const prefix = document.createElement('input'); prefix.className = 'text-input'; prefix.value = range.prefix; prefix.maxLength = 40; prefix.placeholder = 'e.g. A-';
    prefix.addEventListener('input', () => { range.prefix = prefix.value; preview(); });
    const first = document.createElement('input'); first.type = 'number'; first.min = 1; first.value = range.first; first.className = 'text-input';
    first.addEventListener('change', () => { range.first = Math.max(1, Number(first.value) || 1); first.value = range.first; preview(); });
    const remove = document.createElement('button'); remove.type = 'button'; remove.className = 'icon-button small'; remove.textContent = '×'; remove.dataset.tip = 'Remove this range'; remove.setAttribute('aria-label', 'Remove the range from page ' + (range.start + 1)); remove.disabled = i === 0;
    remove.addEventListener('click', () => { labels.splice(i, 1); drawLabels(); });
    row.append(field('From page ', from), field('Style ', style), field('Prefix ', prefix), field('Start at ', first), remove);
    return row;
  }));
  preview();
}
function preview() { $('pdf-labels-preview').textContent = items[0] ? 'Pages will read: ' + labelSample(items[0].pages) : ''; }

$('pdf-labels-add').addEventListener('click', () => {
  const total = items[0]?.pages || 1, last = labels[labels.length - 1];
  const start = Math.min(total - 1, (last?.start || 0) + 1);
  if (labels.some((r) => r.start === start)) return;
  labels.push({ start, style: 'D', prefix: '', first: 1 });
  drawLabels();
});
$('pdf-labels-front').addEventListener('click', () => {
  const total = items[0]?.pages || 1, body = labels.find((r) => r.start > 0)?.start || Math.min(4, Math.max(1, total - 1));
  labels = [{ start: 0, style: 'r', prefix: '', first: 1 }, { start: body, style: 'D', prefix: '', first: 1 }];
  drawLabels();
  $('pdf-labels').children[1]?.querySelector('input')?.focus();
});

// ---------- Bookmarks ----------

let marks = [];

async function loadMarks(bytes, version) {
  marks = [];
  try { marks = await more.readOutline(bytes); } catch (error) { showError(error.message); }
  if (version !== generation) return;
  if (marks.length) { drawMarks(marks.length + (marks.length === 1 ? ' bookmark' : ' bookmarks') + ' in this PDF. Change them, then save.'); return; }
  drawMarks('No bookmarks yet. Looking for headings…');
  await findMarks(version, 'No bookmarks yet. These come from the headings. Check them, then save.');
}

async function findMarks(version = generation, note) {
  const button = $('pdf-marks-find'); button.disabled = true;
  try {
    const { extractPages } = await import('./pdf-extract.js');
    const pages = await extractPages(items[0].bytes, { images: false });
    if (version !== generation) return;
    const found = more.findHeadings(pages);
    if (found.length) { marks = found; drawMarks(note || 'Found ' + found.length + (found.length === 1 ? ' heading' : ' headings') + '. Check them, then save.'); }
    else drawMarks(marks.length ? 'No clear headings found. Your list is unchanged.' : 'No clear headings found. Add bookmarks by hand.');
  } catch (error) { showError(error.message); }
  finally { button.disabled = false; }
}

function drawMarks(note) {
  if (note !== undefined) $('pdf-marks-note').textContent = note;
  const total = items[0]?.pages || 1;
  $('pdf-marks-clear').hidden = !marks.length;
  $('pdf-marks').replaceChildren(...marks.map((mark, i) => {
    const row = document.createElement('li'); row.className = 'mark level-' + Math.min(4, mark.level);
    const title = document.createElement('input'); title.className = 'text-input'; title.value = mark.title; title.maxLength = 300; title.setAttribute('aria-label', 'Bookmark ' + (i + 1) + ' title');
    title.addEventListener('input', () => { mark.title = title.value; });
    const page = document.createElement('label'); page.className = 'mark-page';
    const number = document.createElement('input'); number.type = 'number'; number.min = 1; number.max = total; number.value = mark.page + 1; number.className = 'text-input';
    number.addEventListener('change', () => { mark.page = Math.max(0, Math.min(total - 1, (Number(number.value) || 1) - 1)); number.value = mark.page + 1; });
    page.append('Page ', number);
    const controls = document.createElement('span'); controls.className = 'row-controls';
    for (const [label, text, fn, off] of [
      ['Move out', '←', () => { mark.level = Math.max(1, mark.level - 1); }, mark.level === 1],
      ['Move in', '→', () => { mark.level = Math.min(mark.level + 1, 4); }, i === 0 || mark.level > marks[i - 1].level],
      ['Move up', '↑', () => { [marks[i - 1], marks[i]] = [marks[i], marks[i - 1]]; }, i === 0],
      ['Move down', '↓', () => { [marks[i + 1], marks[i]] = [marks[i], marks[i + 1]]; }, i === marks.length - 1],
      ['Remove', '×', () => { marks.splice(i, 1); }, false],
    ]) { const b = document.createElement('button'); b.type = 'button'; b.className = 'icon-button small'; b.textContent = text; b.disabled = off; b.dataset.tip = label; b.setAttribute('aria-label', label + ': ' + (mark.title || 'bookmark ' + (i + 1))); b.addEventListener('click', () => { fn(); drawMarks(); }); controls.append(b); }
    row.append(title, page, controls);
    return row;
  }));
}

$('pdf-marks-add').addEventListener('click', () => {
  const lastMark = marks[marks.length - 1];
  marks.push({ title: '', page: lastMark ? Math.min((items[0]?.pages || 1) - 1, lastMark.page + 1) : 0, level: lastMark?.level || 1 });
  drawMarks();
  $('pdf-marks').lastElementChild?.querySelector('input')?.focus();
});
$('pdf-marks-find').addEventListener('click', () => findMarks());
$('pdf-marks-clear').addEventListener('click', () => { marks = []; drawMarks('Cleared. Save to remove every bookmark, or add new ones.'); });

// Renders each page small and measures how far its lines tilt.
async function findTilts(bytes, onPage) {
  const angles = [];
  await pdf.renderPages(bytes, { scale: 0.75, type: 'image/png', onPage, onImage: async (blob) => {
    const bitmap = await createImageBitmap(blob);
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height), ctx = canvas.getContext('2d');
    ctx.drawImage(bitmap, 0, 0);
    const data = ctx.getImageData(0, 0, bitmap.width, bitmap.height).data, gray = new Uint8Array(bitmap.width * bitmap.height);
    for (let i = 0, j = 0; i < data.length; i += 4, j++) gray[j] = (data[i] * 3 + data[i + 1] * 6 + data[i + 2]) / 10;
    // Under a fifth of a degree is noise, not a crooked scan.
    const tilt = more.skewAngle(gray, bitmap.width, bitmap.height); angles.push(Math.abs(tilt) < 0.2 ? 0 : tilt);
    bitmap.close();
  } });
  return angles;
}

// Renders each page small and looks for ink.
async function findBlankPages(bytes, onPage) {
  const { images } = await pdf.renderPages(bytes, { scale: 0.5, type: 'image/png', onPage });
  // A page with real words on it is never blank, however little ink that is.
  const words = (await pdf.textPages(bytes)).map((page) => page.items.reduce((sum, item) => sum + item.str.replace(/\s/g, '').length, 0));
  const blank = [];
  for (const image of images) {
    if (words[image.page - 1] >= 3) continue;
    const bitmap = await createImageBitmap(image.blob);
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height), ctx = canvas.getContext('2d');
    ctx.drawImage(bitmap, 0, 0);
    // Ignore a thin border, where scanners leave shadows.
    const edge = Math.round(Math.min(bitmap.width, bitmap.height) * 0.04);
    const data = ctx.getImageData(edge, edge, bitmap.width - edge * 2, bitmap.height - edge * 2).data;
    if (more.blankFromPixels(data)) blank.push(image.page - 1);
  }
  return blank;
}

// ---------- Signature pad and placement ----------
let signed = false, placed = null, drawing = false;
const pad = $('sign-pad'), ink = pad.getContext('2d', { willReadFrequently: true });
function padPoint(event) { const r = pad.getBoundingClientRect(); return [(event.clientX - r.left) * pad.width / r.width, (event.clientY - r.top) * pad.height / r.height]; }
pad.addEventListener('pointerdown', (event) => { drawing = true; pad.setPointerCapture(event.pointerId); const [x, y] = padPoint(event); ink.beginPath(); ink.moveTo(x, y); ink.lineWidth = 3.2; ink.lineCap = ink.lineJoin = 'round'; ink.strokeStyle = '#0b1f5c'; });
pad.addEventListener('pointermove', (event) => { if (!drawing) return; const [x, y] = padPoint(event); ink.lineTo(x, y); ink.stroke(); signed = true; });
pad.addEventListener('pointerup', () => { drawing = false; updateGhost(); });
$('sign-clear').addEventListener('click', () => { ink.clearRect(0, 0, pad.width, pad.height); signed = false; updateGhost(); });

// The signature cropped to its ink, so the size slider means the signature's width.
function trimmed() {
  const { data, width, height } = ink.getImageData(0, 0, pad.width, pad.height);
  let x0 = width, y0 = height, x1 = 0, y1 = 0;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) if (data[(y * width + x) * 4 + 3]) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  const out = document.createElement('canvas');
  if (x1 < x0) { out.width = out.height = 1; return out; }
  out.width = x1 - x0 + 8; out.height = y1 - y0 + 8;
  out.getContext('2d').drawImage(pad, x0 - 4, y0 - 4, out.width, out.height, 0, 0, out.width, out.height);
  return out;
}

async function signPreview() {
  if (!items[0]) return;
  const { images } = await pdf.renderPages(items[0].bytes, { scale: 1, type: 'image/png', pages: [Number($('sign-page').value) + 1] });
  const img = $('sign-page-img');
  if (img.src) URL.revokeObjectURL(img.src);
  img.src = URL.createObjectURL(images[0].blob);
  placed = { x: 0.62, y: 0.84 }; updateGhost();
}
function updateGhost() {
  const ghost = $('sign-ghost');
  ghost.hidden = !(signed && placed);
  if (ghost.hidden) return;
  ghost.src = trimmed().toDataURL('image/png');
  ghost.style.left = Math.min(placed.x, 1 - $('sign-size').value / 100) * 100 + '%'; ghost.style.top = placed.y * 100 + '%'; ghost.style.width = $('sign-size').value + '%';
}
$('sign-preview').addEventListener('click', (event) => {
  const r = $('sign-page-img').getBoundingClientRect();
  placed = { x: Math.min(0.98, Math.max(0, (event.clientX - r.left) / r.width)), y: Math.min(0.98, Math.max(0, (event.clientY - r.top) / r.height)) };
  updateGhost();
});
$('sign-page').addEventListener('change', signPreview);
$('sign-size').addEventListener('input', updateGhost);
$('pdf-tilt-mode').addEventListener('change', () => { $('pdf-tilt-deg').disabled = $('pdf-tilt-mode').value !== 'set'; });
