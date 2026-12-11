// Draws a resume straight into a PDF with pdf-lib: real text in reading
// order, fonts embedded (then trimmed to the letters used), working links,
// and nothing that confuses a parser. Single-column templates put everything
// in one flow, top to bottom. The two-column templates draw the side column
// first, so a parser that reads in drawing order still gets each column whole.
import { fontTracker } from './font-trim.js';
import { settingsOf, fontOf, MARGINS, inlineRuns, visibleSections, entryParts, stackedParts, contactParts, shortUrl, safeHref, coverLetterResume, textBlocks } from './resume-model.js';

const PAGES = { a4: [595.28, 841.89], letter: [612, 792] };
const MARGIN = { tight: 38, normal: 48, roomy: 58 };
const LEADING = { tight: 1.22, normal: 1.32, roomy: 1.42 };
const GAP = { tight: 0.7, normal: 1, roomy: 1.3 };

// What each template looks like. Everything else is shared.
const LOOK = {
  classic: { name: 2.15, align: 'center', rule: 'under', upper: true, accentHeads: false, label: 'italic' },
  modern: { name: 2.4, align: 'left', rule: 'none', upper: false, accentHeads: true, accentName: true, label: 'regular' },
  compact: { name: 1.75, align: 'left', rule: 'under', upper: true, accentHeads: false, label: 'regular', inlineContact: true },
  technical: { name: 2.1, align: 'left', rule: 'bar', upper: true, accentHeads: true, label: 'regular' },
  executive: { name: 2.8, align: 'left', rule: 'under', upper: false, accentHeads: true, accentName: true, label: 'italic' },
  academic: { name: 2, align: 'center', rule: 'under', upper: false, accentHeads: true, label: 'italic' },
  bigtech: { name: 2.3, align: 'center', rule: 'under', upper: true, accentHeads: false, label: 'regular', entry: 'stacked' },
  newgrad: { name: 2.3, align: 'center', rule: 'under', upper: true, accentHeads: false, label: 'regular', entry: 'stacked' },
  harvard: { name: 1.9, align: 'center', rule: 'under', upper: true, accentHeads: false, label: 'italic', entry: 'stacked', centerHeads: true },
  minimal: { name: 2.2, align: 'left', rule: 'none', upper: false, accentHeads: false, label: 'regular', lightHeads: true },
  sidebar: { name: 2.3, align: 'left', rule: 'none', upper: true, accentHeads: true, label: 'regular', columns: 2 },
  banner: { name: 2.4, align: 'left', rule: 'none', upper: true, accentHeads: true, label: 'regular', columns: 2, band: true },
  rightbar: { name: 2.3, align: 'left', rule: 'none', upper: true, accentHeads: true, label: 'regular', columns: 2, sideRight: true },
  plain: { name: 1.9, align: 'left', rule: 'none', upper: true, accentHeads: false, label: 'regular' },
  shaded: { name: 2.3, align: 'left', rule: 'fill', upper: true, accentHeads: true, label: 'regular' },
  elegant: { name: 2.5, align: 'center', rule: 'none', upper: true, accentHeads: false, accentName: true, label: 'italic', lightHeads: true, centerHeads: true },
  bold: { name: 3.2, align: 'left', rule: 'bar', upper: true, accentHeads: true, accentName: true, label: 'regular' },
  band: { name: 2.4, align: 'left', rule: 'under', upper: true, accentHeads: true, label: 'regular', band: true },
  timeline: { name: 2.4, align: 'left', rule: 'none', upper: false, accentHeads: true, accentName: true, label: 'regular', dateLeft: true },
  europe: { name: 2, align: 'left', rule: 'under', upper: true, accentHeads: true, label: 'regular', dateLeft: true },
  latex: { name: 2.5, align: 'center', rule: 'under', upper: false, accentHeads: false, label: 'regular', entry: 'stacked' },
};
// In the two-column templates these go in the side column.
const SIDE = ['skills', 'languages', 'interests', 'certificates', 'references'];
const CLEAN = /[\u0000-\u0008\u000b\u000c\u000e-\u001f​-‍⁠﻿￾￿]/g;

export async function resumePdf(resume, libs, { title } = {}) {
  const { PDFDocument, PDFString, rgb } = await libs.pdfLib();
  const s = settingsOf(resume);
  // Heading capitals: the look's own choice unless the person picked one.
  const look = { ...LOOK[s.template], ...(s.headings === 'auto' ? {} : { upper: s.headings === 'upper' }) };
  const pdf = await PDFDocument.create({ updateMetadata: false });
  pdf.registerFontkit(await libs.fontkit());
  const file = fontOf(s.font).file;
  const embed = async (style) => pdf.embedFont(await libs.fontBytes(file + '-' + style + '.ttf'), { subset: false, features: { liga: false, clig: false, dlig: false, calt: false } });
  const font = { regular: await embed('Regular'), bold: await embed('Bold'), italic: await embed('Italic') };
  const tracker = fontTracker();
  pdf.setTitle(title || (resume.basics.name ? resume.basics.name + ' resume' : 'Resume'));
  if (pdf.setLanguage) pdf.setLanguage('en');

  const hex = (h) => rgb(parseInt(h.slice(0, 2), 16) / 255, parseInt(h.slice(2, 4), 16) / 255, parseInt(h.slice(4, 6), 16) / 255);
  const INK = rgb(0.09, 0.09, 0.11), MUTED = rgb(0.33, 0.34, 0.38), ACCENT = hex(s.accent), WHITE = rgb(1, 1, 1);
  const [W, H] = PAGES[s.page];
  const M = MARGINS[s.margin] || MARGIN[s.spacing], size = s.size, lead = s.lineHeight === 'auto' ? LEADING[s.spacing] : s.lineHeight * 1.12, gap = GAP[s.spacing];
  const line = size * lead;
  // The date gutter of the dates-first looks, and the tint behind shaded headings.
  const DW = size * 9.8;
  const tint = (v) => 1 - (1 - v) * 0.13;
  const TINT = rgb(tint(parseInt(s.accent.slice(0, 2), 16) / 255), tint(parseInt(s.accent.slice(2, 4), 16) / 255), tint(parseInt(s.accent.slice(4, 6), 16) / 255));

  // ----- Measuring and wrapping -----
  const clean = (t) => String(t || '').replace(CLEAN, '').replace(/\t/g, ' ');
  const safe = (f, text) => {
    // Characters the font can't draw become '?', never a blank box or a crash.
    const set = f.__set || (f.__set = new Set(f.getCharacterSet()));
    return Array.from(text).map((ch) => ch === ' ' || set.has(ch.codePointAt(0)) ? ch : '?').join('');
  };
  const width = (f, text, sz) => f.widthOfTextAtSize(safe(f, text), sz);

  // Rich text: a list of segments { text, f, color, href }. Wraps on spaces;
  // a word longer than the line is split.
  function wrap(segments, maxWidth, sz) {
    const tokens = [];
    for (const seg of segments) {
      const text = clean(seg.text);
      for (const part of text.split(/(\s+)/)) if (part) tokens.push({ ...seg, text: /^\s+$/.test(part) ? ' ' : part, space: /^\s+$/.test(part) });
    }
    const lines = [[]];
    let used = 0;
    for (const tok of tokens) {
      const w = width(tok.f, tok.text, sz);
      const current = lines[lines.length - 1];
      if (tok.space) { if (current.length) { current.push({ ...tok, w }); used += w; } continue; }
      if (used + w > maxWidth && current.length) {
        while (current.length && current[current.length - 1].space) used -= current.pop().w;
        lines.push([]); used = 0;
      }
      if (w > maxWidth) {
        // Split a very long word (a URL, usually) across lines.
        let chunk = '';
        for (const ch of Array.from(tok.text)) {
          if (width(tok.f, chunk + ch, sz) > maxWidth - used && chunk) { lines[lines.length - 1].push({ ...tok, text: chunk, w: width(tok.f, chunk, sz) }); lines.push([]); used = 0; chunk = ''; }
          chunk += ch;
        }
        if (chunk) { const cw = width(tok.f, chunk, sz); lines[lines.length - 1].push({ ...tok, text: chunk, w: cw }); used += cw; }
        continue;
      }
      lines[lines.length - 1].push({ ...tok, w }); used += w;
    }
    for (const l of lines) while (l.length && l[l.length - 1].space) l.pop();
    return lines.filter((l, i) => l.length || i === 0);
  }

  // ----- Pages and columns -----
  const pages = [];
  const addPage = () => { const p = pdf.addPage([W, H]); pages.push(p); return p; };
  addPage();
  // A column is a vertical strip that flows from page to page.
  const column = (x, w, top, bottom = M) => ({ x, w, y: top, page: 0, top, bottom, nextTop: H - M });
  function room(col, h) {
    if (col.y - h >= col.bottom) return;
    col.page++;
    if (!pages[col.page]) addPage();
    col.y = col.nextTop;
  }
  const P = (col) => pages[col.page];
  function drawLine(col, parts, x, baseline, sz) {
    let cx = x;
    for (const part of parts) {
      if (!part.space) {
        const text = safe(part.f, part.text);
        tracker.use(part.f, text);
        P(col).drawText(text, { x: cx, y: baseline, size: sz, font: part.f, color: part.color || INK });
        if (part.href) {
          const annotation = pdf.context.obj({ Type: 'Annot', Subtype: 'Link', Rect: [cx, baseline - sz * 0.25, cx + part.w, baseline + sz * 0.85], Border: [0, 0, 0], A: { Type: 'Action', S: 'URI', URI: PDFString.of(part.href) } });
          P(col).node.addAnnot(pdf.context.register(annotation));
        }
      }
      cx += part.w;
    }
  }
  // A wrapped paragraph in a column. `indent` shifts every line; `hang` is a
  // marker drawn before the first line (a bullet).
  function paragraph(col, segments, { sz = size, indent = 0, align = 'left', hang = null, after = 0 } = {}) {
    const lh = sz * lead;
    const lines = wrap(segments, col.w - indent, sz);
    for (const [i, parts] of lines.entries()) {
      room(col, lh);
      const baseline = col.y - sz;
      const w = parts.reduce((t, p) => t + p.w, 0);
      const x = col.x + indent + (align === 'center' ? (col.w - indent - w) / 2 : align === 'right' ? col.w - indent - w : 0);
      if (i === 0 && hang) { tracker.use(font.regular, hang.text); P(col).drawText(hang.text, { x: col.x + hang.x, y: baseline, size: sz, font: font.regular, color: hang.color || INK }); }
      drawLine(col, parts, x, baseline, sz);
      col.y -= lh;
    }
    col.y -= after;
  }
  // Left text and right text (dates) on one line; the left side wraps if needed.
  function split(col, left, right, { sz = size } = {}) {
    const rightText = clean(right);
    const rw = rightText ? width(font.regular, rightText, sz) + 10 : 0;
    const lines = wrap(left, col.w - rw, sz);
    const lh = sz * lead;
    for (const [i, parts] of lines.entries()) {
      room(col, lh);
      const baseline = col.y - sz;
      drawLine(col, parts, col.x, baseline, sz);
      if (i === 0 && rightText) { const t = safe(font.regular, rightText); tracker.use(font.regular, t); P(col).drawText(t, { x: col.x + col.w - rw + 10, y: baseline, size: sz, font: font.regular, color: MUTED }); }
      col.y -= lh;
    }
  }
  function heading(col, text, { side = false } = {}) {
    const sz = size * (side ? 1 : 1.12);
    const label = look.upper ? text.toUpperCase() : text;
    col.y -= size * 0.9 * gap;
    // Keep a heading with at least two lines of what follows it.
    room(col, sz * 1.6 + line * 2.2);
    const color = look.accentHeads ? ACCENT : INK;
    if (look.rule === 'bar' && !side) P(col).drawRectangle({ x: col.x, y: col.y - sz * 1.05, width: 3, height: sz * 1.15, color: ACCENT });
    if (look.rule === 'fill' && !side) P(col).drawRectangle({ x: col.x, y: col.y - sz * 1.32, width: col.w, height: sz * 1.62, color: TINT });
    // Dates-first looks: a short colour mark in the date gutter beside each heading.
    if (look.dateLeft && !side) P(col).drawRectangle({ x: col.x - DW, y: col.y - sz * 0.78, width: DW - 10, height: sz * 0.42, color: ACCENT });
    const hf = look.lightHeads ? font.regular : font.bold;
    const t = safe(hf, label);
    tracker.use(hf, t);
    const x = look.rule === 'bar' && !side ? 9 : look.rule === 'fill' && !side ? 6 : look.centerHeads && !side ? (col.w - hf.widthOfTextAtSize(t, sz)) / 2 : 0;
    P(col).drawText(t, { x: col.x + x, y: col.y - sz, size: sz, font: hf, color: side && look.band ? ACCENT : look.lightHeads ? MUTED : color });
    col.y -= sz * 1.3;
    if (look.rule === 'under') { P(col).drawLine({ start: { x: col.x, y: col.y + 1 }, end: { x: col.x + col.w, y: col.y + 1 }, thickness: 0.7, color: look.accentHeads ? ACCENT : rgb(0.55, 0.55, 0.58) }); col.y -= 4; }
    else col.y -= look.rule === 'fill' && !side ? 5 : 2;
  }

  // ----- Sections -----
  const R = (text, extra = {}) => ({ text, f: font.regular, ...extra });
  const B = (text, extra = {}) => ({ text, f: font.bold, ...extra });
  const I = (text, extra = {}) => ({ text, f: font.italic, ...extra });
  // **bold**, *italic* and [links](https://…) typed in the text.
  const rich = (text) => inlineRuns(text).map((r) => ({ text: r.text, f: r.b ? font.bold : r.i ? font.italic : font.regular, ...(r.href && safeHref(r.href) ? { href: safeHref(r.href), color: look.accentHeads ? ACCENT : INK } : {}) }));
  // Typed text: lines as typed, a little space between paragraphs.
  function prose(col, text, sz) {
    const blocks = textBlocks(text);
    blocks.forEach((lines, n) => lines.forEach((l, i) => paragraph(col, rich(l), { sz, after: i === lines.length - 1 && n < blocks.length - 1 ? sz * 0.6 * gap : 1 })));
  }
  // The page map: where each header, section, entry and bullet landed, so
  // the preview can open the entry that was clicked and pin check results.
  // Boxes are in points from the page's top-left corner, one per page.
  const map = [];
  function track(target, col, draw) {
    const p0 = col.page, y0 = col.y;
    draw();
    for (let p = p0; p <= col.page; p++) {
      const top = p === p0 ? y0 : H - M, bottom = p === col.page ? col.y : M;
      if (top - bottom > 1) map.push({ target, page: p, x: col.x, y: H - top, w: col.w, h: top - bottom });
    }
  }
  function section(col, sec, opts) {
    if (look.dateLeft && !opts?.side) {
      // Everything sits to the right of the date gutter; dates are drawn into it.
      const inner = { ...col, x: col.x + DW, w: col.w - DW };
      track({ key: sec.key }, inner, () => sectionBody(inner, sec, opts));
      col.y = inner.y; col.page = inner.page;
      return;
    }
    track({ key: sec.key }, col, () => sectionBody(col, sec, opts));
  }
  function sectionBody(col, sec, { side = false } = {}) {
    if (sec.bare) col.y -= size * gap; else heading(col, sec.title, { side });
    const sz = side ? size * 0.95 : size;
    if (sec.kind === 'text') { prose(col, sec.text, sz); return; }
    if (sec.kind === 'keywords') {
      for (const item of sec.items) {
        if (side) { if (item.name) paragraph(col, [B(item.name)], { sz }); paragraph(col, [R(item.keywords.join(', '))], { sz, after: 3 * gap }); }
        else paragraph(col, [...(item.name ? [B(item.name + ': ')] : []), R(item.keywords.join(', '))], { sz, after: 1.5 * gap });
      }
      return;
    }
    if (sec.kind === 'pairs') {
      if (side) for (const item of sec.items) paragraph(col, [B(item.language), ...(item.fluency ? [R(' · ' + item.fluency, { color: MUTED })] : [])], { sz });
      else paragraph(col, sec.items.flatMap((item, i) => [...(i ? [R(',  ')] : []), B(item.language), ...(item.fluency ? [R(' (' + item.fluency + ')')] : [])]), { sz });
      return;
    }
    for (const [n, item] of sec.items.entries()) {
      const p = entryParts(sec.custom ? 'custom' : sec.key, item, s.dates, s.lang);
      if (n) col.y -= 4 * gap;
      // Keep an entry's first lines together.
      room(col, line * (p.bullets?.length || p.text ? 2.6 : 1.6));
      track({ key: sec.key, index: sec.indexes[n] }, col, () => entry(col, sec, p, side, sz, sec.indexes[n]));
    }
  }
  function entry(col, sec, p, side, sz, index) {
    {
      const left = [...(p.title ? [B(p.title)] : []), ...(p.sub ? [R((p.title ? ', ' : '') + p.sub)] : [])];
      if (look.entry === 'stacked' && !side) {
        const st = stackedParts(sec.custom ? 'custom' : sec.key, p);
        split(col, [B(st.head || ' ')], st.headRight, { sz });
        if (st.role || st.roleRight) split(col, [I(st.role || ' ')], st.roleRight, { sz });
        if (st.where) paragraph(col, [I(st.where, { color: MUTED })], { sz: sz * 0.95 });
      } else if (side) {
        paragraph(col, left.length ? left : [B(' ')], { sz });
        const meta = [p.when, p.where].filter(Boolean).join(' · ');
        if (meta) paragraph(col, [R(meta, { color: MUTED })], { sz: sz * 0.92 });
      } else if (look.dateLeft) {
        if (p.when) { const dates = { ...col, x: col.x - DW, w: DW - 10 }; paragraph(dates, [R(p.when, { color: MUTED })], { sz: sz * 0.9 }); }
        split(col, left.length ? left : [R(' ')], '', { sz });
        if (p.where) paragraph(col, [I(p.where, { color: MUTED })], { sz: sz * 0.95 });
      } else {
        split(col, left.length ? left : [R(' ')], p.when, { sz });
        if (p.where) paragraph(col, [I(p.where, { color: MUTED })], { sz: sz * 0.95 });
      }
      if (p.text) prose(col, p.text, sz);
      for (const bullet of p.bullets || []) track({ key: sec.key, index, text: bullet }, col, () => paragraph(col, rich(bullet), { sz, indent: 12, hang: { text: '•', x: 3, color: look.accentHeads ? ACCENT : INK }, after: 1 * gap }));
      if (p.url && safeHref(p.url)) paragraph(col, [R(shortUrl(p.url), { href: safeHref(p.url), color: MUTED })], { sz: sz * 0.92 });
    }
  }

  // ----- Header -----
  const b = resume.basics;
  const contact = contactParts(b);
  const sections = visibleSections(resume);
  let photo = null;
  if (s.photo && b.image) {
    try {
      const bytes = Uint8Array.from(atob(b.image.split(',')[1]), (c) => c.charCodeAt(0));
      photo = b.image.startsWith('data:image/png') ? await pdf.embedPng(bytes) : await pdf.embedJpg(bytes);
    } catch { photo = null; }
  }

  function header(col, { onBand = false } = {}) {
    const nameSize = size * look.name;
    const color = onBand ? WHITE : look.accentName ? ACCENT : INK;
    const photoSize = photo ? 66 : 0;
    const textCol = { ...col, w: col.w - (photo && look.align !== 'center' ? photoSize + 14 : 0) };
    if (photo) {
      const px = look.align === 'center' ? col.x + (col.w - photoSize) / 2 : col.x + col.w - photoSize;
      P(col).drawImage(photo, { x: px, y: col.y - photoSize, width: photoSize, height: photoSize });
      if (look.align === 'center') { col.y -= photoSize + 8; textCol.y = col.y; }
    }
    if (b.name) paragraph(textCol, [B(b.name, { color })], { sz: nameSize, align: look.align });
    if (b.label) paragraph(textCol, [(look.label === 'italic' ? I : R)(b.label, { color: onBand ? WHITE : MUTED })], { sz: size * 1.15, align: look.align, after: 2 });
    if (contact.length) {
      const segs = contact.flatMap((c, i) => [...(i ? [R('  |  ', { color: onBand ? WHITE : MUTED })] : []), R(c.text, { href: c.href, color: onBand ? WHITE : INK })]);
      paragraph(textCol, segs, { sz: size * 0.92, align: look.align });
    }
    col.y = Math.min(textCol.y, photo && look.align !== 'center' ? col.y - photoSize : textCol.y) - 4;
    col.page = textCol.page;
  }

  // The band holds the name and contact details, in white on the accent colour.
  function band() {
    const probe = column(M, W - M * 2, H - M * 0.8);
    const bandHeight = size * look.name * lead + (b.label ? size * 1.15 * lead + 2 : 0) + (contact.length ? Math.ceil(width(font.regular, contact.map((c) => c.text).join('  |  '), size * 0.92) / (W - M * 2) + 0.2) * size * 0.92 * lead : 0) + M * 0.8 + 10;
    pages[0].drawRectangle({ x: 0, y: H - bandHeight, width: W, height: bandHeight, color: ACCENT });
    track({ key: 'basics' }, probe, () => header(probe, { onBand: true }));
    return H - bandHeight - 14;
  }
  if (look.columns === 2) {
    const sideW = (W - M * 2) * 0.3, gutter = 22;
    const top = look.band ? band() : H - M;
    const sideX = look.sideRight ? W - M - sideW : M, mainX = look.sideRight ? M : M + sideW + gutter, ruleX = look.sideRight ? sideX - gutter / 2 : M + sideW + gutter / 2;
    const side = column(sideX, sideW, top), main = column(mainX, W - M * 2 - sideW - gutter, top);
    if (!look.band) track({ key: 'basics' }, main, () => header(main));
    // The side column is drawn first on a left sidebar and last on a right one,
    // so a parser that reads in drawing order meets the columns left to right.
    const sideSections = sections.filter((x) => SIDE.includes(x.key));
    if (!look.sideRight) for (const sec of sideSections) section(side, sec, { side: true });
    for (const sec of sections.filter((x) => !SIDE.includes(x.key))) section(main, sec);
    if (look.sideRight) for (const sec of sideSections) section(side, sec, { side: true });
    // A light rule between the columns on every page that has both.
    for (let i = 0; i < pages.length; i++) {
      const bottom = i === pages.length - 1 ? Math.min(side.page === i ? side.y : M, main.page === i ? main.y : M) : M;
      pages[i].drawLine({ start: { x: ruleX, y: (i === 0 ? top : H - M) }, end: { x: ruleX, y: Math.max(M, bottom) }, thickness: 0.5, color: rgb(0.85, 0.85, 0.87) });
    }
  } else {
    const col = column(M, W - M * 2, look.band ? band() : H - M);
    if (!look.band) track({ key: 'basics' }, col, () => header(col));
    for (const sec of sections) section(col, sec);
  }

  // Page numbers: "1 / 2" centred in the bottom margin.
  if (s.pageNumbers) {
    const total = pages.length, sz = size * 0.8;
    pages.forEach((page, i) => {
      const t = (i + 1) + ' / ' + total;
      tracker.use(font.regular, t);
      page.drawText(t, { x: (W - font.regular.widthOfTextAtSize(t, sz)) / 2, y: Math.max(14, M / 2 - sz / 2), size: sz, font: font.regular, color: MUTED });
    });
  }

  tracker.trim();
  const bytes = await pdf.save({ useObjectStreams: false });
  return { bytes, pages: pages.length, map, size: [W, H] };
}

// A cover letter in the same look: the resume's header, then the letter.
export async function coverLetterPdf(resume, letter, libs) {
  return resumePdf(coverLetterResume(resume, letter), libs, { title: (resume.basics.name ? resume.basics.name + ' ' : '') + 'cover letter' });
}
