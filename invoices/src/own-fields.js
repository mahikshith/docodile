// Fields a person wants off every bill that the reader doesn't know: a project, a
// service period, a meter number. Each has a name and, if the paper calls it
// something else, those words too. They are found by their label: the words
// after it, beside it or under it. A place drawn on the page (invoice-learn.js)
// beats the label. Plain data, the same in Node and the browser.
import { INVOICE_COLUMNS } from './invoice-read.js';

export const MAX_OWN = 12;
export const ownKey = (name) => 'x:' + name;
const tidy = (v, max) => String(v ?? '').replace(/[\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
// One letter in, one letter out, so a place in the folded words is the same place in the real ones.
const fold = (s) => Array.from(s, (c) => { const f = c.normalize('NFD')[0].toLowerCase(); return f.length === c.length ? f : c; }).join('');

export function cleanOwn(list) {
  const seen = new Set(), out = [];
  for (const f of Array.isArray(list) ? list : []) {
    const name = tidy(f?.name, 40), id = name.toLowerCase();
    if (!name || seen.has(id) || nameTaken(name)) continue;
    seen.add(id); out.push({ name, words: tidy(f.words, 200) });
    if (out.length === MAX_OWN) break;
  }
  return out;
}
// The names of the columns that are always there can't be used twice.
export const nameTaken = (name) => ['seller address', 'pages read from', 'line', 'code', 'description', 'quantity', 'unit', 'unit price', 'tax %', 'amount', ...INVOICE_COLUMNS.map((c) => c.toLowerCase())].includes(tidy(name, 40).toLowerCase());

const labelsOf = (field) => [field.name, ...String(field.words || '').split(/[,;]/)].map((w) => fold(tidy(w, 60)).replace(/[\s:#.]+$/, '')).filter(Boolean).sort((a, b) => b.length - a.length);
const letter = /[\p{L}\p{N}]/u, isLabel = (text) => /[:：]\s*$/.test(text);
const box = (page, row, c) => ({ page, x0: c.x, y0: c.y0 ?? row.y - row.size, x1: c.right, y1: c.y1 ?? row.y + row.size * 0.3 });
const over = (a, b) => Math.min(a.right, b.right) - Math.max(a.x, b.x) > 0 || Math.abs(a.x - b.x) < 6;

function look(pages, label) {
  let second = null;
  for (const [n, page] of pages.entries()) for (const [i, row] of page.rows.entries()) for (const [k, cell] of row.cells.entries()) {
    const text = fold(cell.text), at = text.indexOf(label);
    if (at < 0 || at > 0 && letter.test(text[at - 1]) || letter.test(text[at + label.length] || '')) continue;
    const after = cell.text.slice(at + label.length), told = /^\s*(?:no\.?|nr\.?|number|#)?\s*[:：#]\s*(.*)$/i.exec(after), here = tidy(told ? told[1] : '', 200);
    // "Project: Blue Harbour", anywhere in the cell. Another "Name:" behind it is not part of the answer.
    if (here) return { value: here.replace(/\s+\p{L}[\p{L} ]{1,20}[:：].*$/u, '') || here, where: box(n, row, cell) };
    if (at > 0 && !told) continue;   // the word in the middle of a sentence
    const alone = !after.replace(/^\s*(?:no\.?|nr\.?|number)?[\s:：#.]*$/i, '');
    if (!alone) { const value = tidy(after.replace(/^[\s.\-–]+/, ''), 200); if (at === 0 && value && !second) second = { value, where: box(n, row, cell) }; continue; }
    const right = row.cells[k + 1], below = page.rows.slice(i + 1, i + 4).filter((r) => r.y - row.y < row.size * 4.5).find((r) => r.cells.some((c) => over(c, cell)));
    const under = below?.cells.find((c) => over(c, cell)), header = !told && under && right && below.cells.some((c) => c !== under && over(c, right));
    // A row of headings has its answers underneath, not beside.
    if (right && !header && !isLabel(right.text)) return { value: tidy(right.text, 200), where: box(n, row, right) };
    if (under && !isLabel(under.text)) return { value: tidy(under.text, 200), where: box(n, below, under) };
  }
  return second;
}
// { extra: { Project: 'Blue Harbour' }, where: { 'x:Project': box } }: every field asked for is there, empty when it wasn't found.
export function findOwn(pages, fields) {
  const extra = {}, where = {};
  for (const f of fields || []) {
    let got = null;
    for (const label of labelsOf(f)) if ((got = look(pages || [], label))) break;
    extra[f.name] = got?.value || '';
    if (got) where[ownKey(f.name)] = got.where;
  }
  return { extra, where };
}
