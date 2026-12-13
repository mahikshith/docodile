// DOI and ISBN lookups with a stand-in for fetch: the live services are never reached from the tests.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cleanIsbn, findDoi, whatIsIt, lookupDoi, lookupIsbn, lookupMessage, fromCrossref, searchTitle, resultLine, fromOpenLibrarySearch } from '../dist/cite-lookup.js';
import { CROSSREF, DATACITE, OPENLIBRARY, CROSSREF_SEARCH, OPENLIBRARY_SEARCH } from './fixtures/lookup.mjs';

// Answers like the three services: 200 with JSON, 404 when there is no record (Open Library answers {}).
function stub() {
  const calls = [];
  const fetch = async (url, init) => {
    calls.push({ url, init });
    const u = new URL(url);
    let body = null;
    if (u.host === 'api.crossref.org') body = CROSSREF[decodeURIComponent(u.pathname.slice('/works/'.length))];
    else if (u.host === 'api.datacite.org') body = DATACITE[decodeURIComponent(u.pathname.slice('/dois/'.length)).toLowerCase()];
    else if (u.host === 'openlibrary.org') body = OPENLIBRARY[u.searchParams.get('bibkeys').slice(5)] || {};
    return body ? new Response(JSON.stringify(body), { status: 200 }) : new Response('Resource not found.', { status: 404 });
  };
  return { fetch, calls };
}

test('lookup: what was typed', () => {
  assert.equal(cleanIsbn('978-0-14-044913-6'), '9780140449136');
  assert.equal(cleanIsbn('ISBN 0 19 852663 6'), '0198526636');
  assert.equal(cleanIsbn('ISBN-10: 080442957X'), '080442957X');
  assert.equal(cleanIsbn('978-0-14-044913-7'), '', 'wrong check digit');
  assert.equal(cleanIsbn('12345'), '');
  assert.equal(findDoi('https://doi.org/10.1037/rev0000126'), '10.1037/rev0000126');
  assert.equal(findDoi('doi: 10.1037/rev0000126'), '10.1037/rev0000126');
  assert.equal(findDoi('https://doi-org.ezproxy.uni.edu/10.1037/rev0000126'), '10.1037/rev0000126');
  assert.equal(findDoi('https://www.publisher.example/doi/full/10.1037/rev0000126'), '10.1037/rev0000126');
  assert.equal(findDoi('Smith, J. (2019). A title. Journal, 1, 2.'), '');
  assert.equal(whatIsIt('10.1000/xyz'), 'doi');
  assert.equal(whatIsIt('9780140449136'), 'isbn');
  assert.equal(whatIsIt('hello'), null);
  assert.equal(whatIsIt(null), null);
});

test('lookup: Crossref answers become records; only the DOI goes out', async () => {
  const { fetch, calls } = stub();
  const a = await lookupDoi('https://doi.org/10.1038/nature14539', { fetch });
  assert.equal(a.ok, true); assert.equal(a.source, 'Crossref');
  const r = a.record;
  assert.equal(r.type, 'article-journal'); assert.equal(r.title, 'Deep learning'); assert.equal(r.container, 'Nature');
  assert.deepEqual(r.author.map((p) => p.family), ['LeCun', 'Bengio', 'Hinton', 'da Silva', 'King']);
  assert.equal(r.author[4].suffix, 'Jr.');
  assert.deepEqual(r.issued, { year: 2015, month: 5, day: 27 });
  assert.equal(r.pages, '436-444'); assert.equal(r.doi, '10.1038/nature14539'); assert.equal(r.url, undefined);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://api.crossref.org/works/10.1038%2Fnature14539');
  const init = calls[0].init;
  assert.equal(init.credentials, 'omit'); assert.equal(init.referrerPolicy, 'no-referrer'); assert.equal(init.method, 'GET');
  assert.equal(init.headers, undefined, 'no extra headers');
  assert.ok(!/mailto|email/i.test(calls[0].url));

  const plos = (await lookupDoi('10.1371/journal.pone.0193972', { fetch })).record;
  assert.deepEqual(plos.author, [{ literal: 'Open Science Collaboration' }]); assert.equal(plos.number, 'e0193972'); assert.equal(plos.container, 'PLOS ONE');
  const ch = (await lookupDoi('10.1007/978-3-319-24277-4_9', { fetch })).record;
  assert.equal(ch.type, 'chapter'); assert.equal(ch.container, 'Handbook of Data Science'); assert.equal(ch.editor.length, 2); assert.equal(ch.place, 'Cham');
  const book = (await lookupDoi('10.1093/oso/9780198520115.001.0001', { fetch })).record;
  assert.equal(book.type, 'book'); assert.equal(book.title, 'The selfish gene: 40th anniversary edition'); assert.deepEqual(book.issued, { year: 2016, month: 8 });
  const conf = (await lookupDoi('10.1109/cvpr.2016.90', { fetch })).record;
  assert.equal(conf.type, 'paper-conference'); assert.match(conf.container, /CVPR/);
  const pre = (await lookupDoi('10.1101/2020.03.22.002386', { fetch })).record;
  assert.equal(pre.type, 'preprint'); assert.equal(pre.publisher, 'bioRxiv');
  assert.equal(r.containerShort, 'Nature', 'the short name comes from short-container-title');
  const caps = (await lookupDoi('10.1002/anie.201000001', { fetch })).record;
  assert.equal(caps.title, 'The Role of *in Vitro* Models in Chemistry'); assert.deepEqual(caps.check, ['title']);
});

test('lookup: DataCite after a Crossref 404 (arXiv, Zenodo); nothing anywhere', async () => {
  const { fetch, calls } = stub();
  const ax = await lookupDoi('arXiv DOI 10.48550/arXiv.1706.03762', { fetch });
  assert.equal(ax.ok, false, 'a DOI inside a sentence is not looked up');
  const a = await lookupDoi('10.48550/arXiv.1706.03762', { fetch });
  assert.equal(a.source, 'DataCite');
  assert.equal(a.record.number, 'arXiv:1706.03762'); assert.equal(a.record.type, 'preprint'); assert.equal(a.record.edition, 'Version 7'); assert.equal(a.record.issued.year, 2017);
  assert.deepEqual(calls.map((c) => new URL(c.url).host), ['api.crossref.org', 'api.datacite.org']);
  const z = (await lookupDoi('10.5281/zenodo.1234567', { fetch })).record;
  assert.equal(z.type, 'dataset'); assert.equal(z.author[0].literal, 'Hydrology Data Group'); assert.equal(z.edition, 'Version 1.2');
  const none = await lookupDoi('10.9999/nothing', { fetch });
  assert.deepEqual(none, { ok: false, why: 'not-found' });
  assert.equal(lookupMessage(none, 'doi'), 'No record for that DOI.');
});

test('lookup: Open Library ISBNs', async () => {
  const { fetch, calls } = stub();
  const a = await lookupIsbn('978-0-14-044913-6', { fetch });
  assert.equal(a.ok, true); assert.equal(a.source, 'Open Library');
  assert.equal(a.record.title, 'Crime and Punishment: A novel in six parts');
  assert.equal(a.record.publisher, 'Penguin Books'); assert.equal(a.record.place, 'London'); assert.equal(a.record.issued.year, 2003);
  assert.equal(calls[0].url, 'https://openlibrary.org/api/books?bibkeys=ISBN:9780140449136&jscmd=data&format=json');
  const b = await lookupIsbn('0198526636', { fetch });
  assert.deepEqual(b.record.issued, { year: 1993 }); assert.deepEqual(b.record.check, ['year']);
  assert.deepEqual(await lookupIsbn('9780000000002', { fetch }), { ok: false, why: 'not-found' });
  assert.deepEqual(await lookupIsbn('978-0-14-044913-7', { fetch }), { ok: false, why: 'not-an-isbn' });
  assert.equal(calls.length, 3, 'a bad ISBN is never sent');
});

test('lookup: offline, blocked, timeout, server errors and junk answers; never a second try', async () => {
  let n = 0;
  const count = (f) => async (...a) => { n++; return f(...a); };
  const nav = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', { value: { onLine: false }, configurable: true });
  try { assert.deepEqual(await lookupDoi('10.1000/x', { fetch: count(async () => new Response('{}')) }), { ok: false, why: 'offline' }); }
  finally { if (nav) Object.defineProperty(globalThis, 'navigator', nav); else delete globalThis.navigator; }
  assert.equal(n, 0, 'offline sends nothing');
  assert.equal((await lookupDoi('10.1000/x', { fetch: count(async () => { throw new TypeError('Failed to fetch'); }) })).why, 'blocked');
  assert.equal((await lookupDoi('10.1000/x', { fetch: count((url, init) => new Promise((_, reject) => init.signal.addEventListener('abort', () => reject(new Error('aborted'))))), timeout: 20 })).why, 'timeout');
  assert.equal((await lookupDoi('10.1000/x', { fetch: count(async () => new Response('busy', { status: 503 })) })).why, 'bad-answer');
  assert.equal((await lookupDoi('10.1000/x', { fetch: count(async () => new Response('<html>not json')) })).why, 'bad-answer');
  assert.equal((await lookupDoi('10.1000/x', { fetch: count(async () => new Response('{"status":"ok","message":{}}')) })).why, 'bad-answer');
  assert.equal((await lookupIsbn('9780140449136', { fetch: count(async () => new Response('[1,2]')) })).why, 'bad-answer');
  assert.equal(n, 6, 'one request each');
  assert.equal((await lookupDoi('10.1000/x', { fetch: null })).why, 'blocked');
  for (const why of ['not-found', 'offline', 'timeout', 'blocked', 'bad-answer', 'not-a-doi', 'not-an-isbn', 'whatever']) assert.ok(lookupMessage({ ok: false, why }).length < 110);
  assert.equal(lookupMessage({ ok: true, source: 'Crossref' }), 'Found on Crossref. Check it, then add it.');
  assert.equal(fromCrossref(null).type, 'book');
  assert.equal(fromCrossref({ title: 'x'.repeat(100000), author: 'nonsense' }).author.length, 0);
});

test('lookup: the page allows exactly these three hosts and never unsafe-eval', () => {
  const html = readFileSync(new URL('../dist/index.html', import.meta.url), 'utf8');
  const csp = /Content-Security-Policy"\s+content="([^"]+)"/.exec(html)?.[1] || '';
  assert.match(csp, /connect-src 'self' https:\/\/api\.crossref\.org https:\/\/api\.datacite\.org https:\/\/openlibrary\.org;/);
  assert.ok(!/'unsafe-eval'/.test(csp));
});

test('lookup: search by title sends one request to each host and gives up to five of each', async () => {
  const calls = [];
  const fetch = async (url, init) => {
    calls.push({ url, init });
    const u = new URL(url);
    if (u.host === 'api.crossref.org') return new Response(JSON.stringify(CROSSREF_SEARCH), { status: 200 });
    return new Response(JSON.stringify(OPENLIBRARY_SEARCH), { status: 200 });
  };
  assert.equal(whatIsIt('deep learning nature'), 'title');
  assert.equal(whatIsIt('deep learning'), null);
  const r = await searchTitle('  deep   learning nature ', { fetch });
  assert.equal(r.ok, true);
  assert.deepEqual(calls.map((c) => c.url).sort(), [
    'https://api.crossref.org/works?query.bibliographic=deep%20learning%20nature&rows=5',
    'https://openlibrary.org/search.json?q=deep%20learning%20nature&limit=5&fields=title,subtitle,author_name,first_publish_year,publisher,isbn,key',
  ]);
  for (const c of calls) { assert.equal(c.init.credentials, 'omit'); assert.equal(c.init.referrerPolicy, 'no-referrer'); assert.equal(c.init.headers, undefined); }
  assert.equal(r.articles.length, 5, 'the sixth item is not shown');
  assert.equal(r.books.length, 2, 'a doc with no title is skipped');
  assert.equal(r.articles[0].title, 'Deep learning'); assert.equal(r.articles[0].containerShort, 'Nature');
  assert.equal(r.articles[1].type, 'preprint');
  const b = r.books[0];
  assert.equal(b.type, 'book'); assert.equal(b.title, 'Deep learning: Adaptive computation and machine learning');
  assert.equal(b.author[0].family, 'Goodfellow'); assert.equal(b.publisher, 'MIT Press'); assert.deepEqual(b.issued, { year: 2016 });
  assert.deepEqual(b.check.sort(), ['publisher', 'year']);
  assert.deepEqual(resultLine(b), { title: 'Deep learning: Adaptive computation and machine learning', who: 'Ian Goodfellow and others', year: '2016', where: 'MIT Press' });
  assert.deepEqual(resultLine(r.articles[0]), { title: 'Deep learning', who: 'Yann LeCun and others', year: '2015', where: 'Nature' });
  assert.equal(fromOpenLibrarySearch(null).type, 'book');
});

test('lookup: search when one host fails, both fail, or the text is too short', async () => {
  let n = 0;
  const half = async (url) => { n++; return new URL(url).host === 'openlibrary.org' ? new Response(JSON.stringify(OPENLIBRARY_SEARCH)) : new Response('busy', { status: 503 }); };
  const a = await searchTitle('the selfish gene', { fetch: half });
  assert.equal(a.ok, true); assert.equal(a.partly, 'Crossref'); assert.equal(a.articles.length, 0); assert.equal(a.books.length, 2);
  const none = await searchTitle('the selfish gene', { fetch: async () => { n++; throw new TypeError('Failed'); } });
  assert.equal(none.ok, false); assert.equal(none.why, 'blocked');
  const short = await searchTitle('selfish gene', { fetch: async () => { n++; return new Response('{}'); } });
  assert.deepEqual(short, { ok: false, why: 'too-short', articles: [], books: [] });
  assert.equal(n, 4, 'one request per host per search, none for short text');
  assert.equal(lookupMessage(short, 'title'), 'Type at least three words of the title.');
  const junk = await searchTitle('the selfish gene', { fetch: async () => new Response('{"docs":"x","message":7}') });
  assert.equal(junk.ok, true); assert.equal(junk.articles.length + junk.books.length, 0);
});
