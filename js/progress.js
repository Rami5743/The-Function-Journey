// The saved progress of a player, and how two copies of it are joined.
//   done:   level id -> stars      got:    achievement id -> 1
//   tries:  level id -> attempts   helped: level id -> 1 (hint or demonstration)
const KEY = 'function-journey', MAPS = ['done', 'got', 'tries', 'helped'];
const clean = m => Object.fromEntries(Object.entries(m && typeof m === 'object' ? m : {}).filter(([k, v]) => /^[\w-]{1,40}$/.test(k) && Number.isFinite(v) && v > 0).map(([k, v]) => [k, Math.min(Math.floor(v), 1e6)]).filter(([, v]) => v > 0));

export const load = () => {
  let s = {};
  try { s = JSON.parse(localStorage.getItem(KEY)) ?? {}; } catch { /* first visit */ }
  return { ...s, sound: s.sound ?? true, ...shared(s) };
};
export const store = s => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* private mode */ } };

// The part that follows the player between devices.
export const shared = s => Object.fromEntries(MAPS.map(k => [k, clean(s?.[k])]));
// The better of the two in every entry, so nothing is ever lost.
export const join = (a, b) => {
  const x = shared(a), y = shared(b);
  return Object.fromEntries(MAPS.map(k => { const m = { ...x[k] }; for (const [i, v] of Object.entries(y[k])) m[i] = Math.max(m[i] ?? 0, v); return [k, m]; }));
};
