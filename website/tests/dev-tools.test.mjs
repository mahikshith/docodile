import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, createHmac } from 'node:crypto';
import * as dev from '../dist/dev-tools.js';

test('Base64 both ways, URL-safe and with a data: prefix', () => {
  assert.equal(dev.textToBase64('héllo ✓'), Buffer.from('héllo ✓').toString('base64'));
  assert.equal(dev.bytesToText(dev.base64ToBytes(dev.textToBase64('héllo ✓', { url: true }))), 'héllo ✓');
  assert.equal(dev.bytesToText(dev.base64ToBytes('data:text/plain;base64,aGk=')), 'hi');
  assert.throws(() => dev.base64ToBytes('not base64!'), /characters/);
  assert.equal(dev.bytesToText(new Uint8Array([0xff, 0xfe])), null);
  assert.equal(dev.sniff(new Uint8Array([0x25, 0x50, 0x44, 0x46])).ext, 'pdf');
});

test('MD5 and SHA match Node', async () => {
  for (const text of ['', 'abc', 'The quick brown fox jumps over the lazy dog', 'x'.repeat(1000)]) {
    const bytes = new TextEncoder().encode(text);
    assert.equal(await dev.hash('MD5', bytes), createHash('md5').update(text).digest('hex'), 'md5 ' + text.length);
    assert.equal(await dev.hash('SHA-256', bytes), createHash('sha256').update(text).digest('hex'));
  }
});

test('JWT decode, times and HS256 check', async () => {
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const head = b64({ alg: 'HS256', typ: 'JWT' }), body = b64({ sub: '42', exp: 1000, iat: 900 });
  const sig = createHmac('sha256', 'secret').update(head + '.' + body).digest('base64url');
  const token = head + '.' + body + '.' + sig;
  const jwt = dev.decodeJwt('Bearer ' + token, 2_000_000);
  assert.equal(jwt.payload.sub, '42'); assert.ok(jwt.expired);
  assert.deepEqual(jwt.times.map((t) => t.key), ['exp', 'iat']);
  assert.equal(await dev.verifyJwt(token, 'secret'), true);
  assert.equal(await dev.verifyJwt(token, 'wrong'), false);
  assert.throws(() => dev.decodeJwt('a.b'), /three parts/);
});

test('IDs have the right shape and order', () => {
  assert.match(dev.uuidV4(), /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  const a = dev.uuidV7(1_700_000_000_000), b = dev.uuidV7(1_700_000_000_001);
  assert.match(a, /^[0-9a-f]{8}-[0-9a-f]{4}-7/); assert.ok(a < b);
  assert.equal(a.replace(/-/g, '').slice(0, 12), (1_700_000_000_000).toString(16).padStart(12, '0'));
  assert.match(dev.ulid(), /^[0-9A-HJKMNP-TV-Z]{26}$/);
  assert.ok(dev.ulid(1000) < dev.ulid(2000));
});

test('times in seconds, milliseconds or words', () => {
  assert.equal(dev.readTime('1700000000'), 1_700_000_000_000);
  assert.equal(dev.readTime('1700000000000'), 1_700_000_000_000);
  assert.equal(dev.readTime('2024-01-02T03:04:05Z'), Date.UTC(2024, 0, 2, 3, 4, 5));
  assert.equal(dev.readTime('soon'), null);
  assert.equal(dev.relative(0, 3 * 86400_000), '3 days ago');
  assert.equal(dev.relative(7200_000, 0), 'in 2 hours');
});

test('URLs and letter case', () => {
  const u = dev.parseUrl('https://a.example:8080/p%20q?x=1&y=two#top');
  assert.deepEqual(u.params, [['x', '1'], ['y', 'two']]);
  assert.ok(u.parts.some(([k, v]) => k === 'Path' && v === '/p q'));
  const c = dev.cases('HTTPServer helloWorld_again');
  assert.equal(c['snake_case'], 'http_server_hello_world_again');
  assert.equal(c['camelCase'], 'httpServerHelloWorldAgain');
  assert.equal(c['kebab-case'], 'http-server-hello-world-again');
  assert.equal(dev.cases('the end. a new start')['Sentence case'], 'The end. A new start');
});

test('counts words, sentences and paragraphs', () => {
  const n = dev.countText('Hello there. How’s it going?\n\nSecond para here!');
  assert.equal(n.words, 8); assert.equal(n.sentences, 3); assert.equal(n.paragraphs, 2);
});

test('compare finds added, removed and changed lines', () => {
  const rows = dev.compareText('one\ntwo\nthree\nfour', 'one\n2\nthree\nfour\nfive');
  assert.deepEqual(rows.map((r) => r.type), ['same', 'change', 'same', 'same', 'add']);
  const ops = dev.diff([...'kitten'], [...'sitting']);
  assert.equal(ops.filter((o) => o.type !== 'add').map((o) => o.value).join(''), 'kitten');
  assert.equal(ops.filter((o) => o.type !== 'del').map((o) => o.value).join(''), 'sitting');
  assert.deepEqual(dev.diff([], []), []);
});
