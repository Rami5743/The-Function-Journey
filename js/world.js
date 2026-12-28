// Rules of the game. No DOM, no clock, no Math.random: everything is a function
// of the level, the seed and the sequence of inputs.
import * as E from './expr.js';
import { formula, number, applyOperator, applyToNumber, satisfies, showSource } from './ops.js';

export const CELL = 48, BOX = 36, TALL = 46, RADIUS = 34, DT = 1 / 60;
export const COOLDOWN = 3, SPEED = 170;
const DIRS = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };
const ARROWS = { '<': 'left', '>': 'right', '^': 'up', v: 'down' };
const OPP = { left: 'right', right: 'left', up: 'down', down: 'up' };
const EASE = 14; // how far one may dip into a one-direction path and still step back

export const widthOf = segs => Math.max(BOX, Math.round(14 + 11 * E.segLen(segs)));
// A fraction with a bar needs a taller box, which still fits a passage one cell high.
export const heightOf = segs => E.isTall(segs) ? TALL : BOX;
// A moving monster stays narrow, so that every passage is open to it. A formula too long
// for that is set in smaller type, 8 to a character in place of 11, and the box is as wide
// as it needs. In a level, wide: true asks for the full size, and narrow: true for a box
// that carries a sign.
const NARROW = 44;
const smallWidth = segs => Math.round(14 + segs.reduce((n, g) => n + (g.frac ? 11 : 8) * E.segLen([g]), 0));
const fitWidth = (segs, o) => {
  const full = widthOf(segs);
  if (!['hunt', 'patrol', 'route'].includes(o.mode) || o.wide) return full;
  return o.narrow || full * 0.75 <= NARROW ? Math.min(NARROW, full) : smallWidth(segs);
};
export const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

export class World {
  constructor(level, seed = 1) {
    this.level = level;
    this.seed = seed; this.speed = SPEED;
    this.rows = level.map.length;
    this.cols = level.map[0].length;
    this.width = this.cols * CELL; this.height = this.rows * CELL;
    this.objects = []; this.walls = []; this.time = 0; this.acts = 0; this.events = [];
    this.status = 'playing'; // 'won' | 'lost'
    this.build();
  }

  rand() { // mulberry32
    this.seed = (this.seed + 0x6D2B79F5) | 0;
    let t = Math.imul(this.seed ^ (this.seed >>> 15), 1 | this.seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  clone() { // an independent copy, for looking ahead
    const w = Object.assign(Object.create(World.prototype), this);
    w.objects = this.objects.map(o => ({ ...o }));
    w.player = w.objects[this.objects.indexOf(this.player)];
    w.events = [];
    return w;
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
      if (ch === '#') return this.walls.push(cell);
      if (ch === 'X') return this.objects.push({ type: 'exit', ...cell });
      if (ARROWS[ch] && !objs[ch]) return this.objects.push({ type: 'oneway', dir: ARROWS[ch], ...cell });
      const d = ch === 'P' ? { t: 'function' } : objs[ch];
      if (!d) throw new Error(`level ${this.level.id}: unknown symbol ${ch}`);
      const moving = m => ({ mode: m.mode ?? 'still', speed: m.speed ?? 55, dir: m.dir, range: m.range ?? Infinity, home: [c, r], route: m.route, leg: 0, wide: m.wide, narrow: m.narrow });
      const mid = { cx: cell.x + cell.w / 2, cy: cell.y + cell.h / 2 };
      const box = (segs, rest) => {
        const bw = fitWidth(segs, rest);
        const o = { ...rest, sym: ch, segs, x: mid.cx - BOX / 2, y: mid.cy - heightOf(segs) / 2, w: BOX, h: heightOf(segs), target: bw, vx: 0, vy: 0, moveT: 0 };
        this.objects.push(o);
        return o;
      };
      switch (d.t) {
        case 'function': {
          const f = formula(this.level.f);
          this.player = box(E.show(f), { type: 'function', f, energy: this.level.energy, cool: 1 });
          break;
        }
        case 'number': { const v = number(d.v); box(E.show(v), { type: 'number', value: v, ...moving(d) }); break; }
        case 'operator': box(showSource(d.op), { type: 'operator', op: d.op, energy: d.energy ?? 1, cool: 1, wait: d.wait ?? COOLDOWN, ...moving(d) }); break;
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
  hitsWall(b) {
    for (let r = Math.floor(b.y / CELL); r * CELL < b.y + b.h; r++) for (let c = Math.floor(b.x / CELL); c * CELL < b.x + b.w; c++) if ((this.level.map[r]?.[c] ?? '#') === '#') return true;
    return false;
  }
  free(who, rect, dir) { return !this.hitsWall(rect) && !this.objects.some(o => this.blocks(o, who, rect, dir)); }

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

  resize(o) { this.stretch(o, 'x', 'w', o.target); this.stretch(o, 'y', 'h', heightOf(o.segs)); }
  // Brings one side of a box nearer to its size, if there is room.
  stretch(o, at, side, target) {
    if (o[side] === target) return;
    if (o[side] > target) { const d = Math.min(3, o[side] - target); o[side] -= d; o[at] += d / 2; return; }
    const d = Math.min(3, target - o[side]);
    for (const shift of [d / 2, 0, d]) {
      const rect = { x: o.x, y: o.y, w: o.w, h: o.h }; rect[at] -= shift; rect[side] += d;
      if (this.free(o, rect, null)) { o[at] = rect[at]; o[side] = rect[side]; return; }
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
    if (dir) { const d = this.speed * DT, m = this.move(p, dir, d); if (m < 0.01) this.slide(p, dir, d); }
    for (const o of this.objects) if (o.mode && o.mode !== 'still') this.drive(o);
    for (const o of this.objects) if (o.target) this.resize(o);
    for (const o of this.objects) if (o.cool < 1) { o.cool = Math.min(1, o.cool + DT / (o.wait ?? COOLDOWN)); if (o.cool === 1 && o === p) this.emit('ready'); }
    this.interact();
    if (this.status === 'playing' && this.objects.some(o => o.type === 'exit' && overlap(o, p))) { this.status = 'won'; this.emit('won'); }
  }

  drive(o) {
    if (o.type === 'operator' && o.energy === 0) return;
    const d = o.speed * DT, p = this.player;
    if (o.mode === 'patrol') { if (this.move(o, o.dir, d) < d / 2) o.dir = OPP[o.dir]; return; }
    if (o.mode === 'hunt') return this.hunt(o, d);
    if (o.mode === 'route') { // corner after corner, for ever; route: [[column, row], ...]
      let left = d;
      for (let k = 0; k < 2 && left > 1e-6; k++) {
        const [c, r] = o.route[o.leg], ex = (c + 0.5) * CELL - o.x - o.w / 2, ey = (r + 0.5) * CELL - o.y - o.h / 2;
        if (Math.abs(ex) + Math.abs(ey) < 0.01) { o.leg = (o.leg + 1) % o.route.length; continue; }
        const alongX = Math.abs(ex) >= Math.abs(ey);
        const m = this.move(o, alongX ? (ex > 0 ? 'right' : 'left') : (ey > 0 ? 'down' : 'up'), Math.min(left, Math.max(Math.abs(ex), Math.abs(ey))));
        if (m < 0.01) return; left -= m;
      }
      return;
    }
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

  // Distances, in cells, of the ways that lead to a cell: for a monster, or for the function.
  field(c0, r0, forFunction = false) {
    const { map } = this.level, solid = new Set(), oneway = new Map(), id = (c, r) => r * this.cols + c;
    for (const o of this.objects) {
      if (o.type === 'function' || (o.mode && o.mode !== 'still') || (forFunction && (o.open || o.type === 'exit' || o.type === 'bank'))) continue;
      for (let r = Math.floor(o.y / CELL); r * CELL < o.y + o.h; r++) for (let c = Math.floor(o.x / CELL); c * CELL < o.x + o.w; c++) if (o.type === 'oneway') oneway.set(id(c, r), o.dir); else solid.add(id(c, r));
    }
    const dist = new Map([[id(c0, r0), 0]]), queue = [[c0, r0]];
    for (const [c, r] of queue) for (const dir in DIRS) { // a step in direction dir ends in (c, r)
      const a = c - DIRS[dir][0], b = r - DIRS[dir][1], k = id(a, b);
      if ((map[b]?.[a] ?? '#') === '#' || solid.has(k) || dist.has(k)) continue;
      if ((oneway.get(k) ?? dir) !== dir || (oneway.get(id(c, r)) ?? dir) !== dir) continue;
      dist.set(k, dist.get(id(c, r)) + 1); queue.push([a, b]);
    }
    return dist;
  }

  // Follows the shortest way to the function when it is in range, else goes home.
  hunt(o, d) {
    const p = this.player, cell = b => [Math.floor((b.x + b.w / 2) / CELL), Math.floor((b.y + b.h / 2) / CELL)];
    const [pc, pr] = cell(p), [c, r] = cell(o), key = `${pc},${pr},${this.objects.length}`;
    if (this.chaseKey !== key) { this.chaseKey = key; this.chaseField = this.field(pc, pr); }
    const far = this.chaseField.get(r * this.cols + c) ?? Infinity;
    if (far <= o.range) { if (!o.awake) { o.awake = true; this.emit('awake', { o }); } } else if (far > o.range + 6 || far === Infinity) o.awake = false;
    if (!o.awake && c === o.home[0] && r === o.home[1]) return;
    if (o.awake) {
      const gapX = Math.abs(p.x + p.w / 2 - o.x - o.w / 2) - (p.w + o.w) / 2, gapY = Math.abs(p.y + p.h / 2 - o.y - o.h / 2) - (p.h + o.h) / 2;
      if (gapX < 8 && gapY < 8) return;
    } else o.homeField ??= this.field(...o.home);
    const f = o.awake ? this.chaseField : o.homeField, here = f.get(r * this.cols + c);
    const mid = o.x + o.w / 2, dy = (r + 0.5) * CELL - o.y - o.h / 2;
    const large = o.h > BOX || o.w > CELL, close = large ? 0.6 : 2; // a large box has no room to spare
    // the column of a step up or down: the middle of the cell, or beside a wall when the box is wider than the cell
    const column = ay => {
      const y = (Math.min(r, r + ay) + 0.5) * CELL - o.h / 2, clear = x => !this.hitsWall({ x: x - o.w / 2, y, w: o.w, h: CELL + o.h }), centre = (c + 0.5) * CELL;
      if (large && clear(mid)) return mid;
      for (let k = 0; k <= CELL; k++) { if (clear(centre + k)) return centre + k; if (clear(centre - k)) return centre - k; }
      return centre;
    };
    const step = (dir, dist) => this.move(o, dir, Math.min(d, dist)) > 0.01;
    for (const dir of [o.dir, ...Object.keys(DIRS)]) { // keeps its direction when it can
      if (!dir) continue;
      const [ax, ay] = DIRS[dir];
      if (!((f.get((r + ay) * this.cols + c + ax) ?? Infinity) < here)) continue;
      const line = ax ? (r + 0.5) * CELL : column(ay), off = ax ? dy : line - mid;
      if (large && Math.abs(off) <= close) { // the last fraction of a pixel, which a wall may need
        const at = { x: ax ? o.x : line - o.w / 2, y: ax ? line - o.h / 2 : o.y, w: o.w, h: o.h };
        if (this.free(o, at, null)) { o.x = at.x; o.y = at.y; }
      }
      if (Math.abs(off) > close ? step(ax ? (off > 0 ? 'down' : 'up') : (off > 0 ? 'right' : 'left'), Math.abs(off)) : step(dir, CELL)) { o.dir = dir; return; }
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
        n.value = to; n.segs = E.show(to); n.target = fitWidth(n.segs, n);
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
