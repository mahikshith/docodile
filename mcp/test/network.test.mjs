// No network by default. A stand-in for fetch is put in place before the
// connector loads, so the test sees every request that would leave this computer.
import test from 'node:test';
import assert from 'node:assert/strict';

const sent = [];
globalThis.fetch = async (url, init) => {
  sent.push({ url: String(url), init });
  return new Response(JSON.stringify({ status: 'ok', message: { type: 'journal-article', title: ['A looked-up article'], author: [{ family: 'Rivera', given: 'Ana' }], 'container-title': ['Journal of Tests'], issued: { 'date-parts': [[2024]] }, DOI: '10.5555/12345678' } }), { status: 200, headers: { 'content-type': 'application/json' } });
};
delete process.env.DOCODILE_ALLOW_LOOKUP;

const { guardedFetch, NetworkRefused } = await import('../lib/network.mjs');
const { Sandbox } = await import('../lib/sandbox.mjs');
const { caller, workspace } = await import('./helpers.mjs');
const { work } = await workspace();
const call = await caller(new Sandbox([work]));

test('with lookup off (the default) nothing is sent, by the tools or anything else', async () => {
  assert.equal(globalThis.fetch, guardedFetch, 'the whole process uses the guard');
  await assert.rejects(call('format_citation', { style: 'apa7', lookup: ['10.5555/12345678'] }), /Online lookup is off/);
  await assert.rejects(fetch('https://api.crossref.org/works/10.5555/12345678'), NetworkRefused);
  await assert.rejects(fetch('https://example.com/'), NetworkRefused);
  await assert.rejects(fetch('file:///etc/passwd'), NetworkRefused);
  // Ordinary work never asks the network.
  await call('convert_file', { path: 'sample.docx', to: 'pdf' });
  await call('format_citation', { style: 'apa7', text: 'Doe, Jane. The Big Book. Penguin, 2019.' });
  assert.deepEqual(sent, []);
});

test('with DOCODILE_ALLOW_LOOKUP=1 only the three lookup hosts may be asked, without cookies or redirects', async () => {
  process.env.DOCODILE_ALLOW_LOOKUP = '1';
  try {
    await assert.rejects(fetch('https://example.com/'), /Only api\.crossref\.org/);
    await assert.rejects(fetch('http://api.crossref.org/works/x'), /Only/);
    await assert.rejects(fetch('https://api.crossref.org.evil.example/works/x'), /Only/);
    await assert.rejects(fetch('https://api.crossref.org:8443/works/x'), /Only/);
    assert.deepEqual(sent, []);
    const got = await call('format_citation', { style: 'apa7', lookup: ['https://doi.org/10.5555/12345678'] });
    assert.equal(sent.length, 1);
    assert.match(sent[0].url, /^https:\/\/api\.crossref\.org\/works\/10\.5555%2F12345678$/);
    assert.equal(sent[0].init.redirect, 'error');
    assert.equal(sent[0].init.credentials, 'omit');
    assert.equal(got.data.looked[0].found, true);
    assert.match(got.data.entries[0].text, /^Rivera, A\. \(2024\)\. A looked-up article\./);
  } finally { delete process.env.DOCODILE_ALLOW_LOOKUP; }
});
