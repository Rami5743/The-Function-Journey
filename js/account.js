// Optional sign-in with Google, and progress that follows the player between
// devices. Without it, or when the service cannot be reached, everything is kept
// in this browser only. The library is loaded only when it is needed.
import { PROJECT } from './account-config.js';

const LIBRARY = ['https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2', 'https://unpkg.com/@supabase/supabase-js@2/dist/umd/supabase.js'];
const LANG = 'function-journey-lang';
const script = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = () => window.supabase?.createClient ? ok(window.supabase) : no(new Error('library')); s.onerror = () => no(new Error('network')); document.head.append(s); });
const library = async () => { if (window.supabase?.createClient) return window.supabase; for (const [i, src] of LIBRARY.entries()) try { return await script(src); } catch (e) { if (i === LIBRARY.length - 1) throw e; } };

// onUser(user or null); read(): the progress to send; receive(state, id): a copy arrived;
// onSaved(id, ok): whether the last copy was accepted.
export const createAccount = ({ onUser, read, receive, onSaved }) => {
  let client = null, starting = null, user = null, timer = null, synced = null;

  const connect = () => starting ??= (async () => {
    client = (await library()).createClient(PROJECT.url, PROJECT.key, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
    client.auth.onAuthStateChange((event, session) => {
      const next = session?.user ?? null, changed = next?.id !== user?.id;
      user = next;
      if (!user) synced = null;
      if (changed || event === 'INITIAL_SESSION') { const u = user; setTimeout(() => { onUser(u); if (u) sync(); }, 0); } // not inside the callback: the client is locked there
    });
  })().catch(e => { starting = null; console.warn('[account]', e.message); throw e; });

  const push = async id => {
    const { error } = await client.from(PROJECT.table).upsert({ user_id: id, state: read(), updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
    if (error) console.warn('[account] not saved online:', error.message);
    onSaved(id, !error);
  };
  const sync = async () => { // once for every sign-in: join the two copies, then send the result
    const id = user?.id;
    if (!id || synced === id) return;
    synced = id;
    const { data, error } = await client.from(PROJECT.table).select('state').eq('user_id', id).maybeSingle();
    if (user?.id !== id) return;
    if (error) { synced = null; onSaved(id, false); console.warn('[account] not read:', error.message); return; }
    receive(data?.state ?? null, id);
    await push(id);
  };

  // after a visit to Google: back to the language, and a clean address
  const url = new URL(location.href), returned = /access_token=|error=/.test(url.hash) || url.searchParams.has('code') || url.searchParams.has('error');
  if (returned) {
    try { if (sessionStorage.getItem(LANG) === 'en') document.querySelector('[data-set-lang="en"]')?.click(); sessionStorage.removeItem(LANG); } catch { /* no storage */ }
    if (url.searchParams.has('error')) { const u = new URL(location.href); for (const k of ['error', 'error_code', 'error_description']) u.searchParams.delete(k); u.hash = ''; history.replaceState(null, '', u); }
  }
  const known = () => { try { return Object.keys(localStorage).some(k => /^sb-.*-auth-token$/.test(k)); } catch { return false; } };
  if (/^http/.test(location.protocol) && (returned || known())) connect().catch(() => {});

  return {
    signIn: async () => {
      await connect();
      try { sessionStorage.setItem(LANG, document.documentElement.lang.slice(0, 2)); } catch { /* no storage */ }
      const { error } = await client.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname } });
      if (error) throw error;
    },
    signOut: async () => { clearTimeout(timer); if (user && synced === user.id) await push(user.id); await client.auth.signOut({ scope: 'local' }); },
    // one rating of a level by the player; true when it was saved
    rate: async row => { try { const { error } = await client.from(PROJECT.ratings).upsert({ ...row, user_id: user.id }, { onConflict: 'user_id,level' }); if (error) throw error; return true; } catch (e) { console.warn('[account] not rated:', e.message); return false; } },
    ratings: async () => { try { const { data, error } = await client.from(PROJECT.ratings).select('level,rating').eq('user_id', user.id); if (error) throw error; return data ?? []; } catch (e) { console.warn('[account] no ratings:', e.message); return []; } },
    changed: () => { if (user && synced === user.id) { clearTimeout(timer); timer = setTimeout(() => user && push(user.id), 1500); } },
  };
};
