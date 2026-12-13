import test from 'node:test';
import assert from 'node:assert/strict';
import { checkPaper, reportText, CHECK_STYLES } from '../dist/cite-check.js';
import { addList, loadStore } from '../dist/cite-store.js';

// A small APA paper: body lines, then a reference list. Each test changes one thing.
const BASE_REFS = [
  'Adler, M., & Brandt, K. (2015). Reading in the dark. Journal of Night Studies, 4(2), 10–20. https://doi.org/10.1000/jns.4.2',
  'Cho, H. (2018). Lamps and lanterns. Harbour Press.',
  'Dunne, P., Ekwueme, O., & Farr, L. (2020). Light at work. Work Review, 9(1), 33–41.',
];
const BASE_BODY = 'Reading needs light (Adler & Brandt, 2015). Cho (2018) traced the history of lamps, and later work agreed (Dunne et al., 2020).';
const paper = (body = BASE_BODY, refs = BASE_REFS, head = 'References') => 'Light and reading\n\n' + body + '\n\n' + head + '\n\n' + refs.join('\n') + '\n';
const codes = (r) => r.findings.map((f) => f.code);
const quoted = (text, r, code) => r.findings.filter((f) => f.code === code).map((f) => text.slice(f.at.start, f.at.end));

test('a clean paper has no findings and the right counts', () => {
  const t = paper();
  const r = checkPaper(t, { style: 'apa7' });
  assert.deepEqual(codes(r), []);
  assert.equal(r.style, 'apa7'); assert.equal(r.system, 'author-date');
  assert.equal(r.counts.citations, 3); assert.equal(r.counts.references, 3);
  assert.equal(r.list.heading, 'References');
  assert.match(r.message, /Every citation has its reference/);
  assert.equal(checkPaper(t, {}).style, 'apa7');
  for (const c of r.citations) assert.equal(c.status, 'ok');
  for (const c of r.citations) assert.equal(t.slice(c.start, c.end), c.text);
  assert.equal(t.slice(r.citations[1].start, r.citations[1].end), 'Cho (2018)');
});

test('not-listed and not-cited', () => {
  const t = paper(BASE_BODY + ' Others disagree (Gray, 2011).', [...BASE_REFS, 'Hart, S. (2012). Shadows. Dim Books.']);
  const r = checkPaper(t, { style: 'apa7' });
  assert.deepEqual(quoted(t, r, 'not-listed'), ['Gray, 2011']);
  assert.equal(quoted(t, r, 'not-cited').length, 1);
  assert.match(quoted(t, r, 'not-cited')[0], /^Hart, S\./);
  assert.equal(r.counts.notListed, 1); assert.equal(r.counts.notCited, 1);
  assert.equal(r.citations.find((c) => c.text === 'Gray, 2011').status, 'bad');
});

test('year-differs and name-differs', () => {
  const t = paper('Reading needs light (Adler & Brandt, 2016). Coh (2018) traced lamps (Dunne et al., 2020).');
  const r = checkPaper(t, { style: 'apa7' });
  assert.deepEqual(quoted(t, r, 'year-differs'), ['Adler & Brandt, 2016']);
  assert.deepEqual(quoted(t, r, 'name-differs'), ['Coh (2018)']);   // two letters swapped
  assert.ok(!codes(checkPaper(paper('Reading needs light (Adler & Brandt, 2015). Zhou (2018) traced lamps (Dunne et al., 2020).'), { style: 'apa7' })).includes('name-differs'));
  const t2 = paper('Reading needs light (Adler & Brandt, 2015). Chow (2018) traced lamps (Dunne et al., 2020).');
  assert.deepEqual(quoted(t2, checkPaper(t2, { style: 'apa7' }), 'name-differs'), ['Chow (2018)']);
  assert.ok(!codes(checkPaper(paper(), { style: 'apa7' })).includes('year-differs'));
});

test('et al.: needed, wrong and badly written', () => {
  const t = paper('Reading needs light (Adler et al., 2015). Cho (2018) traced lamps (Dunne, Ekwueme, & Farr, 2020). Later (Dunne et al, 2020).');
  const r = checkPaper(t, { style: 'apa7' });
  assert.deepEqual(quoted(t, r, 'etal-wrong'), ['Adler et al., 2015']);
  assert.deepEqual(quoted(t, r, 'etal-needed'), ['Dunne, Ekwueme, & Farr, 2020']);
  assert.deepEqual(quoted(t, r, 'etal-form'), ['Dunne et al, 2020']);
  const clean = codes(checkPaper(paper(), { style: 'apa7' }));
  for (const c of ['etal-wrong', 'etal-needed', 'etal-form']) assert.ok(!clean.includes(c));
});

test('and-amp: "and" inside brackets, "&" in a sentence', () => {
  const t = paper('Reading needs light (Adler and Brandt, 2015). Adler & Brandt (2015) agree. Cho (2018) traced lamps (Dunne et al., 2020).');
  const r = checkPaper(t, { style: 'apa7' });
  assert.deepEqual(quoted(t, r, 'and-amp'), ['Adler and Brandt, 2015', 'Adler & Brandt (2015)']);
  const ok = paper('Reading needs light (Adler & Brandt, 2015). Adler and Brandt (2015) agree. Cho (2018) traced lamps (Dunne et al., 2020).');
  assert.ok(!codes(checkPaper(ok, { style: 'apa7' })).includes('and-amp'));
  // Harvard wants "and" in both places.
  const h = paper('Reading needs light (Adler & Brandt 2015). Cho (2018) traced lamps (Dunne et al. 2020).', ['Adler, M. and Brandt, K. (2015) Reading in the dark. Harbour Press.', 'Cho, H. (2018) Lamps and lanterns. Harbour Press.', 'Dunne, P., Ekwueme, O. and Farr, L. (2020) Light at work. Harbour Press.']);
  assert.deepEqual(quoted(h, checkPaper(h, { style: 'harvard' }), 'and-amp'), ['Adler & Brandt 2015']);
});

test('letter-missing, duplicate and order in the list', () => {
  const refs = [
    'Cho, H. (2018). Lamps and lanterns. Harbour Press.',
    'Adler, M., & Brandt, K. (2015). Reading in the dark. Journal of Night Studies, 4(2), 10–20.',
    'Cho, H. (2018). Candles. Harbour Press.',
    'Dunne, P., Ekwueme, O., & Farr, L. (2020). Light at work. Work Review, 9(1), 33–41.',
    'Dunne, P., Ekwueme, O., & Farr, L. (2020). Light at work. Work Review, 9(1), 33–41.',
  ];
  const t = paper(BASE_BODY, refs);
  const r = checkPaper(t, { style: 'apa7' });
  assert.equal(quoted(t, r, 'letter-missing').length, 1);
  assert.equal(quoted(t, r, 'duplicate').length, 1);
  assert.equal(r.findings.find((f) => f.code === 'duplicate').ref, 4);
  assert.equal(quoted(t, r, 'order').length >= 1, true);
  const clean = codes(checkPaper(paper(), { style: 'apa7' }));
  for (const c of ['letter-missing', 'duplicate', 'order']) assert.ok(!clean.includes(c));
  // With letters on both sides nothing is flagged, and each citation finds its own entry.
  const lettered = paper('One (Cho, 2018a). Two (Cho, 2018b).', ['Cho, H. (2018a). Lamps. Harbour Press.', 'Cho, H. (2018b). Candles. Harbour Press.']);
  const lr = checkPaper(lettered, { style: 'apa7' });
  assert.deepEqual(codes(lr), []);
  assert.deepEqual(lr.citations.map((c) => c.ref), [0, 1]);
});

test('APA list details: doi-form, retrieved-from, place, page-dash, amp-missing', () => {
  const refs = [
    'Adler, M., & Brandt, K. (2015). Reading in the dark. Journal of Night Studies, 4(2), 10-20. doi:10.1000/jns.4.2',
    'Cho, H. (2018). Lamps and lanterns. New York, NY: Harbour Press.',
    'Dunne, P., Ekwueme, O., and Farr, L. (2020). Light at work. Work Review. Retrieved from https://work.example/light',
  ];
  const t = paper(BASE_BODY, refs);
  const r = checkPaper(t, { style: 'apa7' });
  assert.deepEqual(quoted(t, r, 'doi-form'), ['doi:10.1000/jns.4.2']);
  assert.deepEqual(quoted(t, r, 'retrieved-from'), ['Retrieved from']);
  assert.deepEqual(quoted(t, r, 'page-dash'), ['10-20']);
  assert.equal(quoted(t, r, 'place').length, 1);
  assert.match(quoted(t, r, 'place')[0], /New York/);
  assert.equal(quoted(t, r, 'amp-missing').length, 1);
  const clean = codes(checkPaper(paper(), { style: 'apa7' }));
  for (const c of ['doi-form', 'retrieved-from', 'place', 'page-dash', 'amp-missing']) assert.ok(!clean.includes(c));
});

test('an entry with no year is still linked to its citation', () => {
  const refs = [...BASE_REFS.slice(0, 2), 'Dunne, P., Ekwueme, O., & Farr, L. Light at work. Work Review, 9(1), 33–41.'];
  const t = paper(BASE_BODY, refs);
  const r = checkPaper(t, { style: 'apa7' });
  assert.deepEqual(codes(r), ['no-year']);
  assert.equal(r.citations[2].ref, 2);
});

test('numbered papers: number-missing, not-cited and number-order', () => {
  const refs = ['[1] A. Adler, “Reading in the dark,” J. Night, vol. 4, pp. 1–9, 2015.', '[2] H. Cho, Lamps. Boston, MA: Harbour, 2018.', '[3] P. Dunne, “Light at work,” Work Rev., vol. 9, pp. 3–4, 2020.', '[4] S. Hart, Shadows. Dim Books, 2012.'];
  const t = paper('Reading needs light [1]. Lamps came later [3], then [2], and more [5].', refs);
  const r = checkPaper(t, { style: 'ieee' });
  assert.equal(r.system, 'numeric');
  assert.deepEqual(quoted(t, r, 'number-missing'), ['[5]']);
  assert.deepEqual(quoted(t, r, 'number-order'), ['[3]']);
  assert.equal(quoted(t, r, 'not-cited').length, 1);
  assert.match(quoted(t, r, 'not-cited')[0], /Hart/);
  assert.equal(checkPaper(t, {}).style, 'ieee');
  const ok = paper('Reading needs light [1]. Lamps came later [2], [3], [4].', refs);
  assert.deepEqual(codes(checkPaper(ok, {})), []);
  // x[1] and a[0] in code are not citations.
  assert.equal(checkPaper(paper('Set x[1] to a[0] and cite [1], [2]–[4].', refs), {}).findings.length, 0);
});

// ---------- Whole papers of other styles ----------

const CHICAGO = `Harbours and the Making of Trade

Port cities grew as trade routes shifted (Okafor and Ross 2012, 80). Earlier accounts stressed the role of guilds (Hall 1997), while newer work points to shipping costs (Lindqvist 2015; Moreau 2009, 14–16). Hall (2001) later revised his view. Tanaka and Brooks (2018) found the same pattern in Asia. Some say the change came sooner (Hall 1999).

Bibliography

Hall, Stuart. 1997. Representation: Cultural Representations and Signifying Practices. London: Sage.
———. 2001. Encoding and Decoding in the Television Discourse. Birmingham: Centre for Cultural Studies.
Lindqvist, Anna. 2015. "Freight and Fortune." Journal of Maritime History 27 (1): 3–29.
Moreau, Claire. 2009. Les ports de l’Atlantique. Paris: Éditions du Port.
Okafor, Chidi, and Lena Ross. 2012. "Markets at Dawn." Economic Life 18 (2): 77–95.
Tanaka, Yuki, and Sam Brooks. 2018. "Harbour Cities of the Pacific." Pacific Studies 41 (3): 201–22.
Vargas, Elena. 2020. Salt Roads. Lima: Andes Press.
`;
const VANCOUVER = `Blood pressure and sleep in older adults

Short sleep is linked to higher blood pressure (1). The link holds across age groups (2,3) and in large cohorts (4–6). One trial found no effect (8).

References

1. Adams RJ, Baker T, Clarke S. Sleep and blood pressure in older adults. Lancet. 2016;387(10021):1234-41.
2. Diaz M, Evans P. Night work and heart health. BMJ. 2014;348:g2156.
3. Fischer K, Gruber L, Huber M. Sleep duration in Austria. Wien Klin Wochenschr. 2012;124(5):150-6.
4. Ito Y, Jones K. Cohort studies of sleep. Sleep Med. 2015;16(2):211-8.
5. Kim S, Lee H. Sleep and stroke. Stroke. 2017;48(3):600-5.
6. Moreno A, Novak P. Shift work and hypertension. Hypertension. 2019;73(1):88-94.
7. Olsen B, Park J. Napping in later life. Age Ageing. 2018;47(4):512-7.
`;
const MLA = `Silence in the Modern Novel

Critics have long read silence as a sign of loss (Moreau 44). Others hear it as resistance (García Márquez and Lindqvist 12–15). As Hall argues, the pause is "a kind of speech" (102). The theme returns in late work (Okafor 7) and in film (Vargas 31).

Works Cited

García Márquez, Gabriel, and Anna Lindqvist. "The Lost Letter." The Quarterly Review, vol. 41, no. 2, 2015, pp. 88–102.
Hall, Stuart. Representation. Sage, 1997.
Moreau, Claire. Les silences du roman. Éditions du Port, 2009.
Tanaka, Yuki. "Quiet Rooms." Pacific Studies, vol. 41, no. 3, 2018, pp. 201–22.
Vargas, Elena. Salt Roads. Andes Press, 2020.
`;

for (const style of ['chicago17-author-date', '']) {
  test('Chicago author-date paper (' + (style || 'style found') + '): the same-author dash, a wrong year, an uncited entry', () => {
    const r = checkPaper(CHICAGO, { style });
    assert.equal(r.style, 'chicago17-author-date');
    assert.equal(r.list.heading, 'Bibliography');
    assert.deepEqual(quoted(CHICAGO, r, 'year-differs'), ['Hall 1999']);
    assert.equal(quoted(CHICAGO, r, 'not-cited').length, 1);
    assert.match(quoted(CHICAGO, r, 'not-cited')[0], /^Vargas/);
    assert.equal(r.findings.length, 2);
    assert.equal(r.citations.find((c) => c.text === 'Hall (2001)').ref, 1);   // "———. 2001." is Hall
  });
  test('Vancouver paper (' + (style || 'style found') + '): numbers in round brackets', () => {
    const r = checkPaper(VANCOUVER, { style: style && 'ieee' });
    assert.equal(r.system, 'numeric');
    assert.deepEqual(quoted(VANCOUVER, r, 'number-missing'), ['(8)']);
    assert.equal(quoted(VANCOUVER, r, 'not-cited').length, 1);
    assert.match(quoted(VANCOUVER, r, 'not-cited')[0], /Olsen/);
    assert.equal(r.findings.length, 2);
  });
  test('MLA paper (' + (style || 'style found') + '): author named in the sentence, a missing entry, an uncited entry', () => {
    const r = checkPaper(MLA, { style: style && 'mla9' });
    assert.equal(r.style, 'mla9'); assert.equal(r.system, 'author-page');
    assert.equal(r.list.heading, 'Works Cited');
    assert.deepEqual(quoted(MLA, r, 'not-listed'), ['Okafor 7']);
    assert.equal(quoted(MLA, r, 'not-cited').length, 1);
    assert.match(quoted(MLA, r, 'not-cited')[0], /^Tanaka/);
    assert.equal(r.findings.length, 2);
  });
}

test('MLA: a capitalised word that is not a name is not flagged', () => {
  const t = 'Essay\n\nThe poem turns (Hall 12). See Figure 3 (Table 2). It ends (Chapter 4).\n\nWorks Cited\n\nHall, Stuart. Representation. Sage, 1997.\n';
  assert.deepEqual(codes(checkPaper(t, { style: 'mla9' })), []);
});

test('a paper with no reference list', () => {
  const t = 'Notes on sleep\n\nSleep helps memory (Walker & Stickgold, 2006). Later work agrees (Rasch & Born, 2013), and Diekelmann and Born (2010) reviewed it.\n';
  const r = checkPaper(t, {});
  assert.equal(r.list, null);
  assert.equal(r.citations.length, 3);
  assert.deepEqual(r.findings, []);
  assert.match(r.message, /no reference list/);
  assert.match(reportText(r, t), /no reference list/);
});

test('the list ends at an appendix; a trailing run of references is found without a heading', () => {
  const t = paper() + '\nAppendix A\n\nSmith, J. (1999). Not a reference here. Penguin.\n';
  const r = checkPaper(t, { style: 'apa7' });
  assert.equal(r.references.length, 3);
  assert.deepEqual(codes(r), []);
  const bare = 'Light and reading\n\n' + BASE_BODY + '\n\n' + BASE_REFS.join('\n') + '\n';
  const b = checkPaper(bare, { style: 'apa7' });
  assert.equal(b.references.length, 3); assert.equal(b.list.heading, '');
  assert.deepEqual(codes(b), []);
});

test('offsets point into the text as given', () => {
  const t = paper(BASE_BODY + ' Others disagree (Gray, 2011).');
  const r = checkPaper(t, {});
  for (const f of r.findings) assert.ok(f.at.start >= 0 && f.at.end <= t.length && f.at.end > f.at.start);
  for (const ref of r.references) assert.equal(t.slice(ref.start, ref.end).trim().slice(0, 6), ref.text.slice(0, 6));
  assert.ok(r.list.start > t.indexOf('References'));
});

test('the report is plain text with no dates or names stamped', () => {
  const t = paper(BASE_BODY + ' Others disagree (Gray, 2011).');
  const out = reportText(checkPaper(t, {}), t);
  assert.match(out, /^Citation check\n/);
  assert.match(out, /In the text\n\n- Line 3: “Gray, 2011”/);
  assert.doesNotMatch(out, /20\d\d-\d\d-\d\d|Docodile|generated/i);
});

test('the style list offers the six choices', () => {
  assert.deepEqual(CHECK_STYLES.map((s) => s.name), ['Find it for me', 'APA 7', 'Harvard', 'Chicago author-date', 'MLA 9', 'Numbered (IEEE, Vancouver)']);
});

test('addList opens a new list in the citation generator', () => {
  const mem = new Map();
  const storage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
  const r = checkPaper(paper(), {});
  assert.equal(addList(storage, 'Light and reading', r.references.map((x) => x.record), 'mla9'), 'saved');
  const store = loadStore(storage);
  const list = store.lists.find((l) => l.id === store.current);
  assert.equal(list.name, 'Light and reading'); assert.equal(list.records.length, 3); assert.equal(store.style, 'mla9');
  assert.equal(addList(null, 'x', []), 'failed');
});

test('bad and adversarial input never throws and returns fast', () => {
  for (const v of [null, undefined, 5, {}, '', '   ', '\u0000￿'.repeat(1000)]) assert.doesNotThrow(() => checkPaper(v, {}));
  for (const s of ['a, '.repeat(50000), '('.repeat(50000), '(A, 2000; '.repeat(20000), '['.repeat(50000), '[1,'.repeat(30000), 'References\n' + 'Smith, J. (2000). '.repeat(20000), Array.from({ length: 20000 }, (_, i) => 'Word' + i).join(' ')]) {
    const t = performance.now();
    checkPaper(s, {}); checkPaper(s, { style: 'mla9' });
    assert.ok(performance.now() - t < 1000, 'took ' + Math.round(performance.now() - t) + ' ms on ' + JSON.stringify(s.slice(0, 12)));
  }
});

test('speed: a 100,000-word paper with 300 references checks in under 2 seconds', () => {
  const words = 'sleep memory consolidation results show that participants recalled more items after rest than waking groups did over time'.split(' ');
  const fams = Array.from({ length: 300 }, (_, i) => 'Author' + String.fromCharCode(65 + i % 26) + String.fromCharCode(97 + (i / 26 | 0)) + 'son');
  const body = []; let para = [];
  for (let n = 1; n <= 100000; n++) {
    para.push(words[n % words.length]);
    if (n % 40 === 0) { const i = (n / 40) % 300; para.push(`(${fams[i]}, ${1990 + i % 30}).`); }
    if (n % 200 === 0) { body.push(para.join(' ')); para = []; }
  }
  const refs = fams.map((f, i) => `${f}, A. B. (${1990 + i % 30}). A title about thing ${i}. Journal of Things, ${i + 1}(2), 10–20. https://doi.org/10.1000/x${i}`);
  const text = 'Title\n\n' + body.join('\n\n') + '\n\nReferences\n\n' + refs.join('\n');
  const t = performance.now();
  const r = checkPaper(text, {});
  assert.ok(performance.now() - t < 2000, 'took ' + Math.round(performance.now() - t) + ' ms');
  assert.equal(r.references.length, 300);
  assert.equal(r.counts.notListed, 0); assert.equal(r.counts.notCited, 0);
});

test('proxy DOI links get their own finding with the plain doi.org link', () => {
  const refs = [BASE_REFS[0].replace('https://doi.org/', 'https://doi-org.ezproxy.uni.edu/'), ...BASE_REFS.slice(1)];
  const t = paper(BASE_BODY, refs);
  const r = checkPaper(t, { style: 'apa7' });
  assert.deepEqual(quoted(t, r, 'proxy-doi'), ['https://doi-org.ezproxy.uni.edu/10.1000/jns.4.2']);
  assert.match(r.findings.find((f) => f.code === 'proxy-doi').message, /library login.*https:\/\/doi\.org\/10\.1000\/jns\.4\.2\.$/);
  assert.ok(!codes(r).includes('doi-form'));
});

test('narrative citations with more after a semicolon, a year alone, group authors, a line break inside brackets', () => {
  const refs = [BASE_REFS[0], BASE_REFS[1], 'Cho, H. (2019). More lamps. Harbour Press.', BASE_REFS[2], 'World Health Organization. (2020). Light at work. WHO.'];
  const body = 'Reading needs light (Adler & Brandt, 2015). Cho (2018; see also Adler & Brandt, 2015) traced lamps (Cho, 2018; 2019), and the agency agreed (World Health Organization, 2020). Others did too (Dunne et al., 2020), as a short line says (Cho,\n2019).';
  const t = paper(body, refs);
  const r = checkPaper(t, { style: 'apa7' });
  assert.deepEqual(codes(r), []);
  assert.deepEqual(r.citations.map((c) => c.ref), [0, 1, 0, 1, 2, 4, 3, 2]);
  assert.equal(t.slice(r.citations.at(-1).start, r.citations.at(-1).end), 'Cho,\n2019', 'offsets point into the text as typed');
});

test('numbered papers in round brackets: an enumeration is not a citation, and messages say "entry 4" plainly', () => {
  const t = 'Light\n\nWe did three things: (1) measured light, (2) counted lamps, and (3) wrote it up. Lamps help (1). Light matters (2). Dark is bad (3, 4).\n\nReferences\n\n1. Adler M, Brandt K. Reading in the dark. J Night Stud. 2015;4(2):10-20.\n2. Cho H. Lamps and lanterns. Harbour Press; 2018.\n3. Dunne P. Light at work. Work Rev. 2020;9(1):33-41.\n';
  const r = checkPaper(t, {});
  assert.equal(r.system, 'numeric');
  assert.equal(r.counts.citations, 3);
  assert.deepEqual(codes(r), ['number-missing']);
  assert.equal(r.findings[0].message, 'There is no entry 4 in the reference list. Add it, or fix the number.');
});

test('a paper that cites in footnotes: only the list is checked, cases split as entries, no author-date rules', () => {
  const t = 'Contract and fairness\n\nCourts have long policed unfair terms.¹ The leading case set the test.² Later writers agreed.³\n\n1 Hugh Collins, The Law of Contract (4th edn, OUP 2003) 12.\n2 Smith v Jones [2005] UKHL 4.\n3 ibid 14.\n\nBibliography\n\nCollins H, The Law of Contract (4th edn, OUP 2003)\nCollins H, The Law of Contract (4th edn, OUP 2003)\nSmith v Jones [2005] UKHL 4\n';
  const r = checkPaper(t, {});
  assert.equal(r.footnotes, true);
  assert.equal(r.counts.references, 3);
  assert.deepEqual(codes(r), ['duplicate']);
  assert.match(r.message, /^This paper cites in footnotes, so only the reference list was checked: 3 references, 1 thing to look at\.$/);
});
