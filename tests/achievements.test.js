import test from 'node:test';
import assert from 'node:assert/strict';
import { ACHIEVEMENTS, earnedBy, trophy } from '../js/achievements.js';
import { shared, join } from '../js/progress.js';
import { LEVELS as TRAINING, needs } from '../js/levels.js';
import { CHALLENGE } from '../js/challenge.js';

const save = (done = {}, more = {}) => ({ ...shared({ done }), ...more });
const all = (levels, n) => Object.fromEntries(levels.map(l => [l.id, n]));
const win = o => ({ kills: [], changes: 0, hits: 0, hunters: false, first: true, tries: 2, helped: 1, fast: false, level: TRAINING[0], base: TRAINING[0], ...o });

test('every achievement is complete, and has a way to be earned', () => {
  assert.equal(new Set(ACHIEVEMENTS.map(a => a.id)).size, ACHIEVEMENTS.length);
  const byName = ['undefined', 'zero', 'student', 'connected'];
  for (const a of ACHIEVEMENTS) {
    assert.ok(a.he.length === 2 && a.en.length === 2 && a.emblem, a.id); assert.ok(!/[a-z]/i.test(a.he.join('')) && !/[֐-׿]/.test(a.en.join('')), a.id);
    assert.equal(!!(a.test || a.win), !byName.includes(a.id), a.id); assert.match(trophy(a), /<svg/);
  }
});
test('achievements of progress', () => {
  assert.deepEqual(earnedBy(save()), []);
  assert.deepEqual(earnedBy(save({ first: 1 })), ['first']);
  assert.deepEqual(earnedBy(save(all(TRAINING, 1))), ['first', 'half', 'trained']);
  const everything = earnedBy(save(all([...TRAINING, ...CHALLENGE], 3)));
  assert.deepEqual(everything, ACHIEVEMENTS.filter(a => a.kind === 'progress').map(a => a.id));
  assert.deepEqual(earnedBy({ ...save({ first: 1 }), got: { first: 1 } }), []);
});
test('achievements of one victory', () => {
  const only = o => earnedBy(save(), win(o)), big = CHALLENGE[0], hunter = { type: 'operator', mode: 'hunt', energy: Infinity }, still = { type: 'operator', mode: 'still', energy: 9 };
  assert.deepEqual(only({}), []);
  assert.deepEqual(only({ kills: [still] }), []); assert.deepEqual(only({ kills: [hunter] }), ['hunter']); assert.deepEqual(only({ kills: [hunter, hunter] }), ['hunter', 'slayer']);
  assert.deepEqual(only({ changes: 6 }), ['chameleon']); assert.deepEqual(only({ tries: 10 }), ['stubborn']); assert.deepEqual(only({ tries: 1 }), []);
  assert.deepEqual(only({ base: big, tries: 1 }), ['oneshot']); assert.deepEqual(only({ base: big, tries: 1, first: false }), []);
  assert.deepEqual(only({ base: big, hunters: true }), ['untouched']); assert.deepEqual(only({ base: big, hunters: true, hits: 1 }), []);
  assert.deepEqual(only({ base: big, helped: undefined }), ['alone']); assert.deepEqual(only({ base: big, fast: true }), ['fast']); assert.deepEqual(only({ level: { without: ['trig'] } }), ['other']);
});
test('joining two copies keeps the better of each, and ignores rubbish', () => {
  const a = { done: { first: 1, doors: 3 }, got: { first: 1 }, tries: { first: 4 } }, b = { done: { first: 2, sine: 1 }, got: { star: 1 }, tries: { first: 2 }, sound: false };
  const j = join(a, b); assert.deepEqual(j, { done: { first: 2, doors: 3, sine: 1 }, got: { first: 1, star: 1 }, tries: { first: 4 }, helped: {} });
  assert.deepEqual(join(b, a).done, { first: 2, sine: 1, doors: 3 }); assert.deepEqual(join(j, j), j);
  assert.deepEqual(join(null, { done: { x: 'a', '<b>': 3, y: -1, ok: 2.9 }, got: 7 }), { done: { ok: 2 }, got: {}, tries: {}, helped: {} });
});
test('planner: ten challenging levels in which nothing moves', () => {
  const quiet = CHALLENGE.filter(l => !needs(l).includes('agility')), got = levels => earnedBy(save(all(levels, 1))).includes('planner');
  assert.ok(quiet.length >= 10); assert.equal(got(quiet.slice(0, 10)), true); assert.equal(got(quiet.slice(0, 9)), false);
  assert.equal(got([...quiet.slice(0, 9), ...CHALLENGE.filter(l => !quiet.includes(l)), ...TRAINING]), false);
});
