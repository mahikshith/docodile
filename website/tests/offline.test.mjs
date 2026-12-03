import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { offlineList } from '../scripts/offline-list.mjs';

test('offline.json lists every file in the site (run npm run offline-list)', async () => {
  const saved = JSON.parse(await readFile(new URL('../dist/offline.json', import.meta.url), 'utf8'));
  assert.deepEqual(saved, await offlineList());
});

test('the site copy has the page, scripts and styles; engines are separate', async () => {
  const list = await offlineList();
  for (const file of ['./', './index.html', './app.js', './styles.css', './manifest.webmanifest']) assert.ok(list.shell.includes(file), file);
  assert.ok(list.shell.every((f) => !f.startsWith('./vendor/')));
  assert.ok(list.engines.some((g) => g.files.includes('./vendor/pdf-lib.esm.min.js')));
  assert.ok(!list.shell.includes('./sw.js') && !list.shell.includes('./offline.json'));
});
