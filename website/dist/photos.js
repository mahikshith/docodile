// Several photos into one Word file (one per page) or one deck (one per slide).
// Photos arrive upright and as JPEG or PNG (see imageBytes in pdf-ui.js).
import { imageBlock, imageSize } from './conv-doc.js';
import { toDocx } from './docx-write.js';
import { writePptx } from './pptx-write.js';
import { wipeImage } from './image-meta.js';

// Camera details and GPS would ride along byte for byte, so they go first.
const clean = (bytes) => { try { return wipeImage(bytes, { keepColorProfile: true }).bytes; } catch { return bytes; } };

export async function photosToDocx(images) {
  const blocks = [];
  for (const [i, image] of images.entries()) {
    const block = await imageBlock(clean(image.bytes), image.type, { alt: 'Photo ' + (i + 1) });
    if (!block) continue;
    if (blocks.length) blocks.push({ t: 'break' });
    blocks.push({ ...block, align: 'center' });
  }
  if (!blocks.length) throw new Error('None of these photos could be read.');
  return toDocx({ blocks });
}

// shape: 'wide' keeps 16:9 slides; 'fit' sizes the deck to the first photo.
export async function photosToPptx(images, { shape = 'wide' } = {}) {
  const sized = images.map((image) => ({ bytes: clean(image.bytes), type: image.type, size: imageSize(image.bytes) })).filter((i) => i.size?.width && i.size?.height);
  if (!sized.length) throw new Error('None of these photos could be read.');
  let width = 960, height = 540;
  if (shape === 'fit') { const r = sized[0].size.width / sized[0].size.height; if (r >= 1) height = Math.round(width / r); else { height = 720; width = Math.round(height * r); } }
  const slides = sized.map(({ bytes, type, size }) => {
    const scale = Math.min(width / size.width, height / size.height);
    const w = size.width * scale, h = size.height * scale;
    return { background: '000000', items: [{ type: 'image', bytes, mime: type, x: (width - w) / 2, y: (height - h) / 2, w, h }] };
  });
  return writePptx({ width, height, slides });
}
