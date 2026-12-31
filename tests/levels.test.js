import test from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS as TRAINING, needs, versions, versionFor } from '../js/levels.js';
import { CHALLENGE } from '../js/challenge.js';
import { World, CELL, BOX, overlap, widthOf } from '../js/world.js';
import { play, replay, solver } from '../js/bot.js';
import { applyOperator, applyToNumber, formula, number, satisfies } from '../js/ops.js';
import * as E from '../js/expr.js';

const LEVELS = [...TRAINING, ...CHALLENGE];
const seedOf = i => 100 + i;
LEVELS.forEach((base, i) => versions(base).forEach(L => {
  const name = `${i + 1} ${L.id}${L.without ? ' without ' + L.without.join(' and ') : ''}`;
  test(`${name}: map`, () => {
    assert.ok(L.map.every(r => r.length === L.map[0].length), 'rows of equal length: ' + L.map.map(r => r.length));
    const w = new World(L);
    assert.equal(w.objects.filter(o => o.type === 'exit').length, 1);
    for (const p of w.objects) for (const q of [...w.objects, ...w.walls]) if (p !== q && p.target) assert.ok(!overlap(p, q), `${p.type} overlaps ${q.type}`);
    for (const s of Object.keys(L.objs ?? {})) assert.ok(L.map.some(r => r.includes(s)), `unused symbol ${s}`);
    for (const k of ['name', 'hint']) for (const l of ['he', 'en']) assert.ok(L[k][l]);
    if (L.more) assert.ok(L.more.he && L.more.en && !/[a-zA-Z]/.test(L.more.he) && !/[֐-׿]/.test(L.more.en));
    assert.ok(!/[a-zA-Z]/.test(L.name.he + L.hint.he) && !/[֐-׿]/.test(L.name.en + L.hint.en));
  });
  test(`${name}: the exit is closed at first`, () => {
    const w = new World(L), solid = [...w.walls, ...w.objects].filter(o => !o.type || (o.type === 'gate' && !o.open) || (['number', 'operator'].includes(o.type) && o.mode === 'still'));
    const free = (c, r) => !solid.some(o => overlap(o, { x: c * CELL + (CELL - BOX) / 2, y: r * CELL + (CELL - BOX) / 2, w: BOX, h: BOX }));
    const start = [Math.floor((w.player.x + w.player.w / 2) / CELL), Math.floor(w.player.y / CELL)], seen = new Set([start + '']), q = [start];
    while (q.length) { const [c, r] = q.pop(); assert.notEqual(L.map[r]?.[c], 'X'); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = [c + a, r + b]; if (!L.map[k[1]]?.[k[0]] || seen.has(k + '') || !free(...k)) continue; seen.add(k + ''); q.push(k); } }
  });
  test(`${name}: the recorded solution wins`, () => {
    const r = L.record ? replay(new World(L, seedOf(i))) : play(new World(L, seedOf(i)), 90); // the seed of the demonstration in the game
    assert.equal(r.status, 'won', `stopped at step ${r.step} (${r.steps?.[r.step]}) after ${r.time.toFixed(1)}s, ${r.acts} interactions`);
    assert.ok(r.acts <= L.par.acts, `interactions ${r.acts}, par ${L.par.acts}`);
    assert.ok(r.time <= L.par.time * 0.95, `time ${r.time.toFixed(1)}, par ${L.par.time}`);
    if (process.env.TIMES) console.log(L.id, r.time.toFixed(1), L.par.time);
  });
  test(`${name}: every operator can be computed on every reachable formula`, { skip: L.id === 'workshop' && 'its rooms matter, see below' }, () => {
    const w = new World(L), ops = w.objects.filter(o => o.type === 'operator').map(o => ({ op: o.op, n: Math.min(o.energy, 4) }));
    const seen = new Set(), q = [[w.player.f, ops.map(o => o.n)]];
    while (q.length && seen.size < 400) {
      const [f, left] = q.shift(), k = E.key(f) + '|' + left;
      if (seen.has(k)) continue; seen.add(k);
      ops.forEach((o, j) => {
        if (!left[j]) return;
        const r = applyOperator(o.op, f);
        assert.ok(r.ok || r.dead, `${o.op} on ${E.str(f)}: ${r.why}`);
        if (r.ok && !E.isZero(r.f)) q.push([r.f, left.map((n, m) => m === j ? n - 1 : n)]);
        else if (r.dead) q.push([f, left.map((n, m) => m === j ? 0 : n)]);
      });
    }
  });
}));
test('no monster on a fixed route gets stuck', () => {
  for (const base of CHALLENGE) for (const L of versions(base)) {
    const w = new World(L), on = w.objects.filter(o => o.mode === 'route' && o.energy === Infinity); if (!on.length) continue;
    for (const o of [...w.objects]) if (!on.includes(o) && o.mode && o.mode !== 'still') w.remove(o);
    w.interact = () => {}; w.player.x = w.player.y = -1e5;
    const way = new Map(on.map(o => [o, 0]));
    for (let i = 0; i < 1200; i++) { const at = on.map(o => [o.x, o.y]); w.step(); on.forEach((o, k) => way.set(o, way.get(o) + Math.abs(o.x - at[k][0]) + Math.abs(o.y - at[k][1]))); }
    for (const [o, d] of way) assert.ok(d > o.speed * 20 * 0.6, `${L.id} ${o.sym} (${o.op}): ${d.toFixed(0)} of ${o.speed * 20}`);
  }
});
test('a wide monster on patrol goes as far as a narrow one', () => { // except in metronome, which is timed to the short way
  for (const base of CHALLENGE.filter(l => l.id !== 'metronome')) for (const L of versions(base)) {
    const reach = slim => { // how far each one gets, in 40 seconds, with nobody else about
      const w = new World(L), on = w.objects.filter(o => o.mode === 'patrol' && o.energy === Infinity), far = new Map();
      for (const o of [...w.objects]) if (!on.includes(o) && o.mode && o.mode !== 'still') w.remove(o);
      w.interact = () => {}; w.player.x = w.player.y = -1e5;
      for (const o of on) { if (slim && o.w > 44) { o.x += (o.w - 44) / 2; o.w = o.target = 44; } far.set(o.sym, { lo: Infinity, hi: -Infinity, op: o.op }); }
      if (on.length) for (let i = 0; i < 2400; i++) { w.step(); for (const o of on) { const r = far.get(o.sym), at = o.x + o.w / 2 + o.y + o.h / 2; r.lo = Math.min(r.lo, at); r.hi = Math.max(r.hi, at); } }
      return far;
    };
    const wide = reach(false), slim = reach(true);
    for (const [s, r] of wide) assert.ok(r.hi - r.lo > slim.get(s).hi - slim.get(s).lo - 1.5 * CELL, `${L.id} ${s} (${r.op}): ${((r.hi - r.lo) / CELL).toFixed(1)} cells of ${((slim.get(s).hi - slim.get(s).lo) / CELL).toFixed(1)}`);
  }
});
test('level names are distinct', () => assert.equal(new Set(LEVELS.map(l => l.id)).size, LEVELS.length));
CHALLENGE.forEach(L => test(`${L.id}: much larger than the screen, safe at the start`, () => {
  assert.ok(L.map[0].length >= 48 && L.map.length >= 26);
  const w = new World(L); for (let i = 0; i < 120; i++) w.step(); assert.equal(w.status, 'playing'); // two seconds to look around
  for (const o of w.objects) for (const [c, r] of o.route ?? []) assert.notEqual(L.map[r][c], '#', 'a corner of a route in a wall');
}));
test('the monsters of the challenging levels can be computed forever', () => {
  for (const L of CHALLENGE) for (const o of Object.values(L.objs)) if (o.energy === Infinity) { let f = new World(L).player.f; for (let k = 0; k < 40; k++) { const r = applyOperator(o.op, f); assert.ok(r.ok || r.dead, o.op); if (!r.ok || E.isZero(r.f)) break; f = r.f; } }
});
versions(CHALLENGE.find(l => l.id === 'workshop')).forEach((L, n) => test(`workshop, version ${n}: exactly one shortest solution, of seven steps`, () => {
  const room = ['isc', 'qzb', 'mD'], ops = [...room.join('')].map(k => ({ op: L.objs[k].op, z: room.findIndex(r => r.includes(k)) }));
  const doors = [L.objs.g.cond, L.objs.h.cond], v = number(L.objs.n.v); ops.push({ op: L.objs.d.op, z: 0 });
  let layer = [{ z: 0, f: formula(L.f), used: 0 }], wins = 0, depth = 0;
  for (; !wins; depth++) {
    const next = new Map();
    for (const s of layer) {
      const zones = [s.z]; // the rooms open to f, in both directions
      for (let z = s.z; z < 2 && satisfies(doors[z], s.f); z++) zones.push(z + 1);
      for (let z = s.z; z > 0 && satisfies(doors[z - 1], s.f); z--) zones.push(z - 1);
      for (const z of zones) {
        if (z === 2 && E.isZero(applyToNumber(s.f, v))) wins++;
        ops.forEach((o, i) => {
          if (o.z !== z || s.used >> i & 1) return;
          const r = applyOperator(o.op, s.f); assert.ok(r.ok || r.dead, `${o.op} on ${E.str(s.f)}`);
          if (r.ok && !E.isZero(r.f)) { const t = { z, f: r.f, used: s.used | 1 << i }, k = z + E.key(r.f) + '|' + t.used + '|' + (s.path ?? '') + i; t.path = (s.path ?? '') + i; next.set(k, t); }
        });
      }
    }
    if (wins) break; layer = [...next.values()];
  }
  assert.equal(depth, 7); assert.equal(wins, 1);
}));
test('phases: the odd part leaves odd functions alone and kills even ones', () => {
  const ops = Object.values(CHALLENGE.find(l => l.id === 'phases').objs).filter(o => o.op?.includes('f(-x)'));
  assert.equal(ops.length, 6);
  for (const o of ops) {
    for (const f of ['sin(x)', '-sin(x)']) assert.equal(E.str(applyOperator(o.op, formula(f)).f), E.str(formula(f)));
    for (const f of ['cos(x)', '-cos(x)']) assert.ok(E.isZero(applyOperator(o.op, formula(f)).f));
  }
});
test('phases: the wide monsters show their formula in full and keep moving', () => {
  const w = new World(CHALLENGE.find(l => l.id === 'phases')), wide = w.objects.filter(o => o.wide);
  for (const o of [...w.objects]) if (o.mode === 'hunt') w.remove(o);
  w.interact = () => {}; w.player.x = 33 * CELL; w.player.y = 16 * CELL; // out of the way of every route
  const seen = new Map(wide.map(o => [o, { lo: [o.x, o.y], hi: [o.x, o.y] }]));
  for (let i = 0; i < 40 * 60; i++) { w.step(); if (i > 20 * 60) for (const [o, r] of seen) { if (i === 20 * 60 + 1) { r.lo = [o.x, o.y]; r.hi = [o.x, o.y]; } [o.x, o.y].forEach((v, k) => { r.lo[k] = Math.min(r.lo[k], v); r.hi[k] = Math.max(r.hi[k], v); }); } }
  assert.equal(w.status, 'playing'); assert.equal(wide.length, 6);
  for (const [o, r] of seen) { assert.equal(o.w, widthOf(o.segs)); assert.ok(o.w < 80 && o.h > BOX && o.h < CELL); assert.ok(r.hi[1] - r.lo[1] > 6 * CELL, `stuck at ${o.x / CELL}, ${o.y / CELL}`); }
});
test('swarm: the last gate asks for two derivatives, and one more kills', () => {
  const L = CHALLENGE.find(l => l.id === 'swarm'), O = Object.values(L.objs), gate = O.find(o => o.t === 'gate').cond;
  const f = formula(L.f), one = applyOperator("f'", f).f, two = applyOperator("f'", one).f;
  assert.deepEqual([f, one, two].map(g => satisfies(gate, g)), [false, false, true]);
  assert.equal(E.str(applyOperator("f''", f).f), E.str(two));
  for (const op of ["f'", "f''"]) { assert.equal(O.filter(o => o.op === op).length, 1); assert.ok(E.isZero(applyOperator(op, two).f)); }
  assert.equal(O.find(o => o.op === "f'").mode, 'hunt');
  const door = number(O.find(o => o.t === 'number').v); // opens before the second derivative only
  assert.deepEqual([f, one, two].map(g => E.isZero(applyToNumber(g, door))), [true, true, false]);
});
test('coat: every way through takes all four coats, and ends as a constant hit once', () => {
  const L = CHALLENGE.find(l => l.id === 'coat'), O = Object.values(L.objs), doors = [number('-2'), number('1')], slim = f => widthOf(E.show(f)) <= CELL;
  assert.deepEqual(O.filter(o => o.t === 'number').map(o => o.v).sort(), ['-2', '1']); assert.equal(O.find(o => o.t === 'gate').cond, 'f<0');
  const coats = ['exp(x)*f', 'exp(-x)*f'], seen = new Set(), wins = [], q = [{ z: 0, f: formula(L.f), left: [1, 1, 1, 1], hits: 0 }]; // z: the row, and left: the coats of rows 0 and 1
  for (const op of coats) assert.deepEqual(O.filter(o => o.op === op).map(o => o.energy), [1, 1]);
  while (q.length) {
    const s = q.shift(), k = [s.z, E.key(s.f), s.left, s.open].join('|'); if (seen.has(k)) continue; seen.add(k);
    if (s.z === 2 && satisfies('f<0', s.f)) { wins.push(s); continue; }
    if (E.isZero(applyToNumber(s.f, doors[s.z] ?? formula('0'))) && s.z < 2) q.push({ ...s, open: Math.max(s.open ?? 0, s.z + 1) });
    if (s.z < 2 && s.open > s.z && slim(s.f)) q.push({ ...s, z: s.z + 1 });
    if (s.z > 0 && slim(s.f)) q.push({ ...s, z: s.z - 1 });
    if (s.hits < 8) for (const op of s.z ? ["f'", "f''"] : ["f'"]) { const { f } = applyOperator(op, s.f); if (!E.isZero(f)) q.push({ ...s, f, hits: s.hits + 1 }); }
    if (s.z < 2) coats.forEach((op, i) => { const j = s.z * 2 + i; if (s.left[j]) q.push({ ...s, f: applyOperator(op, s.f).f, left: s.left.map((n, m) => m === j ? 0 : n) }); });
  }
  assert.deepEqual(wins.map(w => [E.str(w.f), w.left.join('')]), [[E.str(formula('-1')), '0000']]);
});
test('factors: the gate 4 is a trap, one derivative at degree 5 opens 30, and only 30x^4 can be divided down to 1', () => {
  const L = CHALLENGE.find(l => l.id === 'factors'), w = new World(L), row = o => Math.floor(o.y / CELL / 9), gates = w.objects.filter(o => o.type === 'gate').map(o => o.cond);
  const ops = [0, 1, 2].map(j => [...new Set(w.objects.filter(o => o.type === 'operator' && o.op !== '0*f' && row(o) === j).map(o => o.op))].sort());
  assert.deepEqual(ops, [["f'", 'x*f'], ["f'", 'x*f'], ['int(f)', 'x*f']]); assert.deepEqual(gates, ['f(1)=4', 'f(1)=6', 'f(1)=30', 'f(1)=1']);
  const reach = (starts, j) => { // every formula up to degree 12, and the degrees at which f' or the integral hit
    const seen = new Map(), q = starts.map(f => ({ f: formula(f), n: +(/x\^(\d+)/.exec(f)?.[1] ?? (f.includes('x') ? 1 : 0)), hits: '' }));
    while (q.length) { const s = q.shift(), k = E.key(s.f) + s.hits; if (seen.has(k) || s.n > 12 || s.hits.length > 9) continue; seen.set(k, s); for (const op of ops[j]) { const { f } = applyOperator(op, s.f); if (!E.isZero(f)) q.push({ f, n: s.n + (op === "f'" ? -1 : 1), hits: s.hits + (op === 'x*f' || (op === "f'" && s.n === 1) ? '' : s.n + ' ') }); } }
    return [...seen.values()];
  };
  const pass = (starts, j, cond) => reach(starts, j).filter(s => satisfies(cond, s.f)), hits = l => [...new Set(l.map(s => s.hits))].sort();
  assert.deepEqual(hits(pass(['x'], 0, 'f(1)=6')), ['2 3 ', '3 2 ', '6 ']);
  const powers = c => Array.from({ length: 7 }, (_, n) => `${c}*x^${n}`.replace('*x^0', ''));
  assert.equal(pass(powers(4), 1, 'f(1)=30').length, 0);
  assert.deepEqual(hits(pass(powers(6), 1, 'f(1)=30')), ['5 ']);
  for (let n = 4; n <= 10; n++) assert.deepEqual(hits(pass([`30*x^${n}`], 2, 'f(1)=1')), n === 4 ? ['4 5 '] : []);
});
test('halving: only two hits before the shift, and two after it, lead to the last door', () => {
  const L = CHALLENGE.find(l => l.id === 'halving'), hit = f => applyOperator("x*f'", f).f, opens = (f, v) => !E.isZero(f) && E.isZero(applyToNumber(f, number(v))), found = [];
  let f = hit(formula(L.f)); assert.ok(opens(f, '8'));
  for (let before = 1; before < 7; before++, f = hit(f)) {
    let g = applyOperator('f(x+4)', f).f; assert.ok(opens(g, '-4'));
    for (let after = 0; after < 7 && !E.isZero(g); after++, g = hit(g)) if (opens(g, '-1')) found.push([before, after]);
  }
  assert.deepEqual(found, [[2, 2]]);
});
test('origami: each door fits its number of folds, and the openings hold back one fold more', () => {
  const L = CHALLENGE.find(l => l.id === 'origami'), folds = [formula(L.f)]; for (let n = 1; n < 5; n++) folds.push(applyOperator('|f|-2', folds.at(-1)).f);
  assert.deepEqual(['2', '4', '6'].map(v => folds.findIndex(f => E.isZero(applyToNumber(f, number(v))))), [1, 2, 3]);
  const w = folds.map(f => widthOf(E.show(f))); assert.ok(w[1] < 2 * CELL && w[2] > 2 * CELL && w[2] < 3 * CELL && w[3] > 3 * CELL);
});
// Every formula that hits in any order can make, at most max of them, with the word of the hits.
const words = (starts, ops, max) => {
  const seen = new Map(), q = starts.map(([f, w]) => [f, w, 0]);
  while (q.length) {
    const [f, w, n] = q.shift(), k = E.key(f); if (seen.has(k)) continue; seen.set(k, [f, w]);
    if (n < max) for (const c in ops) { const r = applyOperator(ops[c], f); if (r.ok && !E.isZero(r.f)) q.push([r.f, w + c, n + 1]); }
  }
  return [...seen.values()];
};
test('tangent: the nearer gate leads nowhere, and one word opens everything', () => {
  const T = "f(0)+x*f'(0)", S = 'f(x+1)', above = words([[formula('x^2'), '']], { S, T }, 7);
  const ends = gate => {
    const in2 = words(above.filter(([f]) => satisfies(gate, f)), { S, T }, 4), both = [...in2, ...in2.map(([f, w]) => [applyOperator('int(f)', f).f, w + 'I'])];
    return words(words(both, { S, T }, 5).filter(([f]) => satisfies("f'=15", f)), { S }, 5).filter(([f]) => satisfies('f(0)=27', f)).map(([, w]) => w);
  };
  assert.deepEqual(ends("f'=4"), []); assert.deepEqual(ends("f'=6"), ['SSSTISTS']);
});
test('remake: one order of the seven operators opens the door', () => {
  const L = CHALLENGE.find(l => l.id === 'remake'), ops = Object.values(L.objs).filter(o => o.t === 'operator').map(o => o.op), found = [], door = number(Object.values(L.objs).find(o => o.t === 'number').v);
  const go = (f, left, way) => {
    if (E.isZero(applyToNumber(f, door))) found.push(way);
    for (const op of left) { const r = applyOperator(op, f); if (r.ok && !E.isZero(r.f)) go(r.f, left.filter(o => o !== op), [...way, op]); }
  };
  go(formula(L.f), ops, []);
  assert.deepEqual(found, [['f(-x)', "f'", 'f-1', 'exp(f)', 'f^2', 'exp(x)*f', 'ln(f)']]);
});
test('quarterturn: eight faces, and beside both hunters two hits of -f fall between two inverses', () => {
  const L = CHALLENGE.find(l => l.id === 'quarterturn'), hunters = Object.values(L.objs).filter(o => o.mode === 'hunt'), start = formula(L.f), ring = [start];
  assert.deepEqual(hunters.map(o => o.op), ['-f', 'inv(f)']);
  for (let i = 0; i < 8; i++) ring.push(applyOperator(i % 2 ? '-f' : 'inv(f)', ring.at(-1)).f);
  assert.ok(E.same(ring[8], start)); assert.equal(new Set(ring.map(f => E.key(f))).size, 8);
  assert.deepEqual(ring.slice(0, 8).map(f => ['-1', '3', '1', '-3'].findIndex(r => E.isZero(applyToNumber(f, number(r))))), [0, 1, 1, 2, 2, 3, 3, 0]);
  assert.equal(ring.slice(0, 8).filter(f => satisfies('f=3x-3', f)).length, 1); // one face opens the gate
  const ticks = o => { let cool = 0, n = 0; while (cool < 1) { cool = Math.min(1, cool + 1 / 60 / o.wait); n++; } return n; };
  assert.equal(ticks(hunters[1]), 2 * ticks(hunters[0])); // two of -f between two inverses, for ever
});
test('spiral: three of the slow hits have to come before the first gate', () => {
  const D = "f'", A = "f+f'", one = words([[formula('sin(x)'), '']], { A, D }, 6).filter(([f]) => satisfies('f(pi/4)=0', f));
  const four = ([f, w]) => words(words([[f, w]], { D }, 3).map(([g, v]) => [applyOperator(A, g).f, v]), { D }, 3).some(([g]) => satisfies('f(0)=4', g));
  assert.deepEqual(one.filter(four).map(([, w]) => w.split('A').length - 1).filter((n, i, all) => all.indexOf(n) === i), [3]);
  assert.ok(one.some(([, w]) => w.split('A').length === 2)); // the tempting way through the first gate
});
test('layers: the near gate leads nowhere, and only one word passes the last gate', () => {
  const ops = { I: 'int(f)', P: 'f+1' }, ends = gate => words(words([[formula('2'), '']], ops, 5).filter(([f]) => satisfies(gate, f)), ops, 5).filter(([f]) => satisfies('f(1)=7/2', f));
  assert.deepEqual(ends("f'=2"), []);
  const open = ends("f'=3"); assert.ok(open.length > 3); assert.deepEqual(open.filter(([f]) => satisfies('f(-x)=f(x)', f)).map(([, w]) => w), ['PIIPP']);
});
test('pivot: only the door -6 leads on, and the last door opens', () => {
  const ops = { C: 'f(f(x))', V: 'inv(f)' }, root = (f, v) => E.isZero(applyToNumber(f, number(v))), plus = (l, op) => l.map(([f, w]) => [applyOperator(op, f).f, w + '+']);
  const start = words([[formula('2x-4'), '']], ops, 3), above = words([...start, ...plus(start, 'f+1')], ops, 3), ends = door => words(above.filter(([f]) => root(f, door)), ops, 3).filter(([f]) => root(f, '9/2'));
  assert.deepEqual(ends('-3'), []); assert.equal(ends('-6').length, 1);
  assert.ok(plus(ends('-6'), 'f+6').every(([f]) => root(f, '3')));
});
// The same with operators of one use besides, and the gates one after the other: gates is a list of conditions, zones the operators of each zone.
const through = (from, zones, gates) => zones.reduce((l, { ops, use = {}, max = 6 }, i) => {
  let all = l.map(([f, w]) => [f, w + '|', Object.keys(use).join('')]); const seen = new Set(), out = [];
  for (let n = 0; n <= max; n++) {
    const next = [];
    for (const [f, w, left] of all) {
      const k = E.key(f) + left; if (seen.has(k)) continue; seen.add(k); if (satisfies(gates[i], f)) out.push([f, w]);
      for (const c of [...Object.keys(ops), ...left]) { const r = applyOperator(ops[c] ?? use[c], f); if (r.ok && !E.isZero(r.f) && widthOf(E.show(r.f)) < 200) next.push([r.f, w + c, ops[c] ? left : left.replace(c, '')]); }
    }
    all = next;
  }
  return out;
}, [[formula(from), '']]);
test('notes: the gate opens for two sums, and only one of them leads on', () => {
  const zones = [{ ops: { D: "f'", G: "f+f'" }, max: 4 }, { ops: { D: "f'" }, use: { F: "f'-f" } }];
  assert.deepEqual(through('exp(x)+exp(2x)', zones.slice(0, 1), ['f(0)=5']).map(([, w]) => w), ['|G', '|DD']);
  assert.ok(through('exp(x)+exp(2x)', zones, ['f(0)=5', 'f(0)=12']).every(([, w]) => w.startsWith('|G')));
});
test('squares: from 9 no single square leads to 26, and from 10 one does', () => {
  const zones = [{ ops: { S: 'f(x+1)', E: '(f+f(-x))/2' } }, { ops: { S: 'f(x+1)' }, use: { E: '(f+f(-x))/2' }, max: 8 }];
  assert.deepEqual(['f=x^2+9', 'f=x^2+10'].map(g => through('x^2', zones, [g, 'f=x^2+26']).length > 0), [false, true]);
});
test('midpoint: the root 3 leads nowhere, and 7/2 does', () => {
  const zones = [0, 1].map(() => ({ ops: { X: 'x*f', D: "f'" }, use: { s: 'f(x-1)' }, max: 5 }));
  assert.deepEqual(['f(3)=0', 'f(7/2)=0'].map(g => through('x-12', zones, [g, 'f(11/4)=0']).length > 0), [false, true]);
});
test('glide: a mirror forgets everything at the first composition', () => {
  const hit = (f, ...ops) => ops.reduce((g, op) => applyOperator(op, g).f, formula(f));
  assert.ok(satisfies('f(-12)=0', hit('x+3', 'f(f(x))', 'f(f(x))'))); assert.ok(E.same(hit('-x-3', 'f(f(x))'), formula('x')));
  assert.ok(satisfies('f(0)=-12', hit('x+12', '-f')));
});
const opsOf = id => Object.values(CHALLENGE.find(l => l.id === id).objs).filter(o => o.t === 'operator').map(o => o.op);
test('crossterm: one order of the seven operators opens the door', () => {
  const found = [], go = (f, left, way) => {
    if (E.isZero(applyToNumber(f, number('3')))) found.push(way.length);
    for (const op of left) { const r = applyOperator(op, f); if (r.ok && !E.isZero(r.f)) go(r.f, left.filter(o => o !== op), [...way, op]); }
  };
  go(formula('x^2'), opsOf('crossterm'), []); assert.deepEqual(found, [7]);
});
test('drift: without a mean before the second gate there is no drift after it', () => {
  const zones = [{ ops: { I: 'int(f)', D: "f'" }, max: 3 }, { ops: { S: 'f(x+pi)', D: "f'" }, use: { I: 'int(f)' }, max: 4 }], ways = through('cos(x)', zones, ['f(0)=0', 'f(2pi)=2pi']).map(([, w]) => w);
  assert.ok(ways.length); assert.ok(ways.every(w => /^.II/.test(w)), ways.join());
});
test('exponent: of the ways to 7 only 4+3 gives the root -11/8', () => {
  const zones = [{ ops: { Q: 'f^2', M: 'exp(x)*f' } }, { ops: { S: 'f(x+1)' }, use: { L: "f'/f" }, max: 4 }];
  assert.ok(through('exp(x^2)', zones.slice(0, 1), ['f(1)=exp(7)']).length > 2);
  assert.ok(through('exp(x^2)', zones, ['f(1)=exp(7)', 'f(-11/8)=0']).every(([, w]) => w.startsWith('|QMQM')));
});
test('valley: the shapes that open two gates at once do not open the third', () => {
  const S = 'f(x-1)', M = 'f(|x|)', hit = (...ops) => ops.reduce((g, op) => applyOperator(op, g).f, formula('x')), open = f => ['f(2)=0', 'f(6)=0'].map(c => satisfies(c, f));
  assert.deepEqual([hit(S, S), hit(S, S, M), hit(S, S, M, S, S, S, S)].map(open), [[true, false], [true, false], [true, true]]);
});
test('origin: only a total shift of 3 leads through both gates to the last one', () => {
  const zones = [{ ops: { S: 'f(x+1)', I: 'int(f)' }, max: 5 }, { ops: { D: "f'", I: 'int(f)' }, use: { S: 'f(x+1)' }, max: 3 }, { ops: { D: "f'" }, max: 2 }], ways = through('2x', zones, ['f(-5)=0', 'f(-7)=0', 'f(0)=8']).map(([, w]) => w);
  assert.ok(ways.length); assert.ok(ways.every(w => w.startsWith('|SSIS')), ways.join());
});
test('vieta: behind the second gate only a double root is not negative', () => {
  const zones = [{ ops: { T: 'f+x', U: 'f+1' }, max: 7 }, { ops: { U: 'f+1' }, use: { T: 'f+x' } }], all = through('x^2', zones, ['f(-3)=0', 'f(-2)=0']).map(([f]) => f);
  assert.ok(all.length > 1); assert.deepEqual([...new Set(all.filter(f => satisfies('f>=0', f)).map(E.str))], [E.str(formula('x^2+4x+4'))]);
});
test('summit: with one factor x left, the square has to hit first', () => {
  const zones = [{ ops: { X: 'x*f', E: 'exp(-x)*f' }, max: 4 }, { ops: { Q: 'f^2' }, use: { X: 'x*f' }, max: 3 }];
  assert.deepEqual(through('x*exp(-x)', zones, ["f'(3/2)=0", "f'(7/4)=0"]).map(([, w]) => w.split('|')[2].slice(0, 2)), ['QX', 'QX']);
});
test('steering: only the line that goes down gets back to 3/2', () => {
  const zones = [{ ops: { U: 'f-1', N: '-f' } }, { ops: { U: 'f-1' }, use: { W: '2f' } }], ways = through('x', zones, ['f(3)=0', 'f(3/2)=0']).map(([, w]) => w.split('|')[1]);
  assert.ok(ways.length); assert.ok(ways.every(w => w.split('N').length % 2 === 0), ways.join());
});
test('echo: one order of the seven operators opens the door', () => {
  const found = [], go = (f, left, way) => {
    if (E.isZero(applyToNumber(f, number('4')))) found.push(way.length);
    for (const op of left) { const r = applyOperator(op, f); if (r.ok && !E.isZero(r.f)) go(r.f, left.filter(o => o !== op), [...way, op]); }
  };
  go(formula('x+1'), opsOf('echo'), []); assert.deepEqual(found, [7]);
});
test('halves: an absolute value alone does not get to a quarter of the period', () => {
  const zones = [{ ops: { A: '|f|', W: 'f(2x)' }, max: 3 }, { ops: { D: "f'" }, use: { A: '|f|' }, max: 3 }], ways = through('sin(x)', zones, ['f(x+pi)=f(x)', 'f(x+pi/2)=f(x)']).map(([, w]) => w.split('|')[1]);
  assert.ok(ways.includes('W')); assert.ok(ways.every(w => w.includes('W')), ways.join());
});
test('almost: of the ways through the first gate one leads to the second', () => {
  const zones = [{ ops: { P: "f+f'", S: 'f(x+1)' }, max: 5 }, { ops: { P: "f+f'" }, use: { S: 'f(x+1)' }, max: 4 }];
  assert.equal(through('x^2', zones.slice(0, 1), ['f(-2)=0']).length, 4);
  assert.ok(through('x^2', zones, ['f(-2)=0', 'f(-5)=0']).every(([, w]) => w.startsWith('|PSS')));
});
test('insquare: 10 does not lead to a square in three steps, and 9 is one', () => {
  const zones = [{ ops: { S: 'f(x-1)' } }, { ops: {}, use: { S: 'f(x-1)', T: 'f(x-1)', U: 'f(x-1)', Q: 'f(x^2)' } }, { ops: {}, use: { Q: 'f(x^2)' } }], ends = g => through('x-6', zones, [g, 'f(4)=0', 'f(2)=0']).length > 0;
  assert.equal(CHALLENGE.find(l => l.id === 'insquare').objs[Object.entries(CHALLENGE.find(l => l.id === 'insquare').objs).filter(([, o]) => o.op === 'f(x-1)')[1][0]].energy, 3);
  assert.deepEqual([ends('f(10)=0'), ends('f(9)=0')], [false, true]);
});
test('halfstep: whole steps alone do not get from 2 to 5', () => {
  const zone = { ops: { D: "f'", I: 'int(f)' }, use: { S: 'f(x+1)' }, max: 5 }, ends = f => through(f, [zone, { ops: { D: "f'", S: 'f(x+1)' }, max: 3 }], ['f(-5)=0', 'f(0)=5']).length;
  assert.deepEqual([ends('x^2+2x'), ends('x^2+3x') > 0], [0, true]);
});
test('mirrors: next to both of them the quick mirror cancels itself', () => {
  const L = CHALLENGE.find(l => l.id === 'mirrors'), wait = op => Object.values(L.objs).find(o => o.op === op).wait; assert.equal(wait('f(2-x)'), 2 * wait('f(-x)'));
  const roots = word => { let f = formula('x'); return [...word].map(c => { f = applyOperator({ a: 'f(-x)', b: 'f(2-x)', c: 'f(6-x)' }[c], f).f; return [...Array(33)].findIndex((_, i) => E.isZero(applyToNumber(f, number(String(i - 16))))) - 16; }); };
  assert.deepEqual(roots('babbcbc'), [2, -2, 4, -2, 8, -6, 12]); assert.deepEqual(roots('baabaab'), [2, -2, 2, 0, 0, 0, 2]);
});
test('anticommute: only the reflection before the derivative leads on', () => {
  const zones = [{ ops: { D: "f'", M: 'f(-x)' }, max: 3 }, { ops: { D: "f'", U: 'f+1' }, max: 4 }];
  assert.equal(through('x^2-4x', zones.slice(0, 1), ['f(-2)=0']).length, 2);
  assert.deepEqual(through('x^2-4x', zones, ['f(-2)=0', 'f(-3)=0']).map(([, w]) => w), ['|MD|UU']);
});
test('signs: x^3 alone does not lead on', () => {
  const zones = [{ ops: { X: 'x*f', A: '|f|' }, max: 4 }, { ops: { X: 'x*f' }, max: 2 }];
  assert.deepEqual([zones.slice(0, 1), zones].map((z, i) => through('x', z, ['f(2)=8', 'f(-2)=-16'].slice(0, i + 1)).length), [3, 2]);
});
test('whirl: the last gate needs the coat to be off', () => {
  const D = "f'", M = 'exp(x)*f', W = 'exp(-x)*f', hit = (...ops) => ops.reduce((g, op) => applyOperator(op, g).f, formula('sin(x)')), at = (c, f) => satisfies(`f(${c}pi/4)=0`, f);
  assert.ok(at('-', hit(M, D)) && !at('-', hit(D, M))); assert.ok(at('', hit(M, D, W, D)) && at('', hit(M, D, D, D)));
  assert.ok(at('-', hit(M, D, W, D, D)) && !at('-', hit(M, D, D, D, D)));
});
test('cancel: one order of the seven operators opens the door', () => {
  const found = [], go = (f, left, way) => {
    if (E.isZero(applyToNumber(f, number('4')))) found.push(way.length);
    for (const op of left) { const r = applyOperator(op, f); if (r.ok && !E.isZero(r.f)) go(r.f, left.filter(o => o !== op), [...way, op]); }
  };
  go(formula('x+1'), opsOf('cancel'), []); assert.deepEqual(found, [7]);
});
test('ball: the kick helps only at once and on the way up', () => {
  const zones = [{ ops: { S: 'f(x+1)' } }, { ops: { S: 'f(x+1)' }, use: { K: 'f+2x' } }];
  assert.deepEqual(through('6x-x^2', zones.slice(0, 1), ['f(0)=8']).map(([, w]) => w), ['|SS', '|SSSS']);
  assert.deepEqual(through('6x-x^2', zones, ['f(0)=8', 'f(0)=12']).map(([, w]) => w), ['|SS|KSS']);
});
test('pyth: four plain hits have the wrong slope', () => {
  const H = 'sqrt(f^2+1)', zones = [{ ops: { H, W: '2f' }, max: 4 }, { ops: { H }, max: 3 }];
  assert.ok(through('x', zones.slice(0, 1), ['f(0)=2']).some(([, w]) => w === '|HHHH'));
  assert.deepEqual(through('x', zones, ['f(0)=2', 'f(1)=3']).map(([, w]) => w), ['|HW|H']);
});
test('between: the derivative and the far pair do not lead on', () => {
  const zones = [{ ops: { S: 'f(x-1)', D: "f'" }, use: { G: "f*f'" }, max: 5 }, { ops: {}, use: { S: 'f(x-1)', T: 'f(x-1)' } }, { ops: {} }];
  assert.ok(through('x^2-4x', zones.slice(0, 1), ['f(3)=0']).length > 3);
  assert.deepEqual(through('x^2-4x', zones, ['f(3)=0', 'f(6)=0', 'f(2)=0']).map(([, w]) => w), ['|SG|S|']);
});
test('houses: only houses four apart have a bottom that is not too deep', () => {
  const at = f => ['f(5)=0', 'f(-1)=0', 'f>=-2'].map(c => satisfies(c, formula(f)));
  assert.deepEqual(['2|x-2|-6', '|x-1|+|x-3|-6', '|x|+|x-4|-6'].map(at), [[true, true, false], [true, true, false], [true, true, true]]);
});
test('double: the last gate wants a doubling above as well', () => {
  const zones = [{ ops: { R: 'f(x+pi/4)', W: 'f(2x)' }, max: 3 }, { ops: { R: 'f(x+pi/4)' }, use: { T: '2f^2-1' }, max: 3 }, { ops: { R: 'f(x+pi/4)' }, max: 2 }], ways = through('cos(x)', zones, ['f(0)=0', 'f(0)=-1', 'f(x+pi/2)=f(x)']).map(([, w]) => w.split('|')[1]);
  assert.ok(ways.length); assert.ok(ways.every(w => w.includes('W')), ways.join());
});
test('race: only the negative one passes both gates', () => {
  const zones = [{ ops: { N: '-f', W: 'f(2x)' }, use: { H: 'f(x/2)' }, max: 4 }, { ops: { W: 'f(2x)' }, max: 3 }], one = through('exp(x)', zones.slice(0, 1), ["f'>f"]).map(([, w]) => w);
  assert.ok(one.includes('|W')); assert.ok(through('exp(x)', zones, ["f'>f", 'f<0']).every(([, w]) => w.split('|')[1].split('N').length % 2 === 0));
});
test('axis: of the four parabolas with the axis 2 one leads on', () => {
  const zones = [{ ops: { S: 'f(x-1)', T: 'f-2x' }, max: 3 }, { ops: {}, use: { S: 'f(x-1)' } }];
  assert.equal(through('x^2', zones.slice(0, 1), ['f(4-x)=f(x)']).length, 4);
  assert.deepEqual(through('x^2', zones, ['f(4-x)=f(x)', 'f(5)=0']).map(([, w]) => w), ['|TT|S']);
});
test('evenwave: the fold passes two gates and not the third', () => {
  const zones = [{ ops: { A: 'f(|x|)', D: "f'" }, max: 3 }, { ops: { D: "f'" }, max: 3 }, { ops: { A: 'f(|x|)' }, max: 1 }], conds = ['f(-x)=f(x)', 'f(pi/2)=1', 'f(x+2pi)=f(x)'];
  assert.ok(through('sin(x)', zones.slice(0, 2), conds).some(([, w]) => w === '|A|'));
  assert.ok(through('sin(x)', zones, conds).every(([, w]) => !w.includes('A')));
});
test('differ: 5 is a difference of squares from 4 and not from 1', () => {
  const S = 'f(x+1)', L = "x*f'-f", zones = [{ ops: { S, L }, max: 4 }, { ops: { S }, use: { L }, max: 7 }];
  assert.deepEqual(['f=x^2-1', 'f=x^2-4'].map(g => through('x^2', zones, [g, 'f=x^2-5']).length > 0), [false, true]);
});
test('twosides: shifts alone keep the parity', () => {
  const S = 'f(x+1)', zones = [{ ops: { S, V: 'inv(f)' }, max: 5 }, { ops: { S }, max: 5 }];
  assert.deepEqual(['f=2x+4', 'f=2x+3'].map(g => through('2x', zones, [g, 'f=2x+7']).length > 0), [false, true]);
});
test('resonance: the factor 3 has to be taken at frequency 1', () => {
  const zones = [{ ops: { W: 'f(2x)', R: "f''+4f" }, max: 4 }, { ops: { Q: "f''+f" }, use: { H: 'f(x/2)' }, max: 3 }];
  assert.ok(E.isZero(applyOperator("f''+4f", formula('cos(2x)')).f)); assert.ok(through('cos(x)', zones.slice(0, 1), ['f(x+pi/2)=f(x)']).some(([, w]) => w === '|WW'));
  assert.deepEqual(through('cos(x)', zones, ['f(x+pi/2)=f(x)', 'f=3cos(2x)']).map(([, w]) => w), ['|RWW|H']);
});
test('halfflat: a function with one root does not lead on', () => {
  const zones = [{ ops: { S: 'f(x-1)', A: '|f|' }, use: { T: 'f+x' }, max: 6 }, { ops: { L: 'f(x+1)' }, max: 2 }];
  assert.ok(through('x', zones.slice(0, 1), ['f(3)=0']).length > 3);
  assert.ok(through('x', zones, ['f(3)=0', 'f(-2)=0']).every(([, w]) => w.startsWith('|AT')));
});
test('tangentline: one order of the seven operators opens the door', () => {
  const found = [], go = (f, left, way) => {
    if (E.isZero(applyToNumber(f, number('3/2')))) found.push(way.length);
    for (const op of left) { const r = applyOperator(op, f); if (r.ok && !E.isZero(r.f)) go(r.f, left.filter(o => o !== op), [...way, op]); }
  };
  go(formula('2x'), opsOf('tangentline'), []); assert.deepEqual(found, [7]);
});
test('onion: the three gates tell when f+x has hit', () => {
  const zones = [{ ops: { S: 'f(x-1)', T: 'f+x' }, max: 5 }, { ops: {} }, { ops: {} }], conds = ["f''(0)=0", "f'(0)=1", 'f(0)=-1'];
  assert.deepEqual([1, 2, 3].map(n => through('x^3+6x^2+12x+8', zones.slice(0, n), conds).length > 1), [true, true, false]);
  assert.deepEqual(through('x^3+6x^2+12x+8', zones, conds).map(([, w]) => w), ['|STS||']);
});
test('faraway: only a subtraction before the shifts gives 5 far away', () => {
  const zone = { ops: { S: 'f(x-1)', V: 'f+|x|' }, use: { M: 'f-|x|' }, max: 6 };
  assert.deepEqual(through('1', [zone], ['f(100)=5']).map(([, w]) => w), ['|MSSSSV']);
});
test('remainder: an even number of terms has to be gone', () => {
  const zones = [{ ops: { K: 'f-f(0)', I: 'int(f)' }, max: 3 }, { ops: { K: 'f-f(0)' }, max: 2 }];
  assert.deepEqual(through('exp(x)', zones, ['f(0)=0', 'f>=0']).map(([f]) => E.str(f)), [E.str(formula('exp(x)-x-1'))]);
});
test('never: of the two functions below 1 one has a zero', () => {
  const zones = [{ ops: { D: "f'", I: 'int(f)' }, max: 3 }, { ops: { D: "f'" }, max: 2 }];
  assert.equal(through('exp(-x)', zones.slice(0, 1), ['f<1']).length, 2); assert.deepEqual(through('exp(-x)', zones, ['f<1', 'f(0)=0']).map(([, w]) => w), ['|I|']);
});
test('involution: such a line is safe from the inverse and lost to the composition', () => {
  for (const f of ['2-x', '4-x', '5-x']) { assert.ok(satisfies('f(f(x))=x', formula(f))); assert.ok(E.same(applyOperator('inv(f)', formula(f)).f, formula(f))); assert.ok(E.same(applyOperator('f(f(x))', formula(f)).f, formula('x'))); }
  assert.ok(!satisfies('f(f(x))=x', formula('x-2')));
});
test('above: no line stays above 2x, and the parabola has to come first', () => {
  const zones = [{ ops: { U: 'f+1' }, use: { Q: 'f^2' }, max: 3 }, { ops: { U: 'f+1' }, max: 3 }, { ops: { U: 'f+1' }, max: 1 }], ways = through('x', zones, ['f>x', 'f>2x', 'f(-x)=f(x)']).map(([, w]) => w);
  assert.ok(ways.length); assert.ok(ways.every(w => w.startsWith('|Q')), ways.join());
});
test('corner: the absolute value has to come before the integral', () => {
  const zones = [{ ops: { D: "f'" }, use: { A: '|f|', I: 'int(f)' }, max: 4 }, { ops: {} }];
  assert.equal(new Set(through('x', zones.slice(0, 1), ['f(4)=8']).map(([f]) => E.key(f))).size, 2); assert.deepEqual(through('x', zones, ['f(4)=8', 'f(-4)=-8']).map(([, w]) => w), ['|AI|']);
  assert.ok(applyOperator("f'", formula('|x|')).dead);
});
test('insine: a doubling before the addition and one after the sine', () => {
  const W = '2f', P = 'f+pi/2', zones = [{ ops: { W, P }, max: 3 }, { ops: { W }, use: { G: 'sin(f)' }, max: 2 }, { ops: { W, P }, max: 2 }], ways = through('x', zones, ['f(0)=pi/2', 'f(x+pi)=f(x)', 'f=2cos(2x)']).map(([, w]) => w.split('|')[1]);
  assert.ok(ways.length); assert.ok(ways.every(w => w === 'WP'), ways.join());
});
test('degreeeq: of the degrees 4 and 3 only 3 leads to 5', () => {
  const zones = [{ ops: { X: 'x*f', Q: 'f^2' }, max: 3 }, { ops: { Q: 'f^2' }, use: { G: "f*f'" }, max: 3 }];
  assert.deepEqual(["x*f'=4f", "x*f'=3f"].map(g => through('x^2', zones, [g, "x*f'=5f"]).length > 0), [false, true]);
  assert.ok(!satisfies("x*f'=3f", formula('x^3+x')));
});
test('euclid: with one exchange 5x+7 comes from 2x+5 only', () => {
  const S = 'f(x+1)', X = 'f(0)*x+f(1)-f(0)', zones = [{ ops: { S, X } }, { ops: { S }, use: { X } }];
  assert.deepEqual(['f=3x+2', 'f=2x+5'].map(g => through('x', zones, [g, 'f=5x+7']).length), [0, 1]);
});
test('swapline: one order of the seven operators opens the door', () => {
  const found = [], go = (f, left, way) => {
    if (E.isZero(applyToNumber(f, number('5/3')))) found.push(way.length);
    for (const op of left) { const r = applyOperator(op, f); if (r.ok && !E.isZero(r.f)) go(r.f, left.filter(o => o !== op), [...way, op]); }
  };
  go(formula('x-2'), opsOf('swapline'), []); assert.deepEqual(found, [7]);
});
test('solutions: one exponential alone does not lead on', () => {
  const zones = [{ ops: { W: 'f(2x)', E: '(f+f(-x))/2' }, max: 3 }, { ops: { D: "f'" }, max: 3 }];
  assert.equal(through('exp(x)', zones.slice(0, 1), ["f''=4f"]).length, 2);
  assert.ok(through('exp(x)', zones, ["f''=4f", "f'(0)=0"]).every(([, w]) => w.startsWith('|WE')));
});
test('cosh: two ways to 17/4, and one of them has the balance in the right place', () => {
  const zones = [{ ops: { S: 'f(x+ln(2))', Q: 'f^2-2' }, max: 3 }, { ops: {} }];
  assert.equal(through('exp(x)+exp(-x)', zones.slice(0, 1), ['f(0)=17/4']).length, 2);
  assert.deepEqual(through('exp(x)+exp(-x)', zones, ['f(0)=17/4', 'f(-ln(2))=2']).map(([, w]) => w), ['|SQ|']);
});
test('centre: the shift has to come before the integral', () => {
  const zones = [{ ops: { S: 'f(x-1)', I: 'int(f)' }, max: 3 }, { ops: {} }, { ops: { D: "f'", I: 'int(f)' }, max: 2 }], conds = ['f(2-x)=f(x)', 'f(0)=0', 'f(2-x)=-f(x)'];
  assert.equal(through('x', zones.slice(0, 1), conds).length, 2); assert.deepEqual(through('x', zones, conds).map(([, w]) => w), ['|SI||D']);
});
test('substitution: three functions pass the first gate, and one the last', () => {
  const W = 'f(2x)', I = 'int(f)', zones = [{ ops: { W, I }, max: 3 }, { ops: {} }, { ops: { D: "f'", I }, max: 1 }], conds = ['f(0)=0', "f'(0)=1", 'f=exp(2x)'];
  assert.ok(['|I', '|WI', '|IW'].every(w => through('exp(x)', zones.slice(0, 1), conds).some(([, v]) => v === w)));
  assert.deepEqual(through('exp(x)', zones, conds).map(([, w]) => w), ['|WI||D']);
});
test('product: a square is never negative, and a wave of frequency 2 becomes minus a square', () => {
  const zones = [{ ops: { Q: 'f^2', W: 'f(2x)' }, max: 1 }, { ops: {}, use: { P: 'f*f(x+pi/2)' } }];
  assert.deepEqual(through('sin(x)', zones, ['f(x+pi)=f(x)', 'f<=0']).map(([, w]) => w), ['|W|P']);
});
test('halfturn: two half turns slide the vertex along the diagonal', () => {
  const P = '2-f(2-x)', M = '-f(-x)', hit = (...ops) => ops.reduce((g, op) => applyOperator(op, g).f, formula('x^2'));
  assert.ok(E.same(hit(P, M), formula('(x+2)^2-2'))); assert.ok(E.same(hit(M, P), formula('(x-2)^2+2'))); assert.ok(E.same(hit(M, M), formula('x^2')));
  assert.ok(['f(-2)=-2', 'f(4)=4', 'f(-4)=-4'].every((c, i) => satisfies(c, hit(...[P, M, P, M].slice(0, i + 2)))));
});
test('roof: of all the ways under it one has the root 6', () => {
  const zones = [{ ops: { T: 'f-2x', G: 'f-4' }, max: 5 }, { ops: { T: 'f-2x' }, max: 2 }];
  assert.ok(through('8x-x^2', zones.slice(0, 1), ['f<=4']).length > 4); assert.deepEqual(through('8x-x^2', zones, ['f<=4', 'f(6)=0']).map(([, w]) => w), ['|GGG|']);
});
test('twocycle: only the parabola passes all three gates', () => {
  const N = '-f', zones = [{ ops: { N, U: 'f+1' }, use: { Q: 'f^2' }, max: 4 }, { ops: { N }, max: 2 }, { ops: { N }, max: 1 }], ways = through('x', zones, ['f(0)=1', 'f(f(0))=0', 'f(-x)=f(x)']).map(([, w]) => w);
  assert.ok(ways.length); assert.ok(ways.every(w => w.startsWith('|QNU')), ways.join());
});
test('bolzano: 3/2 does not get below 1/3 with one shift', () => {
  const W = 'f(2x)', S = 'f(x+1)', zones = [{ ops: { W, S } }, { ops: { H: 'f(x/2)' }, use: { S }, max: 4 }], ends = w => through('x-5', zones, ['f(1)*f(2)<0', 'f(0)*f(1/3)<0']).filter(([, v]) => v.startsWith(w)).length;
  assert.deepEqual(through('x-5', zones.slice(0, 1), ['f(1)*f(2)<0']).map(([, w]) => w).sort(), ['|WS', '|WW']); assert.equal(ends('|WS'), 0); assert.ok(ends('|WW') > 0);
});
test('addmul: the height 2 has to be there before the exponential', () => {
  const zones = [{ ops: { W: '2f', U: 'f+1' }, max: 4 }, { ops: {}, use: { P: 'exp(f)' } }];
  assert.ok(through('x*ln(2)/2', zones.slice(0, 1), ['f(x+1)=f(x)+ln(2)']).length > 3);
  assert.deepEqual(through('x*ln(2)/2', zones, ['f(x+1)=f(x)+ln(2)', 'f(0)=exp(2)']).map(([, w]) => w), ['|UW|P']);
});
test('chord: the slope 4 does not get to 14, and 5 does', () => {
  const S = 'f(x+1)', zones = [{ ops: { S, T: "f(0)+x*f'(0)" }, use: { C: 'f(0)+x*(f(1)-f(0))' }, max: 4 }, { ops: { S }, max: 4 }];
  assert.deepEqual(["f'=4", "f'=5"].map(g => through('x^2', zones, [g, 'f(0)=14']).length > 0), [false, true]);
});
test('turnover: one order of the six operators opens the door', () => {
  const found = [], go = (f, left, way) => {
    if (E.isZero(applyToNumber(f, number('-4')))) found.push(way.length);
    for (const op of left) { const r = applyOperator(op, f); if (r.ok && !E.isZero(r.f)) go(r.f, left.filter(o => o !== op), [...way, op]); }
  };
  go(formula('x-1'), opsOf('turnover'), []); assert.deepEqual(found, [6]);
});
test('circle: frequency 1 passes two gates and not the third', () => {
  const zones = [{ ops: { T: 'f(3x)', H: 'f/2' }, max: 2 }, { ops: { H: 'f/2' }, use: { W: 'f(2x)' }, max: 2 }, { ops: { R: 'f(x+pi/4)' }, max: 3 }], conds = ['f^2+f(x+pi/2)^2=1', 'f^2+f(x+pi/4)^2=1', 'f(pi/12)=0'];
  assert.deepEqual(through('2sin(x)', zones.slice(0, 2), conds).map(([, w]) => w).sort(), ['|H|W', '|TH|W']);
  assert.ok(through('2sin(x)', zones, conds).every(([, w]) => w.startsWith('|TH')));
});
test('homog: a corner away from 0 is not the same at every scale', () => {
  const zones = [{ ops: { K: 'f-f(0)', A: '|f|' }, max: 4 }, { ops: {} }];
  assert.equal(through('x-3', zones.slice(0, 1), ['f(2x)=2f(x)']).length, 2); assert.deepEqual(through('x-3', zones, ['f(2x)=2f(x)', 'f>=0']).map(([, w]) => w), ['|KA|']);
});
test('interpolate: three measurements leave one parabola', () => {
  const ops = { U: 'f+1', T: 'f+x', Z: 'f+x^2' }, zones = [{ ops, max: 4 }, { ops: {} }];
  assert.equal(through('1', zones.slice(0, 1), ['f(1)=4']).length, 10); assert.deepEqual(through('1', zones, ['f(1)=4', 'f(2)=8']).map(([f]) => E.str(f)), [E.str(formula('x^2+x+2'))]);
});
test('lookalike: x^2 and 2^x agree at 2 and at 4, and not at 3', () => {
  const at = f => ['f(2)=4', 'f(4)=16', 'f(3)=18'].map((c, i) => satisfies(c, i < 2 ? formula(f) : applyOperator('f+9', formula(f)).f));
  assert.deepEqual([at('x^2'), at('2^x')], [[true, true, true], [true, true, false]]);
});
test('normal: the root 2 does not lead on, and 16 does', () => {
  const S = 'f(x+1)', N = "f(0)-x/f'(0)", zones = [{ ops: { S, T: "f(0)+x*f'(0)" }, use: { N }, max: 4 }, { ops: { S }, max: 4 }];
  assert.deepEqual(['f(2)=0', 'f(16)=0'].map(g => through('x^2', zones, [g, 'f(14)=0']).length > 0), [false, true]);
  assert.ok(applyOperator(N, formula('x^2')).dead); assert.ok(E.same(applyOperator(N, applyOperator(N, formula('4x+4')).f).f, formula('4x+4')));
});
test('putback: one order of the six operators opens the door', () => {
  const found = [], go = (f, left, way) => {
    if (E.isZero(applyToNumber(f, number('-4')))) found.push(way.length);
    for (const op of left) { const r = applyOperator(op, f); if (r.ok && !E.isZero(r.f)) go(r.f, left.filter(o => o !== op), [...way, op]); }
  };
  go(formula('x'), opsOf('putback'), []); assert.deepEqual(found, [6]);
});
test('distance: of the four ways to 5 one has it again at -6', () => {
  const zones = [{ ops: { S: 'f(x+1)' }, use: { A: 'sqrt(f^2+9)', B: 'sqrt(f^2+16)' }, max: 5 }, { ops: {} }];
  assert.equal(new Set(through('x', zones.slice(0, 1), ['f(0)=5']).map(([f]) => E.key(f))).size, 4); assert.deepEqual(through('x', zones, ['f(0)=5', 'f(-6)=5']).map(([, w]) => w), ['|SSSB|']);
});
test('halfcomp: two lines compose with themselves to 4x+3', () => {
  const zones = [{ ops: { W: '2f', U: 'f+1', N: '-f' }, max: 5 }, { ops: {} }];
  assert.deepEqual(through('x', zones.slice(0, 1), ['f(f(x))=4x+3']).map(([f]) => E.str(f)), ['2x+1', '-2x-3'].map(s => E.str(formula(s))));
  assert.deepEqual(through('x', zones, ['f(f(x))=4x+3', 'f(-2)=1']).map(([f]) => E.str(f)), [E.str(formula('-2x-3'))]);
});
test('subtangent: a shift before the tangent does not move its root', () => {
  const S = 'f(x+1)', W = 'f(2x)', T = "f(0)+x*f'(0)", zones = [{ ops: { S, W }, use: { T }, max: 4 }, { ops: {} }];
  assert.deepEqual(['f(-1)=0', 'f(-1/2)=0'].map(g => through('exp(x)', zones, [g, 'f(0)=exp(1)']).map(([, w]) => w)), [['|ST|'], ['|SWT|']]);
});
test('taylor: the line has nothing left for a second derivative', () => {
  const D = "f'", zones = [{ ops: { W: 'f(2x)', T: "f(0)+x*f'(0)" }, use: { O: "f(0)+x*f'(0)+x^2*f''(0)/2" }, max: 3 }, { ops: { D }, max: 2 }, { ops: { S: 'f(x+1)', D }, max: 3 }];
  assert.deepEqual(['f(1)=3', 'f(1)=5'].map(g => through('exp(x)', zones, [g, "f'(0)=4", 'f(-3/2)=0']).map(([, w]) => w)), [[], ['|WO|D|S']]);
});
test('wobble: a line of slope 2 carries two sines and not three', () => {
  const V = 'f+sin(x)', zones = [{ ops: { V, X: 'f+x' }, max: 4 }, { ops: {} }];
  assert.equal(through('x', zones.slice(0, 1), ['f(pi)=2pi']).length, 4); assert.equal(through('x', zones, ['f(pi)=2pi', "f'>=0"]).length, 3);
});
test('survive: the identity passes two gates and never the third', () => {
  const C = 'f(f(x))', zones = [{ ops: { U: 'f-1' }, use: { Q: 'f^2' }, max: 5 }, { ops: {} }, { ops: { C }, max: 1 }], conds = ['f(2)=2', 'f(-1)=-1', 'f(0)=2'];
  assert.equal(through('x+1', zones.slice(0, 2), conds).length, 2); assert.deepEqual(through('x+1', zones, conds).map(([, w]) => w), ['|UQUU||C']);
});
test('rolle: of three valleys one has a root between 0 and 1', () => {
  const zones = [{ ops: { S: 'f(x-1)', T: 'f-x' }, max: 4 }, { ops: {} }];
  assert.equal(through('x^2', zones.slice(0, 1), ["f'(1)*f'(2)<0"]).length, 3); assert.deepEqual(through('x^2', zones, ["f'(1)*f'(2)<0", 'f(0)*f(1)<0']).map(([, w]) => w), ['|ST|']);
});
test('number: one order of the six operators opens the door', () => {
  const found = [], go = (f, left, way) => {
    if (E.isZero(applyToNumber(f, number('3')))) found.push(way.length);
    for (const op of left) { const r = applyOperator(op, f); if (r.ok && !E.isZero(r.f)) go(r.f, left.filter(o => o !== op), [...way, op]); }
  };
  go(formula('x^2'), opsOf('number'), []); assert.deepEqual(found, [6]);
});
test('scaling: f(2x) and 4f agree on x^2 and not after a shift', () => {
  const S = 'f(x+1)', W = 'f(2x)', G = '4f', hit = (...ops) => ops.reduce((g, op) => applyOperator(op, g).f, formula('x^2')), zones = [{ ops: { S, G }, max: 4 }, { ops: {} }];
  assert.ok(E.same(hit(W), hit(G)) && !E.same(hit(S, W), hit(S, G)));
  assert.deepEqual(through('x^2', zones.slice(0, 1), ['f(0)=4']).map(([, w]) => w), ['|SS', '|SG']); assert.deepEqual(through('x^2', zones, ['f(0)=4', 'f(1)=16']).map(([, w]) => w), ['|SG|']);
});
test('rate: two ways to 3, and one of them has a double root', () => {
  const zones = [{ ops: { E: 'exp(x)*f' }, use: { Q: 'f^2' }, max: 4 }, { ops: {} }];
  assert.equal(new Set(through('x+1', zones.slice(0, 1), ["f'(0)=3f(0)"]).map(([f]) => E.key(f))).size, 2); assert.deepEqual(through('x+1', zones, ["f'(0)=3f(0)", "f'(-1)=0"]).map(([, w]) => w), ['|QE|']);
});
test('aliasing: -sin x and sin 3x agree at the samples, and one shift tells them apart', () => {
  const at = f => ['f(pi/2)=-1', 'f(3pi/2)=1'].every(c => satisfies(c, formula(f)));
  assert.ok(at('-sin(x)') && at('sin(3x)'));
  const L = CHALLENGE.find(l => l.id === 'aliasing'), hits = Object.values(L.objs).filter(o => o.op === 'f(x+pi/6)').reduce((n, o) => n + o.energy, 0); let f = formula('-sin(x)');
  for (let i = 0; i < hits; i++) { f = applyOperator('f(x+pi/6)', f).f; assert.ok(!satisfies('f(0)=1', f)); }
  assert.ok(satisfies('f(0)=1', applyOperator('f(x+pi/6)', formula('sin(3x)')).f));
});
test('binary: ten in binary is the only way with the slope 8', () => {
  const zones = [{ ops: { U: 'f+1', W: '2f' }, max: 6 }, { ops: {} }];
  assert.ok(through('x', zones.slice(0, 1), ['f(0)=10']).length >= 3); assert.deepEqual(through('x', zones, ['f(0)=10', 'f(-1)=2']).map(([, w]) => w), ['|UWWUW|']);
});
test('units: the second derivative tells which hits they were', () => {
  const W = 'f(2x)', G = '2f', zones = [{ ops: { W, G }, max: 4 }, { ops: {} }];
  assert.equal(through('x^2+x', zones.slice(0, 1), ["f'(0)=16"]).length, 5); assert.deepEqual(through('x^2+x', zones, ["f'(0)=16", "f''(0)=256"]).map(([f]) => E.str(f)), [E.str(formula('128x^2+16x'))]);
});
test('equalsquares: one order of the six operators opens the door', () => {
  const found = [], go = (f, left, way) => {
    if (E.isZero(applyToNumber(f, number('1/2')))) found.push(way.length);
    for (const op of left) { const r = applyOperator(op, f); if (r.ok && !E.isZero(r.f)) go(r.f, left.filter(o => o !== op), [...way, op]); }
  };
  go(formula('x^2'), opsOf('equalsquares'), []); assert.deepEqual(found, [6]);
});
test('newton: one step to 3/2, two to 17/12, and a level tangent kills it', () => {
  const N = "f(x-f(0)/f'(0))", S = 'f(x+1)', hit = (...ops) => ops.reduce((g, op) => applyOperator(op, g).f, formula('x^2-2'));
  assert.ok(applyOperator(N, formula('x^2-2')).dead); assert.ok(E.same(hit(S, N), hit(S, S, N))); assert.ok(satisfies('f(0)=1/4', hit(S, N)) && satisfies('f(0)=1/144', hit(S, N, N)));
});
test('neighbours: of the parabolas with the height 6 one leads on', () => {
  const zones = [{ ops: { A: '(f(x+1)+f(x-1))/2', W: 'f(2x)', G: '2f' }, max: 4 }, { ops: {} }];
  assert.ok(through('x^2', zones.slice(0, 1), ['f(0)=6']).length >= 2); assert.deepEqual(through('x^2', zones, ['f(0)=6', 'f(1)=10']).map(([, w]) => w), ['|AAWA|']);
});
test('hill: shifts alone never make a cap', () => {
  const S = 'f(x+1)', M = 'f(-x)', ways = through('x^3-3x', [{ ops: { S, M }, max: 5 }], ["f''(0)<0"]).map(([, w]) => w);
  assert.ok(ways.length); assert.ok(ways.every(w => w.includes('M')), ways.join());
});
test('differences: the sevens that turns give and the seven that leads on', () => {
  const zones = [{ ops: { X: 'x*f', D: 'f(x+1)-f' }, max: 6 }, { ops: {} }], seven = through('x', zones.slice(0, 1), ['f(0)=7']).map(([, w]) => w);
  assert.ok(seven.includes('|XDXDXD')); assert.deepEqual(through('x', zones, ['f(0)=7', 'f(-1)=1']).map(([, w]) => w), ['|XXDXD|']);
});
test('complement: a doubling before the mirror is the end', () => {
  const C = 'f(pi/2-x)', W = 'f(2x)', ways = through('sin(x)', [{ ops: { C, W }, max: 4 }], ['f(pi/2)=-1']).map(([, w]) => w);
  assert.ok(ways.length); assert.ok(ways.every(w => w.startsWith('|C')), ways.join()); assert.ok(E.same(applyOperator(C, formula('sin(2x)')).f, formula('sin(2x)')) && E.same(applyOperator(C, formula('cos(4x)')).f, formula('cos(4x)')));
});
test('bernoulli: the correction kills 2x, and two rounds put a root in the middle', () => {
  const I = 'int(f)', K = 'f-x*f(1)', zones = [{ ops: { I, K }, max: 4 }, { ops: { I, K }, max: 2 }];
  assert.ok(E.isZero(applyOperator(K, formula('2x')).f)); assert.ok(through('2x', zones.slice(0, 1), ['f(1)=0']).length > 3);
  assert.ok(through('2x', zones, ['f(1)=0', 'f(1/2)=0']).every(([f]) => satisfies('f(1-x)=-f(x)', f)));
});
test('foursquare: four functions with one square, and one that becomes even', () => {
  const U = 'f+1', A = '|f|', N = '-f', S = 'f(x-1)', zones = [{ ops: { U, A, N }, max: 4 }, { ops: { N }, max: 2 }, { ops: { S, U }, max: 3 }];
  assert.equal(through('x', zones.slice(0, 1), ['f^2=x^2+2x+1']).length, 4);
  assert.ok(through('x', zones, ['f^2=x^2+2x+1', 'f(-3)=2', 'f(-x)=f(x)']).every(([f]) => satisfies('f>=0', f)));
});
test('detour: one order of the six operators opens the door', () => {
  const found = [], go = (f, left, way) => {
    if (E.isZero(applyToNumber(f, number('3')))) found.push(way.length);
    for (const op of left) { const r = applyOperator(op, f); if (r.ok && !E.isZero(r.f)) go(r.f, left.filter(o => o !== op), [...way, op]); }
  };
  go(formula('x+1'), opsOf('detour'), []); assert.deepEqual(found, [6]);
});
test('rectangle: x+4 has its largest area at 1 too, and it is too small', () => {
  const zones = [{ ops: { U: 'f+1', T: 'f+x' }, use: { R: 'x*(6-f)' }, max: 5 }, { ops: { S: 'f(x+1)' }, max: 3 }];
  assert.ok(['|TTR', '|UUTR', '|UUUUR'].every(w => through('x', zones.slice(0, 1), ["f'(1)=0"]).some(([, v]) => v === w)));
  assert.ok(through('x', zones, ["f'(1)=0", 'f(0)=3']).every(([, w]) => !w.startsWith('|UUUUR')));
});
test('tower: 8x^2 does not lead on, and 8x^4 does', () => {
  const G = '2f', C = 'f(f(x))', zones = [{ ops: { G, C }, max: 4 }, { ops: {} }];
  assert.deepEqual(through('x^2', zones.slice(0, 1), ['f(1)=8']).map(([, w]) => w), ['|GC', '|GGG']); assert.deepEqual(through('x^2', zones, ['f(1)=8', 'f(2)=128']).map(([, w]) => w), ['|GC|']);
});
test('symmetric: the odd part counts, and an even function is lost', () => {
  const Z = 'f-f(-x)', I = 'int(f)', S = 'f(x+1)', hit = (...ops) => ops.reduce((g, op) => applyOperator(op, g).f, formula('x+3'));
  assert.ok(satisfies('f(1)=6', hit(I, Z)) && !satisfies('f(1)=6', hit(Z, I))); assert.ok(E.isZero(hit(I, Z, I, Z))); assert.ok(satisfies('f(-1)=-12', hit(I, Z, I, S, Z)));
});
test('partitions: seven in steps of which the highest is three', () => {
  const zones = [{ ops: { S: 'f(x+1)', P: 'f+x' }, max: 7 }, { ops: {} }];
  assert.ok(through('x', zones.slice(0, 1), ['f(0)=7']).length > 4); assert.deepEqual(through('x', zones, ['f(0)=7', 'f(-2)=1']).map(([, w]) => w), ['|SPPSS|']);
});
test('chainrule: ten is 3*3+1, and patience does not pass the last gate', () => {
  const T = 'f+x', zones = [{ ops: { T }, use: { C: 'f(f(x))' }, max: 9 }, { ops: { T, D: "f'" }, max: 3 }];
  assert.equal(through('x^2+x', zones.slice(0, 1), ["f'(0)=10"]).length, 3); assert.ok(through('x^2+x', zones, ["f'(0)=10", 'f(-1)=0']).every(([, w]) => w.includes('C')));
});
test('halfcopy: the right side first and the left side last', () => {
  const R = 'f(|x|)', L = 'f(-|x|)', zones = [{ ops: { R, L }, max: 2 }, { ops: {}, use: { S: 'f(x-1)', T: 'f(x-1)' } }, { ops: { R, L }, max: 2 }];
  assert.deepEqual(through('x^2-2x-3', zones, ['f(-x)=f(x)', 'f(4)=0', 'f(2)=0']).map(([f]) => E.str(f)), [E.str(formula('x^2-4'))]);
});
test('commonperiod: the wave has to be added before the squeeze', () => {
  const zones = [{ ops: { V: 'f+sin(3x)', W: 'f(2x)' }, max: 3 }, { ops: {} }];
  assert.ok(through('sin(x)', zones.slice(0, 1), ['f(x+pi)=f(x)']).some(([, w]) => w === '|W')); assert.deepEqual(through('sin(x)', zones, ['f(x+pi)=f(x)', 'f(pi/12)=3/2']).map(([, w]) => w), ['|VW|']);
});
test('meanvalue: parabolas and lines pass the first gate, and one the second', () => {
  const zones = [{ ops: { D: "f'", S: 'f(x+1)' }, max: 3 }, { ops: {} }], conds = ["f(2)-f(0)=2f'(1)", 'f(2)-f(0)=24'];
  assert.ok(!satisfies(conds[0], formula('x^3'))); assert.ok(through('x^3', zones.slice(0, 1), conds).length > 4); assert.deepEqual(through('x^3', zones, conds).map(([, w]) => w), ['|DS|']);
});
test('pencil: the values at 0 and 1 leave one line', () => {
  const P = 'f+x-1', Q = 'f+x', G = '2f', zones = [{ ops: { P, Q, G }, max: 5 }, { ops: {} }];
  assert.ok(through('x', zones.slice(0, 1), ['f(1)=4']).length > 9); assert.deepEqual(through('x', zones, ['f(1)=4', 'f(0)=-2']).map(([f]) => E.str(f)), [E.str(formula('6x-2'))]);
});
test('rootfour: one order of the seven operators opens the door', () => {
  const found = [], go = (f, left, way) => {
    if (E.isZero(applyToNumber(f, number('4')))) found.push(way.length);
    for (const op of left) { const r = applyOperator(op, f); if (r.ok && !E.isZero(r.f)) go(r.f, left.filter(o => o !== op), [...way, op]); }
  };
  go(formula('2x'), opsOf('rootfour'), []); assert.deepEqual(found, [7]);
});
test('chirp: the shifted wave is even too, and does not get to the second gate', () => {
  const zones = [{ ops: { R: 'f(x+pi/2)' }, use: { Q: 'f(x^2)' }, max: 3 }, { ops: { N: '-f' }, max: 2 }], ways = through('sin(x)', zones, ['f(-x)=f(x)', 'f(sqrt(pi/2))=-1']).map(([, w]) => w);
  assert.ok(through('sin(x)', zones.slice(0, 1), ['f(-x)=f(x)']).some(([, w]) => w === '|R')); assert.ok(ways.length); assert.ok(ways.every(w => w.includes('Q')), ways.join());
});
test('lipschitz: lines pass the first gate only', () => {
  const zones = [{ ops: { G: 'f/2', Q: 'f^2' }, use: { H: 'sqrt(f+1)' }, max: 4 }, { ops: {} }, { ops: { S: 'f(x+1)' }, max: 2 }], conds = ['f(x+1)-f(x)<=1', 'f>=|x|', 'f(-1)=1'];
  assert.ok(!satisfies(conds[0], formula('x^2/1024'))); assert.ok(satisfies(conds[0], formula('x'))); assert.deepEqual(through('2x', zones, conds).map(([, w]) => w), ['|GQH||S']);
});
test('inner: only the order that leaves the inner derivative has a root at √2 in the end', () => {
  const zones = [{ ops: { D: "f'" }, use: { Q: 'f(x^2)' }, max: 3 }, { ops: { D: "f'" }, max: 1 }, { ops: { D: "f'", I: 'int(f)' }, max: 3 }], conds = ['f(1)=0', 'f(-1)=0', 'f(sqrt(2))=0'];
  assert.ok(through('x^2-2x', zones.slice(0, 2), conds).length > 1); const ways = through('x^2-2x', zones, conds).map(([, w]) => w); assert.ok(ways.length); assert.ok(ways.every(w => w.startsWith('|QD')), ways.join());
});
test('bisect: four halvings find 11 between 0 and 16', () => {
  const A = 'f(x/2)', B = 'f((x+1)/2)', zones = [{ ops: { A, B }, max: 6 }, { ops: { B }, max: 2 }, { ops: { W: 'f(2x)', B }, max: 3 }];
  const ways = through('16x', zones, ['f(0)=11', 'f(1)=12', 'f(1)=13']).map(([, w]) => w); assert.ok(ways.length); assert.ok(ways.every(w => w.startsWith('|BABB|')), ways.join());
});
test('rootslope: one set of roots within five hits', () => {
  const ops = { S: 'f(x-1)', X: 'x*f' }; assert.deepEqual(through('x-2', [{ ops, max: 5 }, { ops, max: 2 }], ["f'(3)=12", "f'(3)=36"]).map(([, w]) => w), ['|XXSX|X']);
});
test('otherroot: one order of the seven operators opens the door', () => {
  const found = [], go = (f, left, way) => {
    if (E.isZero(applyToNumber(f, number('-4')))) found.push(way.length);
    for (const op of left) { const r = applyOperator(op, f); if (r.ok && !E.isZero(r.f)) go(r.f, left.filter(o => o !== op), [...way, op]); }
  };
  go(formula('x'), opsOf('otherroot'), []); assert.deepEqual(found, [7]);
});
test('sieve: only the cube alone gets to the last gate', () => {
  const A = "x*f'-f", D = "f'", zones = [{ ops: { A, B: "x*f'-2f" }, use: { D }, max: 4 }, { ops: { D }, max: 2 }, { ops: { A, D }, max: 3 }], conds = ['f(1)=2', 'f(1)=6', 'f(1)=12'];
  assert.ok(through('x^3+x^2+x', zones.slice(0, 1), conds).length > 3); const ways = through('x^3+x^2+x', zones, conds).map(([, w]) => w); assert.ok(ways.length); assert.ok(ways.every(w => w.startsWith('|AB|')), ways.join());
});
test('pairroots: the pair has to be made at distance two', () => {
  const S = 'f(x-1)', zones = [{ ops: { S }, use: { Q: 'f*f(-x)' }, max: 4 }, { ops: { S }, max: 2 }], conds = ['f(4)=0', 'f(1)=0'];
  assert.ok(through('x-1', zones.slice(0, 1), conds).length > 4); assert.deepEqual(through('x-1', zones, conds).map(([, w]) => w), ['|SQSS|S']);
});
test('doubleslope: the value after the first gate leaves one route', () => {
  const ops = { P: 'f+1', Q: 'f^2' }, zones = [{ ops, max: 6 }, { ops, max: 2 }], conds = ["f'(0)=8", 'f(0)=5'];
  assert.ok(through('x', zones.slice(0, 1), conds).length > 4); const ways = through('x', zones, conds); assert.equal(ways.length, 1); assert.ok(satisfies('f(-2)=5', ways[0][0]));
});
test('pair: the operator has to come last', () => {
  const P = 'f+1', G = '2f', zones = [{ ops: { P, G }, use: { X: 'x*f' }, max: 5 }, { ops: { P }, max: 2 }], conds = ['f(1)=9', 'f(-1)=0'];
  assert.equal(through('x', zones.slice(0, 1), conds).length, 8); assert.deepEqual(through('x', zones, conds).map(([, w]) => w), ['|PGGPX|P']);
});
test('harmonics: each filter kills what the other one keeps', () => {
  const P = 'f+f(x+pi)', M = 'f-f(x+pi)', at = (op, f) => applyOperator(op, formula(f));
  for (const [op, f] of [[M, 'sin(2x)'], [P, 'sin(x)']]) { const r = at(op, f); assert.ok(!r.ok || E.isZero(r.f)); }
  assert.deepEqual(through('sin(x)+sin(2x)', [{ ops: { P, M }, max: 4 }, { ops: { P }, use: { V: 'f(x/2)' }, max: 3 }, { ops: { P, M }, max: 2 }], ['f(pi/4)=4', 'f(pi/2)=4', 'f(pi/2)=8']).map(([, w]) => w), ['|PP|V|M']);
});
test('mirrorproduct: one order of the seven operators opens the door', () => {
  const found = [], go = (f, left, way) => {
    if (E.isZero(applyToNumber(f, number('3')))) found.push(way.length);
    for (const op of left) { const r = applyOperator(op, f); if (r.ok && !E.isZero(r.f)) go(r.f, left.filter(o => o !== op), [...way, op]); }
  };
  go(formula('x-1'), opsOf('mirrorproduct'), []); assert.deepEqual(found, [7]);
});
test('horner: two values at two places leave one row of coefficients', () => {
  const ops = { P: 'x*f+1', M: 'x*f-1' }, zones = [{ ops, max: 4 }, { ops, max: 2 }], conds = ['f(2)=9', 'f(-1)=2'];
  assert.equal(through('1', zones.slice(0, 1), conds).length, 2); const ways = through('1', zones, conds); assert.deepEqual(ways.map(([, w]) => w), ['|PMM|MP']); assert.ok(satisfies('f(1)=0', ways[0][0]));
});
test('pascal: one derivative is enough for the first gate, and too few for the last', () => {
  const P = 'f+x*f', D = "f'", zones = [{ ops: { P, D }, max: 5 }, { ops: { P }, max: 2 }, { ops: { P, D }, max: 3 }], conds = ['f(1)=12', 'f(0)=6', 'f(1)=48'];
  assert.deepEqual(through('x+1', zones.slice(0, 1), conds).map(([, w]) => w), ['|PPD', '|PPDD']); const ways = through('x+1', zones, conds).map(([, w]) => w); assert.ok(ways.length); assert.ok(ways.every(w => w.startsWith('|PPDD|')), ways.join());
});
test('moment: 1/12 in two ways, and one of them has the slope', () => {
  const X = 'x*f', I = 'int(f)', zones = [{ ops: { X, I }, max: 5 }, { ops: { X }, max: 1 }, { ops: { X, I }, max: 2 }], conds = ['f(1)=1/12', "f'(1)=1/3", 'f(1)=1/60'];
  assert.ok(through('x', zones.slice(0, 1), conds).some(([f]) => E.str(f) === 'x⁶/12')); const ways = through('x', zones, conds).map(([, w]) => w); assert.ok(ways.length); assert.ok(ways.every(w => w.startsWith('|XII|')), ways.join());
});
test('growingwave: the shifted wave passes two gates and fails at the third', () => {
  const X = 'x*f', zones = [{ ops: { X, D: "f'", R: 'f(x+pi/2)' }, max: 4 }, { ops: { X }, max: 1 }, { ops: {} }], conds = ['f(pi)=-pi', "f'(0)=0", 'f(pi/2)=pi/2'];
  assert.ok(through('sin(x)', zones.slice(0, 2), conds).length > 1); assert.deepEqual(through('sin(x)', zones, conds).map(([, w]) => w), ['|XD|X|']);
});
test('cancelarea: one order of the six operators opens the door', () => {
  const found = [], go = (f, left, way) => {
    if (E.isZero(applyToNumber(f, number('3/2')))) found.push(way.length);
    for (const op of left) { const r = applyOperator(op, f); if (r.ok && !E.isZero(r.f)) go(r.f, left.filter(o => o !== op), [...way, op]); }
  };
  go(formula('x+1'), opsOf('cancelarea'), []); assert.deepEqual(found, [6]);
});
test('silence: only the wave silenced twice over gets to the last gate', () => {
  const K = "f+f''", D = "f'", zones = [{ ops: { D, K }, max: 5 }, { ops: { D }, max: 2 }, { ops: { D, K }, max: 1 }], conds = ['f(0)=24', 'f(0)=0', 'f(1)=52'];
  assert.ok(through('x^4+sin(x)', zones.slice(0, 1), conds).length > 3); assert.deepEqual(through('x^4+sin(x)', zones, conds).map(([, w]) => w), ['|KK|D|']);
});
test('conjugate: the balanced hits, in whichever order', () => {
  const G = "f-f'", H = "f+f'", conds = ["f'(0)=-12", 'f(0)=0', 'f(1)=-11'], ways = through('x^3', [{ ops: { G, H }, max: 5 }, { ops: { H }, max: 2 }, { ops: { G, H }, max: 2 }], conds);
  assert.equal(through('x^3', [{ ops: { G, H }, max: 5 }], conds).length, 3); assert.ok(ways.length); assert.ok(ways.every(([f]) => E.str(f) === 'x³−12x'));
  const run = w => [...w].reduce((f, c) => applyOperator({ G, H }[c], f).f, formula('x^3')); for (const w of ['GHGH', 'HHGG', 'HGGH']) assert.ok(E.same(run(w), run('GGHH')));
});
test('mixture: two ways through the first gate, one through the second', () => {
  const P = 'f+1', N = 'f/f(1)', zones = [{ ops: { P, G: '2f', N }, max: 4 }, { ops: { P, N }, max: 2 }], conds = ['f(0)=2/3', 'f(0)=5/6'];
  assert.equal(through('x', zones.slice(0, 1), conds).length, 2); assert.deepEqual(through('x', zones, conds).map(([, w]) => w), ['|PPN|PN']);
});
test('sixslopes: six lines in a circle', () => {
  const ops = { A: 'x-f', B: 'inv(f)' }, all = words([[formula('3x'), '']], ops, 8); assert.equal(all.length, 6);
  assert.equal(all.find(([f]) => satisfies('f(1)=3/2', f))[1].length, 3);
});
test('unitvalue: one order of the seven operators opens the door', () => {
  const found = [], go = (f, left, way) => {
    if (E.isZero(applyToNumber(f, number('-4')))) found.push(way.length);
    for (const op of left) { const r = applyOperator(op, f); if (r.ok && !E.isZero(r.f)) go(r.f, left.filter(o => o !== op), [...way, op]); }
  };
  go(formula('x'), opsOf('unitvalue'), []); assert.deepEqual(found, [7]);
});
test('picard: the signs of the terms, and one way through the gates', () => {
  const ops = { P: '1+int(f)', N: '1-int(f)' }, conds = ['f(1)=1/2', 'f(1)=5/3', "f'(1)=1/2"];
  assert.deepEqual(through('1', [{ ops, max: 4 }, { ops, max: 2 }, { ops, max: 0 }], conds).map(([, w]) => w), ['|NN|P|']);
});
test('tide: four waves touch zero from above, and one has its top at 0', () => {
  const S = 'f(x+pi/2)', zones = [{ ops: { S }, use: { Z: 'f-f(0)', N: '-f' }, max: 6 }, { ops: {} }, { ops: {} }], conds = ['f>=0', 'f(0)=2', 'f(pi)=0'];
  assert.equal(new Set(through('cos(x)', zones.slice(0, 1), conds).map(([f]) => E.str(f))).size, 4); const ways = through('cos(x)', zones, conds); assert.ok(ways.length); assert.ok(ways.every(([f]) => E.same(f, formula('1+cos(x)'))));
});
test('peaks: one product for each peak', () => {
  const ops = { X: 'x*f', M: 'f(1-x)' }, conds = ["f'(1/3)=0", "f'(3/4)=0", 'f(2)=-8'];
  assert.deepEqual(through('x', [{ ops, max: 5 }, { ops, max: 3 }, { ops, max: 0 }], conds).map(([f]) => E.str(f)), ['x³−x⁴']);
});
test('gap: several parabolas with the same roots, and one with the depth', () => {
  const P = 'f-1', H = 'f/2', zones = [{ ops: { P, H }, max: 5 }, { ops: { S: 'f(x-1)' }, max: 4 }, { ops: {} }], conds = ['f(2)=0', 'f(1)=0', 'f(3)=-2'];
  assert.ok(through('x^2', zones.slice(0, 2), conds).length > 3); assert.deepEqual(through('x^2', zones, conds).map(([, w]) => w), ['|HPP|SSS|']);
});
test('twomirrors: one order of the seven operators opens the door', () => {
  const found = [], go = (f, left, way) => {
    if (E.isZero(applyToNumber(f, number('-4')))) found.push(way.length);
    for (const op of left) { const r = applyOperator(op, f); if (r.ok && !E.isZero(r.f)) go(r.f, left.filter(o => o !== op), [...way, op]); }
  };
  go(formula('2x'), opsOf('twomirrors'), []); assert.deepEqual(found, [7]);
});
test('lowerlimit: only hits by turns build the cube', () => {
  const I = 'int(f)', Z = 'f-f(1)', zones = [{ ops: { I, Z }, max: 5 }, { ops: {}, use: { I } }, { ops: { I, Z }, max: 1 }], conds = ['f(1)=0', "f'(1)=0", 'f(0)=-1/6'];
  assert.ok(through('1', zones.slice(0, 1), conds).length > 4); const ways = through('1', zones, conds); assert.ok(ways.length); assert.ok(ways.every(([f]) => E.same(f, formula('(x-1)^3/6'))), ways.map(([, w]) => w).join());
});
test('farther: the slope decides how far the fixed point moves', () => {
  const ops = { H: '(f+x)/2', P: 'f+1' }, conds = ['f(7)=7', 'f(15)=15', 'f(-1)=1'], ways = through('1', [{ ops, max: 6 }, { ops, max: 2 }, { ops: {} }], conds);
  assert.ok(through('1', [{ ops, max: 6 }], conds).length > 4); assert.ok(ways.length); assert.ok(ways.every(([f]) => E.same(f, formula('7x/8+15/8'))));
});
test('inflection: one cubic with three roots in equal steps', () => {
  const S = 'f(x-1)', L = 'f+x', zones = [{ ops: { S, L }, use: { T: 'f-3x^2' }, max: 5 }, { ops: {} }, { ops: {} }], conds = ["f''(2)=0", 'f(2)=0', 'f(1)=0'];
  assert.ok(through('x^3', zones.slice(0, 1), conds).length > 20); assert.deepEqual(through('x^3', zones, conds).map(([f]) => E.str(f)), ['x³−6x²+11x−6']);
});
test('signpairs: the signs come in pairs, and the hits all have to be of one monster', () => {
  const T = 'x*f(-x)', ops = { T, P: 'f+1' }; let f = formula('1'); const signs = []; for (let k = 0; k < 8; k++) { signs.push(satisfies('f(1)=1', f) ? 1 : -1); f = applyOperator(T, f).f; }
  assert.deepEqual(signs, [1, 1, -1, -1, 1, 1, -1, -1]);
  assert.deepEqual(through('x+1', [{ ops, max: 4 }, { ops, max: 2 }, { ops: { T }, max: 1 }], ['f(1)=-2', 'f(-1)=2', 'f(2)=48']).map(([, w]) => w), ['|TT|T|T']);
});
test('steepness: four waves of slope 8, and one of them with height 2', () => {
  const zones = [{ ops: { G: '2f', W: 'f(2x)' }, max: 5 }, { ops: {} }, { ops: {} }], conds = ["f'(0)=8", 'f<=2', 'f(pi/8)=2'];
  assert.deepEqual([1, 2, 3].map(k => through('sin(x)', zones.slice(0, k), conds).length), [4, 2, 1]);
});
test('meanstep: one order of the six operators opens the door', () => {
  const found = [], go = (f, left, way) => {
    if (E.isZero(applyToNumber(f, number('-4')))) found.push(way.length);
    for (const op of left) { const r = applyOperator(op, f); if (r.ok && !E.isZero(r.f)) go(r.f, left.filter(o => o !== op), [...way, op]); }
  };
  go(formula('2x'), opsOf('meanstep'), []); assert.deepEqual(found, [6]);
});
test('rootcount: the factor shows the shortest way', () => {
  const X = 'x*f', D = "f'", zones = [{ ops: { X, D }, use: { M: 'f-int(f)' }, max: 4 }, { ops: { D }, max: 3 }, { ops: { D }, max: 2 }], conds = ['f(4)=0', 'f(2)=0', 'f(0)=6'];
  assert.ok(through('x^2', zones.slice(0, 2), conds).length > 3); assert.deepEqual(through('x^2', zones, conds).map(([f]) => E.str(f)), ['6−6x']);
});
test('triangular: four ways to 6 at 2, and one of them to 10 at 4', () => {
  const P = 'f+1', zones = [{ ops: { T: 'f*(f+1)/2', P }, max: 4 }, { ops: { M: 'f(x-1)' }, max: 3 }, { ops: {} }], conds = ['f(2)=6', 'f(-1)=0', 'f(4)=10'];
  assert.equal(through('x', zones.slice(0, 1), conds).length, 4); assert.deepEqual(through('x', zones, conds).map(([, w]) => w), ['|PT|M|']);
});
test('staircase: the line before the wave is changed', () => {
  const zones = [{ ops: { L: 'f+x', W: 'f(2x)', H: 'f/2' }, max: 5 }, { ops: {} }, { ops: {} }], conds = ['f(x+2pi)-f=2pi', 'f(x+pi)-f=pi', 'f(pi/4)=pi/4+1/2'];
  assert.ok(through('sin(x)', zones.slice(0, 2), conds).length > 4); assert.ok(satisfies(conds[1], formula('x+sin(2x)/2')));
  const ways = through('sin(x)', zones, conds); assert.ok(ways.length); assert.ok(ways.every(([f]) => E.same(f, formula('x+sin(2x)/2'))));
});
test('consecutive: a double root is made of two hits only', () => {
  const A = 'f*f(x+1)', zones = [{ ops: { S: 'f(x+1)' }, use: { A, a: A }, max: 3 }, { ops: { B: 'f(x-1)' }, max: 2 }], conds = ['f(-2)=0', "f'(0)=0"];
  assert.ok(through('x', zones.slice(0, 1), conds).length > 3); assert.ok(through('x', zones, conds).every(([f]) => E.str(f) === 'x⁴−x²')); assert.ok(satisfies('f(2)=12', formula('x^4-x^2')));
});
test('minusarea: one order of the six operators opens the door', () => {
  const found = [], go = (f, left, way) => {
    if (E.isZero(applyToNumber(f, number('3/2')))) found.push(way.length);
    for (const op of left) { const r = applyOperator(op, f); if (r.ok && !E.isZero(r.f)) go(r.f, left.filter(o => o !== op), [...way, op]); }
  };
  go(formula('x^2'), opsOf('minusarea'), []); assert.deepEqual(found, [6]);
});
test('ladder: up four rungs and down two', () => {
  const H = "x*f-f'", D = "f'", zones = [{ ops: { H, D }, max: 4 }, { ops: { D, H }, max: 1 }, { ops: { D }, max: 1 }];
  assert.deepEqual(through('1', zones, ['f(0)=3', 'f(1)=-8', 'f(1)=0']).map(([, w]) => w), ['|HHHH|D|D']); const r = applyOperator(D, formula('1')); assert.ok(!r.ok || E.isZero(r.f));
});
test('modthree: without the operator the value at 0 is never a multiple of three', () => {
  const P = 'f+3', G = '2f', all = words([[formula('x+1'), '']], { P, G }, 6); assert.ok(all.every(([f]) => [3, 6, 9, 12, 15, 18, 24].every(v => !satisfies(`f(0)=${v}`, f))));
  const zones = [{ ops: { P, G }, use: { U: 'f+1' }, max: 5 }, { ops: { P }, max: 0 }, { ops: {} }], conds = ['f(0)=12', 'f(1)=16', 'f(2)=20'];
  assert.equal(through('x+1', zones.slice(0, 1), conds).length, 3); assert.deepEqual(through('x+1', zones, conds).map(([, w]) => w), ['|GPUG||']);
});
test('radians: one derivative and one division', () => {
  const D = "f'", N = 'f/pi', zones = [{ ops: { D, N }, use: { P: 'f(pi*x)' }, max: 3 }, { ops: { D, N }, max: 2 }, { ops: {} }], conds = ['f(1)=0', 'f(0)=1', 'f(1)=-1'];
  assert.ok(through('sin(x)', zones.slice(0, 1), conds).length > 3); const ways = through('sin(x)', zones, conds); assert.ok(ways.length); assert.ok(ways.every(([f]) => E.same(f, formula('cos(pi*x)'))));
});
test('amgm: no halving, and the lowest point at 1', () => {
  const A = 'f+1/f', G = 'f/2', zones = [{ ops: { G }, use: { A }, max: 4 }, { ops: { S: 'f(x-1)', G }, max: 2 }, { ops: { G }, use: { A }, max: 2 }], conds = ['f>=2', 'f(1)=2', 'f(1)=5/2'];
  assert.ok(through('exp(x)', zones.slice(0, 1), conds).length > 2); assert.deepEqual(through('exp(x)', zones, conds).map(([, w]) => w), ['|A|S|A']);
});
test('tangenttool: one order of the six operators opens the door', () => {
  const found = [], go = (f, left, way) => {
    if (E.isZero(applyToNumber(f, number('3/2')))) found.push(way.length);
    for (const op of left) { const r = applyOperator(op, f); if (r.ok && !E.isZero(r.f)) go(r.f, left.filter(o => o !== op), [...way, op]); }
  };
  go(formula('x+1'), opsOf('tangenttool'), []); assert.deepEqual(found, [6]);
});
test('ratevalue: one square before the derivatives', () => {
  const D = "f'", Q = 'f^2', conds = ['f(0)=8', "f'(0)=4", "f''(0)=2"];
  assert.deepEqual(through('exp(x)', [{ ops: { D }, use: { Q, q: Q }, max: 5 }, { ops: { H: 'f(x/2)' }, max: 3 }, { ops: {} }], conds).map(([f]) => E.str(f)), [E.str(formula('8exp(x/2)'))]);
});
test('parts: what is left alone dies of the other monster', () => {
  const O = 'f-f(-x)', X = 'f+f(-x)', R = 'f(x+pi/2)', kills = (op, f) => { const r = applyOperator(op, formula(f)); return !r.ok || E.isZero(r.f); };
  assert.ok(kills(X, 'sin(x)') && kills(O, 'cos(x)') && !kills(O, 'sin(x)'));
  const ways = through('sin(x)+cos(x)', [{ ops: { E: X }, use: { M: 'f(-x)', O }, max: 4 }, { ops: { R, O }, max: 3 }, { ops: {} }], ['f(pi/2)=-2', 'f(pi/2)=4', 'f(0)=0']).map(([, w]) => w); assert.ok(ways.length); assert.ok(ways.every(w => w.endsWith('|RRO|')), ways.join());
});
test('chordline: only the chord of the square comes back to zero', () => {
  const P = 'f+1', Q = 'f^2', L = 'f(0)+x*(f(1)-f(0))', zones = [{ ops: { P, Q }, use: { L }, max: 5 }, { ops: { P }, max: 3 }, { ops: {} }], conds = ['f(2)=7', 'f(-1)=0', 'f(0)=3'];
  assert.ok(through('x', zones.slice(0, 1), conds).length > 2); const ways = through('x', zones, conds); assert.ok(ways.length); assert.ok(ways.every(([f]) => E.str(f) === '3x+3'));
});
test('fibonacci: the pair (3, 5)', () => {
  const ops = { M: 'f(1-x)', A: 'f+x*f(0)' }, conds = ['f(1)=3', 'f(1)=5', 'f(0)=3'];
  assert.equal(through('x', [{ ops, max: 7 }], conds).length, 3); const ways = through('x', [{ ops, max: 7 }, { ops, max: 3 }, { ops: {} }], conds); assert.deepEqual(ways.map(([f]) => E.str(f)), ['2x+3']); assert.ok(ways[0][1].startsWith('|MAAMA|'));
});
test('chordtool: one order of the seven operators opens the door', () => {
  const found = [], go = (f, left, way) => {
    if (E.isZero(applyToNumber(f, number('3')))) found.push(way.length);
    for (const op of left) { const r = applyOperator(op, f); if (r.ok && !E.isZero(r.f)) go(r.f, left.filter(o => o !== op), [...way, op]); }
  };
  go(formula('2x'), opsOf('chordtool'), []); assert.deepEqual(found, [7]);
});
test('bell: five bells through the first gate, and the centre 4 at the end', () => {
  const ops = { S: 'f(x-1)', H: 'f(x/2)' }, conds = ["f''(4)=0", "f''(8)=0", "f'(4)=0"], zones = [{ ops, max: 4 }, { ops, max: 2 }, { ops: {} }];
  assert.equal(through('exp(-x^2/2)', zones.slice(0, 1), conds).length, 5); assert.deepEqual(through('exp(-x^2/2)', zones, conds).map(([, w]) => w), ['|SH|H|']);
});
test('flatwave: the slopes cancel at 0 and then at π', () => {
  const S = 'f(x+pi)', zones = [{ ops: { S }, use: { U: 'f(2x)-2f', V: 'f(2x)+2f' }, max: 4 }, { ops: { S }, max: 2 }, { ops: {} }], ways = through('sin(x)', zones, ["f'(0)=0", "f'(pi)=0", 'f(pi/2)=4']);
  assert.ok(ways.length); assert.ok(ways.every(([f]) => E.same(f, formula('4sin(x)+sin(4x)'))));
});
test('rising: the square before the integral', () => {
  const D = "f'", I = 'int(f)', Q = 'f^2', zones = [{ ops: { D, Q, I }, max: 4 }, { ops: { D }, max: 2 }, { ops: { I, D }, max: 2 }], conds = ["f'>=0", 'f(3)=3', 'f(1)=1/4'];
  assert.ok(!satisfies(conds[0], formula('1-x'))); assert.ok(through('1-x', zones.slice(0, 1), conds).length > 9); assert.deepEqual(through('1-x', zones, conds).map(([, w]) => w), ['|QI||I']);
});
test('balanced: no parabola passes, and the cube about 1 does', () => {
  const S = 'f(x-1)', L = 'x*f', zones = [{ ops: { S, L }, max: 5 }, { ops: { S }, max: 2 }, { ops: { S, L }, max: 2 }], conds = ['f(0)+f(2)=2f(1)', 'f(3)=8', 'f(2)=2'];
  for (const f of ['x^2', '(x-1)^2', '3x^2-7x+5']) assert.ok(!satisfies(conds[0], formula(f))); assert.deepEqual(through('x^2', zones, conds).map(([, w]) => w.slice(0, 5)), ['|LS||']);
});
test('oddpart: one order of the seven operators opens the door', () => {
  const found = [], go = (f, left, way) => {
    if (E.isZero(applyToNumber(f, number('-3')))) found.push(way.length);
    for (const op of left) { const r = applyOperator(op, f); if (r.ok && !E.isZero(r.f)) go(r.f, left.filter(o => o !== op), [...way, op]); }
  };
  go(formula('x^2'), opsOf('oddpart'), []); assert.deepEqual(found, [7]);
});
const onlyEnd = (id, from, zones, conds, end, first) => test(`${id}: many ways through the first gate, and one function at the end`, () => {
  assert.ok(through(from, zones.slice(0, 1), conds).length >= first); const ways = through(from, zones, conds); assert.ok(ways.length); assert.ok(ways.every(([f]) => E.same(f, formula(end))), ways.map(([f]) => E.str(f)).join());
});
{ const X = 'x*f', D = "f'", I = 'int(f)', M = 'f-1', S = 'f(x+1)', Q = 'f^2', P = 'f+1', V = 'e^x*f', N = 'f(-x)', R = 'f(1-x)', W = 'f(2x)', H = 'f(x/2)';
  onlyEnd('heights', 'x', [{ ops: { X, D }, max: 5 }, { ops: { X, D }, max: 3 }, { ops: { I, X, D }, max: 4 }], ['f(1)=2', 'f(1)=12', 'f(1)=5'], '5x^4', 4);
  onlyEnd('gearshift', 'sin(x)', [{ ops: { D, H }, use: { W, w: W }, max: 5 }, { ops: { D, H }, max: 3 }, { ops: { D }, use: { W }, max: 3 }], ['f(0)=4', 'f(pi)=4', 'f(0)=8'], '8cos(2x)', 3);
  onlyEnd('innerouter', 'x', [{ ops: { M, S }, use: { Q }, max: 5 }, { ops: { M, S }, max: 4 }, { ops: { M }, use: { Q }, max: 4 }], ['f(0)=3', 'f(2)=2', 'f(0)=8'], 'x^4-6x^2+8', 3);
  onlyEnd('putoncoat', 'x', [{ ops: { V, D, N }, max: 4 }, { ops: { V, D, N }, max: 3 }, { ops: { V, D, N }, max: 3 }], ['f(1)=0', 'f(0)=0', 'f(1)=2'], 'x+1', 5);
  onlyEnd('rebuild', 'x', [{ ops: { P, D }, use: { Q, q: Q }, max: 5 }, { ops: { P, D }, max: 4 }, { ops: { P, D }, max: 4 }], ['f(0)=4', 'f(0)=2', 'f(0)=1'], '24x+1', 8);
  onlyEnd('turnclimb', 'x', [{ ops: { R, X, D }, max: 5 }, { ops: { X, D }, max: 4 }, { ops: { R, D }, max: 4 }], ["f'(0)=2", 'f(1)=3', 'f(0)=1'], '1-8x', 6); }
{ const A = "f+f'", B = "f-f'", D = "f'", I = 'int(f)', W = 'f(2x)', V = 'inv(f)', G = '2f', P = 'f+1', M = 'f-1', S = 'f(x+1)', Q = 'f^2';
  onlyEnd('sumdiff', 'x^2', [{ ops: { B, D }, use: { A, a: A }, max: 4 }, { ops: { A, D }, max: 4 }, { ops: { B, D }, max: 4 }], ['f(0)=-4', 'f(1)=6', 'f(1)=0'], '2x-2', 2);
  onlyEnd('thereback', 'sin(x)', [{ ops: { D, W, I }, max: 4 }, { ops: { D, I }, use: { W }, max: 4 }, { ops: { I, D }, max: 3 }], ['f(pi)=1', 'f(pi/2)=2', 'f(pi/2)=-1'], '(cos(2x)-1)/2', 4);
  onlyEnd('exppoly', 'exp(x)', [{ ops: { M, D }, use: { Q }, max: 5 }, { ops: { D, M }, max: 4 }, { ops: { M, D }, max: 4 }], ["f'(0)=0", 'f(0)=4', 'f(0)=1'], '8exp(2x)-4exp(x)-3', 5);
  onlyEnd('undoorder', 'x', [{ ops: { P, V, G }, max: 5 }, { ops: { P, V, G }, max: 3 }, { ops: { P, G }, max: 3 }], ['f(2)=0', 'f(1)=2', 'f(0)=9'], 'x+9', 5);
  onlyEnd('squareinside', 'x+1', [{ ops: { M, S }, use: { E: 'f(x^2)' }, max: 5 }, { ops: { M, S }, max: 4 }, { ops: { M, S }, max: 4 }], ['f(0)=0', 'f(3)=12', 'f(0)=4'], 'x^2+6x+4', 3); }
test('roundtrip: one order of the six operators opens the door', () => {
  const found = [], go = (f, left, way) => {
    if (E.isZero(applyToNumber(f, number('2')))) found.push(way.length);
    for (const op of left) { const r = applyOperator(op, f); if (r.ok && !E.isZero(r.f)) go(r.f, left.filter(o => o !== op), [...way, op]); }
  };
  go(formula('x^2'), opsOf('roundtrip'), []); assert.deepEqual(found, [6]);
});
{ const D = "f'", W = 'f(2x)', G = '2f', P = 'f+1', S = 'f(x+1)', X = 'x*f', K = "f+f''", L = 'f+x', A = 'f(x+1)-f', B = 'x-f', V = '(f+f(-x))/2';
  onlyEnd('silenced', 'sin(x)', [{ ops: { D, K }, use: { X }, max: 5 }, { ops: { K }, use: { X }, max: 3 }, { ops: { K, D }, max: 3 }], ['f(pi)=pi', 'f(pi/2)=0', 'f(pi)=4'], '-4cos(x)', 4);
  onlyEnd('linewave', 'sin(x)', [{ ops: { L, D }, use: { W, w: W }, max: 5 }, { ops: { D, L }, max: 3 }, { ops: {}, use: { D, W, d: D }, max: 3 }], ['f(pi)=2pi', 'f(pi/2)=pi/2', 'f(pi/2)=-2'], '2cos(2x)', 8);
  onlyEnd('stepcalc', 'x', [{ ops: { S, A }, use: { X, x: X }, max: 5 }, { ops: { A }, use: { X, x: X }, max: 4 }, { ops: { A }, use: { X }, max: 3 }], ['f(0)=4', 'f(1)=1', 'f(0)=6'], '6x+6', 8);
  onlyEnd('lineminus', 'x', [{ ops: { P, G, B }, max: 4 }, { ops: { P, G }, max: 3 }, { ops: { B, G }, max: 3 }], ['f(0)=2', 'f(0)=9', 'f(1)=9'], '18-9x', 6);
  onlyEnd('evenstep', 'x^2', [{ ops: { S, V }, use: { X }, max: 5 }, { ops: { S, V }, use: { X }, max: 4 }, { ops: { S, V }, max: 3 }], ['f(0)=2', 'f(0)=3', 'f(0)=9'], '3x^2+6x+9', 6); }
test('thirdout: one order of the seven operators opens the door', () => {
  const found = [], go = (f, left, way) => {
    if (E.isZero(applyToNumber(f, number('-3')))) found.push(way.length);
    for (const op of left) { const r = applyOperator(op, f); if (r.ok && !E.isZero(r.f)) go(r.f, left.filter(o => o !== op), [...way, op]); }
  };
  go(formula('2x'), opsOf('thirdout'), []); assert.deepEqual(found, [7]);
});
{ const D = "f'", P = 'f+1', S = 'f(x+1)', X = 'x*f', O = 'f-f(-x)', R = 'f(x+pi/2)', I = '1+int(f)', Q = 'f^2', M = 'f(1-x)', N = 'f-1', U = 'f*f(-x)', H = "x*f-f'";
  onlyEnd('heightphase', 'sin(x)', [{ ops: { P, R, O }, max: 5 }, { ops: { R, O }, max: 4 }, { ops: { P, R }, max: 3 }], ['f(0)=4', 'f(pi)=2', 'f(pi)=-1'], '2cos(x)+1', 5);
  onlyEnd('splitpowers', '1', [{ ops: { D }, use: { X, x: X, y: X, I, i: I }, max: 4 }, { ops: { X, D }, max: 3 }, { ops: { D }, use: { X }, max: 3 }], ['f(1)=2', 'f(1)=4', 'f(0)=2'], '36x^2+2', 6);
  onlyEnd('mirrorinside', 'x', [{ ops: { N, M }, use: { Q }, max: 5 }, { ops: { N, M }, use: { Q }, max: 3 }, { ops: { N, M }, max: 3 }], ['f(2)=1', 'f(3)=0', 'f(-1)=2'], '(x^2-3)^2-2', 4);
  onlyEnd('pairshift', 'x', [{ ops: { S, N }, use: { U, u: U }, max: 5 }, { ops: { S, N }, max: 3 }, { ops: { S, N }, max: 3 }], ['f(-1)=0', 'f(1)=-3', 'f(1)=4'], '((x+1)^2-1)^2-5', 8);
  onlyEnd('movedladder', 'x', [{ ops: { S, D }, use: { H, h: H, k: H }, max: 4 }, { ops: { D }, use: { H, h: H }, max: 4 }, { ops: { S }, use: { H }, max: 3 }], ['f(1)=6', 'f(1)=0', "f'(0)=2"], '2x^3+8x^2+2x-8', 3); }
test('crossline: one order of the six operators opens the door', () => {
  const found = [], go = (f, left, way) => {
    if (E.isZero(applyToNumber(f, number('3/2')))) found.push(way.length);
    for (const op of left) { const r = applyOperator(op, f); if (r.ok && !E.isZero(r.f)) go(r.f, left.filter(o => o !== op), [...way, op]); }
  };
  go(formula('x+1'), opsOf('crossline'), []); assert.deepEqual(found, [6]);
});
{ const D = "f'", P = 'f+1', S = 'f(x+1)', X = 'x*f', R = 'f(x+pi/2)', I = 'int(f)', Q = 'f^2', M = 'f-1', G = '2f', H = 'f/2', N = '1-f', T = 'x*f(-x)';
  onlyEnd('highground', 'cos(x)', [{ ops: { R, G }, use: { I, i: I, j: I }, max: 5 }, { ops: { R, G }, max: 3 }, { ops: { R }, use: { I, i: I }, max: 2 }], ['f(0)=2', 'f(pi/2)=2', 'f(pi)=pi'], 'x+sin(x)', 3);
  onlyEnd('halvesquares', 'x', [{ ops: { P, H }, use: { Q, q: Q }, max: 5 }, { ops: { P, H }, use: { Q }, max: 3 }, { ops: { H, P }, max: 3 }], ['f(0)=4', 'f(0)=9', 'f(2)=2'], '(x+6)^2/32', 8);
  onlyEnd('slopefromone', 'x', [{ ops: { G, M }, use: { I, i: I }, max: 4 }, { ops: { G, M }, max: 3 }, { ops: { M }, use: { I }, max: 3 }], ["f'(0)=-1", 'f(1)=3', 'f(-1)=8'], '8x^2-4x-4', 6);
  onlyEnd('complementup', 'x', [{ ops: { N, D }, use: { X, x: X, y: X }, max: 4 }, { ops: { X, N }, max: 3 }, { ops: { N, D }, max: 3 }], ["f'(1)=0", 'f(1/2)=1', 'f(1)=6'], '4x+2', 4);
  onlyEnd('turnedproduct', 'x', [{ ops: { P, S }, use: { T, t: T, u: T }, max: 4 }, { ops: { P }, use: { T, t: T }, max: 3 }, { ops: { P, S }, use: { T }, max: 3 }], ['f(-1)=2', 'f(2)=0', 'f(1)=9'], 'x^4+4x^3+3x^2+1', 5); }
test('fourroots: one order of the six operators opens the door', () => {
  const found = [], go = (f, left, way) => {
    if (E.isZero(applyToNumber(f, number('-4')))) found.push(way.length);
    for (const op of left) { const r = applyOperator(op, f); if (r.ok && !E.isZero(r.f)) go(r.f, left.filter(o => o !== op), [...way, op]); }
  };
  go(formula('x+1'), opsOf('fourroots'), []); assert.deepEqual(found, [6]);
});
{ const D = "f'", P = 'f+1', S = 'f(x+1)', X = 'x*f', Q = 'f^2', M = 'f-1', N = '1-f', W = 'f(2x)', A = 'f+x', L = 'f*(x-1)', C = 'f(1)-f', B = 'f+f(1-x)';
  onlyEnd('oneminuswave', 'sin(x)', [{ ops: { D, N }, use: { W, w: W }, max: 4 }, { ops: { D, N }, max: 3 }, { ops: { D }, use: { W }, max: 3 }], ['f(pi/2)=2', 'f(0)=2', 'f(0)=-4'], '-4cos(2x)', 4);
  onlyEnd('backtoone', 'x', [{ ops: { A, D }, use: { X, x: X }, max: 4 }, { ops: { D }, use: { X, x: X, y: X }, max: 4 }, { ops: { D }, use: { X, x: X }, max: 4 }], ['f(1)=4', 'f(1)=1', "f'(0)=6"], '6x', 8);
  onlyEnd('tripleroot', 'x', [{ ops: { P, D }, use: { L, l: L, m: L }, max: 4 }, { ops: { P, D }, max: 4 }, { ops: { D, P }, max: 4 }], ['f(0)=-1', 'f(0)=4', 'f(2)=26'], '12x^2-12x+2', 8);
  onlyEnd('fromone', 'x', [{ ops: { S, C }, use: { Q }, max: 5 }, { ops: { S }, use: { Q, C }, max: 3 }, { ops: { C, S }, max: 3 }], ['f(1)=-3', 'f(-1)=1', 'f(2)=8'], 'x^2+2x', 2);
  onlyEnd('aroundhalf', 'x', [{ ops: { M, B }, use: { X, x: X }, max: 4 }, { ops: { M, B }, use: { X }, max: 3 }, { ops: { M, B }, use: { X }, max: 3 }], ['f(-2)=9', 'f(2)=0', 'f(2)=2'], '4x^4-8x^3+4x-6', 1); }
test('halfsum: one order of the seven operators opens the door', () => {
  const found = [], go = (f, left, way) => {
    if (E.isZero(applyToNumber(f, number('-4')))) found.push(way.length);
    for (const op of left) { const r = applyOperator(op, f); if (r.ok && !E.isZero(r.f)) go(r.f, left.filter(o => o !== op), [...way, op]); }
  };
  go(formula('x^2'), opsOf('halfsum'), []); assert.deepEqual(found, [7]);
});
{ const D = "f'", P = 'f+1', S = 'f(x+1)', X = 'x*f', A = 'f+x', V = 'f+f(-x)', J = "x*f'-f", C = 'f*f(1-x)', B = 'f+f(0)', G = 'f-x';
  onlyEnd('evenline', 'sin(x)', [{ ops: { D, A, V }, max: 4 }, { ops: { A, D }, use: { V, v: V }, max: 3 }, { ops: { D, V }, max: 3 }], ['f(pi/2)=pi/2', 'f(pi)=1', 'f(pi/2)=-4'], '-4sin(x)', 5);
  onlyEnd('tangentcut', 'x', [{ ops: { S, J }, use: { X, x: X }, max: 4 }, { ops: { S }, use: { X }, max: 3 }, { ops: { S, J }, use: { X }, max: 3 }], ['f(1)=2', 'f(0)=4', 'f(0)=2'], '2x^2+4x+2', 5);
  onlyEnd('symmetricsquare', 'x', [{ ops: { P, D }, use: { C, c: C }, max: 4 }, { ops: { P }, use: { C }, max: 4 }, { ops: { P }, use: { D, d: D }, max: 3 }], ['f(1)=0', 'f(1/2)=9', 'f(0)=1'], '192x^2-192x+1', 5);
  onlyEnd('constantonly', 'x', [{ ops: { S, G, B }, max: 4 }, { ops: { B, G }, max: 3 }, { ops: { B, G }, max: 3 }], ['f(0)=1', 'f(0)=2', 'f(1)=12'], '16-4x', 4); }
test('mirroredfour: one order of the six operators opens the door', () => {
  const found = [], go = (f, left, way) => {
    if (E.isZero(applyToNumber(f, number('4')))) found.push(way.length);
    for (const op of left) { const r = applyOperator(op, f); if (r.ok && !E.isZero(r.f)) go(r.f, left.filter(o => o !== op), [...way, op]); }
  };
  go(formula('x'), opsOf('mirroredfour'), []); assert.deepEqual(found, [6]);
});
{ const I = 'int(f)', M = 'f(1-x)', G = '2f', T = '3f', H = 'f/2', P = 'f+1', K = 'f+f(x+pi)', W = 'f(2x)';
  onlyEnd('turnedarea', 'x', [{ ops: { G }, use: { M, m: M, n: M, I, i: I }, max: 5 }, { ops: { M, G }, use: { I, i: I }, max: 3 }, { ops: { G }, use: { I, M }, max: 3 }], ['f(2)=0', 'f(-2)=0', 'f(0)=2'], '2x^4/3-8x^3/3+2', 4);
  onlyEnd('threehalves', 'x', [{ ops: { P, T, H }, max: 5 }, { ops: { P, H }, max: 4 }, { ops: { H, T }, max: 4 }], ['f(0)=2', 'f(0)=5', 'f(2)=1'], '3x/16+5/8', 8);
  onlyEnd('doubledoffset', 'cos(x)', [{ ops: { K, P }, use: { W, w: W }, max: 4 }, { ops: { P, K }, max: 4 }, { ops: { K, P }, max: 3 }], ['f(0)=4', 'f(pi/2)=-1', 'f(pi/2)=-4'], '16cos(2x)+12', 6); }
test('arearoot: one order of the six operators opens the door', () => {
  const found = [], go = (f, left, way) => {
    if (E.isZero(applyToNumber(f, number('-3')))) found.push(way.length);
    for (const op of left) { const r = applyOperator(op, f); if (r.ok && !E.isZero(r.f)) go(r.f, left.filter(o => o !== op), [...way, op]); }
  };
  go(formula('x'), opsOf('arearoot'), []); assert.deepEqual(found, [6]);
});
{ const I = 'int(f)', X = 'x*f', M = 'f-1', V = 'f+f(2-x)', A = 'f+f(x+1)', B = '|f|', G = '2f', T = 'f-2', R = 'f(x+pi/2)', D = "f'", S = 'f(x+1)';
  onlyEnd('aroundone', 'x', [{ ops: { M, V }, use: { X, x: X }, max: 4 }, { ops: { M, V }, use: { X }, max: 3 }, { ops: { M, V }, max: 3 }], ['f(1)=3', 'f(0)=-2', 'f(0)=5'], '6x^2-12x+5', 4);
  onlyEnd('sumneighbour', 'x', [{ ops: { M, A }, use: { X, x: X }, max: 4 }, { ops: { M }, use: { X }, max: 4 }, { ops: { M, A }, max: 3 }], ['f(-1)=2', 'f(1)=8', 'f(0)=2'], '8x^3+20x^2+24x+2', 6);
  onlyEnd('foldscale', 'x', [{ ops: { T, B, G }, max: 4 }, { ops: { T, G }, max: 3 }, { ops: { T, B, G }, max: 3 }], ['f(3)=0', 'f(0)=4', 'f(1)=12'], '16abs(abs(x-2)-7/4)', 5);
  onlyEnd('countcosines', 'cos(x)', [{ ops: { R, D }, use: { X }, max: 4 }, { ops: { D }, use: { X }, max: 3 }, { ops: { D, R }, max: 1 }], ['f(pi/2)=pi/2', 'f(pi)=pi', 'f(pi)=4'], 'x*sin(x)-4cos(x)', 4);
  onlyEnd('areashift', 'x', [{ ops: { S, D }, use: { I, i: I }, max: 4 }, { ops: { S, D }, max: 4 }, { ops: { S, D }, use: { I }, max: 3 }], ['f(-1)=0', 'f(1)=6', 'f(1)=2'], 'x+1', 6); }
test('mirrorfactor: one order of the six operators opens the door', () => {
  const found = [], go = (f, left, way) => {
    if (E.isZero(applyToNumber(f, number('4')))) found.push(way.length);
    for (const op of left) { const r = applyOperator(op, f); if (r.ok && !E.isZero(r.f)) go(r.f, left.filter(o => o !== op), [...way, op]); }
  };
  go(formula('x-1'), opsOf('mirrorfactor'), []); assert.deepEqual(found, [6]);
});
{ const I = 'int(f)', X = 'x*f', M = 'f-1', V = 'f+f(1-x)', D = "f'", C = 'f(1)-f', W = 'f(2x)';
  onlyEnd('flipclimb', 'x^2', [{ ops: { C, D }, use: { X, x: X, y: X }, max: 4 }, { ops: { C, D }, use: { X, x: X }, max: 3 }, { ops: { C, D }, use: { X }, max: 3 }], ['f(0)=1', 'f(1)=12', 'f(0)=4'], '4-64x^3', 5);
  onlyEnd('centrepoint', 'x', [{ ops: { V }, use: { X, x: X, y: X, I }, max: 5 }, { ops: { V }, use: { I, i: I }, max: 3 }, { ops: { V }, use: { I, i: I, j: I }, max: 3 }], ['f(1)=2', "f'(1)=0", 'f(0)=1/2'], 'x^2-x+1/2', 8);
  onlyEnd('ratesdouble', 'exp(x)', [{ ops: { M, D }, use: { W, w: W }, max: 5 }, { ops: { D, M }, use: { W }, max: 3 }, { ops: { D, M }, max: 3 }], ['f(0)=-2', 'f(0)=1', 'f(0)=6'], '8exp(4x)-2', 3); }
test('productodd: one order of the six operators opens the door', () => {
  const found = [], go = (f, left, way) => {
    if (E.isZero(applyToNumber(f, number('-4')))) found.push(way.length);
    for (const op of left) { const r = applyOperator(op, f); if (r.ok && !E.isZero(r.f)) go(r.f, left.filter(o => o !== op), [...way, op]); }
  };
  go(formula('x+1'), opsOf('productodd'), []); assert.deepEqual(found, [6]);
});
{ const X = 'x*f', D = "f'", Q = 'f^2', M = 'f-1', S = 'f(x+1)', G = '2f', P = 'f+1', I = 'int(f)', R = 'x*f-int(f)', F = 'f(x+f(0))', A = "f'-f", B = 'x^2-f', T = 'f(1)*f', N = "f-f'";
  onlyEnd('rectangleleft', 'x', [{ ops: { R, D }, use: { X, x: X }, max: 5 }, { ops: { R, D }, max: 4 }, { ops: { R, D }, max: 4 }], ['f(1)=3/2', 'f(1)=6', 'f(1)=8'], '8x^3', 3);
  onlyEnd('ownstep', 'x', [{ ops: { M, F }, use: { Q, q: Q }, max: 4 }, { ops: { M, F }, max: 3 }, { ops: { M, F }, max: 4 }], ['f(-1)=1', 'f(2)=1', 'f(3)=0'], '((x-1)^2-2)^2-4', 5);
  onlyEnd('undercoat', 'x*exp(x)', [{ ops: { D, A }, use: { X, x: X }, max: 5 }, { ops: { D, A }, use: { X }, max: 4 }, { ops: { D, A }, max: 4 }], ['f(-3)=0', "f'(0)=2", 'f(0)=6'], '(2x+6)*exp(x)', 4);
  onlyEnd('otherparabola', 'x', [{ ops: { G, B, S }, max: 4 }, { ops: { G, B }, max: 3 }, { ops: { S, B }, max: 4 }], ['f(0)=-2', 'f(1)=4', 'f(0)=9'], '5x^2+18x+9', 7);
  onlyEnd('slopebound', 'x', [{ ops: { P, N }, use: { I, i: I }, max: 4 }, { ops: { P, N }, use: { I }, max: 3 }, { ops: { P }, use: { I }, max: 3 }], ["f'(1)=0", "f'(0)=2", 'f(-2)=0'], 'x^4/24-x^3/6+x^2+3x', 4);
  onlyEnd('ownfactor', 'x^2', [{ ops: { S, M, T }, max: 4 }, { ops: { S, M, T }, max: 3 }, { ops: { M, T }, max: 4 }], ['f(0)=2', 'f(0)=0', 'f(1)=6'], '3x^2+6x-3', 3); }
{ const X = 'x*f', Q = 'f^2', M = 'f-1', S = 'f(x+1)', P = 'f+1', N = '-f', R = 'f(x+pi*f(0)/2)', L = "f-x*f'(1)", V = 'f(f(0)-x)';
  onlyEnd('ownphase', 'cos(x)', [{ ops: { M, R, N }, max: 4 }, { ops: { M, R, N }, max: 3 }, { ops: { M, R, N }, max: 3 }], ['f(0)=2', 'f(pi/2)=4', 'f(pi/2)=-1'], 'sin(x)-2', 4);
  onlyEnd('flatatone', 'x^2', [{ ops: { S, L }, use: { X }, max: 4 }, { ops: { S, L }, use: { X }, max: 3 }, { ops: { S, L }, use: { X }, max: 3 }], ['f(0)=-2', 'f(1)=0', "f'(0)=2"], 'x^4+4x^3+5x^2+2x', 3);
  onlyEnd('mirrorset', 'x', [{ ops: { P, V }, use: { Q }, max: 4 }, { ops: { P, V }, max: 3 }, { ops: { P, V }, use: { Q }, max: 3 }], ['f(1)=4', 'f(2)=0', 'f(-1)=25'], '(x-4)^2', 5); }
test('leapback: one order of the seven operators opens the door', () => {
  const found = [], go = (f, left, way) => {
    if (E.isZero(applyToNumber(f, number('4')))) found.push(way.length);
    for (const op of left) { const r = applyOperator(op, f); if (r.ok && !E.isZero(r.f)) go(r.f, left.filter(o => o !== op), [...way, op]); }
  };
  go(formula('2x'), opsOf('leapback'), []); assert.deepEqual(found, [7]);
});
{ const X = 'x*f', M = 'f-1', S = 'f(x+1)', P = 'f+1', I = 'int(f)', B = "f(x+1)-f-f'", F = 'x*f(x-1)', A = 'f(x+1)-f', K = "f(x+f'(0))", W = "f'^2";
  onlyEnd('minusslope', 'x^3', [{ ops: { B, M }, use: { X, x: X }, max: 4 }, { ops: { M }, use: { X }, max: 4 }, { ops: { B, M }, use: { X, x: X }, max: 3 }], ['f(1)=2', 'f(0)=-2', 'f(1)=6'], '6x', 5);
  onlyEnd('shiftedproduct', 'x', [{ ops: { S, A }, use: { F, f: F }, max: 4 }, { ops: { S, A }, use: { F }, max: 3 }, { ops: { S, A }, use: { F }, max: 3 }], ['f(1)=4', 'f(1)=2', 'f(1)=9'], '(x+2)^2', 6);
  onlyEnd('slopestep', 'x', [{ ops: { K, M }, use: { X, x: X }, max: 4 }, { ops: { K, M }, use: { X }, max: 3 }, { ops: { K, M }, max: 3 }], ['f(2)=6', 'f(-2)=0', 'f(0)=6'], 'x^2+6x+6', 5);
  onlyEnd('slopesquared', 'x', [{ ops: { W, P }, use: { I, i: I }, max: 4 }, { ops: { W, P }, use: { I }, max: 3 }, { ops: { W }, use: { I, i: I }, max: 3 }], ['f(1)=4', 'f(1)=6', 'f(1)=12'], '12x^3', 4); }
{ const X = 'x*f', S = 'f(x+1)', P = 'f+1', I = 'int(f)', D = "f'", G = '2f', C = 'cos(x)-f', J = 'int(f(1-x))', Q = "x^2-f'", N = "f'-f(0)", Y = 'f-f(1)*x';
  onlyEnd('linetoconstant', 'x', [{ ops: { P, Y }, use: { X }, max: 4 }, { ops: { P, Y }, use: { X }, max: 3 }, { ops: { P, Y }, use: { X }, max: 3 }], ['f(-1)=5', 'f(2)=0', 'f(-2)=0'], '4-2x-2x^2', 1);
  onlyEnd('cosinemirror', 'sin(x)', [{ ops: { D, G, C }, max: 4 }, { ops: { D, C }, max: 3 }, { ops: { C, D, G }, max: 3 }], ['f(0)=-2', 'f(0)=0', 'f(pi/4)=0'], 'sin(x)-cos(x)', 4);
  onlyEnd('backwardarea', 'x', [{ ops: { D }, use: { X, x: X, J, j: J }, max: 4 }, { ops: { D }, use: { X, J }, max: 4 }, { ops: { D }, use: { J }, max: 3 }], ['f(-1)=2', "f'(0)=-1", 'f(1)=6'], '24x-18', 4);
  onlyEnd('squareminusslope', 'x', [{ ops: { Q, P }, use: { I }, max: 4 }, { ops: { P, Q }, use: { I }, max: 3 }, { ops: { P, Q }, max: 3 }], ['f(1)=2', 'f(2)=-1', 'f(0)=4'], 'x^2-2x+4', 6);
  onlyEnd('slopelessvalue', 'x^2', [{ ops: { S, N }, use: { X, x: X }, max: 4 }, { ops: { S, N }, use: { X }, max: 3 }, { ops: { S, N }, use: { X }, max: 3 }], ['f(0)=3', 'f(0)=6', 'f(2)=0'], '8x-16', 6); }
test('foursteep: one order of the six operators opens the door', () => {
  const found = [], go = (f, left, way) => {
    if (E.isZero(applyToNumber(f, number('3/2')))) found.push(way.length);
    for (const op of left) { const r = applyOperator(op, f); if (r.ok && !E.isZero(r.f)) go(r.f, left.filter(o => o !== op), [...way, op]); }
  };
  go(formula('x'), opsOf('foursteep'), []); assert.deepEqual(found, [6]);
});
{ const M = 'f-1', S = 'f(x+1)', P = 'f+1', D = "f'", Q = 'f^2', T = 'x*f(1)-f', R = 'f(2x)/2', W = '(x-1)*f+1', B = 'f(-x)', Z = 'f(0)-f', A = 'f+cos(x)', K = 'f(pi/2-x)';
  onlyEnd('belowchord', 'x^2', [{ ops: { S, T, P }, max: 4 }, { ops: { S, T, P }, max: 3 }, { ops: { S, T, P }, max: 3 }], ['f(2)=1', 'f(0)=-1', 'f(1)=12'], 'x^2+5x+6', 5);
  onlyEnd('halfpicture', 'x', [{ ops: { M, R }, use: { Q, q: Q }, max: 4 }, { ops: { M, R }, max: 3 }, { ops: { M, R }, max: 4 }], ['f(2)=1', 'f(0)=-1', 'f(1)=6'], '8x^2-2', 5);
  onlyEnd('pinnedatone', 'x', [{ ops: { S, B }, use: { W }, max: 4 }, { ops: { S }, use: { W }, max: 4 }, { ops: { S, B }, max: 5 }], ['f(2)=1', 'f(1)=0', 'f(6)=45'], '(x-1)*(x-3)^2', 5);
  onlyEnd('topandzero', 'sin(x)', [{ ops: { Z, D, A }, max: 4 }, { ops: { Z, D, A }, max: 3 }, { ops: { Z, D, A }, max: 3 }], ['f(0)=1', 'f(pi/2)=4', 'f(0)=-4'], '-4cos(x)', 9);
  onlyEnd('swaparrows', 'sin(x)', [{ ops: { A, D, K }, max: 4 }, { ops: { A, K }, max: 3 }, { ops: { A, D, K }, max: 3 }], ['f(0)=-1', 'f(pi/2)=0', 'f(pi)=4'], '-4cos(x)', 5); }
test('slopejump: one order of the six operators opens the door', () => {
  const found = [], go = (f, left, way) => {
    if (E.isZero(applyToNumber(f, number('-3')))) found.push(way.length);
    for (const op of left) { const r = applyOperator(op, f); if (r.ok && !E.isZero(r.f)) go(r.f, left.filter(o => o !== op), [...way, op]); }
  };
  go(formula('x+1'), opsOf('slopejump'), []); assert.deepEqual(found, [6]);
});
{ const M = 'f-1', S = 'f(x+1)', D = "f'", R = 'f(x-1)+x', N = '-f', Q = 'f^2-x^2', H = 'f+f(pi/2)', T = 'f(x+pi/2)', I = 'int(f)+f', U = 'f(x+pi)';
  onlyEnd('leanandpay', 'x', [{ ops: { R, S, N }, max: 4 }, { ops: { R }, use: { S }, max: 3 }, { ops: { R, S }, max: 3 }], ['f(1)=6', 'f(0)=-1', 'f(1)=12'], '6x+6', 2);
  onlyEnd('squaredifference', 'x', [{ ops: { M, S }, use: { Q, q: Q }, max: 5 }, { ops: { M }, use: { Q }, max: 5 }, { ops: { M, S }, max: 5 }], ['f(1)=3', 'f(-1)=0', 'f(2)=93'], '9x^4-13x^2+1', 4);
  onlyEnd('ownheight', 'sin(x)', [{ ops: { H, T, N }, max: 4 }, { ops: { H, T, N }, max: 3 }, { ops: { H, T }, max: 3 }], ['f(pi)=-1', 'f(pi)=3', 'f(pi/2)=1'], '2-sin(x)', 4);
  onlyEnd('areaplusself', 'sin(x)', [{ ops: { D, U }, use: { I, i: I }, max: 4 }, { ops: { D, U }, use: { I }, max: 3 }, { ops: { D, U }, use: { I }, max: 3 }], ['f(pi/2)=-1', 'f(pi)=-1', 'f(pi)=5'], '1-4cos(x)', 5); }
test('leanonce: one order of the six operators opens the door', () => {
  const found = [], go = (f, left, way) => {
    if (E.isZero(applyToNumber(f, number('4')))) found.push(way.length);
    for (const op of left) { const r = applyOperator(op, f); if (r.ok && !E.isZero(r.f)) go(r.f, left.filter(o => o !== op), [...way, op]); }
  };
  go(formula('x^2'), opsOf('leanonce'), []); assert.deepEqual(found, [6]);
});
{ const B = 'x-f', M = 'f(1-x)', N = '1-f', V = 'inv(f)', T = 'f(2-x)', D = "f'", Z = 'f-f(0)', I = 'int(f)', X = 'x*f', J = "x*f'-f";
  const walk = (id, from, ops, conds, max, counts) => test(`${id}: four gates, and what is left after each`, () => {
    const zones = conds.map((_, i) => ({ ops, max: max[i] })); assert.deepEqual([1, 2, 3, 4].map(k => new Set(through(from, zones.slice(0, k), conds).map(([f]) => E.str(f))).size), counts);
  });
  walk('rootwalk', '2x', { B, M, N }, ['f(1)=0', 'f(2)=0', 'f(3)=0', 'f(4)=0'], [3, 6, 3, 5], [4, 2, 1, 1]);
  walk('fixedwalk', '2x', { V, N, T }, ['f(1)=1', 'f(2)=2', 'f(3)=3', 'f(4)=4'], [6, 4, 4, 4], [4, 2, 2, 2]);
  walk('topwalk', 'sin(x)', { D, Z, N }, ['f(0)=2', 'f(pi/2)=2', 'f(pi)=2', 'f(0)=2'], [4, 3, 3, 4], [1, 2, 1, 1]);
  walk('harmonicwalk', 'x^2', { I, X, J }, ['f(1)=1/2', 'f(1)=1/3', 'f(1)=1/4', 'f(1)=1/5'], [4, 3, 3, 2], [2, 2, 2, 1]); }
test('squarecancels: one order of the six operators opens the door', () => {
  const found = [], go = (f, left, way) => {
    if (E.isZero(applyToNumber(f, number('-4')))) found.push(way.length);
    for (const op of left) { const r = applyOperator(op, f); if (r.ok && !E.isZero(r.f)) go(r.f, left.filter(o => o !== op), [...way, op]); }
  };
  go(formula('x-1'), opsOf('squarecancels'), []); assert.deepEqual(found, [6]);
});
const story = (id, from, ops, use, conds, max, counts) => test(`${id}: four gates, and what is left after each`, () => {
  const zones = conds.map((_, i) => ({ ops, use, max: max[i] })); assert.deepEqual([1, 2, 3, 4].map(k => new Set(through(from, zones.slice(0, k), conds).map(([f]) => E.str(f))).size), counts);
});
story('rootdoubles', 'x^2', { A: '1-f', B: 'f(1)-f', C: 'f(x+f(0))' }, {}, ['f(1)=0', 'f(2)=0', 'f(4)=0', 'f(8)=0'], [3, 2, 6, 5], [3, 1, 2, 1]);
story('squaregates', '2x', { A: '1-f', B: 'f(2-x)', C: 'f(f(0)-x)' }, {}, ['f(1)=1', 'f(2)=4', 'f(3)=9', 'f(4)=16'], [3, 4, 4, 6], [2, 2, 2, 1]);
story('parabolawalk', 'x^2', { A: "f-f'", B: 'f(-x)', C: '1-f' }, {}, ['f(1)=0', 'f(2)=0', 'f(3)=0', 'f(4)=0'], [2, 3, 5, 3], [1, 1, 1, 1]);
story('heightwalk', 'sin(x)', { A: 'f-f(0)', B: 'f+f(pi/2)', C: '1-f' }, {}, ['f(0)=1', 'f(0)=2', 'f(0)=3', 'f(0)=4'], [2, 4, 4, 6], [2, 1, 1, 1]);
test('squaredeven: one order of the six operators opens the door', () => {
  const found = [], go = (f, left, way) => {
    if (E.isZero(applyToNumber(f, number('2')))) found.push(way.length);
    for (const op of left) { const r = applyOperator(op, f); if (r.ok && !E.isZero(r.f)) go(r.f, left.filter(o => o !== op), [...way, op]); }
  };
  go(formula('x^2'), opsOf('squaredeven'), []); assert.deepEqual(found, [6]);
});
story('zigzag', '2x', { A: '-f', B: 'x-f', C: 'f(1)-f' }, {}, ['f(1)=0', 'f(-1)=0', 'f(2)=0', 'f(-2)=0'], [3, 4, 5, 3], [5, 2, 2, 1]);
story('countdowngates', 'x^2', { A: '2f', B: 'x^2-f', C: 'f(x+1)-f' }, {}, ['f(1)=4', 'f(2)=3', 'f(3)=2', 'f(4)=1'], [4, 3, 2, 6], [3, 1, 1, 1]);
story('slopewalk', 'x^3', { A: "x*f'", B: "x^2-f'", C: 'f/2' }, {}, ["f'(1)=1", "f'(1)=2", "f'(1)=3", "f'(1)=4"], [4, 2, 2, 3], [2, 2, 1, 1]);
story('slopedoubles', 'sin(2x)', { A: 'sin(x)-f', B: 'f(-x)' }, { C: "f+f''" }, ["f'(0)=1", "f'(0)=2", "f'(0)=4", "f'(0)=8"], [3, 3, 4, 4], [1, 1, 1, 1]);
test('mirrorattwo: one order of the six operators opens the door', () => {
  const found = [], go = (f, left, way) => {
    if (E.isZero(applyToNumber(f, number('-4')))) found.push(way.length);
    for (const op of left) { const r = applyOperator(op, f); if (r.ok && !E.isZero(r.f)) go(r.f, left.filter(o => o !== op), [...way, op]); }
  };
  go(formula('2x'), opsOf('mirrorattwo'), []); assert.deepEqual(found, [6]);
});
story('valueisslope', 'x^2', { A: "x*f'-f", B: "x^2-f'", C: '1-f' }, {}, ["f(1)=f'(0)", "f(1)=f'(1)", "f(1)=f'(2)", "f(1)=f'(3)"], [2, 2, 5, 5], [2, 1, 1, 1]);
story('axiswalk', 'x^2', { A: 'f(x+1)', B: 'f(-x)', C: "f(x+f'(0))" }, {}, ["f'(1)=0", "f'(2)=0", "f'(3)=0", "f'(4)=0"], [2, 3, 3, 4], [1, 1, 1, 1]);
story('almostone', 'x^2', { A: "x*f'", C: 'f/2' }, { B: '1+int(f)' }, ['f(1)=1/2', 'f(1)=2/3', 'f(1)=3/4', 'f(1)=4/5'], [2, 3, 5, 3], [1, 1, 2, 1]);
story('equalheights', '2x', { A: 'f(2-x)', B: 'x^2-f', C: 'x*f(1)-f' }, {}, ['f(0)=f(1)', 'f(1)=f(2)', 'f(2)=f(3)', 'f(3)=f(4)'], [3, 2, 4, 5], [2, 2, 2, 1]);
story('trianglegates', 'x^2+x', { A: 'x-f', B: 'f(1-x)', C: 'f(x+f(0))' }, {}, ['f(0)=1', 'f(1)=3', 'f(2)=6', 'f(3)=10'], [3, 2, 4, 6], [2, 2, 1, 1]);
test('constanteraser: one order of the six operators opens the door', () => {
  const found = [], go = (f, left, way) => {
    if (E.isZero(applyToNumber(f, number('-2')))) found.push(way.length);
    for (const op of left) { const r = applyOperator(op, f); if (r.ok && !E.isZero(r.f)) go(r.f, left.filter(o => o !== op), [...way, op]); }
  };
  go(formula('x^2'), opsOf('constanteraser'), []); assert.deepEqual(found, [6]);
});
story('coefdegree', 'x^3', { A: "f'", B: 'int(f)', C: "x*f'" }, {}, ["f'(1)=1", "f'(1)=2", "f'(1)=3", "f'(1)=4"], [1, 5, 4, 4], [1, 1, 2, 2]);
story('twomoves', 'x^3', { A: "f+f'", B: "x^2-f'", C: '1-f' }, {}, ["f''(0)=2", "f'(0)=2", 'f(0)=2', 'f(1)=2'], [4, 1, 2, 2], [25, 7, 3, 1]);
story('rootinverse', 'x', { A: 'inv(f)', B: 'f(x+1)', C: 'f/f(1)' }, {}, ['f(1)=0', 'f(2)=0', 'f(4)=0', 'f(8)=0'], [4, 3, 3, 4], [2, 2, 1, 1]);
story('primegates', 'x+1', { A: '2f', B: 'inv(f)', C: 'f(1-x)' }, {}, ['f(0)=2', 'f(0)=3', 'f(0)=5', 'f(0)=7'], [3, 2, 6, 1], [3, 1, 1, 1]);
story('slopecounter', 'exp(x)', { A: "f'", B: '1+int(f)', C: '1-f' }, {}, ["f'(0)=1", "f'(0)=2", "f'(0)=3", "f'(0)=4"], [3, 1, 4, 4], [3, 1, 1, 1]);
story('factorialslope', 'x^3', { A: "x*f'", B: "x^2-f'", C: "x*f-f'" }, {}, ["f'(1)=1", "f'(1)=2", "f'(1)=6", "f'(1)=24"], [6, 4, 1, 3], [2, 2, 2, 1]);
story('inflectionwalk', 'x^2', { A: 'f(x+1)', B: 'f(-x)', C: "x*f-f'" }, {}, ["f''(0)=0", "f''(1)=0", "f''(2)=0", "f''(3)=0"], [1, 2, 3, 3], [1, 1, 1, 1]);
story('doublingattwo', 'x', { A: 'inv(f)', B: 'x-f', C: 'f(f(0)-x)' }, {}, ['f(2)=1', 'f(2)=2', 'f(2)=4', 'f(2)=8'], [3, 3, 2, 4], [1, 1, 1, 1]);
story('symmetrygates', 'x^2+x', { A: 'f(x+1)', B: 'x^2-f', C: 'f-x*f(1)' }, {}, ['f(-x)=f(x)', 'f(-x)=-f(x)', 'f(1-x)=f(x)', 'f(1-x)=-f(x)'], [6, 2, 3, 2], [5, 3, 4, 1]);
story('signedcount', 'x+1', { A: 'inv(f)', B: 'f(1-x)', C: 'f+f(0)' }, {}, ['f(1)=1', 'f(1)=-2', 'f(1)=3', 'f(1)=-4'], [1, 4, 2, 3], [1, 2, 2, 1]);
story('differencegates', 'x+1', { A: 'x-f', B: 'f(1-x)', C: 'x^2-f' }, {}, ['f(x+1)=f(x)+2x+1', 'f(x+1)=f(x)+2x', 'f(x+1)=f(x)-2x', 'f(x+1)=f(x)+2x+2'], [2, 3, 4, 5], [1, 1, 1, 1]);
story('twiceapplied', 'x^2', { A: 'f(1-x)', B: 'f+x', C: 'x^2-f' }, {}, ['f(f(x))=x', 'f(f(x))=x+2', 'f(f(x))=4x', 'f(f(x))=f(x)'], [4, 2, 4, 3], [2, 1, 1, 3]);
story('slopesigns', '2x', { A: 'inv(f)', B: 'f+x', C: 'f-x' }, {}, ['f(x+1)=f(x)+1', 'f(x+1)=f(x)-1', 'f(x+1)=f(x)+2', 'f(x+1)=f(x)-2'], [1, 5, 4, 3], [1, 1, 1, 1]);
story('almostexp', 'x*exp(x)', { A: "f-f'", B: "x*f'", C: 'f-f(0)' }, {}, ["f'=f+1", "f'=f-1", "f'=f+2", "f'=f-2"], [4, 5, 1, 3], [1, 3, 1, 1]);
story('growingderivative', 'x^2', { A: 'f(-x)', B: "f'-f(0)", C: '1+int(f)' }, {}, ["f'=2x", "f'=2x+1", "f'=2x+2", "f'=2x+3"], [2, 2, 4, 4], [3, 1, 1, 1]);
story('valueslopewalk', 'x', { A: "f(x+f'(0))", B: "x^2-f'", C: "x*f-f'" }, {}, ["f'(0)=f(0)", "f'(1)=f(1)", "f'(2)=f(2)", "f'(3)=f(3)"], [1, 2, 5, 1], [1, 1, 4, 1]);
story('squaresminus', 'x', { A: 'f+x', B: 'f(x+1)-f', C: 'f(f(x))' }, {}, ['f(x)*f(-x)=1-x^2', 'f(x)*f(-x)=4-x^2', 'f(x)*f(-x)=9-x^2', 'f(x)*f(-x)=16-x^2'], [2, 1, 4, 4], [1, 1, 1, 1]);
story('halfiterate', 'x+1', { A: 'inv(f)', B: 'f(x+1)', C: 'f(2x)' }, {}, ['f(f(x))=4x+3', 'f(f(x))=4x-3', 'f(f(x))=4x+6', 'f(f(x))=4x-6'], [1, 4, 5, 4], [1, 1, 1, 1]);
story('doublestep', 'x^2', { A: 'f+x', B: 'x^2-f', C: 'f-x*f(1)' }, {}, ['f(2x)=f(x)+x', 'f(2x)=f(x)-x', 'f(2x)=f(x)+2x', 'f(2x)=f(x)+3x^2'], [2, 4, 4, 3], [1, 1, 1, 1]);
story('perfectsquare', 'x+1', { A: 'int(f)', B: 'f+1', C: "x*f'-f" }, {}, ["f'^2=4f", "f'^2=4f+4", "f'^2=4f-4", "f'^2=4f+8"], [5, 2, 1, 2], [1, 1, 1, 1]);
story('resonantexp', 'x*exp(x)', { A: 'x*f', B: "f-f'", C: 'f/2' }, {}, ["f'=f", "f'=f+exp(x)", "f'=f+2exp(x)", "f'=f+3exp(x)"], [3, 1, 4, 6], [5, 1, 1, 1]);
story('euleroffset', 'x+1', { A: '1-f', B: "f+f'", C: 'f-f(0)' }, {}, ["x*f'=f+1", "x*f'=f-1", "x*f'=f+2", "x*f'=f-2"], [2, 2, 3, 3], [1, 1, 1, 1]);
story('secondgrows', 'x', { A: "f'", B: 'x*f', C: 'f-1' }, {}, ["f''=2", "f''=4", "f''=6", "f''=8"], [1, 2, 5, 6], [1, 1, 1, 1]);
story('degreesteps', 'x^2', { A: "f'", B: 'int(f)', C: "x*f'-f" }, {}, ["f''=0", "f''=2", "f''=6x", "f''=12x^2"], [1, 1, 4, 3], [1, 1, 1, 1]);
story('slopeisvalue', 'x^2', { A: '1-f', B: "f'-f(0)", C: '-f' }, {}, ["f'=f(0)", "f'=f(1)", "f'=f(2)", "f'=f(3)"], [3, 4, 4, 3], [1, 2, 2, 1]);
story('oddabout', 'x+1', { A: 'f(2-x)', B: 'f(1)-f', C: 'x^2-f' }, {}, ['f(-x)=2-f(x)', 'f(-x)=4-f(x)', 'f(-x)=6-f(x)', 'f(-x)=8-f(x)'], [1, 4, 5, 4], [2, 1, 1, 1]);
story('fourfamilies', 'x+1', { A: 'x*f', B: '1-f', C: 'x^2-f' }, {}, ['f(2x)=4f(x)', 'f(-x)=f(x)', 'f(x+1)=f(x)+2x', 'f(2-x)=f(x)'], [2, 2, 3, 5], [1, 6, 1, 1]);
story('evenpartsides', 'x', { A: 'f(x+1)', B: 'x-f', C: 'f+f(-x)' }, {}, ['f(1)=0', 'f(-1)=0', 'f(2)=0', 'f(-2)=0'], [4, 2, 2, 3], [1, 1, 1, 1]);
story('ownincrement', 'x^2', { A: 'f+1', B: 'x-f', C: 'x^2-f' }, {}, ['f(x+1)=f(x)+f(1)', 'f(x+1)=f(x)+f(0)', 'f(x+1)=f(x)-f(0)', 'f(x+1)=f(x)-f(1)'], [6, 1, 4, 3], [1, 1, 1, 1]);
story('productsuccessors', '2x', { A: '-f', B: 'x-f', C: 'f(x+1)-f' }, {}, ['f(0)*f(1)=2', 'f(0)*f(1)=6', 'f(0)*f(1)=12', 'f(0)*f(1)=20'], [2, 4, 5, 3], [1, 2, 1, 1]);
story('pairsum', '2x', { A: 'inv(f)', B: 'f(x+1)', C: 'x-f' }, {}, ['f(x)+f(1-x)=1', 'f(x)+f(1-x)=2', 'f(x)+f(1-x)=3', 'f(x)+f(1-x)=4'], [4, 2, 5, 3], [1, 1, 1, 1]);
story('tangentstep', 'x^2', { A: 'f(x+1)', B: "f'-f(0)", C: '1+int(f)' }, {}, ["f(x+1)=f(x)+f'(x)", "f(x+1)=f(x)+f'(x)+1", "f(x+1)=f(x)+f'(x)+2", "f(x+1)=f(x)+f'(x)+3"], [3, 1, 4, 6], [9, 6, 1, 1]);
story('throughpoint', 'x+1', { A: "x*f'", B: "f'-f(0)", C: '1+int(f)' }, {}, ["f=x*f'", "f=x*f'+f'", "f=x*f'-f'", "f=x*f'+2f'"], [1, 2, 4, 5], [1, 1, 2, 1]);
story('valuetimesslope', 'x+1', { A: 'int(f)', B: "f'-f(0)", C: "f+f''" }, {}, ["f'(1)*f(1)=1", "f'(1)*f(1)=2", "f'(1)*f(1)=3", "f'(1)*f(1)=4"], [2, 2, 1, 5], [1, 1, 1, 1]);
story('mixedequations', 'x+1', { A: 'x-f', B: 'f(2-x)', C: 'f(1)-f' }, {}, ['f(2x)=2f(x)', 'f(x+1)=f(x)+2', 'f(f(x))=x', 'f(-x)=f(x)'], [6, 2, 1, 2], [1, 2, 2, 1]);
story('unitfractions', 'x+1', { A: 'inv(f)', B: 'f-x*f(1)', C: 'f(f(0)-x)' }, {}, ['f(1)=f(0)+1', 'f(2)=f(0)+1', 'f(3)=f(0)+1', 'f(4)=f(0)+1'], [1, 5, 2, 5], [2, 5, 1, 3]);
story('eulerdegrees', 'x+1', { A: "f-f'", B: "f'-f(0)", C: '1+int(f)' }, {}, ["x*f'=f", "x*f'=2f", "x*f'=3f", "x*f'=4f"], [1, 3, 3, 3], [1, 1, 1, 1]);
story('selfslope', 'x^2', { A: 'int(f)', B: 'f+1', C: "f'-f(0)" }, {}, ["f*f'=x", "f*f'=x+1", "f*f'=x-1", "f*f'=x+2"], [4, 1, 4, 3], [1, 1, 2, 1]);
test('what each level needs', () => {
  const by = n => [...TRAINING, ...CHALLENGE.slice(0, 5)].filter(l => needs(l).includes(n)).map(l => l.id);
  assert.deepEqual(by('agility'), ['chase', 'traffic', 'hunter', 'journey', 'hunt', 'shape', 'swarm', 'phases']);
  assert.deepEqual(by('trig'), ['sine', 'gates', 'period', 'journey', 'phases']);
  assert.deepEqual(by('calculus'), ['derivative', 'gates', 'slim', 'smooth', 'fixed', 'area', 'traffic', 'period', 'hunter', 'workshop', 'shape', 'swarm', 'phases']);
  const only = op => needs({ f: 'x', objs: { a: { t: 'operator', op } } });
  assert.deepEqual([only('int(f)'), only("f'"), only('inv(f)')], [['calculus'], ['calculus'], []]);
});
test('versions do without what they say, and keep the rest', () => {
  for (const base of LEVELS) for (const v of versions(base).slice(1)) {
    assert.deepEqual(needs(v), needs(base).filter(n => !v.without.includes(n)), base.id);
    assert.deepEqual(versionFor(base, v.without).without, v.without);
  }
  const of = id => LEVELS.find(l => l.id === id);
  assert.equal(versionFor(of('journey'), []), of('journey')); assert.equal(versionFor(of('journey'), ['calculus']), of('journey'));
  assert.deepEqual(versionFor(of('journey'), ['agility', 'trig']).without, ['agility', 'trig']); assert.equal(versionFor(of('area'), ['calculus']), undefined);
});
test('the planning levels: exactly one shortest solution, shorter than that of the workshop', () => {
  for (const [id, length] of [['carpentry', 6], ['clockwork', 5], ['foundry', 6]]) {
    const L = CHALLENGE.find(l => l.id === id), w = new World(L), v = w.objects.find(o => o.type === 'number').value;
    const doors = w.objects.filter(o => o.type === 'gate').sort((a, b) => a.y - b.y), zone = o => doors.filter(d => d.y < o.y).length;
    const ops = w.objects.filter(o => o.type === 'operator').map(o => ({ op: o.op, z: zone(o) }));
    assert.equal(needs(L).includes('agility'), false); assert.equal(doors.length, 2);
    let layer = [{ z: 0, f: w.player.f, used: 0 }], wins = 0, depth = 0;
    for (; depth < 8; depth++) {
      const next = [];
      for (const s of layer) {
        const zones = [s.z];
        for (let z = s.z; z < 2 && satisfies(doors[z].cond, s.f); z++) zones.push(z + 1);
        for (let z = s.z; z > 0 && satisfies(doors[z - 1].cond, s.f); z--) zones.push(z - 1);
        for (const z of zones) {
          try { if (z === 2 && E.isZero(applyToNumber(s.f, v))) wins++; } catch (e) { if (!(e instanceof E.Unsupported)) throw e; }
          ops.forEach((o, i) => { if (o.z !== z || s.used >> i & 1) return; const r = applyOperator(o.op, s.f); if (r.ok && !E.isZero(r.f)) next.push({ z, f: r.f, used: s.used | 1 << i }); });
        }
      }
      if (wins) break; layer = next;
    }
    assert.deepEqual([id, depth, wins], [id, length, 1]);
  }
});
versions(CHALLENGE.find(l => l.id === 'keepers')).forEach((L, n) => test(`keepers, version ${n}: seven steps, of every pair of guards one acts and one dies, and there is no other way`, () => {
  const w = new World(L), ops = w.objects.filter(o => o.type === 'operator'), door = w.objects.find(o => o.type === 'number'), at = o => [Math.floor((o.x + o.w / 2) / CELL), Math.floor((o.y + o.h / 2) / CELL)];
  const things = [...ops, door], solid = new Map(things.map((o, i) => [at(o) + '', i])), exit = at(w.objects.find(o => o.type === 'exit')), rooms = new Map();
  const reach = gone => { // the things one can stand beside, and whether the exit is open, when these are out of the way
    if (!rooms.has(gone)) { const start = at(w.player), seen = new Set([start + '']), touch = new Set(), q = [start]; for (const [c, r] of q) for (const [a, b] of [[c + 1, r], [c - 1, r], [c, r + 1], [c, r - 1]]) { const k = a + ',' + b, i = solid.get(k); if (L.map[b][a] === '#' || seen.has(k)) continue; if (i !== undefined && gone[i] !== 'x') { touch.add(i); continue; } seen.add(k); q.push([a, b]); } rooms.set(gone, { touch, out: seen.has(exit + '') }); }
    return rooms.get(gone);
  };
  // '.' has not acted, 'o' has acted and stands there, 'x' is dead. Wins from a state, by number of steps, every order apart.
  const seen = new Map(), after = (st, i, c) => st.slice(0, i) + c + st.slice(i + 1), wins = (f, st, v, energy) => {
    const k = [E.key(f), st, E.key(v), energy].join('|'); if (seen.has(k)) return seen.get(k);
    const { touch, out } = reach(st), all = []; if (out) all.push({ steps: 0, st }); else for (const i of touch) {
      if (i === ops.length) { if (energy) { let to; try { to = applyToNumber(f, v); } catch (e) { if (!(e instanceof E.Unsupported || e instanceof E.Undefined)) throw e; } if (to) all.push(...wins(f, E.isZero(to) ? after(st, i, 'x') : st, to, energy - 1)); } continue; }
      if (st[i] !== '.') continue; const r = applyOperator(ops[i].op, f); assert.ok(r.ok || r.dead, `${ops[i].op} on ${E.str(f)}`);
      if (r.dead || !E.isZero(r.f)) for (const s of wins(r.dead ? f : r.f, after(st, i, r.dead ? 'x' : 'o'), v, energy)) all.push({ ...s, steps: s.steps + 1 });
    }
    seen.set(k, all); return all;
  };
  const all = wins(w.player.f, '.'.repeat(things.length), door.value, w.player.energy), end = o => all[0].st[ops.findIndex(p => p.sym === o)];
  assert.deepEqual(all.map(s => s.steps), n ? [7, 7] : [7]); // without calculus the first two steps may change places
  for (const s of all) assert.equal(s.st, all[0].st);
  assert.deepEqual([...'abcd'].map(end), ['x', 'o', 'x', 'o']); assert.deepEqual([...'qsrlm'].map(end), ['o', 'o', 'o', '.', '.']);
}));
test('the monsters that have to be killed die in the recorded run', () => {
  for (const [id, op] of [['root', "f'/f"], ['third', "f'''"], ['roots', 'sqrt(f)'], ['roots', "f'"], ['reciprocal', '1/f'], ['twins', "f'"], ['twins', "f'/f"]]) {
    const L = CHALLENGE.find(l => l.id === id), w = new World(L), s = solver(w), dead = [];
    while (w.status === 'playing' && s.i < s.runs.length) { w.step(s.input()); for (const e of w.takeEvents()) if (e.type === 'kill' && e.undefined) dead.push(e.o.op); }
    assert.ok(dead.includes(op), `${id}: ${op}`);
  }
});
test('parity: the hunters do not get stuck, and one of them is always deadly', () => {
  const L = CHALLENGE.find(l => l.id === 'parity'), w = new World(L), s = solver(w), t = new Map();
  while (w.status === 'playing' && s.i < s.runs.length) {
    const before = w.objects.filter(o => o.mode === 'hunt').map(o => [o, o.x, o.y]); w.step(s.input());
    const p = w.player; for (const [o, x, y] of before) if (o.awake) {
      const caught = Math.abs(o.x + o.w / 2 - p.x - p.w / 2) < (o.w + p.w) / 2 + 60 && Math.abs(o.y - p.y) < 100; // beside the function
      const r = t.get(o) ?? [0, 0]; if (!caught) { r[0]++; if (o.x === x && o.y === y) r[1]++; } t.set(o, r);
    }
  }
  assert.equal(t.size, 6); for (const [o, [awake, still]] of t) assert.ok(still < awake * 0.15, `${o.sym}: still ${still} of ${awake}`);
});
test('metronome: every number has one word of forms that kills it, and the energy fits exactly', () => {
  const L = CHALLENGE.find(l => l.id === 'metronome'), O = Object.values(L.objs), f = formula(L.f), g = applyOperator('f(-x)', f).f;
  const words = (v, left) => E.isZero(v) ? [''] : left === 0 ? [] : [['f', f], ['g', g]].flatMap(([n, h]) => words(applyToNumber(h, v), left - 1).map(w => n + w));
  const all = O.filter(o => o.t === 'number').map(o => [o.v, words(number(o.v), 5)]);
  assert.deepEqual(Object.fromEntries(all), { 2: ['fg'], 5: ['ffg'], 6: ['ff'], 3: ['fgg'], '-6': ['gf'] });
  assert.equal(L.energy + O.reduce((s, o) => s + (o.t === 'bank' ? o.value : 0), 0), all.reduce((s, [, [w]]) => s + w.length, 0));
  for (const o of O) { if (o.t === 'gate') assert.ok(satisfies(o.cond, f) && satisfies(o.cond, g)); if (o.op === 'f(-x)') assert.equal(o.wait, 3); }
  assert.deepEqual(needs(L), ['agility']);
});
test('gears: no turn and no gear can be spared, and the version has one solution up to a swap', () => {
  const L = CHALLENGE.find(l => l.id === 'gears'), V = versions(L)[1], TURN = 'f(x+pi/3)', KILL = '(f+f(x+pi))/2', table = new Map();
  const next = (op, f) => { const k = op + E.key(f); if (!table.has(k)) table.set(k, applyOperator(op, f).f); return table.get(k); };
  for (const [f, dies] of [['cos(x)', true], ['cos(2x+pi/3)', false], ['-cos(3x)', true], ['-cos(6x)', false]]) assert.equal(E.isZero(applyOperator(KILL, formula(f)).f), dies);
  for (const f of ['cos(6x+2pi/3)', '-cos(6x)']) assert.ok(E.same(applyOperator(TURN, formula(f)).f, formula(f)));
  const read = level => { // the operators of each row but the killers, the gates in order, and the door
    const w = new World(level), row = o => Math.floor(o.y / CELL / 9), of = t => w.objects.filter(o => o.type === t);
    return { f: w.player.f, door: of('number')[0].value, gates: of('gate').sort((a, b) => a.y - b.y).map(o => o.cond), ops: of('operator').filter(o => ![KILL, '0*f'].includes(o.op)).map(o => ({ op: o.op, z: row(o), n: o.energy })) };
  };
  // shortest ways to the last gate, as words. Turns repeat after six, so six of each are enough
  const wins = ({ f, door, gates, ops }, skip) => {
    let layer = new Map([['', { z: 0, f, open: false, left: ops.map((o, i) => i === skip ? 0 : Math.min(o.n, o.op === TURN ? 6 : 2)), words: new Set(['']) }]]);
    const seen = new Set();
    for (let d = 0; d < 22 && layer.size; d++) {
      const found = new Set(), after = new Map();
      const put = (s, words) => { const k = [s.z, s.open, s.left, E.key(s.f)].join('|'); if (seen.has(k)) return; const t = after.get(k) ?? { ...s, words: new Set() }; words.forEach(w => t.words.add(w)); after.set(k, t); };
      for (const s of layer.values()) {
        if (s.z === 2 && satisfies(gates[2], s.f)) { s.words.forEach(w => found.add(w)); continue; }
        const zones = [s.z]; // both gates let the function back as well
        for (let z = s.z; z < 2 && satisfies(gates[z], s.f) && (z !== 1 || s.open); z++) zones.push(z + 1);
        for (let z = s.z; z > 0 && satisfies(gates[z - 1], s.f); z--) zones.push(z - 1);
        for (const z of zones) {
          if (z === 2 && satisfies(gates[2], s.f)) { s.words.forEach(w => found.add(w)); continue; }
          if (z === 1 && !s.open && E.isZero(applyToNumber(s.f, door))) put({ ...s, z, open: true }, [...s.words].map(w => w + 'door '));
          ops.forEach((o, i) => { if (o.z === z && s.left[i]) put({ ...s, z, f: next(o.op, s.f), left: s.left.map((n, j) => j === i ? n - 1 : n) }, [...s.words].map(w => w + o.op + ' ')); });
        }
      }
      if (found.size) return [d, [...found]];
      for (const k of after.keys()) seen.add(k);
      layer = after;
    }
    return [Infinity, []];
  };
  const live = read(L), still = read(V), [length, words] = wins(still);
  assert.equal(length, 12); assert.equal(words.length, 2); assert.equal(still.ops.length, 11); // all eleven and the door
  assert.deepEqual(wins(live)[1].sort(), words.sort());
  for (const level of [live, still]) level.ops.forEach((o, i) => assert.equal(wins(level, i)[0], Infinity, `${o.op} of row ${o.z} can be spared`));
});
test('the documents and tools know every level', async () => {
  const { readFileSync } = await import('node:fs'), { PLANS } = await import('../tools/plans.mjs');
  const text = readFileSync(new URL('../docs/LEVELS.md', import.meta.url), 'utf8').replace(/^\| .*$/gm, ''), entries = [...text.matchAll(/^\d+\. `(\w+)`/gm)].map(m => m[1]);
  assert.deepEqual(entries, LEVELS.map(l => l.id)); // one entry each, in the order of the game
  for (const base of CHALLENGE) for (const v of versions(base)) assert.ok(PLANS[base.id + (v.without ? '~' + v.without.join('+') : '')], `no plan for ${base.id} ${v.without ?? ''}`);
  for (const [id, plan] of Object.entries(PLANS)) { assert.ok(CHALLENGE.some(l => l.id === id.split('~')[0]), id); assert.ok(plan.at(-1).exit, id); }
});
test('the formula of a monster is on the monster', () => {
  for (const base of LEVELS) for (const L of versions(base)) for (const o of new World(L).objects) if (o.type === 'operator' && !o.narrow) assert.ok(o.w === o.target && o.w >= widthOf(o.segs) * 0.7, `${L.id}: ${o.op} is ${o.w} wide`);
});
