// Measures how smooth the app's motion is, the way a cheap phone would run it:
// Chromium with the CPU slowed 4 times (CDP Emulation.setCPUThrottlingRate).
// It records every frame (requestAnimationFrame) and every long animation frame
// during three moments: a tile opening its tool, a sheet opening, and the
// working screen while a real PDF is compressed. Then, if a folder is given,
// it saves the croc's working animation as stepped frames and screenshots.
//   npm run copy-site && node scripts/motion-check.mjs [folder]
// MEASURE=0 skips the frame timing, SHOTS=0 the screenshots, CPU_RATE changes the slowdown.
// Needs Playwright (PLAYWRIGHT=/path/to/playwright/index.mjs). APP_URL uses a running server.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve, fake } from './phone.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const www = path.resolve(here, '../www'), site = path.resolve(here, '../../website/dist');
const out = process.argv[2];
if (out) fs.mkdirSync(out, { recursive: true });
const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright');
const samples = process.env.SAMPLES || '/home/claude/samples/dl';
const BIG_PDF = [path.join(samples, 'GeoTopo.pdf'), path.join(site, 'samples/sample.pdf')].find((p) => fs.existsSync(p));
const RATE = Number(process.env.CPU_RATE || 4);

const own = process.env.APP_URL ? null : await serve(www);
const appUrl = process.env.APP_URL || own.url;
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
await page.addInitScript(fake);
// Saved files, read back through Capacitor.convertFileSrc (thumbnails, previews).
await context.route('**/_capacitor_file_/**', async (route) => {
  const key = decodeURIComponent(new URL(route.request().url()).pathname.replace('/_capacitor_file_/storage/Documents/', ''));
  const b64 = await page.evaluate((k) => window.__fs.get(k)?.data, key).catch(() => null);
  return b64 ? route.fulfill({ body: Buffer.from(b64, 'base64') }) : route.fulfill({ status: 404, body: '' });
});
await page.addInitScript(() => { localStorage.setItem('docodile-app-welcomed', '1'); sessionStorage.setItem('app-launched', '1'); });
await page.goto(appUrl + '#tools', { waitUntil: 'networkidle' });
await page.waitForSelector('.tile');
const cdp = await context.newCDPSession(page);
await cdp.send('Emulation.setCPUThrottlingRate', { rate: RATE });

// Frames while `act` runs and for `ms` after: rAF gaps and long animation frames.
// Chromium's own frame reporter (PipelineReporter trace events) also counts frames
// the compositor drew or dropped, which matters for animations that run off the
// main thread.
async function measure(label, act, ms) {
  await browser.startTracing(page, { categories: ['benchmark', 'cc', 'viz', 'disabled-by-default-devtools.timeline.frame'] });
  await page.evaluate(() => {
    window.__gaps = []; window.__loaf = []; window.__rec = true;
    let last = 0;
    const tick = (t) => { if (last) window.__gaps.push(t - last); last = t; if (window.__rec) requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
    try { window.__obs = new PerformanceObserver((list) => { for (const e of list.getEntries()) window.__loaf.push(e.duration); }); window.__obs.observe({ type: 'long-animation-frame' }); } catch { /* older Chromium */ }
  });
  await act();
  await page.waitForTimeout(ms);
  const r = await page.evaluate(() => { window.__rec = false; window.__obs?.disconnect(); return { gaps: window.__gaps, loaf: window.__loaf }; });
  const trace = JSON.parse((await browser.stopTracing()).toString());
  const reports = trace.traceEvents.filter((e) => e.name === 'PipelineReporter' && e.ph === 'b' && e.args?.frame_reporter);
  const states = reports.map((e) => e.args.frame_reporter.state);
  const compositorMoved = reports.filter((e) => e.args.frame_reporter.has_compositor_animation && /PRESENTED/.test(e.args.frame_reporter.state)).length;
  const shown = states.filter((s) => /PRESENTED_ALL/.test(s)).length, partial = states.filter((s) => /PRESENTED_PARTIAL/.test(s)).length, lost = states.filter((s) => /DROPPED/.test(s)).length;
  const frames = r.gaps.length, longest = Math.max(0, ...r.gaps);
  // A frame is dropped for every extra 16.7 ms a gap took beyond one vsync.
  const dropped = r.gaps.reduce((n, g) => n + Math.max(0, Math.round(g / 16.67) - 1), 0);
  const result = { label, frames, dropped, longest: Math.round(longest), over50: r.gaps.filter((g) => g > 50).length, longFrames: r.loaf.length, worstLong: Math.round(Math.max(0, ...r.loaf)), compositor: { presented: shown, partial, dropped: lost, animatedOffMain: compositorMoved } };
  console.log('· ' + label + ': ' + frames + ' frames, ' + dropped + ' dropped, longest ' + result.longest + ' ms, ' + result.over50 + ' over 50 ms; long animation frames ' + result.longFrames + ' (worst ' + result.worstLong + ' ms); frames drawn ' + shown + ' whole, ' + partial + ' without the main thread, ' + lost + ' dropped; ' + compositorMoved + ' moved by the compositor');
  return result;
}

const results = [];
if (process.env.MEASURE !== '0') {
  // 1. A tile turns into its tool's screen.
  results.push(await measure('tile → tool', () => page.click('.tile[aria-label="Compress a PDF"]'), 1000));
  await page.waitForSelector('.dock .btn-filled');
  // 2. The options sheet (the file is read first, outside the measurement).
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.click('.dock .btn-filled')]);
  await chooser.setFiles([BIG_PDF]);
  await page.waitForSelector('.sheet.open'); await page.waitForTimeout(700);
  await page.evaluate(() => history.back());
  await page.waitForFunction(() => !document.querySelector('.sheet'));
  await page.waitForTimeout(400);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: RATE });
  results.push(await measure('sheet open', () => page.click('.dock .btn-filled'), 900));
  // 3. The working screen while the PDF is really compressed.
  results.push(await measure('working (real compress)', async () => { await page.click('.sheet-foot .btn-filled'); await page.waitForSelector('.working'); }, 3000));
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  await page.waitForSelector('.result', { timeout: 240000 });
  if (out) fs.writeFileSync(path.join(out, 'frames.json'), JSON.stringify({ rate: RATE, results }, null, 1));

}
// ---------- The croc, frame by frame, and screenshots ----------
if (out) {
  // The working screen, built straight from croc.js so every frame is the same
  // moment of the same bite: all its animations are paused and stepped together.
  const T = 1150;
  const frames = async (screen, heading, text, fraction, count, prefix) => {
    await page.evaluate(async ([screen, heading, text, fraction]) => {
      const { chewer } = await import('./ui/croc.js');
      window.__chew?.stop();
      const c = chewer(screen); window.__chew = c;
      c.set({ heading, text, fraction });
      const root = document.querySelector('#app .screen');
      root.querySelector('.working')?.remove();
      for (const n of root.children) if (!n.matches('.topbar')) n.hidden = true;
      root.append(c.el);
      for (const a of document.getAnimations()) a.pause();
    }, [screen, heading, text, fraction]);
    const files = [];
    for (let i = 0; i < count; i++) {
      await page.evaluate((t) => { for (const a of document.getAnimations()) { a.pause(); a.currentTime = t; } }, T * 3 + (i * T) / count + (count === 1 ? T * 0.36 : 0));
      const file = path.join(out, prefix + '-' + String(i).padStart(2, '0') + '.png');
      await page.locator('.working').screenshot({ path: file });
      files.push(file);
    }
    return files;
  };
  await page.goto(appUrl + '?frames#tool/compress', { waitUntil: 'networkidle' });
  await page.waitForSelector('.tool-hero');
  const croc = await frames('compress', 'Chewing through photo 3 of 17', 'Photo 3 of 17', 3 / 17, 12, 'f');
  // The finish: the last bite, the grin and the page popping out, stepped the same way.
  await page.evaluate(() => { for (const a of document.getAnimations()) a.play(); window.__chew.finish(); for (const a of document.getAnimations()) a.pause(); });
  const finale = [];
  for (let i = 0; i <= 6; i++) {
    await page.evaluate((t) => { for (const a of document.getAnimations()) a.currentTime = t; }, i * 100);
    const file = path.join(out, 'finish-' + i + '.png');
    await page.locator('.working').screenshot({ path: file });
    finale.push(file);
  }
  const variants = [];
  for (const [screen, heading, text, f] of [['merge', 'Stitching your PDFs together', 'Joining 3 files', null], ['word-to-pdf', 'Turning Word into PDF', 'Reading the document', 0.4], ['scan', 'Chewing through page 2 of 4', 'Cleaning page 2 of 4', 0.45], ['split', 'Chewing through page 5 of 12', 'Page 5 of 12', 5 / 12]]) {
    for (const at of [0.36, 0.7]) {
      await page.evaluate(() => window.__chew?.stop());
      const [file] = await frames(screen, heading, text, f, 1, 'v-' + screen + '-' + at);
      await page.evaluate((t) => { for (const a of document.getAnimations()) a.currentTime = t; }, T * 3 + T * at);
      await page.locator('.working').screenshot({ path: file });
      variants.push(file);
    }
  }
  fs.writeFileSync(path.join(out, 'frames-list.json'), JSON.stringify({ croc, finale, variants }));
  if (process.env.SHOTS === '0') { await browser.close(); own?.server.close(); process.exit(0); }
  // Screenshots of the screens, at twice the pixels.
  const shoot = async (name, { hash = '#home', scheme = 'light', welcomed = true, act, wait = 900 } = {}) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, colorScheme: scheme });
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(e.message));
    await p.addInitScript(fake);
    if (welcomed) await p.addInitScript(() => localStorage.setItem('docodile-app-welcomed', '1'));
    await p.goto(appUrl + hash, { waitUntil: 'networkidle' });
    await p.waitForSelector('#app .screen');
    if (act) await act(p);
    await p.waitForTimeout(wait);
    await p.screenshot({ path: path.join(out, name) });
    await ctx.close();
  };
  const pickBig = async (p) => { const [c] = await Promise.all([p.waitForEvent('filechooser'), p.click('.dock .btn-filled')]); await c.setFiles([BIG_PDF]); await p.waitForSelector('.sheet.open'); };
  await shoot('welcome-intro.png', { welcomed: false, wait: 1500 });
  await shoot('home-light.png');
  await shoot('home-dark.png', { scheme: 'dark' });
  await shoot('tools.png', { hash: '#tools' });
  await shoot('tools-dark.png', { hash: '#tools', scheme: 'dark' });
  await shoot('sheet.png', { hash: '#tool/compress', act: pickBig, wait: 700 });
  await shoot('working-mid-chomp.png', { hash: '#tool/compress', wait: 0, act: async (p) => {
    await pickBig(p); await p.waitForTimeout(600); await p.click('.sheet-foot .btn-filled');
    await p.waitForFunction(() => /Photo \d+ of \d+/.test(document.querySelector('.working .step')?.textContent || ''), null, { timeout: 60000 });
    await p.evaluate(() => { for (const a of document.getAnimations()) { a.pause(); a.currentTime = 1150 * 3 + 1150 * 0.36; } });
  } });
  await shoot('result-burst.png', { hash: '#tool/compress', wait: 0, act: async (p) => {
    await pickBig(p); await p.waitForTimeout(600); await p.click('.sheet-foot .btn-filled');
    await p.waitForSelector('.result .done-mark', { timeout: 240000 });
    // Freeze the burst at its widest (about 400 ms in) and keep it on the page while
    // the view transition into the result finishes, so the shot shows both.
    await p.evaluate(() => {
      for (const a of document.getAnimations()) if (a.effect?.target?.matches?.('.burst .bit')) { a.pause(); a.currentTime = 400; }
      const own = Element.prototype.replaceChildren;
      Element.prototype.replaceChildren = function (...nodes) { if (!nodes.length && this.classList?.contains('burst')) return; return own.apply(this, nodes); };
    });
    await p.waitForTimeout(1000);
    await p.evaluate(() => { for (const a of document.getAnimations()) a.pause(); });
  } });
  await shoot('result-settled.png', { hash: '#tool/compress', wait: 1600, act: async (p) => {
    await pickBig(p); await p.waitForTimeout(600); await p.click('.sheet-foot .btn-filled');
    await p.waitForSelector('.result .done-mark', { timeout: 240000 });
  } });
}
await browser.close();
own?.server.close();
if (errors.length) { console.error('Console errors:', errors); process.exit(1); }
console.log('Motion check done (CPU ' + RATE + '× slower).');
