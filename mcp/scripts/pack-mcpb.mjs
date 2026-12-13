// Builds a Claude Desktop extension (.mcpb) folder: the server, its Node
// packages and the website engines it needs, in build/docodile/. Then packs
// it with the official CLI if it is installed (npm i -g @anthropic-ai/mcpb).
//   node scripts/pack-mcpb.mjs
import { cp, rm, mkdir, readdir } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const mcp = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.resolve(mcp, '../website/dist');
const out = path.join(mcp, 'build', 'docodile');
await rm(out, { recursive: true, force: true });
await mkdir(path.join(out, 'site', 'vendor'), { recursive: true });

for (const f of ['manifest.json', 'server.mjs', 'package.json', 'package-lock.json', 'README.md']) await cp(path.join(mcp, f), path.join(out, f));
await cp(path.join(mcp, 'lib'), path.join(out, 'lib'), { recursive: true });
// The site's modules, and only the vendored libraries that run in Node (with their licences).
for (const f of await readdir(dist)) if (f.endsWith('.js')) await cp(path.join(dist, f), path.join(out, 'site', f));
for (const v of ['pdf-lib.esm.min.js', 'fontkit.umd.min.js', 'marked.esm.js', 'fflate.mjs', 'yaml.min.mjs', 'smol-toml.min.mjs', 'qr', 'pdfjs', 'fonts', 'licenses']) await cp(path.join(dist, 'vendor', v), path.join(out, 'site', 'vendor', v), { recursive: true });
execFileSync('npm', ['ci', '--omit=dev', '--no-audit', '--no-fund'], { cwd: out, stdio: 'inherit' });

try {
  execFileSync('mcpb', ['pack', out, path.join(mcp, 'build', 'docodile.mcpb')], { stdio: 'inherit' });
} catch {
  console.log('\nStaged in ' + out + '. To pack it: npx @anthropic-ai/mcpb pack ' + out);
}
