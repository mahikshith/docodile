// A fresh folder per test file, with copies of the site's own sample files.
import { mkdtemp, copyFile, mkdir, realpath } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const SITE = fileURLToPath(new URL('../../website/', import.meta.url));
export const SAMPLES = path.join(SITE, 'dist/samples');
export const FIXTURES = path.join(SITE, 'tests/fixtures');

export async function workspace() {
  const root = await realpath(await mkdtemp(path.join(tmpdir(), 'docodile-mcp-')));
  const work = path.join(root, 'allowed');
  await mkdir(work);
  for (const f of ['sample.docx', 'sample.pdf', 'sample-2.pdf']) await copyFile(path.join(SAMPLES, f), path.join(work, f));
  for (const f of ['own-font-libreoffice.pdf', 'own-font-chromium.pdf']) await copyFile(path.join(FIXTURES, f), path.join(work, f));
  return { root, work };
}

// Runs a tool the way the server does, minus the transport.
export async function caller(sandbox) {
  const { tools } = await import('../lib/tools.mjs');
  const list = tools();
  return async (name, input) => {
    const tool = list.find((t) => t.name === name);
    if (!tool) throw new Error('no tool ' + name);
    const { z } = await import('zod');
    const parsed = z.object(tool.inputSchema).parse(input);
    const out = await tool.run(parsed, { sandbox });
    z.object(tool.outputSchema).parse(out.data);
    return out;
  };
}

// pdf.js through the connector's own loader, to check a PDF opens and to read its text.
export async function pdfText(bytes) {
  const { load } = await import('./pdfjs.mjs');
  return load(bytes);
}
