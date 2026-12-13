// node bench.mjs <dist> <setDir> <outJson> [options-json|new] [filter]
// Runs the site's OCR (conv-ocr.js recognize) on every picture of the hard-case set in headless
// Chromium and scores it against truth.json: share of words and of numbers read, and the
// character error rate of the text in reading order. Make the set first:
//   python3 gen.py <setDir>      (needs Pillow, numpy and the Liberation fonts)
// Playwright is taken from PLAYWRIGHT (default /opt/node-tools/node_modules/playwright/index.mjs).
const { chromium } = await import(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright/index.mjs');
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const [dist, set, outFile, variant = 'base', filter = ''] = process.argv.slice(2);
const truth = JSON.parse(fs.readFileSync(path.join(set, 'truth.json'), 'utf8'));
const types = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.wasm': 'application/wasm', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.onnx': 'application/octet-stream', '.txt': 'text/plain' };
const server = http.createServer((req, res) => { const u = decodeURIComponent(req.url.split('?')[0]); const p = u.startsWith('/__set/') ? path.join(set, path.basename(u)) : path.join(dist, u.replace(/\/$/, '/index.html')); fs.readFile(p, (e, d) => { if (e) { res.writeHead(404); res.end(); } else { res.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' }); res.end(d); } }); }).listen(0);
const norm = (s) => s.normalize('NFKC').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, ' ').trim();
function distance(a, b) {
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { const row = [i]; for (let j = 1; j <= b.length; j++) row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = row; }
  return prev[b.length];
}
function score(lines, text) {
  const want = norm(lines.join(' ')), got = norm(text);
  const cer = distance(want, got) / want.length;
  const bag = new Map(); for (const w of got.split(' ')) bag.set(w, (bag.get(w) || 0) + 1);
  let hit = 0, nums = 0, numHit = 0; const words = want.split(' ');
  for (const w of words) { const num = /\d/.test(w); if (num) nums++; if (bag.get(w) > 0) { bag.set(w, bag.get(w) - 1); hit++; if (num) numHit++; } }
  return { cer: Math.min(cer, 1), words: hit / words.length, numbers: nums ? numHit / nums : 1 };
}
const names = Object.keys(truth).filter((n) => n.includes(filter));
const browser = await chromium.launch(); const results = {};
const queue = [...names];
async function lane() {
  const page = await browser.newPage(); page.on('pageerror', (e) => console.error('pageerror', e.message));
  await page.goto(`http://localhost:${server.address().port}/index.html`);
  for (let name; (name = queue.shift());) {
    const t0 = Date.now();
    let text = '', error = '';
    try {
      text = await page.evaluate(async ({ name, variant }) => {
        const ocr = await import('./conv-ocr.js');
        const blob = await (await fetch('/__set/' + name)).blob();
        const options = variant === 'base' || variant === 'new' ? {} : JSON.parse(variant);
        const r = await ocr.recognize([blob], options);
        return r.pages[0].lines.map((l) => l.text).join("\n") + "\n##" + ocr.textFromOcr(r.pages) + "\n@@" + r.pages[0].fixed.join(",");
      }, { name, variant });
    } catch (e) { error = String(e.message).slice(0, 200); }
    let fixed = ''; { const at = text.lastIndexOf('\n@@'); if (at >= 0) { fixed = text.slice(at + 3); text = text.slice(0, at); } }
    let flow = text; { const at = text.indexOf('\n##'); if (at >= 0) { flow = text.slice(at + 3); text = text.slice(0, at); } }
    results[name] = { ...score(truth[name], text), cer: score(truth[name], flow).cer, ms: Date.now() - t0, error, text, flow, fixed };
    const r = results[name];
    console.log(name.padEnd(24), 'cer', r.cer.toFixed(3), 'words', r.words.toFixed(2), 'nums', r.numbers.toFixed(2), (r.ms / 1000).toFixed(1) + 's', r.fixed, error);
  }
  await page.close();
}
await Promise.all([lane(), lane(), lane()]);
const list = names.map((n) => results[n]), avg = (k) => list.reduce((s, r) => s + r[k], 0) / list.length;
console.log('\nALL', names.length, 'cer', avg('cer').toFixed(3), 'words', avg('words').toFixed(3), 'numbers', avg('numbers').toFixed(3), 'unusable (words<0.5):', list.filter((r) => r.words < 0.5).length);
fs.writeFileSync(outFile, JSON.stringify(results, null, 1));
await browser.close(); server.close();
