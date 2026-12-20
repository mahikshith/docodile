// The phone, faked for Chromium: a server that sends the page's CSP (like the
// phone's web view) and a Capacitor with an in-memory Filesystem, Share,
// Haptics, the app's Feel plugin, SystemBars and SharedFiles. Used by
// check-app.mjs and motion-check.mjs.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

// ---------- Server: sends the page's CSP, like the phone's web view ----------
const types = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.wasm': 'application/wasm', '.json': 'application/json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.png': 'image/png', '.jpg': 'image/jpeg', '.txt': 'text/plain', '.webmanifest': 'application/manifest+json' };
export function serve(root) {
  const csp = /http-equiv="Content-Security-Policy" content="([^"]+)"/.exec(fs.readFileSync(path.join(root, 'index.html'), 'utf8'))[1];
  const server = http.createServer((req, res) => {
    const file = path.join(root, decodeURIComponent(req.url.split('?')[0]).replace(/\/$/, '/index.html'));
    if (!file.startsWith(root)) { res.writeHead(403); return res.end(); }
    fs.readFile(file, (error, data) => {
      if (error) { res.writeHead(404); return res.end(); }
      res.writeHead(200, { 'content-type': types[path.extname(file)] || 'application/octet-stream', 'content-security-policy': csp });
      res.end(data);
    });
  });
  return new Promise((resolve) => server.listen(0, () => resolve({ server, url: 'http://localhost:' + server.address().port + '/' })));
}

// ---------- Capacitor, faked ----------
export function fake() {
  window.__csp = []; window.__shares = []; window.__haptics = []; window.__bars = [];
  document.addEventListener('securitypolicyviolation', (e) => window.__csp.push(e.violatedDirective + ' ' + e.blockedURI));
  // The phone's Documents folder survives page loads (site.html and back), like the real one.
  const saved = JSON.parse(sessionStorage.getItem('__fs') || '[]');
  const files = new Map(saved.map(([k, v]) => [k, v])); window.__fs = files;
  const keep = () => { try { sessionStorage.setItem('__fs', JSON.stringify([...files].map(([k, v]) => [k, v]))); } catch { /* big files stay in memory only */ } };
  const listeners = [];
  window.__share = (list) => listeners.forEach((cb) => cb({ files: list }));
  const missing = () => { throw new Error('File does not exist'); };
  const size = (b64) => Math.floor(b64.length * 3 / 4) - (b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0);
  window.Capacitor = {
    isNativePlatform: () => true,
    convertFileSrc: (u) => u.replace('file://', location.origin + '/_capacitor_file_'),
    Plugins: {
      Filesystem: {
        stat: async (o) => { if (!files.has(o.path)) missing(); return { type: 'file', size: size(files.get(o.path).data) }; },
        writeFile: async (o) => { files.set(o.path, { data: o.data, time: Date.now() }); keep(); return { uri: 'file:///storage/Documents/' + o.path }; },
        appendFile: async (o) => { const f = files.get(o.path); f.data += o.data; keep(); },
        getUri: async (o) => ({ uri: 'file:///storage/Documents/' + o.path }),
        readFile: async (o) => { if (!files.has(o.path)) missing(); return { data: files.get(o.path).data }; },
        readdir: async (o) => ({ files: [...files].filter(([p]) => p.startsWith(o.path + '/')).map(([p, f]) => ({ name: p.slice(o.path.length + 1), type: 'file', size: size(f.data), mtime: f.time, ctime: f.time, uri: 'file:///storage/Documents/' + p })) }),
        deleteFile: async (o) => { if (!files.delete(o.path)) missing(); keep(); },
        rename: async (o) => { if (!files.has(o.from)) missing(); files.set(o.to, files.get(o.from)); files.delete(o.from); keep(); },
      },
      Share: { share: async (o) => { window.__shares.push(o); } },
      Haptics: { impact: async (o) => { window.__haptics.push('impact ' + o.style); }, notification: async (o) => { window.__haptics.push('notify ' + o.type); }, selectionChanged: async () => { window.__haptics.push('select'); } },
      Feel: { play: async (o) => { window.__haptics.push(o.kind); } },
      SystemBars: { setStyle: async (o) => { window.__bars.push(o.style); } },
      SharedFiles: {
        getShared: async () => ({ files: JSON.parse(sessionStorage.getItem('shared') || '[]') }),
        addListener: (name, cb) => { if (name === 'shared') listeners.push(cb); return Promise.resolve({ remove() {} }); },
        clear: async () => { sessionStorage.removeItem('shared'); },
      },
    },
  };
}

