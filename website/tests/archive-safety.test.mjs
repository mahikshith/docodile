import test from 'node:test';
import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';
import { safePath, gunzipCapped } from '../dist/conv-archive.js';

test('archive paths can never climb out of the folder', () => {
  assert.equal(safePath('../../evil.txt'), 'evil.txt');
  assert.equal(safePath('/etc/passwd'), 'etc/passwd');
  assert.equal(safePath('..\\..\\win.txt'), 'win.txt');
  assert.equal(safePath('a/./b/../c.txt'), 'a/b/c.txt');
  assert.equal(safePath('../..'), 'file');
});

test('a gzip bomb is stopped at the limit instead of filling memory', async () => {
  const bomb = new File([gzipSync(Buffer.alloc(5_000_000))], 'zeros.gz');
  await assert.rejects(gunzipCapped(bomb, 1_000_000), /more than 1 GB/);
  const parts = await gunzipCapped(bomb, 10_000_000);
  assert.equal(parts.reduce((sum, p) => sum + p.length, 0), 5_000_000);
  await assert.rejects(gunzipCapped(new File(['not gzip at all'], 'x.gz')), /damaged/);
});
