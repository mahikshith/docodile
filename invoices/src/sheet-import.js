// Many invoices from one spreadsheet: a row per line, and each invoice number becomes an invoice on the list.
import { invoicesFromRows, linesFromRows, normalize, emptyInvoice, SAMPLE_ROWS } from './invoice-model.js';
import { writeStyledXlsx } from './sheet-write.js';
import { download } from './save.js';
import { toast, menu, filePicker } from './kit.js';

export const sheetPicker = (app) => filePicker('.xlsx,.xlsm,.ods,.csv,.tsv', ([file]) => importSheet(app, file));
export const fromSheet = (picker) => menu('Invoices from Excel', [['upload', 'Choose my sheet', () => picker.click(), { note: 'Excel or CSV, one row per line' }], ['save', 'Get a sample to fill in', () => sampleSheet()]]);
export async function rowsOfSheet(file) {
  if (file.size > 20_000_000) throw new Error('That file is over 20 MB.');
  const ext = (file.name.split('.').pop() || '').toLowerCase(), bytes = new Uint8Array(await file.arrayBuffer()), data = await import('./conv-data.js');
  if (ext === 'xlsx' || ext === 'xlsm') return (await data.readXlsx(bytes)).sheets[0].rows;
  if (ext === 'ods') return (await data.readOds(bytes)).sheets[0].rows;
  return data.parseDelimited(new TextDecoder().decode(bytes));
}
export async function importSheet(app, file) {
  try {
    const rows = await rowsOfSheet(file), base = normalize({ ...emptyInvoice(app.today()), ...(app.lib.meta.business || {}) }, app.today()), got = invoicesFromRows(rows, base, app.today());
    if (got.invoices.length) {
      let last = null, clash = 0; const added = [];
      for (const invoice of got.invoices) { if (app.lib.numberTaken(invoice.number)) { clash++; invoice.number = app.lib.freeNumber(invoice.kind); } last = await app.lib.saveDoc({ invoice, state: 'draft' }); added.push(last.id); }
      app.go(got.invoices.length === 1 ? 'edit/' + last.id : 'invoices/draft');
      toast((got.invoices.length === 1 ? 'One invoice' : got.invoices.length + ' invoices') + ' added as drafts.' + (clash ? ' ' + clash + ' had a number you already used, so they got a new one.' : ''), added.length > 1 ? { time: 12000, action: 'Undo', run: async () => { for (const id of added) await app.lib.removeDoc(id); app.refresh(); toast('Taken out again.'); } } : {});
      return;
    }
    const { lines } = linesFromRows(rows);
    if (!lines.length) throw new Error('No lines found. The sheet needs a Description column and a Quantity or Price column.');
    const doc = await app.lib.saveDoc({ invoice: { ...base, number: app.lib.freeNumber('invoice'), lines }, state: 'draft' });
    app.go('edit/' + doc.id); toast(lines.length + (lines.length === 1 ? ' line' : ' lines') + ' put on a new invoice.');
  } catch (error) { toast(error.message || 'That sheet couldn’t be read.', { bad: true }); }
}
export async function sampleSheet() {
  const [head, ...rest] = SAMPLE_ROWS;
  download(await writeStyledXlsx({ sheets: [{ name: 'Invoices', rows: [head.map((v) => ({ v, style: 'head' })), ...rest], freeze: 1 }] }), 'invoices-sample.xlsx');
  toast('Fill it in, one row per line, then choose it here.');
}
