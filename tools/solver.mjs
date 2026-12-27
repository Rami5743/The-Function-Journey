// Finds a run that wins a level, by looking ahead through the real rules.
//
// The search follows a plan: a list of goals, one after the other.
//   { to: [column, row] }             arrive at the cell
//   { to, change: 'x^2' }             go there until the formula becomes this one
//   { meet: 'h', change: '2x' }       let the object with the symbol h change you
//   { kill: 'n' }                     until this object is gone (energy may be spent);
//                                     with to and lure: true, wait for it at that cell
//   { to, energy: 2 }                 until the energy is at least 2
//   { to, value: ['n', '2'] }         until the number n has this value
//   { to, exit: true }                win
// A goal may have via: [formulas], which are allowed on the way. Any other change of
// the formula, and any other use of energy, is a dead end: the search avoids it.
import { World, CELL } from '../js/world.js';
import { formula, number } from '../js/ops.js';
import * as E from '../js/expr.js';

const DIRS = ['right', 'left', 'up', 'down', null], LETTER = { left: 'l', right: 'r', up: 'u', down: 'd' };
const cell = b => [Math.floor((b.x + b.w / 2) / CELL), Math.floor((b.y + b.h / 2) / CELL)];

const reached = (goal, w, f) => {
  const find = s => w.objects.find(o => o.sym === s);
  if (goal.exit) return false;
  if (f !== goal.next) return false;
  if (goal.kill) return !find(goal.kill);
  if (goal.energy) return w.player.energy >= goal.energy;
  if (goal.value) { const o = find(goal.value[0]); return !o || E.same(o.value, number(goal.value[1])); }
  if (goal.change) return true;
  const [c, r] = cell(w.player); return c === goal.to[0] && r === goal.to[1];
};

// speed: 0.93 is a player slower by 7 percent. beam: how many positions are kept.
// ticks: how long every choice is held. seconds: when to give up.
export const solve = (level, plan, { speed = 1, beam = 60, ticks = 12, limit = 150, seconds = 150, seed = 1, log = () => {} } = {}) => {
  const start = new World(level, seed), t0 = Date.now(); start.speed *= speed;
  let now = E.key(start.player.f);
  const goals = plan.map(g => { const prev = now; if (g.change) now = E.key(formula(g.change)); return { ...g, allowed: new Set([prev, now, ...(g.via ?? []).map(v => E.key(formula(v)))]), next: now }; });
  const fields = new Map();
  let states = [{ w: start, g: 0, trail: null }], best = states[0], shown = -1;
  const fail = why => ({ ok: false, why, goal: best.g, plan: plan[best.g], at: cell(best.w.player), time: best.w.time, f: E.str(best.w.player.f) });

  for (let step = 0; step < limit * 60 / ticks; step++) {
    if (Date.now() - t0 > seconds * 1000) return fail('out of time');
    const next = [];
    for (const s of states) for (const dir of DIRS) {
      const w = s.w.clone(); let g = s.g, dead = false;
      for (let i = 0; i < ticks && w.status === 'playing' && !dead; i++) {
        const before = w.player.energy; w.step(dir); w.events.length = 0;
        const goal = goals[g], f = E.key(w.player.f);
        if ((w.player.energy < before && !goal.kill && !goal.value) || !goal.allowed.has(f)) dead = true; else if (reached(goal, w, f)) g++;
      }
      const trail = { dir, back: s.trail };
      if (w.status === 'won') return { ok: true, time: w.time, acts: w.acts, record: write(trail, ticks) };
      if (!dead && w.status === 'playing') next.push({ w, g, trail });
    }
    const kept = new Map();
    for (const s of next) {
      const goal = goals[s.g], w = s.w, p = w.player, name = goal.meet ?? (goal.lure ? null : goal.kill), target = name && w.objects.find(o => o.sym === name);
      const [c, r] = cell(p), moving = target && target.mode !== 'still', aim = target ? cell(target) : goal.to ?? [c, r];
      let d = 0;
      if (!moving) { // distance along the open ways
        const k = [s.g, aim, w.objects.length, w.objects.filter(o => o.open).length].join(); if (!fields.has(k)) fields.set(k, w.field(...aim, true));
        d = (fields.get(k).get(r * w.cols + c) ?? 999) * CELL;
      }
      const straight = Math.abs((aim[0] + 0.5) * CELL - p.x - p.w / 2) + Math.abs((aim[1] + 0.5) * CELL - p.y - p.h / 2);
      let danger = 0; for (const o of w.objects) if (o.mode === 'hunt' && o.awake && o !== target) danger += Math.max(0, 220 - Math.hypot(o.x - p.x, o.y - p.y)) * 0.35;
      s.cost = -s.g * 1e5 + d + straight * (moving ? 1 : 0.12) + danger;
      const place = [s.g, Math.round(p.x / 16), Math.round(p.y / 16), E.key(p.f)].join(); if (!(kept.get(place)?.cost <= s.cost)) kept.set(place, s);
    }
    states = [...kept.values()].sort((a, b) => a.cost - b.cost).slice(0, beam);
    if (!states.length) return fail('every way is a dead end');
    best = states[0]; if (best.g !== shown) { shown = best.g; log(`goal ${shown + 1}/${plan.length} after ${best.w.time.toFixed(1)}s at ${cell(best.w.player)}, f = ${E.str(best.w.player.f)}`); }
  }
  return fail('no win within the limit');
};

const write = (trail, ticks) => {
  const dirs = []; for (let t = trail; t; t = t.back) dirs.push(t.dir);
  const runs = []; for (const d of dirs.reverse()) { const l = LETTER[d] ?? '.'; if (runs.at(-1)?.[0] === l) runs.at(-1)[1] += ticks; else runs.push([l, ticks]); }
  return runs.map(r => r.join('')).join('');
};
