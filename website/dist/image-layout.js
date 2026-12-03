// Layout maths for joining pictures into one and cutting one into tiles.
// No canvas here, so it can be tested on its own.

export const MAX_JOIN_IMAGES = 30;
export const MAX_SIDE = 16000;
export const MAX_AREA = 100_000_000;
export const GAPS = { none: 0, thin: 0.01, wide: 0.03 };

// sizes: [{ width, height }] → { width, height, spots: [{ x, y, width, height }], shrunk }.
// "side" lines pictures up at one height, "stack" at one width, and "grid"
// fills rows of `columns` pictures, each row stretched to the same width.
export function joinLayout(sizes, { way = 'side', columns = 2, gap = 'none' } = {}) {
  if (sizes.length < 2) throw new Error('Add at least two pictures.');
  if (sizes.length > MAX_JOIN_IMAGES) throw new Error('Up to ' + MAX_JOIN_IMAGES + ' pictures at a time.');
  const ratio = (size) => size.width / size.height;
  let rows, across;
  if (way === 'stack') { rows = sizes.map((size) => [size]); across = Math.min(...sizes.map((size) => size.width)); }
  else if (way === 'grid') {
    rows = []; for (let i = 0; i < sizes.length; i += columns) rows.push(sizes.slice(i, i + columns));
    across = Math.min(...sizes.map((size) => size.width)) * Math.min(columns, sizes.length);
  } else { rows = [sizes]; across = Math.min(...sizes.map((size) => size.height)) * sizes.reduce((sum, size) => sum + ratio(size), 0); }
  const space = Math.round(across * (GAPS[gap] ?? 0));
  const build = (scale) => {
    const width = Math.max(1, Math.round(across * scale)), pad = Math.round(space * scale), spots = [];
    let y = pad;
    for (const row of rows) {
      // A short last row in a grid keeps the cell size of a full row.
      const cells = way === 'grid' ? columns : row.length;
      const free = width - pad * (cells + 1), total = row.reduce((sum, size) => sum + ratio(size), 0) * (way === 'grid' && row.length < columns ? columns / row.length : 1);
      const height = Math.max(1, Math.round(free / total));
      let x = pad;
      row.forEach((size, i) => {
        const last = i === row.length - 1 && !(way === 'grid' && row.length < columns);
        const wide = last ? width - pad - x : Math.max(1, Math.round(height * ratio(size)));
        spots.push({ x, y, width: wide, height }); x += wide + pad;
      });
      y += height + pad;
    }
    return { width, height: y, spots };
  };
  let out = build(1);
  const scale = Math.min(1, MAX_SIDE / out.width, MAX_SIDE / out.height, Math.sqrt(MAX_AREA / (out.width * out.height)));
  if (scale < 1) out = build(scale * 0.999);
  return { ...out, shrunk: scale < 1 };
}

// Cuts a width × height picture into columns × rows tiles that cover it
// exactly: the last column and row take up any odd pixels.
export function splitTiles(width, height, columns, rows) {
  columns = Math.round(columns); rows = Math.round(rows);
  if (!(columns >= 1 && rows >= 1) || columns * rows < 2) throw new Error('Pick at least two tiles.');
  if (columns > 10 || rows > 50) throw new Error('Up to 10 across and 50 down.');
  if (width < columns || height < rows) throw new Error('This picture is too small to cut that many ways.');
  const tiles = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < columns; c++) {
    const x = Math.round(c * width / columns), y = Math.round(r * height / rows);
    tiles.push({ x, y, width: Math.round((c + 1) * width / columns) - x, height: Math.round((r + 1) * height / rows) - y, row: r + 1, column: c + 1 });
  }
  return tiles;
}

// How many pieces a tall picture needs so each is at most `ratio` times as
// tall as it is wide (a long screenshot into pages).
export const piecesFor = (width, height, ratio) => Math.max(1, Math.min(50, Math.ceil(height / (width * ratio) - 0.02)));

export function tileName(name, tile, columns, rows) {
  const base = name.replace(/\.[^.]+$/, '') || 'picture';
  const digits = String(columns * rows).length;
  return base + '-' + (rows === 1 || columns === 1 ? String((tile.row - 1) * columns + tile.column).padStart(digits, '0') : 'row' + tile.row + '-' + tile.column);
}
