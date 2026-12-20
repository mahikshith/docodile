// Scan pages with your phone: the camera fills the screen and outlines the
// page it sees; each shot is flattened and cleaned by the site's scanner
// (scan.js) and the pages become one PDF. No camera, or no permission: take a
// photo with the camera app, or pick photos instead.
import * as kit from './kit.js';
import { el, icon, button, plural, choices } from './kit.js';
import { back } from './nav.js';
import { pickFiles } from './incoming.js';
import { saveOutputs, ringTrack } from './jobs.js';

const MAX = 30, PREVIEW = 420;
const PAPER = { a4: Math.SQRT2, letter: 11 / 8.5, fit: 0 };
const LOOK_NAMES = [{ value: 'colour', label: 'Colour' }, { value: 'grey', label: 'Grey' }, { value: 'bw', label: 'B & W' }, { value: 'original', label: 'Photo' }];

export function screen(files, { tool, header, finish }) {
  const root = el('div');
  const stage = el('div'), dock = el('div', { class: 'dock' });
  root.append(header(), stage, dock);
  let pages = [], look = 'colour', scan = null, camera = null, note = '';
  const ready = import('../scan.js').then((m) => { scan = m; });

  // ---------- Pages ----------
  async function addImage(img, name) {
    await ready;
    const page = { name, img, quad: scan.findPage(img) || scan.fullQuad(img.width, img.height) };
    pages.push(page);
    return page;
  }
  async function addFiles(list) {
    const { openImage } = await import('../heic.js');
    const photos = list.filter((f) => /^image\//.test(f.type) || /\.(heic|heif|jpe?g|png|webp|bmp)$/i.test(f.name));
    note = photos.length < list.length ? 'Only photos can be scanned. The rest were left out.' : '';
    for (const file of photos.slice(0, MAX - pages.length)) {
      try {
        const bitmap = await openImage(file);
        if (bitmap.width * bitmap.height > 60_000_000) { bitmap.close(); note = file.name + ' is too big. Use a photo under 60 megapixels.'; continue; }
        const canvas = new OffscreenCanvas(bitmap.width, bitmap.height), c = canvas.getContext('2d');
        c.drawImage(bitmap, 0, 0); bitmap.close();
        await addImage(c.getImageData(0, 0, canvas.width, canvas.height), file.name);
      } catch { note = 'Couldn’t read ' + file.name + '.'; }
    }
    if (photos.length > MAX) note = 'Up to ' + MAX + ' pages at a time.';
  }
  // A small cleaned copy of a page, for the review grid.
  function previewOf(page, canvas) {
    const scale = Math.min(1, PREVIEW / Math.max(page.img.width, page.img.height));
    if (!page.small || page.smallScale !== scale) {
      const big = new OffscreenCanvas(page.img.width, page.img.height);
      big.getContext('2d').putImageData(new ImageData(page.img.data, page.img.width, page.img.height), 0, 0);
      const small = new OffscreenCanvas(Math.max(1, Math.round(page.img.width * scale)), Math.max(1, Math.round(page.img.height * scale)));
      const sc = small.getContext('2d'); sc.imageSmoothingQuality = 'high'; sc.drawImage(big, 0, 0, small.width, small.height);
      page.small = sc.getImageData(0, 0, small.width, small.height); page.smallScale = scale;
    }
    try {
      const q = page.quad.map(([x, y]) => [x * scale, y * scale]);
      const size = scan.sheetSize(q, PREVIEW);
      const flat = scan.clean(scan.warp(page.small, q, size.width, size.height), look);
      canvas.width = flat.width; canvas.height = flat.height;
      canvas.getContext('2d').putImageData(new ImageData(flat.data, flat.width, flat.height), 0, 0);
    } catch { /* corners crossed: keep the last picture */ }
  }

  // ---------- Camera ----------
  function openCamera() {
    const video = el('video', { autoplay: true, muted: true, playsinline: true, 'aria-hidden': 'true' });
    const overlay = el('canvas', { class: 'overlay', 'aria-hidden': 'true' });
    const veil = el('div', { class: 'flash-veil' });
    const hint = el('p', { class: 'hint', role: 'status', text: 'Starting the camera' });
    const close = button({ class: 'icon-btn', 'aria-label': 'Close the camera' }, icon('close'));
    const torch = button({ class: 'icon-btn', 'aria-label': 'Torch', 'aria-pressed': 'false', hidden: true }, icon('flash'));
    const gallery = button({ class: 'stack', 'aria-label': 'Choose photos instead' }, icon('gallery'));
    const shutter = button({ class: 'shutter', 'aria-label': 'Take a picture of the page', disabled: true }, el('span'));
    const done = button({ class: 'btn btn-filled done-btn', hidden: true }, 'Done');
    const view = el('div', { class: 'scanner', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Camera' }, video, overlay, veil,
      el('div', { class: 'top' }, close, el('h1', { text: 'Scan' }), torch), hint,
      el('div', { class: 'bottom' }, gallery, shutter, done));
    document.body.append(view);
    let stream = null, timer = null, quad = null, shown = null, track = null, alive = true;
    camera = { view };
    const finishCamera = () => {
      if (!alive) return;
      alive = false; camera = null;
      clearInterval(timer); stream?.getTracks().forEach((t) => t.stop());
      view.remove();
      if (!pages.length) back(); else review();
    };
    kit.pushLayer(finishCamera);
    close.addEventListener('click', () => kit.dropLayer());
    done.addEventListener('click', () => kit.dropLayer());
    gallery.addEventListener('click', async () => {
      if (pages.length) { kit.dropLayer(); return; }
      const picked = await pickFiles({ accept: 'image/*,.heic,.heif', multiple: true });
      if (!picked.length) return;
      await addFiles(picked);
      if (pages.length) kit.dropLayer();
    });
    const sync = () => {
      done.hidden = !pages.length;
      done.textContent = pages.length ? 'Done (' + pages.length + ')' : 'Done';
      gallery.replaceChildren();
      if (pages.length) {
        const c = el('canvas'); previewOf(pages.at(-1), c);
        gallery.append(c, el('span', { class: 'count', text: String(pages.length) }));
        gallery.setAttribute('aria-label', 'Review ' + plural(pages.length, 'page'));
      } else { gallery.append(icon('gallery')); gallery.setAttribute('aria-label', 'Choose photos instead'); }
    };
    const fail = (why) => {
      hint.remove(); shutter.disabled = true; shutter.hidden = true;
      const allow = button({ class: 'btn btn-filled' }, icon('camera'), 'Try the camera again');
      const photo = button({ class: 'btn btn-tonal' }, icon('camera'), 'Take a photo');
      const choose = button({ class: 'btn btn-text' }, 'Choose photos');
      allow.addEventListener('click', () => { kit.dropLayer().then(() => openCamera()); });
      photo.addEventListener('click', async () => { const f = await pickFiles({ accept: 'image/*', capture: 'environment' }); if (f.length) { await addFiles(f); sync(); kit.dropLayer(); } });
      choose.addEventListener('click', async () => { const f = await pickFiles({ accept: 'image/*,.heic,.heif', multiple: true }); if (f.length) { await addFiles(f); kit.dropLayer(); } });
      view.insertBefore(el('div', { class: 'no-camera' }, icon('camera'), el('h2', { text: 'The camera isn’t on' }), el('p', { text: why }), allow, photo, choose), view.querySelector('.bottom'));
    };
    sync();
    if (!navigator.mediaDevices?.getUserMedia) { fail('This phone didn’t share its camera. Take a photo instead.'); return; }
    navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1440 } } }).then(async (s) => {
      if (!alive) { s.getTracks().forEach((t) => t.stop()); return; }
      stream = s; video.srcObject = s;
      await video.play().catch(() => {});
      track = s.getVideoTracks()[0];
      if (track?.getCapabilities?.().torch) {
        torch.hidden = false;
        torch.addEventListener('click', () => { const on = torch.getAttribute('aria-pressed') !== 'true'; track.applyConstraints({ advanced: [{ torch: on }] }).then(() => torch.setAttribute('aria-pressed', String(on))).catch(() => {}); });
      }
      shutter.disabled = false;
      hint.textContent = 'Point at a page';
      await ready;
      timer = setInterval(detect, 280);
    }).catch((error) => fail(error?.name === 'NotAllowedError' ? 'Allow the camera for Docodile in your phone’s settings, or take a photo with the camera app.' : 'No camera was found. Take a photo or choose one instead.'));

    // Find the page in a small frame and outline it over the picture.
    const probe = document.createElement('canvas'), pc = probe.getContext('2d', { willReadFrequently: true });
    function detect() {
      if (!video.videoWidth) return;
      const scale = Math.min(1, 360 / Math.max(video.videoWidth, video.videoHeight));
      probe.width = Math.round(video.videoWidth * scale); probe.height = Math.round(video.videoHeight * scale);
      pc.drawImage(video, 0, 0, probe.width, probe.height);
      const found = scan.findPage(pc.getImageData(0, 0, probe.width, probe.height));
      quad = found ? found.map(([x, y]) => [x / scale, y / scale]) : null;
      hint.textContent = quad ? 'Page found. Hold still and tap' : 'Point at a page';
      shutter.classList.toggle('ready', !!quad);
      paint();
    }
    function paint() {
      const W = overlay.clientWidth, H = overlay.clientHeight, dpr = Math.min(2, devicePixelRatio || 1);
      if (overlay.width !== Math.round(W * dpr)) { overlay.width = Math.round(W * dpr); overlay.height = Math.round(H * dpr); }
      const c = overlay.getContext('2d');
      c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H);
      if (!quad) { shown = null; return; }
      // The video is drawn with object-fit: cover, so map its pixels the same way.
      const s = Math.max(W / video.videoWidth, H / video.videoHeight), ox = (W - video.videoWidth * s) / 2, oy = (H - video.videoHeight * s) / 2;
      const target = quad.map(([x, y]) => [ox + x * s, oy + y * s]);
      shown = shown ? shown.map((p, i) => [p[0] + (target[i][0] - p[0]) * 0.6, p[1] + (target[i][1] - p[1]) * 0.6]) : target;
      c.beginPath(); c.moveTo(...shown[0]); for (const p of shown.slice(1)) c.lineTo(...p); c.closePath();
      c.fillStyle = 'rgba(31, 184, 107, 0.2)'; c.fill();
      c.lineWidth = 3; c.lineJoin = 'round'; c.strokeStyle = '#2fd486'; c.stroke();
      for (const p of shown) { c.beginPath(); c.arc(p[0], p[1], 7, 0, Math.PI * 2); c.fillStyle = '#fff'; c.fill(); c.lineWidth = 3; c.stroke(); }
    }
    shutter.addEventListener('click', async () => {
      if (!video.videoWidth || pages.length >= MAX) { if (pages.length >= MAX) kit.snack('Up to ' + MAX + ' pages at a time.'); return; }
      kit.haptic('medium');
      veil.classList.remove('go'); void veil.offsetWidth; veil.classList.add('go');
      const canvas = new OffscreenCanvas(video.videoWidth, video.videoHeight), c = canvas.getContext('2d');
      c.drawImage(video, 0, 0);
      const page = await addImage(c.getImageData(0, 0, canvas.width, canvas.height), 'page-' + (pages.length + 1) + '.jpg');
      if (quad) page.quad = quad.map((p) => [...p]);
      kit.say('Page ' + pages.length + ' added');
      sync();
    });
  }

  // ---------- Review ----------
  function review() {
    stage.replaceChildren(); dock.replaceChildren();
    if (!pages.length) return;
    const lookSeg = kit.segmented(LOOK_NAMES, look, (value) => { look = value; grid.querySelectorAll('canvas').forEach((c, i) => previewOf(pages[i], c)); }, 'How the pages look');
    lookSeg.classList.add('wide');
    const grid = el('div', { class: 'pages-grid' });
    pages.forEach((page, i) => {
      const c = el('canvas', { 'aria-label': 'Page ' + (i + 1) });
      previewOf(page, c);
      const more = button({ class: 'icon-btn', 'aria-label': 'Change page ' + (i + 1) }, icon('more'));
      more.addEventListener('click', () => pageSheet(i));
      const card = el('div', { class: 'page-card' }, c, el('div', { class: 'label' }, el('span', { text: 'Page ' + (i + 1) }), more));
      c.addEventListener('click', () => edges(i));
      grid.append(card);
    });
    stage.append(el('section', { class: 'tool-hero' }, el('h2', { text: plural(pages.length, 'page') }), el('p', { text: 'Tap a page to fix its corners.' })),
      note ? el('p', { class: 'note', role: 'alert', text: note }) : '',
      el('div', { class: 'screen-body' }, lookSeg), el('div', { class: 'field' }), grid);
    const add = button({ class: 'btn btn-tonal', 'aria-label': 'Scan more pages' }, icon('camera'));
    add.addEventListener('click', () => { if (pages.length >= MAX) kit.snack('Up to ' + MAX + ' pages at a time.'); else openCamera(); });
    const make = button({ class: 'btn btn-filled' }, pages.length > 1 ? 'Make a ' + pages.length + '-page PDF' : 'Make PDF');
    make.addEventListener('click', options);
    dock.append(el('div', { class: 'pair' }, add, make));
  }
  function pageSheet(i) {
    const row = (iconName, label, run, danger) => el('li', {}, button({ class: 'row' + (danger ? ' danger' : ''), onclick: async () => { await s.close(); run(); } }, el('span', { class: 'lead' }, icon(iconName)), el('span', { class: 'words' }, el('strong', { text: label }))));
    const s = kit.sheet({ title: 'Page ' + (i + 1), body: el('ul', { class: 'list' },
      row('corners', 'Fix the corners', () => edges(i)),
      row('rotate', 'Turn it', () => { const p = pages[i]; p.img = scan.rotate(p.img, 1); p.small = null; p.quad = scan.findPage(p.img) || scan.fullQuad(p.img.width, p.img.height); review(); }),
      row('expand', 'Use the whole photo', () => { const p = pages[i]; p.quad = scan.fullQuad(p.img.width, p.img.height); review(); }),
      i > 0 ? row('up', 'Move it earlier', () => { [pages[i - 1], pages[i]] = [pages[i], pages[i - 1]]; review(); }) : null,
      row('trash', 'Remove it', () => { pages.splice(i, 1); if (!pages.length) openCamera(); else review(); }, true)) });
  }
  // Drag the four corners onto the page's edges.
  function edges(i) {
    const page = pages[i];
    const canvas = el('canvas', { 'aria-label': 'The photo with the page outline. Drag a corner to move it.' });
    const box = el('div', { class: 'edges' }, canvas);
    const fit = button({ class: 'btn btn-text' }, 'Find the edges again');
    const use = button({ class: 'btn btn-filled btn-wide' }, 'Done');
    const s = kit.sheet({ title: 'Fix the corners', subtitle: 'Drag each white dot to a corner of the page.', body: el('div', {}, box, el('div', { class: 'pad-row' }, el('span'), fit)), foot: use });
    const scale = Math.min(1, 900 / Math.max(page.img.width, page.img.height));
    const small = new OffscreenCanvas(Math.round(page.img.width * scale), Math.round(page.img.height * scale));
    const big = new OffscreenCanvas(page.img.width, page.img.height);
    big.getContext('2d').putImageData(new ImageData(page.img.data, page.img.width, page.img.height), 0, 0);
    small.getContext('2d').drawImage(big, 0, 0, small.width, small.height);
    canvas.width = small.width; canvas.height = small.height;
    let quad = page.quad.map((p) => [...p]), dragging = -1;
    function draw() {
      const c = canvas.getContext('2d'), q = quad.map(([x, y]) => [x * scale, y * scale]);
      c.drawImage(small, 0, 0);
      c.fillStyle = 'rgba(0,0,0,.4)'; c.beginPath(); c.rect(0, 0, canvas.width, canvas.height); c.moveTo(...q[0]); for (const p of [q[3], q[2], q[1]]) c.lineTo(...p); c.closePath(); c.fill('evenodd');
      c.strokeStyle = '#2fd486'; c.lineWidth = 3 / (canvas.clientWidth / canvas.width || 1); c.beginPath(); c.moveTo(...q[0]); for (const p of q.slice(1)) c.lineTo(...p); c.closePath(); c.stroke();
      const r = 12 * canvas.width / (canvas.clientWidth || canvas.width);
      for (const p of q) { c.beginPath(); c.arc(p[0], p[1], r, 0, Math.PI * 2); c.fillStyle = '#fff'; c.fill(); c.stroke(); }
    }
    const at = (e) => { const r = canvas.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * canvas.width / scale, (e.clientY - r.top) / r.height * canvas.height / scale]; };
    canvas.addEventListener('pointerdown', (e) => {
      const [x, y] = at(e); let best = -1, d = Infinity;
      quad.forEach(([qx, qy], n) => { const dd = Math.hypot(qx - x, qy - y); if (dd < d) { d = dd; best = n; } });
      dragging = best; canvas.setPointerCapture(e.pointerId); e.preventDefault(); kit.haptic('select');
    });
    canvas.addEventListener('pointermove', (e) => { if (dragging < 0) return; const [x, y] = at(e); quad[dragging] = [Math.min(page.img.width, Math.max(0, x)), Math.min(page.img.height, Math.max(0, y))]; draw(); });
    const up = () => { dragging = -1; };
    canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
    fit.addEventListener('click', () => { quad = scan.findPage(page.img) || scan.fullQuad(page.img.width, page.img.height); draw(); });
    use.addEventListener('click', async () => { page.quad = quad; await s.close(); review(); });
    requestAnimationFrame(draw);
  }

  function options() {
    const size = choices('size', [{ value: 'fit', label: 'Same as the paper', hint: 'Keeps each page’s shape', tag: 'Best' }, { value: 'a4', label: 'A4' }, { value: 'letter', label: 'US Letter' }], 'fit', 'Page size');
    const ocr = el('input', { type: 'checkbox', class: 'switch', role: 'switch' });
    const runButton = button({ class: 'btn btn-filled btn-wide' }, 'Make PDF');
    const s = kit.sheet({ title: 'Make your PDF', body: el('div', {}, size, el('label', { class: 'switch-row' }, el('span', {}, el('strong', { text: 'Make the text searchable' }), el('small', { text: 'Find and copy words later. Takes longer.' })), ocr)), foot: runButton });
    runButton.addEventListener('click', async () => { const values = { size: size.value(), ocr: ocr.checked }; await s.close(); make(values); });
  }

  async function make({ size, ocr }) {
    const fg = el('div', { class: 'ring' }, ringTrack(), el('div', { class: 'core' }, icon(tool.icon)));
    const stepText = el('p', { class: 'step', text: 'Starting' }), pct = el('span', { class: 'pct' });
    stage.replaceChildren(el('section', { class: 'working', 'aria-live': 'polite' }, fg, pct, el('h2', { text: 'Making your PDF' }), stepText));
    dock.replaceChildren(); dock.hidden = true;
    const step = (text, f) => { stepText.textContent = text; fg.classList.toggle('indeterminate', f == null); pct.textContent = f == null ? '' : Math.round(f * 100) + '%'; if (f != null) fg.querySelector('.fg').style.strokeDashoffset = String(534 * (1 - Math.max(0.02, Math.min(1, f)))); };
    try {
      const made = [];
      for (const [n, page] of pages.entries()) {
        step('Cleaning page ' + (n + 1) + ' of ' + pages.length, n / pages.length * (ocr ? 0.4 : 0.95));
        await new Promise((r) => setTimeout(r, 0));
        const { width, height } = scan.sheetSize(page.quad, 2200, PAPER[size]);
        const flat = scan.clean(scan.warp(page.img, page.quad, width, height), look);
        const canvas = new OffscreenCanvas(flat.width, flat.height);
        canvas.getContext('2d').putImageData(new ImageData(flat.data, flat.width, flat.height), 0, 0);
        const type = look === 'bw' ? 'image/png' : 'image/jpeg';
        const blob = await canvas.convertToBlob({ type, quality: 0.85 });
        made.push({ blob, bytes: new Uint8Array(await blob.arrayBuffer()), type });
      }
      let out;
      const paper = size === 'a4' ? 595.28 : size === 'letter' ? 612 : 0;
      if (ocr) {
        const { recognize, joinPdfs } = await import('../conv-ocr.js');
        const { ocrLanguage } = await import('../ocr-note.js');
        const { pages: read } = await recognize(made.map((m) => m.blob), { pdf: true, lang: ocrLanguage(), onPage: (n, total, p) => step('Reading the words on page ' + n + ' of ' + total, 0.4 + 0.55 * ((n - 1 + (p || 0)) / total)) });
        if (read.some((p) => !p.pdf)) throw new Error('Couldn’t make the text searchable. Try again with it off.');
        out = await joinPdfs(read.map((p) => p.pdf), read.map((p) => paper || p.pageWidth));
      } else {
        const { imagesToPdf } = await import('../conv-pdf.js');
        step('Putting the pages together', 0.97);
        out = await imagesToPdf(made.map(({ bytes, type }) => ({ bytes, type })), { size: size === 'fit' ? 'fit' : size, margin: 0 });
      }
      step('Saving to your phone', 1);
      const stamp = new Date();
      const name = 'Scan ' + stamp.getFullYear() + '-' + String(stamp.getMonth() + 1).padStart(2, '0') + '-' + String(stamp.getDate()).padStart(2, '0') + '.pdf';
      const saved = await saveOutputs([{ blob: new Blob([out], { type: 'application/pdf' }), name }], tool.title);
      kit.haptic('success');
      finish(saved, { title: 'Your scan is ready', big: plural(pages.length, 'page'), sub: kit.bytes(saved[0].size) + (ocr ? ', text searchable' : '') });
    } catch (error) {
      kit.haptic('error'); note = error?.message || 'Something went wrong.'; dock.hidden = false; review();
    }
  }

  return {
    el: root,
    shown() {
      if (files?.length) addFiles(files).then(() => (pages.length ? review() : openCamera()));
      else openCamera();
    },
    leave() { if (camera) camera.view.remove(); },
  };
}
