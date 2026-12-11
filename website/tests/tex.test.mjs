import test from 'node:test';
import assert from 'node:assert/strict';
import { blocksFromTex, toTex, texEscape } from '../dist/tex.js';

const text = (b) => (b.runs || []).map((r) => r.text).join('');

const ARTICLE = String.raw`\documentclass{article}
\usepackage{amsmath}
\newcommand{\R}{\mathbb{R}}
\newcommand{\norm}[1]{\lVert #1 \rVert}
\title{A Note} \author{A. Author \and B. Writer}
\begin{document}
\maketitle
\section{Intro}\label{sec:intro}
Let $x \in \R^n$ with $\norm{x} = 1$. % a comment
\begin{equation}\label{eq:one}
a = b
\end{equation}
See Section~\ref{sec:intro}, \eqref{eq:two} and \cite{knuth}. It costs 50\% \& more.
\begin{align}
c &= d \label{eq:two} \\
e &= f
\end{align}
\subsection{Parts}
\begin{itemize}
  \item One \textbf{bold}
  \begin{enumerate}
    \item Inner
  \end{enumerate}
\end{itemize}
\begin{table}\begin{tabular}{l|r}
\hline Name & Value \\ \hline
\multicolumn{2}{c}{Total} \\
\end{tabular}\caption{Numbers}\end{table}
\begin{verbatim}
x = 1 % kept
\end{verbatim}
Na\"ive caf\'e\footnote{A note.}.
\begin{thebibliography}{9}\bibitem{knuth} Knuth, \emph{The TeXbook}.\end{thebibliography}
\end{document}`;

test('reads an article: title, numbers, references, formulas with the file’s own commands', () => {
  const doc = blocksFromTex(ARTICLE);
  assert.equal(doc.title, 'A Note');
  const heads = doc.blocks.filter((b) => b.t === 'h').map((b) => text(b).replace(/\u2002/g, ' '));
  assert.deepEqual(heads, ['A Note', '1 Intro', '1.1 Parts', 'References']);
  const inline = doc.blocks.flatMap((b) => b.runs || []).filter((r) => r.math && !r.math.display).map((r) => r.math.tex);
  assert.deepEqual(inline, ['x \\in \\mathbb{R}^n', '\\lVert x \\rVert = 1']);
  const shown = doc.blocks.filter((b) => b.runs?.[0]?.math?.display);
  assert.equal(shown.length, 2);
  assert.equal(shown[0].runs[1].text.trim(), '(1)');
  assert.equal(shown[1].runs[1].text.trim(), '(2–3)');
  assert.match(shown[1].runs[0].math.tex, /^\\begin\{align\*\}/);
  assert.ok(!/label|comment/.test(JSON.stringify(doc.blocks.filter((b) => b.t !== 'code'))));
  const see = doc.blocks.map(text).find((t) => t.startsWith('See'));
  assert.equal(see, 'See Section\u00A01, (2) and [1]. It costs 50% & more.');
});

test('reads lists, tables, code, accents and footnotes', () => {
  const { blocks } = blocksFromTex(ARTICLE);
  const items = blocks.filter((b) => b.t === 'li');
  assert.deepEqual(items.slice(0, 2).map((b) => [b.ordered, b.depth, text(b)]), [[false, 0, 'One bold'], [true, 1, 'Inner']]);
  assert.ok(items[0].runs.some((r) => r.b && r.text === 'bold'));
  const table = blocks.find((b) => b.t === 'table');
  assert.deepEqual(table.align, ['left', 'right']);
  assert.equal(table.rows[1][0].span, 2); assert.equal(table.rows[1][1].merged, true);
  assert.equal(text(blocks.find((b) => text(b).startsWith('Table'))), 'Table 1: Numbers');
  assert.equal(blocks.find((b) => b.t === 'code').text, 'x = 1 % kept');
  const para = blocks.find((b) => text(b).startsWith('Naïve'));
  assert.equal(text(para), 'Naïve café1.');
  assert.ok(para.runs.some((r) => r.sup && r.text === '1'));
  assert.equal(text(blocks[blocks.length - 1]), 'A note.');
});

test('a resume built from the file’s own commands reads as lines and bullets', () => {
  const src = String.raw`\documentclass{article}
\usepackage{titlesec}\titleformat{\section}{\large}{}{0em}{}
\newcommand{\resumeItem}[1]{\item\small{{#1 \vspace{-2pt}}}}
\newcommand{\resumeSubheading}[4]{\vspace{-2pt}\item
  \begin{tabular*}{0.97\textwidth}[t]{l@{\extracolsep{\fill}}r}
    \textbf{#1} & #2 \\ \textit{\small#3} & \textit{\small #4} \\
  \end{tabular*}\vspace{-7pt}}
\newcommand{\resumeSubHeadingListStart}{\begin{itemize}[leftmargin=0.15in, label={}]}
\newcommand{\resumeSubHeadingListEnd}{\end{itemize}}
\newcommand{\resumeItemListStart}{\begin{itemize}}
\newcommand{\resumeItemListEnd}{\end{itemize}\vspace{-5pt}}
\begin{document}
\begin{center}\textbf{\Huge Jo Doe} \\ \small 555-0100 $|$ \href{mailto:jo@example.org}{jo@example.org}\end{center}
\section{Experience}
\resumeSubHeadingListStart
  \resumeSubheading{Acme}{Jan 2020 -- Present}{Bachelor of Things}{Austin, TX}
  \resumeItemListStart
    \resumeItem{Built a thing}
    \resumeItem{Fixed 20\% of bugs}
  \resumeItemListEnd
\resumeSubHeadingListEnd
\end{document}`;
  const { blocks } = blocksFromTex(src);
  const lines = blocks.map((b) => b.t + ':' + text(b));
  assert.deepEqual(lines, ['p:Jo Doe\n555-0100 | jo@example.org', 'h:Experience', 'p:Acme\tJan 2020 – Present', 'p:Bachelor of Things\tAustin, TX', 'li:Built a thing', 'li:Fixed 20% of bugs']);
  assert.ok(blocks[0].runs.some((r) => r.href === 'mailto:jo@example.org'));
  // The date half of a line is marked so PDF and Word set it at the right margin.
  assert.deepEqual(blocks.map((b) => !!b.spread), [false, false, true, true, false, false]);
  assert.equal(blocksFromTex('Left \\hfill Right').blocks[0].spread, true);
});

test('odd input never throws or hangs', () => {
  for (const src of ['', '\\', '{', '}}}', '$x', '\\begin{itemize}\\item a', '\\newcommand{\\a}{\\a}\\a', '\\newcommand{\\a}{\\b}\\newcommand{\\b}{\\a\\a}\\a', '\\begin{tabular}{ll} a & b', '\\frac', '\\verb|x', '\\section', '\\href{x}', '$$', '\\[x', '\\end{document}', '\\begin{}', '\\item[', '%']) {
    assert.doesNotThrow(() => blocksFromTex(src), src);
  }
  const deep = '{'.repeat(3000) + 'x' + '}'.repeat(3000);
  assert.doesNotThrow(() => blocksFromTex(deep));
});

test('writes LaTeX that reads back the same', () => {
  const blocks = [
    { t: 'h', level: 1, runs: [{ text: 'Costs & terms_1' }] },
    { t: 'p', runs: [{ text: '50% of #1 is $5 {ok} ~ ^ \\ “q” – α ' }, { text: 'bold', b: true }, { text: ' ' }, { text: 'link', href: 'https://example.org/a_b?x=1&y=2' }, { text: ' ' }, { text: 'x^2', math: { tex: 'x^2' } }] },
    { t: 'p', align: 'center', runs: [{ text: 'E=mc^2', math: { tex: 'E=mc^2', display: true } }, { text: '\u2003(7)' }] },
    { t: 'li', ordered: false, depth: 0, n: 1, runs: [{ text: 'one' }] },
    { t: 'li', ordered: true, depth: 1, n: 1, runs: [{ text: 'inner' }] },
    { t: 'li', ordered: false, depth: 0, n: 2, runs: [{ text: 'two' }] },
    { t: 'code', text: 'if (a < b) { % not a comment\n  λ → x\n}' },
    { t: 'table', align: ['left', 'right'], head: 1, rows: [[[{ text: 'A' }], [{ text: 'B' }]], [[{ text: '1 & 2' }], [{ text: '3' }]]] },
    { t: 'quote', runs: [{ text: 'Said so.' }] },
  ];
  const tex = toTex({ title: 'T', blocks });
  assert.match(tex, /^\\documentclass\[11pt,a4paper\]\{article\}/);
  assert.match(tex, /\\DeclareUnicodeCharacter\{03B1\}\{\\ensuremath\{\\alpha\}\}/);
  assert.match(tex, /\\\[E=mc\^2 \\tag\{7\}\\\]/);
  assert.ok(!/producer|creator|\\date|\\author|\\today/i.test(tex));
  const back = blocksFromTex(tex).blocks;
  assert.deepEqual(back.map((b) => b.t), ['h', 'p', 'p', 'li', 'li', 'li', 'code', 'table', 'quote']);
  assert.equal(text(back[0]), 'Costs & terms_1');
  assert.equal(text(back[1]), '50% of #1 is $5 {ok} ~ ^ \\ “q” – α bold link x^2');
  assert.equal(back[1].runs.find((r) => r.href).href, 'https://example.org/a_b?x=1&y=2');
  assert.deepEqual(back.filter((b) => b.t === 'li').map((b) => [b.ordered, b.depth, text(b)]), [[false, 0, 'one'], [true, 1, 'inner'], [false, 0, 'two']]);
  assert.equal(back[6].text, blocks[6].text);
  assert.deepEqual(back[7].rows.map((r) => r.map((c) => c.map((x) => x.text).join(''))), [['A', 'B'], ['1 & 2', '3']]);
  assert.equal(texEscape('a_b 100%'), 'a\\_b 100\\%');
});

test('a resume saved as LaTeX reads back with the same people, jobs and dates', async () => {
  const { sampleResume, toLatex } = await import('../dist/resume-model.js');
  const { importResume } = await import('../dist/resume-import.js');
  const first = sampleResume(), tex = toLatex(first);
  assert.match(tex, /\\begin\{document\}[\s\S]*\\end\{document\}/);
  assert.ok(!/[^\\]%|[^\\]&/.test(tex.split('\\begin{document}')[1].replace(/\\href\{[^}]*\}/g, '')), 'percent and ampersand are escaped');
  const { resume } = await importResume({ name: 'resume.tex', arrayBuffer: async () => new TextEncoder().encode(tex).buffer });
  assert.equal(resume.basics.name, first.basics.name);
  assert.equal(resume.basics.email, first.basics.email);
  assert.equal(resume.work.length, first.work.length);
  assert.equal(resume.work[0].startDate, first.work[0].startDate);
  assert.equal(resume.work[0].highlights.length, first.work[0].highlights.length);
  assert.equal(resume.education.length, first.education.length);
});
