import test from 'node:test';
import assert from 'node:assert/strict';
import { blocksFromRtf } from '../dist/rtf-read.js';
import { toRtf } from '../dist/conv-doc.js';

const text = (b) => (b.runs || []).map((r) => r.text).join('');

test('reads paragraphs, styles, special characters and unicode', () => {
  const { blocks } = blocksFromRtf('{\\rtf1\\ansi\\ansicpg1252\\deff0{\\fonttbl{\\f0 Arial;}}{\\colortbl;\\red255\\green0\\blue0;}\\fs22 Plain {\\b bold} and {\\i italic}, caf\\\'e9 \\u8364? 5 \\{ok\\}\\par\n{\\cf1 Red} line\\line two\\par}');
  assert.equal(blocks.length, 2);
  assert.equal(text(blocks[0]), 'Plain bold and italic, café € 5 {ok}');
  assert.equal(blocks[0].runs.find((r) => r.text === 'bold').b, true);
  assert.equal(blocks[0].runs.find((r) => r.text === 'italic').i, true);
  assert.equal(blocks[1].runs[0].color, 'ff0000');
  assert.equal(text(blocks[1]), 'Red line\ntwo');
});

test('skips hidden groups and reads links, but only safe ones', () => {
  const { blocks } = blocksFromRtf('{\\rtf1{\\info{\\author Secret Name}}{\\*\\generator Thing;}{\\stylesheet{\\s1 Heading 1;}}Go to {\\field{\\*\\fldinst HYPERLINK "https://example.com/a"}{\\fldrslt the site}} or {\\field{\\*\\fldinst HYPERLINK "javascript:alert(1)"}{\\fldrslt here}}\\par}');
  assert.equal(text(blocks[0]), 'Go to the site or here');
  assert.equal(blocks[0].runs.find((r) => r.text === 'the site').href, 'https://example.com/a');
  assert.equal(blocks[0].runs.some((r) => /javascript/.test(r.href || '')), false);
  assert.equal(JSON.stringify(blocks).includes('Secret'), false);
});

test('what Whitewash writes as RTF reads back the same', () => {
  const doc = { title: 'T', blocks: [
    { t: 'h', level: 1, runs: [{ text: 'Report title' }] },
    { t: 'p', runs: [{ text: 'Some ' }, { text: 'bold', b: true }, { text: ' text with 日本語 and 😀.' }] },
    { t: 'li', ordered: false, depth: 0, n: 1, runs: [{ text: 'First point' }] },
    { t: 'li', ordered: true, depth: 0, n: 2, runs: [{ text: 'Second point' }] },
    { t: 'table', head: 1, rows: [[[{ text: 'Name' }], [{ text: 'Qty' }]], [[{ text: 'Widget' }], [{ text: '3' }]]] },
    { t: 'break' },
    { t: 'p', runs: [{ text: 'Centred' }], align: 'center' },
  ] };
  const { blocks, title } = blocksFromRtf(toRtf(doc));
  assert.equal(title, 'Report title');
  assert.deepEqual(blocks.map((b) => b.t), ['h', 'p', 'li', 'li', 'table', 'break', 'p']);
  assert.equal(blocks[0].level, 1);
  assert.equal(text(blocks[1]), 'Some bold text with 日本語 and 😀.');
  assert.equal(blocks[2].ordered, false); assert.equal(text(blocks[2]), 'First point');
  assert.equal(blocks[3].ordered, true); assert.equal(blocks[3].n, 2);
  assert.deepEqual(blocks[4].rows.map((r) => r.map((c) => c.map((x) => x.text).join(''))), [['Name', 'Qty'], ['Widget', '3']]);
  assert.equal(blocks[6].align, 'center');
});

test('refuses files that are not RTF and survives broken ones', () => {
  assert.throws(() => blocksFromRtf('hello'), /isn’t an RTF/);
  assert.doesNotThrow(() => blocksFromRtf('{\\rtf1 unfinished {\\b bold'));
  assert.throws(() => blocksFromRtf('{\\rtf1 ' + '{'.repeat(2000)), /nested/);
});
