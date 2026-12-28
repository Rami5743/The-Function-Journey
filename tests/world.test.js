import test from 'node:test';
import assert from 'node:assert/strict';
import { World, CELL, COOLDOWN, overlap } from '../js/world.js';
import { play } from '../js/bot.js';
import * as E from '../js/expr.js';

const W = (map, objs = {}, f = 'x-1', energy = 3, seed) => new World({ id: 't', map, objs, f, energy }, seed);
const run = (w, secs, dir = null) => { const ev = []; for (let i = 0; i < secs * 60; i++) { w.step(dir); ev.push(...w.takeEvents()); } return ev; };
const col = o => (o.x + o.w / 2) / CELL;

test('walls stop the function, floor does not', () => {
  const w = W(['######', '#P...#', '######']);
  run(w, 3, 'right'); assert.ok(Math.abs(w.player.x + w.player.w - 5 * CELL) < 1.01);
  run(w, 1, 'up'); assert.ok(w.player.y >= CELL);
  run(w, 3, 'left'); assert.ok(Math.abs(w.player.x - CELL) < 1.01);
});
test('number: value, energy, cooldown, death', () => {
  const w = W(['#####', '#P2.#', '#####'], { 2: { t: 'number', v: '2' } });
  w.step(); let n = w.objects.find(o => o.type === 'number');
  assert.equal(E.str(n.value), '1'); assert.equal(w.player.energy, 2); assert.ok(w.player.cool < 0.1);
  run(w, COOLDOWN - 0.2); assert.equal(E.str(n.value), '1');
  const ev = run(w, 0.4); assert.ok(n.dead); assert.ok(ev.some(e => e.type === 'kill'));
  assert.equal(w.player.energy, 1);
  run(w, 2, 'right'); assert.ok(col(w.player) > 3); // the place is free now
});
test('no energy, no interaction', () => { const w = W(['####', '#P1#', '####'], { 1: { t: 'number', v: '1' } }, 'x-1', 0); run(w, 5); assert.equal(w.acts, 0); });
test('an object two cells away is outside the radius', () => { const w = W(['######', '#P.1.#', '######'], { 1: { t: 'number', v: '1' } }, 'x'); run(w, 1); assert.equal(w.acts, 0); });
test('operator changes f, spends its own energy, f=0 is death', () => {
  const w = W(['#####', '#PD.#', '#####'], { D: { t: 'operator', op: "f'", energy: 5 } }, 'x^2', 3);
  w.step(); assert.equal(E.str(w.player.f), '2x'); assert.equal(w.player.energy, 3); assert.equal(w.objects.find(o => o.type === 'operator').energy, 4);
  run(w, COOLDOWN + 0.1); assert.equal(E.str(w.player.f), '2'); assert.equal(w.status, 'playing');
  const ev = run(w, COOLDOWN + 0.1); assert.equal(w.status, 'lost'); assert.ok(ev.some(e => e.type === 'lost'));
});
test('operator dies when undefined, f unchanged', () => { const w = W(['#####', '#PD.#', '#####'], { D: { t: 'operator', op: '1/f' } }, 'x'); w.step(); assert.ok(!w.objects.some(o => o.type === 'operator')); assert.equal(E.str(w.player.f), 'x'); });
test('exhausted operator does nothing', () => { const w = W(['#####', '#PD.#', '#####'], { D: { t: 'operator', op: "f'" } }, 'x^3'); run(w, 10); assert.equal(E.str(w.player.f), '3x²'); });
test('bank', () => { const w = W(['#####', '#PB.#', '#####'], { B: { t: 'bank', value: 2 } }); w.step(); assert.equal(w.player.energy, 5); assert.equal(w.objects.some(o => o.type === 'bank'), false); });
test('gate opens only for its condition, and only for the function', () => {
  const g = { g: { t: 'gate', cond: 'f(0)=1' } };
  let w = W(['######', '#Pg..#', '######'], g, 'x'); run(w, 2, 'right'); assert.ok(col(w.player) < 2);
  w = W(['######', '#Pg..#', '######'], g, 'x+1'); run(w, 2, 'right'); assert.ok(col(w.player) > 3);
  w = W(['#######', '#Pg.n.#', '#######'], { ...g, n: { t: 'number', v: '5', mode: 'chase' } }, 'x+1', 0); run(w, 10); assert.ok(col(w.objects.find(o => o.type === 'number')) > 3);
});
test('one-direction path', () => {
  let w = W(['######', '#P>..#', '######']); run(w, 2, 'right'); assert.ok(col(w.player) > 4); run(w, 2, 'left'); assert.ok(col(w.player) > 3);
  w = W(['######', '#P<..#', '######']); run(w, 2, 'right'); assert.ok(col(w.player) < 2);
  w = W(['#####', '#.P.#', '##>##', '#...#', '#####']); run(w, 1, 'down'); assert.ok(w.player.y < 2 * CELL);
  w = W(['######', '#P>..#', '######']); run(w, 0.05, 'right'); run(w, 0.5, 'left'); assert.ok(col(w.player) < 1.6);
});
test('random and chasing movers never enter anything', () => {
  const w = W(['##########', '#P..#....#', '#...#.a..#', '#......b.#', '#..c.....#', '##########'], { a: { t: 'number', v: '3', mode: 'random', speed: 90 }, b: { t: 'number', v: '4', mode: 'chase', speed: 90 }, c: { t: 'operator', op: 'f+1', mode: 'random' } }, 'x-1', 0, 7);
  const a = w.objects.find(o => o.mode === 'random'), x0 = a.x + a.y;
  for (let i = 0; i < 3000; i++) { w.step(); if (i % 5 === 0) for (const p of w.objects) for (const q of [...w.objects, ...w.walls]) if (p !== q && p.target) assert.ok(!overlap(p, q), `${p.type} in ${q.type}`); }
  assert.notEqual(a.x + a.y, x0);
  const b = w.objects.find(o => o.mode === 'chase'); assert.ok(w.near(b) <= 1);
});
test('a long formula waits for room and does not fit a narrow corridor', () => {
  let w = W(['#####', '#PDD#', '#####'], { D: { t: 'operator', op: 'f(x+1)' } }, 'x^3'); run(w, 2);
  for (const o of [...w.objects, ...w.walls]) if (o !== w.player) assert.ok(!overlap(o, w.player)); assert.ok(w.player.w < w.player.target);
  w = W(['#####', '#.P.#', '##.##', '#...#', '#####'], {}, 'x^2+5x'); run(w, 2, 'down'); assert.ok(w.player.y < 2 * CELL);
  w = W(['#####', '#.P.#', '##.##', '#...#', '#####'], {}, 'x-2'); run(w, 2, 'down'); assert.ok(w.player.y > 2.5 * CELL);
});
test('sliding round a corner', () => { const w = W(['#####', '#P..#', '##.##', '#...#', '#####'], {}, 'x'); run(w, 0.18, 'right'); run(w, 1.5, 'down'); assert.ok(w.player.y > 2.5 * CELL); });
test('exit and determinism', () => {
  const L = { id: 't', map: ['#######', '#P..n.#', '#.#.#X#', '#.....#', '#######'], objs: { n: { t: 'number', v: '7', mode: 'random' } }, f: 'x', energy: 0, solution: '3,3 5,3 5,2' };
  const [a, b] = [1, 1].map(() => { const w = new World(L, 5); const r = play(w); return JSON.stringify([r.status, r.time, w.objects.map(o => [o.x, o.y])]); });
  assert.equal(a, b); assert.match(a, /won/);
});
test('patrol goes back and forth', () => {
  const w = W(['########', '#......#', '#..a...#', '#......#', '#......#', '#P.....#', '########'], { a: { t: 'operator', op: '0*f', energy: Infinity, mode: 'patrol', dir: 'right', speed: 100 } }, 'x');
  const a = w.objects.find(o => o.op); let lo = 99, hi = 0; for (let i = 0; i < 900; i++) { w.step(); lo = Math.min(lo, col(a)); hi = Math.max(hi, col(a)); } assert.ok(lo < 1.6 && hi > 6.4); assert.equal(w.status, 'playing');
});
test('hunter finds its way round walls, sleeps out of range, returns home', () => {
  const map = ['############', '#P..#......#', '#...#......#', '#...####...#', '#..........#', '#.........h#', '############'];
  const h = range => ({ h: { t: 'operator', op: '0*f', energy: Infinity, mode: 'hunt', speed: 150, range } });
  let w = W(map, h(30), 'x'); run(w, 8); assert.equal(w.status, 'lost');
  w = W(map, h(5), 'x'); run(w, 8); assert.equal(w.status, 'playing'); const o = w.objects.find(k => k.op); assert.ok(col(o) > 10);
  o.x -= 4 * CELL; run(w, 3); assert.ok(col(o) > 10);
});
test('endless energy and a short cooldown', () => { const w = W(['#####', '#PD.#', '#####'], { D: { t: 'operator', op: 'f-1', energy: Infinity, wait: 0.5 } }, 'x'); run(w, 2.1); assert.equal(E.str(w.player.f), 'x−5'); });
test('a clone is independent and has the same future', () => {
  const w = W(['########', '#P...a.#', '#......#', '########'], { a: { t: 'number', v: '5', mode: 'random' } }, 'x', 0, 3); run(w, 1); const c = w.clone(); run(c, 2, 'right'); const x = w.player.x; run(w, 2, 'right'); assert.notEqual(x, w.player.x); assert.equal(c.player.x, w.player.x); assert.equal(c.objects.at(-1).y, w.objects.at(-1).y);
});
test('fixed route', () => {
  const w = W(['########', '#a.....#', '#.####.#', '#......#', '########', '#P.....#', '########'], { a: { t: 'operator', op: '0*f', energy: Infinity, mode: 'route', route: [[6, 1], [6, 3], [1, 3], [1, 1]], speed: 240 } }, 'x');
  const a = w.objects.find(o => o.op), corners = new Set(); w.player.x += 200; w.player.y += 0;
  for (let i = 0; i < 700; i++) { w.step(); corners.add(Math.floor(col(a)) + ',' + Math.floor((a.y + 18) / CELL)); if (w.status !== 'playing') break; }
  assert.ok(['1,1', '6,1', '6,3', '1,3'].filter(c => corners.has(c)).length >= 3, [...corners].join(' '));
});
test('a wide hunter finds its way beside walls', () => {
  const w = W(['################', '#P.............#', '#..............#', '#..............#', '#...####.####..#', '#...####.####..#', '#..............#', '#..............#', '#............h.#', '################'], { h: { t: 'operator', op: '(f-f(-x))/2', energy: Infinity, mode: 'hunt', speed: 140, wide: true } }, 'x^2', 0);
  const h = w.objects.find(o => o.op); assert.ok(h.w > CELL); run(w, 9); assert.equal(w.status, 'lost');
});
test('a box with a fraction is taller, still passes a corridor one cell high, and shrinks back', () => {
  const w = W(['########', '#PH....#', '#.######', '#......#', '########'], { H: { t: 'operator', op: 'f/2' } }, 'x'); w.step(); assert.equal(E.str(w.player.f), 'x/2'); run(w, 0.5); assert.equal(w.player.h, 46);
  const v = W(['########', '#P.....#', '########'], {}, 'x/2'); run(v, 3, 'right'); assert.ok(col(v.player) > 6); assert.equal(v.player.h, 46);
  const u = W(['########', '#P.....#', '#.######', '#......#', '########'], {}, 'x/2'); run(u, 1, 'down'); run(u, 0.3, 'up'); run(u, 1, 'down'); run(u, 2, 'right'); assert.ok(col(u.player) > 5 && u.player.y > 3 * CELL - 1);
  const s = W(['######', '#PD..#', '######'], { D: { t: 'operator', op: "f'" } }, 'x^2/2'); assert.equal(s.player.h, 46); run(s, 1); assert.equal(E.str(s.player.f), 'x'); assert.equal(s.player.h, 36);
});
test('a wide hunter close to a pillar is not held by a fraction of a pixel', () => {
  const w = W(['##########', '#P.......#', '#........#', '#...###..#', '#...###..#', '#........#', '#......h.#', '##########'], { h: { t: 'operator', op: 'f(f(x))', energy: Infinity, mode: 'hunt', speed: 128 } }, 'x-1', 0), h = w.objects.find(o => o.op);
  assert.ok(h.w > CELL); h.x = 7 * CELL - 1e-13; h.y = 5 * CELL + 6; w.player.x = 8 * CELL; w.player.y = CELL + 6; run(w, 4); assert.ok(E.str(w.player.f) !== 'x−1');
});
