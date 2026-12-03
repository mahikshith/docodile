// The column beside a tool: up to three things people usually do next, each
// with the same in-and-out picture as its card. Tools with no usual next step
// show three neighbours from the same group instead.
import { categoryOf, allCards, readFlow } from './catalog.js';
import { USE_CASES, stepLink } from './usecases.js';
import { flowMark } from './flow.js';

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

// What the column lists for a tool: { title, items: [{ href, title, tip, flow, icon }] }.
export function asideLinks(id) {
  const cards = allCards(), here = '#' + id;
  const dress = (item) => {
    const card = cards.find((c) => c.href === item.href);
    const route = /^#convert\?from=(\w+)&to=(\w+)$/.exec(item.href);
    return { ...item, flow: card ? card.flow : route ? readFlow(route[1] + '>' + route[2]) : null, icon: card?.icon || 'swap' };
  };
  const next = nextSteps(id);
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
  const { title, items } = asideLinks(tool.id);
  const parts = [];
  if (items.length) {
    const h = document.createElement('h2'); h.textContent = title;
    const ul = document.createElement('ul');
    ul.append(...items.map((item) => {
      const li = document.createElement('li');
      const a = document.createElement('a'); a.href = item.href;
      if (item.tip) a.dataset.tip = item.tip;
      const name = document.createElement('span'); name.textContent = item.title;
      a.append(flowMark(item.flow, item.icon), name); li.append(a); return li;
    }));
    parts.push(h, ul);
  }
  const safe = document.createElement('p'); safe.className = 'aside-safe'; safe.textContent = 'Runs on this device. Nothing is uploaded.';
  aside.replaceChildren(...parts, safe);
  aside.hidden = false;
}
