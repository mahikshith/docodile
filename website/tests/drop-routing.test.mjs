import test from 'node:test';
import assert from 'node:assert/strict';
import { rankJobs, topKey, limitJobs } from '../dist/actions.js';
import { mostUsed, benefit, COMMON_FORMATS, filterFormats } from '../dist/convert-pick.js';
import { targets, inputFormats, FORMATS } from '../dist/convert.js';
import { toolNote } from '../dist/notes.js';
import { tools } from '../dist/tools.js';

const top = (files) => rankJobs(files).top.map((j) => j.id);

test('after a drop, the four big jobs suit the kind of file', () => {
  assert.deepEqual(top([{ name: 'scan.pdf' }]), ['compress', 'to-docx', 'edit-pdf', 'sign'], 'a PDF: Compress, Convert to Word, Edit, Sign');
  assert.deepEqual(top([{ name: 'letter.docx' }]), ['to-pdf', 'write-doc', 'humanize', 'to-md'], 'Word: to PDF, Edit as a document, Humanize, to Markdown');
  assert.deepEqual(top([{ name: 'photo.png', type: 'image/png' }]), ['more', 'squeeze', 'resize', 'ocr'], 'an image: Convert, Compress, Resize, Read text');
  assert.equal(top([{ name: 'IMG_0001.HEIC' }])[0], 'to-jpg', 'an iPhone photo leads with JPG');
  assert.deepEqual(top([{ name: 'a.pdf' }, { name: 'b.pdf' }]).slice(0, 1), ['merge']);
  assert.deepEqual(top([{ name: 'a.jpg' }, { name: 'b.png' }]).slice(0, 1), ['to-pdf']);
  assert.equal(top([{ name: 'clip.mov' }])[0], 'to-mp3');
  assert.ok(top([{ name: 'song.mp3' }]).includes('cut'));
});

test('Humanize leads only for text-heavy files', () => {
  assert.equal(top([{ name: 'notes.txt' }])[0], 'humanize');
  assert.equal(top([{ name: 'notes.md' }])[0], 'humanize');
  assert.notEqual(top([{ name: 'a.docx' }])[0], 'humanize');
  assert.ok(!top([{ name: 'a.pdf' }]).includes('humanize'), 'for a PDF it sits under Edit and write');
  const pdf = rankJobs([{ name: 'a.pdf' }]);
  assert.ok(pdf.groups.find((g) => g.id === 'edit').jobs.some((j) => j.id === 'humanize'));
});

test('the rest are grouped, counted once and never repeat a big job', () => {
  for (const files of [[{ name: 'a.pdf' }], [{ name: 'a.docx' }], [{ name: 'a.png', type: 'image/png' }], [{ name: 'a.mp3' }], [{ name: 'a.zip' }], [{ name: 'a.csv' }], [{ name: 'a.pdf' }, { name: 'b.pdf' }]]) {
    const r = rankJobs(files);
    assert.ok(r.top.length >= 1 && r.top.length <= 4, files[0].name);
    const rest = r.groups.flatMap((g) => g.jobs.map((j) => j.id));
    assert.equal(rest.length, r.total, 'total counts the grouped jobs');
    assert.equal(new Set(rest).size, rest.length, 'no job twice');
    assert.ok(!rest.some((id) => r.top.some((t) => t.id === id)), 'no big job repeated');
    assert.ok(r.top.every((j) => j.label && j.icon), 'big jobs have a label and an icon');
    assert.ok(r.top.every((j) => j.label !== j.hint), 'a hint never repeats the label');
  }
  const pdf = rankJobs([{ name: 'a.pdf' }]);
  assert.deepEqual(pdf.groups.map((g) => g.label), ['Convert', 'Pages', 'Edit and write', 'Protect', 'Fix']);
  assert.match(rankJobs([{ name: 'a.xyz' }]).reason, /can’t open/);
  assert.equal(topKey([{ name: 'a.xyz' }]), null);
});

test('the converter: common formats, most used targets and a reason for each', () => {
  assert.equal(COMMON_FORMATS.length, 8);
  for (const id of COMMON_FORMATS) assert.ok(inputFormats().includes(id), id + ' can be converted');
  assert.deepEqual(mostUsed('docx'), ['pdf', 'md', 'txt', 'epub']);
  assert.equal(mostUsed('pdf')[0], 'docx');
  assert.equal(mostUsed('heic')[0], 'jpg');
  for (const from of inputFormats()) {
    const list = mostUsed(from);
    assert.ok(list.every((t) => targets(from).includes(t)), from + ': most used are real targets');
    for (const to of targets(from)) {
      const why = benefit(from, to);
      assert.ok(why && why !== FORMATS[to].label, from + ' to ' + to + ' has a reason, not its own name again');
    }
  }
  assert.deepEqual(filterFormats(inputFormats(), 'iphone'), ['heic']);
  assert.ok(filterFormats(inputFormats(), 'TAR').includes('tgz'));
  assert.equal(filterFormats(['pdf'], '').length, 1);
});

test('every converted tool has a What you get note', () => {
  for (const id of ['pdf-compress', 'pdf-merge', 'pdf-split', 'pdf-organize', 'pdf-to-images', 'images-to-pdf', 'image-convert', 'image-compress', 'image-resize', 'word-to-pdf', 'pdf-to-word']) {
    const note = toolNote(tools.find((t) => t.id === id));
    assert.ok(note?.rows.some(([label]) => label === 'You get'), id);
  }
});

test('the Android app can keep only its own jobs; the website keeps them all', () => {
  const pdf = [{ name: 'a.pdf', type: 'application/pdf' }];
  const all = rankJobs(pdf);
  try {
    limitJobs((job) => job.tool === 'pdf-compress' || job.tool === 'pdf-sign');
    const some = rankJobs(pdf);
    assert.deepEqual(some.top.map((j) => j.id).sort(), ['compress', 'sign']);
    assert.equal(some.total, 0);
    limitJobs(() => false);
    assert.equal(rankJobs(pdf).top.length, 0);
    assert.ok(rankJobs(pdf).reason);
  } finally { limitJobs(null); }
  assert.deepEqual(rankJobs(pdf), all);
});
