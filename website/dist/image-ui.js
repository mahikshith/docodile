import { convertImage, compressToSize, formatBytes, uniqueNames } from './images.js';
import { replaceEntry, writeZip } from './office-zip.js';
import { dropZone } from './files.js';
import * as island from './island.js';
import { createStage, segmentSelects, sampleButton } from './stage.js';
import { fileKind } from './actions.js';

const $ = (id) => document.getElementById(id);
let active = null, sources = [], results = [], generation = 0;
const PRESETS = {
  'image-convert': { format: 'image/webp', longest: 0, fields: ['format', 'quality'] },
  'image-resize': { format: 'keep', longest: 1600, fields: ['size', 'format', 'quality'] },
  'image-clean': { format: 'keep', longest: 0, fields: ['quality'], suffix: '-clean' },
  'image-compress': { format: 'keep', longest: 2560, quality: 72, fields: ['size', 'format', 'quality', 'target'], suffix: '-small', squeeze: true },
};

function settings() {
  const preset = PRESETS[active.id];
  return {
    type: $('image-format').value,
    quality: Number($('image-quality').value) / 100,
    longest: preset.fields.includes('size') ? Math.max(16, Math.min(20000, Number($('image-longest').value) || 0)) : 0,
    suffix: preset.suffix || '',
    squeeze: !!preset.squeeze,
    target: preset.fields.includes('target') ? Math.round((Number($('image-target').value) || 0) * 1000) : 0,
  };
}

let away = false;
let sample = null;
export function showImages(tool) {
  if (!sample) { sample = sampleButton('photo', (files) => loadImages(files)); document.querySelector('#image-stage .stage-drop').append(sample); }
  if (tool) sample.hidden = !['image-convert', 'image-compress', 'image-resize'].includes(tool.id);
  if (!tool) { if (active && !away) { away = true; generation++; } return; }
  if (away && ['done', 'error', 'working'].includes(stage.state)) { sources = []; results = []; stage.empty(); }
  away = false;
  if (active?.id !== tool.id) {
    const preset = PRESETS[tool.id];
    sources = []; results = []; stage.empty();
    $('image-format').value = preset.format;
    $('image-longest').value = preset.longest || 1600;
    $('image-quality').value = preset.quality || 88; $('image-quality-value').textContent = $('image-quality').value;
    $('image-error').hidden = true;
    for (const field of ['format', 'size', 'quality', 'target']) $('image-' + field + '-field').hidden = !preset.fields.includes(field);
  }
  active = tool;
  $('image-title').textContent = tool.title;
  $('image-description').textContent = tool.description;
  $('image-pick').textContent = tool.action;
  syncSegments();
  render();
}

async function convertAll(files, options, onStep) {
  const done = [], failed = [];
  for (const [i, file] of files.entries()) {
    onStep?.(i, file);
    try {
      if (options.target) {
        const item = await compressToSize(file, options.target, { type: options.type, suffix: options.suffix });
        if (item.missed) failed.push(file.name + ' could only get down to ' + formatBytes(item.blob.size) + '.');
        done.push(item); continue;
      }
      const item = await convertImage(file, options);
      if (options.squeeze) { const { squeeze } = await import('./image-squeeze.js'); item.blob = await squeeze(item.blob, options.quality); }
      done.push(item);
    }
    catch (error) { failed.push(error.message); }
  }
  uniqueNames(done.map((item) => item.name)).forEach((name, i) => { done[i].name = name; });
  return { done, failed };
}

async function bundle(items) {
  if (items.length === 1) return { blob: items[0].blob, name: items[0].name };
  const entries = new Map();
  for (const item of items) replaceEntry(entries, item.name, new Uint8Array(await item.blob.arrayBuffer()));
  return { blob: new Blob([writeZip(entries)], { type: 'application/zip' }), name: 'images.zip' };
}

function summary(items) {
  const before = items.reduce((sum, item) => sum + item.before, 0);
  const after = items.reduce((sum, item) => sum + item.blob.size, 0);
  const change = before ? Math.round((1 - after / before) * 100) : 0;
  return formatBytes(before) + ' → ' + formatBytes(after) + (change > 0 ? ' (' + change + '% smaller)' : change < 0 ? ' (' + -change + '% bigger)' : '');
}

// Add images, check the settings, then press the button that names the job.
const RUN = { 'image-convert': 'Convert images', 'image-resize': 'Resize images', 'image-compress': 'Compress images', 'image-clean': 'Clean images' };
const WORD = { 'image-convert': 'Converting', 'image-resize': 'Resizing', 'image-compress': 'Compressing', 'image-clean': 'Cleaning' };
let skipped = 0;
const stage = createStage($('image-stage'), { onStartOver: () => { sources = []; results = []; render(); }, onPick: () => $('image-input').click() });
const syncSegments = segmentSelects($('image-stage').querySelector('.image-settings'));

function render() {
  stage.files(sources.map((file, i) => ({ file, onRemove: () => { sources.splice(i, 1); render(); } })), { onAdd: () => $('image-input').click(), addLabel: 'Add more images' });
  if (active) $('image-run').textContent = sources.length > 1 || active.id !== 'image-convert' ? RUN[active.id] : 'Convert image';
  if (['empty', 'loaded', 'error'].includes(stage.state)) { if (sources.length) stage.loaded(); else stage.empty(); }
}

async function convertBatch() {
  if (!sources.length || !active) return;
  const version = ++generation;
  $('image-error').hidden = true;
  const word = WORD[active.id] || 'Working on';
  stage.working(word + '…', 0, () => { generation++; stage.loaded(); });
  const { done, failed } = await convertAll(sources, settings(), (i) => {
    if (version === generation) stage.working(word + (sources.length > 1 ? ' ' + (i + 1) + ' of ' + sources.length : '') + '…', i / sources.length);
  });
  if (version !== generation) return;
  results = done;
  const notes = [...failed, ...(skipped ? ['Only the first 50 images were used; ' + skipped + ' more were left out.'] : [])];
  if (!done.length) { stage.error(failed[0] || 'Nothing could be converted.', { tip: 'Try a JPG or PNG, or pick another format.', retry: { label: 'Back to your images' } }); return; }
  const file = await bundle(done);
  island.saveBlob(file.blob, file.name);
  const one = done[0];
  stage.done({ name: file.name, blob: file.blob, headline: summary(done), detail: [done.length === 1 ? one.width + ' × ' + one.height + ' px' : done.length + ' images in one ZIP', ...notes].join('. '), adjust: true });
}

export function loadImages(files) {
  const images = files.filter((file) => fileKind(file) === 'image');
  if (!images.length) { stage.error('That isn’t a picture this tool can read.', { tip: 'Pick JPG, PNG, WebP, GIF, BMP, AVIF or HEIC images.' }); return; }
  if (['done', 'error'].includes(stage.state)) sources = [];
  sources = sources.concat(images).slice(0, 50); skipped = Math.max(0, images.length - 50); results = [];
  $('image-error').textContent = images.length < files.length ? 'Only images can go in. Skipped the rest.' : '';
  $('image-error').hidden = images.length === files.length;
  if (stage.state !== 'loaded') stage.loaded();
  render();
}

// One-step conversion from the homepage: convert, download, report in the status pill.
export async function quickConvert(files, action) {
  const options = { type: action.convert, quality: action.convert === 'keep' ? 0.92 : 0.88, suffix: action.convert === 'keep' ? '-clean' : '' };
  const { done, failed } = await convertAll(files, options, (i, file) => island.progress(
    files.length > 1 ? 'Converting ' + (i + 1) + ' of ' + files.length : 'Converting', file.name, i / files.length));
  if (!done.length) { island.fail('That didn’t work', failed[0] || 'No images converted.'); return; }
  const file = await bundle(done);
  island.saveBlob(file.blob, file.name);
  island.done(action.convert === 'keep' ? 'Photo info removed' : 'Saved ' + file.name,
    summary(done) + (failed.length ? ' · ' + failed.length + ' skipped' : ''),
    { label: 'Save again', run: () => island.saveBlob(file.blob, file.name) });
}

$('image-pick').addEventListener('click', () => $('image-input').click());
$('image-input').addEventListener('change', () => { const list = [...$('image-input').files]; $('image-input').value = ''; if (list.length) loadImages(list); });
$('image-quality').addEventListener('input', () => { $('image-quality-value').textContent = $('image-quality').value; });
$('image-run').addEventListener('click', convertBatch);
dropZone($('image-view'), loadImages);
