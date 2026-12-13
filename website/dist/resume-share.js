// A resume as a web page, and as a link that carries the resume itself.
// The link puts the data after the #, which browsers never send to a server:
// whoever opens it gets a copy in their own browser, and nothing is uploaded.
import { normalize, settingsOf, visibleSections, entryParts, contactParts, inlineRuns, safeHref, shortUrl, textBlocks, fontOf } from './resume-model.js';

const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const rich = (t) => inlineRuns(t).map((r) => r.b ? '<strong>' + esc(r.text) + '</strong>' : r.i ? '<em>' + esc(r.text) + '</em>' : r.href && safeHref(r.href) ? '<a href="' + esc(safeHref(r.href)) + '">' + esc(r.text) + '</a>' : esc(r.text)).join('');
const prose = (t) => textBlocks(t).map((lines) => '<p>' + lines.map(rich).join('<br>') + '</p>').join('');

// One self-contained HTML file: no scripts, no outside fonts, prints well.
export function toHtml(input) {
  const r = normalize(input), s = settingsOf(r), b = r.basics;
  const serif = fontOf(s.font).kind === 'serif';
  const body = [];
  body.push('<header><h1>' + esc(b.name || 'Resume') + '</h1>' + (b.label ? '<p class="label">' + esc(b.label) + '</p>' : ''));
  const contact = contactParts(b);
  if (contact.length) body.push('<p class="contact">' + contact.map((c) => c.href ? '<a href="' + esc(c.href) + '">' + esc(c.text) + '</a>' : esc(c.text)).join(' <span>·</span> ') + '</p>');
  body.push('</header>');
  for (const sec of visibleSections(r)) {
    body.push('<section>' + (sec.bare ? '' : '<h2>' + esc(sec.title) + '</h2>'));
    if (sec.kind === 'text') body.push(prose(sec.text));
    else if (sec.kind === 'keywords') body.push('<ul class="plain">' + sec.items.map((i) => '<li>' + (i.name ? '<strong>' + esc(i.name) + ':</strong> ' : '') + i.keywords.map(esc).join(', ') + '</li>').join('') + '</ul>');
    else if (sec.kind === 'pairs') body.push('<p>' + sec.items.map((i) => '<strong>' + esc(i.language) + '</strong>' + (i.fluency ? ' (' + esc(i.fluency) + ')' : '')).join(', ') + '</p>');
    else for (const item of sec.items) {
      const p = entryParts(sec.custom ? 'custom' : sec.key, item, s.dates, s.lang);
      body.push('<article><div class="head"><h3>' + [p.title ? '<strong>' + esc(p.title) + '</strong>' : '', p.sub ? esc(p.sub) : ''].filter(Boolean).join(', ') + '</h3>' + (p.when ? '<span class="when">' + esc(p.when) + '</span>' : '') + '</div>');
      if (p.where) body.push('<p class="where">' + esc(p.where) + '</p>');
      if (p.text) body.push(prose(p.text));
      if (p.bullets?.length) body.push('<ul>' + p.bullets.map((x) => '<li>' + rich(x) + '</li>').join('') + '</ul>');
      if (p.url && safeHref(p.url)) body.push('<p class="where"><a href="' + esc(safeHref(p.url)) + '">' + esc(shortUrl(p.url)) + '</a></p>');
      body.push('</article>');
    }
    body.push('</section>');
  }
  const accent = '#' + s.accent;
  const css = 'body{margin:0;background:#f6f6f4;color:#17171c;font:16px/1.5 ' + (serif ? 'Georgia,"Times New Roman",serif' : 'system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif') + '}'
    + 'main{max-width:780px;margin:32px auto;padding:48px 56px;background:#fff;box-shadow:0 1px 6px rgba(0,0,0,.08)}'
    + 'h1{margin:0;font-size:2em;line-height:1.15;color:' + accent + '}.label{margin:4px 0 0;color:#545660;font-size:1.1em}'
    + '.contact{margin:8px 0 0;color:#545660;font-size:.92em}.contact span{color:#bbb;margin:0 4px}a{color:inherit}'
    + 'h2{margin:28px 0 8px;padding-bottom:4px;border-bottom:1px solid #ddd;font-size:.95em;letter-spacing:.06em;text-transform:uppercase;color:' + accent + '}'
    + 'article{margin:0 0 14px}.head{display:flex;justify-content:space-between;gap:16px;align-items:baseline}h3{margin:0;font-size:1em;font-weight:400}'
    + '.when{color:#545660;font-size:.92em;white-space:nowrap}.where{margin:0;color:#545660;font-style:italic;font-size:.94em}p{margin:4px 0}ul{margin:4px 0;padding-left:20px}ul.plain{list-style:none;padding:0}li{margin:2px 0}'
    + '@media (max-width:640px){main{margin:0;padding:24px 18px;box-shadow:none}.head{flex-direction:column;gap:0}}'
    + '@media print{body{background:#fff}main{margin:0;padding:0;box-shadow:none;max-width:none}}';
  return '<!doctype html>\n<html lang="' + esc(s.lang) + '"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + esc(b.name ? b.name + ' resume' : 'Resume') + '</title><style>' + css + '</style></head><body><main>' + body.join('') + '</main></body></html>\n';
}

// ---------- Share link ----------

const MAX_SHARED = 2_000_000;
const toB64 = (bytes) => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const fromB64 = (text) => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
// `limit` stops a link that unpacks to far more than it looks (a few KB can hold gigabytes).
async function pipe(bytes, stream, limit = Infinity) {
  const reader = new Blob([bytes]).stream().pipeThrough(stream).getReader(), chunks = [];
  let size = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > limit) { reader.cancel().catch(() => {}); return new Uint8Array(size); }
    chunks.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) { out.set(c, at); at += c.length; }
  return out;
}

// The resume, squeezed for the part of a link after the #. The photo stays
// out: it would make the link too long to share.
export async function encodeShare(resume) {
  const r = normalize(resume);
  r.basics.image = '';
  r.meta.whitewash.photo = false;
  delete r.meta.whitewash.ignored;
  return toB64(await pipe(new TextEncoder().encode(JSON.stringify(r)), new CompressionStream('deflate-raw')));
}
export async function decodeShare(text) {
  let bytes;
  try { bytes = await pipe(fromB64(String(text || '')), new DecompressionStream('deflate-raw'), MAX_SHARED); }
  catch { throw new Error('This share link is damaged or cut short. Ask for it again.'); }
  if (bytes.length > MAX_SHARED) throw new Error('This share link is too large to open.');
  let data;
  try { data = JSON.parse(new TextDecoder().decode(bytes)); } catch { throw new Error('This share link is damaged or cut short. Ask for it again.'); }
  if (!data || typeof data !== 'object' || !data.basics) throw new Error('This link doesn’t hold a resume.');
  return normalize(data);
}
