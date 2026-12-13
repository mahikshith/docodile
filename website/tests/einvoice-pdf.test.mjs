import test from 'node:test';
import assert from 'node:assert/strict';
import { inflateSync } from 'node:zlib';
import { DOMParser } from '@xmldom/xmldom';
import { einvoiceXml, readEinvoice, formatOf, FORMATS } from '../dist/einvoice.js';
import { srgbProfile, hybridMetadata, HYBRID } from '../dist/einvoice-pdf.js';
import { invoicePdf } from '../dist/invoice-pdf.js';
import { totals } from '../dist/invoice-model.js';
import { baseInvoice, forFormat } from '../scripts/einvoice-bench/invoices.mjs';
import * as libs from './helpers/node-libs.mjs';

globalThis.DOMParser = DOMParser;
const latin = (bytes) => Buffer.from(bytes).toString('latin1');

async function hybrid(change = (inv) => inv) {
  const inv = change(forFormat(baseInvoice(), 'facturx')), got = einvoiceXml(inv);
  assert.deepEqual(got.problems, []);
  const { bytes } = await invoicePdf(inv, libs, { hybrid: { xml: got.xml, date: inv.date } });
  return { inv, got, bytes };
}

test('the format list offers the PDF with the data inside, and names its file .pdf', () => {
  const f = formatOf('facturx');
  assert.equal(f.hybrid, true);
  assert.equal(f.syntax, 'cii');
  assert.equal(FORMATS.filter((x) => x.hybrid).length, 1);
  const got = einvoiceXml(forFormat(baseInvoice(), 'facturx'));
  assert.match(got.name, /-facturx\.pdf$/);
  assert.match(einvoiceXml(forFormat(baseInvoice(), 'en-cii')).name, /-en-cii\.xml$/);
});

test('the colour profile is a well-formed ICC display profile for RGB', () => {
  const p = srgbProfile(), view = new DataView(p.buffer);
  assert.equal(view.getUint32(0), p.length);
  assert.equal(latin(p.slice(12, 24)), 'mntrRGB XYZ ');
  assert.equal(latin(p.slice(36, 40)), 'acsp');
  assert.equal(p[8], 2); // version 2, which every reader takes
  const count = view.getUint32(128), tags = {};
  for (let i = 0; i < count; i++) { const at = 132 + i * 12, off = view.getUint32(at + 4), size = view.getUint32(at + 8); assert.ok(off % 4 === 0 && off + size <= p.length); tags[latin(p.slice(at, at + 4))] = [off, size]; }
  assert.deepEqual(Object.keys(tags).sort(), ['bTRC', 'bXYZ', 'cprt', 'desc', 'gTRC', 'gXYZ', 'rTRC', 'rXYZ', 'wtpt']);
  // The three primaries add up to the white point (D50), as they must for the grey axis to be grey.
  const xyz = (k) => [0, 1, 2].map((i) => view.getInt32(tags[k][0] + 8 + i * 4) / 65536);
  const sum = [0, 1, 2].map((i) => xyz('rXYZ')[i] + xyz('gXYZ')[i] + xyz('bXYZ')[i]);
  for (let i = 0; i < 3; i++) assert.ok(Math.abs(sum[i] - xyz('wtpt')[i]) < 0.001, 'axis ' + i);
  // The tone curve starts at 0, ends at 1 and rises.
  const [at] = tags.rTRC, n = view.getUint32(at + 8);
  assert.equal(n, 256);
  let last = -1;
  for (let i = 0; i < n; i++) { const v = view.getUint16(at + 12 + i * 2); assert.ok(v > last || (i === 0 && v === 0)); last = v; }
  assert.equal(last, 65535);
});

test('the metadata packet says PDF/A-3 B, names the attached file, and keeps odd titles well-formed', () => {
  const x = hybridMetadata({ title: 'Invoice <A&B> \u0001 №7' });
  const doc = new DOMParser({ onError: (level, msg) => { if (level !== 'warning') throw new Error(msg); } }).parseFromString(x.replace(/<\?xpacket[^?]*\?>/g, ''), 'application/xml');
  const one = (ns, name) => doc.getElementsByTagNameNS(ns, name)[0]?.textContent;
  assert.equal(one('http://www.aiim.org/pdfa/ns/id/', 'part'), '3');
  assert.equal(one('http://www.aiim.org/pdfa/ns/id/', 'conformance'), 'B');
  assert.equal(one(HYBRID.space, 'DocumentFileName'), 'factur-x.xml');
  assert.equal(one(HYBRID.space, 'DocumentType'), 'INVOICE');
  assert.equal(one(HYBRID.space, 'ConformanceLevel'), 'EN 16931');
  assert.equal(one('http://purl.org/dc/elements/1.1/', 'title'), 'Invoice <A&B>  №7');
  // Every fx field used is declared in the extension schema, which PDF/A asks for.
  const declared = Array.from(doc.getElementsByTagNameNS('http://www.aiim.org/pdfa/ns/property#', 'name'), (n) => n.textContent).sort();
  assert.deepEqual(declared, ['ConformanceLevel', 'DocumentFileName', 'DocumentType', 'Version']);
});

test('the PDF carries the data, every font, a colour statement and no maker or time stamp', async () => {
  const { inv, got, bytes } = await hybrid();
  const raw = latin(bytes);
  assert.ok(raw.startsWith('%PDF-'));
  const { PDFDocument, PDFName, PDFDict, PDFArray, PDFRawStream, PDFStream } = await libs.pdfLib();
  const pdf = await PDFDocument.load(bytes, { updateMetadata: false }), cat = pdf.catalog, look = (d, k) => d.lookup(PDFName.of(k));
  // The attachment: named factur-x.xml, marked as the same invoice in another form, listed in the catalogue.
  const af = look(cat, 'AF');
  assert.ok(af instanceof PDFArray && af.size() === 1);
  const spec = af.lookup(0);
  assert.equal(look(spec, 'F').decodeText(), 'factur-x.xml');
  assert.equal(look(spec, 'UF').decodeText(), 'factur-x.xml');
  assert.equal(look(spec, 'AFRelationship').decodeText(), 'Alternative');
  const names = look(look(look(cat, 'Names'), 'EmbeddedFiles'), 'Names');
  assert.equal(names.lookup(0).decodeText(), 'factur-x.xml');
  const file = look(look(spec, 'EF'), 'F');
  assert.equal(look(file.dict, 'Subtype').decodeText(), 'text/xml');
  const xml = inflateSync(file.contents).toString('utf8');
  assert.equal(xml, got.xml);
  // The one date in the file is the invoice's own.
  assert.equal(look(look(file.dict, 'Params'), 'ModDate').decodeText(), 'D:' + inv.date.replace(/-/g, '') + '000000Z');
  assert.equal(look(look(file.dict, 'Params'), 'Size').asNumber(), Buffer.byteLength(got.xml));
  // Metadata is plain (not compressed), and the colour statement points at an RGB profile.
  const meta = look(cat, 'Metadata');
  assert.equal(look(meta.dict, 'Filter'), undefined);
  assert.match(Buffer.from(meta.contents).toString('utf8'), /<pdfaid:part>3<\/pdfaid:part>/);
  const intent = look(cat, 'OutputIntents').lookup(0);
  assert.equal(look(intent, 'S').decodeText(), 'GTS_PDFA1');
  assert.equal(look(look(intent, 'DestOutputProfile').dict, 'N').asNumber(), 3);
  // Fonts: none of the fourteen a reader must bring itself; each has its program inside the file.
  let fonts = 0;
  for (const [, obj] of pdf.context.enumerateIndirectObjects()) {
    if (!(obj instanceof PDFDict) || look(obj, 'Type')?.decodeText?.() !== 'Font') continue;
    fonts++;
    const sub = look(obj, 'Subtype').decodeText();
    assert.ok(sub === 'Type0' || sub === 'CIDFontType2' || sub === 'CIDFontType0', sub);
  }
  assert.ok(fonts >= 2);
  assert.ok(!/\/BaseFont\s*\/(Helvetica|Times|Courier)/.test(raw));
  // No maker, author or time of making.
  const info = pdf.context.lookup(pdf.context.trailerInfo.Info);
  for (const key of ['Producer', 'Creator', 'Author', 'CreationDate', 'ModDate']) assert.equal(info ? look(info, key) : undefined, undefined, key);
  assert.ok(!/xmp:CreateDate|xmp:ModifyDate|pdf:Producer|xmp:CreatorTool/.test(raw));
  assert.ok(pdf.context.trailerInfo.ID, 'a file identifier');
});

test('the same invoice gives the same file, byte for byte', async () => {
  const a = await hybrid(), b = await hybrid();
  assert.equal(Buffer.compare(Buffer.from(a.bytes), Buffer.from(b.bytes)), 0);
});

test('the data inside is read back with the invoice’s own totals, for an invoice and a credit note', async () => {
  for (const kind of ['invoice', 'credit']) {
    const { inv, bytes } = await hybrid((x) => ({ ...x, kind }));
    const { PDFDocument, PDFName } = await libs.pdfLib();
    const pdf = await PDFDocument.load(bytes, { updateMetadata: false });
    const file = pdf.catalog.lookup(PDFName.of('AF')).lookup(0).lookup(PDFName.of('EF')).lookup(PDFName.of('F'));
    const r = readEinvoice(new Uint8Array(inflateSync(file.contents)));
    const t = totals(inv);
    assert.equal(Math.round(r.fields.total * 100), t.total, kind);
    assert.equal(r.fields.number, inv.number);
    assert.equal(r.fields.kind, kind === 'credit' ? 'Credit note' : 'Invoice');
  }
});

test('the ordinary PDF is untouched: small, standard fonts, nothing attached', async () => {
  const inv = forFormat(baseInvoice(), 'facturx');
  const { bytes } = await invoicePdf(inv, libs);
  const raw = latin(bytes);
  assert.ok(bytes.length < 60000);
  assert.ok(!/factur-x\.xml|OutputIntent|EmbeddedFile/.test(raw));
});

test('a font that travels in the file is cut to the letters used, and the words can still be read out', async () => {
  const inv = forFormat(baseInvoice(), 'facturx');
  inv.from.name = 'Αθηνά Εμπορική ΑΕ'; inv.lines[0].description = 'Консультации № 7, żółć';
  for (const options of [{}, { hybrid: { xml: einvoiceXml(inv).xml, date: inv.date } }]) {
    const { bytes } = await invoicePdf(inv, libs, options);
    assert.ok(bytes.length < 200000, 'size ' + bytes.length); // three whole fonts would be about 700 KB
    const pdfjs = await libs.pdfjs(), doc = await pdfjs.getDocument({ data: new Uint8Array(bytes), isEvalSupported: false, verbosity: 0 }).promise;
    const text = (await (await doc.getPage(1)).getTextContent()).items.map((i) => i.str).join(' ');
    await doc.destroy();
    assert.ok(text.includes('Αθηνά Εμπορική ΑΕ'), text.slice(0, 200));
    assert.ok(text.includes('Консультации № 7, żółć'));
  }
});
