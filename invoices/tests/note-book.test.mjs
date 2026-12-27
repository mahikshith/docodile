import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanNote, wanting, wordsAt, notesAt, lineOf } from '../dist/note-book.js';
import { openLibrary, memoryStore } from '../dist/library.js';

const pic = 'data:image/png;base64,iVBORw0KGgo=';
test('a note keeps words, files and a day, and drops what is no file', () => {
  const n = cleanNote({ id: 'n1', at: 'doc:d1', words: 'Agreed 10% off', on: '2026-12-31', files: [{ name: 'site.png', data: pic }, { name: 'x', data: 'javascript:alert(1)' }, { name: 'y', data: 'data:text/html,<b>' }, null] });
  assert.equal(n.files.length, 1); assert.equal(n.on, '2026-12-31'); assert.equal(n.at, 'doc:d1');
  assert.equal(cleanNote({ id: 'n', words: '  ', files: [] }), null); assert.equal(cleanNote({ words: 'no id' }), null); assert.equal(cleanNote(null), null);
  assert.equal(cleanNote({ id: 'n', words: 'x', at: 'elsewhere', on: '31/12/2026' }).at, ''); assert.equal(cleanNote({ id: 'n', words: 'x', on: '31/12/2026' }).on, '');
});
test('a note asks for attention from its day until it is done', () => {
  const all = [{ id: 'a', on: '2026-12-27', made: 2 }, { id: 'b', on: '2026-12-20', made: 1 }, { id: 'c', on: '2026-12-28', made: 3 }, { id: 'd', on: '2026-12-01', done: true, made: 4 }, { id: 'e', on: '', made: 5 }];
  assert.deepEqual(wanting(all, '2026-12-27').map((n) => n.id), ['b', 'a']);
});
test('the words for Excel are in the order they were written, without empty ones', () => {
  const all = [{ id: 'a', at: 'bill:1', words: 'second', made: 2, files: [] }, { id: 'b', at: 'bill:1', words: 'first ', made: 1, files: [] }, { id: 'c', at: 'bill:1', words: '', made: 3, files: [{ name: 'a.pdf' }] }, { id: 'd', at: 'bill:2', words: 'other', made: 4, files: [] }];
  assert.equal(wordsAt(all, 'bill:1'), 'first\nsecond'); assert.equal(notesAt(all, 'bill:1', 'bill:2').length, 4); assert.equal(lineOf(all[2]), 'a.pdf');
});
test('notes are in the backup, come back from it, and a deleted one stays deleted on the other device', async () => {
  const a = await openLibrary({ store: memoryStore() }), b = await openLibrary({ store: memoryStore() });
  await a.put('notes', { id: 'n1', at: 'who:Pine', words: 'Call Friday', files: [{ name: 's.png', data: pic }] });
  await b.restore(JSON.parse(JSON.stringify(a.backup()))); assert.equal(b.notes.get('n1').words, 'Call Friday'); assert.equal(b.notes.get('n1').files.length, 1);
  await new Promise((ok) => setTimeout(ok, 5)); await a.remove('notes', 'n1'); await b.merge(JSON.parse(JSON.stringify(a.backup()))); assert.equal(b.notes.size, 0);
});
