// Draws the app icons and splash screens from the site's logo (website/dist/mark.svg).
// Run with Playwright available: node app/scripts/make-icons.mjs <path to playwright index.mjs>
import { readFileSync, writeFileSync } from 'node:fs';
const { chromium } = await import(process.argv[2] || 'playwright');
const res = new URL('../android/app/src/main/res/', import.meta.url);
const mark = readFileSync(new URL('../../website/dist/mark.svg', import.meta.url), 'utf8').trim();
const head = /<g transform[\s\S]*<\/g><\/svg>$/.exec(mark)[0].replace(/<\/svg>$/, '');
const defs = /<defs>[\s\S]*?<\/defs>/.exec(mark)[0];
const svg = (inner, vb = '0 0 64 64') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}">${defs}${inner}</svg>`;
const round = svg(`<circle cx="32" cy="32" r="32" fill="url(#g)"/><g transform="translate(6.4 6.4) scale(.8)">${head}</g>`);
// Adaptive icon foreground: 108 units, the logo inside the middle 66 (Android's safe zone).
const fore = svg(`<g transform="translate(10.8 9.4) scale(1.35)">${head}</g>`, '0 0 108 108');
const page = (w, h) => `<html><body style="margin:0;background:#f7f8fa;display:grid;place-items:center;width:${w}px;height:${h}px"><img style="width:${Math.round(Math.min(w, h) * 0.28)}px" src="data:image/svg+xml;base64,${Buffer.from(mark).toString('base64')}"></body></html>`;
const b = await chromium.launch(); const p = await b.newPage();
async function draw(file, w, h, html) {
  await p.setViewportSize({ width: w, height: h });
  await p.setContent(html); await p.waitForTimeout(50);
  writeFileSync(new URL(file, res), await p.screenshot({ omitBackground: true }));
}
const img = (s, w) => `<html><body style="margin:0;background:transparent"><img style="display:block;width:${w}px;height:${w}px" src="data:image/svg+xml;base64,${Buffer.from(s).toString('base64')}"></body></html>`;
for (const [dir, size] of [['mdpi', 48], ['hdpi', 72], ['xhdpi', 96], ['xxhdpi', 144], ['xxxhdpi', 192]]) {
  await draw(`mipmap-${dir}/ic_launcher.png`, size, size, img(mark, size));
  await draw(`mipmap-${dir}/ic_launcher_round.png`, size, size, img(round, size));
  const f = size * 2.25; await draw(`mipmap-${dir}/ic_launcher_foreground.png`, f, f, img(fore, f));
}
for (const [dir, w, h] of [['', 480, 320], ['-land-mdpi', 480, 320], ['-land-hdpi', 800, 480], ['-land-xhdpi', 1280, 720], ['-land-xxhdpi', 1600, 960], ['-land-xxxhdpi', 1920, 1280], ['-port-mdpi', 320, 480], ['-port-hdpi', 480, 800], ['-port-xhdpi', 720, 1280], ['-port-xxhdpi', 960, 1600], ['-port-xxxhdpi', 1280, 1920]]) {
  await draw(`drawable${dir}/splash.png`, w, h, page(w, h));
}
await b.close();
writeFileSync(new URL('values/ic_launcher_background.xml', res), '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#139A59</color>\n</resources>\n');
console.log('Icons and splash screens drawn');
