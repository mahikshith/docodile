// Lazy loaders for the vendored engines. Nothing here downloads until a tool
// needs it, and everything comes from this site's own /vendor folder.
const cache = new Map();
const once = (key, load) => { if (!cache.has(key)) cache.set(key, load().catch((error) => { cache.delete(key); throw error; })); return cache.get(key); };
const base = new URL('./vendor/', import.meta.url);

function script(file, global) {
  return once(file, () => new Promise((resolve, reject) => {
    if (globalThis[global]) { resolve(globalThis[global]); return; }
    const tag = document.createElement('script');
    tag.src = new URL(file, base).href;
    tag.onload = () => globalThis[global] ? resolve(globalThis[global]) : reject(new Error('Couldn’t start ' + file + '.'));
    tag.onerror = () => reject(new Error('Couldn’t load a converter. Check your connection and try again.'));
    document.head.append(tag);
  }));
}

export const pdfLib = () => once('pdf-lib', () => import('./vendor/pdf-lib.esm.min.js'));
export const fontkit = () => script('fontkit.umd.min.js', 'fontkit');
export const marked = () => once('marked', () => import('./vendor/marked.esm.js').then((m) => m.marked));
export const pdfjs = () => once('pdfjs', async () => {
  const lib = await import('./vendor/pdfjs/pdf.min.mjs');
  lib.GlobalWorkerOptions.workerSrc = new URL('pdfjs/pdf.worker.min.mjs', base).href;
  return lib;
});
export const pdfjsOptions = () => ({
  cMapUrl: new URL('pdfjs/cmaps/', base).href, cMapPacked: true,
  standardFontDataUrl: new URL('pdfjs/standard_fonts/', base).href,
  isEvalSupported: false, enableXfa: false,
});
export const fontBytes = (name) => once('font:' + name, () => fetch(new URL('fonts/' + name, base)).then((r) => {
  if (!r.ok) throw new Error('Couldn’t load the PDF font.');
  return r.arrayBuffer();
}));
export const media = () => once('media', () => import('./vendor/media/mediabunny.min.mjs'));
// MP3, FLAC and AAC encoders are only registered when the browser can't encode them itself.
export const mediaEncoder = (codec) => once('encoder:' + codec, async () => {
  const mb = await media();
  if (await mb.canEncodeAudio(codec)) return;
  if (codec === 'mp3') (await import('./vendor/media/mp3-encoder.min.mjs')).registerMp3Encoder();
  else if (codec === 'flac') (await import('./vendor/media/flac-encoder.min.mjs')).registerFlacEncoder();
  else if (codec === 'aac') (await import('./vendor/media/aac-encoder.min.mjs')).registerAacEncoder();
});
export const archive = () => once('archive', async () => {
  const lib = await import('./vendor/libarchive/libarchive.js');
  lib.Archive.init({ workerUrl: new URL('libarchive/worker-bundle.js', base) });
  return lib;
});
// HEIC/HEIF photos (iPhone camera). libheif, LGPL-3.0, shipped unmodified.
export const heif = () => once('heif', async () => {
  // This build wants its WASM ready the moment it starts, so compile it first
  // (async, the page keeps working) and hand it over already built.
  const [factory, module] = await Promise.all([
    script('heif/libheif.js', 'libheif'),
    WebAssembly.compileStreaming(fetch(new URL('heif/libheif.wasm', base))).catch(() => { throw new Error('Couldn’t load the HEIC reader. Check your connection and try again.'); }),
  ]);
  return new Promise((resolve, reject) => {
    factory({
      instantiateWasm: (imports, receive) => receive(new WebAssembly.Instance(module, imports), module),
      onRuntimeInitialized() { resolve(this); },
      onAbort: () => reject(new Error('Couldn’t start the HEIC reader.')),
    });
  });
});
// MathJax (Apache 2.0) draws formulas. It reads its settings from a global
// before it starts, and fetches rarely used LaTeX commands from its own folder.
// MathJax puts <style> blocks in the page as it starts. The site's rules refuse
// them, and the browser reports each one. Formulas are drawn as pictures and
// need none of them, so while it starts they are kept out of the page.
function keepStylesOut() {
  const add = Node.prototype.appendChild, put = Node.prototype.insertBefore;
  Node.prototype.appendChild = function (node) { return node && node.nodeName === 'STYLE' ? node : add.call(this, node); };
  Node.prototype.insertBefore = function (node, before) { return node && node.nodeName === 'STYLE' ? node : put.call(this, node, before); };
  return () => { Node.prototype.appendChild = add; Node.prototype.insertBefore = put; };
}
export const mathjax = () => once('mathjax', () => new Promise((resolve, reject) => {
  globalThis.MathJax = { startup: { typeset: false }, options: { enableMenu: false, enableAssistiveMml: false, enableEnrichment: false }, svg: { fontCache: 'none' } };
  const tag = document.createElement('script'), done = keepStylesOut();
  tag.src = new URL('mathjax/tex-mml-svg.js', base).href;
  tag.onload = () => globalThis.MathJax?.startup?.promise ? globalThis.MathJax.startup.promise.then(() => resolve(globalThis.MathJax), reject).finally(done) : (done(), reject(new Error('Couldn’t start the formula engine.')));
  tag.onerror = () => { done(); reject(new Error('Couldn’t load the formula engine. Check your connection and try again.')); };
  document.head.append(tag);
}));
// QR codes: text goes in as UTF-8, so accents survive.
export const qr = () => once('qr', () => import('./vendor/qr/qrcode.mjs').then((m) => { const qrcode = m.default; qrcode.stringToBytes = (text) => [...new TextEncoder().encode(text)]; return qrcode; }));
export const fflate = () => once('fflate', () => import('./vendor/fflate.mjs'));
// TIFF reader (UTIF.js, MIT). It expects a global "pako" for squeezed files;
// fflate does that job here.
export const utif = () => once('utif', async () => {
  const { decompressSync } = await fflate();
  globalThis.pako ||= { inflate: (bytes) => decompressSync(bytes) };
  return script('utif.js', 'UTIF');
});
export const tesseract = () => once('tesseract', () => import('./vendor/tesseract/tesseract.esm.min.js').then((m) => m.default || m));
export const tesseractPaths = () => ({ workerPath: new URL('tesseract/worker.min.js', base).href, corePath: new URL('tesseract/core/', base).href, langPath: new URL('tesseract/lang/', base).href, gzip: true });

// Text the PDF fonts can't draw (emoji, Chinese, Japanese, Korean, Arabic…),
// drawn by the browser with the device's own fonts and returned as a PNG.
const textImages = new Map();
export function textImage(text, { bold = false, color = '1A1A1F' } = {}) {
  const key = text + '|' + bold + '|' + color;
  if (textImages.has(key)) return textImages.get(key);
  const em = 64, canvas = document.createElement('canvas'), context = canvas.getContext('2d');
  const font = (bold ? '700 ' : '') + em + 'px system-ui, "Segoe UI", "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", "Noto Sans CJK SC", sans-serif';
  context.font = font;
  const width = context.measureText(text).width;
  if (!width) { textImages.set(key, null); return null; }
  canvas.width = Math.ceil(width) + 4; canvas.height = Math.ceil(em * 1.5);
  context.font = font; context.fillStyle = '#' + color; context.textBaseline = 'alphabetic';
  context.fillText(text, 2, em * 1.1);
  const raw = atob(canvas.toDataURL('image/png').split(',')[1]), bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  const made = { bytes, width, canvasWidth: canvas.width, height: canvas.height, baseline: em * 1.1, em };
  textImages.set(key, made);
  return made;
}
