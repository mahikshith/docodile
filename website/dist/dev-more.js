// A second set of small text and developer helpers: passwords, colours, cron
// lines, file permissions, number bases, data sizes, SQL and JSON tidying,
// filler text and HTML entities. Pure functions; the pages are in dev-more-ui.js.

// ---------- Passwords ----------
const SETS = { lower: 'abcdefghijklmnopqrstuvwxyz', upper: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', digits: '0123456789', symbols: '!@#$%^&*()-_=+[]{};:,.?/' };
const LOOKALIKE = /[Il1O0o|]/g;
// A fair pick from 0..max-1 (no modulo bias).
export function randomBelow(max, random = (n) => crypto.getRandomValues(new Uint32Array(n))) {
  const limit = Math.floor(0x100000000 / max) * max;
  for (;;) { const [value] = random(1); if (value < limit) return value % max; }
}
export function password({ length = 20, lower = true, upper = true, digits = true, symbols = true, noLookalikes = false } = {}, random) {
  const sets = Object.entries({ lower, upper, digits, symbols }).filter(([, on]) => on).map(([name]) => noLookalikes ? SETS[name].replace(LOOKALIKE, '') : SETS[name]);
  if (!sets.length) throw new Error('Tick at least one kind of character.');
  const size = Math.max(sets.length, Math.min(256, Math.floor(length) || 0));
  const all = sets.join('');
  // One from each chosen kind, the rest from all of them, then shuffled.
  const chars = sets.map((set) => set[randomBelow(set.length, random)]);
  while (chars.length < size) chars.push(all[randomBelow(all.length, random)]);
  for (let i = chars.length - 1; i > 0; i--) { const j = randomBelow(i + 1, random); [chars[i], chars[j]] = [chars[j], chars[i]]; }
  return { text: chars.join(''), bits: Math.round(size * Math.log2(all.length)) };
}
export const strength = (bits) => bits < 50 ? 'Weak' : bits < 80 ? 'Fine' : bits < 110 ? 'Strong' : 'Very strong';

// ---------- Colours ----------
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const round = (v, places = 0) => { const k = 10 ** places; return Math.round(v * k) / k; };
function hslToRgb(h, s, l) {
  s /= 100; l /= 100;
  const k = (n) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [f(0), f(8), f(4)].map((v) => Math.round(v * 255));
}
// Reads #rgb, #rrggbb, #rrggbbaa, rgb(), hsl() and bare "255, 0, 0".
export function readColour(input) {
  const text = String(input).trim().toLowerCase();
  let m = /^#?([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/.exec(text);
  if (m) {
    let hex = m[1];
    if (hex.length <= 4) hex = [...hex].map((c) => c + c).join('');
    const n = [0, 2, 4, 6].map((i) => parseInt(hex.slice(i, i + 2), 16));
    return { r: n[0], g: n[1], b: n[2], a: hex.length === 8 ? round(n[3] / 255, 2) : 1 };
  }
  m = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:[\s,/]+([\d.]+%?))?\s*\)$/.exec(text) || /^([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)$/.exec(text);
  if (m) {
    const [r, g, b] = m.slice(1, 4).map(Number);
    if ([r, g, b].some((v) => v > 255)) return null;
    const a = m[4] === undefined ? 1 : m[4].endsWith('%') ? parseFloat(m[4]) / 100 : Number(m[4]);
    return { r: Math.round(r), g: Math.round(g), b: Math.round(b), a: clamp(a, 0, 1) };
  }
  m = /^hsla?\(\s*([\d.]+)(?:deg)?[\s,]+([\d.]+)%[\s,]+([\d.]+)%(?:[\s,/]+([\d.]+%?))?\s*\)$/.exec(text);
  if (m) {
    const [r, g, b] = hslToRgb(Number(m[1]) % 360, clamp(Number(m[2]), 0, 100), clamp(Number(m[3]), 0, 100));
    const a = m[4] === undefined ? 1 : m[4].endsWith('%') ? parseFloat(m[4]) / 100 : Number(m[4]);
    return { r, g, b, a: clamp(a, 0, 1) };
  }
  return null;
}
const luminance = ({ r, g, b }) => [r, g, b].map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
export function contrast(one, two) { const a = luminance(one), b = luminance(two); return round((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05), 2); }
export function colourForms(colour) {
  const { r, g, b, a = 1 } = colour;
  const hex2 = (v) => v.toString(16).padStart(2, '0');
  const max = Math.max(r, g, b) / 255, min = Math.min(r, g, b) / 255, d = max - min;
  let h = 0;
  if (d) h = max === r / 255 ? ((g - b) / 255 / d) % 6 : max === g / 255 ? (b - r) / 255 / d + 2 : (r - g) / 255 / d + 4;
  h = Math.round((h * 60 + 360) % 360);
  const l = (max + min) / 2, s = d ? d / (1 - Math.abs(2 * l - 1)) : 0, sv = max ? d / max : 0;
  const k = 1 - max, cmyk = k === 1 ? [0, 0, 0, 100] : [(1 - r / 255 - k) / (1 - k), (1 - g / 255 - k) / (1 - k), (1 - b / 255 - k) / (1 - k), k].map((v) => Math.round(v * 100));
  const alpha = a < 1;
  return {
    hex: '#' + hex2(r) + hex2(g) + hex2(b) + (alpha ? hex2(Math.round(a * 255)) : ''),
    rgb: alpha ? `rgb(${r} ${g} ${b} / ${a})` : `rgb(${r}, ${g}, ${b})`,
    hsl: alpha ? `hsl(${h} ${Math.round(s * 100)}% ${Math.round(l * 100)}% / ${a})` : `hsl(${h}, ${Math.round(s * 100)}%, ${Math.round(l * 100)}%)`,
    hsv: `hsv(${h}, ${Math.round(sv * 100)}%, ${Math.round(max * 100)}%)`,
    cmyk: `cmyk(${cmyk.map((v) => v + '%').join(', ')})`,
    onWhite: contrast(colour, { r: 255, g: 255, b: 255 }), onBlack: contrast(colour, { r: 0, g: 0, b: 0 }),
  };
}

// ---------- Cron ----------
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const FIELD = [{ name: 'minute', min: 0, max: 59 }, { name: 'hour', min: 0, max: 23 }, { name: 'day of the month', min: 1, max: 31 }, { name: 'month', min: 1, max: 12, names: ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'] }, { name: 'day of the week', min: 0, max: 7, names: ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] }];
const SHORTCUT = { '@yearly': '0 0 1 1 *', '@annually': '0 0 1 1 *', '@monthly': '0 0 1 * *', '@weekly': '0 0 * * 0', '@daily': '0 0 * * *', '@midnight': '0 0 * * *', '@hourly': '0 * * * *' };
function cronField(text, field) {
  const value = (word) => {
    const named = field.names?.indexOf(word.toLowerCase());
    const n = named >= 0 ? named + (field.min === 1 ? 1 : 0) : /^\d+$/.test(word) ? Number(word) : NaN;
    if (Number.isNaN(n) || n < field.min || n > field.max) throw new Error('“' + word + '” isn’t a valid ' + field.name + ' (' + field.min + ' to ' + field.max + ').');
    return n;
  };
  const set = new Set();
  for (const part of text.split(',')) {
    const [range, stepText] = part.split('/');
    const step = stepText === undefined ? 1 : Number(stepText);
    if (!Number.isInteger(step) || step < 1) throw new Error('“' + part + '” has a step that isn’t a whole number.');
    let from, to;
    if (range === '*' || range === '?') { from = field.min; to = field.name === 'day of the week' ? 6 : field.max; }
    else if (range.includes('-')) { const [a, b] = range.split('-'); from = value(a); to = value(b); if (to < from) throw new Error('“' + range + '” runs backwards.'); }
    else { from = value(range); to = stepText === undefined ? from : field.max; }
    for (let v = from; v <= to; v += step) set.add(field.name === 'day of the week' && v === 7 ? 0 : v);
  }
  return { values: [...set].sort((a, b) => a - b), any: text === '*' || text === '?' };
}
export function parseCron(line) {
  const text = SHORTCUT[String(line).trim().toLowerCase()] || String(line).trim();
  const parts = text.split(/\s+/);
  if (parts.length !== 5) throw new Error('A cron line has five parts: minute, hour, day, month, weekday. This has ' + (text ? parts.length : 0) + '.');
  return parts.map((part, i) => ({ text: part, ...cronField(part, FIELD[i]) }));
}
const list = (items) => items.length < 2 ? items.join('') : items.slice(0, -1).join(', ') + ' and ' + items[items.length - 1];
const two = (n) => String(n).padStart(2, '0');
const ordinal = (n) => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
function spread(field, label, name = String) {
  const step = /^\*\/(\d+)$/.exec(field.text);
  if (step) return 'every ' + (step[1] === '1' ? '' : ordinal(Number(step[1])) + ' ') + label;
  const range = /^(\w+)-(\w+)$/.exec(field.text);
  if (range) return name(field.values[0]) + ' to ' + name(field.values[field.values.length - 1]);
  return list(field.values.slice(0, 12).map(name)) + (field.values.length > 12 ? '…' : '');
}
export function explainCron(line) {
  const [minute, hour, day, month, weekday] = parseCron(line);
  let when;
  if (minute.values.length === 1 && hour.values.length === 1) when = 'At ' + two(hour.values[0]) + ':' + two(minute.values[0]);
  else if (minute.any && hour.any) when = 'Every minute';
  else if (hour.any) when = minute.values.length === 1 ? 'Every hour at ' + minute.values[0] + ' minutes past' : (/^\*\//.test(minute.text) ? 'Every ' + minute.text.slice(2) + ' minutes' : 'At minutes ' + spread(minute, 'minute') + ' of every hour');
  else {
    const minutes = minute.any ? 'Every minute' : /^\*\//.test(minute.text) ? 'Every ' + minute.text.slice(2) + ' minutes' : minute.values.length === 1 ? 'At ' + minute.values[0] + ' minutes past' : 'At minutes ' + spread(minute, 'minute');
    const hours = /^\*\//.test(hour.text) ? 'every ' + hour.text.slice(2) + ' hours' : /-/.test(hour.text) && !hour.text.includes(',') ? 'from ' + two(hour.values[0]) + ':00 to ' + two(hour.values[hour.values.length - 1]) + ':59' : 'during hours ' + list(hour.values.map((h) => two(h) + ':00'));
    when = minutes + (minute.values.length === 1 && !minute.any ? ' the hour, ' : ', ') + hours;
  }
  const bits = [when];
  if (!day.any && !weekday.any) bits.push('on the ' + spread(day, 'day', ordinal) + ' of the month or on ' + spread(weekday, 'weekday', (d) => DAYS[d]));
  else if (!day.any) bits.push(/^\*\//.test(day.text) ? 'every ' + day.text.slice(2) + ' days' : 'on the ' + spread(day, 'day', ordinal) + ' of the month');
  else if (!weekday.any) bits.push(weekday.text === '1-5' ? 'Monday to Friday' : 'on ' + spread(weekday, 'weekday', (d) => DAYS[d]));
  else bits.push('every day');
  if (!month.any) bits.push('in ' + spread(month, 'month', (m) => MONTHS[m - 1]));
  return bits.join(', ') + '.';
}
// The next few times the line fires, in the given zone-less local time.
export function nextRuns(line, from = new Date(), count = 5) {
  const [minute, hour, day, month, weekday] = parseCron(line);
  const has = (field, v) => field.values.includes(v);
  const out = [], at = new Date(from.getTime());
  at.setSeconds(0, 0); at.setMinutes(at.getMinutes() + 1);
  for (let guard = 0; out.length < count && guard < 600000; guard++) {
    const dayOk = day.any && weekday.any ? true : day.any ? has(weekday, at.getDay()) : weekday.any ? has(day, at.getDate()) : has(day, at.getDate()) || has(weekday, at.getDay());
    if (!has(month, at.getMonth() + 1)) { at.setMonth(at.getMonth() + 1, 1); at.setHours(0, 0, 0, 0); continue; }
    if (!dayOk) { at.setDate(at.getDate() + 1); at.setHours(0, 0, 0, 0); continue; }
    if (!has(hour, at.getHours())) { at.setHours(at.getHours() + 1, 0, 0, 0); continue; }
    if (has(minute, at.getMinutes())) out.push(new Date(at.getTime()));
    at.setMinutes(at.getMinutes() + 1);
  }
  return out;
}

// ---------- File permissions ----------
export function readMode(input) {
  const text = String(input).trim();
  if (/^[0-7]{3,4}$/.test(text)) return parseInt(text.slice(-3), 8) | (text.length === 4 ? parseInt(text[0], 8) << 9 : 0);
  const m = /^[-dl]?([r-][w-][xsS-])([r-][w-][xsS-])([r-][w-][xtT-])$/.exec(text);
  if (!m) return null;
  let mode = 0;
  m.slice(1).forEach((part, i) => {
    const shift = (2 - i) * 3;
    if (part[0] === 'r') mode |= 4 << shift;
    if (part[1] === 'w') mode |= 2 << shift;
    if ('xst'.includes(part[2])) mode |= 1 << shift;
    if ('sStT'.includes(part[2])) mode |= (i === 0 ? 4 : i === 1 ? 2 : 1) << 9;
  });
  return mode;
}
export function modeForms(mode) {
  const special = mode >> 9, bits = mode & 0o777;
  const part = (v, flag, on, off) => (v & 4 ? 'r' : '-') + (v & 2 ? 'w' : '-') + (flag ? (v & 1 ? on : off) : v & 1 ? 'x' : '-');
  const symbolic = part(bits >> 6, special & 4, 's', 'S') + part((bits >> 3) & 7, special & 2, 's', 'S') + part(bits & 7, special & 1, 't', 'T');
  const octal = (special ? String(special) : '') + bits.toString(8).padStart(3, '0');
  const can = (v) => [v & 4 && 'read', v & 2 && 'change', v & 1 && 'run'].filter(Boolean);
  const say = (who, v) => who + ' can ' + (can(v).length ? list(can(v)) + ' it' : 'do nothing with it');
  return { octal, symbolic, command: 'chmod ' + octal + ' file', plain: [say('The owner', bits >> 6), say('The group', (bits >> 3) & 7), say('Everyone else', bits & 7)] };
}

// ---------- Number bases ----------
const BASES = { binary: 2, octal: 8, decimal: 10, hex: 16 };
export function readNumber(input, base) {
  let text = String(input).trim().replace(/[\s_,]/g, '').toLowerCase();
  const negative = text.startsWith('-');
  if (negative) text = text.slice(1);
  const prefix = { '0x': 16, '0b': 2, '0o': 8 }[text.slice(0, 2)];
  if (prefix) { base = prefix; text = text.slice(2); }
  const digits = '0123456789abcdefghijklmnopqrstuvwxyz'.slice(0, base);
  if (!text || [...text].some((c) => !digits.includes(c))) return null;
  let value = 0n;
  for (const c of text) value = value * BigInt(base) + BigInt(digits.indexOf(c));
  return negative ? -value : value;
}
export function numberForms(value) {
  const out = {};
  for (const [name, base] of Object.entries(BASES)) out[name] = value.toString(base);
  out.hex = out.hex.toUpperCase().replace(/^-?/, (sign) => sign);
  out.grouped = value.toString(2).replace(/^-/, '').padStart(Math.ceil(value.toString(2).replace(/^-/, '').length / 8) * 8, '0').replace(/(.{8})(?=.)/g, '$1 ');
  return out;
}

// ---------- Data sizes ----------
const UNITS = { b: 1, kb: 1e3, mb: 1e6, gb: 1e9, tb: 1e12, pb: 1e15, kib: 1024, mib: 1024 ** 2, gib: 1024 ** 3, tib: 1024 ** 4, pib: 1024 ** 5, bit: 1 / 8, kbit: 125, mbit: 125000, gbit: 125e6 };
export function readSize(input) {
  const m = /^([\d.,]+)\s*([a-z]*)$/i.exec(String(input).trim());
  if (!m) return null;
  const amount = Number(m[1].replace(/,/g, ''));
  let unit = m[2].toLowerCase() || 'b';
  if (unit === 'bytes' || unit === 'byte') unit = 'b';
  if (unit === 'k' || unit === 'm' || unit === 'g' || unit === 't') unit += 'b';
  if (unit === 'bits') unit = 'bit';
  if (Number.isNaN(amount) || !Object.hasOwn(UNITS, unit)) return null;
  return amount * UNITS[unit];
}
const tidy = (n) => n >= 100 ? String(Math.round(n)) : n >= 10 ? String(round(n, 1)) : String(round(n, 2));
export function sizeForms(bytes) {
  const show = (unit) => tidy(bytes / UNITS[unit]);
  const time = (bitsPerSecond) => { const s = bytes * 8 / bitsPerSecond; return s < 1 ? 'under a second' : s < 90 ? Math.round(s) + ' seconds' : s < 5400 ? Math.round(s / 60) + ' minutes' : round(s / 3600, 1) + ' hours'; };
  return {
    decimal: [['Bytes', Math.round(bytes).toLocaleString('en-US')], ['KB', show('kb')], ['MB', show('mb')], ['GB', show('gb')], ['TB', show('tb')]],
    binary: [['KiB', show('kib')], ['MiB', show('mib')], ['GiB', show('gib')], ['TiB', show('tib')]],
    bits: [['Bits', Math.round(bytes * 8).toLocaleString('en-US')], ['Megabits', show('mbit')]],
    transfer: [['On 10 Mbps', time(10e6)], ['On 100 Mbps', time(100e6)], ['On 1 Gbps', time(1e9)]],
  };
}

// ---------- SQL ----------
const CLAUSES = ['select', 'from', 'where', 'group by', 'order by', 'having', 'limit', 'offset', 'union all', 'union', 'insert into', 'values', 'update', 'set', 'delete from', 'left join', 'right join', 'inner join', 'full join', 'cross join', 'left outer join', 'right outer join', 'full outer join', 'join', 'on', 'returning', 'with', 'create table', 'alter table', 'drop table'];
const WORDS = new Set(['select', 'from', 'where', 'group', 'by', 'order', 'having', 'limit', 'offset', 'union', 'all', 'insert', 'into', 'values', 'update', 'set', 'delete', 'left', 'right', 'inner', 'full', 'outer', 'cross', 'join', 'on', 'and', 'or', 'not', 'in', 'is', 'null', 'as', 'distinct', 'case', 'when', 'then', 'else', 'end', 'like', 'between', 'exists', 'asc', 'desc', 'returning', 'with', 'create', 'table', 'alter', 'drop', 'primary', 'key', 'foreign', 'references', 'default', 'true', 'false', 'count', 'sum', 'avg', 'min', 'max', 'coalesce', 'cast', 'over', 'partition', 'using', 'if', 'index', 'view', 'add', 'column', 'constraint', 'unique', 'check']);
export function sqlTokens(sql) {
  const tokens = [], re = /(--[^\n]*|\/\*[\s\S]*?\*\/)|('(?:[^']|'')*'|"(?:[^"]|"")*"|`[^`]*`|\[[^\]]*\])|([A-Za-z_][\w$]*)|(\d+(?:\.\d+)?)|(<>|<=|>=|!=|\|\||::|[-+*/%=<>(),;.])|(\s+)|(.)/g;
  let m;
  while ((m = re.exec(sql))) {
    if (m[6]) continue;
    tokens.push(m[1] ? { t: 'comment', v: m[1] } : m[2] ? { t: 'string', v: m[2] } : m[3] ? { t: 'word', v: m[3] } : m[4] ? { t: 'number', v: m[4] } : { t: 'op', v: m[5] || m[7] });
  }
  return tokens;
}
export function formatSql(sql, { upper = true, indent = '  ' } = {}) {
  const tokens = sqlTokens(sql);
  const lines = [], parens = [];
  let line = '', depth = 0, clause = '', between = false;
  const inline = () => parens.length && parens[parens.length - 1] === 'inline';
  const push = () => { if (line.trim()) lines.push(indent.repeat(depth) + line.trimEnd()); line = ''; };
  const lower = (i) => tokens[i]?.t === 'word' ? tokens[i].v.toLowerCase() : '';
  const glue = () => { line = line.trimEnd(); };
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    if (token.t === 'comment') { push(); lines.push(indent.repeat(depth) + token.v.trim()); continue; }
    if (token.t === 'word') {
      const word = token.v.toLowerCase();
      // The longest clause that starts here ("left outer join" before "left").
      const three = [word, lower(i + 1), lower(i + 2)].join(' '), pair = [word, lower(i + 1)].join(' ');
      let found = CLAUSES.includes(three) ? three : CLAUSES.includes(pair) ? pair : CLAUSES.includes(word) ? word : '';
      if (found === 'set' && clause !== 'update') found = '';
      if (found === 'on' && !/join/.test(clause)) found = '';
      if (found === 'values' && clause !== 'insert into') found = '';
      if (found && !inline()) {
        push();
        const count = found.split(' ').length;
        line = (found === 'on' ? indent : '') + (upper ? found.toUpperCase() : tokens.slice(i, i + count).map((t) => t.v).join(' ')) + ' ';
        i += count - 1; if (found !== 'on') clause = found; between = false;
        continue;
      }
      if ((word === 'and' || word === 'or') && !inline()) {
        if (word === 'and' && between) between = false;
        else { push(); line = indent + (upper ? word.toUpperCase() : token.v) + ' '; continue; }
      }
      if (word === 'between') between = true;
      line += (upper && WORDS.has(word) ? token.v.toUpperCase() : token.v) + ' ';
      continue;
    }
    if (token.v === ',') {
      glue(); line += ',';
      if (inline()) line += ' '; else { push(); line = indent; }
      continue;
    }
    if (token.v === '(') {
      const block = lower(i + 1) === 'select' || lower(i + 1) === 'with';
      // A function call hugs its bracket: count(, coalesce(. Keywords don't: IN (, AS (.
      const before = /([A-Za-z_][\w$]*) $/.exec(line);
      if (before && !CLAUSES.includes(before[1].toLowerCase()) && !['in', 'and', 'or', 'as', 'not', 'exists', 'then', 'else', 'when', 'over', 'using', 'by', 'key', 'references', 'check', 'unique', 'values', 'from', 'join', 'where', 'select', 'on'].includes(before[1].toLowerCase())) glue();
      line += '(';
      if (block) { parens.push('block'); push(); depth++; } else parens.push('inline');
      continue;
    }
    if (token.v === ')') {
      const kind = parens.pop();
      if (kind === 'block') { push(); depth = Math.max(0, depth - 1); line = ') '; clause = ''; } else { glue(); line += ') '; }
      continue;
    }
    if (token.v === ';') { glue(); line += ';'; push(); lines.push(''); clause = ''; continue; }
    if (token.v === '.' || token.v === '::') { glue(); line += token.v; continue; }
    if (/[.:]$/.test(line.trimEnd()) && (token.t === 'number' || token.t === 'string' || token.v === '*')) { line += token.v + ' '; continue; }
    line += token.v + ' ';
  }
  push();
  return lines.join('\n').replace(/\n{3,}/g, '\n\n').replace(/[ \t]+$/gm, '').replace(/\(\s+\)/g, '()').trim();
}

// ---------- JSON ----------
// Finds the first mistake in broken JSON and says what it is in plain words.
// Browsers word their own errors differently and often leave out the place.
function jsonMistake(text) {
  let i = 0;
  const fail = (message, at = i) => { throw { at, message }; };
  const space = () => { while (i < text.length && ' \t\n\r'.includes(text[i])) i++; };
  const string = () => {
    const start = i; i++;
    for (; i < text.length; i++) {
      const ch = text[i];
      if (ch === '"') { i++; return; }
      if (ch === '\n') fail('This text is missing its closing quote.', start);
      if (ch === '\\') { i++; if (!'"\\/bfnrtu'.includes(text[i] ?? '')) fail('“\\' + (text[i] ?? '') + '” isn’t a valid escape.'); }
    }
    fail('This text is missing its closing quote.', start);
  };
  const value = () => {
    space();
    const ch = text[i];
    if (ch === undefined) fail('The JSON stops before it’s finished.');
    if (ch === '{') {
      i++; space();
      if (text[i] === '}') { i++; return; }
      for (;;) {
        space();
        if (text[i] === '}') fail('There’s a comma with nothing after it.');
        if (text[i] === '\'') fail('Keys and text need double quotes, not single ones.');
        if (text[i] !== '"') fail(text[i] === undefined ? 'The JSON stops before it’s finished. A } is missing.' : 'Keys need double quotes around them.');
        string(); space();
        if (text[i] !== ':') fail('A colon is missing after this key.');
        i++; value(); space();
        if (text[i] === ',') { i++; continue; }
        if (text[i] === '}') { i++; return; }
        fail(text[i] === undefined ? 'The JSON stops before it’s finished. A } is missing.' : 'A comma is missing between two items.');
      }
    }
    if (ch === '[') {
      i++; space();
      if (text[i] === ']') { i++; return; }
      for (;;) {
        space();
        if (text[i] === ']') fail('There’s a comma with nothing after it.');
        value(); space();
        if (text[i] === ',') { i++; continue; }
        if (text[i] === ']') { i++; return; }
        fail(text[i] === undefined ? 'The JSON stops before it’s finished. A ] is missing.' : 'A comma is missing between two items.');
      }
    }
    if (ch === '"') return string();
    if (ch === '\'') fail('Keys and text need double quotes, not single ones.');
    const word = /^(true|false|null|-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?)/.exec(text.slice(i, i + 400));
    if (!word) fail(/^[A-Za-z]/.test(ch) ? 'This word isn’t JSON. Text needs double quotes.' : ch === '}' || ch === ']' || ch === ',' ? 'A value is missing here.' : 'This character doesn’t belong here.');
    i += word[0].length;
  };
  try { value(); space(); if (i < text.length) fail('There’s extra text after the JSON ends.'); }
  catch (found) { if (found && typeof found.at === 'number') return found; throw found; }
  return { at: 0, message: 'This isn’t valid JSON.' };
}

// Returns { ok, text } or { ok: false, message, line, column }.
export function tidyJson(source, { spaces = 2, sort = false, minify = false } = {}) {
  let value;
  try { value = JSON.parse(source); }
  catch {
    const { at, message } = jsonMistake(source);
    const before = source.slice(0, at);
    return { ok: false, message, line: before.split('\n').length, column: at - before.lastIndexOf('\n') };
  }
  const sorted = (v) => Array.isArray(v) ? v.map(sorted) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sorted(v[k])])) : v;
  if (sort) value = sorted(value);
  const count = (v) => Array.isArray(v) ? v.reduce((n, x) => n + count(x), 0) : v && typeof v === 'object' ? Object.values(v).reduce((n, x) => n + 1 + count(x), 0) : 0;
  return { ok: true, text: minify ? JSON.stringify(value) : JSON.stringify(value, null, spaces), kind: Array.isArray(value) ? 'list of ' + value.length : value && typeof value === 'object' ? 'object with ' + Object.keys(value).length + ' keys' : typeof value, keys: count(value) };
}

// ---------- Filler text ----------
const LOREM = 'lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et dolore magna aliqua enim ad minim veniam quis nostrud exercitation ullamco laboris nisi aliquip ex ea commodo consequat duis aute irure in reprehenderit voluptate velit esse cillum fugiat nulla pariatur excepteur sint occaecat cupidatat non proident sunt culpa qui officia deserunt mollit anim id est laborum'.split(' ');
export function filler({ paragraphs = 3, sentences = 5, classic = true } = {}, random = Math.random) {
  const pick = () => LOREM[Math.floor(random() * LOREM.length)];
  const sentence = () => { const n = 6 + Math.floor(random() * 9); const words = Array.from({ length: n }, pick); if (n > 9) words[3 + Math.floor(random() * 3)] += ','; const text = words.join(' '); return text[0].toUpperCase() + text.slice(1) + '.'; };
  const out = [];
  for (let p = 0; p < Math.max(1, Math.min(50, paragraphs)); p++) out.push(Array.from({ length: Math.max(1, Math.min(20, sentences)) }, sentence).join(' '));
  if (classic) out[0] = 'Lorem ipsum dolor sit amet, consectetur adipiscing elit. ' + out[0].split('. ').slice(1).join('. ');
  return out.join('\n\n');
}

// ---------- HTML entities ----------
const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: '\'', nbsp: ' ', copy: '©', reg: '®', trade: '™', hellip: '…', mdash: '—', ndash: '–', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', euro: '€', pound: '£', yen: '¥', cent: '¢', deg: '°', times: '×', divide: '÷', middot: '·', bull: '•', laquo: '«', raquo: '»', para: '¶', sect: '§', larr: '←', rarr: '→', uarr: '↑', darr: '↓', hearts: '♥', check: '✓' };
export function encodeEntities(text, { all = false } = {}) {
  return Array.from(String(text)).map((ch) => {
    if (ch === '&') return '&amp;'; if (ch === '<') return '&lt;'; if (ch === '>') return '&gt;'; if (ch === '"') return '&quot;'; if (ch === '\'') return '&#39;';
    return all && ch.codePointAt(0) > 126 ? '&#' + ch.codePointAt(0) + ';' : ch;
  }).join('');
}
export function decodeEntities(text) {
  return String(text).replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]*);/gi, (whole, body) => {
    if (body[0] === '#') { const code = body[1].toLowerCase() === 'x' ? parseInt(body.slice(2), 16) : Number(body.slice(1)); return code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff) ? String.fromCodePoint(code) : whole; }
    return Object.hasOwn(NAMED, body) ? NAMED[body] : whole;
  });
}
