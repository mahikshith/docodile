// The built-in log (dist/log.js): what it keeps, what it leaves out, and that it stays small.
import test from 'node:test';
import assert from 'node:assert/strict';

// A fresh copy of the module for each test, with a small stand-in for localStorage.
let turn = 0;
async function fresh(kept = new Map()) {
  globalThis.localStorage = { getItem: (k) => kept.has(k) ? kept.get(k) : null, setItem: (k, v) => { kept.set(k, String(v)); }, removeItem: (k) => { kept.delete(k); } };
  const m = await import('../dist/log.js?turn=' + (++turn));
  return { m, kept };
}

test('a line holds a time, where it came from, a sentence and small facts', async () => {
  const { m } = await fresh();
  m.note('lookup', 'Asked api.crossref.org', { answer: 'ok', ms: 412.129, big: { a: 1 }, list: [1, 2], nothing: '' });
  const [e] = m.logEntries();
  assert.equal(e.a, 'lookup');
  assert.equal(e.m, 'Asked api.crossref.org');
  assert.deepEqual(e.d, { answer: 'ok', ms: 412.13 });
  assert.ok(Math.abs(e.t - Date.now()) < 2000);
  assert.match(m.logText([['Site version', 'abc'], ['Empty', '']]), /^Docodile log\nSite version: abc\nTimes are UTC\.\n\n\d\d-\d\d \d\d:\d\d:\d\d  lookup   Asked api\.crossref\.org  answer=ok ms=412\.13$/);
});

test('file names, quoted words, e-mail addresses and what follows a web address stay out', async () => {
  const { m } = await fresh();
  m.hideName('My Tax Return 2025.pdf');
  assert.equal(m.scrub('Opening My Tax Return 2025.pdf…'), 'Opening [file].pdf…');
  assert.equal(m.scrub('Saved final-report.docx and a.b.xlsx'), 'Saved [file].docx and [file].xlsx');
  assert.equal(m.scrub('Couldn’t find “secret words” or "these" here'), 'Couldn’t find “…” or “…” here');
  assert.equal(m.scrub('write to jo.b@example.co.uk now'), 'write to [email] now');
  assert.equal(m.scrub('GET https://api.crossref.org/works/10.1000/xyz?query=hello failed'), 'GET api.crossref.org failed');
  assert.equal(m.scrub('Failed to fetch https://example.org/docodile/vendor/pdfjs/pdf.min.mjs'), 'Failed to fetch example.org/docodile/vendor/pdfjs/pdf.min.mjs');
  // The site's own scripts and ordinary sentences are left as they are.
  assert.equal(m.scrub('TypeError at cite-ui.js:120:4'), 'TypeError at cite-ui.js:120:4');
  assert.equal(m.scrub('Read 3 of 40 pages, 2.5 MB. Done.'), 'Read 3 of 40 pages, 2.5 MB. Done.');
  m.note('status', 'Opening My Tax Return 2025.pdf…', { name: 'My Tax Return 2025.pdf' });
  assert.ok(!JSON.stringify(m.logEntries()).includes('Tax'));
});

test('a status line that only counts up replaces the one before it', async () => {
  const { m } = await fresh();
  for (let i = 1; i <= 40; i++) m.note('status', 'Reading page ' + i + ' of 40');
  m.note('status', 'Done');
  const list = m.logEntries();
  assert.equal(list.length, 2);
  assert.equal(list[0].m, 'Reading page 40 of 40');
  assert.equal(list[0].n, 40);
  assert.match(m.logText(), /Reading page 40 of 40 \(×40\)/);
});

test('the log keeps at most 300 lines and long lines are cut', async () => {
  const { m } = await fresh();
  for (let i = 0; i < 700; i++) m.note('note', 'line ' + i + ' ' + 'x'.repeat(i % 7 === 0 ? 900 : 3));
  const list = m.logEntries();
  assert.equal(list.length, 300);
  assert.ok(list.every((e) => e.m.length <= 240));
  assert.match(list[299].m, /^line 699 /);
});

test('the log is kept between visits and can be cleared', async () => {
  const { m, kept } = await fresh();
  m.note('page', 'Opened #cite');
  await new Promise((r) => setTimeout(r, 500));
  assert.match(kept.get('whitewash-log'), /Opened #cite/);
  const again = await fresh(kept);
  assert.equal(again.m.logEntries()[0].m, 'Opened #cite');
  again.m.clearLog();
  assert.equal(again.m.logEntries().length, 0);
  assert.equal(kept.has('whitewash-log'), false);
  assert.match(again.m.logText(), /Nothing yet\.$/);
});

test('a store that is broken, full or unreadable never breaks the page', async () => {
  const bad = new Map([['whitewash-log', '{not json']]);
  const { m } = await fresh(bad);
  assert.equal(m.logEntries().length, 0);
  globalThis.localStorage = { getItem() { throw new Error('closed'); }, setItem() { throw new Error('full'); }, removeItem() { throw new Error('closed'); } };
  const other = await import('../dist/log.js?turn=' + (++turn));
  other.note('page', 'Still works');
  await new Promise((r) => setTimeout(r, 500));
  assert.equal(other.logEntries().length, 1);
  other.clearLog();
  // Without any store at all, and with odd things passed in.
  delete globalThis.localStorage;
  const bare = await import('../dist/log.js?turn=' + (++turn));
  bare.note(null, undefined); bare.note('x', ''); bare.note('x', { toString() { throw new Error('no'); } }); bare.note('x', 'ok', 'not an object');
  assert.deepEqual(bare.logEntries().map((e) => e.m), ['ok']);
  bare.watch(undefined);
});

test('a job is timed, and a failed job is written down and still fails', async () => {
  const { m } = await fresh();
  assert.equal(await m.timed('convert', 'md to pdf', async () => 7, (out) => ({ files: out })), 7);
  await assert.rejects(m.timed('convert', 'pdf to docx', async () => { throw new Error('Couldn’t open “my file.pdf”'); }, { bytes: 10 }), /Couldn’t open/);
  const [ok, bad] = m.logEntries();
  assert.equal(ok.m, 'md to pdf'); assert.equal(ok.d.files, 7); assert.equal(typeof ok.d.ms, 'number');
  assert.equal(bad.m, 'pdf to docx failed: Couldn’t open “…”'); assert.equal(bad.d.bytes, 10);
  assert.match(bad.d.where, /log\.test\.mjs:\d+/);
});
