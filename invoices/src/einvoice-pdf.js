// Makes the invoice's own PDF into a ZUGFeRD / Factur-X file: a PDF/A-3 that people read, with the
// EN 16931 data (CII) attached inside for software to read. Everything here is what the two standards ask
// of the file: fonts inside it (done by invoice-pdf.js), a colour statement, a metadata packet that names
// the attached file, and the attachment marked as the same invoice in another form.
// Nothing here stamps a maker, an author or the time of making: the one date the standards want on the
// attachment is the invoice's own date.

export const HYBRID = { file: 'factur-x.xml', level: 'EN 16931', version: '1.0', space: 'urn:factur-x:pdfa:CrossIndustryDocument:invoice:1p0#' };

// ---------- A colour profile for sRGB, built here ----------
// The file must say what its colours mean. This is a plain ICC version 2 display profile for sRGB written
// from the published numbers (primaries and white adapted to D50, and the sRGB tone curve), so no profile
// file with a licence of its own is shipped.
export function srgbProfile() {
  const fixed = (v) => Math.round(v * 65536);
  const text = (s) => Array.from(s, (c) => c.charCodeAt(0));
  const u32 = (n) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255], u16 = (n) => [(n >> 8) & 255, n & 255];
  const pad = (list) => { while (list.length % 4) list.push(0); return list; };
  const xyz = (x, y, z) => [...text('XYZ '), 0, 0, 0, 0, ...u32(fixed(x)), ...u32(fixed(y)), ...u32(fixed(z))];
  const name = 'sRGB';
  const desc = pad([...text('desc'), 0, 0, 0, 0, ...u32(name.length + 1), ...text(name), 0, ...u32(0), ...u32(0), 0, 0, 0, ...Array(67).fill(0)]);
  const cprt = pad([...text('text'), 0, 0, 0, 0, ...text('No rights reserved'), 0]);
  const curve = [...text('curv'), 0, 0, 0, 0, ...u32(256)];
  for (let i = 0; i < 256; i++) { const v = i / 255, lin = v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; curve.push(...u16(Math.round(lin * 65535))); }
  const tags = [['desc', desc], ['cprt', cprt], ['wtpt', xyz(0.9642, 1, 0.8249)], ['rXYZ', xyz(0.43607, 0.22249, 0.01392)], ['gXYZ', xyz(0.38515, 0.71687, 0.09708)], ['bXYZ', xyz(0.14307, 0.06061, 0.7141)], ['rTRC', pad(curve)], ['gTRC', null], ['bTRC', null]];
  let at = 128 + 4 + tags.length * 12;
  const table = [...u32(tags.length)], body = [];
  let curveAt = 0, curveSize = 0;
  for (const [sig, data] of tags) {
    if (data) { table.push(...text(sig), ...u32(at), ...u32(data.length)); if (sig === 'rTRC') { curveAt = at; curveSize = data.length; } body.push(...data); at += data.length; }
    else table.push(...text(sig), ...u32(curveAt), ...u32(curveSize)); // the three channels share one curve
  }
  const head = [...u32(at), ...u32(0), 2, 0x10, 0, 0, ...text('mntr'), ...text('RGB '), ...text('XYZ '),
    ...u16(2000), ...u16(1), ...u16(1), ...u16(0), ...u16(0), ...u16(0), // the profile's own fixed date field, not the time of making
    ...text('acsp'), ...u32(0), ...u32(0), ...u32(0), ...u32(0), ...u32(0), ...u32(0), ...u32(0),
    ...u32(fixed(0.9642)), ...u32(fixed(1)), ...u32(fixed(0.8249)), ...u32(0)];
  while (head.length < 128) head.push(0);
  return Uint8Array.from([...head, ...table, ...body]);
}

const esc = (s) => String(s ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f￾￿]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// The metadata packet: PDF/A-3, level B; the title; and the Factur-X fields with the schema that declares them.
export function hybridMetadata({ title = '', file = HYBRID.file, level = HYBRID.level, version = HYBRID.version } = {}) {
  const prop = (name, about) => `<rdf:li rdf:parseType="Resource"><pdfaProperty:name>${name}</pdfaProperty:name><pdfaProperty:valueType>Text</pdfaProperty:valueType><pdfaProperty:category>external</pdfaProperty:category><pdfaProperty:description>${about}</pdfaProperty:description></rdf:li>`;
  return `<?xpacket begin="﻿" id="W5M0MpCehiHzreSzNTczkc9d"?>
<x:xmpmeta xmlns:x="adobe:ns:meta/">
<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">
<rdf:Description rdf:about="" xmlns:pdfaid="http://www.aiim.org/pdfa/ns/id/"><pdfaid:part>3</pdfaid:part><pdfaid:conformance>B</pdfaid:conformance></rdf:Description>
${title ? `<rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title><rdf:Alt><rdf:li xml:lang="x-default">${esc(title)}</rdf:li></rdf:Alt></dc:title></rdf:Description>\n` : ''}<rdf:Description rdf:about="" xmlns:pdfaExtension="http://www.aiim.org/pdfa/ns/extension/" xmlns:pdfaSchema="http://www.aiim.org/pdfa/ns/schema#" xmlns:pdfaProperty="http://www.aiim.org/pdfa/ns/property#">
<pdfaExtension:schemas><rdf:Bag><rdf:li rdf:parseType="Resource">
<pdfaSchema:schema>Factur-X PDFA Extension Schema</pdfaSchema:schema>
<pdfaSchema:namespaceURI>${HYBRID.space}</pdfaSchema:namespaceURI>
<pdfaSchema:prefix>fx</pdfaSchema:prefix>
<pdfaSchema:property><rdf:Seq>
${prop('DocumentFileName', 'The name of the attached invoice data file')}
${prop('DocumentType', 'The kind of document the data describes')}
${prop('Version', 'The version of the invoice data format')}
${prop('ConformanceLevel', 'The profile the invoice data follows')}
</rdf:Seq></pdfaSchema:property>
</rdf:li></rdf:Bag></pdfaExtension:schemas>
</rdf:Description>
<rdf:Description rdf:about="" xmlns:fx="${HYBRID.space}"><fx:DocumentType>INVOICE</fx:DocumentType><fx:DocumentFileName>${esc(file)}</fx:DocumentFileName><fx:Version>${esc(version)}</fx:Version><fx:ConformanceLevel>${esc(level)}</fx:ConformanceLevel></rdf:Description>
</rdf:RDF>
</x:xmpmeta>
<?xpacket end="w"?>`;
}

// A file identifier that depends only on what is in the file: the same invoice gives the same bytes.
function identifier(bytes) {
  const h = [0x811c9dc5, 0x01000193, 0x9e3779b9, 0x85ebca6b];
  for (let i = 0; i < bytes.length; i++) { const k = i & 3; h[k] = Math.imul(h[k] ^ bytes[i], 0x01000193) >>> 0; h[(k + 1) & 3] = (h[(k + 1) & 3] + (h[k] >>> 7)) >>> 0; }
  return h.map((n) => n.toString(16).padStart(8, '0')).join('').toUpperCase();
}

// `pdf` is the pdf-lib document of the invoice, before it is saved, with every font inside it.
// `xml` is the CII text; `date` the invoice's date (2026-03-09); `title` what the document's title says.
export function attachEinvoice(pdf, lib, { xml, title = '', date = '', file = HYBRID.file, level = HYBRID.level } = {}) {
  const { PDFName, PDFString, PDFHexString } = lib, ctx = pdf.context, name = (n) => PDFName.of(n);
  const data = new TextEncoder().encode(xml);
  const day = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date || '');
  const params = { Size: data.length };
  if (day) params.ModDate = PDFString.of('D:' + day[1] + day[2] + day[3] + '000000Z');
  const stream = ctx.register(ctx.flateStream(data, { Type: 'EmbeddedFile', Subtype: 'text/xml', Params: params }));
  const spec = ctx.register(ctx.obj({ Type: 'Filespec', F: PDFString.of(file), UF: PDFHexString.fromText(file), Desc: PDFString.of('Factur-X/ZUGFeRD invoice data'), AFRelationship: 'Alternative', EF: { F: stream, UF: stream } }));
  pdf.catalog.set(name('Names'), ctx.obj({ EmbeddedFiles: { Names: [PDFString.of(file), spec] } }));
  pdf.catalog.set(name('AF'), ctx.obj([spec]));
  const meta = new TextEncoder().encode(hybridMetadata({ title, file, level }));
  pdf.catalog.set(name('Metadata'), ctx.register(ctx.stream(meta, { Type: 'Metadata', Subtype: 'XML', Length: meta.length })));
  const profile = ctx.register(ctx.flateStream(srgbProfile(), { N: 3 }));
  pdf.catalog.set(name('OutputIntents'), ctx.obj([{ Type: 'OutputIntent', S: 'GTS_PDFA1', OutputConditionIdentifier: PDFString.of('sRGB'), Info: PDFString.of('sRGB IEC61966-2.1'), DestOutputProfile: profile }]));
  const id = PDFHexString.of(identifier(data));
  ctx.trailerInfo.ID = ctx.obj([id, id]);
}
