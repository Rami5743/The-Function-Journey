// What the players think of a level. 1 to 4, kept by name in the table of ratings
// (docs/ACCOUNTS.md). A player who is not signed in is sent to sign in first, and
// the choice waits for the return. A version of a level is rated apart: the level is
// then written with what was left out, as in swarm~calculus.
export const RATINGS = [{ he: 'עדיף לוותר', en: 'Better to skip' }, { he: 'סבבה', en: 'Fine' }, { he: 'טוב', en: 'Good' }, { he: 'מצוין', en: 'Excellent' }];
// a face for each rating, from sad to happy
const MOUTHS = ['M8 17c1.8-3 6.2-3 8 0', 'M8.3 15.3h7.4', 'M8 14.3c1.8 2.6 6.2 2.6 8 0', 'M7 13.3h10c-.4 5.6-9.6 5.6-10 0z'];
const face = k => `<svg class="i face f${k + 1}" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M8.8 9v.6M15.2 9v.6"/><path class="mouth" d="${MOUTHS[k]}"/></svg>`;
const WAITING = 'function-journey-rating';
const session = f => { try { return f(sessionStorage); } catch { return null; } }; // there may be no storage

export const createRatings = ({ box, pair, account, returned }) => {
  let user = null, mine = new Map(), now = null, turn = 0; // now: what is being rated
  const note = (t, signIn = false) => {
    box.note.innerHTML = t ? pair(t) : ''; box.signIn.hidden = !signIn;
  };
  const mark = () => box.buttons.querySelectorAll('button').forEach((b, k) => b.setAttribute('aria-pressed', !!now && mine.get(now.level) === k + 1));
  const plain = () => note(user ? { he: 'הדירוג נשמר עם השם שלכם.', en: 'Your rating is kept with your name.' } : null);
  const send = async row => {
    const id = user, t = ++turn, before = mine.get(row.level); mine.set(row.level, row.rating); mark();
    const ok = await account().rate(row);
    if (id !== user) return ok;
    if (!ok && t === turn) { if (before) mine.set(row.level, before); else mine.delete(row.level); mark(); }
    if (now?.level === row.level && t === turn) note(ok ? { he: 'תודה! הדירוג נשמר עם השם שלכם.', en: 'Thank you! Your rating is kept with your name.' } : { he: 'הדירוג לא נשמר. נסו שוב מאוחר יותר.', en: 'The rating was not saved. Try again later.' });
    return ok;
  };
  const choose = rating => {
    const row = { ...now, rating };
    if (user) return send(row);
    session(s => s.setItem(WAITING, JSON.stringify(row)));
    note({ he: 'כדי לדרג צריך קודם להיכנס לחשבון או להירשם. הדירוג שבחרתם יישמר אחרי הכניסה.', en: 'To rate a level, sign in or sign up first. Your choice will be saved once you are in.' }, true);
  };
  box.buttons.innerHTML = RATINGS.map((r, k) => `<button aria-pressed="false">${face(k)}${pair(r)}</button>`).join('');
  box.buttons.querySelectorAll('button').forEach((b, k) => { b.onclick = () => choose(k + 1); });
  return {
    show: row => { now = row; turn++; box.root.hidden = !row; mark(); plain(); if (!user) session(s => s.removeItem(WAITING)); },
    onUser: async u => {
      user = u?.id ?? null; mine = new Map(); mark(); if (now) plain();
      if (!user) return;
      const id = user, rows = await account().ratings(); if (id !== user) return;
      for (const r of rows) if (!mine.has(r.level)) mine.set(r.level, r.rating); mark();
      const row = session(s => JSON.parse(s.getItem(WAITING))); if (!row) return;
      session(s => s.removeItem(WAITING)); returned(row, await send(row));
    },
  };
};
