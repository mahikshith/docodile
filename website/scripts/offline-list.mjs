// Writes dist/offline.json: the files the service worker keeps for offline
// use. "shell" is the site itself (cached on first visit); "engines" are the
// optional downloads behind "Use offline". Run after adding or changing files:
//   npm run offline-list
// tests/offline.test.mjs fails when the list is out of date.
import { readdir, readFile, stat, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const dist = fileURLToPath(new URL('../dist/', import.meta.url));
const SKIP = /(^|\/)(offline\.json|sw\.js|\.DS_Store)$|^vendor\/licenses\//;
// Engines, grouped the way people think of them.
const GROUPS = [
  ['PDF tools', /^vendor\/(pdfjs|pdf-lib|qpdf|fontkit)/],
  ['Fonts for PDFs and resumes', /^vendor\/fonts\//],
  ['Reading text from scans', /^vendor\/tesseract\//],
  ['Audio and video', /^vendor\/media\//],
  ['Archives (ZIP, 7Z, RAR)', /^vendor\/(libarchive|fflate)/],
  ['Photos (HEIC, compression)', /^vendor\/(heif|jsquash)\//],
  ['QR codes', /^vendor\/qr\//],
  ['Documents and data', /^vendor\//],
];

async function walk(dir, base = '') {
  const out = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const rel = base + entry.name;
    if (entry.isDirectory()) out.push(...await walk(dir + entry.name + '/', rel + '/'));
    else if (!SKIP.test(rel)) out.push(rel);
  }
  return out.sort();
}

export async function offlineList() {
  const files = await walk(dist);
  const hash = createHash('sha256');
  const engines = GROUPS.map(([name]) => ({ name, files: [], bytes: 0 }));
  const shell = ['./'];
  for (const file of files) {
    const bytes = await readFile(dist + file);
    hash.update(file + '\0').update(bytes);
    if (!file.startsWith('vendor/')) { shell.push('./' + file); continue; }
    const group = engines[GROUPS.findIndex(([, test]) => test.test(file))];
    group.files.push('./' + file); group.bytes += (await stat(dist + file)).size;
  }
  return { version: hash.digest('hex').slice(0, 12), shell, engines: engines.filter((g) => g.files.length) };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const list = await offlineList();
  await writeFile(dist + 'offline.json', JSON.stringify(list, null, 1) + '\n');
  console.log('offline.json: version ' + list.version + ', ' + list.shell.length + ' site files, ' + list.engines.reduce((n, g) => n + g.files.length, 0) + ' engine files');
}
