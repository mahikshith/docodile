// Every format on one page, with everything it turns into and everything that
// turns into it, so no route is hidden behind a menu.
import { FORMATS, FORMAT_GROUPS, targets, inputFormats, conversionCount } from './convert.js';
import { routeLink } from './catalog.js';
import { labelWithName, fromHeading, toHeading } from './label.js';

const $ = (id) => document.getElementById(id);

function chips(list) {
  const box = document.createElement('div'); box.className = 'fmt-chips';
  box.append(...list.map((link) => { const a = document.createElement('a'); a.className = 'fmt-chip'; a.href = link.href; a.textContent = link.label; a.dataset.tip = link.tip; a.setAttribute('aria-label', link.aria); return a; }));
  return box;
}

export function card(id, { anchor = true } = {}) {
  const into = targets(id), from = inputFormats().filter((f) => targets(f).includes(id));
  const box = document.createElement('article'); box.className = 'fmt'; if (anchor) box.id = 'fmt-' + id;
  box.dataset.search = (id + ' ' + FORMATS[id].label + ' ' + FORMATS[id].name).toLowerCase();
  const head = document.createElement('header');
  const title = document.createElement('h2'); title.textContent = FORMATS[id].label;
  const name = document.createElement('span'); name.textContent = FORMATS[id].name;
  head.append(title, name);
  if (into.length) { const go = document.createElement('a'); go.className = 'text-button'; go.href = '#convert?from=' + id; go.textContent = 'Convert ' + FORMATS[id].label + ' files'; go.dataset.tip = 'Pick a file and choose what it becomes'; head.append(go); }
  box.append(head);
  const row = (label, links) => { if (!links.length) return; const p = labelWithName(document.createElement('p'), label, FORMATS[id].label); p.className = 'fmt-label'; box.append(p, chips(links)); };
  row(fromHeading(FORMATS[id].label), into.map((to) => ({ ...routeLink(id, to), label: FORMATS[to].label, aria: FORMATS[id].label + ' to ' + FORMATS[to].label })));
  row(toHeading(FORMATS[id].label), from.map((f) => ({ ...routeLink(f, id), label: FORMATS[f].label, aria: FORMATS[f].label + ' to ' + FORMATS[id].label })));
  return box;
}

export function drawFormats() {
  const params = new URLSearchParams(location.hash.split('?')[1] || '');
  const focus = params.get('f');
  if (!$('formats-list').childElementCount) {
    $('formats-count').textContent = conversionCount() + ' conversions between ' + Object.keys(FORMATS).length + ' formats, all on your device.';
    $('formats-list').replaceChildren(...FORMAT_GROUPS.map(([title, ids]) => {
      const group = document.createElement('section'); group.className = 'fmt-group';
      const h = document.createElement('h2'); h.className = 'fmt-group-title'; h.textContent = title;
      const grid = document.createElement('div'); grid.className = 'fmt-grid';
      grid.append(...ids.filter((id) => FORMATS[id]).map(card));
      group.append(h, grid);
      return group;
    }));
    $('formats-filter').addEventListener('input', filter);
  }
  $('formats-filter').value = '';
  filter();
  if (focus && $('fmt-' + focus)) requestAnimationFrame(() => { $('fmt-' + focus).scrollIntoView({ block: 'start' }); $('fmt-' + focus).classList.add('flash'); setTimeout(() => $('fmt-' + focus)?.classList.remove('flash'), 1600); });
}

function filter() {
  const q = $('formats-filter').value.trim().toLowerCase();
  for (const card of document.querySelectorAll('#formats-list .fmt')) card.hidden = !!q && !card.dataset.search.includes(q);
  for (const group of document.querySelectorAll('#formats-list .fmt-group')) group.hidden = ![...group.querySelectorAll('.fmt')].some((c) => !c.hidden);
}
