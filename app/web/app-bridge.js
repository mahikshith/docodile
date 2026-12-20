// Only in the Android app. A phone's web view ignores "download" links, so every
// file the site saves is caught here and written to Documents/Docodile instead,
// with a Share button for sending it on. Nothing is sent anywhere by this file.
const cap = window.Capacitor;
const native = cap?.isNativePlatform?.() === true;
const { Filesystem, Share } = cap?.Plugins || {};
const FOLDER = 'Docodile';
const CHUNK = 3 * 1024 * 1024; // a multiple of 3, so each piece is whole base64

const base64 = (bytes) => {
  let text = '';
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(text);
};

const safeName = (name) => String(name || 'file').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').slice(0, 180) || 'file';

async function freeName(name) {
  const dot = name.lastIndexOf('.'), stem = dot > 0 ? name.slice(0, dot) : name, ext = dot > 0 ? name.slice(dot) : '';
  for (let n = 0; n < 1000; n++) {
    const candidate = n ? stem + ' (' + n + ')' + ext : name;
    try { await Filesystem.stat({ path: FOLDER + '/' + candidate, directory: 'DOCUMENTS' }); } catch { return candidate; }
  }
  return stem + ' ' + Date.now() + ext;
}

async function save(blob, name) {
  const file = await freeName(safeName(name));
  const path = FOLDER + '/' + file;
  const bytes = new Uint8Array(await blob.arrayBuffer());
  await Filesystem.writeFile({ path, directory: 'DOCUMENTS', recursive: true, data: base64(bytes.subarray(0, CHUNK)) });
  for (let i = CHUNK; i < bytes.length; i += CHUNK) await Filesystem.appendFile({ path, directory: 'DOCUMENTS', data: base64(bytes.subarray(i, i + CHUNK)) });
  const { uri } = await Filesystem.getUri({ path, directory: 'DOCUMENTS' });
  return { file, uri };
}

function tell(text, uri) {
  // The site's status pill may say "Saved …" too; one message is enough.
  const pill = document.getElementById('island');
  if (pill && pill.dataset.state === 'done') pill.hidden = true;
  let bar = document.getElementById('app-saved');
  if (!bar) {
    bar = document.createElement('div'); bar.id = 'app-saved'; bar.setAttribute('role', 'status');
    bar.innerHTML = '<span></span><button type="button" class="text-button">Share</button><button type="button" class="icon-button" aria-label="Close">×</button>';
    document.body.append(bar);
    bar.children[2].addEventListener('click', () => bar.hidden = true);
  }
  bar.children[0].textContent = text;
  bar.children[1].hidden = !uri || !Share;
  bar.children[1].onclick = () => Share.share({ files: [uri] }).catch(() => {});
  bar.hidden = false;
  clearTimeout(bar.timer); bar.timer = setTimeout(() => bar.hidden = true, 8000);
}

if (native && Filesystem) {
  // The page's security rules don't let it read a blob: address back, so keep the
  // file itself when the site makes its download address.
  const made = new Map(), make = URL.createObjectURL, drop = URL.revokeObjectURL;
  URL.createObjectURL = (thing) => { const url = make(thing); if (thing instanceof Blob) made.set(url, thing); return url; };
  URL.revokeObjectURL = (url) => { made.delete(url); drop(url); };
  const blobOf = (href) => made.get(href) || (href.startsWith('data:') ? fetch(href).then((r) => r.blob()) : Promise.reject(new Error('gone')));
  document.addEventListener('click', (event) => {
    const link = event.target.closest?.('a[download]');
    if (!link || !/^(blob|data):/.test(link.href)) return;
    event.preventDefault();
    const name = link.getAttribute('download');
    Promise.resolve(blobOf(link.href)).then((blob) => save(blob, name))
      .then(({ file, uri }) => tell('Saved ' + file + ' in Documents › Docodile', uri))
      .catch(() => tell('Couldn’t save the file. Check the phone has free space and try again.'));
  }, true);
}
