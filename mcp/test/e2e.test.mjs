// The server as an MCP app runs it: a child process spoken to over stdio by the SDK's own client.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { ListRootsRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import { workspace, pdfText } from './helpers.mjs';

const SERVER = fileURLToPath(new URL('../server.mjs', import.meta.url));
const { root, work } = await workspace();

async function connect({ args = [work], cwd, roots } = {}) {
  const transport = new StdioClientTransport({ command: process.execPath, args: [SERVER, ...args], cwd, stderr: 'pipe', env: { ...process.env, DOCODILE_ALLOW_LOOKUP: '' } });
  let stderr = '';
  transport.stderr.on('data', (d) => { stderr += d; });
  const client = new Client({ name: 'docodile-test', version: '1.0.0' }, roots ? { capabilities: { roots: {} } } : {});
  if (roots) client.setRequestHandler(ListRootsRequestSchema, async () => ({ roots: roots.map((r) => ({ uri: pathToFileURL(r).href, name: 'folder' })) }));
  const errors = [];
  client.onerror = (e) => errors.push(e);
  await client.connect(transport);
  return { client, errors, stderr: () => stderr };
}

test('initialize, list the tools and call them over stdio', async () => {
  const { client, errors, stderr } = await connect();
  try {
    assert.equal(client.getServerVersion().name, 'docodile');
    const { tools } = await client.listTools();
    assert.deepEqual(tools.map((t) => t.name).sort(), ['convert_data', 'convert_file', 'extract_pdf_pages', 'extract_text', 'format_citation', 'hash_file', 'invoices_to_excel', 'list_conversions', 'make_invoice', 'merge_pdfs', 'pdf_info', 'read_invoice', 'remove_pdf_metadata', 'split_pdf']);
    for (const t of tools) {
      assert.ok(t.description && t.description.length < 200, t.name);
      assert.equal(t.inputSchema.type, 'object', t.name);
      assert.equal(t.outputSchema.type, 'object', t.name);
    }
    assert.equal(tools.find((t) => t.name === 'pdf_info').annotations.readOnlyHint, true);

    const converted = await client.callTool({ name: 'convert_file', arguments: { path: 'sample.docx', to: 'pdf', output_folder: 'e2e' } });
    assert.ok(!converted.isError, converted.content[0].text);
    const file = converted.structuredContent.files[0];
    assert.equal(file.path, path.join(work, 'e2e', 'sample.pdf'));
    assert.match((await pdfText(await readFile(file.path))).pages[0], /Garden club plan/);

    const merged = await client.callTool({ name: 'merge_pdfs', arguments: { paths: ['sample.pdf', file.path, 'sample-2.pdf'] } });
    assert.ok(!merged.isError, merged.content[0].text);
    assert.ok(merged.structuredContent.pages >= 4);

    const escape = await client.callTool({ name: 'pdf_info', arguments: { path: '../' + path.basename(work) + '/../secret.pdf' } });
    assert.equal(escape.isError, true);
    assert.match(escape.content[0].text, /outside the folders/);

    const bad = await client.callTool({ name: 'convert_file', arguments: { path: 'sample.docx', to: 'exe' } });
    assert.equal(bad.isError, true);

    assert.deepEqual(errors, [], 'nothing but protocol messages on stdout');
    assert.match(stderr(), /ready, 1 folder allowed, network off/);
    assert.ok(!/sample|Garden|docodile-mcp-/.test(stderr()), 'stderr names no file and no folder');
  } finally { await client.close(); }
});

test('with no folders given, the app’s roots are used', async () => {
  const { client } = await connect({ args: [], cwd: root, roots: [work] });
  try {
    const ok = await client.callTool({ name: 'pdf_info', arguments: { path: path.join(work, 'sample.pdf') } });
    assert.ok(!ok.isError, ok.content[0].text);
    assert.equal(ok.structuredContent.pages, 2);
    const outside = await client.callTool({ name: 'hash_file', arguments: { path: SERVER } });
    assert.equal(outside.isError, true);
  } finally { await client.close(); }
});

test('with no folders and no roots, the start folder is used, but never the whole disk', async () => {
  const here = await connect({ args: [], cwd: work });
  try {
    const ok = await here.client.callTool({ name: 'pdf_info', arguments: { path: 'sample.pdf' } });
    assert.ok(!ok.isError, ok.content[0].text);
  } finally { await here.client.close(); }
  const disk = await connect({ args: [], cwd: path.parse(work).root });
  try {
    const refused = await disk.client.callTool({ name: 'pdf_info', arguments: { path: path.join(work, 'sample.pdf') } });
    assert.equal(refused.isError, true);
    assert.match(refused.content[0].text, /No folders are allowed/);
  } finally { await disk.client.close(); }
});
