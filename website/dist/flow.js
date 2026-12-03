// The in-and-out picture on every tool card: the files that go in, an arrow,
// and the files that come out. A tool that changes a file in place shows the
// file with the tool's icon on its corner; a tool with no file shows the icon.
const SVG = 'http://www.w3.org/2000/svg';

export function icon(name) {
  const svg = document.createElementNS(SVG, 'svg'); svg.setAttribute('aria-hidden', 'true'); svg.setAttribute('viewBox', '0 0 24 24');
  const use = document.createElementNS(SVG, 'use'); use.setAttribute('href', '#' + (name || 'file'));
  svg.append(use);
  return svg;
}

// One little coloured file: { label: 'PDF', kind: 'pdf', small }.
export function fileBadgeMark({ label, kind, small }) {
  const badge = document.createElement('span');
  badge.className = 'fb' + (small ? ' small' : '') + (label.length > 3 ? ' long' : '') + (/^[A-Z0-9]+$/.test(label) ? '' : ' glyph');
  badge.dataset.kind = kind; badge.textContent = label;
  return badge;
}

const pile = (list) => { const box = document.createElement('span'); box.className = 'fb-pile'; box.append(...list.map(fileBadgeMark)); return box; };

// flow: { in: [badge], out: [badge] } from catalog.js, or null.
export function flowMark(flow, iconName) {
  const box = document.createElement('span'); box.className = 'flow'; box.setAttribute('aria-hidden', 'true');
  if (!flow) { box.classList.add('flow-icon'); box.append(icon(iconName)); return box; }
  box.append(pile(flow.in));
  if (flow.out.length) {
    const arrow = icon('arrow-right'); arrow.classList.add('flow-arrow');
    box.append(arrow, pile(flow.out));
  } else {
    const does = document.createElement('span'); does.className = 'flow-does'; does.append(icon(iconName));
    box.append(does);
  }
  return box;
}
