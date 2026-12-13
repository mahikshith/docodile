// LaTeX in and out, through the same block list as every other document.
//
// The reader is not TeX: it knows the commands and environments people
// actually write (sections, lists, tables, maths, emphasis, links, floats,
// bibliographies) and expands the file's own \newcommand and \def macros, so
// a resume template that defines \resumeItem still reads. Anything it does
// not know keeps its text and loses its effect. It never runs code, loads a
// package or reads another file. Formulas are passed on as LaTeX and drawn
// by the maths code like any other formula.
//
// The writer makes a plain article that compiles with pdfLaTeX as it is.
import { mmlToTex } from './math.js';

// ---------- Reading ----------

// Comments go, except inside code, which is hidden behind a marker first.
const CODE_RE = /\\begin\s*\{(verbatim|Verbatim|lstlisting|minted|alltt|BVerbatim)\*?\}[\s\S]*?\\end\s*\{\1\*?\}|\\verb\*?([^a-zA-Z\s])[^\n]*?\2/g;
function hideCode(source, kept) {
  return source.replace(/\r\n?/g, '\n').replace(CODE_RE, (m) => { kept.push(m); return '\u0002' + (kept.length - 1) + '\u0002'; });
}
const showCode = (s, kept) => s.replace(/\u0002(\d+)\u0002/g, (m, n) => kept[Number(n)]);
const stripComments = (s) => s.replace(/(^|[^\\])((?:\\\\)*)%.*$/gm, '$1$2');
// TeX reads a command's name before it puts arguments in, so "\small#1" must not become "\smallWord".
const fillArgs = (body, args) => body.replace(/(\\[a-zA-Z@]+)?#(\d)/g, (all, cmd, d) => { const a = args[Number(d) - 1] ?? ''; return (cmd ? cmd + (/^[a-zA-Z]/.test(a) ? ' ' : '') : '') + a; });

// The end of the group that opens at s[i] === '{', or -1.
function closeOf(s, i, open = '{', close = '}') {
  let depth = 0;
  for (let k = i; k < s.length; k++) {
    if (s[k] === '\\') { k++; continue; }
    if (s[k] === open) depth++;
    else if (s[k] === close && --depth === 0) return k;
  }
  return -1;
}
const skipSpace = (s, i) => { while (i < s.length && /[ \t\n]/.test(s[i])) i++; return i; };
// One argument: a braced group, a command, or a single character.
function readArg(s, i) {
  i = skipSpace(s, i);
  if (s[i] === '{') { const end = closeOf(s, i); return end < 0 ? [s.slice(i + 1), s.length] : [s.slice(i + 1, end), end + 1]; }
  if (s[i] === '\\') { const m = /^\\(?:[a-zA-Z@]+\*?|.)/.exec(s.slice(i)); return [m[0], i + m[0].length]; }
  return [s[i] || '', i + 1];
}
function readOpt(s, i) {
  const j = skipSpace(s, i);
  if (s[j] !== '[') return [null, i];
  const end = closeOf(s, j, '[', ']');
  return end < 0 ? [null, i] : [s.slice(j + 1, end), end + 1];
}
// The end of \begin{name} … \end{name} that opens just before `from`.
function endOfEnv(s, from, name) {
  const re = new RegExp('\\\\(begin|end)\\s*\\{' + name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\}', 'g');
  re.lastIndex = from;
  let depth = 1, m;
  while ((m = re.exec(s))) { depth += m[1] === 'begin' ? 1 : -1; if (!depth) return [m.index, m.index + m[0].length]; }
  return [s.length, s.length];
}

// \newcommand{\x}[2][d]{…}, \renewcommand, \providecommand, \def\x#1#2{…},
// \DeclareMathOperator{\x}{name}, \newenvironment{x}{before}{after}.
function takeMacros(src, macros, envs) {
  let out = '', i = 0;
  const re = /\\(newcommand|renewcommand|providecommand|DeclareRobustCommand|def|DeclareMathOperator|newenvironment|renewenvironment)\*?(?![a-zA-Z])/g;
  let m;
  while ((m = re.exec(src))) {
    let k = m.index + m[0].length, name, n = 0, first = null, body;
    if (m[1] === 'def') {
      const nm = /^\s*\\([a-zA-Z@]+)((?:#\d)*)\s*(?=\{)/.exec(src.slice(k));
      if (!nm) continue;
      name = nm[1]; n = nm[2].length / 2; k += nm[0].length;
      [body, k] = readArg(src, k);
    } else if (/environment/.test(m[1])) {
      [name, k] = readArg(src, k);
      let count; [count, k] = readOpt(src, k); n = Number(count) || 0;
      [first, k] = readOpt(src, k);
      let before, after; [before, k] = readArg(src, k); [after, k] = readArg(src, k);
      envs.set(name, { n, first, before, after });
      out += src.slice(i, m.index); i = k; re.lastIndex = k;
      continue;
    } else {
      [name, k] = readArg(src, k);
      name = name.replace(/^\\/, '');
      if (m[1] === 'DeclareMathOperator') { [body, k] = readArg(src, k); body = '\\operatorname{' + body + '}'; }
      else { let count; [count, k] = readOpt(src, k); n = Number(count) || 0; [first, k] = readOpt(src, k); [body, k] = readArg(src, k); }
    }
    if (name && body !== undefined && !(m[1] === 'providecommand' && macros.has(name))) macros.set(name, { n, first, body });
    out += src.slice(i, m.index); i = k; re.lastIndex = k;
  }
  return out + src.slice(i);
}

// Replaces the file's own macros in a string, a bounded number of times.
function expand(s, macros, budget = { left: 4000 }, depth = 0) {
  if (!macros.size || depth > 40) return s;
  const re = /\\([a-zA-Z@]+)\*?/g;
  let out = '', i = 0, m;
  while ((m = re.exec(s))) {
    const mac = macros.get(m[1]);
    if (!mac || budget.left <= 0) continue;
    budget.left--;
    let k = m.index + m[0].length;
    const args = [];
    if (mac.n && mac.first !== null) { const [opt, next] = readOpt(s, k); args.push(opt ?? mac.first); k = next; }
    while (args.length < mac.n) { const [arg, next] = readArg(s, k); args.push(arg); k = next; }
    const body = fillArgs(mac.body, args);
    // A letter straight after a macro with no arguments must not join its text.
    out += s.slice(i, m.index) + expand(body, macros, budget, depth + 1);
    if (!mac.n && /\s/.test(s[k] || '')) k = skipSpace(s, k);
    i = k; re.lastIndex = k;
  }
  return out + s.slice(i);
}

const ACCENTS = { "'": '\u0301', '`': '\u0300', '^': '\u0302', '"': '\u0308', '~': '\u0303', '=': '\u0304', '.': '\u0307', c: '\u0327', v: '\u030C', u: '\u0306', H: '\u030B', r: '\u030A', k: '\u0328', d: '\u0323', b: '\u0331' };
const SYMBOLS = { LaTeX: 'LaTeX', TeX: 'TeX', LaTeXe: 'LaTeX2e', ldots: '…', dots: '…', textellipsis: '…', textbackslash: '\\', textasciitilde: '~', textasciicircum: '^', textbar: '|', textless: '<', textgreater: '>', textbullet: '•', textendash: '–', textemdash: '—', textquoteleft: '‘', textquoteright: '’', textquotedblleft: '“', textquotedblright: '”', textregistered: '®', texttrademark: '™', copyright: '©', textcopyright: '©', textdegree: '°', pounds: '£', textsterling: '£', texteuro: '€', euro: '€', S: '§', P: '¶', dag: '†', ddag: '‡', ss: 'ß', ae: 'æ', AE: 'Æ', oe: 'œ', OE: 'Œ', o: 'ø', O: 'Ø', aa: 'å', AA: 'Å', l: 'ł', L: 'Ł', i: 'ı', j: 'ȷ', quad: '\u2003', qquad: '\u2003\u2003', enspace: '\u2002', thinspace: '\u2009', textvisiblespace: '␣', slash: '/', textperiodcentered: '·', cdot: '·', textrightarrow: '→', rightarrow: '→', leftarrow: '←', checkmark: '✓', hfill: '\t', dotfill: ' … ', textdollar: '$', textunderscore: '_', lbrack: '[', rbrack: ']', faPhone: '', faEnvelope: '', faGithub: '', faLinkedin: '' };
const STYLES = { textbf: { b: true }, textit: { i: true }, emph: { i: true }, textsl: { i: true }, underline: { u: true }, uline: { u: true }, texttt: { code: true }, sout: { s: true }, st: { s: true }, textsuperscript: { sup: true }, textsubscript: { sub: true }, hl: { mark: true }, textmd: {}, textrm: {}, textsf: {}, textup: {}, textnormal: {}, textsc: {}, mbox: {}, hbox: {}, text: {}, makebox: {}, raisebox: {}, scshape: {} };
const SWITCHES = { bfseries: { b: true }, bf: { b: true }, itshape: { i: true }, it: { i: true }, em: { i: true }, slshape: { i: true }, ttfamily: { code: true }, tt: { code: true }, mdseries: { b: false }, upshape: { i: false }, normalfont: { b: false, i: false, code: false } };
const SECTIONS = { part: 1, chapter: 1, section: 2, subsection: 3, subsubsection: 4, paragraph: 5, subparagraph: 6 };
const MATH_ENVS = ['equation', 'align', 'gather', 'multline', 'eqnarray', 'alignat', 'flalign', 'displaymath', 'math', 'dmath'];
const CODE_ENVS = ['verbatim', 'Verbatim', 'lstlisting', 'minted', 'alltt', 'BVerbatim'];
const TABLE_ENVS = ['tabular', 'tabularx', 'tabulary', 'longtable', 'array', 'tabu', 'supertabular', 'xltabular'];
// Commands that take arguments and leave nothing behind, with how many they take.
const SILENT = { label: 1, index: 1, usepackage: 1, documentclass: 1, pagestyle: 1, thispagestyle: 1, bibliographystyle: 1, setlength: 2, addtolength: 2, setcounter: 2, addtocounter: 2, vspace: 1, hspace: 1, vskip: 0, input: 1, include: 1, graphicspath: 1, geometry: 1, hypersetup: 1, definecolor: 3, pagenumbering: 1, phantom: 1, vphantom: 1, hphantom: 1, titleformat: 5, titlespacing: 4, fancyhead: 1, fancyfoot: 1, fancyhf: 1, renewcommand: 2, pdfgentounicode: 0, linespread: 1, bibliography: 1, addbibresource: 1, nocite: 1, cline: 1, cmidrule: 1, rule: 2, color: 1, pagecolor: 1, captionsetup: 1, newcolumntype: 2, urlstyle: 1, raggedbottom: 0, raggedright: 0, tolerance: 0, selectfont: 0, fontsize: 2, pdfbookmark: 2, addcontentsline: 3, markboth: 2, markright: 1, newcounter: 1, theoremstyle: 1, newtheorem: 2, lstset: 1, usetikzlibrary: 1, tikzset: 1, pgfplotsset: 1, setmainfont: 1, setsansfont: 1, setmonofont: 1, columnsep: 0, vfill: 0, smallskip: 0, medskip: 0, bigskip: 0, noindent: 0, indent: 0, centering: 0, maketitle: 0, tableofcontents: 0, listoffigures: 0, listoftables: 0, appendix: 0, frontmatter: 0, mainmatter: 0, backmatter: 0, sloppy: 0, protect: 0, relax: 0, leavevmode: 0, null: 0, par: 0, small: 0, footnotesize: 0, scriptsize: 0, tiny: 0, normalsize: 0, large: 0, Large: 0, LARGE: 0, huge: 0, Huge: 0, hline: 0, toprule: 0, midrule: 0, bottomrule: 0, addlinespace: 0, strut: 0, nopagebreak: 0, samepage: 0, onehalfspacing: 0, doublespacing: 0, singlespacing: 0, printbibliography: 0, makeatletter: 0, makeatother: 0, FloatBarrier: 0, hrulefill: 0, textwidth: 0, linewidth: 0, columnwidth: 0, baselineskip: 0, parskip: 0, parindent: 0, fill: 0, displaystyle: 0, rmfamily: 0, sffamily: 0, break: 0, allowbreak: 0, xspace: 0, endfirsthead: 0, endhead: 0, endfoot: 0, endlastfoot: 0, extracolsep: 1, arraystretch: 0, tabcolsep: 0, kern: 0, hskip: 0, raggedleft: 0 };

export function blocksFromTex(source) {
  const macros = new Map(), envs = new Map();
  const kept = [];
  let src = takeMacros(stripComments(hideCode(String(source || ''), kept)), macros, envs);
  const numbered = /\\documentclass[^{]*\{(article|report|book|amsart|amsbook|scrartcl|scrreprt|scrbook|memoir|IEEEtran|llncs|elsarticle|revtex4-?\d?|acmart|siamart\w*)\}/.test(src) && !/\\titleformat|\\setcounter\s*\{secnumdepth\}\s*\{0\}/.test(src);
  const meta = {};
  for (const key of ['title', 'author', 'date']) {
    const m = new RegExp('\\\\' + key + '\\s*(?=[\\[{])').exec(src);
    if (!m) continue;
    let k = m.index + m[0].length; [, k] = readOpt(src, k);
    [meta[key]] = readArg(src, k);
  }
  const start = src.search(/\\begin\s*\{document\}/);
  if (start >= 0) src = src.slice(src.indexOf('}', start) + 1);
  const stop = src.search(/\\end\s*\{document\}/);
  if (stop >= 0) src = src.slice(0, stop);
  const shift = /\\chapter\*?\s*[\[{]/.test(src) || (meta.title && /\\maketitle/.test(src)) ? 0 : 1;
  const budget = { left: 20000 };
  // The file's own commands are put in place first, so a list opened by one command and closed by another still pairs up.
  src = showCode(expand(src, macros, budget), kept);
  const notes = [], unknown = new Set();
  // Numbers the way LaTeX gives them: sections, formulas, figures, tables, theorems, sources.
  const count = { sec: [0, 0, 0, 0], eq: 0, figure: 0, table: 0 };
  const labels = new Map(), cites = new Map();
  let current = '', float = '';
  const REF = '\u0001';
  { const re = /\\bibitem\s*(?:\[[^\]]*\])?\s*\{([^}]*)\}/g; let m; while ((m = re.exec(src))) cites.set(m[1].trim(), cites.size + 1); }
  const PLAIN = { cdot: '·', bullet: '•', textbullet: '•', rightarrow: '→', to: '→', leftarrow: '←', times: '×', sim: '~', pm: '±', diamond: '⋄', star: '⋆', circ: '∘', vert: '|', mid: '|', textbar: '|', ast: '∗', geq: '≥', leq: '≤', ge: '≥', le: '≤', '%': '%', ',': ' ', ';': ' ', ' ': ' ', quad: ' ' };

  const blocks = [];
  function reader({ inline = false } = {}) {
    let runs = [], style = {}, align = '', quote = 0;
    const lists = [];
    const out = [];
    const push = (text, extra = {}) => { if (!text) return; const last = runs[runs.length - 1], st = { ...style, ...extra }; const key = JSON.stringify(st); if (last && !last.math && last.key === key) last.text += text; else runs.push({ text, ...st, key }); };
    const emit = (b) => { if (quote && b.t !== 'quote') b.quote = quote; out.push(b); };
    function flush() {
      for (const r of runs) { delete r.key; if (!r.math) r.text = r.text.replace(/[ \n]+/g, ' ').replace(/ ?\u2028 ?/g, '\n'); }
      while (runs.length && !runs[0].math && !runs[0].text.trim()) runs.shift();
      for (let n = 1; n < runs.length; n++) if (!runs[n].math && !runs[n - 1].math && /\n$/.test(runs[n - 1].text)) runs[n].text = runs[n].text.replace(/^ +/, '');
      while (runs.length && !runs[runs.length - 1].math && !runs[runs.length - 1].text.trim()) runs.pop();
      if (runs.length) { runs[0].math || (runs[0].text = runs[0].text.replace(/^[ \n]+/, '')); const last = runs[runs.length - 1]; last.math || (last.text = last.text.replace(/[ \n]+$/, '')); }
      const mine = runs; runs = [];
      if (!mine.length) return;
      const item = lists[lists.length - 1];
      if (item && !item.used) { item.used = true; emit({ t: 'li', ordered: item.ordered, depth: lists.length - 1, n: item.n, runs: item.label ? [...item.label, { text: ' ' }, ...mine] : mine }); return; }
      if (item) { emit({ t: 'p', runs: mine, indent: lists.length }); return; }
      if (quote) { emit({ t: 'quote', runs: mine }); return; }
      // \hfill in a plain line pushes what follows to the right margin.
      const spread = !align && mine.some((r) => !r.math && r.text.includes('\t'));
      emit({ t: 'p', runs: mine, ...(align ? { align } : {}), ...(spread ? { spread: true } : {}) });
    }
    const math = (tex, display, tag = '') => {
      const clean = expand(tex, macros, budget).replace(/\\label\s*\{[^}]*\}/g, '').replace(/\\(?:nonumber|notag)\b/g, '').trim();
      if (!clean) return;
      // "$|$" and "$\cdot$" are punctuation, not formulas.
      if (!display) { const plain = clean.replace(/\\([a-zA-Z]+|[%,; ])\s*/g, (all, n) => Object.hasOwn(PLAIN, n) ? PLAIN[n] : all); if (/^[|·•→←×~±⋄⋆∘∗≥≤\-+.,:;\/\d\s%]*$/.test(plain)) { push(plain.replace(/-/g, '−').replace(/\s+/g, ' ')); return; } }
      const run = { text: clean, math: { tex: clean, display: !!display } };
      if (display && !inline) { flush(); emit({ t: 'p', align: 'center', runs: tag ? [run, { text: '\u2003(' + tag + ')' }] : [run] }); } else runs.push(run);
    };
    // The numbers LaTeX would print beside a display formula, and which label means which.
    function numberMath(base, body) {
      const lines = ['equation', 'multline', 'dmath'].includes(base) ? [body] : body.split(/\\\\(?![a-zA-Z])/);
      const got = [];
      for (const line of lines) {
        if (!line.trim() || /\\(?:nonumber|notag)\b/.test(line)) continue;
        got.push(++count.eq);
        for (const m of line.matchAll(/\\label\s*\{([^}]*)\}/g)) labels.set(m[1].trim(), String(count.eq));
      }
      return !got.length ? '' : got.length === 1 ? String(got[0]) : got[0] + '–' + got[got.length - 1];
    }
    const inlineRuns = (s) => { const r = reader({ inline: true }); r.setStyle(style); r.walk(s); return r.done().flatMap((b, i) => [...(i ? [{ text: ' ' }] : []), ...(b.runs || [])]); };

    function table(spec, body) {
      const aligns = [];
      for (let i = 0; i < spec.length; i++) {
        const c = spec[i];
        if ('lcr'.includes(c)) aligns.push({ l: 'left', c: 'center', r: 'right' }[c]);
        else if ('pmbXLCRJ'.includes(c)) { aligns.push(c === 'C' ? 'center' : c === 'R' ? 'right' : 'left'); if (spec[i + 1] === '{') i = closeOf(spec, i + 1); }
        else if ('@!><'.includes(c) && spec[skipSpace(spec, i + 1)] === '{') i = closeOf(spec, skipSpace(spec, i + 1));
        else if (c === '*') { const [n, a] = readArg(spec, i + 1), [inner, b] = readArg(spec, a); for (let k = 0; k < Math.min(40, Number(n) || 0); k++) for (const ch of inner) if ('lcr'.includes(ch)) aligns.push({ l: 'left', c: 'center', r: 'right' }[ch]); i = b - 1; }
      }
      const split = (s, at) => { const parts = []; let depth = 0, last = 0; for (let i = 0; i < s.length; i++) { if (s[i] === '\\' && at === '\\\\' && s[i + 1] === '\\' && !depth) { parts.push(s.slice(last, i)); i++; last = i + 1; const [, k] = readOpt(s, last); last = k; i = k - 1; continue; } if (s[i] === '\\') { i++; continue; } if (s[i] === '{') depth++; else if (s[i] === '}') depth--; else if (at === '&' && s[i] === '&' && !depth) { parts.push(s.slice(last, i)); last = i + 1; } } parts.push(s.slice(last)); return parts; };
      const hide = [];
      const flat = body.replace(/\\begin\s*\{(\w+\*?)\}[\s\S]*?\\end\s*\{\1\}/g, (m) => { hide.push(m); return '\u0000' + (hide.length - 1) + '\u0000'; });
      const show = (s) => s.replace(/\u0000(\d+)\u0000/g, (m, n) => hide[Number(n)]);
      const rows = [];
      for (const line of split(flat, '\\\\')) {
        const text = line.replace(/\\(?:hline|toprule|midrule|bottomrule|endfirsthead|endhead|endfoot|endlastfoot)\b|\\(?:cline|cmidrule)\s*(?:\([^)]*\))?\s*\{[^}]*\}|\\addlinespace(?:\[[^\]]*\])?|\\rowcolor\s*(?:\[[^\]]*\])?\s*\{[^}]*\}/g, '');
        if (!text.trim()) continue;
        const row = [];
        for (const cellText of split(text, '&')) {
          const multi = /^\s*\\multicolumn\s*\{(\d+)\}/.exec(cellText);
          if (multi) {
            let k = multi[0].length; [, k] = readArg(cellText, k); const [inner] = readArg(cellText, k);
            const cell = inlineRuns(show(inner)); const span = Math.min(50, Number(multi[1]) || 1);
            if (span > 1) cell.span = span;
            row.push(cell);
            for (let n = 1; n < span; n++) { const filler = []; filler.merged = true; row.push(filler); }
          } else row.push(inlineRuns(show(cellText)));
        }
        rows.push(row);
      }
      const width = Math.max(0, ...rows.map((r) => r.length));
      if (!width) return;
      // Two cells pushed to the two margins are one line with its date on the right, not a table.
      if (width === 2 && /extracolsep\s*\{\s*\\fill/.test(spec)) { flush(); for (const r of rows) { const two = r[1] && r[1].length; const line = two ? [...r[0], { text: '\t' }, ...r[1]] : r[0]; if (line.length) emit({ t: 'p', runs: line, ...(two ? { spread: true } : {}) }); } return; }
      for (const r of rows) while (r.length < width) r.push([]);
      flush();
      // A one-cell table is a box around a paragraph, not a table.
      if (width === 1) { for (const r of rows) if (r[0].length) emit({ t: 'p', runs: r[0], ...(aligns[0] && aligns[0] !== 'left' ? { align: aligns[0] } : {}) }); return; }
      emit({ t: 'table', rows, align: Array.from({ length: width }, (_, i) => aligns[i] || 'left'), head: /\\(?:midrule|hline|endhead)/.test(body) && rows.length > 1 ? 1 : 0 });
    }

    function environment(name, args, body) {
      const base = name.replace(/\*$/, '');
      if (MATH_ENVS.includes(base)) { const tag = name === base && !['displaymath', 'math'].includes(base) ? numberMath(base, body) : ''; math(['equation', 'displaymath', 'math', 'dmath'].includes(base) ? body : '\\begin{' + (base === 'eqnarray' ? 'align' : base) + '*}' + (base === 'eqnarray' ? body.replace(/&\s*([=<>]|\\[a-z]+)\s*&/g, '&$1') : body) + '\\end{' + (base === 'eqnarray' ? 'align' : base) + '*}', base !== 'math', tag); return; }
      if (CODE_ENVS.includes(base)) { flush(); emit({ t: 'code', text: body.replace(/^\s*\n/, '').replace(/\s+$/, '') }); return; }
      if (TABLE_ENVS.includes(base)) {
        let k = 0, spec;
        if (['tabularx', 'tabulary', 'xltabular'].includes(base) || name === 'tabular*') [, k] = readArg(body, k);
        [, k] = readOpt(body, k); [spec, k] = readArg(body, k);
        table(spec, body.slice(k)); return;
      }
      if (['itemize', 'enumerate', 'description', 'compactitem', 'compactenum', 'inparaenum', 'checklist', 'tasks'].includes(base) || envItems(body)) {
        flush();
        const ordered = /enum/.test(base);
        const parts = splitItems(body);
        // A list with its marks switched off is only a way to indent.
        if (/label\s*=\s*(\{\s*\}|,|$)/.test(args.raw || '')) { for (const part of parts) { walk(part.text); flush(); } return; }
        if (parts[0].text.trim()) walk(parts[0].text);
        parts.slice(1).forEach((part, i) => {
          flush();
          lists.push({ ordered, n: i + 1, used: false, label: part.label !== null && part.label.trim() ? inlineRuns(base === 'description' ? '\\textbf{' + part.label + '}' : part.label) : null });
          walk(part.text); flush();
          const item = lists.pop();
          if (!item.used && item.label) emit({ t: 'li', ordered, depth: lists.length, n: i + 1, runs: item.label });
        });
        return;
      }
      if (['quote', 'quotation', 'verse', 'displayquote'].includes(base)) { flush(); quote++; walk(body); flush(); quote--; return; }
      if (['center', 'flushleft', 'flushright', 'centering'].includes(base)) { flush(); const was = align; align = base === 'flushleft' ? 'left' : base === 'flushright' ? 'right' : 'center'; walk(body); flush(); align = was; return; }
      if (base === 'abstract') { flush(); emit({ t: 'h', level: Math.min(6, 2 - shift + 1), runs: [{ text: 'Abstract' }] }); walk(body); flush(); return; }
      if (base === 'thebibliography') { flush(); emit({ t: 'h', level: 2 - shift, runs: [{ text: 'References' }] }); const items = body.replace(/^\s*\{[^}]*\}/, '').split(/\\bibitem\s*(?:\[[^\]]*\])?\s*\{[^}]*\}/).slice(1); items.forEach((text, i) => { const r = inlineRuns(text); if (r.length) emit({ t: 'li', ordered: true, depth: 0, n: i + 1, runs: r }); }); return; }
      if (['tikzpicture', 'pgfpicture', 'picture', 'pspicture', 'axis', 'circuitikz', 'forest'].includes(base)) { flush(); emit({ t: 'p', runs: [{ text: '[A drawing made with ' + base + ' is not shown]', i: true }] }); return; }
      if (['comment', 'filecontents'].includes(base)) return;
      if (['theorem', 'lemma', 'proposition', 'corollary', 'definition', 'remark', 'example', 'proof', 'claim', 'exercise', 'solution', 'note'].includes(base)) { flush(); let n = ''; if (base !== 'proof' && base !== 'solution' && name === base) { count[base] = (count[base] || 0) + 1; n = ' ' + count[base]; current = String(count[base]); } push(base[0].toUpperCase() + base.slice(1) + n + (args.opt ? ' (' + args.opt + ')' : '') + '. ', base === 'proof' ? { i: true } : { b: true }); walk(body); flush(); return; }
      const custom = envs.get(name);
      if (custom) { const [first, k] = custom.n && custom.first !== null ? readOpt(body, 0) : [null, 0]; let at = k; const got = first !== null || custom.first !== null ? [first ?? custom.first] : []; while (got.length < custom.n) { const [a, next] = readArg(body, at); got.push(a); at = next; } const fill = (t) => fillArgs(t, got); walk(fill(custom.before) + body.slice(at) + fill(custom.after)); return; }
      // figure, table, minipage, multicols, frame and anything unknown: the inside is read as it is.
      let k = 0; [, k] = readOpt(body, 0);
      if (['minipage', 'adjustwidth', 'multicols', 'wrapfigure', 'subfigure', 'tcolorbox', 'frame', 'block', 'columns', 'column'].includes(base)) { for (let n = base === 'wrapfigure' || base === 'adjustwidth' ? 2 : base === 'tcolorbox' || base === 'columns' ? 0 : 1; n > 0 && body[skipSpace(body, k)] === '{'; n--) [, k] = readArg(body, k); }
      const was = float; if (base === 'figure' || base === 'table') float = base;
      flush(); walk(body.slice(k)); flush(); float = was;
    }
    const envItems = (body) => /(^|[^\\])\\item\b/.test(body.replace(/\\begin\s*\{(\w+\*?)\}[\s\S]*?\\end\s*\{\1\}/g, ''));
    // Splits a list's body at its own \item commands (not a nested list's).
    function splitItems(body) {
      const parts = [{ label: null, text: '' }];
      let depth = 0, brace = 0, last = 0;
      const re = /\\(begin|end)\s*\{[^}]*\}|\\item\b|\\.|[{}]/g;
      let m;
      while ((m = re.exec(body))) {
        if (m[1] === 'begin') depth++; else if (m[1] === 'end') depth--;
        else if (m[0] === '{') brace++; else if (m[0] === '}') brace--;
        else if (m[0] === '\\item' && !depth && !brace) {
          parts[parts.length - 1].text += body.slice(last, m.index);
          const [label, k] = readOpt(body, m.index + 5);
          parts.push({ label, text: '' }); last = k; re.lastIndex = k;
        }
      }
      parts[parts.length - 1].text += body.slice(last);
      return parts;
    }

    let nest = 0, deep = 0;
    function walk(input) {
      // Braces nested hundreds deep are not a document: the words are kept and the rest is dropped.
      if (deep > 150) { push(input.replace(/[{}\\]/g, '')); return; }
      deep++;
      try { walkIn(input); } finally { deep--; }
    }
    function walkIn(input) {
      const s = input;
      let i = 0, text = '';
      const put = () => { if (text) { push(text); text = ''; } };
      while (i < s.length) {
        const c = s[i];
        if (c === '\\') {
          const m = /^\\([a-zA-Z@]+)(\*?)/.exec(s.slice(i, i + 60));
          if (!m) {
            const sym = s[i + 1];
            if (sym === '\\') { put(); i += 2; const [, k] = readOpt(s, i); i = k; if (inline || runs.length) push('\u2028'); continue; }
            if (sym === '(' || sym === '[') { put(); const close = s.indexOf('\\' + (sym === '(' ? ')' : ']'), i + 2); const end = close < 0 ? s.length : close; math(s.slice(i + 2, end), sym === '['); i = end + 2; continue; }
            if (Object.hasOwn(ACCENTS, sym) && sym !== 'c' && /[^a-zA-Z]/.test(sym)) { const [arg, k] = readArg(s, i + 2); text += (arg.replace(/^\\([ij])$/, (a, l) => l === 'i' ? 'i' : 'j') + ACCENTS[sym]).normalize('NFC'); i = k; continue; }
            if (sym === ',' || sym === ';' || sym === ':' || sym === '!' || sym === ' ' || sym === '\n') { text += sym === '!' ? '' : ' '; i += 2; continue; }
            if (sym === '-' || sym === '/') { i += 2; continue; }
            text += sym || ''; i += 2; continue;
          }
          const name = m[1];
          let k = i + m[0].length;
          if (macros.has(name) && budget.left > 0 && nest < 40) {
            // The file's own command: put its body in place and read on.
            const one = expandOne(s, i, name);
            put(); nest++; walk(one.text); nest--; i = one.next; continue;
          }
          if (name === 'begin') {
            put();
            const [env, a] = readArg(s, k);
            const [stop, after] = endOfEnv(s, a, env);
            let from = a; const args = {};
            if (!MATH_ENVS.includes(env.replace(/\*$/, '')) && !TABLE_ENVS.includes(env.replace(/\*$/, '')) && !CODE_ENVS.includes(env)) { const [opt, b] = readOpt(s, from); if (opt !== null && !/\\item\b/.test(opt)) { args.raw = opt; args.opt = ['theorem', 'lemma', 'definition', 'proposition', 'corollary', 'remark', 'example'].includes(env) ? opt : ''; from = b; } }
            environment(env, args, s.slice(from, stop));
            i = after; continue;
          }
          if (name === 'end') { const [, a] = readArg(s, k); i = a; continue; }
          if (Object.hasOwn(SECTIONS, name)) {
            put(); flush();
            [, k] = readOpt(s, k); const [title, a] = readArg(s, k);
            const level = Math.max(1, Math.min(6, SECTIONS[name] - shift));
            if (SECTIONS[name] >= 5) { push(inlineRuns(title).map((r) => r.text).join('') + '. ', { b: true }); }
            else {
              let num = '';
              if (numbered && !m[2] && name !== 'part') { const at = SECTIONS[name] - 1; count.sec[at]++; for (let d = at + 1; d < 4; d++) count.sec[d] = 0; num = count.sec.slice(count.sec[0] ? 0 : 1, at + 1).join('.'); current = num; }
              emit({ t: 'h', level, runs: [...(num ? [{ text: num + '\u2002' }] : []), ...inlineRuns(title)] });
            }
            i = a; continue;
          }
          if (Object.hasOwn(STYLES, name)) {
            put();
            if (name === 'makebox' || name === 'raisebox') { if (name === 'raisebox') [, k] = readArg(s, k); [, k] = readOpt(s, k); [, k] = readOpt(s, k); }
            const [arg, a] = readArg(s, k);
            const was = style; style = { ...style, ...STYLES[name] };
            walk(arg); put();
            style = was; i = a; continue;
          }
          if (name in SWITCHES) { put(); style = { ...style }; for (const [key, on] of Object.entries(SWITCHES[name])) { if (on) style[key] = true; else delete style[key]; } i = skipSpace(s, k); continue; }
          if (name === 'href') { put(); const [url, a] = readArg(s, k), [label, b] = readArg(s, a); const href = /^(https?:|mailto:)/i.test(url.trim()) ? url.trim().replace(/\\([%#_&])/g, '$1') : ''; const was = style; style = { ...style, ...(href ? { href } : {}) }; walk(label); put(); style = was; i = b; continue; }
          if (name === 'url' || name === 'nolinkurl') { put(); const [url, a] = readArg(s, k); const clean = url.trim().replace(/\\([%#_&])/g, '$1'); push(clean, /^https?:/i.test(clean) ? { href: clean } : {}); i = a; continue; }
          if (name === 'footnote') { put(); [, k] = readOpt(s, k); const [note, a] = readArg(s, k); notes.push(inlineRuns(note)); push(String(notes.length), { sup: true }); i = a; continue; }
          if (name === 'cite' || name === 'citep' || name === 'citet' || name === 'parencite' || name === 'textcite' || name === 'autocite') { [, k] = readOpt(s, k); [, k] = readOpt(s, k); const [keys, a] = readArg(s, k); text += '[' + keys.split(',').map((x) => cites.get(x.trim()) || x.trim()).join(', ') + ']'; i = a; continue; }
          if (name === 'label') { const [key, a] = readArg(s, k); labels.set(key.trim(), current); i = a; continue; }
          if (name === 'ref' || name === 'eqref' || name === 'pageref' || name === 'autoref' || name === 'cref' || name === 'Cref') { const [key, a] = readArg(s, k); const mark = key.split(',').map((x) => REF + x.trim() + REF).join(', '); text += name === 'eqref' ? '(' + mark + ')' : mark; i = a; continue; }
          if (name === 'item') { i = k; continue; }
          if (name === 'caption') { put(); flush(); [, k] = readOpt(s, k); const [cap, a] = readArg(s, k); let r = inlineRuns(cap); if (float && r.length) { count[float]++; current = String(count[float]); r = [{ text: (float === 'figure' ? 'Figure ' : 'Table ') + current + ': ' }, ...r]; } if (r.length) emit({ t: 'p', align: 'center', runs: r.map((x) => x.math ? x : { ...x, i: true }) }); i = a; continue; }
          if (name === 'includegraphics') { put(); [, k] = readOpt(s, k); const [file, a] = readArg(s, k); push('[Picture: ' + file.split('/').pop() + ']', { i: true }); i = a; continue; }
          if (name === 'verb') { const d = s[k]; const end = s.indexOf(d, k + 1); put(); push(s.slice(k + 1, end < 0 ? s.length : end), { code: true }); i = end < 0 ? s.length : end + 1; continue; }
          if (name === 'lstinline' || name === 'mintinline') { if (name === 'mintinline') [, k] = readArg(s, k); [, k] = readOpt(s, k); const [code, a] = readArg(s, k); put(); push(code, { code: true }); i = a; continue; }
          if (name === 'newpage' || name === 'clearpage' || name === 'pagebreak' || name === 'cleardoublepage') { put(); flush(); if (!inline) emit({ t: 'break' }); [, k] = readOpt(s, k); i = k; continue; }
          if (name === 'hrule' || name === 'titlerule') { put(); flush(); if (!inline) emit({ t: 'hr' }); i = k; continue; }
          if (name === 'newline' || name === 'linebreak') { put(); push('\u2028'); i = k; continue; }
          if (name === 'textcolor' || name === 'colorbox' || name === 'fcolorbox') { [, k] = readOpt(s, k); [, k] = readArg(s, k); if (name === 'fcolorbox') [, k] = readArg(s, k); const [arg, a] = readArg(s, k); put(); walk(arg); i = a; continue; }
          if (name === 'today') { text += new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }); i = k; continue; }
          if (name === 'ensuremath') { put(); const [arg, a] = readArg(s, k); math(arg, false); i = a; continue; }
          if (name === 'multicolumn') { [, k] = readArg(s, k); [, k] = readArg(s, k); const [arg, a] = readArg(s, k); put(); walk(arg); i = a; continue; }
          if (name === 'parbox') { [, k] = readOpt(s, k); [, k] = readArg(s, k); const [arg, a] = readArg(s, k); put(); walk(arg); i = a; continue; }
          if (name === 'c' || name === 'v' || name === 'u' || name === 'H' || name === 'r' || name === 'k' || name === 'd' || name === 'b') { const [arg, a] = readArg(s, k); if (arg.length <= 2) { text += (arg + ACCENTS[name]).normalize('NFC'); i = a; continue; } }
          if (Object.hasOwn(SYMBOLS, name)) { text += SYMBOLS[name]; i = /\s/.test(s[k] || '') && /[a-zA-Z]$/.test(m[0]) ? skipSpace(s, k) : k; if (s[k] === '{' && s[k + 1] === '}') i = k + 2; continue; }
          if (name in SILENT) { [, k] = readOpt(s, k); for (let n = 0; n < SILENT[name]; n++) { [, k] = readOpt(s, k); [, k] = readArg(s, k); } if (/skip|kern/.test(name) || ['textwidth', 'linewidth', 'columnwidth', 'baselineskip', 'parskip', 'parindent', 'columnsep', 'tabcolsep', 'arraystretch'].includes(name)) { const dim = /^\s*=?\s*-?(?:\d+\.?\d*|\.\d+)\s*(?:pt|em|ex|cm|mm|in|bp|pc|sp|\\(?:textwidth|linewidth|baselineskip|columnwidth))?(?:\s*(?:plus|minus)\s*[\d.]+\s*(?:pt|em|ex|fil+)?)*/.exec(s.slice(k)); if (dim) k += dim[0].length; } if (name === 'par') { put(); flush(); } i = k; continue; }
          // Unknown: its effect is lost, its braced words stay.
          if (unknown.size < 200) unknown.add(name);
          put(); [, k] = readOpt(s, k);
          while (s[k] === '{') { const [arg, a] = readArg(s, k); walk(arg); k = a; }
          put(); i = /\s/.test(s[k] || '') ? skipSpace(s, k) : k; continue;
        }
        if (c === '$') {
          put();
          const double = s[i + 1] === '$';
          let end = i + (double ? 2 : 1);
          while (end < s.length && !(s[end] === '$' && s[end - 1] !== '\\' && (!double || s[end + 1] === '$'))) end++;
          math(s.slice(i + (double ? 2 : 1), end), double);
          i = end + (double ? 2 : 1); continue;
        }
        if (c === '{') { put(); const end = closeOf(s, i); const was = style; walk(s.slice(i + 1, end < 0 ? s.length : end)); put(); style = was; i = end < 0 ? s.length : end + 1; continue; }
        if (c === '}') { i++; continue; }
        if (c === '~') { text += '\u00A0'; i++; continue; }
        if (c === '&' ) { text += '\t'; i++; continue; }
        if (c === '\n') {
          const m = /^\n[ \t]*\n\s*/.exec(s.slice(i));
          if (m && !inline) { put(); flush(); i += m[0].length; continue; }
          text += ' '; i += m ? m[0].length : 1; continue;
        }
        if (c === '-' && s[i + 1] === '-') { const three = s[i + 2] === '-'; text += three ? '—' : '–'; i += three ? 3 : 2; continue; }
        if (c === '`' && s[i + 1] === '`') { text += '“'; i += 2; continue; }
        if (c === "'" && s[i + 1] === "'") { text += '”'; i += 2; continue; }
        if (c === '`') { text += '‘'; i++; continue; }
        if (c === "'") { text += '’'; i++; continue; }
        text += c; i++;
      }
      put();
    }
    function expandOne(s, i, name) {
      budget.left--;
      const mac = macros.get(name);
      let k = i + 1 + name.length; if (s[k] === '*') k++;
      const args = [];
      if (mac.n && mac.first !== null) { const [opt, next] = readOpt(s, k); args.push(opt ?? mac.first); k = next; }
      while (args.length < mac.n) { const [arg, next] = readArg(s, k); args.push(arg); k = next; }
      if (!mac.n && /\s/.test(s[k] || '')) k = skipSpace(s, k);
      if (!mac.n && s[k] === '{' && s[k + 1] === '}') k += 2;
      return { text: fillArgs(mac.body, args), next: k };
    }
    return { walk, flush, setStyle: (st) => { style = { ...st }; }, done: () => { flush(); return out; } };
  }

  const main = reader();
  if (meta.title && /\\maketitle/.test(src)) {
    const title = reader({ inline: true }); title.walk(meta.title);
    blocks.push({ t: 'h', level: 1, align: 'center', runs: title.done().flatMap((b) => b.runs || []) });
    for (const key of ['author', 'date']) {
      if (!meta[key] || !meta[key].trim()) continue;
      const r = reader({ inline: true }); r.walk(meta[key].replace(/\\and\b/g, ', ').replace(/\\thanks\s*\{[^}]*\}/g, ''));
      const runs = r.done().flatMap((b) => b.runs || []);
      if (runs.length) blocks.push({ t: 'p', align: 'center', runs });
    }
  }
  main.walk(src);
  blocks.push(...main.done());
  if (notes.length) { blocks.push({ t: 'hr' }); notes.forEach((runs, i) => blocks.push({ t: 'li', ordered: true, depth: 0, n: i + 1, runs })); }
  // References are filled in last, since a label may come after the place that points to it.
  const fill = (runs) => { for (const r of runs || []) if (!r.math && r.text.includes(REF)) r.text = r.text.replace(/\u0001([^\u0001]*)\u0001/g, (all, key) => labels.get(key) || '?'); };
  for (const b of blocks) { fill(b.runs); if (b.t === 'table') for (const row of b.rows) for (const cell of row) fill(cell); }
  const first = blocks.find((b) => b.t === 'h' && b.level === 1) || blocks.find((b) => b.runs && b.runs.some((r) => r.text.trim()));
  return { title: first ? first.runs.map((r) => r.math ? '' : r.text).join('').replace(/\s+/g, ' ').trim().slice(0, 120) : '', blocks, unknown: [...unknown] };
}

// ---------- Writing ----------

const ESC = { '\\': '\\textbackslash{}', '{': '\\{', '}': '\\}', '$': '\\$', '&': '\\&', '#': '\\#', '_': '\\_', '%': '\\%', '~': '\\textasciitilde{}', '^': '\\textasciicircum{}', '<': '\\textless{}', '>': '\\textgreater{}', '|': '\\textbar{}', '\u00A0': '~', '…': '\\ldots{}', '–': '--', '—': '---', '“': '``', '”': "''", '‘': '`', '’': "'", '€': '\\texteuro{}', '£': '\\pounds{}', '©': '\\copyright{}', '®': '\\textregistered{}', '™': '\\texttrademark{}', '°': '\\textdegree{}', '•': '\\textbullet{}', '→': '$\\rightarrow$', '←': '$\\leftarrow$', '×': '$\\times$', '≤': '$\\leq$', '≥': '$\\geq$', '≠': '$\\neq$', '±': '$\\pm$', '\t': ' ' };
// What pdfLaTeX should draw for a character outside its own fonts.
const UNI = (() => {
  const m = { '→': '\\ensuremath{\\rightarrow}', '←': '\\ensuremath{\\leftarrow}', '×': '\\ensuremath{\\times}', '≤': '\\ensuremath{\\leq}', '≥': '\\ensuremath{\\geq}', '≠': '\\ensuremath{\\neq}', '…': '\\ldots{}', '–': '--', '—': '---', '“': '``', '”': "''", '‘': '`', '’': "'", '€': '\\texteuro{}', '•': '\\textbullet{}', '™': '\\texttrademark{}', '−': '\\ensuremath{-}', '′': "'", '″': "''", '⋅': '\\ensuremath{\\cdot}', '∈': '\\ensuremath{\\in}', '∉': '\\ensuremath{\\notin}', '∑': '\\ensuremath{\\sum}', '∏': '\\ensuremath{\\prod}', '√': '\\ensuremath{\\surd}', '∞': '\\ensuremath{\\infty}', '≈': '\\ensuremath{\\approx}', '≡': '\\ensuremath{\\equiv}', '∂': '\\ensuremath{\\partial}', '∇': '\\ensuremath{\\nabla}', '∫': '\\ensuremath{\\int}', '∘': '\\ensuremath{\\circ}', '⇒': '\\ensuremath{\\Rightarrow}', '⇐': '\\ensuremath{\\Leftarrow}', '⇔': '\\ensuremath{\\Leftrightarrow}', '↔': '\\ensuremath{\\leftrightarrow}', '↑': '\\ensuremath{\\uparrow}', '↓': '\\ensuremath{\\downarrow}', '∀': '\\ensuremath{\\forall}', '∃': '\\ensuremath{\\exists}', '∅': '\\ensuremath{\\emptyset}', '∩': '\\ensuremath{\\cap}', '∪': '\\ensuremath{\\cup}', '⊂': '\\ensuremath{\\subset}', '⊆': '\\ensuremath{\\subseteq}', '⊃': '\\ensuremath{\\supset}', '∧': '\\ensuremath{\\wedge}', '∨': '\\ensuremath{\\vee}', '∼': '\\ensuremath{\\sim}', '∝': '\\ensuremath{\\propto}', '≪': '\\ensuremath{\\ll}', '≫': '\\ensuremath{\\gg}', '⊥': '\\ensuremath{\\perp}', '∥': '\\ensuremath{\\parallel}', '⊕': '\\ensuremath{\\oplus}', '⊗': '\\ensuremath{\\otimes}', '♢': '\\ensuremath{\\diamondsuit}', '◇': '\\ensuremath{\\diamond}', '✓': '\\ensuremath{\\checkmark}', '✔': '\\ensuremath{\\checkmark}', '☐': '\\ensuremath{\\square}', '☑': '\\ensuremath{\\boxtimes}', '★': '\\ensuremath{\\bigstar}', '☆': '\\ensuremath{\\star}', '●': '\\textbullet{}', '○': '\\ensuremath{\\circ}', '■': '\\ensuremath{\\blacksquare}', '□': '\\ensuremath{\\square}', '▪': '\\textbullet{}', '►': '\\ensuremath{\\blacktriangleright}', '▶': '\\ensuremath{\\blacktriangleright}', '◦': '\\ensuremath{\\circ}', '‣': '\\ensuremath{\\triangleright}', '⁃': '-', '‐': '-', '‑': '-', '‒': '--', '―': '---', '‚': ',', '„': ',,', '‹': '<', '›': '>', 'ﬁ': 'fi', 'ﬂ': 'fl', 'ﬀ': 'ff', 'ﬃ': 'ffi', 'ﬄ': 'ffl', '\u2009': '\\,', '\u200A': '\\,', '\u2002': '\\enspace{}', '\u2003': '\\quad{}', '\u2004': ' ', '\u2005': ' ', '\u2006': '\\,', '\u2007': '~', '\u2008': '\\,', '\u202F': '\\,', '\u2028': ' ', '\u2029': ' ', '№': 'No.', '‰': '\\textperthousand{}', '†': '\\dag{}', '‡': '\\ddag{}', '⟨': '\\ensuremath{\\langle}', '⟩': '\\ensuremath{\\rangle}', '⌈': '\\ensuremath{\\lceil}', '⌉': '\\ensuremath{\\rceil}', '⌊': '\\ensuremath{\\lfloor}', '⌋': '\\ensuremath{\\rfloor}', 'ℝ': '\\ensuremath{\\mathbb{R}}', 'ℕ': '\\ensuremath{\\mathbb{N}}', 'ℤ': '\\ensuremath{\\mathbb{Z}}', 'ℚ': '\\ensuremath{\\mathbb{Q}}', 'ℂ': '\\ensuremath{\\mathbb{C}}', 'ℓ': '\\ensuremath{\\ell}', 'ℏ': '\\ensuremath{\\hbar}', '⊤': '\\ensuremath{\\top}', '⋯': '\\ensuremath{\\cdots}', '⋮': '\\ensuremath{\\vdots}', '∗': '\\ensuremath{\\ast}', '∣': '|', '≅': '\\ensuremath{\\cong}', '≃': '\\ensuremath{\\simeq}', '∓': '\\ensuremath{\\mp}', '∠': '\\ensuremath{\\angle}', '∴': '\\ensuremath{\\therefore}', '∖': '\\ensuremath{\\setminus}', '↦': '\\ensuremath{\\mapsto}', '⟶': '\\ensuremath{\\longrightarrow}', '⟹': '\\ensuremath{\\Longrightarrow}' };
  const greek = { α: 'alpha', β: 'beta', γ: 'gamma', δ: 'delta', ε: 'varepsilon', ϵ: 'epsilon', ζ: 'zeta', η: 'eta', θ: 'theta', ϑ: 'vartheta', ι: 'iota', κ: 'kappa', λ: 'lambda', μ: 'mu', ν: 'nu', ξ: 'xi', π: 'pi', ρ: 'rho', σ: 'sigma', ς: 'varsigma', τ: 'tau', υ: 'upsilon', φ: 'varphi', ϕ: 'phi', χ: 'chi', ψ: 'psi', ω: 'omega', Γ: 'Gamma', Δ: 'Delta', Θ: 'Theta', Λ: 'Lambda', Ξ: 'Xi', Π: 'Pi', Σ: 'Sigma', Υ: 'Upsilon', Φ: 'Phi', Ψ: 'Psi', Ω: 'Omega' };
  for (const [c, name] of Object.entries(greek)) m[c] = '\\ensuremath{\\' + name + '}';
  for (const [c, l] of Object.entries({ Α: 'A', Β: 'B', Ε: 'E', Ζ: 'Z', Η: 'H', Ι: 'I', Κ: 'K', Μ: 'M', Ν: 'N', Ο: 'O', Ρ: 'P', Τ: 'T', Χ: 'X', ο: 'o' })) m[c] = l;
  return m;
})();
export const texEscape = (t) => String(t || '').replace(/[\\{}$&#_%~^<>|\u00A0…–—“”‘’€£©®™°•→←×≤≥≠±\t]/g, (c) => ESC[c]);

function texRuns(runs, { image } = {}) {
  return (runs || []).map((r) => {
    if (r.math) { const tex = (r.math.tex ?? (r.math.mml ? mmlToTex(r.math.mml) : '')).trim(); return tex ? (r.math.display ? '\\[' + tex + '\\]' : '$' + tex + '$') : texEscape(r.text); }
    if (r.pic) return texEscape(r.text || '');
    // A line break or an item followed by "[" would read the bracket as its option, so an empty group goes between.
    let t = texEscape(r.text).replace(/\n(\s*\[)?/g, (all, bracket) => '\\\\' + (bracket ? '{}' : '') + '\n' + (bracket || ''));
    if (!t) return '';
    if (r.code) t = '\\texttt{' + t + '}';
    if (r.sup) t = '\\textsuperscript{' + t + '}';
    if (r.sub) t = '\\textsubscript{' + t + '}';
    if (r.s) t = '\\sout{' + t + '}';
    if (r.u) t = '\\underline{' + t + '}';
    if (r.i) t = '\\textit{' + t + '}';
    if (r.b) t = '\\textbf{' + t + '}';
    if (r.href) t = '\\href{' + String(r.href).replace(/([%#&_{}\\])/g, '\\$1') + '}{' + t + '}';
    return t;
  }).join('');
}

// The document as LaTeX that compiles as it is. `image(block, i)` names the
// file a picture is saved under; without it pictures are left as a comment.
export function toTex({ title, blocks, page }, { image } = {}) {
  const out = [];
  const all = JSON.stringify(blocks, (k, v) => k === 'bytes' ? undefined : v);
  const pkg = ['\\usepackage{amsmath,amssymb}'];
  if (blocks.some((b) => b.t === 'img') && image) pkg.push('\\usepackage{graphicx}');
  if (/"s":true/.test(all)) pkg.push('\\usepackage[normalem]{ulem}');
  if (/\\texteuro/.test(texEscape(all)) || all.includes('€')) pkg.push('\\usepackage{textcomp}');
  if (blocks.some((b) => b.t === 'table')) pkg.push('\\usepackage{array}');
  pkg.push('\\usepackage[hidelinks]{hyperref}');
  const paper = page && Math.abs(page.width - 612) < 4 ? 'letterpaper' : 'a4paper';
  const head = out.length;
  const HEAD = ['section', 'subsection', 'subsubsection', 'paragraph', 'subparagraph', 'subparagraph'];
  const top = Math.min(6, ...blocks.filter((b) => b.t === 'h').map((b) => b.level));
  const lists = [];
  const closeLists = (depth) => { while (lists.length > depth) out.push('  '.repeat(lists.length - 1) + '\\end{' + lists.pop() + '}'); };
  let pictures = 0, quoting = 0;
  const wrap = (b, text) => b.align === 'center' ? '\\begin{center}\n' + text + '\n\\end{center}' : b.align === 'right' ? '\\begin{flushright}\n' + text + '\n\\end{flushright}' : text;
  for (const b of blocks) {
    if (b.t !== 'li' && !(b.t === 'p' && b.indent)) closeLists(0);
    const q = b.t === 'quote' ? Math.max(1, b.quote || 1) : b.quote || 0;
    while (quoting < q) { out.push('\\begin{quote}'); quoting++; }
    while (quoting > q) { out.push('\\end{quote}', ''); quoting--; }
    if (b.t === 'h') { out.push('\\' + HEAD[Math.min(5, b.level - top)] + '*{' + texRuns(b.runs) + '}', ''); continue; }
    if (b.t === 'p' || b.t === 'quote') {
      // A formula on its own line, with the number beside it if it has one.
      const lone = b.runs[0]?.math?.display && (b.runs.length === 1 || (b.runs.length === 2 && /^\s*\([^()]+\)\s*$/.test(b.runs[1].text || ''))) ? b.runs[0] : null;
      if (lone) {
        const tex = (lone.math.tex ?? mmlToTex(lone.math.mml || '')).trim(), tag = b.runs[1] ? b.runs[1].text.trim().slice(1, -1) : '';
        const env = /^\\begin\{(align|gather|multline|flalign|alignat)\*\}/.exec(tex);
        if (env) out.push(tag ? tex.replace('\\begin{' + env[1] + '*}', '\\begin{' + env[1] + '}').replace('\\end{' + env[1] + '*}', '\\end{' + env[1] + '}') : tex, '');
        else if (tex) out.push('\\[' + tex + (tag ? ' \\tag{' + texEscape(tag) + '}' : '') + '\\]', '');
        continue;
      }
      const text = texRuns(b.runs);
      if (!text.trim()) continue;
      out.push((b.indent ? '  '.repeat(lists.length) : '') + wrap(b, text), '');
      continue;
    }
    if (b.t === 'li') {
      const kind = b.ordered ? 'enumerate' : 'itemize', depth = (b.depth || 0) + 1;
      closeLists(depth);
      if (lists.length === depth && lists[depth - 1] !== kind) closeLists(depth - 1);
      while (lists.length < depth) { out.push('  '.repeat(lists.length) + '\\begin{' + kind + '}'); lists.push(kind); }
      out.push('  '.repeat(depth) + '\\item ' + (b.task === true ? '[$\\boxtimes$] ' : b.task === false ? '[$\\square$] ' : '') + texRuns(b.runs).replace(/^\s*\[/, '{}['));
      continue;
    }
    if (b.t === 'code') { out.push('\\begin{verbatim}', String(b.text || '').replace(/\\end\{verbatim\}/g, '\\end {verbatim}'), '\\end{verbatim}', ''); continue; }
    if (b.t === 'hr') { out.push('\\noindent\\rule{\\linewidth}{0.4pt}', ''); continue; }
    if (b.t === 'break') { out.push('\\newpage', ''); continue; }
    if (b.t === 'img') {
      const name = image ? image(b, pictures) : null; pictures++;
      if (name) out.push('\\begin{center}', '\\includegraphics[width=' + Math.min(1, (b.width || 480) / 624).toFixed(2) + '\\linewidth]{' + name + '}', '\\end{center}', '');
      else out.push('% A picture was here' + (b.alt ? ': ' + String(b.alt).replace(/\n/g, ' ') : ''), '');
      continue;
    }
    if (b.t === 'table') {
      const width = Math.max(1, ...b.rows.map((r) => r.length));
      const spec = Array.from({ length: width }, (_, i) => ({ center: 'c', right: 'r' }[b.align?.[i]] || 'l')).join(' ');
      out.push('\\begin{center}', '\\begin{tabular}{' + spec + '}', '\\hline');
      b.rows.forEach((row, r) => {
        const cells = [];
        for (const cell of row) { if (cell.merged) continue; const text = texRuns(cell).replace(/\\\\(?:\{\})?\n/g, ' '); cells.push(!cells.length && /^\s*\[/.test(text) ? '{}' + text : cell.span > 1 ? '\\multicolumn{' + cell.span + '}{l}{' + text + '}' : text); }
        out.push(cells.join(' & ') + ' \\\\' + (r < (b.head ?? 1) ? ' \\hline' : ''));
      });
      out.push('\\hline', '\\end{tabular}', '\\end{center}', '');
      continue;
    }
  }
  closeLists(0);
  while (quoting-- > 0) out.push('\\end{quote}');
  out.push('', '\\end{document}', '');
  // pdfLaTeX stops at a character it has no glyph for, so each one used is declared: a symbol it can draw, or a question mark.
  const odd = [...new Set(out.join('\n'))].filter((c) => c.codePointAt(0) > 0x17F).sort();
  const declare = odd.map((c) => {
    const code = c.codePointAt(0);
    const to = UNI[c] ?? (code >= 0x300 && code <= 0x36F || code === 0x200B || code === 0xFEFF || code === 0x200D ? '' : '\\textbf{?}');
    return '  \\DeclareUnicodeCharacter{' + code.toString(16).toUpperCase().padStart(4, '0') + '}{' + to + '}';
  });
  const lost = odd.some((c) => UNI[c] === undefined && !(c.codePointAt(0) >= 0x300 && c.codePointAt(0) <= 0x36F));
  out.splice(head, 0,
    ...(lost ? ['% Some characters here have no glyph in pdfLaTeX and print as ?. XeLaTeX and LuaLaTeX print them all.'] : []),
    '\\documentclass[11pt,' + paper + ']{article}', '\\usepackage{iftex}', '\\ifPDFTeX', '  \\usepackage[T1]{fontenc}', '  \\usepackage[utf8]{inputenc}', ...declare, '\\else', '  \\usepackage{fontspec}', '\\fi',
    ...pkg, '\\setlength{\\parindent}{0pt}', '\\setlength{\\parskip}{0.6em}', '', '\\begin{document}', '');
  return out.join('\n').replace(/\n{3,}/g, '\n\n');
}
