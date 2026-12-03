// The format menus in the top bar (PDF, Word, Excel, PowerPoint, Images).
// One shared panel opens under the header, lined up with the clicked label.
import { formatMenu } from './catalog.js';
import { labelWithName } from './label.js';

const $ = (id) => document.getElementById(id);
let open = null;

function column({ title, name, items, compact, back }) {
  const box = document.createElement('section');
  const head = labelWithName(document.createElement('h3'), title, name);
  const list = document.createElement('div'); list.className = 'fm-links' + (compact ? ' compact' : '');
  list.append(...items.map((item) => {
    const link = document.createElement('a');
    // Under a "Convert Word to" heading a link only needs the other format's name.
    link.href = item.href; link.className = 'fm-link'; link.textContent = compact ? (back ? item.back : item.short) || item.title : item.title;
    if (compact) link.setAttribute('aria-label', item.title.replace(' → (to) ', ' to '));
    if (item.tip) link.dataset.tip = item.tip;
    return link;
  }));
  box.append(head, list);
  return box;
}

function fill(id) {
  const menu = formatMenu(id);
  const top = document.createElement('div'); top.className = 'fm-top';
  const title = document.createElement('strong'); title.textContent = menu.title;
  const all = document.createElement('a'); all.href = menu.all; all.className = 'text-button'; all.textContent = menu.allLabel; all.dataset.tip = id === 'more' ? 'Every format, both ways' : 'Show every tool for ' + menu.title + ' files';
  top.append(title, all);
  const cols = document.createElement('div'); cols.className = 'fm-cols';
  cols.append(...menu.columns.filter((c) => c.items.length).map(column));
  $('format-menu').classList.toggle('compact', id === 'more');
  $('format-menu').replaceChildren(top, cols);
}

function place(button) {
  const panel = $('format-menu');
  const wide = window.innerWidth > 720;
  // On phones the tabs wrap onto a second row, so sit under the whole header.
  const top = Math.round(document.querySelector('.header').getBoundingClientRect().bottom) + 6;
  panel.style.top = top + 'px';
  panel.style.maxHeight = (window.innerHeight - top - 12) + 'px';
  panel.classList.toggle('docked', !wide);
  if (!wide) { panel.style.left = ''; return; }
  const width = panel.offsetWidth, rect = button.getBoundingClientRect();
  panel.style.left = Math.max(12, Math.min(rect.left, window.innerWidth - width - 12)) + 'px';
}

export function closeFormatMenu(focus = false) {
  if (!open) return;
  const button = open; open = null;
  button.setAttribute('aria-expanded', 'false');
  $('format-menu').hidden = true;
  if (focus) button.focus();
}

function show(button) {
  if (open === button) { closeFormatMenu(); return; }
  closeFormatMenu();
  open = button;
  button.setAttribute('aria-expanded', 'true');
  fill(button.dataset.menu);
  $('format-menu').hidden = false;
  place(button);
}

export function initNav() {
  const buttons = [...document.querySelectorAll('.tab-link[data-menu]')];
  for (const button of buttons) {
    button.addEventListener('click', () => show(button));
    // Like a menu bar: once one menu is open, pointing at another switches to it.
    button.addEventListener('pointerenter', (event) => { if (open && open !== button && event.pointerType === 'mouse') show(button); });
    button.addEventListener('keydown', (event) => {
      if (event.key === 'ArrowDown') { event.preventDefault(); if (open !== button) show(button); $('format-menu').querySelector('a')?.focus(); }
    });
  }
  $('format-menu').addEventListener('click', (event) => { if (event.target.closest('a')) closeFormatMenu(); });
  document.addEventListener('click', (event) => {
    if (open && !$('format-menu').contains(event.target) && !event.target.closest('.tab-link[data-menu]')) closeFormatMenu();
  });
  document.addEventListener('keydown', (event) => { if (event.key === 'Escape' && open) closeFormatMenu(true); });
  window.addEventListener('resize', () => { if (open) place(open); });
  window.addEventListener('hashchange', () => closeFormatMenu());
}
