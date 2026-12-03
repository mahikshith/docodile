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
  assert.equal(TEMPLATES.length, 12);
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
    if (t.columns === 1) assert.equal(text.indexOf('Northwind') < text.indexOf('University of Texas'), !['academic', 'newgrad', 'harvard'].includes(t.id), t.id + ': section order');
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
