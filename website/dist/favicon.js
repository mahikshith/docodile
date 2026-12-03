// A favicon set from one picture: the .ico file, PNG sizes, a web app manifest
// and the HTML to paste. Pure bytes and text here; the page draws the PNGs.

export const ICON_FILES = [
  { name: 'favicon-16x16.png', size: 16 },
  { name: 'favicon-32x32.png', size: 32 },
  { name: 'favicon-48x48.png', size: 48 },
  { name: 'apple-touch-icon.png', size: 180, solid: true },
  { name: 'android-chrome-192x192.png', size: 192 },
  { name: 'android-chrome-512x512.png', size: 512 },
];
export const ICO_SIZES = [16, 32, 48];

// An .ico holding PNG images (every browser and Windows since Vista read these).
export function buildIco(images) {
  const header = 6, entry = 16;
  const total = header + entry * images.length + images.reduce((sum, image) => sum + image.bytes.length, 0);
  const out = new Uint8Array(total), view = new DataView(out.buffer);
  view.setUint16(2, 1, true); view.setUint16(4, images.length, true);
  let offset = header + entry * images.length;
  images.forEach((image, i) => {
    const at = header + entry * i;
    out[at] = image.size >= 256 ? 0 : image.size; out[at + 1] = image.size >= 256 ? 0 : image.size;
    view.setUint16(at + 4, 1, true); view.setUint16(at + 6, 32, true);
    view.setUint32(at + 8, image.bytes.length, true); view.setUint32(at + 12, offset, true);
    out.set(image.bytes, offset); offset += image.bytes.length;
  });
  return out;
}

// Read an .ico back: [{ size, bytes }]. Used by the tests.
export function readIco(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint16(0, true) !== 0 || view.getUint16(2, true) !== 1) throw new Error('Not an .ico file.');
  return Array.from({ length: view.getUint16(4, true) }, (_, i) => {
    const at = 6 + 16 * i, length = view.getUint32(at + 8, true), offset = view.getUint32(at + 12, true);
    return { size: bytes[at] || 256, bytes: bytes.slice(offset, offset + length) };
  });
}

const attr = (text) => String(text).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

export function manifest({ name = '', color = '#ffffff' } = {}) {
  const app = { name: name.trim() || 'My site', short_name: (name.trim() || 'My site').slice(0, 12), icons: [
    { src: '/android-chrome-192x192.png', sizes: '192x192', type: 'image/png' },
    { src: '/android-chrome-512x512.png', sizes: '512x512', type: 'image/png' },
  ], theme_color: color, background_color: color, display: 'standalone' };
  return JSON.stringify(app, null, 2) + '\n';
}

export function snippet({ svg = false, color = '#ffffff' } = {}) {
  return [
    '<link rel="icon" href="/favicon.ico" sizes="48x48">',
    svg ? '<link rel="icon" href="/favicon.svg" type="image/svg+xml">' : null,
    '<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png">',
    '<link rel="icon" type="image/png" sizes="16x16" href="/favicon-16x16.png">',
    '<link rel="apple-touch-icon" href="/apple-touch-icon.png">',
    '<link rel="manifest" href="/site.webmanifest">',
    '<meta name="theme-color" content="' + attr(color) + '">',
  ].filter(Boolean).join('\n') + '\n';
}

// Where to draw a w × h picture in a square of `size`, keeping its shape, with
// `pad` (0 to 0.3) of the square left empty around it.
export function fitSquare(w, h, size, pad = 0) {
  const inner = size * (1 - 2 * pad), scale = inner / Math.max(w, h);
  const dw = w * scale, dh = h * scale;
  return { x: (size - dw) / 2, y: (size - dh) / 2, w: dw, h: dh };
}
