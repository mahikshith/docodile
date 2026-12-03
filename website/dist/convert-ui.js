// The converter: pick the kind of file, then what it becomes. Drop a file (or
// pick a format first) and click a target: the converted file downloads
// straight away. A page for one conversion ("PDF to PowerPoint") shows only
// its drop zone, with one button to open the full picker.
import { FORMATS, FORMAT_GROUPS as GROUPS, detectFormat, targets, convertFile, acceptList, conversionCount, inputFormats } from './convert.js';
import { saveAll, listRow, dropZone, formatBytes } from './files.js';
import { showPreview, hidePreview } from './preview.js';
import * as island from './island.js';
import { routeNote, renderNote } from './notes.js';
import { labelWithName, fromHeading } from './label.js';

const $ = (id) => document.getElementById(id);
let active = null, files = [], from = null, pending = null, last = null, generation = 0;
// The one conversion this page is for, until the visitor asks for the others.
let only = null;
const focused = () => !!only && from === only.from;


function fromPanel() {
  const ins = new Set(inputFormats());
  $('convert-from').replaceChildren(...GROUPS.map(([title, ids]) => {
    const group = document.createElement('div'); group.className = 'from-group';
    const h = document.createElement('h3'); h.textContent = title;
    const chips = document.createElement('div'); chips.className = 'from-chips';
    chips.append(...ids.filter((id) => ins.has(id) && FORMATS[id]).map((id) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'chip'; b.dataset.from = id; b.textContent = FORMATS[id].label; b.title = FORMATS[id].name;
      b.addEventListener('click', () => choose(id));
      return b;
    }));
    group.append(h, chips);
    return group;
  }));
}

function choose(id) {
  if (from !== id) { files = []; last = null; }
  from = id; pending = null;
  render();
  // On narrow screens step 2 is below the fold: bring it into view.
  if (matchMedia('(max-width: 900px)').matches) document.querySelector('.to-panel').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

export function showConvert(tool) {
  if (!tool) { generation++; return; }
  const key = tool.id + ':' + (tool.to || '') + ':' + (tool.from || '');
  if (active?.key !== key) {
    files = []; last = null; pending = null;
    from = tool.from ? [].concat(tool.from)[0] : null;
    if (tool.to && from) pending = tool.to;
    only = tool.to && from ? { from, to: tool.to } : null;
    active = { ...tool, key };
    render();
  }
  $('convert-title').textContent = tool.id === 'convert' && !tool.to ? 'Convert any file' : tool.title;
  $('convert-description').textContent = tool.id === 'convert' && !tool.to ? 'Drop a file or pick its format, then click what you want it to become. ' + conversionCount() + ' conversions, all on your device.' : tool.description;
}

function note(option) {
  if (option?.from) { renderNote($('convert-note'), { title: FORMATS[option.from].name, rows: [['Turns into', targets(option.from).map((t) => FORMATS[t].label).join(', ')]], foot: 'Click to pick it.' }); return; }
  if (option?.to) { renderNote($('convert-note'), routeNote(option.preFrom || from, option.to)); return; }
  if (!from) { renderNote($('convert-note'), { title: 'How it works', rows: [['1', 'Drop a file, or pick its kind above'], ['2', 'Every format it can become shows up here'], ['3', 'Click one. The new file saves to your downloads']], foot: 'Documents keep their headings, lists, tables and links.' }); return; }
  const target = pending && targets(from).includes(pending) ? pending : null;
  if (target) { renderNote($('convert-note'), routeNote(from, target)); return; }
  renderNote($('convert-note'), { title: files.length ? 'Pick a format' : FORMATS[from].name, rows: [[files.length ? 'File' : 'Next', files.length ? files.map((f) => f.name).slice(0, 3).join(', ') + (files.length > 3 ? '…' : '') : 'Drop a ' + FORMATS[from].label + ' file, or click a format and choose the file after']], foot: 'Point at a format to see what you get.' });
}

function busy(on) {
  for (const b of document.querySelectorAll('#convert-to button')) b.disabled = on;
  $('convert-pick').disabled = on;
}

function targetButton(to) {
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'target' + (to === pending ? ' active' : '');
  const strong = document.createElement('strong'); strong.textContent = FORMATS[to].label;
  const small = document.createElement('small'); small.textContent = FORMATS[to].name;
  b.append(strong, small);
  b.addEventListener('click', () => pickTarget(to));
  const show = (on) => note(on ? { to } : null);
  b.addEventListener('pointerenter', () => show(true));
  b.addEventListener('pointerleave', () => show(false));
  b.addEventListener('focus', () => show(true));
  b.addEventListener('blur', () => show(false));
  return b;
}

function render() {
  document.querySelectorAll('#convert-from .chip').forEach((chip) => { chip.classList.toggle('active', chip.dataset.from === from); chip.setAttribute('aria-pressed', String(chip.dataset.from === from)); });
  $('convert-files').hidden = !files.length;
  $('convert-files').replaceChildren(...files.slice(0, 6).map((file) => listRow(file.name, formatBytes(file.size))));
  const name = files.length === 1 ? files[0].name : files.length + ' files';
  labelWithName($('convert-to-title'), '2. ' + (files.length ? fromHeading(name) : from ? fromHeading(FORMATS[from].label) : 'Pick what it becomes'), files.length ? name : from ? FORMATS[from].label : '');
  if (!from) {
    const hint = document.createElement('p'); hint.className = 'target-hint';
    hint.textContent = 'Drop a file anywhere on this page, or pick its kind above.';
    $('convert-to').replaceChildren(hint);
  } else $('convert-to').replaceChildren(...targets(from).map(targetButton));
  $('convert-pick').textContent = files.length ? 'Choose another file' : from ? 'Choose a ' + FORMATS[from].label + ' file' : 'Choose a file';
  const one = focused();
  $('convert-view').classList.toggle('one-route', one);
  $('convert-hint').hidden = $('convert-more').hidden = !one;
  if (one) {
    $('convert-hint').textContent = 'Or drop it anywhere on this page. It converts to ' + FORMATS[only.to].label + ' straight away.';
    $('convert-more').textContent = 'Convert ' + FORMATS[only.from].label + ' to something else';
  }
  if (!last) $('convert-output').hidden = true;
  $('convert-error').hidden = true;
  note(null);
}

export function loadConvert(list) {
  last = null;
  const chosen = list.slice(0, 50);
  const formats = new Set(chosen.map(detectFormat));
  if (formats.has(null)) return fail(chosen.find((f) => !detectFormat(f)).name + ' isn’t a file type this site knows.');
  if (formats.size > 1) return fail('Pick files of one type at a time, like all Word files or all PNGs.');
  const format = [...formats][0];
  if (!targets(format).length) return fail('There’s nothing to convert ' + FORMATS[format].label + ' files into yet.');
  if (pending && !targets(format).includes(pending)) pending = null;
  files = chosen; from = format;
  // On a one-conversion page every file of that kind converts the same way.
  if (focused() && !pending) pending = only.to;
  render();
  if (files.length === 1) showPreview($('convert-preview'), files[0]); else hidePreview($('convert-preview'));
  if (pending) run(pending);
}

function fail(message) {
  files = []; render(); hidePreview($('convert-preview'));
  $('convert-error').textContent = message; $('convert-error').hidden = false;
}

function pickTarget(to) {
  if (!files.length) { pending = to; render(); openPicker(); return; }
  run(to);
}

function openPicker() {
  $('convert-input').accept = from ? '.' + (from === 'jpg' ? 'jpg,.jpeg' : from === 'md' ? 'md,.markdown' : from === 'html' ? 'html,.htm' : from) : acceptList();
  $('convert-input').click();
}

async function run(to) {
  if (!files.length) return;
  pending = null;
  const version = ++generation;
  $('convert-error').hidden = true;
  $('convert-output').hidden = false;
  $('convert-download').hidden = true;
  $('convert-results').replaceChildren();
  busy(true);
  const outputs = [], failed = [];
  for (const [i, file] of files.entries()) {
    const label = (files.length > 1 ? '(' + (i + 1) + '/' + files.length + ') ' : '') + FORMATS[from].label + ' → ' + FORMATS[to].label;
    $('convert-summary').textContent = 'Converting ' + label + '…';
    island.progress('Converting to ' + FORMATS[to].label, file.name, null);
    try { outputs.push(...await convertFile(file, to, (step) => { if (version === generation) $('convert-summary').textContent = step + '…'; })); }
    catch (error) { failed.push(file.name + ': ' + error.message); }
    if (version !== generation) { busy(false); return; }
  }
  busy(false);
  if (!outputs.length) { island.hide(); $('convert-output').hidden = true; $('convert-error').textContent = failed.join(' '); $('convert-error').hidden = false; return; }
  const zipName = (files.length === 1 ? files[0].name.replace(/\.[^.]+$/, '') : 'files') + '-' + to + '.zip';
  last = await saveAll(outputs, zipName);
  island.done('Saved ' + last.name, formatBytes(files.reduce((s, f) => s + f.size, 0)) + ' → ' + formatBytes(last.blob.size), { label: 'Save again', run: () => island.saveBlob(last.blob, last.name) });
  $('convert-summary').textContent = 'Saved ' + last.name;
  $('convert-results').replaceChildren(...outputs.slice(0, 8).map((item) => listRow(item.name, formatBytes(item.blob.size))));
  if (outputs.length > 8) $('convert-results').append(listRow('…and ' + (outputs.length - 8) + ' more', 'in the zip'));
  $('convert-download').hidden = false;
  // Show what came out, so a Markdown or Word result can be checked at a glance.
  showPreview($('convert-preview'), new File([outputs[0].blob], outputs[0].name, { type: outputs[0].blob.type }), { title: 'Result' });
  if (failed.length) { $('convert-error').textContent = failed.join(' '); $('convert-error').hidden = false; }
}

// One-step conversion from the homepage.
export async function quickConvertFile(file, to) {
  try {
    island.progress('Converting to ' + FORMATS[to].label, file.name, null);
    const outputs = await convertFile(file, to, (step) => island.progress(step, file.name, null));
    const saved = await saveAll(outputs, file.name.replace(/\.[^.]+$/, '') + '-' + to + '.zip');
    island.done('Saved ' + saved.name, formatBytes(file.size) + ' → ' + formatBytes(saved.blob.size), { label: 'Save again', run: () => island.saveBlob(saved.blob, saved.name) });
  } catch (error) { island.fail('That didn’t work', error.message); }
}

fromPanel();
$('convert-again').addEventListener('click', openPicker);
$('convert-pick').addEventListener('click', openPicker);
$('convert-more').addEventListener('click', () => { only = null; render(); document.querySelector('#convert-to button')?.focus(); });
$('convert-input').addEventListener('change', () => { const list = [...$('convert-input').files]; $('convert-input').value = ''; if (list.length) loadConvert(list); });
$('convert-download').addEventListener('click', () => { if (last) island.saveBlob(last.blob, last.name); });
dropZone($('convert-view'), loadConvert);
