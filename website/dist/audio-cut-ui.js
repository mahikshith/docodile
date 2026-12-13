// The audio cutter page: a waveform with two handles, typed times, a preview
// that plays only the kept part, fades, and saving through convertAudio.
// Built by dev-ui.js, which passes its small DOM helpers in.
import { formatTime, parseTime, clampRange, peaks, fadeGain, cutFormat, cutName } from './audio-cut.js';
import { saveBlob } from './island.js';
import { dropCard } from './stage.js';

const WAVE_LIMIT = 300_000_000; // bigger files are cut by typed times, without a waveform
const FORMATS = [['keep', 'Same as original'], ['mp3', 'MP3'], ['m4a', 'M4A'], ['wav', 'WAV'], ['ogg', 'OGG'], ['flac', 'FLAC']];

export function audioCutPage({ el, button, note, pickFile, onDrop }) {
  let file = null, duration = 0, buffer = null, outline = null, range = { start: 0, end: 0 };
  let context = null, playing = null, dragging = null, generation = 0;
  const status = note('');
  const canvas = el('canvas', { class: 'audio-wave', width: 900, height: 140, 'aria-label': 'Waveform. Drag the edges to choose the part to keep', hidden: true });
  const start = el('input', { class: 'text-input time-input', 'aria-label': 'Start time', inputMode: 'decimal' });
  const end = el('input', { class: 'text-input time-input', 'aria-label': 'End time', inputMode: 'decimal' });
  const length = el('span', { class: 'dev-note' });
  const fadeIn = el('select', {}, new Option('None', '0'), new Option('1 second', '1'), new Option('3 seconds', '3'));
  const fadeOut = el('select', {}, new Option('None', '0'), new Option('1 second', '1'), new Option('3 seconds', '3'));
  const format = el('select', {}, FORMATS.map(([v, t]) => new Option(t, v)));
  const play = button('▶ Play the part', () => (playing ? stop() : preview()), { tip: 'Hear just the part you keep, with fades' });
  const save = button('Cut and save', () => run(), { primary: true });
  const controls = el('div', { class: 'audio-controls', hidden: true },
    el('div', { class: 'dev-row' }, el('label', {}, 'From ', start), el('label', {}, 'to ', end), length, play),
    el('div', { class: 'dev-row' }, el('label', {}, 'Fade in ', fadeIn), el('label', {}, 'Fade out ', fadeOut), el('label', {}, 'Save as ', format)),
    el('div', { class: 'dev-row bottom-action' }, save));

  const x = (t) => (t / duration) * canvas.width;
  function draw() {
    if (!outline) return;
    const c = canvas.getContext('2d'), { width, height } = canvas, mid = height / 2;
    const style = getComputedStyle(canvas), ink = style.color || '#222';
    c.clearRect(0, 0, width, height);
    c.fillStyle = ink; c.globalAlpha = 1;
    outline.forEach(([low, high], i) => {
      const t = (i + 0.5) / outline.length * duration;
      c.globalAlpha = t >= range.start && t <= range.end ? 0.85 : 0.22;
      c.fillRect(i, mid - high * mid, 1, Math.max(1, (high - low) * mid));
    });
    c.globalAlpha = 1; c.fillStyle = style.getPropertyValue('--focus').trim() || '#3554f5';
    for (const t of [range.start, range.end]) c.fillRect(Math.round(x(t)) - 1.5, 0, 3, height);
    if (playing?.at !== undefined) { c.fillStyle = ink; c.fillRect(Math.round(x(playing.at)), 0, 1, height); }
  }
  function show() {
    start.value = formatTime(range.start); end.value = formatTime(range.end);
    length.textContent = 'Keeps ' + formatTime(range.end - range.start) + ' of ' + formatTime(duration);
    draw();
  }
  function setRange(a, b) { range = clampRange(a, b, duration); stop(); show(); }
  for (const [input, which] of [[start, 'start'], [end, 'end']]) {
    input.addEventListener('change', () => {
      const t = parseTime(input.value);
      if (Number.isNaN(t)) { show(); return; }
      setRange(which === 'start' ? t : range.start, which === 'end' ? t : range.end);
    });
  }
  const timeAt = (event) => { const box = canvas.getBoundingClientRect(); return Math.max(0, Math.min(1, (event.clientX - box.left) / box.width)) * duration; };
  canvas.addEventListener('pointerdown', (event) => {
    const t = timeAt(event);
    dragging = Math.abs(t - range.start) <= Math.abs(t - range.end) ? 'start' : 'end';
    canvas.setPointerCapture(event.pointerId);
    setRange(dragging === 'start' ? t : range.start, dragging === 'end' ? t : range.end);
  });
  canvas.addEventListener('pointermove', (event) => {
    if (!dragging) return;
    const t = timeAt(event);
    setRange(dragging === 'start' ? t : range.start, dragging === 'end' ? t : range.end);
  });
  for (const type of ['pointerup', 'pointercancel']) canvas.addEventListener(type, () => { dragging = null; });
  for (const select of [fadeIn, fadeOut]) select.addEventListener('change', stop);

  function stop() {
    if (!playing) return;
    try { playing.source.stop(); } catch { /* already ended */ }
    cancelAnimationFrame(playing.frame); playing = null; play.textContent = '▶ Play the part'; draw();
  }
  async function preview() {
    if (!buffer) { status.textContent = 'This file is too big to preview here. The cut still works.'; return; }
    context ||= new AudioContext();
    await context.resume();
    const source = context.createBufferSource(), gain = context.createGain(), span = range.end - range.start, now = context.currentTime;
    source.buffer = buffer; source.connect(gain).connect(context.destination);
    const fi = Number(fadeIn.value), fo = Number(fadeOut.value);
    // Steps every 50 ms follow the same fade as the saved file.
    for (let t = 0; t <= span; t += 0.05) gain.gain.setValueAtTime(fadeGain(t, span, fi, fo), now + t);
    source.start(now, range.start, span);
    playing = { source, at: range.start, frame: 0 };
    play.textContent = '■ Stop';
    const tick = () => { if (!playing) return; playing.at = range.start + (context.currentTime - now); draw(); playing.frame = requestAnimationFrame(tick); };
    tick();
    source.onended = () => { if (playing?.source === source) stop(); };
  }

  async function read(next) {
    const version = ++generation;
    stop(); status.textContent = 'Reading ' + next.name + '…'; status.classList.remove('dev-bad');
    try {
      const { probeAudio } = await import('./conv-audio.js');
      const info = await probeAudio(next);
      if (!info || !info.duration) throw new Error('No sound found in ' + next.name + '.');
      let decoded = null, drawn = null;
      if (next.size <= WAVE_LIMIT) {
        try {
          context ||= new AudioContext();
          decoded = await context.decodeAudioData(await next.arrayBuffer());
          drawn = peaks(Array.from({ length: decoded.numberOfChannels }, (_, i) => decoded.getChannelData(i)), canvas.width);
        } catch { decoded = null; }
      }
      if (version !== generation) return;
      file = next; duration = info.duration; buffer = decoded; outline = drawn;
      range = { start: 0, end: duration };
      canvas.hidden = !outline; controls.hidden = false; play.disabled = !buffer;
      status.textContent = next.name + (info.video ? ' (only the sound is kept)' : '') + (outline ? '. Drag the blue edges, or type the times.' : '. Type the times to keep.');
      card.compact(true, 'Choose another');
      show();
    } catch (error) { if (version === generation) { status.textContent = error.message || 'Couldn’t read that file.'; status.classList.add('dev-bad'); } }
  }

  async function run() {
    if (!file) return;
    stop(); save.disabled = true; status.classList.remove('dev-bad');
    const to = cutFormat(file.name, format.value);
    try {
      const { convertAudio } = await import('./conv-audio.js');
      const blob = await convertAudio(file, to, {
        cut: { start: range.start, end: range.end, fadeIn: Number(fadeIn.value), fadeOut: Number(fadeOut.value) },
        onProgress: (p) => { status.textContent = 'Cutting… ' + Math.round(p * 100) + '%'; },
      });
      saveBlob(blob, cutName(file.name, to));
      status.textContent = 'Saved ' + cutName(file.name, to) + ', ' + formatTime(range.end - range.start) + ' long.';
    } catch (error) { status.textContent = error.message || 'Couldn’t cut this file.'; status.classList.add('dev-bad'); }
    finally { save.disabled = false; }
  }

  onDrop(read);
  const input = pickFile('audio/*,video/mp4,video/quicktime,video/webm,video/x-matroska,.mp3,.m4a,.aac,.flac,.ogg,.opus,.wav,.weba,.mkv,.mov', read);
  const card = dropCard(button('Choose audio', () => input.click(), { primary: true }), 'A song, voice note or video: MP3, M4A, WAV, FLAC, OGG, MP4 and more.');
  card.append(input);
  return [card, status, canvas, controls];
}
