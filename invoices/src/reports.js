// Reports: what you invoiced and received month by month, the tax in it, and who owes you.
import { el, button, segments, pick, field, empty, toast } from './kit.js';
import { money, section } from './doc-bits.js';
import { monthly, agedOwed, currenciesUsed, AGES } from './library.js';
import { formatDate, currencyOf } from './invoice-model.js';
import { reportSheet } from './formats.js';
import { download, saved } from './save.js';
import { link } from './home.js';

const monthName = (key, long = false) => { const words = formatDate(key + '-01', long ? 'long' : 'short').replace(/^1 /, ''); return long ? words : words.replace(/ \d{4}$/, ''); };
// 0, 1, 2 or 5 times a power of ten: a top for the scale that people can read.
export const niceTop = (max) => { if (!(max > 0)) return 1; const p = 10 ** Math.floor(Math.log10(max)); return [1, 2, 2.5, 5, 10].map((m) => m * p).find((v) => v >= max); };

export function reportsScreen(app) {
  const docs = [...app.lib.docs.values()], bills = [...app.lib.bills.values()], codes = currenciesUsed(docs, bills), today = app.iso(), body = el('div', {});
  let code = codes.includes(app.reportCode) ? app.reportCode : codes[0], months = app.reportMonths || 12;
  if (!codes.length) return { node: [app.top('Reports', {}), empty('chart', 'Nothing to report yet', 'Send an invoice or keep a bill, and your months show here.', link('New invoice', '#new/invoice', { kind: 'main', ic: 'plus' }))], title: 'Reports' };
  function draw() {
    app.reportCode = code; app.reportMonths = months;
    const rows = monthly(docs, bills, code, today, months), aged = agedOwed(docs, today).filter((a) => a.currency === code), sum = (key) => rows.reduce((n, r) => n + r[key], 0), m = (v) => money(app, v, code), k = 10 ** currencyOf(code).decimals;
    // Months with nothing in them are only in the chart and the Excel file.
    const busy = rows.filter((r) => r.invoiced || r.tax || r.received || r.bills || r.billTax).reverse();
    const tile = (name, value, words = '') => el('div', { class: 'card stat' }, el('span', { class: 'soft' }, name), el('strong', {}, value), words ? el('small', { class: 'soft' }, words) : null);
    const top = niceTop(Math.max(...rows.map((r) => Math.max(r.invoiced, r.received))) / k), short = (v) => new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(v);
    const tip = el('div', { class: 'tip', hidden: true });
    const plot = el('div', { class: 'plot', role: 'img', 'aria-label': 'Invoiced and received for each month. The table below has the numbers.' }, [1, 0.5, 0].map((f) => { const line = el('div', { class: 'plot-line' }, el('span', {}, short(top * f))); line.style.bottom = f * 100 + '%'; return line; }), el('div', { class: 'plot-cols' }, rows.map((r) => {
      const bar = (v, cls) => { const b = el('i', { class: cls }); b.style.height = Math.max(0, v / k / top * 100) + '%'; return b; };
      const col = el('div', { class: 'plot-col', tabindex: 0, 'aria-label': monthName(r.month, true) + ': invoiced ' + m(r.invoiced) + ', received ' + m(r.received) }, el('span', { class: 'plot-bars' }, bar(r.invoiced, 'bar-one'), bar(r.received, 'bar-two')), el('small', {}, months > 12 ? monthName(r.month).slice(0, 1) : monthName(r.month)));
      const show = () => { tip.replaceChildren(el('strong', {}, monthName(r.month, true)), el('span', {}, 'Invoiced ' + m(r.invoiced)), el('span', {}, 'Received ' + m(r.received))); tip.hidden = false; const at = col.offsetLeft + col.offsetWidth / 2, wide = plot.clientWidth, half = tip.offsetWidth / 2; tip.style.left = Math.min(Math.max(at, half), wide - half) + 'px'; };
      for (const name of ['pointerenter', 'focus', 'click']) col.addEventListener(name, show); for (const name of ['pointerleave', 'blur']) col.addEventListener(name, () => { tip.hidden = true; });
      return col;
    })), tip);
    // Columns where every row is nothing are left out, so the rest fits a phone.
    const table = (heads, lines, foot, cls = '') => { const none = ['', m(0)], used = heads.map((_, i) => i === 0 || lines.some((l) => !none.includes(l[i]))), cut = (l) => l.filter((_, i) => used[i]); return drawn(cut(heads), lines.map(cut), foot && cut(foot), cls); };
    const drawn = (heads, lines, foot, cls) => el('div', { class: 'card table-box ' + cls }, el('table', { class: 'table' }, el('thead', {}, el('tr', {}, heads.map((h) => el('th', { scope: 'col' }, h)))), el('tbody', {}, lines.map((l) => el('tr', {}, l.map((c, i) => el(i ? 'td' : 'th', i ? {} : { scope: 'row' }, c))))), foot ? el('tfoot', {}, el('tr', {}, foot.map((c) => el('td', {}, c)))) : null));
    const save = async () => { const { writeStyledXlsx } = await import('./sheet-write.js'); download(await writeStyledXlsx(reportSheet(rows, code, agedOwed(docs, today), AGES)), 'report-' + code + '-' + today + '.xlsx'); saved(); };
    body.replaceChildren(el('div', { class: 'stats' }, tile('Invoiced', m(sum('invoiced'))), tile('Received', m(sum('received'))), tile('Bills', m(sum('bills'))), tile('Tax to pay', m(sum('tax') - sum('billTax')), 'After the tax on your bills')),
      section('Month by month', el('div', { class: 'card' }, el('div', { class: 'legend' }, el('span', {}, el('i', { class: 'bar-one' }), 'Invoiced'), el('span', {}, el('i', { class: 'bar-two' }), 'Received')), plot)),
      aged.length ? section('Who owes you', el('div', { class: 'card card-list only-phone' }, aged.map((a) => el('a', { class: 'line-row', href: '#customer/' + encodeURIComponent(a.name) }, el('span', { class: 'line-main' }, el('strong', {}, a.name), el('small', {}, AGES.filter(([x]) => a[x]).map(([, n]) => n).join(', '))), el('strong', { class: 'amount' }, m(a.total))))), table(['Customer', ...AGES.map(([, n]) => n), 'Total'], aged.map((a) => [el('a', { href: '#customer/' + encodeURIComponent(a.name) }, a.name), ...AGES.map(([x]) => a[x] ? m(a[x]) : ''), m(a.total)]), aged.length > 1 ? ['Total', ...AGES.map(([x]) => m(aged.reduce((n, a) => n + a[x], 0))), m(aged.reduce((n, a) => n + a.total, 0))] : null, 'only-wide')) : null,
      section('The numbers', !busy.length ? el('div', { class: 'card' }, el('p', { class: 'soft' }, 'Nothing in these months.')) : table(['Month', 'Invoiced', 'Tax on it', 'Received', 'Bills', 'Tax on bills'], busy.map((r) => [monthName(r.month, true), m(r.invoiced), m(r.tax), m(r.received), m(r.bills), m(r.billTax)]), ['Total', ...['invoiced', 'tax', 'received', 'bills', 'billTax'].map((x) => m(sum(x)))])),
      el('div', { class: 'row' }, button('Save to Excel', save, { ic: 'sheet' })), el('p', { class: 'soft' }, 'Months go by the date on the invoice; money received goes by the day it came. Ask your accountant which one your tax office counts.'));
  }
  draw();
  return { node: [app.top('Reports', {}), el('div', { class: 'row filters' }, codes.length > 1 ? field('Currency', pick(codes.map((c) => [c, c]), code, (v) => { code = v; draw(); }), 'field-line') : null, segments([[6, '6 months'], [12, '12 months'], [24, '2 years']], months, (v) => { months = v; draw(); }, { label: 'How far back' })), body], title: 'Reports' };
}
