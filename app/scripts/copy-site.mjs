// Builds www/, which Capacitor packs into the app:
//   www/index.html  the app's own phone screens (app/ui/index.html), with their files in www/ui/
//   www/site.html   the website's page, for the tools that still open the site's tool page,
//                   marked <html data-app="android"> and given the app's chrome (app/web/)
// Every engine, library and font stays where the website keeps it, so relative paths work.
// The app works offline from the first launch, so the offline worker is left out.
import { cpSync, rmSync, readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
const site = new URL('../../website/dist/', import.meta.url), www = new URL('../www/', import.meta.url);
const ui = new URL('../ui/', import.meta.url);
rmSync(www, { recursive: true, force: true });
cpSync(site, www, { recursive: true, filter: (src) => !src.endsWith('/sw.js') });

// The website's page becomes site.html, with the app's chrome around its tool pages.
const page = readFileSync(new URL('index.html', www), 'utf8');
const html = page
  .replace('<html lang="en"', '<html lang="en" data-app="android"')
  .replace('</head>', '<link rel="stylesheet" href="./app.css">\n<script type="module" src="./app-bridge.js"></script>\n<script type="module" src="./app-site.js"></script>\n</head>');
if (!html.includes('app-site.js') || !html.includes('data-app="android"')) throw new Error('index.html has changed shape: no <html lang="en" or </head>');
writeFileSync(new URL('site.html', www), html);
cpSync(new URL('../web/', import.meta.url), www, { recursive: true });

// The app's own screens are the entry page.
cpSync(new URL('index.html', ui), new URL('index.html', www));
cpSync(ui, new URL('ui/', www), { recursive: true, filter: (src) => !src.endsWith('/ui/index.html') });

// Capacitor's licences sit with the site's, for the app's Licences screen.
const licences = new URL('ui/licenses/', www);
mkdirSync(licences, { recursive: true });
for (const name of ['core', 'android', 'filesystem', 'share', 'haptics']) {
  const file = new URL('../node_modules/@capacitor/' + name + '/LICENSE', import.meta.url);
  if (existsSync(file)) cpSync(file, new URL('capacitor-' + name + '.txt', licences));
}

// The site registers ./sw.js; in the app every file is already on the phone, so it does nothing.
writeFileSync(new URL('sw.js', www), '// Every file is inside the app already.\n');
console.log('Built www/: the app at index.html, the site at site.html');
