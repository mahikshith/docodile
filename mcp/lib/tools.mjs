// Every tool the connector offers: its name, a one-sentence description, the
// input it takes (zod), what it returns, and the job. The jobs read and write
// files only through the sandbox, and only run engines verified in Node.
import path from 'node:path';
import { z } from 'zod';
import * as E from './engines.mjs';
import { lookupAllowed } from './network.mjs';

const { routes } = await E.conversions();
const TARGETS = [...new Set(Object.values(routes).flat())].sort();
const EINVOICE = (await E.einvoiceFormats()).map((f) => f.id);
const STYLES = (await E.citationStyles()).map((s) => s.id);
const KINDS = await E.invoiceKinds();
const DATA_IN = ['json', 'yaml', 'toml', 'xml', 'jsonl', 'csv', 'tsv'];
const DATA_OUT = ['json', 'yaml', 'toml', 'xml', 'jsonl', 'csv', 'tsv', 'sql'];

const filePath = z.string().min(1).describe('Path of the file, absolute or relative to the first allowed folder.');
const outputFolder = z.string().optional().describe('Folder to save into. Default: the folder of the (first) input file. Must be inside an allowed folder.');
const written = z.object({ path: z.string(), name: z.string(), bytes: z.number() });

const size = (n) => n < 1024 ? n + ' B' : n < 1024 * 1024 ? (n / 1024).toFixed(1) + ' KB' : (n / 1024 / 1024).toFixed(1) + ' MB';
const listFiles = (files) => files.map((f) => '- ' + f.path + ' (' + size(f.bytes) + ')').join('\n');
const stem = (name) => name.replace(/\.[^.]+$/, '') || 'file';

async function saveAll(sandbox, folder, near, outputs) {
  const dir = await sandbox.outputFolder(folder, near);
  const out = [];
  for (const o of outputs) out.push(await sandbox.write(dir, o.name, o.bytes));
  return out;
}

const citationRecord = z.looseObject({
  type: z.string().optional().describe('book, article-journal, chapter, webpage, report, thesis, paper-conference, video, legal-case, legislation, software, dataset and more. Default: book.'),
  title: z.string().optional(),
  author: z.array(z.string()).optional().describe('Names as written, e.g. "Smith, Jane" or "Jane Smith". An organisation: its name.'),
  editor: z.array(z.string()).optional(),
  container: z.string().optional().describe('The journal, book, newspaper or website it appears in.'),
  publisher: z.string().optional(),
  place: z.string().optional(),
  issued: z.string().optional().describe('Date published: "2020", "2020-05-24" or "May 2020".'),
  accessed: z.string().optional().describe('Date seen, for web pages.'),
  volume: z.string().optional(), issue: z.string().optional(), pages: z.string().optional(), edition: z.string().optional(),
  doi: z.string().optional(), url: z.string().optional(),
});

const invoiceLine = z.looseObject({
  description: z.string(), details: z.string().optional(), quantity: z.number().optional().describe('Default 1.'), unit: z.string().optional(),
  rate: z.number().describe('Price for one unit.'), discount: z.number().optional().describe('Percent off this line (or an amount with discountType "amount").'),
});
const party = z.looseObject({ name: z.string().optional(), address: z.string().optional().describe('Lines separated by \\n.'), email: z.string().optional(), phone: z.string().optional(), taxId: z.string().optional() });
const invoiceInput = z.looseObject({
  kind: z.enum(KINDS).optional().describe('Default invoice.'),
  number: z.string().optional(), date: z.string().optional().describe('YYYY-MM-DD. Default today.'), due: z.string().optional().describe('YYYY-MM-DD.'),
  terms: z.string().optional().describe('receipt, net7, net14, net15, net30 (default), net45, net60, net90, eom, or custom (then give due).'), po: z.string().optional(), currency: z.string().optional().describe('ISO code, e.g. USD, EUR, GBP, INR.'),
  from: party.optional(), to: party.optional(), lines: z.array(invoiceLine).optional(),
  taxes: z.array(z.looseObject({ name: z.string(), rate: z.number() })).optional().describe('Tax rates applied to every line, e.g. [{ "name": "VAT", "rate": 20 }].'),
  discount: z.number().optional(), shipping: z.number().optional(), notes: z.string().optional(), termsText: z.string().optional(), payment: z.string().optional().describe('Bank details or how to pay.'),
});

export function tools() {
  return [
    {
      name: 'list_conversions',
      title: 'List conversions',
      description: 'Lists which file formats can be turned into which, here on this computer (optionally only from one format).',
      inputSchema: { from: z.string().optional().describe('A format or extension, e.g. docx, pdf, csv.') },
      outputSchema: { routes: z.record(z.string(), z.array(z.string())), siteOnly: z.record(z.string(), z.array(z.string())) },
      annotations: { readOnlyHint: true, openWorldHint: false },
      async run({ from }) {
        const c = await E.conversions();
        const id = from ? c.detect(new File([], 'x.' + from.replace(/^\./, ''))) || from.toLowerCase() : null;
        const pick = (map) => id ? (map[id] ? { [id]: map[id] } : {}) : map;
        const data = { routes: pick(c.routes), siteOnly: pick(c.siteOnly) };
        const lines = Object.entries(data.routes).map(([f, to]) => f + ' → ' + to.join(', '));
        const away = Object.keys(data.siteOnly).length ? '\nOn the website only (they need a browser): ' + Object.entries(data.siteOnly).map(([f, to]) => f + ' → ' + to.join(', ')).join('; ') : '';
        return { text: (lines.length ? lines.join('\n') : 'Nothing here reads ' + (from || 'that') + '.') + away, data };
      },
    },
    {
      name: 'convert_file',
      title: 'Convert a file',
      description: 'Converts a document, spreadsheet, data file or subtitle file into another format and saves the result next to it (never replacing a file).',
      inputSchema: { path: filePath, to: z.enum(TARGETS).describe('Target format, e.g. pdf, docx, md, xlsx, csv, json.'), output_folder: outputFolder },
      outputSchema: { files: z.array(written), warnings: z.array(z.string()) },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
      async run({ path: p, to, output_folder }, { sandbox }) {
        const input = await sandbox.read(p);
        const { files: outputs, warnings } = await E.convert(input.bytes, input.name, to);
        const files = await saveAll(sandbox, output_folder, path.dirname(input.path), outputs);
        return { text: 'Saved ' + files.length + (files.length === 1 ? ' file' : ' files') + ':\n' + listFiles(files) + warnings.map((w) => '\nNote: ' + w).join(''), data: { files, warnings } };
      },
    },
    {
      name: 'extract_text',
      title: 'Extract text',
      description: 'Returns the plain text of a PDF, Word, PowerPoint, ODT, EPUB, RTF, HTML, Markdown or LaTeX file (scanned PDFs need the website).',
      inputSchema: { path: filePath, max_chars: z.number().int().min(100).max(1_000_000).optional().describe('Most characters to return. Default 50,000.'), save: z.boolean().optional().describe('Also save the whole text as a .txt file next to it.') },
      outputSchema: { characters: z.number(), truncated: z.boolean(), text: z.string(), saved: written.optional() },
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
      async run({ path: p, max_chars = 50_000, save = false }, { sandbox }) {
        const input = await sandbox.read(p);
        const text = await E.extractText(input.bytes, input.name);
        const truncated = text.length > max_chars;
        const data = { characters: text.length, truncated, text: truncated ? text.slice(0, max_chars) : text };
        if (save) [data.saved] = await saveAll(sandbox, undefined, path.dirname(input.path), [{ name: stem(input.name) + '.txt', bytes: new TextEncoder().encode(text) }]);
        const head = text.length + ' characters' + (truncated ? ', first ' + max_chars + ' shown' : '') + (data.saved ? '. Saved as ' + data.saved.path : '') + '.';
        return { text: head + '\n\n' + data.text, data };
      },
    },
    {
      name: 'pdf_info',
      title: 'PDF details',
      description: 'Shows a PDF’s page count, page size, title, author, subject, keywords and any hidden details (producer, dates, XMP) it carries.',
      inputSchema: { path: filePath },
      outputSchema: { pages: z.number(), details: z.object({ title: z.string(), author: z.string(), subject: z.string(), keywords: z.string() }), hidden: z.array(z.object({ label: z.string(), detail: z.string() })), firstPageSize: z.object({ width: z.number(), height: z.number() }).nullable(), mixedSizes: z.boolean() },
      annotations: { readOnlyHint: true, openWorldHint: false },
      async run({ path: p }, { sandbox }) {
        const input = await sandbox.read(p);
        const data = await E.pdfInfo(input.bytes);
        const d = data.details, pt = data.firstPageSize;
        const text = [data.pages + (data.pages === 1 ? ' page' : ' pages') + (pt ? ', ' + pt.width + ' × ' + pt.height + ' pt' + (data.mixedSizes ? ' (sizes vary)' : '') : '') + '.',
          ...['title', 'author', 'subject', 'keywords'].filter((k) => d[k]).map((k) => k[0].toUpperCase() + k.slice(1) + ': ' + String(d[k]).trim()),
          data.hidden.length ? 'Hidden details: ' + data.hidden.map((h) => h.label + (h.detail ? ' (' + h.detail + ')' : '')).join('; ') : 'No hidden details found.'].join('\n');
        return { text, data };
      },
    },
    {
      name: 'merge_pdfs',
      title: 'Merge PDFs',
      description: 'Joins two or more PDFs into one, in the order given, and saves it as a new file.',
      inputSchema: { paths: z.array(filePath).min(2).max(100).describe('The PDFs, in order.'), name: z.string().optional().describe('File name for the result. Default merged.pdf.'), output_folder: outputFolder },
      outputSchema: { file: written, pages: z.number() },
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
      async run({ paths, name, output_folder }, { sandbox }) {
        const inputs = [];
        let total = 0;
        for (const p of paths) { const one = await sandbox.read(p); total += one.bytes.length; if (total > sandbox.maxBytes * 2) throw new Error('These PDFs are too big to merge in one go.'); inputs.push(one); }
        const bytes = await E.mergePdfs(inputs.map((i) => i.bytes));
        const [file] = await saveAll(sandbox, output_folder, path.dirname(inputs[0].path), [{ name: stem(name || 'merged') + '.pdf', bytes }]);
        const { pages } = await E.pdfInfo(bytes);
        return { text: 'Merged ' + inputs.length + ' PDFs (' + pages + ' pages) into ' + file.path + ' (' + size(file.bytes) + ').', data: { file, pages } };
      },
    },
    {
      name: 'extract_pdf_pages',
      title: 'Extract PDF pages',
      description: 'Saves chosen pages of a PDF (like "1-3, 5" or "8-") as a new PDF, in the order written.',
      inputSchema: { path: filePath, pages: z.string().min(1).describe('Pages like "1-3, 5, 8-". "5-2" counts down.'), output_folder: outputFolder },
      outputSchema: { file: written, pages: z.array(z.number()) },
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
      async run({ path: p, pages, output_folder }, { sandbox }) {
        const input = await sandbox.read(p);
        const got = await E.pickPages(input.bytes, pages);
        const label = pages.replace(/\s+/g, '').replace(/[^\d,-]/g, '').slice(0, 40);
        const [file] = await saveAll(sandbox, output_folder, path.dirname(input.path), [{ name: stem(input.name) + ' (pages ' + label + ').pdf', bytes: got.bytes }]);
        return { text: 'Saved ' + got.pages.length + ' of ' + got.count + ' pages as ' + file.path + '.', data: { file, pages: got.pages } };
      },
    },
    {
      name: 'split_pdf',
      title: 'Split a PDF',
      description: 'Splits a PDF into several files: every N pages, or by ranges like "1-3, 4-10".',
      inputSchema: { path: filePath, every: z.number().int().min(1).max(10_000).optional().describe('Pages per file. Default 1 (one file per page).'), ranges: z.string().optional().describe('One file per range, e.g. "1-3, 4-10, 11-". Used instead of every.'), output_folder: outputFolder },
      outputSchema: { files: z.array(written.extend({ from: z.number(), to: z.number() })) },
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
      async run({ path: p, every, ranges, output_folder }, { sandbox }) {
        const input = await sandbox.read(p);
        const parts = await E.splitPdf(input.bytes, { every, ranges });
        if (parts.length > 2000) throw new Error('That would make more than 2,000 files.');
        const saved = await saveAll(sandbox, output_folder, path.dirname(input.path), parts.map((part) => ({ name: stem(input.name) + ' (pages ' + (part.from === part.to ? part.from : part.from + '-' + part.to) + ').pdf', bytes: part.bytes })));
        const files = saved.map((f, i) => ({ ...f, from: parts[i].from, to: parts[i].to }));
        return { text: 'Split into ' + files.length + ' files:\n' + listFiles(files), data: { files } };
      },
    },
    {
      name: 'remove_pdf_metadata',
      title: 'Remove PDF metadata',
      description: 'Saves a copy of a PDF without its hidden details (author, producer app, dates, XMP, document ID); the pages stay the same.',
      inputSchema: { path: filePath, output_folder: outputFolder },
      outputSchema: { file: written, removed: z.array(z.string()), remaining: z.array(z.string()) },
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
      async run({ path: p, output_folder }, { sandbox }) {
        const input = await sandbox.read(p);
        const got = await E.wipePdf(input.bytes);
        const [file] = await saveAll(sandbox, output_folder, path.dirname(input.path), [{ name: stem(input.name) + ' (clean).pdf', bytes: got.bytes }]);
        const removed = got.removed.map((i) => i.label), remaining = got.remaining.map((i) => i.label);
        return { text: 'Saved a clean copy as ' + file.path + '. Removed: ' + (removed.join(', ') || 'nothing was there') + '.' + (remaining.length ? ' Still found: ' + remaining.join(', ') + '.' : ''), data: { file, removed, remaining } };
      },
    },
    {
      name: 'read_invoice',
      title: 'Read an invoice',
      description: 'Reads an invoice from a PDF, text file or e-invoice XML (UBL, CII, ZUGFeRD, Factur-X) and returns its fields, lines and whether the sums agree.',
      inputSchema: { path: filePath, dates: z.enum(['auto', 'dmy', 'mdy']).optional().describe('How to read 03/04/2026: auto (default), day first or month first.') },
      outputSchema: { via: z.string(), status: z.string(), fields: z.record(z.string(), z.any()), lines: z.array(z.record(z.string(), z.any())), checks: z.array(z.object({ ok: z.boolean(), text: z.string() }).loose()) },
      annotations: { readOnlyHint: true, openWorldHint: false },
      async run({ path: p, dates = 'auto' }, { sandbox }) {
        const input = await sandbox.read(p);
        const r = await E.readInvoice(input.bytes, input.name, { dates });
        const f = r.fields;
        const data = { via: r.via, status: r.status, fields: f, lines: r.lines.map(({ box, ...l }) => l), checks: (r.checks || []).map((c) => ({ ok: !!c.ok, text: String(c.text || '') })) };
        const verdict = r.status === 'ok' ? 'The sums agree.' : r.status === 'empty' ? 'Nothing found.' : 'Check it: ' + (data.checks.filter((c) => !c.ok).map((c) => c.text).join('; ') || 'not everything could be proven.');
        const text = [f.kind + ' ' + (f.number || '(no number)') + (f.date ? ' of ' + f.date : '') + (f.seller ? ' from ' + f.seller : '') + (f.buyer ? ' to ' + f.buyer : '') + '.',
          f.total !== null ? 'Total ' + f.total + (f.currency ? ' ' + f.currency : '') + (f.tax !== null ? ', tax ' + f.tax : '') + (f.due ? ', due ' + f.due : '') + '.' : 'No total found.',
          r.lines.length + (r.lines.length === 1 ? ' line. ' : ' lines. ') + verdict].join('\n');
        return { text, data };
      },
    },
    {
      name: 'invoices_to_excel',
      title: 'Invoices to Excel',
      description: 'Reads several invoices (PDF, TXT or XML) and saves one Excel workbook with an Invoices sheet and a Lines sheet.',
      inputSchema: { paths: z.array(filePath).min(1).max(200), layout: z.enum(['book', 'flat']).optional().describe('book (default): Invoices and Lines sheets. flat: one row per line with the invoice beside it.'), output_folder: outputFolder },
      outputSchema: { file: written, invoices: z.array(z.object({ file: z.string(), status: z.string(), number: z.string(), total: z.number().nullable(), problem: z.string().optional() })) },
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
      async run({ paths, layout = 'book', output_folder }, { sandbox }) {
        const results = [], summary = [];
        let first = null;
        for (const p of paths) {
          try {
            const input = await sandbox.read(p);
            first ||= input.path;
            const r = await E.readInvoice(input.bytes, input.name);
            results.push({ ...r, file: input.name });
            summary.push({ file: input.name, status: r.status, number: r.fields.number || '', total: r.fields.total ?? null });
          } catch (error) {
            summary.push({ file: path.basename(String(p)), status: 'failed', number: '', total: null, problem: error.message });
          }
        }
        if (!results.length) throw new Error('None of these could be read: ' + summary.map((s) => s.file + ' (' + s.problem + ')').join('; '));
        const [book] = await E.invoicesWorkbook(results, layout);
        const [file] = await saveAll(sandbox, output_folder, path.dirname(first), [book]);
        const ok = summary.filter((s) => s.status === 'ok').length, failed = summary.filter((s) => s.status === 'failed').length;
        return { text: 'Saved ' + results.length + (results.length === 1 ? ' invoice' : ' invoices') + ' to ' + file.path + '. ' + ok + ' with sums that agree' + (results.length - ok ? ', ' + (results.length - ok) + ' to check' : '') + (failed ? ', ' + failed + ' could not be read' : '') + '.', data: { file, invoices: summary } };
      },
    },
    {
      name: 'make_invoice',
      title: 'Make an invoice',
      description: 'Makes an invoice, quote or receipt PDF from its details, and optionally an e-invoice (XRechnung, Peppol, EN 16931 or a ZUGFeRD/Factur-X PDF).',
      inputSchema: { invoice: invoiceInput, einvoice_format: z.enum(EINVOICE).optional().describe('Also make an e-invoice: ' + EINVOICE.join(', ') + '. facturx gives one PDF with the data inside.'), output_folder: outputFolder },
      outputSchema: { files: z.array(written), totals: z.object({ subtotal: z.number(), tax: z.number(), total: z.number(), currency: z.string() }), einvoice: z.string(), problems: z.array(z.string()) },
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
      async run({ invoice, einvoice_format, output_folder }, { sandbox }) {
        // AI apps often say items/qty/price; take those too, and never make an empty invoice quietly.
        if (!invoice.lines && Array.isArray(invoice.items)) invoice = { ...invoice, lines: invoice.items };
        if (Array.isArray(invoice.lines)) invoice = { ...invoice, lines: invoice.lines.map((l) => ({ ...l, quantity: l.quantity ?? l.qty, rate: l.rate ?? l.price ?? l.unit_price })) };
        if (!invoice.lines?.length || invoice.lines.some((l) => typeof l.rate !== 'number' || !Number.isFinite(l.rate))) throw new Error('Give the invoice lines as lines: [{ "description": "Design work", "quantity": 2, "rate": 50 }]. Each line needs a number for rate.');
        const made = await E.makeInvoice(invoice, { format: einvoice_format });
        const outputs = [{ name: made.pdf.name, bytes: made.pdf.bytes }];
        if (made.xml) outputs.push({ name: made.xml.name, bytes: new TextEncoder().encode(made.xml.text) });
        const files = await saveAll(sandbox, output_folder, undefined, outputs);
        const einvoice = !einvoice_format ? 'none' : made.hybrid ? 'inside the PDF' : made.xml ? 'xml' : 'not made';
        const t = made.totals;
        const text = 'Total ' + t.total + ' ' + t.currency + ' (tax ' + t.tax + '). Saved:\n' + listFiles(files) + (made.problems.length ? '\nThe e-invoice was not made. Missing or wrong: ' + made.problems.join('; ') : '');
        return { text, data: { files, totals: t, einvoice, problems: made.problems } };
      },
    },
    {
      name: 'format_citation',
      title: 'Format citations',
      description: 'Formats references in APA 7, MLA 9, Chicago, Harvard, IEEE, AMA, Vancouver or OSCOLA, from their details or from pasted reference text.',
      inputSchema: {
        style: z.string().describe(STYLES.join(', ') + '. Short names work too: apa, mla, chicago, ama, oscola.'),
        references: z.array(citationRecord).max(500).optional().describe('References as fields.'),
        text: z.string().max(200_000).optional().describe('References as text, one per line or paragraph, in any common style. They are read and reformatted.'),
        lookup: z.array(z.string()).max(20).optional().describe('DOIs or ISBNs to look up online. Works only when the server was started with DOCODILE_ALLOW_LOOKUP=1.'),
      },
      outputSchema: { style: z.string(), heading: z.string(), entries: z.array(z.object({ text: z.string(), markdown: z.string(), inText: z.string() })), list: z.string(), unsure: z.array(z.object({ title: z.string(), check: z.array(z.string()) })), looked: z.array(z.object({ id: z.string(), found: z.boolean(), source: z.string(), message: z.string() })) },
      annotations: { readOnlyHint: true, openWorldHint: lookupAllowed() },
      async run({ style, references = [], text = '', lookup = [] }) {
        const short = { apa: 'apa7', mla: 'mla9', chicago: 'chicago17-author-date', ama: 'ama11', oscola: 'oscola4' };
        style = short[style.trim().toLowerCase()] || style.trim().toLowerCase();
        if (!STYLES.includes(style)) throw new Error('Unknown style. Use one of: ' + STYLES.join(', ') + '.');
        if (!references.length && !text.trim() && !lookup.length) throw new Error('Give references as fields, as text, or (with lookup on) as DOIs or ISBNs.');
        const data = await E.formatCitations({ records: references, text, lookup }, style);
        const notes = [...data.unsure.map((u) => 'Check ' + u.check.join(', ') + ' in “' + u.title + '”.'), ...data.looked.filter((l) => !l.found).map((l) => l.id + ': ' + l.message)];
        return { text: data.list.trim() + '\n\nIn the text: ' + data.entries.map((e) => e.inText).join('; ') + (notes.length ? '\n\n' + notes.join('\n') : ''), data };
      },
    },
    {
      name: 'convert_data',
      title: 'Convert data',
      description: 'Converts pasted data between JSON, YAML, TOML, XML, JSON Lines, CSV and TSV (and SQL inserts), without touching any file.',
      inputSchema: { text: z.string().min(1).max(20_000_000), from: z.enum(['auto', ...DATA_IN]).optional().describe('Default auto: guessed from the text.'), to: z.enum(DATA_OUT) },
      outputSchema: { from: z.string(), to: z.string(), text: z.string() },
      annotations: { readOnlyHint: true, openWorldHint: false },
      async run({ text, from = 'auto', to }) {
        const got = await E.convertData(text, from, to);
        if (!got.from) throw new Error('Couldn’t tell what format this is. Say which with from.');
        return { text: got.text, data: { from: got.from, to, text: got.text } };
      },
    },
    {
      name: 'hash_file',
      title: 'File checksum',
      description: 'Returns a file’s SHA-256 (or SHA-1, SHA-384, SHA-512, MD5) checksum, to compare with a published one.',
      inputSchema: { path: filePath, algorithm: z.enum(['SHA-256', 'SHA-1', 'SHA-384', 'SHA-512', 'MD5']).optional().describe('Default SHA-256.') },
      outputSchema: { algorithm: z.string(), hash: z.string(), bytes: z.number() },
      annotations: { readOnlyHint: true, openWorldHint: false },
      async run({ path: p, algorithm = 'SHA-256' }, { sandbox }) {
        const input = await sandbox.read(p);
        const hash = await E.hashBytes(input.bytes, algorithm);
        return { text: algorithm + ' ' + hash, data: { algorithm, hash, bytes: input.bytes.length } };
      },
    },
  ];
}
