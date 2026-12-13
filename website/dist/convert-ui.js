// The converter reads as a sentence: "Convert [your file] to [format]".
// Step 1 is the drop zone, with the eight commonest formats beside it for
// people who have no file in hand yet ("All N formats" opens the full list
// with a filter). Once the file or its format is known, step 1 shrinks to one
// row and step 2 shows what it can become as cards, most used first. A click
// runs it; the result appears in the same card (stage.js).
// A page for one route ("Word to PDF") uses the same card: its title is two
// format chips with a swap button, a three-step strip tracks the job, and the
// file converts as soon as it arrives.
import { FORMATS, FORMAT_GROUPS as GROUPS, detectFormat, targets, convertFile, acceptList, conversionCount, inputFormats } from './convert.js';
import { saveAll, formatBytes, dropZone } from './files.js';
import * as island from './island.js';
import { routeNote } from './notes.js';
import { routeLink, fileBadge } from './catalog.js';
import { fileBadgeMark, icon } from './flow.js';
import { createStage, fileKindName, sampleButton } from './stage.js';
import { noteBlock, linksBlock, asideLinks } from './aside.js';
import { COMMON_FORMATS, mostUsed, benefit, filterFormats } from './convert-pick.js';

const $ = (id) => document.getElementById(id);
const el = (tag, className, text) => { const node = document.createElement(tag); if (className) node.className = className; if (text !== undefined) node.textContent = text; return node; };
let active = null, files = [], from = null, pending = null, last = null, lastTo = null, generation = 0;
// The one conversion this page is for, until the visitor asks for another.
let only = null;
const focused = () => !!only && from === only.from;
// "your Word file", "your PDF".
const noun = (id) => FORMATS[id].label + (id === 'pdf' ? '' : ' file');

const stage = createStage($('convert-stage'), {
  onStartOver: () => { files = []; last = null; lastTo = null; if (!focused()) from = null; pending = focused() ? only.to : null; render(); },
  onPick: () => openPicker(),
  onState: () => { if (active) { steps(); title(); note(null); } },
});

function badge(id, solid) { const b = fileBadgeMark(fileBadge(id && FORMATS[id] ? id : 'any')); if (solid) b.classList.add('solid'); return b; }

// A format chip for the title: its badge and label.
function formatChip(id, placeholder) {
  const chip = el('span', 'format-chip' + (id ? '' : ' placeholder'));
  if (id) chip.append(badge(id, true), el('span', '', FORMATS[id].label));
  else chip.textContent = placeholder;
  return chip;
}

function title() {
  const h = $('convert-title'), tools = $('convert-route-tools');
  h.replaceChildren(); tools.replaceChildren();
  const arrow = () => { const a = icon('arrow-right'); a.classList.add('route-arrow'); return a; };
  if (focused()) {
    h.setAttribute('aria-label', FORMATS[only.from].label + ' to ' + FORMATS[only.to].label);
    h.append(formatChip(only.from), arrow(), formatChip(only.to));
    // Swap where the reverse route exists, and Change to pick another target.
    if (targets(only.to).includes(only.from)) {
      const back = routeLink(only.to, only.from);
      const swap = el('a', 'icon-button swap-button'); swap.href = back.href; swap.append(icon('swap'));
      swap.setAttribute('aria-label', 'Swap: ' + back.title); swap.dataset.tip = back.title;
      tools.append(swap);
    }
    const change = el('button', 'text-button small', 'Change format'); change.type = 'button';
    change.setAttribute('aria-expanded', String(!$('convert-change').hidden)); change.setAttribute('aria-controls', 'convert-change');
    change.addEventListener('click', () => { $('convert-change').hidden = !$('convert-change').hidden; change.setAttribute('aria-expanded', String(!$('convert-change').hidden)); });
    tools.append(change);
    return;
  }
  h.removeAttribute('aria-label');
  const to = stage.state === 'done' || stage.state === 'working' ? lastTo : pending;
  h.append('Convert ', formatChip(from, 'your file'), ' to ', formatChip(to, 'any format'));
}

function changePanel() {
  const box = $('convert-change');
  if (!only) { box.hidden = true; box.replaceChildren(); return; }
  const list = el('div', 'chip-row');
  list.append(...targets(only.from).filter((t) => t !== only.to).map((t) => { const a = el('a', 'chip', FORMATS[t].label); a.href = routeLink(only.from, t).href; a.dataset.tip = FORMATS[t].name; return a; }));
  const all = el('a', 'link-button', 'Every format'); all.href = '#convert?from=' + only.from;
  box.replaceChildren(el('p', '', 'Turn ' + FORMATS[only.from].label + ' into:'), list, all);
}

function steps() {
  const one = focused();
  const labels = one ? ['Add your ' + noun(only.from), 'Converting', 'Save your ' + noun(only.to)] : ['Add a file', 'Pick what it becomes', 'Save the new file'];
  const s = stage.state;
  const at = s === 'done' ? 3 : one ? (s === 'working' ? 2 : 1) : (s === 'working' ? 2 : from ? 2 : 1);
  $('convert-steps').replaceChildren(...labels.map((label, i) => {
    const li = el('li', i + 1 < at ? 'done' : i + 1 === at ? 'current' : '');
    const n = el('span', 'step-num'); if (i + 1 < at || (s === 'done' && i === 2)) n.append(icon('check')); else n.textContent = String(i + 1);
    li.append(n, el('span', '', label));
    if (i + 1 === at) li.setAttribute('aria-current', 'step');
    return li;
  }));
}

// The eight common formats, and the full list with its filter.
function formatButton(id) {
  const b = el('button', 'chip'); b.type = 'button'; b.dataset.from = id;
  b.append(badge(id), el('span', '', FORMATS[id].label)); b.dataset.tip = FORMATS[id].name;
  b.addEventListener('click', () => { closeSheet(); choose(id); });
  return b;
}
function fromLists() {
  const ins = new Set(inputFormats());
  $('convert-common').replaceChildren(...COMMON_FORMATS.filter((id) => ins.has(id)).map(formatButton));
  $('convert-all-open').textContent = 'All ' + ins.size + ' formats';
  $('convert-from').replaceChildren(...GROUPS.map(([name, ids]) => {
    const group = el('div', 'from-group'); group.dataset.ids = ids.join(' ');
    const chips = el('div', 'from-chips');
    chips.append(...ids.filter((id) => ins.has(id) && FORMATS[id]).map(formatButton));
    group.append(el('h3', '', name), chips);
    return group;
  }));
}
function filterSheet() {
  const shown = new Set(filterFormats(inputFormats(), $('convert-filter').value));
  for (const chip of $('convert-from').querySelectorAll('.chip')) chip.hidden = !shown.has(chip.dataset.from);
  for (const group of $('convert-from').querySelectorAll('.from-group')) group.hidden = !group.querySelector('.chip:not([hidden])');
}
function openSheet() { $('convert-all').hidden = false; $('convert-all-open').setAttribute('aria-expanded', 'true'); $('convert-filter').value = ''; filterSheet(); $('convert-filter').focus(); }
function closeSheet() { if ($('convert-all').hidden) return; $('convert-all').hidden = true; $('convert-all-open').setAttribute('aria-expanded', 'false'); }

function choose(id) {
  if (from !== id) { files = []; last = null; }
  from = id; pending = null;
  if (['done', 'error', 'empty'].includes(stage.state)) stage.loaded();
  render();
  $('convert-top').querySelector('button')?.focus({ preventScroll: true });
  if (matchMedia('(max-width: 900px)').matches) $('convert-stage').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

let away = false, convertSample = null;
export function showConvert(tool) {
  if (!tool) { if (active && !away) { away = true; generation++; closeSheet(); } return; }
  // Back on the page after a finished job: start fresh rather than show an old result.
  if (away && ['done', 'error', 'working'].includes(stage.state)) { files = []; last = null; lastTo = null; pending = focused() ? only.to : null; if (!only) from = null; stage.empty(); render(); }
  away = false;
  const key = tool.id + ':' + (tool.to || '') + ':' + (tool.from || '');
  if (active?.key !== key) {
    generation++;
    files = []; last = null; pending = null; lastTo = null;
    from = tool.from ? [].concat(tool.from)[0] : null;
    if (tool.to && from) pending = tool.to;
    only = tool.to && from ? { from, to: tool.to } : null;
    active = { ...tool, key };
    $('convert-change').hidden = true;
    closeSheet();
    stage.empty();
    if (from && !only) stage.loaded();
    changePanel();
    render();
  }
  // One-route pages from a PDF or a Word file offer a sample to try first.
  const kind = only && { pdf: 'pdf', docx: 'docx' }[only.from];
  if (!convertSample) { convertSample = el('span', 'sample-slot'); document.querySelector('#convert-stage .convert-drop').append(convertSample); }
  if (convertSample.dataset.kind !== (kind || '')) { convertSample.dataset.kind = kind || ''; convertSample.replaceChildren(...(kind ? [sampleButton(kind, (list) => loadConvert(list))] : [])); }
  $('convert-description').textContent = focused() ? tool.description : 'Drop a file or pick its format, then click what it should become. ' + conversionCount() + ' conversions, all on this device.';
}

// The side panel: what the highlighted conversion keeps and drops.
function note(to, full) {
  const target = to || (['done', 'working'].includes(stage.state) ? lastTo : null) || (focused() ? only.to : pending);
  let box;
  if (from && target && targets(from).includes(target)) box = noteBlock(routeNote(from, target), { full });
  else if (from) box = noteBlock({ rows: [['Point at a format', 'to see what you get, what it keeps and what it drops'], ['Then', 'Click it. The new file saves to your downloads']] }, { full: true });
  else box = noteBlock({ rows: [['1', 'Drop a file, or pick its format'], ['2', 'Click what it should become'], ['3', 'The new file saves to your downloads']] }, { full: true, heading: 'How it works' });
  box.id = 'convert-note'; box.setAttribute('aria-live', 'polite');
  $('convert-note').replaceWith(box);
}

function targetCard(to, big) {
  const b = el('button', 'target-card' + (big ? ' big' : '') + (to === pending ? ' active' : '')); b.type = 'button';
  const words = el('span', 'target-words');
  words.append(el('strong', '', FORMATS[to].label), el('small', '', benefit(from, to)));
  // On touch screens there's no hovering, so the card carries its Keeps line.
  const keeps = routeNote(from, to).rows.find(([label]) => label === 'Keeps');
  if (keeps) words.append(el('small', 'touch-note', 'Keeps ' + keeps[1].charAt(0).toLowerCase() + keeps[1].slice(1).split(/[.;]/)[0]));
  b.append(badge(to), words);
  b.addEventListener('click', () => pickTarget(to));
  b.addEventListener('pointerenter', () => note(to, true));
  b.addEventListener('pointerleave', () => note(null));
  b.addEventListener('focus', () => note(to, true));
  b.addEventListener('blur', () => note(null));
  return b;
}

function render() {
  const one = focused();
  $('convert-view').classList.toggle('one-route', one);
  $('convert-error').hidden = true;
  $('convert-limit').textContent = one ? FORMATS[only.from].label + ' files, one or up to 50 at once' : 'Documents, PDFs, images, sound, video and archives. Up to 50 files of one kind';
  $('convert-pick').textContent = one ? 'Choose ' + (/^[AEIOU]/.test(FORMATS[only.from].label) ? 'an ' : 'a ') + noun(only.from) : 'Choose a file';
  // The collapsed step 1: the file, or the format picked without a file.
  if (files.length) {
    const name = files.length === 1 ? files[0].name : files.length + ' files';
    stage.files([{ file: files.length === 1 ? files[0] : null, format: from, name, detail: (files.length === 1 ? fileKindName(files[0]) : FORMATS[from].name) + ' · ' + formatBytes(files.reduce((s, f) => s + f.size, 0)), action: { label: 'Change', run: change, tip: 'Pick a different file' } }]);
  } else if (from && !one) {
    stage.files([{ format: from, name: FORMATS[from].name, detail: 'No file yet. Pick a format below, then choose your file', action: { label: 'Change', run: change, tip: 'Pick a different kind of file' } }]);
  } else stage.files([]);
  if (from) {
    const top = mostUsed(from), rest = targets(from).filter((t) => !top.includes(t));
    $('convert-top').replaceChildren(...top.map((t) => targetCard(t, true)));
    $('convert-to').replaceChildren(...rest.map((t) => targetCard(t, false)));
    $('convert-rest-title').hidden = !rest.length;
    $('convert-to-title').textContent = files.length ? 'Pick what it becomes' : 'Pick what it becomes, then choose your file';
    $('convert-hint').textContent = files.length ? 'One click converts it and saves it to your downloads.' : 'Click a format and choose your file. It converts straight away.';
  }
  if (stage.state === 'loaded' && !from) stage.empty();
  steps(); title(); note(null);
  // Often next, for the route this page is about; the converter points to the
  // reference table instead.
  let next;
  if (one) next = linksBlock(asideLinks(active.id));
  else {
    next = el('section', 'aside-links');
    const a = el('a', 'link-button', 'See every conversion'); a.href = '#formats' + (from ? '?f=' + from : '');
    next.append(el('h2', '', 'Every route in one table'), a);
  }
  next.id = 'convert-next';
  $('convert-next').replaceWith(next);
}

function change() {
  generation++;
  files = []; last = null; pending = null;
  if (focused()) { stage.empty(); openPicker(); render(); return; }
  from = null; stage.empty(); render();
  $('convert-pick').focus({ preventScroll: true });
}

export function loadConvert(list) {
  last = null;
  closeSheet();
  const chosen = list.slice(0, 50);
  const formats = new Set(chosen.map(detectFormat));
  if (formats.has(null)) return fail(chosen.find((f) => !detectFormat(f)).name + ' isn’t a kind of file this site can open.', 'Open Every conversion to see the formats it knows.');
  if (formats.size > 1) return fail('These are different kinds of file.', 'Convert one kind at a time, like all Word files or all PNGs.');
  const format = [...formats][0];
  if (!targets(format).length) return fail('There’s nothing to convert ' + FORMATS[format].label + ' files into yet.', 'Open Every conversion to see what each format can become.');
  if (pending && !targets(format).includes(pending)) pending = null;
  files = chosen; from = format;
  // On a one-route page every file of that kind converts the same way.
  if (focused() && !pending) pending = only.to;
  if (stage.state !== 'loaded') stage.loaded();
  render();
  if (pending) run(pending);
  else $('convert-top').querySelector('button')?.focus({ preventScroll: true });
}

function fail(message, tip) {
  files = [];
  stage.error(message, { tip });
  render();
}

function pickTarget(to) {
  if (!files.length) { pending = to; render(); openPicker(); return; }
  run(to);
}

function openPicker() {
  $('convert-input').accept = from ? '.' + (from === 'jpg' ? 'jpg,.jpeg' : from === 'md' ? 'md,.markdown' : from === 'html' ? 'html,.htm' : from === 'heic' ? 'heic,.heif' : from) : acceptList();
  $('convert-input').click();
}

async function run(to) {
  if (!files.length) return;
  pending = null; lastTo = to;
  const version = ++generation;
  const input = files.slice();
  const cancel = () => { generation++; lastTo = null; if (focused()) { files = []; stage.empty(); } else stage.loaded(); render(); };
  const label = FORMATS[from].label + ' to ' + FORMATS[to].label;
  stage.working('Converting ' + label + '…', input.length > 1 ? 0 : null, cancel);
  const outputs = [], failed = [];
  for (const [i, file] of input.entries()) {
    const count = input.length > 1 ? ' (' + (i + 1) + ' of ' + input.length + ')' : '';
    try { outputs.push(...await convertFile(file, to, (step) => { if (version === generation) stage.working(step + count + '…', input.length > 1 ? i / input.length : null); })); }
    catch (error) { failed.push((input.length > 1 ? file.name + ': ' : '') + (error?.message || String(error))); }
    if (version !== generation) return;
    if (input.length > 1) stage.working('Converting ' + label + count + '…', (i + 1) / input.length);
  }
  if (!outputs.length) {
    lastTo = null;
    stage.error(failed.join(' ') || 'Nothing came out.', { tip: from === 'pdf' ? 'A scanned PDF has no text to copy; Read text from scans can help. A locked PDF needs its password removed first.' : 'Check that the file opens on your device, or try another format.', retry: focused() ? null : { label: 'Pick another format' } });
    if (focused()) files = [];
    render();
    return;
  }
  const zipName = (input.length === 1 ? input[0].name.replace(/\.[^.]+$/, '') : 'files') + '-' + to + '.zip';
  last = await saveAll(outputs, zipName);
  if (version !== generation) return;
  const before = input.reduce((s, f) => s + f.size, 0);
  stage.done({
    name: last.name, blob: last.blob,
    headline: FORMATS[from].label + ' ' + formatBytes(before) + ' → ' + FORMATS[to].label + ' ' + formatBytes(last.blob.size) + (outputs.length > 1 ? ' · ' + outputs.length + ' files in one ZIP' : ''),
    detail: failed.length ? 'Skipped: ' + failed.join(' ') : '',
    preview: outputs.length === 1 ? new File([outputs[0].blob], outputs[0].name, { type: outputs[0].blob.type }) : null,
    startLabel: 'Convert another',
    exclude: ['to-' + from],
  });
}

// One-step conversion from the homepage: the drop card shows the progress.
export async function quickConvertFile(file, to) {
  try {
    island.progress('Converting to ' + FORMATS[to].label, file.name, null);
    const outputs = await convertFile(file, to, (step) => island.progress(step, file.name, null));
    const saved = await saveAll(outputs, file.name.replace(/\.[^.]+$/, '') + '-' + to + '.zip');
    const kind = FORMATS[detectFormat(file)]?.label;
    island.done('Saved ' + saved.name, (kind ? kind + ' ' : '') + formatBytes(file.size) + ' → ' + (outputs.length > 1 ? 'ZIP ' : FORMATS[to].label + ' ') + formatBytes(saved.blob.size), { label: 'Save again', run: () => island.saveBlob(saved.blob, saved.name) });
  } catch (error) { island.fail('That didn’t work', error.message); }
}

fromLists();
$('convert-pick').addEventListener('click', () => { pending = focused() ? only.to : null; openPicker(); });
$('convert-all-open').addEventListener('click', () => ($('convert-all').hidden ? openSheet() : closeSheet()));
$('convert-all-close').addEventListener('click', () => { closeSheet(); $('convert-all-open').focus(); });
$('convert-filter').addEventListener('input', filterSheet);
$('convert-filter').addEventListener('keydown', (event) => {
  if (event.key === 'Escape') { closeSheet(); $('convert-all-open').focus(); }
  if (event.key === 'Enter') { event.preventDefault(); $('convert-from').querySelector('.chip:not([hidden])')?.click(); }
});
$('convert-input').addEventListener('change', () => { const list = [...$('convert-input').files]; $('convert-input').value = ''; if (list.length) loadConvert(list); });
dropZone($('convert-view'), loadConvert);
