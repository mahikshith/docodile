// The top bar links and the footer list, both drawn from the same six
// sections as the homepage, so a tool lives in the same place everywhere.
import { SECTIONS } from './catalog.js';

const el = (tag, className, text) => { const node = document.createElement(tag); if (className) node.className = className; if (text) node.textContent = text; return node; };
const link = (href, text, className) => { const a = el('a', className, text); a.href = href; return a; };

export function initSiteNav() {
  const tab = (id, text) => { const a = link('#' + id, text, 'tab-link'); a.dataset.nav = id; return a; };
  document.getElementById('section-tabs').replaceChildren(tab('home', 'All tools'), ...SECTIONS.map((s) => tab(s.id, s.title)));

  // Every tool and conversion, once, under the group it lives in.
  document.getElementById('footer-tools').replaceChildren(...SECTIONS.flatMap((s) => s.groups).map((g) => {
    // Short lists stay in one column, and the longest starts a column of its own.
    const box = el('div', 'footer-group' + (g.cards.length <= 12 ? ' short' : g.cards.length > 24 ? ' tall' : ''));
    const list = el('ul');
    list.append(...g.cards.map((card) => { const li = el('li'); li.append(link(card.href, card.title)); return li; }));
    box.append(el('h3', '', g.title), list);
    return box;
  }));
}

// Lights up the section the open page belongs to.
export function markSection(id) {
  for (const a of document.querySelectorAll('.tab-link')) {
    const on = a.dataset.nav === id;
    a.classList.toggle('current', on);
    if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  }
}
