// The citation checker page: a paper in (a file or pasted text), every in-text
// citation matched against the reference list, the problems listed in two
// groups and marked in the paper itself. The rules live in cite-check.js; this
// file is only the page. Nothing leaves the browser.
import { saveBlob } from './island.js';
import { dropZone } from './files.js';
import { CHECK_STYLES, checkPaper, reportText } from './cite-check.js';
import { normalize } from './cite-model.js';
import { addList } from './cite-store.js';

const MAX_FILE = 60_000_000;
const DOCS = /\.(docx|pdf|odt|rtf|txt|md|markdown|tex)$/i;
// A short word on each marked spot, so a problem never shows by colour alone.
const TAG = {
  'not-listed': 'not in the list', 'not-cited': 'never cited', 'year-differs': 'year', 'name-differs': 'name', 'etal-needed': 'et al.', 'etal-wrong': 'et al.', 'etal-form': 'et al.',
  'and-amp': 'and / &', 'letter-missing': 'a, b', duplicate: 'twice', order: 'order', 'doi-form': 'DOI', 'proxy-doi': 'DOI', 'retrieved-from': 'Retrieved from', 'no-year': 'no year', place: 'city',
  'page-dash': 'dash', 'amp-missing': '&', 'number-missing': 'no entry', 'number-order': 'order',
};
const safeName = (s) => (String(s || 'paper').replace(/\.[^.]+$/, '').replace(/[^\p{L}\p{N}.\- ]+/gu, '-').trim() || 'paper').slice(0, 60);

export function citeCheckPage({ el, button, note, pickFile, onDrop }) {
  let paper = '', paperName = '', result = null, token = 0;
  const status = el('p', { class: 'dev-note cite-status', role: 'status' }, '');
  const say = (text, bad = false) => { status.textContent = text; status.classList.toggle('dev-bad', bad); };

  // ---------- Input ----------
  const box = el('textarea', { rows: 8, spellcheck: 'false', class: 'cite-paste cc-input', placeholder: 'Paste your paper here, with its reference list at the end', 'aria-label': 'Your paper' });
  box.addEventListener('input', () => { paperName = ''; });
  const styleSel = el('select', { 'aria-label': 'Style' }, CHECK_STYLES.map((s) => el('option', { value: s.id }, s.name)));
  const run = button('Check citations', () => check(), { primary: true });
  const opener = pickFile('.docx,.pdf,.odt,.rtf,.txt,.md,.tex', (file) => openFile(file));
  async function openFile(file) {
    if (!file) return;
    if (!DOCS.test(file.name || '')) { say('Open a Word, PDF, OpenDocument, RTF, text, Markdown or LaTeX file.', true); return; }
    if (file.size > MAX_FILE) { say('That file is over 60 MB.', true); return; }
    say('Reading ' + file.name + '…');
    try {
      const { extractText } = await import('./convert.js');
      const text = await extractText(file);
      if (!text.trim()) { say('No text came out of ' + file.name + '. If it is a scan, run it through OCR first.', true); return; }
      box.value = text; paperName = file.name;
      check();
    } catch (error) { say('That file couldn’t be read: ' + (error.message || 'unknown problem'), true); }
  }

  // ---------- Results ----------
  const summaryLine = el('p', { class: 'cc-summary', role: 'status' });
  const textList = el('ul', { class: 'cc-findings', 'aria-label': 'Problems in the text' });
  const listList = el('ul', { class: 'cc-findings', 'aria-label': 'Problems in the reference list' });
  const textHead = el('h3', { class: 'cc-head' }, 'In the text');
  const listHead = el('h3', { class: 'cc-head' }, 'In the reference list');
  const view = el('div', { class: 'cc-paper', 'aria-label': 'Your paper with each citation marked' });
  const saves = el('div', { class: 'dev-row' },
    button('Copy report', async () => { try { await navigator.clipboard.writeText(reportText(result, paper)); say('Copied the report.'); } catch { say('The browser didn’t allow copying. Save the report instead.', true); } }, { tip: 'Every problem as plain text' }),
    button('Save report', () => { const name = safeName(paperName || 'paper') + ' citation check.txt'; saveBlob(new Blob([reportText(result, paper)], { type: 'text/plain' }), name); say('Saved ' + name + '.'); }, { tip: 'A .txt file' }),
    button('Open the list in the Citation generator', () => toGenerator(), { tip: 'Restyle the list, fix entries, save it as Word or BibTeX' }));
  const results = el('div', { class: 'cc-results' }, summaryLine, saves, el('div', { class: 'cc-two' }, el('section', {}, textHead, textList), el('section', {}, listHead, listList)), el('h3', { class: 'cc-head' }, 'Your paper'), view);
  results.hidden = true;

  function check() {
    const text = box.value.replace(/\r\n?/g, '\n');
    if (!text.trim()) { say('Paste your paper or open a file first.', true); return; }
    paper = text;
    result = checkPaper(text, { style: styleSel.value });
    const found = styleSel.value ? '' : ' Style: ' + (CHECK_STYLES.find((s) => s.id === result.style)?.name || result.style) + '.';
    summaryLine.textContent = result.message + (result.list ? found : '');
    say('');
    results.hidden = false;
    saves.hidden = !result.list;
    drawFindings();
    drawPaper();
  }

  // ---------- Finding lists ----------
  const quote = (f) => paper.slice(f.at.start, f.at.end).replace(/\s+/g, ' ');
  function row(f) {
    const q = quote(f);
    return el('li', {}, el('button', { type: 'button', class: 'cc-finding cc-' + f.level, onclick: () => go(f) },
      el('span', { class: 'cc-level' }, f.level === 'bad' ? 'Fix' : 'Check'), ' ',
      el('strong', {}, '“' + (q.length > 90 ? q.slice(0, 88) + '…' : q) + '”'), ' ', f.message));
  }
  function drawFindings() {
    const inText = result.findings.filter((f) => f.cite != null);
    const inList = result.findings.filter((f) => f.cite == null);
    textList.replaceChildren(...(inText.length ? inText.map(row) : [el('li', { class: 'dev-note' }, result.citations.length ? 'Nothing to fix.' : 'No citations found.')]));
    listList.replaceChildren(...(inList.length ? inList.map(row) : [el('li', { class: 'dev-note' }, result.list ? 'Nothing to fix.' : 'No reference list found.')]));
    textHead.hidden = textList.hidden = listHead.hidden = listList.hidden = !result.list;
  }

  // ---------- The marked paper ----------
  // Paragraphs are drawn a few hundred at a time so a long paper never freezes the page.
  let blocks = [], built = 0, markAt = new Map();
  function drawPaper() {
    const my = ++token;
    view.replaceChildren();
    markAt = new Map(); built = 0;
    const tags = new Map();   // "c3" / "r5" → finding codes on it
    for (const f of result.findings) {
      const id = f.cite != null ? 'c' + f.cite : f.ref != null ? 'r' + f.ref : null;
      if (id) { if (!tags.has(id)) tags.set(id, new Set()); tags.get(id).add(TAG[f.code] || f.code); }
    }
    const marks = [
      ...result.citations.map((c, i) => ({ id: 'c' + i, start: c.start, end: c.end, status: c.status, what: 'Citation' })),
      ...result.references.map((r, i) => ({ id: 'r' + i, start: r.start, end: r.end, status: r.status, what: 'Reference' })),
    ].sort((a, b) => a.start - b.start || b.end - a.end);
    // Two citations on the same words ("Smith (2001, 2003)") share one mark.
    const kept = [];
    for (const m of marks) { const last = kept[kept.length - 1]; if (last && m.start < last.end) { last.alias = (last.alias || []).concat(m.id); continue; } kept.push(m); }
    blocks = [];
    const rx = /[^\n]+(?:\n(?!\s*\n)[^\n]*)*/g;
    let m, k = 0;
    while ((m = rx.exec(paper))) {
      const start = m.index, end = start + m[0].length;
      const mine = [];
      while (k < kept.length && kept[k].end <= start) k++;
      for (let j = k; j < kept.length && kept[j].start < end; j++) mine.push(kept[j]);
      blocks.push({ start, end, marks: mine });
    }
    const label = (mk) => {
      const words = [...(tags.get(mk.id) || []), ...(mk.alias || []).flatMap((a) => [...(tags.get(a) || [])])];
      return { words: [...new Set(words)], aria: mk.what + (mk.status === 'bad' ? ', needs fixing' : mk.status === 'warn' ? ', worth a look' : ', fine') + (words.length ? ': ' + [...new Set(words)].join(', ') : '') };
    };
    buildBlock = (b) => {
      const p = el('p', { class: 'cc-block' });
      let at = b.start;
      for (const mk of b.marks) {
        const s = Math.max(mk.start, b.start), e = Math.min(mk.end, b.end);
        if (s > at) p.append(paper.slice(at, s));
        const { words, aria } = label(mk);
        const node = el('mark', { class: 'cc-mark cc-' + (mk.status || 'ok'), 'aria-label': aria, title: aria, tabindex: '-1' }, paper.slice(s, e));
        if (!markAt.has(mk.id)) { markAt.set(mk.id, node); for (const a of mk.alias || []) markAt.set(a, node); }
        p.append(node);
        if (words.length && e === mk.end) p.append(el('span', { class: 'cc-tag cc-' + mk.status, 'aria-hidden': 'true' }, words.join(', ')));
        at = e;
      }
      if (at < b.end) p.append(paper.slice(at, b.end));
      return p;
    };
    const more = () => {
      if (my !== token) return;
      const until = performance.now() + 14;
      const frag = document.createDocumentFragment();
      while (built < blocks.length && performance.now() < until) frag.append(buildBlock(blocks[built++]));
      view.append(frag);
      if (built < blocks.length) setTimeout(more, 0);
    };
    more();
  }
  let buildBlock = null;
  function go(f) {
    const id = f.cite != null ? 'c' + f.cite : f.ref != null ? 'r' + f.ref : null;
    // The mark may sit in a paragraph not drawn yet: draw up to it now.
    while (!markAt.has(id) && built < blocks.length) view.append(buildBlock(blocks[built++]));
    const node = markAt.get(id);
    if (!node) return;
    node.scrollIntoView({ block: 'center', behavior: 'smooth' });
    node.focus({ preventScroll: true });
    node.classList.remove('cc-flash');
    void node.offsetWidth;
    node.classList.add('cc-flash');
    setTimeout(() => node.classList.remove('cc-flash'), 1800);
  }

  // ---------- Hand-off to the citation generator ----------
  function toGenerator() {
    if (!result?.references.length) { say('There is no reference list to open.', true); return; }
    const records = result.references.map((r) => normalize(r.unsure?.length ? { ...r.record, check: r.unsure } : r.record));
    const name = paperName ? safeName(paperName) : (paper.split('\n').find((l) => l.trim()) || 'My paper').trim().slice(0, 60);
    const done = addList((() => { try { return window.localStorage; } catch { return null; } })(), name, records, result.style);
    if (done === 'full') { say('The Citation generator already has 50 lists. Delete one there first.', true); return; }
    if (done === 'failed') { say('This browser won’t keep the list. Copy the report instead.', true); return; }
    location.hash = '#cite';
  }

  const root = el('div', { class: 'cite-page cc-page' },
    el('div', { class: 'cite-import' }, box,
      el('div', { class: 'dev-row' }, el('label', { class: 'cc-style' }, 'Style', styleSel), run, button('Open a file', () => opener.click(), { tip: 'Word, PDF, OpenDocument, RTF, text, Markdown or LaTeX' }), el('span', { class: 'dev-note' }, 'Or drop a file anywhere on this page.')), opener),
    status, results,
    note('Your paper stays on this device. Nothing is uploaded and nothing is looked up online.'));
  // The page and the tool view both hear a drop: each file is read once.
  const taken = new WeakSet();
  const once = (file) => { if (!file || taken.has(file)) return; taken.add(file); openFile(file); };
  dropZone(root, (files) => once(files[0]));
  onDrop?.((file) => once(file));
  return [root];
}
