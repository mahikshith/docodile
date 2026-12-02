// Numbers for the audio cutter: times typed as 1:23.4, the waveform outline,
// and fade gains. Pure, so it is tested without a browser.

// 83.4 → "1:23.4"; 3723 → "1:02:03.0".
export function formatTime(seconds) {
  const tenths = Math.round(Math.max(0, seconds) * 10);
  const h = Math.floor(tenths / 36000), m = Math.floor(tenths / 600) % 60, s = (tenths % 600) / 10;
  const ss = s.toFixed(1).padStart(4, '0');
  return h ? h + ':' + String(m).padStart(2, '0') + ':' + ss : m + ':' + ss;
}

// "1:23.4", "83.4", "1:02:03" → seconds. NaN when it isn't a time.
export function parseTime(text) {
  const parts = String(text).trim().replace(',', '.').split(':');
  if (!parts[0] || parts.length > 3 || parts.some((p) => !/^\d+(\.\d*)?$/.test(p))) return NaN;
  return parts.reduce((total, part) => total * 60 + Number(part), 0);
}

// Keep a start and end inside the sound, at least `min` seconds apart.
export function clampRange(start, end, duration, min = 0.1) {
  start = Math.max(0, Math.min(start, duration - min));
  end = Math.max(start + min, Math.min(end, duration));
  return { start, end };
}

// The loudest and quietest sample in each of `buckets` slices, for drawing.
export function peaks(channels, buckets) {
  const length = channels[0]?.length || 0, out = [];
  for (let b = 0; b < buckets; b++) {
    const from = Math.floor(b * length / buckets), to = Math.max(from + 1, Math.floor((b + 1) * length / buckets));
    let low = 0, high = 0;
    for (const data of channels) for (let i = from; i < to && i < length; i++) { const v = data[i]; if (v < low) low = v; if (v > high) high = v; }
    out.push([low, high]);
  }
  return out;
}

// Volume at `t` seconds into a clip `length` long, with straight fades.
export function fadeGain(t, length, fadeIn = 0, fadeOut = 0) {
  let gain = 1;
  if (fadeIn > 0 && t < fadeIn) gain = Math.min(gain, Math.max(0, t / fadeIn));
  if (fadeOut > 0 && t > length - fadeOut) gain = Math.min(gain, Math.max(0, (length - t) / fadeOut));
  return gain;
}

const WRITABLE = ['mp3', 'wav', 'flac', 'ogg', 'opus', 'm4a'];
// "Same as original" when we can write that format, otherwise MP3.
export const cutFormat = (name, wanted = 'keep') => {
  if (wanted !== 'keep') return wanted;
  const ext = (name.match(/\.([^.]+)$/)?.[1] || '').toLowerCase();
  return WRITABLE.includes(ext) ? ext : ext === 'aac' ? 'm4a' : 'mp3';
};
export const cutName = (name, ext) => (name.replace(/\.[^.]+$/, '') || 'audio') + '-cut.' + ext;
