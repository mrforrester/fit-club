// Cloud sync with Supabase. The app works fully without it; when signed in, changed
// records are pushed and newer ones pulled. One table holds everything:
// records(user_id, kind, id, data, deleted, updated_at, server_at).
// updated_at is when the change was made (newest wins); server_at is set by the
// database and is what incremental pulls page on, so phone clock drift can't skip rows. See supabase/schema.sql.
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';
import { meta, persist, recordFor, applyRemote, clearDirty, notifyAll } from './store.js';

let client = null;
let syncing = false;
let statusFn = () => {};

export function onStatus(fn) { statusFn = fn; }

export function config() {
  return { url: meta.sbUrl || SUPABASE_URL, key: meta.sbKey || SUPABASE_ANON_KEY };
}

export function isConfigured() {
  const c = config();
  return !!(c.url && c.key && window.supabase);
}

export function getClient() {
  if (client) return client;
  if (!isConfigured()) return null;
  const c = config();
  client = window.supabase.createClient(c.url, c.key, {
    auth: { persistSession: true, autoRefreshToken: true, storageKey: 'wt-auth' },
  });
  return client;
}

export function setConfig(url, key) {
  meta.sbUrl = url.trim();
  meta.sbKey = key.trim();
  meta.lastPulled = null;
  persist();
  client = null;
}

export async function currentUser() {
  const c = getClient();
  if (!c) return null;
  const { data } = await c.auth.getSession();
  return data.session ? data.session.user : null;
}

export async function signIn(email, password) {
  const c = getClient();
  if (!c) throw new Error('Add your Supabase URL and key first');
  const { error } = await c.auth.signInWithPassword({ email, password });
  if (error) throw error;
  meta.lastPulled = null; // pull everything on first sign-in
  persist();
  return sync();
}

export async function signOut() {
  const c = getClient();
  if (c) await c.auth.signOut();
  statusFn('off', 'not signed in');
}

export async function sync() {
  if (syncing) return;
  const c = getClient();
  if (!c) { statusFn('off', 'on this phone only'); return; }
  if (!navigator.onLine) { statusFn('fail', `offline · ${meta.dirty.length} to sync`); return; }
  const user = await currentUser();
  if (!user) { statusFn('off', 'not signed in'); return; }
  syncing = true;
  statusFn('busy', 'syncing…');
  try {
    // push
    const keys = [...meta.dirty];
    if (keys.length) {
      const rows = keys
        .map((key) => {
          const rec = recordFor(key);
          if (!rec) return null;
          const [kind, ...rest] = key.split(':');
          const { updatedAt, deleted, ...data } = rec;
          return { user_id: user.id, kind, id: rest.join(':'), data, deleted: !!deleted, updated_at: updatedAt };
        })
        .filter(Boolean);
      for (let i = 0; i < rows.length; i += 200) {
        const { error } = await c.from('records').upsert(rows.slice(i, i + 200), { onConflict: 'user_id,kind,id' });
        if (error) throw error;
      }
      clearDirty(keys);
    }
    // pull
    let q = c.from('records').select('kind,id,data,deleted,updated_at,server_at').order('server_at', { ascending: true }).limit(1000);
    if (meta.lastPulled) q = q.gt('server_at', meta.lastPulled);
    const { data, error } = await q;
    if (error) throw error;
    let changed = false;
    for (const row of data) {
      const ts = new Date(row.updated_at).toISOString();
      if (applyRemote(row.kind, row.id, row.data, row.deleted, ts)) changed = true;
      if (!meta.lastPulled || row.server_at > meta.lastPulled) meta.lastPulled = row.server_at;
    }
    persist();
    if (changed) notifyAll();
    statusFn(meta.dirty.length ? 'fail' : 'ok', meta.dirty.length ? `${meta.dirty.length} to sync` : 'synced');
    if (data.length === 1000) { syncing = false; return sync(); }
  } catch (e) {
    console.error('sync failed', e);
    statusFn('fail', `sync failed · saved on phone`);
  } finally {
    syncing = false;
  }
}

let timer = null;
export function syncSoon(ms = 4000) {
  clearTimeout(timer);
  timer = setTimeout(sync, ms);
}

window.addEventListener('online', () => sync());
