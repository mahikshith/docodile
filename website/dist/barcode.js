// Barcodes: Code 128, EAN-13, EAN-8, UPC-A and Code 39. Each maker returns
// { modules, text }, where modules is a string of 1 (bar) and 0 (space).

// Code 128: bar and space widths for values 0 to 105, then the stop sign.
const C128 = ('212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 112232 122132 122231 113222 123122 123221 223211 221132 221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 212123 212321 232121 111323 131123 131321 112313 132113 132311 211313 231113 231311 112133 112331 132131 113123 113321 133121 313121 211331 231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 314111 221411 431111 111224 111422 121124 121421 141122 141221 112214 112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 111242 121142 121241 114212 124112 124211 411212 421112 421211 212141 214121 412121 111143 111341 131141 114113 114311 411113 411311 113141 114131 311141 411131 211412 211214 211232 2331112').split(' ');
const START_B = 104, START_C = 105, TO_C = 99, TO_B = 100, STOP = 106;
const widths = (pattern) => [...pattern].map((width, i) => (i % 2 ? '0' : '1').repeat(Number(width))).join('');

// Picks the shortest mix: pairs of digits where there are runs of them, plain
// characters elsewhere.
export function code128Values(text) {
  if (!text) throw new Error('Type something to put in the barcode.');
  if (/[^\x20-\x7e]/.test(text)) throw new Error('Code 128 takes plain letters, numbers and symbols only. No accents or emoji.');
  if (text.length > 80) throw new Error('Keep it under 80 characters, or the barcode gets too wide to scan.');
  const values = []; let pairs = false;
  for (let i = 0; i < text.length;) {
    const run = text.slice(i).match(/^\d*/)[0].length;
    const whole = i === 0 && run === text.length, edge = i === 0 || i + run === text.length;
    if (!pairs && run >= (whole ? 2 : edge ? 4 : 6)) {
      if (run % 2) { if (!values.length) values.push(START_B); values.push(text.charCodeAt(i++) - 32); }
      values.push(values.length ? TO_C : START_C); pairs = true;
    }
    if (pairs && /^\d\d/.test(text.slice(i))) { values.push(Number(text.slice(i, i + 2))); i += 2; continue; }
    if (pairs) { values.push(TO_B); pairs = false; }
    if (!values.length) values.push(START_B);
    values.push(text.charCodeAt(i++) - 32);
  }
  values.push(values.reduce((sum, value, i) => sum + value * Math.max(i, 1), 0) % 103, STOP);
  return values;
}
export const code128 = (text) => ({ modules: code128Values(text).map((value) => widths(C128[value])).join(''), text });

const EAN_L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
const EAN_R = EAN_L.map((code) => [...code].map((bit) => bit === '1' ? '0' : '1').join(''));
const EAN_G = EAN_R.map((code) => [...code].reverse().join(''));
const EAN_PARITY = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];

// The last digit of a retail barcode checks the others: from the right, every
// second digit counts three times.
export function checkDigit(digits) {
  const sum = [...digits].reverse().reduce((total, digit, i) => total + Number(digit) * (i % 2 ? 1 : 3), 0);
  return String((10 - sum % 10) % 10);
}

function retail(input, length, name) {
  const digits = String(input).replace(/[\s-]/g, '');
  if (/\D/.test(digits)) throw new Error(name + ' takes digits only.');
  if (digits.length === length - 1) return digits + checkDigit(digits);
  if (digits.length !== length) throw new Error(name + ' needs ' + (length - 1) + ' digits, or all ' + length + ' with the check digit.');
  const right = checkDigit(digits.slice(0, -1));
  if (right !== digits.slice(-1)) throw new Error('The last digit should be ' + right + ' for this number. Check for a typo, or leave the last digit off.');
  return digits;
}

export function ean13(input, name = 'EAN-13') {
  const digits = retail(input, 13, name), parity = EAN_PARITY[Number(digits[0])];
  const left = [...digits.slice(1, 7)].map((digit, i) => (parity[i] === 'L' ? EAN_L : EAN_G)[Number(digit)]).join('');
  const right = [...digits.slice(7)].map((digit) => EAN_R[Number(digit)]).join('');
  return { modules: '101' + left + '01010' + right + '101', text: digits };
}
export function upca(input) {
  const digits = retail(input, 12, 'UPC-A');
  return { modules: ean13('0' + digits, 'UPC-A').modules, text: digits };
}
export function ean8(input) {
  const digits = retail(input, 8, 'EAN-8');
  return { modules: '101' + [...digits.slice(0, 4)].map((digit) => EAN_L[Number(digit)]).join('') + '01010' + [...digits.slice(4)].map((digit) => EAN_R[Number(digit)]).join('') + '101', text: digits };
}

// Code 39: nine stripes for each character, three of them wide.
const C39_CHARS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ-. *$/+%';
const C39 = ('000110100 100100001 001100001 101100000 000110001 100110000 001110000 000100101 100100100 001100100 100001001 001001001 101001000 000011001 100011000 001011000 000001101 100001100 001001100 000011100 100000011 001000011 101000010 000010011 100010010 001010010 000000111 100000110 001000110 000010110 110000001 011000001 111000000 010010001 110010000 011010000 010000101 110000100 011000100 010010100 010101000 010100010 010001010 000101010').split(' ');
export function code39(input) {
  const text = String(input).toUpperCase();
  if (!text) throw new Error('Type something to put in the barcode.');
  if (/[^0-9A-Z. $/+%-]/.test(text)) throw new Error('Code 39 takes capital letters, digits, spaces and - . $ / + % only.');
  if (text.length > 40) throw new Error('Keep it under 40 characters, or the barcode gets too wide to scan.');
  const one = (char) => [...C39[C39_CHARS.indexOf(char)]].map((wide, i) => (i % 2 ? '0' : '1').repeat(wide === '1' ? 3 : 1)).join('');
  return { modules: [...('*' + text + '*')].map(one).join('0'), text };
}

export const KINDS = {
  code128: { label: 'Code 128 (letters and numbers)', make: code128, sample: 'ORDER-12345' },
  ean13: { label: 'EAN-13 (shop products)', make: (text) => ean13(text), sample: '590123412345' },
  upca: { label: 'UPC-A (US shop products)', make: upca, sample: '03600029145' },
  ean8: { label: 'EAN-8 (small products)', make: ean8, sample: '9638507' },
  code39: { label: 'Code 39 (older scanners)', make: code39, sample: 'PART-42' },
};

const QUIET = 10;
// Runs of bars as [start, width], in modules, with the quiet zone included.
export function barRuns(modules) {
  const runs = [];
  for (let i = 0; i < modules.length; i++) {
    if (modules[i] !== '1') continue;
    let end = i; while (modules[end + 1] === '1') end++;
    runs.push([i + QUIET, end - i + 1]); i = end;
  }
  return runs;
}
export const barcodeWidth = (modules) => modules.length + QUIET * 2;

const escape = (text) => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export function barcodeSvg({ modules, text }, { height = 60, showText = true } = {}) {
  const width = barcodeWidth(modules), full = height + (showText ? 16 : 6);
  const path = barRuns(modules).map(([x, w]) => 'M' + x + ' 4h' + w + 'v' + height + 'h-' + w + 'z').join('');
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + width + ' ' + (full + 4) + '" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><path d="' + path + '" fill="#000"/>'
    + (showText ? '<text x="' + width / 2 + '" y="' + (height + 15) + '" text-anchor="middle" font-family="monospace" font-size="10" fill="#000" shape-rendering="auto">' + escape(text) + '</text>' : '') + '</svg>';
}
