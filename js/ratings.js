// What the players think of a level. 1 to 4 and a comment, kept by name in the table of ratings
// (docs/ACCOUNTS.md). A player who is not signed in is sent to sign in first, and
// the choice waits for the return. A version of a level is rated apart: the level is
// then written with what was left out, as in swarm~calculus.
export const RATINGS = [{ he: 'עדיף לוותר', en: 'Better to skip' }, { he: 'סבבה', en: 'Fine' }, { he: 'טוב', en: 'Good' }, { he: 'מצוין', en: 'Excellent' }];
// a face for each rating, from sad to happy
const MOUTHS = ['M8 17c1.8-3 6.2-3 8 0', 'M8.3 15.3h7.4', 'M8 14.3c1.8 2.6 6.2 2.6 8 0', 'M7 13.3h10c-.4 5.6-9.6 5.6-10 0z'];
const face = k => `<svg class="i face f${k + 1}" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M8.8 9v.6M15.2 9v.6"/><path class="mouth" d="${MOUTHS[k]}"/></svg>`;
const WAITING = 'function-journey-rating';
const session = f => { try { return f(sessionStorage); } catch { return null; } }; // there may be no storage

const SAVED = { rating: { he: 'הדירוג נשמר', en: 'Rating saved' }, comment: { he: 'ההערה נשמרה', en: 'Comment saved' }, both: { he: 'הדירוג וההערה נשמרו', en: 'Rating and comment saved' } };
const LOST = { rating: { he: 'הדירוג לא נשמר', en: 'The rating was not saved' }, comment: { he: 'ההערה לא נשמרה', en: 'The comment was not saved' }, both: { he: 'הדירוג וההערה לא נשמרו', en: 'The rating and the comment were not saved' } };
const kind = row => row.rating && row.comment != null ? 'both' : row.rating ? 'rating' : 'comment';

// A row has the level, a rating or a comment or both. Each can be sent alone: the
// table keeps the other one as it was.
export const createRatings = ({ box, pair, account, returned }) => {
  let user = null, mine = new Map(), drafts = new Map(), now = null, turn = 0; // now: what is being rated
  const note = (t, signIn = false) => { box.note.innerHTML = t ? pair(t) : ''; box.signIn.hidden = !signIn; };
  const mark = () => {
    const saved = now && mine.get(now.level);
    box.buttons.querySelectorAll('button').forEach((b, k) => b.setAttribute('aria-pressed', saved?.rating === k + 1));
    if (now) box.comment.value = drafts.get(now.level) ?? saved?.comment ?? '';
  };
  const plain = () => note(user ? { he: 'הדירוג וההערות נשמרים עם השם שלכם.', en: 'Ratings and comments are kept with your name.' } : null);
  const send = async row => {
    const id = user, t = ++turn, before = mine.get(row.level); mine.set(row.level, { ...before, ...row }); mark();
    const ok = await account().rate(row);
    if (id !== user) return ok;
    if (ok && drafts.get(row.level) === row.comment) drafts.delete(row.level);
    if (!ok && t === turn) { if (before) mine.set(row.level, before); else mine.delete(row.level); mark(); }
    const t1 = (ok ? SAVED : LOST)[kind(row)];
    if (now?.level === row.level && t === turn) note(ok ? { he: `תודה! ${t1.he} עם השם שלכם.`, en: `Thank you! ${t1.en} with your name.` } : { he: `${t1.he}. נסו שוב מאוחר יותר.`, en: `${t1.en}. Try again later.` });
    return ok;
  };
  const choose = part => {
    const row = { ...now, ...part };
    if (user) return send(row);
    const text = box.comment.value.trim(); if (text) row.comment = text; // the page is left for a while, and the text with it
    const waiting = session(s => JSON.parse(s.getItem(WAITING)));
    session(s => s.setItem(WAITING, JSON.stringify(waiting?.level === row.level ? { ...waiting, ...row } : row)));
    note({ he: 'כדי לדרג או להעיר צריך קודם להיכנס לחשבון או להירשם. מה שבחרתם וכתבתם יישמר אחרי הכניסה.', en: 'To rate or comment, sign in or sign up first. What you chose and wrote will be saved once you are in.' }, true);
  };
  box.buttons.innerHTML = RATINGS.map((r, k) => `<button aria-pressed="false">${face(k)}${pair(r)}</button>`).join('');
  box.buttons.querySelectorAll('button').forEach((b, k) => { b.onclick = () => choose({ rating: k + 1 }); });
  box.comment.oninput = () => drafts.set(now.level, box.comment.value); // not lost when the player moves on
  box.send.onclick = () => { const comment = box.comment.value.trim(); if (comment || mine.get(now.level)?.comment) { drafts.set(now.level, comment); choose({ comment }); } else box.comment.focus(); };
  return {
    show: row => { now = row; turn++; box.root.hidden = !row; mark(); plain(); if (!user) session(s => s.removeItem(WAITING)); },
    onUser: async u => {
      user = u?.id ?? null; mine = new Map(); mark(); if (now) plain();
      if (!user) return;
      const id = user, rows = await account().ratings(); if (id !== user) return;
      for (const r of rows) mine.set(r.level, { ...r, ...mine.get(r.level) }); mark();
      const row = session(s => JSON.parse(s.getItem(WAITING))); if (!row) return;
      session(s => s.removeItem(WAITING)); const ok = await send(row); returned(row, (ok ? SAVED : LOST)[kind(row)]);
    },
  };
};
