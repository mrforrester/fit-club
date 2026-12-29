// Local-first storage. Everything is kept in localStorage on the phone, so logging
// works offline. Each record carries updatedAt, and changed records are queued in
// meta.dirty until sync.js pushes them to Supabase.
import { DEFAULT_PT } from './data.js';

const STATE_KEY = 'wt-state-v1';
const META_KEY = 'wt-meta-v1';

const listeners = new Set();

export const nowIso = () => new Date().toISOString();

export function localDate(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function mondayOf(dateStr) {
  const d = new Date(dateStr + 'T12:00:00');
  const dow = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - dow);
  return localDate(d);
}

function defaultSettings() {
  return {
    updatedAt: nowIso(),
    ptProgram: structuredClone(DEFAULT_PT),
    blockStart: mondayOf(localDate()),
    blocks: {},
    cleared: false,
    dislikes: [],
    workingWeights: {},
    minutes: { gym: 60, mobility: 20 },
    dismissedSuggestions: {},
  };
}

function load(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

export const state = load(STATE_KEY, null) || { sessions: {}, bodyweight: {}, settings: defaultSettings() };
state.settings = { ...defaultSettings(), ...state.settings };
export const meta = load(META_KEY, null) || { dirty: [], lastPulled: null, sbUrl: '', sbKey: '' };

export function persist() {
  localStorage.setItem(STATE_KEY, JSON.stringify(state));
  localStorage.setItem(META_KEY, JSON.stringify(meta));
}

export function onChange(fn) { listeners.add(fn); }
function emit(kind) { listeners.forEach((fn) => fn(kind)); }

function markDirty(key) {
  if (!meta.dirty.includes(key)) meta.dirty.push(key);
}

// ---- sessions ----
export const sessionId = (date, type) => `${date}:${type}`;

export function liveSessions() {
  return Object.values(state.sessions)
    .filter((s) => !s.deleted)
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}

export function getSession(date, type) {
  const s = state.sessions[sessionId(date, type)];
  return s && !s.deleted ? s : null;
}

export function putSession(session) {
  session.updatedAt = nowIso();
  session.deleted = false;
  state.sessions[session.id] = session;
  markDirty('session:' + session.id);
  persist();
  emit('session');
}

export function deleteSession(id) {
  const s = state.sessions[id];
  if (!s) return;
  s.deleted = true;
  s.updatedAt = nowIso();
  markDirty('session:' + id);
  persist();
  emit('session');
}

// ---- body weight ----
export function liveBodyweight() {
  return Object.values(state.bodyweight).filter((b) => !b.deleted).sort((a, b) => (a.date < b.date ? -1 : 1));
}

export function putBodyweight(date, lbs) {
  state.bodyweight[date] = { date, lbs, updatedAt: nowIso(), deleted: false };
  markDirty('bodyweight:' + date);
  persist();
  emit('bodyweight');
}

export function deleteBodyweight(date) {
  const b = state.bodyweight[date];
  if (!b) return;
  b.deleted = true;
  b.updatedAt = nowIso();
  markDirty('bodyweight:' + date);
  persist();
  emit('bodyweight');
}

// ---- settings (one record, synced as a whole) ----
export function saveSettings() {
  state.settings.updatedAt = nowIso();
  markDirty('settings:main');
  persist();
  emit('settings');
}

// ---- sync helpers ----
export function recordFor(key) {
  const [kind, ...rest] = key.split(':');
  const id = rest.join(':');
  if (kind === 'session') return state.sessions[id];
  if (kind === 'bodyweight') return state.bodyweight[id];
  if (kind === 'settings') return state.settings;
  return null;
}

// Apply a record pulled from the cloud. Newest updatedAt wins.
export function applyRemote(kind, id, data, deleted, updatedAt) {
  const key = `${kind}:${id}`;
  const local = recordFor(key);
  if (local && local.updatedAt && local.updatedAt >= updatedAt) return false;
  const rec = { ...data, updatedAt, deleted: !!deleted };
  if (kind === 'session') state.sessions[id] = rec;
  else if (kind === 'bodyweight') state.bodyweight[id] = rec;
  else if (kind === 'settings') Object.assign(state.settings, defaultSettings(), rec);
  else return false;
  meta.dirty = meta.dirty.filter((k) => k !== key);
  return true;
}

export function clearDirty(keys) {
  meta.dirty = meta.dirty.filter((k) => !keys.includes(k));
  persist();
}

export function notifyAll() { emit('all'); }

// ---- backup ----
export function exportBackup() {
  return {
    app: 'workout-tracker',
    version: 1,
    exportedAt: nowIso(),
    sessions: Object.values(state.sessions),
    bodyweight: Object.values(state.bodyweight),
    settings: state.settings,
  };
}

// Accepts this app's backups and the old pt-tracker.html backups
// (an array of { date, warmup, entries }).
export function importBackup(data) {
  let count = 0;
  if (Array.isArray(data)) {
    for (const old of data) {
      if (!old || !old.date || !Array.isArray(old.entries)) continue;
      const id = sessionId(old.date, 'gym');
      const existing = state.sessions[id];
      const entries = old.entries.map((e) => ({
        id: e.id, kind: 'pt', name: e.name, prescribed: e.prescribed, unit: e.unit || 'reps',
        weight: e.weight ?? null, sets: e.sets, reps: e.reps, done: !!e.done, notes: e.notes || '',
      }));
      if (existing && !existing.deleted) {
        // keep entries already logged in the app, add any missing PT ones
        const have = new Set(existing.entries.map((e) => e.id));
        existing.entries.push(...entries.filter((e) => !have.has(e.id)));
        putSession(existing);
      } else {
        putSession({ id, date: old.date, type: 'gym', warmup: old.warmup || null, minutes: null, entries });
      }
      count++;
    }
    return count;
  }
  if (data && data.app === 'workout-tracker') {
    for (const s of data.sessions || []) {
      const local = state.sessions[s.id];
      if (!local || (s.updatedAt || '') > (local.updatedAt || '')) {
        state.sessions[s.id] = s;
        markDirty('session:' + s.id);
        count++;
      }
    }
    for (const b of data.bodyweight || []) {
      const local = state.bodyweight[b.date];
      if (!local || (b.updatedAt || '') > (local.updatedAt || '')) {
        state.bodyweight[b.date] = b;
        markDirty('bodyweight:' + b.date);
      }
    }
    if (data.settings && (data.settings.updatedAt || '') > (state.settings.updatedAt || '')) {
      Object.assign(state.settings, data.settings);
      markDirty('settings:main');
    }
    persist();
    emit('all');
    return count;
  }
  throw new Error('Unrecognised backup file');
}
