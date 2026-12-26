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

  // Where the box stands in a cell: centred, or beside a wall that is too close.
  fit(c, r, dir) {
    const { w } = this, p = w.player, ghost = { type: 'function', x: -1e6, y: -1e6, w: 0, h: 0 };
    for (let k = 0; k <= 36; k += 3) for (const s of k ? [k, -k] : [0]) {
      const rect = { x: (c + 0.5) * CELL - p.w / 2 + s, y: (r + 0.5) * CELL - p.h / 2, w: p.w, h: p.h };
      if (this.clear(rect, ghost, dir)) return rect;
    }
    return null;
  }
  clear(rect, ghost, dir) { return !this.w.hitsWall(rect) && this.w.objects.every(o => o === this.w.player || !this.w.blocks(o, ghost, rect, dir)); }

  path(c1, r1) { // breadth first search on cells, from the present position
    const { w } = this, p = w.player, ghost = { type: 'function', x: -1e6, y: -1e6, w: 0, h: 0 };
    const c0 = Math.floor((p.x + p.w / 2) / CELL), r0 = Math.floor((p.y + p.h / 2) / CELL);
    const seen = new Map([[`${c0},${r0}`, null]]), queue = [[c0, r0, p]];
    while (queue.length) {
      const [c, r, at] = queue.shift();
      if (c === c1 && r === r1) {
        let k = `${c},${r}`, first = null;
        while (seen.get(k)) { first = seen.get(k); k = first.from; }
        return { first, at: this.fit(c1, r1, null) ?? at };
      }
      for (const [dir, [dx, dy]] of Object.entries(DELTA)) {
        const k = `${c + dx},${r + dy}`;
        if (seen.has(k) || r + dy < 0 || r + dy >= w.rows || c + dx < 0 || c + dx >= w.cols) continue;
        const to = this.fit(c + dx, r + dy, dir);
        if (!to) continue;
        let ok = true;
        for (let s = 0.25; s < 1 && ok; s += 0.25) {
          const rect = { ...to, x: dx ? at.x + (to.x - at.x) * s : to.x, y: dy ? at.y + (to.y - at.y) * s : to.y };
          ok = this.clear(rect, ghost, dir);
        }
        if (ok) { seen.set(k, { from: `${c},${r}`, dir, to }); queue.push([c + dx, r + dy, to]); }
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
    const [c, r] = s.split(',').map(Number), tol = SPEED * DT * 0.6;
    const pull = (x, y, vertical) => {
      const dx = x - p.x, dy = y - p.y;
      const h = Math.abs(dx) > tol ? (dx > 0 ? 'right' : 'left') : null, v = Math.abs(dy) > tol ? (dy > 0 ? 'down' : 'up') : null;
      return vertical ? v ?? h : h ?? v;
    };
    const way = this.path(c, r);
    if (!way) return pull((c + 0.5) * CELL - p.w / 2, (r + 0.5) * CELL - p.h / 2); // occupied: come near
    if (!way.first) return pull(way.at.x, way.at.y) ?? this.next();
    const { dir, to } = way.first;
    const want = pull(to.x, to.y, dir === 'left' || dir === 'right'); // first line up, then travel
    const held = this.last && this.last.want === want && this.last.x === p.x && this.last.y === p.y;
    this.last = { want, x: p.x, y: p.y };
    return held ? dir : want;
  }
}

// Replays a recorded sequence of inputs: a letter (l, r, u, d, or . for none)
// and the number of ticks, as in "r24d12.6".
const LETTER = { l: 'left', r: 'right', u: 'up', d: 'down', '.': null };
export class Replay {
  constructor(record) { this.runs = [...record.matchAll(/([lrud.])(\d+)/g)].map(m => [LETTER[m[1]], +m[2]]); this.i = 0; }
  input() {
    const run = this.runs[this.i];
    if (!run) return null;
    if (--run[1] === 0) this.i++;
    return run[0];
  }
}
export const solver = world => world.level.record ? new Replay(world.level.record) : new Bot(world);

export const replay = world => {
  const s = solver(world);
  while (world.status === 'playing' && s.i < s.runs.length) world.step(s.input());
  return { status: world.status, time: world.time, acts: world.acts };
};

export const play = (world, limit = 240, script) => {
  const bot = new Bot(world, script);
  while (world.status === 'playing' && world.time < limit) world.step(bot.input());
  return { status: world.status, time: world.time, acts: world.acts, step: bot.i, steps: bot.steps };
};
