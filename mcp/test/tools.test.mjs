import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, writeFile, copyFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { Sandbox } from '../lib/sandbox.mjs';
import { workspace, caller, pdfText, FIXTURES } from './helpers.mjs';

const { work } = await workspace();
const sandbox = new Sandbox([work]);
const call = await caller(sandbox);
const bytesOf = (p) => readFile(p);
const { readXlsx } = await import('../../website/dist/conv-data.js');

const seller = { name: 'Acme GmbH', address: 'Hauptstraße 1\n10115 Berlin\nGermany', taxId: 'DE123456789', email: 'billing@acme.example' };
const buyer = { name: 'Beta SARL', address: '1 rue de la Paix\n75001 Paris\nFrance', taxId: 'FR12345678901', email: 'ap@beta.example' };
const invoice = { number: 'A-7', date: '2026-03-01', currency: 'EUR', from: seller, to: buyer, lines: [{ description: 'Consulting', quantity: 3, rate: 100, unit: 'h' }, { description: 'Travel', quantity: 1, rate: 45.5 }], taxes: [{ name: 'VAT', rate: 19 }] };

test('list_conversions shows what runs here and what stays on the site', async () => {
  const all = await call('list_conversions', {});
  assert.ok(all.data.routes.docx.includes('pdf') && all.data.routes.pdf.includes('docx') && all.data.routes.csv.includes('xlsx'));
  assert.ok(!all.data.routes.png && all.data.siteOnly.png.includes('pdf'), 'pictures are site only');
  assert.ok(all.data.siteOnly.pdf.includes('jpg') && all.data.siteOnly.pdf.includes('pptx'));
  assert.ok(!all.data.routes.mp3 && !all.data.routes.zip);
  const one = await call('list_conversions', { from: '.DOCX' });
  assert.deepEqual(Object.keys(one.data.routes), ['docx']);
  assert.match(one.text, /^docx → pdf/);
});

test('convert_file: Word to PDF opens in pdf.js with the words and no producer or date stamped', async () => {
  const { data } = await call('convert_file', { path: 'sample.docx', to: 'pdf' });
  assert.equal(data.files.length, 1);
  assert.equal(data.files[0].name, 'sample (1).pdf', 'the sample.pdf already there is kept');
  const read = await pdfText(await bytesOf(data.files[0].path));
  assert.match(read.pages.join(' '), /Garden club plan[\s\S]*Plant tulips Sam May/);
  for (const key of ['Producer', 'Creator', 'Author', 'CreationDate', 'ModDate']) assert.ok(!read.info[key], key + ' stamped');
});

test('convert_file: PDF to Word, Word to Markdown, and back to text', async () => {
  const docx = (await call('convert_file', { path: 'sample.pdf', to: 'docx', output_folder: 'out' })).data.files[0];
  assert.equal(path.dirname(docx.path), path.join(work, 'out'));
  const txt = (await call('convert_file', { path: docx.path, to: 'txt' })).data.files[0];
  assert.match(await readFile(txt.path, 'utf8'), /Lake walk/);
  const md = (await call('convert_file', { path: 'sample.docx', to: 'md' })).data.files[0];
  assert.match(await readFile(md.path, 'utf8'), /^# |\n# /);
});

test('convert_file: a table travels from Markdown to PDF to Excel to CSV and JSON', async () => {
  await writeFile(path.join(work, 'prices.md'), '# Prices\n\n| Item | Price |\n|---|---|\n| Tea | 4.5 |\n| Cake | 3 |\n');
  const pdf = (await call('convert_file', { path: 'prices.md', to: 'pdf' })).data.files[0];
  const xlsx = (await call('convert_file', { path: pdf.path, to: 'xlsx' })).data.files[0];
  const book = await readXlsx(new Uint8Array(await bytesOf(xlsx.path)));
  assert.deepEqual(book.sheets[0].rows.map((r) => r.map(String)), [['Item', 'Price'], ['Tea', '4.5'], ['Cake', '3']]);
  const csv = (await call('convert_file', { path: xlsx.path, to: 'csv' })).data.files[0];
  assert.equal((await readFile(csv.path, 'utf8')).trim(), 'Item,Price\r\nTea,4.5\r\nCake,3', 'CSV lines end the way RFC 4180 says');
  const json = (await call('convert_file', { path: csv.path, to: 'json' })).data.files[0];
  assert.deepEqual(JSON.parse(await readFile(json.path, 'utf8')), [{ Item: 'Tea', Price: 4.5 }, { Item: 'Cake', Price: 3 }]);
});

test('convert_file: real-world HTML with unclosed tags reads like a browser would', async () => {
  await writeFile(path.join(work, 'page.html'), '<!DOCTYPE html><title>Notes</title><h1>Notes</h1><p>One &amp; two<p>Three<ul><li>a<li>b</ul>');
  const md = (await call('convert_file', { path: 'page.html', to: 'md' })).data.files[0];
  const text = await readFile(md.path, 'utf8');
  assert.match(text, /# Notes/); assert.match(text, /One & two/); assert.match(text, /- a\n- b/);
});

test('convert_file: says when the PDF fonts here can’t draw some characters', async () => {
  await writeFile(path.join(work, 'greeting.md'), '# Hello\n\nCafé, Ελληνικά, Кириллица and 日本語.\n');
  const { data, text } = await call('convert_file', { path: 'greeting.md', to: 'pdf' });
  assert.equal(data.warnings.length, 1);
  assert.match(data.warnings[0], /^3 characters \(日 本 語\)/);
  assert.match(text, /Note: 3 characters/);
  assert.match((await pdfText(await bytesOf(data.files[0].path))).pages[0], /Café, Ελληνικά, Кириллица/);
  assert.deepEqual((await call('convert_file', { path: 'greeting.md', to: 'docx' })).data.warnings, []);
});

test('convert_file: routes that need a browser say so, and nothing is written', async () => {
  await copyFile(path.join(FIXTURES, 'portrait.png'), path.join(work, 'portrait.png'));
  await assert.rejects(call('convert_file', { path: 'portrait.png', to: 'pdf' }), /needs a browser/);
  await assert.rejects(call('convert_file', { path: 'sample.pdf', to: 'png' }), /Invalid option|isn’t available/);
  await assert.rejects(call('convert_file', { path: 'sample.docx', to: 'tsv' }), /isn’t available here/);
});

test('extract_text: PDF and Word, with a cap and an optional .txt', async () => {
  const pdf = await call('extract_text', { path: 'sample.pdf' });
  assert.match(pdf.data.text, /Lake walk: a short guide/);
  assert.equal(pdf.data.truncated, false);
  const capped = await call('extract_text', { path: 'sample.docx', max_chars: 100, save: true });
  assert.equal(capped.data.text.length, 100);
  assert.ok(capped.data.truncated && capped.data.characters > 100);
  assert.equal((await readFile(capped.data.saved.path, 'utf8')).length, capped.data.characters);
  const office = await call('extract_text', { path: 'own-font-libreoffice.pdf' });
  assert.ok(office.data.characters > 20);
});

test('pdf_info: pages, size and the hidden details a real app left', async () => {
  const sample = await call('pdf_info', { path: 'sample.pdf' });
  assert.equal(sample.data.pages, 2);
  assert.deepEqual(sample.data.firstPageSize, { width: 595, height: 842 });
  assert.deepEqual(sample.data.hidden, [], 'the site’s samples carry nothing');
  const office = await call('pdf_info', { path: 'own-font-libreoffice.pdf' });
  assert.ok(office.data.hidden.some((h) => /PDF tool|Made with|Created/.test(h.label)), JSON.stringify(office.data.hidden));
});

test('merge_pdfs: three PDFs from three makers become one with every page', async () => {
  const counts = [];
  for (const f of ['sample.pdf', 'own-font-libreoffice.pdf', 'own-font-chromium.pdf']) counts.push((await call('pdf_info', { path: f })).data.pages);
  const { data } = await call('merge_pdfs', { paths: ['sample.pdf', 'own-font-libreoffice.pdf', 'own-font-chromium.pdf'], name: 'all three' });
  assert.equal(data.file.name, 'all three.pdf');
  assert.equal(data.pages, counts.reduce((a, b) => a + b));
  const read = await pdfText(await bytesOf(data.file.path));
  assert.equal(read.pages.length, data.pages);
  assert.match(read.pages[0], /Lake walk/);
  assert.ok(!read.info.Producer, 'no producer stamped');
  await assert.rejects(call('merge_pdfs', { paths: ['sample.pdf'] }), /Too small|at least|>=2/i);
  await assert.rejects(call('merge_pdfs', { paths: ['sample.pdf', 'sample.docx'] }), /damaged or isn’t a PDF/);
});

test('extract_pdf_pages and split_pdf keep the right pages in the right order', async () => {
  const original = await pdfText(await bytesOf(path.join(work, 'sample.pdf')));
  const picked = await call('extract_pdf_pages', { path: 'sample.pdf', pages: '2, 1' });
  assert.deepEqual(picked.data.pages, [2, 1]);
  const back = await pdfText(await bytesOf(picked.data.file.path));
  assert.deepEqual(back.pages, [original.pages[1], original.pages[0]]);
  await assert.rejects(call('extract_pdf_pages', { path: 'sample.pdf', pages: '3' }), /has 2 pages/);
  const each = await call('split_pdf', { path: 'sample.pdf' });
  assert.deepEqual(each.data.files.map((f) => [f.from, f.to]), [[1, 1], [2, 2]]);
  assert.deepEqual((await pdfText(await bytesOf(each.data.files[1].path))).pages, [original.pages[1]]);
  const ranged = await call('split_pdf', { path: 'sample.pdf', ranges: '1-2, 2', output_folder: 'parts' });
  assert.deepEqual(ranged.data.files.map((f) => [f.from, f.to, path.basename(path.dirname(f.path))]), [[1, 2, 'parts'], [2, 2, 'parts']]);
});

test('remove_pdf_metadata strips what a real app left, and the pages stay', async () => {
  const { data } = await call('remove_pdf_metadata', { path: 'own-font-libreoffice.pdf' });
  assert.ok(data.removed.length > 0);
  assert.deepEqual(data.remaining, []);
  assert.equal(data.file.name, 'own-font-libreoffice (clean).pdf');
  const after = await call('pdf_info', { path: data.file.path });
  assert.deepEqual(after.data.hidden, []);
  const [a, b] = await Promise.all([pdfText(await bytesOf(path.join(work, 'own-font-libreoffice.pdf'))), pdfText(await bytesOf(data.file.path))]);
  assert.deepEqual(b.pages, a.pages);
});

test('make_invoice then read_invoice: the PDF reads back with the same numbers', async () => {
  const made = await call('make_invoice', { invoice, output_folder: 'invoices' });
  assert.equal(made.data.files.length, 1);
  assert.deepEqual(made.data.totals, { subtotal: 345.5, tax: 65.65, total: 411.15, currency: 'EUR' });
  assert.equal(made.data.einvoice, 'none');
  const read = await call('read_invoice', { path: made.data.files[0].path });
  assert.equal(read.data.via, 'text');
  assert.equal(read.data.status, 'ok');
  const f = read.data.fields;
  assert.deepEqual([f.number, f.date, f.seller, f.buyer, f.total, f.tax, f.currency], ['A-7', '2026-03-01', 'Acme GmbH', 'Beta SARL', 411.15, 65.65, 'EUR']);
  assert.equal(read.data.lines.length, 2);
  const info = await pdfText(await bytesOf(made.data.files[0].path));
  assert.ok(!info.info.Producer && !info.info.CreationDate, 'no producer or date stamped');
});

test('make_invoice with an e-invoice: UBL XML beside the PDF, and Factur-X inside it, both read back', async () => {
  const ubl = await call('make_invoice', { invoice, einvoice_format: 'en-ubl', output_folder: 'invoices' });
  assert.deepEqual(ubl.data.problems, []);
  assert.equal(ubl.data.einvoice, 'xml');
  const xml = ubl.data.files.find((f) => f.name.endsWith('.xml'));
  assert.match(await readFile(xml.path, 'utf8'), /<Invoice[\s\S]*urn:cen.eu:en16931:2017/);
  const fromXml = await call('read_invoice', { path: xml.path });
  assert.equal(fromXml.data.via, 'e-invoice');
  assert.equal(fromXml.data.fields.total, 411.15);

  const fx = await call('make_invoice', { invoice, einvoice_format: 'facturx', output_folder: 'invoices' });
  assert.equal(fx.data.einvoice, 'inside the PDF');
  assert.equal(fx.data.files.length, 1);
  const fromPdf = await call('read_invoice', { path: fx.data.files[0].path });
  assert.equal(fromPdf.data.via, 'e-invoice inside the PDF');
  assert.equal(fromPdf.data.fields.number, 'A-7');
  assert.equal(fromPdf.data.fields.total, 411.15);
});

test('make_invoice says what an e-invoice is missing and still makes the PDF', async () => {
  const got = await call('make_invoice', { invoice: { number: 'X-1', lines: [{ description: 'Thing', rate: 10 }] }, einvoice_format: 'xrechnung-ubl' });
  assert.equal(got.data.einvoice, 'not made');
  assert.ok(got.data.problems.length > 0);
  assert.deepEqual(got.data.files.map((f) => path.extname(f.name)), ['.pdf']);
  assert.match(got.text, /e-invoice was not made/);
});

test('read_invoice reads a plain text invoice', async () => {
  await writeFile(path.join(work, 'bill.txt'), 'INVOICE\nInvoice number: 2026-118\nInvoice date: 14/02/2026\nFrom: Corner Shop Ltd\nBill to: Jane Doe\n\nDescription   Qty   Price   Amount\nPaper   2   5.00   10.00\nInk   1   20.00   20.00\n\nSubtotal 30.00\nVAT 20% 6.00\nTotal GBP 36.00\n');
  const { data } = await call('read_invoice', { path: 'bill.txt' });
  assert.equal(data.fields.number, '2026-118');
  assert.equal(data.fields.date, '2026-02-14');
  assert.equal(data.fields.total, 36);
  assert.equal(data.fields.currency, 'GBP');
});

test('invoices_to_excel puts every invoice in one workbook and lists the ones it could not read', async () => {
  const a = (await call('make_invoice', { invoice })).data.files[0].path;
  const b = (await call('make_invoice', { invoice: { ...invoice, number: 'A-8', lines: [{ description: 'Audit', quantity: 2, rate: 250 }] } })).data.files[0].path;
  const { data } = await call('invoices_to_excel', { paths: [a, b, 'bill.txt', 'sample.docx'] });
  assert.equal(data.invoices.length, 4);
  assert.equal(data.invoices[3].status, 'failed');
  const book = await readXlsx(new Uint8Array(await bytesOf(data.file.path)));
  assert.deepEqual(book.sheets.map((s) => s.name), ['Invoices', 'Lines']);
  assert.deepEqual(book.sheets[0].rows.slice(1).map((r) => r[2]), ['A-7', 'A-8', '2026-118']);
  assert.equal(book.sheets[1].rows.length, 1 + 2 + 1 + 2);
});

test('format_citation formats fields and pasted references in several styles', async () => {
  const references = [{ type: 'article-journal', title: 'Learning to read', author: ['Smith, Jane', 'Lee, Kim'], container: 'Journal of Reading', issued: '2020', volume: '12', issue: '3', pages: '45-67', doi: '10.1234/abc' }];
  const apa = await call('format_citation', { style: 'apa7', references });
  assert.equal(apa.data.entries[0].text, 'Smith, J., & Lee, K. (2020). Learning to read. Journal of Reading, 12(3), 45–67. https://doi.org/10.1234/abc');
  assert.match(apa.data.entries[0].markdown, /\*Journal of Reading\*, \*12\*\(3\)/);
  assert.equal(apa.data.entries[0].inText, '(Smith & Lee, 2020)');
  const ieee = await call('format_citation', { style: 'ieee', references, text: 'Doe, Jane. The Big Book. Penguin, 2019.' });
  assert.equal(ieee.data.entries.length, 2);
  assert.match(ieee.data.entries[0].text, /^\[1\] /);
  const mla = await call('format_citation', { style: 'mla9', text: 'Doe, Jane. The Big Book. Penguin, 2019.' });
  assert.equal(mla.data.heading, 'Works Cited');
  assert.match(mla.data.entries[0].text, /^Doe, Jane\. The Big Book\. Penguin, 2019\.$/);
  await assert.rejects(call('format_citation', { style: 'apa7' }), /Give references/);
});

test('convert_data converts pasted data without touching files', async () => {
  const yaml = await call('convert_data', { text: '{"name":"Tea","tags":["hot","sweet"]}', to: 'yaml' });
  assert.equal(yaml.data.from, 'json');
  assert.match(yaml.data.text, /name: Tea\ntags:\n {2}- hot/);
  const json = await call('convert_data', { text: 'a,b\n1,x\n2,y\n', from: 'csv', to: 'json' });
  assert.deepEqual(JSON.parse(json.data.text), [{ a: 1, b: 'x' }, { a: 2, b: 'y' }]);
  const fromXml = await call('convert_data', { text: '<items><item><name>Tea</name></item><item><name>Cake</name></item></items>', to: 'json' });
  assert.match(fromXml.data.text, /Tea[\s\S]*Cake/);
  await assert.rejects(call('convert_data', { text: '{"a": ', from: 'json', to: 'yaml' }));
});

test('hash_file matches Node’s own SHA-256 and MD5', async () => {
  const bytes = await bytesOf(path.join(work, 'sample.pdf'));
  assert.equal((await call('hash_file', { path: 'sample.pdf' })).data.hash, createHash('sha256').update(bytes).digest('hex'));
  assert.equal((await call('hash_file', { path: 'sample.pdf', algorithm: 'MD5' })).data.hash, createHash('md5').update(bytes).digest('hex'));
});
