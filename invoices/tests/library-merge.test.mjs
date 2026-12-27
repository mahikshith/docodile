import test from 'node:test';
import assert from 'node:assert/strict';
import { openLibrary, memoryStore } from '../dist/library.js';
import { emptyInvoice, normalize } from '../dist/invoice-model.js';

const inv = (number, to = 'Pine') => { const b = emptyInvoice(new Date(2026, 4, 1)); return normalize({ ...b, number, to: { ...b.to, name: to } }); };
const wait = () => new Promise((ok) => setTimeout(ok, 3)), fresh = () => openLibrary({ store: memoryStore() }), copy = (x) => JSON.parse(JSON.stringify(x));
const numbers = (l) => l.list().map((d) => d.invoice.number).sort().join();

test('customers and items changed on two devices: the newest, and never twice', async () => {
  const a = await fresh(), b = await fresh(); await a.put('clients', { name: 'Pine', email: 'old@x.co' }); await wait(); await b.put('clients', { name: 'Pine', email: 'new@x.co' }); await b.put('items', { description: 'Tea', rate: 2 });
  await a.merge(copy(b.backup()), { first: true }); await b.merge(copy(a.backup())); for (const l of [a, b]) { assert.deepEqual([...l.clients.values()].map((c) => c.email), ['new@x.co']); assert.equal(l.items.size, 1); }
  const [c] = a.clients.values(); await wait(); await a.remove('clients', c.id); await b.merge(copy(a.backup())); assert.equal(b.clients.size, 0); await a.merge(copy(b.backup())); assert.equal(a.clients.size, 0);
});
test('a deleted invoice stays deleted, undo brings it back everywhere, and a backup file still can', async () => {
  const a = await fresh(), b = await fresh(), d = await a.saveDoc({ invoice: inv('INV-1'), state: 'sent' }); await b.merge(copy(a.backup())); const file = copy(a.backup()); await wait();
  const was = await a.removeDoc(d.id); await b.merge(copy(a.backup())); assert.equal(numbers(b), ''); await wait(); await a.put('docs', was); await b.merge(copy(a.backup())); assert.equal(numbers(b), 'INV-1');
  await wait(); await a.removeDoc(d.id); await b.merge(copy(a.backup())); await wait(); await b.restore(file); await a.merge(copy(b.backup())); assert.equal(numbers(a), 'INV-1');
});
test('your details and repeats: the newest; stopped repeats stay stopped; both kept the first time', async () => {
  const rep = (id) => ({ id, every: 'monthly', made: 1, start: '2026-05-01', invoice: inv('R', id) }), a = await fresh(), b = await fresh();
  await a.setMeta('repeats', [rep('r1')]); await b.setMeta('repeats', [rep('r2')]); await b.setMeta('business', { from: { name: 'B' } }); await wait(); await a.setMeta('business', { from: { name: 'A' } });
  await b.merge(copy(a.backup()), { first: true }); assert.deepEqual(b.meta.repeats.map((r) => r.id).sort(), ['r1', 'r2']); assert.equal(b.meta.business.from.name, 'A');
  await a.merge(copy(b.backup())); assert.equal(a.meta.repeats.length, 2);
  await wait(); await b.setMeta('repeats', []); await a.merge(copy(b.backup())); assert.equal(a.meta.repeats.length, 0); assert.equal(a.meta.business.from.name, 'A');
});
test('rubbish in the copy does no harm', async () => {
  const a = await fresh(); await a.saveDoc({ invoice: inv('INV-1') });
  for (const bad of [null, [], {}, 'x', { docodileInvoicesBackup: 2 }]) await assert.rejects(a.merge(bad));
  await a.merge({ docodileInvoicesBackup: 1, docs: [null, 5, {}, { id: 'q' }], clients: 'x', meta: { gone: [1], when: 'x', repeats: 7, numbers: {}, business: 'x', prefs: { noLogin: true } } }); await a.merge({ docodileInvoicesBackup: 1, meta: 4 });
  assert.equal(numbers(a), 'INV-1'); assert.deepEqual(a.meta.prefs, {});
});
test('5,000 invoices merge quickly', async () => {
  const a = await fresh(), b = await fresh(), one = await a.saveDoc({ invoice: inv('INV-1') }); const big = copy(a.backup()); big.docs = Array.from({ length: 5000 }, (_, i) => ({ ...one, id: 'd' + i })); big.clients = Array.from({ length: 3000 }, (_, i) => ({ id: 'c' + i, name: 'N' + i }));
  const at = Date.now(); await b.merge(big); await b.merge(big); assert.equal(b.docs.size, 5000); assert.ok(Date.now() - at < 8000, 'took ' + (Date.now() - at));
});
