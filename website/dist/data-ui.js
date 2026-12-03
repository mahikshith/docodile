// The developer data page: paste or open JSON, YAML, TOML, XML, JSON Lines,
// CSV or TSV and see it as any of the others, live.
import * as data from './conv-data.js';
import { convertText, guessFormat } from './conv-struct.js';
import { saveBlob } from './island.js';
import { dropZone } from './files.js';

const $ = (id) => document.getElementById(id);
const EXT = { json: 'json', yaml: 'yaml', toml: 'toml', xml: 'xml', jsonl: 'jsonl', csv: 'csv', tsv: 'tsv', sql: 'sql' };
const MIME = { json: 'application/json', yaml: 'application/yaml', toml: 'application/toml', xml: 'application/xml', jsonl: 'application/jsonl', csv: 'text/csv', tsv: 'text/tab-separated-values', sql: 'application/sql' };
let timer, run = 0, name = 'data';

export function showData(tool) {
  if (!tool) return;
  $('data-title').textContent = tool.title;
  $('data-description').textContent = tool.description;
  // #data-convert?from=yaml&to=json presets the two menus.
  const params = new URLSearchParams(location.hash.split('?')[1] || '');
  if (EXT[params.get('from')] && params.get('from') !== 'sql') $('data-from').value = params.get('from');
  if (EXT[params.get('to')]) $('data-to').value = params.get('to');
  refresh();
}

function source() { return $('data-from').value === 'auto' ? guessFormat($('data-in').value) : $('data-from').value; }

async function refresh() {
  const mine = ++run, text = $('data-in').value, from = source(), to = $('data-to').value;
  $('data-guess').textContent = $('data-from').value === 'auto' && from ? 'Looks like ' + $('data-from').querySelector('option[value="' + from + '"]').textContent : '';
  $('data-error').hidden = true;
  if (!text.trim()) { $('data-out').value = ''; buttons(); return; }
  try {
    // Same format in and out tidies it: JSON gets indented, YAML normalised.
    const out = await convertText(text, from, to, { data });
    if (mine !== run) return;
    $('data-out').value = out;
  } catch (error) {
    if (mine !== run) return;
    $('data-out').value = '';
    $('data-error').textContent = error.message || 'That didn’t convert.';
    $('data-error').hidden = false;
  }
  buttons();
}

function buttons() { $('data-copy').disabled = $('data-save').disabled = !$('data-out').value; }
const later = () => { clearTimeout(timer); timer = setTimeout(refresh, 200); };

export async function loadData(files) {
  const file = files[0];
  if (!file) return;
  if (file.size > 20_000_000) { $('data-error').textContent = 'That file is over 20 MB. Use Convert for big files.'; $('data-error').hidden = false; return; }
  name = file.name.replace(/\.[^.]+$/, '') || 'data';
  const ext = (file.name.split('.').pop() || '').toLowerCase();
  const from = { yml: 'yaml', ndjson: 'jsonl' }[ext] || ext;
  $('data-from').value = EXT[from] && from !== 'sql' ? from : 'auto';
  $('data-in').value = (await file.text()).replace(/^﻿/, '');
  refresh();
}

$('data-in').addEventListener('input', later);
$('data-from').addEventListener('change', refresh);
$('data-to').addEventListener('change', refresh);
$('data-open').addEventListener('click', () => $('data-input').click());
$('data-input').addEventListener('change', () => { const list = [...$('data-input').files]; $('data-input').value = ''; loadData(list); });
$('data-swap').addEventListener('click', () => {
  const to = $('data-to').value, from = source();
  if (!$('data-out').value || to === 'sql' || !from) return;
  $('data-in').value = $('data-out').value;
  $('data-from').value = to;
  $('data-to').value = from;
  refresh();
});
$('data-copy').addEventListener('click', async (event) => {
  try { await navigator.clipboard.writeText($('data-out').value); event.currentTarget.textContent = 'Copied'; }
  catch { event.currentTarget.textContent = 'Couldn’t copy'; }
  const button = event.currentTarget; setTimeout(() => { button.textContent = 'Copy'; }, 1400);
});
$('data-save').addEventListener('click', () => {
  const to = $('data-to').value;
  saveBlob(new Blob([$('data-out').value], { type: MIME[to] + ';charset=utf-8' }), name + '.' + EXT[to]);
});
dropZone($('data-view'), loadData);
