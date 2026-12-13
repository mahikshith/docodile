#!/usr/bin/env node
// Docodile's local connector: the website's file engines as MCP tools, over
// stdio, on this computer. Nothing is uploaded. Usage:
//   node server.mjs ~/Documents ~/Downloads
// Only files inside the folders given may be read or written. With no folders
// given, the folders the MCP app shares (its "roots") are used, else the
// folder the server was started in (never the whole disk).
//
// stdout carries the protocol, so nothing else may print there: every
// console line goes to stderr, and errors are logged short, without names.
for (const level of ['log', 'info', 'debug', 'warn']) console[level] = (...a) => console.error(...a);

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));
const args = process.argv.slice(2);
if (args.includes('--help') || args.includes('-h')) {
  process.stderr.write('Docodile local connector ' + pkg.version + '\nUsage: node server.mjs [folder ...]\nOnly files inside the folders given are read or written.\nEnv: DOCODILE_MAX_MB (default 200), DOCODILE_ALLOW_LOOKUP=1 (citation lookups online).\n');
  process.exit(0);
}
if (args.includes('--version')) { process.stderr.write(pkg.version + '\n'); process.exit(0); }

const { McpServer } = await import('@modelcontextprotocol/sdk/server/mcp.js');
const { StdioServerTransport } = await import('@modelcontextprotocol/sdk/server/stdio.js');
const { RootsListChangedNotificationSchema } = await import('@modelcontextprotocol/sdk/types.js');
const { Sandbox, Refused } = await import('./lib/sandbox.mjs');
const { tools } = await import('./lib/tools.mjs');
const { lookupAllowed, NetworkRefused } = await import('./lib/network.mjs');

const given = args.filter((a) => !a.startsWith('--'));
const sandbox = new Sandbox(given);
const say = (line) => process.stderr.write('docodile: ' + line + '\n');

const server = new McpServer({ name: 'docodile', title: 'Docodile', version: pkg.version }, {
  instructions: 'Docodile converts and works on files on this computer. Paths must be inside the allowed folders; results are saved as new files next to the input and never replace a file. Nothing is uploaded.',
});

// Folders from the MCP app, used only when none were given on the command line.
const isDiskRoot = (dir) => path.parse(dir).root === dir;
let rootsReady = Promise.resolve();
async function useClientRoots() {
  if (given.length) return;
  const fallback = () => { const cwd = process.cwd(); sandbox.folders = isDiskRoot(cwd) ? [] : [cwd]; };
  if (!server.server.getClientCapabilities()?.roots) { fallback(); return; }
  try {
    const { roots } = await server.server.listRoots(undefined, { timeout: 5000 });
    const folders = (roots || []).filter((r) => /^file:/i.test(r.uri)).map((r) => fileURLToPath(r.uri));
    if (folders.length) sandbox.folders = folders; else fallback();
  } catch { fallback(); }
}
if (!given.length) sandbox.folders = [];
server.server.oninitialized = () => { rootsReady = useClientRoots(); };
server.server.setNotificationHandler(RootsListChangedNotificationSchema, () => { rootsReady = useClientRoots(); });

for (const tool of tools()) {
  server.registerTool(tool.name, { title: tool.title, description: tool.description, inputSchema: tool.inputSchema, outputSchema: tool.outputSchema, annotations: tool.annotations }, async (input) => {
    try {
      await rootsReady;
      const { text, data } = await tool.run(input, { sandbox });
      return { content: [{ type: 'text', text }], structuredContent: data };
    } catch (error) {
      // The person sees the reason; the log only says which tool and what kind of failure.
      if (!(error instanceof Refused || error instanceof NetworkRefused)) say(tool.name + ' failed (' + (error?.constructor?.name || 'Error') + ')');
      return { content: [{ type: 'text', text: String(error?.message || 'That didn’t work.') }], isError: true };
    }
  });
}

await server.connect(new StdioServerTransport());
say('ready, ' + (given.length ? given.length + (given.length === 1 ? ' folder' : ' folders') + ' allowed' : 'using the app’s folders') + ', network ' + (lookupAllowed() ? 'on for citation lookups only' : 'off'));
