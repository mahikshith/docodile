// Builds www/, which Capacitor packs into the Android app: the web app as it is, with web/ added.
import { cp, readFile, writeFile, readdir, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from '../../scripts/build.mjs';

const at = (path) => fileURLToPath(new URL(path, import.meta.url)), www = at('../www/');
await build(www);
await cp(at('../web/'), www, { recursive: true });
const page = await readFile(www + 'index.html', 'utf8'), start = '<script type="module" src="./app.js"></script>', sheet = '<link rel="stylesheet" href="./app.css">';
if (!page.includes(start) || !page.includes(sheet)) throw new Error('index.html has changed shape');
await writeFile(www + 'index.html', page.replace(sheet, sheet + '\n<link rel="stylesheet" href="./phone.css">').replace(start, '<script type="module" src="./phone.js"></script>\n' + start));
// Everything is in the app already, so there is no offline worker.
await writeFile(www + 'sw.js', '// Every file is inside the app already.\n');
await mkdir(www + 'vendor/licenses', { recursive: true });
for (const name of (await readdir(at('../node_modules/@capacitor/')).catch(() => []))) await cp(at('../node_modules/@capacitor/' + name + '/LICENSE'), www + 'vendor/licenses/capacitor-' + name + '.txt').catch(() => {});
console.log('Built www/');
