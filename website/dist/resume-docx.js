// Writes a resume as a Word file that people and parsers both read well:
// one column of real paragraphs, headings as Word headings, dates on a right
// tab stop, bullets as a real Word list, working links. No tables or text
// boxes, which upload portals often scramble. Two-column looks come out as one
// column here, in the same order the PDF reads in. No author, dates or app
// name are written.
import { deflateEntry, writeZip } from './office-zip.js';
import { settingsOf, fontOf, MARGINS, inlineRuns, visibleSections, entryParts, stackedParts, contactParts, shortUrl, safeHref, coverLetterResume, textBlocks } from './resume-model.js';

const encoder = new TextEncoder();
const esc = (text) => String(text ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f￾￿]/g, '');
const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
// Page sizes and margins in twentieths of a point.
const PAGE = { a4: [11906, 16838], letter: [12240, 15840] };
const MARGIN = { tight: 760, normal: 960, roomy: 1160 };
const LINE = { tight: 250, normal: 264, roomy: 284 };
const GAP = { tight: 0.7, normal: 1, roomy: 1.3 };
const LOOK = {
  classic: { name: 2.15, align: 'center', rule: true, upper: true, accentHeads: false, label: 'italic' },
  modern: { name: 2.4, align: 'left', rule: false, upper: false, accentHeads: true, accentName: true },
  compact: { name: 1.75, align: 'left', rule: true, upper: true, accentHeads: false },
  technical: { name: 2.1, align: 'left', rule: false, bar: true, upper: true, accentHeads: true },
  executive: { name: 2.8, align: 'left', rule: true, upper: false, accentHeads: true, accentName: true, label: 'italic' },
  academic: { name: 2, align: 'center', rule: true, upper: false, accentHeads: true, label: 'italic' },
  bigtech: { name: 2.3, align: 'center', rule: true, upper: true, accentHeads: false, entry: 'stacked' },
  newgrad: { name: 2.3, align: 'center', rule: true, upper: true, accentHeads: false, entry: 'stacked' },
  harvard: { name: 1.9, align: 'center', rule: true, upper: true, accentHeads: false, label: 'italic', entry: 'stacked', centerHeads: true },
  minimal: { name: 2.2, align: 'left', rule: false, upper: false, accentHeads: false, lightHeads: true },
  sidebar: { name: 2.3, align: 'left', rule: true, upper: true, accentHeads: true },
  banner: { name: 2.4, align: 'left', rule: true, upper: true, accentHeads: true, accentName: true },
  rightbar: { name: 2.3, align: 'left', rule: true, upper: true, accentHeads: true },
  plain: { name: 1.9, align: 'left', rule: false, upper: true, accentHeads: false },
  shaded: { name: 2.3, align: 'left', rule: false, shade: true, upper: true, accentHeads: true },
  elegant: { name: 2.5, align: 'center', rule: false, upper: true, accentHeads: false, accentName: true, label: 'italic', lightHeads: true },
  bold: { name: 3.2, align: 'left', rule: false, bar: true, upper: true, accentHeads: true, accentName: true },
  band: { name: 2.4, align: 'left', rule: true, upper: true, accentHeads: true, accentName: true },
  timeline: { name: 2.4, align: 'left', rule: false, upper: false, accentHeads: true, accentName: true },
  europe: { name: 2, align: 'left', rule: true, upper: true, accentHeads: true },
  latex: { name: 2.5, align: 'center', rule: true, upper: false, accentHeads: false, entry: 'stacked' },
};
const MUTED = '545660', INK = '17171C';

export async function resumeDocx(resume) {
  const s = settingsOf(resume);
  // Heading capitals: the look's own choice unless the person picked one.
  const look = { ...LOOK[s.template], ...(s.headings === 'auto' ? {} : { upper: s.headings === 'upper' }) };
  const [pageW, pageH] = PAGE[s.page];
  const margin = MARGINS[s.margin] ? MARGINS[s.margin] * 20 : MARGIN[s.spacing], textWidth = pageW - margin * 2, gap = GAP[s.spacing];
  const half = (pt) => Math.round(pt * 2);
  const twips = (pt) => Math.round(pt * 20 * gap);
  const accent = s.accent;
  const links = [];
  let bullets = false;

  const run = ({ text, b, i, color, size, href, caps }) => {
    const props = (href ? '<w:rStyle w:val="Hyperlink"/>' : '') + (b ? '<w:b/><w:bCs/>' : '') + (i ? '<w:i/><w:iCs/>' : '') + (caps ? '<w:caps/>' : '') + (color ? '<w:color w:val="' + color + '"/>' : '') + (size ? '<w:sz w:val="' + half(size) + '"/><w:szCs w:val="' + half(size) + '"/>' : '');
    const parts = String(text).split('\t').map((t) => t ? '<w:t xml:space="preserve">' + esc(t) + '</w:t>' : '').join('<w:tab/>');
    const xml = '<w:r>' + (props ? '<w:rPr>' + props + '</w:rPr>' : '') + parts + '</w:r>';
    if (!href) return xml;
    links.push(href);
    return '<w:hyperlink r:id="rIdLink' + links.length + '" w:history="1">' + xml + '</w:hyperlink>';
  };
  // Paragraph properties must follow the schema order: style, keepNext,
  // numbering, borders, tabs, spacing, indent, alignment.
  const para = (runs, { style = '', keep = false, num = false, border = '', tabs = '', before = 0, after = 0, indent = '', align = '' } = {}) => {
    const props = (style ? '<w:pStyle w:val="' + style + '"/>' : '') + (keep ? '<w:keepNext/>' : '') + (num ? '<w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr>' : '') + border + tabs
      + '<w:spacing w:before="' + Math.round(before) + '" w:after="' + Math.round(after) + '"/>' + indent + (align && align !== 'left' ? '<w:jc w:val="' + align + '"/>' : '');
    return '<w:p><w:pPr>' + props + '</w:pPr>' + runs.map(run).join('') + '</w:p>';
  };
  const richRuns = (text) => inlineRuns(text).map((r) => ({ text: r.text, b: r.b, i: r.i, href: r.href && safeHref(r.href) ? safeHref(r.href) : undefined }));
  const RIGHT_TAB = '<w:tabs><w:tab w:val="right" w:pos="' + textWidth + '"/></w:tabs>';

  const b = resume.basics, out = [];
  // Header: name, title, contact line.
  if (b.name) out.push(para([{ text: b.name, b: true, size: s.size * look.name, color: look.accentName ? accent : INK }], { style: 'Title', align: look.align === 'center' ? 'center' : '', after: 40 }));
  if (b.label) out.push(para([{ text: b.label, i: look.label === 'italic', color: MUTED, size: s.size * 1.15 }], { align: look.align === 'center' ? 'center' : '', after: 40 }));
  const contact = contactParts(b);
  if (contact.length) {
    const runs = contact.flatMap((c, i) => [...(i ? [{ text: '  |  ', color: MUTED }] : []), { text: c.text, href: c.href }]);
    out.push(para(runs.map((r) => ({ ...r, size: s.size * 0.92 })), { align: look.align === 'center' ? 'center' : '', after: twips(4) }));
  }

  const heading = (title) => {
    const color = look.accentHeads ? accent : INK;
    const border = look.rule ? '<w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="' + (look.accentHeads ? accent : '8C8C94') + '"/></w:pBdr>'
      : look.bar ? '<w:pBdr><w:left w:val="single" w:sz="24" w:space="6" w:color="' + accent + '"/></w:pBdr>'
      : look.shade ? '<w:shd w:val="clear" w:color="auto" w:fill="' + [0, 2, 4].map((i) => Math.round(255 - (255 - parseInt(accent.slice(i, i + 2), 16)) * 0.13).toString(16).padStart(2, '0')).join('').toUpperCase() + '"/>' : '';
    return para([{ text: title, b: !look.lightHeads, caps: look.upper, color: look.lightHeads ? MUTED : color, size: s.size * 1.12 }], { style: 'Heading1', keep: true, border, before: twips(12), after: twips(4), indent: look.bar ? '<w:ind w:left="140"/>' : '', align: look.centerHeads ? 'center' : '' });
  };
  const prose = (text, { keep = false } = {}) => {
    const blocks = textBlocks(text);
    blocks.forEach((lines, n) => lines.forEach((l, i) => out.push(para(richRuns(l), { keep, after: i === lines.length - 1 && n < blocks.length - 1 ? twips(s.size * 0.6) : 20 }))));
  };

  for (const sec of visibleSections(resume)) {
    if (sec.bare) out.push(para([], { after: twips(6) })); else out.push(heading(sec.title));
    if (sec.kind === 'text') { prose(sec.text); continue; }
    if (sec.kind === 'keywords') { for (const item of sec.items) out.push(para([...(item.name ? [{ text: item.name + ': ', b: true }] : []), { text: item.keywords.join(', ') }], { after: twips(2) })); continue; }
    if (sec.kind === 'pairs') { out.push(para(sec.items.flatMap((item, i) => [...(i ? [{ text: ',  ' }] : []), { text: item.language, b: true }, ...(item.fluency ? [{ text: ' (' + item.fluency + ')' }] : [])]))); continue; }
    sec.items.forEach((item, n) => {
      const p = entryParts(sec.custom ? 'custom' : sec.key, item, s.dates, s.lang);
      const left = [...(p.title ? [{ text: p.title, b: true }] : []), ...(p.sub ? [{ text: (p.title ? ', ' : '') + p.sub }] : [])];
      const more = p.where || p.text || p.bullets?.length || p.url;
      if (look.entry === 'stacked') {
        const st = stackedParts(sec.custom ? 'custom' : sec.key, p);
        out.push(para([{ text: st.head, b: true }, ...(st.headRight ? [{ text: '\t' + st.headRight }] : [])], { tabs: RIGHT_TAB, keep: true, before: n ? twips(5) : 0, after: 0 }));
        if (st.role || st.roleRight) out.push(para([{ text: st.role, i: true }, ...(st.roleRight ? [{ text: '\t' + st.roleRight, i: true }] : [])], { tabs: RIGHT_TAB, keep: !!more, after: 0 }));
        if (st.where) out.push(para([{ text: st.where, i: true, color: MUTED, size: s.size * 0.95 }], { keep: !!(p.text || p.bullets?.length), after: 20 }));
      } else if (left.length || p.when) out.push(para([...left, ...(p.when ? [{ text: '\t' + p.when, color: MUTED }] : [])], { tabs: RIGHT_TAB, keep: !!more, before: n ? twips(5) : 0, after: 0 }));
      if (p.where && look.entry !== 'stacked') out.push(para([{ text: p.where, i: true, color: MUTED, size: s.size * 0.95 }], { keep: !!(p.text || p.bullets?.length), after: 20 }));
      if (p.text) prose(p.text);
      for (const bullet of p.bullets || []) { bullets = true; out.push(para(richRuns(bullet), { style: 'ListParagraph', num: true, after: twips(1.5) })); }
      if (p.url && safeHref(p.url)) out.push(para([{ text: shortUrl(p.url), href: safeHref(p.url), size: s.size * 0.92 }], { after: 20 }));
    });
  }

  const font = fontOf(s.font).word;
  const lineRule = s.lineHeight === 'auto' ? LINE[s.spacing] : Math.round(240 * s.lineHeight * 1.12);
  const styles = HEAD + '<w:styles xmlns:w="' + W + '"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="' + font + '" w:hAnsi="' + font + '" w:cs="' + font + '" w:eastAsia="' + font + '"/><w:color w:val="' + INK + '"/><w:sz w:val="' + half(s.size) + '"/><w:szCs w:val="' + half(s.size) + '"/><w:lang w:val="' + ({ en: 'en-US', es: 'es-ES', fr: 'fr-FR', de: 'de-DE', pt: 'pt-BR', it: 'it-IT', nl: 'nl-NL' }[s.lang] || 'en-US') + '"/></w:rPr></w:rPrDefault>'
    + '<w:pPrDefault><w:pPr><w:spacing w:after="0" w:line="' + lineRule + '" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>'
    + '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>'
    + '<w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:uiPriority w:val="10"/><w:qFormat/><w:pPr><w:spacing w:line="240" w:lineRule="auto"/></w:pPr></w:style>'
    + '<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:uiPriority w:val="9"/><w:qFormat/><w:pPr><w:keepNext/><w:keepLines/><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/></w:rPr></w:style>'
    + '<w:style w:type="paragraph" w:styleId="ListParagraph"><w:name w:val="List Paragraph"/><w:basedOn w:val="Normal"/><w:uiPriority w:val="34"/><w:qFormat/></w:style>'
    + '<w:style w:type="character" w:styleId="Hyperlink"><w:name w:val="Hyperlink"/><w:uiPriority w:val="99"/><w:rPr><w:color w:val="' + (look.accentHeads ? accent : '1D4ED8') + '"/><w:u w:val="single"/></w:rPr></w:style>'
    + '</w:styles>';
  const numbering = HEAD + '<w:numbering xmlns:w="' + W + '"><w:abstractNum w:abstractNumId="1"><w:multiLevelType w:val="singleLevel"/><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="•"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="300" w:hanging="220"/></w:pPr><w:rPr><w:rFonts w:ascii="' + font + '" w:hAnsi="' + font + '" w:hint="default"/>' + (look.accentHeads ? '<w:color w:val="' + accent + '"/>' : '') + '</w:rPr></w:lvl></w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="1"/></w:num></w:numbering>';
  const settings = HEAD + '<w:settings xmlns:w="' + W + '"><w:defaultTabStop w:val="720"/><w:characterSpacingControl w:val="doNotCompress"/><w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat></w:settings>';

  const entries = new Map();
  const add = (name, content) => deflateEntry(entries, name, encoder.encode(content));
  await add('[Content_Types].xml', HEAD + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'
    + '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>'
    + '<Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/>'
    + (bullets ? '<Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/>' : '')
    + (s.pageNumbers ? '<Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>' : '') + '</Types>');
  await add('_rels/.rels', HEAD + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
  await add('word/document.xml', HEAD + '<w:document xmlns:w="' + W + '" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><w:body>' + (out.join('') || '<w:p/>')
    + '<w:sectPr>' + (s.pageNumbers ? '<w:footerReference w:type="default" r:id="rIdFooter"/>' : '') + '<w:pgSz w:w="' + pageW + '" w:h="' + pageH + '"/><w:pgMar w:top="' + margin + '" w:right="' + margin + '" w:bottom="' + margin + '" w:left="' + margin + '" w:header="400" w:footer="400" w:gutter="0"/></w:sectPr></w:body></w:document>');
  await add('word/styles.xml', styles);
  await add('word/settings.xml', settings);
  if (bullets) await add('word/numbering.xml', numbering);
  // Page numbers: a footer with Word's PAGE and NUMPAGES fields.
  const field = (code) => '<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> ' + code + ' </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>1</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r>';
  if (s.pageNumbers) await add('word/footer1.xml', HEAD + '<w:ftr xmlns:w="' + W + '"><w:p><w:pPr><w:jc w:val="center"/><w:rPr><w:color w:val="' + MUTED + '"/><w:sz w:val="' + half(s.size * 0.8) + '"/></w:rPr></w:pPr>' + field('PAGE') + '<w:r><w:t xml:space="preserve"> / </w:t></w:r>' + field('NUMPAGES') + '</w:p></w:ftr>');
  await add('word/_rels/document.xml.rels', HEAD + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>'
    + '<Relationship Id="rIdSettings" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/settings" Target="settings.xml"/>'
    + (bullets ? '<Relationship Id="rIdNumbering" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/>' : '')
    + (s.pageNumbers ? '<Relationship Id="rIdFooter" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/>' : '')
    + links.map((href, i) => '<Relationship Id="rIdLink' + (i + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="' + esc(href) + '" TargetMode="External"/>').join('') + '</Relationships>');
  return writeZip(entries);
}

export const coverLetterDocx = (resume, letter) => resumeDocx(coverLetterResume(resume, letter));
