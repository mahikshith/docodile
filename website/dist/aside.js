// The column beside a tool: up to three things people usually do next, each
// with the same in-and-out picture as its card. Tools with no usual next step
// show three neighbours from the same group instead.
import { categoryOf, allCards, readFlow } from './catalog.js';
import { USE_CASES, stepLink } from './usecases.js';
import { flowMark } from './flow.js';
import { toolNote } from './notes.js';

const el = (tag, className, text) => { const node = document.createElement(tag); if (className) node.className = className; if (text !== undefined) node.textContent = text; return node; };

// "What you get": You get, Keeps and Drops, one line each, with a More detail
// button that opens the full text in place. `full` shows it all at once.
export function noteBlock(note, { full = false, heading = 'What you get' } = {}) {
  const box = el('section', 'what-you-get');
  if (!note) return box;
  const h = el('h2', '', heading);
  const list = el('dl');
  for (const [label, text] of note.rows) list.append(el('dt', '', label), el('dd', '', text));
  box.append(h, list);
  const long = note.rows.some(([, text]) => text.length > 44);
  if (!full && long) {
    box.classList.add('trimmed');
    const more = el('button', 'link-button more-detail', 'More detail'); more.type = 'button'; more.setAttribute('aria-expanded', 'false');
    more.addEventListener('click', () => { const open = box.classList.toggle('trimmed'); more.setAttribute('aria-expanded', String(!open)); more.textContent = open ? 'More detail' : 'Less detail'; });
    box.append(more);
  }
  return box;
}

// "Often next": up to three rows with their pictures.
export function linksBlock({ title, items }) {
  const box = el('section', 'aside-links');
  if (!items.length) return box;
  const ul = el('ul');
  ul.append(...items.map((item) => {
    const li = el('li'); const a = el('a'); a.href = item.href;
    if (item.tip) a.dataset.tip = item.tip;
    a.append(flowMark(item.flow, item.icon), el('span', '', item.title)); li.append(a); return li;
  }));
  box.append(el('h2', '', title), ul);
  return box;
}

const LIMIT = 3;

// Steps that follow this tool in the use cases, most common first.
export function nextSteps(id) {
  const counts = new Map();
  for (const uc of USE_CASES) {
    const i = uc.steps.indexOf(id);
    if (i >= 0 && i < uc.steps.length - 1) counts.set(uc.steps[i + 1], (counts.get(uc.steps[i + 1]) || 0) + 1);
  }
  return [...counts].sort((a, b) => b[1] - a[1]).map(([step]) => stepLink(step)).filter(Boolean).slice(0, LIMIT);
}

// What usually comes next, picked by hand for tools where the kind of file
// that comes out does not say enough.
const NEXT = {
  'word-to-pdf': ['pdf-compress', 'pdf-merge', 'pdf-sign'], 'pdf-to-word': ['word-to-pdf', 'word-humanize', 'pdf-compress'],
  'pdf-compress': ['pdf-merge', 'pdf-sign', 'pdf-protect'], 'pdf-merge': ['pdf-compress', 'pdf-organize', 'pdf-numbers'],
  'pdf-split': ['pdf-merge', 'pdf-compress', 'pdf-organize'], 'pdf-sign': ['pdf-compress', 'pdf-protect', 'pdf-merge'],
  'pdf-edit': ['pdf-compress', 'pdf-sign', 'pdf-merge'], ocr: ['images-to-docx', 'scan-pages', 'pdf-compress'],
  'scan-pages': ['ocr', 'pdf-compress', 'pdf-merge'], 'images-to-pdf': ['pdf-compress', 'pdf-merge', 'pdf-organize'],
  invoice: ['quote', 'receipt', 'invoice-to-excel'], quote: ['invoice', 'receipt', 'invoice-to-excel'], receipt: ['invoice', 'quote', 'invoice-to-excel'],
  'invoice-to-excel': ['invoice', 'excel-to-csv', 'ocr'], cite: ['cite-check', 'write', 'latex'], 'cite-check': ['cite', 'write', 'light-edit'],
  write: ['cite', 'latex', 'light-edit'], latex: ['write', 'cite', 'pdf-compress'], resume: ['resume-check', 'cover-letter', 'resume-tailor'],
  'audio-convert': ['audio-cut', 'audio-join', 'audio-volume'], 'audio-cut': ['audio-join', 'audio-volume', 'audio-convert'],
  'audio-join': ['audio-cut', 'audio-volume', 'audio-convert'], 'audio-volume': ['audio-cut', 'audio-join', 'audio-convert'],
  'word-humanize': ['word-to-pdf', 'pdf-compress', 'writing-check'], presentations: ['convert', 'pdf-compress', 'writing-check'],
  'video-to-audio': ['audio-cut', 'audio-volume', 'audio-convert'], metadata: ['pdf-sanitize', 'image-compress', 'pdf-protect'],
  'qr-make': ['qr-read', 'barcode', 'favicon'], 'qr-read': ['qr-make', 'ocr', 'barcode'],
  archives: ['convert', 'metadata', 'pdf-merge'], 'light-edit': ['writing-check', 'word-humanize', 'clean-text'],
};
// Otherwise: the usual next jobs for the kind of file the tool gives back.
const BY_KIND = {
  pdf: ['pdf-compress', 'pdf-merge', 'pdf-sign', 'pdf-to-word'], word: ['word-to-pdf', 'word-humanize', 'pdf-compress'],
  image: ['image-compress', 'image-resize', 'images-to-pdf', 'ocr'], audio: ['audio-cut', 'audio-join', 'audio-volume', 'audio-convert'],
  video: ['video-to-audio', 'audio-cut'], excel: ['excel-to-csv', 'data-convert', 'convert'], slides: ['presentations', 'convert'],
  text: ['light-edit', 'dev-count', 'convert'], code: ['data-convert', 'dev-json', 'convert'], zip: ['archives', 'convert'], book: ['convert', 'ebook'],
};
const kindOut = (card) => card?.flow ? (card.flow.out[0] || card.flow.in[0])?.kind : null;

// What the column lists for a tool: { title, items: [{ href, title, tip, flow, icon }] }.
export function asideLinks(id) {
  const cards = allCards(), here = '#' + id;
  const dress = (item) => {
    const card = cards.find((c) => c.href === item.href);
    const route = /^#convert\?from=(\w+)&to=(\w+)$/.exec(item.href);
    return { ...item, flow: card ? card.flow : route ? readFlow(route[1] + '>' + route[2]) : null, icon: card?.icon || 'swap' };
  };
  const mine = cards.find((c) => c.href === here);
  const wanted = [...(NEXT[id] || []), ...(BY_KIND[kindOut(mine)] || [])];
  const picked = [...new Set(wanted)].filter((t) => t !== id).map((t) => cards.find((c) => c.href === '#' + t)).filter(Boolean)
    .map((card) => ({ href: card.href, title: card.title, tip: card.description.split(/(?<=\.)\s/)[0] }));
  const steps = nextSteps(id).filter((s) => s.href !== here && !picked.some((p) => p.href === s.href));
  const next = [...picked, ...steps].slice(0, LIMIT);
  if (next.length) return { title: 'Often next', items: next.map(dress) };
  const group = categoryOf(here);
  const more = (group?.cards || []).filter((card) => card.href !== here).slice(0, LIMIT).map((card) => ({ href: card.href, title: card.title, tip: card.description.split(/(?<=\.)\s/)[0] }));
  return { title: group ? 'More in ' + group.title : 'More tools', items: more.map(dress) };
}

export function drawAside(view, tool) {
  let aside = view.querySelector(':scope > .tool-aside');
  view.classList.toggle('has-aside', !!tool);
  if (!tool) { if (aside) aside.hidden = true; return; }
  if (!aside) {
    aside = document.createElement('aside'); aside.className = 'tool-aside';
    const panels = view.querySelectorAll(':scope > .panel');
    panels[panels.length - 1].after(aside);
  }
  const safe = el('p', 'aside-safe', 'Runs on this device. Nothing is uploaded.');
  const note = toolNote(tool);
  aside.replaceChildren(...(note ? [noteBlock(note)] : []), linksBlock(asideLinks(tool.id)), safe);
  aside.hidden = false;
}
