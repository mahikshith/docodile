// "For Xero or QuickBooks": asks what the taxes and the account are called
// there, once, and saves the period's sales (sales-files.js).
import { el, button, field, text, pick, sheet, segments, note, toast } from './kit.js';
import { salesOf, taxLabels, salesFiles } from './sales-files.js';
import { downloadAll } from './save.js';

const PERIODS = [['last', 'Last month'], ['month', 'This month'], ['quarter', 'Last three months'], ['year', 'This year'], ['before', 'Last year'], ['all', 'Everything']];
// First and last day of a period, by the calendar. "Last three months" are the three before this one.
export function periodOf(id, today) {
  const [y, m] = today.split('-').map(Number), day = (year, month, d) => new Date(Date.UTC(year, month - 1, d)).toISOString().slice(0, 10);
  return { last: { from: day(y, m - 1, 1), to: day(y, m, 0) }, month: { from: day(y, m, 1), to: day(y, m + 1, 0) }, quarter: { from: day(y, m - 3, 1), to: day(y, m, 0) }, year: { from: day(y, 1, 1), to: day(y, 12, 31) }, before: { from: day(y - 1, 1, 1), to: day(y - 1, 12, 31) } }[id] || { from: '', to: '' };
}
export function booksOut(app) {
  const kept = app.lib.meta.prefs?.sales || {}, all = [...app.lib.docs.values()], today = app.iso(), said = el('div', {}), body = el('div', { class: 'stack' }), show = el('p', { class: 'soft' });
  let target = kept.target === 'quickbooks' ? 'quickbooks' : 'xero', period = PERIODS.some(([id]) => id === kept.period) ? kept.period : 'last';
  if (!salesOf(all, today, periodOf(period, today)).length) period = 'all';
  const forms = Object.fromEntries(['xero', 'quickbooks'].map((id) => { const o = kept[id] || {}; return [id, { account: String(o.account || ''), dates: ['dmy', 'mdy'].includes(o.dates) ? o.dates : /^en-(US|CA|PH)$/i.test(navigator.language || '') ? 'mdy' : 'dmy', taxes: { ...(o.taxes && typeof o.taxes === 'object' ? o.taxes : {}) } }]; }));
  const chosen = () => salesOf(all, today, periodOf(period, today));
  function paint() {
    const o = forms[target], xero = target === 'xero', docs = chosen(), labels = taxLabels(docs); said.replaceChildren();
    show.textContent = docs.length + (docs.length === 1 ? ' sent invoice' : ' sent invoices') + '. Drafts and quotes stay out.';
    body.replaceChildren(segments([['xero', 'Xero'], ['quickbooks', 'QuickBooks']], target, (v) => { target = v; paint(); }, { label: 'For' }), field('Period', pick(PERIODS, period, (v) => { period = v; paint(); }, { 'data-k': 'period' })), show,
      xero ? field('Sales account code', text(o.account, (v) => { o.account = v; }, { placeholder: '200', maxlength: 120, 'data-k': 'account' })) : null,
      ...labels.map((l) => field(l + (xero ? ' is called' : ' has the tax code'), text(o.taxes[l] || '', (v) => { o.taxes[l] = v; }, { placeholder: xero ? (l.startsWith('No tax') ? 'No VAT' : '20% (VAT on Income)') : 'Leave empty if you use none', maxlength: 120, 'data-k': 'tax' }))),
      field('Dates', pick([['dmy', 'Day first'], ['mdy', 'Month first']], o.dates, (v) => { o.dates = v; })), said);
  }
  paint();
  sheet('For Xero or QuickBooks', body, { foot: (close) => [button('Cancel', close), button('Save', async () => {
    const o = forms[target], xero = target === 'xero', docs = chosen(), labels = taxLabels(docs), name = xero ? 'Xero' : 'QuickBooks', blank = labels.filter((l) => !String(o.taxes[l] || '').trim());
    const why = !docs.length ? 'No sent invoices in that period.' : xero && !o.account.trim() ? 'Type the account code, as it is in your Xero.' : xero && blank.length || blank.length && blank.length < labels.length ? 'Type what “' + blank[0] + '” is called in your ' + name + '.' : '';
    if (why) { said.replaceChildren(note(why, true)); return; }
    const got = salesFiles(docs, target, o), reasons = [...new Set(got.left.map((x) => x.why))].join(', ');
    if (!got.files.length) { said.replaceChildren(note('Nothing to save: ' + reasons + '.', true)); return; }
    const { writeDelimited } = await import('./conv-data.js');
    await downloadAll(got.files.map((f) => ({ data: writeDelimited(f.rows, ',', { safe: true }), name: f.name })), target + '-sales-' + today + '.zip');
    await app.lib.setPrefs({ sales: { target, period, ...forms } });
    close();
    sheet('Saved for ' + name, [el('p', { class: 'sheet-words' }, got.sales + (got.sales === 1 ? ' invoice' : ' invoices') + (got.files.length > 1 ? ', in ' + got.files.length + ' files. Import them one after another.' : '.')),
      el('ul', { class: 'sheet-words' }, el('li', {}, xero ? 'In Xero, import it under Invoices and say the amounts are tax exclusive.' : got.split ? 'Tax is on a line of its own, called “Sales tax”.' : 'In QuickBooks, say the amounts are exclusive of tax.'), el('li', {}, 'What you were paid is not in the file. Match that to your bank there.'), el('li', {}, 'Import a small period first and check it.'), got.left.length ? el('li', {}, got.left.length + ' left out: ' + reasons + '.') : null)], { foot: (shut) => [button('Done', shut, { kind: 'main' })] });
  }, { kind: 'main' })] });
}
