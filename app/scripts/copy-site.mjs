// Copies the website's files into www/, which Capacitor packs into the app.
// The app works offline from the first launch, so the offline worker is left out.
import { cpSync, rmSync, readFileSync, writeFileSync } from 'node:fs';
const site = new URL('../../website/dist/', import.meta.url), www = new URL('../www/', import.meta.url);
rmSync(www, { recursive: true, force: true });
cpSync(site, www, { recursive: true, filter: (src) => !src.endsWith('/sw.js') });
const index = new URL('index.html', www);
// The app's own files: catching saved files (app-bridge.js), the tabs and
// files shared into the app (app-home.js, tool list in app-tools.js), and their styles.
cpSync(new URL('../web/', import.meta.url), www, { recursive: true });
// The site registers ./sw.js; in the app every file is already on the phone, so it does nothing.
writeFileSync(new URL('sw.js', www), '// Every file is inside the app already.\n');
const html = readFileSync(index, 'utf8')
  .replace('<html lang="en"', '<html lang="en" data-app="android"')
  .replace('</head>', '<link rel="stylesheet" href="./app.css">\n<script type="module" src="./app-bridge.js"></script>\n<script type="module" src="./app-home.js"></script>\n</head>');
if (!html.includes('app-home.js')) throw new Error('index.html has no </head>');
writeFileSync(index, html);
console.log('Copied the site into www/');
