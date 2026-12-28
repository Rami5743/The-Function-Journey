// Exact symbolic expressions in one variable x.
//
// An expression is a sum: { terms: [ {c, fs, e} ] } where
//   c  : rational coefficient {n, d} (BigInt, d > 0, n != 0)
//   fs : factors [ {b, q} ], a base to a nonzero rational power, sorted by key
//   e  : exponent of a factor e^(...), an expression or null
// Bases: {t:'x'} {t:'pi'} {t:'int',v} {t:'sin'|'cos'|'ln'|'abs',u} {t:'sum',u}
// The empty sum is 0. Two expressions are equal when their keys agree.

export class Undefined extends Error {}   // not defined on all of R
export class Unsupported extends Error {} // defined, but outside the engine

// ---------- rationals ----------
const gcd = (a, b) => { a = a < 0n ? -a : a; while (b) [a, b] = [b, a % b]; return a; };
export const Q = (n, d = 1n) => {
  n = BigInt(n); d = BigInt(d);
  if (d === 0n) throw new Undefined('division by zero');
  if (d < 0n) { n = -n; d = -d; }
  const g = gcd(n, d < 0n ? -d : d) || 1n;
  return { n: n / g, d: d / g };
};
const Q0 = Q(0), Q1 = Q(1), QM = Q(-1), HALF = Q(1, 2);
const qadd = (a, b) => Q(a.n * b.d + b.n * a.d, a.d * b.d);
const qmul = (a, b) => Q(a.n * b.n, a.d * b.d);
const qinv = a => Q(a.d, a.n);
const qneg = a => ({ n: -a.n, d: a.d });
const qeq = (a, b) => a.n === b.n && a.d === b.d;
const qint = a => a.d === 1n;
const qnum = a => {
  const v = Number(a.n) / Number(a.d);
  if (!Number.isNaN(v)) return v;
  const s = a.n.toString().length - a.d.toString().length;
  return s > 300 ? Infinity : 0;
};
const qkey = a => a.d === 1n ? `${a.n}` : `${a.n}/${a.d}`;
const qpow = (a, k) => k >= 0n ? { n: a.n ** k, d: a.d ** k } : Q(a.d ** -k, a.n ** -k);
const qabs = a => a.n < 0n ? qneg(a) : a;

// ---------- keys ----------
const baseKey = b => b._k ??= b.t === 'int' ? `#${b.v}` : b.u ? `${b.t}(${key(b.u)})` : b.t;
const monoKey = m => m._k ??= m.fs.map(f => baseKey(f.b) + '^' + qkey(f.q)).join('*') + (m.e ? `*E(${key(m.e)})` : '');
export const key = e => e._k ??= e.terms.map(m => qkey(m.c) + '*' + monoKey(m)).join('+') || '0';
export const same = (a, b) => key(a) === key(b);

// ---------- constructors ----------
const mk = terms => ({ terms });
const mono = (c, fs = [], e = null) => ({ c, fs, e });
export const ZERO = mk([]);
export const rat = (n, d = 1) => constQ(Q(n, d));
const constQ = q => q.n === 0n ? ZERO : mk([mono(q)]);
export const ONE = rat(1);
const X = { t: 'x' };
export const x = mk([mono(Q1, [{ b: X, q: Q1 }])]);
export const PI = mk([mono(Q1, [{ b: { t: 'pi' }, q: Q1 }])]);

export const isRat = e => e.terms.length === 0 || (e.terms.length === 1 && !e.terms[0].fs.length && !e.terms[0].e);
export const ratOf = e => e.terms.length ? e.terms[0].c : Q0;
const baseHasX = b => b.t === 'x' || (b.u ? hasX(b.u) : false);
const monoHasX = m => m.fs.some(f => baseHasX(f.b)) || (m.e ? hasX(m.e) : false);
export const hasX = e => e._hx ??= e.terms.some(monoHasX);

// display and normal order: higher degree in x first, constants last
const degX = m => { const f = m.fs.find(f => f.b.t === 'x'); return f ? qnum(f.q) : 0; };
const cmp = (a, b) => {
  const ha = monoHasX(a), hb = monoHasX(b);
  if (ha !== hb) return ha ? -1 : 1;
  const d = degX(b) - degX(a);
  if (d) return d;
  const ka = monoKey(a), kb = monoKey(b);
  // the rational constant goes last
  if ((ka === '') !== (kb === '')) return ka === '' ? 1 : -1;
  return ka < kb ? -1 : ka > kb ? 1 : 0;
};

const rawSum = list => {
  const map = new Map();
  for (const m of list) {
    const k = monoKey(m), o = map.get(k);
    map.set(k, o ? { ...m, c: qadd(o.c, m.c), _k: k } : m);
  }
  return [...map.values()].filter(m => m.c.n !== 0n).sort(cmp);
};

const trigSq = m => { // factors sin(u)^2 or cos(u)^2: rest of the monomial
  const out = [];
  m.fs.forEach((f, i) => {
    if ((f.b.t === 'sin' || f.b.t === 'cos') && qnum(f.q) >= 2) {
      const fs = m.fs.slice();
      const q = qadd(f.q, Q(-2));
      if (q.n === 0n) fs.splice(i, 1); else fs[i] = { b: f.b, q };
      out.push({ t: f.b.t, u: key(f.b.u), rest: monoKey(mono(Q1, fs, m.e)), fs });
    }
  });
  return out;
};

const sum = list => {
  let terms = rawSum(list);
  // A sin^2 + B cos^2 = B + (A-B) sin^2, used when it shortens the sum
  search: for (;;) {
    for (let i = 0; i < terms.length; i++) for (const s of trigSq(terms[i])) {
      for (let j = 0; j < terms.length; j++) if (j !== i) for (const t of trigSq(terms[j])) {
        if (s.t === 'sin' && t.t === 'cos' && s.u === t.u && s.rest === t.rest && qeq(terms[i].c, terms[j].c)) {
          const m = mono(terms[i].c, s.fs, terms[i].e);
          terms = rawSum([...terms.filter((_, k) => k !== i && k !== j), m]);
          continue search;
        }
      }
    }
    break;
  }
  return mk(terms);
};

export const add = (...es) => sum(es.flatMap(e => e.terms));
export const scale = (e, q) => q.n === 0n ? ZERO : mk(e.terms.map(m => ({ ...m, c: qmul(m.c, q) })));
export const neg = e => scale(e, QM);
export const sub = (a, b) => add(a, neg(b));

// product of a list of factors {b,q}, a coefficient and an exponent
const makeMono = (c, factors, e) => {
  const map = new Map();
  for (const f of factors) {
    const k = baseKey(f.b), o = map.get(k);
    map.set(k, { b: f.b, q: o ? qadd(o.q, f.q) : f.q });
  }
  const fs = [], again = [];
  for (const f of map.values()) {
    if (f.q.n === 0n) continue;
    if (f.b.t === 'int') { // keep only the fractional part of the power of a prime
      const whole = f.q.n >= 0n ? f.q.n / f.q.d : -((-f.q.n + f.q.d - 1n) / f.q.d);
      c = qmul(c, qpow(Q(f.b.v), whole));
      const r = qadd(f.q, qneg(Q(whole)));
      if (r.n) fs.push({ b: f.b, q: r });
    } else if (f.b.t === 'abs' && f.q.n % 2n === 0n && qint(f.q)) {
      again.push(pow(f.b.u, f.q));
    } else if (f.b.t === 'sum' && qint(f.q) && f.q.n > 0n) {
      again.push(pow(f.b.u, f.q));
    } else fs.push(f);
  }
  fs.sort((p, q) => { const a = baseKey(p.b), b = baseKey(q.b); return a < b ? -1 : a > b ? 1 : 0; });
  if (e && !e.terms.length) e = null;
  const base = mk([mono(c, fs, e)]);
  return again.reduce(mul, base);
};
const mulMono = (a, b) => {
  const e = a.e && b.e ? add(a.e, b.e) : a.e || b.e;
  if (!a.fs.length && !b.fs.length) return mk([mono(qmul(a.c, b.c), [], e && e.terms.length ? e : null)]);
  return makeMono(qmul(a.c, b.c), [...a.fs, ...b.fs], e);
};
export const mul = (a, b) => {
  if (a.terms.length * b.terms.length > 400) throw new Unsupported('expression too large');
  // (sum) * (same sum)^-n
  for (const [p, r] of [[a, b], [b, a]]) if (p.terms.length > 1 && r.terms.length === 1) {
    const [lc, monic] = normalize(p), k = key(monic);
    if (r.terms[0].fs.some(f => f.b.t === 'sum' && key(f.b.u) === k)) {
      return makeMono(qmul(lc, r.terms[0].c), [...r.terms[0].fs, { b: { t: 'sum', u: monic }, q: Q1 }], r.terms[0].e);
    }
  }
  const out = [];
  for (const m of a.terms) for (const n of b.terms) out.push(...mulMono(m, n).terms);
  return sum(out);
};

// e = lc * monic, where the first coefficient of monic is 1
const normalize = e => { const c = e.terms[0].c; return [c, scale(e, qinv(c))]; };

const factorInt = n => { // positive BigInt -> [[prime, k]]; a large rest stays whole
  const out = [];
  for (let p = 2n; p < 2000n && p * p <= n; p++) {
    let k = 0n;
    while (n % p === 0n) { n /= p; k++; }
    if (k) out.push([p, k]);
  }
  if (n > 1n) out.push([n, 1n]);
  return out;
};
const ratPow = (r, q) => { // r > 0
  if (qint(q)) {
    if ((r.n > 1n || r.d > 1n) && (q.n > 4000n || q.n < -4000n)) throw new Unsupported('number too large');
    if (BigInt(r.n.toString().length + r.d.toString().length) * qabs(q).n > 20000n) throw new Unsupported('number too large');
    return constQ(qpow(r, q.n));
  }
  const fs = [...factorInt(r.n).map(([p, k]) => ({ b: { t: 'int', v: p }, q: qmul(q, Q(k)) })),
    ...factorInt(r.d).map(([p, k]) => ({ b: { t: 'int', v: p }, q: qmul(q, Q(-k)) }))];
  return makeMono(Q1, fs, null);
};

// Rational power. For a fractional power the base must be >= 0 on R.
export const pow = (e, q) => {
  if (q.n === 0n) return ONE;
  if (qeq(q, Q1)) return e;
  if (!e.terms.length) { if (q.n < 0n) throw new Undefined('1/0'); return ZERO; }
  if (e.terms.length === 1) {
    const m = e.terms[0];
    if (qint(q)) {
      const c = ratPow(qabs(m.c), q);
      const r = makeMono(Q1, m.fs.map(f => ({ b: f.b, q: qmul(f.q, q) })), m.e ? scale(m.e, q) : null);
      const p = mul(c, r);
      return m.c.n < 0n && q.n % 2n ? neg(p) : p;
    }
    if (m.c.n < 0n && !m.fs.length) throw new Undefined('root of a negative number');
    let c = m.c, out = m.e ? exp(scale(m.e, q)) : ONE;
    const odd = [];
    for (const f of m.fs) {
      const s = signOfBase(f.b);
      if (s.lo >= 0) { out = mul(out, powFactor(f.b, qmul(f.q, q))); continue; }
      if (qint(f.q) && f.q.n % 2n === 0n) out = mul(out, powFactor(absBase(f.b), qmul(f.q, q)));
      else odd.push(f);
    }
    if (odd.length || c.n < 0n) {
      const rest = scale(mk([mono(Q1, odd)]), c);
      if (rest.terms[0].c.n < 0n && !odd.length) throw new Undefined('root of a negative');
      out = mul(out, makeMono(Q1, [{ b: { t: 'sum', u: rest }, q }], null));
    } else out = mul(out, ratPow(c, q));
    return out;
  }
  if (qint(q) && q.n > 0n && q.n <= 8n) {
    let r = e;
    for (let i = 1n; i < q.n; i++) r = mul(r, e);
    return r;
  }
  let [c, monic] = normalize(e);
  if (!qint(q) && c.n < 0n) { c = qneg(c); monic = neg(monic); }
  if (qint(q) && q.n > 0n) throw new Unsupported('power too large');
  const f = makeMono(Q1, [{ b: { t: 'sum', u: monic }, q }], null);
  const cp = c.n < 0n ? (q.n % 2n ? neg(ratPow(qneg(c), q)) : ratPow(qneg(c), q)) : ratPow(c, q);
  return mul(cp, f);
};
const absBase = b => {
  const a = abs(baseExpr(b));
  const m = a.terms[0];
  return a.terms.length === 1 && m.fs.length === 1 && !m.e && qeq(m.c, Q1) && qeq(m.fs[0].q, Q1) ? m.fs[0].b : { t: 'sum', u: a };
};
const baseExpr = b => b.t === 'sum' ? b.u : b.t === 'int' ? constQ(Q(b.v)) : mk([mono(Q1, [{ b, q: Q1 }])]);
const powFactor = (b, q) => b.t === 'sum' && b.u.terms.length === 1 ? pow(b.u, q) : makeMono(Q1, [{ b, q }], null);
export const inv = e => pow(e, QM);
export const div = (a, b) => mul(a, inv(b));
export const sqrt = e => pow(e, HALF);

export const exp = u => {
  if (!u.terms.length) return ONE;
  let out = ONE; const rest = [];
  for (const m of u.terms) { // e^(c ln v) = v^c, for constant v or whole c
    const l = m.fs.length === 1 && !m.e && m.fs[0].b.t === 'ln' && qeq(m.fs[0].q, Q1) ? m.fs[0].b.u : null;
    if (l) out = mul(out, pow(l, m.c)); else rest.push(m);
  }
  return rest.length ? mul(out, mk([mono(Q1, [], sum(rest))])) : out;
};
export const ln = u => {
  if (!u.terms.length) throw new Undefined('ln 0');
  const atom = e => mk([mono(Q1, [{ b: { t: 'ln', u: e }, q: Q1 }])]);
  if (u.terms.length > 1) return atom(u);
  const m = u.terms[0];
  if (m.c.n < 0n) { if (!hasX(u) && evalNum(u) <= 0) throw new Undefined('ln of a negative number'); return atom(u); }
  let out = m.e || ZERO;
  for (const [p, k] of factorInt(m.c.n)) out = add(out, scale(atom(constQ(Q(p))), Q(k)));
  for (const [p, k] of factorInt(m.c.d)) out = add(out, scale(atom(constQ(Q(p))), Q(-k)));
  for (const f of m.fs) {
    let b = baseExpr(f.b);
    if (qint(f.q) && f.q.n % 2n === 0n) b = abs(b);
    out = add(out, scale(b.terms.length === 1 && b.terms[0].fs.length !== 1 ? ln(b) : atom(b), f.q));
  }
  return out;
};
export const abs = u => {
  if (!u.terms.length) return ZERO;
  const s = signOf(u);
  if (s.lo >= 0) return u;
  if (s.hi <= 0) return neg(u);
  if (u.terms.length === 1) {
    const m = u.terms[0];
    let out = scale(m.e ? mk([mono(Q1, [], m.e)]) : ONE, qabs(m.c));
    for (const f of m.fs) {
      const single = signOfBase(f.b);
      const even = qint(f.q) && f.q.n % 2n === 0n;
      if (single.lo >= 0 || even) out = mul(out, mk([mono(Q1, [f])]));
      else out = mul(out, makeMono(Q1, [{ b: f.b.t === 'sum' ? absAtom(f.b.u) : { t: 'abs', u: baseExpr(f.b) }, q: f.q }], null));
    }
    return out;
  }
  const [c, monic] = normalize(u);
  return scale(mk([mono(Q1, [{ b: absAtom(monic), q: Q1 }])]), qabs(c));
};
const absAtom = u => ({ t: 'abs', u });

// split u = r*pi + rest
const splitPi = u => {
  let r = Q0; const rest = [];
  for (const m of u.terms) {
    if (!m.e && m.fs.length === 1 && m.fs[0].b.t === 'pi' && qeq(m.fs[0].q, Q1)) r = m.c; else rest.push(m);
  }
  return [r, mk(rest)];
};
const qmod = (q, m) => { const t = Q(q.n, q.d * m); const fl = t.n >= 0n ? t.n / t.d : -((-t.n + t.d - 1n) / t.d); return qadd(q, Q(-fl * m)); };
const R = (n, d = 1) => rat(n, d);
const SIN = () => ({ // sin(q*pi) for q in [0, 1/2]
  '0': ZERO, '1/6': R(1, 2), '1/4': scale(sqrt(R(2)), HALF), '1/3': scale(sqrt(R(3)), HALF), '1/2': ONE,
  '1/12': scale(sub(sqrt(R(6)), sqrt(R(2))), Q(1, 4)), '5/12': scale(add(sqrt(R(6)), sqrt(R(2))), Q(1, 4)),
});
let sinTable;
export const sin = u => {
  const [r0, rest] = splitPi(u);
  let r = qmod(r0, 2n), sgn = 1;
  if (!rest.terms.length) {
    if (qnum(r) >= 1) { r = qadd(r, QM); sgn = -1; }
    if (qnum(r) > 0.5) r = qadd(Q1, qneg(r));
    const v = (sinTable ??= SIN())[qkey(r)];
    const e = v ?? mk([mono(Q1, [{ b: { t: 'sin', u: scale(PI, r) }, q: Q1 }])]);
    return sgn < 0 ? neg(e) : e;
  }
  if (r.d === 2n || r.d === 1n) { // shift by a multiple of pi/2
    const k = Number(2n * r.n / r.d);
    if (k) return [null, cos(rest), neg(sin(rest)), neg(cos(rest))][k];
  }
  const v = r0.n ? add(rest, scale(PI, r)) : rest;
  if (v.terms[0].c.n < 0n) return neg(sin(neg(v)));
  return mk([mono(Q1, [{ b: { t: 'sin', u: v }, q: Q1 }])]);
};
export const cos = u => {
  const [r0, rest] = splitPi(u);
  if (!rest.terms.length) return sin(add(u, scale(PI, HALF)));
  const r = qmod(r0, 2n);
  if (r.d === 2n || r.d === 1n) {
    const k = Number(2n * r.n / r.d);
    if (k) return [null, neg(sin(rest)), neg(cos(rest)), sin(rest)][k];
  }
  const v = r0.n ? add(rest, scale(PI, r)) : rest;
  if (v.terms[0].c.n < 0n) return cos(neg(v));
  return mk([mono(Q1, [{ b: { t: 'cos', u: v }, q: Q1 }])]);
};

// ---------- numerical value ----------
const evalBase = (b, X0) => {
  switch (b.t) {
    case 'x': return X0;
    case 'pi': return Math.PI;
    case 'int': return Number(b.v);
    case 'sum': return evalNum(b.u, X0);
    case 'ln': return Math.log(evalNum(b.u, X0));
    default: return Math[b.t](evalNum(b.u, X0));
  }
};
const evalMono = (m, X0) => {
  let v = qnum(m.c);
  for (const f of m.fs) v *= Math.pow(evalBase(f.b, X0), qnum(f.q));
  if (m.e && v !== 0) v *= Math.exp(evalNum(m.e, X0));
  return v;
};
export const evalNum = (e, X0 = 0) => e.terms.reduce((s, m) => s + evalMono(m, X0), 0);
const evalBoth = (e, X0) => { // value and size of the terms
  let s = 0, a = 0;
  for (const m of e.terms) { const v = evalMono(m, X0); s += v; a += Math.abs(v); }
  return [s, a];
};

// Identically zero: exact, or numerically relative to the size of the terms.
const PROBES = [0.37, -1.13, 2.71, -3.3, 0.05, 5.9];
export const isZero = e => {
  if (!e.terms.length) return true;
  if (e.terms.length === 1) return false;
  let seen = 0;
  for (const p of hasX(e) ? PROBES : [0]) {
    const [s, a] = evalBoth(e, p);
    if (!Number.isFinite(s) || !Number.isFinite(a) || a === 0) continue;
    seen++;
    if (Math.abs(s) > 1e-12 * a) return false;
  }
  return seen > 0;
};
export const tidy = e => isZero(e) ? ZERO : e;

// ---------- sign over R ----------
// {lo, hi, strict}: lo >= 0 means the expression is >= 0 on R, hi <= 0 means it
// is <= 0; strict means it is never 0.
const UNKNOWN = { lo: -1, hi: 1, strict: false };
const POS = { lo: 1, hi: 1, strict: true }, NONNEG = { lo: 0, hi: 1, strict: false };
const signOfBase = b => {
  switch (b.t) {
    case 'pi': case 'int': return POS;
    case 'abs': return { ...NONNEG, strict: signOf(b.u).strict };
    case 'sum': return signOf(b.u);
    case 'x': return UNKNOWN;
    default: return signOf(baseExpr(b));
  }
};
const signOfMono = m => {
  let s = m.c.n > 0n ? 1 : -1, strict = true, known = true;
  for (const f of m.fs) {
    const t = f.b.t === 'sin' || f.b.t === 'cos' || f.b.t === 'ln' ? UNKNOWN_T(f.b) : signOfBase(f.b);
    if (!t.strict) strict = false;
    if (qint(f.q) && f.q.n % 2n === 0n) continue;
    if (!qint(f.q)) continue;
    if (t.lo >= 0) continue;
    if (t.hi <= 0) { s = -s; continue; }
    known = false;
  }
  return known ? { lo: s > 0 ? (strict ? 1 : 0) : -1, hi: s < 0 ? (strict ? -1 : 0) : 1, strict } : { ...UNKNOWN, strict };
};
const UNKNOWN_T = b => {
  if (hasX(b.u)) return UNKNOWN;
  const v = evalBase(b, 0);
  return v > 0 ? POS : { lo: -1, hi: -1, strict: true };
};
let GRID;
const grid = () => {
  if (GRID) return GRID;
  const g = [0];
  for (let t = 0.05; t <= 25; t += 0.05) g.push(t, -t);
  for (let t = 26; t < 1e7; t *= 1.12) g.push(t, -t);
  return GRID = g.sort((a, b) => a - b);
};
export const signOf = e => e._sg ??= computeSign(e);
const computeSign = e => {
  if (!e.terms.length) return { lo: 0, hi: 0, strict: false };
  if (!hasX(e)) {
    if (isZero(e)) return { lo: 0, hi: 0, strict: false };
    const v = e.terms.length === 1 ? signOfMono(e.terms[0]) : null;
    if (v && (v.lo >= 0 || v.hi <= 0)) return v;
    return evalNum(e) > 0 ? POS : { lo: -1, hi: -1, strict: true };
  }
  const ss = e.terms.map(signOfMono);
  if (e.terms.length === 1 && (ss[0].lo >= 0 || ss[0].hi <= 0)) return ss[0];
  if (ss.every(s => s.lo >= 0) && ss.some(s => s.strict)) return POS;
  if (ss.every(s => s.hi <= 0) && ss.some(s => s.strict)) return { lo: -1, hi: -1, strict: true };
  return numericSign(e);
};
const numericSign = e => {
  const g = grid();
  const at = t => { const [s, a] = evalBoth(e, t); return Math.abs(s) <= 1e-11 * a ? 0 : s; };
  let pos = false, neg = false, zero = false, prev = null;
  const vals = g.map(at);
  for (let i = 0; i < g.length; i++) {
    const v = vals[i];
    if (Number.isNaN(v)) { prev = null; continue; }
    if (v > 0) pos = true; else if (v < 0) neg = true; else zero = true;
    if (prev !== null && prev * v < 0) zero = true; // continuous: a root between
    prev = v;
  }
  // a touching root: refine the local minima of |e|
  if (!zero && !(pos && neg)) for (let i = 1; i < g.length - 1 && !zero; i++) {
    const [a, b, c] = [Math.abs(vals[i - 1]), Math.abs(vals[i]), Math.abs(vals[i + 1])];
    if (!(b <= a && b <= c)) continue;
    let lo = g[i - 1], hi = g[i + 1];
    for (let k = 0; k < 90; k++) {
      const p = lo + (hi - lo) * 0.382, q = lo + (hi - lo) * 0.618;
      if (Math.abs(evalNum(e, p)) < Math.abs(evalNum(e, q))) hi = q; else lo = p;
    }
    const [s, size] = evalBoth(e, (lo + hi) / 2);
    if (Math.abs(s) <= 1e-9 * size) zero = true;
    if (s * vals[i] < 0) { pos = neg = zero = true; }
  }
  return { lo: neg ? -1 : zero ? 0 : 1, hi: pos ? 1 : zero ? 0 : -1, strict: !zero && !(pos && neg) };
};
export const neverZero = e => signOf(e).strict;
export const nonneg = e => signOf(e).lo >= 0;

// Defined on all of R as it is written (after cancellation).
export const isTotal = e => e.terms.every(m => (!m.e || isTotal(m.e)) && m.fs.every(f => {
  const u = f.b.u;
  if (u && !isTotal(u)) return false;
  if (f.b.t === 'ln' && !(nonneg(u) && neverZero(u))) return false;
  if (!qint(f.q) && !(signOfBase(f.b).lo >= 0)) return false;
  return f.q.n > 0n || (f.b.t === 'x' ? false : neverZero(baseExpr(f.b)));
}));

// ---------- substitution, derivative, integral ----------
export const subst = (e, v) => {
  if (!hasX(e)) return e;
  let out = ZERO;
  for (const m of e.terms) {
    if (!monoHasX(m)) { out = add(out, mk([m])); continue; }
    let p = constQ(m.c);
    for (const f of m.fs) p = mul(p, pow(substBase(f.b, v), f.q));
    if (m.e) p = mul(p, exp(subst(m.e, v)));
    out = add(out, p);
  }
  return tidy(out);
};
const substBase = (b, v) => {
  if (b.t === 'x') return v;
  if (!b.u || !hasX(b.u)) return baseExpr(b);
  const u = subst(b.u, v);
  return b.t === 'sum' ? u : { sin, cos, ln, abs }[b.t](u);
};
const dBase = b => {
  if (b.t === 'x') return ONE;
  if (!b.u || !hasX(b.u)) return ZERO;
  const du = diffRaw(b.u);
  switch (b.t) {
    case 'sum': return du;
    case 'sin': return mul(du, cos(b.u));
    case 'cos': return neg(mul(du, sin(b.u)));
    case 'ln': return div(du, b.u);
    case 'abs': return mul(mul(du, baseExpr(b)), inv(b.u)); // |u|/u
  }
};
const diffRaw = e => {
  let out = ZERO;
  for (const m of e.terms) {
    m.fs.forEach((f, i) => {
      const db = dBase(f.b);
      if (!db.terms.length) return;
      const rest = m.fs.slice(); rest.splice(i, 1);
      const q = qadd(f.q, QM);
      const lower = q.n ? pow(baseExpr(f.b), q) : ONE;
      let t = mul(mk([mono(qmul(m.c, f.q), rest, m.e)]), lower);
      out = add(out, mul(t, db));
    });
    if (m.e && hasX(m.e)) out = add(out, mul(mk([m]), diffRaw(m.e)));
  }
  return tidy(out);
};
export const diff = e => {
  const d = diffRaw(e);
  if (!isTotal(d)) throw new Undefined('not differentiable');
  return d;
};

const linear = u => { // u = a x + b with constant a != 0
  const a = diffRaw(u);
  return a.terms.length && !hasX(a) ? a : null;
};
// Antiderivative for sums of x^n, x^n e^(ax+b), x^n sin(ax+b), x^n cos(ax+b)
export const antiderivative = e => e.terms.reduce((s, m) => add(s, antiMono(m)), ZERO);
const antiMono = m => {
  const c = mk([mono(m.c, m.fs.filter(f => !baseHasX(f.b)), m.e && !hasX(m.e) ? m.e : null)]);
  const fx = m.fs.filter(f => baseHasX(f.b)), ex = m.e && hasX(m.e) ? m.e : null;
  const px = fx.find(f => f.b.t === 'x'), n = px ? px.q : Q0;
  if (!qint(n) || n.n < 0n) throw new Unsupported('integral');
  const others = fx.filter(f => f !== px);
  const xn = k => pow(x, Q(k));
  if (!others.length && !ex) return mul(c, scale(xn(n.n + 1n), Q(1n, n.n + 1n)));
  if (others.length === 1 && !ex) {
    const f = others[0];
    if (f.b.t === 'abs' && same(f.b.u, x) && qeq(f.q, Q1)) return mul(c, scale(mul(xn(n.n + 1n), abs(x)), Q(1n, n.n + 2n)));
    const sq = qeq(f.q, Q(2));
    if ((f.b.t === 'sin' || f.b.t === 'cos') && sq) { // (1 -+ cos 2u)/2
      const half = scale(cos(scale(f.b.u, Q(2))), f.b.t === 'cos' ? HALF : Q(-1, 2));
      return mul(c, antiderivative(mul(xn(n.n), add(constQ(HALF), half))));
    }
  }
  const step = (g, a) => { // integral of x^n g' where g is an antiderivative factor
    let r = mul(xn(n.n), g);
    if (n.n > 0n) r = sub(r, antiderivative(scale(mul(xn(n.n - 1n), g), n)));
    return mul(c, r);
  };
  if (!others.length && ex) { const a = linear(ex); if (a) return step(div(exp(ex), a)); }
  if (others.length === 1 && !ex && qeq(others[0].q, Q1)) {
    const f = others[0], a = f.b.u && linear(f.b.u);
    if (a && f.b.t === 'sin') return step(neg(div(cos(f.b.u), a)));
    if (a && f.b.t === 'cos') return step(div(sin(f.b.u), a));
  }
  throw new Unsupported('integral');
};
export const integral0 = e => { const F = antiderivative(e); return tidy(sub(F, subst(F, ZERO))); };

// ---------- bijections ----------
export const inverse = e => {
  if (!hasX(e)) throw new Undefined('constant');
  const a = linear(e);
  if (a) return div(sub(x, subst(e, ZERO)), a);
  let d;
  try { d = signOf(diff(e)); } catch { d = null; }
  if (d && d.lo < 0 && d.hi > 0) throw new Undefined('not injective');
  // even or bounded on one side: not onto
  if (isZero(sub(e, subst(e, neg(x))))) throw new Undefined('not injective');
  const at = t => evalNum(e, t);
  const lim = [at(-40), at(-60), at(40), at(60)];
  if (Math.abs(lim[0] - lim[1]) < 1e-6 || Math.abs(lim[2] - lim[3]) < 1e-6) throw new Undefined('not onto');
  throw new Unsupported('inverse');
};

// ---------- printing: segments {s: text, up: level}, or a fraction with a bar
// {frac: {num, den}, flat, up: 0}, where flat is the same thing written in one line ----------
const bigStr = n => {
  const s = n.toString();
  return s.length <= 7 ? s : null;
};
const seg = (s, up = 0) => ({ s, up });
export const merge = segs => { const out = []; for (const g of segs) { const l = out.at(-1); if (l && !l.frac && !g.frac && l.up === g.up) l.s += g.s; else out.push({ ...g }); } return out; };
export const flat = segs => merge(segs.flatMap(g => g.frac ? flat(g.flat) : [g]));
export const lift = segs => flat(segs).map(g => seg(g.s, g.up + 1)); // no bars in an exponent
// The operands as they stand inside the fraction, and the same in one line.
export const fraction = (num, den, line) => ({ up: 0, frac: { num: flat(num), den: flat(den) }, flat: flat(line) }); // nor a bar within a bar
export const isTall = segs => segs.some(g => g.frac);
const isAtomic = e => e.terms.length === 1 && (() => {
  const m = e.terms[0];
  return (isRat(e) && qint(m.c) && m.c.n > 0n) || (qeq(m.c, Q1) && !m.e && m.fs.length === 1 && qeq(m.fs[0].q, Q1));
})();
const par = (e, always) => !always && isAtomic(e) ? show(e) : [seg('('), ...show(e), seg(')')];
const showBase = b => {
  switch (b.t) {
    case 'x': return [seg('x')];
    case 'pi': return [seg('π')];
    case 'int': return [seg(bigStr(b.v) ?? sci(Number(b.v)))];
    case 'sum': return [seg('('), ...show(b.u), seg(')')];
    case 'abs': return [seg('|'), ...show(b.u), seg('|')];
    default: return [seg(b.t), ...(isAtomic(b.u) ? [seg('\u2009'), ...show(b.u)] : par(b.u, true))];
  }
};
const showQ = q => [seg(q.d === 1n ? `${q.n}` : `${q.n}/${q.d}`)];
const showPow = (b, q) => { // q > 0
  if (qeq(q, Q1)) return showBase(b);
  if (q.d === 2n) {
    const body = b.t === 'sum' ? [seg('('), ...show(b.u), seg(')')] : b.t === 'int' || b.t === 'x' || b.t === 'pi' ? showBase(b) : [seg('('), ...showBase(b), seg(')')];
    const whole = q.n / 2n;
    return [...(whole ? showPow(b, Q(whole)) : []), seg('√'), ...body];
  }
  if (['sin', 'cos', 'ln'].includes(b.t)) {
    return [seg(b.t), ...lift(showQ(q)), ...(isAtomic(b.u) ? [seg('\u2009'), ...show(b.u)] : par(b.u, true))];
  }
  return [...showBase(b), ...lift(showQ(q))];
};
const rank = b => ({ int: 0, pi: 1, x: 2, abs: 3, sum: 4, ln: 5, sin: 6, cos: 7 }[b.t]);
const showExp = e => {
  if (same(e, ONE)) return [seg('e')];
  if (e.terms.length === 1) { // e^(x ln 2) = 2^x
    const m = e.terms[0], i = m.fs.findIndex(f => f.b.t === 'ln' && !hasX(f.b.u) && qeq(f.q, Q1));
    if (i >= 0 && isRat(m.fs[i].b.u)) {
      const fs = m.fs.slice(), [l] = fs.splice(i, 1);
      return [...show(l.b.u), ...lift(show(mk([mono(m.c, fs, m.e)])))];
    }
  }
  return [seg('e'), ...lift(show(asPower(e, 2)))];
};
const showMono = m => { // positive coefficient assumed
  const c = qabs(m.c);
  const up = m.fs.filter(f => f.q.n > 0n).sort((a, b) => rank(a.b) - rank(b.b));
  const down = m.fs.filter(f => f.q.n < 0n).sort((a, b) => rank(a.b) - rank(b.b));
  const parts = [];
  const eDown = m.e && !hasX(m.e) && m.e.terms.length === 1 && m.e.terms[0].c.n < 0n;
  let e0 = m.e && !eDown ? showExp(m.e) : [];
  const trig = f => ['sin', 'cos', 'ln'].includes(f.b.t);
  for (const f of up.filter(f => !trig(f))) parts.push(...showPow(f.b, f.q));
  parts.push(...e0);
  for (const f of up.filter(trig)) { if (parts.length) parts.push(seg('\u2009')); parts.push(...showPow(f.b, f.q)); }
  const num = parts.length === 0 || c.n !== 1n ? [seg(bigStr(c.n) ?? `[${sci(qnum(Q(c.n)))}]`), ...parts] : parts;
  const den = [];
  if (c.d !== 1n) den.push(seg(bigStr(c.d) ?? `[${sci(qnum(Q(c.d)))}]`));
  for (const f of down) den.push(...showPow(f.b, qneg(f.q)));
  if (eDown) den.push(...showExp(neg(m.e)));
  const dn = (c.d !== 1n ? 1 : 0) + down.length + (eDown ? 1 : 0);
  if (!dn) return num;
  const inner = den.length > 1 && dn === 1 && down.length === 1 && down[0].b.t === 'sum' && qeq(down[0].q, QM) ? show(down[0].b.u) : den; // the bar replaces the brackets
  return [fraction(num, inner, [...num, seg('/'), ...(dn > 1 ? [seg('('), ...den, seg(')')] : den)])];
};
const sci = v => {
  if (!Number.isFinite(v)) return '∞';
  const k = Math.floor(Math.log10(Math.abs(v)));
  return `≈${(v / 10 ** k).toFixed(1)}E${k}`;
};
// c (x+a)^n for a other than 0, which is shorter than its expansion. A square stays
// expanded, except in an exponent.
const asPower = (e, least = 3) => {
  const n = e.terms.length - 1, c = new Map();
  if (n < least) return e;
  for (const m of e.terms) {
    if (m.e || m.fs.length > 1 || (m.fs[0] && (m.fs[0].b.t !== 'x' || !qint(m.fs[0].q) || m.fs[0].q.n < 0n))) return e;
    c.set(Number(m.fs[0]?.q.n ?? 0n), m.c);
  }
  if (!c.has(n) || !c.has(n - 1)) return e;
  const a = qmul(c.get(n - 1), qinv(qmul(c.get(n), Q(n)))); let next = c.get(n); // the coefficient of x^(n-k)
  for (let k = 0; k <= n; k++) { if (!c.has(n - k) || !qeq(c.get(n - k), next)) return e; next = qmul(next, qmul(a, Q(n - k, k + 1))); }
  return mk([mono(c.get(n), [{ b: { t: 'sum', u: add(x, constQ(a)) }, q: Q(n) }])]);
};
export const show = e => {
  if (!e.terms.length) return [seg('0')];
  e = asPower(e);
  if (isRat(e) && (!bigStr(e.terms[0].c.n) || !bigStr(e.terms[0].c.d))) {
    const v = qnum(e.terms[0].c);
    return [seg(Math.abs(v) < 1e7 && Math.abs(v) > 1e-3 ? '≈' + Number(v.toPrecision(5)) : sci(v))];
  }
  let terms = e.terms; // write x - 1 rather than -1 + x, and 1 - x rather than -x + 1
  if (terms[0].c.n < 0n) { const p = terms.find(t => t.c.n > 0n); if (p) terms = [p, ...terms.filter(t => t !== p)]; }
  const out = [];
  terms.forEach((m, i) => {
    if (m.c.n < 0n) out.push(seg('−')); else if (i) out.push(seg('+'));
    out.push(...showMono(m));
  });
  return merge(out);
};
const SUP = { 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹', '−': '⁻', x: 'ˣ', '+': '⁺', '(': '⁽', ')': '⁾', '/': 'ᐟ', '′': '′' };
export const segText = segs => flat(segs).map(g => g.up === 0 ? g.s
  : g.up === 1 && [...g.s].every(ch => SUP[ch]) ? [...g.s].map(ch => SUP[ch]).join('') : `^(${g.s})`).join('');
export const str = e => segText(show(e));
// length in characters, used for the size of the boxes
// (a fraction is set in smaller type, and is as long as its longer part)
export const segLen = segs => segs.reduce((n, g) => n + (g.frac ? 8 / 11 * Math.max(segLen(g.frac.num), segLen(g.frac.den)) : 0) + [...g.s ?? ''].reduce((k, ch) => k + (ch === '\u2009' ? 0.3 : 1), 0) * (g.up ? 0.6 : 1), 0);
