import test from 'node:test';
import assert from 'node:assert/strict';
import { writeFile, symlink, readFile, readdir, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { Sandbox, Refused, cleanName } from '../lib/sandbox.mjs';
import { workspace, caller } from './helpers.mjs';

const { root, work } = await workspace();
await writeFile(path.join(root, 'secret.txt'), 'outside the allowed folder');
const sandbox = new Sandbox([work]);

test('a file inside the allowed folder is read, by relative or absolute path', async () => {
  assert.equal((await sandbox.read('sample.pdf')).name, 'sample.pdf');
  assert.equal((await sandbox.read(path.join(work, 'sample.pdf'))).name, 'sample.pdf');
});

test('".." cannot climb out of the allowed folder', async () => {
  await assert.rejects(sandbox.read('../secret.txt'), Refused);
  await assert.rejects(sandbox.read('sub/../../secret.txt'), Refused);
  await assert.rejects(sandbox.read(path.join(work, '..', 'secret.txt')), Refused);
});

test('an absolute path elsewhere is refused', async () => {
  await assert.rejects(sandbox.read(path.join(root, 'secret.txt')), Refused);
  await assert.rejects(sandbox.read('/etc/passwd'), Refused);
});

test('a symlink inside the folder that leads out is refused, for files and folders', async () => {
  await symlink(path.join(root, 'secret.txt'), path.join(work, 'link.txt'));
  await symlink(root, path.join(work, 'up'));
  await assert.rejects(sandbox.read('link.txt'), /outside/);
  await assert.rejects(sandbox.read('up/secret.txt'), /outside/);
  await assert.rejects(sandbox.outputFolder('up'), /outside/);
  await assert.rejects(sandbox.outputFolder('up/new-folder'), /outside/);
});

test('a symlink inside that stays inside is fine', async () => {
  await symlink(path.join(work, 'sample.pdf'), path.join(work, 'alias.pdf'));
  assert.equal((await sandbox.read('alias.pdf')).name, 'sample.pdf');
});

test('a folder, a missing file and an empty path are refused plainly', async () => {
  await mkdir(path.join(work, 'folder'), { recursive: true });
  await assert.rejects(sandbox.read('folder'), /folder, not a file/);
  await assert.rejects(sandbox.read('nope.pdf'), /not found/);
  await assert.rejects(sandbox.read('  '), Refused);
});

test('no allowed folders means nothing is read', async () => {
  await assert.rejects(new Sandbox([]).read('sample.pdf'), /No folders are allowed/);
  await assert.rejects(new Sandbox([path.join(root, 'missing')]).read('sample.pdf'), /No folders are allowed/);
});

test('files over the size cap are refused before they are read', async () => {
  const small = new Sandbox([work], { maxBytes: 1000 });
  await assert.rejects(small.read('sample.pdf'), /over 1 KB, the limit/);
  await assert.rejects(caller(small).then((call) => call('pdf_info', { path: 'sample.pdf' })), /limit/);
});

test('writing never replaces a file: name (1), name (2)…', async () => {
  const dir = await sandbox.outputFolder();
  const a = await sandbox.write(dir, 'out.txt', new TextEncoder().encode('one'));
  const b = await sandbox.write(dir, 'out.txt', new TextEncoder().encode('two'));
  const c = await sandbox.write(dir, 'out.txt', new TextEncoder().encode('three'));
  assert.deepEqual([a.name, b.name, c.name], ['out.txt', 'out (1).txt', 'out (2).txt']);
  assert.equal(await readFile(a.path, 'utf8'), 'one');
});

test('a symlink sitting where the output would go is not followed', async () => {
  await symlink(path.join(root, 'secret.txt'), path.join(work, 'trap.txt'));
  const got = await sandbox.write(work, 'trap.txt', new TextEncoder().encode('new'));
  assert.equal(got.name, 'trap (1).txt');
  assert.equal(await readFile(path.join(root, 'secret.txt'), 'utf8'), 'outside the allowed folder');
});

test('output names cannot carry folders or odd characters', async () => {
  assert.equal(cleanName('../../etc/passwd'), 'passwd');
  assert.equal(cleanName('a:b*c?.pdf'), 'a_b_c_.pdf');
  assert.equal(cleanName('...'), 'file');
  const got = await sandbox.write(work, '../escape.txt', new Uint8Array([1]));
  assert.equal(path.dirname(got.path), work);
  assert.ok(!(await readdir(root)).includes('escape.txt'));
});

test('an output folder is made only inside an allowed folder', async () => {
  const made = await sandbox.outputFolder('results/2026');
  assert.equal(made, path.join(work, 'results', '2026'));
  await assert.rejects(sandbox.outputFolder('../elsewhere'), Refused);
  await assert.rejects(sandbox.outputFolder(path.join(root, 'elsewhere')), Refused);
  assert.ok(!(await readdir(root)).includes('elsewhere'));
});
