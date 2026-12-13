// The citation generator: names, capitals, pages and DOIs; the six styles
// against examples from the style guides; sorting and a/b letters; BibTeX,
// RIS and CSL-JSON in and out; the store; and the Word, PDF and HTML lists
// with a hanging indent.
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseName, splitNames, initials, sentenceCase, loweredWords, protectWord, titleCase, formatPages, cleanDoi, doiUrl, cleanUrl, editionText, normalize, arrange, sortKey, findDuplicates, emptyRecord, parseDate } from '../dist/cite-model.js';
import { reference, inText, chicagoNotes, listTitle, plainText, formatList, listDocument, listText, listHtml, missing, fieldsFor, sentenceCased, STYLE_IDS } from '../dist/cite-styles.js';
import { fromBibtex, fromRis, fromCslJson, toBibtex, toRis, toCslJson, detect, importText, delatex, demarkup, plainUrl, bibKeys, fromEndnote, fromNbib, medlinePages } from '../dist/cite-import.js';
import { STORE_KEY, parseStore, loadStore, saveStore, emptyStore } from '../dist/cite-store.js';
import { toDocx } from '../dist/docx-write.js';
import { toHtmlBody } from '../dist/conv-doc.js';
import { toPdf } from '../dist/pdf-write.js';
import { readZip, unpack } from '../dist/office-zip.js';
import * as libs from './helpers/node-libs.mjs';
import { pdfPages } from './helpers/pdf-pages.mjs';

const rec = (o) => normalize(o);
// Italics written as *...* so expected strings read like the style guides.
// The expected strings are typed with straight quotes; the entries print curly ones (tested on their own below).
const straight = (t) => t.replace(/[“”]/g, '"').replace(/[‘’]/g, "'");
const show = (runs) => runs.map((r) => r.italic ? '*' + straight(r.text) + '*' : straight(r.text)).join('');
const ref = (r, style, context) => show(reference(r, style, context));
const cite = (r, style, opts) => show(inText(r, style, opts));
const people = (n) => Array.from({ length: n }, (_, i) => ({ family: 'Author' + String.fromCharCode(65 + (i % 26)) + (i >= 26 ? i : ''), given: 'Ann' }));

// ---------- The style guides' own examples ----------
const grady = rec({ type: 'article-journal', author: ['Grady, Jessica Stoltzfus', 'Her, Malina', 'Moreno, Geena', 'Perez, Catherine', 'Yelinek, Jillian'], title: 'Emotions in Storybooks: A Comparison of Storybooks That Represent Ethnic and Racial Groups in the {United States}', container: 'Psychology of Popular Media Culture', volume: '8', issue: '3', pages: '207-217', issued: { year: 2019 }, doi: 'https://doi.org/10.1037/ppm0000185' });
const jackson = rec({ type: 'book', author: ['Jackson, Lynne M.'], title: 'The Psychology of Prejudice: From Attitudes to Social Action', edition: '2', publisher: 'American Psychological Association', place: 'Washington, DC', issued: { year: 2019 }, doi: 'doi:10.1037/0000168-000' });
const dillard = rec({ type: 'chapter', author: ['Dillard, James Price'], title: 'Currents in the study of persuasion', editor: ['Oliver, Mary Beth', 'Raney, Arthur A.', 'Bryant, Jennings'], container: 'Media Effects: Advances in Theory and Research', edition: '4th', pages: '115–129', publisher: 'Routledge', place: 'New York', issued: { year: 2020 } });
const who = rec({ type: 'webpage', author: [{ literal: 'World Health Organization' }], title: 'The top 10 causes of death', container: 'World Health Organization', issued: { year: 2018, month: 5, day: 24 }, url: 'https://www.who.int/news-room/fact-sheets/detail/the-top-10-causes-of-death' });
const gleick = rec({ type: 'book', author: ['Gleick, James'], title: 'Chaos: making a new science', publisher: 'Penguin', issued: { year: 1987 } });
const gill = rec({ type: 'book', author: ['Gillespie, Paula', 'Neal Lerner'], title: 'The Allyn and Bacon Guide to Peer Tutoring', publisher: 'Allyn and Bacon', issued: { year: 2000 } });
const bagchi = rec({ type: 'article-journal', author: ['Bagchi, Alaknanda'], title: "Conflicting Nationalisms: The Voice of the Subaltern in Mahasweta Devi's *Bashai Tudu*", container: "Tulsa Studies in Women's Literature", volume: '15', issue: '1', issued: { year: 1996 }, pages: '41-50' });
const lundman = rec({ type: 'webpage', author: ['Lundman, Susan'], title: 'How to Make Vegetarian Chili', container: 'eHow', url: 'https://www.ehow.com/how_10727_make-vegetarian-chili.html', accessed: { year: 2015, month: 7, day: 6 } });
const zadie = rec({ type: 'book', author: ['Zadie Smith'], title: 'Swing Time', place: 'New York', publisher: 'Penguin Press', issued: { year: 2016 } });
const satterfield = rec({ type: 'article-journal', author: ['Satterfield, Susan'], title: 'Livy and the *Pax Deum*', container: 'Classical Philology', volume: '111', issue: '2', issued: { year: 2016, month: 4 }, pages: '165-176' });
const pears = rec({ type: 'book', author: ['Pears, Richard', 'Shields, Graham'], title: 'Cite Them Right: The Essential Referencing Guide', edition: '11th', place: 'London', publisher: 'Red Globe Press', issued: { year: 2019 } });
const klaus = rec({ type: 'book', author: ['B. Klaus', 'P. Horn'], title: 'Robot vision', place: 'Cambridge, MA, USA', publisher: 'MIT Press', issued: { year: 1986 } });
const duncombe = rec({ type: 'article-journal', author: ['J. U. Duncombe'], title: 'Infrared navigation—Part I: An assessment of feasibility', container: 'IEEE Trans. Electron Devices', volume: 'ED-11', issue: '1', pages: '34-39', issued: { year: 1959, month: 1 } });

test('APA 7: journal, book, chapter and web page exactly as the manual prints them', () => {
  assert.equal(ref(grady, 'apa7'), 'Grady, J. S., Her, M., Moreno, G., Perez, C., & Yelinek, J. (2019). Emotions in storybooks: A comparison of storybooks that represent ethnic and racial groups in the United States. *Psychology of Popular Media Culture*, *8*(3), 207–217. https://doi.org/10.1037/ppm0000185');
  assert.equal(cite(grady, 'apa7'), '(Grady et al., 2019)');
  assert.equal(cite(grady, 'apa7', { narrative: true }), 'Grady et al. (2019)');
  assert.equal(ref(jackson, 'apa7'), 'Jackson, L. M. (2019). *The psychology of prejudice: From attitudes to social action* (2nd ed.). American Psychological Association. https://doi.org/10.1037/0000168-000');
  assert.equal(ref(dillard, 'apa7'), 'Dillard, J. P. (2020). Currents in the study of persuasion. In M. B. Oliver, A. A. Raney, & J. Bryant (Eds.), *Media effects: Advances in theory and research* (4th ed., pp. 115–129). Routledge.');
  assert.equal(ref(who, 'apa7'), 'World Health Organization. (2018, May 24). *The top 10 causes of death*. https://www.who.int/news-room/fact-sheets/detail/the-top-10-causes-of-death');
  assert.equal(cite(who, 'apa7'), '(World Health Organization, 2018)');
  assert.ok(!ref(jackson, 'apa7').includes('Washington'), 'APA 7 gives no publisher city');
});

test('APA 7 author rules: 1, 2, 3, 20, 21 and 25 authors, and the in-text forms', () => {
  const r = (n) => rec({ type: 'book', author: people(n), title: 'A book', publisher: 'P', issued: { year: 2020 } });
  assert.equal(ref(r(1), 'apa7'), 'AuthorA, A. (2020). *A book*. P.');
  assert.match(ref(r(2), 'apa7'), /^AuthorA, A., & AuthorB, A\. \(2020\)/);
  assert.match(ref(r(3), 'apa7'), /^AuthorA, A., AuthorB, A., & AuthorC, A\. \(2020\)/);
  const twenty = ref(r(20), 'apa7');
  assert.equal((twenty.match(/Author/g) || []).length, 20);
  assert.match(twenty, /AuthorS, A., & AuthorT, A\. \(2020\)/);
  for (const n of [21, 25]) {
    const many = ref(r(n), 'apa7');
    assert.equal((many.match(/Author/g) || []).length, 20, n + ' authors: first 19 and the last');
    assert.match(many, new RegExp('AuthorS, A\\., \\. \\. \\. ' + people(n)[n - 1].family + ', A\\. \\(2020\\)'));
    assert.ok(!many.includes('&'), 'no ampersand after the ellipsis');
  }
  assert.equal(cite(r(1), 'apa7'), '(AuthorA, 2020)');
  assert.equal(cite(r(2), 'apa7'), '(AuthorA & AuthorB, 2020)');
  assert.equal(cite(r(2), 'apa7', { narrative: true }), 'AuthorA and AuthorB (2020)');
  assert.equal(cite(r(3), 'apa7'), '(AuthorA et al., 2020)');
  assert.equal(cite(r(1), 'apa7', { page: '12-15' }), '(AuthorA, 2020, pp. 12–15)');
  assert.equal(cite(r(1), 'apa7', { page: '12' }), '(AuthorA, 2020, p. 12)');
  const undated = rec({ type: 'webpage', author: ['Smith, Jo'], title: 'Page', url: 'https://x.org' });
  assert.equal(cite(undated, 'apa7'), '(Smith, n.d.)');
  assert.match(ref(undated, 'apa7'), /^Smith, J\. \(n\.d\.\)\. \*Page\*\. https:\/\/x\.org$/);
});

test('MLA 9: books, two and three authors, a journal with italics in its title, a web page', () => {
  assert.equal(ref(gleick, 'mla9'), 'Gleick, James. *Chaos: Making a New Science*. Penguin, 1987.');
  assert.equal(ref(gill, 'mla9'), 'Gillespie, Paula, and Neal Lerner. *The Allyn and Bacon Guide to Peer Tutoring*. Allyn and Bacon, 2000.');
  const three = rec({ ...gill, author: [...gill.author, { family: 'Third', given: 'Tom' }] });
  assert.match(ref(three, 'mla9'), /^Gillespie, Paula, et al\. \*The/);
  assert.equal(ref(bagchi, 'mla9'), 'Bagchi, Alaknanda. "Conflicting Nationalisms: The Voice of the Subaltern in Mahasweta Devi\'s *Bashai Tudu*." *Tulsa Studies in Women\'s Literature*, vol. 15, no. 1, 1996, pp. 41-50.');
  assert.equal(ref(lundman, 'mla9'), 'Lundman, Susan. "How to Make Vegetarian Chili." *eHow*, www.ehow.com/how_10727_make-vegetarian-chili.html. Accessed 6 July 2015.');
  assert.equal(cite(gleick, 'mla9', { page: '45' }), '(Gleick 45)');
  assert.equal(cite(gill, 'mla9', { page: '12' }), '(Gillespie and Lerner 12)');
  assert.equal(cite(three, 'mla9', { page: '7' }), '(Gillespie et al. 7)');
  assert.match(ref(grady, 'mla9'), /https:\/\/doi\.org\/10\.1037\/ppm0000185\.$/, 'MLA keeps a DOI as https://doi.org/');
  assert.match(ref(dillard, 'mla9'), /pp\. 115-29\.$/, 'MLA shortens the second number past 99');
  const months = ['Jan.', 'Feb.', 'Mar.', 'Apr.', 'May', 'June', 'July', 'Aug.', 'Sept.', 'Oct.', 'Nov.', 'Dec.'];
  months.forEach((m, i) => assert.match(ref(rec({ ...lundman, accessed: { year: 2015, month: i + 1, day: 6 } }), 'mla9'), new RegExp('Accessed 6 ' + m.replace('.', '\\.') + ' 2015\\.$')));
});

test('Chicago notes and bibliography: book and journal, full and short notes', () => {
  assert.equal(ref(zadie, 'chicago17-notes'), 'Smith, Zadie. *Swing Time*. New York: Penguin Press, 2016.');
  assert.equal(show(chicagoNotes(zadie, { page: '315-316' }).full), 'Zadie Smith, *Swing Time* (New York: Penguin Press, 2016), 315–16.');
  assert.equal(show(chicagoNotes(zadie, { page: '320' }).short), 'Smith, *Swing Time*, 320.');
  assert.equal(cite(zadie, 'chicago17-notes', { page: '320', short: true }), 'Smith, *Swing Time*, 320.');
  assert.equal(ref(satterfield, 'chicago17-notes'), 'Satterfield, Susan. "Livy and the *Pax Deum*." *Classical Philology* 111, no. 2 (April 2016): 165–76.');
  assert.equal(show(chicagoNotes(satterfield, { page: '170' }).full), 'Susan Satterfield, "Livy and the *Pax Deum*," *Classical Philology* 111, no. 2 (April 2016): 170.');
  assert.equal(listTitle('chicago17-notes'), 'Bibliography');
});

test('Chicago author-date: reference and in-text', () => {
  assert.equal(ref(zadie, 'chicago17-author-date'), 'Smith, Zadie. 2016. *Swing Time*. New York: Penguin Press.');
  assert.equal(cite(zadie, 'chicago17-author-date', { page: '315-316' }), '(Smith 2016, 315–16)');
  assert.equal(ref(satterfield, 'chicago17-author-date'), 'Satterfield, Susan. 2016. "Livy and the *Pax Deum*." *Classical Philology* 111, no. 2 (April): 165–76.');
  assert.equal(listTitle('chicago17-author-date'), 'Reference List');
});

test('Chicago author rules: ten authors listed, eleven become seven and et al.; four in a note become et al.', () => {
  const r = (n) => rec({ type: 'book', author: people(n), title: 'A Book', publisher: 'P', place: 'C', issued: { year: 2020 } });
  const ten = ref(r(10), 'chicago17-notes');
  assert.equal((ten.match(/Author/g) || []).length, 10);
  assert.match(ten, /^AuthorA, Ann, Ann AuthorB, .*, and Ann AuthorJ\. \*A Book\*/);
  const eleven = ref(r(11), 'chicago17-notes');
  assert.equal((eleven.match(/Author/g) || []).length, 7);
  assert.match(eleven, /Ann AuthorG, et al\. \*A Book\*/);
  assert.match(show(chicagoNotes(r(3)).full), /^Ann AuthorA, Ann AuthorB, and Ann AuthorC, \*A Book\*/);
  assert.match(show(chicagoNotes(r(4)).full), /^Ann AuthorA et al\., \*A Book\*/);
  assert.equal(cite(r(3), 'chicago17-author-date'), '(AuthorA, AuthorB, and AuthorC 2020)');
  assert.equal(cite(r(4), 'chicago17-author-date'), '(AuthorA et al. 2020)');
});

test('Harvard (Cite Them Right): book, journal, in-text with a page, four authors', () => {
  assert.equal(ref(pears, 'harvard'), 'Pears, R. and Shields, G. (2019) *Cite them right: The essential referencing guide*. 11th edn. London: Red Globe Press.');
  assert.equal(cite(pears, 'harvard'), '(Pears and Shields, 2019)');
  assert.equal(cite(pears, 'harvard', { page: '23' }), '(Pears and Shields, 2019, p. 23)');
  const four = rec({ ...pears, author: people(4) });
  assert.equal(cite(four, 'harvard'), '(AuthorA et al., 2019)');
  const article = rec({ type: 'article-journal', author: ['Author, Alan'], title: 'Title of article', container: 'Journal Title', volume: '4', issue: '2', pages: '1-10', issued: { year: 2015 }, url: 'https://example.org/a', accessed: { year: 2015, month: 7, day: 6 } });
  assert.equal(ref(article, 'harvard'), "Author, A. (2015) 'Title of article', *Journal Title*, 4(2), pp. 1–10. Available at: https://example.org/a (Accessed: 6 July 2015).");
  assert.match(ref(grady, 'harvard'), /pp\. 207–217\. Available at: https:\/\/doi\.org\/10\.1037\/ppm0000185\.$/);
});

test('IEEE: book and journal, numbering in the order entered, six and seven authors', () => {
  const list = formatList([klaus, duncombe], 'ieee');
  assert.equal(list[0].label + ' ' + show(list[0].runs), '[1] B. Klaus and P. Horn, *Robot Vision*. Cambridge, MA, USA: MIT Press, 1986.');
  assert.equal(list[1].label + ' ' + show(list[1].runs), '[2] J. U. Duncombe, "Infrared navigation—Part I: An assessment of feasibility," *IEEE Trans. Electron Devices*, vol. ED-11, no. 1, pp. 34–39, Jan. 1959.');
  assert.equal(formatList([duncombe, klaus], 'ieee')[0].record, duncombe, 'numbers follow the order entered, not the alphabet');
  assert.equal(cite(klaus, 'ieee', { context: list[0].context }), '[1]');
  assert.equal(cite(duncombe, 'ieee', { context: list[1].context, page: '5' }), '[2, p. 5]');
  const r = (n) => rec({ type: 'article-journal', author: people(n), title: 'T', container: 'J', issued: { year: 2000 } });
  assert.match(ref(r(6), 'ieee'), /^A\. AuthorA, A\. AuthorB, A\. AuthorC, A\. AuthorD, A\. AuthorE, and A\. AuthorF, "T,"/);
  assert.match(ref(r(7), 'ieee'), /^A\. AuthorA et al\., "T,"/);
});

test('list titles for every style', () => {
  assert.deepEqual(STYLE_IDS.map((s) => listTitle(s)), ['References', 'Works Cited', 'Bibliography', 'Reference List', 'Reference list', 'References', 'References', 'References', 'Bibliography']);
});

// ---------- Names ----------

test('names: both orders, particles, suffixes, hyphens, mononyms, organisations only when marked', () => {
  assert.deepEqual(parseName('Smith, John'), { family: 'Smith', given: 'John' });
  assert.deepEqual(parseName('John Smith'), { family: 'Smith', given: 'John' });
  assert.deepEqual(parseName('Ludwig van Beethoven'), { family: 'Beethoven', given: 'Ludwig', particle: 'van' });
  assert.deepEqual(parseName('van der Waals, Johannes'), { family: 'Waals', given: 'Johannes', particle: 'van der' });
  assert.deepEqual(parseName('Juana Inés de la Cruz'), { family: 'Cruz', given: 'Juana Inés', particle: 'de la' });
  assert.deepEqual(parseName('Martin Luther King Jr.'), { family: 'King', given: 'Martin Luther', suffix: 'Jr.' });
  assert.deepEqual(parseName('King, Martin Luther, Jr.'), { family: 'King', given: 'Martin Luther', suffix: 'Jr.' });
  assert.deepEqual(parseName('von Last, Jr, First'), { family: 'Last', given: 'First', particle: 'von', suffix: 'Jr.' });
  assert.deepEqual(parseName('Henry Ford III'), { family: 'Ford', given: 'Henry', suffix: 'III' });
  assert.deepEqual(parseName('Ahmed al-Rashid'), { family: 'Rashid', given: 'Ahmed', particle: 'al-' });
  assert.deepEqual(parseName('Dara Ó Briain'), { family: 'Ó Briain', given: 'Dara' });
  assert.deepEqual(parseName('Jean-Paul Sartre'), { family: 'Sartre', given: 'Jean-Paul' });
  assert.deepEqual(parseName('Plato'), { family: 'Plato', given: '' });
  assert.deepEqual(parseName('{World Health Organization}'), { literal: 'World Health Organization' });
  assert.deepEqual(parseName('World Health Organization'), { family: 'Organization', given: 'World Health' }, 'never guessed to be an organisation');
  assert.deepEqual(parseName('Anything at all', { organisation: true }), { literal: 'Anything at all' });
  assert.equal(parseName(''), null);
  assert.equal(parseName(null), null);
  assert.equal(parseName(42)?.family, '42');
});

test('initials: hyphens, typed initials, other scripts', () => {
  assert.equal(initials('Jean-Paul'), 'J.-P.');
  assert.equal(initials('J. K.'), 'J. K.');
  assert.equal(initials('JK'), 'J. K.');
  assert.equal(initials('J.K.'), 'J. K.');
  assert.equal(initials('Мария Ивановна'), 'М. И.');
  assert.equal(initials('Ζωή'), 'Ζ.');
  assert.equal(initials('John Stuart', { spaced: false }), 'J.S.');
  assert.equal(initials(''), '');
  assert.equal(initials('محمد'), 'م.');
});

test('several names pasted into one box are split', () => {
  assert.deepEqual(splitNames('A. Author and B. Author').map((p) => p.family), ['Author', 'Author']);
  assert.deepEqual(splitNames('Smith, J., Jones, K., & Lee, M.').map((p) => p.family), ['Smith', 'Jones', 'Lee']);
  assert.deepEqual(splitNames('Smith, Jo; Lee, Kim').map((p) => p.given), ['Jo', 'Kim']);
  assert.deepEqual(splitNames(''), []);
});

// ---------- Capitals ----------

test('sentence case keeps acronyms, inner capitals, braces and the word after a colon', () => {
  assert.equal(sentenceCase('Using The iPhone For DNA Tests At NASA: A Field Study'), 'Using the iPhone for DNA tests at NASA: A field study');
  assert.equal(sentenceCase('Rivers of {Paris}'), 'Rivers of Paris');
  assert.equal(sentenceCase('What Is It? An Answer'), 'What is it? An answer');
  assert.equal(sentenceCase('Infrared Navigation—Part I: An Assessment'), 'Infrared navigation—Part I: An assessment');
  assert.equal(sentenceCase('THE GREAT GATSBY'), 'The great gatsby', 'a title in capitals is shouting, not acronyms');
  assert.equal(sentenceCase('U.S. Policy'), 'U.S. policy');
  assert.equal(sentenceCase('Self-Report And COVID-19'), 'Self-report and COVID-19');
  assert.equal(sentenceCase(''), '');
});

test('title case per style: APA lowercases short minor words, MLA and Chicago every preposition', () => {
  assert.equal(titleCase('the psychology of prejudice: from attitudes to social action', 'apa'), 'The Psychology of Prejudice: From Attitudes to Social Action');
  assert.equal(titleCase('a walk through the woods with friends', 'apa'), 'A Walk Through the Woods With Friends');
  assert.equal(titleCase('a walk through the woods with friends', 'mla'), 'A Walk through the Woods with Friends');
  assert.equal(titleCase('what the river is for', 'mla'), 'What the River Is For', 'the last word is always capitalised');
  assert.equal(titleCase('the iPhone and {eBay}', 'chicago'), 'The iPhone and eBay');
  assert.equal(titleCase('SHOUTING ABOUT RIVERS', 'mla'), 'Shouting about Rivers');
});

test('keep my capitals: the title is printed as typed, braces removed', () => {
  const r = rec({ type: 'book', author: ['Doe, Jo'], title: 'the {iPod} and ME', publisher: 'P', issued: { year: 2000 }, keepCase: true });
  assert.match(ref(r, 'apa7'), /\*the iPod and ME\*/);
  assert.match(ref(r, 'mla9'), /\*the iPod and ME\*/);
});

// ---------- Pages, editions, DOIs, URLs ----------

test('page forms: single, hyphen, en dash, article numbers, letters and roman numerals', () => {
  for (const [input, apa, mla, chicago] of [['12', '12', '12', '12'], ['12-15', '12–15', '12-15', '12–15'], ['12–15', '12–15', '12-15', '12–15'], ['e0123456', 'e0123456', 'e0123456', 'e0123456'], ['S12-S15', 'S12–S15', 'S12-S15', 'S12–S15'], ['xii-xv', 'xii–xv', 'xii-xv', 'xii–xv'], ['115-129', '115–129', '115-29', '115–29'], ['1198-1202', '1198–1202', '1198-202', '1198–202'], ['101-108', '101–108', '101-08', '101–8'], ['321-328', '321–328', '321-28', '321–28'], ['100-104', '100–104', '100-04', '100–104'], ['71-72', '71–72', '71-72', '71–72']]) {
    assert.equal(formatPages(input), apa, 'APA ' + input);
    assert.equal(formatPages(input, { dash: '-', abbreviate: 'mla' }), mla, 'MLA ' + input);
    assert.equal(formatPages(input, { abbreviate: 'chicago' }), chicago, 'Chicago ' + input);
  }
  const art = rec({ ...grady, pages: 'e0123456' });
  assert.match(ref(art, 'apa7'), /\*8\*\(3\), Article e0123456\./);
  assert.match(ref(art, 'ieee'), /Art\. no\. e0123456/);
});

test('editions: 2, 2nd, Second and Revised', () => {
  assert.equal(editionText('2'), '2nd ed.');
  assert.equal(editionText('2nd'), '2nd ed.');
  assert.equal(editionText('Second'), '2nd ed.');
  assert.equal(editionText('second edition'), '2nd ed.');
  assert.equal(editionText('Revised'), 'Rev. ed.');
  assert.equal(editionText('1'), '', 'a first edition is not printed');
  assert.equal(editionText('11', { word: 'edn' }), '11th edn');
  assert.equal(editionText('22'), '22nd ed.');
  assert.equal(editionText('113'), '113th ed.');
});

test('a DOI in every accepted form comes out as https://doi.org/…; a URL is only trimmed', () => {
  for (const form of ['10.1037/ppm0000185', 'doi:10.1037/ppm0000185', 'DOI: 10.1037/ppm0000185', 'https://doi.org/10.1037/ppm0000185', 'http://dx.doi.org/10.1037/ppm0000185', 'https://dx.doi.org/10.1037%2Fppm0000185', '  10.1037/ppm0000185  ']) {
    assert.equal(cleanDoi(form), '10.1037/ppm0000185', form);
    assert.equal(doiUrl(form), 'https://doi.org/10.1037/ppm0000185', form);
  }
  assert.equal(cleanDoi('not a doi'), '');
  assert.equal(cleanUrl('  https://example.org/page?utm_source=x&id=5#top  '), 'https://example.org/page?utm_source=x&id=5#top', 'tracking junk is not touched');
  const r = rec({ type: 'webpage', title: 'Q', url: 'https://example.org/a?b=1&c=2', issued: { year: 2020 } });
  assert.match(ref(r, 'apa7'), /https:\/\/example\.org\/a\?b=1&c=2$/);
  assert.match(ref(r, 'mla9'), /example\.org\/a\?b=1&c=2\.$/);
  assert.ok(missing(rec({ ...grady, doi: 'nope' }), 'apa7').some((m) => /DOI/.test(m)));
});

// ---------- Missing things ----------

test('no author: the title moves up and the in-text citation uses a short title', () => {
  const book = rec({ type: 'book', title: '{Merriam-Webster’s} collegiate dictionary', edition: '11', publisher: 'Merriam-Webster', issued: { year: 2003 } });
  assert.equal(ref(book, 'apa7'), "*Merriam-Webster's collegiate dictionary* (11th ed.). (2003). Merriam-Webster.");
  assert.equal(cite(book, 'apa7'), "(*Merriam-Webster's Collegiate Dictionary*, 2003)");
  const article = rec({ type: 'article-newspaper', title: 'Rivers rise again across the north', container: 'The Times', issued: { year: 2020, month: 2, day: 3 } });
  assert.equal(cite(article, 'apa7'), '("Rivers Rise Again Across," 2020)', 'quoted, four words, the comma inside');
  assert.equal(cite(article, 'mla9'), '("Rivers Rise Again Across")');
  assert.match(ref(article, 'mla9'), /^"Rivers Rise Again across the North\." \*The Times\*, 3 Feb\. 2020\.$/);
  assert.match(ref(article, 'chicago17-notes'), /^"Rivers Rise Again across the North\." \*The Times\*, February 3, 2020\.$/);
  assert.match(ref(article, 'ieee'), /^"Rivers rise again across the north," \*The Times\*, Feb\. 3, 2020\.$/);
  assert.ok(missing(article, 'apa7').some((m) => /No author/.test(m)));
});

test('no date: n.d., no date, or left out, as each style says', () => {
  const r = rec({ type: 'book', author: ['Doe, Jane'], title: 'Undated', publisher: 'P', place: 'C' });
  assert.match(ref(r, 'apa7'), /^Doe, J\. \(n\.d\.\)\./);
  assert.match(ref(r, 'harvard'), /^Doe, J\. \(no date\)/);
  assert.match(ref(r, 'chicago17-author-date'), /^Doe, Jane\. n\.d\./);
  assert.match(ref(r, 'chicago17-notes'), /C: P, n\.d\.$/);
  assert.equal(cite(r, 'chicago17-author-date'), '(Doe, n.d.)');
  assert.equal(cite(r, 'harvard'), '(Doe, no date)');
  assert.match(ref(r, 'mla9'), /^Doe, Jane\. \*Undated\*\. P\.$/);
  assert.equal(missing(r, 'apa7').find((m) => /year/.test(m)), 'APA wants a year. Without one it prints n.d.');
});

test('in press, a season, a month only, an accessed date only', () => {
  const press = rec({ type: 'article-journal', author: ['Doe, Jane'], title: 'Soon', container: 'J', issued: { literal: 'in press' } });
  assert.match(ref(press, 'apa7'), /\(in press\)\./);
  assert.equal(cite(press, 'apa7'), '(Doe, in press)');
  assert.match(ref(press, 'mla9'), /forthcoming\.$/);
  const season = rec({ type: 'article-journal', author: ['Doe, Jane'], title: 'Spring', container: 'J', volume: '3', issued: { year: 2016, season: 'Spring' } });
  assert.match(ref(season, 'mla9'), /vol\. 3, Spring 2016\.$/);
  assert.match(ref(season, 'chicago17-author-date'), /\*J\* 3 \(Spring\)\.$/);
  const monthOnly = rec({ type: 'article-magazine', author: ['Doe, Jane'], title: 'May', container: 'Mag', issued: { year: 2016, month: 5 } });
  assert.match(ref(monthOnly, 'apa7'), /\(2016, May\)/);
  assert.match(ref(monthOnly, 'mla9'), /May 2016\.$/);
  const accessedOnly = rec({ type: 'webpage', title: 'Page', container: 'Site', url: 'https://s.org', accessed: { year: 2015, month: 7, day: 6 } });
  assert.match(ref(accessedOnly, 'chicago17-notes'), /Accessed July 6, 2015\. https:\/\/s\.org\.$/);
  assert.match(ref(accessedOnly, 'harvard'), /\(no date\).*\(Accessed: 6 July 2015\)\.$/);
  assert.match(ref(accessedOnly, 'ieee'), /Accessed: Jul\. 6, 2015\. \[Online\]\. Available: https:\/\/s\.org$/);
  assert.deepEqual(parseDate('Spring 2016'), { year: 2016, season: 'Spring' });
  assert.deepEqual(parseDate('May 24, 2018'), { year: 2018, month: 5, day: 24 });
  assert.deepEqual(parseDate('24 May 2018'), { year: 2018, month: 5, day: 24 });
});

test('editors only, organisation authors, translators', () => {
  const eds = rec({ type: 'book', editor: ['Oliver, Mary Beth', 'Raney, Arthur A.'], title: 'Media effects', publisher: 'Routledge', place: 'New York', issued: { year: 2020 } });
  assert.match(ref(eds, 'apa7'), /^Oliver, M\. B\., & Raney, A\. A\. \(Eds\.\)\. \(2020\)\./);
  assert.match(ref(eds, 'mla9'), /^Oliver, Mary Beth, and Arthur A\. Raney, editors\./);
  assert.match(ref(eds, 'chicago17-notes'), /^Oliver, Mary Beth, and Arthur A\. Raney, eds\./);
  assert.match(ref(eds, 'harvard'), /^Oliver, M\.B\. and Raney, A\.A\. \(eds\) \(2020\)/);
  assert.match(ref(eds, 'ieee'), /^M\. B\. Oliver and A\. A\. Raney, Eds\., \*Media Effects\*\./);
  assert.equal(cite(eds, 'apa7'), '(Oliver & Raney, 2020)');
  const tr = rec({ type: 'book', author: ['Cervantes, Miguel de'], translator: ['Edith Grossman'], title: '{Don Quixote}', publisher: 'Ecco', issued: { year: 2003 } });
  assert.equal(ref(tr, 'apa7'), 'Cervantes, M. de. (2003). *Don Quixote* (E. Grossman, Trans.). Ecco.');
  assert.match(ref(tr, 'mla9'), /\*Don Quixote\*\. Translated by Edith Grossman, Ecco, 2003\.$/);
  const org = rec({ type: 'report', author: [{ literal: 'World Health Organization' }], title: 'World health statistics', publisher: 'World Health Organization', number: '12', issued: { year: 2021 } });
  assert.equal(ref(org, 'apa7'), 'World Health Organization. (2021). *World health statistics* (Report No. 12).', 'APA leaves out a publisher who is also the author');
});

test('titles ending in ? or !, with a colon, with italics inside, very long', () => {
  const q = rec({ type: 'article-journal', author: ['Doe, Jane'], title: 'Can we forget?', container: 'J', volume: '1', issued: { year: 2019 } });
  assert.match(ref(q, 'apa7'), /Can we forget\? \*J\*/);
  assert.match(ref(q, 'mla9'), /"Can We Forget\?" \*J\*/);
  assert.match(ref(q, 'chicago17-notes'), /"Can We Forget\?" \*J\*/);
  assert.match(ref(q, 'harvard'), /'Can we forget\?', \*J\*/);
  const bang = rec({ type: 'book', author: ['Doe, Jane'], title: 'Wow!', publisher: 'P', issued: { year: 2019 } });
  assert.match(ref(bang, 'apa7'), /\*Wow!\* P\.$/);
  assert.match(ref(bang, 'mla9'), /\*Wow!\* P, 2019\.$/);
  const book = rec({ type: 'book', author: ['Doe, Jane'], title: 'Reading *{Ulysses}*: a guide', publisher: 'P', issued: { year: 2019 } });
  assert.match(ref(book, 'apa7'), /\*Reading \*Ulysses\*: A guide\*/, 'a book title inside an italic title turns back to roman');
  const runs = reference(book, 'apa7');
  assert.ok(runs.some((r) => r.text === 'Ulysses' && !r.italic));
  const long = rec({ type: 'book', author: ['Doe, Jane'], title: 'Long '.repeat(400).trim(), publisher: 'P', issued: { year: 2019 } });
  assert.ok(plainText(reference(long, 'apa7')).length > 1900);
});

test('same author, same year: a and b in title order, in the list and in the text', () => {
  const a = rec({ type: 'book', author: ['Doe, Jane'], title: 'Zebras', publisher: 'P', issued: { year: 2020 } });
  const b = rec({ type: 'book', author: ['Doe, Jane'], title: 'Antelopes', publisher: 'P', issued: { year: 2020 } });
  const c = rec({ type: 'book', author: ['Doe, Jane'], title: 'Badgers', publisher: 'P', issued: { year: 2019 } });
  for (const style of ['apa7', 'harvard', 'chicago17-author-date']) {
    const list = formatList([a, b, c], style);
    assert.deepEqual(list.map((e) => e.record.title), ['Badgers', 'Antelopes', 'Zebras'], style);
    assert.deepEqual(list.map((e) => e.context.suffix), ['', 'a', 'b'], style);
    assert.match(show(list[1].runs), /2020a/);
    assert.match(show(inText(list[2].record, style, { context: list[2].context })), /2020b/);
  }
  const mla = formatList([a, b], 'mla9');
  assert.match(show(mla[1].runs), /^---\. /, 'MLA: the same author again is three hyphens');
  assert.equal(show(inText(mla[0].record, 'mla9', { context: mla[0].context, page: '4' })), '(Doe, *Antelopes* 4)', 'MLA: a short title tells two works by one author apart');
  assert.match(show(formatList([a, b], 'chicago17-notes')[1].runs), /^———\. /);
  const nd = formatList([rec({ ...a, issued: null }), rec({ ...b, issued: null })], 'apa7');
  assert.match(show(nd[0].runs), /\(n\.d\.-a\)/);
});

test('sorting: letter by letter, no accents, particles as printed, no-author entries by title without A/An/The', () => {
  const names = ['Ångström, Anders', 'de la Cruz, Juana', 'van Gogh, Vincent', 'Dara Ó Briain', 'Zola, Émile', 'Adams, Ann', 'Ng, K'];
  const records = names.map((n, i) => rec({ type: 'book', author: [n], title: 'T' + i, publisher: 'P', issued: { year: 2000 } }));
  records.push(rec({ type: 'book', title: 'The Book of Ash', publisher: 'P', issued: { year: 2000 } }));
  const order = formatList(records, 'apa7').map((e) => plainText(e.runs).split('(')[0].trim());
  assert.deepEqual(order, ['Adams, A.', 'Ångström, A.', 'The book of ash.', 'de la Cruz, J.', 'Ng, K.', 'Ó Briain, D.', 'van Gogh, V.', 'Zola, É.']);
  assert.equal(sortKey('Ångström'), 'angstrom');
  assert.equal(sortKey('Straße'), 'strasse');
});

test('odd input never throws: empty record, HTML, right-to-left names, emoji, junk', () => {
  for (const style of STYLE_IDS) {
    assert.deepEqual(reference(emptyRecord(), style), [], style + ': an empty record prints nothing');
    assert.deepEqual(reference(null, style), [], style);
    assert.match(plainText(reference({ type: 'nonsense', author: 'x', title: 5 }, style)), /5/, style + ': junk fields are read as far as they make sense');
    assert.deepEqual(inText(emptyRecord(), style).length <= 1, true);
    const html = rec({ type: 'book', author: ['<script>alert(1)</script>, Bob'], title: '<b>Bold</b> & <i>stuff</i>', publisher: 'P', issued: { year: 2000 } });
    const shown = plainText(reference(html, style));
    assert.ok(shown.includes('</b>') && shown.includes('&') && shown.includes('<script>alert(1)</script>') || shown.includes('<script>'), style + ': HTML stays text: ' + shown);
    const rtl = rec({ type: 'book', author: ['محمد, أحمد', 'כהן, דוד'], title: 'كتاب 📚 עם emoji 🎉', publisher: 'دار', issued: { year: 2001 } });
    const out = plainText(reference(rtl, style));
    assert.ok(out.includes('📚') && out.includes('🎉') && /محمد|م\./.test(out), style + ': ' + out);
  }
  assert.ok(listHtml([rec({ type: 'book', title: '<img src=x onerror=alert(1)>', issued: { year: 1 } })], 'apa7').toLowerCase().includes('&lt;img src=x'), 'the clipboard HTML escapes text');
  assert.doesNotThrow(() => normalize({ author: [null, 5, {}, { family: '' }, 'X'], issued: 'garbage', accessed: { year: 'abc' }, pages: {} }));
  assert.deepEqual(normalize({ author: [null, 5, {}, 'X'] }).author, [{ family: 'X', given: '' }]);
});

test('mononym and suffix print sensibly in every style', () => {
  const r = rec({ type: 'book', author: ['Plato', 'King, Martin Luther, Jr.'], title: 'Dialogues', publisher: 'P', place: 'C', issued: { year: 2000 } });
  assert.match(ref(r, 'apa7'), /^Plato, & King, M\. L\., Jr\. \(2000\)/);
  assert.match(ref(r, 'mla9'), /^Plato, and Martin Luther King Jr\./);
  assert.match(ref(r, 'ieee'), /^Plato and M\. L\. King, Jr\.,/);
});

test('5,000 entries sort and format in well under a second per 1,000', () => {
  const records = Array.from({ length: 5000 }, (_, i) => rec({ type: ['book', 'article-journal', 'chapter', 'webpage'][i % 4], author: [{ family: 'Name' + ((i * 7919) % 5000), given: 'Ann B.' }, { family: 'Other', given: 'C' }], title: 'Title number ' + i + ': a study of things', container: 'Journal', volume: '3', issue: '2', pages: '1-20', publisher: 'P', issued: { year: 1950 + (i % 70) }, url: 'https://x.org/' + i }));
  for (const style of STYLE_IDS) {
    const t = performance.now();
    const list = formatList(records, style);
    const ms = performance.now() - t;
    assert.equal(list.length, 5000);
    assert.ok(ms < 2500, style + ' took ' + Math.round(ms) + ' ms for 5,000');
  }
});

test('duplicates: same DOI, or same title, year and first author', () => {
  const a = rec({ ...grady });
  const b = rec({ ...grady, title: 'Different title', doi: 'doi:10.1037/PPM0000185' });
  const c = rec({ type: 'book', author: ['Doe, Jane'], title: 'The River', issued: { year: 2000 } });
  const d = rec({ type: 'book', author: ['Jane Doe'], title: 'the  river!', issued: { year: 2000 } });
  assert.deepEqual(findDuplicates([a, b, c, d]), [{ index: 1, of: 0 }, { index: 3, of: 2 }]);
});

test('what each type asks for, per style, and what is missing', () => {
  assert.ok(!fieldsFor('book', 'apa7').includes('place'), 'APA asks for no city');
  assert.ok(fieldsFor('book', 'chicago17-notes').includes('place'));
  assert.ok(fieldsFor('article-journal', 'apa7').includes('volume'));
  assert.ok(!fieldsFor('article-newspaper', 'apa7').includes('volume'));
  assert.deepEqual(missing(emptyRecord(), 'apa7'), ['Add a title or an author to make an entry.']);
  assert.ok(missing(rec({ type: 'article-journal', title: 'T' }), 'mla9').includes('Add the journal name.'));
});

// ---------- Files ----------

const BIB = String.raw`
% comment line
@string{ps = "Psychological Science"}
@comment{ ignored { nested } }
@preamble{ "\newcommand{\noop}[1]{}" }
@article{grady2019,
  author = {Grady, Jessica S. and Her, Malina and von Last, Jr, First and {World Health Organization}},
  title = {Emotions in {S}torybooks: {\"U}ber \emph{Bashai Tudu} \& more},
  journal = ps # " Letters",
  year = 2019, month = mar,
  volume = 8, number = {3},
  pages = {207--217}, doi = {10.1037/ppm0000185}
}
@book{broken,
  title = {Never {closed,
  year = 2000
}
@book(good2, author = "Sch{\"o}n, Donald and Mu\~noz, Jos\'e and Stra\ss{}e, Ann and Fran\c{c}ois \v{S}imek and {\O}stergaard, Lars",
  title = "The Reflective Practitioner", publisher = {Basic}, address = {New York}, year = {1983}, edition = {2})
@phdthesis{t1, author={Doe, Jane}, title={A thesis}, school={MIT}, year={2010}}
@mastersthesis{t2, author={Roe, Rick}, title={A shorter thesis}, school={Leeds}, year={2011}}
@techreport{r1, author={Lab, Big}, title={Report}, institution={Agency}, number={TR-9}, year={2012}}
@incollection{c1, author={Dillard, James Price}, title={Currents in the study of persuasion}, editor={Oliver, Mary Beth and Raney, Arthur A.}, booktitle={Media Effects}, pages={115--129}, publisher={Routledge}, year={2020}}
@inbook{c2, author={X, Y}, title={The Book}, chapter={The Chapter}, publisher={P}, year={2001}}
@inproceedings{p1, author={Conf, Ann}, title={A paper}, booktitle={Proc. of Things}, pages={1--8}, year={2018}}
@misc{m1, author={Web, Wes}, title={A page}, howpublished={\url{https://example.org/m1}}, year={2017}, urldate={2020-03-04}}
@online{o1, author={Net, Nat}, title={Online page}, url={https://example.org/o1}, date={2021-05-24}}
@patent{pat, author={X, Y}, title={A patent}, year={2001}}
@article{nothing, year = 2000}
`;

test('BibTeX: types, macros, #, months, names, organisations, accents, comments, a broken entry skipped', () => {
  const { records, skipped, notes } = fromBibtex(BIB);
  const byId = Object.fromEntries(records.map((r) => [r.id, r]));
  assert.equal(records.length, 11);
  const g = byId.grady2019;
  assert.equal(g.type, 'article-journal');
  assert.equal(g.container, 'Psychological Science Letters');
  assert.deepEqual(g.issued, { year: 2019, month: 3 });
  assert.equal(g.volume, '8'); assert.equal(g.issue, '3'); assert.equal(g.pages, '207-217');
  assert.equal(g.title, 'Emotions in Storybooks: Über *Bashai Tudu* & more');
  assert.deepEqual(g.author[2], { family: 'Last', given: 'First', particle: 'von', suffix: 'Jr.' });
  assert.deepEqual(g.author[3], { literal: 'World Health Organization' });
  assert.deepEqual(byId.good2.author.map((p) => p.family), ['Schön', 'Muñoz', 'Straße', 'Šimek', 'Østergaard']);
  assert.equal(byId.good2.author[1].given, 'José');
  assert.equal(byId.good2.author[3].given, 'François');
  assert.equal(byId.t1.genre, 'Doctoral dissertation');
  assert.equal(byId.t2.genre, 'Master’s thesis');
  assert.equal(byId.r1.type, 'report'); assert.equal(byId.r1.number, 'TR-9'); assert.equal(byId.r1.publisher, 'Agency');
  assert.equal(byId.c1.type, 'chapter'); assert.equal(byId.c1.container, 'Media Effects'); assert.equal(byId.c1.editor.length, 2);
  assert.equal(byId.c2.title, 'The Chapter'); assert.equal(byId.c2.container, 'The Book');
  assert.equal(byId.p1.type, 'paper-conference');
  assert.equal(byId.m1.type, 'webpage'); assert.equal(byId.m1.url, 'https://example.org/m1'); assert.deepEqual(byId.m1.accessed, { year: 2020, month: 3, day: 4 });
  assert.deepEqual(byId.o1.issued, { year: 2021, month: 5, day: 24 });
  assert.equal(byId.pat.type, 'book');
  assert.ok(notes.some((n) => /@patent pat was read as a book/.test(n)));
  assert.equal(skipped.length, 2);
  assert.match(skipped[0].reason, /never closed|isn’t closed/);
  assert.match(skipped[0].near, /^@book\{broken/);
  assert.match(skipped[1].reason, /No title and no author/);
});

test('LaTeX accents and symbols become Unicode', () => {
  assert.equal(delatex(String.raw`{\"o} \'e \~n {\ss} \c{c} \v{s} \`a \^i \"{u} {\aa} \o\ \l{} \&\ 10\% a--b a---b \'{\i}`), 'ö é ñ ß ç š à î ü å ø ł & 10% a–b a—b í');
  assert.equal(delatex(String.raw`\textbf{Bold} \emph{it} {\em also} \url{https://x.org}`), 'Bold *it* *also* https://x.org');
  assert.equal(delatex('{NASA} and {\\"O}l', { keepBraces: true }), '{NASA} and Öl');
});

test('BibTeX: unbalanced braces in many places never lose the good entries', () => {
  const text = '@book{a, title={One}, author={A, B}}\n@book{b, title={Two {x}, author={B, C}}\n@book{c, title={Three}, author={C, D}}\n@article{d, title = "Four, author={D, E}}\n@book{e, title={Five}, author={E, F}}\n@book{f, title={Six}, author={F,';
  const { records, skipped } = fromBibtex(text);
  assert.deepEqual(records.map((r) => r.title), ['One', 'Three', 'Five']);
  assert.equal(skipped.length, 3);
  assert.ok(skipped.every((s) => s.reason && s.near));
  assert.deepEqual(fromBibtex('').records, []);
  assert.deepEqual(fromBibtex('no entries here at all').records, []);
  assert.doesNotThrow(() => fromBibtex('@@@@{{{{}}}}@book{'.repeat(50)));
});

test('BibTeX: 10,000 entries read in linear time', () => {
  const one = (i) => `@article{k${i}, author = {Smith, John and Doe, Jane}, title = {Title {NASA} ${i}}, journal = {J}, year = {2001}, pages = {1--9}}\n`;
  const small = Array.from({ length: 1000 }, (_, i) => one(i)).join('');
  const big = Array.from({ length: 10000 }, (_, i) => one(i)).join('');
  let t = performance.now(); assert.equal(fromBibtex(small).records.length, 1000); const a = performance.now() - t;
  t = performance.now(); assert.equal(fromBibtex(big).records.length, 10000); const b = performance.now() - t;
  assert.ok(b < 3000, '10,000 entries took ' + Math.round(b) + ' ms');
  assert.ok(b < Math.max(a, 20) * 25, 'grows about linearly: ' + Math.round(a) + ' ms for 1,000, ' + Math.round(b) + ' ms for 10,000');
});

const RIS = 'TY  - JOUR\r\nAU  - Grady, Jessica S.\r\nAU  - Her, Malina\r\nAU  - World Health Organization\r\nTI  - Emotions in storybooks\r\nT2  - Psychology of Popular Media Culture\r\nPY  - 2019\r\nDA  - 2019/05/24/\r\nVL  - 8\r\nIS  - 3\r\nSP  - 207\r\nEP  - 217\r\nDO  - 10.1037/ppm0000185\r\nER  - \r\n\r\nTY  - BOOK\nA1  - Smith, Zadie\nT1  - Swing Time\nY1  - 2016///\nPB  - Penguin Press\nCY  - New York\nET  - 2\nER  - \n\nTY  - CHAP\nAU  - Dillard, James Price\nTI  - Currents in the study\n  of persuasion\nA2  - Oliver, Mary Beth\nBT  - Media effects\nSP  - 115\nEP  - 129\nPY  - 2020\nER  - \nTY  - WEIRD\nTI  - Odd type\nUR  - https://x.org\nER  - \nAU  - Stray, Line\nTY  - ELEC\nTI  - No end record\nUR  - https://example.org/no-er\nY2  - 2015/07/06/\n';

test('RIS: tags, CRLF or LF, wrapped lines, organisations without a comma, a record with no ER at the end', () => {
  const { records, skipped, notes } = fromRis(RIS);
  assert.equal(records.length, 5);
  const [j, b, c, w, e] = records;
  assert.equal(j.type, 'article-journal'); assert.equal(j.pages, '207-217'); assert.deepEqual(j.issued, { year: 2019, month: 5, day: 24 });
  assert.deepEqual(j.author[2], { literal: 'World Health Organization' });
  assert.equal(b.type, 'book'); assert.equal(b.edition, '2'); assert.equal(b.place, 'New York'); assert.deepEqual(b.issued, { year: 2016 });
  assert.equal(c.type, 'chapter'); assert.equal(c.title, 'Currents in the study of persuasion'); assert.equal(c.container, 'Media effects'); assert.equal(c.editor[0].family, 'Oliver');
  assert.equal(w.type, 'webpage'); assert.ok(notes.some((n) => /WEIRD/.test(n)));
  assert.equal(e.title, 'No end record'); assert.deepEqual(e.accessed, { year: 2015, month: 7, day: 6 });
  assert.equal(skipped.length, 1);
  assert.match(skipped[0].reason, /outside any record/);
});

test('CSL-JSON: in and out, unknown types read as a default and reported, markup for italics and capitals', () => {
  const json = JSON.stringify([
    { id: 'a', type: 'article-journal', title: 'Livy and the <i>Pax Deum</i> in <span class="nocase">Rome</span>', author: [{ family: 'Satterfield', given: 'Susan' }, { literal: 'Some Org' }, { family: 'Gogh', given: 'Vincent', 'non-dropping-particle': 'van' }], 'container-title': 'Classical Philology', volume: 111, issue: '2', page: '165-176', issued: { 'date-parts': [[2016, 4]] }, DOI: '10.1086/685847' },
    { id: 'b', type: 'song', title: 'A song', author: [{ family: 'Singer', given: 'Sam' }], issued: { 'date-parts': [['2001']] } },
    { id: 'c', type: 'post-weblog', title: 'Blog', URL: 'https://b.org', issued: { raw: '2020-02-03' } },
    'not an object', { type: 'book' },
  ]);
  const { records, skipped, notes } = fromCslJson(json);
  assert.equal(records.length, 3);
  assert.equal(records[0].title, 'Livy and the *Pax Deum* in {Rome}');
  assert.equal(records[0].volume, '111');
  assert.deepEqual(records[0].author[1], { literal: 'Some Org' });
  assert.deepEqual(records[0].author[2], { family: 'Gogh', given: 'Vincent', particle: 'van' });
  assert.equal(records[1].type, 'book');
  assert.ok(notes.some((n) => /song/.test(n)));
  assert.equal(records[2].type, 'blog-post'); assert.deepEqual(records[2].issued, { year: 2020, month: 2, day: 3 });
  assert.equal(skipped.length, 2);
  assert.equal(fromCslJson('{broken').skipped.length, 1);
  assert.equal(fromCslJson('{broken').records.length, 0);
  const out = JSON.parse(toCslJson(records));
  assert.equal(out[0].title, 'Livy and the <i>Pax Deum</i> in <span class="nocase">Rome</span>');
  assert.deepEqual(out[0].issued, { 'date-parts': [[2016, 4]] });
});

// Every field the model has, for the round trips.
const FULL = [
  rec({ type: 'article-journal', id: 'j1', author: [{ family: 'Gogh', given: 'Vincent', particle: 'van' }, { family: 'King', given: 'Martin Luther', suffix: 'Jr.' }, { literal: 'World Health Organization' }], title: 'Rivers of {Paris}: *Seine* & more', shortTitle: 'Rivers', container: 'Journal of Rivers', volume: '8', issue: '3', pages: '207-217', issued: { year: 2019, month: 5, day: 24 }, accessed: { year: 2020, month: 1, day: 2 }, doi: '10.1037/ppm0000185', url: 'https://example.org/a?b=1&c=2', note: 'A note', keepCase: true }),
  rec({ type: 'book', id: 'b1', author: ['Plato'], editor: ['Oliver, Mary Beth'], translator: ['Grossman, Edith'], title: 'Dialogues', edition: '2', volume: '3', publisher: 'Penguin', place: 'London', issued: { year: 2016, season: 'Spring' } }),
  rec({ type: 'chapter', id: 'c1', author: ['Dillard, James'], editor: ['Oliver, Mary', 'Raney, Arthur'], title: 'Currents', container: 'Media effects', pages: '115-129', publisher: 'Routledge', place: 'New York', edition: '4', issued: { year: 2020 } }),
  rec({ type: 'article-newspaper', id: 'n1', author: ['Carey, Ben'], title: 'Can we forget?', container: 'The New York Times', pages: 'A1', issued: { year: 2019, month: 3, day: 22 }, url: 'https://nyt.example/x' }),
  rec({ type: 'article-magazine', id: 'm1', author: ['Mag, Mo'], title: 'Mag piece', container: 'Wired', volume: '12', issue: '4', issued: { year: 2004, month: 4 } }),
  rec({ type: 'webpage', id: 'w1', author: ['Lundman, Susan'], title: 'Chili', container: 'eHow', publisher: 'Leaf', url: 'https://www.ehow.com/x.html', accessed: { year: 2015, month: 7, day: 6 } }),
  rec({ type: 'report', id: 'r1', author: [{ literal: 'Agency' }], title: 'Report', number: 'TR-9', publisher: 'Agency', place: 'Geneva', issued: { literal: 'in press' } }),
  rec({ type: 'thesis', id: 't1', author: ['Doe, Jane'], title: 'A thesis', genre: 'Doctoral dissertation', publisher: 'MIT', place: 'Cambridge', container: 'ProQuest', issued: { year: 2010 } }),
  rec({ type: 'paper-conference', id: 'p1', author: ['Conf, Ann'], editor: ['Chair, Carl'], title: 'A paper', container: 'Proc. of Things', pages: '1-8', publisher: 'ACM', place: 'Paris', issued: { year: 2018, month: 6 }, doi: '10.1145/1' }),
  rec({ type: 'video', id: 'v1', author: [{ literal: 'Some Channel' }], title: 'A video', container: 'YouTube', medium: 'Video', issued: { year: 2021, month: 3, day: 3 }, url: 'https://youtu.be/x' }),
];

test('round trips keep every field: model → BibTeX → model, RIS, CSL-JSON', () => {
  const strip = (list) => list.map(({ id, ...r }) => r);
  assert.deepEqual(strip(fromBibtex(toBibtex(FULL)).records), strip(FULL), 'BibTeX');
  assert.deepEqual(fromRis(toRis(FULL)).records, FULL, 'RIS');
  assert.deepEqual(fromCslJson(toCslJson(FULL)).records, FULL, 'CSL-JSON');
  // A file read in comes out the same when written again.
  const once = fromBibtex(BIB).records, again = fromBibtex(toBibtex(once)).records;
  assert.deepEqual(strip(again), strip(once), 'BibTeX file → model → BibTeX → model');
  assert.equal(toBibtex(fromBibtex(toBibtex(once)).records), toBibtex(once), 'BibTeX text is stable');
});

test('BibTeX keys: stable, ASCII, and told apart with a, b', () => {
  const r = rec({ type: 'book', author: ['Smith, Zadie'], title: 'Swing Time', issued: { year: 2020 } });
  assert.deepEqual(bibKeys([r]), ['smith2020swing']);
  assert.deepEqual(bibKeys([r, r, rec({ ...r, author: ['Ångström, A'] })]), ['smith2020swinga', 'smith2020swingb', 'angstrom2020swing']);
  assert.deepEqual(bibKeys([rec({ type: 'book', title: 'The' })]), ['anonndthe']);
});

test('detect picks the reader from the text, and the file name helps', () => {
  assert.equal(detect(BIB), 'bibtex');
  assert.equal(detect(RIS), 'ris');
  assert.equal(detect('[{"type":"book","title":"x"}]'), 'csl');
  assert.equal(detect('hello'), null);
  assert.equal(detect(''), null);
  assert.equal(importText('hello', 'refs.bib').kind, 'bibtex');
  assert.equal(importText('hello', 'notes.txt').kind, null);
});

// ---------- The store ----------

test('the store: survives broken JSON, odd shapes and a full storage, keeps lists before the half-typed entry', () => {
  assert.equal(STORE_KEY, 'whitewash-citations');
  for (const bad of ['', '{', 'null', '[]', '42', '{"lists":"x"}', '{"lists":[null,5,{"records":"x"}]}']) {
    const s = parseStore(bad);
    assert.ok(s.lists.length >= 1 && Array.isArray(s.lists[0].records), bad);
  }
  const s = parseStore(JSON.stringify({ style: 'mla9', current: 'b', lists: [{ id: 'a', name: 'Essay on rivers', records: [{ type: 'book', title: 'x' }, null, 'junk', { title: 5 }] }, { id: 'b', name: '', records: [] }, { id: 'a', name: 'Dup id' }], draft: { record: { title: 'half' }, editing: 'x' } }));
  assert.equal(s.style, 'mla9'); assert.equal(s.current, 'b');
  assert.equal(s.lists[0].records.length, 2);
  assert.equal(s.lists[1].name, 'List 2');
  assert.notEqual(s.lists[2].id, 'a', 'duplicate list ids are made unique');
  assert.equal(s.draft.editing, -1);
  const mem = new Map();
  const ok = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
  const store = emptyStore();
  store.lists[0].records.push(FULL[0]);
  assert.equal(saveStore(ok, store), 'saved');
  assert.deepEqual(loadStore(ok).lists[0].records, [FULL[0]]);
  let calls = 0;
  const tight = { getItem: () => null, setItem: (k, v) => { calls++; if (v.includes('"draft":{')) throw new Error('QuotaExceededError'); } };
  assert.equal(saveStore(tight, { ...store, draft: { record: FULL[1], editing: -1 } }), 'trimmed');
  assert.equal(saveStore({ setItem: () => { throw new Error('blocked'); } }, store), 'failed');
  assert.equal(saveStore(null, store), 'failed');
  assert.ok(loadStore({ getItem: () => { throw new Error('SecurityError'); } }).lists.length === 1);
  assert.ok(calls >= 2);
});

// ---------- Word, PDF and HTML ----------

const docXml = async (bytes) => new TextDecoder().decode(await unpack((await readZip(bytes)).get('word/document.xml')));

test('the list as Word: italics, a half-inch hanging indent, double spacing when asked, no stamps', async () => {
  const doc = listDocument([jackson, grady, who], 'apa7', { double: true });
  assert.equal(doc.blocks[0].runs[0].text, 'References');
  const files = await readZip(await toDocx(doc));
  const xml = await docXml(await toDocx(doc));
  assert.equal((xml.match(/<w:ind w:left="720" w:hanging="720"\/>/g) || []).length, 3);
  assert.equal((xml.match(/<w:spacing w:line="480" w:lineRule="auto"\/>/g) || []).length, 4, 'the heading is double spaced with the entries');
  assert.ok(!/Heading1/.test(xml.split('<w:body>')[1] || xml), 'the heading is a line of text the size of the entries, not a big heading');
  assert.match(xml, /<w:jc w:val="center"\/>.*<w:b\/>.*References/s, 'APA: centred and bold');
  assert.ok(!/<w:b\/>[^]*Works Cited/.test(await docXml(await toDocx(listDocument([jackson], 'mla9')))), 'MLA: centred, not bold');
  assert.match(xml, /w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/, 'one-inch margins');
  assert.match(xml, /<w:i\/><\/w:rPr><w:t xml:space="preserve">The psychology of prejudice: From attitudes to social action<\/w:t>/);
  assert.ok(![...files.keys()].some((k) => /docProps|core\.xml|app\.xml/.test(k)), 'no document properties written');
  const ieee = await docXml(await toDocx(listDocument([klaus], 'ieee')));
  assert.match(ieee, /\[1\]<\/w:t><w:tab\/>/, 'IEEE: the number, then a tab to the hanging indent');
  assert.ok(!/w:line="480"/.test(ieee), 'IEEE is never double spaced');
});

test('the hanging indent leaves existing documents unchanged', async () => {
  const plain = { blocks: [{ t: 'p', runs: [{ text: 'Hello' }] }, { t: 'p', indent: 1, runs: [{ text: 'Indented' }] }] };
  const xml = await docXml(await toDocx(plain));
  assert.ok(!/w:hanging/.test(xml));
  assert.equal(toHtmlBody(plain), '<p>Hello</p>\n<p>Indented</p>\n');
  assert.equal(toHtmlBody({ blocks: [{ t: 'p', hang: 36, line: 2, runs: [{ text: 'Ref', i: true }] }] }), '<p style="padding-left:36pt;text-indent:-36pt;line-height:2"><em>Ref</em></p>\n');
});

test('the list as a PDF: real italic font, later lines indented, numbers in their own column for IEEE, no producer or date', async () => {
  const long = rec({ ...jackson, title: 'The psychology of prejudice: From attitudes to social action and a great many other things that make this title run over the line' });
  const bytes = await toPdf(listDocument([long, grady], 'apa7'), libs);
  const pages = await pdfPages(bytes);
  const lines = pages[0].lines;
  const first = lines.findIndex((l) => l.spans.map((s) => s.text).join('').startsWith('Jackson'));
  assert.ok(first > 0);
  const x0 = lines[first].spans[0].x, x1 = lines[first + 1].spans[0].x;
  assert.ok(Math.abs(x1 - x0 - 36) < 2, 'second line 36 pt in: ' + x0 + ' → ' + x1);
  const { PDFDocument, PDFDict, PDFName } = await libs.pdfLib();
  const loaded = await PDFDocument.load(bytes, { updateMetadata: false });
  const fonts = loaded.context.enumerateIndirectObjects().map(([, o]) => o instanceof PDFDict && o.get(PDFName.of('BaseFont'))?.toString()).filter(Boolean);
  assert.ok(fonts.some((f) => /LiberationSerif-Italic/.test(f)), 'a real italic font: ' + fonts.join(', '));
  assert.deepEqual([loaded.getProducer(), loaded.getCreator(), loaded.getAuthor(), loaded.getCreationDate(), loaded.getModificationDate()], [undefined, undefined, undefined, undefined, undefined], 'nothing stamped');
  const ieee = await pdfPages(await toPdf(listDocument([klaus, duncombe], 'ieee'), libs));
  const rows = ieee[0].lines.filter((l) => /^\[\d\]/.test(l.spans[0].text));
  assert.equal(rows.length, 2);
  assert.ok(rows.every((l) => l.spans[1] && l.spans[1].x > l.spans[0].x + 20), 'text starts after the number');
});

test('plain text and clipboard HTML of a list', () => {
  const t = listText([zadie, satterfield], 'chicago17-notes');
  assert.ok(t.startsWith('Bibliography\n\nSatterfield, Susan.'));
  const h = listHtml([zadie], 'mla9', { double: true });
  assert.match(h, /<i>Swing Time<\/i>/);
  assert.match(h, /text-indent:-0\.5in/);
  assert.match(h, /line-height:2/);
  assert.match(listText([klaus], 'ieee'), /^References\n\n\[1\] B\. Klaus/);
});

test('sentence case keeps the names in a title that was typed in sentence case', () => {
  assert.equal(sentenceCase('The rise of Rome in the Mediterranean'), 'The rise of Rome in the Mediterranean');
  assert.equal(sentenceCase('Slavery and freedom in Texas and Louisiana'), 'Slavery and freedom in Texas and Louisiana');
  assert.equal(sentenceCase('chaos: making sense of Paris'), 'Chaos: Making sense of Paris', 'the first word and the word after a colon still get a capital');
  // Typed in title case: the capitals are the page's style, so they go, and the page is told which words went.
  assert.equal(sentenceCase('The Rise of Rome in the Mediterranean'), 'The rise of rome in the mediterranean');
  assert.deepEqual(loweredWords('The Rise of Rome in the Mediterranean'), ['Rise', 'Rome', 'Mediterranean']);
  assert.deepEqual(loweredWords('The rise of Rome'), []);
  assert.deepEqual(loweredWords('Pride And Prejudice'), ['Prejudice'], 'small words are not offered');
  const kept = protectWord('The Rise of Rome: Rome, Romes and {Rome}', 'Rome');
  assert.equal(kept, 'The Rise of {Rome}: {Rome}, Romes and {Rome}');
  assert.equal(sentenceCase(kept), 'The rise of Rome: Rome, romes and Rome');
  assert.equal(sentenceCased(rec({ type: 'book', title: 'T' }), 'apa7'), true);
  assert.equal(sentenceCased(rec({ type: 'book', title: 'T' }), 'ieee'), false, 'IEEE book titles are in title case');
  assert.equal(sentenceCased(rec({ type: 'article-journal', title: 'T' }), 'ieee'), true);
  assert.equal(sentenceCased(rec({ type: 'book', title: 'T', keepCase: true }), 'apa7'), false);
  assert.equal(sentenceCased(rec({ type: 'book', title: 'T' }), 'mla9'), false);
});

test('quotation marks and apostrophes print curly, web addresses are left alone', () => {
  const raw = (r, style) => reference(r, style).map((x) => x.text).join('');
  assert.match(raw(bagchi, 'mla9'), /^Bagchi, Alaknanda\. “Conflicting Nationalisms: The Voice of the Subaltern in Mahasweta Devi’s Bashai Tudu\.” Tulsa Studies in Women’s Literature,/);
  assert.match(raw(pears, 'harvard'), /^Pears, R\. and Shields, G\. \(2019\)/);
  const art = rec({ type: 'article-journal', author: ['Doe, Jo'], title: 'The "new" rivers of the \'90s', container: 'J', issued: { year: 2001 }, url: "https://example.org/a'b\"c" });
  assert.match(raw(art, 'harvard'), /‘The “new” rivers of the ’90s’, J\./);
  assert.match(raw(art, 'mla9'), /“The ‘New’ Rivers of the ’90s\.”/);
  assert.ok(raw(art, 'harvard').includes("https://example.org/a'b\"c"), 'the address keeps its own marks');
  assert.equal(inText(rec({ type: 'article-newspaper', title: 'Rivers rise again' , issued: { year: 2020 } }), 'apa7').map((x) => x.text).join(''), '(“Rivers Rise Again,” 2020)');
  const notes = chicagoNotes(satterfield, { page: '170' });
  assert.match(notes.full.map((x) => x.text).join(''), /^Susan Satterfield, “Livy and the Pax Deum,” /);
});

// The cases below are the shapes that 550 real exports (Zotero, Mendeley, JabRef, EndNote, BibDesk) showed up.
test('BibTeX as reference managers really write it', () => {
  const one = (text) => { const got = fromBibtex(text); assert.equal(got.records.length, 1, JSON.stringify(got.skipped)); return got.records[0]; };
  // JabRef's own fields, EndNote's entries with no key, keys with brackets, a commented-out field.
  assert.equal(one('@article{a, __markedentry = {[jo:6]}, title = {T}, author = {Doe, Jo}, date+an = {x}}').title, 'T');
  assert.equal(one('@article{\n   author = {Huang, Y. and Mucke, L.},\n   title = {Alzheimer mechanisms},\n   year = {2012}\n}').author.length, 2);
  assert.equal(one('@book{smith(2020)a, title = {T}, author = {Smith, A}}').id, 'smith(2020)a');
  assert.equal(one('@article{k,\n  % note = {off},\n  title = {T},\n  author = {Doe, Jo}\n}').title, 'T');
  // Mendeley: braces, underscores and dollars escaped a second time.
  assert.equal(one('@article{k, title = {Trip Purpose Estimation with {\\{}NHTS{\\}} Add-On Data}, author = {Lu, Y}}').title, 'Trip Purpose Estimation with {NHTS} Add-On Data');
  assert.equal(one('@article{k, title = {Growth of Ga{\\_}\\{2\\}O{\\_}\\{3\\} and Cu{\\$}{\\_}2{\\$}O films}, author = {Lu, Y}}').title, 'Growth of Ga₂O₃ and Cu₂O films');
  assert.equal(one('@article{k, title = {PM{\\textless}sub{\\textgreater}2.5{\\textless}/sub{\\textgreater} and CO<sub>2</sub>}, author = {Lu, Y}}').title, 'PM2.5 and CO₂');
  assert.equal(one('@misc{k, title = {T}, author = {Lu, Y}, url = {http://www.audit.gov.uk/docs/nr{\\_}101007{\\_}travel.rtf http://other.example/}}').url, 'http://www.audit.gov.uk/docs/nr_101007_travel.rtf');
  assert.equal(one('@misc{k, title = {T}, author = {Lu, Y}, url = {u:{\\%}5CSantiago{\\%}5CProjects{\\%}5Cfile.pdf}}').url, undefined, 'a path on a disk is not a web address');
  const how = one('@misc{k, title = {Cryst}, author = {Eick, B}, howpublished = {\\href{https://www.math.example.de/~gaehler/gap/packages.php}{\\texttt{https://www.math.example.de/\\~{}gaehler/gap/packages.php}}}}');
  assert.equal(how.url, 'https://www.math.example.de/~gaehler/gap/packages.php');
  assert.equal(how.medium, undefined);
  assert.equal(one('@article{k, title = {T}, author = {Lu, Y}, howpublished = {Print}}').medium, undefined, 'an article has no format in brackets');
  // Maths, Greek and marks over a digit.
  assert.equal(one('@article{k, title = {Co$_{2}$FeAl in $\\alpha$-phase at 10$^{-3}$ and (000\\=1) faces of In\\textsubscript{2}O\\textsubscript{3}}, author = {Wu, Y}}').title, 'Co₂FeAl in α-phase at 10⁻³ and (0001̄) faces of In₂O₃');
  assert.equal(delatex('\\alpha-synuclein and \\beta{}-amyloid'), 'α-synuclein and β-amyloid');
  // biblatex: long-form names and date ranges.
  const long = one('@article{k, title = {SciPy}, author = {Virtanen, Pauli and family=van der Walt, given=Stéfan J., prefix=van der, useprefix=true}, date = {2020-02-03/..}}');
  assert.deepEqual(long.author[1], { family: 'van der Walt', given: 'Stéfan J.', particle: 'van der' });
  assert.deepEqual(long.issued, { year: 2020, month: 2, day: 3 });
  // Pages and editions as people type them.
  const pp = one('@inproceedings{k, title = {T}, author = {Dixon, K}, booktitle = {Annual Meeting}, pages = {pp 77---84}, edition = {1st ed..}}');
  assert.equal(pp.pages, '77-84');
  assert.equal(ref(pp, 'apa7'), 'Dixon, K. (n.d.). T. In *Annual Meeting* (pp. 77–84).', 'no "pp. pp"');
  assert.equal(ref(rec({ type: 'book', author: ['Foley, B'], title: 'T', edition: '1st ed..', issued: { year: 2019 } }), 'apa7'), 'Foley, B. (2019). *T*.', 'a first edition is not named');
});

test('one stray brace costs a field, not the entry or the ones after it', () => {
  const text = '@article{Braun:2008dw,\n  title = {Using Thematic Analysis in Psychology},\n  author = {Braun, Virginia and Clarke, Victoria},\n  year = 2008,\n  publisher = {Taylor {{\\&} Francis Group},\n  doi = {10.1191/1478088706qp063oa},\n  abstract = {A method {with} braces\n  over two lines},\n}\n\n@book{next, title = {After}, author = {Doe, Jo}, year = 2001}\n';
  const got = fromBibtex(text);
  assert.equal(got.records.length, 2, JSON.stringify(got.skipped));
  assert.equal(got.skipped.length, 0);
  assert.equal(got.records[0].publisher, 'Taylor & Francis Group');
  assert.equal(got.records[0].doi, '10.1191/1478088706qp063oa');
  assert.match(got.notes[0], /Braun:2008dw: a \{ in “publisher” is never closed/);
  assert.equal(got.records[1].title, 'After');
  // A value that really is never closed and has no field after it is still skipped, with the reason.
  const bad = fromBibtex('@book{bad, title = {Never closed,\n year=2000}\n@article{ok, title={Fine}, author={Roe, R}, journal={J}, year=2002}');
  assert.equal(bad.records.length, 1);
  assert.equal(bad.skipped.length, 1);
});

test('titles from publishers and Crossref: markup becomes italics, real sub- and superscripts and plain text', () => {
  assert.equal(demarkup('The <i>Drosophila</i> genome &amp; H<sub>2</sub>O at 10<sup>-3</sup> <scp>nasa</scp>'), 'The *Drosophila* genome & H₂O at 10⁻³ nasa');
  assert.equal(demarkup('Electric-Field Dependent <mml:math xmlns:mml="x"><mml:mi>g</mml:mi></mml:math>-Factor'), 'Electric-Field Dependent g-Factor');
  assert.equal(demarkup('p < 0.05 and a > b'), 'p < 0.05 and a > b', 'a real less-than sign is not a tag');
  assert.equal(demarkup('Caf&#233; &#x41;'), 'Café A');
  const got = fromCslJson(JSON.stringify({ items: [{ type: 'journal-article', title: ['Mobile <i>Salmonella</i> elements'], 'container-title': ['Nature'], author: [{ given: 'A.', family: 'Doe', sequence: 'first', affiliation: [] }, { name: 'The Consortium' }], published: { 'date-parts': [[2013, 8, 7]] }, page: '495-499', DOI: '10.1038/nature12373', URL: 'http://dx.doi.org/10.1038/nature12373' }] }));
  const r = got.records[0];
  assert.equal(r.title, 'Mobile *Salmonella* elements');
  assert.equal(r.container, 'Nature');
  assert.deepEqual(r.author[1], { literal: 'The Consortium' });
  assert.deepEqual(r.issued, { year: 2013, month: 8, day: 7 });
  assert.equal(plainUrl('www.example.org/a_b'), 'www.example.org/a_b');
  assert.equal(plainUrl('C:\\Users\\me\\file.pdf'), '');
});

test('RIS as EndNote, Zotero and publisher sites write it', () => {
  const endnote = fromRis('TY  - JOUR\nAU  - Grady, Jessica Stoltzfus\nAU  - Her, Malina\nPY  - 2019\nDA  - May 24\nTI  - Emotions in storybooks\nT2  - Psychology of Popular Media Culture\nM3  - Article\nSP  - 207-217\nVL  - 8\nIS  - 3\nER  - \n').records[0];
  assert.deepEqual(endnote.issued, { year: 2019, month: 5, day: 24 });
  assert.equal(endnote.medium, undefined, '"Article" is not printed in brackets after the title');
  assert.equal(endnote.pages, '207-217');
  const zotero = fromRis('TY  - JOUR\nTI  - CO<sub>2</sub> &amp; rivers\nAU  - Doe, Jo\nDA  - 2019///\nPY  - 2019\nM3  - doi:10.1037/ppm0000185\nUR  - https://a.example/x; https://b.example/y\nY2  - 2020/01/02/14:05:12\nER  - \n').records[0];
  assert.equal(zotero.title, 'CO₂ & rivers');
  assert.equal(zotero.doi, 'doi:10.1037/ppm0000185');
  assert.equal(zotero.url, 'https://a.example/x');
  assert.deepEqual(zotero.accessed, { year: 2020, month: 1, day: 2 });
});

test('an entry with nothing but an editor, or nothing but an address, still shows in the list', () => {
  const lone = rec({ type: 'chapter', editor: [{ literal: 'Xxx' }] });
  for (const style of STYLE_IDS) assert.ok(plainText(reference(lone, style)).includes('Xxx'), style);
  const bare = rec({ type: 'webpage', url: 'https://example.org/page' });
  for (const style of STYLE_IDS) assert.ok(plainText(reference(bare, style)).length > 0, style);
  assert.equal(formatList([lone, bare], 'apa7').length, 2);
});

// ---------- EndNote and PubMed files, DOIs through a proxy, article numbers ----------

const ENW = `%0 Journal Article
%A LeCun, Yann
%A Bengio, Yoshua
%T Deep learning
%J Nature
%V 521
%N 7553
%P 436-444
%D 2015
%8 May 28
%R 10.1038/nature14539

%0 Book Section
%A World Health Organization,
%E Smith, Jane
%T A chapter
%B The big book
%I Oxford University Press
%C Oxford
%D 2010
%P 1-20
%7 2nd

%0 Thesis
%A Doe, John
%T Something deep
%I University of Tokyo
%D 2019
%9 Doctoral dissertation

%0 Strange Thing
%T Only a title
`;
const NBIB = `PMID- 26017442
OWN - NLM
DP  - 2015 May 28
TI  - Deep learning. A very long title that wraps onto the
      next line.
PG  - 436-44
LID - 10.1038/nature14539 [doi]
FAU - LeCun, Yann
AU  - LeCun Y
FAU - Bengio, Yoshua
AU  - Bengio Y
CN  - The ABC Group
JT  - Nature
TA  - Nature
VI  - 521
IP  - 7553
PT  - Journal Article

PMID- 29596476
TI  - Group study.
PG  - e0193972
AU  - Smith JA
JT  - PloS one
DP  - 2018 Spring
VI  - 13

PMID- 20301295
TI  - Cystic fibrosis.
BTI - GeneReviews
FED - Adam, Margaret P
PB  - University of Washington
PL  - Seattle (WA)
DP  - 1993
PT  - Review
`;

test('EndNote .enw: types, people, organisations, dates; round trip through RIS', () => {
  assert.equal(detect(ENW), 'endnote');
  const got = importText(ENW, 'refs.enw');
  assert.equal(got.kind, 'endnote');
  const [a, ch, th, odd] = got.records;
  assert.equal(a.type, 'article-journal');
  assert.deepEqual(a.author.map((p) => p.family), ['LeCun', 'Bengio']);
  assert.equal(a.container, 'Nature'); assert.equal(a.issue, '7553'); assert.equal(a.pages, '436-444');
  assert.deepEqual(a.issued, { year: 2015, month: 5, day: 28 });
  assert.equal(a.doi, '10.1038/nature14539');
  assert.equal(ch.type, 'chapter');
  assert.deepEqual(ch.author, [{ literal: 'World Health Organization' }]);
  assert.equal(ch.editor[0].family, 'Smith'); assert.equal(ch.container, 'The big book'); assert.equal(ch.place, 'Oxford'); assert.equal(ch.edition, '2nd');
  assert.equal(th.type, 'thesis'); assert.equal(th.genre, 'Doctoral dissertation'); assert.equal(th.publisher, 'University of Tokyo');
  assert.equal(odd.type, 'book'); assert.equal(got.notes.length, 1);
  assert.deepEqual(fromRis(toRis(got.records)).records, got.records);
  assert.match(plainText(reference(a, 'apa7')), /^LeCun, Y\., & Bengio, Y\. \(2015\)\. Deep learning\. Nature, 521\(7553\), 436–444\. https:\/\/doi\.org\/10\.1038\/nature14539$/);
  assert.deepEqual(fromEndnote('%T\n%A\n').records, []);
});

test('PubMed .nbib: full names, wrapped lines, short page ranges, article numbers, seasons, books', () => {
  assert.equal(detect(NBIB), 'nbib');
  const got = importText(NBIB, 'pubmed.nbib');
  assert.equal(got.kind, 'nbib');
  const [a, b, c] = got.records;
  assert.equal(a.title, 'Deep learning. A very long title that wraps onto the next line');
  assert.deepEqual(a.author, [{ family: 'LeCun', given: 'Yann' }, { family: 'Bengio', given: 'Yoshua' }, { literal: 'The ABC Group' }]);
  assert.equal(a.pages, '436-444'); assert.equal(a.doi, '10.1038/nature14539'); assert.equal(a.container, 'Nature');
  assert.deepEqual(a.issued, { year: 2015, month: 5, day: 28 });
  assert.equal(b.author[0].given, 'J. A.'); assert.equal(b.number, 'e0193972'); assert.equal(b.pages, undefined);
  assert.deepEqual(b.issued, { year: 2018, season: 'Spring' });
  assert.equal(c.type, 'chapter'); assert.equal(c.title, 'Cystic fibrosis'); assert.equal(c.container, 'GeneReviews'); assert.equal(c.publisher, 'University of Washington'); assert.equal(c.editor[0].family, 'Adam');
  assert.deepEqual(fromRis(toRis(got.records)).records, got.records);
  assert.equal(medlinePages('1201-9'), '1201-1209');
  assert.equal(medlinePages('S12-5'), 'S12-S15');
  assert.equal(medlinePages('e123'), 'e123');
  assert.deepEqual(fromNbib('').records, []);
});

test('EndNote and PubMed readers stay fast on hostile input', () => {
  const t0 = performance.now();
  fromEndnote('%0 Journal Article\n' + '%A '.repeat(30000) + '\n' + 'x\n'.repeat(30000));
  fromNbib('PMID- 1\n' + 'AU  - ' + 'A '.repeat(30000) + '\n' + '      wrap\n'.repeat(30000));
  medlinePages('1'.repeat(10000) + '-' + '2'.repeat(10000));
  assert.ok(performance.now() - t0 < 1500, 'took ' + Math.round(performance.now() - t0) + ' ms');
});

test('cleanDoi: library proxies, doi.org forms and encoded links', () => {
  for (const [given, want] of [
    ['https://doi-org.ezproxy.lib.example.edu/10.1037/rev0000126', '10.1037/rev0000126'],
    ['https://doi.org.proxy.lib.example.ac.uk/10.1037/rev0000126', '10.1037/rev0000126'],
    ['https://login.ezproxy.example.edu/login?url=https://doi.org/10.1037/rev0000126', '10.1037/rev0000126'],
    ['https://ezproxy.example.edu/login?url=https%3A%2F%2Fdoi.org%2F10.1037%2Frev0000126', '10.1037/rev0000126'],
    ['doi.org/10.1000/xyz', '10.1000/xyz'],
    ['https://dx.doi.org/10.1000/xyz.', '10.1000/xyz'],
    ['DOI 10.1000/abc(12)', '10.1000/abc(12)'],
    ['(10.1000/abc)', ''],
    ['https://example.com/article/10', ''],
  ]) assert.equal(cleanDoi(given), want, given);
});

test('article numbers print in every style', () => {
  const r = normalize({ type: 'article-journal', author: [{ family: 'Smith', given: 'Jane' }], title: 'Pools', container: 'PLOS ONE', volume: '13', issue: '3', number: 'e0193972', issued: { year: 2018 } });
  assert.match(plainText(reference(r, 'apa7')), /PLOS ONE, 13\(3\), Article e0193972\./);
  assert.match(plainText(reference(r, 'ieee')), /Art\. no\. e0193972/);
  for (const s of ['mla9', 'chicago17-author-date', 'chicago17-notes', 'harvard']) if (STYLE_IDS.includes(s)) assert.match(plainText(reference(r, s)), /e0193972/, s);
});
