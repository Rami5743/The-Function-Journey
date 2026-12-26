let ctx, on = true;
export const setSound = v => { on = v; };
const tone = (f, t = 0, len = 0.14, type = 'triangle', g = 0.12, to = f) => {
  const o = ctx.createOscillator(), a = ctx.createGain(), s = ctx.currentTime + t;
  o.type = type; o.frequency.setValueAtTime(f, s); o.frequency.exponentialRampToValueAtTime(to, s + len);
  a.gain.setValueAtTime(g, s); a.gain.exponentialRampToValueAtTime(0.001, s + len);
  o.connect(a).connect(ctx.destination); o.start(s); o.stop(s + len);
};
const S = {
  number: () => tone(440, 0, 0.12, 'triangle', 0.12, 520),
  kill: () => { tone(520, 0, 0.1); tone(780, 0.08, 0.18); },
  operator: () => { tone(300, 0, 0.2, 'sine', 0.16, 620); },
  bank: () => { tone(660, 0, 0.08); tone(880, 0.07, 0.08); tone(1100, 0.14, 0.14); },
  awake: () => { tone(160, 0, 0.12, 'square', 0.05); tone(120, 0.1, 0.16, 'square', 0.05); },
  ready: () => tone(980, 0, 0.05, 'sine', 0.04),
  lost: () => tone(300, 0, 0.6, 'sawtooth', 0.08, 60),
  won: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.11, 0.25)),
};
export const play = name => {
  if (!on || !S[name]) return;
  try { ctx ??= new AudioContext(); if (ctx.state === 'suspended') ctx.resume(); S[name](); } catch { /* no sound here */ }
};
