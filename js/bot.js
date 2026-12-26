// Plays a recorded solution through the real rules.
// A solution is a string of steps:
//   c,r   walk to the middle of the cell in column c, row r
//   a     wait for one more interaction (a3: three more)
//   c     wait until the cooldown circle is full
//   p2    stand still for 2 seconds
import { CELL, DT, SPEED } from './world.js';

const DELTA = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };

export class Bot {
  constructor(world, script = world.level.solution) {
    this.w = world; this.steps = script.trim().split(/\s+/); this.i = 0; this.need = 0; this.start(); this.stuck = 0;
  }
  start() { const s = this.steps[this.i]; this.t = s?.[0] === 'p' ? +s.slice(1) : 0; if (s?.[0] === 'a') this.need += +(s.slice(1) || 1); this.stuck = 0; }
  next() { this.i++; this.start(); return this.input(); }
  get done() { return this.i >= this.steps.length; }

  path(c1, r1) { // breadth first search on cells, from the present position
    const { w } = this, p = w.player;
    const at = (c, r) => ({ x: (c + 0.5) * CELL - p.w / 2, y: (r + 0.5) * CELL - p.h / 2, w: p.w, h: p.h });
    const c0 = Math.floor((p.x + p.w / 2) / CELL), r0 = Math.floor((p.y + p.h / 2) / CELL);
    const seen = new Map([[`${c0},${r0}`, null]]), queue = [[c0, r0]];
    while (queue.length) {
      const [c, r] = queue.shift();
      if (c === c1 && r === r1) {
        let k = `${c},${r}`, first = null;
        while (seen.get(k)) { first = seen.get(k); k = first.from; }
        return { first, c0, r0 };
      }
      for (const [dir, [dx, dy]] of Object.entries(DELTA)) {
        const k = `${c + dx},${r + dy}`;
        if (seen.has(k)) continue;
        let ok = true, prev = at(c, r);
        for (let s = 0.25; s <= 1 && ok; s += 0.25) {
          const rect = at(c + dx * s, r + dy * s);
          ok = w.free({ ...prev, type: 'function' }, rect, dir) || w.objects.filter(o => w.blocks(o, { ...prev, type: 'function' }, rect, dir)).every(o => o === p);
          prev = rect;
        }
        if (ok) { seen.set(k, { from: `${c},${r}`, dir }); queue.push([c + dx, r + dy]); }
      }
    }
    return null;
  }

  input() {
    const s = this.steps[this.i], p = this.w.player;
    if (!s) return null;
    if (s[0] === 'a') return this.w.acts >= this.need ? this.next() : null;
    if (s[0] === 'c') return p.cool === 1 ? this.next() : null;
    if (s[0] === 'p') { this.t -= DT; return this.t <= 0 ? this.next() : null; }
    const [c, r] = s.split(',').map(Number);
    const cx = p.x + p.w / 2, cy = p.y + p.h / 2, tol = SPEED * DT * 0.6;
    const pull = (c, r, prefer) => {
      const dx = (c + 0.5) * CELL - cx, dy = (r + 0.5) * CELL - cy;
      const h = Math.abs(dx) > tol ? (dx > 0 ? 'right' : 'left') : null, v = Math.abs(dy) > tol ? (dy > 0 ? 'down' : 'up') : null;
      return prefer === 'v' ? v ?? h : h ?? v;
    };
    const way = this.path(c, r);
    if (!way) return pull(c, r); // the target is occupied: come as near as possible
    if (!way.first) return pull(c, r) ?? this.next();
    const [dx, dy] = DELTA[way.first.dir];
    // first line up with the row or the column of travel
    const off = dx ? (way.r0 + 0.5) * CELL - cy : (way.c0 + 0.5) * CELL - cx;
    if (Math.abs(off) > tol) return dx ? (off > 0 ? 'down' : 'up') : (off > 0 ? 'right' : 'left');
    return pull(way.c0 + dx, way.r0 + dy, dy ? 'v' : 'h');
  }
}

export const play = (world, limit = 240, script) => {
  const bot = new Bot(world, script);
  while (world.status === 'playing' && world.time < limit) world.step(bot.input());
  return { status: world.status, time: world.time, acts: world.acts, step: bot.i, steps: bot.steps };
};
