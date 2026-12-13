// Pages for joining sound files and changing how loud one is. Built by
// dev-ui.js, which passes its small DOM helpers in.
import { joinAudio, audioInfo, peakOf, changeVolume, gainOf, normaliseGain, joinedName, MAX_JOIN_FILES } from './audio-join.js';
import { formatTime, cutFormat } from './audio-cut.js';
import { formatBytes } from './files.js';
import { saveBlob } from './island.js';
import { dropCard } from './stage.js';

const FORMATS = [['mp3', 'MP3'], ['m4a', 'M4A'], ['wav', 'WAV'], ['ogg', 'OGG'], ['flac', 'FLAC']];
const ACCEPT = 'audio/*,video/mp4,video/quicktime,video/webm,.mp3,.m4a,.wav,.flac,.ogg,.opus,.aac,.mp4,.mov,.mkv,.webm';
const isSound = (file) => /^(audio|video)\//.test(file.type) || /\.(mp3|m4a|wav|flac|ogg|opus|aac|weba|mp4|mov|mkv|webm)$/i.test(file.name);

export function audioJoinPage({ el, button, note, onDrop }) {
  let items = [], busy = false;
  const status = note('');
  const list = el('ol', { class: 'join-list' });
  const input = el('input', { type: 'file', accept: ACCEPT, multiple: true, hidden: true, onchange: () => { add([...input.files]); input.value = ''; } });
  const gap = el('select', {}, new Option('None', '0'), new Option('Half a second', '0.5'), new Option('1 second', '1'), new Option('2 seconds', '2'));
  const format = el('select', {}, FORMATS.map(([v, t]) => new Option(t, v)));
  const pick = button('Add sound files', () => input.click(), { primary: true });
  const run = button('Join and save', () => join(), { primary: true });
  const options = el('div', { class: 'dev-row', hidden: true }, el('label', {}, 'Silence between ', gap), el('label', {}, 'Save as ', format));
  const runRow = el('div', { class: 'dev-row bottom-action', hidden: true }, run);
  const card = dropCard(pick, 'Two or more songs, voice notes or recordings. They are joined in the order shown.', { many: true });
  card.append(input);

  const say = (text, bad = false) => { status.textContent = text; status.classList.toggle('dev-bad', bad); };
  function draw() {
    list.replaceChildren(...items.map((item, i) => {
      const move = (by) => () => { const to = i + by; if (to < 0 || to >= items.length || busy) return; [items[i], items[to]] = [items[to], items[i]]; draw(); };
      return el('li', {}, el('span', { class: 'join-name' }, item.file.name), el('span', { class: 'dev-note' }, (item.seconds ? formatTime(item.seconds).replace(/\.\d$/, '') + ' · ' : '') + formatBytes(item.file.size)),
        el('span', { class: 'join-buttons' }, button('↑', move(-1), { tip: 'Move up' }), button('↓', move(1), { tip: 'Move down' }), button('Remove', () => { if (busy) return; items.splice(i, 1); draw(); })));
    }));
    options.hidden = runRow.hidden = items.length < 2;
    card.compact(items.length > 0, 'Add more');
    if (!busy) {
      const total = items.reduce((sum, item) => sum + (item.seconds || 0), 0);
      say(items.length === 0 ? '' : items.length === 1 ? 'Add at least one more file to join.' : items.length + ' files, about ' + formatTime(total).replace(/\.\d$/, '') + ' in all. Use the arrows to change the order.');
    }
  }
  async function add(files) {
    const sound = files.filter(isSound), skipped = files.length - sound.length;
    const room = MAX_JOIN_FILES - items.length;
    for (const file of sound.slice(0, room)) {
      const item = { file, seconds: 0 };
      items.push(item); draw();
      try { item.seconds = (await audioInfo(file)).seconds || 0; }
      catch (error) { items = items.filter((x) => x !== item); draw(); say(error.message, true); return; }
    }
    draw();
    if (sound.length > room) say('Only the first ' + MAX_JOIN_FILES + ' files were kept.', true);
    else if (skipped) say(skipped + (skipped === 1 ? ' file wasn’t' : ' files weren’t') + ' sound, so ' + (skipped === 1 ? 'it was' : 'they were') + ' left out.', true);
  }
  async function join() {
    if (busy || items.length < 2) return;
    busy = true; run.disabled = true;
    const to = format.value;
    try {
      const { blob, seconds } = await joinAudio(items.map((item) => item.file), to, { gap: Number(gap.value), onProgress: (step, done) => { run.textContent = step + ' · ' + Math.round(done * 100) + '%'; } });
      const name = joinedName(items[0].file.name, to);
      saveBlob(blob, name);
      busy = false;
      say('Saved ' + name + ' · ' + formatTime(seconds).replace(/\.\d$/, '') + ' · ' + formatBytes(blob.size));
    } catch (error) { busy = false; say(error.message || 'Couldn’t join these files.', true); }
    run.disabled = false; run.textContent = 'Join and save';
  }
  onDrop?.((first, all) => add(all || [first]));
  return [card, status, list, options, runRow];
}

const CHANGES = [['max', 'As loud as it goes, without distortion'], ['3', 'A little louder (+3 dB)'], ['6', 'Twice as loud (+6 dB)'], ['10', 'Much louder (+10 dB)'], ['-3', 'A little quieter (−3 dB)'], ['-6', 'Half as loud (−6 dB)'], ['-10', 'Much quieter (−10 dB)']];
export function audioVolumePage({ el, button, note, onDrop }) {
  let file = null, busy = false;
  const status = note('');
  const input = el('input', { type: 'file', accept: ACCEPT, hidden: true, onchange: () => { if (input.files[0]) load(input.files[0]); input.value = ''; } });
  const change = el('select', {}, CHANGES.map(([v, t]) => new Option(t, v)));
  const format = el('select', {}, new Option('Same as original', 'keep'), ...FORMATS.map(([v, t]) => new Option(t, v)));
  const pick = button('Choose a file', () => input.click(), { primary: true });
  const run = button('Change volume and save', () => go(), { primary: true });
  const options = el('div', { class: 'dev-row', hidden: true }, el('label', {}, 'Make it ', change), el('label', {}, 'Save as ', format));
  const runRow = el('div', { class: 'dev-row bottom-action', hidden: true }, run);
  const card = dropCard(pick, 'A song, voice note or recording that is too quiet or too loud.');
  card.append(input);
  const say = (text, bad = false) => { status.textContent = text; status.classList.toggle('dev-bad', bad); };
  function load(next) {
    if (busy) return;
    if (!isSound(next)) { say('That isn’t a sound file. Try MP3, M4A, WAV, FLAC or OGG.', true); return; }
    file = next; options.hidden = runRow.hidden = false; card.compact(true, 'Choose another');
    say(file.name + ' · ' + formatBytes(file.size));
  }
  async function go() {
    if (busy || !file) return;
    busy = true; run.disabled = true;
    const to = cutFormat(file.name, format.value);
    try {
      let gain, told = '';
      if (change.value === 'max') {
        const peak = await peakOf(file, (p) => { run.textContent = 'Listening · ' + Math.round(p * 100) + '%'; });
        gain = normaliseGain(peak);
        if (peak <= 0.0001) throw new Error('This file is silent, so there’s nothing to turn up.');
        if (gain < 1.03) { busy = false; run.disabled = false; run.textContent = 'Change volume and save'; say('This is already as loud as it can go without distortion. Nothing was changed.'); return; }
        told = 'Turned up ' + (20 * Math.log10(gain)).toFixed(1) + ' dB';
      } else { gain = gainOf(Number(change.value)); told = (Number(change.value) > 0 ? 'Turned up ' : 'Turned down ') + Math.abs(Number(change.value)) + ' dB'; }
      const blob = await changeVolume(file, to, gain, { onProgress: (p) => { run.textContent = 'Saving · ' + Math.round(p * 100) + '%'; } });
      const name = (file.name.replace(/\.[^.]+$/, '') || 'audio') + (gain >= 1 ? '-louder.' : '-quieter.') + to;
      saveBlob(blob, name);
      say(told + ' · saved ' + name + ' · ' + formatBytes(blob.size));
    } catch (error) { say(error.message || 'Couldn’t change this file.', true); }
    busy = false; run.disabled = false; run.textContent = 'Change volume and save';
  }
  onDrop?.((first) => load(first));
  return [card, status, options, runRow];
}
