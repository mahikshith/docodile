import test from 'node:test';
import assert from 'node:assert/strict';
import { fileKind, fileActions } from '../dist/actions.js';
import { outputType, outputName, fitWithin, uniqueNames, formatBytes } from '../dist/images.js';

test('file kinds come from the name first, then the MIME type seen during a drag', () => {
  assert.equal(fileKind({ name: 'notes.MD' }), 'text');
  assert.equal(fileKind({ name: 'deck.pptx' }), 'slides');
  assert.equal(fileKind({ type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }), 'word');
  assert.equal(fileKind({ type: 'image/webp' }), 'image');
  assert.equal(fileKind({ name: 'scan.pdf', type: 'application/pdf' }), 'pdf');
  assert.equal(fileKind({ name: 'data.csv' }), 'other');
  assert.equal(fileKind({ name: 'mystery.xyz' }), 'unknown');
});

test('the homepage only offers jobs that fit the files', () => {
  const ids = (files) => fileActions(files).actions.map((a) => a.id);
  assert.deepEqual(ids([{ name: 'a.txt' }]).slice(0, 2), ['humanize', 'edit'], 'Humanize first, then Edit');
  assert.equal(ids([{ name: 'a.docx' }])[0], 'humanize');
  assert.equal(fileActions([{ name: 'a.pdf' }]).actions[0].humanize, 'polish');
  assert.ok(ids([{ name: 'a.xlsx' }]).includes('wipe'));
  const pngs = fileActions([{ name: 'a.png', type: 'image/png' }, { name: 'b.png', type: 'image/png' }]).actions;
  assert.ok(!pngs.some((a) => a.convert === 'image/png'), 'no PNG to PNG');
  assert.ok(pngs.some((a) => a.convert === 'image/jpeg'));
  assert.ok(ids([{ name: 'a.pdf' }, { name: 'b.pdf' }]).includes('merge'));
  assert.ok(ids([{ name: 'a.pdf' }]).includes('to-docx'));
  assert.deepEqual(ids([{ name: 'a.docx' }, { name: 'b.jpg' }]), ['wipe', 'zip', 'to-tgz']);
  assert.deepEqual(ids([{ name: 'a.txt' }, { name: 'b.csv' }]), ['zip', 'to-tgz'], 'mixed files can always be packed');
  assert.ok(ids([{ name: 'song.flac' }]).includes('to-mp3') && !ids([{ name: 'song.flac' }]).includes('to-flac'));
  assert.equal(ids([{ name: 'clip.mov' }])[0], 'to-mp3');
  assert.equal(ids([{ name: 'backup.rar' }])[0], 'open');
  assert.equal(fileKind({ name: 'x.7z' }), 'archive');
  assert.match(fileActions([{ name: 'a.xyz' }]).reason, /can’t open/);
  assert.match(fileActions(Array.from({ length: 51 }, () => ({ name: 'x.jpg' }))).reason, /50/);
  for (const files of [[{ name: 'a.txt' }], [{ name: 'a.pdf' }], [{ name: 'a.jpg' }], [{ name: 'a.csv' }]]) assert.ok(fileActions(files).actions.length <= 10);
});

test('image output names, types and sizes', () => {
  assert.equal(outputType('image/gif', 'keep'), 'image/png');
  assert.equal(outputType('image/jpeg', 'keep'), 'image/jpeg');
  assert.equal(outputType('image/png', 'image/webp'), 'image/webp');
  assert.equal(outputName('holiday.photo.HEIC', 'image/jpeg'), 'holiday.photo.jpg');
  assert.equal(outputName('me.jpg', 'image/jpeg', '-clean'), 'me-clean.jpg');
  assert.deepEqual(fitWithin(4000, 3000, 1600), { width: 1600, height: 1200 });
  assert.deepEqual(fitWithin(800, 600, 1600), { width: 800, height: 600 });
  assert.deepEqual(uniqueNames(['a.jpg', 'A.jpg', 'b.jpg', 'a.jpg']), ['a.jpg', 'A 2.jpg', 'b.jpg', 'a 3.jpg']);
  assert.equal(formatBytes(1_500_000), '1.5 MB');
});

test('a PDF gets its main jobs first, then labelled groups', () => {
  const actions = fileActions([{ name: 'a.pdf' }]).actions;
  assert.deepEqual(actions.map((a) => a.id), ['humanize', 'to-docx', 'edit-pdf', 'compress', 'edit', 'convert', 'pages', 'secure', 'fix', 'wipe']);
  const child = (group, id) => actions.find((a) => a.id === group).children.find((c) => c.id === id);
  assert.equal(child('secure', 'sign').tool, 'pdf-sign');
  assert.equal(child('pages', 'split').tool, 'pdf-split');
  assert.equal(child('convert', 'to-png').to, 'png');
  assert.ok(actions.every((a) => a.icon), 'every job has an icon');
  for (const group of actions.filter((a) => a.children)) assert.ok(group.children.every((c) => c.icon), group.id + ' jobs have icons');
  for (const files of [[{ name: 'a.docx' }], [{ name: 'a.jpg' }], [{ name: 'a.mp3' }], [{ name: 'a.zip' }]]) assert.ok(fileActions(files).actions.length <= 8);
});
