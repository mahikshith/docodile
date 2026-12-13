import test from 'node:test';
import assert from 'node:assert/strict';
import { parseReference, splitReferences, looksLikeReferences, parseReferences } from '../dist/cite-parse.js';
import { importText } from '../dist/cite-import.js';
import { normalize } from '../dist/cite-model.js';
import { reference, STYLES } from '../dist/cite-styles.js';

const rec = (s, o) => parseReference(s, o).record;
const fams = (r) => r.author.map((p) => p.literal || [p.particle, p.family].filter(Boolean).join(' '));

test('APA journal article with non-ASCII names and a DOI', () => {
  const got = parseReference('Müller, K., & Çelik, A. (2019). Rivers under pressure: A field study. Journal of Water Studies, 12(3), 45–67. https://doi.org/10.1234/jws.2019.12');
  assert.equal(got.family, 'apa');
  assert.deepEqual(got.unsure, []);
  const r = got.record;
  assert.deepEqual(fams(r), ['Müller', 'Çelik']);
  assert.equal(r.issued.year, 2019);
  assert.equal(r.title, 'Rivers under pressure: A field study');
  assert.equal(r.container, 'Journal of Water Studies');
  assert.equal(r.volume, '12'); assert.equal(r.issue, '3'); assert.equal(r.pages, '45-67');
  assert.equal(r.doi, '10.1234/jws.2019.12');
  assert.equal(r.type, 'article-journal');
});

test('particles, apostrophes, suffixes and Vietnamese names', () => {
  assert.deepEqual(fams(rec('O’Connor, P., & de la Fuente, M. (2018). Tidal patterns of the western shelf. Marine Notes, 7, 1–19.')), ['O’Connor', 'de la Fuente']);
  assert.deepEqual(fams(rec('van der Geer, J., Hanraads, J. A. J., & Lupton, R. A. (2010). The art of writing a scientific article. Journal of Science Communication, 163(2), 51–59.')), ['van der Geer', 'Hanraads', 'Lupton']);
  const s = rec('Strunk, W., Jr., & White, E. B. (2000). The elements of style (4th ed.). Longman.');
  assert.equal(s.author[0].suffix, 'Jr.'); assert.equal(s.edition, '4th'); assert.equal(s.type, 'book'); assert.equal(s.publisher, 'Longman');
  const n = rec('Nguyễn, T. H. (2021). Small farms and big markets (2nd ed.). Riverbend Press.');
  assert.equal(n.author[0].family, 'Nguyễn'); assert.equal(n.edition, '2nd'); assert.equal(n.title, 'Small farms and big markets');
});

test('MLA: inverted full first name, double quotes, vol. and pp.', () => {
  const got = parseReference('García Márquez, Gabriel. “The Lost Letter.” The Quarterly Review, vol. 41, no. 2, 2015, pp. 88–102.');
  assert.equal(got.family, 'mla');
  const r = got.record;
  assert.equal(r.author[0].family, 'García Márquez'); assert.equal(r.author[0].given, 'Gabriel');
  assert.equal(r.title, 'The Lost Letter'); assert.equal(r.container, 'The Quarterly Review');
  assert.equal(r.volume, '41'); assert.equal(r.issue, '2'); assert.equal(r.pages, '88-102'); assert.equal(r.issued.year, 2015);
});

test('UK forms: single and curly single quotes, edn, pp. with a hyphen, both date orders', () => {
  const h = rec("Brown, A. and Green, B. (2017) 'Soil carbon in upland farms', Land Review, 22(4), pp. 301-320.");
  assert.deepEqual(fams(h), ['Brown', 'Green']); assert.equal(h.title, 'Soil carbon in upland farms'); assert.equal(h.pages, '301-320'); assert.equal(h.container, 'Land Review');
  const e = rec('Smith, J. (2020) Gardens of stone, 3rd edn. London: Harbour Books.');
  assert.equal(e.edition, '3rd'); assert.equal(e.title, 'Gardens of stone'); assert.equal(e.place, 'London'); assert.equal(e.publisher, 'Harbour Books');
  for (const s of ["Lane, K. 'Owls in town.' The Herald, 4 Mar. 2011, p. 3.", 'Lane, K. ‘Owls in town.’ The Herald, Mar. 4, 2011, p. 3.']) {
    const r = rec(s);
    assert.equal(r.title, 'Owls in town'); assert.equal(r.container, 'The Herald');
    assert.deepEqual(r.issued, { year: 2011, month: 3, day: 4 }); assert.equal(r.pages, '3'); assert.equal(r.volume, undefined);
  }
  assert.deepEqual(rec('Lane, K. (2011, March 4). Owls in town. The Herald.').issued, rec('Lane, K. (2011, 4 March). Owls in town. The Herald.').issued);
  assert.equal(rec('Smith, J. (2020). Gardens of stone (Rev. ed.). Harbour Books.').edition, 'Rev.');
});

test('IEEE with a minus sign in the pages and Vancouver', () => {
  const i = parseReference('[3] K. Lee, M. Park, and J. Kim, “Fast sorting on small devices,” IEEE Trans. Comput., vol. 70, no. 5, pp. 812−820, May 2021, doi: 10.1109/TC.2021.1234567.');
  assert.equal(i.family, 'ieee');
  assert.deepEqual(fams(i.record), ['Lee', 'Park', 'Kim']); assert.equal(i.record.pages, '812-820'); assert.equal(i.record.issued.month, 5); assert.equal(i.record.doi, '10.1109/TC.2021.1234567');
  const v = parseReference('4. Adams RJ, Baker T, Clarke S. Sleep and blood pressure in older adults. Lancet. 2016;387(10021):1234-41.');
  assert.equal(v.family, 'vancouver');
  assert.deepEqual(fams(v.record), ['Adams', 'Baker', 'Clarke']); assert.equal(v.record.container, 'Lancet'); assert.equal(v.record.volume, '387'); assert.equal(v.record.issue, '10021'); assert.equal(v.record.issued.year, 2016);
});

test('Chicago author-date book and article, group author, n.d. and web pages', () => {
  const b = parseReference('Hall, Stuart. 1997. Representation: Cultural Representations and Signifying Practices. London: Sage.');
  assert.equal(b.family, 'chicago'); assert.equal(b.record.type, 'book'); assert.equal(b.record.place, 'London'); assert.equal(b.record.issued.year, 1997);
  const a = rec('Okafor, Chidi, and Lena Ross. 2012. "Markets at Dawn." Economic Life 18 (2): 77–95.');
  assert.deepEqual(fams(a), ['Okafor', 'Ross']); assert.equal(a.volume, '18'); assert.equal(a.issue, '2'); assert.equal(a.title, 'Markets at Dawn');
  const w = rec('World Health Organization. (2020). Global report on air quality. https://www.who.int/air');
  assert.equal(w.author[0].literal, 'World Health Organization'); assert.equal(w.url, 'https://www.who.int/air'); assert.equal(w.type, 'webpage');
  const nd = rec('Patel, R. (n.d.). How tides work. Ocean Facts. Retrieved March 3, 2022, from https://oceanfacts.example/tides');
  assert.equal(nd.issued, undefined); assert.deepEqual(nd.accessed, { year: 2022, month: 3, day: 3 }); assert.equal(nd.url, 'https://oceanfacts.example/tides');
  assert.equal(rec('Born, J. (2010a). Sleep to remember. Neuroforum, 16(2), 54–61.').issued.year, 2010);
});

test('unsure fields are named, and HTML italics settle them', () => {
  const plain = parseReference('Doe, J. (2003). Something about stuff and things in places.');
  assert.ok(plain.unsure.includes('type'));
  const html = '<p>Doe, J. (2003). <i>Something about stuff and things in places</i>.</p>';
  const it = parseReference('Doe, J. (2003). Something about stuff and things in places.', { html });
  assert.equal(it.record.type, 'book');
  assert.ok(!it.unsure.includes('type'));
  // Italic journal name read off a pasted list, entry by entry.
  const text = 'Smith, J. (2010). Gardens of the north. Penguin.\nJones, K. (2012). Soil and stone. Journal of Soil, 4(2), 1–9.';
  const pasted = '<p>Smith, J. (2010). <i>Gardens of the north</i>. Penguin.</p><p>Jones, K. (2012). Soil and stone. <i>Journal of Soil</i>, <i>4</i>(2), 1–9.</p>';
  const got = parseReferences(text, { html: pasted });
  assert.equal(got.records[0].type, 'book'); assert.equal(got.records[1].container, 'Journal of Soil');
});

test('splitter: heading, numbers, wrapped lines, page numbers, hyphenated words, broken links and the same-author dash', () => {
  const list = 'References\n\n1. Hall, Stuart. 1997. Representation: Cultural Representations and Signifying\nPractices. London: Sage.\n2. ———. 2001. Encoding and Decoding in the Television Dis-\ncourse. Birmingham: Centre for Cultural Studies.\n\n12\n\n3. Okafor, Chidi, and Lena Ross. 2012. "Markets at Dawn." Economic Life 18 (2): 77–95. https://doi.org/10.5555/\nel.2012.18.2.77';
  const items = splitReferences(list);
  assert.equal(items.length, 3);
  assert.match(items[0].text, /Signifying Practices\. London/);
  assert.match(items[1].text, /Television Discourse\./);
  assert.match(items[2].text, /10\.5555\/el\.2012/);
  for (const it of items) assert.ok(it.start >= 0 && it.end <= list.length && it.end > it.start);
  assert.match(list.slice(items[0].start, items[0].end), /^1\. Hall, Stuart\. 1997\.[^]*Sage\.$/);   // the span covers the entry with its number
  // The dash stands for the authors before it, read on its own.
  assert.equal(parseReference(items[1].text).record.author[0].family, 'Hall');
  assert.equal(parseReference(items[1].text).record.issued.year, 2001);
  const apa = splitReferences('Born, J., & Rasch, B. (2012). Fast. Brain, 5, 3–4.\n———, & Gais, S. (2013). Faster. Brain, 6, 3–4.');
  assert.deepEqual(fams(parseReference(apa[1].text).record), ['Born', 'Gais']);
});

test('looksLikeReferences tells references from prose and from BibTeX', () => {
  assert.equal(looksLikeReferences('Smith, J. (2001). A book. Penguin.\nJones, K. (2003). Another. Faber.'), true);
  assert.equal(looksLikeReferences('Hello there. This is a normal sentence about my weekend.'), false);
  assert.equal(looksLikeReferences(''), false);
  assert.equal(importText('@book{a, title={X}}').kind, 'bibtex');
});

test('parseReferences skips lines that are not references, and says why', () => {
  const got = parseReferences('just a line of words without anything\n\nSmith, J. (2001). A book. Penguin.');
  assert.equal(got.records.length, 1);
  assert.equal(got.skipped.length, 1);
  assert.match(got.skipped[0].why, /doesn’t read as a reference/);
});

test('import keeps check fields; the styles and saves ignore them', () => {
  const got = importText('Doe, J. (2003). Something about stuff and things in places.\nSmith, J. (2001). A book. Penguin.');
  assert.equal(got.kind, 'text');
  assert.equal(got.records.length, 2);
  assert.ok(got.records[0].check.includes('type'));
  assert.equal(got.records[1].check, undefined);
  assert.deepEqual(normalize({ title: 'X', check: ['title', 'bogus', 'title', 5] }).check, ['title']);
  assert.equal(normalize({ title: 'X', check: 'title' }).check, undefined);
  for (const s of STYLES) assert.doesNotThrow(() => reference(got.records[0], s.id));
});

test('bad input never throws', () => {
  for (const v of [null, undefined, '', '   ', 5, {}, [], '\u0000￿\ud800', 'x'.repeat(50000)]) {
    assert.doesNotThrow(() => parseReference(v));
    assert.doesNotThrow(() => splitReferences(v));
    assert.doesNotThrow(() => looksLikeReferences(v));
    assert.doesNotThrow(() => parseReferences(v));
  }
  assert.equal(parseReference(''), null);
  assert.equal(parseReference(null), null);
});

test('adversarial inputs return fast', () => {
  const words = Array.from({ length: 20000 }, (_, i) => 'Word' + String.fromCharCode(65 + i % 26)).join(' ');
  for (const s of ['a, '.repeat(50000), '('.repeat(50000), words, 'A. '.repeat(30000), '“'.repeat(50000), '1–'.repeat(50000), 'Smith, J., '.repeat(20000), '———.\n'.repeat(20000)]) {
    const t = performance.now();
    parseReference(s); splitReferences(s); looksLikeReferences(s); parseReferences(s.slice(0, 200000));
    assert.ok(performance.now() - t < 1000, 'took ' + Math.round(performance.now() - t) + ' ms on ' + JSON.stringify(s.slice(0, 12)));
  }
  const t = performance.now();
  parseReferences('x', { html: '<i>'.repeat(200000) });
  assert.ok(performance.now() - t < 1000);
});

test('speed: 3,000 references parse in well under a second each batch', () => {
  const lines = [];
  for (let i = 0; i < 3000; i++) lines.push(`Author${i % 97}, A. B., & Other${i % 31}, C. (${1990 + i % 30}). A study of thing number ${i}. Journal of Things, ${i % 50 + 1}(${i % 4 + 1}), ${i}–${i + 9}. https://doi.org/10.1000/t${i}`);
  const t = performance.now();
  for (const l of lines) parseReference(l);
  assert.ok(performance.now() - t < 1500, 'took ' + Math.round(performance.now() - t) + ' ms');
});

// ---------- Shapes from around the world ----------

test('DIN 1505 with capitals and semicolons, German labels and editions', () => {
  const a = rec('MÜLLER, Hans ; SCHMIDT, Eva ; WEBER, Karl: Flüsse im Wandel. Berlin : Springer, 2019');
  assert.deepEqual(fams(a), ['MÜLLER', 'SCHMIDT', 'WEBER']);
  assert.equal(a.title, 'Flüsse im Wandel'); assert.equal(a.place, 'Berlin'); assert.equal(a.publisher, 'Springer'); assert.equal(a.issued.year, 2019);
  const j = rec('MÜLLER, Hans; SCHMIDT, Eva: Flüsse im Wandel. In: Zeitschrift für Hydrologie 12 (2019), Nr. 3, S. 45–67');
  assert.equal(j.type, 'article-journal'); assert.equal(j.container, 'Zeitschrift für Hydrologie');
  assert.equal(j.volume, '12'); assert.equal(j.issue, '3'); assert.equal(j.pages, '45-67');
  const b = rec('Meier, K. 2005. Handbuch der Statistik. 3. Aufl. Berlin: Springer.');
  assert.equal(b.edition, '3'); assert.equal(b.publisher, 'Springer'); assert.equal(b.title, 'Handbuch der Statistik');
});

test('GB/T 7714 with Chinese names and type marks', () => {
  const r = rec('王晓明, 李华. 城市河流治理研究[J]. 水利学报, 2018, 49(3): 12-20.');
  assert.deepEqual(r.author, [{ literal: '王晓明' }, { literal: '李华' }]);
  assert.equal(r.type, 'article-journal'); assert.equal(r.title, '城市河流治理研究'); assert.equal(r.container, '水利学报');
  assert.equal(r.volume, '49'); assert.equal(r.issue, '3'); assert.equal(r.pages, '12-20'); assert.equal(r.issued.year, 2018);
});

test('OSCOLA journal articles and books', () => {
  const a = rec('Paul Craig, ‘Theory, “Pure Theory” and Values in Public Law’ [2005] PL 440');
  assert.deepEqual(fams(a), ['Craig']); assert.equal(a.container, 'PL'); assert.equal(a.issued.year, 2005); assert.equal(a.pages, '440');
  const b = rec('Timothy Endicott, Administrative Law (4th edn, OUP 2018)');
  assert.equal(b.type, 'book'); assert.equal(b.edition, '4th'); assert.equal(b.publisher, 'OUP'); assert.equal(b.issued.year, 2018);
});

test('Vancouver books, Scholar’s lower-case publishers, one-word authors', () => {
  const v = rec('Kahneman D. Thinking, fast and slow. New York: Farrar, Straus and Giroux; 2011.');
  assert.deepEqual(fams(v), ['Kahneman']); assert.equal(v.title, 'Thinking, fast and slow'); assert.equal(v.place, 'New York'); assert.equal(v.publisher, 'Farrar, Straus and Giroux');
  const s = rec('Smith, J. (2013). Learning in context: Evidence from the social sciences. routledge, 2013');
  assert.equal(s.type, 'book'); assert.equal(s.publisher, 'routledge');
  const one = rec('Aristotle. (2009). Nicomachean ethics (W. D. Ross, Trans.). Oxford University Press.');
  assert.deepEqual(one.author, [{ literal: 'Aristotle' }]); assert.equal(one.title, 'Nicomachean ethics'); assert.equal(one.publisher, 'Oxford University Press');
});

test('a law bibliography splits at each case name', () => {
  const items = splitReferences('Collins H, The Law of Contract (4th edn, OUP 2003)\nSmith v Jones [2005] UKHL 4\nR (Miller) v Secretary of State for Exiting the European Union [2017] UKSC 5\n');
  assert.equal(items.length, 3);
  assert.match(items[2].text, /^R \(Miller\)/);
});

test('the reader stays fast on hostile input', () => {
  const t0 = performance.now();
  for (const s of ['MÜLLER, '.repeat(3000) + ':', '王'.repeat(20000) + '[J].', '[2005] '.repeat(5000) + 'PL 440', '(' + '4th edn, '.repeat(4000), 'A v B '.repeat(5000) + '[2005]', 'Smith v '.repeat(5000), 'c2006 '.repeat(5000), '3. Aufl. '.repeat(5000)]) parseReference(s);
  splitReferences(('Smith v Jones [2005] UKHL 4\n').repeat(3000));
  assert.ok(performance.now() - t0 < 3000, 'took ' + Math.round(performance.now() - t0) + ' ms');
});
