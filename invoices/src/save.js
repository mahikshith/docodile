// Getting files out: a download, a zip when there are several, or the phone's share sheet.
import { replaceEntry, writeZip } from './office-zip.js';
import { note } from './log.js';
import { toast } from './kit.js';

export const TYPES = { pdf: 'application/pdf', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', csv: 'text/csv;charset=utf-8', json: 'application/json', xml: 'application/xml', txt: 'text/plain;charset=utf-8', md: 'text/markdown;charset=utf-8', zip: 'application/zip', ics: 'text/calendar' };
const ending = (name) => (/\.([a-z0-9]{1,5})$/i.exec(name) || ['', ''])[1].toLowerCase();
export const blobOf = (data, name) => data instanceof Blob ? data : new Blob([data], { type: TYPES[ending(name)] || 'application/octet-stream' });
// A name every system takes: no slashes or control letters, not too long, never empty, never one Windows keeps for itself.
export function safeName(name, fallback = 'invoice') {
  let out = String(name || '').normalize('NFC').replace(/[\\/:*?"<>|\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]+/g, '-').replace(/\s+/g, ' ').replace(/^[-. ]+|[-. ]+$/g, '');
  out = Array.from(out).slice(0, 100).join('').trim();
  if (!out) return fallback;
  return /^(con|prn|aux|nul|com\d|lpt\d)$/i.test(out) ? '_' + out : out;
}
export function uniqueNames(names) {
  const used = new Set();
  return names.map((name) => { const dot = name.lastIndexOf('.'), base = dot > 0 ? name.slice(0, dot) : name, ext = dot > 0 ? name.slice(dot) : ''; let out = name; for (let n = 2; used.has(out.toLowerCase()); n++) out = base + ' (' + n + ')' + ext; used.add(out.toLowerCase()); return out; });
}
// The Android app brings its own way to save (phone/web/phone.js); it says itself where the file went.
export const phone = () => globalThis.docodilePhone;
export const saved = (words = 'Saved. Look in your downloads.') => { if (!phone()) toast(words); };
export function download(data, name) {
  const blob = blobOf(data, name);
  note('save', 'Saved a file', { kind: ending(name), bytes: blob.size });
  if (phone()) return phone().save(blob, name);
  const url = URL.createObjectURL(blob), link = document.createElement('a');
  link.href = url; link.download = name; document.body.append(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
  return blob;
}
// [{ data, name }]: one file as it is, several in a zip.
export async function downloadAll(files, zipName) {
  if (files.length === 1) return download(files[0].data, files[0].name);
  const names = uniqueNames(files.map((f) => f.name)), entries = new Map();
  for (const [i, f] of files.entries()) replaceEntry(entries, names[i], new Uint8Array(await blobOf(f.data, f.name).arrayBuffer()));
  return download(new Blob([writeZip(entries)], { type: TYPES.zip }), zipName);
}
const asFile = (data, name) => new File([blobOf(data, name)], name, { type: blobOf(data, name).type.split(';')[0] });
export function canShare(name = 'a.pdf') { try { return !!navigator.canShare?.({ files: [new File([new Uint8Array(1)], name, { type: TYPES[ending(name)] })] }); } catch { return false; } }
// True when it was handed over; false when the person closed the share sheet.
export async function shareFile(data, name, words = {}) {
  try { await navigator.share({ files: [asFile(data, name)], ...words }); note('save', 'Shared a file', { kind: ending(name) }); return true; }
  catch (error) { if (error?.name === 'AbortError') return false; throw error; }
}
export async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; }
  catch {
    const box = document.createElement('textarea'), home = [...document.querySelectorAll('dialog[open]')].pop() || document.body;
    box.value = text; box.className = 'off-screen'; home.append(box); box.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch { ok = false; }
    box.remove(); return ok;
  }
}
