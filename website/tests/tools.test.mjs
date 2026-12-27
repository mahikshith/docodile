import test from 'node:test';
import assert from 'node:assert/strict';
import { tools, groups, toolFromHash, statusLabel } from '../dist/tools.js';
import { categories, SECTIONS, sectionOf, allCards, cardsFor, filterFromHash, categoryOf, readFlow, FILTERS } from '../dist/catalog.js';
import { targets } from '../dist/convert.js';

test('root and Home show the directory; unknown tools never launch a processor', () => {
  for (const hash of ['', '#home', '#unknown', '#studio-other']) assert.equal(toolFromHash(hash), null);
});

test('every directory entry has a unique, directly addressable task page', () => {
  assert.equal(new Set(tools.map((tool) => tool.id)).size, tools.length);
  for (const tool of tools) assert.equal(toolFromHash('#' + tool.id), tool);
});

test('only implemented tools have a processing action and mode', () => {
  assert.equal(tools.filter((tool) => tool.state === 'ready').length, 120);
  for (const tool of tools) {
    assert.ok(groups.some((group) => group.id === tool.group), tool.id + ' belongs to a group');
    if (tool.state === 'ready') { assert.ok(tool.action); assert.ok(['clean', 'polish', 'humanize', 'inspect', 'writing', 'office', 'image', 'convert', 'pdf', 'wipe', 'archive', 'ocr', 'scan', 'imgedit', 'offline', 'dev', 'data', 'resume', 'app'].includes(tool.mode)); }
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
});

test('the six sections hold every group and every card once', () => {
  assert.deepEqual(SECTIONS.map((s) => s.id), ['pdf', 'files', 'images', 'writing', 'audio', 'text']);
  const grouped = SECTIONS.flatMap((s) => s.groups);
  assert.ok(grouped.every(Boolean), 'every section names real groups');
  assert.deepEqual(grouped.map((g) => g.id).sort(), categories.map((c) => c.id).sort());
  assert.equal(grouped.flatMap((g) => g.cards).length, allCards().length);
  // The top bar, the homepage and the footer all read these, so each section
  // also has a page of its own.
  for (const s of SECTIONS) { assert.equal(filterFromHash('#' + s.id)?.section, s.id); assert.ok(s.title && s.heading && s.blurb, s.id); }
  assert.equal(sectionOf('compress').id, 'pdf');
  assert.equal(sectionOf('resume').id, 'writing');
  assert.equal(sectionOf('nothing'), null);
});

test('cards carry an in-and-out picture that matches what the tool does', () => {
  assert.deepEqual(readFlow('pdf+pdf>pdf'), { in: [{ label: 'PDF', kind: 'pdf' }, { label: 'PDF', kind: 'pdf' }], out: [{ label: 'PDF', kind: 'pdf' }] });
  assert.deepEqual(readFlow('pdf>pdf.small').out, [{ label: 'PDF', kind: 'pdf', small: true }]);
  assert.deepEqual(readFlow('docx'), { in: [{ label: 'DOC', kind: 'word' }], out: [] });
  const byKey = Object.fromEntries(allCards().map((c) => [c.key, c]));
  assert.equal(byKey['pdf-merge'].flow.in.length, 2);
  assert.equal(byKey['pdf-split'].flow.out.length, 2);
  assert.equal(byKey['offline'].flow, null, 'no file goes in or out of Use it offline');
  // A conversion card shows the two formats in its name, in that order.
  for (const card of allCards().filter((c) => !c.toolId)) {
    assert.equal(card.flow.in.length, 1, card.key); assert.equal(card.flow.out.length, 1, card.key);
    assert.notEqual(card.flow.in[0].label, card.flow.out[0].label, card.key + ' shows a change');
  }
  for (const card of allCards()) for (const badge of [...(card.flow?.in || []), ...(card.flow?.out || [])]) assert.ok(badge.label.length <= 4 && badge.kind, card.key);
});

test('old format pages open the grid narrowed to that kind of file', () => {
  for (const id of ['word', 'excel', 'powerpoint', 'archive', 'humanize', 'resumes', 'data']) assert.equal(filterFromHash('#' + id)?.id, id);
  assert.equal(filterFromHash('#home'), null);
  assert.equal(filterFromHash('#pdf-merge'), null);
  assert.equal(filterFromHash('#constructor'), null, 'object keys are not filters');
  const pdf = cardsFor(['pdf']).flatMap((c) => c.cards).map((c) => c.key);
  for (const key of ['pdf-merge', 'pdf-compress', 'pdf-to-word', 'pdf-sign', 'pdf-polish', 'metadata']) assert.ok(pdf.includes(key), key);
  assert.ok(!pdf.includes('word-to-pdf'), 'Word to PDF does not take a PDF');
  const word = cardsFor(FILTERS.word.formats).flatMap((c) => c.cards).map((c) => c.key);
  assert.ok(word.includes('word-to-pdf') && word.includes('word-humanize') && !word.includes('pdf-merge'));
});

test('back links find the group a tool or conversion lives in', () => {
  assert.equal(categoryOf('#pdf-compress').id, 'compress');
  assert.equal(categoryOf('#convert?from=pdf&to=pptx').id, 'from-pdf');
  assert.equal(categoryOf('#nothing'), null);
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

test('the Every conversion page leaves no format out', async () => {
  const { FORMATS, FORMAT_GROUPS, inputFormats, targets } = await import('../dist/convert.js');
  // Every format that converts to or from anything sits in a group on the page.
  const grouped = new Set(FORMAT_GROUPS.flatMap(([, ids]) => ids));
  for (const id of Object.keys(FORMATS)) {
    const used = targets(id).length || inputFormats().some((f) => targets(f).includes(id));
    if (used) assert.ok(grouped.has(id), id + ' is listed');
  }
  // Every "A to B" route has its "B to A" shown when it exists.
  assert.ok(targets('epub').includes('docx') && targets('docx').includes('epub'));
});
