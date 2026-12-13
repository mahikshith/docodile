// Which files the tools may touch. Every path is resolved to its real place on
// disk (symlinks followed) and must sit inside one of the allowed folders.
// New files never replace old ones: "report.pdf" becomes "report (1).pdf".
import { realpath, stat, open, mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';

export const MAX_MB = (() => { const n = Number(process.env.DOCODILE_MAX_MB); return Number.isFinite(n) && n > 0 ? n : 200; })();

export class Refused extends Error {}
const limitText = (n) => n >= 1024 * 1024 ? Math.round(n / 1024 / 1024) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';

const inside = (root, target) => {
  const rel = path.relative(root, target);
  return rel === '' || (!rel.startsWith('..' + path.sep) && rel !== '..' && !path.isAbsolute(rel));
};
const expand = (p) => String(p).replace(/^~(?=$|[\\/])/, process.env.HOME || process.env.USERPROFILE || '~');
// A plain file name: no folders, no characters Windows or macOS refuse, not empty.
export function cleanName(name, fallback = 'file') {
  const base = path.basename(String(name || '')).replace(/[\u0000-\u001f<>:"/\\|?*]+/g, '_').replace(/^[.\s]+|[.\s]+$/g, '').slice(0, 180);
  return base || fallback;
}

export class Sandbox {
  // folders: paths as typed. They are checked (and resolved) each time they are used.
  constructor(folders = [], { maxBytes = MAX_MB * 1024 * 1024 } = {}) {
    this.folders = folders.map(expand);
    this.maxBytes = maxBytes;
  }

  async roots() {
    const out = [];
    for (const folder of this.folders) {
      try { const real = await realpath(path.resolve(folder)); if ((await stat(real)).isDirectory()) out.push(real); } catch { /* a folder that isn't there is skipped */ }
    }
    return out;
  }

  async #within(target, roots) {
    const hit = roots.find((root) => inside(root, target));
    if (!hit) throw new Refused('That path is outside the folders Docodile may use. Allowed: ' + roots.join(', '));
    return hit;
  }

  // A file to read: must exist, be a regular file inside a root, and be under the size cap.
  async input(p) {
    const roots = await this.roots();
    if (!roots.length) throw new Refused('No folders are allowed yet. Start the server with the folders it may use, for example: node server.mjs ~/Documents');
    if (typeof p !== 'string' || !p.trim()) throw new Refused('Give the path of a file.');
    const given = path.resolve(roots[0], expand(p.trim()));
    // The path as written must already be inside a root (no "..", no absolute path elsewhere)...
    const lexical = roots.some((root) => inside(root, given)) || (await Promise.all(this.folders.map(async (f) => inside(path.resolve(f), given)))).some(Boolean);
    if (!lexical) throw new Refused('That path is outside the folders Docodile may use. Allowed: ' + roots.join(', '));
    let real;
    try { real = await realpath(given); } catch { throw new Refused('File not found: ' + p); }
    // ...and so must the real file it points to (a symlink may not lead out).
    await this.#within(real, roots);
    const info = await stat(real);
    if (!info.isFile()) throw new Refused('That is a folder, not a file: ' + p);
    if (info.size > this.maxBytes) throw new Refused('That file is over ' + limitText(this.maxBytes) + ', the limit for one file. Set DOCODILE_MAX_MB to change it.');
    return real;
  }

  async read(p) {
    const real = await this.input(p);
    const bytes = new Uint8Array(await readFile(real));
    if (bytes.length > this.maxBytes) throw new Refused('That file is over the size limit.');
    return { path: real, name: path.basename(real), bytes };
  }

  // A folder to write into. Defaults to `near` (the input's folder), else the first root.
  // A folder that doesn't exist yet is made, but only inside a root.
  async outputFolder(folder, near) {
    const roots = await this.roots();
    if (!roots.length) throw new Refused('No folders are allowed yet.');
    const wanted = folder ? path.resolve(roots[0], expand(folder)) : near || roots[0];
    if (!roots.some((root) => inside(root, wanted)) && !(await Promise.all(this.folders.map(async (f) => inside(path.resolve(f), wanted)))).some(Boolean)) {
      throw new Refused('That folder is outside the folders Docodile may use. Allowed: ' + roots.join(', '));
    }
    // The nearest part that exists must really be inside a root before anything is made.
    let existing = wanted;
    for (;;) { try { existing = await realpath(existing); break; } catch { const up = path.dirname(existing); if (up === existing) throw new Refused('Folder not found.'); existing = up; } }
    await this.#within(existing, roots);
    await mkdir(wanted, { recursive: true });
    const real = await realpath(wanted);
    await this.#within(real, roots);
    if (!(await stat(real)).isDirectory()) throw new Refused('That is a file, not a folder.');
    return real;
  }

  // Writes bytes as a new file. Never replaces anything: "name (1).ext", "name (2).ext"…
  // The exclusive flag makes the check and the write one step, and refuses a symlink in the way.
  async write(folder, name, bytes) {
    const clean = cleanName(name);
    const ext = path.extname(clean), stem = clean.slice(0, clean.length - ext.length) || 'file';
    for (let n = 0; n < 1000; n++) {
      const target = path.join(folder, n ? stem + ' (' + n + ')' + ext : clean);
      let handle;
      try { handle = await open(target, 'wx'); } catch (error) { if (error.code === 'EEXIST') continue; throw error; }
      try { await handle.writeFile(bytes); } finally { await handle.close(); }
      return { path: target, name: path.basename(target), bytes: bytes.length };
    }
    throw new Refused('Too many files with that name in the folder.');
  }
}
