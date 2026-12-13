// Scores the plain-text reference reader (dist/cite-parse.js) on references as people really paste them.
// usage: node scripts/cite-bench/real.mjs [--show] [--set another-set.mjs]      exit code 1 when a target is missed
import path from 'node:path'; import { pathToFileURL } from 'node:url';
const setAt = process.argv.indexOf('--set');
const { REFS, LISTS = [] } = await import(setAt > 0 ? pathToFileURL(path.resolve(process.argv[setAt + 1])).href : './real-refs.mjs');
const D = new URL('../../dist/', import.meta.url).href;
const { parseReference, splitReferences } = await import(D + 'cite-parse.js');
const { sortKey, familyOf, cleanDoi } = await import(D + 'cite-model.js');
const show = process.argv.includes('--show');
const same = (a, b) => sortKey(a || '') === sortKey(b || '');
const first = (p) => (String(p || '').match(/[A-Za-z]*\d+/) || [''])[0].toLowerCase();
const coarse = (t) => !t ? '' : t.startsWith('article') ? 'article' : t === 'paper-conference' || t === 'chapter' ? 'part' : ['book', 'report', 'thesis'].includes(t) ? 'whole' : 'web';
const tests = {
  first: (g, w) => same(familyOf(g.author?.[0] || g.editor?.[0]), w),
  authors: (g, w) => (g.author?.length || 0) === w,
  year: (g, w) => g.issued?.year === w,
  title: (g, w) => same(g.title, w),
  container: (g, w) => same(g.container, w),
  volume: (g, w) => String(g.volume || '') === w,
  issue: (g, w) => String(g.issue || '') === w,
  page: (g, w) => first(g.pages || g.number) === w.toLowerCase(),
  doi: (g, w) => cleanDoi(g.doi).toLowerCase() === w.toLowerCase(),
  url: (g, w) => same((g.url || '').replace(/^https?:\/\//, ''), w.replace(/^https?:\/\//, '')),
  publisher: (g, w) => same(g.publisher, w),
  type: (g, w) => coarse(g.type) === w,
};
const tally = {}; let whole = 0, threw = 0; const bad = [];
for (const ref of REFS) {
  let got;
  try { got = parseReference(ref.text)?.record; } catch (e) { threw++; }
  got = got || {};
  const wrong = [];
  for (const [k, w] of Object.entries(ref.want)) {
    const t = tally[k] = tally[k] || [0, 0]; t[1]++;
    if (tests[k](got, w)) t[0]++; else wrong.push(k);
  }
  if (!wrong.length) whole++; else bad.push({ ref, wrong, got });
}
const all = Object.values(tally).reduce((a, [ok, n]) => [a[0] + ok, a[1] + n], [0, 0]);
console.log(REFS.length + ' references, ' + whole + ' read with every field right, reader threw ' + threw + ' times');
for (const [k, [ok, n]] of Object.entries(tally)) console.log('  ' + k.padEnd(10) + String(ok).padStart(3) + ' / ' + String(n).padEnd(3) + (100 * ok / n).toFixed(0).padStart(5) + '%');
console.log('  all fields ' + all[0] + ' / ' + all[1] + '  ' + (100 * all[0] / all[1]).toFixed(1) + '%');
if (show) for (const b of bad) console.log('\n[' + b.ref.from + '] wrong: ' + b.wrong.join(', ') + '\n  ' + b.ref.text + '\n  read as: ' + JSON.stringify({ author: (b.got.author || []).map(familyOf), editor: (b.got.editor || []).map(familyOf), year: b.got.issued?.year, title: b.got.title, container: b.got.container, volume: b.got.volume, issue: b.got.issue, pages: b.got.pages, number: b.got.number, doi: b.got.doi, url: b.got.url, publisher: b.got.publisher, type: b.got.type }));
let lists = 0;
for (const l of LISTS) {
  let parts = [];
  try { parts = splitReferences(l.text); } catch { threw++; }
  const firsts = parts.map((p) => { try { const r = parseReference(p.text ?? p)?.record; return familyOf(r?.author?.[0]); } catch { return '?'; } });
  const ok = firsts.length === l.want.length && firsts.every((f, i) => same(f, l.want[i]));
  if (ok) lists++; else console.log('\nlist "' + l.name + '": wanted ' + l.want.join(' | ') + '\n  got ' + firsts.join(' | '));
}
console.log(LISTS.length + ' pasted lists, ' + lists + ' split right');
const TARGET = { fields: 0.9, whole: 0.6, lists: LISTS.length };
const pass = !threw && all[0] / all[1] >= TARGET.fields && whole / REFS.length >= TARGET.whole && lists >= TARGET.lists;
console.log(pass ? 'TARGET MET' : 'TARGET MISSED (fields ' + TARGET.fields * 100 + '%, whole references ' + TARGET.whole * 100 + '%, every list, no throw)');
process.exit(pass ? 0 : 1);
