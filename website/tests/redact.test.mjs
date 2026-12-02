import test from 'node:test';
import assert from 'node:assert/strict';
import { findRanges, termsFrom, boxesFor } from '../dist/redact.js';

const pick = (text, opts) => findRanges(text, opts).map(([a, b]) => text.slice(a, b));

test('typed words, emails, phones and long numbers are found', () => {
  assert.deepEqual(termsFrom('Jane Doe, ACME\n  x \nacme'), ['Jane Doe', 'ACME', 'acme']);
  const text = 'Call Jane  Doe on +1 (555) 123-4567 or jane.doe@acme.co.uk. Card 4111 1111 1111 1111, ref 12-34, year 2024.';
  assert.deepEqual(pick(text, { terms: ['jane doe'] }), ['Jane  Doe']);
  assert.deepEqual(pick(text, { emails: true }), ['jane.doe@acme.co.uk']);
  assert.deepEqual(pick(text, { phones: true }), ['+1 (555) 123-4567', '4111 1111 1111 1111']);
  assert.deepEqual(pick(text, { numbers: true }), ['123-4567', '4111 1111 1111 1111']);
  assert.ok(!pick(text, { numbers: true, phones: true }).some((s) => /2024|12-34/.test(s)), 'years and short refs stay');
  // Overlaps merge into one box.
  assert.deepEqual(pick('Jane Doe', { terms: ['Jane', 'Jane Doe'] }), ['Jane Doe']);
});

test('boxes cover the right part of the line, even across text pieces', () => {
  // Two pieces on one baseline at y=100 (screen coords), 10pt text, 6pt per letter.
  const t = (x) => [10, 0, 0, -10, x, 100];
  const items = [{ str: 'Hello Jane', width: 60, t: t(50) }, { str: 'Doe here', width: 48, t: t(116) }];
  const { boxes, found } = boxesFor(items, { terms: ['Jane Doe'] });
  assert.equal(found, 1);
  assert.equal(boxes.length, 2, 'one box per piece');
  const [first, second] = boxes;
  const xs = (b) => b.map((p) => p[0]), ys = (b) => b.map((p) => p[1]);
  assert.ok(Math.min(...xs(first)) < 86 && Math.min(...xs(first)) > 84, 'starts at "Jane"');
  assert.ok(Math.max(...xs(first)) >= 110);
  assert.ok(Math.max(...xs(second)) > 133 && Math.max(...xs(second)) < 136, 'ends after "Doe"');
  assert.ok(Math.min(...ys(first)) < 92 && Math.max(...ys(first)) > 101, 'covers from cap height to below the baseline');
  assert.equal(boxesFor(items, { terms: ['nobody'] }).boxes.length, 0);
});
