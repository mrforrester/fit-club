import { WARMUPS, PT_GROUPS, CORE, CARDIO, MOBILITY, CORE_PATTERNS } from './data.js';
import {
  state, meta, localDate, sessionId, getSession, putSession, deleteSession, liveSessions,
  liveBodyweight, putBodyweight, deleteBodyweight, saveSettings, onChange, exportBackup, importBackup,
} from './store.js';
import {
  blockInfo, currentBlock, planGym, planMobility, swapExercise, undislike, rebuildBlock, startNewBlock,
  suggestions, acceptSuggestion, dismissSuggestion, entriesFor, lookup,
} from './planner.js';
import * as cloud from './sync.js';
import { barChart, lineChart } from './charts.js';

const $ = (s, r = document) => r.querySelector(s);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const NUM_FIELDS = new Set(['weight', 'sets', 'reps', 'minutes']);
const TIME_CHOICES = { gym: [30, 45, 60, 75, 90], mobility: [10, 15, 20, 30] };
const RANK = { pick: 0, continue: 1, core: 2, cardio: 3, mobility: 4 };
const rank = (e) => (e.kind === 'pt' ? RANK[e.group] ?? 1 : RANK[e.kind] ?? 5);
const fmtDate = (d, opts = { weekday: 'short', month: 'short', day: 'numeric' }) =>
  new Date(d + 'T12:00:00').toLocaleDateString(undefined, opts);

let tab = 'today';
const view = { date: localDate(), type: 'gym', cardioMode: null, minutes: null };
let current = null;      // the session on screen: a saved record or an unsaved draft
let currentKey = '';
let dropped = [];
let syncState = ['off', 'on this phone only'];

function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => { t.hidden = true; }, 2600);
}

// ====================== TODAY ======================
function defaultMinutes(type) { return state.settings.minutes[type] || (type === 'gym' ? 60 : 20); }

function makePlan(type, date, minutes, warmup, cardioMode) {
  return type === 'gym'
    ? planGym({ date, minutes, warmupId: warmup, cardioMode })
    : planMobility({ date, minutes });
}

function loadCurrent() {
  flushPending();
  const saved = getSession(view.date, view.type);
  if (saved) {
    current = structuredClone(saved);
    current.minutes = current.minutes || defaultMinutes(view.type);
    const plan = makePlan(view.type, view.date, current.minutes, current.warmup, current.cardioMode);
    const have = new Set(current.entries.map((e) => e.id));
    dropped = [...plan.entries, ...plan.dropped].filter((e) => !have.has(e.id));
    current._estimate = current.entries.reduce((t, e) => t + (e.est || 0), 0) + (view.type === 'gym' ? warmEst(current.warmup) : 0);
    currentKey = '';
    return;
  }
  const key = `${view.date}|${view.type}`;
  if (current && !current._saved && currentKey === key + '|' + (view.minutes || '')) return;
  const minutes = view.minutes || defaultMinutes(view.type);
  const plan = makePlan(view.type, view.date, minutes, null, view.cardioMode);
  current = {
    id: sessionId(view.date, view.type), date: view.date, type: view.type, minutes,
    warmup: null, cardioMode: view.cardioMode, entries: plan.entries, _estimate: plan.estimate,
  };
  dropped = plan.dropped;
  currentKey = key + '|' + (view.minutes || '');
}

function warmEst(id) { const w = WARMUPS.find((x) => x.id === id); return w ? w.est : 8; }

function commit(immediate = false) {
  const target = current;
  target._saved = true;
  clearTimeout(commit.timer);
  const go = () => {
    const { _estimate, _saved, ...rec } = target;
    putSession(structuredClone(rec));
    cloud.syncSoon();
  };
  if (immediate) { commit.pending = null; go(); }
  else { commit.pending = go; commit.timer = setTimeout(() => { commit.pending = null; go(); }, 600); }
}

// Save any typing that is still waiting on the debounce.
function flushPending() {
  if (commit.pending) { clearTimeout(commit.timer); const go = commit.pending; commit.pending = null; go(); }
}

// Re-plan after the time, day type or cardio choice changes, keeping anything already logged.
function replan({ minutes, cardioMode, drop } = {}) {
  if (minutes) current.minutes = minutes;
  if (cardioMode !== undefined) current.cardioMode = cardioMode;
  const plan = makePlan(current.type, current.date, current.minutes, current.warmup, current.cardioMode);
  const old = new Map(current.entries.map((e) => [e.id, e]));
  const touched = (e) => e.done || e.notes || e.touched;
  const merged = plan.entries.map((e) => (old.has(e.id) && e.id !== drop ? old.get(e.id) : e));
  for (const e of current.entries) {
    if (!merged.some((m) => m.id === e.id) && touched(e) && e.id !== drop) merged.push(e);
  }
  merged.sort((a, b) => rank(a) - rank(b));
  current.entries = merged;
  const ids = new Set(merged.map((e) => e.id));
  dropped = [...plan.entries, ...plan.dropped].filter((e) => !ids.has(e.id));
  current._estimate = plan.estimate;
  if (getSession(current.date, current.type)) commit(true);
}

function fieldHtml(e, i, f, label, cls = '') {
  const v = e[f] ?? '';
  return `<div class="field"><label for="f-${i}-${f}">${label}</label>
    <input id="f-${i}-${f}" type="${f === 'distance' ? 'text' : 'number'}" inputmode="${f === 'distance' ? 'text' : 'decimal'}"
      class="${cls}" data-i="${i}" data-f="${f}" value="${esc(v)}" ${f === 'distance' ? 'placeholder="e.g. 800 yd"' : 'step="any"'}></div>`;
}

function entryHtml(e, i, sugg) {
  const s = sugg.find((x) => x.id === e.id);
  const tags = [
    e.quad ? '<span class="tag quad">quad</span>' : '',
    e.kind === 'core' && e.equip ? `<span class="tag soft">${esc(e.equip)}</span>` : '',
    e.kind === 'mobility' && e.region ? `<span class="tag soft">${esc(e.region)}</span>` : '',
    s ? `<span class="tag up">try ${esc(s.to)}</span>` : '',
  ].join('');
  let fields = '';
  if (e.kind === 'pt' || e.kind === 'core') {
    fields = (e.hasWeight ? fieldHtml(e, i, 'weight', 'lbs') : '') +
      fieldHtml(e, i, 'sets', 'sets') + fieldHtml(e, i, 'reps', e.unit === 'sec' ? 'seconds' : 'reps');
  } else if (e.kind === 'cardio') {
    fields = fieldHtml(e, i, 'minutes', 'minutes') + fieldHtml(e, i, 'distance', 'distance', 'wide');
  }
  const actions = [];
  if (e.kind !== 'pt') actions.push(`<button class="link" data-act="swap" data-i="${i}">Swap, I don't like this</button>`);
  if (e.kind === 'cardio') {
    const modes = [...new Set(currentBlock(current.date).picks.cardio.map((id) => CARDIO.find((c) => c.id === id)?.mode))].filter((m) => m && m !== e.mode);
    for (const m of modes) actions.push(`<button class="link" data-act="cardio-mode" data-mode="${m}">Switch to ${m}</button>`);
  }
  if (!(e.kind === 'pt' && e.group === 'continue')) actions.push(`<button class="link" data-act="remove" data-i="${i}">Skip today</button>`);
  return `<div class="ex k-${e.kind} ${e.done ? 'done' : ''}" data-i="${i}">
    <div class="ex-top">
      <div class="ex-name">${esc(e.name)}${tags}</div>
      <div class="ex-prescribed">${esc(e.prescribed)}${e.kind === 'cardio' ? `<br>${e.targetMinutes} min` : ''}</div>
    </div>
    ${e.cue ? `<div class="ex-cue">${esc(e.cue)}</div>` : ''}
    <div class="ex-row">${fields}
      <label class="check"><input type="checkbox" data-i="${i}" data-f="done" ${e.done ? 'checked' : ''}> done</label>
    </div>
    <textarea class="notes" rows="1" data-i="${i}" data-f="notes" placeholder="pain, form notes, anything off...">${esc(e.notes)}</textarea>
    <div class="ex-actions">${actions.join('')}</div>
  </div>`;
}

function renderToday() {
  loadCurrent();
  const root = $('#today');
  const block = currentBlock(view.date);
  const sugg = suggestions();
  const est = current._estimate;
  const minutes = current.minutes;
  const over = est > minutes + 2;
  const doneCount = current.entries.filter((e) => e.done).length;
  const saved = !!getSession(view.date, view.type);

  let html = `
    <div class="row between" style="margin-bottom:12px">
      <input type="date" id="date" value="${view.date}" aria-label="Session date">
      <button class="sync-pill ${syncState[0]}" data-act="sync" title="Sync now">${esc(syncState[1])}</button>
    </div>
    <div class="row between wrap-row">
      <div class="seg" role="group" aria-label="Session type">
        <button data-act="type" data-type="gym" class="${view.type === 'gym' ? 'on' : ''}">Gym</button>
        <button data-act="type" data-type="mobility" class="${view.type === 'mobility' ? 'on' : ''}">Home mobility</button>
      </div>
      <span class="small muted">${doneCount}/${current.entries.length} done</span>
    </div>
    <div class="planbar">
      <div class="chips"><span class="chip-label">Time</span>
        ${TIME_CHOICES[view.type].map((m) => `<button class="chip ${m === minutes ? 'on' : ''}" data-act="min" data-min="${m}">${m}</button>`).join('')}
        <span class="small muted">min</span>
      </div>
      <div class="estimate ${over ? 'over' : ''}">About ${est} min planned · block ${block.index + 1}, week ${block.week} of 4${block.lighter ? ' (lighter week)' : ''}</div>
    </div>`;
  if (over) {
    html += `<div class="banner">This needs about <b>${est} min</b>, more than the ${minutes} you have. PT exercises are never dropped, so trim rest times or skip a pick exercise.</div>`;
  }
  const relevant = sugg.filter((s) => current.entries.some((e) => e.id === s.id && !e.done));
  if (relevant.length) {
    html += `<div class="banner good"><b>Ready to progress.</b> Two sessions in a row at the top of the range with no pain notes:
      ${relevant.map((s) => `<div class="suggest"><span>${esc(s.name)}: ${esc(s.from)} → <b>${esc(s.to)}</b>${s.isPt ? ' <span class="small">(PT exercise, check it feels right)</span>' : ''}</span>
        <span class="row"><button class="link" data-act="accept" data-id="${s.id}">Use it</button><button class="link" data-act="dismiss" data-id="${s.id}">Not yet</button></span></div>`).join('')}
    </div>`;
  }

  if (view.type === 'gym') {
    html += '<div class="section-label">Warm up</div>' + WARMUPS.map((w) => `
      <div class="warmup ${current.warmup === w.id ? 'selected' : ''}" data-act="warm" data-id="${w.id}">
        <input type="radio" name="warmup" ${current.warmup === w.id ? 'checked' : ''} tabindex="-1" aria-label="${esc(w.label)}">
        <div><div class="wu-label">${esc(w.label)}</div><div class="wu-detail">${esc(w.detail)}</div></div>
      </div>`).join('');
  }

  let lastSection = null;
  current.entries.forEach((e, i) => {
    const section = e.kind === 'pt' ? 'pt-' + e.group : e.kind;
    if (section !== lastSection) {
      lastSection = section;
      const label = {
        'pt-pick': ['PT · ' + PT_GROUPS.pick, 'prescribed'],
        'pt-continue': ['PT · ' + PT_GROUPS.continue, 'prescribed'],
        core: ['Core', `block ${block.index + 1} · week ${block.week}${block.lighter ? ' · lighter' : ''}`],
        cardio: ['Cardio', `block ${block.index + 1} · week ${block.week}`],
        mobility: ['Mobility', `block ${block.index + 1} · knee friendly`],
      }[section] || [section, ''];
      html += `<div class="section-label"><span>${label[0]}</span><span class="aside">${label[1]}</span></div>`;
    }
    html += entryHtml(e, i, sugg);
  });
  if (!current.entries.length) html += '<div class="empty">Nothing planned.</div>';

  if (dropped.length) {
    html += `<div class="section-label"><span>Dropped to fit your time</span></div><div class="dropped">
      ${dropped.map((e, i) => `<div class="dropped-row"><span>${esc(e.name)} <span class="small">· ~${e.est} min</span></span>
        <button class="link" data-act="add" data-i="${i}">Add back</button></div>`).join('')}</div>`;
  }

  html += `<div class="save-bar"><button class="primary" data-act="finish">${saved ? 'Save & sync' : 'Save session'}</button>
    </div><div class="status small">${saved ? 'Saved on this phone as you go.' : 'Starts saving as soon as you log anything.'}</div>`;
  root.innerHTML = html;
}

function onTodayInput(ev) {
  const t = ev.target;
  if (t.id === 'date') {
    view.date = t.value || localDate();
    view.cardioMode = null;
    view.minutes = null;
    current = null;
    renderToday();
    return;
  }
  const i = t.dataset.i, f = t.dataset.f;
  if (i === undefined || !f) return;
  const e = current.entries[+i];
  if (f === 'done') {
    e.done = t.checked;
    t.closest('.ex').classList.toggle('done', e.done);
    commit(true);
    const span = $('#today .seg').parentElement.querySelector('span');
    if (span) span.textContent = `${current.entries.filter((x) => x.done).length}/${current.entries.length} done`;
    return;
  }
  e[f] = NUM_FIELDS.has(f) ? (t.value === '' ? null : Number(t.value)) : t.value;
  e.touched = true;
  commit();
}

function onTodayClick(ev) {
  const b = ev.target.closest('[data-act]');
  if (!b) return;
  const act = b.dataset.act;
  if (act === 'sync') { cloud.sync(); return; }
  if (act === 'type') {
    if (view.type === b.dataset.type) return;
    view.type = b.dataset.type;
    view.minutes = null;
    current = null;
    return renderToday();
  }
  if (act === 'min') {
    const m = +b.dataset.min;
    if (getSession(view.date, view.type)) replan({ minutes: m });
    else { view.minutes = m; current = null; }
    return renderToday();
  }
  if (act === 'warm') {
    current.warmup = b.dataset.id;
    commit(true);
    replan();
    return renderToday();
  }
  if (act === 'swap') {
    const e = current.entries[+b.dataset.i];
    const next = swapExercise(e.kind, e.id, current.date);
    if (!next) { toast('No other options left for that slot. Restore some in Settings.'); return renderToday(); }
    replan({ drop: e.id });
    commit(true);
    toast(`Swapped for ${next.name}. Won't suggest ${e.name} again.`);
    return renderToday();
  }
  if (act === 'cardio-mode') {
    const old = current.entries.find((x) => x.kind === 'cardio');
    view.cardioMode = b.dataset.mode;
    replan({ cardioMode: b.dataset.mode, drop: old && !old.done ? old.id : undefined });
    return renderToday();
  }
  if (act === 'remove') {
    const [e] = current.entries.splice(+b.dataset.i, 1);
    dropped.unshift(e);
    current._estimate -= e.est || 0;
    commit(true);
    return renderToday();
  }
  if (act === 'add') {
    const [e] = dropped.splice(+b.dataset.i, 1);
    current.entries.push(e);
    current.entries.sort((a, c) => rank(a) - rank(c));
    current._estimate += e.est || 0;
    commit(true);
    return renderToday();
  }
  if (act === 'accept' || act === 'dismiss') {
    const s = suggestions().find((x) => x.id === b.dataset.id);
    if (!s) return;
    if (act === 'accept') {
      acceptSuggestion(s);
      const e = current.entries.find((x) => x.id === s.id && !x.done);
      if (e) {
        Object.assign(e, s.change, s.change.reps ? { targetReps: s.change.reps } : {});
        if (getSession(current.date, current.type)) commit(true);
      }
      toast(`${s.name}: now ${s.to}`);
    } else dismissSuggestion(s);
    return renderToday();
  }
  if (act === 'finish') {
    current.finishedAt = new Date().toISOString();
    commit(true);
    cloud.sync();
    toast(`Saved ${fmtDate(current.date)}`);
    return renderToday();
  }
}

// ====================== PROGRESS ======================
function weekStart(d) {
  const x = new Date(d + 'T12:00:00');
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return localDate(x);
}

function lastWeeks(n) {
  const out = [];
  const start = new Date(weekStart(localDate()) + 'T12:00:00');
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(start);
    d.setDate(d.getDate() - i * 7);
    out.push(localDate(d));
  }
  return out;
}

let progressExercise = null;

function renderProgress() {
  const root = $('#progress');
  const sessions = liveSessions().filter((s) => s.entries.some((e) => e.done));
  const weeks = lastWeeks(12);
  const byWeek = (type) => weeks.map((w) => sessions.filter((s) => s.type === type && weekStart(s.date) === w).length);
  const cardioByWeek = weeks.map((w) => sessions.filter((s) => weekStart(s.date) === w)
    .flatMap((s) => s.entries).filter((e) => e.kind === 'cardio' && e.done).reduce((t, e) => t + (Number(e.minutes) || 0), 0));
  const thisWeek = byWeek('gym').at(-1) + byWeek('mobility').at(-1);
  const last4 = weeks.slice(-4).reduce((t, w) => t + sessions.filter((s) => weekStart(s.date) === w).length, 0);
  const sugg = suggestions();

  const exercises = new Map();
  for (const s of sessions) for (const e of s.entries) if ((e.kind === 'pt' || e.kind === 'core') && e.done) exercises.set(e.id, e.name);
  if (!progressExercise || !exercises.has(progressExercise)) progressExercise = exercises.keys().next().value || null;

  const bw = liveBodyweight();
  const bwLast = bw.at(-1);

  root.innerHTML = `
    ${sugg.length ? `<div class="card"><h3>Progression suggestions</h3>
      ${sugg.map((s) => `<div class="suggest"><span>${esc(s.name)}: ${esc(s.from)} → <b>${esc(s.to)}</b></span>
        <span class="row"><button class="link" data-act="accept" data-id="${s.id}">Use it</button><button class="link" data-act="dismiss" data-id="${s.id}">Not yet</button></span></div>`).join('')}
      <div class="small muted" style="margin-top:6px">Suggested after two sessions in a row at the top of the range with no pain notes. You decide.</div></div>` : ''}
    <div class="tiles">
      <div class="tile"><div class="v">${thisWeek}</div><div class="l">sessions this week</div></div>
      <div class="tile"><div class="v">${(last4 / 4).toFixed(1)}</div><div class="l">per week, last 4 weeks</div></div>
      <div class="tile"><div class="v">${cardioByWeek.at(-1)}</div><div class="l">cardio min this week</div></div>
    </div>
    <div class="card"><h3>Sessions per week <span class="aside">last 12 weeks</span></h3><div id="ch-sessions"></div></div>
    <div class="card"><h3>Cardio minutes per week</h3><div id="ch-cardio"></div></div>
    <div class="card"><h3>Exercise over time</h3>
      ${exercises.size ? `<select id="ex-pick" style="width:100%;margin-bottom:10px">
        ${[...exercises].map(([id, name]) => `<option value="${id}" ${id === progressExercise ? 'selected' : ''}>${esc(name)}</option>`).join('')}
      </select><div id="ch-ex"></div><ul class="list-plain small" id="ex-recent" style="margin-top:8px"></ul>`
      : '<div class="empty small">Log a session to see your progress.</div>'}
    </div>
    <div class="card"><h3>Body weight <span class="aside">optional</span></h3>
      <div class="row" style="margin-bottom:10px">
        <input type="number" id="bw-input" inputmode="decimal" step="0.1" placeholder="${bwLast ? bwLast.lbs : 'lbs'}" style="width:110px" aria-label="Body weight in pounds">
        <input type="date" id="bw-date" value="${localDate()}" aria-label="Weigh-in date">
        <button class="secondary" data-act="bw-save">Log</button>
      </div>
      <div id="ch-bw"></div>
      ${bw.length ? `<details style="margin-top:8px"><summary class="small">All weigh-ins</summary><ul class="list-plain">
        ${bw.slice().reverse().map((b) => `<li><span>${fmtDate(b.date)}</span><span class="mono">${b.lbs} lb <button class="link danger" data-act="bw-del" data-date="${b.date}">delete</button></span></li>`).join('')}
      </ul></details>` : ''}
    </div>`;

  const labels = weeks.map((w) => fmtDate(w, { month: 'numeric', day: 'numeric' }));
  const tips = weeks.map((w) => 'Week of ' + fmtDate(w, { month: 'short', day: 'numeric' }));
  barChart($('#ch-sessions'), { labels, tips, series: [{ name: 'Gym', values: byWeek('gym') }, { name: 'Mobility', values: byWeek('mobility') }] });
  barChart($('#ch-cardio'), { labels, tips, series: [{ name: 'Cardio', values: cardioByWeek }] }, { unit: ' min' });
  if (bw.length) lineChart($('#ch-bw'), bw.map((b) => ({ x: b.date, y: Number(b.lbs) })), { unit: ' lb' });
  else $('#ch-bw').innerHTML = '<div class="empty small">No weigh-ins yet.</div>';
  if (progressExercise) renderExerciseChart();
}

function renderExerciseChart() {
  const all = entriesFor(progressExercise).filter((e) => e.done);
  const weighted = all.some((e) => e.weight != null && e.weight !== '' && Number(e.weight) > 0);
  const unit = weighted ? ' lb' : all[0]?.unit === 'sec' ? ' s' : ' reps';
  const pts = all.map((e) => ({ x: e.date, y: Number(weighted ? e.weight : e.reps) || 0, note: esc(`${e.sets}×${e.reps}${e.notes ? ' · ' + e.notes : ''}`) }));
  lineChart($('#ch-ex'), pts, { unit });
  $('#ex-recent').innerHTML = all.slice(-5).reverse().map((e) => `<li><span>${fmtDate(e.date)}${e.notes ? ` <span class="muted">· ${esc(e.notes)}</span>` : ''}</span>
    <span class="mono">${e.weight ? e.weight + '# · ' : ''}${e.sets}×${e.reps}${e.unit === 'sec' ? 's' : ''}</span></li>`).join('');
}

function onProgressClick(ev) {
  const b = ev.target.closest('[data-act]');
  if (!b) return;
  const act = b.dataset.act;
  if (act === 'accept' || act === 'dismiss') {
    const s = suggestions().find((x) => x.id === b.dataset.id);
    if (s) { act === 'accept' ? acceptSuggestion(s) : dismissSuggestion(s); if (act === 'accept') toast(`${s.name}: now ${s.to}`); }
    current = null;
    return renderProgress();
  }
  if (act === 'bw-save') {
    const v = parseFloat($('#bw-input').value);
    if (!v || v < 50 || v > 700) { toast('Enter your weight in pounds'); return; }
    putBodyweight($('#bw-date').value || localDate(), v);
    cloud.syncSoon(1000);
    toast('Weight logged');
    return renderProgress();
  }
  if (act === 'bw-del') {
    if (!confirm('Delete this weigh-in?')) return;
    deleteBodyweight(b.dataset.date);
    cloud.syncSoon(1000);
    return renderProgress();
  }
}

// ====================== HISTORY ======================
function warmLabel(w) {
  if (!w) return '';
  const found = WARMUPS.find((x) => x.id === w || x.label === w);
  return found ? found.label.split(':')[0].replace('Option ', 'warm up ') : String(w).replace('Option ', '');
}

function renderHistory() {
  const root = $('#history');
  const sessions = liveSessions();
  root.innerHTML = `
    <div class="backup-bar">
      <button class="backup-btn" data-act="export">Download backup</button>
      <label class="backup-btn" for="import-file">Load backup</label>
      <input type="file" id="import-file" accept="application/json,.json" hidden>
    </div>
    <div class="small muted" style="margin:-6px 0 12px">Load backup also accepts files from the old PT tracker.</div>
    ${sessions.length ? sessions.map((s) => {
      const done = s.entries.filter((e) => e.done).length;
      return `<div class="session">
        <div class="session-head" data-act="toggle"><span>${fmtDate(s.date)} · ${s.type === 'gym' ? 'gym' : 'mobility'}${s.warmup ? ' · ' + esc(warmLabel(s.warmup)) : ''}</span>
          <span class="count">${done}/${s.entries.length} done</span></div>
        <div class="session-body" hidden>
          ${s.entries.map((e) => `<div class="sb-row"><span>${e.done ? '✓' : '·'} ${esc(e.name)}${e.notes ? ' — ' + esc(e.notes) : ''}</span>
            <span>${entrySummary(e)}</span></div>`).join('')}
          <div class="ex-actions"><button class="link" data-act="open" data-date="${s.date}" data-type="${s.type}">Open to edit</button>
            <button class="link danger" data-act="delete" data-id="${esc(s.id)}">Delete</button></div>
        </div></div>`;
    }).join('') : '<div class="empty">No sessions logged yet.</div>'}`;
}

function entrySummary(e) {
  if (e.kind === 'cardio') return `${e.minutes ?? ''} min${e.distance ? ' · ' + esc(e.distance) : ''}`;
  if (e.kind === 'mobility') return '';
  return `${e.weight ? e.weight + '# · ' : ''}${e.sets ?? ''}×${e.reps ?? ''}${e.unit === 'sec' ? 's' : ''}`;
}

function onHistoryClick(ev) {
  const b = ev.target.closest('[data-act]');
  if (!b) return;
  const act = b.dataset.act;
  if (act === 'toggle') { const body = b.nextElementSibling; body.hidden = !body.hidden; return; }
  if (act === 'export') {
    const blob = new Blob([JSON.stringify(exportBackup(), null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `workout-tracker-backup-${localDate()}.json`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    return;
  }
  if (act === 'open') {
    view.date = b.dataset.date; view.type = b.dataset.type; current = null;
    return showTab('today');
  }
  if (act === 'delete') {
    if (!confirm('Delete this session? This also removes it from the cloud.')) return;
    deleteSession(b.dataset.id);
    current = null;
    cloud.syncSoon(1000);
    return renderHistory();
  }
}

async function onImport(ev) {
  const file = ev.target.files[0];
  if (!file) return;
  try {
    const n = importBackup(JSON.parse(await file.text()));
    toast(`Backup loaded: ${n} session${n === 1 ? '' : 's'} merged`);
    current = null;
    cloud.syncSoon(500);
    renderHistory();
  } catch (e) {
    toast('Could not read that backup file');
  }
  ev.target.value = '';
}

// ====================== SETTINGS ======================
async function renderSettings() {
  const root = $('#settings');
  const st = state.settings;
  const block = currentBlock();
  const name = (id) => lookup(id)?.name || id;
  const cfg = cloud.config();
  root.innerHTML = `
    <div class="card"><h3>Knee</h3>
      <label class="toggle"><input type="checkbox" id="cleared" ${st.cleared ? 'checked' : ''}>
        <span><b>Cleared by PT for full activity</b><br><span class="small muted">Off: anything that loads the knee (stairmaster, jogging, swings, deep squats and lunges) stays out of your blocks. Turning it on unlocks them from the next block, or rebuild this block below.</span></span></label>
    </div>

    <div class="card"><h3>Default time <span class="aside">you can change it on any day</span></h3>
      <div class="row wrap-row">
        <label class="small muted">Gym <input type="number" id="min-gym" value="${st.minutes.gym}" style="width:70px"> min</label>
        <label class="small muted">Home mobility <input type="number" id="min-mob" value="${st.minutes.mobility}" style="width:70px"> min</label>
      </div>
    </div>

    <div class="card"><h3>Current block <span class="aside">${fmtDate(block.start)} to ${fmtDate(block.end)} · week ${block.week} of 4</span></h3>
      <div class="small muted" style="margin-bottom:8px">Core, cardio and mobility change every 4 weeks. Weeks 1 to 3 build, week 4 is lighter.</div>
      <ul class="list-plain">
        ${block.picks.core.map((id) => `<li><span>${esc(name(id))}</span><span class="small muted">core · ${esc(CORE_PATTERNS[CORE.find((c) => c.id === id)?.pattern] || '')}</span></li>`).join('')}
        ${block.picks.cardio.map((id) => `<li><span>${esc(name(id))}</span><span class="small muted">cardio · ${esc(CARDIO.find((c) => c.id === id)?.mode || '')}</span></li>`).join('')}
        ${block.picks.mobility.map((id) => `<li><span>${esc(name(id))}</span><span class="small muted">mobility</span></li>`).join('')}
      </ul>
      <div class="row" style="margin-top:10px"><button class="secondary" data-act="rebuild">Reshuffle this block</button>
        <button class="secondary" data-act="newblock">Start a new block this week</button></div>
    </div>

    <div class="card"><h3>Swapped out <span class="aside">never suggested again</span></h3>
      ${st.dislikes.length ? `<ul class="list-plain">${st.dislikes.map((id) => `<li><span>${esc(name(id))}</span><button class="link" data-act="undislike" data-id="${id}">Bring back</button></li>`).join('')}</ul>`
        : '<div class="small muted">Nothing yet. Use "Swap" on any core, cardio or mobility exercise.</div>'}
    </div>

    <div class="card"><details id="pt-details"><summary>PT program <span class="small muted" style="font-weight:400">· edit after a PT visit</span></summary>
      <div class="small muted">These are your prescribed exercises. The app never changes them on its own. "Pick" exercises rotate 2–3 per session, "continue" ones are every session.</div>
      <div id="pt-list">${st.ptProgram.map((p, i) => ptEditHtml(p, i)).join('')}</div>
      <div class="row" style="margin-top:8px"><button class="secondary" data-act="pt-add">Add exercise</button>
        <button class="primary" data-act="pt-save" style="padding:10px 18px">Save PT program</button></div>
    </details></div>

    <div class="card"><h3>Cloud sync</h3><div id="cloud-box" class="small muted">Checking…</div></div>

    <div class="card"><h3>Install on your phone</h3>
      <div class="small muted">In Chrome on Android, open this page, tap the ⋮ menu, then <b>Add to Home screen</b> (or <b>Install app</b>). It works offline once installed.</div>
    </div>`;

  // cloud box
  const box = $('#cloud-box');
  const user = await cloud.currentUser().catch(() => null);
  if (!cloud.isConfigured()) {
    box.innerHTML = `
      <div>Your sessions are saved on this phone. Connect Supabase to back them up and see them on any device.</div>
      <div class="form-grid" style="margin-top:10px">
        <label>Project URL <input type="url" id="sb-url" placeholder="https://xxxx.supabase.co" value="${esc(cfg.url)}"></label>
        <label>Anon / publishable key <input type="text" id="sb-key" placeholder="eyJ… or sb_publishable_…" value="${esc(cfg.key)}"></label>
        <button class="secondary" data-act="sb-config">Save connection</button>
      </div>`;
  } else if (!user) {
    box.innerHTML = `
      <div>Connected to <span class="mono">${esc(new URL(cfg.url).host)}</span>. Sign in with the account you created in Supabase.</div>
      <div class="form-grid" style="margin-top:10px">
        <label>Email <input type="email" id="sb-email" autocomplete="username"></label>
        <label>Password <input type="password" id="sb-pass" autocomplete="current-password"></label>
        <button class="secondary" data-act="sb-signin">Sign in</button>
        <button class="link" data-act="sb-reset">Change Supabase project</button>
      </div>`;
  } else {
    box.innerHTML = `
      <div>Signed in as <b>${esc(user.email)}</b>. Changes sync automatically when you're online.</div>
      <div class="row" style="margin-top:10px"><button class="secondary" data-act="sync">Sync now</button>
        <button class="link" data-act="sb-signout">Sign out</button></div>
      <div style="margin-top:6px">${meta.dirty.length} change${meta.dirty.length === 1 ? '' : 's'} waiting to sync.</div>`;
  }
}

function ptEditHtml(p, i) {
  return `<div class="pt-edit" data-pt="${i}">
    <div class="form-grid">
      <label>Name <input type="text" data-k="name" value="${esc(p.name)}"></label>
      <label>Prescription as written <input type="text" data-k="prescribed" value="${esc(p.prescribed)}"></label>
      <label>Cue <input type="text" data-k="cue" value="${esc(p.cue || '')}"></label>
    </div>
    <div class="pt-edit-grid" style="margin-top:8px">
      <label>Group <select data-k="group"><option value="pick" ${p.group === 'pick' ? 'selected' : ''}>pick</option><option value="continue" ${p.group !== 'pick' ? 'selected' : ''}>continue</option></select></label>
      <label>Weight (lb, blank = none) <input type="number" data-k="weight" value="${p.hasWeight ? esc(p.weight ?? '') : ''}"></label>
      <label>Minutes <input type="number" data-k="est" value="${esc(p.est || 4)}"></label>
      <label>Sets <input type="number" data-k="sets" value="${esc(p.sets)}"></label>
      <label>Reps / secs <input type="number" data-k="reps" value="${esc(p.reps)}"></label>
      <label>Unit <select data-k="unit"><option value="reps" ${p.unit !== 'sec' ? 'selected' : ''}>reps</option><option value="sec" ${p.unit === 'sec' ? 'selected' : ''}>seconds</option></select></label>
    </div>
    <div class="row" style="margin-top:8px">
      <label class="toggle small"><input type="checkbox" data-k="active" ${p.active !== false ? 'checked' : ''}> Active</label>
      <label class="toggle small"><input type="checkbox" data-k="quad" ${p.quad ? 'checked' : ''}> Quad</label>
    </div>
  </div>`;
}

function readPtEditor() {
  return [...document.querySelectorAll('#pt-list .pt-edit')].map((row) => {
    const i = +row.dataset.pt;
    const base = state.settings.ptProgram[i] || {};
    const val = (k) => row.querySelector(`[data-k="${k}"]`);
    const w = val('weight').value;
    const name = val('name').value.trim();
    return {
      ...base,
      id: base.id || 'pt-' + name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 24) + '-' + Date.now().toString(36),
      name, prescribed: val('prescribed').value.trim(), cue: val('cue').value.trim(), group: val('group').value,
      hasWeight: w !== '', weight: w === '' ? null : Number(w), est: Number(val('est').value) || 4,
      sets: Number(val('sets').value) || 3, reps: Number(val('reps').value) || 10, unit: val('unit').value,
      active: val('active').checked, quad: val('quad').checked,
    };
  }).filter((p) => p.name);
}

async function onSettingsClick(ev) {
  const b = ev.target.closest('[data-act]');
  if (!b) return;
  const act = b.dataset.act;
  try {
    if (act === 'rebuild') { rebuildBlock(); current = null; toast('Block reshuffled'); }
    else if (act === 'newblock') {
      if (!confirm('Start a fresh 4-week block from this week?')) return;
      startNewBlock(); current = null; toast('New block started');
    }
    else if (act === 'undislike') { undislike(b.dataset.id); }
    else if (act === 'pt-add') {
      state.settings.ptProgram = readPtEditor();
      state.settings.ptProgram.push({ id: '', name: 'New exercise', prescribed: '3×12', group: 'continue', hasWeight: false, sets: 3, reps: 12, unit: 'reps', est: 4, active: true });
      await renderSettings(); $('#pt-details').open = true; return;
    }
    else if (act === 'pt-save') {
      state.settings.ptProgram = readPtEditor();
      saveSettings(); current = null; cloud.syncSoon(1000); toast('PT program saved');
      await renderSettings(); $('#pt-details').open = true; return;
    }
    else if (act === 'sb-config') {
      const url = $('#sb-url').value, key = $('#sb-key').value;
      if (!/^https:\/\/.+/.test(url.trim()) || key.trim().length < 20) { toast('Check the URL and key'); return; }
      cloud.setConfig(url, key);
      cloud.sync();
    }
    else if (act === 'sb-signin') {
      b.disabled = true;
      await cloud.signIn($('#sb-email').value.trim(), $('#sb-pass').value);
      current = null; toast('Signed in and synced');
    }
    else if (act === 'sb-signout') { await cloud.signOut(); }
    else if (act === 'sb-reset') { cloud.setConfig('', ''); }
    else if (act === 'sync') { await cloud.sync(); }
  } catch (e) {
    toast(e.message || 'Something went wrong');
  }
  renderSettings();
}

function onSettingsChange(ev) {
  const t = ev.target;
  if (t.id === 'cleared') {
    state.settings.cleared = t.checked;
    saveSettings();
    toast(t.checked ? 'Knee-loading exercises unlock from the next block. Reshuffle to use them now.' : 'Back to knee-safe exercises from the next block.');
  } else if (t.id === 'min-gym' || t.id === 'min-mob') {
    const v = Math.max(5, Math.min(180, Number(t.value) || 0));
    state.settings.minutes[t.id === 'min-gym' ? 'gym' : 'mobility'] = v;
    saveSettings();
    current = null;
  }
}

// ====================== SHELL ======================
function renderSubtitle() {
  const b = blockInfo();
  $('#subtitle').textContent = `Block ${b.index + 1} · week ${b.week} of 4${b.lighter ? ' (lighter)' : ''} · ${state.settings.cleared ? 'cleared by PT' : 'knee-safe mode'}`;
}

function render() {
  renderSubtitle();
  if (tab === 'today') renderToday();
  if (tab === 'progress') renderProgress();
  if (tab === 'history') renderHistory();
  if (tab === 'settings') renderSettings();
}

function showTab(name) {
  tab = name;
  document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('active', t.dataset.tab === name));
  document.querySelectorAll('.view').forEach((v) => { v.hidden = v.id !== name; });
  render();
  window.scrollTo(0, 0);
}

function init() {
  document.querySelectorAll('.tab').forEach((t) => t.addEventListener('click', () => showTab(t.dataset.tab)));
  const today = $('#today');
  today.addEventListener('input', onTodayInput);
  today.addEventListener('change', (e) => { if (e.target.type === 'checkbox' || e.target.id === 'date') onTodayInput(e); });
  today.addEventListener('click', onTodayClick);
  $('#progress').addEventListener('click', onProgressClick);
  $('#progress').addEventListener('change', (e) => { if (e.target.id === 'ex-pick') { progressExercise = e.target.value; renderExerciseChart(); } });
  $('#history').addEventListener('click', onHistoryClick);
  $('#history').addEventListener('change', (e) => { if (e.target.id === 'import-file') onImport(e); });
  $('#settings').addEventListener('click', onSettingsClick);
  $('#settings').addEventListener('change', onSettingsChange);

  cloud.onStatus((cls, label) => {
    syncState = [cls, label];
    const pill = document.querySelector('#today .sync-pill');
    if (pill) { pill.className = 'sync-pill ' + cls; pill.textContent = label; }
  });
  // Re-render when a sync pulls in changes, unless the person is typing.
  onChange((kind) => {
    if (kind !== 'all') return;
    if (document.activeElement && /INPUT|TEXTAREA/.test(document.activeElement.tagName)) return;
    current = null;
    render();
  });

  render();
  cloud.sync();

  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('sw.js').catch((e) => console.warn('service worker', e));
  }
}

init();
window.addEventListener('pagehide', flushPending);
document.addEventListener('visibilitychange', () => { if (document.hidden) flushPending(); });
