// Reading a citation out of a PDF (its metadata, its details, a DOI on the
// page, the first page's layout) and out of a saved web page.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as libs from './helpers/node-libs.mjs';
import { toPdf } from '../dist/pdf-write.js';
import { citeFromPdf, citeFromHtml, readXmp, namesLine, journalLine, idsIn, idsInName } from '../dist/cite-pdf.js';

const paper = (extra = []) => ({ blocks: [
  { t: 'p', runs: [{ text: 'Journal of Testing Studies 12 (2019) 101–118', size: 8 }] },
  { t: 'h', level: 1, runs: [{ text: 'Reading citations from the first page of a scholarly article' }] },
  { t: 'p', runs: [{ text: 'Maria García' }, { text: '1', sup: true }, { text: ', John A. Smith' }, { text: '2', sup: true }, { text: ' and Wei Zhang' }] },
  { t: 'p', runs: [{ text: '1 Department of Physics, University of Somewhere, Spain', size: 8 }] },
  { t: 'p', runs: [{ text: 'Abstract', b: true }] },
  { t: 'p', runs: [{ text: 'We read the first page of a paper and find its parts. '.repeat(20) }] },
  ...extra,
] });

async function withDetails(bytes, { title, author, subject, xmp, created } = {}) {
  const { PDFDocument, PDFName } = await libs.pdfLib();
  const pdf = await PDFDocument.load(bytes, { updateMetadata: false });
  if (title !== undefined) pdf.setTitle(title);
  if (author !== undefined) pdf.setAuthor(author);
  if (subject !== undefined) pdf.setSubject(subject);
  if (created) pdf.setCreationDate(created);
  if (xmp) {
    const stream = pdf.context.stream(new TextEncoder().encode(xmp), { Type: 'Metadata', Subtype: 'XML' });
    pdf.catalog.set(PDFName.of('Metadata'), pdf.context.register(stream));
  }
  return pdf.save();
}
const XMP = `<?xpacket begin="" id="W5M0MpCehiHzreSzNTczkc9d"?><x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">
<rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:prism="http://prismstandard.org/namespaces/basic/2.0/" prism:volume="521" prism:doi="10.1038/nature14539">
<dc:title><rdf:Alt><rdf:li xml:lang="x-default">Deep learning</rdf:li></rdf:Alt></dc:title>
<dc:creator><rdf:Seq><rdf:li>Yann LeCun</rdf:li><rdf:li>Yoshua Bengio</rdf:li><rdf:li>Geoffrey Hinton</rdf:li></rdf:Seq></dc:creator>
<prism:publicationName>Nature</prism:publicationName><prism:number>7553</prism:number><prism:startingPage>436</prism:startingPage><prism:endingPage>444</prism:endingPage><prism:coverDate>2015-05-28</prism:coverDate>
</rdf:Description></rdf:RDF></x:xmpmeta><?xpacket end="w"?>`;

test('cite-pdf: the first page alone gives title, authors, journal line and DOI, all marked to check', async () => {
  const bytes = await toPdf(paper([{ t: 'p', runs: [{ text: 'https://doi.org/10.1016/j.test.2019.01.002' }] }]), libs);
  const got = await citeFromPdf(bytes, libs);
  const r = got.record;
  assert.equal(r.title, 'Reading citations from the first page of a scholarly article');
  assert.deepEqual(r.author.map((p) => p.family), ['García', 'Smith', 'Zhang']);
  assert.equal(r.author[1].given, 'John A.');
  assert.equal(r.type, 'article-journal');
  assert.equal(r.container, 'Journal of Testing Studies');
  assert.equal(r.volume, '12');
  assert.equal(r.pages, '101-118');
  assert.equal(r.issued.year, 2019);
  assert.equal(r.doi, '10.1016/j.test.2019.01.002');
  for (const f of ['title', 'author', 'container', 'year']) assert.ok(got.unsure.includes(f), f + ' is a guess');
  assert.ok(!got.unsure.includes('doi'), 'a DOI printed on page one is not a guess');
  assert.deepEqual(got.how, ['doi-in-text', 'page']);
});

test('cite-pdf: XMP metadata wins and is not marked', async () => {
  const bytes = await withDetails(await toPdf(paper(), libs), { xmp: XMP, title: 'Microsoft Word - nature14539.docx', author: 'Administrator' });
  const got = await citeFromPdf(bytes, libs);
  const r = got.record;
  assert.equal(r.title, 'Deep learning');
  assert.deepEqual(r.author.map((p) => p.family), ['LeCun', 'Bengio', 'Hinton']);
  assert.equal(r.container, 'Nature');
  assert.equal(r.volume, '521');
  assert.equal(r.issue, '7553');
  assert.equal(r.pages, '436-444');
  assert.deepEqual(r.issued, { year: 2015, month: 5, day: 28 });
  assert.equal(r.doi, '10.1038/nature14539');
  assert.ok(got.how.includes('metadata'));
  assert.ok(!got.unsure.includes('author') && !got.unsure.includes('container'));
});

test('cite-pdf: junk in the document details is thrown out, good details are kept', async () => {
  const base = await toPdf({ blocks: [{ t: 'p', runs: [{ text: 'Some body text without a big title on it at all, just one size. '.repeat(10) }] }] }, libs);
  for (const [title, author] of [['Microsoft Word - draft3.docx', 'jsmith'], ['untitled', 'Administrator'], ['ms12345.dvi', 'HP'], ['Layout 1', 'Windows User'], ['S0140-6736(20)30183-5', 'Elsevier']]) {
    const got = await citeFromPdf(await withDetails(base, { title, author }), libs);
    assert.equal(got.record, null, title + ' / ' + author + ' should give nothing');
  }
  const good = await citeFromPdf(await withDetails(base, { title: 'A study of tidal pools', author: 'Smith, Jane; Doe, John', subject: 'Marine Biology Letters, 4 (2020) 1-9. doi:10.5555/mbl.2020.4' }), libs);
  assert.equal(good.record.title, 'A study of tidal pools');
  assert.deepEqual(good.record.author.map((p) => p.family), ['Smith', 'Doe']);
  assert.equal(good.record.doi, '10.5555/mbl.2020.4');
  assert.equal(good.record.container, 'Marine Biology Letters');
  assert.ok(good.unsure.includes('container'));
});

test('cite-pdf: a details title that clashes with the page title loses; a creation date is only a guess', async () => {
  const bytes = await withDetails(await toPdf(paper(), libs), { title: 'Running head: CITATIONS', created: new Date('2021-03-04T00:00:00Z') });
  const got = await citeFromPdf(bytes, libs);
  assert.equal(got.record.title, 'Reading citations from the first page of a scholarly article');
  assert.equal(got.record.issued.year, 2019, 'the journal line beats the creation date');
  const plain = await withDetails(await toPdf({ blocks: [{ t: 'h', level: 1, runs: [{ text: 'Notes on a quiet river' }] }, { t: 'p', runs: [{ text: 'Body text here. '.repeat(30) }] }] }, libs), { created: new Date('2021-03-04T00:00:00Z') });
  const g2 = await citeFromPdf(plain, libs);
  assert.equal(g2.record.title, 'Notes on a quiet river');
  assert.equal(g2.record.issued.year, 2021);
  assert.ok(g2.unsure.includes('year') && g2.unsure.includes('type'));
});

test('cite-pdf: arXiv id on the page or in the file name; DOI in the file name', async () => {
  const bytes = await toPdf({ blocks: [{ t: 'h', level: 1, runs: [{ text: 'Attention Is All You Need' }] }, { t: 'p', runs: [{ text: 'Ashish Vaswani, Noam Shazeer and Niki Parmar' }] }, { t: 'p', runs: [{ text: 'arXiv:1706.03762v5 [cs.CL] 6 Dec 2017' }] }, { t: 'p', runs: [{ text: 'Body. '.repeat(80) }] }] }, libs);
  const got = await citeFromPdf(bytes, libs);
  assert.equal(got.record.type, 'report');
  assert.equal(got.record.genre, 'Preprint');
  assert.equal(got.record.number, 'arXiv:1706.03762');
  assert.equal(got.record.doi, '10.48550/arXiv.1706.03762');
  assert.equal(got.record.issued.year, 2017);
  assert.deepEqual(got.record.author.map((p) => p.family), ['Vaswani', 'Shazeer', 'Parmar']);
  assert.deepEqual(idsInName('1706.03762v5.pdf'), { arxiv: '1706.03762' });
  assert.deepEqual(idsInName('/downloads/10.1038_nature14539.pdf'), { doi: '10.1038/nature14539' });
  assert.deepEqual(idsInName('report-2020.pdf'), {});
  const named = await citeFromPdf(await toPdf({ blocks: [{ t: 'p', runs: [{ text: 'Plain text only. '.repeat(20) }] }] }, libs), libs, { name: '10.1038_nature14539.pdf' });
  assert.equal(named.record.doi, '10.1038/nature14539');
  assert.ok(named.how.includes('doi-in-name'));
});

test('cite-pdf: an empty, broken or text-free PDF never throws', async () => {
  const { PDFDocument } = await libs.pdfLib();
  const blank = await PDFDocument.create({ updateMetadata: false }); blank.addPage();
  const blankBytes = await blank.save();
  const got = await citeFromPdf(blankBytes, libs);
  assert.equal(got.record, null);
  assert.ok(got.how.includes('no-text'));
  const scanned = await citeFromPdf(await withDetails(blankBytes, { title: 'Annual report of the harbour board', author: 'Jane Doe' }), libs);
  assert.equal(scanned.record.title, 'Annual report of the harbour board');
  assert.ok(scanned.how.includes('no-text') && scanned.how.includes('details'));
  for (const bad of [new Uint8Array(), new TextEncoder().encode('%PDF-1.4 nonsense'), null, 'text', { arrayBuffer: () => { throw new Error('x'); } }]) {
    const r = await citeFromPdf(bad, libs);
    assert.equal(r.record, null);
  }
});

test('cite-pdf: the small readers', () => {
  assert.deepEqual(readXmp(XMP).authors, ['Yann LeCun', 'Yoshua Bengio', 'Geoffrey Hinton']);
  assert.equal(readXmp('<x:xmpmeta><dc:identifier>doi:10.1000/xyz.1</dc:identifier></x:xmpmeta>').doi, '10.1000/xyz.1');
  assert.deepEqual(readXmp('nothing here'), {});
  assert.deepEqual(namesLine('Yann LeCun1, Yoshua Bengio2,3 & Geoffrey Hinton4').map((p) => p.family), ['LeCun', 'Bengio', 'Hinton']);
  assert.deepEqual(namesLine('JOHN SMITH AND JANE DOE').map((p) => p.family), ['Smith', 'Doe']);
  assert.deepEqual(namesLine('by Ludwig van Beethoven').map((p) => p.family), ['Beethoven']);
  assert.equal(namesLine('Department of Physics, University of Oxford'), null);
  assert.equal(namesLine('We study the effect of rain'), null);
  assert.deepEqual(journalLine('Journal of Testing Studies 12 (2019) 101–118'), { container: 'Journal of Testing Studies', volume: '12', year: 2019, pages: '101-118' });
  assert.deepEqual(journalLine('Annals of Botany, Vol. 7, No. 3, pp. 22-31, 2004'), { container: 'Annals of Botany', volume: '7', issue: '3', year: 2004, pages: '22-31' });
  assert.equal(journalLine('Received 4 May 2019; accepted 2 June 2019'), null);
  assert.deepEqual(idsIn('see doi: 10.1000/abc.12.'), { doi: '10.1000/abc.12' });
});

test('cite-pdf: hostile text stays fast', async () => {
  const t0 = performance.now();
  namesLine('A '.repeat(5000));
  journalLine('Journal '.repeat(5000) + '1');
  idsIn('10.'.repeat(50000) + 'arXiv:' + '1'.repeat(10000));
  idsInName('10.1000_' + '_'.repeat(5000));
  readXmp('<x:xmpmeta>' + '<rdf:li>'.repeat(20000) + '<dc:title ' + 'a="'.repeat(5000));
  citeFromHtml('<meta '.repeat(20000) + '<title>' + 'x | '.repeat(5000));
  citeFromHtml('<meta name="citation_title" content="' + '&amp;'.repeat(50000));
  assert.ok(performance.now() - t0 < 2000, 'took ' + Math.round(performance.now() - t0) + ' ms');
});

// ---------- Saved web pages ----------

test('cite-html: Highwire citation tags make a journal article', () => {
  const html = `<!doctype html><html><head><title>Deep learning | Nature</title>
<meta name="citation_title" content="Deep learning"><meta name="citation_author" content="LeCun, Yann"><meta name="citation_author" content="Bengio, Yoshua">
<meta name="citation_author" content="Hinton, Geoffrey"><meta name="citation_journal_title" content="Nature"><meta name="citation_volume" content="521">
<meta name="citation_issue" content="7553"><meta name="citation_firstpage" content="436"><meta name="citation_lastpage" content="444">
<meta name="citation_publication_date" content="2015/05/28"><meta name="citation_doi" content="doi:10.1038/nature14539"><meta name="citation_publisher" content="Nature Publishing Group">
<link rel="canonical" href="https://www.nature.com/articles/nature14539"></head><body></body></html>`;
  const { record: r, unsure, how } = citeFromHtml(html);
  assert.equal(r.type, 'article-journal');
  assert.equal(r.title, 'Deep learning');
  assert.deepEqual(r.author.map((p) => p.given + ' ' + p.family), ['Yann LeCun', 'Yoshua Bengio', 'Geoffrey Hinton']);
  assert.equal(r.container, 'Nature');
  assert.equal(r.pages, '436-444');
  assert.deepEqual(r.issued, { year: 2015, month: 5, day: 28 });
  assert.equal(r.doi, '10.1038/nature14539');
  assert.equal(r.publisher, undefined);
  assert.deepEqual(unsure, []);
  assert.deepEqual(how, ['citation-tags']);
});

test('cite-html: JSON-LD news article, Open Graph and a bare <title>', () => {
  const news = `<html><head><meta property="og:site_name" content="The Daily Example"><meta property="og:title" content="Rain falls &amp; floods">
<script type="application/ld+json">{"@context":"https://schema.org","@graph":[{"@type":"WebPage","name":"x"},{"@type":"NewsArticle","headline":"Rain falls &amp; floods the town","datePublished":"2023-11-02T08:00:00Z","author":[{"@type":"Person","name":"Ana Souza"}],"publisher":{"@type":"Organization","name":"Example Media"}}]}</script>
<link rel="canonical" href="https://example.com/news/rain"></head></html>`;
  const n = citeFromHtml(news).record;
  assert.equal(n.type, 'article-newspaper');
  assert.equal(n.title, 'Rain falls &amp; floods the town'.replace('&amp;', '&'));
  assert.deepEqual(n.author, [{ family: 'Souza', given: 'Ana' }]);
  assert.equal(n.container, 'The Daily Example');
  assert.deepEqual(n.issued, { year: 2023, month: 11, day: 2 });
  assert.equal(n.url, 'https://example.com/news/rain');
  const og = citeFromHtml('<meta property="og:title" content="How to plant garlic"><meta property="og:site_name" content="Garden Notes"><meta property="og:url" content="https://garden.example/garlic">');
  assert.equal(og.record.type, 'webpage');
  assert.equal(og.record.title, 'How to plant garlic');
  assert.equal(og.record.container, 'Garden Notes');
  assert.ok(og.unsure.includes('title') && og.unsure.includes('year'));
  const bare = citeFromHtml("<html><head><title>Why the sky is blue - Physics Corner</title></head><body>…</body></html>");
  assert.equal(bare.record.title, 'Why the sky is blue');
  assert.equal(bare.record.container, 'Physics Corner');
  assert.deepEqual(bare.how, ['title-tag']);
  assert.equal(citeFromHtml('<p>no head at all</p>').record, null);
  assert.equal(citeFromHtml('').record, null);
  assert.equal(citeFromHtml('<script type="application/ld+json">{broken</script>').record, null);
});

test('cite-html: Dublin Core and conference tags', () => {
  const dc = citeFromHtml('<meta name="DC.title" content="Field notes"><meta name="DC.creator" content="Okafor, Chidi"><meta name="DC.date" content="2012"><meta name="DC.identifier" content="https://doi.org/10.5281/zenodo.1234567"><meta name="DC.publisher" content="Zenodo">');
  assert.equal(dc.record.title, 'Field notes');
  assert.equal(dc.record.author[0].family, 'Okafor');
  assert.equal(dc.record.doi, '10.5281/zenodo.1234567');
  assert.equal(dc.record.publisher, 'Zenodo');
  assert.ok(dc.how.includes('dublin-core'));
  const conf = citeFromHtml('<meta name="citation_title" content="Deep residual learning"><meta name="citation_author" content="Kaiming He"><meta name="citation_conference_title" content="CVPR 2016"><meta name="citation_date" content="2016">');
  assert.equal(conf.record.type, 'paper-conference');
  assert.equal(conf.record.container, 'CVPR 2016');
});
