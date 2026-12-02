import test from 'node:test';
import assert from 'node:assert/strict';
import { formatTime, parseTime, clampRange, peaks, fadeGain, cutFormat, cutName } from '../dist/audio-cut.js';

test('times read and write as minutes and seconds', () => {
  assert.equal(formatTime(83.44), '1:23.4');
  assert.equal(formatTime(5), '0:05.0');
  assert.equal(formatTime(3723), '1:02:03.0');
  assert.equal(parseTime('1:23.4'), 83.4);
  assert.equal(parseTime('83,5'), 83.5);
  assert.equal(parseTime('1:02:03'), 3723);
  assert.ok(Number.isNaN(parseTime('abc')));
  assert.ok(Number.isNaN(parseTime('')));
  assert.equal(parseTime(formatTime(61.2)), 61.2);
});

test('a range stays inside the sound', () => {
  assert.deepEqual(clampRange(-3, 50, 30), { start: 0, end: 30 });
  const r = clampRange(29.99, 10, 30);
  assert.ok(r.start < r.end && r.end <= 30);
});

test('peaks give the high and low of each slice', () => {
  const data = new Float32Array([0, 0.5, -0.2, 0, 0.9, -0.8, 0.1, 0]);
  assert.deepEqual(peaks([data], 2).map(([a, b]) => [Math.round(a * 10), Math.round(b * 10)]), [[-2, 5], [-8, 9]]);
});

test('fades ramp in and out', () => {
  assert.equal(fadeGain(0, 10, 2, 2), 0);
  assert.equal(fadeGain(1, 10, 2, 2), 0.5);
  assert.equal(fadeGain(5, 10, 2, 2), 1);
  assert.equal(fadeGain(9.5, 10, 2, 2), 0.25);
  assert.equal(fadeGain(5, 10), 1);
});

test('the saved format follows the original when we can write it', () => {
  assert.equal(cutFormat('song.flac'), 'flac');
  assert.equal(cutFormat('talk.aac'), 'm4a');
  assert.equal(cutFormat('clip.mp4'), 'mp3');
  assert.equal(cutFormat('song.flac', 'wav'), 'wav');
  assert.equal(cutName('My song.mp3', 'mp3'), 'My song-cut.mp3');
});
