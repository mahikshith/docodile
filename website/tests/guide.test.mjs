import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SECTIONS } from '../dist/catalog.js';

// The how-to guide has one entry per card, under the same sections and groups
// as the site, so a new or renamed tool can't ship without its how-to.
const plain = (text) => text.replace(/’/g, "'");
const guide = plain(readFileSync(new URL('../../docs/user-guide.md', import.meta.url), 'utf8'));
const lines = new Set(guide.split(/\r?\n/).map((line) => line.trim()));

test('every section, group and card has its place in docs/user-guide.md', () => {
  const missing = [];
  for (const section of SECTIONS) {
    if (!lines.has('## ' + plain(section.title))) missing.push('section heading: ## ' + section.title);
    for (const group of section.groups) {
      if (!lines.has('### ' + plain(group.title))) missing.push('group heading: ### ' + group.title + ' (in ' + section.title + ')');
      for (const card of group.cards) {
        if (!guide.includes('**' + plain(card.title))) missing.push('card: **' + card.title + '** (in ' + section.title + ' › ' + group.title + ')');
      }
    }
  }
  assert.deepEqual(missing, [], 'docs/user-guide.md is missing:\n' + missing.join('\n'));
});
