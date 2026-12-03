// Colour themes. Runs before the page draws, so there's no flash of the wrong
// colours. "Auto" follows the device's light or dark setting. Each theme sits
// on the light or dark base (data-theme) and may add its own look (data-look).
(() => {
  const key = 'whitewash-theme';
  const THEMES = {
    auto: { label: 'Auto' },
    light: { label: 'Light', base: 'light' },
    dark: { label: 'Dark', base: 'dark' },
    terminal: { label: 'Terminal', base: 'dark', look: 'terminal' },
    amber: { label: 'Amber', base: 'dark', look: 'amber' },
    midnight: { label: 'Midnight', base: 'dark', look: 'midnight' },
    sepia: { label: 'Sepia', base: 'light', look: 'sepia' },
    contrast: { label: 'High contrast', base: 'light', look: 'contrast' },
  };
  const system = window.matchMedia('(prefers-color-scheme: dark)');
  let preference = 'auto';
  try {
    const saved = window.localStorage.getItem(key);
    if (Object.hasOwn(THEMES, saved)) preference = saved;
  } catch { /* Storage can be disabled; the theme still works in this tab. */ }

  function apply() {
    const root = document.documentElement;
    const theme = THEMES[preference].base ? THEMES[preference] : THEMES[system.matches ? 'dark' : 'light'];
    root.dataset.theme = theme.base;
    if (theme.look) root.dataset.look = theme.look; else delete root.dataset.look;
    const button = document.getElementById('theme-toggle');
    if (button) button.dataset.tip = 'Colours: ' + THEMES[preference].label;
    const list = document.getElementById('theme-list');
    if (list) for (const choice of list.querySelectorAll('[data-theme-choice]')) choice.setAttribute('aria-pressed', String(choice.dataset.themeChoice === preference));
  }

  function choose(name) {
    if (!Object.hasOwn(THEMES, name)) return;
    preference = name;
    try { if (name === 'auto') window.localStorage.removeItem(key); else window.localStorage.setItem(key, name); } catch { /* Not stored; still applies here. */ }
    apply();
  }

  function setOpen(open, focus) {
    const button = document.getElementById('theme-toggle'), list = document.getElementById('theme-list');
    list.hidden = !open;
    button.setAttribute('aria-expanded', String(open));
    if (open) list.querySelector('[aria-pressed="true"]')?.focus();
    else if (focus) button.focus();
  }

  apply();
  system.addEventListener('change', () => { if (preference === 'auto') apply(); });
  document.addEventListener('DOMContentLoaded', () => {
    const button = document.getElementById('theme-toggle'), list = document.getElementById('theme-list');
    list.replaceChildren(...Object.entries(THEMES).map(([name, theme]) => {
      const choice = document.createElement('button');
      choice.type = 'button'; choice.className = 'theme-choice'; choice.dataset.themeChoice = name;
      const swatch = document.createElement('span'); swatch.className = 'swatch swatch-' + name; swatch.setAttribute('aria-hidden', 'true');
      choice.append(swatch, document.createTextNode(theme.label));
      choice.addEventListener('click', () => { choose(name); setOpen(false, true); });
      return choice;
    }));
    apply();
    button.addEventListener('click', () => setOpen(list.hidden));
    document.addEventListener('click', (event) => { if (!list.hidden && !event.target.closest('#theme-list, #theme-toggle')) setOpen(false); });
    document.addEventListener('keydown', (event) => {
      if (list.hidden) return;
      if (event.key === 'Escape') setOpen(false, true);
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        const all = [...list.querySelectorAll('button')], i = all.indexOf(document.activeElement);
        event.preventDefault(); all[(i + (event.key === 'ArrowDown' ? 1 : all.length - 1)) % all.length].focus();
      }
    });
  });
})();
