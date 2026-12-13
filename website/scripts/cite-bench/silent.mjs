// Counts readings that are wrong and carry no warning (an empty `unsure`). usage: node scripts/cite-bench/silent.mjs <set.mjs>
import path from 'node:path'; import { pathToFileURL } from 'node:url';
const { REFS } = await import(pathToFileURL(path.resolve(process.argv[2])).href);
const D = new URL('../../dist/', import.meta.url).href;
const { parseReference } = await import(D + 'cite-parse.js');
const { sortKey, familyOf } = await import(D + 'cite-model.js');
const same = (a, b) => sortKey(a || '') === sortKey(b || '');
let wrong = 0, silent = 0, flaggedRight = 0, right = 0;
for (const ref of REFS) {
  const got = parseReference(ref.text) || { record: {}, unsure: [] };
  const g = got.record, w = ref.want;
  const bad = (w.first && !same(familyOf(g.author?.[0] || g.editor?.[0]), w.first)) || (w.year && g.issued?.year !== w.year) || (w.title && !same(g.title, w.title)) || (w.container && !same(g.container, w.container)) || (w.publisher && !same(g.publisher, w.publisher)) || (w.volume && String(g.volume || '') !== w.volume);
  if (bad) { wrong++; if (!got.unsure?.length) { silent++; console.log('SILENT: ' + ref.text.slice(0, 110)); } }
  else { right++; if (got.unsure?.length) flaggedRight++; }
}
console.log({ total: REFS.length, wrong, silentWrong: silent, right, rightButFlagged: flaggedRight });
