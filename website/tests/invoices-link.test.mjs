import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { tools } from '../dist/tools.js';
import { INVOICE_SCREENS, invoicesAddress, handOver } from '../dist/invoices-link.js';
import { receiveFiles } from '../../invoices/src/handoff.js';

test('every card of the invoices app has a screen there', () => {
  const app = readFileSync(new URL('../../invoices/src/app.js', import.meta.url), 'utf8');
  for (const tool of tools.filter((t) => t.mode === 'app')) {
    assert.ok(invoicesAddress(tool.id), tool.id + ' goes nowhere');
    assert.ok(new RegExp('\\b' + INVOICE_SCREENS[tool.id].split('/')[0] + ': \\(\\) => import').test(app), tool.id + ' has no screen in the app');
  }
  assert.equal(invoicesAddress('constructor'), null);
});

test('files handed over arrive whole, with their names, and are not left behind', async () => {
  const kept = new Map(), store = {
    delete: async (n) => kept.delete(n), has: async (n) => kept.has(n),
    open: async (n) => { if (!kept.has(n)) kept.set(n, new Map()); const m = kept.get(n); return { put: async (k, r) => { m.set(k, r); }, keys: async () => [...m.keys()], match: async (k) => m.get(k) }; },
  };
  await handOver([new File(['old'], 'old.pdf')], store);
  await handOver([new File(['one'], 'Müller & Söhne 100%.pdf', { type: 'application/pdf' }), new File(['two'], '請求書.jpg', { type: 'image/jpeg' })], store);
  const got = await receiveFiles(store);
  assert.deepEqual(got.map((f) => [f.name, f.type]), [['Müller & Söhne 100%.pdf', 'application/pdf'], ['請求書.jpg', 'image/jpeg']]);
  assert.equal(await got[1].text(), 'two');
  assert.deepEqual(await receiveFiles(store), []);
});
