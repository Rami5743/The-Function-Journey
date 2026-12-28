// Formulas on the canvas and on the page, from the segments of expr.js.
import { isTall } from './expr.js';

// Splits segments into pieces of one style: {s, up, it: slanted, bar: under a root,
// tall: a bracket around a fraction}, or {num, den}, each a list of pieces.
export const pieces = segs => {
  const out = [], open = [];
  for (const g of segs) {
    if (g.frac) { out.push({ num: pieces(g.frac.num), den: pieces(g.frac.den) }); for (const b of open) b.tall = true; continue; }
    for (const m of g.s.matchAll(/(sin|cos|ln)|([xfeπ])|((?<=√)\d+|[()|√]|[^xfeπ()|√](?:(?!sin|cos|ln)[^xfeπ()|√])*)/g)) {
      const p = { s: m[0], up: g.up, it: !!m[2], bar: /[\dxfeπ]/.test(m[0]) && out.at(-1)?.s === '√' };
      out.push(p);
      if (g.up) continue;
      const i = p.s === '|' ? open.findLastIndex(b => b.s === '|') : -1;
      if (p.s === ')' || i >= 0) { const b = i >= 0 ? open.splice(i).at(0) : open.pop(); p.tall = b?.tall; } else if (p.s === '(' || p.s === '|') open.push(p);
    }
  }
  return out;
};

const letters = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const page = list => {
  let out = '', level = 0;
  const to = up => { while (level < up) { out += '<sup>'; level++; } while (level > up) { out += '</sup>'; level--; } };
  for (const p of list) {
    if (p.num) { to(0); out += `<span class="frac"><span>${page(p.num)}</span><span>${page(p.den)}</span></span>`; continue; }
    let t = letters(p.s); if (p.it) t = `<i>${t}</i>`; if (p.bar) t = `<span class="bar-top">${t}</span>`; if (p.tall) t = `<span class="tall">${t}</span>`;
    to(Math.max(0, p.up)); out += t;
  }
  to(0); return out;
};
export const html = segs => page(pieces(segs));

const FONT = '"TeX Math","TeX AMS",Cambria,Georgia,"Times New Roman",serif'; // the fonts of LaTeX, see css/style.css
if (typeof document !== 'undefined') for (const f of ['italic 20px "TeX Math"', '20px "TeX Math"', '20px "TeX AMS"']) document.fonts.load(f, 'x∄').catch(() => {});
const ITALIC = { f: 0.108, 'π': 0.036 }; // italic corrections, in em
const SMALL = 8 / 11; // the type of a fraction, as in segLen
const font = (size, it) => `${it ? 'italic ' : ''}${size}px ${FONT}`;

const measure = (ctx, list, size) => list.reduce((w, p) => {
  if (p.num) { p.size = size * SMALL; p.a = measure(ctx, p.num, p.size); p.b = measure(ctx, p.den, p.size); p.w = Math.max(p.a, p.b) + size * 0.12; return w + p.w; }
  p.size = size * 0.7 ** Math.min(Math.abs(p.up), 3); ctx.font = font(p.size, p.it); p.w = ctx.measureText(p.s).width + p.size * (ITALIC[p.s] ?? 0); return w + p.w;
}, 0);
const draw = (ctx, list, x, cy, size) => list.forEach((p, i) => {
  if (p.num) {
    draw(ctx, p.num, x + (p.w - p.a) / 2, cy - p.size * 0.56, p.size); draw(ctx, p.den, x + (p.w - p.b) / 2, cy + p.size * 0.6, p.size);
    ctx.fillRect(x + size * 0.03, cy - 0.5, p.w - size * 0.06, Math.max(1.1, size * 0.05)); x += p.w; return;
  }
  if (p.up > 0 && list[i - 1]?.up < 0) x -= list[i - 1].w - size * 0.2; // limits of an integral, one above the other
  const base = cy + size * 0.32 - (p.up > 0 ? size * (0.16 + 0.25 * p.up) : p.up < 0 ? -size * 0.3 : 0);
  ctx.font = font(p.size, p.it);
  if (p.tall) { ctx.save(); ctx.translate(x, cy); ctx.scale(1, 1.6); ctx.fillText(p.s, 0, size * 0.25); ctx.restore(); } else ctx.fillText(p.s, x, base);
  if (p.bar) ctx.fillRect(x - p.size * 0.02, base - p.size * 0.8, p.w + p.size * 0.02, Math.max(0.9, p.size * 0.045)); // the bar of a root
  x += p.w;
});
// Centred at (cx, cy), and smaller if it is wider than maxW or, with a fraction, taller than maxH.
export const drawFormula = (ctx, segs, cx, cy, maxW, size, color, maxH = Infinity) => {
  const list = pieces(segs); if (isTall(segs)) size = Math.min(size, maxH / 1.62);
  let w = measure(ctx, list, size);
  if (w > maxW) { size *= maxW / w; w = measure(ctx, list, size); }
  ctx.fillStyle = color; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'; ctx.direction = 'ltr';
  draw(ctx, list, cx - w / 2, cy, size);
  return w;
};
