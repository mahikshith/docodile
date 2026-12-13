// A Node stand-in for website/dist/libs.js, the site's loader for its vendored
// libraries. Same exports and the same files from dist/vendor, read from disk
// instead of fetched. Loaders that need a browser (canvas, Web Workers, WASM
// started from a <script> tag) throw a short "site only" error instead.
// Adapted from website/tests/helpers/node-libs.mjs.
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { DIST } from './dist.mjs';

const vendor = new URL('vendor/', DIST);
const at = (path) => new URL(path, vendor);
const cache = new Map();
const once = (key, load) => { if (!cache.has(key)) cache.set(key, load().catch((error) => { cache.delete(key); throw error; })); return cache.get(key); };
const siteOnly = (what) => () => Promise.reject(new Error(what + ' needs a browser. Use it on the Docodile website for now.'));

export const pdfLib = () => once('pdf-lib', () => import(at('pdf-lib.esm.min.js')));

// fontkit ships as a browser script that hangs itself on `self`. Lend it one
// for the length of the import, then take it away again.
export const fontkit = () => once('fontkit', async () => {
  const lent = !('self' in globalThis);
  if (lent) globalThis.self = globalThis;
  try { await import(at('fontkit.umd.min.js')); } finally { if (lent) delete globalThis.self; }
  if (!globalThis.fontkit) throw new Error('Couldn’t start the font engine.');
  return globalThis.fontkit;
});

export const fontBytes = (name) => once('font:' + name, () => readFile(at('fonts/' + String(name).replace(/[\\/]/g, ''))).then((b) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)));
export const marked = () => once('marked', () => import(at('marked.esm.js')).then((m) => m.marked));
export const fflate = () => once('fflate', () => import(at('fflate.mjs')));
export const qr = () => once('qr', () => import(at('qr/qrcode.mjs')).then((m) => { const qrcode = m.default; qrcode.stringToBytes = (text) => [...new TextEncoder().encode(text)]; return qrcode; }));

// pdf.js, the modern build. It prints a note about its legacy build in Node:
// that note (and any other console.log from it) is kept off stdout.
export const pdfjs = () => once('pdfjs', async () => {
  const log = console.log;
  console.log = (...a) => { if (!/legacy/i.test(String(a[0]))) console.error(...a); };
  try {
    const lib = await import(at('pdfjs/pdf.min.mjs'));
    lib.GlobalWorkerOptions.workerSrc = at('pdfjs/pdf.worker.min.mjs').href;
    return lib;
  } finally { console.log = log; }
});
export const pdfjsOptions = () => ({
  cMapUrl: fileURLToPath(at('pdfjs/cmaps/')), cMapPacked: true,
  standardFontDataUrl: fileURLToPath(at('pdfjs/standard_fonts/')),
  isEvalSupported: false, enableXfa: false, verbosity: 0,
});

// Not in Node (yet): audio, archives, HEIC, formulas drawn as pictures, TIFF, OCR.
export const media = siteOnly('Audio and video');
export const mediaEncoder = siteOnly('Audio and video');
export const archive = siteOnly('Archives other than ZIP');
export const heif = siteOnly('HEIC photos');
export const mathjax = siteOnly('Drawing formulas');
export const utif = siteOnly('TIFF images');
export const tesseract = siteOnly('Reading scans (OCR)');
export const tesseractPaths = () => ({});
// Text the PDF fonts can't draw (Chinese, Arabic, emoji…) is drawn by the
// browser on the site. Node has no canvas, so the writer's own fallback is
// used ("?"), and what was missed is noted so the tool can say so.
const missed = new Set();
export function textImage(text) { if (missed.size < 1000) missed.add(text); return null; }
export function takeMissed() { const out = [...missed]; missed.clear(); return out; }
