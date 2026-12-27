// Draws an invoice as a PDF with real text (it can be searched, copied and
// read back by invoice software), a few looks, and as many pages as the lines
// need. Sums come from totals() in invoice-model.js, never from here. A look
// (TEMPLATES) sets the starting layout; settings.layout changes any part of it.
import { fitsStandard } from './win-ansi.js';
import { fontTracker } from './font-trim.js';
import { landRemark } from './tax-rules.js';
import { LABELS, taxIdLine, lawFacts, totals, formatMoney, formatDate, formatQuantity, formatNumber, formatRate, labelOf, titleOf, termText, templateOf, dueFor, currencyOf, payString, payUrl, cleanLayout } from './invoice-model.js';
import { pageWord } from './invoice-words.js';
import { drawSwissSlip, SLIP_HEIGHT } from './swiss-slip.js';

const SIZES = { A4: [595.28, 841.89], Letter: [612, 792] };
const four = (name) => [name + '-Regular.ttf', name + '-Bold.ttf', name + '-Italic.ttf'];
const FILES = {
  sans: four('LiberationSans'), serif: four('LiberationSerif'), mono: ['NotoSansMono-Regular.ttf', 'NotoSansMono-Regular.ttf', 'NotoSansMono-Regular.ttf'],
  lato: four('Lato'), roboto: four('Roboto'), opensans: four('OpenSans'), source: four('SourceSans3'), garamond: four('EBGaramond'), notoserif: four('NotoSerif'), carlito: four('Carlito'), caladea: four('Caladea'),
};
const STD = { sans: ['Helvetica', 'Helvetica-Bold', 'Helvetica-Oblique'], serif: ['Times-Roman', 'Times-Bold', 'Times-Italic'], mono: ['Courier', 'Courier-Bold', 'Courier-Oblique'] };
const hex = (h) => { const n = parseInt(h, 16); return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };
const tint = (h, k) => hex(h).map((v) => 1 - (1 - v) * k);
// White or near-black, whichever reads better on a colour the person picked.
const lightness = (h) => { const [r, g, b] = hex(h).map((v) => v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };

// What each look does where the person has not chosen: the parts of settings.layout, filled in.
function layoutOf(inv, tpl) {
  const own = cleanLayout(inv.settings.layout), id = tpl.id;
  const look = {
    logo: id === 'elegant' ? 'center' : 'left', table: id === 'ledger' ? 'stripes' : 'lines',
    head: ['bold', 'modern'].includes(id) ? 'filled' : id === 'friendly' ? 'soft' : id === 'minimal' ? 'quiet' : 'line',
    parties: 'stack', sums: ['bold', 'modern'].includes(id) ? 'filled' : id === 'friendly' ? 'soft' : 'line',
  };
  const M = { narrow: 32, '': id === 'compact' ? 40 : 50, wide: 68 }[own.margin];
  const base = (id === 'compact' ? 8.5 : id === 'elegant' ? 10.5 : 9.5) * ({ s: 0.9, '': 1, l: 1.14 }[own.size]);
  return { ...own, logo: own.logo || look.logo, table: own.table || look.table, head: own.head || look.head, parties: own.parties || look.parties, sums: look.sums, M, base, logoScale: { s: 0.62, '': 1, l: 1.5 }[own.logoSize] };
}

// options.hybrid { xml, date }: make it a ZUGFeRD / Factur-X file (einvoice-pdf.js), which needs every font inside the file.
// Returns the bytes, how many pages, and `areas`: where each part of the invoice sits, as shares of its page from
// the top-left, so a preview can open the right part of the form when it is tapped.
export async function invoicePdf(invoice, libs, options = {}) {
  const inv = invoice, lib = await libs.pdfLib(), { PDFDocument, rgb, degrees, PDFString, PDFName } = lib;
  const tpl = templateOf(inv), accentHex = inv.settings.accent || tpl.accent, face = FILES[inv.settings.font] ? inv.settings.font : tpl.font, lay = layoutOf(inv, tpl), lang = inv.settings.language;
  const pdf = await PDFDocument.create({ updateMetadata: false });
  // Plain Latin text uses the fonts every PDF reader has, which keeps the file to a few kilobytes. Anything else (Greek, Cyrillic, a rupee sign) brings its own font.
  const words = [];
  JSON.stringify(inv, (key, value) => { if (key === 'logo' || key === 'signatureImage' || key === 'data') return undefined; if (typeof value === 'string') words.push(value); return value; });
  const printed = [...Object.keys(LABELS).map((k) => labelOf(inv, k)), titleOf(inv), formatDate(inv.date, 'long', lang)].join(' ');
  const standard = !options.hybrid && !!STD[face] && fitsStandard((words.join(' ') + printed).replace(/[\t\r]/g, ' ')) && fitsStandard(currencyOf(inv.currency).sign);
  let kit = false;
  // A font that travels inside the file is cut down to the letters the invoice uses (font-trim.js), so the file stays small.
  const tracker = fontTracker();
  const embed = async (file) => { if (!kit) { pdf.registerFontkit(await libs.fontkit()); kit = true; } return pdf.embedFont(await libs.fontBytes(file), { subset: false, features: { liga: false, clig: false, dlig: false, calt: false } }); };
  // The plain fonts have no ₹ or ₺: the nearest one that does is used, unless a letter would be missing there.
  const near = { sans: 'roboto', serif: 'notoserif' }[face], drawn = /[₹₺]/.test(currencyOf(inv.currency).sign) && near && /^[\s\u0020-\u017f\u0218-\u021b\u0370-\u03cf\u0400-\u04ff\u1ea0-\u1ef9\u2010-\u203a₹₺€]*$/.test(words.join('') + printed) ? near : face;
  const F = {};
  for (const [k, n] of [['r', 0], ['b', 1], ['i', 2]]) F[k] = standard ? await pdf.embedFont(STD[face][n]) : await embed(FILES[drawn][n]);
  const known = standard ? null : new Set(F.r.getCharacterSet());
  const has = (ch) => ch === '\n' || (known ? known.has(ch.codePointAt(0)) : fitsStandard(ch));
  const clean = (text) => Array.from(String(text ?? '').replace(/[\t\r]/g, ' ').replace(/\u00a0/g, has('\u00a0') ? '\u00a0' : ' ')).filter(has).join('');
  // A currency sign the font cannot draw is written as its code instead.
  const cur = currencyOf(inv.currency), signOk = Array.from(cur.sign).every(has);
  const money = (minor) => signOk ? formatMoney(minor, inv.currency, inv.settings.numbers) : (minor < 0 ? '-' : '') + cur.code + ' ' + formatNumber(Math.abs(minor) / 10 ** cur.decimals, cur.decimals, inv.settings.numbers);
  const day = (iso) => formatDate(iso, inv.settings.dates, lang);
  const t = totals(inv), L = (key) => clean(labelOf(inv, key)), word = (key) => clean(pageWord(lang, key));
  const [W, H] = SIZES[inv.settings.page] || SIZES.A4, { M, base } = lay;
  const ink = rgb(0.1, 0.11, 0.13), grey = rgb(0.42, 0.45, 0.5), soft = rgb(0.25, 0.27, 0.31), pale = rgb(0.86, 0.87, 0.9), accent = rgb(...hex(accentHex)), white = rgb(1, 1, 1);
  const onAccent = lightness(accentHex) > 0.42 ? ink : white;
  // The Column look keeps a coloured strip on the left of every page; everything else is laid out between X0 and X1.
  const strip = tpl.id === 'column' ? 172 : 0, X0 = strip ? strip + 26 : M, X1 = W - (strip ? Math.min(M, 40) : M), room = X1 - X0;
  const pages = [], areas = [];
  let page, y;
  const newPage = () => {
    page = pdf.addPage([W, H]); pages.push(page);
    if (lay.paper === 'tint') page.drawRectangle({ x: 0, y: 0, width: W, height: H, color: rgb(...tint(accentHex, 0.055)) });
    if (strip) page.drawRectangle({ x: 0, y: 0, width: strip, height: H, color: accent });
    y = H - M;
  };
  const area = (part, x, top, w, bottom) => { if (top > bottom) areas.push({ part, page: pages.indexOf(page) + 1, x: Math.max(0, x / W), y: Math.max(0, (H - top) / H), w: Math.min(1, w / W), h: (top - bottom) / H }); };
  const width = (text, size, font = F.r) => font.widthOfTextAtSize(text, size);
  const draw = (text, x, top, { size = base, font = F.r, color = ink, align = 'left', w = 0 } = {}) => {
    text = clean(text);
    if (!text) return;
    const tw = width(text, size, font), at = align === 'right' ? x + w - tw : align === 'center' ? x + (w - tw) / 2 : x;
    if (!standard) tracker.use(font, text);
    page.drawText(text, { x: at, y: top - size * 0.8, size, font, color });
  };
  function wrap(text, size, max, font = F.r) {
    const out = [];
    for (const para of clean(text).split('\n')) {
      let line = '';
      for (let word of para.split(/ +/)) {
        // A word wider than the column (a long reference or web address) is cut to fit.
        while (width(word, size, font) > max && word.length > 1) { let k = word.length - 1; while (k > 1 && width(word.slice(0, k), size, font) > max - (line ? width(line + ' ', size, font) : 0)) k--; if (line && k <= 1) { out.push(line); line = ''; continue; } out.push((line ? line + ' ' : '') + word.slice(0, k)); line = ''; word = word.slice(k); }
        const next = line ? line + ' ' + word : word;
        if (width(next, size, font) > max && line) { out.push(line); line = word; } else line = next;
      }
      out.push(line);
    }
    while (out.length > 1 && !out[out.length - 1]) out.pop();
    return out;
  }
  // The largest size up to `size` at which the text fits its width.
  const fit = (text, size, max, font) => { const tw = width(clean(text), size, font); return tw > max ? Math.max(8, size * max / tw) : size; };
  const block = (text, x, top, { size = base, max = 200, font = F.r, color = ink, lead = 1.35, align = 'left' } = {}) => { const lines = wrap(text, size, max, font); lines.forEach((l, i) => draw(l, x, top - i * size * lead, { size, font, color, align, w: max })); return lines.length * size * lead; };
  const rule = (x0, x1, at, color = pale, thick = 0.75) => page.drawLine({ start: { x: x0, y: at }, end: { x: x1, y: at }, thickness: thick, color });
  // A web address a reader can click.
  const link = (url, x, top, w, h) => { const ref = pdf.context.register(pdf.context.obj({ Type: 'Annot', Subtype: 'Link', F: 4, Rect: [x, top - h, x + w, top], Border: [0, 0, 0], A: { Type: 'Action', S: 'URI', URI: PDFString.of(url) } })); const list = page.node.Annots?.(); if (list) list.push(ref); else page.node.set(PDFName.of('Annots'), pdf.context.obj([ref])); };
  const picture = async (p) => { if (!p) return null; try { const bytes = Uint8Array.from(atob(p.data.split(',')[1]), (c) => c.charCodeAt(0)); return /^data:image\/png/.test(p.data) ? await pdf.embedPng(bytes) : await pdf.embedJpg(bytes); } catch { return null; } };

  newPage();
  // ---------- Top ----------
  const title = clean(titleOf(inv).toUpperCase()), titleSize = fit(title, tpl.id === 'bold' ? 34 : tpl.id === 'minimal' || tpl.id === 'compact' ? 20 : 26, room * 0.62, F.b);
  const logo = await picture(inv.logo), due = dueFor(inv), term = termText(inv);
  const meta = [[L('number'), inv.number], [L('date'), day(inv.date)], ...(due && !['receipt', 'credit', 'delivery'].includes(inv.kind) ? [[L('due'), day(due)]] : []), ...lawFacts(inv, day).filter(([k]) => k !== 'IRN' && k !== 'Ack. no.'), ...(inv.po ? [[L('po'), inv.po]] : []), ...(term && inv.kind === 'invoice' ? [[L('terms'), term]] : []), ...(inv.extra || []).filter((x) => x.name.trim() && x.value.trim()).map((x) => [clean(x.name), x.value])].filter(([, v]) => v);
  // Who it is from or for: a small heading, the name, then the details.
  const seller = { ...inv.from, side: 'from' }, buyer = { ...inv.to, side: 'to' };
  const party = (head, p, x, top, max, { headColor = grey, nameColor = ink, color = soft } = {}) => {
    let at = top;
    if (head) { draw(head.toUpperCase(), x, at, { size: base - 2, color: headColor, font: F.b }); at -= base * 1.5; }
    if (p.name) at -= block(p.name, x, at, { font: F.b, size: base + 1.5, max, color: nameColor });
    for (const part of [p.address, p.email, p.phone, p.website, p.taxId ? clean(taxIdLine(inv, p.side)) : '']) if (part) at -= block(part, x, at, { max, color });
    return at;
  };
  const drawLogo = (x, top, maxW, maxH, align = 'left') => { const k = Math.min(maxW / logo.width, maxH / logo.height, 1), lw = logo.width * k, lh = logo.height * k; page.drawImage(logo, { x: align === 'right' ? x - lw : align === 'center' ? x - lw / 2 : x, y: top - lh, width: lw, height: lh }); return lh; };
  const logoW = 150 * lay.logoScale, logoH = 64 * lay.logoScale;

  if (strip) {
    // Column: you, the customer and the facts in the coloured strip; the title and the lines beside it.
    const x = 22, max = strip - 40, faint = lightness(accentHex) > 0.42 ? rgb(0.25, 0.27, 0.31) : rgb(...tint(accentHex, 0.28)), on = { headColor: faint, nameColor: onAccent, color: onAccent };
    let at = H - Math.min(M, 44);
    if (logo) at -= drawLogo(x, at, Math.min(max, logoW), logoH) + 16;
    let from = at; at = party(logo ? L('from') : '', seller, x, at, max, on); area('from', x - 8, from + 8, max + 16, at); at -= 18;
    from = at; at = party(L('to'), buyer, x, at, max, on); area('to', x - 8, from + 6, max + 16, at); at -= 18;
    if (inv.shipTo.trim()) at = party(L('shipTo'), { name: '', address: inv.shipTo }, x, at, max, on) - 18;
    from = at;
    for (const [key, value] of meta) { draw(key.toUpperCase(), x, at, { size: base - 2, color: faint, font: F.b }); at -= base * 1.35; at -= block(value, x, at, { max, color: onAccent, font: F.b }) + 5; }
    area('details', x - 8, from + 6, max + 16, at);
    draw(title, X0, y, { size: titleSize, font: F.b, color: accent });
    draw(money(t.paid ? t.balance : t.total), X0, y, { size: Math.min(titleSize, 20), font: F.b, align: 'right', w: room });
    draw(t.paid ? L('balance') : L('total'), X0, y - Math.min(titleSize, 20) * 1.15, { color: grey, align: 'right', w: room });
    area('look', X0, y + 8, room, y - titleSize - 14);
    y -= titleSize + 34;
  } else {
    const band = tpl.id === 'modern', titleColor = band ? onAccent : accent, headline = tpl.id === 'headline';
    if (band) page.drawRectangle({ x: 0, y: H - 96, width: W, height: 96, color: accent });
    let leftTop = y, rightTop = y;
    const start = y;
    // The title goes to the side the logo leaves free.
    const flip = lay.logo === 'right' && tpl.id !== 'elegant', logoTop = band ? H - 16 : y, side = flip ? 'left' : 'right';
    if (logo) {
      const fits = band ? Math.min(logoH, 64) : logoH, lh = drawLogo(lay.logo === 'center' ? W / 2 : flip ? X1 : X0, logoTop, logoW, fits, lay.logo === 'center' ? 'center' : flip ? 'right' : 'left');
      if (lay.logo === 'center' && tpl.id !== 'elegant') { if (band) leftTop = logoTop - lh - 10; else { leftTop = rightTop = y = logoTop - lh - 16; } } else if (flip) rightTop = logoTop - lh - 10; else leftTop = logoTop - lh - 10;
      area('from', lay.logo === 'center' ? W / 2 - logoW / 2 : flip ? X1 - logoW : X0, logoTop + 4, logoW, logoTop - lh - 4);
    }
    if (tpl.id === 'elegant') {
      let top = logo && lay.logo === 'center' ? leftTop : y;
      draw(inv.from.name, X0, top, { size: 16, font: F.b, align: 'center', w: room }); top -= 24;
      draw(title, X0, top, { size: 11, color: accent, align: 'center', w: room }); top -= 18;
      rule(X0, X1, top, accent, 0.6); top -= 16;
      area('look', X0, y + 4, room, top + 10);
      leftTop = rightTop = logo && lay.logo !== 'center' ? Math.min(top, logoTop - logoH - 10) : top;
    } else {
      const at = band ? H - 34 : y;
      draw(title, X0, at, { size: titleSize, font: F.b, color: titleColor, align: side, w: room });
      area('look', side === 'right' ? X1 - Math.max(120, width(title, titleSize, F.b)) : X0, at + 6, Math.max(120, width(title, titleSize, F.b)), at - titleSize);
      if (flip) leftTop = Math.min(leftTop, at - titleSize - 6); else rightTop = Math.min(rightTop, at - titleSize - 6);
      if (band) { leftTop = Math.min(leftTop, H - 96 - 18); rightTop = H - 96 - 18; if (!logo) draw(inv.from.name, X0, H - 40, { size: 15, font: F.b, color: onAccent, ...(flip ? { align: 'right', w: room } : {}) }); }
    }
    // Number, dates, PO and lines of your own, on the side of the title (or opposite it when the logo is there).
    const metaW = 210, keyW = 100, metaX = X1 - metaW, metaTop = rightTop;
    for (const [key, value] of meta) {
      const lines = wrap(value, base, keyW, F.b).slice(0, 3);
      draw(key, metaX, rightTop, { color: grey, align: 'right', w: keyW });
      lines.forEach((l, i) => draw(l, metaX + keyW + 10, rightTop - i * base * 1.3, { font: F.b, align: 'right', w: keyW }));
      rightTop -= base * 1.6 + (lines.length - 1) * base * 1.3;
    }
    area('details', metaX, metaTop + 4, metaW, rightTop);
    // From, then who it is for.
    const colW = (room - 24) / 2, you = tpl.id === 'elegant' || (band && !logo) ? { ...seller, name: '' } : seller;
    const side2 = lay.parties === 'side' || lay.parties === 'swap';
    if (side2) {
      const top = Math.min(leftTop, rightTop) - 14, first = lay.parties === 'swap' ? ['to', buyer] : ['from', you], second = lay.parties === 'swap' ? ['from', you] : ['to', buyer];
      const a = party(L(first[0]), first[1], X0, top, colW), b = party(L(second[0]), second[1], X0 + colW + 24, top, colW);
      area(first[0], X0 - 4, top + 5, colW, a); area(second[0], X0 + colW + 20, top + 5, colW, b);
      y = Math.min(a, b);
      if (inv.shipTo.trim()) y = party(L('shipTo'), { name: '', address: inv.shipTo }, X0, y - 14, room);
      y -= 18;
    } else {
      const fromEnd = party(L('from'), you, X0, leftTop, colW - 40);
      area('from', X0 - 4, leftTop + 5, colW - 36, fromEnd);
      y = Math.min(fromEnd, rightTop) - 14;
      const toTop = y, toEnd = party(L('to'), buyer, X0, y, colW);
      area('to', X0 - 4, toTop + 5, colW, toEnd);
      const shipEnd = inv.shipTo.trim() ? party(L('shipTo'), { name: '', address: inv.shipTo }, X0 + colW + 24, y, colW) : y;
      y = Math.min(toEnd, shipEnd) - 18;
    }
    if (headline) {
      // The amount to pay, first thing a customer sees.
      const amount = money(t.paid ? t.balance : t.total), size = fit(amount, 34, room - 28, F.b), h = size + base * 2.9 + 18, late = due && !['receipt', 'credit', 'delivery', 'quote', 'estimate', 'order'].includes(inv.kind);
      page.drawRectangle({ x: X0, y: y - h, width: room, height: h, color: rgb(...tint(accentHex, 0.1)) });
      draw(['receipt', 'credit', 'quote', 'estimate', 'order', 'delivery', 'proforma'].includes(inv.kind) ? L('total') : word('amountDue'), X0 + 14, y - 12, { color: grey, font: F.b });
      draw(amount, X0 + 14, y - 12 - base * 1.7, { size, font: F.b, color: accent });
      if (late) { draw(L('due'), X0, y - 12, { color: grey, align: 'right', w: room - 14, font: F.b }); draw(day(due), X0, y - 12 - base * 1.7, { size: base + 3, font: F.b, align: 'right', w: room - 14 }); }
      area('money', X0, y, room, y - h);
      y -= h + 18;
    }
    if (start === y) y -= 1;
  }

  // The words under (or over) the lines, and how much room they take.
  const words3 = { notes: [L('notes'), inv.notes, 'words'], payment: [L('payment'), inv.payment, 'pay'], terms: [L('termsText'), inv.termsText, 'words'] };
  // What the tax law wants said goes right after the last of the three.
  const remarks = [...(inv.reverseCharge ? [['', L('reverse'), 'money']] : []), ...(landRemark(inv) ? [['', landRemark(inv), 'money']] : []), ...(inv.taxMode === 'inclusive' && t.tax ? [['', L('inclusive'), 'money']] : [])];
  const bottom = M + 30;
  if (lay.notes === 'above' && inv.notes.trim()) {
    const lines = wrap(inv.notes, base, room), h = lines.length * base * 1.35;
    if (y - h < bottom) newPage();
    const top = y; y -= block(inv.notes, X0, y, { max: room, color: soft }) + 14; area('words', X0, top + 4, room, y + 10);
    delete words3.notes;
  }

  // ---------- Lines ----------
  const s = inv.settings, anyDisc = s.showLineDiscount && inv.lines.some((l) => l.discount > 0), anyTax = s.showLineTax && t.taxes.length > 0, anyUnit = s.showUnit && inv.lines.some((l) => l.unit), anyCode = s.showCode && inv.lines.some((l) => l.code);
  const amounts = [...t.lines.map((l) => l.net), ...inv.lines.map((l) => l)].map((v) => width(clean(typeof v === 'number' ? money(v) : formatRate(v.rate, inv.currency, s.numbers)), base)), amountW = Math.max(80, Math.min(130, Math.max(0, ...amounts) + 14)), rateW = Math.max(72, Math.min(120, Math.max(0, ...amounts.slice(t.lines.length)) + 14));
  const sizes = { code: 56, qty: 46, unit: 44, rate: rateW, discount: 54, tax: 44, amount: amountW }, shown = { item: true, code: anyCode, qty: !lay.hide.includes('qty'), unit: anyUnit, rate: !lay.hide.includes('rate'), discount: anyDisc, tax: anyTax, amount: !lay.hide.includes('amount') };
  const grow = base > 9.5 ? base / 9.5 : 1, cols = lay.columns.filter((k) => shown[k]).map((key) => ({ key, w: key === 'item' ? 0 : sizes[key] * grow, align: key === 'item' || key === 'unit' || key === 'code' ? 'left' : 'right' }));
  const pad = 6, item = cols.find((c) => c.key === 'item');
  item.w = room - cols.reduce((n, c) => n + c.w, 0);
  // With many wide columns on a narrow page the description keeps a readable width and the others give way.
  if (item.w < 110) { const over = 110 - item.w, rest = cols.filter((c) => c !== item), all = rest.reduce((n, c) => n + c.w, 0); for (const c of rest) c.w -= over * c.w / all; item.w = 110; }
  let cx = X0; for (const c of cols) { c.x = cx; cx += c.w; }
  const headH = base * 2.3, filled = lay.head === 'filled', quiet = lay.head === 'quiet', grid = lay.table === 'grid', gridLine = rgb(0.8, 0.82, 0.86);
  const header = () => {
    if (filled || lay.head === 'soft') page.drawRectangle({ x: X0, y: y - headH, width: room, height: headH, color: filled ? accent : rgb(...tint(accentHex, 0.14)) });
    for (const c of cols) { const text = quiet ? L(c.key).toUpperCase() : L(c.key), size = fit(text, quiet ? base - 1.5 : base, c.w - 2 * pad, F.b); draw(text, c.x + pad, y - (headH - base) / 2 + 0.5, { size, font: F.b, color: filled ? onAccent : quiet ? grey : ink, align: c.align, w: c.w - 2 * pad }); }
    y -= headH;
    if (!filled && lay.head !== 'soft') rule(X0, X1, y, quiet ? pale : accent, quiet ? 0.75 : 1.2);
  };
  let tableTop = y;
  header();
  const box = (top, h) => { if (!grid) return; for (const c of cols) page.drawRectangle({ x: c.x, y: top - h, width: c.w, height: h, borderColor: gridLine, borderWidth: 0.6 }); };
  inv.lines.forEach((line, i) => {
    const sums = t.lines[i], textW = item.w - 2 * pad;
    const main = wrap(line.description || ' ', base, textW, F.r), more = s.showDetails && line.details ? wrap(line.details, base - 1.2, textW) : [];
    const rowH = main.length * base * 1.35 + more.length * (base - 1.2) * 1.35 + base * 1.1;
    if (y - rowH < bottom) { area('lines', X0, tableTop, room, y); newPage(); tableTop = y; header(); }
    if (lay.table === 'stripes' && i % 2 === 0) page.drawRectangle({ x: X0, y: y - rowH, width: room, height: rowH, color: tpl.id === 'ledger' ? rgb(0.955, 0.96, 0.968) : rgb(...tint(accentHex, 0.07)) });
    box(y, rowH);
    const ty = y - base * 0.55;
    main.forEach((l, k) => draw(l, item.x + pad, ty - k * base * 1.35));
    more.forEach((l, k) => draw(l, item.x + pad, ty - main.length * base * 1.35 - k * (base - 1.2) * 1.35, { size: base - 1.2, color: grey }));
    const cell = { code: line.code, qty: formatQuantity(line.quantity, s.numbers), unit: line.unit, rate: formatRate(line.rate, inv.currency, s.numbers), discount: line.discount > 0 ? (line.discountType === 'amount' ? money(sums.discount) : formatQuantity(line.discount, s.numbers) + '%') : '', tax: sums.taxes.length ? sums.taxes.map((x) => formatQuantity(x.rate, s.numbers) + '%').join('+') : '–', amount: money(sums.net) };
    for (const c of cols) if (c !== item) draw(cell[c.key], c.x + pad, ty, { align: c.align, w: c.w - 2 * pad, size: fit(cell[c.key], base, c.w - 2 * pad, F.r) });
    y -= rowH;
    if (lay.table === 'lines') rule(X0, X1, y, pale, 0.5);
  });
  area('lines', X0, tableTop, room, y);

  // ---------- Sums ----------
  const rows = [];
  if (t.discount || t.shipping || t.tax || t.rounding || t.lineDiscounts) rows.push([L('subtotal'), money(t.subtotal)]);
  if (t.discount) rows.push([L('discount') + (inv.discountType === 'percent' ? ' (' + formatQuantity(inv.discount, s.numbers) + '%)' : ''), money(-t.discount)]);
  if (t.shipping) rows.push([L('shipping'), money(t.shipping)]);
  for (const x of t.taxes) rows.push([clean(x.name) + ' (' + formatQuantity(x.rate, s.numbers) + '%)' + (inv.taxMode === 'inclusive' ? ', ' + word('included') : ''), money(x.amount)]);
  if (t.rounding) rows.push([word('rounding'), money(t.rounding)]);
  const sumW = Math.min(230, room), sumX = X1 - sumW, totalH = base * 2.6;
  // Each payment is a line of its own; an old single "paid" amount with no list is one line.
  const paidRows = t.paid ? (t.payments.length ? t.payments.map((p) => [L('paid') + (p.date ? ' ' + day(p.date) : '') + (p.note ? ' (' + p.note + ')' : ''), p.amount]) : [[L('paid'), t.paid]]) : [];
  // A long note wraps under its date rather than being cut.
  const paidLines = paidRows.map(([label, amount]) => [wrap(label, base - 0.5, sumW - 96).slice(0, 3), amount]);
  const need = rows.length * base * 1.7 + totalH + (t.paid ? paidLines.reduce((n, [l]) => n + l.length, 0) * base * 1.45 + paidLines.length * base * 0.3 + totalH : 0) + 16;
  if (y - need < bottom) newPage();
  y -= 10;
  const sumsTop = y, sumsPage = page;
  for (const [key, value] of rows) { draw(key, sumX, y, { color: grey, w: sumW - 90 }); draw(value, sumX, y, { align: 'right', w: sumW - pad }); y -= base * 1.7; }
  const big = (key, value, strong) => {
    if (strong && lay.sums !== 'line') page.drawRectangle({ x: sumX - 8, y: y - totalH + 4, width: sumW + 8, height: totalH, color: lay.sums === 'soft' ? rgb(...tint(accentHex, 0.14)) : accent });
    else rule(sumX, X1, y + 3, strong ? accent : pale, strong ? 1.2 : 0.75);
    const color = strong && lay.sums === 'filled' ? onAccent : ink, keyW = width(key, base + 1.5, F.b), size = fit(value, base + (strong ? 3.5 : 1.5), sumW - pad - keyW - 8, F.b);
    draw(key, sumX, y - 5, { font: F.b, size: base + 1.5, color }); draw(value, sumX, y - 5, { font: F.b, size, align: 'right', w: sumW - pad, color });
    y -= totalH;
  };
  if (t.paid) {
    big(L('total'), money(t.total), false);
    for (const [label, amount] of paidLines) { label.forEach((l, k) => draw(l, sumX, y + 2 - k * base * 1.45, { color: grey, size: base - 0.5 })); draw(money(-amount), sumX, y + 2, { align: 'right', w: sumW - pad }); y -= label.length * base * 1.45 + base * 0.3; }
    big(L('balance'), money(t.balance), true);
  }
  else big(L('total'), money(t.total), true);
  const sumsEnd = y;
  area('money', sumX - 8, sumsTop + 6, sumW + 8, sumsEnd);
  // "PAID" across the page beside the sums, when it is and the person wants it said.
  if (lay.stamp && t.total > 0 && t.balance <= 0 && !['quote', 'estimate', 'order', 'delivery'].includes(inv.kind)) {
    const text = word('paidStamp'), size = 30, w = width(text, size, F.b) + 28, h = size + 18, turn = degrees(9), sx = Math.max(X0 + 6, sumX - w - 34), sy = Math.max(M + 8, sumsEnd - 6), green = rgb(0.09, 0.5, 0.33);
    if (!standard) tracker.use(F.b, text);
    page.drawRectangle({ x: sx, y: sy, width: w, height: h, rotate: turn, borderColor: green, borderWidth: 2.6 });
    page.drawText(text, { x: sx + 14 * Math.cos(Math.PI / 20) - 14 * Math.sin(Math.PI / 20), y: sy + 14 * Math.sin(Math.PI / 20) + 14 * Math.cos(Math.PI / 20), size, font: F.b, color: green, rotate: turn });
  }

  // ---------- Words under the lines ----------
  const below = lay.notes === 'below' || strip > 0;
  let ny = below ? sumsEnd - 14 : sumsTop, noteW = below ? room : sumX - X0 - 24, after = false;
  const writeNote = ([head, text, part]) => {
    if (!String(text).trim()) return;
    space();
    const lines = wrap(text, base, noteW), h = (head ? base * 1.5 : 0) + lines.length * base * 1.35 + 10;
    if (ny - h < bottom) { newPage(); ny = y; }
    const top = ny;
    if (head) { draw(head.toUpperCase(), X0, ny, { size: base - 2, color: grey, font: F.b }); ny -= base * 1.5; }
    ny -= block(text, X0, ny, { max: noteW, color: soft }) + 10;
    area(part, X0 - 4, top + 5, noteW, ny + 4);
  };
  // Signature and photos use the whole width, so they start below both the words and the sums; what comes after them does too.
  const goBelow = () => { after = false; y = Math.min(ny, page === sumsPage ? sumsEnd : ny); }, goOn = () => { ny = y; noteW = room; after = true; }, space = () => { if (after) ny -= 14; after = false; };
  // A code the customer's banking app can scan: the account, the amount and the invoice number are in it.
  const paying = payString(inv), swiss = inv.pay.type === 'swiss' && paying.text && libs.qr ? paying : null, code = swiss ? '' : paying.text, url = inv.pay.type === 'link' ? payUrl(inv) : '';
  // The government's signed code (India), as large as its many squares need.
  const drawGov = async () => {
    if (!inv.gov?.qr || !libs.qr) return;
    const qr = (await libs.qr())(0, 'L'); qr.addData(inv.gov.qr); qr.make();
    const n = qr.getModuleCount(), side = Math.max(110, n * 1.15), cell = side / n;
    space();
    if (ny - side - 16 < bottom) { newPage(); ny = y; }
    page.drawRectangle({ x: X0, y: ny - side - 8, width: side + 8, height: side + 8, color: white });
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) page.drawRectangle({ x: X0 + 4 + c * cell, y: ny - 4 - (r + 1) * cell, width: cell + 0.05, height: cell + 0.05, color: rgb(0, 0, 0) });
    const tx = X0 + side + 20, tw = noteW - side - 24; let ty = ny - 8;
    for (const [k, v] of [['IRN', inv.gov.irn], ['Ack. no.', inv.gov.ack]]) if (v) { draw(k, tx, ty, { size: base - 2, color: grey, font: F.b }); ty -= base * 1.35; ty -= block(v, tx, ty, { max: tw, size: base - 1 }) + 6; }
    area('money', X0 - 4, ny + 4, room, ny - side - 10);
    ny -= side + 20;
  };
  const drawCode = async () => {
    if (!code || !libs.qr) return;
    try {
      const qr = (await libs.qr())(0, 'M'); qr.addData(code); qr.make();
      const n = qr.getModuleCount(), side = 86, cell = side / n;
      space();
      if (ny - side - 16 < bottom) { newPage(); ny = y; }
      page.drawRectangle({ x: X0, y: ny - side - 8, width: side + 8, height: side + 8, color: white });
      for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) page.drawRectangle({ x: X0 + 4 + c * cell, y: ny - 4 - (r + 1) * cell, width: cell + 0.05, height: cell + 0.05, color: rgb(0, 0, 0) });
      const tx = X0 + side + 18, mid = ny - side / 2 + 2;
      draw(word(url ? 'scanLink' : inv.pay.type === 'upi' ? 'scanUpi' : inv.pay.type === 'pix' ? 'scanPix' : 'scanBank'), tx, mid + (url ? base : 0), { color: grey });
      if (url) { const text = word('payOnline'), w = width(text, base + 1, F.b); draw(text, tx, mid - base * 0.6, { color: accent, font: F.b, size: base + 1 }); rule(tx, tx + w, mid - base * 0.6 - base * 1.15, accent, 0.7); link(url, tx, mid - base * 0.4, w, base * 1.6); link(url, X0, ny, side + 8, side + 8); }
      area('pay', X0 - 4, ny + 4, side + 170, ny - side - 10);
      ny -= side + 20;
    } catch { /* too long for a code: the bank details are still printed */ }
  };
  // A signature picture sits on the line, above the word Signature.
  const sign = await picture(inv.signatureImage);
  const drawSignature = () => {
    if (!s.signature && !sign) return;
    goBelow();
    const k = sign ? Math.min(170 / sign.width, 50 / sign.height, 1) : 0, sh = sign ? sign.height * k : 0, need2 = 60 + sh;
    if (y - need2 < bottom) { newPage(); y = H - M; }
    const sx = X1 - 180, lineY = y - 46 - Math.max(0, sh - 36);
    if (sign) page.drawImage(sign, { x: sx + 4, y: lineY + 2, width: sign.width * k, height: sh });
    rule(sx, X1, lineY, grey, 0.75); draw(word('signature'), sx, lineY - 4, { size: base - 1.5, color: grey });
    area('words', sx, y, 180, lineY - 14);
    y = lineY - 14; goOn();
  };
  // Photos of the job, two to a row, each with its words under it.
  const photos = (await Promise.all((inv.photos || []).map(async (p) => ({ image: await picture(p), words: p.caption.trim() })))).filter((p) => p.image);
  const drawPhotos = () => {
    if (!photos.length) return;
    goBelow();
    const gap = 16, colW = (room - gap) / 2, maxH = 210, size = base - 1;
    const measured = photos.map((p) => { const k = Math.min(colW / p.image.width, maxH / p.image.height), lines = p.words ? wrap(p.words, size, colW) : []; return { ...p, lines, w: p.image.width * k, h: p.image.height * k }; }), rowsOf = [];
    for (let i = 0; i < measured.length; i += 2) rowsOf.push(measured.slice(i, i + 2));
    const tall = (row) => Math.max(...row.map((p) => p.h + p.lines.length * size * 1.35 + 6)) + 12;
    y -= 14;
    if (y - tall(rowsOf[0]) - base * 2 < bottom) newPage();
    draw(word('photos').toUpperCase(), X0, y, { size: base - 2, color: grey, font: F.b }); y -= base * 1.8;
    let top = y;
    for (const row of rowsOf) {
      if (y - tall(row) < bottom) { area('photos', X0 - 4, top + 4, room + 8, y); newPage(); top = y; }
      row.forEach((p, i) => { const x = X0 + i * (colW + gap); page.drawImage(p.image, { x, y: y - p.h, width: p.w, height: p.h }); p.lines.forEach((l, n) => draw(l, x, y - p.h - 6 - n * size * 1.35, { size, color: soft })); });
      y -= tall(row);
    }
    area('photos', X0 - 4, top + 4, room + 8, y); goOn();
  };
  const lastWords = Math.max(...['notes', 'payment', 'terms'].map((k) => lay.order.indexOf(k)));
  await drawGov();
  for (const [i, key] of lay.order.entries()) {
    if (words3[key]) writeNote(words3[key]);
    if (i === lastWords) remarks.forEach(writeNote);
    if (key === 'code') await drawCode(); else if (key === 'signature') drawSignature(); else if (key === 'photos') drawPhotos();
  }
  goBelow();
  // The Swiss payment slip fills the foot of an A4 page. It goes on the last one when that is A4, white and has room, else on a page of its own.
  let slip = null;
  if (swiss) {
    const [aw, ah] = SIZES.A4, tight = y < SLIP_HEIGHT + 44;
    if (W !== aw || strip || lay.paper === 'tint' || tight) { page = pdf.addPage([aw, ah]); pages.push(page); }
    slip = page;
    const own = face === 'sans' && drawn === face ? [F.r, F.b] : standard ? [await pdf.embedFont(STD.sans[0]), await pdf.embedFont(STD.sans[1])] : [await embed(FILES.sans[0]), await embed(FILES.sans[1])], letters = standard ? null : new Set(own[0].getCharacterSet());
    const printable = (v) => typeof v === 'string' ? Array.from(v).filter((c) => letters ? letters.has(c.codePointAt(0)) : fitsStandard(c)).join('') : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, printable(x)])) : v;
    drawSwissSlip(page, { text: swiss.text, bill: printable(swiss.bill), language: lang }, { rgb, qr: await libs.qr(), regular: own[0], bold: own[1], use: (font, text) => { if (!standard) tracker.use(font, text); } });
    areas.push({ part: 'pay', page: pages.length, x: 0, y: 1 - SLIP_HEIGHT / ah, w: 1, h: SLIP_HEIGHT / ah });
  }
  const foot = lay.footer.trim();
  if (foot || pages.length > 1) pages.forEach((p, i) => {
    page = p;
    const count = pages.length > 1 ? inv.number + '  ·  ' + L('page') + ' ' + (i + 1) + ' / ' + pages.length : '', at = p === slip ? SLIP_HEIGHT + 30 : Math.max(18, M - 6);
    if (count) draw(count, X0, at, { size: base - 1.5, color: grey, align: 'right', w: room });
    if (foot) draw(wrap(foot, base - 1.5, count ? room - width(clean(count), base - 1.5) - 16 : room)[0], X0, at, { size: base - 1.5, color: grey, align: count ? 'left' : 'center', w: room });
  });
  if (!standard) { for (const font of new Set(Object.values(F))) tracker.use(font, ' '); tracker.trim(); }
  const docTitle = clean(titleOf(inv) + ' ' + inv.number);
  pdf.setTitle(docTitle);
  if (options.hybrid) { const { attachEinvoice } = await import('./einvoice-pdf.js'); attachEinvoice(pdf, lib, { ...options.hybrid, title: docTitle }); }
  return { bytes: await pdf.save(), pages: pages.length, areas };
}
