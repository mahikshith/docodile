// Docodile app: starts the phone screens.
import * as kit from './kit.js';
import { register, start } from './nav.js';
import { home, toolsScreen, filesScreen, settings, preview, licences, welcome } from './screens.js';
import { toolScreen } from './jobs.js';
import { startIncoming } from './incoming.js';
import { launch } from './croc.js';

// The status and navigation bar icons follow the theme (Capacitor's SystemBars).
function systemBars() {
  const bars = kit.plugins.SystemBars;
  if (!kit.native || !bars) return;
  const dark = document.documentElement.dataset.theme === 'dark';
  Promise.resolve(bars.setStyle({ style: dark ? 'DARK' : 'LIGHT' })).catch(() => {});
}
document.addEventListener('app-theme', systemBars);

await kit.loadSprite().catch(() => {});
register({ home, tools: toolsScreen, files: filesScreen, settings, tool: toolScreen, file: preview, licences });
await start();
systemBars();
welcome();
launch();
startIncoming();
