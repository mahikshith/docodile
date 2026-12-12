// Phone photos of paper → flat, clean pages. Pure pixel work on
// { data, width, height } objects so it runs (and is tested) without a browser.
//   findPage   where the sheet of paper sits in the photo (four corners)
//   warp       cut the sheet out and flatten the perspective
//   clean      even out shadows and uneven light, then Colour / Grey / B&W

export const LOOKS = ['colour', 'grey', 'bw', 'original'];

const luma = (r, g, b) => (r * 299 + g * 587 + b * 114) / 1000;

// Box-averaged grey copy no wider or taller than `longest` pixels.
export function shrinkGray(img, longest = 320) {
  const scale = Math.min(1, longest / Math.max(img.width, img.height));
  const w = Math.max(1, Math.round(img.width * scale)), h = Math.max(1, Math.round(img.height * scale));
  const out = new Float32Array(w * h), count = new Float32Array(w * h), src = img.data;
  for (let y = 0; y < img.height; y++) {
    const ty = Math.min(h - 1, Math.floor(y * scale));
    for (let x = 0; x < img.width; x++) {
      const i = (y * img.width + x) * 4, t = ty * w + Math.min(w - 1, Math.floor(x * scale));
      out[t] += luma(src[i], src[i + 1], src[i + 2]); count[t]++;
    }
  }
  for (let i = 0; i < out.length; i++) out[i] /= count[i] || 1;
  return { gray: out, width: w, height: h, scale };
}

export function otsu(gray) {
  const hist = new Float64Array(256);
  for (const v of gray) hist[Math.max(0, Math.min(255, v | 0))]++;
  const total = gray.length;
  let sum = 0; for (let i = 0; i < 256; i++) sum += i * hist[i];
  // With a clean gap between desk and paper every cut inside the gap scores
  // the same; take the middle of that run, not its dark end.
  let sumB = 0, wB = 0, best = 0, first = 128, last = 128;
  for (let t = 0; t < 256; t++) {
    wB += hist[t]; if (!wB) continue;
    const wF = total - wB; if (!wF) break;
    sumB += t * hist[t];
    const between = wB * wF * (sumB / wB - (sum - sumB) / wF) ** 2;
    if (between > best * (1 + 1e-9)) { best = between; first = last = t; }
    else if (between >= best * (1 - 1e-9)) last = t;
  }
  return (first + last + 1) / 2;
}

// The sheet is the biggest bright patch, preferring the one under the middle
// of the photo. Its outline (convex hull) is cut down to four sides; a corner
// lost in a shadow comes back where the two neighbouring edges meet.
// Returns [topLeft, topRight, bottomRight, bottomLeft] in photo pixels, or
// null when no clear sheet stands out (then the whole photo is used).
export function findPage(img) {
  const { gray, width: w, height: h, scale } = shrinkGray(img);
  const t = otsu(gray);
  // A shadow across the sheet splits it at the first cut (lit paper against
  // everything else), and the lit part alone can look like a whole sheet when
  // the shadow's edge is straight. Paper in shadow is still brighter than most
  // desks, so lower cuts are tried too. A bigger clean outline replaces a
  // smaller one only when the part it adds has writing on it: that is paper
  // in shadow. A part with nothing written on it is desk, and is left out.
  let best = null, clean = null;
  const fine = shrinkGray(img, 640), ink = inkMap(fine.gray, fine.width, fine.height), up = fine.scale / scale;   // writing shows better at twice the size
  for (let step = 0; step <= 8; step++) {
    const found = sheetAt(gray, w, h, t * (1 - 0.08 * step));
    if (!found) continue;
    if (!best || found.fill > best.fill + 0.02) best = found;
    if (found.fill < 0.93) continue;
    if (!clean) clean = found;
    else if (found.area > 1.08 * clean.area && writtenBetween(ink, fine.width, fine.height, clean.corners.map(([x, y]) => [x * up, y * up]), found.corners.map(([x, y]) => [x * up, y * up]))) clean = found;
  }
  best = clean || best;
  if (!best) return null;
  // A hair inside the edge, so no strip of desk shows on the clean page.
  const corners = best.corners, mx = corners.reduce((a, p) => a + p[0], 0) / 4, my = corners.reduce((a, p) => a + p[1], 0) / 4;
  const quad = corners.map(([x, y]) => [x + (mx - x) * 0.012, y + (my - y) * 0.012]).map(([x, y]) => [Math.min(img.width, Math.max(0, x / scale)), Math.min(img.height, Math.max(0, y / scale))]);
  if (quadArea(quad) <= 0.1 * img.width * img.height) return null;
  quad.fill = best.fill;   // how much of the outline the bright patch fills: near 1 for a real sheet
  return quad;
}

// Pixels that are clearly darker than the brightest thing right next to them: writing, at this size.
function inkMap(gray, w, h) {
  const rows = new Float32Array(w * h), ink = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let m = 0; for (let d = -2; d <= 2; d++) { const v = gray[y * w + Math.min(w - 1, Math.max(0, x + d))]; if (v > m) m = v; } rows[y * w + x] = m; }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let m = 0; for (let d = -2; d <= 2; d++) { const v = rows[Math.min(h - 1, Math.max(0, y + d)) * w + x]; if (v > m) m = v; } if (gray[y * w + x] < 0.72 * m && m - gray[y * w + x] >= 32) ink[y * w + x] = 1; }   // by share and by amount: grain and camera noise on a dim desk are neither
  return ink;
}
const inQuad = (q, x, y) => { for (let i = 0; i < 4; i++) { const [x1, y1] = q[i], [x2, y2] = q[(i + 1) % 4]; if ((x2 - x1) * (y - y1) - (y2 - y1) * (x - x1) < 0) return false; } return true; };
// Is there writing in the part of `outer` that `inner` leaves out? The edges themselves (a rim 8 pixels wide) don't count.
function writtenBetween(ink, w, h, inner, outer) {
  const shrink = (q, by) => { const mx = q.reduce((a, p) => a + p[0], 0) / 4, my = q.reduce((a, p) => a + p[1], 0) / 4; return q.map(([x, y]) => { const d = Math.hypot(x - mx, y - my) || 1; return [x + (mx - x) * by / d, y + (my - y) * by / d]; }); };
  const core = shrink(outer, 8), rim = shrink(inner, -8);
  let area = 0, marks = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (inQuad(core, x + 0.5, y + 0.5) && !inQuad(rim, x + 0.5, y + 0.5)) { area++; marks += ink[y * w + x]; }
  return area > 0 && marks > 0.03 * area;
}

// The biggest patch brighter than `cut` and its four-sided outline, in the small picture's pixels.
function sheetAt(gray, w, h, cut) {
  // Rules and dark bars that cross the whole sheet would cut it into strips,
  // so close small gaps in the bright mask before looking for the sheet.
  const bright = close(Uint8Array.from(gray, (v) => v > cut ? 1 : 0), w, h, Math.max(2, Math.round(Math.max(w, h) / 120)));
  const label = new Int32Array(w * h).fill(-1);
  const stack = [];
  let best = null;
  const cx = w >> 1, cy = h >> 1;
  for (let start = 0; start < w * h; start++) {
    if (label[start] !== -1 || !bright[start]) continue;
    let area = 0, centre = false;
    const rows = new Map();
    label[start] = start; stack.push(start);
    while (stack.length) {
      const p = stack.pop(), x = p % w, y = (p - x) / w;
      area++;
      if (Math.abs(x - cx) <= 1 && Math.abs(y - cy) <= 1) centre = true;
      const row = rows.get(y);
      if (!row) rows.set(y, [x, x]); else { if (x < row[0]) row[0] = x; if (x > row[1]) row[1] = x; }
      for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, y > 0 ? p - w : -1, y < h - 1 ? p + w : -1]) {
        if (q >= 0 && label[q] === -1 && bright[q]) { label[q] = start; stack.push(q); }
      }
    }
    const score = area * (centre ? 2 : 1);
    if (!best || score > best.score) best = { score, area, rows };
  }
  if (!best) return null;
  const share = best.area / (w * h);
  if (share < 0.12 || share > 0.97) return null;
  // Pixel edges, not centres, so the outline hugs the sheet.
  const points = [];
  for (const [y, [x0, x1]] of best.rows) points.push([x0, y], [x0, y + 1], [x1 + 1, y], [x1 + 1, y + 1]);
  const corners = fourSides(hull(points), Math.max(w, h));
  if (!corners) return null;
  return { corners, area: best.area, fill: Math.min(1, best.area / (quadArea(corners) || 1)) };
}

// Andrew's monotone chain; returns the hull clockwise on screen (y down).
export function hull(points) {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 3) return p;
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower = [], upper = [];
  for (const q of p) { while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], q) <= 0) lower.pop(); lower.push(q); }
  for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], q) <= 0) upper.pop(); upper.push(q); }
  return lower.slice(0, -1).concat(upper.slice(0, -1));
}

const meet = (a, b, c, d) => {
  const r = [b[0] - a[0], b[1] - a[1]], s = [d[0] - c[0], d[1] - c[1]], den = r[0] * s[1] - r[1] * s[0];
  if (Math.abs(den) < 1e-9) return null;
  const t = ((c[0] - a[0]) * s[1] - (c[1] - a[1]) * s[0]) / den;
  return [a[0] + t * r[0], a[1] + t * r[1]];
};
const triangle = (a, b, c) => Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / 2;

// Cut a convex polygon down to four corners. Each step either replaces a
// short edge with the point where its neighbours meet (adding the least
// area) or drops the vertex that matters least, whichever changes less.
export function fourSides(poly, size) {
  let p = poly.slice();
  if (p.length < 4) return null;
  while (p.length > 4) {
    const n = p.length;
    let best = null;
    for (let i = 0; i < n; i++) {
      const a = p[(i - 1 + n) % n], b = p[i], c = p[(i + 1) % n], d = p[(i + 2) % n];
      const drop = triangle(a, b, c);
      if (!best || drop < best.cost) best = { cost: drop, i, kind: 'drop' };
      const x = meet(a, b, c, d);
      if (x && Math.hypot(x[0] - b[0], x[1] - b[1]) < size && Math.hypot(x[0] - c[0], x[1] - c[1]) < size) {
        // The new corner has to sit outside the edge it replaces.
        const outward = (c[0] - b[0]) * (x[1] - b[1]) - (c[1] - b[1]) * (x[0] - b[0]);
        const add = triangle(b, x, c);
        if (outward < 0 && add < best.cost) best = { cost: add, i, kind: 'meet', x };
      }
    }
    if (best.kind === 'drop') p.splice(best.i, 1);
    else { const i = best.i; p.splice(i, 1, best.x); p.splice((i + 1) % p.length, 1); }
  }
  // Start at the top-left corner, then go clockwise.
  const first = p.reduce((k, q, i) => q[0] + q[1] < p[k][0] + p[k][1] ? i : k, 0);
  return [0, 1, 2, 3].map((k) => p[(first + k) % 4]);
}

// Morphological closing (grow, then shrink) with a square of radius r.
function close(mask, w, h, r) {
  const pass = (src, grow) => {
    const tmp = new Uint8Array(src.length), out = new Uint8Array(src.length);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let v = grow ? 0 : 1;
      for (let k = Math.max(0, x - r); k <= Math.min(w - 1, x + r); k++) { const m = src[y * w + k]; if (grow ? m : !m) { v = grow ? 1 : 0; break; } }
      tmp[y * w + x] = v;
    }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let v = grow ? 0 : 1;
      for (let k = Math.max(0, y - r); k <= Math.min(h - 1, y + r); k++) { const m = tmp[k * w + x]; if (grow ? m : !m) { v = grow ? 1 : 0; break; } }
      out[y * w + x] = v;
    }
    return out;
  };
  return pass(pass(mask, true), false);
}

export const fullQuad = (width, height) => [[0, 0], [width, 0], [width, height], [0, height]];

export function quadArea(q) {
  let a = 0;
  for (let i = 0; i < 4; i++) { const [x1, y1] = q[i], [x2, y2] = q[(i + 1) % 4]; a += x1 * y2 - x2 * y1; }
  return Math.abs(a) / 2;
}

// Output size: the longer of each pair of opposite edges, capped so a page
// stays around 200 dpi on A4.
// With a paper size given (height ÷ width, e.g. √2 for A4), a sheet whose
// shape is near it is drawn at exactly that shape: a photo taken at an angle
// makes the page look shorter than it is.
export function sheetSize(q, longest = 2200, paper = 0) {
  const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  let width = Math.max(d(q[0], q[1]), d(q[3], q[2])), height = Math.max(d(q[0], q[3]), d(q[1], q[2]));
  if (paper) {
    const ratio = height / width, want = ratio >= 1 ? paper : 1 / paper;
    if (Math.abs(Math.log(ratio / want)) < Math.log(1.35)) { if (ratio >= 1) height = width * want; else width = height / want; }
  }
  const scale = Math.min(1, longest / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

// 3×3 homography taking the output rectangle's corners to the quad.
export function homography(quad, width, height) {
  const from = [[0, 0], [width, 0], [width, height], [0, height]];
  const A = [], b = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = from[i], [u, v] = quad[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); b.push(u);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); b.push(v);
  }
  // Gaussian elimination with partial pivoting.
  for (let c = 0; c < 8; c++) {
    let p = c; for (let r = c + 1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    [A[c], A[p]] = [A[p], A[c]]; [b[c], b[p]] = [b[p], b[c]];
    if (Math.abs(A[c][c]) < 1e-12) throw new Error('Those corners don’t make a page. Spread them out.');
    for (let r = c + 1; r < 8; r++) {
      const f = A[r][c] / A[c][c];
      for (let k = c; k < 8; k++) A[r][k] -= f * A[c][k];
      b[r] -= f * b[c];
    }
  }
  const h = new Array(8);
  for (let r = 7; r >= 0; r--) { let s = b[r]; for (let k = r + 1; k < 8; k++) s -= A[r][k] * h[k]; h[r] = s / A[r][r]; }
  return [...h, 1];
}

// Cut the quad out of the photo into a width × height image (bilinear).
export function warp(img, quad, width, height) {
  const H = homography(quad, width, height);
  const out = new Uint8ClampedArray(width * height * 4), src = img.data, sw = img.width, sh = img.height;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const X = x + 0.5, Y = y + 0.5;
      const z = H[6] * X + H[7] * Y + H[8];
      let u = (H[0] * X + H[1] * Y + H[2]) / z - 0.5, v = (H[3] * X + H[4] * Y + H[5]) / z - 0.5;
      u = Math.min(sw - 1, Math.max(0, u)); v = Math.min(sh - 1, Math.max(0, v));
      const x0 = u | 0, y0 = v | 0, x1 = Math.min(sw - 1, x0 + 1), y1 = Math.min(sh - 1, y0 + 1), fx = u - x0, fy = v - y0;
      const a = (y0 * sw + x0) * 4, b = (y0 * sw + x1) * 4, c = (y1 * sw + x0) * 4, d = (y1 * sw + x1) * 4, o = (y * width + x) * 4;
      for (let k = 0; k < 3; k++) out[o + k] = (src[a + k] * (1 - fx) + src[b + k] * fx) * (1 - fy) + (src[c + k] * (1 - fx) + src[d + k] * fx) * fy;
      out[o + 3] = 255;
    }
  }
  return { data: out, width, height };
}

// How bright the paper is around each point: the brightest grey in each
// block, smoothed. Dividing by it removes shadows and a yellow lamp cast.
function paperLight(img, block) {
  const gw = Math.ceil(img.width / block), gh = Math.ceil(img.height / block);
  const grid = new Float32Array(gw * gh), src = img.data;
  for (let y = 0; y < img.height; y += 2) for (let x = 0; x < img.width; x += 2) {
    const i = (y * img.width + x) * 4, g = Math.floor(y / block) * gw + Math.floor(x / block);
    const v = luma(src[i], src[i + 1], src[i + 2]);
    if (v > grid[g]) grid[g] = v;
  }
  // A block that is all ink (a photo, a heading bar) borrows from brighter neighbours.
  for (let pass = 0; pass < 2; pass++) {
    const copy = grid.slice();
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
      let max = 0, sum = 0, n = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const yy = y + dy, xx = x + dx; if (yy < 0 || xx < 0 || yy >= gh || xx >= gw) continue;
        const v = copy[yy * gw + xx]; sum += v; n++; if (v > max) max = v;
      }
      grid[y * gw + x] = pass === 0 ? Math.max(copy[y * gw + x], max * 0.85) : sum / n;
    }
  }
  return { grid, gw, gh };
}

export function clean(img, look = 'colour') {
  if (look === 'original') return img;
  const { width, height, data } = img;
  const block = Math.max(16, Math.round(Math.max(width, height) / 40));
  const { grid, gw, gh } = paperLight(img, block);
  // Paper colour (a lamp's yellow, a cool phone screen) is measured on the
  // brightest pixels and taken out, so the paper comes out white.
  let sr = 0, sg = 0, sb = 0, n = 0;
  for (let i = 0; i < data.length; i += 4 * 7) { const v = luma(data[i], data[i + 1], data[i + 2]); if (v > 150) { sr += data[i] / v; sg += data[i + 1] / v; sb += data[i + 2] / v; n++; } }
  const gain = (c) => n ? Math.min(1.3, Math.max(0.77, n / c)) : 1;
  const kr = gain(sr), kg = gain(sg), kb = gain(sb);
  const out = new Uint8ClampedArray(data.length);
  for (let y = 0; y < height; y++) {
    const gy = Math.min(gh - 1, Math.max(0, (y + 0.5) / block - 0.5)), y0 = gy | 0, y1 = Math.min(gh - 1, y0 + 1), fy = gy - y0;
    for (let x = 0; x < width; x++) {
      const gx = Math.min(gw - 1, Math.max(0, (x + 0.5) / block - 0.5)), x0 = gx | 0, x1 = Math.min(gw - 1, x0 + 1), fx = gx - x0;
      const light = Math.max(40, (grid[y0 * gw + x0] * (1 - fx) + grid[y0 * gw + x1] * fx) * (1 - fy) + (grid[y1 * gw + x0] * (1 - fx) + grid[y1 * gw + x1] * fx) * fy);
      const i = (y * width + x) * 4, f = 255 / light;
      const r = data[i] * f * kr, g = data[i + 1] * f * kg, b = data[i + 2] * f * kb;
      if (look === 'colour') {
        // Paper to white, ink a touch deeper; colours keep their hue.
        out[i] = stretch(r); out[i + 1] = stretch(g); out[i + 2] = stretch(b);
      } else {
        const v = luma(r, g, b);
        const o = look === 'bw' ? (v < 175 ? 0 : 255) : stretch(v);
        out[i] = out[i + 1] = out[i + 2] = o;
      }
      out[i + 3] = 255;
    }
  }
  return { data: out, width, height };
}

const stretch = (v) => v >= 235 ? 255 : v <= 30 ? 0 : (v - 30) * 255 / 205;

// Turn an image a quarter turn clockwise, `turns` times.
export function rotate(img, turns = 1) {
  turns = ((turns % 4) + 4) % 4;
  if (!turns) return img;
  const { width: w, height: h, data } = img;
  const W = turns % 2 ? h : w, H = turns % 2 ? w : h, out = new Uint8ClampedArray(data.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const [X, Y] = turns === 1 ? [h - 1 - y, x] : turns === 2 ? [w - 1 - x, h - 1 - y] : [y, w - 1 - x];
    const i = (y * w + x) * 4, o = (Y * W + X) * 4;
    out[o] = data[i]; out[o + 1] = data[i + 1]; out[o + 2] = data[i + 2]; out[o + 3] = data[i + 3];
  }
  return { data: out, width: W, height: H };
}

// ---------- Tilt, direction and dark pages (used before reading text) ----------

// Dark pixels are slid along each test angle; at the right one, text lines
// pile up into sharp bands. Returns the tilt in degrees (counter-clockwise as
// you look at it), how sharp the bands are there (1 = an even spread, no bands), and
// the usual height of a band in pixels (about the height of a small letter).
export function textBands(gray, width, height, { range = 6, threshold = 140 } = {}) {
  const xs = [], ys = [];
  const stride = Math.max(1, Math.round(Math.sqrt((width * height) / 400000)));
  for (let y = 0; y < height; y += stride) for (let x = 0; x < width; x += stride) if (gray[y * width + x] < threshold) { xs.push(x); ys.push(y); }
  if (xs.length < 50) return { angle: 0, sharp: 1, body: 0 };
  const bins = new Float64Array(Math.ceil((height + width * 2 + 4) / stride) + 2);
  const score = (deg) => {
    const t = Math.tan(deg * Math.PI / 180), off = width;
    bins.fill(0);
    for (let i = 0; i < xs.length; i++) bins[Math.round((ys[i] + xs[i] * t + off) / stride)]++;
    let s = 0; for (let i = 0; i < bins.length; i++) s += bins[i] * bins[i];
    return s;
  };
  const best = (from, to, step) => { let top = from, high = -1; for (let a = from; a <= to + 1e-9; a += step) { const s = score(a); if (s > high) { high = s; top = a; } } return top; };
  const rough = best(-range, range, 0.5);
  const angle = Math.round(best(rough - 0.5, rough + 0.5, 0.05) * 100) / 100;
  const sum = score(angle);
  let first = -1, last = 0, max = 0; bins.forEach((b, i) => { if (b) { if (first < 0) first = i; last = i; } if (b > max) max = b; });
  const span = last - first + 1;   // bands with gaps between them score above 1; an even spread scores 1
  const runs = []; let run = 0;
  for (const b of bins) { if (b >= 0.4 * max) run++; else { if (run) runs.push(run); run = 0; } }
  if (run) runs.push(run);
  runs.sort((a, b) => a - b);
  return { angle, sharp: sum * span / (xs.length * xs.length), body: (runs[runs.length >> 1] || 0) * stride };
}

export const skewAngle = (gray, width, height, options) => textBands(gray, width, height, options).angle;

// The same grey picture with rows and columns swapped (to look for lines that run down the page).
export function transposed(gray, width, height) {
  const out = new (gray.constructor)(gray.length);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) out[x * height + y] = gray[y * width + x];
  return out;
}

// A dark page with light writing (a screenshot in dark mode, a blueprint): most
// of it is dark, and what is bright is thin strokes, not a sheet of paper.
export function isDarkPage(img) {
  const { gray, width: w, height: h } = shrinkGray(img, 320);
  let dark = 0; for (const v of gray) if (v < 100) dark++;
  if (dark < 0.7 * gray.length) return false;
  let solid = 0;
  for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) {
    let all = true;
    for (let dy = -2; dy <= 2 && all; dy++) for (let dx = -2; dx <= 2; dx++) if (gray[(y + dy) * w + x + dx] <= 150) { all = false; break; }
    if (all) solid++;
  }
  return solid < 0.02 * gray.length;
}

export function invert(img) {
  const out = new Uint8ClampedArray(img.data.length), src = img.data;
  for (let i = 0; i < src.length; i += 4) { out[i] = 255 - src[i]; out[i + 1] = 255 - src[i + 1]; out[i + 2] = 255 - src[i + 2]; out[i + 3] = 255; }
  return { data: out, width: img.width, height: img.height };
}

// Is this a photo of a sheet lying on something, worth cutting out? The sheet
// has to stand clear of the picture's edge on two sides or more, and what is
// left outside it has to be plain: bright writing out there means a dark
// banner or sidebar of the page itself, which must not be cut away.
export function sheetStandsOut(img, quad) {
  if (!quad || (quad.fill ?? 1) < 0.9) return false;
  const { width: W, height: H } = img, near = (v, edge) => Math.abs(v - edge) < 0.02 * Math.max(W, H);
  const [a, b, c, d] = quad;
  const flush = [near(a[1], 0) && near(b[1], 0), near(b[0], W) && near(c[0], W), near(c[1], H) && near(d[1], H), near(d[0], 0) && near(a[0], 0)].filter(Boolean).length;
  if (flush > 2) return false;
  const { gray, width: w, height: h, scale } = shrinkGray(img), t = otsu(gray), q = quad.map(([x, y]) => [x * scale, y * scale]);
  const inside = (x, y) => { for (let i = 0; i < 4; i++) { const [x1, y1] = q[i], [x2, y2] = q[(i + 1) % 4]; if ((x2 - x1) * (y - y1) - (y2 - y1) * (x - x1) < -1.5 * Math.hypot(x2 - x1, y2 - y1)) return false; } return true; };
  let out = 0, bright = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (!inside(x + 0.5, y + 0.5)) { out++; if (gray[y * w + x] > t) bright++; }
  return out > 0.03 * w * h && bright < 0.04 * out;
}
