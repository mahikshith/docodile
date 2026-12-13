// Where the website's engines are: website/dist in the repository, or a copy
// in ./site inside a packed Claude Desktop extension (scripts/pack-mcpb.mjs).
import { existsSync } from 'node:fs';

const bundled = new URL('../site/', import.meta.url);
export const DIST = existsSync(new URL('convert.js', bundled)) ? bundled : new URL('../../website/dist/', import.meta.url);
