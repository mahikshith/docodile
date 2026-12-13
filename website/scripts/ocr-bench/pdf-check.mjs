// node pdf-check.mjs <dist> <out.pdf> <image...>: the searchable PDF the site makes from these pictures.
const { chromium } = await import(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright/index.mjs');
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const [dist, out, ...files] = process.argv.slice(2);
const types = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.wasm': 'application/wasm', '.json': 'application/json', '.ttf': 'font/ttf' };
const server = http.createServer((req, res) => { const u = decodeURIComponent(req.url.split('?')[0]); const p = u.startsWith('/__f/') ? files[+u.slice(5)] : path.join(dist, u.replace(/\/$/, '/index.html')); fs.readFile(p, (e, d) => { if (e) { res.writeHead(404); res.end(); } else { res.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' }); res.end(d); } }); }).listen(0);
const browser = await chromium.launch(); const page = await browser.newPage();
page.on('pageerror', (e) => console.log('pageerror', e.message));
await page.goto(`http://localhost:${server.address().port}/index.html`);
const got = await page.evaluate(async (n) => {
  const ocr = await import('./conv-ocr.js');
  const blobs = []; for (let i = 0; i < n; i++) blobs.push(await (await fetch('/__f/' + i)).blob());
  const r = await ocr.recognize(blobs, { pdf: true });
  const bytes = await ocr.joinPdfs(r.pages.map((p) => p.pdf), r.pages.map((p) => p.pageWidth));
  let bin = ''; for (let i = 0; i < bytes.length; i += 32768) bin += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return { b64: btoa(bin), info: r.pages.map((p) => [p.width, p.height, Math.round(p.pageWidth), p.fixed.join('+')].join(' ')) };
}, files.length);
fs.writeFileSync(out, Buffer.from(got.b64, 'base64'));
console.log(got.info.join('\n'));
await browser.close(); server.close();
