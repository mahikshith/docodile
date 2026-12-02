// Geometry for the picture editor: crop boxes, turns and flips, straightening,
// and where a watermark goes. Pure numbers, so it is tested without a browser;
// image-edit-ui.js does the drawing.

export const ASPECTS = { free: 0, '1:1': 1, '4:5': 4 / 5, '4:3': 4 / 3, '3:2': 3 / 2, '16:9': 16 / 9, '9:16': 9 / 16, a4: 1 / Math.SQRT2 };

// The biggest box of the given shape (width ÷ height) in the middle of the picture.
export function aspectBox(width, height, ratio) {
  if (!ratio) return { x: 0, y: 0, w: width, h: height };
  let w = width, h = width / ratio;
  if (h > height) { h = height; w = height * ratio; }
  return { x: (width - w) / 2, y: (height - h) / 2, w, h };
}

// Keep a box inside the picture, at least `min` pixels across, and (when a
// shape is set) of that shape, trimming from the side being dragged.
export function clampBox(box, width, height, ratio = 0, min = 8) {
  let { x, y, w, h } = box;
  w = Math.max(min, Math.min(width, w)); h = Math.max(min, Math.min(height, h));
  if (ratio) { if (w / h > ratio) w = h * ratio; else h = w / ratio; }
  x = Math.max(0, Math.min(width - w, x)); y = Math.max(0, Math.min(height - h, y));
  return { x, y, w, h };
}

// Size of the picture after quarter turns.
export const turnedSize = (width, height, turns) => (turns % 2 ? { width: height, height: width } : { width, height });

// Size of the canvas that holds the whole picture turned by `degrees`.
export function rotatedSize(width, height, degrees) {
  const a = Math.abs(degrees) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  return { width: Math.round(width * c + height * s), height: Math.round(width * s + height * c) };
}

// The biggest upright rectangle (same shape as the picture) that fits inside it
// once turned by `degrees`, so a straightened photo has no empty corners.
export function innerSize(width, height, degrees) {
  const a = Math.abs(degrees) * Math.PI / 180;
  if (a < 1e-6) return { width, height };
  const c = Math.cos(a), s = Math.sin(a);
  const scale = Math.min(width / (width * c + height * s), height / (width * s + height * c));
  return { width: Math.max(1, Math.floor(width * scale)), height: Math.max(1, Math.floor(height * scale)) };
}

// Where to draw a watermark of size tw × th on a w × h picture. Returns
// [{ x, y, angle }] with x, y the centre of the text.
export const SPOTS = ['diagonal', 'center', 'bottom-right', 'bottom-left', 'top-right', 'top-left', 'tiled'];
export function watermarkSpots(w, h, tw, th, where = 'bottom-right') {
  const pad = Math.round(Math.min(w, h) * 0.03);
  const right = w - pad - tw / 2, left = pad + tw / 2, top = pad + th / 2, bottom = h - pad - th / 2;
  if (where === 'diagonal') return [{ x: w / 2, y: h / 2, angle: -Math.atan2(h, w) }];
  if (where === 'center') return [{ x: w / 2, y: h / 2, angle: 0 }];
  if (where === 'top-left') return [{ x: left, y: top, angle: 0 }];
  if (where === 'top-right') return [{ x: right, y: top, angle: 0 }];
  if (where === 'bottom-left') return [{ x: left, y: bottom, angle: 0 }];
  if (where === 'tiled') {
    // A staggered grid at 30°, spaced so copies never touch.
    const stepX = tw * 1.6 + pad * 2, stepY = th * 4 + pad, out = [];
    for (let row = 0, y = -h * 0.25; y < h * 1.25; row++, y += stepY) {
      for (let x = -w * 0.25 + (row % 2) * stepX / 2; x < w * 1.25; x += stepX) out.push({ x, y, angle: -Math.PI / 6 });
    }
    return out;
  }
  return [{ x: right, y: bottom, angle: 0 }];
}

// Text size in pixels for a watermark: small, medium or large, by picture size.
export function watermarkSize(w, h, size = 'medium', where = 'bottom-right') {
  const base = Math.min(w, h) * ({ small: 0.035, medium: 0.06, large: 0.1 }[size] || 0.06);
  return Math.max(10, Math.round(where === 'diagonal' ? base * 1.8 : base));
}

export const editedName = (name, suffix, ext) => (name.replace(/\.[^.]+$/, '') || 'image') + suffix + '.' + ext;

// ---------- Looks: black and white, sepia, brightness and friends ----------
export const LOOKS = { none: {}, bw: { grey: true }, sepia: { sepia: true }, negative: { invert: true }, faded: { contrast: -18, brightness: 8, saturation: -30 }, vivid: { saturation: 35, contrast: 10 } };
// Changes the pixels in place. brightness, contrast and saturation run from
// -100 to 100, with 0 leaving the picture alone. See-through stays as it is.
export function applyLook(data, { look = 'none', brightness = 0, contrast = 0, saturation = 0 } = {}) {
  const preset = LOOKS[look] || {};
  const b = 1 + Math.max(-100, Math.min(100, brightness + (preset.brightness || 0))) / 100;
  const c = Math.max(-100, Math.min(100, contrast + (preset.contrast || 0))) * 2.55;
  const cf = (259 * (c + 255)) / (255 * (259 - c));
  const s = 1 + Math.max(-100, Math.min(100, saturation + (preset.saturation || 0))) / 100;
  const plain = b === 1 && c === 0 && s === 1;
  if (plain && !preset.grey && !preset.sepia && !preset.invert) return data;
  for (let i = 0; i < data.length; i += 4) {
    let r = data[i], g = data[i + 1], bl = data[i + 2];
    if (preset.invert) { r = 255 - r; g = 255 - g; bl = 255 - bl; }
    if (preset.grey) { r = g = bl = 0.299 * r + 0.587 * g + 0.114 * bl; }
    else if (preset.sepia) { const R = 0.393 * r + 0.769 * g + 0.189 * bl, G = 0.349 * r + 0.686 * g + 0.168 * bl, B = 0.272 * r + 0.534 * g + 0.131 * bl; r = R; g = G; bl = B; }
    if (!plain) {
      if (s !== 1) { const grey = 0.299 * r + 0.587 * g + 0.114 * bl; r = grey + (r - grey) * s; g = grey + (g - grey) * s; bl = grey + (bl - grey) * s; }
      if (c !== 0) { r = cf * (r - 128) + 128; g = cf * (g - 128) + 128; bl = cf * (bl - 128) + 128; }
      if (b !== 1) { r *= b; g *= b; bl *= b; }
    }
    data[i] = r; data[i + 1] = g; data[i + 2] = bl; // a clamped array rounds and limits for us
  }
  return data;
}

// ---------- Borders and round corners ----------
export const BORDERS = { none: 0, thin: 0.02, medium: 0.05, thick: 0.1 };
export const CORNERS = { square: 0, soft: 0.04, round: 0.12, circle: 0.5 };
// The framed picture's size, the border width and the corner radius in
// pixels. A circle crops to the middle square first.
export function frameShape(width, height, { border = 'none', corners = 'square' } = {}) {
  const circle = corners === 'circle';
  const inner = circle ? { width: Math.min(width, height), height: Math.min(width, height) } : { width, height };
  const side = Math.min(inner.width, inner.height);
  const pad = Math.round(side * (BORDERS[border] ?? 0));
  const outer = { width: inner.width + pad * 2, height: inner.height + pad * 2 };
  return { inner, pad, width: outer.width, height: outer.height, radius: circle ? Math.min(outer.width, outer.height) / 2 : Math.round(Math.min(outer.width, outer.height) * (CORNERS[corners] ?? 0)) };
}
