// Search across every tool and every conversion route, in the words people
// actually type. "pdf to word", "mp3", "shrink pdf", "cite a website",
// "iphone photo" and "photo to text" all land on the right thing.
//
// How it ranks: any word may match. A word in a tool's name counts most,
// then its tags, then its description. One wrong, missing or swapped letter
// is forgiven in longer words. Filler ("a", "my", "how do i") is dropped,
// everyday words are mapped to the site's words (shrink → compress, iphone →
// heic), a few phrases point straight at a tool (photo to text → OCR), and
// each popular tool carries a small hand-set weight so Merge outranks Bates.
// There are no analytics: the weights are picked by hand.
import { tools } from './tools.js';
import { FORMATS, targets } from './convert.js';

// Words people type for a format, beyond its id and label.
const WORDS = {
  docx: ['word', 'doc', 'docx'], pptx: ['powerpoint', 'ppt', 'slides', 'pptx'], xlsx: ['excel', 'xls', 'xlsx', 'spreadsheet'],
  jpg: ['jpg', 'jpeg'], md: ['markdown', 'md'], txt: ['text', 'txt'], html: ['html', 'web page', 'webpage', 'htm'],
  tgz: ['tar.gz', 'tgz'], tbz2: ['tar.bz2', 'tbz2'], txz: ['tar.xz', 'txz'], epub: ['epub', 'ebook', 'e-book'],
  srt: ['srt', 'subtitles'], vtt: ['vtt', 'webvtt'], m4a: ['m4a', 'aac', 'apple audio'], mp4: ['mp4', 'video'],
  ogg: ['ogg'], opus: ['opus'], tiff: ['tiff', 'tif'], ico: ['ico', 'icon', 'favicon'], '7z': ['7z', '7zip', '7-zip'],
  heic: ['heic', 'heif'],
};
const words = (id) => WORDS[id] || [id, FORMATS[id].label.toLowerCase()];

export function formatFromWords(text) {
  const t = text.trim().toLowerCase().replace(/^\./, '');
  if (!t) return null;
  return Object.keys(FORMATS).find((id) => words(id).includes(t)) || null;
}

// Words that say nothing about which tool: dropped before matching.
const FILLER = new Set(['to', 'into', '2', 'a', 'an', 'the', 'my', 'me', 'i', 'file', 'files', 'convert', 'from', 'of', 'for', 'with', 'and', 'or', 'on', 'in', 'it', 'this', 'that', 'how', 'do', 'can', 'want', 'need', 'please', 'some', 'online', 'free', 'tool', 'tools', 'app', 'document', '->', '→']);
// Everyday words mapped onto the words the site uses. A user word keeps
// counting as itself too.
const SYNONYMS = {
  shrink: ['compress'], smaller: ['compress'], reduce: ['compress'], squeeze: ['compress'], minify: ['compress'], tiny: ['compress'],
  combine: ['merge'], join: ['merge'], stitch: ['merge'],
  iphone: ['heic'], ios: ['heic'], apple: ['heic'],
  cite: ['citation'], citing: ['citation'], cited: ['citation'], references: ['reference'], bibliography: ['citation'],
  bill: ['invoice'], bills: ['invoice'], billing: ['invoice'], invoices: ['invoice'],
  mp3: ['audio'], music: ['audio'], song: ['audio'], sound: ['audio'],
  esign: ['sign'], signature: ['sign'], autograph: ['sign'],
  picture: ['image'], pictures: ['image'], photo: ['image'], photos: ['image'], pic: ['image'], pics: ['image'],
  password: ['protect'], encrypt: ['protect'], decrypt: ['unlock'],
  unzip: ['archives', 'unpack'], zip: ['archives'],
};
// Phrases that say exactly what someone wants, with the tool they mean.
// Matched against the whole query; the bonus beats any word score.
const INTENTS = [
  [/\b(photo|picture|image|screenshot|scan|scanned|camera|jpe?g|png)s?\b.*\btext\b|\bocr\b|\b(read|copy|extract|get)\b.*\btext\b.*\b(photo|picture|image|scan)/, 'ocr'],
  [/\bcit(e|es|ed|ing|ation|ations)\b|\bbibliograph|\breferences?\b|\bworks cited\b|\b(apa|mla|harvard|chicago|ieee|vancouver)\b/, 'cite'],
  [/\b(make|create|send|write|new)\b.*\b(invoice|bill)\b|^(invoice|bill)s?$/, 'invoice'],
  [/\b(shrink|smaller|compress|reduce)\b.*\bpdf\b|\bpdf\b.*\b(shrink|smaller|compress|reduce|size)\b/, 'pdf-compress'],
  [/\b(shrink|smaller|compress|reduce)\b.*\b(photo|image|picture|jpe?g|png)s?\b|\b(photo|image|picture|jpe?g|png)s?\b.*\b(smaller|shrink|compress)\b/, 'image-compress'],
  [/\b(edit|change|fix)\b.*\bpdf\b|\bpdf editor\b/, 'pdf-edit'],
  [/\bsign\b|\bsignature\b/, 'pdf-sign'],
];
// Hand-set weight per tool: what most people come for floats up a little.
const WEIGHT = {
  'pdf-merge': 6, 'pdf-compress': 6, 'pdf-to-word': 6, 'word-to-pdf': 6, 'pdf-edit': 5, 'pdf-sign': 5, ocr: 5, 'image-convert': 5,
  convert: 4, invoice: 4, cite: 4, 'image-compress': 4, 'audio-convert': 5, archives: 3, 'pdf-split': 4, 'images-to-pdf': 4,
  'pdf-protect': 3, 'pdf-unlock': 3, 'pdf-organize': 3, 'pdf-to-images': 3, 'scan-pages': 3, metadata: 1, resume: 3, 'light-edit': 3,
  'video-to-audio': 3, 'image-resize': 3, 'image-crop': 3, 'pdf-bates': -2, 'pdf-labels': -2, 'pdf-interleave': -1, 'pdf-web': -1,
};

const normal = (s) => s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '');
const split = (s) => normal(s).split(/[^a-z0-9+#]+/).filter(Boolean);

// One wrong, missing, extra or swapped letter (optimal string alignment).
export function nearlyEqual(a, b) {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1 || Math.min(a.length, b.length) < 4) return false;
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
  }
  return d[a.length][b.length] <= 1;
}

// How well one term matches a list of words: exact, start of a word, or one letter off.
function hit(term, list) {
  if (list.includes(term)) return 1;
  if (term.length >= 3 && list.some((w) => w.startsWith(term))) return 0.75;
  if (term.length >= 4 && list.some((w) => nearlyEqual(term, w))) return 0.6;
  return 0;
}

const ready = tools.filter((tool) => tool.state === 'ready');
const INDEX = ready.map((tool) => ({
  tool,
  title: split(tool.title),
  tags: split(tool.tags || ''),
  body: split(tool.description),
}));
const VOCAB = new Set(INDEX.flatMap((i) => [...i.title, ...i.tags, ...i.body]));
const known = (word) => VOCAB.has(word) || Object.hasOwn(SYNONYMS, word) || [...VOCAB].some((w) => (word.length >= 3 && w.startsWith(word)) || nearlyEqual(word, w));

// The query as terms: filler gone, sizes gone, and "photo" dropped when a
// format already says what kind of picture ("heic photo").
function termsOf(q) {
  let list = split(q).filter((t) => !FILLER.has(t) && !/^\d+(\.\d+)?(kb|mb|k|px)?$/.test(t));
  if (list.some((t) => formatFromWords(t) || (SYNONYMS[t] || []).some((s) => formatFromWords(s)))) list = list.filter((t) => !/^(photo|photos|picture|pictures|image|images|pic)$/.test(t) || list.length === 1);
  return list;
}

function scoreTool(entry, terms, q) {
  let score = 0, matched = 0;
  const via = [];
  for (const term of terms) {
    const alts = [term, ...(SYNONYMS[term] || [])];
    let best = 0;
    for (const [i, word] of alts.entries()) {
      const own = i === 0 ? 1 : 0.85;
      const s = Math.max(10 * hit(word, entry.title), 6 * hit(word, entry.tags), 2 * hit(word, entry.body)) * own;
      if (s > best) { best = s; if (i > 0 && !via.includes(term)) via.push(term); }
    }
    if (best > 0) matched++;
    score += best;
  }
  if (!score) return { score: 0 };
  if (matched === terms.length) score += 6;
  score += WEIGHT[entry.tool.id] || 0;
  for (const [re, id] of INTENTS) if (id === entry.tool.id && re.test(q)) score += 40;
  return { score, via };
}

// Returns up to `limit` results: { kind: 'tool', tool, via } or { kind: 'route', from, to }.
// An empty list means nothing really matches; closest() then offers a way on.
export function searchAll(query, limit = 12) {
  let q = normal(query).trim().replace(/\s+/g, ' ');
  if (!q) return [];
  q = q.replace(/\s+(to|into|2)$/, '').replace(/^(convert|change|turn|make|save|create)\s+/, '');
  q = q.replace(/\b(iphone|ios)\b/g, 'heic');
  const results = [];
  // "x to y", "x 2 y", "x → y", "x into y"
  const pair = q.match(/^(.+?)\s*(?:\bto\b|\binto\b|→|->|\b2\b)\s*(.+)$/);
  let routed = false;
  if (pair) {
    const fromWords = termsOf(pair[1]), toWords = termsOf(pair[2]);
    const from = formatFromWords(pair[1]) || (fromWords.length === 1 && formatFromWords(fromWords[0]));
    const to = formatFromWords(pair[2]) || (toWords.length === 1 && formatFromWords(toWords[0]));
    if (from && to && targets(from).includes(to)) { results.push({ kind: 'route', from, to }); routed = true; }
    else if (from && !to) for (const t of targets(from)) if (words(t).some((w) => w.startsWith(pair[2].trim()))) { results.push({ kind: 'route', from, to: t }); routed = true; }
    // One side is a format and the other is a word nobody uses on this site ("dwg to jpg"): no guessing.
    const other = from && !to ? toWords : !from && to ? fromWords : [];
    if ((from || to) && !routed && other.length && other.every((w) => !known(w))) return [];
  } else {
    const t = termsOf(q);
    const single = formatFromWords(q) || (t.length === 1 && formatFromWords(t[0]));
    if (single) for (const to of targets(single).slice(0, 6)) results.push({ kind: 'route', from: single, to });
  }
  const terms = termsOf(q);
  let scored = terms.length ? INDEX.map((entry) => ({ entry, ...scoreTool(entry, terms, q) })).filter((r) => r.score > 0).sort((a, b) => b.score - a.score) : [];
  // Weak matches far behind the best one are noise, not help.
  if (scored.length) { const top = scored[0].score; scored = scored.filter((r) => r.score >= top * 0.4); }
  // A tool that matches strongly (a name word, or an exact phrase) leads; format routes follow.
  const strong = scored.filter((r) => r.score >= 16);
  if (!routed) results.unshift(...strong.map(({ entry, via }) => ({ kind: 'tool', tool: entry.tool, via })));
  for (const { entry, via } of scored) results.push({ kind: 'tool', tool: entry.tool, via });
  // A route that has its own tool page shows as that tool, not twice.
  const owner = (r) => r.kind === 'route' && ready.find((t) => [].concat(t.from).includes(r.from) && t.to === r.to);
  const out = [];
  for (const r of results) {
    const tool = owner(r);
    if (tool) { if (!out.some((o) => o.tool === tool)) out.push({ kind: 'tool', tool, via: [] }); }
    else if (r.kind === 'route' ? !out.some((o) => o.kind === 'route' && o.from === r.from && o.to === r.to) : !out.some((o) => o.tool === r.tool)) out.push(r);
  }
  return out.slice(0, limit);
}

// When nothing matches: the tools whose names and tags share the most
// letter-triples with the query, or the popular ones if even that fails.
export const POPULAR = ['pdf-merge', 'pdf-compress', 'pdf-to-word', 'word-to-pdf', 'pdf-edit', 'pdf-sign', 'ocr', 'image-convert'];
const triples = (s) => { const t = new Set(); const x = ' ' + normal(s).replace(/[^a-z0-9]+/g, ' ') + ' '; for (let i = 0; i < x.length - 2; i++) t.add(x.slice(i, i + 3)); return t; };
export function closest(query, limit = 5) {
  const q = triples(query);
  const ranked = INDEX.map((e) => {
    const t = triples(e.tool.title + ' ' + (e.tool.tags || ''));
    let common = 0; for (const x of q) if (t.has(x)) common++;
    return { tool: e.tool, score: common / Math.max(4, q.size) + (WEIGHT[e.tool.id] || 0) / 100 };
  }).filter((r) => r.score >= 0.25).sort((a, b) => b.score - a.score).slice(0, limit).map((r) => r.tool);
  return ranked.length ? ranked : POPULAR.slice(0, limit).map((id) => ready.find((t) => t.id === id)).filter(Boolean);
}
