// The colours, set before the page draws so there is no flash of another palette.
(() => {
  const KEY = 'docodile-invoices-look', PALETTES = ['emerald', 'aubergine', 'lagoon'], MODES = ['night', 'day', 'auto'];
  const BAR = { emerald: ['#06231B', '#A9CDBB'], aubergine: ['#1F0F2A', '#C3AEDA'], lagoon: ['#04202D', '#9CCBD6'] };
  const light = window.matchMedia('(prefers-color-scheme: light)');
  let look = { palette: 'emerald', mode: 'night' };
  try { const got = JSON.parse(localStorage.getItem(KEY) || '{}'); if (PALETTES.includes(got.palette)) look.palette = got.palette; if (MODES.includes(got.mode)) look.mode = got.mode; } catch { /* storage off or broken: the default look */ }
  const apply = () => {
    const root = document.documentElement, day = look.mode === 'day' || look.mode === 'auto' && light.matches;
    root.dataset.palette = look.palette; root.dataset.mode = day ? 'day' : 'night';
    const bar = document.querySelector('meta[name="theme-color"]');
    if (bar) bar.content = BAR[look.palette][day ? 1 : 0];
  };
  apply();
  light.addEventListener('change', apply);
  window.docodileLook = { get: () => ({ ...look }), set: (change) => { look = { ...look, ...change }; try { localStorage.setItem(KEY, JSON.stringify(look)); } catch { /* used for this visit */ } apply(); } };
})();
