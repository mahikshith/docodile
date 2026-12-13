// A check on files the tests never use: inputs made by other programs
// (LibreOffice, python-docx, openpyxl, ReportLab), sent through the running
// server over stdio, and every output opened again by a different reader
// (pdf.js, pypdf, pdftotext, python-docx, openpyxl). Needs python3 with those
// packages, soffice and pdftotext; whatever is missing is skipped.
//   node scripts/unseen-check.mjs
import { mkdtemp, writeFile, readFile, copyFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { load as pdfjsText } from '../test/pdfjs.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const dir = await mkdtemp(path.join(tmpdir(), 'docodile-unseen-'));
const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok }); console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail ? ' (' + detail + ')' : '')); };
const has = (cmd, args = ['--version']) => { try { execFileSync(cmd, args, { stdio: 'ignore' }); return true; } catch { return false; } };
const py = (code, ...args) => execFileSync('python3', ['-I', '-c', code, ...args], { encoding: 'utf8' });

// ---------- Inputs from other programs ----------
const made = [];
if (has('python3', ['-I', '-c', 'import docx, openpyxl, reportlab'])) {
  py(String.raw`
import sys, docx, openpyxl, datetime
from reportlab.lib.pagesizes import A4
from reportlab.pdfgen import canvas
d = sys.argv[1]
w = docx.Document()
w.add_heading('Quarterly notes', 1)
p = w.add_paragraph('Plain, '); p.add_run('bold').bold = True; p.add_run(' and '); p.add_run('italic').italic = True; p.add_run(' — café, naïve, Zürich.')
for t in ['first point', 'second point']: w.add_paragraph(t, style='List Bullet')
t = w.add_table(rows=3, cols=3)
for r, row in enumerate([['Region', 'Q1', 'Q2'], ['North', '120', '135'], ['South', '98', '101']]):
  for c, v in enumerate(row): t.cell(r, c).text = v
w.save(d + '/python-docx.docx')
b = openpyxl.Workbook(); s = b.active; s.title = 'Sales'
for row in [['Item', 'Units', 'Price', 'Total'], ['Tea', 3, 4.5, '=B2*C2'], ['Cake', 2, 3.25, '=B3*C3']]: s.append(row)
s2 = b.create_sheet('Staff'); s2.append(['Name', 'Start']); s2.append(['Ana', datetime.date(2024, 5, 1)])
b.save(d + '/openpyxl.xlsx')
c = canvas.Canvas(d + '/reportlab-invoice.pdf', pagesize=A4)
y = 800
for x, text in [(50, 'Northwind Supplies Ltd'), (400, 'INVOICE')]: c.drawString(x, y, text)
lines = [('Invoice number:', 'NW-5531'), ('Invoice date:', '2026-02-03'), ('Due date:', '2026-03-05'), ('Bill to:', 'Corner Cafe')]
for i, (k, v) in enumerate(lines): c.drawString(50, 760 - i * 16, k); c.drawString(160, 760 - i * 16, v)
y = 660
for x, h in [(50, 'Description'), (300, 'Qty'), (360, 'Price'), (450, 'Amount')]: c.drawString(x, y, h)
for i, row in enumerate([('Coffee beans 1kg', '4', '18.00', '72.00'), ('Paper cups (100)', '10', '6.50', '65.00')]):
  for x, v in zip([50, 300, 360, 450], row): c.drawString(x, y - 20 - i * 18, v)
for i, (k, v) in enumerate([('Subtotal', '137.00'), ('VAT 20%', '27.40'), ('Total GBP', '164.40')]): c.drawString(360, 580 - i * 16, k); c.drawString(450, 580 - i * 16, v)
c.save()
`, dir);
  made.push('python-docx.docx', 'openpyxl.xlsx', 'reportlab-invoice.pdf');
} else console.log('SKIP python3 with python-docx, openpyxl and reportlab');

if (has('soffice') && made.includes('python-docx.docx')) {
  await writeFile(path.join(dir, 'page.html'), '<html><body><h1>Field report</h1><p>Written in LibreOffice for the check. <b>Bold</b> and <i>italic</i>.</p><ol><li>Walk the route</li><li>Note the gates</li></ol><table border="1"><tr><th>Gate</th><th>State</th></tr><tr><td>East</td><td>Broken</td></tr></table></body></html>');
  execFileSync('soffice', ['--headless', '--convert-to', 'docx:MS Word 2007 XML', '--outdir', dir, path.join(dir, 'page.html')], { stdio: 'ignore', timeout: 120000 });
  await copyFile(path.join(dir, 'page.docx'), path.join(dir, 'libreoffice.docx'));
  execFileSync('soffice', ['--headless', '--convert-to', 'pdf', '--outdir', dir, path.join(dir, 'libreoffice.docx')], { stdio: 'ignore', timeout: 120000 });
  made.push('libreoffice.docx', 'libreoffice.pdf');
} else console.log('SKIP soffice');
await copyFile(path.join(here, '../../website/dist/samples/sample.pdf'), path.join(dir, 'sample.pdf'));

// ---------- Through the server ----------
const transport = new StdioClientTransport({ command: process.execPath, args: [path.join(here, '../server.mjs'), dir], stderr: 'ignore' });
const client = new Client({ name: 'unseen-check', version: '1' });
await client.connect(transport);
const run = async (name, args) => { const r = await client.callTool({ name, arguments: args }); if (r.isError) throw new Error(name + ': ' + r.content[0].text); return r.structuredContent; };
const pdfOk = async (file, want) => {
  const { pages, info } = await pdfjsText(await readFile(file));
  let pypdf = '';
  try { pypdf = py('import sys, pypdf; r = pypdf.PdfReader(sys.argv[1], strict=True); print(len(r.pages))', file).trim(); } catch (e) { pypdf = 'error'; }
  let poppler = '';
  if (has('pdftotext', ['-v'])) poppler = execFileSync('pdftotext', ['-q', file, '-'], { encoding: 'utf8' });
  return { pages: pages.length, pypdf, text: pages.join(' '), poppler, stamped: ['Producer', 'Creator', 'CreationDate', 'ModDate', 'Author'].filter((k) => info[k]), want: want ? want.test(pages.join(' ')) && (!poppler || want.test(poppler.replace(/\s+/g, ' '))) : true };
};

async function step(name, job) { try { await job(); } catch (error) { check(name, false, error.message.slice(0, 160)); } }

if (made.includes('python-docx.docx')) {
  await step('python-docx DOCX to PDF', async () => {
    const out = await run('convert_file', { path: 'python-docx.docx', to: 'pdf' });
    const r = await pdfOk(out.files[0].path, /Quarterly notes[\s\S]*café, naïve, Zürich[\s\S]*North/);
    check('python-docx DOCX to PDF opens in pdf.js, pypdf and pdftotext with its words', r.want && r.pypdf === String(r.pages), r.pages + ' page(s), pypdf ' + r.pypdf);
    check('python-docx DOCX to PDF stamps no producer or date', !r.stamped.length, r.stamped.join(', '));
  });
  await step('python-docx DOCX to XLSX', async () => {
    const out = await run('convert_file', { path: 'python-docx.docx', to: 'xlsx' });
    const rows = JSON.parse(py('import sys, json, openpyxl; s = openpyxl.load_workbook(sys.argv[1]).active; print(json.dumps([[c for c in r] for r in s.iter_rows(values_only=True)]))', out.files[0].path));
    check('the Word table comes out as a sheet openpyxl reads', JSON.stringify(rows) === JSON.stringify([['Region', 'Q1', 'Q2'], ['North', 120, 135], ['South', 98, 101]]), JSON.stringify(rows));
  });
}
if (made.includes('openpyxl.xlsx')) {
  await step('openpyxl XLSX', async () => {
    const csv = await run('convert_file', { path: 'openpyxl.xlsx', to: 'csv' });
    check('a two-sheet workbook gives two CSV files', csv.files.length === 2, csv.files.map((f) => f.name).join(', '));
    const json = await run('convert_file', { path: 'openpyxl.xlsx', to: 'json' });
    const value = JSON.parse(await readFile(json.files[0].path, 'utf8'));
    check('openpyxl XLSX to JSON keeps both sheets and the numbers', !!value.Sales && value.Sales[0].Item === 'Tea' && value.Sales[0].Units === 3 && !!value.Staff, JSON.stringify(value).slice(0, 160));
    const docx = await run('convert_file', { path: 'openpyxl.xlsx', to: 'docx' });
    const cells = py('import sys, docx; d = docx.Document(sys.argv[1]); print(len(d.tables), d.tables[0].cell(1, 0).text)', docx.files[0].path).trim();
    check('XLSX to DOCX opens in python-docx with the table', /^\d+ Tea$/.test(cells), cells);
  });
}
if (made.includes('libreoffice.docx')) {
  await step('LibreOffice files', async () => {
    const pdf = await run('convert_file', { path: 'libreoffice.docx', to: 'pdf' });
    const r = await pdfOk(pdf.files[0].path, /Field report[\s\S]*Walk the route[\s\S]*East/);
    check('LibreOffice DOCX to PDF opens everywhere with its words', r.want && r.pypdf === String(r.pages), r.pages + ' page(s)');
    const docx = await run('convert_file', { path: 'libreoffice.pdf', to: 'docx' });
    const text = py('import sys, docx; d = docx.Document(sys.argv[1]); print(" ".join(p.text for p in d.paragraphs))', docx.files[0].path);
    check('LibreOffice PDF to DOCX opens in python-docx with the words', /Field report/.test(text) && /Walk the route/.test(text), text.slice(0, 80));
    const info = await run('pdf_info', { path: 'libreoffice.pdf' });
    const clean = await run('remove_pdf_metadata', { path: 'libreoffice.pdf' });
    const after = await pdfOk(clean.file.path, /Field report/);
    check('metadata removed from a LibreOffice PDF, pages intact', info.hidden.length > 0 && !after.stamped.length && after.want && after.pypdf === String(after.pages), info.hidden.map((h) => h.label).join(', '));
  });
}
if (made.includes('reportlab-invoice.pdf')) {
  await step('ReportLab invoice', async () => {
    const r = await run('read_invoice', { path: 'reportlab-invoice.pdf' });
    const f = r.fields;
    check('an invoice drawn by ReportLab is read', f.number === 'NW-5531' && f.date === '2026-02-03' && f.total === 164.4 && f.currency === 'GBP', JSON.stringify({ n: f.number, d: f.date, t: f.total, c: f.currency, s: r.status, lines: r.lines.length }));
  });
}
await step('three-file merge', async () => {
  const inputs = ['sample.pdf', ...['libreoffice.pdf', 'reportlab-invoice.pdf'].filter((f) => made.includes(f))];
  const counts = [];
  for (const f of inputs) counts.push((await run('pdf_info', { path: f })).pages);
  const merged = await run('merge_pdfs', { paths: inputs, name: 'three' });
  const r = await pdfOk(merged.file.path);
  check('a ' + inputs.length + '-file merge opens in pdf.js and pypdf with every page', r.pages === counts.reduce((a, b) => a + b) && r.pypdf === String(r.pages) && !r.stamped.length, r.pages + ' pages');
  const split = await run('split_pdf', { path: merged.file.path, ranges: '1-2, 3-' });
  const parts = await Promise.all(split.files.map((f) => pdfOk(f.path)));
  check('splitting the merge again gives the same pages', parts.reduce((n, p) => n + p.pages, 0) === r.pages && parts.every((p) => p.pypdf === String(p.pages)));
});

await client.close();
const failed = results.filter((r) => !r.ok).length;
console.log('\n' + (results.length - failed) + ' of ' + results.length + ' checks passed. Files are in ' + dir);
process.exit(failed ? 1 : 0);
