// The LaTeX page: source on the left, the pages you would download on the
// right. No TeX engine runs. The source is read by tex.js and set by the
// same PDF and Word writers as every other document.
import { convertFile } from './convert.js';
import { saveBlob } from './island.js';

const KEY = 'whitewash-latex';
const R = String.raw;

const STARTERS = {
  article: ['Article with formulas', R`\documentclass{article}
\usepackage{amsmath,amssymb}
\newcommand{\R}{\mathbb{R}}

\title{Least squares in one page}
\author{Your Name}
\date{}

\begin{document}
\maketitle

\begin{abstract}
A short summary of what this note shows.
\end{abstract}

\section{The problem}\label{sec:problem}
Given $A \in \R^{m \times n}$ and $b \in \R^m$, we look for the $x$ that makes
$\lVert Ax - b \rVert^2$ as small as possible.

\section{The answer}
Setting the gradient to zero gives the normal equations
\begin{equation}\label{eq:normal}
A^\top A x = A^\top b .
\end{equation}
When $A$ has full column rank, \eqref{eq:normal} has exactly one solution:
\[ x = (A^\top A)^{-1} A^\top b . \]

\begin{table}
\centering
\begin{tabular}{l r r}
\hline
Method & Cost & Stable \\
\hline
Normal equations & $mn^2$ & no \\
QR & $2mn^2$ & yes \\
\hline
\end{tabular}
\caption{Two ways to solve the problem of Section~\ref{sec:problem}}
\end{table}

\end{document}
`],
  resume: ['Resume', R`\documentclass[11pt]{article}
\usepackage{titlesec}
\titleformat{\section}{\large\bfseries}{}{0em}{}

% One job, school or project: \entry{What}{When}{Where}{Place}
\newcommand{\entry}[4]{\textbf{#1} \hfill #2 \\ \textit{#3} \hfill \textit{#4}}

\begin{document}

\begin{center}
{\Huge \textbf{Your Name}} \\
555-0100 $|$ \href{mailto:you@example.com}{you@example.com} $|$ \href{https://linkedin.com/in/you}{linkedin.com/in/you}
\end{center}

\section{Experience}
\entry{Software Engineer}{Jan 2022 -- Present}{Company Name}{City, Country}
\begin{itemize}
  \item Cut page load time by 40\% by moving image work to the browser
  \item Led a team of 4 through a rewrite used by 200,000 people a month
\end{itemize}

\entry{Junior Engineer}{Jun 2019 -- Dec 2021}{Another Company}{City, Country}
\begin{itemize}
  \item Built the billing reports that finance still uses every week
\end{itemize}

\section{Education}
\entry{BSc Computer Science}{2015 -- 2019}{University Name}{City, Country}

\section{Skills}
\textbf{Languages:} JavaScript, Python, SQL \\
\textbf{Tools:} Git, Docker, PostgreSQL

\end{document}
`],
  homework: ['Problem set', R`\documentclass{article}
\usepackage{amsmath,amssymb}

\begin{document}

\section*{Problem set 3}
Your Name \hfill Course name

\subsection*{Problem 1}
Show that $\sum_{k=1}^{n} k = \frac{n(n+1)}{2}$.

\begin{proof}
By induction. For $n = 1$ both sides are $1$. If it holds for $n$, then
\begin{align*}
\sum_{k=1}^{n+1} k &= \frac{n(n+1)}{2} + (n+1) \\
                   &= \frac{(n+1)(n+2)}{2} .
\end{align*}
\end{proof}

\subsection*{Problem 2}
Find the eigenvalues of
\[ A = \begin{pmatrix} 2 & 1 \\ 1 & 2 \end{pmatrix} . \]

\begin{enumerate}
  \item $\det(A - \lambda I) = (2-\lambda)^2 - 1$
  \item So $\lambda = 1$ or $\lambda = 3$.
\end{enumerate}

\end{document}
`],
  letter: ['Letter', R`\documentclass{article}
\begin{document}

\begin{flushright}
Your Name \\
Street and number \\
City
\end{flushright}

Dear Ms Smith,

I am writing about the position you posted last week. In my current job I
\textbf{run the weekly reporting} for a team of twelve, and I would like to do
the same for you.

I have attached my resume and can start in March.

Yours sincerely,

Your Name

\end{document}
`],
};

// Pieces to drop in at the cursor. `|` marks where the cursor lands.
const INSERTS = [
  ['Heading', R`\section{|}`], ['Bold', R`\textbf{|}`], ['Italic', R`\textit{|}`],
  ['List', '\\begin{itemize}\n  \\item |\n  \\item \n\\end{itemize}\n'],
  ['Table', '\\begin{tabular}{l r}\n\\hline\nName & Value \\\\\n\\hline\n| & \\\\\n\\hline\n\\end{tabular}\n'],
  ['Formula', '\\[ | \\]\n'], ['Fraction', R`\frac{|}{}`], ['Root', R`\sqrt{|}`], ['Sum', R`\sum_{k=1}^{n} |`], ['Integral', R`\int_{a}^{b} | \,dx`],
  ['Matrix', '\\begin{pmatrix} | & \\\\ & \\end{pmatrix}'], ['Link', R`\href{https://}{|}`],
];

let draft = null;

export function latexPage({ el, button, note, pickFile, onDrop }) {
  if (draft === null) { try { draft = localStorage.getItem(KEY); } catch { /* private mode */ } }
  if (draft === null || !draft.trim()) draft = STARTERS.article[1];
  const source = el('textarea', { class: 'latex-source', spellcheck: false, 'aria-label': 'LaTeX source' });
  source.value = draft;
  const pages = el('div', { class: 'latex-pages', 'aria-label': 'Preview', 'aria-live': 'polite' });
  const status = note(''), problems = note('');
  let timer, run = 0, urls = [], pdf = null;
  const name = () => 'document';
  const file = () => new File([source.value], name() + '.tex', { type: 'application/x-tex' });

  async function refresh() {
    const mine = ++run, text = source.value;
    draft = text;
    try { localStorage.setItem(KEY, text); } catch { /* full or private mode */ }
    if (!text.trim()) { pages.replaceChildren(); pdf = null; status.textContent = ''; problems.textContent = ''; save.disabled = true; return; }
    status.classList.remove('dev-bad');
    try {
      const { blocksFromTex } = await import('./tex.js');
      const read = blocksFromTex(text);
      const out = (await convertFile(file(), 'pdf', () => {}))[0];
      const bytes = new Uint8Array(await out.blob.arrayBuffer());
      const { renderPages } = await import('./conv-pdf.js');
      const first = await renderPages(bytes.slice(), { scale: 1.5, type: 'image/png', pages: [1] });
      const rest = first.count > 1 ? (await renderPages(bytes.slice(), { scale: 1.5, type: 'image/png', pages: Array.from({ length: Math.min(5, first.count - 1) }, (_, i) => i + 2) })).images : [];
      if (mine !== run) return;
      urls.forEach((u) => URL.revokeObjectURL(u));
      urls = [];
      pages.replaceChildren(...[...first.images, ...rest].map((page) => { const u = URL.createObjectURL(page.blob); urls.push(u); return el('img', { src: u, alt: 'Page ' + page.page }); }));
      pdf = out.blob;
      save.disabled = false;
      status.textContent = first.count + (first.count === 1 ? ' page' : ' pages') + (first.count > 6 ? ', first 6 shown' : '');
      const odd = read.unknown.filter((n) => n.length > 1).slice(0, 8);
      problems.textContent = odd.length ? 'Not understood, so only their words are kept: ' + odd.map((n) => '\\' + n).join(', ') + (read.unknown.length > odd.length ? ' and more' : '') : '';
    } catch (error) {
      if (mine !== run) return;
      status.textContent = /nothing in this file/i.test(error.message || '') ? 'Nothing to show yet.' : 'That didn’t work: ' + (error.message || 'unknown problem');
      status.classList.add('dev-bad');
    }
  }
  const later = () => { clearTimeout(timer); timer = setTimeout(refresh, 500); };

  // Whether the cursor sits inside a formula, so a fraction dropped into plain text gets its own $…$.
  function inMath(at) {
    const before = source.value.slice(0, at).replace(/\\\$/g, '');
    if ((before.match(/\$/g) || []).length % 2) return true;
    const open = Math.max(before.lastIndexOf('\\['), before.lastIndexOf('\\('), ...['equation', 'align', 'gather', 'multline'].map((e) => before.lastIndexOf('\\begin{' + e)));
    const shut = Math.max(before.lastIndexOf('\\]'), before.lastIndexOf('\\)'), ...['equation', 'align', 'gather', 'multline'].map((e) => before.lastIndexOf('\\end{' + e)));
    return open > shut;
  }
  function insert(piece) {
    const at = source.selectionStart, end = source.selectionEnd, picked = source.value.slice(at, end);
    if (/^\\(frac|sqrt|sum|int|begin\{pmatrix)/.test(piece) && !inMath(at)) piece = '$' + piece + '$';
    const text = piece.replace('|', picked), cursor = picked ? at + text.length : at + piece.indexOf('|');
    source.setRangeText(text, at, end, 'end');
    source.focus(); source.setSelectionRange(cursor, cursor);
    later();
  }
  async function load(f) {
    if (!f) return;
    if (f.size > 2_000_000) { status.textContent = 'That file is over 2 MB. Use Convert for big files.'; status.classList.add('dev-bad'); return; }
    source.value = (await f.text()).replace(/^\uFEFF/, '');
    refresh();
  }
  async function saveAs(to) {
    if (!source.value.trim()) return;
    try { const out = await convertFile(file(), to, () => {}); for (const o of out) saveBlob(o.blob, o.name); }
    catch (error) { status.textContent = 'That didn’t work: ' + (error.message || 'unknown problem'); status.classList.add('dev-bad'); }
  }

  const starter = el('select', { 'aria-label': 'Start from', onchange: () => { const pick = STARTERS[starter.value]; starter.value = ''; if (pick && (source.value.trim() === '' || Object.values(STARTERS).some((s) => s[1] === source.value) || confirmReplace())) { source.value = pick[1]; refresh(); } } },
    new Option('Start from…', ''), ...Object.entries(STARTERS).map(([id, [label]]) => new Option(label, id)));
  // Replacing typed work asks first, with a second click on the same menu rather than a pop-up.
  let asked = 0;
  const confirmReplace = () => { if (Date.now() - asked < 6000) { asked = 0; return true; } asked = Date.now(); status.textContent = 'This replaces what you typed. Pick it again to go ahead.'; status.classList.add('dev-bad'); return false; };
  const open = pickFile('.tex,.ltx,.latex,.txt', load);
  const save = button('Download PDF', () => { if (pdf) saveBlob(pdf, name() + '.pdf'); }, { primary: true });
  save.disabled = true;
  onDrop?.((f) => load(f));
  source.addEventListener('input', later);
  source.addEventListener('keydown', (event) => {
    if (event.key !== 'Tab' || event.shiftKey || event.ctrlKey || event.metaKey || event.altKey) return;
    // Tab indents. Escape then Tab leaves the box, so the keyboard is never trapped.
    if (source.dataset.leave) { delete source.dataset.leave; return; }
    event.preventDefault(); source.setRangeText('  ', source.selectionStart, source.selectionEnd, 'end'); later();
  });
  source.addEventListener('keyup', (event) => { if (event.key === 'Escape') source.dataset.leave = '1'; });
  refresh();
  return [
    el('div', { class: 'dev-row' }, starter, button('Open a .tex file', () => open.click(), { tip: 'Or drop one on the page' }), open),
    el('div', { class: 'dev-row latex-inserts', role: 'toolbar', 'aria-label': 'Insert' }, INSERTS.map(([label, piece]) => button(label, () => insert(piece), { tip: 'Insert at the cursor' }))),
    el('div', { class: 'latex-two' }, source, pages),
    status, problems,
    el('div', { class: 'dev-row' }, save, button('Word', () => saveAs('docx'), { tip: 'Formulas become Word equations' }), button('.tex', () => saveBlob(new Blob([source.value], { type: 'application/x-tex;charset=utf-8' }), name() + '.tex'), { tip: 'Save the source' })),
    note('The preview is the PDF you download. Docodile reads LaTeX itself and runs no TeX engine, so the page is set in our layout, not TeX’s, and package tricks and TikZ drawings are left out. Your text stays in this browser.'),
  ];
}
