// The top bar's Tools panel (also the phone menu), and the compact footer.
// Every category shows five hand-picked tools and a link to all of them;
// "Scan and read text" and "Invoices" are shortcuts across the sections,
// so a tool still has one home (its section) and may be listed again here.
import { SECTIONS, allCards } from './catalog.js';
import { tools } from './tools.js';
import { POPULAR } from './search.js';

const $ = (id) => document.getElementById(id);
const el = (tag, className, text) => { const node = document.createElement(tag); if (className) node.className = className; if (text) node.textContent = text; return node; };
const link = (href, text, className) => { const a = el('a', className, text); a.href = href; return a; };
const SVG = 'http://www.w3.org/2000/svg';
const iconOf = (name) => { const svg = document.createElementNS(SVG, 'svg'); svg.setAttribute('aria-hidden', 'true'); svg.setAttribute('viewBox', '0 0 24 24'); const use = document.createElementNS(SVG, 'use'); use.setAttribute('href', '#' + name); svg.append(use); return svg; };

// Hand-picked, not measured: there are no analytics and there must not be.
const PICKS = {
  pdf: ['pdf-merge', 'pdf-compress', 'pdf-edit', 'pdf-sign', 'pdf-split'],
  files: ['convert', 'word-to-pdf', 'pdf-to-word', 'excel-to-csv', 'archives'],
  images: ['image-convert', 'image-compress', 'image-resize', 'image-crop', 'image-blur'],
  writing: ['light-edit', 'resume', 'write', 'cite', 'cover-letter'],
  audio: ['audio-convert', 'video-to-audio', 'audio-cut', 'audio-join', 'audio-volume'],
  text: ['data-convert', 'qr-make', 'dev-count', 'dev-diff', 'dev-json'],
};
const NOUN = { pdf: 'PDF tools', files: 'conversion tools', images: 'image tools', writing: 'writing tools', audio: 'audio and video tools', text: 'text and code tools' };
const ICONS = { pdf: 'pdf', files: 'swap', images: 'image', writing: 'edit', audio: 'audio', text: 'code' };
// Shortcuts that cut across sections. Each tool still lives in its own section.
const SHORTCUTS = [
  { id: 'scan', title: 'Scan and read text', icon: 'scan', blurb: 'Photos of paper into clean PDFs and real text.', tools: ['ocr', 'scan-pages', 'pdf-straighten', 'qr-read', 'invoice-to-excel'], main: { href: '#ocr', label: 'Read text from a photo' } },
  { id: 'invoices', title: 'Invoices', icon: 'invoice', blurb: 'Make invoices, quotes and receipts, or read them into Excel.', tools: ['invoice', 'quote', 'receipt', 'invoice-to-excel'], main: { href: '#invoices', label: 'All 4 invoice tools' } },
];

const titleOf = (id) => allCards().find((c) => c.href === '#' + id)?.title || tools.find((t) => t.id === id)?.title || id;

// The eight shelves as plain data, for the panel, the homepage tiles and the footer.
export function shelves() {
  const sections = SECTIONS.map((s) => {
    const cards = s.groups.flatMap((g) => g.cards);
    return { id: s.id, title: s.title, icon: ICONS[s.id], blurb: s.blurb, count: cards.length, items: PICKS[s.id].map((id) => ({ href: '#' + id, title: titleOf(id) })), main: { href: '#' + s.id, label: 'All ' + cards.length + ' ' + NOUN[s.id] } };
  });
  const shortcuts = SHORTCUTS.map((s) => ({ ...s, count: s.tools.length, items: s.tools.map((id) => ({ href: '#' + id, title: titleOf(id) })) }));
  // Scan sits after Images, Invoices after Convert: where people look for them.
  return [sections[0], sections[1], shortcuts[1], sections[2], shortcuts[0], sections[3], sections[4], sections[5]];
}

function column(shelf) {
  const box = el('section', 'tools-col');
  const head = el('h2'); head.append(iconOf(shelf.icon), el('span', '', shelf.title));
  const list = el('ul');
  list.append(...shelf.items.map((item) => { const li = el('li'); li.append(link(item.href, item.title)); return li; }));
  box.append(head, list, link(shelf.main.href, shelf.main.label, 'tools-col-all'));
  return box;
}

let panelOpener = null;
export function setToolsPanel(open, focusBack) {
  const panel = $('tools-panel');
  if (panel.hidden === !open) return;
  panel.hidden = !open;
  for (const id of ['tools-button', 'menu-button']) $(id).setAttribute('aria-expanded', String(open));
  document.documentElement.classList.toggle('sheet-open', open);
  if (open) panel.querySelector('a')?.focus({ preventScroll: true });
  else if (focusBack && panelOpener) panelOpener.focus();
}

export function initSiteNav() {
  $('tools-columns').replaceChildren(...shelves().map(column));
  for (const id of ['tools-button', 'menu-button']) $(id).addEventListener('click', (event) => { panelOpener = event.currentTarget; setToolsPanel($('tools-panel').hidden); });
  document.addEventListener('keydown', (event) => { if (event.key === 'Escape' && !$('tools-panel').hidden) setToolsPanel(false, true); });
  document.addEventListener('click', (event) => { if (!$('tools-panel').hidden && !event.target.closest('#tools-panel, #tools-button, #menu-button')) setToolsPanel(false); });
  $('tools-panel').addEventListener('click', (event) => { if (event.target.closest('a')) setToolsPanel(false); });

  // Compact footer: the shelves and the popular tools by name, not all 150.
  $('footer-tools').replaceChildren(...SECTIONS.map((s) => { const li = el('li'); li.append(link('#' + s.id, s.title === 'Convert' ? 'Convert files' : s.title)); return li; }),
    ...[['#all', 'All tools'], ['#convert', 'Convert any file']].map(([href, text]) => { const li = el('li'); li.append(link(href, text)); return li; }));
  $('footer-popular').replaceChildren(...POPULAR.map((id) => { const li = el('li'); li.append(link('#' + id, titleOf(id))); return li; }));
}

// Lights up the top-bar entry for the open page: Convert, Use cases,
// Security, or Tools for a section, a tool or the All tools page.
export function markSection(id) {
  for (const a of document.querySelectorAll('.nav-link[data-nav]')) {
    const on = a.dataset.nav === id;
    a.classList.toggle('current', on);
    if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  }
  $('tools-button').classList.toggle('current', id === 'tools');
}
