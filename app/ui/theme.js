// Runs before the app draws, so there is no flash of the wrong colours. The
// choice is shared with the site's pages inside the app (same storage key).
(() => {
  const KEY = 'whitewash-theme';
  const system = matchMedia('(prefers-color-scheme: dark)');
  const stored = () => { try { return localStorage.getItem(KEY) || 'auto'; } catch { return 'auto'; } };
  const apply = () => {
    const choice = stored();
    const dark = choice === 'dark' || ((choice === 'auto' || !['light', 'contrast'].includes(choice)) && system.matches);
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    document.dispatchEvent(new CustomEvent('app-theme', { detail: { dark } }));
  };
  window.appTheme = {
    get: () => (['light', 'dark'].includes(stored()) ? stored() : 'auto'),
    set: (choice) => { try { if (choice === 'auto') localStorage.removeItem(KEY); else localStorage.setItem(KEY, choice); } catch { /* applies for now */ } apply(); },
  };
  system.addEventListener('change', apply);
  apply();
})();
