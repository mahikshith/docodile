import test from 'node:test';
import assert from 'node:assert/strict';
import * as more from '../dist/dev-more.js';

test('passwords use every chosen kind and report their strength', () => {
  for (let i = 0; i < 50; i++) {
    const { text, bits } = more.password({ length: 16 });
    assert.equal(text.length, 16);
    assert.match(text, /[a-z]/); assert.match(text, /[A-Z]/); assert.match(text, /\d/); assert.match(text, /[^A-Za-z0-9]/);
    assert.ok(bits > 95);
  }
  assert.match(more.password({ length: 30, upper: false, digits: false, symbols: false }).text, /^[a-z]{30}$/);
  assert.doesNotMatch(more.password({ length: 200, noLookalikes: true }).text, /[Il1O0o|]/);
  assert.throws(() => more.password({ lower: false, upper: false, digits: false, symbols: false }), /at least one/);
  assert.equal(more.password({ length: 1 }).text.length, 4, 'never shorter than one of each kind');
  assert.equal(more.strength(40), 'Weak'); assert.equal(more.strength(128), 'Very strong');
});

test('colours read in any common form and convert', () => {
  assert.deepEqual(more.readColour('#f00'), { r: 255, g: 0, b: 0, a: 1 });
  assert.deepEqual(more.readColour('C8F53B'), { r: 200, g: 245, b: 59, a: 1 });
  assert.deepEqual(more.readColour('rgb(0, 128, 255)'), { r: 0, g: 128, b: 255, a: 1 });
  assert.deepEqual(more.readColour('hsl(120, 100%, 50%)'), { r: 0, g: 255, b: 0, a: 1 });
  assert.equal(more.readColour('rgba(0,0,0,0.5)').a, 0.5);
  assert.equal(more.readColour('not a colour'), null);
  assert.equal(more.readColour('300, 0, 0'), null);
  const forms = more.colourForms({ r: 255, g: 0, b: 0 });
  assert.equal(forms.hex, '#ff0000'); assert.equal(forms.hsl, 'hsl(0, 100%, 50%)'); assert.equal(forms.cmyk, 'cmyk(0%, 100%, 100%, 0%)');
  assert.equal(more.contrast({ r: 0, g: 0, b: 0 }, { r: 255, g: 255, b: 255 }), 21);
});

test('cron lines are explained in words and the next runs worked out', () => {
  assert.equal(more.explainCron('*/5 * * * *'), 'Every 5 minutes, every day.');
  assert.equal(more.explainCron('0 9 * * 1-5'), 'At 09:00, Monday to Friday.');
  assert.equal(more.explainCron('30 2 1 * *'), 'At 02:30, on the 1st of the month.');
  assert.equal(more.explainCron('@daily'), 'At 00:00, every day.');
  assert.match(more.explainCron('0 0 * jan,jul sun'), /Sunday, in January and July/);
  assert.throws(() => more.parseCron('* * *'), /five parts/);
  assert.throws(() => more.parseCron('61 * * * *'), /isn’t a valid minute/);
  const runs = more.nextRuns('0 9 * * 1-5', new Date(2026, 11, 4, 10, 0), 3); // Friday 4 Dec 2026, 10:00
  assert.deepEqual(runs.map((d) => [d.getDate(), d.getHours(), d.getMinutes()]), [[7, 9, 0], [8, 9, 0], [9, 9, 0]]);
  assert.equal(more.nextRuns('0 0 31 2 *', new Date(2026, 0, 1), 2).length, 0, 'a date that never comes gives nothing, and stops');
});

test('file permissions convert between numbers, letters and words', () => {
  assert.equal(more.modeForms(more.readMode('755')).symbolic, 'rwxr-xr-x');
  assert.equal(more.modeForms(more.readMode('rw-r--r--')).octal, '644');
  assert.equal(more.modeForms(more.readMode('-rwsr-xr-x')).octal, '4755');
  assert.equal(more.modeForms(more.readMode('1777')).symbolic, 'rwxrwxrwt');
  assert.equal(more.readMode('999'), null);
  assert.deepEqual(more.modeForms(0o640).plain, ['The owner can read and change it', 'The group can read it', 'Everyone else can do nothing with it']);
});

test('numbers move between bases, including very large ones', () => {
  assert.equal(more.readNumber('255', 10), 255n);
  assert.equal(more.readNumber('0xff', 10), 255n);
  assert.equal(more.readNumber('1111 1111', 2), 255n);
  assert.equal(more.readNumber('12', 2), null);
  const forms = more.numberForms(255n);
  assert.deepEqual([forms.binary, forms.octal, forms.decimal, forms.hex], ['11111111', '377', '255', 'FF']);
  assert.equal(more.numberForms(more.readNumber('ffffffffffffffffffff', 16)).decimal, '1208925819614629174706175');
});

test('data sizes convert between decimal and binary units', () => {
  assert.equal(more.readSize('1 GB'), 1e9);
  assert.equal(more.readSize('1GiB'), 1073741824);
  assert.equal(more.readSize('1,500 kb'), 1.5e6);
  assert.equal(more.readSize('100 mbit'), 12.5e6);
  assert.equal(more.readSize('five'), null);
  const forms = more.sizeForms(1e9);
  assert.deepEqual(forms.decimal[3], ['GB', '1']);
  assert.deepEqual(forms.binary[2], ['GiB', '0.93']);
  assert.equal(forms.transfer[1][1], '80 seconds');
});

test('SQL is laid out one clause per line and never changes what is inside quotes', () => {
  const out = more.formatSql("select a, b, count(*) as n from users u left join orders o on o.user_id = u.id where u.name = 'select from' and (u.age > 18 or u.vip) and x between 1 and 5 group by a, b order by n desc limit 10;");
  assert.equal(out, [
    'SELECT a,', '  b,', '  COUNT(*) AS n', 'FROM users u', 'LEFT JOIN orders o', '  ON o.user_id = u.id', "WHERE u.name = 'select from'", '  AND (u.age > 18 OR u.vip)', '  AND x BETWEEN 1 AND 5', 'GROUP BY a,', '  b', 'ORDER BY n DESC', 'LIMIT 10;',
  ].join('\n'));
  const sub = more.formatSql('select * from (select id from t where x in (1,2,3)) s -- note');
  assert.equal(sub, ['SELECT *', 'FROM (', '  SELECT id', '  FROM t', '  WHERE x IN (1, 2, 3)', ') s', '-- note'].join('\n'));
  assert.equal(more.formatSql('update t set a = 1, b = 2 where id = 3', { upper: false }), ['update t', 'set a = 1,', '  b = 2', 'where id = 3'].join('\n'));
});

test('JSON is tidied, or the mistake is pointed out', () => {
  assert.equal(more.tidyJson('{"b":1,"a":[1,2]}', { sort: true }).text, '{\n  "a": [\n    1,\n    2\n  ],\n  "b": 1\n}');
  assert.equal(more.tidyJson('{ "a" : 1 }', { minify: true }).text, '{"a":1}');
  const bad = more.tidyJson('{\n  "a": 1,\n  "b": \n}');
  assert.equal(bad.ok, false); assert.equal(bad.line, 4); assert.match(bad.message, /value is missing/);
  assert.match(more.tidyJson('{"a":1,}').message, /comma with nothing after/);
  assert.match(more.tidyJson("{'a':1}").message, /double quotes/);
  assert.match(more.tidyJson('[1 2]').message, /comma is missing/);
  assert.match(more.tidyJson('{"a": tru}').message, /isn’t JSON/);
  assert.deepEqual([more.tidyJson('[1,\n2,\n x]').line, more.tidyJson('[1,\n2,\n x]').column], [3, 2]);
  assert.match(more.tidyJson('').message, /stops before/);
});

test('filler text and HTML entities', () => {
  const text = more.filler({ paragraphs: 3, sentences: 4 });
  assert.equal(text.split('\n\n').length, 3);
  assert.ok(text.startsWith('Lorem ipsum dolor sit amet'));
  assert.equal(more.encodeEntities('<a href="x">Tom & Jerry’s</a>'), '&lt;a href=&quot;x&quot;&gt;Tom &amp; Jerry’s&lt;/a&gt;');
  assert.equal(more.encodeEntities('café', { all: true }), 'caf&#233;');
  assert.equal(more.decodeEntities('&lt;b&gt; &amp; &copy; &#233; &#x1F600; &bogus; &#xD800;'), '<b> & © é 😀 &bogus; &#xD800;');
});
