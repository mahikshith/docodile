import test from 'node:test';
import assert from 'node:assert/strict';
import { wipeSound, wipeMovie, wipeMedia, MEDIA_FILE } from '../dist/media-meta.js';

const enc = new TextEncoder();
const join = (...parts) => { const out = new Uint8Array(parts.reduce((sum, p) => sum + p.length, 0)); let at = 0; for (const p of parts) { out.set(p, at); at += p.length; } return out; };
const be = (n) => Uint8Array.of(n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255);
const le = (n) => Uint8Array.of(n & 255, (n >>> 8) & 255, (n >>> 16) & 255, n >>> 24);
const box = (type, ...parts) => { const body = join(...parts); return join(be(body.length + 8), Uint8Array.from(type, (c) => c.charCodeAt(0)), body); };
const labels = (items) => items.map((item) => item.label + '=' + item.detail);

// Three fake MP3 frames: a sync word followed by filler.
const SOUND = join(...[1, 2, 3].map((n) => join(Uint8Array.of(0xff, 0xfb, 0x90, 0x00), new Uint8Array(100).fill(n))));

test('MP3: tags at both ends are found and removed, the sound is untouched', () => {
  const frame = (id, text) => join(enc.encode(id), be(text.length + 1), Uint8Array.of(0, 0, 0), enc.encode(text));
  const frames = join(frame('TIT2', 'Demo'), frame('TPE1', 'Jane Doe'), frame('TSSE', 'SomeApp 1.0'));
  const size = frames.length + 20; // with padding
  const tag = join(enc.encode('ID3'), Uint8Array.of(3, 0, 0, 0, 0, size >> 7, size & 127), frames, new Uint8Array(20));
  const old = join(enc.encode('TAG'), new Uint8Array(125)); old.set(enc.encode('Old title'), 3); old[127] = 255;
  const result = wipeSound(join(tag, SOUND, old));
  assert.deepEqual(labels(result.items), ['Title=Demo', 'Artist=Jane Doe', 'Made with=SomeApp 1.0', 'Title=Old title']);
  assert.equal(result.items[1].risk, 'high');
  assert.deepEqual([...result.bytes], [...SOUND]);
  assert.deepEqual(wipeSound(result.bytes).items, []);
});

test('MP3: text in UTF-16 and a comment frame read correctly', () => {
  const utf16 = (text) => join(Uint8Array.of(1, 0xff, 0xfe), ...[...text].map((c) => Uint8Array.of(c.charCodeAt(0) & 255, c.charCodeAt(0) >> 8)));
  const title = utf16('Olá'), note = join(Uint8Array.of(0), enc.encode('eng'), Uint8Array.of(0), enc.encode('made at home'));
  const frames = join(enc.encode('TIT2'), be(title.length), Uint8Array.of(0, 0), title, enc.encode('COMM'), be(note.length), Uint8Array.of(0, 0), note);
  const result = wipeSound(join(enc.encode('ID3'), Uint8Array.of(3, 0, 0, 0, 0, 0, frames.length), frames, SOUND));
  assert.deepEqual(labels(result.items), ['Title=Olá', 'Comment=made at home']);
});

test('a text file renamed to .mp3, an empty file and an Ogg file are refused', () => {
  assert.throws(() => wipeSound(enc.encode('just some words, no sound')), /doesn’t look like a sound file/);
  assert.throws(() => wipeSound(new Uint8Array(0)), /empty/);
  assert.throws(() => wipeSound(join(enc.encode('OggS'), new Uint8Array(40))), /aren’t supported yet/);
});

test('FLAC: comments and pictures go, the stream description stays', () => {
  const block = (type, data, last) => join(Uint8Array.of(type | (last ? 0x80 : 0), data.length >> 16, (data.length >> 8) & 255, data.length & 255), data);
  const comment = (text) => join(le(text.length), enc.encode(text));
  const info = new Uint8Array(34).fill(7), frames = Uint8Array.of(0xff, 0xf8, 1, 2, 3, 4, 5);
  const notes = join(comment('libTest 1.0'), le(2), comment('ARTIST=Jane'), comment('location=Lisbon'));
  const result = wipeSound(join(enc.encode('fLaC'), block(0, info), block(4, notes), block(6, new Uint8Array(2000)), block(1, new Uint8Array(64), true), frames));
  assert.deepEqual(labels(result.items), ['Made with=libTest 1.0', 'Artist=Jane', 'Location=Lisbon', 'Cover picture=2 KB']);
  assert.deepEqual([...result.bytes], [...join(enc.encode('fLaC'), block(0, info, true), frames)]);
  assert.throws(() => wipeSound(join(enc.encode('fLaC'), block(0, info), Uint8Array.of(4, 0, 9, 9))), /damaged/);
});

test('WAV: notes go, the sound and its size fields stay right', () => {
  const chunk = (id, data) => join(enc.encode(id), le(data.length), data, new Uint8Array(data.length & 1));
  const fmt = chunk('fmt ', new Uint8Array(16).fill(1)), data = chunk('data', Uint8Array.of(1, 2, 3, 4, 5)); // odd length, so one pad byte
  const info = chunk('LIST', join(enc.encode('INFO'), chunk('IART', enc.encode('Jane\0')), chunk('ISFT', enc.encode('SomeApp'))));
  const body = join(enc.encode('WAVE'), fmt, info, chunk('JUNK', new Uint8Array(10)), data, chunk('iXML', enc.encode('<x/>')));
  const result = wipeSound(join(enc.encode('RIFF'), le(body.length), body));
  assert.deepEqual(labels(result.items), ['Artist=Jane', 'Made with=SomeApp', 'Recorder notes=4 bytes']);
  const clean = join(enc.encode('WAVE'), fmt, data);
  assert.deepEqual([...result.bytes], [...join(enc.encode('RIFF'), le(clean.length), clean)]);
  assert.deepEqual(wipeSound(result.bytes).items, []);
});

test('MP4: location, dates and camera notes are blanked without moving anything', async () => {
  const text = (value) => join(Uint8Array.of(0, value.length, 0x15, 0xc7), enc.encode(value));
  const mvhd = box('mvhd', be(0), be(3_800_000_000), be(3_800_000_001), new Uint8Array(88));
  const hdlr = box('hdlr', be(0), be(0), enc.encode('vide'), new Uint8Array(12), enc.encode('ActionCam AVC\0'));
  const entry = new Uint8Array(78); entry[42] = 8; entry.set(enc.encode('MyCodec1'), 43);
  const stsd = box('stsd', be(0), be(1), box('avc1', entry));
  const trak = box('trak', box('tkhd', be(0), be(3_800_000_000), be(3_800_000_000), new Uint8Array(72)), box('mdia', hdlr, box('minf', box('stbl', stsd))));
  const udta = box('udta', box('©xyz', text('+38.7223-009.1393/')), box('©mak', text('ActionCam')));
  const mdat = box('mdat', new Uint8Array(300).fill(9));
  const source = join(box('ftyp', enc.encode('isom'), be(512)), box('moov', mvhd, trak, udta), box('uuid', new Uint8Array(40).fill(5)), mdat);
  const file = new File([source], 'clip.mp4');
  const result = await wipeMedia(file);
  assert.deepEqual(labels(result.found), ['Created on=2024-05-31 11:33 UTC', 'Location=+38.7223-009.1393/', 'Camera make=ActionCam', 'Extra data=from the camera or app, 48 bytes', 'Track names=ActionCam AVC', 'Made with=MyCodec1']);
  assert.equal(result.found[1].risk, 'high');
  assert.deepEqual(result.remaining, []);
  const clean = new Uint8Array(await result.bytes.arrayBuffer());
  assert.equal(clean.length, source.length);
  assert.deepEqual([...clean.subarray(clean.length - mdat.length)], [...mdat]);
  const words = new TextDecoder('latin1').decode(clean);
  for (const secret of ['38.7223', 'ActionCam', 'MyCodec1']) assert.ok(!words.includes(secret), secret);
  assert.ok(words.includes('vide') && words.includes('avc1'));
});

test('an HEIC picture is not treated as a video, and file names are matched', async () => {
  const heic = new File([join(box('ftyp', enc.encode('heic'), be(0)), box('meta', new Uint8Array(20)))], 'photo.mp4');
  await assert.rejects(() => wipeMovie(heic), /picture, not a video/);
  assert.ok(MEDIA_FILE.test('Song.MP3') && MEDIA_FILE.test('clip.mov') && !MEDIA_FILE.test('notes.txt'));
});
