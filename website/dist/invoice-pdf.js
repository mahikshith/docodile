// Draws an invoice as a PDF with real text (it can be searched, copied and
// read back by invoice software), a few looks, and as many pages as the lines
// need. Sums come from totals() in invoice-model.js, never from here.
import { fitsStandard } from './pdf-edit.js';
import { fontTracker } from './font-trim.js';
import { LABELS, totals, formatMoney, formatDate, formatQuantity, formatNumber, labelOf, kindOf, templateOf, dueFor, currencyOf, payString, TERMS } from './invoice-model.js';

const SIZES = { A4: [595.28, 841.89], Letter: [612, 792] };
const FILES = { sans: ['LiberationSans-Regular.ttf', 'LiberationSans-Bold.ttf', 'LiberationSans-Italic.ttf'], serif: ['LiberationSerif-Regular.ttf', 'LiberationSerif-Bold.ttf', 'LiberationSerif-Italic.ttf'], mono: ['NotoSansMono-Regular.ttf', 'NotoSansMono-Regular.ttf', 'NotoSansMono-Regular.ttf'] };
const hex = (h) => { const n = parseInt(h, 16); return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };
const tint = (h, k) => hex(h).map((v) => 1 - (1 - v) * k);

// options.hybrid { xml, date }: make it a ZUGFeRD / Factur-X file (einvoice-pdf.js), which needs every font inside the file.
export async function invoicePdf(invoice, libs, options = {}) {
  const inv = invoice, lib = await libs.pdfLib(), { PDFDocument, rgb } = lib;
  const tpl = templateOf(inv), accentHex = inv.settings.accent || tpl.accent, face = FILES[inv.settings.font] ? inv.settings.font : tpl.font;
  const pdf = await PDFDocument.create({ updateMetadata: false });
  // Plain Latin text uses the fonts every PDF reader has, which keeps the file to a few kilobytes. Anything else (Greek, Cyrillic, a rupee sign) brings its own font.
  const words = [];
  JSON.stringify(inv, (key, value) => { if (key === 'logo') return undefined; if (typeof value === 'string') words.push(value); return value; });
  const standard = !options.hybrid && fitsStandard((words.join(' ') + Object.values(LABELS).join(' ')).replace(/[\t\r]/g, ' ')) && fitsStandard(currencyOf(inv.currency).sign);
  const STD = { sans: ['Helvetica', 'Helvetica-Bold', 'Helvetica-Oblique'], serif: ['Times-Roman', 'Times-Bold', 'Times-Italic'], mono: ['Courier', 'Courier-Bold', 'Courier-Oblique'] };
  let kit = false;
  // A font that travels inside the file is cut down to the letters the invoice uses (font-trim.js), so the file stays small.
  const tracker = fontTracker();
  const embed = async (file) => { if (!kit) { pdf.registerFontkit(await libs.fontkit()); kit = true; } return pdf.embedFont(await libs.fontBytes(file), { subset: false, features: { liga: false, clig: false, dlig: false, calt: false } }); };
  const F = {};
  for (const [k, n] of [['r', 0], ['b', 1], ['i', 2]]) F[k] = standard ? await pdf.embedFont(STD[face][n]) : await embed(FILES[face][n]);
  const known = standard ? null : new Set(F.r.getCharacterSet());
  const has = (ch) => ch === '\n' || (known ? known.has(ch.codePointAt(0)) : fitsStandard(ch));
  const clean = (text) => Array.from(String(text ?? '').replace(/[\t\r]/g, ' ').replace(/ /g, has(' ') ? ' ' : ' ')).filter(has).join('');
  // A currency sign the font cannot draw is written as its code instead.
  const cur = currencyOf(inv.currency), signOk = Array.from(cur.sign).every(has);
  const money = (minor) => signOk ? formatMoney(minor, inv.currency, inv.settings.numbers) : (minor < 0 ? '-' : '') + cur.code + ' ' + formatNumber(Math.abs(minor) / 10 ** cur.decimals, cur.decimals, inv.settings.numbers);
  const t = totals(inv), L = (key) => clean(labelOf(inv, key));
  const [W, H] = SIZES[inv.settings.page] || SIZES.A4;
  const compact = tpl.id === 'compact', M = compact ? 40 : 50, base = compact ? 8.5 : tpl.id === 'elegant' ? 10.5 : 9.5;
  const ink = rgb(0.1, 0.11, 0.13), grey = rgb(0.42, 0.45, 0.5), pale = rgb(0.86, 0.87, 0.9), accent = rgb(...hex(accentHex)), white = rgb(1, 1, 1);
  const pages = [];
  let page, y;
  const newPage = () => { page = pdf.addPage([W, H]); pages.push(page); y = H - M; };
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
  const block = (text, x, top, { size = base, max = 200, font = F.r, color = ink, lead = 1.35, align = 'left' } = {}) => { const lines = wrap(text, size, max, font); lines.forEach((l, i) => draw(l, x, top - i * size * lead, { size, font, color, align, w: max })); return lines.length * size * lead; };
  const rule = (x0, x1, at, color = pale, thick = 0.75) => page.drawLine({ start: { x: x0, y: at }, end: { x: x1, y: at }, thickness: thick, color });

  newPage();
  // ---------- Top ----------
  const title = clean(kindOf(inv).name.toUpperCase()), titleSize = tpl.id === 'bold' ? 34 : tpl.id === 'minimal' ? 20 : compact ? 20 : 26;
  let logo = null;
  if (inv.logo) { try { const bytes = Uint8Array.from(atob(inv.logo.data.split(',')[1]), (c) => c.charCodeAt(0)); logo = /^data:image\/png/.test(inv.logo.data) ? await pdf.embedPng(bytes) : await pdf.embedJpg(bytes); } catch { logo = null; } }
  const band = tpl.id === 'modern';
  if (band) { page.drawRectangle({ x: 0, y: H - 96, width: W, height: 96, color: accent }); }
  const titleColor = band ? white : accent;
  let leftTop = y, rightTop = y;
  if (logo) { const k = Math.min(150 / logo.width, 64 / logo.height, 1); const lw = logo.width * k, lh = logo.height * k; page.drawImage(logo, { x: tpl.id === 'elegant' ? (W - lw) / 2 : M, y: (band ? H - 16 : y) - lh, width: lw, height: lh }); leftTop = (band ? H - 16 : y) - lh - 10; }
  if (tpl.id === 'elegant') {
    let top = logo ? leftTop : y;
    draw(inv.from.name, M, top, { size: 16, font: F.b, align: 'center', w: W - 2 * M }); top -= 24;
    draw(title, M, top, { size: 11, color: accent, align: 'center', w: W - 2 * M }); top -= 18;
    rule(M, W - M, top, accent, 0.6); top -= 16;
    leftTop = rightTop = top;
  } else {
    draw(title, M, band ? H - 34 : y, { size: titleSize, font: F.b, color: titleColor, align: 'right', w: W - 2 * M });
    rightTop = (band ? H - 34 : y) - titleSize - 6;
    if (band) { leftTop = Math.min(leftTop, H - 96 - 18); rightTop = H - 96 - 18; if (!logo) draw(inv.from.name, M, H - 40, { size: 15, font: F.b, color: white }); }
  }
  // Number, dates and PO on the right.
  const term = TERMS.find((x) => x.id === inv.terms), due = dueFor(inv);
  const meta = [[L('number'), inv.number], [L('date'), formatDate(inv.date, inv.settings.dates)], ...(due && !['receipt', 'credit', 'delivery'].includes(inv.kind) ? [[L('due'), formatDate(due, inv.settings.dates)]] : []), ...(inv.po ? [[L('po'), inv.po]] : []), ...(term && term.days !== null && inv.kind === 'invoice' ? [[L('terms'), term.name]] : [])].filter(([, v]) => v);
  const metaX = W - M - 210;
  for (const [key, value] of meta) { draw(key, metaX, rightTop, { color: grey, align: 'right', w: 100 }); draw(value, metaX + 110, rightTop, { font: F.b, align: 'right', w: 100 }); rightTop -= base * 1.6; }
  // From, then who it is for.
  const party = (head, p, x, top, max) => {
    let at = top;
    draw(head.toUpperCase(), x, at, { size: base - 2, color: grey, font: F.b }); at -= base * 1.5;
    if (p.name) at -= block(p.name, x, at, { font: F.b, size: base + 1.5, max });
    for (const part of [p.address, p.email, p.phone, p.website, p.taxId ? (/[a-z]/i.test(p.taxId.split(/\s/)[0]) && /\s/.test(p.taxId) ? '' : L('taxId') + ': ') + p.taxId : '']) if (part) at -= block(part, x, at, { max, color: rgb(0.25, 0.27, 0.31) });
    return at;
  };
  const colW = (W - 2 * M - 24) / 2;
  let top = leftTop;
  const fromEnd = tpl.id === 'elegant' ? party(L('from'), { ...inv.from, name: '' }, M, top, colW) : party(L('from'), band && !logo ? { ...inv.from, name: '' } : inv.from, M, top, colW - 40);
  y = Math.min(fromEnd, rightTop) - 14;
  const toEnd = party(L('to'), inv.to, M, y, colW);
  const shipEnd = inv.shipTo.trim() ? party(L('shipTo'), { name: '', address: inv.shipTo }, M + colW + 24, y, colW) : y;
  y = Math.min(toEnd, shipEnd) - 18;

  // ---------- Lines ----------
  const s = inv.settings, anyDisc = s.showLineDiscount && inv.lines.some((l) => l.discount > 0), anyTax = s.showLineTax && t.taxes.length > 0, anyUnit = s.showUnit && inv.lines.some((l) => l.unit);
  const cols = [{ key: 'item', w: 0, align: 'left' }, { key: 'qty', w: 46, align: 'right' }, ...(anyUnit ? [{ key: 'unit', w: 44, align: 'left' }] : []), { key: 'rate', w: 72, align: 'right' }, ...(anyDisc ? [{ key: 'discount', w: 54, align: 'right' }] : []), ...(anyTax ? [{ key: 'tax', w: 44, align: 'right' }] : []), { key: 'amount', w: 80, align: 'right' }];
  const pad = 6, tableW = W - 2 * M;
  cols[0].w = tableW - cols.slice(1).reduce((n, c) => n + c.w, 0);
  let cx = M; for (const c of cols) { c.x = cx; cx += c.w; }
  const filled = ['bold', 'modern', 'friendly'].includes(tpl.id), headH = base * 2.3;
  const header = () => {
    if (filled) page.drawRectangle({ x: M, y: y - headH, width: tableW, height: headH, color: tpl.id === 'friendly' ? rgb(...tint(accentHex, 0.14)) : accent });
    for (const c of cols) draw(tpl.id === 'minimal' ? L(c.key).toUpperCase() : L(c.key), c.x + pad, y - (headH - base) / 2 + 0.5, { size: tpl.id === 'minimal' ? base - 1.5 : base, font: F.b, color: filled && tpl.id !== 'friendly' ? white : tpl.id === 'minimal' ? grey : ink, align: c.align, w: c.w - 2 * pad });
    y -= headH;
    if (!filled) rule(M, W - M, y, tpl.id === 'minimal' ? pale : accent, tpl.id === 'minimal' ? 0.75 : 1.2);
  };
  header();
  const bottom = M + 30;
  inv.lines.forEach((line, i) => {
    const sums = t.lines[i], textW = cols[0].w - 2 * pad;
    const main = wrap(line.description || ' ', base, textW, F.r), more = s.showDetails && line.details ? wrap(line.details, base - 1.2, textW) : [];
    const rowH = main.length * base * 1.35 + more.length * (base - 1.2) * 1.35 + base * 1.1;
    if (y - rowH < bottom) { newPage(); header(); }
    if (tpl.id === 'ledger' && i % 2 === 0) page.drawRectangle({ x: M, y: y - rowH, width: tableW, height: rowH, color: rgb(0.955, 0.96, 0.968) });
    let ty = y - base * 0.55;
    main.forEach((l, k) => draw(l, cols[0].x + pad, ty - k * base * 1.35));
    more.forEach((l, k) => draw(l, cols[0].x + pad, ty - main.length * base * 1.35 - k * (base - 1.2) * 1.35, { size: base - 1.2, color: grey }));
    const cell = { qty: formatQuantity(line.quantity, s.numbers), unit: line.unit, rate: money(Math.round(Number(line.rate) * 10 ** t.decimals)), discount: line.discount > 0 ? (line.discountType === 'amount' ? money(sums.discount) : formatQuantity(line.discount, s.numbers) + '%') : '', tax: sums.taxes.length ? sums.taxes.map((x) => formatQuantity(x.rate, s.numbers) + '%').join('+') : '–', amount: money(sums.net) };
    for (const c of cols.slice(1)) draw(cell[c.key], c.x + pad, ty, { align: c.align, w: c.w - 2 * pad });
    y -= rowH;
    if (tpl.id !== 'ledger') rule(M, W - M, y, pale, 0.5);
  });

  // ---------- Sums ----------
  const rows = [];
  const shown = t.discount || t.shipping || t.tax || t.rounding || t.lineDiscounts;
  if (shown) rows.push([L('subtotal'), money(t.subtotal)]);
  if (t.discount) rows.push([L('discount') + (inv.discountType === 'percent' ? ' (' + formatQuantity(inv.discount, s.numbers) + '%)' : ''), money(-t.discount)]);
  if (t.shipping) rows.push([L('shipping'), money(t.shipping)]);
  for (const x of t.taxes) rows.push([clean(x.name) + ' (' + formatQuantity(x.rate, s.numbers) + '%)' + (inv.taxMode === 'inclusive' ? ', included' : ''), money(x.amount)]);
  if (t.rounding) rows.push(['Rounding', money(t.rounding)]);
  const sumW = 230, sumX = W - M - sumW, totalH = base * 2.6;
  // Each payment is a line of its own; an old single "paid" amount with no list is one line.
  const paidRows = t.paid ? (t.payments.length ? t.payments.map((p) => [L('paid') + (p.date ? ' ' + formatDate(p.date, s.dates) : '') + (p.note ? ' (' + p.note + ')' : ''), p.amount]) : [[L('paid'), t.paid]]) : [];
  // A long note wraps under its date rather than being cut.
  const paidLines = paidRows.map(([label, amount]) => [wrap(label, base - 0.5, sumW - 96).slice(0, 3), amount]);
  const need = rows.length * base * 1.7 + totalH + (t.paid ? paidLines.reduce((n, [l]) => n + l.length, 0) * base * 1.45 + paidLines.length * base * 0.3 + totalH : 0) + 16;
  if (y - need < bottom) newPage();
  y -= 10;
  const sumsTop = y;
  for (const [key, value] of rows) { draw(key, sumX, y, { color: grey, w: sumW - 90 }); draw(value, sumX, y, { align: 'right', w: sumW - pad }); y -= base * 1.7; }
  const big = (key, value, strong) => {
    if (strong && ['friendly', 'bold', 'modern'].includes(tpl.id)) page.drawRectangle({ x: sumX - 8, y: y - totalH + 4, width: sumW + 8, height: totalH, color: tpl.id === 'friendly' ? rgb(...tint(accentHex, 0.14)) : accent });
    else rule(sumX, W - M, y + 3, strong ? accent : pale, strong ? 1.2 : 0.75);
    const color = strong && ['bold', 'modern'].includes(tpl.id) ? white : ink;
    draw(key, sumX, y - 5, { font: F.b, size: base + 1.5, color }); draw(value, sumX, y - 5, { font: F.b, size: base + (strong ? 3.5 : 1.5), align: 'right', w: sumW - pad, color });
    y -= totalH;
  };
  if (t.paid) {
    big(L('total'), money(t.total), false);
    for (const [label, amount] of paidLines) { label.forEach((l, k) => draw(l, sumX, y + 2 - k * base * 1.45, { color: grey, size: base - 0.5 })); draw(money(-amount), sumX, y + 2, { align: 'right', w: sumW - pad }); y -= label.length * base * 1.45 + base * 0.3; }
    big(L('balance'), money(t.balance), true);
  }
  else big(L('total'), money(t.total), true);
  const sumsEnd = y;

  // ---------- Words under the lines ----------
  const notes = [[L('notes'), inv.notes], [L('payment'), inv.payment], [L('termsText'), inv.termsText], ...(inv.reverseCharge ? [['', L('reverse')]] : []), ...(inv.taxMode === 'inclusive' && t.tax ? [['', L('inclusive')]] : [])].filter(([, v]) => String(v).trim());
  let ny = sumsTop;
  const noteW = sumX - M - 24;
  for (const [head, text] of notes) {
    const lines = wrap(text, base, noteW), h = (head ? base * 1.5 : 0) + lines.length * base * 1.35 + 10;
    if (ny - h < bottom) { newPage(); ny = y; }
    if (head) { draw(head.toUpperCase(), M, ny, { size: base - 2, color: grey, font: F.b }); ny -= base * 1.5; }
    ny -= block(text, M, ny, { max: noteW, color: rgb(0.25, 0.27, 0.31) }) + 10;
  }
  // A code the customer's banking app can scan: the account, the amount and the invoice number are in it.
  const code = payString(inv).text;
  if (code && libs.qr) {
    try {
      const qr = (await libs.qr())(0, 'M'); qr.addData(code); qr.make();
      const n = qr.getModuleCount(), side = 86, cell = side / n;
      if (ny - side - 16 < bottom) { newPage(); ny = y; }
      page.drawRectangle({ x: M, y: ny - side - 8, width: side + 8, height: side + 8, color: white });
      for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) page.drawRectangle({ x: M + 4 + c * cell, y: ny - 4 - (r + 1) * cell, width: cell + 0.05, height: cell + 0.05, color: rgb(0, 0, 0) });
      draw(inv.pay.type === 'upi' ? 'Scan to pay with any UPI app' : 'Scan to pay with your banking app', M + side + 18, ny - side / 2 + 2, { color: grey });
      ny -= side + 20;
    } catch { /* too long for a code: the bank details are still printed */ }
  }
  y = Math.min(ny, page === pages[pages.length - 1] ? sumsEnd : ny);
  // A signature picture sits on the line, above the word Signature.
  let sign = null;
  if (inv.signatureImage) { try { const bytes = Uint8Array.from(atob(inv.signatureImage.data.split(',')[1]), (c) => c.charCodeAt(0)); sign = /^data:image\/png/.test(inv.signatureImage.data) ? await pdf.embedPng(bytes) : await pdf.embedJpg(bytes); } catch { sign = null; } }
  if (s.signature || sign) {
    const k = sign ? Math.min(170 / sign.width, 50 / sign.height, 1) : 0, sh = sign ? sign.height * k : 0, room = 60 + sh;
    if (y - room < bottom) { newPage(); y = H - M; }
    const sx = W - M - 180, lineY = y - 46 - Math.max(0, sh - 36);
    if (sign) page.drawImage(sign, { x: sx + 4, y: lineY + 2, width: sign.width * k, height: sh });
    rule(sx, W - M, lineY, grey, 0.75); draw('Signature', sx, lineY - 4, { size: base - 1.5, color: grey });
  }
  if (pages.length > 1) pages.forEach((p, i) => { page = p; draw(inv.number + '  ·  ' + L('page') + ' ' + (i + 1) + ' / ' + pages.length, M, M - 6, { size: base - 1.5, color: grey, align: 'right', w: W - 2 * M }); });
  if (!standard) { for (const font of new Set(Object.values(F))) tracker.use(font, ' '); tracker.trim(); }
  const docTitle = clean(kindOf(inv).name + ' ' + inv.number);
  pdf.setTitle(docTitle);
  if (options.hybrid) { const { attachEinvoice } = await import('./einvoice-pdf.js'); attachEinvoice(pdf, lib, { ...options.hybrid, title: docTitle }); }
  return { bytes: await pdf.save(), pages: pages.length };
}
