// The Write page: a document you edit by eye, with buttons for headings,
// lists, tables, formulas and pictures. It opens anything the converter reads
// and saves through the same writers, so nothing here knows a file format:
// the page holds the document as the HTML the converter itself writes and reads.
import * as libs from './libs.js';
import { convertFile, readDocument, DOCUMENT_FORMATS } from './convert.js';
import { toHtmlBody, inertHtml } from './conv-doc.js';
import { plainToTex, FORMULA_PIECES } from './pdf-edit.js';
import { saveBlob } from './island.js';
import { icon } from './flow.js';

const KEY = 'whitewash-write', MAX_DRAFT = 1_500_000;
const START = '<h1>Title</h1><p>Start writing here, or open a file to change it.</p>';
const SAVES = [['pdf', 'Download PDF'], ['docx', 'Word'], ['pptx', 'PowerPoint'], ['tex', 'LaTeX'], ['md', 'Markdown'], ['html', 'Web page'], ['odt', 'OpenDocument'], ['epub', 'E-book']];

// Alignment survives as an attribute the stylesheet and the reader both know; style attributes are not allowed on this site.
const safe = (html) => inertHtml(String(html).replace(/\sstyle\s*=\s*"[^"]*text-align:\s*(center|right|justify)[^"]*"/gi, ' data-align="$1"')).body;
// What goes into the live page (a saved draft, an opened file, a paste) keeps only document elements and harmless
// attributes: no forms, frames, <meta> refreshes or ids, and links only to web and mail addresses.
const DROP = 'script,style,meta,link,base,iframe,frame,frameset,object,embed,form,input,button,select,textarea,svg,template,noscript,video,audio,source,track,portal,dialog,annotation-xml';
const KEEP = new Set(['href', 'src', 'alt', 'width', 'height', 'colspan', 'rowspan', 'start', 'display', 'class']);
const MATH_KEEP = /^(mathvariant|mathsize|stretchy|fence|separator|separators|form|largeop|movablelimits|accent|accentunder|lspace|rspace|minsize|maxsize|symmetric|linethickness|bevelled|open|close|notation|columnalign|rowalign|columnspan|rowspan|columnlines|rowlines|frame|columnspacing|rowspacing|align|depth|voffset|displaystyle|scriptlevel|encoding|xmlns)$/;
function scrub(box) {
  box.querySelectorAll(DROP).forEach((n) => n.remove());
  for (const n of box.querySelectorAll('*')) for (const a of [...n.attributes]) {
    const name = a.name.toLowerCase(), math = !!n.closest('math');
    const ok = KEEP.has(name) || /^data-[a-z][\w-]*$/.test(name) || (math && MATH_KEEP.test(name));
    if (!ok || (name === 'href' && !/^(https?:|mailto:)/i.test(a.value.trim())) || (name === 'src' && !/^(data:image\/|blob:)/i.test(a.value.trim())) || (name === 'class' && n.localName !== 'code')) n.removeAttribute(a.name);
  }
  return box;
}
const clean = (html) => scrub(safe(html));

// Another tool can hand a file over: the PDF editor does for “Edit as a document”.
let waiting = null, receive = null;
export function handToWrite(file) { if (receive) receive(file); else waiting = file; }

export function writePage({ el, button, note, pickFile, onDrop }) {
  let name = 'document', timer = 0;
  const status = note('');
  const say = (text, bad = false) => { status.textContent = text; status.classList.toggle('dev-bad', bad); };
  const page = el('div', { class: 'write-doc', contenteditable: 'true', spellcheck: 'true', role: 'textbox', 'aria-multiline': 'true', 'aria-label': 'Your document' });
  const fill = (html) => { page.replaceChildren(...clean(html).childNodes); };
  const keep = () => { clearTimeout(timer); timer = setTimeout(() => { try { const html = page.innerHTML; if (html.length < MAX_DRAFT) localStorage.setItem(KEY, html); else localStorage.removeItem(KEY); } catch { /* private mode */ } }, 600); };
  page.addEventListener('input', keep);
  // Pasted text comes in clean: no fonts, colours or scripts from where it was copied.
  page.addEventListener('paste', (event) => {
    const html = event.clipboardData?.getData('text/html'), text = event.clipboardData?.getData('text/plain');
    if (!html && !text) return;
    event.preventDefault();
    if (html) { const box = clean(html); box.querySelectorAll('*').forEach((n) => { for (const a of [...n.attributes]) if (!['href', 'src', 'alt', 'width', 'height', 'colspan', 'data-align', 'display'].includes(a.name)) n.removeAttribute(a.name); }); document.execCommand('insertHTML', false, box.innerHTML); }
    else document.execCommand('insertText', false, text);
  });
  const run = (command, value) => { page.focus(); document.execCommand(command, false, value); keep(); };
  // Put nodes in at the cursor. Whole blocks (a table, a formula on its own line) go after the paragraph the cursor is in, never inside it.
  function insert(html, { block = false } = {}) {
    page.focus();
    const sel = getSelection();
    if (!sel.rangeCount || !page.contains(sel.anchorNode)) { const r = document.createRange(); r.selectNodeContents(page); r.collapse(false); sel.removeAllRanges(); sel.addRange(r); }
    const range = sel.getRangeAt(0), nodes = [...safe(html).childNodes];
    if (block) {
      let host = range.startContainer;
      while (host !== page && host.parentNode !== page) host = host.parentNode;
      if (host === page) page.append(...nodes); else host.after(...nodes);
      if (host !== page && !host.textContent.trim() && !host.querySelector('img,math,table,hr')) host.remove();
    } else { range.deleteContents(); for (const n of nodes.reverse()) range.insertNode(n); }
    const last = nodes[block ? nodes.length - 1 : 0], after = document.createRange();
    if (block) { after.selectNodeContents(last); after.collapse(true); } else { after.setStartAfter(last); after.collapse(true); }
    sel.removeAllRanges(); sel.addRange(after);
    keep();
  }

  async function open(file) {
    const ext = (file.name.split('.').pop() || '').toLowerCase();
    say('Opening ' + file.name + '…');
    try {
      const doc = await readDocument(file);
      if (!doc?.blocks?.length) throw new Error('There is no text in that file. A scan needs “Read text from scans” first.');
      const { prepareMath } = await import('./math-draw.js');
      await prepareMath(doc, 'html', libs);
      fill(toHtmlBody(doc));
      name = file.name.replace(/\.[^.]+$/, '') || 'document';
      keep();
      say(ext === 'pdf' ? 'Opened as a document you can edit freely. Saving lays the pages out again, so they will not look exactly like the PDF. To keep the pages as they are, use the PDF editor.' : 'Opened. Edit it, then save it in any format.');
    } catch (error) { say(error.message || 'That file couldn’t be opened.', true); }
  }
  async function save(to) {
    if (!page.textContent.trim() && !page.querySelector('img,table,math')) { say('There is nothing to save yet.', true); return; }
    say('Writing the file…');
    try {
      const title = page.querySelector('h1')?.textContent.trim() || name;
      const html = '<!doctype html><html><head><meta charset="utf-8"><title>' + title.replace(/[<&]/g, '') + '</title></head><body>' + page.innerHTML + '</body></html>';
      const out = await convertFile(new File([html], name + '.html', { type: 'text/html' }), to, () => {});
      for (const o of out) saveBlob(o.blob, o.name);
      say('Saved as ' + out[0].name + '.');
    } catch (error) { say('That didn’t work: ' + (error.message || 'unknown problem'), true); }
  }

  // ---------- Formula ----------
  const box = el('input', { type: 'text', class: 'text-input pe-formula-input', placeholder: 'x = (-b +- sqrt(b^2 - 4ac))/(2a)', 'aria-label': 'Formula', spellcheck: 'false', oninput: () => { clearTimeout(drawTimer); drawTimer = setTimeout(preview, 180); } });
  const view = el('div', { class: 'pe-formula-view write-formula', 'aria-live': 'polite' });
  let drawTimer = 0, made = null, turn = 0, spot = null;
  async function preview() {
    const mine = ++turn, tex = plainToTex(box.value);
    made = null;
    if (!tex) { view.replaceChildren(); return; }
    try {
      const { texToMml } = await import('./math-draw.js');
      const mml = await texToMml(tex, true, libs);
      if (mine !== turn) return;
      made = mml;
      view.replaceChildren(...safe(mml).childNodes);
    } catch { if (mine === turn) view.replaceChildren(note('That can’t be drawn yet. Check the brackets.', true)); }
  }
  const panel = el('div', { class: 'pe-sign', hidden: true }, el('strong', {}, 'Build a formula'),
    el('div', { class: 'pe-tools' }, FORMULA_PIECES.map(([label, piece]) => { const b = button(label, () => { const a = box.selectionStart ?? box.value.length; box.setRangeText(piece, a, box.selectionEnd ?? a, 'end'); box.focus(); preview(); }, { tip: 'Add ' + label.toLowerCase() }); b.classList.add('small'); return b; })),
    box, view,
    el('div', { class: 'dev-row' }, button('Put it on its own line', () => place(true), { primary: true }), button('Put it in the sentence', () => place(false)), button('Cancel', () => { panel.hidden = true; })),
    note('Type it the way you would on a calculator: a/b, x^2, sqrt(x), pi, <=. LaTeX works too. In Word it arrives as a real equation you can edit.'));
  async function place(own) {
    clearTimeout(drawTimer); await preview();
    if (!made) { say('Type a formula first.', true); return; }
    panel.hidden = true;
    if (spot) { getSelection().removeAllRanges(); getSelection().addRange(spot); }
    const mml = own ? made : made.replace(/\sdisplay="block"/, '');
    insert(own ? '<p data-align="center">' + mml + '</p><p><br></p>' : mml + '&nbsp;', { block: own });
    box.value = ''; made = null; view.replaceChildren();
  }
  const openFormula = () => { const sel = getSelection(); spot = sel.rangeCount && page.contains(sel.anchorNode) ? sel.getRangeAt(0).cloneRange() : null; panel.hidden = false; box.focus(); };

  // ---------- Tables and pictures ----------
  const table = () => insert('<table><thead><tr><th>Heading</th><th>Heading</th><th>Heading</th></tr></thead><tbody><tr><td><br></td><td><br></td><td><br></td></tr><tr><td><br></td><td><br></td><td><br></td></tr></tbody></table><p><br></p>', { block: true });
  const cellAt = () => { const n = getSelection().anchorNode; return (n?.nodeType === 1 ? n : n?.parentElement)?.closest?.('td,th'); };
  function grow(kind) {
    const cell = cellAt();
    if (!cell || !page.contains(cell)) { say('Click inside a table first.', true); return; }
    const row = cell.parentElement, grid = cell.closest('table'), at = [...row.children].indexOf(cell);
    if (kind === 'row') { const next = row.cloneNode(true); for (const c of next.children) { const td = document.createElement('td'); td.append(document.createElement('br')); c.replaceWith(td); } (row.closest('thead') ? grid.tBodies[0] || grid.createTBody() : row.parentElement).insertBefore(next, row.closest('thead') ? (grid.tBodies[0]?.firstChild || null) : row.nextSibling); }
    else if (kind === 'column') for (const r of grid.rows) { const c = document.createElement(r.parentElement.tagName === 'THEAD' ? 'th' : 'td'); c.append(document.createElement('br')); r.insertBefore(c, r.children[at]?.nextSibling || null); }
    else if (kind === 'no-row') { if (grid.rows.length > 1) row.remove(); else grid.remove(); }
    else if (kind === 'no-column') { if (row.children.length > 1) for (const r of grid.rows) r.children[at]?.remove(); else grid.remove(); }
    keep();
  }
  const picture = pickFile('image/png,image/jpeg,image/webp,image/gif', async (file) => {
    if (file.size > 8_000_000) { say('That picture is over 8 MB. Make it smaller first.', true); return; }
    const bitmap = await createImageBitmap(file).catch(() => null);
    if (!bitmap) { say('That picture couldn’t be read.', true); return; }
    const k = Math.min(1, 620 / bitmap.width), canvas = el('canvas', {}); canvas.width = Math.round(bitmap.width * Math.min(1, 1600 / bitmap.width)); canvas.height = Math.round(bitmap.height * canvas.width / bitmap.width);
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const url = canvas.toDataURL(file.type === 'image/jpeg' ? 'image/jpeg' : 'image/png', 0.9);
    insert('<p><img src="' + url + '" alt="" width="' + Math.round(bitmap.width * k) + '" height="' + Math.round(bitmap.height * k) + '"></p><p><br></p>', { block: true });
  });
  const fileInput = pickFile(DOCUMENT_FORMATS.map((f) => '.' + f).join(',') + ',.htm,.markdown,.latex', open);

  // ---------- Layout ----------
  const B = (label, fn, tip) => { const b = button(label, fn, { tip }); b.addEventListener('mousedown', (event) => event.preventDefault()); return b; };
  const cls = (b, name) => { b.classList.add(name); return b; };
  const withIcon = (b, name) => { b.prepend(icon(name)); return b; };
  const G = (label, ...buttons) => el('div', { class: 'write-group', role: 'group', 'aria-label': label }, buttons.map((b) => { b.classList.add('small'); return b; }));
  const tableBar = el('div', { class: 'write-group write-table', role: 'group', 'aria-label': 'Table', hidden: true }, el('span', { class: 'write-label' }, 'Table'),
    [B('Row +', () => grow('row'), 'Add a row under this one'), B('Row −', () => grow('no-row'), 'Remove this row'), B('Column +', () => grow('column'), 'Add a column after this one'), B('Column −', () => grow('no-column'), 'Remove this column')].map((b) => { b.classList.add('small'); return b; }));
  const tools = el('div', { class: 'pe-top write-top' },
    el('div', { class: 'write-tools', role: 'toolbar', 'aria-label': 'Formatting' },
      G('History', withIcon(B('Undo', () => run('undo'), 'Undo (Ctrl Z)'), 'ed-undo'), withIcon(B('Redo', () => run('redo'), 'Redo (Ctrl Y)'), 'ed-redo')),
      G('Kind of text', B('Title', () => run('formatBlock', 'h1'), 'The document’s title'), B('Heading', () => run('formatBlock', 'h2'), 'A section heading'), B('Small heading', () => run('formatBlock', 'h3'), 'A heading inside a section'), B('Text', () => run('formatBlock', 'p'), 'Ordinary text')),
      G('Style', cls(B('Bold', () => run('bold'), 'Bold (Ctrl B)'), 'write-b'), cls(B('Italic', () => run('italic'), 'Italic (Ctrl I)'), 'write-i'), cls(B('Underline', () => run('underline'), 'Underline (Ctrl U)'), 'write-u')),
      G('Lists', B('Bullets', () => run('insertUnorderedList'), 'A list with bullets'), B('Numbers', () => run('insertOrderedList'), 'A numbered list'), B('Quote', () => run('formatBlock', 'blockquote'), 'A quotation')),
      G('Insert', B('Formula', openFormula, 'Build a formula'), B('Table', table, 'Add a table'), B('Picture', () => picture.click(), 'Add a picture'), B('Line', () => insert('<hr><p><br></p>', { block: true }), 'A line across the page')),
      tableBar),
    status);
  // The table buttons show only while the cursor is in a table.
  const watchTable = () => {
    if (!page.isConnected) { document.removeEventListener('selectionchange', watchTable); return; }
    const at = document.getSelection()?.anchorNode;
    const cell = at && page.contains(at) && (at.nodeType === 1 ? at : at.parentElement)?.closest('td, th');
    tableBar.hidden = !cell;
  };
  document.addEventListener('selectionchange', watchTable);
  let draft = '';
  try { draft = localStorage.getItem(KEY) || ''; } catch { /* private mode */ }
  fill(draft || START);
  onDrop?.(open);
  receive = open;
  if (waiting) { const file = waiting; waiting = null; open(file); }
  const [first, ...rest] = SAVES;
  return [
    el('div', { class: 'dev-row write-starts' }, ...[button('Open a file', () => fileInput.click(), { tip: 'Word, PDF, LaTeX, Markdown, web page, OpenDocument, e-book or text' }), button('Start again', () => { if (page.textContent.trim().length < 80 || again()) { fill(START); name = 'document'; keep(); say(''); } }, { tip: 'Clear the page' })].map((b) => { b.classList.add('small'); return b; })),
    tools, panel, page,
    el('div', { class: 'dev-row write-saves bottom-action' }, button(first[1], () => save(first[0]), { primary: true }), el('div', { class: 'write-more', role: 'group', 'aria-label': 'Save as another kind of file' }, el('span', { class: 'dev-note' }, 'Or save as'), rest.map(([to, label]) => { const b = button(label, () => save(to)); b.classList.add('small'); return b; }))),
    fileInput, picture,
    note('Kept in this browser between visits and never uploaded. Word, LaTeX, Markdown and web pages get real formulas; PDF, PowerPoint and OpenDocument get them as sharp pictures.')];
  function again() { if (Date.now() - asked < 6000) return true; asked = Date.now(); say('This clears what you wrote. Click Start again once more to do it.', true); return false; }
}
let asked = 0;
