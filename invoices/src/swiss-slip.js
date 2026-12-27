// Draws the payment part and receipt of a Swiss QR-bill, 210 x 105 mm at the
// foot of an A4 page. Sizes, places and letter sizes follow SIX's guidelines
// and style guide; the positions were checked against swissqrbill (MIT).
const MM = 72 / 25.4;
export const SLIP_HEIGHT = 105 * MM;
const WORDS = {
  en: ['Receipt', 'Payment part', 'Account / Payable to', 'Reference', 'Additional information', 'Payable by', 'Payable by (name/address)', 'Currency', 'Amount', 'Acceptance point', 'Separate before paying in'],
  de: ['Empfangsschein', 'Zahlteil', 'Konto / Zahlbar an', 'Referenz', 'Zusätzliche Informationen', 'Zahlbar durch', 'Zahlbar durch (Name/Adresse)', 'Währung', 'Betrag', 'Annahmestelle', 'Vor der Einzahlung abzutrennen'],
  fr: ['Récépissé', 'Section paiement', 'Compte / Payable à', 'Référence', 'Informations supplémentaires', 'Payable par', 'Payable par (nom/adresse)', 'Monnaie', 'Montant', 'Point de dépôt', 'A détacher avant le versement'],
  it: ['Ricevuta', 'Sezione pagamento', 'Conto / Pagabile a', 'Riferimento', 'Informazioni supplementari', 'Pagabile da', 'Pagabile da (nome/indirizzo)', 'Valuta', 'Importo', 'Punto di accettazione', 'Da staccare prima del versamento'],
};
const groups = (text, first) => first ? text.slice(0, first) + ' ' + text.slice(first).replace(/(.{5})(?=.)/g, '$1 ') : text.replace(/(.{4})(?=.)/g, '$1 ');
const amountText = (n) => { const [whole, part] = n.toFixed(2).split('.'); return whole.replace(/\B(?=(\d{3})+$)/g, ' ') + '.' + part; };

// kit: { rgb, qr (the maker of codes), regular, bold (fonts), use(font, text) }. `text` is what the code holds, `bill` what is printed.
export function drawSwissSlip(page, { text, bill, language }, { rgb, qr, regular, bold, use }) {
  const W = WORDS[language] || WORDS.en, black = rgb(0, 0, 0), white = rgb(1, 1, 1), X = (mm) => mm * MM, Y = (mm) => SLIP_HEIGHT - mm * MM;
  const say = (words, x, y, size, font = regular, align = 'left', width = 0) => { if (!words) return; use(font, words); const w = font.widthOfTextAtSize(words, size); page.drawText(words, { x: align === 'right' ? x + width - w : align === 'center' ? x + (width - w) / 2 : x, y: y - size * 0.78, size, font, color: black }); };
  const wrap = (words, size, max) => { const out = []; let line = ''; for (let w of words.split(' ')) { while (regular.widthOfTextAtSize(w, size) > max) { let k = w.length - 1; while (k > 1 && regular.widthOfTextAtSize(w.slice(0, k), size) > max) k--; if (line) { out.push(line); line = ''; } out.push(w.slice(0, k)); w = w.slice(k); } const next = line ? line + ' ' + w : w; if (line && regular.widthOfTextAtSize(next, size) > max) { out.push(line); line = w; } else line = next; } if (line) out.push(line); return out; };
  const line = (x0, y0, x1, y1, dash) => page.drawLine({ start: { x: x0, y: y0 }, end: { x: x1, y: y1 }, thickness: dash ? 0.5 : 0.75, color: black, ...(dash ? { dashArray: [2, 2] } : {}) });
  const corners = (x, y, w, h) => { const c = 3 * MM, [l, r, t, b] = [x, x + w * MM, y, y - h * MM]; for (const [cx, sx] of [[l, 1], [r, -1]]) for (const [cy, sy] of [[t, -1], [b, 1]]) { line(cx, cy, cx + sx * c, cy); line(cx, cy, cx, cy + sy * c); } };
  page.drawRectangle({ x: 0, y: 0, width: X(210), height: SLIP_HEIGHT, color: white });
  line(0, SLIP_HEIGHT, X(210), SLIP_HEIGHT, true); line(X(62), 0, X(62), SLIP_HEIGHT, true);
  say(W[10], 0, SLIP_HEIGHT + 13, 8, regular, 'center', X(210));

  const address = (p) => [p.name, [p.street, p.house].filter(Boolean).join(' '), (p.country === 'CH' ? '' : p.country + '-') + p.postcode + ' ' + p.town].filter(Boolean);
  const reference = bill.type === 'QRR' ? groups(bill.reference, 2) : groups(bill.reference);
  // One column of headings and values. It is measured first and drawn smaller when a long name would push it past `room`.
  const column = (x, top, width, room, head, value, items, box) => {
    let k = 1, h = head, v = value;
    const height = () => items.reduce((n, [, rows]) => n + h * 1.35 + (rows ? rows.flatMap((r) => wrap(r, v, width)).length * v * 1.16 : box[1] * MM) + v * 0.75 * k, 0);
    // The standard allows 6 to 10 points on the payment part and no less than 6 on the receipt.
    while (height() > room && v > 6.2) { v -= 0.25; h = Math.max(6, Math.min(h, v)); k = 0.7; }
    let y = top;
    for (const [title, rows] of items) {
      say(title, x, y, h, bold); y -= h * 1.35;
      if (!rows) { corners(x, y - 1, box[0], box[1]); y -= box[1] * MM; } else for (const r of rows.flatMap((words) => wrap(words, v, width))) { say(r, x, y, v); y -= v * 1.16; }
      y -= v * 0.75 * k;
    }
  };
  const account = [W[2], [groups(bill.iban), ...address(bill.from)]], ref = bill.reference ? [[W[3], [reference]]] : [], by = [bill.payer ? W[5] : W[6], bill.payer ? address(bill.payer) : null];

  say(W[0], X(5), Y(5), 11, bold);
  column(X(5), Y(12), X(52), X(55), 6, 8, [account, ...ref, by], [52, 20]);
  say(W[7], X(5), Y(68), 6, bold); say(W[8], X(27), Y(68), 6, bold); say(bill.currency, X(5), Y(71), 8); say(amountText(bill.amount), X(27), Y(71), 8);
  say(W[9], X(5), Y(82), 6, bold, 'right', X(52));

  say(W[1], X(67), Y(5), 11, bold);
  const code = qr(0, 'M'); code.addData(text); code.make();
  const n = code.getModuleCount(), side = X(46), cell = side / n, x0 = X(67), y0 = Y(17);
  // Dark squares that touch are drawn as one bar, so no hairline shows between them.
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) { if (!code.isDark(r, c)) continue; const from = c; while (c + 1 < n && code.isDark(r, c + 1)) c++; page.drawRectangle({ x: x0 + from * cell, y: y0 - (r + 1) * cell, width: (c - from + 1) * cell, height: cell + 0.03, color: black }); }
  const mid = (w, h, color) => page.drawRectangle({ x: x0 + (side - w * MM) / 2, y: y0 - (side + h * MM) / 2, width: w * MM, height: h * MM, color });
  mid(7, 7, white); mid(6, 6, black); mid(3.89, 1.17, white); mid(1.17, 3.89, white);
  say(W[7], X(67), Y(68), 8, bold); say(W[8], X(89), Y(68), 8, bold); say(bill.currency, X(67), Y(72), 10); say(amountText(bill.amount), X(89), Y(72), 10);
  column(X(118), Y(5), X(87), X(83), 8, 10, [account, ...ref, ...(bill.message ? [[W[4], [bill.message]]] : []), by], [65, 25]);
}
