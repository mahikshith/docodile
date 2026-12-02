import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scoreResume, bulletIssues } from '../dist/resume-score.js';
import { jobMatch, jobLines, adNames } from '../dist/resume-ats.js';
import { parseCsv, linkedinResume } from '../dist/resume-import.js';
import { sampleResume, emptyResume, toPlainText, toMarkdown, visibleSections, formatDate, dateRange } from '../dist/resume-model.js';
import { resumePdf } from '../dist/resume-pdf.js';
import { resumeDocx } from '../dist/resume-docx.js';
import * as libs from './helpers/node-libs.mjs';
import { pdfPages } from './helpers/pdf-pages.mjs';
import { readZip, unpack } from '../dist/office-zip.js';

test('bullet notes: weak openers, tense, numbers, pronouns, passive voice', () => {
  const ids = (t, o) => bulletIssues(t, o).map((i) => i.id);
  assert.deepEqual(ids('Responsible for managing a team of 5 engineers'), ['weak']);
  assert.ok(bulletIssues('Responsible for the budget', {}).find((i) => i.id === 'weak').fix.includes('Owned'));
  assert.ok(ids('Manage the release process for 3 apps', { ended: true }).includes('tense'));
  assert.ok(!ids('Manage the release process for 3 apps', { ended: false }).includes('tense'));
  assert.ok(ids('Manages vendor contracts worth $2M', { ended: false }).includes('third'));
  assert.ok(ids('Redesigned the onboarding flow for new customers').includes('number'));
  assert.ok(ids('I built a pipeline that cut costs 20%').includes('pronoun'));
  assert.ok(ids('The new dashboard was built by me in 2 weeks').includes('passive'));
  assert.ok(ids('Leveraged synergies across 4 teams').includes('buzz'));
  assert.deepEqual(ids('Shipped checkout v2 in 6 weeks, lifting conversion 12%', { ended: true }), []);
  assert.deepEqual(ids('Led a team of 6 designers across 3 time zones'), []);
});

test('score: blockers cap it, a rule counts once, tips stay outside, Ignore removes it', () => {
  const empty = scoreResume(emptyResume());
  assert.ok(empty.score <= 40, 'no name caps at 40');
  assert.equal(empty.capped, true);
  assert.equal(empty.verdict, 'Not ready');
  const good = scoreResume(sampleResume(), { pages: 1 });
  assert.ok(good.score >= 80, 'the sample scores well: ' + good.score);
  assert.ok(good.findings.every((f) => f.key && f.group && f.severity));
  // Ten weak bullets cost the same as one.
  const one = sampleResume(), ten = sampleResume();
  one.work[0].highlights.push('Responsible for the budget of 3 teams');
  for (let i = 0; i < 10; i++) ten.work[0].highlights.push('Responsible for budget number ' + i + ' of 3 teams');
  const a = scoreResume(one, { pages: 1 }), b = scoreResume(ten, { pages: 1 });
  assert.equal(a.groups.find((g) => g.id === 'content').score, b.groups.find((g) => g.id === 'content').score);
  const weak = a.findings.find((f) => f.code === 'WEAK_START');
  assert.deepEqual([weak.target.key, weak.target.index], ['work', 0]);
  // Tips never lower the score.
  const tip = sampleResume(); tip.basics.profiles = []; tip.basics.url = '';
  assert.ok(scoreResume(tip, { pages: 1 }).findings.some((f) => f.code === 'MISSING_LINKEDIN'));
  assert.equal(scoreResume(tip, { pages: 1 }).score, good.score);
  // Ignore keeps a finding out of the list and the score.
  const noPhone = sampleResume(); noPhone.basics.phone = '';
  const before = scoreResume(noPhone, { pages: 1 });
  const f = before.findings.find((x) => x.code === 'MISSING_PHONE');
  noPhone.meta.whitewash.ignored = [f.key];
  const after = scoreResume(noPhone, { pages: 1 });
  assert.ok(!after.findings.some((x) => x.code === 'MISSING_PHONE'));
  assert.equal(after.ignored.length, 1);
  assert.ok(after.score > before.score);
});

test('switched-off bullets leave every export but stay in the resume', async () => {
  const r = sampleResume();
  const gone = r.work[0].highlights[1];
  r.meta.whitewash.off = [gone];
  assert.ok(!toPlainText(r).includes(gone));
  assert.ok(!toMarkdown(r).includes(gone.slice(0, 20)));
  assert.equal(r.work[0].highlights.length, 3);
  const work = visibleSections(r).find((s) => s.key === 'work');
  assert.equal(work.items[0].highlights.length, 2);
  assert.deepEqual(work.indexes, [0, 1]);
  assert.ok(!scoreResume(r).notes[gone]);
});

test('job match: skips pay and perks, never offers the employer or title, weights skills', () => {
  const ad = 'Senior Product Designer at Fieldnote (Lisbon)\nFieldnote is hiring.\n\nRequirements\n- Expert in Figma and prototyping\n- Experience with design systems and accessibility\n- Strong communication skills\n\nWhat we offer\n- Competitive salary, equity and 30 days holiday\n- Kubernetes stipend';
  assert.ok(jobLines(ad).every((l) => !/salary|holiday|stipend/i.test(l.text)));
  assert.ok(jobLines(ad).some((l) => l.needs && /Figma/.test(l.text)));
  assert.deepEqual(adNames(ad).role, 'Senior Product Designer');
  const m = jobMatch('Designer who built a design system in Figma.', ad);
  const terms = m.terms.map((t) => t.term.toLowerCase());
  assert.ok(terms.includes('figma') && terms.includes('accessibility'));
  assert.ok(!terms.some((t) => /fieldnote|lisbon|salary|kubernetes|holiday|product designer/.test(t)), terms.join(','));
  assert.equal(m.terms.find((t) => t.term === 'Figma').kind, 'hard');
  assert.equal(m.terms.find((t) => /communication/i.test(t.term)).kind, 'soft');
  assert.ok(m.terms.find((t) => t.term === 'Figma').count >= 1);
  assert.ok(m.percent > 0 && m.percent < 100);
  // "Not true for me" leaves a term out of the percentage.
  const miss = m.terms.find((t) => !t.count);
  const m2 = jobMatch('Designer who built a design system in Figma.', ad, { ignored: [miss.key] });
  assert.ok(m2.percent > m.percent);
  // Everyday words count as tools only when written as names.
  assert.ok(!jobMatch('', 'Requirements\n- Next steps: a call with the team').terms.some((t) => t.key === 'next'));
  assert.ok(jobMatch('', 'Requirements\n- Services in Go and Python').terms.some((t) => t.term === 'Go'));
});

test('LinkedIn data export: CSVs become a resume', async () => {
  assert.deepEqual(parseCsv('a,b\n"x, y","say ""hi""\nnext"\n'), [{ a: 'x, y', b: 'say "hi"\nnext' }]);
  assert.deepEqual(parseCsv('Name\nFigma\n'), [{ Name: 'Figma' }]);
  const r = linkedinResume([
    ['Profile.csv', 'First Name,Last Name,Headline,Summary,Geo Location,Websites\nAsha,Rao,Product Designer,Hi.,"Lisbon, Portugal","[PORTFOLIO:https://asha.design]"\n'],
    ['Positions.csv', 'Company Name,Title,Description,Location,Started On,Finished On\nFieldnote,Senior Designer,"• Led checkout redesign\n• Built the design system",Lisbon,Mar 2021,\nLumen,Designer,Shipped onboarding.,Porto,Jan 2018,Feb 2021\n'],
    ['Education.csv', 'School Name,Start Date,End Date,Notes,Degree Name,Activities\nUniversity of Porto,2013,2017,,BA Design,\n'],
    ['Skills.csv', 'Name\nFigma\nUser Research\n'],
    ['Email Addresses.csv', 'Email Address,Confirmed,Primary,Updated On\nold@x.com,Yes,No,\nasha@example.com,Yes,Yes,\n'],
  ]);
  assert.equal(r.basics.name, 'Asha Rao');
  assert.equal(r.basics.email, 'asha@example.com');
  assert.equal(r.basics.location.city, 'Lisbon');
  assert.deepEqual([r.work[0].startDate, r.work[0].endDate, r.work[0].highlights.length], ['2021-03', '', 2]);
  assert.equal(r.work[1].summary, 'Shipped onboarding.');
  assert.deepEqual(r.skills[0].keywords, ['Figma', 'User Research']);
  assert.throws(() => linkedinResume([['notes.csv', 'a\n1\n']]), /LinkedIn data export/);
});

test('labels in other languages, heading capitals and page numbers', async () => {
  assert.equal(dateRange('2021-03', '', 'mon-yyyy', { lang: 'en' }), 'Mar 2021 – Present');
  assert.match(dateRange('2021-03', '', 'mon-yyyy', { lang: 'de' }), /^Mär\S* 2021 – heute$/);
  assert.equal(formatDate('2021-03', 'mm/yyyy', 'fr'), '03/2021');
  const r = sampleResume();
  Object.assign(r.meta.whitewash, { lang: 'es', pageNumbers: true, headings: 'as-typed' });
  assert.ok(toPlainText(r).includes('EXPERIENCIA'));
  assert.ok(toPlainText(r).includes('Actualidad'));
  const { bytes, map, size } = await resumePdf(r, libs);
  assert.ok(map.some((m) => m.target.key === 'basics') && map.some((m) => m.target.key === 'work' && m.target.index === 1) && map.some((m) => m.target.text));
  assert.ok(map.every((m) => m.x >= 0 && m.y >= 0 && m.x + m.w <= size[0] + 1 && m.y + m.h <= size[1] + 1));
  const [page] = await pdfPages(bytes);
  assert.ok(JSON.stringify(page).includes('1 / 1'), 'page number printed');
  const docx = await resumeDocx(r);
  const parts = await readZip(docx);
  assert.ok(parts.has('word/footer1.xml'));
  const footer = new TextDecoder().decode(await unpack(parts.get('word/footer1.xml')));
  assert.match(footer, /PAGE/);
  const doc = new TextDecoder().decode(await unpack(parts.get('word/styles.xml')));
  assert.match(doc, /es-ES/);
});

test('example bullets: placeholders are flagged until filled', async () => {
  const { PHRASES } = await import('../dist/resume-phrases.js');
  const all = Object.values(PHRASES).flat();
  assert.ok(all.length >= 60);
  assert.ok(all.every((t) => bulletIssues(t)[0]?.id === 'blank'));
  const r = sampleResume(); r.work[0].highlights.push(all[0]);
  assert.ok(scoreResume(r).findings.some((f) => f.code === 'UNFILLED'));
  assert.deepEqual(bulletIssues('Built [the site](https://x.com) in 3 weeks for 40 clinics').map((i) => i.id), []);
});

test('web page and share link', async () => {
  const { toHtml, encodeShare, decodeShare } = await import('../dist/resume-share.js');
  const r = sampleResume();
  r.basics.summary = 'Hi **there** <script>alert(1)</script> [x](javascript:alert(1))';
  r.basics.image = 'data:image/jpeg;base64,' + 'A'.repeat(5000);
  const html = toHtml(r);
  assert.ok(html.startsWith('<!doctype html>'));
  assert.ok(!/<script/i.test(html) && !/href="javascript/i.test(html));
  assert.ok(html.includes('<strong>there</strong>') && html.includes('<h1>Alex Morgan</h1>'));
  const link = await encodeShare(r);
  assert.match(link, /^[\w-]+$/);
  assert.ok(link.length < 4000, 'photo left out: ' + link.length);
  const back = await decodeShare(link);
  assert.equal(back.basics.name, 'Alex Morgan');
  assert.equal(back.basics.image, '');
  assert.deepEqual(back.work[0].highlights, r.work[0].highlights);
  await assert.rejects(decodeShare('not-a-link'), /damaged/);
});
