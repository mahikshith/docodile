// The column beside a tool: what people usually do next, and the other tools
// in the same group. Keeps wide screens from showing one narrow card.
import { categoryOf } from './catalog.js';
import { USE_CASES, stepLink } from './usecases.js';

function links(title, list) {
  if (!list.length) return null;
  const box = document.createElement('section');
  const h = document.createElement('h2'); h.textContent = title;
  const ul = document.createElement('ul');
  ul.append(...list.map((item) => {
    const li = document.createElement('li');
    const a = document.createElement('a'); a.href = item.href; a.textContent = item.title;
    if (item.tip) a.dataset.tip = item.tip;
    li.append(a); return li;
  }));
  box.append(h, ul);
  return box;
}

// Steps that follow this tool in the use cases, most common first.
export function nextSteps(id) {
  const counts = new Map();
  for (const uc of USE_CASES) {
    const i = uc.steps.indexOf(id);
    if (i >= 0 && i < uc.steps.length - 1) counts.set(uc.steps[i + 1], (counts.get(uc.steps[i + 1]) || 0) + 1);
  }
  return [...counts].sort((a, b) => b[1] - a[1]).map(([step]) => stepLink(step)).filter(Boolean).slice(0, 3);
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
  const group = categoryOf('#' + tool.id);
  const more = (group?.cards || []).filter((card) => card.href !== '#' + tool.id).slice(0, 6).map((card) => ({ href: card.href, title: card.title, tip: card.description.split(/(?<=\.)\s/)[0] }));
  const sections = [links('Often next', nextSteps(tool.id)), links(group ? 'Also in ' + group.title : 'More tools', more)].filter(Boolean);
  const safe = document.createElement('p'); safe.className = 'aside-safe'; safe.textContent = 'Runs on this device. Nothing is uploaded.';
  aside.replaceChildren(...sections, safe);
  aside.hidden = false;
}
