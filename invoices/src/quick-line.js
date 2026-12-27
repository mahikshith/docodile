// An invoice from one line, typed or spoken: "Harbor Coffee, kitchen refit 1280, 3 materials at 45".
// Plain rules, nothing guessed: what can't be told stays in the words, where the person sees it.
import { typedNumber } from './invoice-model.js';

const NUM = "(?:\\d{1,3}(?:[,.'’ ]\\d{3})+(?:[.,]\\d{1,2})?|\\d+(?:[.,]\\d+)?)", SIGN = '(?:US\\$|A\\$|C\\$|CHF|[$€£¥₹])';
const PRICE = SIGN + '?\\s*(' + NUM + ')\\s*' + SIGN + '?(?:\\s*(?:dollars?|pounds?|euros?|bucks|usd|gbp|eur))?';
const UNIT = '(?:hours?|hrs?|h|days?|weeks?|months?|miles?|km|pieces?|pcs|boxes|box|sq ?ft|m2|m²)', EACH = '(?:\\s*(?:each|apiece|/\\s*\\w+|per \\w+|an? (?:hour|day|week|month|piece|mile)))?';
const re = (s) => new RegExp('^\\s*' + s + '\\s*$', 'iu');
const tidy = (s) => String(s || '').replace(/^[\s,;:.–-]+|[\s,;:–-]+$/g, '').replace(/\s+/g, ' ');
const upper = (s) => { const t = tidy(s); return t.charAt(0).toUpperCase() + t.slice(1); };
const unitName = (u) => ({ h: 'hours', hr: 'hours', hrs: 'hours', hour: 'hours', day: 'days', week: 'weeks', month: 'months', mile: 'miles', piece: 'pieces', pcs: 'pieces', box: 'boxes' })[u.toLowerCase()] || u.toLowerCase();

const SHAPES = [
  // 3 hours of design at 80
  [re('(' + NUM + ')\\s*(' + UNIT + ')\\s+(?:of\\s+|for\\s+)?(.+?)\\s*(?:at|@|x|×|for)\\s*' + PRICE + EACH), (m) => ({ quantity: m[1], unit: unitName(m[2]), description: m[3], rate: m[4] })],
  // 3 hours at 80
  [re('(' + NUM + ')\\s*(' + UNIT + ')\\s*(?:at|@|x|×)\\s*' + PRICE + EACH), (m) => ({ quantity: m[1], unit: unitName(m[2]), description: '', rate: m[3] })],
  // 3 materials at 45
  [re('(' + NUM + ')\\s*(?:x|×)?\\s+(.*?\\p{L}.*?)\\s*(?:at|@|x|×)\\s*' + PRICE + EACH), (m) => ({ quantity: m[1], description: m[2], rate: m[3] })],
  // design 3 hours at 80, materials 3 x 45
  [re('(.*?\\p{L}.*?)\\s+(' + NUM + ')\\s*(' + UNIT + ')?\\s*(?:at|@|x|×)\\s*' + PRICE + EACH), (m) => ({ description: m[1], quantity: m[2], unit: m[3] ? unitName(m[3]) : '', rate: m[4] })],
  // materials at 45 each
  [re('(.*?\\p{L}.*?)\\s+(?:at|@|for|is|was|costs?)\\s*' + PRICE + EACH), (m) => ({ description: m[1], rate: m[2] })],
  // kitchen refit 1280
  [re('(.*?\\p{L}.*?)[\\s:=–-]+' + PRICE), (m) => ({ description: m[1], rate: m[2] })],
  // $1280 kitchen refit
  [re('(?=\\s*' + SIGN + ')' + PRICE + '\\s+(?:for\\s+)?(.*\\p{L}.*)'), (m) => ({ description: m[2], rate: m[1] })],
];
const lineFrom = (piece) => {
  for (const [shape, make] of SHAPES) {
    const m = shape.exec(piece); if (!m) continue;
    const got = make(m), rate = typedNumber(got.rate), quantity = got.quantity === undefined ? 1 : typedNumber(got.quantity);
    if (rate === null || quantity === null || !Number.isFinite(rate) || !Number.isFinite(quantity)) continue;
    return { description: upper(got.description) || (got.unit ? 'Work' : ''), quantity, rate, unit: got.unit || '' };
  }
  return null;
};
// Commas part the pieces, but not the one inside 1,280 or 12,50.
const split = (s) => s.split(/\s*(?:[;\n]+|:\s+|,(?!\d)|,(?=\d{1,2}\s+\p{L})|\.\s+(?=\p{L}))\s*/u).flatMap((part) => { const bits = part.split(/\s+(?:and|plus|then)\s+/i); return bits.length > 1 && bits.every((b) => lineFrom(b)) ? bits : [part]; }).map(tidy).filter(Boolean);

// clients: names already known; items: saved items with their price. Gives
// { to, lines:[{ description, quantity, rate, unit }], tax: { name, rate } | null, discount (percent), days (to pay) | null }
export function readLine(typed, { clients = [], items = [] } = {}) {
  const out = { to: '', lines: [], tax: null, discount: 0, days: null }, names = [...clients].filter((c) => c.trim()).sort((a, b) => b.length - a.length);
  const lead = (s) => { const low = s.toLowerCase(); return names.find((n) => low === n.toLowerCase() || low.startsWith(n.toLowerCase()) && !/[\p{L}\p{N}]/u.test(s[n.length])) || names.find((n) => low === n.toLowerCase().split(/\s+/).slice(0, 2).join(' ') && n.includes(' ')); };
  let text = String(typed || '').slice(0, 2000).replace(/^\s*(?:please\s+)?(?:(?:make|create|write|new|send|an?)\s+)*(?:invoice|bill)\b\s*(?:to|for)?\s*/i, '');
  text = text.replace(/^\s*(?:to|for)\s+/i, '');
  const known = lead(text);
  if (known) { out.to = known; const full = text.toLowerCase().startsWith(known.toLowerCase()); text = text.slice(full ? known.length : text.length).replace(/^\s*(?:for|,|:)\s*/i, ''); }
  for (const piece of split(text)) {
    let m;
    if (m = re('(?:due\\s+)?(?:in|within|net|pay(?:able)?\\s+(?:in|within))\\s+(\\d{1,3})\\s*(?:days?)?').exec(piece)) { out.days = Number(m[1]); continue; }
    if (/^due\s+(?:now|today|on receipt)$/i.test(piece)) { out.days = 0; continue; }
    if (m = re('(?:(\\d{1,2}(?:[.,]\\d+)?)\\s*%\\s*(?:off|discount)|(?:discount|less)\\s*(?:of\\s*)?(\\d{1,2}(?:[.,]\\d+)?)\\s*%)').exec(piece)) { out.discount = typedNumber(m[1] || m[2]) || 0; continue; }
    if (m = re('(?:(?:plus|with|add)\\s+)?(?:(\\d{1,2}(?:[.,]\\d+)?)\\s*%\\s*(sales tax|tax|vat|gst|hst)|(sales tax|tax|vat|gst|hst)\\s*(?:of\\s*|at\\s*)?(\\d{1,2}(?:[.,]\\d+)?)\\s*%)').exec(piece)) { const name = m[2] || m[3]; out.tax = { name: /tax/i.test(name) ? upper(name.toLowerCase()) : name.toUpperCase(), rate: typedNumber(m[1] || m[4]) || 0 }; continue; }
    const line = lineFrom(piece), item = !line && items.find((i) => i.description.trim().toLowerCase() === piece.toLowerCase());
    if (item) { out.lines.push({ description: item.description, quantity: 1, rate: item.rate, unit: item.unit || '' }); continue; }
    if (line) { out.lines.push(line); continue; }
    // "Garden tidy 180 for Lucy": who it is for can come last.
    const last = /^(.+?)\s+for\s+([^\d].*)$/i.exec(piece), sum = last && lineFrom(last[1]);
    if (sum && !out.to) { out.lines.push(sum); out.to = lead(last[2]) || tidy(last[2]); continue; }
    if (!out.to && !out.lines.length) out.to = lead(piece) || tidy(piece).replace(/^(?:to|for)\s+/i, ''); else if (!out.to && /^(?:to|for)\s+/i.test(piece)) out.to = tidy(piece.replace(/^(?:to|for)\s+/i, '')); else out.lines.push({ description: upper(piece), quantity: 1, rate: 0, unit: '' });
  }
  return out;
}
