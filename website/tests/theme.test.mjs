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
  assert.deepEqual(page.list.children.map((c) => c.dataset.themeChoice), ['auto', 'light', 'dark', 'terminal', 'amber', 'midnight', 'sepia', 'contrast']);
  page.button.listeners.click();
  assert.equal(page.list.hidden, false);
  assert.equal(page.button.attributes['aria-expanded'], 'true');
  page.list.children[2].listeners.click();
  assert.equal(page.list.hidden, true);
  assert.equal(page.root.dataset.theme, 'dark');
});

test('looks sit on a light or dark base, and the choice is stored', () => {
  const page = boot({ darkSystem: false });
  page.ready();
  page.pick('terminal');
  assert.equal(page.root.dataset.theme, 'dark');
  assert.equal(page.root.dataset.look, 'terminal');
  page.pick('sepia');
  assert.equal(page.root.dataset.theme, 'light');
  assert.equal(page.root.dataset.look, 'sepia');
  page.pick('light');
  assert.equal(page.root.dataset.look, undefined);
  page.pick('auto');
  assert.deepEqual(page.writes, [['whitewash-theme', 'terminal'], ['whitewash-theme', 'sepia'], ['whitewash-theme', 'light'], ['whitewash-theme', null]]);
  assert.deepEqual(page.pressed(), ['auto']);
});

test('a saved theme overrides the device', () => {
  const page = boot({ saved: 'amber', darkSystem: false });
  assert.equal(page.root.dataset.theme, 'dark');
  assert.equal(page.root.dataset.look, 'amber');
  page.changeSystem(true);
  assert.equal(page.root.dataset.look, 'amber');
  page.ready();
  assert.deepEqual(page.pressed(), ['amber']);
});

test('old saved values still work, and unknown ones fall back to Auto', () => {
  assert.equal(boot({ saved: 'dark' }).root.dataset.theme, 'dark');
  assert.equal(boot({ saved: 'unexpected', darkSystem: true }).root.dataset.theme, 'dark');
  assert.equal(boot({ saved: 'unexpected', darkSystem: false }).root.dataset.theme, 'light');
});

test('disabled storage does not break loading or switching', () => {
  const page = boot({ blocked: true });
  page.ready();
  page.pick('midnight');
  assert.equal(page.root.dataset.look, 'midnight');
  assert.equal(page.writes.length, 0);
});
