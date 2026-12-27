// Searches for a winning run of a challenging level, after the plan in plans.mjs.
//   node tools/solve.mjs swarm                      the level
//   node tools/solve.mjs swarm~calculus             its version without calculus
//   node tools/solve.mjs swarm --speed 0.93         a slower player: is there room for error?
//   node tools/solve.mjs swarm --write              keep the run found, in js/challenge.js
//   node tools/solve.mjs --all --speed 0.93         every level, four at a time
// More: --beam 120 (wider, slower), --seconds 300.
import { readFileSync, writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { CHALLENGE } from '../js/challenge.js';
import { versions } from '../js/levels.js';
import { PLANS } from './plans.mjs';
import { solve } from './solver.mjs';

const args = process.argv.slice(2), option = (n, d) => { const i = args.indexOf('--' + n); return i < 0 ? d : +args[i + 1]; };
if (args.includes('--all')) {
  const queue = Object.keys(PLANS), rest = args.filter(a => a !== '--all' && a !== '--write'); let bad = 0;
  await Promise.all([1, 2, 3, 4].map(async () => { while (queue.length) { const id = queue.shift(); let out = ''; const code = await new Promise(done => { const p = spawn(process.execPath, [fileURLToPath(import.meta.url), id, ...rest]); p.stdout.on('data', d => out += d); p.stderr.on('data', d => out += d); p.on('close', done); }); if (code) bad++; console.log(id.padEnd(20), (out.split('\n').find(l => /^(won|FAILED)/.test(l)) ?? out.trim()).slice(0, 170)); } }));
  process.exit(bad ? 1 : 0);
}
const [id, without] = (args[0] ?? '').split('~'), base = CHALLENGE.find(l => l.id === id);
const level = base && versions(base).find(v => (v.without ?? []).join('+') === (without ?? ''));
if (!level || !PLANS[args[0]]) { console.error('Known: ' + Object.keys(PLANS).join(' ')); process.exit(2); }
const r = solve(level, PLANS[args[0]], { speed: option('speed', 1), beam: option('beam', 60), seconds: option('seconds', 150), log: console.log });
if (!r.ok) { console.log('FAILED', JSON.stringify(r)); process.exit(1); }
console.log(`won in ${r.time.toFixed(1)}s, ${r.acts} interactions`);
if (args.includes('--write')) {
  if (option('speed', 1) !== 1) throw new Error('only a run at full speed can be kept');
  const file = new URL('../js/challenge.js', import.meta.url), text = readFileSync(file, 'utf8');
  let from = text.indexOf(`id: '${id}'`); if (without) from = text.indexOf(`without: ['${without.split('+').join("', '")}']`, from);
  const at = text.indexOf("record: '", from) + 9, end = text.indexOf("'", at);
  if (from < 0 || at < 9) throw new Error('no record field to fill');
  writeFileSync(file, text.slice(0, at) + r.record + text.slice(end)); console.log(`kept. par: { acts: ${r.acts + 1}, time: ${Math.ceil(r.time * 1.5 / 5) * 5} } suits this run`);
} else console.log(r.record);
