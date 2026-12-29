// Builds each day's plan: the locked PT block, the rotating 4-week block of core,
// cardio and mobility, the "time available" fit, and progression suggestions.
import { CORE, CORE_PATTERNS, CORE_WEEKS, CARDIO, MOBILITY, MOBILITY_REGIONS, WARMUPS, PAIN_WORDS } from './data.js';
import { state, saveSettings, liveSessions, localDate } from './store.js';

const DAY = 86400000;
const BLOCK_DAYS = 28;

// ---------- blocks ----------
export function blockInfo(date = localDate()) {
  const start = new Date(state.settings.blockStart + 'T12:00:00');
  const d = new Date(date + 'T12:00:00');
  const days = Math.max(0, Math.round((d - start) / DAY));
  const index = Math.floor(days / BLOCK_DAYS);
  const week = Math.floor((days % BLOCK_DAYS) / 7) + 1;
  const blockStart = new Date(start.getTime() + index * BLOCK_DAYS * DAY);
  const blockEnd = new Date(blockStart.getTime() + (BLOCK_DAYS - 1) * DAY);
  return { index, week, lighter: week === 4, start: localDate(blockStart), end: localDate(blockEnd) };
}

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const allowed = (item) => (item.knee || state.settings.cleared) && !state.settings.dislikes.includes(item.id);

function choose(pool, avoid, rand, exclude = []) {
  const fresh = pool.filter((x) => !avoid.includes(x.id) && !exclude.includes(x.id));
  const list = fresh.length ? fresh : pool.filter((x) => !exclude.includes(x.id));
  if (!list.length) return null;
  return list[Math.floor(rand() * list.length)];
}

const MOBILITY_PLAN = [['spine', 1], ['tspine', 2], ['hips', 3], ['legs', 2], ['shoulders', 1]];

export function buildBlock(index) {
  const prev = state.settings.blocks[index - 1] || { core: [], cardio: [], mobility: [] };
  const rand = rng(index * 7919 + 17);
  const core = Object.keys(CORE_PATTERNS)
    .map((p) => choose(CORE.filter((c) => c.pattern === p && allowed(c)), prev.core, rand))
    .filter(Boolean)
    .map((c) => c.id);
  const cardio = [];
  for (const mode of ['treadmill', 'swim']) {
    const c = choose(CARDIO.filter((x) => x.mode === mode && x.knee && allowed(x)), prev.cardio, rand);
    if (c) cardio.push(c.id);
  }
  if (state.settings.cleared) {
    const c = choose(CARDIO.filter((x) => !x.knee && allowed(x)), prev.cardio, rand);
    if (c) cardio.push(c.id);
  }
  const mobility = [];
  for (const [region, n] of MOBILITY_PLAN) {
    for (let i = 0; i < n; i++) {
      const m = choose(MOBILITY.filter((x) => x.region === region && allowed(x)), prev.mobility, rand, mobility);
      if (m) mobility.push(m.id);
    }
  }
  return { core, cardio, mobility, builtAt: localDate() };
}

export function currentBlock(date = localDate()) {
  const info = blockInfo(date);
  if (!state.settings.blocks[info.index]) {
    state.settings.blocks[info.index] = buildBlock(info.index);
    saveSettings();
  }
  return { ...info, picks: state.settings.blocks[info.index] };
}

export function rebuildBlock(date = localDate()) {
  const info = blockInfo(date);
  state.settings.blocks[info.index] = buildBlock(info.index);
  saveSettings();
}

export function startNewBlock(date = localDate()) {
  const d = new Date(date + 'T12:00:00');
  const dow = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - dow);
  const oldBlocks = state.settings.blocks;
  const prev = oldBlocks[blockInfo(date).index];
  state.settings.blockStart = localDate(d);
  // keep the block just finished as "previous" so the new one avoids repeats
  state.settings.blocks = prev ? { [-1]: prev } : {};
  state.settings.blocks[0] = buildBlock(0);
  saveSettings();
}

// Swap an exercise for another of the same type and remember the dislike.
export function swapExercise(kind, id, date = localDate()) {
  const block = currentBlock(date);
  const picks = block.picks;
  const list = kind === 'core' ? CORE : kind === 'cardio' ? CARDIO : MOBILITY;
  const item = list.find((x) => x.id === id);
  if (!item) return null;
  const same = (x) =>
    kind === 'core' ? x.pattern === item.pattern : kind === 'cardio' ? x.mode === item.mode : x.region === item.region;
  if (!state.settings.dislikes.includes(id)) state.settings.dislikes.push(id);
  const inUse = picks[kind];
  const options = list.filter((x) => same(x) && allowed(x) && !inUse.includes(x.id));
  if (!options.length) { saveSettings(); return null; }
  const next = options[Math.floor(Math.random() * options.length)];
  picks[kind] = inUse.map((x) => (x === id ? next.id : x));
  saveSettings();
  return next;
}

export function undislike(id) {
  state.settings.dislikes = state.settings.dislikes.filter((x) => x !== id);
  saveSettings();
}

export function lookup(id) {
  return (
    state.settings.ptProgram.find((x) => x.id === id) ||
    CORE.find((x) => x.id === id) ||
    CARDIO.find((x) => x.id === id) ||
    MOBILITY.find((x) => x.id === id) ||
    null
  );
}

// ---------- history helpers ----------
export function entriesFor(id) {
  // oldest first
  const out = [];
  for (const s of liveSessions().slice().reverse()) {
    for (const e of s.entries) if (e.id === id) out.push({ ...e, date: s.date });
  }
  return out;
}

function lastDone(id) {
  const all = entriesFor(id).filter((e) => e.done);
  return all.length ? all[all.length - 1] : null;
}

// The weight and reps to pre-fill: an accepted progression wins until a newer session.
export function working(id, fallback = {}) {
  const w = state.settings.workingWeights[id];
  const last = lastDone(id);
  const res = { weight: fallback.weight ?? null, reps: fallback.reps ?? null };
  if (last && last.weight != null && last.weight !== '') res.weight = last.weight;
  if (w && (!last || w.at >= last.date)) {
    if (w.weight != null) res.weight = w.weight;
    if (w.reps != null) res.reps = w.reps;
  }
  return res;
}

// ---------- plans ----------
function coreEntry(c, week) {
  const wk = CORE_WEEKS[week - 1];
  const reps = c.scheme === 'time' ? wk.time(c.base) : wk.reps(c.base);
  const unit = c.scheme === 'time' ? 'sec' : 'reps';
  const est = wk.sets + 1;
  return {
    id: c.id, kind: 'core', name: c.name, cue: c.cue || '', equip: c.equip,
    prescribed: `${wk.sets}×${reps}${unit === 'sec' ? ' s' : ''}`,
    unit, hasWeight: !!c.hasWeight, weight: c.hasWeight ? working(c.id).weight : null,
    sets: wk.sets, reps, targetSets: wk.sets, targetReps: reps, done: false, notes: '', est,
  };
}

function ptEntry(p) {
  const w = working(p.id, { weight: p.weight, reps: p.reps });
  return {
    id: p.id, kind: 'pt', group: p.group, quad: !!p.quad, name: p.name, cue: p.cue || '',
    prescribed: p.prescribed, unit: p.unit || 'reps', hasWeight: !!p.hasWeight,
    weight: p.hasWeight ? w.weight : null, sets: p.sets, reps: w.reps ?? p.reps,
    targetSets: p.sets, targetReps: w.reps ?? p.reps, done: false, notes: '', est: p.est || 4,
  };
}

function cardioEntry(c, week, minutes) {
  return {
    id: c.id, kind: 'cardio', mode: c.mode, name: c.name, cue: c.cue || '',
    prescribed: c.weeks[week - 1], targetMinutes: minutes, minutes, distance: '', done: false, notes: '', est: minutes,
  };
}

export function nextCardioMode(picks) {
  const modes = picks.cardio.map((id) => CARDIO.find((c) => c.id === id)?.mode).filter(Boolean);
  const last = liveSessions().flatMap((s) => s.entries).find((e) => e.kind === 'cardio' && e.done);
  if (!last) return modes[0];
  const i = modes.indexOf(last.mode);
  return modes[(i + 1) % modes.length] || modes[0];
}

export function planGym({ date, minutes, warmupId, cardioMode }) {
  const block = currentBlock(date);
  const warm = WARMUPS.find((w) => w.id === warmupId);
  const budget = minutes - (warm ? warm.est : 8);
  const program = state.settings.ptProgram.filter((p) => p.active !== false);

  // rotate pick exercises by when they were last done before this day, so the plan stays stable while logging
  const lastDate = (id) => { const l = entriesFor(id).filter((e) => e.done && e.date < date).pop(); return l ? l.date : ''; };
  const picks = program.filter((p) => p.group === 'pick').sort((a, b) => (lastDate(a.id) < lastDate(b.id) ? -1 : 1));
  const required = [...picks.slice(0, 2), ...program.filter((p) => p.group !== 'pick')].map(ptEntry);

  const core = block.picks.core.map((id) => CORE.find((c) => c.id === id)).filter(Boolean).map((c) => coreEntry(c, block.week));
  const mode = cardioMode || nextCardioMode(block.picks);
  const cardioDef = CARDIO.find((c) => block.picks.cardio.includes(c.id) && c.mode === mode) || CARDIO.find((c) => c.id === block.picks.cardio[0]);
  const extraPick = picks[2] ? ptEntry(picks[2]) : null;

  let used = required.reduce((t, e) => t + e.est, 0);
  const chosen = [...required];
  const dropped = [...picks.slice(3).map(ptEntry)];
  const queue = [
    cardioDef && { type: 'cardio' },
    core[0], core[1], extraPick, core[2], core[3],
  ].filter(Boolean);

  let cardio = null;
  for (const item of queue) {
    if (item.type === 'cardio') {
      const left = budget - used;
      if (left >= 10) {
        cardio = cardioEntry(cardioDef, block.week, Math.min(15, left));
        used += cardio.est;
      } else dropped.push(cardioEntry(cardioDef, block.week, 15));
      continue;
    }
    if (used + item.est <= budget) { chosen.push(item); used += item.est; } else dropped.push(item);
  }
  if (cardio) {
    const target = cardioDef.minutes[block.week - 1];
    const extra = Math.max(0, Math.min(target - cardio.minutes, budget - used));
    cardio.minutes = cardio.targetMinutes = cardio.est = cardio.minutes + extra;
    used += extra;
    chosen.push(cardio);
  }
  // order: PT picks, PT continue, core, cardio last
  const order = { pick: 0, continue: 1 };
  chosen.sort((a, b) => rank(a) - rank(b));
  function rank(e) { return e.kind === 'pt' ? order[e.group] ?? 1 : e.kind === 'core' ? 2 : 3; }
  return { block, entries: chosen, dropped, estimate: used + (warm ? warm.est : 8), over: used > budget };
}

export function planMobility({ date, minutes }) {
  const block = currentBlock(date);
  const moves = block.picks.mobility.map((id) => MOBILITY.find((m) => m.id === id)).filter(Boolean);
  const total = moves.reduce((t, m) => t + m.est, 0);
  const rounds = Math.max(1, Math.min(3, Math.floor(minutes / total)));
  const chosen = [];
  const dropped = [];
  let used = 0;
  for (const m of moves) {
    const e = {
      id: m.id, kind: 'mobility', name: m.name, cue: m.cue || '', region: MOBILITY_REGIONS[m.region],
      prescribed: rounds > 1 ? `${m.dose} · ${rounds} rounds` : m.dose, done: false, notes: '', est: m.est * rounds,
    };
    if (used + e.est <= minutes || chosen.length < 3) { chosen.push(e); used += e.est; } else dropped.push(e);
  }
  return { block, entries: chosen, dropped, estimate: used, over: used > minutes };
}

// ---------- progression ----------
// Suggest a bump after two sessions in a row at the top of the range with no pain notes.
export function suggestions() {
  const out = [];
  const block = currentBlock();
  const ids = [
    ...state.settings.ptProgram.filter((p) => p.active !== false).map((p) => p.id),
    ...block.picks.core.filter((id) => CORE.find((c) => c.id === id)?.hasWeight),
  ];
  for (const id of ids) {
    const done = entriesFor(id).filter((e) => e.done);
    if (done.length < 2) continue;
    const [a, b] = done.slice(-2);
    if (state.settings.dismissedSuggestions[id] === b.date) continue;
    const def = lookup(id);
    const tgtSets = (e) => e.targetSets ?? def.sets ?? 3;
    const tgtReps = (e) => e.targetReps ?? def.reps ?? 0;
    const hit = (e) => Number(e.sets) >= tgtSets(e) && Number(e.reps) >= tgtReps(e) && !PAIN_WORDS.test(e.notes || '');
    if (!hit(a) || !hit(b)) continue;
    const isPt = state.settings.ptProgram.some((p) => p.id === id);
    if (def.hasWeight || (b.weight != null && b.weight !== '')) {
      const cur = Number(b.weight) || 0;
      if (Number(a.weight) < cur) continue; // weight went up between the two, wait for another session
      const inc = cur >= 100 ? 10 : 5;
      out.push({ id, name: def.name, isPt, from: `${cur} lb`, to: `${cur + inc} lb`, change: { weight: cur + inc }, lastDate: b.date });
    } else if (isPt) {
      const cur = Number(b.reps);
      const inc = (def.unit || b.unit) === 'sec' ? 5 : 2;
      const unit = (def.unit || b.unit) === 'sec' ? 's' : ' reps';
      out.push({ id, name: def.name, isPt, from: `${cur}${unit}`, to: `${cur + inc}${unit}`, change: { reps: cur + inc }, lastDate: b.date });
    }
  }
  return out;
}

export function acceptSuggestion(s) {
  state.settings.workingWeights[s.id] = { ...(state.settings.workingWeights[s.id] || {}), ...s.change, at: localDate() };
  state.settings.dismissedSuggestions[s.id] = s.lastDate;
  saveSettings();
}

export function dismissSuggestion(s) {
  state.settings.dismissedSuggestions[s.id] = s.lastDate;
  saveSettings();
}
