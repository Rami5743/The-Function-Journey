// Looks for planning puzzles (levels such as The Workshop): three rooms of operators
// that work once each, a gate after the first and after the second room, and a number
// at the end. Prints those with exactly one shortest solution.
//   node tools/puzzles.mjs poly 60 7        kind (poly, trig, exp), seconds, seed
// Printed: length of the solution, start | operators of the rooms | gates | number,
// and under it the solution. The Workshop, with length 7, is as hard as it should get.
import { formula, number, applyOperator, applyToNumber, satisfies } from '../js/ops.js';
import * as E from '../js/expr.js';

const KINDS = {
  poly: { ops: ["f'", 'f(x+1)', 'f(x-1)', 'f-1', 'f+1', 'f(2x)', 'x*f', '-f', 'f^2', 'f(f(x))', 'f-f(0)', 'f(-x)', 'f/2', '2f', 'f+x'], start: ['x', 'x^2', '1-x', 'x+1', '2x-1'], gates: ['f(-x)=f(x)', 'f(-x)=-f(x)', 'f(0)=0', 'f(1)=0', 'f(0)=1', 'f(1)=1', 'f>0', 'f>=0', 'f(2)=0', 'f(0)=-1', 'f(1-x)=f(x)', 'f(-1)=0', 'f(1)=2', 'f(0)=2'], numbers: ['2', '3', '-2', '5', '1/2', '-3', '4', '-1', '-4', '3/2', 'sqrt(2)', 'sqrt(3)'] },
  trig: { ops: ["f'", 'f(x+pi/2)', 'f(2x)', 'f^2', '-f', '1-f', 'f(-x)', 'f+1', 'f-1', 'f(x/2)', '2f'], start: ['sin(x)', 'cos(x)'], gates: ['f(0)=0', 'f(0)=1', 'f(0)=-1', 'f(x+pi)=f(x)', 'f(x+pi)=-f(x)', 'f>=0', 'f(-x)=f(x)', 'f(-x)=-f(x)', 'f(pi)=0', 'f(0)=2', 'f<=0'], numbers: ['pi/2', 'pi/3', 'pi/4', 'pi/6', 'pi', '2pi/3', '-pi/2', '-pi/4'] },
  exp: { ops: ["f'", 'ln(f)', 'exp(f)', 'x*f', 'f-1', 'f+1', 'f^2', '1/f', 'f(-x)', '-f', 'f(x+1)', 'f-f(0)', "f'/f", 'f(2x)'], start: ['exp(x)', 'x', 'x^2', '2^x'], gates: ['f>0', 'f(0)=0', 'f(0)=1', 'f(1)=0', 'f(1)=1', "f'=f", 'f(-x)=f(x)', 'f(0)=-1', 'f(-1)=0', 'f(1)=e', 'f>=0'], numbers: ['1', '2', '-1', '-2', '1/2', 'ln(2)', 'e', 'sqrt(2)', '-1/2'] },
};
const attempt = (f, otherwise) => { try { return f(); } catch (e) { if (e instanceof E.Undefined || e instanceof E.Unsupported) return otherwise; throw e; } };
const holds = (c, f) => attempt(() => satisfies(c, f), false);

// All shortest solutions, walking freely through the gates that are open to f.
export const shortest = (start, rooms, gates, target, longest = 7) => {
  const ops = rooms.flatMap((r, z) => r.map(op => ({ op, z }))), v = number(target);
  let layer = [{ z: 0, f: formula(start), used: 0, way: [] }];
  for (let length = 0; length <= longest; length++) {
    const next = [], wins = [];
    for (const s of layer) {
      const zones = [s.z];
      for (let z = s.z; z < 2 && holds(gates[z], s.f); z++) zones.push(z + 1);
      for (let z = s.z; z > 0 && holds(gates[z - 1], s.f); z--) zones.push(z - 1);
      for (const z of zones) {
        if (z === 2 && attempt(() => E.isZero(applyToNumber(s.f, v)), false)) wins.push(s.way);
        for (const [i, o] of ops.entries()) {
          if (o.z !== z || s.used >> i & 1) continue;
          const r = applyOperator(o.op, s.f);
          if (!r.ok && !r.dead) return null; // outside the engine: the game could not play it
          if (r.ok && !E.isZero(r.f)) next.push({ z, f: r.f, used: s.used | 1 << i, way: [...s.way, `${o.op} → ${E.str(r.f)}`] });
        }
      }
    }
    if (wins.length) return { length, wins };
    layer = next; if (layer.length > 60000) return null;
  }
  return null;
};

if (process.argv[1]?.endsWith('puzzles.mjs')) {
  const [kind = 'poly', seconds = '60', seed = '1'] = process.argv.slice(2), K = KINDS[kind], end = Date.now() + seconds * 1000; let s = +seed;
  const random = () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const pick = a => a[Math.floor(random() * a.length)];
  while (Date.now() < end) {
    const deck = [...K.ops].sort(() => random() - 0.5), rooms = [deck.splice(0, 3), deck.splice(0, 2 + (random() < 0.5)), deck.splice(0, 2)], start = pick(K.start);
    let f = formula(start), used = 0; const at = []; // a random walk decides which gates and number can be asked for
    for (const r of rooms) { for (const op of r) { if (random() < 0.2) continue; const a = attempt(() => applyOperator(op, f), {}); if (a.ok && E.hasX(a.f) && E.str(a.f).length <= 14) { f = a.f; used++; } } at.push(f); }
    if (used < 5) continue;
    const first = K.gates.filter(g => holds(g, at[0]) && !holds(g, formula(start))), second = K.gates.filter(g => holds(g, at[1]));
    const targets = K.numbers.filter(v => attempt(() => E.isZero(applyToNumber(at[2], number(v))), false));
    if (!first.length || !second.length || !targets.length) continue;
    const gates = [pick(first), pick(second)], target = pick(targets); if (gates[0] === gates[1]) continue;
    const r = attempt(() => shortest(start, rooms, gates, target), null);
    if (r && r.length >= 5 && r.wins.length === 1) console.log(`${r.length}  ${start} | ${rooms.map(a => a.join(' , ')).join(' || ')} | ${gates.join(' ; ')} | ${target}\n     ${r.wins[0].join('   ')}`);
  }
}
