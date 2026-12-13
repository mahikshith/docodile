// How well does the plain-text reference reader (dist/cite-parse.js) take a formatted reference apart?
// It prints real entries in every style with our own formatter, reads the line back and compares the fields.
// usage: node scripts/cite-bench/roundtrip.mjs <file or folder of .bib/.ris/.json>... [--max 3000] [--show 5]
// Any reference library will do (a Zotero or Mendeley export). Nothing is written and nothing leaves the machine.
import fs from 'node:fs'; import path from 'node:path';
const D = new URL('../../dist/', import.meta.url).href;
const { importText } = await import(D + 'cite-import.js');
const { reference, STYLE_IDS, plainText, label } = await import(D + 'cite-styles.js');
const { sortKey, familyOf, cleanDoi } = await import(D + 'cite-model.js');
const { parseReference } = await import(D + 'cite-parse.js');
const args = process.argv.slice(2);
const opt = (name, d) => { const i = args.indexOf('--' + name); return i >= 0 ? +args.splice(i, 2)[1] : d; };
const MAX = opt('max', 3000), SHOW = opt('show', 3);
const files = args.flatMap((d) => fs.statSync(d).isDirectory() ? fs.readdirSync(d).sort().map((f) => path.join(d, f)) : [d]).filter((f) => /\.(bib|bibtex|biblatex|ris|json)$/i.test(f));
let pool = [];
for (const f of files) { try { pool.push(...importText(fs.readFileSync(f, 'utf8'), path.basename(f)).records); } catch { /* skip */ } }
// Entries a person would cite: an author, a title, a year, and no leftovers of TeX or markup.
pool = pool.filter((r) => r.author.length && r.title && r.issued?.year && !/[\\{}$<>]|^\W*$/.test(r.title + (r.container || '')) && r.title.length > 8 && r.title.length < 300 && r.author.every((p) => p.literal || (p.family && /^\p{L}/u.test(p.family))));
// The same sample every run.
const step = Math.max(1, Math.floor(pool.length / MAX));
const sample = pool.filter((_, i) => i % step === 0).slice(0, MAX);
const same = (a, b) => sortKey(a || '') === sortKey(b || '');
const firstPage = (p) => (String(p || '').match(/[A-Za-z]*\d+/) || [''])[0].toLowerCase();
const FIELDS = ['first author', 'author count', 'year', 'title', 'container', 'volume', 'issue', 'first page', 'doi or url', 'type'];
const coarse = (t) => t.startsWith('article') ? 'article' : t === 'paper-conference' || t === 'chapter' ? 'part' : ['book', 'report', 'thesis'].includes(t) ? 'whole' : 'web';
const table = {}, misses = {}, silent = {};
let threw = 0;
for (const style of STYLE_IDS) {
  const t = table[style] = Object.fromEntries(FIELDS.map((f) => [f, [0, 0]]));
  misses[style] = [];
  sample.forEach((r, n) => {
    const runs = reference(r, style, { number: n + 1 });
    if (!runs.length) return;
    const tag = label(style, { number: n + 1 });
    const line = (tag ? tag + ' ' : '') + plainText(runs);
    let got, unsure = [];
    try { const p = parseReference(line); got = p?.record; unsure = p?.unsure || []; } catch { threw++; }
    got = got || { author: [], title: '' };
    // How many authors the style prints before "et al." (or "and others").
    const k = r.author.length;
    const shown = style === 'mla9' && k > 2 ? 1 : style === 'ieee' && k >= 7 ? 1 : style === 'apa7' && k > 20 ? 20 : style.startsWith('chicago') && k > 10 ? 7
      : style === 'ama11' && k > 6 ? 3 : style === 'vancouver' && k > 6 ? 6 : style === 'oscola4' && k > 3 ? 1 : k;
    const checks = {
      'first author': same(familyOf(got.author?.[0]), familyOf(r.author[0])),
      'author count': (got.author?.length || 0) === shown,
      year: got.issued?.year === r.issued.year,
      title: same(got.title, r.title),
      container: !line.includes(r.container || '\u0000') ? null : same(got.container, r.container),
      volume: !r.volume || !['article-journal', 'article-magazine'].includes(r.type) ? null : String(got.volume || '') === String(r.volume),
      issue: !r.issue || r.type !== 'article-journal' ? null : String(got.issue || '') === String(r.issue),
      'first page': !r.pages || !line.includes(firstPage(r.pages)) || !firstPage(r.pages) ? null : firstPage(got.pages) === firstPage(r.pages),
      'doi or url': !(cleanDoi(r.doi) || r.url) || !/doi|https?:|www\./i.test(line) ? null : (cleanDoi(r.doi) ? cleanDoi(got.doi).toLowerCase() === cleanDoi(r.doi).toLowerCase() : same((got.url || '').replace(/^https?:\/\//, ''), r.url.replace(/^https?:\/\//, ''))),
      type: coarse(got.type || 'book') === coarse(r.type),
    };
    let bad = [];
    for (const f of FIELDS) { if (checks[f] === null) continue; t[f][1]++; if (checks[f]) t[f][0]++; else bad.push(f); }
    // Wrong in a field the reader does not mark as one to check.
    silent[style] = silent[style] || [0, 0]; silent[style][1]++;
    if (bad.some((f) => !['author count', 'type', 'doi or url'].includes(f)) && !unsure.length) silent[style][0]++;
    if (bad.length && misses[style].length < SHOW && (n * 7) % 11 === 0) misses[style].push({ line, bad, got: { author: (got.author || []).map(familyOf), year: got.issued?.year, title: got.title, container: got.container, volume: got.volume, issue: got.issue, pages: got.pages, type: got.type } });
  });
}
console.log(files.length + ' files, ' + pool.length + ' usable entries, ' + sample.length + ' sampled, reader threw ' + threw + ' times\n');
console.log('style'.padEnd(24) + FIELDS.map((f) => f.padStart(13)).join('') + 'silent wrong'.padStart(14));
for (const style of STYLE_IDS) console.log(style.padEnd(24) + FIELDS.map((f) => { const [ok, n] = table[style][f]; return (n ? (100 * ok / n).toFixed(1) + '%' : '-').padStart(13); }).join('') + ((100 * silent[style][0] / silent[style][1]).toFixed(1) + '%').padStart(14));
for (const style of STYLE_IDS) for (const m of misses[style]) console.log('\n[' + style + '] wrong: ' + m.bad.join(', ') + '\n  ' + m.line.slice(0, 300) + '\n  read as: ' + JSON.stringify(m.got).slice(0, 400));
