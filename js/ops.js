// The small language of the game: formulas of functions ("x^2-1"), of operators
// ("f'+x*f(x+1)") and of gate conditions ("f(0)=1", "f>=0").
import * as E from './expr.js';

const FUNCS = ['sin', 'cos', 'exp', 'ln', 'sqrt', 'abs', 'inv', 'int'];

const tokenize = src => {
  const out = [], re = /\s*(\d+(?:\.\d+)?|sin|cos|exp|ln|sqrt|abs|inv|int|pi|>=|<=|!=|[xfe'()|+\-*/^=<>])/y;
  re.lastIndex = 0;
  src = src.trimEnd();
  while (re.lastIndex < src.length) {
    const at = re.lastIndex, m = re.exec(src);
    if (!m) throw new SyntaxError(`cannot read "${src.slice(at)}"`);
    out.push(m[1]);
  }
  return out;
};

export const parse = src => {
  const t = tokenize(src); let i = 0, bars = 0;
  const eat = s => t[i] === s ? (i++, true) : false;
  const need = s => { if (!eat(s)) throw new SyntaxError(`expected ${s} in "${src}"`); };
  const sum = () => {
    let a = eat('-') ? ['neg', prod()] : prod();
    for (;;) {
      if (eat('+')) a = ['add', a, prod()];
      else if (eat('-')) a = ['sub', a, prod()];
      else return a;
    }
  };
  const startsAtom = s => s !== undefined && (/^[\da-z(]/.test(s) || (s === '|' && !bars));
  const prod = () => {
    let a = power();
    for (;;) {
      if (eat('*')) a = ['mul', a, power()];
      else if (eat('/')) a = ['div', a, power()];
      else if (startsAtom(t[i])) a = ['mul', a, power()];
      else return a;
    }
  };
  const power = () => { const a = atom(); return eat('^') ? ['pow', a, eat('-') ? ['neg', atom()] : atom()] : a; };
  const atom = () => {
    const s = t[i++];
    if (s === '(') { const keep = bars; bars = 0; const a = sum(); bars = keep; need(')'); return a; }
    if (s === '|') { bars++; const a = sum(); bars--; need('|'); return ['abs', a]; }
    if (s === 'x') return ['x'];
    if (s === 'e') return ['e'];
    if (s === 'pi') return ['pi'];
    if (/^\d/.test(s ?? '')) return ['num', s];
    if (s === 'f') {
      let n = 0; while (eat("'")) n++;
      if (eat('(')) { const a = sum(); need(')'); return ['at', n, a]; }
      return ['at', n, ['x']];
    }
    if (FUNCS.includes(s)) { need('('); const a = sum(); need(')'); return [s, a]; }
    throw new SyntaxError(`unexpected ${s} in "${src}"`);
  };
  const a = sum();
  if (['=', '!=', '<', '>', '<=', '>='].includes(t[i])) { const r = t[i++]; const b = sum(); if (i < t.length) throw new SyntaxError(src); return ['rel', r, a, b]; }
  if (i < t.length) throw new SyntaxError(`trailing ${t[i]} in "${src}"`);
  return a;
};

const cache = new Map();
const ast = src => { let a = cache.get(src); if (!a) cache.set(src, a = parse(src)); return a; };

const ev = (n, f) => {
  const go = m => ev(m, f);
  switch (n[0]) {
    case 'num': { const [a, b = ''] = n[1].split('.'); return E.rat(BigInt(a + b), 10n ** BigInt(b.length)); }
    case 'x': return E.x;
    case 'pi': return E.PI;
    case 'e': return E.exp(E.ONE);
    case 'neg': return E.neg(go(n[1]));
    case 'add': return E.tidy(E.add(go(n[1]), go(n[2])));
    case 'sub': return E.tidy(E.sub(go(n[1]), go(n[2])));
    case 'mul': return E.mul(go(n[1]), go(n[2]));
    case 'div': { const b = go(n[2]); if (!E.neverZero(b)) throw new E.Undefined('division by zero'); return E.tidy(E.div(go(n[1]), b)); }
    case 'pow': {
      const a = go(n[1]), b = go(n[2]);
      if (E.isRat(b)) {
        const q = E.ratOf(b);
        if (q.n < 0n && !E.neverZero(a)) throw new E.Undefined('division by zero');
        if (q.d > 1n && !E.nonneg(a)) throw new E.Undefined('root of a negative number');
        return E.pow(a, q);
      }
      if (!(E.nonneg(a) && E.neverZero(a))) throw new E.Undefined('power');
      return E.exp(E.mul(b, E.ln(a)));
    }
    case 'sin': return E.sin(go(n[1]));
    case 'cos': return E.cos(go(n[1]));
    case 'exp': return E.exp(go(n[1]));
    case 'abs': return E.abs(go(n[1]));
    case 'sqrt': { const a = go(n[1]); if (!E.nonneg(a)) throw new E.Undefined('root of a negative number'); return E.sqrt(a); }
    case 'ln': { const a = go(n[1]); if (!(E.nonneg(a) && E.neverZero(a))) throw new E.Undefined('ln'); return E.ln(a); }
    case 'inv': return E.inverse(go(n[1]));
    case 'int': return E.integral0(go(n[1]));
    case 'at': {
      if (!f) throw new SyntaxError('no f here');
      let g = f;
      for (let k = 0; k < n[1]; k++) g = E.diff(g);
      return n[2][0] === 'x' ? g : E.subst(g, go(n[2]));
    }
  }
  throw new SyntaxError(n[0]);
};

// A function or a number written as a string.
export const formula = src => {
  const e = E.tidy(ev(ast(src), null));
  if (!E.isTotal(e)) throw new E.Undefined(`${src} is not defined on all of R`);
  return e;
};
export const number = src => { const e = formula(src); if (E.hasX(e)) throw new SyntaxError(`${src} is not a number`); return e; };

export const applyToNumber = (f, value) => E.tidy(E.subst(f, value));

// {ok: true, f} | {ok: false, dead: true} (undefined) | {ok: false, dead: false}
export const applyOperator = (src, f) => {
  try {
    const g = E.tidy(ev(ast(src), f));
    return E.isTotal(g) ? { ok: true, f: g } : { ok: false, dead: true };
  } catch (err) {
    if (err instanceof E.Undefined) return { ok: false, dead: true };
    if (err instanceof E.Unsupported) return { ok: false, dead: false, why: err.message };
    throw err;
  }
};

// Does f satisfy the condition for every x? Undefined sides mean no.
export const satisfies = (cond, f) => {
  const [, r, a, b] = ast(cond);
  let d;
  try { d = E.tidy(E.sub(ev(a, f), ev(b, f))); } catch (err) {
    if (err instanceof E.Undefined || err instanceof E.Unsupported) return false;
    throw err;
  }
  if (r === '=') return E.isZero(d);
  if (r === '!=') return E.neverZero(d);
  const s = E.signOf(d);
  if (r === '>=') return s.lo >= 0;
  if (r === '<=') return s.hi <= 0;
  if (r === '>') return s.lo >= 0 && s.strict;
  return s.hi <= 0 && s.strict;
};

// Display form of an operator or a condition.
export const showSource = src => {
  const t = tokenize(src), out = [];
  const push = (s, up = 0) => { const l = out.at(-1); if (l && l.up === up) l.s += s; else out.push({ s, up }); };
  const walk = (i, end, up) => {
    while (i < end) {
      const s = t[i];
      if (s === '^') {
        if (t[i + 1] === '(') { let d = 1, j = i + 2; while (d) { if (t[j] === '(') d++; if (t[j] === ')') d--; j++; } walk(i + 2, j - 1, up + 1); i = j; } else { let j = i + 2; if (t[i + 1] === '-') j++; walk(i + 1, j, up + 1); i = j; }
        continue;
      }
      if (s === 'inv') { push('f', up); push('−1', up + 1); i += 4; continue; }
      if (s === 'int') { push('∫', up); push('0', -1); push('x', 1); push('\u2009f', up); i += 4; continue; }
      if (s === 'sqrt' && t[i + 3] === ')') { push('√', up); walk(i + 2, i + 3, up); i += 4; continue; }
      if (s === 'exp') { let d = 1, j = i + 2; while (d) { if (t[j] === '(') d++; if (t[j] === ')') d--; j++; } push('e', up); walk(i + 2, j - 1, up + 1); i = j; continue; }
      const m = { sqrt: '√', pi: 'π', '-': '−', '*': '⋅', '>=': ' ≥ ', '<=': ' ≤ ', '!=': ' ≠ ', '=': ' = ', '<': ' < ', '>': ' > ' };
      if (s === "'") { push('′', up + 1); i++; continue; }
      push((m[s] ?? s) + (['sin', 'cos', 'ln'].includes(s) && t[i + 1] !== '(' ? '\u2009' : ''), up);
      i++;
    }
  };
  walk(0, t.length, 0);
  return out;
};

// "(numerator)/number" is shown as a fraction with a bar: {num, den}, else null.
export const fractionOf = src => {
  const m = /^\((.*)\)\/(\d+)$/.exec(src);
  if (!m) return null;
  let depth = 0;
  for (const ch of m[1]) { if (ch === '(') depth++; if (ch === ')' && --depth < 0) return null; }
  return { num: showSource(m[1]), den: showSource(m[2]) };
};
