// Developer data formats: JSON, YAML, TOML, XML and JSON Lines into each other
// with the nesting kept, plus SQL inserts from any table. YAML and TOML use
// vendored parsers (yaml, smol-toml); XML uses the browser's own parser.

const once = new Map();
const load = (name, path) => { if (!once.has(name)) once.set(name, import(path)); return once.get(name); };
const yaml = () => load('yaml', './vendor/yaml.min.mjs');
const toml = () => load('toml', './vendor/smol-toml.min.mjs');

export const STRUCT_IN = ['json', 'yaml', 'toml', 'xml', 'jsonl'];
export const STRUCT_OUT = ['json', 'yaml', 'toml', 'xml', 'jsonl', 'sql'];

const where = (error) => { const m = /line (\d+)/i.exec(error?.message || ''); return m ? ' (line ' + m[1] + ')' : ''; };
// Dates and other objects become plain JSON values.
const plainValue = (value) => value === undefined ? null : JSON.parse(JSON.stringify(value));

export async function parseStruct(text, from, { DOMParser: Parser = globalThis.DOMParser } = {}) {
  const source = String(text).replace(/^﻿/, '');
  if (from === 'json') {
    try { return JSON.parse(source); } catch (error) { throw new Error('That isn’t valid JSON' + where(error) + '.'); }
  }
  if (from === 'jsonl') {
    return source.split(/\r?\n/).map((line, i) => {
      if (!line.trim()) return undefined;
      try { return JSON.parse(line); } catch { throw new Error('Line ' + (i + 1) + ' isn’t valid JSON.'); }
    }).filter((v) => v !== undefined);
  }
  if (from === 'yaml') {
    const { parseAllDocuments } = await yaml();
    const docs = parseAllDocuments(source);
    const list = Array.isArray(docs) ? docs : [docs];
    const bad = list.find((d) => d.errors?.length);
    if (bad) throw new Error('That isn’t valid YAML: ' + bad.errors[0].message.split('\n')[0]);
    const values = list.map((d) => d.toJS({ maxAliasCount: 1000 }));
    return plainValue(values.length === 1 ? values[0] : values);
  }
  if (from === 'toml') {
    const { parse } = await toml();
    try { return plainValue(parse(source)); } catch (error) { throw new Error('That isn’t valid TOML' + where(error) + '.'); }
  }
  if (from === 'xml') return xmlToValue(source, Parser);
  throw new Error('Can’t read ' + from + ' here.');
}

export async function writeStruct(value, to) {
  if (to === 'json') return JSON.stringify(value, null, 2) + '\n';
  if (to === 'jsonl') return (Array.isArray(value) ? value : [value]).map((v) => JSON.stringify(v)).join('\n') + '\n';
  if (to === 'yaml') { const { stringify } = await yaml(); return stringify(value, { lineWidth: 0 }); }
  if (to === 'toml') { const { stringify } = await toml(); return stringify(tomlReady(value)) + '\n'; }
  if (to === 'xml') return valueToXml(value);
  throw new Error('Can’t write ' + to + ' here.');
}

// TOML has no null and needs a table at the top.
function tomlReady(value) {
  const clean = (v) => {
    if (Array.isArray(v)) return v.map((x) => x === null ? '' : clean(x));
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).filter(([, x]) => x !== null).map(([k, x]) => [k, clean(x)]));
    return v;
  };
  const top = Array.isArray(value) ? { items: value } : value && typeof value === 'object' ? value : { value };
  return clean(top);
}

// ---------- XML ----------
// Attributes become "@name" keys, mixed text becomes "#text", and repeated
// elements become a list. The same rules run backwards when writing.
function xmlToValue(source, Parser) {
  if (!Parser) throw new Error('This browser can’t read XML.');
  const doc = new Parser().parseFromString(source, 'application/xml');
  const error = doc.getElementsByTagName('parsererror')[0];
  const root = doc.documentElement;
  // Only where the problem is: the browser's own message quotes the file's tag names, and status lines go to the site's log.
  const at = /line (\d+)(?: at column (\d+))?/i.exec(error?.textContent || '');
  if (error || !root || root.nodeName === 'parsererror') throw new Error('That isn’t valid XML' + (at ? ' (line ' + at[1] + (at[2] ? ', column ' + at[2] : '') + ')' : '') + '.');
  return { [root.nodeName]: element(root) };
}

function element(node) {
  const out = {};
  for (const attr of Array.from(node.attributes || [])) if (!/^xmlns(:|$)/.test(attr.name)) out['@' + attr.name] = attr.value;
  let text = '';
  const lists = new Set();
  for (const child of Array.from(node.childNodes || [])) {
    if (child.nodeType === 1) {
      const name = child.nodeName, value = element(child);
      // defineProperty, so an element called __proto__ is kept as data, not taken as the object's prototype.
      if (!Object.hasOwn(out, name)) Object.defineProperty(out, name, { value, writable: true, enumerable: true, configurable: true });
      else { if (!lists.has(name)) { out[name] = [out[name]]; lists.add(name); } out[name].push(value); }
    } else if (child.nodeType === 3 || child.nodeType === 4) text += child.nodeValue;
  }
  const trimmed = text.trim();
  if (!Object.keys(out).length) return trimmed;
  if (trimmed) out['#text'] = trimmed;
  return out;
}

const escXml = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
const tagName = (key) => { const name = String(key).replace(/[^\w.\-:]/g, '_').replace(/^(?=[\d.\-])/, '_'); return /^xml/i.test(name) ? '_' + name : name || '_'; };

export function valueToXml(value) {
  const single = value && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).length === 1 && !Object.keys(value)[0].startsWith('@') && !Array.isArray(Object.values(value)[0]);
  const [rootName, rootValue] = single ? Object.entries(value)[0] : ['root', Array.isArray(value) ? { item: value } : value];
  const lines = ['<?xml version="1.0" encoding="UTF-8"?>'];
  const write = (name, v, depth) => {
    const pad = '  '.repeat(depth), tag = tagName(name);
    if (Array.isArray(v)) { for (const item of v) write(name, item, depth); return; }
    if (v === null || v === undefined || v === '') { lines.push(pad + '<' + tag + '/>'); return; }
    if (typeof v !== 'object') { lines.push(pad + '<' + tag + '>' + escXml(v) + '</' + tag + '>'); return; }
    const attrs = Object.entries(v).filter(([k]) => k.startsWith('@')).map(([k, x]) => ' ' + tagName(k.slice(1)) + '="' + escXml(x ?? '') + '"').join('');
    const kids = Object.entries(v).filter(([k]) => !k.startsWith('@') && k !== '#text');
    const text = v['#text'];
    if (!kids.length) { lines.push(pad + '<' + tag + attrs + (text === undefined || text === null || text === '' ? '/>' : '>' + escXml(text) + '</' + tag + '>')); return; }
    lines.push(pad + '<' + tag + attrs + '>');
    if (text !== undefined && text !== null && text !== '') lines.push(pad + '  ' + escXml(text));
    for (const [k, x] of kids) write(k, x, depth + 1);
    lines.push(pad + '</' + tag + '>');
  };
  write(rootName, rootValue, 0);
  return lines.join('\n') + '\n';
}

// ---------- SQL ----------
const ident = (name) => '"' + String(name).replace(/"/g, '""') + '"';
const sqlValue = (v) => v === '' || v === null || v === undefined ? 'NULL' : typeof v === 'number' ? String(v) : typeof v === 'boolean' ? (v ? 'TRUE' : 'FALSE') : "'" + String(v).replace(/'/g, "''") + "'";

// sheets: [{ name, records: [{ col: value }] }] with typed values.
export function writeSql(sheets) {
  return sheets.map(({ name, records }) => {
    const table = ident(String(name || 'data').replace(/\s+/g, '_'));
    const cols = [...new Set(records.flatMap((r) => Object.keys(r)))];
    const type = (col) => {
      const values = records.map((r) => r[col]).filter((v) => v !== '' && v !== null && v !== undefined);
      if (values.length && values.every((v) => typeof v === 'number')) return values.every(Number.isInteger) ? 'INTEGER' : 'REAL';
      if (values.length && values.every((v) => typeof v === 'boolean')) return 'BOOLEAN';
      return 'TEXT';
    };
    const create = 'CREATE TABLE ' + table + ' (\n' + cols.map((c) => '  ' + ident(c) + ' ' + type(c)).join(',\n') + '\n);';
    const inserts = records.map((r) => 'INSERT INTO ' + table + ' (' + cols.map(ident).join(', ') + ') VALUES (' + cols.map((c) => sqlValue(typeof r[c] === 'object' && r[c] !== null ? JSON.stringify(r[c]) : r[c])).join(', ') + ');');
    return [create, ...inserts].join('\n');
  }).join('\n\n') + '\n';
}

// ---------- Pasted text ----------
// A best guess at what pasted text is, from its first characters.
export function guessFormat(text) {
  const s = String(text).replace(/^﻿/, '').trim();
  if (!s) return null;
  if (s.startsWith('<')) return 'xml';
  if (/^[[{]/.test(s)) {
    try { JSON.parse(s); return 'json'; } catch { /* maybe one object per line */ }
    const lines = s.split(/\r?\n/).filter((l) => l.trim());
    if (lines.length > 1 && lines.every((l) => { try { JSON.parse(l); return true; } catch { return false; } })) return 'jsonl';
    if (/^\[[\w.\-" ]+\]\s*$/m.test(s.split(/\r?\n/)[0]) && /^\s*[\w."-]+\s*=/m.test(s)) return 'toml';
    return 'json';
  }
  const first = s.split(/\r?\n/)[0];
  if (/^\s*[\w."-]+\s*=\s*\S/.test(first) || /^\[[\w.\-" ]+\]\s*$/.test(first)) return 'toml';
  if (/^---\s*$/.test(first) || /^\s*-\s/.test(first) || /^\s*[\w."' -]+:(\s|$)/.test(first)) return 'yaml';
  if (first.includes('\t')) return 'tsv';
  if (first.includes(',') || first.includes(';')) return 'csv';
  return 'yaml';
}

// Converts pasted text. CSV and TSV go through the table reader and writer.
export async function convertText(text, from, to, { data, DOMParser: Parser } = {}) {
  const table = from === 'csv' || from === 'tsv';
  if (table && !data) throw new Error('Tables need the data module.');
  const value = table ? JSON.parse(data.writeJson({ sheets: [{ name: 'data', rows: data.parseDelimited(text, from === 'tsv' ? '\t' : undefined) }] })) : await parseStruct(text, from, { DOMParser: Parser });
  if (to === 'csv' || to === 'tsv') return data.writeDelimited(data.parseJson(JSON.stringify(value)).sheets[0].rows, to === 'tsv' ? '\t' : ',');
  if (to === 'sql') return writeSql(data.parseJson(JSON.stringify(value)).sheets.map((sheet) => ({ name: sheet.name === 'Sheet1' ? 'data' : sheet.name, records: JSON.parse(data.writeJson({ sheets: [sheet] })) })));
  return writeStruct(value, to);
}
