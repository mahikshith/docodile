import test from 'node:test';
import assert from 'node:assert/strict';
import { DOMParser } from '@xmldom/xmldom';
import { parseStruct, writeStruct, writeSql, valueToXml } from '../dist/conv-struct.js';
import { convertFile, detectFormat, targets } from '../dist/convert.js';

globalThis.DOMParser = DOMParser;
const SAMPLE = { name: 'app', version: 2, debug: false, tags: ['a', 'b'], db: { host: 'localhost', port: 5432 }, users: [{ id: 1, name: 'Ana' }, { id: 2, name: 'Bo' }] };
const file = (content, name) => new File([content], name);
const read = async (out) => out[0].blob.text();

test('JSON, YAML, TOML and JSON Lines round-trip with nesting and types kept', async () => {
  for (const format of ['json', 'yaml', 'toml']) {
    const text = await writeStruct(SAMPLE, format);
    assert.deepEqual(await parseStruct(text, format), SAMPLE, format);
  }
  const lines = await writeStruct(SAMPLE.users, 'jsonl');
  assert.equal(lines, '{"id":1,"name":"Ana"}\n{"id":2,"name":"Bo"}\n');
  assert.deepEqual(await parseStruct(lines + '\n', 'jsonl'), SAMPLE.users);
});

test('YAML features: anchors, several documents, and clear errors', async () => {
  assert.deepEqual(await parseStruct('base: &b {x: 1}\nother: *b\n', 'yaml'), { base: { x: 1 }, other: { x: 1 } });
  assert.deepEqual(await parseStruct('a: 1\n---\na: 2\n', 'yaml'), [{ a: 1 }, { a: 2 }]);
  await assert.rejects(parseStruct('a: [1, 2\n', 'yaml'), /valid YAML/);
  await assert.rejects(parseStruct('{"a": }', 'json'), /valid JSON/);
  await assert.rejects(parseStruct('a = = 1', 'toml'), /valid TOML/);
  await assert.rejects(parseStruct('{"a":1}\nnope', 'jsonl'), /Line 2/);
});

test('TOML output always has a table at the top and no nulls', async () => {
  assert.deepEqual(await parseStruct(await writeStruct([{ a: 1 }, { a: null }], 'toml'), 'toml'), { items: [{ a: 1 }, {}] });
  assert.deepEqual(await parseStruct(await writeStruct('hi', 'toml'), 'toml'), { value: 'hi' });
});

test('XML: attributes, repeated elements and text map to JSON and back', async () => {
  const xml = '<?xml version="1.0"?><library id="7"><book lang="en"><title>Dune</title></book><book><title>Emma</title></book><note>Hi &amp; bye</note></library>';
  const value = await parseStruct(xml, 'xml');
  assert.deepEqual(value, { library: { '@id': '7', book: [{ '@lang': 'en', title: 'Dune' }, { title: 'Emma' }], note: 'Hi & bye' } });
  assert.deepEqual(await parseStruct(valueToXml(value), 'xml'), value);
  const wrapped = valueToXml([{ 'first name': 'Ana', '1x': 2 }]);
  assert.match(wrapped, /<root>\n  <item>\n    <first_name>Ana<\/first_name>\n    <_1x>2<\/_1x>/);
  assert.match(valueToXml({ a: '<b>' }), /<a>&lt;b&gt;<\/a>/);
});

test('SQL inserts are typed and escape quotes', () => {
  const sql = writeSql([{ name: 'people list', records: [{ id: 1, name: "O'Brien", score: 2.5, ok: true, note: '' }, { id: 2, name: 'Bo', score: 3, ok: false, note: 'x' }] }]);
  assert.match(sql, /CREATE TABLE "people_list" \(\n  "id" INTEGER,\n  "name" TEXT,\n  "score" REAL,\n  "ok" BOOLEAN,\n  "note" TEXT\n\);/);
  assert.match(sql, /VALUES \(1, 'O''Brien', 2.5, TRUE, NULL\);/);
});

test('the converter routes developer formats both ways', async () => {
  assert.equal(detectFormat({ name: 'compose.YML' }), 'yaml');
  assert.equal(detectFormat({ name: 'events.ndjson' }), 'jsonl');
  for (const from of ['json', 'yaml', 'toml', 'xml', 'jsonl', 'csv', 'xlsx']) for (const to of ['yaml', 'xml', 'sql']) if (from !== to) assert.ok(targets(from).includes(to), from + ' → ' + to);
  const yaml = await read(await convertFile(file(JSON.stringify(SAMPLE), 'config.json'), 'yaml'));
  assert.match(yaml, /^name: app\n/);
  assert.deepEqual(JSON.parse(await read(await convertFile(file(yaml, 'config.yaml'), 'json'))), SAMPLE);
  const csv = 'id,name,zip\n1,Ana,01234\n2,Bo,99999\n';
  const fromCsv = await read(await convertFile(file(csv, 'people.csv'), 'yaml'));
  assert.match(fromCsv, /- id: 1\n {2}name: Ana\n {2}zip: "01234"/);
  const sql = await read(await convertFile(file(csv, 'people.csv'), 'sql'));
  assert.match(sql, /CREATE TABLE "people"/);
  assert.match(sql, /VALUES \(1, 'Ana', '01234'\);/);
  const table = await read(await convertFile(file(await writeStruct(SAMPLE.users, 'toml'), 'u.toml'), 'csv'));
  assert.equal(table, 'id,name\r\n1,Ana\r\n2,Bo\r\n');
  const out = await convertFile(file('<a><b>1</b></a>', 'x.xml'), 'json');
  assert.equal(out[0].name, 'x.json');
  assert.deepEqual(JSON.parse(await read(out)), { a: { b: '1' } });
});

test('pasted text: format guess and conversion, CSV included', async () => {
  const data = await import('../dist/conv-data.js');
  const { guessFormat, convertText } = await import('../dist/conv-struct.js');
  assert.equal(guessFormat('{"a":1}'), 'json');
  assert.equal(guessFormat('{"a":1}\n{"a":2}'), 'jsonl');
  assert.equal(guessFormat('<a/>'), 'xml');
  assert.equal(guessFormat('[server]\nport = 80'), 'toml');
  assert.equal(guessFormat('title = "x"'), 'toml');
  assert.equal(guessFormat('name: app\nport: 80'), 'yaml');
  assert.equal(guessFormat('- a\n- b'), 'yaml');
  assert.equal(guessFormat('id,name\n1,Ana'), 'csv');
  assert.equal(guessFormat('id\tname\n1\tAna'), 'tsv');
  assert.equal(guessFormat('  '), null);
  assert.equal(await convertText('id,name\n1,Ana\n', 'csv', 'json', { data }), '[\n  {\n    "id": 1,\n    "name": "Ana"\n  }\n]\n');
  assert.equal(await convertText('[{"id":1,"name":"Ana"}]', 'json', 'tsv', { data }), 'id\tname\r\n1\tAna\r\n');
  assert.match(await convertText('[{"id":1}]', 'json', 'sql', { data }), /CREATE TABLE "data"/);
});
