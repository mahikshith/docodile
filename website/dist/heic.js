// HEIC and HEIF photos, as taken by iPhones. Browsers other than Safari can't
// open them, so the main picture is decoded with libheif and handed back as a
// normal ImageBitmap. Rotation and mirroring stored in the file are applied.
import { heif } from './libs.js';

export const isHeic = (file) => /\.(heic|heif)$/i.test(file?.name || '') || /^image\/hei[cf]/.test(file?.type || '');

export async function heicBitmap(file) {
  const lib = await heif();
  const decoder = new lib.HeifDecoder();
  const images = decoder.decode(new Uint8Array(await file.arrayBuffer()));
  if (!images.length) throw new Error('Couldn’t read this HEIC photo. It may be damaged.');
  try {
    const image = images.find((i) => i.is_primary()) || images[0];
    const width = image.get_width(), height = image.get_height();
    if (width * height > 100_000_000) throw new Error('That photo is over 100 megapixels.');
    const pixels = new ImageData(width, height);
    await new Promise((resolve, reject) => image.display(pixels, (done) => done ? resolve() : reject(new Error('Couldn’t read this HEIC photo.'))));
    return await createImageBitmap(pixels);
  } finally {
    images.forEach((i) => i.free());
  }
}

// A HEIC photo as a PNG blob, for places that want a file rather than pixels.
export async function heicToPng(file) {
  const bitmap = await heicBitmap(file);
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
  canvas.getContext('2d').drawImage(bitmap, 0, 0);
  bitmap.close();
  return canvas.convertToBlob({ type: 'image/png' });
}

// Any picture as an upright ImageBitmap, HEIC included.
export const openImage = (file) => isHeic(file) ? heicBitmap(file) : createImageBitmap(file, { imageOrientation: 'from-image' });
