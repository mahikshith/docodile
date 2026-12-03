// Image conversion with the browser's own canvas. Re-encoding writes fresh pixels
// only, so EXIF data (location, camera, dates) never reaches the copy.
import { fileKind } from './actions.js';
import { isHeic, openImage } from './heic.js';

export const MAX_IMAGE_BYTES = 40_000_000;
export const MAX_PIXELS = 100_000_000;
const EXTENSION = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const ENCODABLE = Object.keys(EXTENSION);

// Canvas can save JPG, PNG and WebP. Anything else becomes PNG when "keep" is asked.
export function outputType(inputType, requested) {
  if (requested !== 'keep') return requested;
  // iPhone photos stay photos: HEIC becomes JPG, which opens everywhere.
  if (/^image\/hei[cf]/.test(inputType)) return 'image/jpeg';
  return ENCODABLE.includes(inputType) ? inputType : 'image/png';
}

export function outputName(name, type, suffix = '') {
  const base = name.replace(/\.[^.]+$/, '') || 'image';
  return base + suffix + '.' + EXTENSION[type];
}

export function fitWithin(width, height, longest) {
  if (!longest || Math.max(width, height) <= longest) return { width, height };
  const scale = longest / Math.max(width, height);
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

export function checkImage(file) {
  if (fileKind(file) !== 'image') throw new Error(file.name + ': use JPG, PNG, WebP, GIF, BMP, AVIF or HEIC.');
  if (file.size > MAX_IMAGE_BYTES) throw new Error(file.name + ' is over 40 MB.');
}

export async function convertImage(file, { type = 'keep', quality = 0.9, longest = 0, suffix = '' } = {}) {
  checkImage(file);
  const target = outputType(isHeic(file) ? 'image/heic' : file.type, type);
  let bitmap;
  try { bitmap = await openImage(file); }
  catch { throw new Error('Couldn’t read ' + file.name + '. The file may be damaged.'); }
  if (bitmap.width * bitmap.height > MAX_PIXELS) { bitmap.close(); throw new Error(file.name + ' is over 100 megapixels.'); }
  const size = fitWithin(bitmap.width, bitmap.height, longest);
  const canvas = document.createElement('canvas');
  canvas.width = size.width; canvas.height = size.height;
  const context = canvas.getContext('2d');
  if (target === 'image/jpeg') { context.fillStyle = '#fff'; context.fillRect(0, 0, size.width, size.height); }
  context.imageSmoothingQuality = 'high';
  context.drawImage(bitmap, 0, 0, size.width, size.height);
  bitmap.close();
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, target, target === 'image/png' ? undefined : quality));
  canvas.width = canvas.height = 0;
  if (!blob) throw new Error('Couldn’t save ' + file.name + '.');
  if (blob.type !== target) throw new Error('This browser can’t save ' + EXTENSION[target].toUpperCase() + ' files. Try JPG or PNG.');
  return { blob, name: outputName(file.name, target, suffix), width: size.width, height: size.height, before: file.size };
}

export function formatBytes(bytes) {
  if (bytes < 1000) return bytes + ' B';
  if (bytes < 1_000_000) return Math.round(bytes / 1000) + ' KB';
  return (bytes / 1_000_000).toFixed(1) + ' MB';
}

// Avoid two downloads called photo.jpg in one batch.
export function uniqueNames(names) {
  const seen = new Map();
  return names.map((name) => {
    const count = seen.get(name.toLowerCase()) || 0;
    seen.set(name.toLowerCase(), count + 1);
    return count ? name.replace(/(\.[^.]+)$/, ' ' + (count + 1) + '$1') : name;
  });
}

// ---------- Compress to a target size ----------
// encode(quality, scale) → Promise<Blob>. Finds the best quality that fits
// under `target` bytes at full size; when even low quality is too big, the
// picture is made smaller and the search runs again.
export async function searchSize(encode, target, { lossy = true, min = 0.3, max = 0.95, rounds = 8 } = {}) {
  let scale = 1, best = null;
  for (let round = 0; round < rounds; round++) {
    if (!lossy) {
      const blob = await encode(1, scale);
      if (blob.size <= target) return { blob, quality: 1, scale };
      scale *= Math.max(0.3, Math.min(0.9, Math.sqrt(target / blob.size) * 0.95));
      continue;
    }
    let lo = min, hi = max, fit = null;
    const top = await encode(hi, scale);
    if (top.size <= target) return { blob: top, quality: hi, scale };
    const bottom = await encode(lo, scale);
    if (bottom.size <= target) {
      fit = { blob: bottom, quality: lo, scale };
      for (let i = 0; i < 6; i++) {
        const mid = (lo + hi) / 2, blob = await encode(mid, scale);
        if (blob.size <= target) { lo = mid; fit = { blob, quality: mid, scale }; } else hi = mid;
      }
      return fit;
    }
    best = { blob: bottom, quality: lo, scale };
    scale *= Math.max(0.3, Math.min(0.9, Math.sqrt(target / bottom.size) * 0.95));
  }
  return best; // still too big after every round: the smallest we managed
}

export async function compressToSize(file, target, { type = 'keep', suffix = '-small' } = {}) {
  checkImage(file);
  // A size limit is about photos, so "keep" means JPG unless the picture is a WebP.
  const want = type !== 'keep' ? type : file.type === 'image/webp' ? 'image/webp' : 'image/jpeg';
  const bitmap = await openImage(file).catch(() => { throw new Error('Couldn’t read ' + file.name + '. The file may be damaged.'); });
  try {
    const encode = async (quality, scale) => {
      const canvas = new OffscreenCanvas(Math.max(1, Math.round(bitmap.width * scale)), Math.max(1, Math.round(bitmap.height * scale)));
      const c = canvas.getContext('2d');
      if (want === 'image/jpeg') { c.fillStyle = '#fff'; c.fillRect(0, 0, canvas.width, canvas.height); }
      c.imageSmoothingQuality = 'high';
      c.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      return canvas.convertToBlob({ type: want, quality });
    };
    const found = await searchSize(encode, target, { lossy: want !== 'image/png' });
    const width = Math.round(bitmap.width * found.scale), height = Math.round(bitmap.height * found.scale);
    return { blob: found.blob, name: outputName(file.name, want, suffix), width, height, before: file.size, missed: found.blob.size > target };
  } finally { bitmap.close(); }
}
