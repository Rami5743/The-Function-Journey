import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../js/expr.js';
import { formula as F, number as N, applyOperator, satisfies, applyToNumber, parse, showSource } from '../js/ops.js';

const eq = (a, b) => assert.ok(E.isZero(E.sub(a, b)), `${E.str(a)} != ${E.str(b)}`);
const app = (op, f) => { const r = applyOperator(op, F(f)); assert.ok(r.ok, `${op} on ${f}`); return E.str(r.f); };
const dies = (op, f) => assert.equal(applyOperator(op, F(f)).dead, true, `${op} on ${f}`);

test('printing', () => {
  for (const [s, p] of [['x^2-1', 'x²−1'], ['2-x^2', '2−x²'], ['x/2+3', 'x/2+3'], ['-x', '−x'], ['3*x^2/4', '3x²/4'], ['sin(x)', 'sin\u2009x'],
    ['sin(2x)^2', 'sin²(2x)'], ['exp(-x)', 'e⁻ˣ'], ['2^x', '2ˣ'], ['1/(x^2+1)', '1/(x²+1)'], ['sqrt(2)', '√2'], ['pi/2', 'π/2'], ['2sqrt(3)/3', '2√3/3'],
    ['x*cos(x)', 'x\u2009cos\u2009x'], ['1/e', '1/e'], ['1/pi', '1/π'], ['|x-1|', '|x−1|'], ['0', '0'], ['x+1', 'x+1'], ['(x+1)^2', 'x²+2x+1'], ['x*exp(x)', 'xeˣ']]) assert.equal(E.str(F(s)), p);
});
test('exact values', () => {
  for (const [a, b] of [['sin(pi)', '0'], ['sin(pi/6)', '1/2'], ['cos(pi/3)', '1/2'], ['cos(2pi)', '1'], ['sin(-pi/2)', '-1'], ['cos(3pi/4)', '-sqrt(2)/2'], ['sin(7pi/6)', '-1/2'],
    ['sqrt(8)', '2sqrt(2)'], ['sqrt(2)^2', '2'], ['ln(e^2)', '2'], ['exp(ln(3))', '3'], ['ln(6)-ln(2)-ln(3)', '0'], ['sqrt(12)*sqrt(3)', '6'], ['1/sqrt(2)', 'sqrt(2)/2'],
    ['(sqrt(2)+1)*(sqrt(2)-1)', '1'], ['1/(sqrt(2)+1)', 'sqrt(2)-1'], ['4^(1/2)', '2'], ['0.5', '1/2'], ['sin(1)^2+cos(1)^2', '1'], ['sin(pi/12)', '(sqrt(6)-sqrt(2))/4']]) eq(N(a), N(b));
  assert.equal(E.isZero(N('1/1000000000000000000000')), false);
  assert.equal(E.isZero(N('sin(1)')), false);
});
test('identities', () => {
  for (const [a, b] of [['sin(x)^2+cos(x)^2', '1'], ['exp(x)*exp(-x)', '1'], ['sqrt(x^2)', '|x|'], ['|x|^2', 'x^2'], ['sin(x+pi)', '-sin(x)'], ['cos(-x)', 'cos(x)'], ['ln(exp(x))', 'x'], ['|x^3|', 'x^2*|x|'], ['|-x|', '|x|'], ['|x^2-2x+1|', '(x-1)^2'], ['sqrt((x-1)^2)', '|x-1|'], ['sin(2x)', '2*sin(x)*cos(x)']]) eq(F(a), F(b));
});
const SAMPLES = ['x', 'x^2-3x+1', 'sin(x)', 'cos(2x+1)', 'exp(-x^2)', 'x*exp(x)', '1/(x^2+1)', 'ln(x^2+1)', 'sqrt(x^2+1)', 'x*|x|', 'sin(x)^2*x', '2^x', 'cos(sin(x))', 'exp(sin(x))/(2+cos(x))', 'x^5/5', '|x|^3'];
test('substitution agrees with numbers', () => {
  for (const s of SAMPLES) for (const g of ['x+1', '-x', '2x', 'sin(x)', 'x^2']) {
    const f = F(s), u = F(g), h = E.subst(f, u);
    for (const p of [-1.3, 0.4, 2.2]) { const a = E.evalNum(h, p), b = E.evalNum(f, E.evalNum(u, p)); assert.ok(Math.abs(a - b) < 1e-8 * (1 + Math.abs(b)), `${s} o ${g} at ${p}: ${a} ${b}`); }
  }
});
test('derivatives agree with finite differences', () => {
  for (const s of SAMPLES) { const f = F(s), d = E.diff(f); for (const p of [-1.3, 0.4, 1.7]) { const h = 1e-5, n = (E.evalNum(f, p + h) - E.evalNum(f, p - h)) / 2 / h; assert.ok(Math.abs(n - E.evalNum(d, p)) < 1e-4 * (1 + Math.abs(n)), `${s} at ${p}: ${n} vs ${E.str(d)}`); } }
});
test('integrals differentiate back', () => {
  for (const s of ['x', '3', 'x^3-2x', 'sin(x)', 'cos(2x)', 'exp(x)', 'x*exp(-x)', 'x^2*sin(x)', 'sin(x)^2', '|x|', '2^x']) { const f = F(s), g = E.integral0(f); eq(E.diff(g), f); assert.equal(E.str(E.subst(g, E.ZERO)), '0'); }
});
test('operators', () => {
  assert.equal(app("f'", 'x^2'), '2x');
  assert.equal(app('f(f(x))', 'x-1'), 'x−2');
  assert.equal(app('f(x+1)', 'x^2'), 'x²+2x+1');
  assert.equal(app('sqrt(f)', 'x^2'), '|x|');
  assert.equal(app('inv(f)', '2x+6'), 'x/2−3');
  assert.equal(app('int(f)', '2x'), 'x²');
  assert.equal(app('1/f', '1/(x^2+1)'), 'x²+1');
  assert.equal(app('ln(f)', 'exp(x)'), 'x');
  assert.equal(app("f-f'", 'exp(x)'), '0');
  assert.equal(app('f(0)', 'cos(x)'), '1');
  assert.equal(app("f''", 'sin(x)'), '−sin\u2009x');
  assert.equal(app("f'", 'x*|x|'), '2|x|');
});
test('operators die where they are undefined', () => {
  dies('1/f', 'x'); dies('1/f', 'x^2'); dies('1/f', 'sin(x)+1'); dies('1/f', '(x-sqrt(2))^2'); dies('ln(f)', 'x'); dies('ln(f)', 'x^2'); dies('sqrt(f)', 'x'); dies('sqrt(f)', 'x^2-1/100');
  dies("f'", '|x|'); dies("f'", '|x^2-1|'); dies('inv(f)', 'x^2'); dies('inv(f)', 'exp(x)'); dies('inv(f)', '3'); dies('inv(f)', 'sin(x)'); dies('f/f', 'x'); dies("f'", 'sqrt(|x|)');
  assert.ok(applyOperator('sqrt(f)', F('x^2-2x+1')).ok); assert.ok(applyOperator('1/f', F('exp(-x^2)')).ok); assert.ok(applyOperator('ln(f)', F('x^2-x+1')).ok);
  assert.throws(() => F('1/x')); assert.throws(() => F('sqrt(x)')); assert.throws(() => N('x')); assert.throws(() => parse('x+'));
});
test('conditions', () => {
  const yes = [['f(0)=1', 'cos(x)'], ['f>=0', 'x^2'], ['f>0', 'exp(x)'], ["f'=f", 'exp(x)'], ['f(-x)=f(x)', 'x^2'], ['f(-x)=-f(x)', 'sin(x)'], ['f(x+pi)=f(x)', 'sin(x)^2'], ["f''=-f", 'sin(x)'], ['f(f(x))=x', '1-x'], ["f'>0", 'x^3+x'], ['f<=1', 'sin(x)'], ['f(1)>2', 'x+2']];
  const no = [['f(0)=1', 'x'], ['f>0', 'x^2'], ["f'=f", 'x'], ['f(-x)=f(x)', 'x'], ['f(x+pi)=f(x)', 'sin(x)'], ["f'=0", '|x|'], ['f>=0', 'x^2-1'], ["f'>0", 'x^3'], ['f<1', 'sin(x)']];
  for (const [c, f] of yes) assert.equal(satisfies(c, F(f)), true, `${c} for ${f}`);
  for (const [c, f] of no) assert.equal(satisfies(c, F(f)), false, `${c} for ${f}`);
});
test('numbers', () => {
  const ap = (f, v) => E.str(applyToNumber(F(f), N(v)));
  assert.equal(ap('2-x^2', 'sqrt(2)'), '0'); assert.equal(ap('sin(x)', 'pi'), '0'); assert.equal(ap('exp(x)', 'ln(3)'), '3'); assert.equal(ap('cos(x)', 'pi/2'), '0'); assert.equal(ap('x^2-x-1', '(1+sqrt(5))/2'), '0'); assert.equal(ap('|x-1|', '-2'), '3');
});
test('display of sources', () => assert.deepEqual(['f(x+1)', "f'", 'inv(f)', 'exp(f)', 'f>=0', 'sqrt(f)', 'f^2'].map(s => E.segText(showSource(s))), ['f(x+1)', 'f′', 'f⁻¹', 'e^(f)', 'f ≥ 0', '√f', 'f²']));
test('fractions with a bar, and the same in one line', () => {
  const bars = segs => segs.filter(g => g.frac).map(g => [E.segText(g.frac.num), E.segText(g.frac.den)]), source = s => bars(showSource(s)), value = s => bars(E.show(F(s)));
  assert.deepEqual(source('(f-f(-x))/2'), [['f−f(−x)', '2']]); assert.deepEqual(source("f'/f"), [['f′', 'f']]); assert.deepEqual(source('f(x+pi/2)'), [['π', '2']]); assert.deepEqual(source('1/(f+1)'), [['1', 'f+1']]);
  assert.deepEqual(source("f(0)+x*f'(0)+x^2*f''(0)/2"), [['x²⋅f′′(0)', '2']]); assert.deepEqual(source('f(1)=-7/2'), [['7', '2']]); assert.deepEqual(source('exp(f/2)'), []); // no bar in an exponent
  assert.deepEqual(value('x/2-3'), [['x', '2']]); assert.deepEqual(value('1/(x^2+1)'), [['1', 'x²+1']]); assert.deepEqual(value('3x^2/4+1/2'), [['3x²', '4'], ['1', '2']]); assert.deepEqual(value('exp(x/2)'), []);
  for (const [s, t] of [['(f-f(-x))/2', '(f−f(−x))/2'], ['1/(f+1)', '1/(f+1)'], ['f/2', 'f/2']]) assert.equal(E.segText(showSource(s)), t);
  assert.equal(E.str(F('1/(x^2+1)')), '1/(x²+1)'); assert.ok(E.segLen(E.show(F('1/(x^2+1)'))) < 3); assert.equal(E.isTall(E.show(F('x^2'))), false);
});
test('a power of x+a, from the third on, is not expanded', () => {
  for (const [s, p] of [['x^3+6x^2+12x+8', '(x+2)³'], ['x^3-3x^2+3x-1', '(x−1)³'], ['-(x+1)^4', '−(x+1)⁴'], ['2(x-1)^3', '2(x−1)³'], ['(x+1)^3/3', '(x+1)³/3'], ['(2x+1)^3', '8(x+1/2)³'], ['x^2-2x+1', 'x²−2x+1'], ['x^3', 'x³'], ['x^3+6x^2+12x+7', 'x³+6x²+12x+7'], ['(x+1)^3+x', 'x³+3x²+4x+1']]) assert.equal(E.str(F(s)), p);
});
test('powers in an exponent, on the page as well', async () => {
  const { html } = await import('../js/typeset.js'), text = s => html(E.show(F(s))).replace(/<\/?i>/g, '');
  assert.equal(text('exp(x^2)'), 'e<sup>x<sup>2</sup></sup>'); assert.equal(text('exp(x^2-2x+1)'), 'e<sup>(x−1)<sup>2</sup></sup>'); assert.equal(text('x^2-2x+1'), 'x<sup>2</sup>−2x+1');
  assert.equal(text('exp(x^2+x)-1'), 'e<sup>x<sup>2</sup>+x</sup>−1'); assert.equal(text('x/2+1'), '<span class="frac"><span>x</span><span>2</span></span>+1');
});
