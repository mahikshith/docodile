import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const script = readFileSync(new URL('../dist/theme.js', import.meta.url), 'utf8');

// Just enough DOM for theme.js.
function element(tag) {
  const el = { tag, dataset: {}, attributes: {}, children: [], listeners: {}, hidden: false,
    setAttribute(n, v) { this.attributes[n] = v; }, getAttribute(n) { return this.attributes[n]; },
    addEventListener(type, fn) { this.listeners[type] = fn; }, append(...kids) { this.children.push(...kids); },
    replaceChildren(...kids) { this.children = kids; }, focus() {},
    querySelectorAll() { return this.children.filter((c) => c.tag === 'button'); },
    querySelector(sel) { return sel.includes('aria-pressed') ? this.children.find((c) => c.attributes['aria-pressed'] === 'true') || null : null; },
  };
  return el;
}

function boot({ saved = null, darkSystem = false, blocked = false } = {}) {
  const root = { dataset: {} };
  const writes = [];
  let ready = false, initialize, systemChange;
  const button = element('button'), list = element('div'); list.hidden = true;
  const system = { matches: darkSystem, addEventListener: (_, fn) => { systemChange = fn; } };
  const window = {
    matchMedia: () => system,
    localStorage: {
      getItem: () => { if (blocked) throw new Error('Storage disabled'); return saved; },
      setItem: (key, value) => { if (blocked) throw new Error('Storage disabled'); writes.push([key, value]); },
      removeItem: (key) => { if (blocked) throw new Error('Storage disabled'); writes.push([key, null]); },
    },
  };
  const document = {
    documentElement: root,
    getElementById: (id) => ready ? ({ 'theme-toggle': button, 'theme-list': list })[id] || null : null,
    addEventListener: (type, fn) => { if (type === 'DOMContentLoaded') initialize = fn; },
    createElement: element, createTextNode: (text) => ({ text }),
  };
  runInNewContext(script, { document, window });
  const choice = (name) => list.children.find((c) => c.dataset.themeChoice === name);
  return { root, writes, button, list,
    ready: () => { ready = true; initialize(); },
    pick: (name) => { button.listeners.click(); choice(name).listeners.click(); },
    pressed: () => list.children.filter((c) => c.attributes['aria-pressed'] === 'true').map((c) => c.dataset.themeChoice),
    changeSystem: (dark) => { system.matches = dark; systemChange(); },
  };
}

test('Auto follows the device before controls load and after', () => {
  const page = boot({ darkSystem: true });
  assert.equal(page.root.dataset.theme, 'dark');
  page.ready();
  assert.deepEqual(page.pressed(), ['auto']);
  page.changeSystem(false);
  assert.equal(page.root.dataset.theme, 'light');
});

test('the picker lists every theme, opens on click and closes after a choice', () => {
  const page = boot();
  page.ready();
  assert.deepEqual(page.list.children.map((c) => c.dataset.themeChoice), ['auto', 'light', 'dark', 'contrast']);
  page.button.listeners.click();
  assert.equal(page.list.hidden, false);
  assert.equal(page.button.attributes['aria-expanded'], 'true');
  page.list.children[2].listeners.click();
  assert.equal(page.list.hidden, true);
  assert.equal(page.root.dataset.theme, 'dark');
});

test('High contrast sits on the light base with its own look, and the choice is stored', () => {
  const page = boot({ darkSystem: true });
  page.ready();
  page.pick('contrast');
  assert.equal(page.root.dataset.theme, 'light');
  assert.equal(page.root.dataset.look, 'contrast');
  page.pick('dark');
  assert.equal(page.root.dataset.theme, 'dark');
  assert.equal(page.root.dataset.look, undefined);
  page.pick('auto');
  assert.deepEqual(page.writes, [['whitewash-theme', 'contrast'], ['whitewash-theme', 'dark'], ['whitewash-theme', null]]);
  assert.deepEqual(page.pressed(), ['auto']);
});

test('a saved theme overrides the device', () => {
  const page = boot({ saved: 'contrast', darkSystem: true });
  assert.equal(page.root.dataset.theme, 'light');
  assert.equal(page.root.dataset.look, 'contrast');
  page.changeSystem(false);
  assert.equal(page.root.dataset.look, 'contrast');
  page.ready();
  assert.deepEqual(page.pressed(), ['contrast']);
});

test('retired looks (Terminal, Amber, Midnight, Sepia) fall back to Auto', () => {
  for (const old of ['terminal', 'amber', 'midnight', 'sepia']) {
    const dark = boot({ saved: old, darkSystem: true });
    assert.equal(dark.root.dataset.theme, 'dark', old);
    assert.equal(dark.root.dataset.look, undefined, old);
    assert.equal(boot({ saved: old, darkSystem: false }).root.dataset.theme, 'light', old);
    const page = boot({ saved: old }); page.ready();
    assert.deepEqual(page.pressed(), ['auto'], old);
  }
});

test('old saved values still work, and unknown ones fall back to Auto', () => {
  assert.equal(boot({ saved: 'dark' }).root.dataset.theme, 'dark');
  assert.equal(boot({ saved: 'unexpected', darkSystem: true }).root.dataset.theme, 'dark');
  assert.equal(boot({ saved: 'unexpected', darkSystem: false }).root.dataset.theme, 'light');
});

test('disabled storage does not break loading or switching', () => {
  const page = boot({ blocked: true });
  page.ready();
  page.pick('contrast');
  assert.equal(page.root.dataset.look, 'contrast');
  assert.equal(page.writes.length, 0);
});
