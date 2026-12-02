import test from 'node:test';
import assert from 'node:assert/strict';
import { tools, groups, toolFromHash, statusLabel } from '../dist/tools.js';
import { categories, popular, allCards, cardsFor, filterFromHash, categoryOf, matchCards, FILTERS } from '../dist/catalog.js';
import { targets } from '../dist/convert.js';

test('root and Home show the directory; unknown tools never launch a processor', () => {
  for (const hash of ['', '#home', '#unknown', '#studio-other']) assert.equal(toolFromHash(hash), null);
});

test('every directory entry has a unique, directly addressable task page', () => {
  assert.equal(new Set(tools.map((tool) => tool.id)).size, tools.length);
  for (const tool of tools) assert.equal(toolFromHash('#' + tool.id), tool);
});

test('only implemented tools have a processing action and mode', () => {
  assert.equal(tools.filter((tool) => tool.state === 'ready').length, 108);
  for (const tool of tools) {
    assert.ok(groups.some((group) => group.id === tool.group), tool.id + ' belongs to a group');
    if (tool.state === 'ready') { assert.ok(tool.action); assert.ok(['clean', 'polish', 'humanize', 'inspect', 'writing', 'office', 'image', 'convert', 'pdf', 'wipe', 'archive', 'ocr', 'scan', 'imgedit', 'offline', 'dev', 'data', 'resume'].includes(tool.mode)); }
    else { assert.equal(tool.action, undefined); assert.ok(['Soon', 'Research'].includes(statusLabel(tool))); }
  }
});

test('no New badges, and old links keep their purpose', () => {
  assert.ok(tools.every((tool) => !tool.isNew && statusLabel(tool) !== 'New'), 'no New badges');
  assert.equal(toolFromHash('#studio?mode=clean').id, 'clean-text');
  assert.equal(toolFromHash('#studio?inspect=1').id, 'characters');
  assert.equal(toolFromHash('#studio').id, 'light-edit');
  assert.equal(toolFromHash('#image-clean').id, 'metadata');
  assert.equal(toolFromHash('#pdf'), null, 'PDF is a filtered tool list, not Merge');
});

test('the grid lists every ready tool exactly once, and only real tools and routes', () => {
  const cards = allCards();
  assert.equal(new Set(cards.map((c) => c.href)).size, cards.length, 'no card appears twice');
  const ready = tools.filter((t) => t.state === 'ready').map((t) => t.id);
  const listed = cards.filter((c) => c.toolId).map((c) => c.toolId);
  assert.deepEqual([...listed].sort(), [...ready].sort(), 'every ready tool has a card');
  for (const card of cards) {
    assert.ok(card.title && card.description && card.icon, card.key);
    if (card.toolId) assert.equal(toolFromHash(card.href)?.id, card.toolId);
    else { assert.match(card.href, /^#convert\?from=\w+&to=\w+$/); assert.ok(targets(card.from).includes(card.to), card.key); }
  }
  for (const c of categories) assert.ok(c.cards.length >= 3, c.id + ' has enough tools to be a group');
  assert.equal(popular.length, 8);
});

test('old format pages open the grid narrowed to that kind of file', () => {
  for (const id of ['pdf', 'word', 'excel', 'powerpoint', 'images', 'audio', 'archive', 'humanize']) assert.equal(filterFromHash('#' + id)?.id, id);
  assert.equal(filterFromHash('#home'), null);
  assert.equal(filterFromHash('#pdf-merge'), null);
  assert.equal(filterFromHash('#constructor'), null, 'object keys are not filters');
  const pdf = cardsFor(FILTERS.pdf.formats).flatMap((c) => c.cards).map((c) => c.key);
  for (const key of ['pdf-merge', 'pdf-compress', 'pdf-to-word', 'pdf-sign', 'pdf-polish', 'metadata']) assert.ok(pdf.includes(key), key);
  assert.ok(!pdf.includes('word-to-pdf'), 'Word to PDF does not take a PDF');
  const word = cardsFor(['docx']).flatMap((c) => c.cards).map((c) => c.key);
  assert.ok(word.includes('word-to-pdf') && word.includes('word-humanize') && !word.includes('pdf-merge'));
});

test('back links find the group a tool or conversion lives in', () => {
  assert.equal(categoryOf('#pdf-compress').id, 'compress');
  assert.equal(categoryOf('#convert?from=pdf&to=pptx').id, 'from-pdf');
  assert.equal(categoryOf('#nothing'), null);
});

test('the grid search matches every word', () => {
  assert.ok(matchCards('merge').some((c) => c.toolId === 'pdf-merge'));
  for (const card of matchCards('compress pdf')) assert.match((card.title + ' ' + card.description + ' ' + card.tags).toLowerCase(), /compress|shrink/);
  assert.equal(matchCards('zzzz').length, 0);
  assert.equal(matchCards('').length, allCards().length);
});

test('format menus list real tools and routes, each once', async () => {
  const { formatMenu, MENUS } = await import('../dist/catalog.js');
  const { targets } = await import('../dist/convert.js');
  for (const id of Object.keys(MENUS)) {
    const menu = formatMenu(id);
    const items = [menu.tools, menu.from, menu.into].flatMap((c) => c.items);
    assert.ok(menu.tools.items.length && menu.from.items.length && menu.into.items.length, id + ' has all three columns');
    assert.equal(new Set(items.map((i) => i.href)).size, items.length, id + ' lists nothing twice');
    for (const item of items) {
      const route = /^#convert\?from=(\w+)&to=(\w+)$/.exec(item.href);
      if (route) assert.ok(targets(route[1]).includes(route[2]), item.href);
      else assert.equal(tools.find((t) => '#' + t.id === item.href)?.state, 'ready', item.href);
      assert.ok(item.tip && item.tip.length <= 120, item.href + ' has a short tip');
    }
  }
  assert.ok(formatMenu('word').into.items.some((i) => i.href === '#images-to-docx'));
  assert.ok(formatMenu('powerpoint').into.items.some((i) => i.href === '#images-to-pptx'));
  assert.equal(formatMenu('nope'), null);
});

test('every use case step opens a ready tool or a real conversion', async () => {
  const { USE_CASES, stepLink } = await import('../dist/usecases.js');
  assert.ok(USE_CASES.length >= 12);
  assert.equal(new Set(USE_CASES.map((u) => u.id)).size, USE_CASES.length);
  for (const item of USE_CASES) {
    assert.ok(item.title && item.line.length <= 60, item.id + ' copy is short');
    for (const step of item.steps) assert.ok(stepLink(step), item.id + ': ' + step);
  }
});

test('the More menu and the Every conversion page leave no format out', async () => {
  const { formatMenu } = await import('../dist/catalog.js');
  const { FORMATS, FORMAT_GROUPS, inputFormats, targets } = await import('../dist/convert.js');
  const more = formatMenu('more');
  assert.ok(more.columns.length >= 3 && more.columns.every((c) => c.items.length));
  for (const item of more.columns.flatMap((c) => c.items)) assert.ok(item.tip, item.href);
  // Every format that converts to or from anything sits in a group on the page.
  const grouped = new Set(FORMAT_GROUPS.flatMap(([, ids]) => ids));
  for (const id of Object.keys(FORMATS)) {
    const used = targets(id).length || inputFormats().some((f) => targets(f).includes(id));
    if (used) assert.ok(grouped.has(id), id + ' is listed');
  }
  // Every "A to B" route has its "B to A" shown when it exists.
  assert.ok(targets('epub').includes('docx') && targets('docx').includes('epub'));
});
