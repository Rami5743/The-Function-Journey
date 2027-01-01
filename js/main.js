import { LEVELS as TRAINING, needs, versionFor } from './levels.js';
import { CHALLENGE } from './challenge.js';
import { World, DT } from './world.js';
import { solver } from './bot.js';
import { Renderer, drawGraph } from './render.js';
import { play, setSound } from './audio.js';
import { formula } from './ops.js';
import * as E from './expr.js';
import { html } from './typeset.js';
import { load, store as keep, shared, join } from './progress.js';
import { ACHIEVEMENTS, trophy, earnedBy } from './achievements.js';
import { createAccount } from './account.js';
import { createRatings, RATINGS } from './ratings.js';

const LEVELS = [...TRAINING, ...CHALLENGE];
const PARTS = [TRAINING, CHALLENGE], TABS = ['training', 'challenge', 'achievements', 'rules'];
let account = null;
const part = l => PARTS.find(p => p.includes(l)), number = l => part(l).indexOf(l) + 1;
const $ = id => document.getElementById(id);
const save = load();
const store = () => { keep(save); account?.changed(); };
const pair = t => `<span data-l="he">${t.he}</span><span data-l="en" lang="en-US">${t.en}</span>`;
const stars = n => [1, 2, 3].map(i => `<span class="${i <= n ? 'on' : ''}">★</span>`).join('');

// ---------- level page ----------
const NEED = { agility: { he: 'דורש זריזות', en: 'Needs agility' }, trig: { he: 'דורש טריגונומטריה', en: 'Needs trigonometry' }, calculus: { he: 'דורש חדו״א', en: 'Needs calculus' } };
const FILTERS = [...document.querySelectorAll('[data-filter]')];
const hidden = () => FILTERS.filter(f => !f.checked).map(f => f.dataset.filter);
const onShow = l => versionFor(l, hidden()); // the level, or a version of it without what is hidden, or nothing
const ICON = Object.fromEntries(FILTERS.map(f => [f.dataset.filter, f.parentElement.querySelector('.need').innerHTML])); // drawn once, in the page
const small = f => { const n = E.segLen(E.show(formula(f))); return n > 8 ? ` style="font-size:${(1.45 * 8 / n).toFixed(2)}rem"` : ''; }; // a long formula stays on its card
const menu = () => {
  PARTS.forEach((levels, k) => { $(TABS[k]).innerHTML = levels.filter(onShow).map(base => {
    const l = onShow(base);
    const s = save.done[l.id] ?? 0;
    return `<li><button class="card${s ? ' done' : ''}" data-level="${LEVELS.indexOf(base)}">
      <span class="no">${number(base)}</span><span class="title">${pair(l.name)}</span>
      <span class="formula" translate="no" dir="ltr"${small(l.f)}>${html(E.show(formula(l.f)))}</span>
      <span class="foot"><span class="needs">${needs(l).map(n => `<span class="need ${n}">${ICON[n]}<span class="sr">${pair(NEED[n])}</span></span>`).join('')}</span><span class="stars" aria-label="${s}/3">${stars(s)}</span></span></button></li>`;
  }).join(''); });
  const total = LEVELS.reduce((a, l) => a + (save.done[l.id] ?? 0), 0);
  $('total').textContent = `${total}/${LEVELS.length * 3}`;
    const tab = TABS[save.tab] ? save.tab : 0; // the tab on show, kept between visits
  $('filters').hidden = !PARTS[tab]; showAchievements();
  TABS.forEach((t, k) => { $('tab-' + t).setAttribute('aria-selected', k === tab); $('tab-' + t).tabIndex = k === tab ? 0 : -1; $('panel-' + t).hidden = k !== tab; });
  $('none').hidden = !PARTS[tab] || $(TABS[tab]).children.length > 0;
  const next = (PARTS[tab] ?? LEVELS).find(l => !save.done[l.id] && onShow(l));
  $('continue').hidden = !next; $('continue').dataset.level = LEVELS.indexOf(next);
};

// ---------- achievements ----------
const showAchievements = () => {
  for (const kind of ['progress', 'special']) {
    const all = ACHIEVEMENTS.filter(a => a.kind === kind), got = all.filter(a => save.got[a.id]);
    $('count-' + kind).textContent = `${got.length}/${all.length}`;
    $('list-' + kind).innerHTML = [...got, ...all.filter(a => !save.got[a.id])].map(a => `<li class="${save.got[a.id] ? 'got' : ''}" data-achievement="${a.id}">${trophy(a, !!save.got[a.id])}<div><b>${pair({ he: a.he[0], en: a.en[0] })}</b><p>${pair({ he: a.he[1], en: a.en[1] })}</p></div></li>`).join('');
  }
};
const toasts = []; // each: a picture, a heading and a text
const say = (heading, text, picture = '') => { const idle = !toasts.length; toasts.push({ heading, text, picture }); if (idle) toast(); };
const toast = () => { // one at a time
  const a = toasts[0]; if (!a) return;
  $('toast').innerHTML = `${a.picture}<div><small>${pair(a.heading)}</small><b>${pair(a.text)}</b></div>`;
  $('toast').hidden = false; play('bank');
  setTimeout(() => { $('toast').hidden = true; toasts.shift(); setTimeout(toast, 250); }, 3200);
};
const award = (ids, quiet = false) => {
  const fresh = ids.filter(id => !save.got[id]);
  if (!fresh.length) return;
  for (const id of fresh) save.got[id] = 1;
  store(); if (!world) showAchievements();
  if (!quiet) for (const a of fresh.map(id => ACHIEVEMENTS.find(a => a.id === id))) say({ he: 'הישג חדש', en: 'New achievement' }, { he: a.he[0], en: a.en[0] }, trophy(a));
};

// ---------- account ----------
const letters = t => String(t ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const showUser = user => {
  const m = user?.user_metadata ?? {}, name = m.full_name || m.name || user?.email, picture = /^https:/.test(m.avatar_url ?? m.picture ?? '') ? m.avatar_url ?? m.picture : '';
  $('sign-in').hidden = !!user; $('user').hidden = !user; $('kept').innerHTML = '';
  if (user) $('user-name').innerHTML = `${picture ? `<img src="${letters(picture)}" alt="" referrerpolicy="no-referrer">` : ''}<span translate="no" dir="auto">${letters(name)}</span>`;
};
const ratings = createRatings({
  box: { root: $('rate'), buttons: $('rate-buttons'), note: $('rate-note'), signIn: $('rate-sign-in'), comment: $('comment'), send: $('comment-send') }, pair, account: () => account,
  returned: (row, heading) => { const l = LEVELS.find(l => l.id === row.level.split('~')[0]); if (l) { const r = RATINGS[row.rating - 1]; say(heading, r ? { he: `${l.name.he}: ${r.he}`, en: `${l.name.en}: ${r.en}` } : l.name); } },
});
account = createAccount({
  onUser: user => { ratings.onUser(user); showUser(user); if (user) award(['connected']); },
  read: () => shared(save),
  receive: (state, id) => {
    save.kept ??= {};
    if (save.owner && save.owner !== id) { // another player on this browser: put the progress of the first one aside
      save.kept[save.owner] = join(save.kept[save.owner], save); Object.assign(save, shared({})); save.got.connected = 1;
    }
    Object.assign(save, join(join(save, state), save.kept[id])); delete save.kept[id];
    save.owner = id; keep(save); award(earnedBy(save), true); if (!world) menu();
  },
  onSaved: (id, ok) => { $('kept').innerHTML = pair(ok ? { he: 'ההתקדמות נשמרת בחשבון', en: 'Progress is saved to the account' } : { he: 'ההתקדמות נשמרת רק בדפדפן הזה', en: 'Progress is saved in this browser only' }); },
});
const signIn = (button, note) => async () => { button.disabled = true; try { await account.signIn(); } catch { note.innerHTML = pair({ he: 'ההתחברות לא הצליחה. נסו שוב.', en: 'Signing in did not work. Try again.' }); } button.disabled = false; };
$('sign-in').onclick = signIn($('sign-in'), $('kept')); $('rate-sign-in').onclick = signIn($('rate-sign-in'), $('rate-note'));
$('sign-out').onclick = () => account.signOut().catch(() => {});

// ---------- a level ----------
const R = new Renderer($('board'));
let at = -1, level = null, world = null, run = null, bot = null, paused = false, attempt = 0, last = 0, acc = 0, shown = '';
const held = [];

const show = screen => { $('menu').hidden = screen !== 'menu'; $('game').hidden = screen !== 'game'; };
const fit = () => { if (!world || $('game').hidden) return; const r = $('stage').getBoundingClientRect(); if (world.level.big) R.resize(world, r.width, r.height); else R.resize(world, r.width, Math.max(220, window.innerHeight - r.top - (matchMedia('(pointer: coarse) and (max-width: 800px)').matches ? 190 : 24))); shown = ''; };

const begin = (i, { demo = false, push = true } = {}) => {
  at = i; const base = LEVELS[i], L = level = onShow(base) ?? base; save.tab = PARTS.indexOf(part(base));
  world = new World(L, demo ? 100 + i : 1 + attempt++ + Math.floor(Math.random() * 1e6));
  if (demo) save.helped[base.id] = 1; else save.tries[base.id] = (save.tries[base.id] ?? 0) + 1;
  store(); run = { kills: [], changes: 0, hits: 0, hunters: world.objects.some(o => o.mode === 'hunt') };
  bot = demo ? solver(world) : null; held.length = 0; pause(false); acc = 0; shown = '';
  R.reset(); show('game'); $('dialog').hidden = true;
  $('game').classList.toggle('wide', !!L.big); document.body.classList.toggle('still', !!L.big); $('level-no').textContent = number(base); $('hints').open = false; $('level-name').innerHTML = pair(L.name); $('hint').innerHTML = pair(L.hint); $('more').hidden = !L.more; $('hint-more').hidden = true; $('hint-more').innerHTML = L.more ? pair(L.more) : '';
  $('demo-note').hidden = !demo;
  showSpeed(); showPlot();
  if (push && location.hash !== '#' + L.id) history.pushState(null, '', '#' + L.id);
  fit(); $('board').focus({ preventScroll: true }); window.scrollTo(0, 0);
};
const toMenu = (push = true) => {
  world = null; at = -1; document.body.classList.remove('still'); $('dialog').hidden = true; show('menu'); menu();
  if (push) history.pushState(null, '', location.pathname + location.search);
};

const following = () => { const p = part(LEVELS[at]); return p.slice(p.indexOf(LEVELS[at]) + 1).find(onShow); }; // the next level on show
const demoTime = l => l.record ? [...l.record.matchAll(/\d+/g)].reduce((t, m) => t + +m[0], 0) * DT : 0;
const dialog = kind => {
  const won = kind === 'won', L = level, next = following();
  let n = 0;
  const first = !save.done[L.id];
  if (won && !bot) {
    n = 1 + (world.acts <= L.par.acts ? 1 : 0) + (world.time <= L.par.time ? 1 : 0);
    save.done[L.id] = Math.max(save.done[L.id] ?? 0, n); store();
    award(earnedBy(save, { ...run, level: L, base: LEVELS[at], world, first, tries: save.tries[L.id], helped: save.helped[L.id], fast: world.time < demoTime(L) }));
    $('goal').innerHTML = pair({ he: `הפעלות: ${world.acts} (כוכב עד ${L.par.acts}). זמן: ${Math.ceil(world.time)} שניות (כוכב עד ${L.par.time}).`, en: `Interactions: ${world.acts} (star: up to ${L.par.acts}). Time: ${Math.ceil(world.time)} seconds (star: up to ${L.par.time}).` });
  } else $('goal').innerHTML = '';
  if (won && bot) award(['student']);
  if (!won && !bot) award(['zero']);
  const T = won ? (bot ? { he: 'כך פותרים. עכשיו תורכם', en: 'This is one way. Your turn' } : at === LEVELS.indexOf(part(LEVELS[at]).at(-1)) ? { he: 'כל הכבוד! הגעתם לסוף המסע', en: 'Well done! You reached the end of the journey' } : { he: 'כל הכבוד! עברתם את השלב', en: 'Well done! Level complete' })
    : { he: 'הפונקציה הפכה לאפס ומתה', en: 'The function became 0 and died' };
  $('dialog-title').innerHTML = pair(T);
  $('dialog-stars').innerHTML = won && !bot ? stars(n) : ''; $('dialog').className = kind;
  ratings.show(won ? { level: [LEVELS[at].id, ...L.without ?? []].join('~'), solved: !bot, version: (L.without ?? []).join('+') } : null);
  $('next').hidden = !(won && !bot && next);
  $('dialog').hidden = false;
  ($('next').hidden ? $('again') : $('next')).focus();
};

const note = e => { // what the achievements want to know about a run
  if (e.type === 'kill' && e.undefined) { run.kills.push(e.o); award(['undefined']); }
  if (e.type === 'operator' && !E.same(e.from, e.to)) run.changes++;
  if (['operator', 'number', 'kill', 'lost'].includes(e.type) && e.o?.mode === 'hunt') run.hits++;
};
// The speed is remembered apart for levels where things move and for the others,
// where there is nothing to wait for. 1 is the slowest.
const FASTEST = 3, SPEEDS = { moving: 1, still: 2.5 };
const pace = () => needs(level).includes('agility') ? 'moving' : 'still';
const speed = () => Math.max(1, Math.min(FASTEST, Number(save.speed?.[pace()]) || SPEEDS[pace()]));
const showSpeed = () => { $('speed').value = speed(); $('speed-value').textContent = `×${speed()}`; };
$('speed').oninput = () => { save.speed = { ...save.speed, [pace()]: +$('speed').value }; keep(save); showSpeed(); };
$('speed').onchange = () => $('board').focus({ preventScroll: true }); // the arrows move the function again
// The window with the graph, in the levels that have no graph beside the board.
const showPlot = () => { $('plot').hidden = !(level?.big && save.plot); $('plot-show').setAttribute('aria-pressed', !!save.plot); shown = ''; };
const plot = on => { save.plot = on; keep(save); showPlot(); $('board').focus({ preventScroll: true }); };
let corner = 0;
const keepClear = () => { // it moves to another corner when the function comes near
  const b = $('board').getBoundingClientRect(), s = $('stage').getBoundingClientRect(), { offsetWidth: w, offsetHeight: h } = $('plot'), p = world.player, pad = $('pad').getBoundingClientRect();
  const left = s.left + 14, right = s.right - 14 - w, top = s.top + 14, bottom = s.bottom - 14 - h, x = b.left + p.x - R.cam.x, y = b.top + p.y - R.cam.y;
  const clear = ([cx, cy]) => !(x + p.w + 40 > cx && x - 40 < cx + w && y + p.h + 40 > cy && y - 40 < cy + h) && !(pad.width && pad.right > cx && pad.left < cx + w && pad.bottom > cy && pad.top < cy + h);
  const corners = [[left, bottom], [right, bottom], [left, top], [right, top]];
  if (!clear(corners[corner])) corner = Math.max(0, corners.findIndex(clear));
  const [cx, cy] = corners[corner]; $('plot').style.left = `${cx - s.left}px`; $('plot').style.top = `${cy - s.top}px`;
};
const frame = now => {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (!world) return;
  if (!paused && world.status === 'playing') {
    acc += dt * speed();
    while (acc >= DT && world.status === 'playing') { acc -= DT; world.step(bot ? bot.input() : held.at(-1) ?? null); }
    for (const e of world.takeEvents()) {
      R.handle(e, world); play(e.type); if (!bot) note(e);
      if (e.type === 'won' || e.type === 'lost') { const w = world; setTimeout(() => { if (world === w) dialog(e.type); }, e.type === 'won' ? 350 : 900); }
    }
  }
  R.draw(world, paused ? 0 : dt);
  const k = E.key(world.player.f);
  if (k !== shown) { shown = k; $('formula').innerHTML = html(world.player.segs); if (!world.level.big) drawGraph($('graph'), world.player.f); else if (save.plot) { $('plot-formula').innerHTML = html(world.player.segs); drawGraph($('plot-graph'), world.player.f); } }
  if (world.level.big && save.plot) keepClear();
  $('energy').textContent = world.player.energy; $('acts').textContent = world.acts; $('time').textContent = Math.floor(world.time);
};

// ---------- input ----------
const KEYS = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', KeyA: 'left', KeyD: 'right', KeyW: 'up', KeyS: 'down',
  Numpad4: 'left', Numpad6: 'right', Numpad8: 'up', Numpad2: 'down' };
const press = d => { if (!held.includes(d)) held.push(d); }, release = d => { const i = held.indexOf(d); if (i >= 0) held.splice(i, 1); };
const pause = v => { paused = v; $('pause').setAttribute('aria-pressed', v); $('paused').hidden = !v; };
addEventListener('keydown', e => {
  if (!world || e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('textarea')) return; // somebody is writing
  const d = KEYS[e.code];
  if (d && $('dialog').hidden) { press(d); e.preventDefault(); if (paused) pause(false); } else if (e.code === 'KeyR') begin(at, { push: false }); else if (e.code === 'KeyP') pause(!paused); else if (e.code === 'KeyG' && world.level.big) plot(!save.plot); else if (e.code === 'Escape') toMenu();
});
addEventListener('keyup', e => { const d = KEYS[e.code]; if (d) release(d); });
addEventListener('blur', () => { held.length = 0; });
document.addEventListener('visibilitychange', () => { if (document.hidden && world?.status === 'playing') pause(true); });
const padDir = e => { const r = $('pad').getBoundingClientRect(), x = e.clientX - r.x - r.width / 2, y = e.clientY - r.y - r.height / 2; return Math.hypot(x, y) < 12 ? null : Math.abs(x) > Math.abs(y) ? (x > 0 ? 'right' : 'left') : (y > 0 ? 'down' : 'up'); };
const padSet = d => { held.length = 0; if (d) held.push(d); $('pad').dataset.on = d ?? ''; };
$('pad').addEventListener('pointerdown', e => { $('pad').setPointerCapture(e.pointerId); padSet(padDir(e)); if (paused) pause(false); e.preventDefault(); });
$('pad').addEventListener('pointermove', e => { if (e.buttons || e.pressure) padSet(padDir(e)); });
for (const t of ['pointerup', 'pointercancel']) $('pad').addEventListener(t, () => padSet(null));

document.addEventListener('click', e => { const b = e.target.closest('[data-level]'); if (b) begin(+b.dataset.level); });
for (const f of FILTERS) f.onchange = () => menu();
const choose = k => { save.tab = k; store(); menu(); };
TABS.forEach((t, k) => {
  $('tab-' + t).onclick = () => choose(k);
  $('tab-' + t).onkeydown = e => { // the arrows follow the order on the screen
    const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (!step) return;
    const to = (k + (document.documentElement.dir === 'rtl' ? -step : step) + TABS.length) % TABS.length;
    choose(to); $('tab-' + TABS[to]).focus(); e.preventDefault();
  };
});
$('back').onclick = $('to-menu').onclick = () => toMenu();
$('restart').onclick = $('again').onclick = () => begin(at, { push: false });
$('next').onclick = () => begin(LEVELS.indexOf(following()));
$('pause').onclick = () => pause(!paused);
$('plot-show').onclick = () => plot(!save.plot); $('plot-hide').onclick = () => plot(false);
$('hints').addEventListener('toggle', () => { if ($('hints').open && level) { save.helped[level.id] = 1; store(); } });
$('more').onclick = () => { $('more').hidden = true; $('hint-more').hidden = false; };
$('demo').onclick = () => begin(at, { demo: true, push: false });
const sound = () => { setSound(save.sound); $('sound').setAttribute('aria-pressed', save.sound); };
$('sound').onclick = () => { save.sound = !save.sound; store(); sound(); };
const route = () => { const i = LEVELS.findIndex(l => '#' + l.id === location.hash); if (i >= 0) begin(i, { push: false }); else toMenu(false); };
addEventListener('popstate', route); addEventListener('resize', fit);
award(earnedBy(save), true); sound(); route(); requestAnimationFrame(t => { last = t; frame(t); });
window.journey = { get world() { return world; }, get bot() { return bot; }, LEVELS, camera: () => ({ ...R.cam }) };
