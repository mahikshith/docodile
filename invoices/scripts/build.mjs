// Puts the invoices app together in invoices/dist (or the folder given).
// The app's own files are in invoices/src. The engines it shares with Docodile
// (OCR, PDF, Word, Excel, the log) stay in website/dist and are copied from
// there, so there is one copy of each to look after. Only what the app's files
// import is copied, followed from import to import.
//   node scripts/build.mjs [folder]
import { cp, mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { join, resolve } from 'node:path';

const here = (path) => fileURLToPath(new URL(path, import.meta.url));
const SRC = here('../src/'), SITE = here('../../website/dist/');
// Libraries the shared engines load by address, not by import, so they are named here.
const VENDOR = ['pdf-lib.esm.min.js', 'fontkit.umd.min.js', 'fflate.mjs', 'utif.js', 'pdfjs', 'fonts', 'tesseract', 'heif', 'qr', 'licenses'];
const NOT_USED = /licenses\/(aac|lame|jsquash|libarchive|libflac|mathjax|mediabunny|mozjpeg|oxipng|qpdf|smol|yaml|marked)/;
// The big parts, named the way people think of them, for the "Use it offline" button.
const ENGINES = [['PDFs', /^vendor\/(pdfjs|pdf-lib|fontkit)/], ['Letters for PDFs', /^vendor\/fonts\//], ['Reading photos and scans', /^vendor\/tesseract\//], ['iPhone photos, TIFF and QR codes', /^vendor\//]];

const importsOf = (code) => [...code.replace(/^\s*\/\/.*$/gm, '').matchAll(/(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)['"]\.\/([\w./-]+\.m?js)['"]/g)].map((m) => m[1]);

async function walk(dir, base = '') {
  const out = [];
  for (const entry of await readdir(join(dir, base), { withFileTypes: true })) {
    const rel = base ? base + '/' + entry.name : entry.name;
    if (entry.isDirectory()) out.push(...await walk(dir, rel)); else if (entry.name !== '.DS_Store') out.push(rel);
  }
  return out.sort();
}

export async function build(target = here('../dist/')) {
  const out = resolve(target);
  await rm(out, { recursive: true, force: true });
  await mkdir(out, { recursive: true });
  await cp(SRC, out, { recursive: true });
  // The app's scripts, then whatever they import that the app doesn't have itself.
  const seen = new Set(), queue = (await walk(SRC)).filter((f) => /\.m?js$/.test(f) && !f.includes('/'));
  const shared = [];
  while (queue.length) {
    const file = queue.pop();
    if (seen.has(file) || file.startsWith('vendor/')) continue;
    seen.add(file);
    if (!existsSync(join(out, file))) {
      if (!existsSync(join(SITE, file))) throw new Error('No such file: ' + file);
      await cp(join(SITE, file), join(out, file));
      shared.push(file);
    }
    queue.push(...importsOf(await readFile(join(out, file), 'utf8')));
  }
  for (const name of VENDOR) await cp(join(SITE, 'vendor', name), join(out, 'vendor', name), { recursive: true, filter: (from) => !NOT_USED.test(from) });

  // The list the offline worker keeps: the app itself, and the big engines apart.
  const hash = createHash('sha256'), shell = ['./'], engines = ENGINES.map(([name]) => ({ name, files: [], bytes: 0 }));
  for (const file of await walk(out)) {
    if (/^(offline\.json|sw\.js)$|^vendor\/licenses\//.test(file)) continue;
    hash.update(file + '\0').update(await readFile(join(out, file)));
    if (!file.startsWith('vendor/')) { shell.push('./' + file); continue; }
    const group = engines[ENGINES.findIndex(([, test]) => test.test(file))];
    group.files.push('./' + file); group.bytes += (await stat(join(out, file))).size;
  }
  const version = hash.digest('hex').slice(0, 12);
  // What it takes to make and see a PDF, fetched quietly after the first visit so the first trip offline can already send an invoice.
  const first = engines.flatMap((g) => g.files).filter((f) => /\/(pdf-lib\.esm\.min\.js|pdfjs\/pdf(\.worker)?\.min\.mjs)$/.test(f));
  if (first.length !== 3) throw new Error('The PDF engine files have moved: ' + first.join(', '));
  await writeFile(join(out, 'offline.json'), JSON.stringify({ version, shell, first, engines }, null, 1) + '\n');
  return { out, version, shared: shared.sort(), files: shell.length - 1 };
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const done = await build(process.argv[2]);
  console.log('Built ' + done.out + ', version ' + done.version + ': ' + done.files + ' files, ' + done.shared.length + ' engine scripts shared with Docodile (' + done.shared.join(', ') + ')');
}
