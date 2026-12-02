// A small calculator for spreadsheet formulas. Excel saves each formula's
// last result next to it, and that result is what we read. Files written by
// scripts (Python, R, exports from web apps) often carry the formula with no
// result at all, so a cell that says =B2*C2 would come out empty. This works
// out the everyday ones: + - * / ^, brackets, percent, cell and range
// references on the same sheet, and SUM, AVERAGE, MIN, MAX, COUNT, PRODUCT,
// ROUND and ABS. Anything else throws, and the caller shows the formula text.

const FUNCTIONS = {
  SUM: (v) => v.reduce((a, b) => a + b, 0),
  AVERAGE: (v) => { if (!v.length) throw new Error('empty'); return v.reduce((a, b) => a + b, 0) / v.length; },
  MIN: (v) => v.length ? Math.min(...v) : 0,
  MAX: (v) => v.length ? Math.max(...v) : 0,
  COUNT: (v) => v.length,
  PRODUCT: (v) => v.reduce((a, b) => a * b, 1),
  ROUND: (v, args) => { const p = 10 ** (args[1] ?? 0); return Math.round((args[0] + Number.EPSILON) * p) / p; },
  ABS: (v, args) => Math.abs(args[0]),
};

const column = (letters) => [...letters].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1;
const TOKEN = /\s*(\$?[A-Z]{1,3}\$?\d{1,7}(?::\$?[A-Z]{1,3}\$?\d{1,7})?|[A-Z][A-Z0-9.]*(?=\()|\d+(?:\.\d+)?(?:E[+-]?\d+)?|\.\d+|[-+*/^(),%])/gy;

// get(col, row) gives the value of another cell: a number, '' or text.
export function evalFormula(formula, get) {
  const text = String(formula).replace(/^=/, '').toUpperCase();
  const tokens = [];
  TOKEN.lastIndex = 0;
  let at = 0;
  for (let m; at < text.length && (m = TOKEN.exec(text));) { tokens.push(m[1]); at = TOKEN.lastIndex; }
  if (text.slice(at).trim()) throw new Error('unsupported');
  let i = 0;
  const peek = () => tokens[i], take = () => tokens[i++];
  const number = (value) => { if (value === '' || value === undefined || value === null) return 0; const n = Number(value); if (!Number.isFinite(n)) throw new Error('text'); return n; };
  const cell = (ref) => { const m = /^\$?([A-Z]+)\$?(\d+)$/.exec(ref); return [column(m[1]), Number(m[2]) - 1]; };
  // A range gives only its numbers, the way SUM skips text and blanks.
  const range = (ref) => {
    const [a, b] = ref.split(':').map(cell), out = [];
    if ((Math.abs(b[0] - a[0]) + 1) * (Math.abs(b[1] - a[1]) + 1) > 200_000) throw new Error('too big');
    for (let r = Math.min(a[1], b[1]); r <= Math.max(a[1], b[1]); r++) for (let c = Math.min(a[0], b[0]); c <= Math.max(a[0], b[0]); c++) {
      const value = get(c, r);
      if (value !== '' && value !== undefined && value !== null && Number.isFinite(Number(value))) out.push(Number(value));
    }
    return out;
  };
  const primary = () => {
    const t = take();
    if (t === undefined) throw new Error('unsupported');
    if (t === '(') { const v = sum(); if (take() !== ')') throw new Error('unsupported'); return v; }
    if (t === '-') return -primary();
    if (t === '+') return primary();
    if (/^[\d.]/.test(t)) return Number(t);
    if (peek() === '(' && /^[A-Z]/.test(t)) {
      const fn = FUNCTIONS[t];
      if (!fn) throw new Error('unsupported');
      take();
      const values = [], args = [];
      while (peek() !== ')') {
        if (peek() === undefined) throw new Error('unsupported');
        if (/:/.test(peek())) values.push(...range(take()));
        else { const v = sum(); values.push(v); args.push(v); }
        if (peek() === ',') take();
      }
      take();
      return fn(values, args);
    }
    if (t.includes(':')) throw new Error('unsupported');
    if (/^\$?[A-Z]+\$?\d+$/.test(t)) return number(get(...cell(t)));
    throw new Error('unsupported');
  };
  const percent = () => { let v = primary(); while (peek() === '%') { take(); v /= 100; } return v; };
  const power = () => { const base = percent(); return peek() === '^' ? (take(), base ** power()) : base; };
  const product = () => { let v = power(); while (peek() === '*' || peek() === '/') { const op = take(), right = power(); if (op === '/' && right === 0) throw new Error('divide'); v = op === '*' ? v * right : v / right; } return v; };
  function sum() { let v = product(); while (peek() === '+' || peek() === '-') v = take() === '+' ? v + product() : v - product(); return v; }
  const result = sum();
  if (i < tokens.length || !Number.isFinite(result)) throw new Error('unsupported');
  // Shed binary noise: 0.1 + 0.2 reads 0.3.
  return Number(result.toPrecision(12));
}

// Fill in formulas that were saved without a result. `rows` is the sheet's
// values; `pending` is [{ row, col, formula }]. A formula we can't work out
// is shown as its own text, so nothing goes silently blank.
export function fillFormulas(rows, pending) {
  const waiting = new Map(pending.map((p) => [p.row + ':' + p.col, p]));
  const busy = new Set();
  const get = (col, row) => {
    const key = row + ':' + col, p = waiting.get(key);
    if (p) solve(p, key);
    return rows[row]?.[col] ?? '';
  };
  function solve(p, key) {
    if (busy.has(key)) throw new Error('loop');
    busy.add(key);
    let value;
    try { value = String(evalFormula(p.formula, get)); } catch { value = '=' + String(p.formula).replace(/^=/, ''); }
    busy.delete(key); waiting.delete(key);
    (rows[p.row] = rows[p.row] || [])[p.col] = value;
  }
  for (const p of pending) { const key = p.row + ':' + p.col; if (waiting.has(key)) solve(p, key); }
  return rows;
}
