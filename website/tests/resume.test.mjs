import test from 'node:test';
import assert from 'node:assert/strict';
import * as libs from './helpers/node-libs.mjs';
import { pdfPages } from './helpers/pdf-pages.mjs';
import { TEMPLATES, FONTS, normalize, emptyResume, sampleResume, toJsonResume, toPlainText, toMarkdown, parseDate, formatDate, settingsOf, coverLetterResume } from '../dist/resume-model.js';
import { resumePdf, coverLetterPdf } from '../dist/resume-pdf.js';
import { resumeDocx } from '../dist/resume-docx.js';
import { importResume, parseResume, linesFromText } from '../dist/resume-import.js';
import { atsReport, keywordMatch } from '../dist/resume-ats.js';
import { DOMParser } from '@xmldom/xmldom';
import { blocksFromDocx } from '../dist/docx-read.js';
import { readZip, unpack } from '../dist/office-zip.js';

globalThis.DOMParser ||= DOMParser;
const extractPages = (bytes) => pdfPages(bytes);
const drawn = async (p) => (await p).bytes;
const fileOf = (bytes, name) => ({ name, arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) });
const pdfText = (pages) => pages.flatMap((p) => p.lines.map((l) => l.spans.map((s) => s.text).join(' '))).join('\n');

test('the model is JSON Resume and survives a round trip', () => {
  const sample = sampleResume();
  assert.equal(sample.basics.name, 'Alex Morgan');
  const json = toJsonResume(sample);
  assert.ok(json.basics && Array.isArray(json.work) && json.work.length >= 2);
  const back = normalize(JSON.parse(JSON.stringify(json)));
  assert.equal(back.basics.email, sample.basics.email);
  assert.equal(back.work[0].highlights.length, sample.work[0].highlights.length);
  assert.ok(normalize({}).basics, 'empty input still gives a usable resume');
  assert.equal(emptyResume().basics.name, '');
  assert.equal(TEMPLATES.length, 21);
  assert.equal(settingsOf(sample).template, 'classic');
});

test('plain text and Markdown keep every section', () => {
  const sample = sampleResume();
  const text = toPlainText(sample), md = toMarkdown(sample);
  for (const word of ['Alex Morgan', 'EXPERIENCE', 'Northwind Analytics', 'EDUCATION']) assert.match(text.toUpperCase(), new RegExp(word.toUpperCase()));
  assert.match(md, /^# Alex Morgan/m);
  assert.match(md, /^## Experience/m);
  assert.match(md, /^- /m);
});

test('dates are read and written the way people type them', () => {
  assert.equal(parseDate('Mar 2021'), '2021-03');
  assert.equal(parseDate('2019'), '2019');
  assert.equal(formatDate('2021-03'), 'Mar 2021');
});

test('every template draws a PDF whose text reads back in order', async () => {
  const sample = sampleResume();
  for (const t of TEMPLATES) {
    const resume = normalize({ ...sample, meta: { ...sample.meta, whitewash: { ...(sample.meta?.whitewash || {}), template: t.id } } });
    const bytes = await drawn(resumePdf(resume, libs));
    const text = pdfText(await pdfPages(bytes));
    assert.match(text, /Alex Morgan/, t.id);
    assert.match(text, /Northwind/, t.id);
    // Some templates lead with education on purpose; the others lead with work.
    if (t.columns === 1) assert.equal(text.indexOf('Northwind') < text.indexOf('University of Texas'), !['academic', 'newgrad', 'harvard', 'latex'].includes(t.id), t.id + ': section order');
  }
});

test('a downloaded PDF imports back into the same resume', async () => {
  const sample = sampleResume();
  const bytes = await drawn(resumePdf(sample, libs));
  const { resume, from } = await importResume(fileOf(bytes, 'Alex-Morgan-Resume.pdf'), { extractPages });
  assert.equal(from, 'pdf');
  assert.equal(resume.basics.name, 'Alex Morgan');
  assert.equal(resume.basics.email, 'alex.morgan@example.com');
  assert.equal(resume.work.length, sample.work.length);
  assert.match(resume.work[0].position + ' ' + resume.work[0].name, /Senior Product Designer/);
  assert.equal(resume.work[0].highlights.length, sample.work[0].highlights.length);
  assert.ok(resume.education.length >= 1);
});

test('the Big Tech layout puts the company first and imports back', async () => {
  const sample = sampleResume();
  const resume = normalize({ ...sample, meta: { ...sample.meta, whitewash: { ...(sample.meta?.whitewash || {}), template: 'bigtech' } } });
  const pages = await pdfPages(await drawn(resumePdf(resume, libs)));
  const lines = pages.flatMap((p) => p.lines.map((l) => l.spans.map((s) => s.text).join(' ')));
  const company = lines.findIndex((l) => l.includes(sample.work[0].name));
  assert.ok(company >= 0 && lines[company + 1].includes(sample.work[0].position), 'role on the line after the company');
  const { resume: back } = await importResume(fileOf(await drawn(resumePdf(resume, libs)), 'r.pdf'), { extractPages });
  assert.equal(back.basics.name, 'Alex Morgan');
  assert.equal(back.work.length, sample.work.length);
  assert.equal(back.work[0].highlights.length, sample.work[0].highlights.length);
  assert.equal(back.work[0].name, sample.work[0].name);
  assert.equal(back.education[0].area, sample.education[0].area, 'a degree line is not taken for a place');
  const docx = await resumeDocx(resume);
  const bytes = new Uint8Array(docx instanceof Uint8Array ? docx : await docx.arrayBuffer());
  const { resume: fromWord } = await importResume(fileOf(bytes, 'r.docx'), { blocksFromDocx });
  assert.equal(fromWord.work.length, sample.work.length);
});

test('a Word download opens and imports back', async () => {
  const sample = sampleResume();
  const blob = await resumeDocx(sample);
  const bytes = new Uint8Array(blob instanceof Uint8Array ? blob : await blob.arrayBuffer());
  const parts = new Map();
  for (const [name, entry] of await readZip(bytes)) parts.set(name, await unpack(entry));
  const xml = new TextDecoder().decode(parts.get('word/document.xml'));
  assert.match(xml, /Alex Morgan/);
  assert.match(xml, /<w:numPr>|w:ilvl/, 'bullets are real Word lists');
  const { resume } = await importResume(fileOf(bytes, 'resume.docx'), { blocksFromDocx });
  assert.equal(resume.basics.name, 'Alex Morgan');
  assert.equal(resume.work.length, sample.work.length);
});

test('plain text imports into sections', () => {
  const text = `Jordan Lee\njordan@example.com | +1 555 000 1111 | Denver, CO\n\nExperience\nData Analyst, Acme Corp  Jan 2020 – Present\n- Built weekly sales dashboards in Power BI\n- Cut report time by 40%\n\nEducation\nB.S. Statistics, University of Colorado  2015 – 2019\n\nSkills\nSQL, Python, Excel`;
  const resume = parseResume(linesFromText(text));
  assert.equal(resume.basics.name, 'Jordan Lee');
  assert.equal(resume.basics.email, 'jordan@example.com');
  assert.equal(resume.work.length, 1);
  assert.equal(resume.work[0].highlights.length, 2);
  assert.equal(resume.education.length, 1);
  assert.ok(resume.skills.length >= 1);
});

test('the ATS check passes a clean PDF and flags a picture-only one', async () => {
  const pages = await pdfPages(await drawn(resumePdf(sampleResume(), libs)));
  const report = atsReport({ pages });
  assert.equal(report.findings.filter((f) => f.level === 'fail').length, 0, JSON.stringify(report.findings.filter((f) => f.level === 'fail')));
  assert.ok(report.findings.some((f) => f.level === 'pass'));
  const empty = atsReport({ pages: [{ lines: [], width: 612, height: 792 }] });
  assert.ok(empty.findings.some((f) => f.level === 'fail'), 'a PDF with no text fails');
});

test('job ad matching finds present and missing words', () => {
  const resume = toPlainText(sampleResume());
  const match = keywordMatch(resume, 'We want a product designer who knows Figma, design systems and Kubernetes.');
  const found = JSON.stringify(match);
  assert.match(found, /figma/i);
  assert.match(found, /kubernetes/i);
});

test('the cover letter uses the resume header', async () => {
  const sample = sampleResume();
  const letter = { company: 'Globex', role: 'Lead Designer', body: 'I would love to help Globex ship faster.' };
  assert.equal(coverLetterResume(sample, letter).basics.name, 'Alex Morgan');
  const text = pdfText(await pdfPages(await drawn(coverLetterPdf(sample, letter, libs))));
  assert.match(text, /Alex Morgan/);
  assert.match(text, /Globex/);
});

test('every font, size, margin and line spacing draws and keeps its text', async () => {
  const sample = sampleResume();
  const withLook = (look) => normalize({ ...sample, meta: { ...sample.meta, whitewash: { ...(sample.meta?.whitewash || {}), ...look } } });
  for (const f of FONTS) {
    const text = pdfText(await pdfPages(await drawn(resumePdf(withLook({ font: f.id }), libs))));
    assert.match(text, /Alex Morgan/, f.id);
    assert.match(text, /Northwind/, f.id);
  }
  const pagesAt = async (look) => (await resumePdf(withLook(look), libs)).pages;
  assert.ok(await pagesAt({ size: 9, margin: 'narrow', lineHeight: 1, spacing: 'tight' }) <= await pagesAt({ size: 12, margin: 'wide', lineHeight: 1.5, spacing: 'roomy' }));
  const s = withLook({ size: 12, margin: 'wide', lineHeight: 1.15, font: 'garamond' }).meta.whitewash;
  assert.deepEqual([s.size, s.margin, s.lineHeight, s.font], [12, 'wide', 1.15, 'garamond']);
  const bad = withLook({ size: 30, margin: 'huge', lineHeight: 9, font: 'comic' }).meta.whitewash;
  assert.deepEqual([bad.size, bad.margin, bad.lineHeight], [10.5, 'auto', 'auto']);
  const docx = await resumeDocx(withLook({ font: 'times', lineHeight: 1.15 }));
  const parts = new Map();
  for (const [name, entry] of await readZip(new Uint8Array(docx instanceof Uint8Array ? docx : await docx.arrayBuffer()))) parts.set(name, await unpack(entry));
  assert.match(new TextDecoder().decode(parts.get('word/styles.xml')), /Times New Roman/);
});

// ---------- Importing real-world layouts (December 2026) ----------

test('a bullet in front of every entry is a heading, not a bullet', async () => {
  const { parseResume } = await import('../dist/resume-import.js');
  const L = (text, x, size, extra = {}) => ({ text, x, size, ...extra });
  const r = parseResume([
    L('Ada Lovelace', 36, 16), L('ada@example.com', 36, 10),
    L('Education', 36, 12), L('Georgia Institute of Technology\tAtlanta, GA', 36, 10, { bullet: true }), L('Master of Science in Computer Science; GPA: 4.00\tAug 2012 – Dec 2013', 47, 10),
    L('Experience', 36, 12), L('Google\tMountain View, CA', 36, 10, { bullet: true }), L('Software Engineer\tOct 2016 – Present', 47, 10), L('Built the thing people use every day', 60, 10, { bullet: true }),
    L('Coursera\tMountain View, CA', 36, 10, { bullet: true }), L('Senior Software Engineer\tJan 2014 – Oct 2016', 47, 10), L('Ran the data platform', 60, 10, { bullet: true }),
  ]);
  assert.equal(r.work.length, 2);
  assert.deepEqual([r.work[0].position, r.work[0].name, r.work[0].location, r.work[0].startDate], ['Software Engineer', 'Google', 'Mountain View, CA', '2016-10']);
  assert.deepEqual(r.work[0].highlights, ['Built the thing people use every day']);
  assert.deepEqual([r.education[0].institution, r.education[0].studyType, r.education[0].area, r.education[0].score], ['Georgia Institute of Technology', 'Master of Science', 'Computer Science', '4.00']);
  // The sections stay in the order the file had them.
  assert.deepEqual(r.meta.whitewash.order.slice(0, 2), ['education', 'work']);
});

test('a bold line in capitals under a bigger heading is an entry, not a new section', async () => {
  const { parseResume } = await import('../dist/resume-import.js');
  const L = (text, size, extra = {}) => ({ text, x: 35, size, ...extra });
  const r = parseResume([
    L('Ada Lovelace', 30), L('ada@example.com', 10),
    L('EDUCATION', 16), L('CORNELL UNIVERSITY', 12, { b: true }), L('MENG IN COMPUTER SCIENCE', 11), L('Dec 2014 | Ithaca, NY', 10),
    L('CORNELL UNIVERSITY', 12, { b: true }), L('BS IN COMPUTER SCIENCE', 11), L('May 2014 | Ithaca, NY', 10), L('Magna Cum Laude', 10), L('Cum. GPA: 3.83 / 4.0', 10),
    L('EXPERIENCE', 16), L('FACEBOOK | SOFTWARE ENGINEER', 12), L('Jan 2015 - Present | New York, NY', 10),
    L('COURSERA | SOFTWARE ENGINEERING INTERN', 12), L('June 2014 – Sep 2014 | Mountain View, CA', 10), L('Shipped the admin interface', 10, { bullet: true }),
    L('COURSEWORK', 16), L('GRADUATE', 12, { b: true }), L('Advanced Machine Learning', 10),
  ]);
  assert.equal(r.education.length, 2);
  assert.equal(r.education[1].score, '3.83 / 4.0');
  assert.equal(r.work.length, 2, 'an entry with no bullets still ends where the next one starts');
  assert.equal(r.work[1].startDate, '2014-06');
  assert.deepEqual(r.meta.whitewash.custom.map((c) => c.title), ['Coursework']);
});

test('dates: a year that names something is not a date, and odd ranges read', async () => {
  const { findDates } = await import('../dist/resume-import.js');
  assert.equal(findDates('10.1234/neurips.2023.1234 (NeurIPS 2023)'), null);
  assert.deepEqual([findDates('Sep. 2023 - Mar. 2024').start, findDates('Sep. 2023 - Mar. 2024').end], ['2023-09', '2024-03']);
  assert.equal(findDates('Mar. 2016 - Exp. Jun. 2017').end, '2017-06');
  assert.equal(findDates('Fellowship in Machine Learning (2020 – 2023)').start, '2020');
});

test('skills: a grid of single words is one list; labelled lines are groups', async () => {
  const { parseResume } = await import('../dist/resume-import.js');
  const r = parseResume([{ text: 'Ada Lovelace' }, { text: 'SKILLS' }, { text: 'HTML\tCSS\tPython' }, { text: 'TypeScript\tReact\tC++' }, { text: 'Tech: GraphQL, Node.js', bullet: true },
    { text: 'Over 5000 lines:' }, { text: 'Java • Shell' }, { text: 'OCaml • Rails' }]);
  assert.deepEqual(r.skills.map((s) => [s.name, s.keywords.join(',')]), [['', 'HTML,CSS,Python,TypeScript,React,C++'], ['Tech', 'GraphQL,Node.js'], ['Over 5000 lines', 'Java,Shell,OCaml,Rails']]);
});

test('school notes and a course list are kept', async () => {
  const { parseResume } = await import('../dist/resume-import.js');
  const { toPlainText } = await import('../dist/resume-model.js');
  const r = parseResume([{ text: 'Ada Lovelace' }, { text: 'EDUCATION' }, { text: 'XYZ University' }, { text: 'Bachelor of Science in Computer Science - 3.8 GPA\tSep 2019 - May 2023' },
    { text: 'Won 1st place in the 2022 hackathon', bullet: true }, { text: 'Coursework: Algorithms (A), Cloud Computing', bullet: true }]);
  const e = r.education[0];
  assert.deepEqual([e.institution, e.studyType, e.area, e.score], ['XYZ University', 'Bachelor of Science', 'Computer Science', '3.8']);
  assert.deepEqual(e.highlights, ['Won 1st place in the 2022 hackathon']);
  assert.deepEqual(e.courses, ['Algorithms (A)', 'Cloud Computing']);
  assert.match(toPlainText(r), /- Won 1st place/);
});

test('hyphens pdf.js drops are put back from the drawing operators', async () => {
  const { restoreHyphens } = await import('../dist/pdf-extract.js');
  const items = [{ str: 'seeking highimpact roles in multi' }, { str: 'account set-ups' }, { str: 'Sep. 2023 Mar. 2024' }];
  assert.equal(restoreHyphens(items, 'seeking high­impact roles in multi­account set-ups Sep. 2023 ­ Mar. 2024'), true);
  assert.deepEqual(items.map((i) => i.str), ['seeking high-impact roles in multi­', 'account set-ups', 'Sep. 2023 - Mar. 2024']);
  const same = [{ str: 'different text' }];
  assert.equal(restoreHyphens(same, 'some­thing else'), false);
  assert.equal(same[0].str, 'different text');
});

test('every one-column look imports back with its jobs, dates and no lost letters', async () => {
  const sample = sampleResume();
  for (const t of TEMPLATES.filter((x) => x.columns === 1)) {
    const resume = normalize({ ...sample, meta: { whitewash: { template: t.id, font: t.font } } });
    const bytes = await drawn(resumePdf(resume, libs));
    // Ligatures are off, so "workflows" and "first" read back whole in every font.
    assert.match(pdfText(await pdfPages(bytes)), /workflows[\s\S]*first sketch/, t.id + ': ligatures');
    const back = (await importResume(fileOf(bytes, 'r.pdf'), { extractPages })).resume;
    assert.equal(back.basics.name, 'Alex Morgan', t.id);
    assert.equal(back.work.length, 2, t.id + ': jobs');
    assert.equal(back.work[0].startDate, '2021-03', t.id + ': dates');
    assert.equal(back.work[0].highlights.length, 3, t.id + ': bullets');
    assert.equal(back.education.length, 1, t.id + ': schools');
  }
});
