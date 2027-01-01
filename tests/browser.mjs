// Plays the published page in a real browser. Usage: node tests/browser.mjs [address]
import { LEVELS, versionFor } from '../js/levels.js';
import { CHALLENGE } from '../js/challenge.js';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium, devices } = createRequire(process.env.PLAYWRIGHT_FROM ?? '/')('playwright');

let base = process.argv[2], server;
if (!base) {
  const root = new URL('..', import.meta.url), type = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml' };
  server = createServer(async (q, r) => {
    const p = new URL(q.url, 'http://x').pathname.slice(1) || 'index.html';
    try { const b = await readFile(new URL(p, root)); r.setHeader('content-type', type[p.split('.').pop()] ?? 'text/plain'); r.end(b); } catch { r.statusCode = 404; r.end(); }
  }).listen(0);
  base = `http://localhost:${server.address().port}/`;
}
const browser = await chromium.launch();
const errors = [];
const page = async (opt = {}, path = '') => {
  const c = await browser.newContext(opt); c.setDefaultTimeout(12000); await c.route(/github\.io\/count\.js/, r => r.abort());
  const p = await c.newPage(); p.on('pageerror', e => errors.push(e.message)); await p.goto(base + path); await p.waitForSelector('.levels .card, #game:not([hidden])', { state: 'attached' }); return p;
};
// A stand-in for the library of Supabase: an account, and one table, kept in the test.
const cloud = async (context, server) => {
  await context.exposeFunction('cloudCall', (what, x) => { server.calls.push(what); if (server.broken && what !== 'in') return { error: { message: 'no table' } }; if (what === 'read') return { data: server.rows[x] ? { state: server.rows[x] } : null }; if (what === 'rated') return { data: (server.ratings ?? []).filter(r => r.user_id === x) }; if (what === 'rate') { const all = server.ratings ??= [], i = all.findIndex(r => r.user_id === x.user_id && r.level === x.level); if (i < 0) all.push(x); else all[i] = { ...all[i], ...x }; } if (what === 'write') server.rows[x.user_id] = JSON.parse(JSON.stringify(x.state)); return {}; });
  await context.route(/supabase-js/, r => r.fulfill({ contentType: 'text/javascript', body: `window.supabase = { createClient: () => { let cb; const user = () => JSON.parse(localStorage.getItem('sb-test-auth-token')); const tell = e => cb(e, user() ? { user: user() } : null);
    return { auth: { onAuthStateChange: f => { cb = f; setTimeout(() => tell('INITIAL_SESSION'), 10); }, signInWithOAuth: async o => { window.cloudCall('in'); localStorage.setItem('sb-test-auth-token', JSON.stringify(${JSON.stringify(server.user)})); location.assign(o.options.redirectTo + '#access_token=1'); location.reload(); return {}; }, signOut: async () => { localStorage.removeItem('sb-test-auth-token'); tell('SIGNED_OUT'); return {}; } },
      from: table => table === 'journey_ratings' ? { select: () => ({ eq: (k, id) => window.cloudCall('rated', id) }), upsert: row => window.cloudCall('rate', row) } : ({ select: () => ({ eq: (k, id) => ({ maybeSingle: () => window.cloudCall('read', id) }) }), upsert: row => window.cloudCall('write', row) }) }; } };` }));
};
const tests = {
  'account: sign in, join, send, second account, sign out': async () => {
    const server = { rows: { u1: { done: { first: 3, sine: 2 }, got: { star: 1 } } }, calls: [], user: { id: 'u1', user_metadata: { full_name: 'Ada <b>L</b>' } } };
    const p = await page({}, '?lang=en'); await cloud(p.context(), server);
    assert.equal(await p.isVisible('#user'), false); assert.equal(server.calls.length, 0);
    await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('function-journey')) ?? {}; s.done = { first: 1, doors: 2 }; localStorage.setItem('function-journey', JSON.stringify(s)); }); await p.reload();
    await p.click('#sign-in'); await p.waitForSelector('#user:not([hidden])'); assert.equal(await p.innerText('#user-name'), 'Ada <b>L</b>'); assert.equal(await p.innerText('h1'), 'The Function Journey');
    await p.waitForFunction(() => document.getElementById('kept').innerText.includes('saved to the account'));
    assert.deepEqual(server.rows.u1.done, { first: 3, doors: 2, sine: 2 }); assert.equal(server.rows.u1.got.connected, 1); assert.equal(await p.locator('.card.done').count(), 3);
    await p.click('#sign-out'); await p.waitForSelector('#sign-in:not([hidden])'); assert.equal(await p.locator('.card.done').count(), 3);
    await p.evaluate(() => { localStorage.setItem('sb-test-auth-token', JSON.stringify({ id: 'u2', email: 'b@example.com' })); }); await p.reload(); await p.waitForFunction(() => document.getElementById('kept').innerText.includes('saved to the account'));
    assert.equal(await p.locator('.card.done').count(), 0); assert.deepEqual(server.rows.u2.done, {}); // nothing of the first player
    await p.evaluate(() => { localStorage.setItem('sb-test-auth-token', JSON.stringify({ id: 'u1' })); }); await p.reload(); await p.waitForFunction(() => document.querySelectorAll('.card.done').length === 3);
  },
  'account: without the table progress stays here, and the game says so': async () => {
    const server = { rows: {}, calls: [], broken: true, user: { id: 'u1', email: 'a@example.com' } }; const p = await page(); await cloud(p.context(), server);
    await p.evaluate(() => localStorage.setItem('function-journey', JSON.stringify({ done: { first: 1 } }))); await p.reload(); await p.click('#sign-in');
    await p.waitForFunction(() => document.getElementById('kept').innerText.includes('רק בדפדפן')); assert.equal(await p.locator('.card.done').count(), 1);
  },
  'rating: a guest is sent to sign in, and the choice waits; a player rates and changes it': async () => {
    const server = { rows: {}, calls: [], ratings: [], user: { id: 'u1', user_metadata: { full_name: 'Ada' } } }, p = await page({}, '#first'); await cloud(p.context(), server);
    const win = () => p.evaluate(() => { const w = journey.world, x = w.objects.find(o => o.type === 'exit'); w.player.x = x.x + 5; w.player.y = x.y + 5; });
    await win(); await p.waitForSelector('#dialog.won:not([hidden])'); assert.equal(await p.locator('#rate-buttons button').count(), 4); assert.match(await p.innerText('#rate-buttons'), /עדיף לוותר\s+סבבה\s+טוב\s+מצוין/);
    assert.equal(await p.isVisible('#rate-sign-in'), false); await p.click('#rate-buttons button:nth-child(3)'); await p.fill('#comment', 'שלב יפה'); await p.click('#comment-send'); assert.match(await p.innerText('#rate-note'), /צריך קודם להיכנס/); assert.equal(server.ratings.length, 0);
    await p.click('#rate-sign-in'); await p.waitForSelector('#user:not([hidden])', { state: 'attached' }); await p.waitForFunction(() => /הדירוג וההערה נשמרו/.test(document.getElementById('toast').innerText));
    assert.deepEqual(server.ratings, [{ level: 'first', solved: true, version: '', rating: 3, comment: 'שלב יפה', user_id: 'u1' }]);
    await p.evaluate(() => { location.hash = ''; }); await p.goto(base + '#first'); await p.reload(); await p.waitForSelector('#game:not([hidden])'); await p.evaluate(() => { document.getElementById('hints').open = true; }); await p.click('#demo'); await win(); await p.waitForSelector('#dialog.won:not([hidden])');
    await p.waitForSelector('#rate-buttons button:nth-child(3)[aria-pressed="true"]'); await p.click('#rate-buttons button:nth-child(4)'); await p.waitForFunction(() => /תודה/.test(document.getElementById('rate-note').innerText));
    assert.equal(server.ratings.length, 1); assert.equal(server.ratings[0].rating, 4); assert.equal(server.ratings[0].solved, false);
    await p.click('#to-menu'); await p.click('#tab-challenge'); const choose = async v => { await p.click(`[data-level="${LEVELS.length + CHALLENGE.findIndex(l => l.id === 'swarm')}"].card`); await win(); await p.waitForSelector('#dialog.won:not([hidden])'); if (v) { await p.click(`#rate-buttons button:nth-child(${v})`); await p.waitForFunction(() => /תודה/.test(document.getElementById('rate-note').innerText)); } const on = await p.locator('#rate-buttons [aria-pressed="true"]').allInnerTexts(); await p.click('#to-menu'); return on.join(); };
    assert.equal(await choose(2), 'סבבה'); await p.uncheck('[data-filter="calculus"]'); assert.equal(await choose(), ''); assert.equal(await choose(4), 'מצוין'); await p.check('[data-filter="calculus"]'); assert.equal(await choose(), 'סבבה'); // two versions, two ratings
    assert.deepEqual(server.ratings.filter(r => r.level.startsWith('swarm')).map(r => [r.level, r.version, r.rating]), [['swarm', '', 2], ['swarm~calculus', 'calculus', 4]]);
    await p.click('#tab-training'); await p.click('[data-level="0"].card'); await win(); await p.waitForSelector('#dialog.won:not([hidden])');
    await p.fill('#comment', ''); await p.click('#comment'); await p.keyboard.type('great, pr g'); assert.equal(await p.inputValue('#comment'), 'great, pr g'); assert.ok(await p.isVisible('#dialog')); // the keys of the game are letters here
    const first = () => server.ratings.find(r => r.level === 'first'); await p.click('#comment-send'); await p.waitForFunction(() => /ההערה נשמרה/.test(document.getElementById('rate-note').innerText)); assert.equal(first().comment, 'great, pr g'); assert.equal(first().rating, 4);
    await p.click('#rate-buttons button:nth-child(2)'); await p.waitForFunction(() => /הדירוג נשמר/.test(document.getElementById('rate-note').innerText)); assert.equal(first().comment, 'great, pr g'); await p.click('#rate-buttons button:nth-child(4)'); await p.waitForTimeout(150);
    await p.click('#again'); await win(); await p.waitForSelector('#dialog.won:not([hidden])'); assert.equal(await p.inputValue('#comment'), 'great, pr g');
    server.broken = true; await p.click('#rate-buttons button:nth-child(1)'); await p.waitForFunction(() => /לא נשמר/.test(document.getElementById('rate-note').innerText)); assert.equal(await p.getAttribute('#rate-buttons button:nth-child(4)', 'aria-pressed'), 'true');
  },
  'achievements: earned in play, shown, kept': async () => {
    const p = await page({}, '#derivative'); await p.waitForSelector('#game:not([hidden])');
    await p.evaluate(() => { const w = journey.world, d = w.objects.find(o => o.op); w.player.x = d.x - 60; w.player.y = d.y; });
    await p.waitForSelector('#toast:not([hidden])', { timeout: 15000 }); assert.match(await p.innerText('#toast'), /אפס מוחלט/);
    await p.click('#to-menu'); await p.click('#tab-achievements'); assert.equal(await p.locator('.achievements li').count(), 25); assert.equal(await p.locator('.achievements li.got').count(), 1);
    await p.reload(); await p.waitForSelector('.achievements li.got'); assert.equal(await p.innerText('#count-special'), '1/13');
  },
  'keyboard: first level, congratulation, level page, reload': async () => {
    const p = await page();
    assert.equal(await p.locator('.card:enabled').count(), LEVELS.length + CHALLENGE.length);
    await p.click('[data-level="0"].card'); await p.locator('#speed').fill('1');
    await p.keyboard.down('ArrowDown'); await p.waitForTimeout(700); await p.keyboard.up('ArrowDown');
    await p.keyboard.down('ArrowUp'); await p.waitForTimeout(150); await p.keyboard.up('ArrowUp');
    // steer by the keys only, reading the position
    const pos = () => p.evaluate(() => { const o = journey.world.player; return [o.x + o.w / 2, o.y + o.h / 2, journey.world.status]; });
    for (let i = 0; i < 60; i++) { const [, y] = await pos(); if (Math.abs(y - 168) < 8) break; const k = y > 168 ? 'ArrowUp' : 'ArrowDown'; await p.keyboard.down(k); await p.waitForTimeout(30); await p.keyboard.up(k); }
    await p.keyboard.down('ArrowRight'); await p.waitForSelector('#dialog.won:not([hidden])', { timeout: 8000 }); await p.keyboard.up('ArrowRight');
    assert.match(await p.innerText('#dialog-title'), /כל הכבוד/);
    await p.click('#to-menu'); assert.equal(await p.locator('.card.done').count(), 1);
    await p.reload(); await p.waitForSelector('.card.done'); assert.equal(await p.locator('.card.done').count(), 1);
  },
  'death shows the message and restarts from the initial formula': async () => {
    const p = await page(); await p.evaluate(() => localStorage.setItem('function-journey', JSON.stringify({ done: Object.fromEntries(journey.LEVELS.map(l => [l.id, 1])) })));
    await p.goto(base + '#derivative'); await p.reload(); await p.waitForSelector('#game:not([hidden])');
    await p.evaluate(() => { const w = journey.world, d = w.objects.find(o => o.op); w.player.x = d.x - 60; w.player.y = d.y; });
    await p.waitForSelector('#dialog.lost:not([hidden])', { timeout: 15000 }); await p.click('#again'); await p.waitForFunction(() => document.getElementById('formula').innerText !== '0');
    assert.equal(await p.innerText('#formula').then(t => t.replace(/\s/g, '')), 'x2−2x');
  },
  'demonstration wins without stars; back button': async () => {
    const p = await page(); await p.click('[data-level="1"].card'); await p.click('summary'); await p.click('#demo');
    await p.waitForSelector('#dialog.won:not([hidden])', { timeout: 25000 }); assert.equal(await p.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('function-journey') ?? '{"done":{}}').done).length), 0);
    await p.goBack(); await p.waitForSelector('#menu:not([hidden])');
  },
  'number pad moves in all four directions': async () => {
    const p = await page(); await p.click('[data-level="0"].card');
    const pos = () => p.evaluate(() => [journey.world.player.x, journey.world.player.y]);
    for (const [k, i, s] of [['Numpad6', 0, 1], ['Numpad2', 1, 1], ['Numpad4', 0, -1], ['Numpad8', 1, -1]]) {
      const a = await pos(); await p.keyboard.down(k); await p.waitForTimeout(250); await p.keyboard.up(k); const b = await pos();
      assert.ok((b[i] - a[i]) * s > 10, k);
    }
  },
  'formulas are drawn on the board, in the fonts of LaTeX': async () => {
    const p = await page({ viewport: { width: 1200, height: 800 } }); await p.click('[data-level="0"].card'); await p.waitForTimeout(500);
    const r = await p.evaluate(() => {
      const cv = document.getElementById('board'), w = journey.world, k = cv.width / w.width, g = cv.getContext('2d');
      const dark = o => { const d = g.getImageData((o.x + 6) * k, (o.y + 6) * k, (o.w - 14) * k, (o.h - 12) * k).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] < 250) n++; return n; };
      return { f: dark(w.player), n: dark(w.objects.find(o => o.type === 'number')), fonts: ['italic 20px "TeX Math"', '20px "TeX Math"'].every(f => document.fonts.check(f)), loaded: [...document.fonts].filter(f => f.status === 'loaded').length };
    });
    assert.ok(r.f > 40 && r.n > 10, JSON.stringify(r)); assert.ok(r.fonts && r.loaded === 3, 'fonts');
  },
  'the last level opens for a new player': async () => { const p = await page(); await p.click('#tab-challenge'); await p.click(`[data-level="${LEVELS.length + CHALLENGE.length - 1}"].card`); assert.equal(await p.innerText('#level-no'), String(CHALLENGE.length)); },
  'big level: fills the window, no graph, the picture moves near the edge': async () => {
    const p = await page({ viewport: { width: 1280, height: 720 } }, '#hunt'); await p.waitForTimeout(400);
    const b = await p.locator('#board').boundingBox(), h = await p.locator('#game header').boundingBox();
    assert.ok(b.width >= 1279 && Math.abs(b.y + b.height - 720) < 2 && h.height < 60, JSON.stringify([b, h])); assert.equal(await p.isVisible('#graph'), false);
    const cam = () => p.evaluate(() => journey.camera()); const at = t => p.evaluate(x => { const q = journey.world.player; q.x = x * 48; for (const o of [...journey.world.objects]) if (o.op) journey.world.remove(o); }, t);
    await at(5); await p.waitForTimeout(100); const a = await cam(); await at(12); await p.waitForTimeout(100); assert.equal((await cam()).x, a.x); await at(30); await p.waitForTimeout(100); assert.ok((await cam()).x > a.x + 200);
    await p.click('#hints summary'); assert.ok(await p.isVisible('#demo'));
  },
  'tabs: one journey at a time, kept after a level and a reload': async () => {
    const p = await page(); const shown = () => p.locator('.card:visible').count();
    assert.equal(await shown(), 22); await p.click('#tab-challenge'); assert.equal(await shown(), CHALLENGE.length);
    await p.reload(); await p.waitForSelector('.card:visible'); assert.equal(await shown(), CHALLENGE.length);
    await p.focus('#tab-challenge'); await p.keyboard.press('ArrowRight'); assert.equal(await shown(), 22); assert.equal(await p.isVisible('#rules'), false);
    await p.click('#tab-rules'); assert.equal(await shown(), 0); assert.ok(await p.isVisible('#rules')); assert.ok(await p.isVisible('#continue'));
    const [bar, tab] = await Promise.all(['.tabs', '#tab-rules'].map(q => p.locator(q).boundingBox())); assert.ok(tab.x - bar.x < 3, 'at the left end');
    await p.goto(base + '#swarm'); await p.reload(); await p.waitForSelector('#game:not([hidden])'); await p.click('#back'); assert.equal(await shown(), CHALLENGE.length);
  },
  'filters: icons without text on the cards, checkboxes for both journeys': async () => {
    const p = await page(); const shown = () => p.locator('.card:visible').count();
    assert.equal(await p.locator('[data-level="19"].card .need svg').count(), 2); // period: trigonometry and calculus
    assert.equal(await p.locator('#filters input:checked').count(), 3); assert.equal(await shown(), 22);
    await p.uncheck('[data-filter="calculus"]'); assert.equal(await shown(), 17); assert.equal(await p.locator('.need.calculus:visible').count(), 1); // the one of the filter
    await p.click('[data-level="9"].card'); await p.waitForFunction(() => document.getElementById('formula').innerText); assert.equal((await p.innerText('#formula')).replace(/\s/g, ''), '2x+18'); await p.click('#back'); // a version without calculus
    const without = hidden => CHALLENGE.filter(l => versionFor(l, hidden)).length;
    await p.click('#tab-challenge'); assert.equal(await shown(), without(['calculus'])); await p.uncheck('[data-filter="trig"]'); await p.uncheck('[data-filter="agility"]'); assert.equal(await shown(), without(['calculus', 'trig', 'agility']));
    for (const f of ['calculus', 'trig', 'agility']) await p.check(`[data-filter="${f}"]`); assert.equal(await shown(), CHALLENGE.length); assert.equal(await p.isVisible('#none'), false);
    await p.click('#tab-rules'); assert.equal(await p.isVisible('#filters'), false);
  },
  'speed: slowest where things move, fast elsewhere, each remembered': async () => {
    const p = await page({}, '#hunt'); await p.waitForSelector('#game:not([hidden])'); const value = () => p.inputValue('#speed'), rate = async () => { const a = await p.evaluate(() => [journey.world.time, performance.now()]); await p.waitForTimeout(700); const b = await p.evaluate(() => [journey.world.time, performance.now()]); return (b[0] - a[0]) / (b[1] - a[1]) * 1000; };
    assert.equal(await value(), '1'); assert.equal(await p.getAttribute('#speed', 'min'), '1'); assert.ok(Math.abs(await rate() - 1) < 0.2);
    await p.click('#back'); await p.click('[data-level="23"].card'); assert.equal(await value(), '2.5'); assert.ok(Math.abs(await rate() - 2.5) < 0.4);
    await p.focus('#speed'); await p.locator('#speed').fill('3'); await p.locator('#speed').dispatchEvent('change'); const x = await p.evaluate(() => journey.world.player.x);
    await p.keyboard.down('ArrowRight'); await p.waitForTimeout(200); await p.keyboard.up('ArrowRight'); assert.ok(await p.evaluate(() => journey.world.player.x) > x + 20); assert.equal(await value(), '3');
    await p.reload(); await p.waitForSelector('#game:not([hidden])'); assert.equal(await value(), '3'); await p.click('#back'); await p.click('[data-level="22"].card'); assert.equal(await value(), '1');
  },
  'a second hint waits for its own click': async () => {
    const p = await page({}, '#workshop'); await p.waitForSelector('#game:not([hidden])'); await p.click('#hints summary'); assert.ok(await p.isVisible('#more')); assert.equal(await p.isVisible('#hint-more'), false);
    await p.click('#more'); assert.ok((await p.innerText('#hint-more')).length > 40); assert.equal(await p.isVisible('#more'), false);
    await p.click('#restart'); await p.click('#hints summary'); assert.equal(await p.isVisible('#hint-more'), false);
    await p.click('#back'); await p.click('[data-level="22"].card'); await p.click('#hints summary'); assert.equal(await p.isVisible('#more'), false);
  },
  'the word Paused goes away with the pause': async () => {
    const p = await page({}, '#hunt'); await p.waitForSelector('#game:not([hidden])'); const word = () => p.isVisible('#paused');
    await p.keyboard.press('p'); assert.ok(await word()); await p.keyboard.press('r'); assert.equal(await word(), false); // restarted while paused
    await p.keyboard.press('p'); await p.click('#back'); await p.click('#tab-training'); await p.click('[data-level="0"].card'); assert.equal(await word(), false); // another level
    await p.keyboard.press('p'); assert.ok(await word()); await p.keyboard.press('ArrowRight'); assert.equal(await word(), false); assert.equal(await p.getAttribute('#pause', 'aria-pressed'), 'false');
  },
  'graph: a window in the challenging levels, live, remembered, out of the way': async () => {
    const p = await page({ viewport: { width: 1100, height: 650 } }, '#hunt'); await p.waitForSelector('#game:not([hidden])'); assert.equal(await p.isVisible('#plot'), false);
    await p.click('#plot-show'); assert.ok(await p.isVisible('#plot')); await p.waitForFunction(() => document.getElementById('plot-formula').innerText.includes('1')); const picture = () => p.evaluate(() => document.getElementById('plot-graph').toDataURL()), one = await picture();
    await p.keyboard.press('p'); await p.evaluate(() => { const w = journey.world, g = journey.LEVELS.find(l => l.id === 'swarm'); w.player.f = new w.constructor(g).player.f; }); await p.waitForTimeout(200); assert.notEqual(await picture(), one);
    for (const side of [1, -1]) { // wherever the function is, the window is elsewhere
      await p.evaluate(s => { const w = journey.world; w.player.x = s > 0 ? 60 : w.width - 120; w.player.y = w.height - 120; }, side); await p.waitForTimeout(250);
      assert.ok(await p.evaluate(() => { const w = journey.world, c = journey.camera(), b = document.getElementById('board').getBoundingClientRect(), g = document.getElementById('plot').getBoundingClientRect(), x = b.left + w.player.x - c.x, y = b.top + w.player.y - c.y; return x + w.player.w < g.left || x > g.right || y + w.player.h < g.top || y > g.bottom; }));
    }
    await p.reload(); await p.waitForSelector('#plot:not([hidden])'); await p.keyboard.press('g'); assert.equal(await p.isVisible('#plot'), false); await p.keyboard.press('g'); await p.click('#plot-hide'); assert.equal(await p.isVisible('#plot'), false);
    await p.click('#back'); await p.click('#tab-training'); await p.click('[data-level="0"].card'); assert.equal(await p.isVisible('#plot-show'), false); assert.ok(await p.isVisible('#graph'));
  },
  'pause, sound, language': async () => {
    const p = await page({}, '?lang=en'); assert.equal(await p.innerText('h1'), 'The Function Journey'); await p.click('[data-level="0"].card'); await p.keyboard.press('p'); await p.waitForTimeout(100);
    const t = await p.evaluate(() => journey.world.time); await p.waitForTimeout(300); assert.equal(await p.evaluate(() => journey.world.time), t); assert.equal(await p.innerText('#level-name'), 'First Step');
  },
  'phone: touch pad moves, nothing scrolls sideways': async () => {
    const p = await page(devices['iPhone 13']); await p.tap('[data-level="0"].card'); await p.waitForTimeout(200);
    const b = await p.locator('#pad').boundingBox(), x0 = await p.evaluate(() => journey.world.player.x);
    assert.ok(b.y + b.height <= p.viewportSize().height, 'the pad is on the screen');
    await p.mouse.move(b.x + b.width - 25, b.y + b.height / 2); await p.mouse.down(); await p.waitForTimeout(400); await p.mouse.up();
    assert.ok(await p.evaluate(() => journey.world.player.x) > x0 + 30); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  },
};
let bad = 0;
const queue = Object.entries(tests); // five at a time: more would slow the game itself down
await Promise.all([1, 2, 3, 4, 5].map(async () => { while (queue.length) { const [n, f] = queue.shift(); try { await f(); console.log('ok   ', n); } catch (e) { bad++; console.log('FAIL ', n, '\n', e.message); } } }));
if (errors.length) { bad++; console.log('page errors', errors); }
await browser.close(); server?.close(); process.exit(bad ? 1 : 0);
