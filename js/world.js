// Rules of the game. No DOM, no clock, no Math.random: everything is a function
// of the level, the seed and the sequence of inputs.
import * as E from './expr.js';
import { formula, number, applyOperator, applyToNumber, satisfies, showSource } from './ops.js';

export const CELL = 48, BOX = 36, RADIUS = 34, DT = 1 / 60;
export const COOLDOWN = 3, SPEED = 170;
const DIRS = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };
const ARROWS = { '<': 'left', '>': 'right', '^': 'up', v: 'down' };
const OPP = { left: 'right', right: 'left', up: 'down', down: 'up' };
const EASE = 14; // how far one may dip into a one-direction path and still step back

export const widthOf = segs => Math.max(BOX, Math.round(14 + 11 * E.segLen(segs)));
export const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

const rng = seed => () => { // mulberry32
  seed = (seed + 0x6D2B79F5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

export class World {
  constructor(level, seed = 1) {
    this.level = level;
    this.rand = rng(seed);
    this.rows = level.map.length;
    this.cols = level.map[0].length;
    this.width = this.cols * CELL; this.height = this.rows * CELL;
    this.objects = []; this.time = 0; this.acts = 0; this.events = [];
    this.status = 'playing'; // 'won' | 'lost'
    this.build();
  }

  build() {
    const { map, objs = {} } = this.level, used = map.map(r => [...r].map(() => false));
    map.forEach((row, r) => [...row].forEach((ch, c) => {
      if (used[r][c] || ch === '.' || ch === ' ') return;
      let w = 1, h = 1;
      if (ch !== '#') { // a block of equal letters is one object
        while (row[c + w] === ch) w++;
        while (map[r + h] && [...map[r + h].slice(c, c + w)].every(k => k === ch)) h++;
      }
      for (let i = 0; i < h; i++) for (let j = 0; j < w; j++) used[r + i][c + j] = true;
      const cell = { x: c * CELL, y: r * CELL, w: w * CELL, h: h * CELL };
      if (ch === '#') return this.objects.push({ type: 'wall', ...cell });
      if (ch === 'X') return this.objects.push({ type: 'exit', ...cell });
      if (ARROWS[ch] && !objs[ch]) return this.objects.push({ type: 'oneway', dir: ARROWS[ch], ...cell });
      const d = ch === 'P' ? { t: 'function' } : objs[ch];
      if (!d) throw new Error(`level ${this.level.id}: unknown symbol ${ch}`);
      const mid = { cx: cell.x + cell.w / 2, cy: cell.y + cell.h / 2 };
      const box = (segs, rest) => {
        const bw = widthOf(segs);
        const o = { ...rest, segs, x: mid.cx - BOX / 2, y: mid.cy - BOX / 2, w: BOX, h: BOX, target: bw, vx: 0, vy: 0, moveT: 0 };
        this.objects.push(o);
        return o;
      };
      switch (d.t) {
        case 'function': {
          const f = formula(this.level.f);
          this.player = box(E.show(f), { type: 'function', f, energy: this.level.energy, cool: 1 });
          break;
        }
        case 'number': { const v = number(d.v); box(E.show(v), { type: 'number', value: v, mode: d.mode ?? 'still', speed: d.speed ?? 55 }); break; }
        case 'operator': box(showSource(d.op), { type: 'operator', op: d.op, energy: d.energy ?? 1, cool: 1, mode: d.mode ?? 'still', speed: d.speed ?? 55 }); break;
        case 'gate': this.objects.push({ type: 'gate', cond: d.cond, segs: showSource(d.cond), ...cell }); break;
        case 'bank': this.objects.push({ type: 'bank', value: d.value, x: mid.cx - 15, y: mid.cy - 15, w: 30, h: 30 }); break;
        default: throw new Error(`level ${this.level.id}: unknown type ${d.t}`);
      }
    }));
    if (!this.player) throw new Error(`level ${this.level.id}: no function`);
    this.refreshGates();
    for (let i = 0; i < 200; i++) for (const o of this.objects) if (o.target) this.resize(o);
  }

  emit(type, data = {}) { this.events.push({ type, ...data }); }
  refreshGates() { for (const o of this.objects) if (o.type === 'gate') o.open = satisfies(o.cond, this.player.f); }
  remove(o) { o.dead = true; this.objects = this.objects.filter(p => p !== o); }

  // ---------- collisions ----------
  blocks(o, who, rect, dir) {
    if (o === who || !overlap(rect, o)) return false;
    const isF = who.type === 'function';
    switch (o.type) {
      case 'exit': case 'bank': return !isF;
      case 'oneway': {
        if (dir === o.dir) return false;
        const inside = overlap(who, o);
        if (dir === OPP[o.dir]) {
          const depth = { right: rect.x + rect.w - o.x, left: o.x + o.w - rect.x, down: rect.y + rect.h - o.y, up: o.y + o.h - rect.y }[o.dir];
          return !(inside && depth <= EASE);
        }
        return !inside;
      }
      case 'gate': if (isF && o.open) return false; // falls through
      default: return !overlap(who, o);
    }
  }
  free(who, rect, dir) { return !this.objects.some(o => this.blocks(o, who, rect, dir)); }

  // Moves as far as possible, returns the distance covered.
  move(who, dir, dist) {
    const [dx, dy] = DIRS[dir];
    let done = 0;
    while (done < dist - 1e-9) {
      const s = Math.min(1, dist - done);
      const rect = { x: who.x + dx * s, y: who.y + dy * s, w: who.w, h: who.h };
      if (!this.free(who, rect, dir)) break;
      who.x = rect.x; who.y = rect.y; done += s;
    }
    return done;
  }
  // Blocked by a corner: slide sideways towards the opening.
  slide(who, dir, dist) {
    const [dx, dy] = DIRS[dir];
    for (let k = 1; k <= 22; k++) for (const s of [-1, 1]) {
      const side = dx ? (s < 0 ? 'up' : 'down') : (s < 0 ? 'left' : 'right');
      const at = { x: who.x + (dx ? 0 : s * k), y: who.y + (dx ? s * k : 0), w: who.w, h: who.h };
      if (this.free(who, at, side) && this.free(who, { ...at, x: at.x + dx * 2, y: at.y + dy * 2 }, dir)) return this.move(who, side, Math.min(k, dist));
    }
    return 0;
  }

  resize(o) {
    if (o.w === o.target) return;
    if (o.w > o.target) { const d = Math.min(3, o.w - o.target); o.w -= d; o.x += d / 2; return; }
    const d = Math.min(3, o.target - o.w);
    for (const shift of [d / 2, 0, d]) {
      const rect = { x: o.x - shift, y: o.y, w: o.w + d, h: o.h };
      if (this.free(o, rect, null)) { o.x = rect.x; o.w = rect.w; return; }
    }
  }

  // ---------- radius ----------
  oval() { const p = this.player; return { cx: p.x + p.w / 2, cy: p.y + p.h / 2, a: p.w / 2 + RADIUS, b: p.h / 2 + RADIUS }; }
  near(o) { // square of the elliptic distance; within the radius when <= 1
    const { cx, cy, a, b } = this.oval();
    const dx = (Math.max(o.x, Math.min(cx, o.x + o.w)) - cx) / a, dy = (Math.max(o.y, Math.min(cy, o.y + o.h)) - cy) / b;
    return dx * dx + dy * dy;
  }

  // ---------- one step ----------
  step(dir = null) {
    if (this.status !== 'playing') return;
    this.time += DT;
    const p = this.player;
    p.dir = dir;
    if (dir) { const d = SPEED * DT, m = this.move(p, dir, d); if (m < 0.01) this.slide(p, dir, d); }
    for (const o of this.objects) if (o.mode && o.mode !== 'still') this.drive(o);
    for (const o of this.objects) if (o.target) this.resize(o);
    for (const o of this.objects) if (o.cool < 1) { o.cool = Math.min(1, o.cool + DT / COOLDOWN); if (o.cool === 1 && o === p) this.emit('ready'); }
    this.interact();
    if (this.status === 'playing' && this.objects.some(o => o.type === 'exit' && overlap(o, p))) { this.status = 'won'; this.emit('won'); }
  }

  drive(o) {
    if (o.type === 'operator' && o.energy === 0) return;
    const d = o.speed * DT, p = this.player;
    if (o.mode === 'random') {
      o.moveT -= DT;
      if (!o.dir || o.moveT <= 0 || this.move(o, o.dir, d) < d / 2) {
        o.dir = Object.keys(DIRS)[Math.floor(this.rand() * 4)];
        o.moveT = 0.6 + this.rand() * 1.8;
      }
      return;
    }
    const dx = p.x + p.w / 2 - o.x - o.w / 2, dy = p.y + p.h / 2 - o.y - o.h / 2;
    const gapX = Math.abs(dx) - (p.w + o.w) / 2, gapY = Math.abs(dy) - (p.h + o.h) / 2;
    if (gapX < 8 && gapY < 8) return; // it has caught up
    const h = dx > 0 ? 'right' : 'left', v = dy > 0 ? 'down' : 'up';
    const order = Math.abs(dx) > Math.abs(dy) ? [h, v] : [v, h];
    for (const k of order) {
      const need = k === h ? Math.abs(dx) : Math.abs(dy);
      if (need > 1 && this.move(o, k, Math.min(d, need)) > 0.01) return;
    }
  }

  interact() {
    const p = this.player;
    const inside = this.objects.filter(o => ['number', 'operator', 'bank'].includes(o.type) && this.near(o) <= 1).sort((a, b) => this.near(a) - this.near(b));
    for (const o of inside) if (o.type === 'bank') { p.energy += o.value; this.remove(o); this.emit('bank', { o }); }
    const n = inside.find(o => o.type === 'number');
    if (n && p.energy > 0 && p.cool === 1) {
      const from = n.value;
      let to;
      try { to = applyToNumber(p.f, from); } catch (err) { if (!(err instanceof E.Unsupported || err instanceof E.Undefined)) throw err; }
      p.cool = 0;
      if (to) {
        p.energy--; this.acts++;
        n.value = to; n.segs = E.show(to); n.target = widthOf(n.segs);
        this.emit('number', { o: n, from, to });
        if (E.isZero(to)) { this.remove(n); this.emit('kill', { o: n }); }
      } else this.emit('fizzle', { o: n });
    }
    for (const o of inside) if (o.type === 'operator' && o.energy > 0 && o.cool === 1) {
      const from = p.f, r = applyOperator(o.op, from);
      o.cool = 0;
      if (r.dead) { this.acts++; this.remove(o); this.emit('kill', { o, undefined: true }); continue; }
      if (!r.ok) { this.emit('fizzle', { o }); continue; }
      o.energy--; this.acts++;
      p.f = r.f; p.segs = E.show(r.f); p.target = widthOf(p.segs);
      this.emit('operator', { o, from, to: r.f });
      if (E.isZero(r.f)) { this.status = 'lost'; this.emit('lost'); return; }
      this.refreshGates();
    }
  }

  takeEvents() { const e = this.events; this.events = []; return e; }
}
