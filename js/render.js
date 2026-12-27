// Canvas drawing of a world, and the graph of f.
import * as E from './expr.js';
import { applyOperator, applyToNumber } from './ops.js';
import { CELL, naturalWidth } from './world.js';

export const C = {
  paper: '#fbf8ef', grid: '#dfe6ea', wall: '#2f3e52', hatch: '#40536c', ink: '#1c2733', f: '#1f63c6', fFill: '#eaf2ff',
  num: '#c2491d', numFill: '#fff0e6', op: '#7436b0', opFill: '#f5ecff', good: '#2b8a4b', bad: '#b3372f', gate: '#8a6d1f', energy: '#e0a100', off: '#c9ced4',
};
const FONT = '"TeX Math","TeX AMS",Cambria,Georgia,"Times New Roman",serif'; // the fonts of LaTeX, see css/style.css
export const fontsReady = Promise.all(['italic 20px "TeX Math"', '20px "TeX Math"', '20px "TeX AMS"'].map(f => document.fonts.load(f, 'x∄'))).catch(() => {});
const ITALIC = { f: 0.108, 'π': 0.036 }; // italic corrections, in em
const font = (size, it) => `${it ? 'italic ' : ''}${size}px ${FONT}`;

const runs = segs => { // variables slanted, words and digits upright
  const out = [];
  for (const g of segs) for (const m of g.s.matchAll(/(sin|cos|ln)|([xfeπ])|((?<=√)\d+|√|[^xfeπ√](?:(?!sin|cos|ln)[^xfeπ√])*)/g)) out.push({ s: m[0], up: g.up, it: !!m[2], bar: /[\dxfeπ]/.test(m[0]) && out.at(-1)?.s === '√' });
  return out;
};
const measure = (ctx, rs, size) => rs.reduce((w, r) => { r.size = size * 0.7 ** Math.min(Math.abs(r.up), 3); ctx.font = font(r.size, r.it); r.w = ctx.measureText(r.s).width + r.size * (ITALIC[r.s] ?? 0); return w + r.w; }, 0);
export const drawFormula = (ctx, segs, cx, cy, maxW, size, color) => {
  const rs = runs(segs);
  let w = measure(ctx, rs, size);
  if (w > maxW) { size *= maxW / w; w = measure(ctx, rs, size); }
  ctx.fillStyle = color; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'; ctx.direction = 'ltr';
  let x = cx - w / 2;
  rs.forEach((r, i) => {
    if (r.up > 0 && rs[i - 1]?.up < 0) x -= rs[i - 1].w - size * 0.2; // limits of an integral, one above the other
    ctx.font = font(r.size, r.it); ctx.fillText(r.s, x, cy + size * 0.32 - (r.up > 0 ? size * (0.16 + 0.25 * r.up) : r.up < 0 ? -size * 0.3 : 0));
    if (r.bar) ctx.fillRect(x - r.size * 0.02, cy + size * 0.32 - (r.up > 0 ? size * (0.16 + 0.25 * r.up) : 0) - r.size * 0.8, r.w + r.size * 0.02, Math.max(0.9, r.size * 0.045)); // the bar of a root
    x += r.w;
  });
  return w;
};

const drawFraction = (ctx, f, cx, cy, maxW, size, color) => {
  const w = Math.max(drawFormula(ctx, f.num, cx, cy - size * 0.56, maxW, size, color), drawFormula(ctx, f.den, cx, cy + size * 0.6, maxW, size, color));
  ctx.fillRect(cx - w / 2 - 1, cy - 0.5, w + 2, 1.1);
};

const hasSign = o => o.type === 'operator' && o.w < naturalWidth(o.segs, o) * 0.75; // too narrow for its formula

const box = (ctx, o, r, fill, stroke, lw = 2.5, dash) => {
  ctx.beginPath(); ctx.roundRect(o.x + lw / 2, o.y + lw / 2, o.w - lw, o.h - lw, r);
  ctx.fillStyle = fill; ctx.fill(); ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.setLineDash(dash ?? []); ctx.stroke(); ctx.setLineDash([]);
};
const energyBar = (ctx, o, n, color) => { // small rectangles one on top of the other
  const max = Math.max(n, 5), h = Math.min(7.5, o.h / max);
  for (let i = 0; i < n; i++) { ctx.fillStyle = color; ctx.fillRect(o.x - 7, o.y + o.h - (i + 1) * h, 9, h - 1.5); }
};
const cooldown = (ctx, o, color) => {
  const x = o.x + o.w - 2, y = o.y + 2, r = 7;
  ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fillStyle = '#fff'; ctx.fill();
  ctx.beginPath(); ctx.moveTo(x, y); ctx.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * o.cool); ctx.closePath(); ctx.fillStyle = color; ctx.fill();
  ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.strokeStyle = color; ctx.lineWidth = 1.5; ctx.stroke();
};
const spikes = (ctx, o, color) => { // endless energy
  ctx.fillStyle = color; ctx.beginPath();
  for (let x = o.x + 6; x < o.x + o.w - 4; x += 8) { ctx.moveTo(x - 4, o.y + o.h - 1); ctx.lineTo(x, o.y + o.h + 6); ctx.lineTo(x + 4, o.y + o.h - 1); }
  for (let y = o.y + 8; y < o.y + o.h - 3; y += 8) for (const [x, k] of [[o.x + 1, -6], [o.x + o.w - 1, 6]]) { ctx.moveTo(x, y - 4); ctx.lineTo(x + k, y); ctx.lineTo(x, y + 4); }
  ctx.fill();
};
const modeMark = (ctx, o, color) => { // eyes: chasing; a pair of arrows: random
  const cx = o.x + o.w / 2, y = o.y - 1;
  ctx.fillStyle = color; ctx.strokeStyle = color;
  if (o.mode === 'hunt' && !o.awake) { // asleep
    ctx.lineWidth = 2; for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(cx + s * 6, y, 5, 0, 7); ctx.fillStyle = '#fff'; ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.moveTo(cx + s * 6 - 4, y + 1); ctx.lineTo(cx + s * 6 + 4, y + 1); ctx.stroke(); }
  } else if (o.mode === 'chase' || o.mode === 'hunt') {
    for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(cx + s * 6, y, 5, 0, 7); ctx.fillStyle = '#fff'; ctx.fill(); ctx.lineWidth = 1.5; ctx.stroke(); ctx.beginPath(); ctx.arc(cx + s * 6 + o.look[0] * 2, y + o.look[1] * 2, 2.2, 0, 7); ctx.fillStyle = color; ctx.fill(); }
  } else if (o.mode === 'random') for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(cx + s * 11, y); ctx.lineTo(cx + s * 4, y - 4); ctx.lineTo(cx + s * 4, y + 4); ctx.fill(); }
};

export class Renderer {
  constructor(canvas) { this.cv = canvas; this.ctx = canvas.getContext('2d'); this.floats = []; this.bits = []; this.cache = new Map(); this.shake = 0; }
  reset() { this.cam = null; this.floats = []; this.bits = []; this.cache.clear(); this.shake = 0; }

  resize(world, availW, availH) { // on a small screen part of the map is shown, following the function
    // a big map: a window of at most 26 by 15 cells, which fills the space
    const fit = world.level.big ? Math.max(availW / (26 * CELL), availH / (15 * CELL)) : Math.min(availW / world.width, availH / world.height, 1.5), s = this.scale = Math.max(fit, 0.62);
    const w = Math.min(world.width * s, availW), h = Math.min(world.height * s, availH), d = Math.min(window.devicePixelRatio || 1, 3);
    this.vw = w / s; this.vh = h / s; this.d = d;
    this.cv.width = Math.round(w * d); this.cv.height = Math.round(h * d); this.cv.style.width = w + 'px'; this.cv.style.height = h + 'px';
  }

  burst(o, color, n = 18) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.3, v = 40 + Math.random() * 130; this.bits.push({ x: o.x + o.w / 2, y: o.y + o.h / 2, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0.7, color }); } }
  float(o, segs, color) { this.floats.push({ x: o.x + o.w / 2, y: o.y - 8, segs, color, t: 1.5 }); }
  handle(e, w) {
    if (e.type === 'number') this.float(e.o, [{ s: '→\u2009', up: 0 }, ...E.show(e.to)], C.num);
    if (e.type === 'operator') { this.burst(w.player, C.op, 10); this.float(w.player, E.show(e.to), C.op); }
    if (e.type === 'kill') { this.burst(e.o, e.undefined ? C.op : C.num, 26); if (e.undefined) this.float(e.o, [{ s: '∄', up: 0 }], C.op); }
    if (e.type === 'bank') { this.burst(e.o, C.energy); this.float(e.o, [{ s: '+' + e.o.value, up: 0 }], C.energy); }
    if (e.type === 'lost') { this.burst(w.player, C.f, 50); this.shake = 0.4; }
  }

  preview(w, o) { // what the next interaction would give
    const k = E.key(w.player.f) + '@' + (o.op ?? E.key(o.value));
    if (!this.cache.has(k)) {
      let r = null;
      try { if (o.op) { const a = applyOperator(o.op, w.player.f); r = a.ok ? E.show(a.f) : a.dead ? [{ s: '∄', up: 0 }] : null; } else r = E.show(applyToNumber(w.player.f, o.value)); } catch { /* no preview */ }
      this.cache.set(k, r);
    }
    return this.cache.get(k);
  }

  draw(w, dt) {
    const { ctx } = this, p = w.player;
    // the picture moves only when the function comes near its edge
    const follow = (cam, at, view, full) => { const m = Math.min(5.5 * CELL, view * 0.34); return Math.max(0, Math.min(full - view, Math.max(at + m - view, Math.min(at - m, cam)))); };
    const px = p.x + p.w / 2, py = p.y + p.h / 2;
    this.cam ??= { x: px - this.vw / 2, y: py - this.vh / 2 };
    this.cam.x = follow(this.cam.x, px, this.vw, w.width); this.cam.y = follow(this.cam.y, py, this.vh, w.height);
    let cx = this.cam.x; const cy = this.cam.y;
    if (this.shake > 0) { this.shake -= dt; cx += Math.sin(this.shake * 90) * 5 * this.shake; }
    const s = this.scale * this.d;
    ctx.setTransform(s, 0, 0, s, -cx * s, -cy * s);
    ctx.fillStyle = C.paper; ctx.fillRect(-20, -20, w.width + 40, w.height + 40);
    ctx.strokeStyle = C.grid; ctx.lineWidth = 1; ctx.beginPath();
    for (let x = 0; x <= w.width; x += CELL / 2) { ctx.moveTo(x, 0); ctx.lineTo(x, w.height); }
    for (let y = 0; y <= w.height; y += CELL / 2) { ctx.moveTo(0, y); ctx.lineTo(w.width, y); }
    ctx.stroke();
    const seen = o => o.x < cx + this.vw + 60 && o.x + o.w > cx - 60 && o.y < cy + this.vh + 60 && o.y + o.h > cy - 60;
    ctx.fillStyle = C.wall; for (const o of w.walls) if (seen(o)) ctx.fillRect(o.x - 0.5, o.y - 0.5, o.w + 1, o.h + 1);
    ctx.strokeStyle = C.hatch; ctx.lineWidth = 1.5; ctx.beginPath();
    for (const o of w.walls) if (seen(o)) for (const k of [16, 32, 48]) { ctx.moveTo(o.x + k, o.y); ctx.lineTo(o.x, o.y + k); if (k < 48) { ctx.moveTo(o.x + 48, o.y + k); ctx.lineTo(o.x + k, o.y + 48); } }
    ctx.stroke();

    ctx.setLineDash([2, 9]); ctx.lineWidth = 2.5; ctx.strokeStyle = '#b3372f66'; // fixed routes
    for (const o of w.objects) if (o.route) { ctx.beginPath(); for (const [c, r] of o.route) ctx.lineTo((c + 0.5) * CELL, (r + 0.5) * CELL); ctx.closePath(); ctx.stroke(); }
    ctx.setLineDash([]);
    for (const o of w.objects) {
      if (!seen(o)) continue;
      const mx = o.x + o.w / 2, my = o.y + o.h / 2;
      if (o.type === 'oneway') {
        ctx.fillStyle = '#e8eef2'; ctx.fillRect(o.x + 2, o.y + 2, o.w - 4, o.h - 4); ctx.strokeStyle = '#8b9bab'; ctx.lineWidth = 1.5; ctx.strokeRect(o.x + 3, o.y + 3, o.w - 6, o.h - 6);
        const n = Math.round(Math.max(o.w, o.h) / CELL), hor = o.w >= o.h;
        for (let i = 0; i < n; i++) {
          ctx.save(); ctx.translate(hor ? o.x + (i + 0.5) * CELL : mx, hor && n > 1 ? my : o.y + (n > 1 ? (i + 0.5) * CELL : o.h / 2)); ctx.rotate({ right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 }[o.dir]);
          ctx.beginPath(); ctx.moveTo(-13, -5); ctx.lineTo(2, -5); ctx.lineTo(2, -12); ctx.lineTo(14, 0); ctx.lineTo(2, 12); ctx.lineTo(2, 5); ctx.lineTo(-13, 5); ctx.closePath(); ctx.fillStyle = '#6d8092'; ctx.fill(); ctx.restore();
        }
      } else if (o.type === 'exit') {
        const g = 0.5 + 0.5 * Math.sin(w.time * 3);
        ctx.fillStyle = `rgba(43,138,75,${0.12 + 0.12 * g})`; ctx.fillRect(o.x, o.y, o.w, o.h);
        ctx.fillStyle = C.good; ctx.beginPath(); ctx.roundRect(mx - 14, o.y + 4, 28, o.h - 6, [12, 12, 0, 0]); ctx.fill();
        ctx.fillStyle = '#dff5e5'; ctx.beginPath(); ctx.roundRect(mx - 10, o.y + 8, 20, o.h - 10, [9, 9, 0, 0]); ctx.fill();
        ctx.fillStyle = C.good; ctx.beginPath(); ctx.arc(mx + 5, my + 4, 2.4, 0, 7); ctx.fill();
      } else if (o.type === 'gate') {
        const col = o.open ? C.good : C.bad;
        ctx.globalAlpha = o.open ? 0.25 : 1; ctx.fillStyle = o.open ? '#dff5e5' : '#f7e3e0'; ctx.fillRect(o.x, o.y, o.w, o.h);
        ctx.strokeStyle = col; ctx.lineWidth = 4; ctx.beginPath(); for (let x = o.x + 6; x < o.x + o.w; x += 12) { ctx.moveTo(x, o.y + 1); ctx.lineTo(x, o.y + o.h - 1); } ctx.stroke(); ctx.globalAlpha = 1;
        const plaque = { x: o.x + 1, y: my - 13, w: o.w - 2, h: 26 };
        box(ctx, plaque, 5, '#fff', col, 2); drawFormula(ctx, o.segs, mx, my, plaque.w - 8, 20, C.ink);
      } else if (o.type === 'bank') {
        box(ctx, { x: o.x + 2, y: o.y + 5, w: 26, h: 25 }, 4, '#fff6d6', C.energy, 2.5); ctx.fillStyle = C.energy; ctx.fillRect(mx - 5, o.y + 1, 10, 4);
        drawFormula(ctx, [{ s: '+' + o.value, up: 0 }], mx, my + 2.5, 22, 17, '#8a6200');
      } else if (o.type === 'number') {
        o.look = this.look(o, p); box(ctx, o, 18, C.numFill, C.num); drawFormula(ctx, o.segs, mx, my, o.w - 10, 22, C.ink); if (o.mode !== 'still') modeMark(ctx, o, C.num);
      } else if (o.type === 'operator') {
        o.look = this.look(o, p); const on = o.energy > 0, monster = o.energy === Infinity, col = on ? (o.op === '0*f' ? C.bad : C.op) : '#9aa1a8';
        if (monster) spikes(ctx, o, col);
        box(ctx, o, 4, !on ? '#f0f0f0' : o.op === '0*f' ? '#fdeceb' : C.opFill, col); ctx.strokeStyle = col; ctx.lineWidth = 1; ctx.strokeRect(o.x + 5, o.y + 5, o.w - 10, o.h - 10);
        const nw = naturalWidth(o.segs, o), text = (x, y, w, size) => o.frac ? drawFraction(ctx, o.frac, x, y, w, 16, on ? C.ink : '#80878d') : drawFormula(ctx, o.segs, x, y, w, size, on ? C.ink : '#80878d');
        if (hasSign(o)) { // a narrow monster carries its long formula on a sign below, with an arrow to it
          const th = o.frac ? 44 : 26; box(ctx, { x: mx - nw / 2 - 2, y: o.y + o.h + 7, w: nw + 4, h: th }, 5, '#fff', col, 1.5); text(mx, o.y + o.h + 7 + th / 2, nw - 4, 19); drawFormula(ctx, [{ s: '↓', up: 0 }], mx, my, 20, 24, col);
        } else text(mx, my, o.w - (o.frac ? 17 : 13), 21); if (!monster) energyBar(ctx, o, o.energy, C.op); if (on && o.op !== '0*f') cooldown(ctx, o, C.op); if (o.mode !== 'still' && on) modeMark(ctx, o, col);
      }
    }
    // the function and its radius
    if (w.status !== 'lost') {
      const v = w.oval();
      ctx.beginPath(); ctx.ellipse(v.cx, v.cy, v.a, v.b, 0, 0, 7); ctx.fillStyle = 'rgba(31,99,198,.09)'; ctx.fill(); ctx.strokeStyle = 'rgba(31,99,198,.3)'; ctx.lineWidth = 1.2; ctx.stroke();
      box(ctx, p, 11, C.fFill, C.f, 3); drawFormula(ctx, p.segs, v.cx, v.cy, p.w - 9, 22, C.ink);
      energyBar(ctx, p, p.energy, C.energy); cooldown(ctx, p, C.f);
      if (w.status === 'playing') for (const o of w.objects) {
        const num = o.type === 'number' && p.energy > 0, op = o.type === 'operator' && o.energy > 0;
        if (!(num || op) || o.op === '0*f' || w.near(o) > 1) continue;
        const segs = this.preview(w, o); if (!segs) continue;
        const tw = Math.min(E.segLen(segs) * 9 + 22, 190), below = p.y + p.h <= o.y + 6 || o.y - cy < 28, y = below ? o.y + o.h + (hasSign(o) ? (o.frac ? 56 : 38) : 6) : o.y - 28;
        ctx.globalAlpha = 0.92; box(ctx, { x: o.x + o.w / 2 - tw / 2, y, w: tw, h: 22 }, 6, '#fff', num ? C.num : C.op, 1.2);
        drawFormula(ctx, [{ s: '→\u2009', up: 0 }, ...segs], o.x + o.w / 2, y + 11, tw - 8, 16, num ? C.num : C.op); ctx.globalAlpha = 1;
      }
    }
    this.bits = this.bits.filter(b => (b.t -= dt) > 0);
    for (const b of this.bits) { b.x += b.vx * dt; b.y += b.vy * dt; ctx.globalAlpha = Math.min(1, b.t * 2); ctx.fillStyle = b.color; ctx.fillRect(b.x - 2.5, b.y - 2.5, 5, 5); }
    this.floats = this.floats.filter(b => (b.t -= dt) > 0);
    for (const b of this.floats) { ctx.globalAlpha = Math.min(1, b.t * 1.6); drawFormula(ctx, b.segs, b.x, b.y - 24 - (1.5 - b.t) * 26, 260, 24, b.color); }
    ctx.globalAlpha = 1;
    // hunters on the way, outside the picture
    if (w.status === 'playing') for (const o of w.objects) if (o.mode === 'hunt' && o.awake) {
      const x = o.x + o.w / 2, y = o.y + o.h / 2, a = cx + 16, b = cx + this.vw - 16, c = cy + 16, d = cy + this.vh - 16;
      if (x > a - 30 && x < b + 30 && y > c - 30 && y < d + 30) continue;
      ctx.save(); ctx.translate(Math.max(a, Math.min(b, x)), Math.max(c, Math.min(d, y))); ctx.rotate(Math.atan2(y - py, x - px));
      ctx.beginPath(); ctx.moveTo(13, 0); ctx.lineTo(-8, -10); ctx.lineTo(-8, 10); ctx.closePath(); ctx.fillStyle = o.op === '0*f' ? '#ff6b5e' : '#c08cf0'; ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke(); ctx.restore();
    }
  }
  look(o, p) { const dx = p.x + p.w / 2 - o.x - o.w / 2, dy = p.y - o.y, n = Math.hypot(dx, dy) || 1; return [dx / n, dy / n]; }
}

// Graph of f on [-6, 6].
export const drawGraph = (cv, f) => {
  const d = Math.min(window.devicePixelRatio || 1, 3), W = cv.clientWidth, H = cv.clientHeight;
  if (!W) return;
  cv.width = W * d; cv.height = H * d;
  const ctx = cv.getContext('2d'); ctx.setTransform(d, 0, 0, d, 0, 0); ctx.clearRect(0, 0, W, H);
  const X = 6, u = W / (2 * X), Y = H / 2 / u, px = x => W / 2 + x * u, py = y => H / 2 - y * u;
  ctx.strokeStyle = C.grid; ctx.lineWidth = 1; ctx.beginPath();
  for (let i = -X; i <= X; i++) { ctx.moveTo(px(i), 0); ctx.lineTo(px(i), H); }
  for (let j = -Math.floor(Y); j <= Y; j++) { ctx.moveTo(0, py(j)); ctx.lineTo(W, py(j)); }
  ctx.stroke();
  ctx.strokeStyle = '#8796a5'; ctx.beginPath(); ctx.moveTo(0, H / 2); ctx.lineTo(W, H / 2); ctx.moveTo(W / 2, 0); ctx.lineTo(W / 2, H); ctx.stroke();
  ctx.fillStyle = '#6d7b89'; ctx.font = '10px sans-serif'; ctx.textAlign = 'center'; ctx.direction = 'ltr';
  for (const i of [-4, -2, 2, 4]) ctx.fillText(String(i).replace('-', '−'), px(i), H / 2 + 11);
  for (const j of [-2, 2]) if (Math.abs(j) < Y - 0.3) ctx.fillText(String(j).replace('-', '−'), W / 2 - 9, py(j) + 3.5);
  ctx.strokeStyle = C.f; ctx.lineWidth = 2.2; ctx.lineJoin = 'round'; ctx.beginPath();
  let on = false;
  for (let i = 0; i <= W; i++) { const y = E.evalNum(f, (i - W / 2) / u); if (!Number.isFinite(y)) { on = false; continue; } const q = Math.max(-H, Math.min(2 * H, py(y))); if (on) ctx.lineTo(i, q); else ctx.moveTo(i, q); on = true; }
  ctx.stroke();
};
