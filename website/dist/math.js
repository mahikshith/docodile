// Equations. A formula travels through the block list as a run
// { text, math: { mml, tex?, display? } }: `mml` is MathML, `tex` is LaTeX when
// the source had it, and `text` is a plain reading for writers that can't draw
// maths. This file turns Word's equation format (OMML) into MathML and back,
// MathML into LaTeX, and has the plain reading. No library is needed here;
// drawing a formula as a picture is in math-draw.js.
const MML = 'http://www.w3.org/1998/Math/MathML';
const esc = (text) => String(text).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const kids = (node) => Array.from(node?.childNodes || []).filter((c) => c.nodeType === 1);
const child = (node, name) => kids(node).find((c) => c.localName === name);
const attr = (node, name) => { if (!node?.attributes) return undefined; for (const a of Array.from(node.attributes)) if (a.localName === name) return a.value; return undefined; };
const val = (node, name) => attr(child(node, name), 'val');
const off = (node, name) => { const c = child(node, name); return !!c && ['0', 'false', 'off'].includes(attr(c, 'val') ?? '1'); };
const on = (node, name) => { const c = child(node, name); return !!c && !['0', 'false', 'off'].includes(attr(c, 'val') ?? '1'); };

const NARY = '∑∏∐∫∬∭∮∯∰⋀⋁⋂⋃⨀⨁⨂⨄⨆';
const OPEN = '([{⟨⌈⌊|‖⟦', CLOSE = ')]}⟩⌉⌋|‖⟧';
const FUNCTIONS = new Set(['sin', 'cos', 'tan', 'cot', 'sec', 'csc', 'sinh', 'cosh', 'tanh', 'coth', 'arcsin', 'arccos', 'arctan', 'log', 'ln', 'lg', 'exp', 'lim', 'limsup', 'liminf', 'max', 'min', 'sup', 'inf', 'det', 'dim', 'ker', 'deg', 'gcd', 'arg', 'hom', 'Pr', 'mod']);
// Combining accents Word stores, and the spacing characters MathML wants.
const ACCENT = { '̂': '^', '̃': '~', '̄': '¯', '̅': '¯', '̇': '˙', '̈': '¨', '⃗': '→', '́': '´', '̀': '`', '̌': 'ˇ', '̆': '˘', '⃖': '←', '⃡': '↔' };

// ---------- Word (OMML) → MathML ----------

// A run of equation text becomes identifiers, numbers and operators.
function tokens(text, { plain = false, normal = false, variant = '' } = {}) {
  if (plain) return '<mtext>' + esc(text) + '</mtext>';
  let out = '';
  const re = /(\d+(?:[.,]\d+)*)|(\p{L}\p{M}*)|(\s+)|([\s\S])/gu;
  const letters = [];
  const flush = () => {
    if (!letters.length) return;
    const word = letters.join('');
    // Upright letters that spell a function name stay one word.
    if (normal && (FUNCTIONS.has(word) || letters.length > 1)) out += '<mi' + (letters.length === 1 ? ' mathvariant="normal"' : '') + '>' + esc(word) + '</mi>';
    else for (const l of letters) out += '<mi' + (variant ? ' mathvariant="' + variant + '"' : normal ? ' mathvariant="normal"' : '') + '>' + esc(l) + '</mi>';
    letters.length = 0;
  };
  for (const m of text.matchAll(re)) {
    if (m[2]) { letters.push(m[2]); continue; }
    flush();
    if (m[1]) out += '<mn>' + m[1] + '</mn>';
    else if (m[3]) out += / | /.test(m[3]) ? '<mspace width="1em"/>' : '';
    else out += '<mo>' + esc(m[4]) + '</mo>';
  }
  flush();
  return out;
}

const SCRIPTS = new Set(['double-struck', 'script', 'fraktur', 'sans-serif', 'monospace']);

function runMml(r) {
  const rPr = child(r, 'rPr');
  const text = kids(r).filter((c) => c.localName === 't').map((c) => c.textContent).join('');
  if (!text) return '';
  const sty = val(rPr, 'sty') || '', scr = val(rPr, 'scr') || '';
  const heavy = sty === 'b' || sty === 'bi';
  const variant = SCRIPTS.has(scr) ? (heavy && scr !== 'double-struck' && scr !== 'monospace' ? 'bold-' : '') + scr : sty === 'b' ? 'bold' : sty === 'bi' ? 'bold-italic' : '';
  return tokens(text, { plain: on(rPr, 'nor') || (!!child(rPr, 'nor') && !off(rPr, 'nor')), normal: sty === 'p' && !variant, variant });
}

const row = (inner) => single(inner) ? inner : '<mrow>' + inner + '</mrow>';
// True when the markup is exactly one element.
function single(markup) {
  let depth = 0, count = 0;
  for (const m of markup.matchAll(/<(\/)?[\w:-]+[^>]*?(\/)?>/g)) {
    if (m[2]) { if (!depth) count++; } else if (m[1]) { depth--; } else { if (!depth) count++; depth++; }
  }
  return count === 1;
}

function ommlKids(node) { return kids(node).map(ommlNode).join(''); }
const arg = (node, name) => row(ommlKids(child(node, name)));

function ommlNode(node) {
  const name = node.localName, pr = child(node, name + 'Pr');
  switch (name) {
    case 'r': return runMml(node);
    case 'oMath': case 'e': case 'num': case 'den': case 'sub': case 'sup': case 'deg': case 'lim': case 'fName': case 'oMathPara': case 'box': case 'sdt': case 'sdtContent': case 'ins': case 'smartTag':
      return ommlKids(node);
    case 'f': {
      const type = val(pr, 'type');
      if (type === 'lin') return '<mrow>' + arg(node, 'num') + '<mo>/</mo>' + arg(node, 'den') + '</mrow>';
      return '<mfrac' + (type === 'noBar' ? ' linethickness="0"' : type === 'skw' ? ' bevelled="true"' : '') + '>' + arg(node, 'num') + arg(node, 'den') + '</mfrac>';
    }
    case 'sSup': return '<msup>' + arg(node, 'e') + arg(node, 'sup') + '</msup>';
    case 'sSub': return '<msub>' + arg(node, 'e') + arg(node, 'sub') + '</msub>';
    case 'sSubSup': return '<msubsup>' + arg(node, 'e') + arg(node, 'sub') + arg(node, 'sup') + '</msubsup>';
    case 'sPre': return '<mmultiscripts>' + arg(node, 'e') + '<mprescripts/>' + arg(node, 'sub') + arg(node, 'sup') + '</mmultiscripts>';
    case 'rad': return on(pr, 'degHide') || !ommlKids(child(node, 'deg')) ? '<msqrt>' + ommlKids(child(node, 'e')) + '</msqrt>' : '<mroot>' + arg(node, 'e') + arg(node, 'deg') + '</mroot>';
    case 'd': {
      const beg = val(pr, 'begChr') ?? '(', end = val(pr, 'endChr') ?? ')', sep = val(pr, 'sepChr') ?? '|';
      const parts = kids(node).filter((c) => c.localName === 'e').map((e) => row(ommlKids(e)));
      return '<mrow>' + (beg ? '<mo fence="true" stretchy="true">' + esc(beg) + '</mo>' : '') + parts.join('<mo separator="true">' + esc(sep) + '</mo>') + (end ? '<mo fence="true" stretchy="true">' + esc(end) + '</mo>' : '') + '</mrow>';
    }
    case 'nary': {
      const chr = val(pr, 'chr') ?? '∫', under = (val(pr, 'limLoc') || ('∫∬∭∮∯∰'.includes(chr) ? 'subSup' : 'undOvr')) === 'undOvr';
      const sub = on(pr, 'subHide') ? '' : ommlKids(child(node, 'sub')), sup = on(pr, 'supHide') ? '' : ommlKids(child(node, 'sup'));
      const op = '<mo' + (under ? ' movablelimits="false"' : '') + '>' + esc(chr) + '</mo>';
      const tag = sub && sup ? (under ? 'munderover' : 'msubsup') : sub ? (under ? 'munder' : 'msub') : sup ? (under ? 'mover' : 'msup') : '';
      return '<mrow>' + (tag ? '<' + tag + '>' + op + (sub ? row(sub) : '') + (sup ? row(sup) : '') + '</' + tag + '>' : op) + arg(node, 'e') + '</mrow>';
    }
    case 'func': return '<mrow>' + arg(node, 'fName') + '<mo>&#x2061;</mo>' + arg(node, 'e') + '</mrow>';
    case 'acc': { const chr = val(pr, 'chr') ?? '̂'; return '<mover accent="true">' + arg(node, 'e') + '<mo stretchy="' + ('̅̄⃗̂̃'.includes(chr) ? 'true' : 'false') + '">' + esc(ACCENT[chr] || chr) + '</mo></mover>'; }
    case 'bar': return val(pr, 'pos') === 'bot' ? '<munder>' + arg(node, 'e') + '<mo stretchy="true">_</mo></munder>' : '<mover>' + arg(node, 'e') + '<mo stretchy="true">¯</mo></mover>';
    case 'groupChr': { const chr = val(pr, 'chr') ?? '⏟', top = val(pr, 'pos') === 'top'; return '<' + (top ? 'mover' : 'munder') + '>' + arg(node, 'e') + '<mo stretchy="true">' + esc(chr) + '</mo></' + (top ? 'mover' : 'munder') + '>'; }
    case 'limLow': return '<munder>' + arg(node, 'e') + arg(node, 'lim') + '</munder>';
    case 'limUpp': return '<mover>' + arg(node, 'e') + arg(node, 'lim') + '</mover>';
    case 'm': return '<mtable>' + kids(node).filter((c) => c.localName === 'mr').map((mr) => '<mtr>' + kids(mr).filter((c) => c.localName === 'e').map((e) => '<mtd>' + ommlKids(e) + '</mtd>').join('') + '</mtr>').join('') + '</mtable>';
    case 'eqArr': return '<mtable columnalign="left">' + kids(node).filter((c) => c.localName === 'e').map((e) => '<mtr><mtd>' + ommlKids(e) + '</mtd></mtr>').join('') + '</mtable>';
    case 'borderBox': return '<menclose notation="box">' + ommlKids(child(node, 'e')) + '</menclose>';
    case 'phant': return on(pr, 'show') || !pr ? ommlKids(child(node, 'e')) : '<mphantom>' + ommlKids(child(node, 'e')) + '</mphantom>';
    default: return '';
  }
}

// `node` is an m:oMath or m:oMathPara element. Returns MathML text.
export function ommlToMml(node, display = node.localName === 'oMathPara') {
  const maths = node.localName === 'oMathPara' ? kids(node).filter((c) => c.localName === 'oMath') : [node];
  const inner = maths.length > 1 ? '<mtable columnalign="left">' + maths.map((m) => '<mtr><mtd>' + ommlKids(m) + '</mtd></mtr>').join('') + '</mtable>' : ommlKids(maths[0] || node);
  return '<math xmlns="' + MML + '"' + (display ? ' display="block"' : '') + '>' + inner + '</math>';
}

// ---------- MathML → Word (OMML) ----------

const parse = (mml) => { const doc = new DOMParser().parseFromString(String(mml).replace(/&(?!(?:amp|lt|gt|quot|apos|#\d+|#x[0-9a-f]+);)[a-zA-Z0-9]+;/gi, (e) => ENTITY[e] || ''), 'application/xml'); return doc.documentElement; };
const ENTITY = { '&nbsp;': ' ', '&ApplyFunction;': '⁡', '&InvisibleTimes;': '⁢', '&InvisibleComma;': '⁣', '&times;': '×', '&minus;': '−', '&plusmn;': '±', '&infin;': '∞', '&int;': '∫', '&sum;': '∑', '&prod;': '∏', '&pi;': 'π', '&alpha;': 'α', '&beta;': 'β', '&le;': '≤', '&ge;': '≥', '&ne;': '≠', '&rarr;': '→', '&part;': '∂', '&nabla;': '∇', '&middot;': '·', '&sdot;': '⋅', '&hellip;': '…', '&prime;': '′', '&thinsp;': ' ', '&ensp;': ' ', '&emsp;': ' ' };
const textOf = (node) => (node.textContent || '').replace(/[⁡-⁤]/g, '').trim();
const isOp = (node, chars) => node?.localName === 'mo' && textOf(node).length && chars.includes(textOf(node));

const mt = (text, props = '') => text ? '<m:r>' + (props ? '<m:rPr>' + props + '</m:rPr>' : '') + '<m:t xml:space="preserve">' + esc(text) + '</m:t></m:r>' : '';
const STY = { normal: '<m:sty m:val="p"/>', bold: '<m:sty m:val="b"/>', 'bold-italic': '<m:sty m:val="bi"/>', 'double-struck': '<m:scr m:val="double-struck"/><m:sty m:val="p"/>', script: '<m:scr m:val="script"/>', fraktur: '<m:scr m:val="fraktur"/><m:sty m:val="p"/>', 'sans-serif': '<m:scr m:val="sans-serif"/><m:sty m:val="p"/>', monospace: '<m:scr m:val="monospace"/><m:sty m:val="p"/>', italic: '' };
const e = (name, inner) => '<m:' + name + '>' + inner + '</m:' + name + '>';
const WORD_ACCENT = { '^': '̂', 'ˆ': '̂', '~': '̃', '˜': '̃', '˙': '̇', '¨': '̈', '→': '⃗', '⃗': '⃗', '´': '́', '`': '̀', 'ˇ': '̌', '˘': '̆', '←': '⃖' };

function omml(node) {
  const name = node.localName, c = kids(node), a = (i) => (c[i] ? omml(c[i]) : '');
  switch (name) {
    case 'math': case 'mrow': case 'mstyle': case 'mpadded': case 'merror': case 'mtd': case 'TeXAtom': return ommlRow(c);
    case 'semantics': return c[0] ? omml(c[0]) : '';
    case 'annotation': case 'annotation-xml': case 'mprescripts': case 'none': case 'maligngroup': case 'malignmark': return '';
    case 'mi': { const t = textOf(node), v = attr(node, 'mathvariant'); return mt(t, v ? STY[v] ?? '' : Array.from(t).length > 1 ? STY.normal : ''); }
    case 'mn': return mt(textOf(node), attr(node, 'mathvariant') === 'bold' ? STY.bold : '');
    case 'mo': return mt(textOf(node));
    case 'mtext': case 'ms': return mt((node.textContent || '').replace(/ /g, ' '), '<m:nor/>');
    case 'mspace': { const w = parseFloat(attr(node, 'width') || '0'); return w >= 1.5 ? mt('  ') : w >= 0.8 ? mt(' ') : w >= 0.2 ? mt(' ') : ''; }
    case 'mfrac': return e('f', (attr(node, 'linethickness') === '0' || attr(node, 'linethickness') === '0px' ? '<m:fPr><m:type m:val="noBar"/></m:fPr>' : attr(node, 'bevelled') === 'true' ? '<m:fPr><m:type m:val="skw"/></m:fPr>' : '') + e('num', a(0)) + e('den', a(1)));
    case 'msup': return e('sSup', e('e', a(0)) + e('sup', a(1)));
    case 'msub': return e('sSub', e('e', a(0)) + e('sub', a(1)));
    case 'msubsup': return e('sSubSup', e('e', a(0)) + e('sub', a(1)) + e('sup', a(2)));
    case 'msqrt': return e('rad', '<m:radPr><m:degHide m:val="1"/></m:radPr><m:deg/>' + e('e', ommlRow(c)));
    case 'mroot': return e('rad', e('deg', a(1)) + e('e', a(0)));
    case 'mfenced': { const open = attr(node, 'open') ?? '(', close = attr(node, 'close') ?? ')'; return e('d', '<m:dPr><m:begChr m:val="' + esc(open) + '"/><m:endChr m:val="' + esc(close) + '"/>' + (c.length > 1 ? '<m:sepChr m:val="' + esc((attr(node, 'separators') ?? ',').trim()[0] || ',') + '"/>' : '') + '</m:dPr>' + (c.length ? c.map((x) => e('e', omml(x))).join('') : '<m:e/>')); }
    case 'mover': case 'munder': {
      const mark = c[1] && c[1].localName === 'mo' ? textOf(c[1]) : '', top = name === 'mover';
      if (top && mark && WORD_ACCENT[mark]) return e('acc', '<m:accPr><m:chr m:val="' + WORD_ACCENT[mark] + '"/></m:accPr>' + e('e', a(0)));
      if (mark && '¯‾_̲̅―-'.includes(mark)) return e('bar', '<m:barPr><m:pos m:val="' + (top ? 'top' : 'bot') + '"/></m:barPr>' + e('e', a(0)));
      if (mark && '⏞⏟︷︸'.includes(mark)) return e('groupChr', '<m:groupChrPr><m:chr m:val="' + (top ? '⏞' : '⏟') + '"/><m:pos m:val="' + (top ? 'top' : 'bot') + '"/>' + (top ? '<m:vertJc m:val="bot"/>' : '') + '</m:groupChrPr>' + e('e', a(0)));
      return e(top ? 'limUpp' : 'limLow', e('e', a(0)) + e('lim', a(1)));
    }
    case 'munderover': return e('limUpp', e('e', e('limLow', e('e', a(0)) + e('lim', a(1)))) + e('lim', a(2)));
    case 'mtable': {
      const rows = c.filter((r) => r.localName === 'mtr' || r.localName === 'mlabeledtr').map((r) => kids(r).filter((d) => d.localName === 'mtd').slice(r.localName === 'mlabeledtr' ? 1 : 0));
      const width = Math.max(1, ...rows.map((r) => r.length));
      return e('m', '<m:mPr><m:mcs><m:mc><m:mcPr><m:count m:val="' + width + '"/><m:mcJc m:val="center"/></m:mcPr></m:mc></m:mcs></m:mPr>' + rows.map((r) => e('mr', Array.from({ length: width }, (_, k) => e('e', r[k] ? omml(r[k]) : '')).join(''))).join(''));
    }
    case 'menclose': return e('borderBox', e('e', ommlRow(c)));
    case 'mphantom': return e('phant', '<m:phantPr><m:show m:val="0"/></m:phantPr>' + e('e', ommlRow(c)));
    case 'mmultiscripts': {
      const at = c.findIndex((x) => x.localName === 'mprescripts');
      if (at < 0) return c.length >= 3 ? e('sSubSup', e('e', a(0)) + e('sub', a(1)) + e('sup', a(2))) : a(0);
      const pre = e('sPre', e('sub', c[at + 1] ? omml(c[at + 1]) : '') + e('sup', c[at + 2] ? omml(c[at + 2]) : '') + e('e', a(0)));
      return at > 1 ? e('sSubSup', e('e', pre) + e('sub', a(1)) + e('sup', at > 2 ? a(2) : '')) : pre;
    }
    default: return ommlRow(c) || mt(textOf(node));
  }
}

// A row of siblings. Big operators take what follows them as their body, and a
// pair of brackets becomes one bracket object so Word can stretch it.
function ommlRow(list) {
  // Brackets first: find a matching pair at the ends of the row.
  if (list.length >= 2 && isOp(list[0], OPEN) && isOp(list[list.length - 1], CLOSE) && (attr(list[0], 'stretchy') === 'true' || attr(list[0], 'fence') === 'true' || /OPEN/.test(attr(list[0], 'data-mjx-texclass') || '')) && balanced(list)) {
    const inner = list.slice(1, -1);
    return e('d', '<m:dPr><m:begChr m:val="' + esc(textOf(list[0])) + '"/><m:endChr m:val="' + esc(textOf(list[list.length - 1])) + '"/></m:dPr>' + e('e', ommlRow(inner)));
  }
  let out = '';
  for (let i = 0; i < list.length; i++) {
    const node = list[i], name = node.localName, c = kids(node);
    const scripted = ['msub', 'msup', 'msubsup', 'munder', 'mover', 'munderover'].includes(name) && isOp(c[0], NARY);
    if (scripted || isOp(node, NARY)) {
      const chr = textOf(scripted ? c[0] : node), under = name.startsWith('mu') || name === 'mover';
      const sub = scripted && (name === 'msub' || name === 'munder' || name === 'msubsup' || name === 'munderover') ? omml(c[1]) : '';
      const sup = scripted && (name === 'msup' || name === 'mover') ? omml(c[1]) : scripted && (name === 'msubsup' || name === 'munderover') ? omml(c[2]) : '';
      // The body is what follows, up to the next relation or the end.
      let end = i + 1;
      while (end < list.length && !isOp(list[end], '=<>≤≥≠≈≡,;') && !(end > i + 1 && isOp(list[end], '+-−±'))) end++;
      const body = ommlRow(list.slice(i + 1, end));
      out += e('nary', '<m:naryPr><m:chr m:val="' + esc(chr) + '"/><m:limLoc m:val="' + (scripted ? (under ? 'undOvr' : 'subSup') : 'subSup') + '"/>' + (sub ? '' : '<m:subHide m:val="1"/>') + (sup ? '' : '<m:supHide m:val="1"/>') + '</m:naryPr>' + e('sub', sub) + e('sup', sup) + e('e', body));
      i = end - 1;
      continue;
    }
    out += omml(node);
  }
  return out;
}

function balanced(list) {
  let depth = 0;
  for (let i = 0; i < list.length; i++) {
    const open = isOp(list[i], OPEN) && textOf(list[i]) !== '|' && textOf(list[i]) !== '‖', close = isOp(list[i], CLOSE) && textOf(list[i]) !== '|' && textOf(list[i]) !== '‖';
    if (i === 0) { depth = 1; continue; }
    if (open) depth++; else if (close) depth--;
    if (depth === 0 && i < list.length - 1) return false;
  }
  return true;
}

// Word's own XML for a formula: <m:oMath>…</m:oMath>, or an m:oMathPara for a
// formula on its own line. The file needs xmlns:m declared on its root.
export function mmlToOmml(mml, display = false) {
  let inner = '';
  try { inner = omml(parse(mml)); } catch { inner = ''; }
  const math = '<m:oMath>' + (inner || mt(mathText(mml) || ' ')) + '</m:oMath>';
  return display ? '<m:oMathPara>' + math + '</m:oMathPara>' : math;
}

// ---------- MathML → LaTeX ----------

const TEX = { 'α': '\\alpha', 'β': '\\beta', 'γ': '\\gamma', 'δ': '\\delta', 'ϵ': '\\epsilon', 'ε': '\\varepsilon', 'ζ': '\\zeta', 'η': '\\eta', 'θ': '\\theta', 'ϑ': '\\vartheta', 'ι': '\\iota', 'κ': '\\kappa', 'λ': '\\lambda', 'μ': '\\mu', 'ν': '\\nu', 'ξ': '\\xi', 'π': '\\pi', 'ρ': '\\rho', 'ϱ': '\\varrho', 'σ': '\\sigma', 'τ': '\\tau', 'υ': '\\upsilon', 'ϕ': '\\phi', 'φ': '\\varphi', 'χ': '\\chi', 'ψ': '\\psi', 'ω': '\\omega', 'Γ': '\\Gamma', 'Δ': '\\Delta', 'Θ': '\\Theta', 'Λ': '\\Lambda', 'Ξ': '\\Xi', 'Π': '\\Pi', 'Σ': '\\Sigma', 'Υ': '\\Upsilon', 'Φ': '\\Phi', 'Ψ': '\\Psi', 'Ω': '\\Omega',
  '∑': '\\sum', '∏': '\\prod', '∐': '\\coprod', '∫': '\\int', '∬': '\\iint', '∭': '\\iiint', '∮': '\\oint', '⋂': '\\bigcap', '⋃': '\\bigcup', '⋀': '\\bigwedge', '⋁': '\\bigvee', '⨁': '\\bigoplus', '⨂': '\\bigotimes',
  '×': '\\times', '÷': '\\div', '±': '\\pm', '∓': '\\mp', '⋅': '\\cdot', '·': '\\cdot', '∘': '\\circ', '∗': '\\ast', '⊕': '\\oplus', '⊗': '\\otimes', '−': '-', '≤': '\\le', '≥': '\\ge', '≠': '\\neq', '≈': '\\approx', '≡': '\\equiv', '∼': '\\sim', '≃': '\\simeq', '≅': '\\cong', '∝': '\\propto', '≪': '\\ll', '≫': '\\gg', '∈': '\\in', '∉': '\\notin', '∋': '\\ni', '⊂': '\\subset', '⊃': '\\supset', '⊆': '\\subseteq', '⊇': '\\supseteq', '∪': '\\cup', '∩': '\\cap', '∖': '\\setminus', '∅': '\\emptyset', '∀': '\\forall', '∃': '\\exists', '¬': '\\neg', '∧': '\\wedge', '∨': '\\vee', '⊤': '\\top', '⊥': '\\perp', '∥': '\\parallel',
  '→': '\\to', '←': '\\leftarrow', '↔': '\\leftrightarrow', '⇒': '\\Rightarrow', '⇐': '\\Leftarrow', '⇔': '\\Leftrightarrow', '↦': '\\mapsto', '↑': '\\uparrow', '↓': '\\downarrow', '⟶': '\\longrightarrow', '⟹': '\\Longrightarrow',
  'ℝ': '\\mathbb{R}', 'ℂ': '\\mathbb{C}', 'ℕ': '\\mathbb{N}', 'ℤ': '\\mathbb{Z}', 'ℚ': '\\mathbb{Q}', 'ℙ': '\\mathbb{P}', 'ℍ': '\\mathbb{H}', '𝔼': '\\mathbb{E}', 'ℒ': '\\mathcal{L}', 'ℋ': '\\mathcal{H}', 'ℱ': '\\mathcal{F}', '∞': '\\infty', '∂': '\\partial', '∇': '\\nabla', 'ℏ': '\\hbar', 'ℓ': '\\ell', 'ℜ': '\\Re', 'ℑ': '\\Im', '℘': '\\wp', 'ℵ': '\\aleph', '∠': '\\angle', '△': '\\triangle', '…': '\\dots', '⋯': '\\cdots', '⋮': '\\vdots', '⋱': '\\ddots', '′': "'", '″': "''", '†': '\\dagger', '∣': '\\mid', '∤': '\\nmid', '‖': '\\|', '⟨': '\\langle', '⟩': '\\rangle', '⌈': '\\lceil', '⌉': '\\rceil', '⌊': '\\lfloor', '⌋': '\\rfloor', '{': '\\{', '}': '\\}', '%': '\\%', '#': '\\#', '&': '\\&', '$': '\\$', '_': '\\_', '√': '\\surd', '∴': '\\therefore', '∵': '\\because', '◊': '\\diamond', '♢': '\\diamondsuit', ' ': '~', ' ': '\\quad ', ' ': '\\,', '⁡': '', '⁢': '', '⁣': '', '⁤': '' };
const TEX_VARIANT = { bold: '\\mathbf', 'bold-italic': '\\boldsymbol', 'double-struck': '\\mathbb', script: '\\mathcal', fraktur: '\\mathfrak', 'sans-serif': '\\mathsf', monospace: '\\mathtt', normal: '\\mathrm' };
const TEX_ACCENT = { '^': '\\hat', 'ˆ': '\\hat', '~': '\\tilde', '˜': '\\tilde', '¯': '\\bar', '‾': '\\overline', '˙': '\\dot', '¨': '\\ddot', '→': '\\vec', '⃗': '\\vec', '´': '\\acute', '`': '\\grave', 'ˇ': '\\check', '˘': '\\breve', '⏞': '\\overbrace', '_': '\\underline', '⏟': '\\underbrace' };
const texChars = (text) => Array.from(text).map((ch) => { const t = TEX[ch]; return t === undefined ? ch : /^\\[a-zA-Z]+$/.test(t) ? t + ' ' : t; }).join('');
const group = (t) => { t = t.trim(); return /^(.|\\[a-zA-Z]+)$/s.test(t) ? t : '{' + t + '}'; };
const braces = (t) => '{' + t.trim() + '}';

function tex(node) {
  const name = node.localName, c = kids(node), a = (i) => (c[i] ? tex(c[i]) : '');
  const all = () => c.map(tex).join('');
  switch (name) {
    case 'math': case 'mrow': case 'mstyle': case 'mpadded': case 'mtd': case 'TeXAtom': return texRow(c);
    case 'semantics': { const note = c.find((x) => x.localName === 'annotation' && /tex/i.test(attr(x, 'encoding') || '')); return note ? note.textContent.trim() : a(0); }
    case 'annotation': case 'annotation-xml': case 'mprescripts': case 'none': return '';
    case 'mi': { const t = textOf(node), v = attr(node, 'mathvariant'), body = texChars(t).trim();
      if (FUNCTIONS.has(t)) return '\\' + t + ' ';
      if (Array.from(t).length > 1) return (v && v !== 'normal' && TEX_VARIANT[v] ? TEX_VARIANT[v] : '\\mathrm') + '{' + body + '}';
      if (v && TEX_VARIANT[v] && !(v === 'normal' && /^\\/.test(body))) return (v === 'bold' && /^\\/.test(body) ? '\\boldsymbol' : TEX_VARIANT[v]) + '{' + body + '}';
      return body.startsWith('\\') ? body + ' ' : body; }
    case 'mn': return textOf(node);
    case 'mo': { const t = textOf(node); return /^[a-zA-Z]{2,}$/.test(t) ? (FUNCTIONS.has(t) ? '\\' + t + ' ' : '\\operatorname{' + t + '}') : texChars(t); }
    case 'mtext': case 'ms': return '\\text{' + (node.textContent || '').replace(/ /g, ' ').replace(/([%#&$_{}])/g, '\\$1') + '}';
    case 'mspace': { const w = parseFloat(attr(node, 'width') || '0'); return w >= 1.5 ? '\\qquad ' : w >= 0.8 ? '\\quad ' : w >= 0.2 ? '\\, ' : ''; }
    case 'mfrac': return (attr(node, 'linethickness') === '0' ? '\\binom' : '\\frac') + braces(a(0)) + braces(a(1));
    case 'msup': return group(a(0)) + '^' + braces(a(1));
    case 'msub': return group(a(0)) + '_' + braces(a(1));
    case 'msubsup': return group(a(0)) + '_' + braces(a(1)) + '^' + braces(a(2));
    case 'msqrt': return '\\sqrt' + braces(texRow(c));
    case 'mroot': return '\\sqrt[' + a(1).trim() + ']' + braces(a(0));
    case 'mfenced': return '\\left' + texFence(attr(node, 'open') ?? '(') + c.map(tex).join(', ') + '\\right' + texFence(attr(node, 'close') ?? ')');
    case 'mover': case 'munder': {
      const mark = c[1]?.localName === 'mo' ? textOf(c[1]) : '', top = name === 'mover';
      if (mark && TEX_ACCENT[mark] && (top || mark === '_' || mark === '⏟')) return (top && mark === '¯' && a(0).trim().length > 1 ? '\\overline' : top && mark === '_' ? '\\overline' : TEX_ACCENT[mark]) + braces(a(0));
      if (isOp(c[0], NARY) || FUNCTIONS.has(textOf(c[0]))) return a(0).trim() + (top ? '^' : '_') + braces(a(1));
      return (top ? '\\overset' : '\\underset') + braces(a(1)) + braces(a(0));
    }
    case 'munderover': return a(0).trim() + '_' + braces(a(1)) + '^' + braces(a(2));
    case 'mtable': return '\\begin{matrix}' + c.filter((r) => /^m(labeled)?tr$/.test(r.localName)).map((r) => kids(r).filter((d) => d.localName === 'mtd').map((d) => tex(d).trim()).join(' & ')).join(' \\\\ ') + '\\end{matrix}';
    case 'menclose': return '\\boxed' + braces(texRow(c));
    case 'mphantom': return '\\phantom' + braces(texRow(c));
    case 'mmultiscripts': { const at = c.findIndex((x) => x.localName === 'mprescripts'); if (at < 0) return group(a(0)) + '_' + braces(a(1)) + '^' + braces(a(2)); return '{}_' + braces(c[at + 1] ? tex(c[at + 1]) : '') + '^' + braces(c[at + 2] ? tex(c[at + 2]) : '') + group(a(0)); }
    default: return all() || texChars(textOf(node));
  }
}
const texFence = (ch) => !ch ? '.' : (TEX[ch] || ch).trim();
function texRow(list) {
  // \left … \right round a row that starts and ends with stretchy brackets.
  if (list.length >= 2 && isOp(list[0], OPEN) && isOp(list[list.length - 1], CLOSE) && (attr(list[0], 'stretchy') === 'true' || /OPEN/.test(attr(list[0], 'data-mjx-texclass') || '')) && balanced(list)) {
    const inner = list.slice(1, -1), open = textOf(list[0]), close = textOf(list[list.length - 1]);
    if (inner.length === 1 && inner[0].localName === 'mtable') { const env = { '()': 'pmatrix', '[]': 'bmatrix', '{}': 'Bmatrix', '||': 'vmatrix', '‖‖': 'Vmatrix' }[open + close]; if (env) return tex(inner[0]).replace('\\begin{matrix}', '\\begin{' + env + '}').replace('\\end{matrix}', '\\end{' + env + '}'); }
    return '\\left' + texFence(open) + texRow(inner) + '\\right' + texFence(close);
  }
  return list.map(tex).join('');
}

export function mmlToTex(mml) {
  try { return tex(parse(mml)).replace(/ +/g, ' ').replace(/ ([_^}),])/g, '$1').trim(); } catch { return mathText(mml); }
}

// ---------- A plain reading ----------

function say(node) {
  const name = node.localName, c = kids(node), a = (i) => (c[i] ? say(c[i]) : '');
  const wrap = (t) => /^[\p{L}\p{N}.]+$/u.test(t) || /^\(.*\)$/.test(t) ? t : '(' + t + ')';
  switch (name) {
    case 'annotation': case 'annotation-xml': return '';
    case 'semantics': return a(0);
    case 'mfrac': return wrap(a(0)) + '/' + wrap(a(1));
    case 'msup': return a(0) + '^' + wrap(a(1));
    case 'msub': return a(0) + '_' + wrap(a(1));
    case 'msubsup': case 'munderover': return a(0) + '_' + wrap(a(1)) + '^' + wrap(a(2));
    case 'munder': return a(0) + (a(1) && !'_⏟'.includes(a(1)) ? '_' + wrap(a(1)) : '');
    case 'mover': return c[1]?.localName === 'mo' && (TEX_ACCENT[textOf(c[1])] || ACCENT[textOf(c[1])]) ? a(0) : a(0) + '^' + wrap(a(1));
    case 'msqrt': return '√(' + c.map(say).join('') + ')';
    case 'mroot': return a(1) + '√(' + a(0) + ')';
    case 'mtable': return '[' + c.map((r) => kids(r).map(say).join(', ')).join('; ') + ']';
    case 'mspace': return ' ';
    case 'mi': case 'mn': case 'mo': case 'mtext': case 'ms': return (node.textContent || '').replace(/[⁡-⁤]/g, '');
    default: return c.length ? c.map(say).join('') : (node.textContent || '');
  }
}

// MathML from someone else's file, rebuilt from MathML elements and attributes
// only. An HTML page can hide any element inside <mtext> (a form, a link, a
// <meta> refresh); its words stay, the element goes.
const MML_TAGS = new Set('math mi mn mo ms mtext mspace mrow mfrac msqrt mroot mstyle merror mpadded mphantom mfenced menclose msub msup msubsup munder mover munderover mmultiscripts mprescripts none mtable mtr mlabeledtr mtd maligngroup malignmark semantics annotation'.split(' '));
const MML_DROP = new Set(['annotation-xml', 'script', 'style', 'template', 'title', 'textarea', 'select', 'iframe', 'object', 'embed', 'svg', 'mglyph']);
const MML_ATTRS = new Set('display mathvariant mathsize dir displaystyle scriptlevel stretchy fence separator separators form largeop movablelimits accent accentunder lspace rspace minsize maxsize symmetric linethickness bevelled numalign denomalign open close notation columnalign rowalign columnspan rowspan columnlines rowlines frame framespacing columnspacing rowspacing equalrows equalcolumns align width height depth voffset encoding alttext intent arg'.split(' '));
export function cleanMml(mml) {
  const walk = (node) => {
    if (node.nodeType === 3 || node.nodeType === 4) return esc(node.nodeValue);
    if (node.nodeType !== 1) return '';
    const name = String(node.localName || '').toLowerCase(), inner = Array.from(node.childNodes || []).map(walk).join('');
    if (MML_DROP.has(name)) return '';
    if (!MML_TAGS.has(name)) return inner;
    const attrs = Array.from(node.attributes || []).filter((a) => MML_ATTRS.has(String(a.localName || a.name).toLowerCase()) && !a.prefix).map((a) => ' ' + a.localName.toLowerCase() + '="' + esc(a.value) + '"').join('');
    return '<' + name + (name === 'math' ? ' xmlns="' + MML + '"' : '') + attrs + '>' + inner + '</' + name + '>';
  };
  try {
    const root = parse(mml);
    if (root?.localName === 'math') return walk(root);
  } catch { /* not well-formed: keep its words */ }
  return '<math xmlns="' + MML + '"><mtext>' + esc(String(mml).replace(/<[^>]*>/g, '')) + '</mtext></math>';
}

export function mathText(mml) {
  try { return say(parse(mml)).replace(/\s+/g, ' ').trim(); } catch { return String(mml).replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim(); }
}

// Every run in a document, table cells included.
export function eachRun(doc, visit) {
  for (const b of doc.blocks) {
    if (b.t === 'table') { for (const r of b.rows) for (const cell of r) for (const run of cell) visit(run, b); }
    else for (const run of b.runs || []) visit(run, b);
  }
}
export const hasMath = (doc) => { let found = false; eachRun(doc, (r) => { if (r.math) found = true; }); return found; };
