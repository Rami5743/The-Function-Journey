// An example of a small level made with build.mjs: node tools/example.mjs
import { Plan, operator, monster, number, gate, print } from './build.mjs';
import { solve } from './solver.mjs';

const m = new Plan(4, 3).snake(['01']); // one link of the middle row is a door instead
m.player(0, 0, 1, 1).pillars(0, 0).pillars(1, 0).block(2, 0).pillars(3, 0).pillars(2, 1).block(1, 1).pillars(0, 1);
m.put(monster("f'", 'hunt', { speed: 122, range: 14, wait: 1.5 }), 1, 0, 12, 6);
m.put(operator('exp(f)'), 2, 0, 7, 1); // the way to be safe from it
m.put(operator('f-1'), 2, 1, 7, 6);
const door = m.door(number('ln(2)'), 0, 1, 'right');
m.put(operator('f-1'), 1, 1, 7, 6);
m.traffic(0, 2, [[8, 230]]).traffic(1, 2, [[4, 240], [9, 250]]).exit(3, 2, 13, 4);
const level = m.level({ id: 'example', name: { he: 'דוגמה', en: 'Example' }, hint: { he: 'דוגמה בלבד.', en: 'Only an example.' }, f: 'x', energy: 1 });

const plan = [
  { to: m.at(2, 0, 7, 2), change: 'exp(x)' }, { to: m.at(2, 1, 7, 5), change: 'exp(x)-1' }, { to: m.at(1, 1, 7, 5), change: 'exp(x)-2' },
  { kill: door }, { to: m.at(3, 2, 13, 4), exit: true },
];
const r = solve(level, plan, { seconds: 100, log: console.error });
console.error(r.ok ? 'solved' : r);
console.log(print(level, r.record));
console.log('\n  example: [\n' + plan.map(g => '    ' + JSON.stringify(g) + ',').join('\n') + '\n  ],');
