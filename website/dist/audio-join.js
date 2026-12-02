// Joining sound files end to end, and making one louder or quieter. Each file
// is first turned into plain samples at one shared rate, the pieces are laid
// in a row, and the row is saved in the format you picked.
import * as libs from './libs.js';
import { convertAudio } from './conv-audio.js';

export const MAX_JOIN_FILES = 50;
// About two and a half hours of CD-quality stereo, held as plain samples.
export const MAX_JOIN_BYTES = 1_600_000_000;

// ---------- Pure helpers ----------

// The 44-byte header of a 16-bit WAV holding `bytes` of samples.
export function wavHeader(bytes, sampleRate, channels) {
  const head = new Uint8Array(44), view = new DataView(head.buffer);
  const text = (at, word) => { for (let i = 0; i < word.length; i++) head[at + i] = word.charCodeAt(i); };
  text(0, 'RIFF'); view.setUint32(4, 36 + bytes, true); text(8, 'WAVE'); text(12, 'fmt ');
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true); view.setUint32(28, sampleRate * channels * 2, true);
  view.setUint16(32, channels * 2, true); view.setUint16(34, 16, true);
  text(36, 'data'); view.setUint32(40, bytes, true);
  return head;
}

// Where the samples sit inside a WAV file: { offset, length }. Other chunks
// (LIST, fact…) can come before them, so the header isn't always 44 bytes.
export function wavData(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (at) => String.fromCharCode(bytes[at], bytes[at + 1], bytes[at + 2], bytes[at + 3]);
  if (bytes.length < 12 || tag(0) !== 'RIFF' || tag(8) !== 'WAVE') return null;
  for (let at = 12; at + 8 <= bytes.length;) {
    const size = view.getUint32(at + 4, true);
    if (tag(at) === 'data') return { offset: at + 8, length: Math.min(size, bytes.length - at - 8) };
    at += 8 + size + (size % 2);
  }
  return null;
}

// One rate and channel count that suits every file: the best any of them has,
// capped at 48 kHz stereo.
export function sharedShape(tracks) {
  const rate = Math.min(48000, Math.max(8000, ...tracks.map((t) => t.sampleRate || 44100)));
  return { sampleRate: [8000, 11025, 16000, 22050, 24000, 32000, 44100, 48000].find((r) => r >= rate) || 48000, channels: tracks.some((t) => (t.channels || 2) > 1) ? 2 : 1 };
}

// Decibels to a plain multiplier, and the loudest sample to the gain that
// brings it just under full volume.
export const gainOf = (db) => 10 ** (db / 20);
export const normaliseGain = (peak, target = 0.89) => peak > 0.0001 ? target / peak : 1;
// A soft ceiling so a boost never turns into harsh clipping.
export function limit(sample) { const a = Math.abs(sample); return a <= 0.9 ? sample : Math.sign(sample) * (0.9 + 0.1 * Math.tanh((a - 0.9) / 0.1)); }
export const joinedName = (first, ext) => (String(first || 'audio').replace(/\.[^.]+$/, '') || 'audio') + '-joined.' + ext;

// ---------- Browser work ----------

async function open(file) {
  const mb = await libs.media();
  const input = new mb.Input({ source: new mb.BlobSource(file), formats: mb.ALL_FORMATS });
  let track;
  try { track = await input.getPrimaryAudioTrack(); }
  catch { input.dispose?.(); throw new Error('Couldn’t read ' + file.name + '. It may be damaged, or not a sound file.'); }
  if (!track) { input.dispose?.(); throw new Error('There’s no sound in ' + file.name + '.'); }
  if (!(await track.canDecode())) { input.dispose?.(); throw new Error('This browser can’t play the sound in ' + file.name + '.'); }
  return { mb, input, track };
}

// { sampleRate, channels, seconds } for one file.
export async function audioInfo(file) {
  const { input, track } = await open(file);
  try { return { sampleRate: track.sampleRate, channels: track.numberOfChannels, seconds: await track.computeDuration() }; }
  finally { input.dispose?.(); }
}

// The file's samples as 16-bit PCM at the given shape, with an optional
// change made to every block of samples on the way.
async function samplesOf(file, { sampleRate, channels }, onProgress, process) {
  const { mb, input } = await open(file);
  try {
    const target = new mb.BufferTarget();
    const output = new mb.Output({ format: new mb.WavOutputFormat(), target });
    const conversion = await mb.Conversion.init({ input, output, video: { discard: true }, audio: { codec: 'pcm-s16', sampleRate, numberOfChannels: channels, forceTranscode: true, ...(process ? { process: process(mb) } : {}) }, tags: {}, showWarnings: false });
    if (!conversion.isValid) throw new Error('Couldn’t read the sound in ' + file.name + '.');
    conversion.onProgress = (p) => onProgress?.(p);
    await conversion.execute();
    const bytes = new Uint8Array(target.buffer), data = wavData(bytes);
    if (!data || !data.length) throw new Error('There’s no sound in ' + file.name + '.');
    return new Blob([bytes.subarray(data.offset, data.offset + data.length - (data.length % (channels * 2)))]);
  } finally { input.dispose?.(); }
}

// files in order → one Blob in format `to`. gap is seconds of silence between.
export async function joinAudio(files, to, { quality = 'high', gap = 0, onProgress } = {}) {
  if (files.length < 2) throw new Error('Add at least two sound files to join.');
  if (files.length > MAX_JOIN_FILES) throw new Error('Up to ' + MAX_JOIN_FILES + ' files at a time.');
  const infos = [];
  for (const file of files) infos.push(await audioInfo(file));
  const shape = sharedShape(infos);
  const perSecond = shape.sampleRate * shape.channels * 2;
  const seconds = infos.reduce((sum, i) => sum + (i.seconds || 0), 0) + gap * (files.length - 1);
  if (seconds * perSecond > MAX_JOIN_BYTES) throw new Error('Together these run about ' + Math.round(seconds / 60) + ' minutes. That’s too long to join in a browser tab; keep it under ' + Math.floor(MAX_JOIN_BYTES / perSecond / 60) + ' minutes.');
  const silence = gap > 0 ? new Blob([new Uint8Array(Math.round(gap * shape.sampleRate) * shape.channels * 2)]) : null;
  const parts = [];
  for (const [i, file] of files.entries()) {
    if (i && silence) parts.push(silence);
    parts.push(await samplesOf(file, shape, (p) => onProgress?.('Reading ' + (i + 1) + ' of ' + files.length, (i + p) / files.length * 0.6)));
  }
  const size = parts.reduce((sum, p) => sum + p.size, 0);
  const wav = new File([wavHeader(size, shape.sampleRate, shape.channels), ...parts], 'joined.wav', { type: 'audio/wav' });
  if (to === 'wav') return { blob: wav, seconds: size / perSecond };
  const blob = await convertAudio(wav, to, { quality, keepTags: false, onProgress: (p) => onProgress?.('Saving', 0.6 + p * 0.4) });
  return { blob, seconds: size / perSecond };
}

// The loudest sample in the file, 0 to 1.
export async function peakOf(file, onProgress) {
  const { mb, input, track } = await open(file);
  try {
    const sink = new mb.AudioSampleSink(track), total = (await track.computeDuration()) || 1;
    let peak = 0;
    for await (const sample of sink.samples()) {
      const frames = sample.numberOfFrames, data = new Float32Array(frames);
      for (let c = 0; c < sample.numberOfChannels; c++) {
        sample.copyTo(data, { planeIndex: c, format: 'f32-planar' });
        for (let i = 0; i < frames; i++) { const v = Math.abs(data[i]); if (v > peak) peak = v; }
      }
      onProgress?.(Math.min(1, sample.timestamp / total));
      sample.close();
    }
    return peak;
  } finally { input.dispose?.(); }
}

// Saves the file with every sample multiplied by `gain`.
export async function changeVolume(file, to, gain, { quality = 'high', onProgress } = {}) {
  const info = await audioInfo(file);
  const shape = sharedShape([info]);
  if ((info.seconds || 0) * shape.sampleRate * shape.channels * 2 > MAX_JOIN_BYTES) throw new Error('This file is too long to change in a browser tab.');
  const process = (mb) => (sample) => {
    const frames = sample.numberOfFrames, channels = sample.numberOfChannels;
    const data = new Float32Array(frames * channels);
    for (let c = 0; c < channels; c++) sample.copyTo(data.subarray(c * frames, (c + 1) * frames), { planeIndex: c, format: 'f32-planar' });
    for (let i = 0; i < data.length; i++) data[i] = limit(data[i] * gain);
    return new mb.AudioSample({ data, format: 'f32-planar', numberOfChannels: channels, sampleRate: sample.sampleRate, timestamp: sample.timestamp });
  };
  const pcm = await samplesOf(file, shape, (p) => onProgress?.(p * 0.6), process);
  const wav = new File([wavHeader(pcm.size, shape.sampleRate, shape.channels), pcm], 'louder.wav', { type: 'audio/wav' });
  if (to === 'wav') return wav;
  return convertAudio(wav, to, { quality, keepTags: false, onProgress: (p) => onProgress?.(0.6 + p * 0.4) });
}
