// What happens in the recorded runs of the challenging levels: do the hunters hunt,
// how near do they come, what changes the function. node tools/report.mjs [id]
import { CHALLENGE } from '../js/challenge.js';
import { versions } from '../js/levels.js';
import { World, CELL } from '../js/world.js';
import { solver } from '../js/bot.js';
import * as E from '../js/expr.js';

const only = process.argv[2];
for (const base of CHALLENGE) for (const L of versions(base)) {
  if (only && L.id !== only) continue;
  const w = new World(L), s = solver(w), hunters = new Map(), story = [];
  while (w.status === 'playing' && s.i < s.runs.length) {
    const before = w.objects.filter(o => o.mode === 'hunt').map(o => [o, o.x, o.y]);
    w.step(s.input());
    for (const [o, x, y] of before) if (o.awake) {
      const h = hunters.get(o) ?? { awake: 0, moving: 0, near: Infinity };
      h.awake++; if (o.x !== x || o.y !== y) h.moving++; h.near = Math.min(h.near, Math.hypot(o.x - w.player.x, o.y - w.player.y) / CELL); hunters.set(o, h);
    }
    for (const e of w.takeEvents()) {
      if (e.type === 'operator' && !E.same(e.from, e.to)) story.push(`${w.time.toFixed(0)}s ${e.o.op} → ${E.str(e.to)}`);
      if (e.type === 'number') story.push(`${w.time.toFixed(0)}s ${E.str(e.from)} → ${E.str(e.to)}`);
      if (e.type === 'kill' && e.undefined) story.push(`${w.time.toFixed(0)}s ${e.o.op} dies`);
    }
  }
  console.log(`${L.id}${L.without ? ' without ' + L.without.join('+') : ''}: ${w.status} in ${w.time.toFixed(0)}s`);
  for (const [o, h] of hunters) console.log(`   hunter ${o.op ?? 'number'} (${o.sym}): awake ${(h.awake / 60).toFixed(0)}s, moving ${(h.moving / 60).toFixed(0)}s, nearest ${h.near.toFixed(1)} cells`);
  if (only) { console.log('   ' + story.join('\n   ')); console.log(L.map.join('\n')); }
}
