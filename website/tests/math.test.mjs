import test from 'node:test';
import assert from 'node:assert/strict';
import { DOMParser, XMLSerializer } from '@xmldom/xmldom';
import { ommlToMml, mmlToOmml, mmlToTex, mathText } from '../dist/math.js';
import { toDocx } from '../dist/docx-write.js';
import { blocksFromDocx } from '../dist/docx-read.js';
import { toMarkdown, toHtmlBody, tidy } from '../dist/conv-doc.js';
import { readLayout, findFigures, findRuledTables, drawnBullets, groupLines, lineText, blocksFromPdfPages } from '../dist/pdf-extract.js';
import { readZip, unpack } from '../dist/office-zip.js';

globalThis.DOMParser = DOMParser; globalThis.XMLSerializer = XMLSerializer;
const M = 'xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math"';
const omml = (inner) => new DOMParser().parseFromString('<m:oMath ' + M + '>' + inner + '</m:oMath>', 'application/xml').documentElement;
const r = (t, pr = '') => '<m:r>' + (pr ? '<m:rPr>' + pr + '</m:rPr>' : '') + '<m:t>' + t + '</m:t></m:r>';
const QUADRATIC = r('x') + r('=') + '<m:f><m:num>' + r('−b±') + '<m:rad><m:radPr><m:degHide m:val="1"/></m:radPr><m:deg/><m:e><m:sSup><m:e>' + r('b') + '</m:e><m:sup>' + r('2') + '</m:sup></m:sSup>' + r('−4ac') + '</m:e></m:rad></m:num><m:den>' + r('2a') + '</m:den></m:f>';

test('a Word equation becomes MathML, LaTeX and a plain reading', () => {
  const mml = ommlToMml(omml(QUADRATIC));
  assert.match(mml, /<mfrac><mrow><mo>−<\/mo><mi>b<\/mi><mo>±<\/mo><msqrt><msup><mi>b<\/mi><mn>2<\/mn><\/msup>/);
  assert.equal(mmlToTex(mml), 'x=\\frac{-b\\pm \\sqrt{b^{2}-4ac}}{2a}');
  assert.equal(mathText(mml), 'x=(−b±√(b^2−4ac))/2a');
});

test('sums, integrals, brackets, matrices, accents and letter styles', () => {
  const sum = ommlToMml(omml('<m:nary><m:naryPr><m:chr m:val="∑"/><m:limLoc m:val="undOvr"/></m:naryPr><m:sub>' + r('k=1') + '</m:sub><m:sup>' + r('n') + '</m:sup><m:e>' + r('k') + '</m:e></m:nary>'));
  assert.match(sum, /<munderover><mo movablelimits="false">∑<\/mo>/);
  assert.equal(mmlToTex(sum), '\\sum_{k=1}^{n}k');
  const matrix = ommlToMml(omml('<m:d><m:dPr><m:begChr m:val="["/><m:endChr m:val="]"/></m:dPr><m:e><m:m><m:mr><m:e>' + r('1') + '</m:e><m:e>' + r('0') + '</m:e></m:mr><m:mr><m:e>' + r('0') + '</m:e><m:e>' + r('1') + '</m:e></m:mr></m:m></m:e></m:d>'));
  assert.equal(mmlToTex(matrix), '\\begin{bmatrix}1 & 0 \\\\ 0 & 1\\end{bmatrix}');
  const reals = ommlToMml(omml(r('R', '<m:scr m:val="double-struck"/><m:sty m:val="p"/>')));
  assert.match(reals, /mathvariant="double-struck"/);
  assert.equal(mmlToTex(reals), '\\mathbb{R}');
  assert.equal(mmlToTex(ommlToMml(omml('<m:acc><m:accPr><m:chr m:val="&#x302;"/></m:accPr><m:e>' + r('f') + '</m:e></m:acc>'))), '\\hat{f}');
  assert.equal(mmlToTex(ommlToMml(omml('<m:func><m:fName>' + r('sin', '<m:sty m:val="p"/>') + '</m:fName><m:e>' + r('θ') + '</m:e></m:func>'))), '\\sin \\theta');
  assert.match(ommlToMml(omml(r('if x', '<m:nor/>'))), /<mtext>if x<\/mtext>/);
});

test('MathML goes back to Word equations that mean the same', () => {
  const mml = ommlToMml(omml(QUADRATIC));
  const back = mmlToOmml(mml);
  assert.match(back, /^<m:oMath>.*<m:f><m:num>.*<m:rad><m:radPr><m:degHide m:val="1"\/><\/m:radPr><m:deg\/><m:e><m:sSup>/);
  // And round again: the same MathML.
  assert.equal(ommlToMml(omml(back.replace(/^<m:oMath>|<\/m:oMath>$/g, ''))), mml);
  // A sum takes what follows as its body, brackets become one stretchy pair.
  const sum = mmlToOmml('<math><munderover><mo>∑</mo><mrow><mi>k</mi><mo>=</mo><mn>1</mn></mrow><mi>n</mi></munderover><msup><mi>k</mi><mn>2</mn></msup><mo>=</mo><mn>5</mn></math>');
  assert.match(sum, /<m:nary><m:naryPr><m:chr m:val="∑"\/><m:limLoc m:val="undOvr"\/><\/m:naryPr><m:sub>.*<\/m:sub><m:sup>.*<\/m:sup><m:e><m:sSup>.*<\/m:sSup><\/m:e><\/m:nary><m:r><m:t xml:space="preserve">=<\/m:t>/);
  const fenced = mmlToOmml('<math><mrow><mo stretchy="true">(</mo><mfrac><mn>1</mn><mi>n</mi></mfrac><mo stretchy="true">)</mo></mrow></math>');
  assert.match(fenced, /<m:d><m:dPr><m:begChr m:val="\("\/><m:endChr m:val="\)"\/><\/m:dPr><m:e><m:f>/);
  assert.match(mmlToOmml('<math><mi>x</mi></math>', true), /^<m:oMathPara><m:oMath>/);
  // Broken MathML never throws: the plain reading is written.
  assert.match(mmlToOmml('<math><mi>x</mfrac>'), /<m:oMath>/);
});

test('formulas survive Word → blocks → Word, Markdown and HTML', async () => {
  const mml = ommlToMml(omml(QUADRATIC));
  const doc = { title: 't', blocks: [{ t: 'p', runs: [{ text: 'Solve ' }, { text: mathText(mml), math: { mml } }, { text: ' now.' }] }, { t: 'p', align: 'center', runs: [{ text: 'E=mc^2', math: { mml: '<math display="block"><mi>E</mi><mo>=</mo><mi>m</mi><msup><mi>c</mi><mn>2</mn></msup></math>', display: true } }] }] };
  assert.equal(tidy(doc.blocks[0].runs).length, 3, 'a formula is never merged into its neighbours');
  const bytes = await toDocx(doc);
  let xml = '';
  for (const [name, entry] of await readZip(bytes)) if (name === 'word/document.xml') xml = new TextDecoder().decode(await unpack(entry));
  assert.match(xml, /xmlns:m="http:\/\/schemas.openxmlformats.org\/officeDocument\/2006\/math"/);
  assert.match(xml, /<w:t xml:space="preserve">Solve <\/w:t><\/w:r><m:oMath>/);
  assert.match(xml, /<m:oMathPara><m:oMath>/);
  const read = await blocksFromDocx(bytes);
  assert.equal(read.blocks[0].runs[1].math.mml, mml);
  assert.equal(read.blocks[1].runs[0].math.display, true);
  assert.equal(read.blocks[1].align, 'center');
  assert.match(toMarkdown(read), /Solve \$x=\\frac\{-b\\pm \\sqrt\{b\^\{2\}-4ac\}\}\{2a\}\$ now\./);
  assert.match(toMarkdown(read), /\$\$E=mc\^\{2\}\$\$/);
  assert.match(toHtmlBody(read), /<math xmlns="http:\/\/www.w3.org\/1998\/Math\/MathML" display="block">/);
});

test('the page size, margins and columns are written into the Word file', async () => {
  const bytes = await toDocx({ title: '', page: { width: 612, height: 792, top: 50, right: 60, bottom: 50, left: 60 }, font: 'serif', bodySize: 10, leading: 12, blocks: [
    { t: 'h', level: 1, runs: [{ text: 'Title' }] }, { t: 'p', runs: [{ text: 'left' }], cols: 2 }, { t: 'p', runs: [{ text: 'right' }], cols: 2 }, { t: 'p', runs: [{ text: 'note' }], aside: { x: 500, width: 80 } },
  ] });
  let xml = '', styles = '';
  for (const [name, entry] of await readZip(bytes)) { if (name === 'word/document.xml') xml = new TextDecoder().decode(await unpack(entry)); if (name === 'word/styles.xml') styles = new TextDecoder().decode(await unpack(entry)); }
  assert.match(xml, /<w:pgSz w:w="12240" w:h="15840"\/><w:pgMar w:top="1000" w:right="1200" w:bottom="1000" w:left="1200"/);
  assert.equal((xml.match(/<w:sectPr>/g) || []).length, 3, 'one section per change of columns');
  assert.match(xml, /<w:cols w:num="2" w:space="360"\/>/);
  assert.match(xml, /<w:framePr w:w="1600"[^>]*w:hAnchor="page" w:x="10000"/);
  assert.match(styles, /w:ascii="Times New Roman"/);
  assert.match(styles, /<w:sz w:val="20"\/>/);
});

// ----- PDF layout -----
const item = (str, x, y, more = {}) => ({ str, x, y, size: 10, width: str.length * (more.size || 10) * 0.5, font: 'ABCDEF+Body-Regular', b: false, i: false, mono: false, ...more });
const line = (str, x, y, more = {}) => groupLines([item(str, x, y, more)])[0];
const FILL = 'word '.repeat(19).trim();
const PAGE = { width: 612, height: 792 };
const math = { font: 'XYZABC+CMMI10' };

test('margin notes are split from the text beside them', () => {
  const lines = Array.from({ length: 8 }, (_, n) => groupLines([item(FILL.slice(0, 64), 72, 100 + n * 12), ...(n === 2 || n === 3 ? [item(n === 2 ? 'a side' : 'note', 420, 100 + n * 12, { size: 8 })] : [])])[0]);
  const read = readLayout(lines, PAGE);
  const asides = read.lines.filter((l) => l.aside);
  assert.deepEqual(asides.map(lineText), ['a side', 'note']);
  assert.ok(read.lines.filter((l) => !l.aside).every((l) => lineText(l) === FILL.slice(0, 64)));
  assert.deepEqual([read.left, read.right], [72, 392]);
  const doc = blocksFromPdfPages([{ ...PAGE, lines: read.lines, images: [], column: { left: read.left, right: read.right } }]);
  const note = doc.blocks.find((b) => b.aside);
  assert.equal(note.runs.map((r) => r.text).join(''), 'a side note');
  assert.equal(note.aside.x, 420);
  assert.ok(doc.blocks.indexOf(note) < doc.blocks.length - 1, 'the note is placed before the paragraph it sits beside');
  assert.deepEqual([doc.page.left, Math.round(doc.page.right)], [72, 220]);
});

test('raised symbols go back onto their line', () => {
  const lines = [...Array.from({ length: 6 }, (_, n) => line(FILL.slice(0, 64), 72, 100 + n * 12)),
    groupLines([item('We write B = A', 72, 190), item('.', 148, 190)])[0], line('T', 143, 185, { size: 7 })];
  const read = readLayout(lines, PAGE);
  const last = read.lines[read.lines.length - 1];
  assert.equal(read.lines.length, 7);
  assert.deepEqual(last.spans.map((s) => [s.text, !!s.sup]), [['We write B = A', false], ['T', true], ['.', false]]);
});

test('a formula on its own lines is marked as one region, text is left alone', () => {
  const lines = [...Array.from({ length: 6 }, (_, n) => line(FILL.slice(0, 64), 72, 100 + n * 12)),
    groupLines([item('x', 200, 200, math), item('=', 212, 200), item('a', 224, 194, math), item('(2.1)', 368, 200)])[0], line('2', 224, 206),
    line('A Centred Heading', 180, 240), line(FILL.slice(0, 64), 72, 260), line('\uFFFD\uFFFD\uFFFD \uFFFD\uFFFD', 72, 280)];
  const read = readLayout(lines, PAGE);
  assert.equal(read.regions.length, 2);
  assert.equal(read.regions[0].lines.length, 2, 'the denominator row belongs to the formula');
  assert.ok(read.regions[0].box.y > 160 && read.regions[0].box.bottom < 240 && read.regions[0].box.right <= 395);
  assert.equal(read.regions[1].text, '', 'glyphs with no letters behind them are never copied out as text');
  assert.ok(read.lines.some((l) => lineText(l) === 'A Centred Heading'));
  assert.equal(read.lines.length, 8);
});

test('a drawing with its labels is one figure; a ruled table is not', () => {
  const shape = (x, y, w, h, more = {}) => ({ x, y, right: x + w, bottom: y + h, rect: false, filled: false, stroked: true, ...more });
  const drawing = [shape(200, 300, 60, 30), shape(300, 300, 60, 30), shape(250, 380, 60, 30), shape(260, 315, 40, 0), shape(280, 318, 0, 62)];
  const text = [...Array.from({ length: 6 }, (_, n) => line(FILL.slice(0, 64), 72, 100 + n * 12)), line('Start', 215, 318), line('End', 265, 398),
    groupLines([item(FILL.slice(0, 20), 72, 340), item('Next', 318, 340)])[0], line('Figure 1. A long caption that describes the drawing above in words.', 72, 440)];
  const figures = findFigures(text, PAGE, drawing);
  assert.equal(figures.length, 1);
  assert.deepEqual(figures[0].lines.map(lineText).sort(), ['End', 'Next', 'Start']);
  assert.ok(text.some((l) => lineText(l) === FILL.slice(0, 20).trim()), 'text passing the drawing on the same baseline keeps its own words');
  assert.ok(figures[0].box.x <= 200 && figures[0].box.right >= 360 && figures[0].box.bottom < 430);
  const rules = Array.from({ length: 8 }, (_, n) => shape(72, 300 + n * 14, 400, 0)).concat(Array.from({ length: 4 }, (_, n) => shape(72 + n * 133, 300, 0, 98)));
  assert.equal(findFigures(text, PAGE, rules).length, 0);
});

test('a table drawn with rules is read cell by cell, however the boxes were drawn', () => {
  const box = (x, y, w, h) => ({ x, y, right: x + w, bottom: y + h, rect: true, plain: false, filled: false, stroked: true });
  // Three columns, three rows of cells, each cell its own stroked box (how pdf-lib and Word draw them).
  const xs = [72, 172, 272, 372], ys = [100, 120, 140, 160];
  const paths = [];
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) paths.push(box(xs[c], ys[r], 100, 20));
  const words = [['Name', 'Game', 'Fame'], ['Lebron', 'Basketball', 'High'], ['Ryan', 'Baseball', 'Low']];
  // Words on one baseline arrive as one line with a span per cell.
  const lines = [line('Before the table', 72, 80), ...words.map((row, r) => groupLines(row.map((w, c) => item(w, xs[c] + 4, ys[r] + 14)))[0]), line('After the table', 72, 190)];
  const read = findRuledTables(lines, PAGE, paths);
  assert.equal(read.tables.length, 1);
  assert.deepEqual(read.tables[0].rows.map((row) => row.map((cell) => cell.lines.map(lineText).join(' '))), words);
  assert.deepEqual(read.lines.map(lineText), ['Before the table', 'After the table']);
  assert.equal(read.paths.length, 0, 'the rules are used up, so they are not also lifted as a drawing');
  const blocks = blocksFromPdfPages([{ ...PAGE, lines: read.lines, tables: read.tables, images: [] }]);
  const table = blocks.blocks ? blocks.blocks.find((b) => b.t === 'table') : blocks.find((b) => b.t === 'table');
  assert.deepEqual(table.rows.map((row) => row.map((cell) => cell.map((r) => r.text).join(''))), words);

  // Rules round the outside only: rows come from the shared baselines.
  const outer = [box(72, 100, 300, 60), { x: 172, y: 100, right: 172.5, bottom: 160, rect: true, filled: true }, { x: 272, y: 100, right: 272.5, bottom: 160, rect: true, filled: true }];
  const open = findRuledTables(lines.map((l) => ({ ...l })), PAGE, outer);
  assert.equal(open.tables[0]?.rows.length, 3);

  // Boxes of a flow chart joined by a short line are not a table.
  const chart = [box(100, 300, 60, 30), box(260, 300, 60, 30), box(180, 400, 60, 30), { x: 160, y: 315, right: 260, bottom: 315.5, rect: true, stroked: true }];
  const labels = [line('Start', 110, 320), line('End', 270, 320), line('Check', 190, 420)];
  assert.equal(findRuledTables(labels, PAGE, chart).tables.length, 0);
});

test('a bullet drawn as a dot becomes a typed bullet on its line', () => {
  const dot = (x, y) => ({ x, y: y - 5, right: x + 3.4, bottom: y - 1.6, rect: false, filled: true });
  const lines = [line('First point', 90, 200), line('Second point', 90, 216), line('Not a list', 72, 240)];
  const read = drawnBullets(lines, [dot(76, 200), dot(76, 216), { x: 300, y: 400, right: 360, bottom: 440, rect: false, stroked: true }]);
  assert.deepEqual(read.lines.map(lineText), ['• First point', '• Second point', 'Not a list']);
  assert.equal(read.paths.length, 1);
});
