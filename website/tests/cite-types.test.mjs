// The nine styles and the source types beyond the first ten: every type in every style, annotated bibliographies,
// OSCOLA's tables, notes and in-text forms, and the new fields through BibTeX, RIS and CSL-JSON.
import test from 'node:test';
import assert from 'node:assert/strict';
import { TYPES, TYPE_GROUPS, normalize, shortJournalName, journalCount, splitNames, hasEtal, parseName, arrange } from '../dist/cite-model.js';
import { STYLE_IDS, reference, inText, listTitle, listDocument, listText, listHtml, formatList, fieldsFor, missing, canDouble, annotationIndent, oscolaShort, vancouverPages } from '../dist/cite-styles.js';
import { importText, toBibtex, toRis, toCslJson } from '../dist/cite-import.js';
import { parseStore, emptyStore } from '../dist/cite-store.js';
import { parseReference } from '../dist/cite-parse.js';
import { toDocx } from '../dist/docx-write.js';
import { readZip, unpack } from '../dist/office-zip.js';
import { RECORDS, PRINTED } from './fixtures/cite-types.mjs';

const show = (runs) => runs.map((r) => r.italic ? '*' + r.text + '*' : r.sup ? '^' + r.text : r.text).join('');

test('types: 24 in five groups, the first ten first', () => {
  assert.equal(TYPES.length, 24);
  assert.deepEqual(TYPE_GROUPS, ['Written', 'Online', 'Audio and video', 'Law', 'Other']);
  assert.deepEqual(TYPES.slice(0, 10).map((t) => t.id), ['book', 'chapter', 'article-journal', 'article-newspaper', 'article-magazine', 'webpage', 'report', 'thesis', 'paper-conference', 'video']);
  for (const t of TYPES) assert.ok(TYPE_GROUPS.includes(t.group), t.id);
  // Within each group the first ten keep their order ahead of the new ones.
  for (const g of TYPE_GROUPS) {
    const ids = TYPES.filter((t) => t.group === g).map((t) => TYPES.indexOf(t));
    assert.deepEqual(ids, [...ids].sort((a, b) => a - b));
  }
  assert.equal(STYLE_IDS.length, 9);
});

test('types: every type in every style, entry and citation', () => {
  assert.equal(Object.keys(PRINTED).length, 24);
  assert.deepEqual(new Set(Object.values(RECORDS).map((r) => r.type)), new Set(TYPES.map((t) => t.id)));
  for (const [key, byStyle] of Object.entries(PRINTED)) {
    const r = normalize(RECORDS[key]);
    for (const style of STYLE_IDS) {
      assert.equal(show(reference(r, style, { number: 1 })), byStyle[style][0], key + ' in ' + style);
      assert.equal(show(inText(r, style, { context: { number: 1 } })), byStyle[style][1], key + ' cited in ' + style);
    }
  }
});

test('types: documented forms the manuals print', () => {
  const p = (r, s) => show(reference(normalize(r), s, { number: 1 }));
  assert.equal(PRINTED.ai.apa7[0], 'OpenAI. (2023). *ChatGPT* (Mar 14 version) [Large language model]. https://chat.openai.com/chat');
  assert.equal(PRINTED.journal.ama11[0], 'Saha S, Saint S, Christakis DA. Impact factor: a valid measure of journal quality? *J Med Libr Assoc*. 2003;91(1):42-46. doi:10.1234/jmla.91.1.42');
  assert.equal(PRINTED.journal.vancouver[0], 'Saha S, Saint S, Christakis DA. Impact factor: a valid measure of journal quality? J Med Libr Assoc. 2003 Jan;91(1):42-6. doi: 10.1234/jmla.91.1.42');
  assert.equal(PRINTED.book.oscola4[0], 'Endicott T, *Administrative Law* (4th edn, OUP 2018)');
  assert.equal(PRINTED.book.oscola4[1], 'Timothy Endicott, *Administrative Law* (4th edn, OUP 2018).');
  assert.equal(PRINTED.case1.oscola4[1], '*Corr v IBC Vehicles Ltd* [2008] UKHL 13, [2008] 1 AC 884.');
  // Harvard and Bluebook law forms.
  assert.equal(p({ type: 'legal-case', title: 'Page v Smith', container: 'AC', pages: '155', issued: { year: 1996 }, squareYear: true }, 'harvard'), '*Page v Smith* [1996] AC 155.');
  assert.match(p({ type: 'legislation', title: 'Human Rights Act 1998', number: 'c. 42', url: 'https://www.legislation.gov.uk/ukpga/1998/42', accessed: { year: 2024, month: 1, day: 5 } }, 'harvard'), /^Human Rights Act 1998, c\. 42\. Available at: https:\/\/www\.legislation\.gov\.uk\/ukpga\/1998\/42 \(Accessed: 5 January 2024\)\.$/);
  assert.match(p({ type: 'legal-case', title: 'Brown v. Board of Education', volume: '347', container: 'U.S.', pages: '483', issued: { year: 1954 } }, 'apa7'), /^Brown v\. Board of Education, 347 U\.S\. 483 \(1954\)\.$/);
  // Harvard (Cite Them Right) lists a film and an episode by title, and names what a thing is in square brackets.
  assert.equal(PRINTED.film.harvard[0], '*The hurt locker* (2008) Directed by Kathryn Bigelow. [Feature film]. Voltage Pictures.');
  assert.equal(PRINTED.film.harvard[1], '(*The hurt locker*, 2008)');
  assert.equal(PRINTED.tv.harvard[0], '‘Treehouse of horror V’ (1994) *The Simpsons*, Series 6, episode 6. Fox, 30 October.');
  assert.equal(PRINTED.blog.harvard[0], 'Klymkowsky, M. (2018) ‘Can we talk scientifically about free will?’, *Sci-Ed*, 15 September. Available at: https://blogs.plos.org/scied/2018/09/15/free-will/.');
  assert.equal(PRINTED.ai.harvard[0], 'OpenAI (2023) *ChatGPT* (Mar 14 version) [Large language model]. Available at: https://chat.openai.com/chat.');
  assert.equal(PRINTED.interview.harvard[0], 'Morrison, T. (1993) ‘Toni Morrison on her novels’. Interview with Toni Morrison. Interviewed by Charlie Rose for *Charlie Rose*, 7 May.');
  // APA keeps the name of a show as typed, and lists a case in plain type.
  assert.match(PRINTED.podcast.apa7[0], /In \*This American Life\*\. WBEZ Chicago\./);
  assert.match(PRINTED.tv.apa7[0], /\(Executive Producer\), \*The Simpsons\*\. Fox\.$/);
  assert.equal(PRINTED.case1.apa7[0], 'Corr v IBC Vehicles Ltd, [2008] UKHL 13, [2008] 1 AC 884.');
  assert.equal(PRINTED.pres.ama11[0], 'Evans AC Jr. Gun violence: an event on the power of community. Presented at: APA 2019 Convention; August 8, 2019; Chicago, IL, United States.');
  // AMA: seven or more authors print three and et al; Vancouver: more than six print six and et al.
  const seven = { type: 'article-journal', author: ['Aa, A.', 'Bb, B.', 'Cc, C.', 'Dd, D.', 'Ee, E.', 'Ff, F.', 'Gg, G.'], title: 'Seven', container: 'Lancet', volume: '1', pages: '1-2', issued: { year: 2012 } };
  assert.match(p(seven, 'ama11'), /^Aa A, Bb B, Cc C, et al\. /);
  assert.match(p(seven, 'vancouver'), /^Aa A, Bb B, Cc C, Dd D, Ee E, Ff F, et al\. /);
  assert.equal(vancouverPages('2095-2128'), '2095-128');
  assert.equal(vancouverPages('42-46'), '42-6');
});

test('in-text: AMA superscript, Vancouver number, OSCOLA first and later notes, APA personal communication', () => {
  const r = normalize(RECORDS.journal);
  assert.deepEqual(inText(r, 'ama11', { page: '23', context: { number: 4 } }), [{ text: '4(p23)', sup: true }]);
  assert.equal(show(inText(r, 'vancouver', { page: '23', context: { number: 4 } })), '(4, p. 23)');
  const book = normalize(RECORDS.book);
  assert.equal(show(inText(book, 'oscola4', { short: true, page: '45', context: { note: 1 } })), 'Endicott (n 1) 45.');
  assert.equal(show(oscolaShort(normalize(RECORDS.case1), { page: '45', note: 3 })), '*Corr* (n 3) 45.');
  const personal = normalize({ type: 'interview', author: ['Doe, John'], personal: true, issued: { year: 2020, month: 5, day: 3 } });
  for (const s of ['apa7', 'ama11', 'vancouver']) {
    assert.deepEqual(reference(personal, s), [], s + ' leaves it out of the list');
    assert.equal(show(inText(personal, s)), '(J. Doe, personal communication, May 3, 2020)');
    assert.ok(missing(personal, s).some((m) => /in the text only/.test(m)));
  }
  assert.ok(reference(personal, 'mla9').length, 'MLA lists a personal interview');
  // A numbered style numbers entries in the order they were added, and a personal interview takes no number.
  const list = formatList([RECORDS.book, personal, RECORDS.journal].map(normalize), 'vancouver');
  assert.deepEqual(list.map((e) => e.label), ['1.', '2.']);
});

test('in-text: OSCOLA and Bluebook-style law citations in the other styles', () => {
  const brown = normalize({ type: 'legal-case', title: 'Brown v. Board of Education', volume: '347', container: 'U.S.', pages: '483', issued: { year: 1954 } });
  assert.match(show(inText(brown, 'apa7')), /Brown v\. Board of Education.*1954/);
  assert.match(show(inText(brown, 'mla9')), /Brown/);
  assert.equal(show(inText(normalize(RECORDS.act), 'oscola4')), 'Human Rights Act 1998, s 15(1)(b).');
});

test('annotated bibliography: under each entry, in every saved form, with its own title', () => {
  const records = [
    normalize({ ...RECORDS.book, annotation: 'A clear account of judicial review.\n\nThe chapters on remedies are the strongest.' }),
    normalize(RECORDS.journal),
  ];
  assert.equal(records[0].annotation, 'A clear account of judicial review.\n\nThe chapters on remedies are the strongest.');
  assert.equal(listTitle('apa7', { annotated: true }), 'Annotated Bibliography');
  assert.equal(listTitle('oscola4', { annotated: true }), 'Bibliography');
  for (const style of STYLE_IDS) {
    const doc = listDocument(records, style);
    const text = doc.blocks.map((b) => b.runs.map((r) => r.text).join(''));
    if (style !== 'oscola4') assert.equal(text[0], 'Annotated Bibliography', style);
    const at = text.indexOf('A clear account of judicial review.');
    assert.ok(at > 0, style + ': the annotation is in the Word and PDF list');
    assert.equal(text[at + 1], 'The chapters on remedies are the strongest.', 'paragraphs kept');
    assert.equal(doc.blocks[at].indent, style === 'mla9' ? 4 : 2, style + ': half an inch in (an inch in MLA)');
    assert.equal(doc.blocks[at].hang, undefined);
    const plain = listText(records, style);
    assert.match(plain, new RegExp('\\n\\n' + ' '.repeat(annotationIndent(style) * 8) + 'A clear account'));
    assert.match(listHtml(records, style), /A clear account of judicial review\.<\/p><p style="[^"]*">The chapters on remedies/);
    // Turned off: no annotation and the usual title.
    const off = listDocument(records, style, { annotations: false });
    assert.ok(!off.blocks.some((b) => b.runs.some((r) => /clear account/.test(r.text))), style);
    assert.ok(!listText(records, style, { annotations: false }).includes('clear account'));
    if (style !== 'oscola4') assert.equal(off.blocks[0].runs[0].text, listTitle(style));
  }
  // Same spacing as the entries when double spacing is asked for.
  const dbl = listDocument(records, 'apa7', { double: true });
  assert.ok(dbl.blocks.filter((b) => b.indent).every((b) => b.line === 2));
  assert.ok(canDouble('apa7') && !canDouble('oscola4'));
  assert.ok(fieldsFor('book', 'apa7').includes('annotation') && fieldsFor('legal-case', 'oscola4').includes('annotation'));
});

test('annotated bibliography: the Word file holds the annotation and no producer or date', async () => {
  const doc = listDocument([normalize({ ...RECORDS.book, annotation: 'Short note on the book.' })], 'mla9');
  const files = await readZip(await toDocx(doc));
  const xml = new TextDecoder().decode(await unpack(files.get('word/document.xml')));
  assert.match(xml, /Short note on the book\./);
  assert.match(xml, /w:ind w:left="1440"/, 'an inch in');
  const core = files.get('docProps/core.xml') ? new TextDecoder().decode(await unpack(files.get('docProps/core.xml'))) : '';
  assert.ok(!/dc:creator>[^<]|<dcterms:created/.test(core));
});

test('OSCOLA: tables of cases and legislation, then the bibliography, each only when it has entries', () => {
  const records = [RECORDS.book, RECORDS.case1, RECORDS.act, { type: 'legal-case', title: 'Alpha v Beta', container: 'QB', pages: '1', issued: { year: 1990 }, squareYear: true }].map(normalize);
  const heads = listDocument(records, 'oscola4').blocks.filter((b) => !b.hang && !b.indent).map((b) => b.runs[0].text);
  assert.deepEqual(heads, ['Table of cases', 'Table of legislation', 'Bibliography']);
  const lines = listText(records, 'oscola4').split('\n\n');
  assert.deepEqual(lines.map((l) => l.trim()).slice(0, 3), ['Table of cases', 'Alpha v Beta [1990] QB 1', 'Corr v IBC Vehicles Ltd [2008] UKHL 13, [2008] 1 AC 884']);
  assert.deepEqual(listDocument([RECORDS.book].map(normalize), 'oscola4').blocks.filter((b) => !b.hang).map((b) => b.runs[0].text), ['Bibliography']);
  assert.deepEqual(listDocument([RECORDS.act].map(normalize), 'oscola4').blocks.filter((b) => !b.hang).map((b) => b.runs[0].text), ['Table of legislation']);
  assert.deepEqual(formatList(records, 'oscola4').map((e) => e.part), [0, 0, 1, 2]);
});

test('journal short names: the field, the built-in table and the styles that use it', () => {
  assert.ok(journalCount() >= 100 && journalCount() <= 150);
  assert.equal(shortJournalName('Journal of the American Medical Association'), 'JAMA');
  assert.equal(shortJournalName('the new england journal of medicine'), 'N Engl J Med');
  assert.equal(shortJournalName('Journal of Things Nobody Reads'), '');
  for (const s of STYLE_IDS) assert.ok(fieldsFor('article-journal', s).includes('containerShort'), s);
  const r = normalize({ ...RECORDS.journal });
  assert.match(show(reference(r, 'ieee')), /J Med Libr Assoc/);
  assert.match(show(reference(r, 'apa7')), /Journal of the Medical Library Association/, 'APA keeps the full name');
  delete r.containerShort;
  assert.match(show(reference(r, 'ama11')), /\*Journal of the Medical Library Association\*/, 'without a short name the full one is used');
});

test('names: "and others", et al. and suffixes', () => {
  assert.equal(parseName('Smith, John, Jr.').suffix, 'Jr.');
  assert.equal(parseName('John Smith, Jr.').family, 'Smith');
  assert.equal(parseName('John Smith, Jr.').suffix, 'Jr.');
  assert.deepEqual(splitNames('Ann Lee, Bo Chen, et al.').map((p) => p.family), ['Lee', 'Chen']);
  assert.ok(hasEtal('Ann Lee, Bo Chen, et al.') && hasEtal('Lee and others') && !hasEtal('Lee and Chen'));
  const bib = importText('@article{a, author = {Lee, Ann and Chen, Bo and others}, title = {T}, journal = {J}, year = {2020}}').records[0];
  assert.deepEqual(bib.author.map((p) => p.family), ['Lee', 'Chen']);
  assert.equal(bib.etal, true);
  assert.match(show(reference(bib, 'apa7')), /^Lee, A\., Chen, B\., et al\./);
  assert.match(toBibtex([bib]), /author = \{Lee, Ann and Chen, Bo and others\}/);
  const jr = importText('@book{b, author = {Smith, Jr., John}, title = {T}, publisher = {P}, year = {2001}}').records[0];
  assert.equal(jr.author[0].suffix, 'Jr.');
});

test('files: new types, roles, annotations and short names survive BibTeX, RIS and CSL-JSON', () => {
  const all = Object.values(RECORDS).map((r, i) => normalize({ ...r, id: 'r' + i, annotation: i % 3 ? '' : 'Note ' + i + '.\n\nSecond paragraph.' }));
  const keys = ['type', 'title', 'container', 'containerShort', 'number', 'volume', 'publisher', 'annotation', 'aiChat', 'squareYear', 'handle', 'section'];
  for (const [kind, write] of [['bibtex', toBibtex], ['ris', toRis], ['csl', toCslJson]]) {
    const back = importText(write(all)).records;
    assert.equal(back.length, all.length, kind);
    all.forEach((r, i) => {
      for (const k of keys) {
        if (kind === 'ris' && k === 'handle') continue;
        assert.deepEqual(back[i][k] ?? '', r[k] ?? '', kind + ' ' + r.type + ' ' + k);
      }
      for (const role of ['author', 'editor', 'director', 'host', 'interviewer']) {
        if (kind === 'ris' && ['producer'].includes(role)) continue;
        assert.equal((back[i][role] || []).length, (r[role] || []).length, kind + ' ' + r.type + ' ' + role);
      }
    });
  }
  // BibTeX annote, RIS N1 and CSL note carry the annotation.
  assert.match(toBibtex([all[0]]), /annote = \{Note 0\./);
  assert.match(toRis([all[0]]), /^N1  - Note 0\./m);
  assert.equal(JSON.parse(toCslJson([all[0]]))[0].note, 'Note 0.\n\nSecond paragraph.');
  assert.equal(importText('@book{x, title = {T}, annotation = {Read me.}}').records[0].annotation, 'Read me.');
  assert.equal(importText('TY  - JOUR\nTI  - T\nT2  - Journal of Short Things\nJ2  - J Short\nN1  - A note.\nER  - ').records[0].containerShort, 'J Short');
  assert.equal(importText(JSON.stringify([{ type: 'article-journal', title: 'T', 'container-title-short': 'Short J' }])).records[0].containerShort, 'Short J');
});

test('store: the annotations tick is kept and on by default', () => {
  assert.equal(emptyStore().annotations, true);
  assert.equal(parseStore(JSON.stringify({ lists: [{ id: 'a', name: 'A', records: [] }], annotations: false })).annotations, false);
  assert.equal(parseStore(JSON.stringify({ lists: [{ id: 'a', name: 'A', records: [] }] })).annotations, true);
  const r = parseStore(JSON.stringify({ lists: [{ id: 'a', name: 'A', records: [{ type: 'podcast', title: 'T', host: ['Glass, Ira'], annotation: 'x'.repeat(9000) }] }] })).lists[0].records[0];
  assert.equal(r.type, 'podcast'); assert.equal(r.host[0].family, 'Glass'); assert.equal(r.annotation.length, 5000);
});

test('reader: shapes that used to go wrong', () => {
  const read = (t) => parseReference(t);
  let g = read('Deci, Edward L., and Richard M. Ryan. "The" what" and" why" of goal pursuits: Human needs and the self-determination of behavior." Psychological inquiry 11.4 (2000): 227-268.').record;
  assert.equal(g.container, 'Psychological inquiry'); assert.match(g.title, /^The" what" and" why" of goal pursuits/);
  g = read('Saha S, Saint S, Christakis DA. Impact factor: a valid measure of journal quality? J Med Libr Assoc. 2003;91(1):42-46.').record;
  assert.equal(g.title, 'Impact factor: a valid measure of journal quality?');
  g = read('Nguyen, T. T. H., Lê, V. A., & O’Brien-Kelly, S. (2023). “Why not both?”: Mixed methods in practice. Research Methods Today, 7(2), e12–e29.').record;
  assert.equal(g.container, 'Research Methods Today'); assert.equal(g.title, '“Why not both?”: Mixed methods in practice');
  g = read('3. Shao-Hsun Keng, Chun-Hung Lin, and Peter F. Orazem, “Expanding College Access in Taiwan,” Journal of Human Capital 11, no. 1 (Spring 2017): 9–10.').record;
  assert.deepEqual(g.author.map((p) => p.family), ['Keng', 'Lin', 'Orazem']);
  g = read('Smith J, Jones M Jr, Houghton L (1999) Future of health insurance. N Engl J Med 965:325–329').record;
  assert.deepEqual(g.author.map((p) => p.family), ['Smith', 'Jones', 'Houghton']); assert.equal(g.author[1].suffix, 'Jr.');
  g = read('Kliegman RM, St Geme JW III, eds. Nelson Textbook of Pediatrics. 21st ed. Elsevier; 2020.').record;
  assert.equal(g.editor[1].family, 'St Geme'); assert.equal(g.editor[1].suffix, 'III');
  g = read('Vallancien G, Emberton M, Harving N, van Moorselaar RJ; Alf-One Study Group. Sexual dysfunction in 1,274 European men. J Urol. 2003;169(6):2257-61.').record;
  assert.equal(g.author[4].literal, 'Alf-One Study Group'); assert.equal(g.title, 'Sexual dysfunction in 1,274 European men');
  g = read('Abood S. Quality improvement initiative in nursing homes. Am J Nurs [Internet]. 2002 Jun [cited 2002 Aug 12];102(6):[about 1 p.]. Available from: https://www.nursingworld.org/AJN/2002/june/Wawatch.htm').record;
  assert.equal(g.type, 'article-journal'); assert.equal(g.volume, '102'); assert.equal(g.issue, '6'); assert.deepEqual(g.accessed, { year: 2002, month: 8, day: 12 });
  g = read('Dong, M.; Wessjohann, L. A. Process Chemistry in the Pharmaceutical Industry; CRC Press: Boca Raton, FL, 2008; pp 45−67.').record;
  assert.equal(g.title, 'Process Chemistry in the Pharmaceutical Industry'); assert.equal(g.publisher, 'CRC Press'); assert.equal(g.place, 'Boca Raton, FL'); assert.equal(g.issued.year, 2008);
  g = read('Sergey Brin and Lawrence Page. 1998. The anatomy of a search engine. Comput. Netw. ISDN Syst. 30, 1–7 (April 1998), 107–117.').record;
  assert.equal(g.volume, '30'); assert.equal(g.issue, '1-7'); assert.equal(g.pages, '107-117');
  g = read('Evans, A. C., Jr. (2019, August 8–11). Gun violence: An event on the power of community [Conference presentation]. APA 2019 Convention, Chicago, IL, United States.').record;
  assert.equal(g.type, 'presentation'); assert.equal(g.title, 'Gun violence: An event on the power of community');
  assert.equal(read('OpenAI. (2023). ChatGPT (Mar 14 version) [Large language model]. https://chat.openai.com/chat').record.type, 'software');
  g = read('U.S. Census Bureau. (n.d.). U.S. and world population clock. U.S. Department of Commerce. Retrieved January 9, 2020, from https://www.census.gov/popclock/').record;
  assert.equal(g.type, 'webpage');
  g = read('Brown, B. (2018). Dare to lead: Brave work. Tough conversations. Whole hearts. Random House.').record;
  assert.equal(g.title, 'Dare to lead: Brave work. Tough conversations. Whole hearts'); assert.equal(g.publisher, 'Random House');
  g = read('Garcia, M.,Lopez, J.,& Chen, W.(2018).Urban heat islands and health.Environmental Research,165,210-218.doi:10.1016/j.envres.2018.04.022').record;
  assert.deepEqual([g.title, g.container, g.volume, g.pages, g.doi], ['Urban heat islands and health', 'Environmental Research', '165', '210-218', '10.1016/j.envres.2018.04.022']);
  const low = read('smith, john and jones, mary (2015) the effects of caffeine on sleep. journal of sleep research 24(3): 301-310');
  assert.deepEqual(low.record.author.map((p) => p.family), ['Smith', 'Jones']); assert.equal(low.record.container, 'journal of sleep research');
  assert.ok(low.unsure.includes('author'), 'names given capitals are marked to check');
  g = read('Kahneman, D. (2011). Thinking, fast and slow. Farrar, Straus and Giroux.').record;
  assert.equal(g.publisher, 'Farrar, Straus and Giroux');
  g = read('Rivers A, Adams A and Durand F, ‘Sculpting by Numbers’ (2012) 31(6) ACM Transactions on Graphics 1').record;
  assert.deepEqual([g.author.length, g.container, g.volume, g.issue, g.pages], [3, 'ACM Transactions on Graphics', '31', '6', '1']);
  assert.equal(read('1500. Contreras-Vidal JL, Schultz W. A model. J Comput Neurosci. 1999;6(3):191-214.').record.author[0].family, 'Contreras-Vidal');
  assert.equal(read('Yu Y-S, Zhao Y-P. Elastic deformation. J Colloid Interface Sci. 2009;339(2):489-494.').record.author[0].family, 'Yu');
});

test('reader: the second opinion marks what it cannot account for and clears what it can', () => {
  // A group author that reads cleanly is not marked; a reading that drops words is.
  assert.deepEqual(parseReference('World Health Organization. (2018, May 24). The top 10 causes of death. https://www.who.int/news-room/fact-sheets/detail/the-top-10-causes-of-death').unsure, []);
  const lost = parseReference('Smith, J. (2010). A title here. Journal of Things, 4(2), 1–9. Some words that belong nowhere at all.');
  assert.ok(lost.unsure.length, 'words left over are marked');
  const swallowed = parseReference('Lee, K. A study of things 2019 12(3) 4-5');
  assert.ok(swallowed.unsure.length, 'numbers inside the title are marked');
  // Never throws, whatever comes in.
  for (const junk of ['', '((((', '"""', 'a'.repeat(5000), '1. 2. 3.', '\u0000\u0001', '[1] , , , .']) assert.doesNotThrow(() => parseReference(junk));
});

test('roles: directors, hosts and interviewers stand in for authors where the styles say', () => {
  const film = normalize(RECORDS.film);
  assert.match(show(reference(film, 'apa7')), /^Bigelow, K\. \(Director\)\. \(2008\)\. \*The hurt locker\*/);
  assert.match(show(reference(normalize(RECORDS.podcast), 'apa7')), /^Glass, I\. \(Host\)\./);
  assert.equal(show(inText(film, 'apa7')), '(Bigelow, 2008)');
  // Arranged by the director when there is no author.
  const order = arrange([normalize({ type: 'book', author: ['Zed, A.'], title: 'Z', issued: { year: 2000 } }), film], 'apa7').map((c) => c.record.type);
  assert.deepEqual(order, ['film', 'book']);
});
