// Runs the citation checker (dist/cite-check.js) over papers with planted mistakes.
// usage: node scripts/cite-bench/check.mjs [--show]      exit code 1 when a planted mistake is missed or a clean spot is flagged
import { PAPERS } from './papers.mjs';
const D = new URL('../../dist/', import.meta.url).href;
const { checkPaper } = await import(D + 'cite-check.js');
const show = process.argv.includes('--show');
let missed = 0, falseAlarms = 0, found = 0, wanted = 0;
// Every place a piece of text sits in the paper.
const places = (text, piece) => { const out = []; for (let i = text.indexOf(piece); i >= 0; i = text.indexOf(piece, i + 1)) out.push([i, i + piece.length]); return out; };
const overlaps = (a, b) => a[0] < b[1] && b[0] < a[1];
for (const paper of PAPERS) {
  for (const auto of [false, true]) {
    const result = checkPaper(paper.text, auto ? {} : { style: paper.style });
    const label = paper.name + (auto ? ' (style found by itself: ' + result.style + ')' : '');
    const lines = [];
    for (const [code, piece] of paper.want) {
      wanted++;
      const at = places(paper.text, piece);
      if (!at.length) throw new Error('fixture: "' + piece + '" is not in ' + paper.name);
      const hit = result.findings.some((f) => f.code === code && at.some((p) => overlaps(p, [f.at.start, f.at.end])));
      if (hit) found++; else { missed++; lines.push('  MISSED ' + code + ' at "' + piece + '"'); }
    }
    for (const piece of paper.clean) {
      const at = places(paper.text, piece);
      if (!at.length) throw new Error('fixture: "' + piece + '" is not in ' + paper.name);
      // A clean piece may sit inside a longer flagged one elsewhere, so only findings that lie inside it count.
      const hits = result.findings.filter((f) => at.some((p) => f.at.start >= p[0] && f.at.end <= p[1]));
      for (const f of hits) { falseAlarms++; lines.push('  FALSE ALARM ' + f.code + ' at "' + piece + '": ' + f.message); }
    }
    const extra = result.findings.filter((f) => !paper.want.some(([code, piece]) => f.code === code && places(paper.text, piece).some((p) => overlaps(p, [f.at.start, f.at.end]))));
    console.log(label + ': ' + result.citations.length + ' citations, ' + result.references.length + ' references, ' + result.findings.length + ' findings' + (lines.length ? '' : ', all as planted'));
    for (const l of lines) console.log(l);
    if (show) for (const f of extra) console.log('  also: ' + f.code + ' "' + paper.text.slice(f.at.start, f.at.end).slice(0, 70).replace(/\n/g, ' ') + '": ' + f.message);
  }
}
console.log('\nplanted mistakes found: ' + found + ' / ' + wanted + ', false alarms on clean spots: ' + falseAlarms);
const pass = !missed && !falseAlarms;
console.log(pass ? 'TARGET MET' : 'TARGET MISSED');
process.exit(pass ? 0 : 1);
