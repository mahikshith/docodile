// Help: the jobs people come for. Each one is shown on the real screens, with a finger on what to press.
import { el, goRow } from './kit.js';
import { GUIDES, startGuide, startTour } from './tour.js';

export function helpScreen(app) {
  const around = () => { app.go('home'); const wait = setInterval(() => { if (document.body.dataset.screen === 'home') { clearInterval(wait); startTour(app, 'home'); } }, 60); setTimeout(() => clearInterval(wait), 4000); };
  return { node: [app.top('Help', { back: 'home' }), el('p', { class: 'soft' }, 'Pick one. A finger shows you where to press.'),
    el('div', { class: 'card card-list' }, Object.entries(GUIDES).filter(([, g]) => !g.needs || g.needs(app)).map(([id, g]) => goRow(g.ic, g.name, '', () => startGuide(app, id))), goRow('home', 'Look around', '', around))], title: 'Help' };
}
