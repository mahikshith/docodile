import test from 'node:test';
import assert from 'node:assert/strict';
import { wavHeader, wavData, sharedShape, gainOf, normaliseGain, limit, joinedName } from '../dist/audio-join.js';

test('WAV headers are written and found again, even with extra chunks in front', () => {
  const head = wavHeader(1000, 44100, 2);
  assert.equal(head.length, 44);
  const file = new Uint8Array(44 + 1000); file.set(head);
  assert.deepEqual(wavData(file), { offset: 44, length: 1000 });
  const view = new DataView(head.buffer);
  assert.equal(view.getUint32(24, true), 44100); assert.equal(view.getUint16(22, true), 2); assert.equal(view.getUint32(28, true), 176400);
  // A LIST chunk (odd length, so padded) before the samples.
  const list = new Uint8Array([...head.subarray(0, 36), 76, 73, 83, 84, 3, 0, 0, 0, 1, 2, 3, 0, 100, 97, 116, 97, 4, 0, 0, 0, 9, 9, 9, 9]);
  assert.deepEqual(wavData(list), { offset: 56, length: 4 });
  assert.equal(wavData(new Uint8Array(50)), null);
  // A header that claims more than the file holds is cut to what is there.
  assert.equal(wavData(file.subarray(0, 544)).length, 500);
});

test('joined files share the best rate and channel count any of them has', () => {
  assert.deepEqual(sharedShape([{ sampleRate: 22050, channels: 1 }, { sampleRate: 44100, channels: 2 }]), { sampleRate: 44100, channels: 2 });
  assert.deepEqual(sharedShape([{ sampleRate: 16000, channels: 1 }]), { sampleRate: 16000, channels: 1 });
  assert.deepEqual(sharedShape([{ sampleRate: 96000, channels: 6 }]), { sampleRate: 48000, channels: 2 });
  assert.deepEqual(sharedShape([{ sampleRate: 12345, channels: 1 }]), { sampleRate: 16000, channels: 1 });
});

test('volume maths: decibels, normalising and the soft ceiling', () => {
  assert.ok(Math.abs(gainOf(6) - 1.995) < 0.01); assert.equal(gainOf(0), 1);
  assert.ok(Math.abs(normaliseGain(0.445) - 2) < 0.001);
  assert.equal(normaliseGain(0), 1, 'silence is left alone');
  assert.equal(limit(0.5), 0.5); assert.equal(limit(-0.9), -0.9);
  assert.ok(limit(3) <= 1 && limit(3) > 0.99); assert.ok(limit(-3) >= -1);
  assert.ok(limit(0.95) > 0.9 && limit(0.95) < 0.95);
  assert.equal(joinedName('track 01.mp3', 'wav'), 'track 01-joined.wav');
});
