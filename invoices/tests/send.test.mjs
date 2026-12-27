import test from 'node:test';
import assert from 'node:assert/strict';
import { addressesIn, mailUrl, mailerFor, contactsOf, invoiceWords } from '../dist/send.js';
import { mime } from '../dist/gmail.js';
import { emptyInvoice, emptyLine, normalize } from '../dist/invoice-model.js';

const people = [{ name: 'Pine, Oak & Co', email: 'pay@pine.example' }, { name: 'Zoë', email: 'zoe@x.example, desk@x.example' }];
test('addresses: typed, named, several, and what is neither', () => {
  assert.deepEqual(addressesIn(' a@b.co ', people), { to: 'a@b.co', bad: '' });
  assert.equal(addressesIn('pine, oak & co', people).to, 'pay@pine.example');
  assert.equal(addressesIn('zoë; Ann <ann@x.example>, ann@x.example', [{ name: 'Zoë', email: 'z@x.example' }]).to, 'z@x.example,ann@x.example');
  assert.equal(addressesIn('Zoë', people).to, 'zoe@x.example,desk@x.example');
  assert.deepEqual(addressesIn('', people), { to: '', bad: '' });
  for (const bad of ['Ann', 'a@b', 'a@@b.co', 'a b@c.de', 'a@b.co\nBcc x', '@b.co', 'a@b.']) assert.ok(addressesIn(bad, people).bad, bad);
});
test('links keep every sign of the message and nothing slips into other fields', () => {
  const mail = { to: 'a+b@x.co,c@x.co', subject: '50% & more #1 ?bcc=x', body: 'Hé €5 + tip\n\n&cc=y' };
  for (const [via, s, b] of [['gmail', 'su', 'body'], ['outlook', 'subject', 'body'], ['office', 'subject', 'body'], ['app', 'subject', 'body']]) {
    const u = new URL(mailUrl(via, mail)), q = u.searchParams;
    assert.equal(q.get(s), mail.subject); assert.equal(q.get(b), mail.body.replace(/\n/g, '\r\n')); assert.equal(q.get('bcc'), null); assert.equal(q.get('cc'), null);
    assert.equal(via === 'app' ? decodeURIComponent(u.pathname) : q.get('to'), mail.to);
  }
  assert.match(mailUrl('constructor', mail), /^mailto:/);
});
test('the mail service: the last one used, else a guess', () => {
  assert.equal(mailerFor({ mailer: 'office' }, 'a@gmail.com'), 'office'); assert.equal(mailerFor({ mailer: 'toString' }, 'a@hotmail.co.uk'), 'outlook'); assert.equal(mailerFor(null, 'a@gmail.com', true), 'gmail'); assert.equal(mailerFor(null, '', true), 'app');
});
test('contacts come from saved customers first, then from invoices', () => {
  const doc = (name, email, changed) => ({ changed, invoice: { to: { name, email } } });
  assert.deepEqual(contactsOf({ clients: new Map([[1, { name: 'B', email: 'b@saved.co' }], [2, { name: 'C', email: '' }]]), docs: new Map([[1, doc('b', 'b@old.co', 1)], [2, doc('C', 'c@old.co', 1)], [3, doc('C', 'c@new.co', 2)]]) }), [{ name: 'B', email: 'b@saved.co' }, { name: 'C', email: 'c@new.co' }]);
});
test('the words fit the paper', () => {
  const base = emptyInvoice(new Date(2026, 4, 1)), make = (more) => invoiceWords(normalize({ ...base, number: '7', currency: 'USD', to: { ...base.to, name: 'Pine' }, from: { ...base.from, name: 'Oak' }, lines: [{ ...emptyLine(), description: 'Work', quantity: 1, rate: 120 }], ...more }));
  assert.equal(make({}).subject, 'Invoice 7 from Oak'); assert.match(make({}).body, /^Hello Pine,\n\nPlease find attached invoice 7 for \$120\.00, due /);
  assert.match(make({ kind: 'quote' }).body, /good until/); assert.ok(!/due|good until/.test(make({ kind: 'receipt' }).body)); assert.ok(!/\$/.test(make({ kind: 'delivery' }).body));
  assert.equal(make({ number: '', from: base.from, to: base.to }).body.split('\n')[0], 'Hello,');
});
test('the mail service with Gmail connected: offered first to people who use Gmail, never forced on others', () => {
  assert.equal(mailerFor({}, 'a@gmail.com', false, true), 'send'); assert.equal(mailerFor({ mailer: 'gmail' }, 'a@gmail.com', false, true), 'gmail'); assert.equal(mailerFor({ mailer: 'send' }, '', false, false), 'gmail'); assert.equal(mailerFor({}, 'a@hotmail.com', false, true), 'outlook'); assert.equal(mailerFor({ mailer: 'send' }, '', true, true), 'send');
});
test('the message: plain lines, whole letters, and nobody can add a heading', () => {
  const decode = (s) => s.replace(/\r\n /g, ' ').replace(/\?=\s+=\?/g, '?==?').replace(/=\?UTF-8\?B\?([^?]*)\?=/g, (_, b) => Buffer.from(b, 'base64').toString('utf8'));
  const pdf = Uint8Array.from({ length: 70000 }, (_, i) => i * 7 % 256), subject = 'Rechnung für Zoë 🙂 '.repeat(8).trim();
  const raw = mime({ from: 'me@oak.co', name: 'Oak "The" Löwe', to: 'a@x.co,b@x.co', subject, body: 'Hé €5\n\nBye' }, { name: 'Invoice é "7".pdf', data: pdf }, 'EDGE');
  assert.ok(raw.split('\r\n').every((l) => l.length <= 100 && !/[\r\n]/.test(l) && /^[\x20-\x7e]*$/.test(l)));
  const [head, , text, file] = [raw.slice(0, raw.indexOf('\r\n\r\n')), ...raw.split('--EDGE')];
  assert.equal(decode(head.match(/Subject: ([\s\S]*?)\r\nMIME/)[1]), subject); assert.match(decode(head), /^From: Oak "The" Löwe <me@oak\.co>/); assert.match(head, /To: a@x\.co,\r\n b@x\.co/);
  assert.equal(Buffer.from(text.split('\r\n\r\n')[1], 'base64').toString('utf8'), 'Hé €5\r\n\r\nBye'); assert.deepEqual(new Uint8Array(Buffer.from(file.split('\r\n\r\n')[1], 'base64')), pdf); assert.match(file, /filename="Invoice _ _7_\.pdf"/); assert.ok(file.includes("UTF-8''Invoice%20%C3%A9%20%227%22.pdf"));
  const bad = mime({ from: 'me@oak.co\r\nBcc: x@y.co', name: 'A\r\nBcc: z@y.co', to: 'a@x.co\r\nBcc: q@y.co', subject: 'Hi\r\nBcc: x@y.co\r\n\r\nbody', body: 'x' }); assert.ok(!/^Bcc/m.test(bad));
});
