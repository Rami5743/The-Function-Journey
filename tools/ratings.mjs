// Prints what the players think of the levels: node tools/ratings.mjs
// Totals only. The names are in the table journey_ratings, which the owner can open.
import { PROJECT } from '../js/account-config.js';
import { LEVELS } from '../js/levels.js';
import { CHALLENGE } from '../js/challenge.js';

const r = await fetch(`${PROJECT.url}/rest/v1/rpc/journey_rating_summary`, { method: 'POST', headers: { apikey: PROJECT.key, 'content-type': 'application/json' }, body: '{}' });
if (!r.ok) { console.error(r.status, await r.text()); process.exit(1); }
const levels = new Map();
for (const { level, rating, solved, votes } of await r.json()) {
  const l = levels.get(level) ?? { n: [0, 0, 0, 0], watched: 0 }; levels.set(level, l);
  l.n[rating - 1] += votes; if (!solved) l.watched += votes;
}
const place = key => { const [id, ...without] = key.split('~'), rest = without.length ? `, without ${without.join(' and ')}` : ''; for (const [name, part] of [['training', LEVELS], ['challenge', CHALLENGE]]) { const i = part.findIndex(l => l.id === id); if (i >= 0) return `${name} ${i + 1} ${part[i].name.en}${rest}`; } return key; };
const rows = [...levels].map(([id, l]) => { const votes = l.n.reduce((a, b) => a + b); return { level: place(id), average: +(l.n.reduce((a, n, k) => a + n * (k + 1), 0) / votes).toFixed(2), votes, skip: l.n[0], fine: l.n[1], good: l.n[2], excellent: l.n[3], watched: l.watched }; });
if (rows.length) console.table(rows.sort((a, b) => b.average - a.average || b.votes - a.votes)); else console.log('No ratings yet.');
