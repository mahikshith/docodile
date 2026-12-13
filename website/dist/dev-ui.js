// Single-page tools: text and developer tools, QR codes, favicons and the
// audio cutter. Each builds its own small form in #dev-body.
import * as dev from './dev-tools.js';
import { saveBlob } from './island.js';
import { openImage } from './heic.js';
import { dropZone } from './files.js';
import { dropCard } from './stage.js';
import { buildIco, manifest, snippet, fitSquare, ICON_FILES, ICO_SIZES } from './favicon.js';
import { replaceEntry, writeZip } from './office-zip.js';
import { audioCutPage } from './audio-cut-ui.js';
import { morePages } from './dev-more-ui.js';
import { audioJoinPage, audioVolumePage } from './audio-join-ui.js';
import { barcodePage, imageJoinPage, imageSplitPage } from './picture-tools-ui.js';
import { latexPage } from './latex-ui.js';
import { pdfEditPage } from './pdf-edit-ui.js';
import { writePage } from './write-ui.js';
import { invoicePage } from './invoice-ui.js';
import { invoiceReadPage } from './invoice-read-ui.js';
import { citePage } from './cite-ui.js';
import { citeCheckPage } from './cite-check-ui.js';

const $ = (id) => document.getElementById(id);
const base = new URL('./vendor/', import.meta.url);
let current = null;

function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') node.className = v;
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else if (k in node && typeof v !== 'string') node[k] = v;
    else node.setAttribute(k, v);
  }
  node.append(...children.flat().filter((c) => c !== null && c !== undefined && c !== false));
  return node;
}
const button = (label, run, { primary = false, tip } = {}) => el('button', { type: 'button', class: primary ? 'primary' : 'text-button', onclick: run, ...(tip ? { 'data-tip': tip } : {}) }, label);
const area = (props = {}) => el('textarea', { spellcheck: false, rows: 6, ...props });
function copyButton(get, label = 'Copy') {
  const b = button(label, async () => {
    try { await navigator.clipboard.writeText(get()); b.textContent = 'Copied'; }
    catch { b.textContent = 'Select and copy it by hand'; }
    setTimeout(() => { b.textContent = label; }, 1400);
  }, { tip: 'Copy to the clipboard' });
  b.classList.add('copy-button');
  return b;
}
const note = (text, bad) => el('p', { class: 'dev-note' + (bad ? ' dev-bad' : '') }, text);
const table = (rows) => el('table', { class: 'dev-table' }, el('tbody', {}, rows));
const row = (name, value, ...extra) => el('tr', {}, el('th', {}, name), el('td', {}, el('code', {}, value)), el('td', {}, extra));
const pickFile = (accept, run) => { const input = el('input', { type: 'file', accept, hidden: true, onchange: () => { if (input.files[0]) run(input.files[0]); input.value = ''; } }); return input; };

export function showDev(tool) {
  if (!tool) { current = null; return; }
  $('dev-title').textContent = tool.title;
  $('dev-description').textContent = tool.description;
  if (current === tool.id) return;
  current = tool.id;
  $('dev-body').replaceChildren(...(BUILD[tool.id] || (() => []))());
  // A paste page that works as you type still gets one main button: Copy.
  const body = $('dev-body');
  if (!body.querySelector('.primary')) body.querySelector('.copy-button')?.classList.replace('text-button', 'primary');
  $('dev-body').querySelector('textarea, input')?.focus({ preventScroll: true });
}

// A file dropped on a tool page: Base64, hash and QR reading take one.
export function loadDev(files) { DROP[current]?.(files[0], files); }
const DROP = {};

// ---------- Base64 ----------
function base64Page() {
  const input = area({ placeholder: 'Paste text or Base64', 'aria-label': 'Input' });
  const output = area({ readOnly: true, 'aria-label': 'Result' });
  const mode = el('select', {}, new Option('Encode to Base64', 'encode'), new Option('Decode from Base64', 'decode'));
  const urlSafe = el('input', { type: 'checkbox' });
  const status = note('');
  let fileBytes = null, decoded = null;
  const saveDecoded = button('Save as a file', () => { const kind = dev.sniff(decoded); saveBlob(new Blob([decoded], { type: kind.type }), 'decoded.' + kind.ext); }, { tip: 'Save the decoded bytes' });
  saveDecoded.hidden = true;
  const update = () => {
    status.textContent = ''; status.classList.remove('dev-bad'); saveDecoded.hidden = true;
    try {
      if (mode.value === 'encode') { output.value = fileBytes ? dev.bytesToBase64(fileBytes, { url: urlSafe.checked }) : dev.textToBase64(input.value, { url: urlSafe.checked }); }
      else {
        decoded = dev.base64ToBytes(input.value);
        const text = dev.bytesToText(decoded);
        output.value = text ?? '';
        if (text === null) { status.textContent = 'That’s a file (' + dev.sniff(decoded).ext.toUpperCase() + ', ' + decoded.length.toLocaleString() + ' bytes), not text.'; saveDecoded.hidden = false; }
      }
    } catch (error) { output.value = ''; status.textContent = error.message; status.classList.add('dev-bad'); }
  };
  const encodeFile = (file) => file.arrayBuffer().then((buffer) => { fileBytes = new Uint8Array(buffer); mode.value = 'encode'; input.value = ''; input.placeholder = file.name + ' (' + fileBytes.length.toLocaleString() + ' bytes). Type here to encode text instead.'; update(); });
  DROP['dev-base64'] = encodeFile;
  const file = pickFile('*/*', encodeFile);
  input.addEventListener('input', () => { fileBytes = null; update(); });
  mode.addEventListener('change', update); urlSafe.addEventListener('change', update);
  return [el('div', { class: 'dev-row' }, el('label', {}, mode), el('label', {}, urlSafe, ' URL-safe'), button('Encode a file', () => file.click(), { tip: 'Turn any file into Base64' }), file),
    input, output, status, el('div', { class: 'dev-row' }, copyButton(() => output.value), saveDecoded)];
}

// ---------- Hashes ----------
function hashPage() {
  const input = area({ placeholder: 'Paste text, or choose a file', 'aria-label': 'Text to hash' });
  const check = el('input', { class: 'text-input', placeholder: 'Paste a checksum to compare (optional)', 'aria-label': 'Checksum to compare' });
  const out = el('div'), status = note('');
  let bytes = new Uint8Array(), label = '', run = 0;
  const update = async () => {
    const id = ++run, want = check.value.trim().toLowerCase();
    const values = await Promise.all(dev.HASHES.map((name) => dev.hash(name, bytes)));
    if (id !== run) return;
    out.replaceChildren(table(dev.HASHES.map((name, i) => { const r = row(name, values[i], copyButton(() => values[i])); if (want && values[i] === want) r.className = 'match'; return r; })));
    status.textContent = (label ? label + ' · ' : '') + (want ? (values.includes(want) ? 'Matches the ' + dev.HASHES[values.indexOf(want)] + ' checksum.' : 'Doesn’t match any of these.') : 'MD5 and SHA-1 are only for checking downloads, not for security.');
    status.classList.toggle('dev-bad', !!want && !values.includes(want));
  };
  const useFile = (file) => file.arrayBuffer().then((b) => { bytes = new Uint8Array(b); label = file.name + ', ' + bytes.length.toLocaleString() + ' bytes'; input.value = ''; update(); });
  DROP['dev-hash'] = useFile;
  const file = pickFile('*/*', useFile);
  input.addEventListener('input', () => { bytes = new TextEncoder().encode(input.value); label = ''; update(); });
  check.addEventListener('input', update);
  update();
  return [input, el('div', { class: 'dev-row' }, button('Hash a file', () => file.click(), { tip: 'Works on any file, read on this device' }), file), check, out, status];
}

// ---------- JWT ----------
function jwtPage() {
  const input = area({ placeholder: 'Paste a JWT (eyJ…)', 'aria-label': 'JWT' });
  const out = el('div', { class: 'dev-two' }), times = el('div'), status = note('');
  const secret = el('input', { class: 'text-input', type: 'password', placeholder: 'Secret (HS256/384/512)', autocomplete: 'off', 'aria-label': 'Secret' });
  const verdict = note('');
  const update = () => {
    verdict.textContent = '';
    try {
      const jwt = dev.decodeJwt(input.value);
      out.replaceChildren(el('div', {}, el('strong', {}, 'Header'), el('pre', { class: 'dev-out' }, JSON.stringify(jwt.header, null, 2))), el('div', {}, el('strong', {}, 'Payload'), el('pre', { class: 'dev-out' }, JSON.stringify(jwt.payload, null, 2))));
      times.replaceChildren(jwt.times.length ? table(jwt.times.map((t) => row(t.label, new Date(t.date).toLocaleString() + ' (' + dev.relative(Date.parse(t.date)) + ')'))) : '');
      status.textContent = jwt.expired ? 'This token has expired.' : 'Decoded. The signature is not checked unless you give the secret below.';
      status.classList.toggle('dev-bad', jwt.expired);
    } catch (error) { out.replaceChildren(); times.replaceChildren(); status.textContent = input.value.trim() ? error.message : ''; status.classList.add('dev-bad'); }
  };
  input.addEventListener('input', update);
  const verify = async () => {
    try { const ok = await dev.verifyJwt(input.value, secret.value); verdict.textContent = ok ? 'Signature is valid for this secret.' : 'Signature does not match this secret.'; verdict.classList.toggle('dev-bad', !ok); }
    catch (error) { verdict.textContent = error.message; verdict.classList.add('dev-bad'); }
  };
  return [input, status, out, times, el('div', { class: 'dev-row' }, secret, button('Check signature', verify)), verdict];
}

// ---------- IDs ----------
function idPage() {
  const kind = el('select', {}, new Option('UUID v4 (random)', 'v4'), new Option('UUID v7 (sorts by time)', 'v7'), new Option('ULID', 'ulid'));
  const count = el('input', { class: 'text-input', type: 'number', min: 1, max: 1000, value: 5, 'aria-label': 'How many' });
  const upper = el('input', { type: 'checkbox' });
  const output = area({ readOnly: true, rows: 8, 'aria-label': 'IDs' });
  const make = () => {
    const n = Math.max(1, Math.min(1000, Number(count.value) || 1));
    const one = { v4: dev.uuidV4, v7: dev.uuidV7, ulid: dev.ulid }[kind.value];
    const list = Array.from({ length: n }, () => one());
    output.value = (upper.checked ? list.map((s) => s.toUpperCase()) : list).join('\n');
  };
  kind.addEventListener('change', make); upper.addEventListener('change', make);
  make();
  return [el('div', { class: 'dev-row' }, el('label', {}, 'Kind ', kind), el('label', {}, 'How many ', count), el('label', {}, upper, ' Capitals'), button('Make new ones', make, { primary: true })), output, el('div', { class: 'dev-row' }, copyButton(() => output.value))];
}

// ---------- Time ----------
function timePage() {
  const input = el('input', { class: 'text-input', value: String(Math.floor(Date.now() / 1000)), 'aria-label': 'Time', placeholder: '1700000000, 1700000000000 or 2024-05-01 14:30' });
  const out = el('div'), status = note('Seconds, milliseconds or a date. Seconds and milliseconds are told apart by size.');
  const update = () => {
    const ms = dev.readTime(input.value);
    if (ms === null) { out.replaceChildren(); status.textContent = input.value.trim() ? 'Can’t read that as a time.' : ''; status.classList.add('dev-bad'); return; }
    status.classList.remove('dev-bad'); status.textContent = 'Seconds, milliseconds or a date. Seconds and milliseconds are told apart by size.';
    const d = new Date(ms), zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const values = [['Unix seconds', String(Math.floor(ms / 1000))], ['Milliseconds', String(Math.round(ms))], ['ISO 8601', d.toISOString()], ['UTC', d.toUTCString()], ['Your time (' + zone + ')', d.toLocaleString(undefined, { dateStyle: 'full', timeStyle: 'long' })], ['Relative', dev.relative(ms)]];
    out.replaceChildren(table(values.map(([k, v]) => row(k, v, copyButton(() => v)))));
  };
  input.addEventListener('input', update);
  update();
  return [el('div', { class: 'dev-row' }, input, button('Now', () => { input.value = String(Math.floor(Date.now() / 1000)); update(); }, { tip: 'The time right now' })), status, out];
}

// ---------- URLs ----------
function urlPage() {
  const input = area({ rows: 4, placeholder: 'Paste a link or some text', 'aria-label': 'Link or text' });
  const output = area({ rows: 4, readOnly: true, 'aria-label': 'Result' });
  const parts = el('div'), status = note('');
  const show = (fn) => { try { output.value = fn(input.value); status.textContent = ''; } catch { status.textContent = 'That has a broken % code, so it can’t be decoded.'; status.classList.add('dev-bad'); } };
  const update = () => {
    try {
      const { parts: p, params } = dev.parseUrl(input.value);
      parts.replaceChildren(table([...p.map(([k, v]) => row(k, v)), ...params.map(([k, v]) => row('?' + k, v, copyButton(() => v)))]));
    } catch { parts.replaceChildren(); }
  };
  input.addEventListener('input', update);
  return [input, el('div', { class: 'dev-row' }, button('Encode', () => show(encodeURIComponent), { primary: true, tip: 'Make it safe to put in a link' }), button('Decode', () => show((s) => decodeURIComponent(s.replace(/\+/g, ' '))), { tip: 'Turn %20 and friends back into text' })), output, status, el('div', { class: 'dev-row' }, copyButton(() => output.value)), parts];
}

// ---------- Letter case ----------
function casePage() {
  const input = area({ rows: 4, placeholder: 'Type or paste text', 'aria-label': 'Text' });
  const out = el('div');
  const update = () => { const all = dev.cases(input.value); out.replaceChildren(input.value ? table(Object.entries(all).map(([k, v]) => row(k, v, copyButton(() => v)))) : ''); };
  input.addEventListener('input', update);
  return [input, out];
}

// ---------- Count ----------
function countPage() {
  const input = area({ rows: 10, placeholder: 'Type or paste text', 'aria-label': 'Text' });
  const out = el('div', { class: 'dev-stats' });
  const minutes = (m) => m < 1 ? Math.max(0, Math.round(m * 60)) + ' sec' : Math.round(m) + ' min';
  const update = () => {
    const n = dev.countText(input.value);
    out.replaceChildren(...[['Words', n.words], ['Characters', n.characters], ['Without spaces', n.noSpaces], ['Sentences', n.sentences], ['Paragraphs', n.paragraphs], ['Reading time', minutes(n.readingMinutes)], ['Speaking time', minutes(n.speakingMinutes)]].map(([k, v]) => el('div', { class: 'dev-stat' }, el('strong', {}, typeof v === 'number' ? v.toLocaleString() : v), el('span', {}, k))));
  };
  input.addEventListener('input', update);
  update();
  return [input, out];
}

// ---------- Compare ----------
function diffPage() {
  const left = area({ rows: 10, placeholder: 'Original', 'aria-label': 'Original text' });
  const right = area({ rows: 10, placeholder: 'Changed', 'aria-label': 'Changed text' });
  const out = el('div', { class: 'dev-diff', hidden: true }), status = note('');
  let timer;
  const words = (parts, keep) => parts.filter((p) => p.type === 'same' || p.type === keep).map((p) => p.type === 'same' ? p.value : el(keep === 'add' ? 'ins' : 'del', {}, p.value));
  const update = () => {
    if (!left.value && !right.value) { out.hidden = true; status.textContent = ''; return; }
    const rows = dev.compareText(left.value, right.value);
    if (!rows) { status.textContent = 'Too different to compare line by line.'; out.hidden = true; return; }
    const changed = rows.filter((r) => r.type !== 'same').length;
    status.textContent = changed ? changed + (changed === 1 ? ' line differs' : ' lines differ') : 'The two are the same.';
    out.hidden = !changed;
    out.replaceChildren(...rows.flatMap((r) => r.type === 'same' ? [el('div', {}, '  ' + r.text)]
      : r.type === 'change' ? [el('div', { class: 'del' }, '− ', ...(r.parts ? words(r.parts, 'del') : [r.old])), el('div', { class: 'add' }, '+ ', ...(r.parts ? words(r.parts, 'add') : [r.new]))]
      : [el('div', { class: r.type }, (r.type === 'add' ? '+ ' : '− ') + r.text)]));
  };
  for (const box of [left, right]) box.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(update, 200); });
  return [el('div', { class: 'dev-two' }, left, right), status, out];
}

// ---------- Regular expressions ----------
let regexWorker = null, regexId = 0;
function runRegex(pattern, flags, text) {
  if (!regexWorker) regexWorker = new Worker(new URL('./regex-worker.js', import.meta.url));
  const id = ++regexId;
  return new Promise((resolve) => {
    const stop = setTimeout(() => { regexWorker.terminate(); regexWorker = null; resolve({ error: 'Stopped after 1 second: this pattern takes too long on this text.' }); }, 1000);
    regexWorker.onmessage = ({ data }) => { if (data.id !== id) return; clearTimeout(stop); resolve(data); };
    regexWorker.postMessage({ id, pattern, flags, text });
  });
}
function regexPage() {
  const pattern = el('input', { class: 'text-input', placeholder: 'Pattern, e.g. \\b\\w+@\\w+\\.com\\b', 'aria-label': 'Pattern', spellcheck: false });
  const flags = el('input', { class: 'text-input', value: 'gi', size: 4, 'aria-label': 'Flags', spellcheck: false });
  const text = area({ rows: 8, placeholder: 'Text to test against', 'aria-label': 'Test text' });
  const hits = el('pre', { class: 'dev-out dev-hits' }), list = el('div'), status = note('');
  let timer;
  const update = async () => {
    if (!pattern.value) { hits.replaceChildren(text.value); list.replaceChildren(); status.textContent = ''; return; }
    const result = await runRegex(pattern.value, flags.value.replace(/[^dgimsuyv]/g, ''), text.value);
    if (result.error) { status.textContent = result.error; status.classList.add('dev-bad'); return; }
    status.classList.remove('dev-bad');
    status.textContent = result.matches.length ? result.matches.length + (result.matches.length === 1 ? ' match' : ' matches') + (result.matches.length >= 1000 ? ' (showing the first 1,000)' : '') : 'No matches.';
    const pieces = []; let at = 0;
    for (const m of result.matches) { if (!m.text) continue; pieces.push(text.value.slice(at, m.index), el('mark', {}, m.text)); at = m.index + m.text.length; }
    pieces.push(text.value.slice(at));
    hits.replaceChildren(...pieces);
    list.replaceChildren(result.matches.length ? table(result.matches.slice(0, 50).map((m, i) => row('#' + (i + 1), m.text + (m.groups.length ? '   groups: ' + m.groups.map((g) => g ?? '∅').join(' | ') : '')))) : '');
  };
  for (const box of [pattern, flags, text]) box.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(update, 150); });
  return [el('div', { class: 'dev-row' }, el('label', {}, '/', pattern, '/'), el('label', {}, flags, 'flags')), text, status, hits, list];
}

// ---------- QR codes ----------
const qrLib = () => import(new URL('qr/qrcode.mjs', base).href).then((m) => {
  const qrcode = m.default;
  qrcode.stringToBytes = (s) => [...new TextEncoder().encode(s)]; // UTF-8, so accents and emoji survive
  return qrcode;
});
const wifiEscape = (s) => s.replace(/([\\;,:"])/g, '\\$1');

function qrMakePage() {
  const kind = el('select', {}, new Option('Text or link', 'text'), new Option('Wi-Fi', 'wifi'));
  const text = area({ rows: 3, placeholder: 'https://example.com', 'aria-label': 'Text or link' });
  const ssid = el('input', { class: 'text-input', placeholder: 'Network name', 'aria-label': 'Network name' });
  const pass = el('input', { class: 'text-input', placeholder: 'Password', 'aria-label': 'Password', autocomplete: 'off' });
  const security = el('select', {}, new Option('WPA/WPA2/WPA3', 'WPA'), new Option('WEP', 'WEP'), new Option('No password', 'nopass'));
  const wifi = el('div', { class: 'dev-row', hidden: true }, ssid, pass, security);
  const canvas = el('canvas', { width: 330, height: 330, 'aria-label': 'QR code' }), status = note('');
  let qr = null;
  const content = () => kind.value === 'wifi' ? 'WIFI:T:' + security.value + ';S:' + wifiEscape(ssid.value) + ';' + (security.value === 'nopass' ? '' : 'P:' + wifiEscape(pass.value) + ';') + ';' : text.value;
  const draw = async () => {
    const value = content();
    const qrcode = await qrLib();
    try {
      qr = qrcode(0, 'M'); qr.addData(value || ' '); qr.make();
      const n = qr.getModuleCount(), cell = Math.max(4, Math.floor(330 / (n + 8)));
      canvas.width = canvas.height = (n + 8) * cell;
      const c = canvas.getContext('2d'); c.fillStyle = '#fff'; c.fillRect(0, 0, canvas.width, canvas.height); c.fillStyle = '#000';
      for (let r = 0; r < n; r++) for (let col = 0; col < n; col++) if (qr.isDark(r, col)) c.fillRect((col + 4) * cell, (r + 4) * cell, cell, cell);
      status.textContent = value ? value.length.toLocaleString() + ' characters' : 'Type something to make a code.';
      status.classList.remove('dev-bad');
    } catch { qr = null; status.textContent = 'Too long for one QR code. Keep it under about 2,000 characters.'; status.classList.add('dev-bad'); }
  };
  const svg = () => {
    const n = qr.getModuleCount(); let path = '';
    for (let r = 0; r < n; r++) for (let col = 0; col < n; col++) if (qr.isDark(r, col)) path += 'M' + (col + 4) + ' ' + (r + 4) + 'h1v1h-1z';
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + (n + 8) + ' ' + (n + 8) + '" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><path d="' + path + '" fill="#000"/></svg>';
  };
  kind.addEventListener('change', () => { wifi.hidden = kind.value !== 'wifi'; text.hidden = kind.value === 'wifi'; draw(); });
  for (const input of [text, ssid, pass, security]) input.addEventListener('input', draw);
  draw();
  return [el('div', { class: 'dev-row' }, el('label', {}, 'Make a code for ', kind)), text, wifi,
    el('div', { class: 'dev-qr' }, canvas, status, el('div', { class: 'dev-row' },
      button('Save PNG', () => qr && canvas.toBlob((b) => saveBlob(b, 'qr-code.png')), { primary: true }),
      button('Save SVG', () => qr && saveBlob(new Blob([svg()], { type: 'image/svg+xml' }), 'qr-code.svg'), { tip: 'Sharp at any size, for print' })))];
}

async function readQr(file) {
  const bitmap = await openImage(file);
  if ('BarcodeDetector' in window) {
    try { const found = await new window.BarcodeDetector({ formats: ['qr_code'] }).detect(bitmap); if (found[0]) { bitmap.close(); return found[0].rawValue; } } catch { /* fall back to jsQR */ }
  }
  const jsQR = await new Promise((resolve, reject) => {
    if (window.jsQR) return resolve(window.jsQR);
    const tag = el('script', { src: new URL('qr/jsQR.js', base).href });
    tag.onload = () => resolve(window.jsQR); tag.onerror = () => reject(new Error('Couldn’t load the QR reader.'));
    document.head.append(tag);
  });
  // Big photos are scaled down: jsQR is quicker and no less accurate that way.
  for (const longest of [1200, 2400]) {
    const scale = Math.min(1, longest / Math.max(bitmap.width, bitmap.height));
    const canvas = new OffscreenCanvas(Math.round(bitmap.width * scale), Math.round(bitmap.height * scale)), c = canvas.getContext('2d');
    c.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const found = jsQR(c.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height, { inversionAttempts: 'attemptBoth' });
    if (found) { bitmap.close(); return found.data; }
    if (scale === 1) break;
  }
  bitmap.close();
  return null;
}

function qrReadPage() {
  const output = area({ rows: 4, readOnly: true, 'aria-label': 'What the code says' }), status = note('');
  const open = el('a', { class: 'text-button', target: '_blank', rel: 'noopener noreferrer', hidden: true }, 'Open the link');
  const read = async (file) => {
    status.textContent = 'Reading…'; status.classList.remove('dev-bad'); open.hidden = true;
    card.compact(true, 'Choose another');
    try {
      const value = await readQr(file);
      if (value === null) { output.value = ''; status.textContent = 'No QR code found. Try a sharper, closer picture.'; status.classList.add('dev-bad'); return; }
      output.value = value; status.textContent = 'Found a code in ' + file.name + '.';
      if (/^https?:\/\//i.test(value)) { open.href = value; open.hidden = false; open.textContent = 'Open ' + new URL(value).hostname; }
    } catch (error) { status.textContent = error.message || 'Couldn’t read that picture.'; status.classList.add('dev-bad'); }
  };
  DROP['qr-read'] = read;
  const file = pickFile('image/*,.heic,.heif', read);
  const paste = (event) => { if (current !== 'qr-read') return; const item = [...(event.clipboardData?.files || [])][0]; if (item) read(item); };
  document.addEventListener('paste', paste);
  const card = dropCard(button('Choose a picture', () => file.click(), { primary: true }), 'A photo or screenshot with a QR code. You can also paste one.');
  card.append(file);
  return [card, status, output, el('div', { class: 'dev-row' }, copyButton(() => output.value), open)];
}

// ---------- Favicon set ----------
async function loadPicture(file) {
  const svg = file.type === 'image/svg+xml' || /\.svg$/i.test(file.name);
  if (!svg) { const bitmap = await openImage(file); return { source: bitmap, width: bitmap.width, height: bitmap.height, svg: null, close: () => bitmap.close() }; }
  const text = await file.text(), url = URL.createObjectURL(new Blob([text], { type: 'image/svg+xml' }));
  try {
    const image = new Image(); image.src = url; await image.decode();
    // An SVG with no size of its own still needs a shape: assume square.
    const width = image.naturalWidth || 512, height = image.naturalHeight || 512;
    return { source: image, width, height, svg: text, close: () => URL.revokeObjectURL(url) };
  } catch { URL.revokeObjectURL(url); throw new Error('Couldn’t read that SVG.'); }
}

function iconCanvas(picture, size, { pad = 0, fill = null } = {}) {
  const canvas = el('canvas', { width: size, height: size }), c = canvas.getContext('2d');
  if (fill) { c.fillStyle = fill; c.fillRect(0, 0, size, size); }
  c.imageSmoothingQuality = 'high';
  const box = fitSquare(picture.width, picture.height, size, pad);
  c.drawImage(picture.source, box.x, box.y, box.w, box.h);
  return canvas;
}
const pngBytes = (canvas) => new Promise((resolve, reject) => canvas.toBlob(async (b) => b ? resolve(new Uint8Array(await b.arrayBuffer())) : reject(new Error('Couldn’t draw the icon.')), 'image/png'));

function faviconPage() {
  let picture = null, name = 'favicon';
  const status = note('');
  const pad = el('select', {}, new Option('None', '0'), new Option('Small', '0.06'), new Option('Medium', '0.12'));
  const fill = el('input', { type: 'color', value: '#ffffff', 'aria-label': 'Background colour' });
  const app = el('input', { class: 'text-input', placeholder: 'Site name (optional)', 'aria-label': 'Site name' });
  const previews = el('div', { class: 'dev-icons' });
  const code = area({ rows: 7, readOnly: true, 'aria-label': 'HTML to paste' });
  const save = button('Save icons (ZIP)', () => build(), { primary: true }); save.disabled = true;
  const options = () => ({ pad: Number(pad.value), color: fill.value });
  const draw = () => {
    code.value = snippet({ svg: !!picture?.svg, color: fill.value });
    if (!picture) return;
    const { pad: p, color } = options();
    previews.replaceChildren(...[16, 32, 180].map((size) => el('figure', {}, iconCanvas(picture, size, { pad: p, fill: size === 180 ? color : null }), el('figcaption', {}, size === 180 ? 'iPhone' : size + ' px'))));
  };
  const read = async (file) => {
    status.textContent = 'Reading…'; status.classList.remove('dev-bad');
    try {
      const next = await loadPicture(file);
      picture?.close(); picture = next; name = file.name;
      const small = Math.min(picture.width, picture.height);
      status.textContent = picture.svg ? 'Using ' + file.name + '.' : small < 512 ? file.name + ' is ' + picture.width + ' × ' + picture.height + '. The big icons may look soft.' : 'Using ' + file.name + '.';
      if (!picture.svg && picture.width !== picture.height) status.textContent += ' It isn’t square, so it’s centred with empty sides.';
      save.disabled = false; card.compact(true, 'Choose another'); draw();
    } catch (error) { status.textContent = error.message || 'Couldn’t read that picture.'; status.classList.add('dev-bad'); }
  };
  const build = async () => {
    if (!picture) return;
    const { pad: p, color } = options(), entries = new Map(), ico = [];
    for (const file of ICON_FILES) {
      const bytes = await pngBytes(iconCanvas(picture, file.size, { pad: p, fill: file.solid ? color : null }));
      replaceEntry(entries, file.name, bytes);
      if (ICO_SIZES.includes(file.size)) ico.push({ size: file.size, bytes });
    }
    replaceEntry(entries, 'favicon.ico', buildIco(ico));
    if (picture.svg) replaceEntry(entries, 'favicon.svg', new TextEncoder().encode(picture.svg));
    replaceEntry(entries, 'site.webmanifest', new TextEncoder().encode(manifest({ name: app.value, color })));
    replaceEntry(entries, 'add-to-head.html', new TextEncoder().encode(code.value));
    saveBlob(new Blob([writeZip(entries)], { type: 'application/zip' }), name.replace(/\.[^.]+$/, '') + '-favicons.zip');
  };
  DROP.favicon = read;
  for (const input of [pad, fill]) input.addEventListener('input', draw);
  const file = pickFile('image/png,image/jpeg,image/webp,image/svg+xml,.svg,.heic,.heif', read);
  draw();
  const card = dropCard(button('Choose a picture', () => file.click(), { primary: true }), 'A square logo or picture, at least 512 pixels across. SVG gives the sharpest small icons.');
  card.append(file);
  return [card, status, previews,
    el('div', { class: 'dev-row' }, el('label', { 'data-tip': 'Space around the picture' }, 'Margin ', pad), el('label', { 'data-tip': 'iPhones fill see-through parts with black, so pick a colour' }, 'Background ', fill), app),
    el('div', { class: 'dev-row' }, save),
    el('p', { class: 'dev-note' }, 'Put the files in your site’s top folder, then paste this into the page’s <head>:'), code, el('div', { class: 'dev-row' }, copyButton(() => code.value))];
}

dropZone($('dev-view'), loadDev);

const BUILD = {
  'dev-base64': base64Page, 'dev-hash': hashPage, 'dev-jwt': jwtPage, 'dev-uuid': idPage, 'dev-time': timePage,
  'dev-url': urlPage, 'dev-case': casePage, 'dev-count': countPage, 'dev-diff': diffPage, 'dev-regex': regexPage,
  'qr-make': qrMakePage, 'qr-read': qrReadPage, favicon: faviconPage,
  'audio-cut': () => audioCutPage({ el, button, note, pickFile, onDrop: (read) => { DROP['audio-cut'] = read; } }),
  ...morePages({ el, button, area, note, table, row, copyButton }),
  'audio-join': () => audioJoinPage({ el, button, note, onDrop: (read) => { DROP['audio-join'] = read; } }),
  'audio-volume': () => audioVolumePage({ el, button, note, onDrop: (read) => { DROP['audio-volume'] = read; } }),
  barcode: () => barcodePage({ el, button, note }),
  'pdf-edit': () => pdfEditPage({ el, button, note, pickFile, onDrop: (read) => { DROP['pdf-edit'] = read; } }),
  write: () => writePage({ el, button, note, pickFile, onDrop: (read) => { DROP.write = read; } }),
  invoice: () => invoicePage({ el, button, note, pickFile, onDrop: (read) => { DROP.invoice = read; } }),
  receipt: () => invoicePage({ el, button, note, pickFile, kind: 'receipt', onDrop: (read) => { DROP.receipt = read; } }),
  quote: () => invoicePage({ el, button, note, pickFile, kind: 'quote', onDrop: (read) => { DROP.quote = read; } }),
  'invoice-to-excel': () => invoiceReadPage({ el, button, note, onDrop: (read) => { DROP['invoice-to-excel'] = read; } }),
  cite: () => citePage({ el, button, note, pickFile, onDrop: (read) => { DROP.cite = read; } }),
  'cite-check': () => citeCheckPage({ el, button, note, pickFile, onDrop: (read) => { DROP['cite-check'] = read; } }),
  latex: () => latexPage({ el, button, note, pickFile, onDrop: (read) => { DROP.latex = read; } }),
  'image-join': () => imageJoinPage({ el, button, note, onDrop: (read) => { DROP['image-join'] = read; } }),
  'image-split': () => imageSplitPage({ el, button, note, onDrop: (read) => { DROP['image-split'] = read; } }),
};
