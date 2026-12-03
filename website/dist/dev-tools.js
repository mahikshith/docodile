// The small text and developer tools: Base64, hashes, JWT, IDs, time, URLs,
// letter case, text compare and counts. Plain functions on strings and bytes;
// dev-ui.js draws the pages. Nothing here needs a browser except WebCrypto.

const encoder = new TextEncoder(), decoder = new TextDecoder('utf-8', { fatal: true });

// ---------- Base64 ----------

export function bytesToBase64(bytes, { url = false } = {}) {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  const out = btoa(binary);
  return url ? out.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') : out;
}

// Accepts standard or URL-safe Base64, with or without padding, line breaks
// and a data: prefix.
export function base64ToBytes(text) {
  let clean = String(text).trim().replace(/^data:[^,]*,/, '').replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/');
  if (/[^A-Za-z0-9+/=]/.test(clean)) throw new Error('That isn’t Base64: it has characters Base64 never uses.');
  clean = clean.replace(/=+$/, '');
  if (clean.length % 4 === 1) throw new Error('That Base64 is cut short. Check you copied all of it.');
  clean += '='.repeat((4 - clean.length % 4) % 4);
  const binary = atob(clean), bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export const textToBase64 = (text, options) => bytesToBase64(encoder.encode(text), options);
// Text when the bytes are valid UTF-8, otherwise null (it's a file).
export function bytesToText(bytes) { try { return decoder.decode(bytes); } catch { return null; } }

// What kind of file some bytes are, from their first bytes.
export function sniff(bytes) {
  const b = bytes, starts = (...sig) => sig.every((v, i) => b[i] === v);
  if (starts(0x89, 0x50, 0x4e, 0x47)) return { ext: 'png', type: 'image/png' };
  if (starts(0xff, 0xd8, 0xff)) return { ext: 'jpg', type: 'image/jpeg' };
  if (starts(0x47, 0x49, 0x46, 0x38)) return { ext: 'gif', type: 'image/gif' };
  if (starts(0x25, 0x50, 0x44, 0x46)) return { ext: 'pdf', type: 'application/pdf' };
  if (starts(0x50, 0x4b, 0x03, 0x04)) return { ext: 'zip', type: 'application/zip' };
  if (starts(0x52, 0x49, 0x46, 0x46) && b[8] === 0x57 && b[9] === 0x45) return { ext: 'webp', type: 'image/webp' };
  return { ext: 'bin', type: 'application/octet-stream' };
}

// ---------- Hashes ----------

export const HASHES = ['SHA-256', 'SHA-1', 'SHA-384', 'SHA-512', 'MD5'];
export const hex = (bytes) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');

export async function hash(name, bytes) {
  if (name === 'MD5') return hex(md5(bytes));
  return hex(new Uint8Array(await crypto.subtle.digest(name, bytes)));
}

// MD5 (RFC 1321). Only for checking downloads against a published checksum:
// it is broken for anything security-related.
const S = [7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21];
const K = Array.from({ length: 64 }, (_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 2 ** 32) >>> 0);
export function md5(input) {
  const length = input.length, padded = new Uint8Array(((length + 8) >> 6) * 64 + 64);
  padded.set(input); padded[length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(padded.length - 8, (length * 8) >>> 0, true);
  view.setUint32(padded.length - 4, Math.floor(length / 0x20000000), true);
  let a0 = 0x67452301, b0 = 0xefcdab89, c0 = 0x98badcfe, d0 = 0x10325476;
  const M = new Uint32Array(16);
  for (let off = 0; off < padded.length; off += 64) {
    for (let i = 0; i < 16; i++) M[i] = view.getUint32(off + i * 4, true);
    let A = a0, B = b0, C = c0, D = d0;
    for (let i = 0; i < 64; i++) {
      let F, g;
      if (i < 16) { F = (B & C) | (~B & D); g = i; }
      else if (i < 32) { F = (D & B) | (~D & C); g = (5 * i + 1) % 16; }
      else if (i < 48) { F = B ^ C ^ D; g = (3 * i + 5) % 16; }
      else { F = C ^ (B | ~D); g = (7 * i) % 16; }
      F = (F + A + K[i] + M[g]) >>> 0;
      A = D; D = C; C = B;
      B = (B + ((F << S[i]) | (F >>> (32 - S[i])))) >>> 0;
    }
    a0 = (a0 + A) >>> 0; b0 = (b0 + B) >>> 0; c0 = (c0 + C) >>> 0; d0 = (d0 + D) >>> 0;
  }
  const out = new Uint8Array(16), outView = new DataView(out.buffer);
  [a0, b0, c0, d0].forEach((v, i) => outView.setUint32(i * 4, v, true));
  return out;
}

// ---------- JWT ----------

const TIME_CLAIMS = { exp: 'Expires', iat: 'Issued', nbf: 'Not before', auth_time: 'Signed in' };

export function decodeJwt(token, now = Date.now()) {
  const parts = String(token).trim().replace(/^Bearer\s+/i, '').split('.');
  if (parts.length !== 3) throw new Error('A JWT has three parts separated by dots. This has ' + parts.length + '.');
  const part = (text, name) => {
    const decoded = bytesToText(base64ToBytes(text));
    try { return JSON.parse(decoded); } catch { throw new Error('The ' + name + ' isn’t valid JSON.'); }
  };
  const header = part(parts[0], 'header'), payload = part(parts[1], 'payload');
  const times = Object.entries(TIME_CLAIMS).filter(([key]) => typeof payload[key] === 'number').map(([key, label]) => ({ key, label, date: new Date(payload[key] * 1000).toISOString(), past: payload[key] * 1000 < now }));
  const expired = typeof payload.exp === 'number' && payload.exp * 1000 < now;
  return { header, payload, times, expired, signed: !!parts[2], parts };
}

// HS256/384/512 only: the secret is shared, so it can be checked here.
export async function verifyJwt(token, secret) {
  const { header, parts } = decodeJwt(token);
  const bits = { HS256: 'SHA-256', HS384: 'SHA-384', HS512: 'SHA-512' }[header.alg];
  if (!bits) throw new Error('Only HS256, HS384 and HS512 can be checked with a secret. This token uses ' + header.alg + '.');
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: bits }, false, ['verify']);
  return crypto.subtle.verify('HMAC', key, base64ToBytes(parts[2]), encoder.encode(parts[0] + '.' + parts[1]));
}

// ---------- IDs ----------

const CROCKFORD = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const random = (n) => crypto.getRandomValues(new Uint8Array(n));

export function uuidV4() { return crypto.randomUUID ? crypto.randomUUID() : format(withVersion(random(16), 4)); }

// Time-ordered: the first 48 bits are the time in milliseconds (RFC 9562).
export function uuidV7(now = Date.now()) {
  const bytes = random(16);
  for (let i = 0; i < 6; i++) bytes[i] = Math.floor(now / 2 ** (8 * (5 - i))) & 0xff;
  return format(withVersion(bytes, 7));
}
function withVersion(bytes, version) { bytes[6] = (bytes[6] & 0x0f) | (version << 4); bytes[8] = (bytes[8] & 0x3f) | 0x80; return bytes; }
const format = (b) => hex(b).replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');

export function ulid(now = Date.now()) {
  let time = '', t = now;
  for (let i = 0; i < 10; i++) { time = CROCKFORD[t % 32] + time; t = Math.floor(t / 32); }
  return time + Array.from(random(16), (b) => CROCKFORD[b % 32]).join('');
}

// ---------- Time ----------

// A Unix time in seconds or milliseconds (told apart by size), or any date
// the browser can read. Returns null when it can't tell.
export function readTime(input) {
  const text = String(input).trim();
  if (!text) return null;
  let ms;
  if (/^-?\d+(\.\d+)?$/.test(text)) {
    const n = Number(text);
    ms = Math.abs(n) >= 1e14 ? n / 1000 : Math.abs(n) >= 1e11 ? n : n * 1000; // µs, ms or s
  } else ms = Date.parse(text);
  return Number.isFinite(ms) && Math.abs(ms) < 8.64e15 ? ms : null;
}

export function relative(ms, now = Date.now()) {
  const diff = (ms - now) / 1000, abs = Math.abs(diff);
  const [value, unit] = abs < 60 ? [Math.round(abs), 'second'] : abs < 3600 ? [Math.round(abs / 60), 'minute'] : abs < 86400 ? [Math.round(abs / 3600), 'hour'] : abs < 86400 * 365 ? [Math.round(abs / 86400), 'day'] : [Math.round(abs / 86400 / 365.25), 'year'];
  if (value === 0) return 'now';
  const words = value + ' ' + unit + (value === 1 ? '' : 's');
  return diff < 0 ? words + ' ago' : 'in ' + words;
}

// ---------- URLs ----------

export function parseUrl(text) {
  const url = new URL(String(text).trim());
  return {
    parts: [['Protocol', url.protocol], ['User', url.username], ['Host', url.hostname], ['Port', url.port], ['Path', decodeURIComponent(url.pathname)], ['Query', url.search], ['Fragment', url.hash]].filter(([, v]) => v),
    params: [...url.searchParams.entries()],
  };
}

// ---------- Letter case ----------

// Words from any style: "helloWorld", "hello_world", "Hello World", "HTTPServer".
export function words(text) {
  return String(text).replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2').split(/[^\p{L}\p{N}]+/u).filter(Boolean);
}
const cap = (w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
export function cases(text) {
  const w = words(text), lower = w.map((x) => x.toLowerCase());
  return {
    'camelCase': lower.map((x, i) => (i ? cap(x) : x)).join(''),
    'PascalCase': w.map(cap).join(''),
    'snake_case': lower.join('_'),
    'kebab-case': lower.join('-'),
    'CONSTANT_CASE': lower.join('_').toUpperCase(),
    'dot.case': lower.join('.'),
    'Title Case': String(text).toLowerCase().replace(/(^|[\s(“"'-])(\p{L})/gu, (m, a, b) => a + b.toUpperCase()),
    'Sentence case': String(text).toLowerCase().replace(/(^\s*|[.!?]\s+)(\p{L})/gu, (m, a, b) => a + b.toUpperCase()),
    'lowercase': String(text).toLowerCase(),
    'UPPERCASE': String(text).toUpperCase(),
  };
}

// ---------- Counting ----------

export function countText(text) {
  const s = String(text);
  const wordList = s.match(/[\p{L}\p{N}][\p{L}\p{N}'’_-]*/gu) || [];
  const cjk = (s.match(/[぀-ヿ㐀-鿿豈-﫿]/g) || []).length;
  const wordCount = wordList.length + cjk;
  return {
    words: wordCount,
    characters: [...s].length,
    noSpaces: [...s.replace(/\s/g, '')].length,
    sentences: (s.match(/[^.!?。！？]+[.!?。！？]+|[^.!?。！？]+$/g) || []).filter((x) => /[\p{L}\p{N}]/u.test(x)).length,
    paragraphs: s.split(/\n\s*\n/).filter((p) => p.trim()).length,
    lines: s ? s.split('\n').length : 0,
    readingMinutes: wordCount / 238,
    speakingMinutes: wordCount / 150,
  };
}

// ---------- Compare (Myers diff) ----------

// Shortest edit script between two lists. Returns [{ type: 'same' | 'del' |
// 'add', value }]. Gives up (returns null) past `limit` edits.
export function diff(a, b, limit = 20000) {
  const n = a.length, m = b.length, max = Math.min(n + m, limit), offset = max + 1;
  const v = new Int32Array(2 * max + 3), trace = [];
  let found = n === 0 && m === 0;
  for (let d = 0; d <= max && !found; d++) {
    trace.push(v.slice());
    for (let k = -d; k <= d; k += 2) {
      let x = k === -d || (k !== d && v[offset + k - 1] < v[offset + k + 1]) ? v[offset + k + 1] : v[offset + k - 1] + 1;
      let y = x - k;
      while (x < n && y < m && a[x] === b[y]) { x++; y++; }
      v[offset + k] = x;
      if (x >= n && y >= m) { found = true; break; }
    }
  }
  if (!found) return null;
  // Walk back through the saved states.
  const out = [];
  let x = n, y = m;
  for (let d = trace.length - 1; d >= 0; d--) {
    const vd = trace[d], k = x - y;
    const prevK = k === -d || (k !== d && vd[offset + k - 1] < vd[offset + k + 1]) ? k + 1 : k - 1;
    const prevX = vd[offset + prevK], prevY = prevX - prevK;
    while (x > prevX && y > prevY) { out.push({ type: 'same', value: a[--x] }); y--; }
    if (d > 0) { if (x === prevX) out.push({ type: 'add', value: b[--y] }); else out.push({ type: 'del', value: a[--x] }); }
  }
  while (x > 0 && y > 0) { out.push({ type: 'same', value: a[--x] }); y--; }
  return out.reverse();
}

// Line diff, with changed lines that sit next to each other paired up so the
// words that changed inside them can be marked.
export function compareText(left, right) {
  const ops = diff(String(left).split('\n'), String(right).split('\n'));
  if (!ops) return null;
  const rows = [];
  for (let i = 0; i < ops.length;) {
    if (ops[i].type === 'same') { rows.push({ type: 'same', text: ops[i].value }); i++; continue; }
    const dels = [], adds = [];
    while (i < ops.length && ops[i].type === 'del') dels.push(ops[i++].value);
    while (i < ops.length && ops[i].type === 'add') adds.push(ops[i++].value);
    const pairs = Math.min(dels.length, adds.length);
    for (let j = 0; j < pairs; j++) {
      const parts = diff(dels[j].split(/(\s+)/), adds[j].split(/(\s+)/), 2000);
      rows.push({ type: 'change', old: dels[j], new: adds[j], parts });
    }
    for (const text of dels.slice(pairs)) rows.push({ type: 'del', text });
    for (const text of adds.slice(pairs)) rows.push({ type: 'add', text });
  }
  return rows;
}
