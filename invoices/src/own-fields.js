// Fields a person wants off every bill that the reader doesn't know: a project, a
// service period, a meter number. Each has a name and, if the paper calls it
// something else, those words too. They are found by their label: the words
// after it, beside it or under it. A place drawn on the page (invoice-learn.js)
// beats the label. Plain data, the same in Node and the browser.
import { INVOICE_COLUMNS, labelKind, isLineHead, parseDate } from './invoice-read.js';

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

// ---------- What else is on the paper ----------
// A bill often says more than there are columns for: a project, a vehicle, a delivery date. Whatever stands
// behind a label and was not read into a field is kept as { name, value }, so nothing found is lost.

export const MAX_OTHERS = 40;
export const REST = 'Other details';
const CONTACT = /^(?:tel|telephone|telefon|téléphone|teléfono|telefono|phone|ph|mobile|mob|cell|fax|telefax|email|e mail|mail|web|website|www|internet|attn|contact email|contact phone)$/;
// Small print, not something to keep in a column.
const SMALL = /^(?:page|seite|pagina|https?|please note|notes?|note|hinweis|terms (?:and|&) conditions|(?:returns?|refund) policy|registered office|regd\.? office|corporate office|(?:amount|total)? ?in words)$/;
const plain = (v) => String(v ?? '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
// "Job no.", "JOB #" and "Job number" are the same column.
export const otherKey = (name) => fold(String(name)).replace(/[^\p{L}\p{N}#°º]+/gu, ' ').trim().replace(/ ?(?:\b(?:no|nr|num|number|nummer|id|code|ref)|#|n[°º])$/, ' number').trim();
const nice = (name) => { const t = tidy(name, 40).replace(/[\s:：.#]+$/, ''), n = /\p{Ll}/u.test(t) || t.length <= 4 ? t : t[0] + t.slice(1).toLowerCase(); return nameTaken(n) ? n + ' on the bill' : n; };
const LABEL = String.raw`\p{L}[\p{L}\p{N}.\/&'’()°º-]*(?: [\p{L}\p{N}\/&'’()#°º.-]+){0,4}`;
const TOLD = new RegExp('^(' + LABEL + String.raw`)\s?(?<!\d)[:：]\s*(.*)$`, 'u'), NUMBERED = new RegExp('^(' + LABEL.replace('{0,4}', '{0,2}') + String.raw`\s?(?:#|\b(?:no|nr|number|id)\b\.?))\s*(\S*\d\S*)$`, 'iu');

export function findOthers(pages, reading, own = []) {
  const f = reading.fields || {}, known = Object.values(f).filter((v) => v !== null && v !== '').map(plain).filter(Boolean), dates = [f.date, f.due].filter(Boolean), out = [];
  const mine = new Set(own.flatMap((o) => labelsOf(o)).map(otherKey)), said = new Set();
  const inTable = (n, row) => (reading.where?.lines || []).some((b) => b && b.page === n && row.y >= b.y0 - 1 && row.y - row.size * 0.4 <= b.y1);
  const add = (label, value) => {
    value = tidy(value, 200).replace(/[\s|,–-]*(?:\p{L}+[:：])?[\s|,–-]*$/u, ''); label = tidy(label, 60).replace(/^[\s.\-–•]+/, '');
    // Two headings set close: the date belongs to the next one.
    const last = parseDate(value, reading.order); if (last?.index > 1 && [last.iso, last.other].some((x) => dates.includes(x))) value = tidy(value.slice(0, last.index), 200);
    const key = otherKey(label), kind = labelKind(label), p = plain(value);
    if (out.length >= MAX_OTHERS || !p || label.length < 2 || label.length > 40 || !/\p{L}{2}/u.test(label) || SMALL.test(key) || labelKind(value) || (kind === 'value' || /\b(?:date|datum)$/i.test(label)) && !/\d/.test(value) || /iban/i.test(label) && f.iban || ['sum', 'who', 'kind'].includes(kind) || mine.has(key)) return;
    // Read already: the same words are in a field, or it is one of the dates.
    if (known.some((k) => k === p || p.length > 3 && k.includes(p) || k.length > 3 && p.includes(k) && p.length < k.length + 6)) return;
    if (/\b(?:due|issue|invoice) ?date$/i.test(label) && !parseDate(value, reading.order)) return;
    if (kind === 'value' || /dat[eu]m?|fecha|data/i.test(label)) { const d = parseDate(value, reading.order); if (d && [d.iso, d.other].some((x) => dates.includes(x))) return; }
    if (said.has(key + '|' + p)) return;
    said.add(key + '|' + p);
    const there = out.find((o) => otherKey(o.name) === key);
    if (there) { if (there.value.length + value.length < 190) there.value += '; ' + value; return; }
    out.push({ name: nice(label), value, ...(CONTACT.test(key) ? { contact: true } : {}) });
  };
  for (const [n, page] of (pages || []).entries()) for (const [i, row] of page.rows.entries()) {
    if (inTable(n, row)) continue;
    const next = page.rows[i + 1], under = next && next.y - row.y < row.size * 4.5 && !inTable(n, next) ? next : null;
    // A strip of headings with the answers under it: "Sales rep   Ship via   Terms".
    if (under && row.cells.length >= 3 && under.cells.length >= 2 && row.cells.every((c) => !/\d/.test(c.text) && c.text.length <= 30 && !/[!?,]$/.test(c.text) && !/[:：]/.test(c.text)) && row.cells.some((c) => labelKind(c.text) === 'value' || /^(?:payment )?terms$/i.test(c.text.trim())) && row.cells.filter((c) => isLineHead(c.text)).length < 2) {
      for (const c of row.cells) { const a = under.cells.filter((x) => over(x, c)); if (a.length === 1 && !labelKind(a[0].text)) add(c.text, a[0].text); }
      continue;
    }
    for (const [k, cell] of row.cells.entries()) {
      // "Project: Harbour  Vehicle: LK21 ABC" in one piece is two of them.
      const parts = [];
      for (const bit of cell.text.split(/\s+(?=\p{Lu}[\p{L}.]{1,14}(?: (?:no\.?|number|name|date|id|#))?[:：]\s)/u)) { if (parts.length && !TOLD.exec(parts.at(-1))?.[2]) parts.push(parts.pop() + ' ' + bit); else parts.push(bit); }
      for (const part of parts) {
        const m = TOLD.exec(part.trim()) || NUMBERED.exec(part.trim());
        if (!m) continue;
        if (m[2]) { add(m[1], m[2]); continue; }
        const right = row.cells[k + 1], below = page.rows.slice(i + 1, i + 3).filter((r) => r.y - row.y < row.size * 3).flatMap((r) => r.cells).find((c) => Math.abs(c.x - cell.x) < 6);
        const got = right && right.x - cell.right < row.size * 25 ? right : below;
        if (got && !/[:：]\s*$/.test(got.text) && !TOLD.test(got.text)) add(m[1], got.text);
      }
    }
  }
  return out;
}
// The names that make columns of their own when these bills go into one file: what two or more of them say.
export function sharedOthers(list, max = 12) {
  const seen = new Map();
  for (const r of list) for (const key of new Set((r.others || []).filter((o) => !o.contact).map((o) => otherKey(o.name)))) { const s = seen.get(key) || { n: 0, name: r.others.find((o) => otherKey(o.name) === key).name }; s.n++; seen.set(key, s); }
  return [...seen.values()].filter((s) => s.n > 1).sort((a, b) => b.n - a.n).slice(0, max).map((s) => s.name);
}
export const otherValue = (r, name) => (r.others || []).find((o) => otherKey(o.name) === otherKey(name))?.value || '';
// Everything that has no column of its own, in one cell. `shown` are the names that do.
export const restOf = (r, shown = []) => { const have = new Set(shown.map(otherKey)); return (r.others || []).filter((o) => !have.has(otherKey(o.name))).map((o) => o.name + ': ' + o.value).join('; '); };
export const cleanOthers = (list) => (Array.isArray(list) ? list : []).filter((o) => o && tidy(o.name, 60) && tidy(o.value, 400)).slice(0, MAX_OTHERS).map((o) => ({ name: tidy(o.name, 60), value: tidy(o.value, 400), ...(o.contact ? { contact: true } : {}) }));
