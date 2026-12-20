// The app's own files: everything it saves goes to Documents › Docodile on the
// phone (Capacitor Filesystem), which the Files screen lists. A small index of
// recent jobs and page thumbnails is kept in this app's local storage, never in
// the log. Nothing here sends a file anywhere; Share hands it to the phone.
import { plugins, cap, kindOf, mimeOf, extOf } from './kit.js';

const FS = plugins.Filesystem;
const DIR = 'DOCUMENTS', FOLDER = 'Docodile';
const CHUNK = 3 * 1024 * 1024; // a multiple of 3, so each piece is whole base64
const RECENT = 'docodile-app-recent', THUMBS = 'docodile-app-thumbs';
export const WHERE = 'Documents › Docodile';
export const available = () => !!FS;
const path = (name) => FOLDER + '/' + name;

const read = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } };
const write = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* full or off: the files are still there */ } };

const base64 = (bytes) => {
  let text = '';
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(text);
};
const unbase64 = (text) => { const bin = atob(text); const out = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i); return out; };
export const safeName = (name) => String(name || 'file').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').trim().slice(0, 180) || 'file';

async function exists(name) {
  try { await FS.stat({ path: path(name), directory: DIR }); return true; } catch { return false; }
}
async function freeName(name) {
  const dot = name.lastIndexOf('.'), stem = dot > 0 ? name.slice(0, dot) : name, ext = dot > 0 ? name.slice(dot) : '';
  for (let n = 0; n < 1000; n++) {
    const candidate = n ? stem + ' (' + n + ')' + ext : name;
    if (!(await exists(candidate))) return candidate;
  }
  return stem + ' ' + Date.now() + ext;
}

// Every file the app saved, newest first.
export async function list() {
  if (!FS) return [];
  try {
    const { files } = await FS.readdir({ path: FOLDER, directory: DIR });
    return files.filter((f) => f.type !== 'directory' && !f.name.startsWith('.'))
      .map((f) => ({ name: f.name, size: Number(f.size) || 0, time: Number(f.mtime) || Number(f.ctime) || 0, uri: f.uri, kind: kindOf(f.name) }))
      .sort((a, b) => b.time - a.time);
  } catch { return []; }
}

// Writes a file in pieces (a big PDF as one base64 string would run the phone
// out of memory) and remembers it as recent. Returns { name, uri, size }.
export async function save(blob, name, { tool } = {}) {
  if (!FS) throw new Error('Saving works in the app on a phone.');
  const file = await freeName(safeName(name));
  const bytes = new Uint8Array(await blob.arrayBuffer());
  await FS.writeFile({ path: path(file), directory: DIR, recursive: true, data: base64(bytes.subarray(0, CHUNK)) });
  for (let i = CHUNK; i < bytes.length; i += CHUNK) await FS.appendFile({ path: path(file), directory: DIR, data: base64(bytes.subarray(i, i + CHUNK)) });
  const { uri } = await FS.getUri({ path: path(file), directory: DIR });
  const recent = read(RECENT, []).filter((r) => r.name !== file);
  recent.unshift({ name: file, tool: tool || '', time: Date.now(), size: bytes.length });
  write(RECENT, recent.slice(0, 40));
  thumbFrom(new Blob([bytes], { type: blob.type || mimeOf(file) }), file).catch(() => {});
  return { name: file, uri, size: bytes.length };
}

// The latest files for Home: the recent list, kept to files that are still there.
export async function recent(limit = 8) {
  const files = await list();
  const byName = new Map(files.map((f) => [f.name, f]));
  const kept = read(RECENT, []).filter((r) => byName.has(r.name));
  const out = kept.map((r) => ({ ...byName.get(r.name), tool: r.tool, time: r.time }));
  for (const f of files) if (out.length < limit && !out.some((o) => o.name === f.name)) out.push(f);
  return out.slice(0, limit);
}

export async function uriOf(name) { return (await FS.getUri({ path: path(name), directory: DIR })).uri; }

// The file's bytes. The app's local server reads its own files fastest; if that
// fails, the Filesystem plugin reads it as base64.
export async function blobOf(name) {
  const type = mimeOf(name);
  try {
    const uri = await uriOf(name);
    const response = await fetch(cap.convertFileSrc(uri));
    if (response.ok) return new Blob([await response.arrayBuffer()], { type });
  } catch { /* fall back below */ }
  const { data } = await FS.readFile({ path: path(name), directory: DIR });
  return data instanceof Blob ? data : new Blob([unbase64(data)], { type });
}
export async function fileOf(name) { return new File([await blobOf(name)], name, { type: mimeOf(name) }); }

export async function remove(name) {
  await FS.deleteFile({ path: path(name), directory: DIR });
  forget(name);
}
export async function rename(from, to) {
  const clean = safeName(to);
  const target = extOf(clean) ? clean : clean + (extOf(from) ? '.' + extOf(from) : '');
  if (target === from) return from;
  if (await exists(target)) throw new Error('There’s already a file called ' + target + '.');
  await FS.rename({ from: path(from), to: path(target), directory: DIR, toDirectory: DIR });
  write(RECENT, read(RECENT, []).map((r) => r.name === from ? { ...r, name: target } : r));
  const thumbs = read(THUMBS, {});
  if (thumbs[from]) { thumbs[target] = thumbs[from]; delete thumbs[from]; write(THUMBS, thumbs); }
  return target;
}
function forget(name) {
  write(RECENT, read(RECENT, []).filter((r) => r.name !== name));
  const thumbs = read(THUMBS, {}); delete thumbs[name]; write(THUMBS, thumbs);
}

export async function share(names, title) {
  const Share = plugins.Share;
  if (!Share) throw new Error('Sharing works in the app on a phone.');
  const files = [];
  for (const name of names) files.push(await uriOf(name));
  await Share.share({ files, title, dialogTitle: title || 'Share' });
}

// ---------- Thumbnails: the first page of a PDF, or a photo, 180 px wide ----------
const WIDTH = 180;
async function toDataUrl(canvas) {
  const blob = canvas.convertToBlob ? await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.72 }) : await new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.72));
  return new Promise((resolve) => { const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.readAsDataURL(blob); });
}
export async function pageImage(bytes, width = WIDTH, pageNumber = 1) {
  const libs = await import('../libs.js');
  const pdfjs = await libs.pdfjs();
  const doc = await pdfjs.getDocument({ data: bytes, ...libs.pdfjsOptions() }).promise;
  try {
    const page = await doc.getPage(Math.min(pageNumber, doc.numPages));
    const base = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: width / base.width });
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(viewport.width); canvas.height = Math.ceil(viewport.height);
    const context = canvas.getContext('2d');
    context.fillStyle = '#fff'; context.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: context, viewport }).promise;
    return { canvas, pages: doc.numPages };
  } finally { doc.destroy(); }
}
export async function makeThumb(blob, name) {
  const kind = kindOf(name);
  if (kind === 'pdf') return toDataUrl((await pageImage(new Uint8Array(await blob.arrayBuffer()))).canvas);
  if (kind === 'image' && !/hei[cf]$/i.test(extOf(name))) {
    const bitmap = await createImageBitmap(blob, { imageOrientation: 'from-image' });
    const scale = Math.min(1, (WIDTH * 1.4) / bitmap.width);
    const canvas = new OffscreenCanvas(Math.max(1, Math.round(bitmap.width * scale)), Math.max(1, Math.round(bitmap.height * scale)));
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    return toDataUrl(canvas);
  }
  return null;
}
async function thumbFrom(blob, name) {
  const url = await makeThumb(blob, name);
  if (!url) return null;
  const thumbs = read(THUMBS, {});
  thumbs[name] = url;
  const names = Object.keys(thumbs);
  for (const old of names.slice(0, Math.max(0, names.length - 40))) delete thumbs[old];
  write(THUMBS, thumbs);
  return url;
}
// A thumbnail already made, at once (or null).
export const thumbNow = (name) => read(THUMBS, {})[name] || null;
// One at a time, so a long list doesn't open twenty PDFs at once.
let queue = Promise.resolve();
export function thumbOf(name) {
  const cached = read(THUMBS, {})[name];
  if (cached) return Promise.resolve(cached);
  if (!['pdf', 'image'].includes(kindOf(name))) return Promise.resolve(null);
  const job = queue.then(() => blobOf(name).then((blob) => thumbFrom(blob, name))).catch(() => null);
  queue = job.then(() => {}, () => {});
  return job;
}
