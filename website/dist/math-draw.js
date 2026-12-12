// Draws formulas with MathJax (vendored, Apache 2.0): LaTeX or MathML in,
// a picture out. Loaded only when a document has equations in it.
import { mathText, mmlToTex, eachRun } from './math.js';

const clean = (mml) => mml.replace(/ data-(latex|semantic)[\w-]*="[^"]*"/g, '').replace(/ data-mjx-(?!texclass)[\w-]*="[^"]*"/g, '').replace(/ class="[^"]*"/g, '');

export async function texToMml(tex, display, libs) {
  const mj = await libs.mathjax();
  const mml = clean(await mj.tex2mmlPromise(tex, { display: !!display }));
  // LaTeX that doesn't parse is left as the text that was typed.
  if (/<merror/.test(mml)) throw new Error('formula');
  return mml;
}

// MathJax writes style attributes as text, which the site's rules refuse (and
// the browser's console reports each one). While it works, a style attribute
// is set through the element's own style object instead, which is allowed.
async function quietly(work) {
  if (typeof Element === 'undefined') return work();
  const own = Element.prototype.setAttribute;
  Element.prototype.setAttribute = function (name, value) { if (name === 'style' && this.style) this.style.cssText = value; else own.call(this, name, value); };
  try { return await work(); } finally { Element.prototype.setAttribute = own; }
}

const pictures = new Map();
// A PNG of the formula. Sizes are in em (multiples of the text size): width,
// height and how far it hangs below the baseline.
export async function mathPicture(math, libs, { color = '1A1A1F', px = 64 } = {}) {
  const key = (math.tex ?? math.mml) + '|' + !!math.display + '|' + color;
  if (pictures.has(key)) return pictures.get(key);
  const made = (async () => {
    const mj = await libs.mathjax();
    const node = await quietly(() => math.tex !== undefined && !math.mml ? mj.tex2svgPromise(math.tex, { display: !!math.display }) : mj.mathml2svgPromise(math.mml, { display: !!math.display }));
    const svg = node.querySelector ? node.querySelector('svg') : null;
    if (!svg || svg.querySelector('[data-mjx-error]')) return null;
    const box = (svg.getAttribute('viewBox') || '').split(/\s+/).map(Number);
    if (box.length !== 4 || !(box[2] > 0) || !(box[3] > 0)) return null;
    const w = box[2] / 1000, h = box[3] / 1000, d = (box[1] + box[3]) / 1000;
    const width = Math.max(1, Math.ceil(w * px)), height = Math.max(1, Math.ceil(h * px));
    if (width * height > 16_000_000) return null;
    svg.setAttribute('width', width); svg.setAttribute('height', height); svg.removeAttribute('style');
    svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    const text = new XMLSerializer().serializeToString(svg).replace(/currentColor/g, '#' + color);
    const url = URL.createObjectURL(new Blob([text], { type: 'image/svg+xml' }));
    try {
      const image = new Image();
      await new Promise((resolve, reject) => { image.onload = resolve; image.onerror = () => reject(new Error('formula')); image.src = url; });
      const canvas = Object.assign(document.createElement('canvas'), { width, height });
      canvas.getContext('2d').drawImage(image, 0, 0, width, height);
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
      return { bytes: new Uint8Array(await blob.arrayBuffer()), w, h, d, px };
    } finally { URL.revokeObjectURL(url); }
  })().catch(() => null);
  pictures.set(key, made);
  return made;
}

// Gets every formula in a document ready for the format being written:
// `mml` for Word, web pages and e-books, `tex` for Markdown, `pic` for the
// formats that can only hold a picture.
export async function prepareMath(doc, to, libs) {
  const runs = [];
  eachRun(doc, (r) => { if (r.math) runs.push(r); });
  if (!runs.length) return doc;
  const needMml = ['docx', 'html', 'epub'].includes(to), needPic = ['pdf', 'odt', 'rtf', 'pptx'].includes(to);
  for (const r of runs) {
    const m = r.math;
    try {
      if (!m.mml && m.tex !== undefined && (needMml || to === 'txt')) m.mml = await texToMml(m.tex, m.display, libs);
      if ((to === 'md' || to === 'tex') && m.tex === undefined && m.mml) m.tex = mmlToTex(m.mml);
      if (needPic) m.pic = await mathPicture(m, libs, { color: r.color || '1A1A1F' });
    } catch { /* the plain reading in r.text is used */ }
    if (m.mml && (!r.text || r.text === m.tex)) r.text = mathText(m.mml) || r.text;
  }
  // Formats with no inline pictures still get a formula that stands on its own line as a picture.
  if (['odt', 'rtf', 'pptx'].includes(to)) {
    doc.blocks = doc.blocks.map((b) => {
      const only = b.t === 'p' && b.runs.length === 1 && b.runs[0].math?.pic ? b.runs[0] : null;
      if (!only) return b;
      const p = only.math.pic, size = 17;
      return { t: 'img', bytes: p.bytes, mime: 'image/png', width: Math.round(p.w * size), height: Math.round(p.h * size), alt: only.text, align: 'center', ...(b.quote ? { quote: b.quote } : {}) };
    });
  }
  return doc;
}

// Formats that can't hold a picture inside a line get it on a line of its own.
export function liftPictures(doc) {
  const out = [];
  for (const b of doc.blocks) {
    if (!(b.runs || []).some((r) => r.pic)) { out.push(b); continue; }
    let part = [];
    const flush = () => { if (part.some((r) => r.text.trim())) out.push({ ...b, runs: part }); part = []; };
    for (const r of b.runs) {
      if (!r.pic) { part.push(r); continue; }
      flush();
      out.push({ t: 'img', bytes: r.pic.bytes, mime: r.pic.mime, width: Math.round(r.pic.width), height: Math.round(r.pic.height), alt: r.text.trim(), ...(b.quote ? { quote: b.quote } : {}) });
    }
    flush();
  }
  doc.blocks = out;
  for (const b of doc.blocks) if (b.t === 'table') for (const row of b.rows) for (const cell of row) for (const r of cell) delete r.pic;
  return doc;
}
