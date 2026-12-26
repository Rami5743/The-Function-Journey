import test from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS, openLevels } from '../js/levels.js';
import { World, CELL, BOX, overlap } from '../js/world.js';
import { play } from '../js/bot.js';
import { applyOperator } from '../js/ops.js';
import * as E from '../js/expr.js';

const seedOf = i => 100 + i;
LEVELS.forEach((L, i) => {
  test(`${i + 1} ${L.id}: map`, () => {
    assert.ok(L.map.every(r => r.length === L.map[0].length), 'rows of equal length: ' + L.map.map(r => r.length));
    const w = new World(L);
    assert.equal(w.objects.filter(o => o.type === 'exit').length, 1);
    for (const p of w.objects) for (const q of w.objects) if (p !== q && p.target) assert.ok(!overlap(p, q), `${p.type} overlaps ${q.type}`);
    for (const s of Object.keys(L.objs ?? {})) assert.ok(L.map.some(r => r.includes(s)), `unused symbol ${s}`);
    for (const k of ['name', 'hint']) for (const l of ['he', 'en']) assert.ok(L[k][l]);
    assert.ok(!/[a-zA-Z]/.test(L.name.he + L.hint.he) && !/[֐-׿]/.test(L.name.en + L.hint.en));
  });
  test(`${i + 1} ${L.id}: the exit is closed at first`, () => {
    const w = new World(L), solid = w.objects.filter(o => o.type === 'wall' || (o.type === 'gate' && !o.open) || (['number', 'operator'].includes(o.type) && o.mode === 'still'));
    const free = (c, r) => !solid.some(o => overlap(o, { x: c * CELL + (CELL - BOX) / 2, y: r * CELL + (CELL - BOX) / 2, w: BOX, h: BOX }));
    const start = [Math.floor((w.player.x + w.player.w / 2) / CELL), Math.floor(w.player.y / CELL)], seen = new Set([start + '']), q = [start];
    while (q.length) { const [c, r] = q.pop(); assert.notEqual(L.map[r]?.[c], 'X'); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = [c + a, r + b]; if (!L.map[k[1]]?.[k[0]] || seen.has(k + '') || !free(...k)) continue; seen.add(k + ''); q.push(k); } }
  });
  test(`${i + 1} ${L.id}: the recorded solution wins`, () => {
    // levels with random movers: some seed has to do, the script does not improvise
    const random = Object.values(L.objs).some(o => o.mode === 'random');
    let r;
    for (let s = 0; s < (random ? 60 : 1); s++) { r = play(new World(L, seedOf(i) + s), 90); if (r.status === 'won') break; }
    assert.equal(r.status, 'won', `stopped at step ${r.step} (${r.steps[r.step]}) after ${r.time.toFixed(1)}s, ${r.acts} interactions`);
    assert.ok(r.acts <= L.par.acts, `interactions ${r.acts}, par ${L.par.acts}`);
    assert.ok(r.time <= L.par.time * 0.95, `time ${r.time.toFixed(1)}, par ${L.par.time}`);
    if (process.env.TIMES) console.log(L.id, r.time.toFixed(1), L.par.time);
  });
  test(`${i + 1} ${L.id}: every operator can be computed on every reachable formula`, () => {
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
});
test('open levels', () => {
  assert.deepEqual([...openLevels(new Set())], [0, 1]);
  assert.deepEqual([...openLevels(new Set(['first', 'doors']))], [0, 1, 2, 3]);
  assert.equal(openLevels(new Set(LEVELS.map(l => l.id))).size, LEVELS.length);
  assert.equal(new Set(LEVELS.map(l => l.id)).size, LEVELS.length);
});
