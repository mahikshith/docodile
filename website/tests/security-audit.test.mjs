// Checks from the December 2026 security audit (docs/security-audit-2026-12.md).
import test from 'node:test';
import assert from 'node:assert/strict';
import { DOMParser, XMLSerializer } from '@xmldom/xmldom';
import { cleanMml } from '../dist/math.js';
import { toHtml, blocksFromHtml } from '../dist/conv-doc.js';
import { blocksFromTex } from '../dist/tex.js';
import { blocksFromRtf } from '../dist/rtf-read.js';
import { settingsOf, normalize } from '../dist/resume-model.js';
import { toHtml as resumeHtml } from '../dist/resume-share.js';
import { writeDelimited } from '../dist/conv-data.js';
import { parseStruct } from '../dist/conv-struct.js';

globalThis.DOMParser = DOMParser; globalThis.XMLSerializer = XMLSerializer;
const plain = (doc) => doc.blocks.flatMap((b) => b.runs || []).map((r) => r.text).join('');

test('MathML from a file keeps only MathML: no script, meta refresh, form, link or handler', () => {
  const dirty = '<math xmlns="http://www.w3.org/1998/Math/MathML"><mtext><script>alert(1)</script><meta http-equiv="refresh" content="0;url=https://evil.example/"/><form><input name="pw"/></form>Sign in</mtext><mi href="javascript:alert(1)" onclick="x()" mathvariant="normal">x</mi><annotation-xml encoding="text/html"><a href="https://evil.example/">a</a></annotation-xml></math>';
  const clean = cleanMml(dirty);
  for (const bad of ['script', 'alert', '<meta', 'refresh', '<form', '<input', 'href', 'onclick', 'evil']) assert.ok(!clean.includes(bad), bad + ' in ' + clean);
  assert.match(clean, /<mi mathvariant="normal">x<\/mi>/);
  assert.match(clean, /<mtext>Sign in<\/mtext>/);
  assert.match(cleanMml('<math><mi>a</mi>'), /<mtext>a<\/mtext>/, 'broken MathML keeps its words');
});

test('a web page with a formula cannot carry elements into the HTML written from it', () => {
  const run = { text: 'x', math: { mml: '<math><mtext><meta http-equiv="refresh" content="0;url=https://evil.example/"/><iframe srcdoc="x"></iframe></mtext><mi>x</mi></math>' } };
  const html = toHtml({ title: 'T', blocks: [{ t: 'p', runs: [run] }] });
  assert.ok(!/<meta http-equiv|<iframe|evil/.test(html), html);
  assert.match(html, /<mi>x<\/mi>/);
  const read = blocksFromHtml('<p>a <math><mtext><form action="https://evil.example/"><input name="pw"></form>words</mtext></math></p>');
  const mml = read.blocks[0].runs.find((r) => r.math).math.mml;
  assert.ok(!/form|input|evil/.test(mml), mml);
});

test('a LaTeX environment name is not run as a pattern', () => {
  const from = Date.now();
  const doc = blocksFromTex('\\begin{(a+)+b}\n' + 'a'.repeat(40) + '!\n\\end{x}\n\\begin{x(}y\\end{x(}');
  assert.ok(Date.now() - from < 2000, 'took ' + (Date.now() - from) + ' ms');
  assert.ok(doc.blocks.length >= 1);
});

test('command names that match built-in object keys are not looked up on the prototype', () => {
  assert.ok(!/function|native code/.test(plain(blocksFromTex('Hello \\constructor{} and \\toString world'))));
  assert.ok(!/function|native code/.test(plain(blocksFromRtf('{\\rtf1\\ansi Hello \\constructor world\\par}'))));
  const r = { basics: { name: 'A' }, work: [{ name: 'X', position: 'Y', startDate: '2020-01' }], meta: { whitewash: { lang: 'constructor', margin: '__proto__' } } };
  const s = settingsOf(normalize(r));
  assert.equal(s.lang, 'en'); assert.equal(s.margin, 'auto');
  assert.match(resumeHtml(r), /<h1>A<\/h1>/);
});

test('CSV from other people\'s invoices cannot start a cell with a formula', () => {
  const csv = writeDelimited([['=HYPERLINK("https://evil.example","x")', '+1+cmd', '@SUM(A1)', '-2+3', '-12.50', 12, 'plain', '- labour']], ',', { safe: true });
  assert.equal(csv, '"\'=HYPERLINK(""https://evil.example"",""x"")",\'+1+cmd,\'@SUM(A1),\'-2+3,-12.50,12,plain,\'- labour\r\n');
  assert.equal(writeDelimited([['=1+1']]), '=1+1\r\n', 'plain conversions are unchanged');
});

test('an XML element called __proto__ is kept as data', async () => {
  const value = await parseStruct('<r><__proto__><a>1</a></__proto__><b>2</b></r>', 'xml', { DOMParser });
  assert.ok(Object.hasOwn(value.r, '__proto__'));
  assert.deepEqual(JSON.parse(JSON.stringify(value)), JSON.parse('{"r":{"__proto__":{"a":"1"},"b":"2"}}'));
  assert.equal(Object.getPrototypeOf(value.r), Object.prototype);
});

test('the regex tester reports a bad pattern without repeating it', async () => {
  let got = null;
  globalThis.self = { postMessage: (m) => { got = m; } };
  await import('../dist/regex-worker.js');
  self.onmessage({ data: { id: 1, pattern: 'mysecret(', flags: 'g', text: 'x' } });
  assert.ok(got.error && !got.error.includes('mysecret'), got.error);
  assert.match(got.error, /unterminated group/);
  delete globalThis.self;
});

test('an XML error says where, not what the file\'s tags are called', async () => {
  const doc = { documentElement: { nodeName: 'parsererror' }, getElementsByTagName: () => [{ textContent: 'This page contains the following errors:error on line 1 at column 22: Unexpected closing tag: b != mysecrettag' }] };
  class Parser { parseFromString() { return doc; } }
  await assert.rejects(parseStruct('<a>', 'xml', { DOMParser: Parser }), (e) => e.message === 'That isn’t valid XML (line 1, column 22).');
});
