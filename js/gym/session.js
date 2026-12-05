// ═══ SESSION (Registrar treino) ═══
// A session in progress is a draft in its own localStorage key, saved on
// every keystroke and tap, so Android killing the app mid-workout loses
// nothing. Only Finalizar writes it into the day's entry (wellness_v1),
// keeping just the sets that were checked — pre-filled numbers you never
// did don't get recorded.

import { loadData, saveData, loadExercises } from '../core/storage.js';
import { todayStr, fmtDate } from '../core/dates.js';
import { showToast } from '../core/toast.js';
import { prefillTreino, getTreinoGroups, unidadeFor } from '../workouts/logic.js';
import { markSavedOnPhone } from './sync.js';

const DRAFT_KEY = 'gym_draft_v1';
const SETTINGS_KEY = 'gym_settings_v1';
const REST_OVER_MS = 4000; // how long the "Bora!" bar lingers after rest ends

// draft: { date, treino, mode: 'live' | 'edit', startedAt, items: [{ exercicioId, grupo, sets: [{ peso, reps, aquecimento, corporal, done }] }], rest: { endsAt, total } | null }
export function loadDraft() { try { return JSON.parse(localStorage.getItem(DRAFT_KEY)); } catch (e) { return null; } }
function saveDraft(d) { localStorage.setItem(DRAFT_KEY, JSON.stringify(d)); }
function clearDraft() { localStorage.removeItem(DRAFT_KEY); }

export function loadSettings() {
  try { return Object.assign({ descanso: 90 }, JSON.parse(localStorage.getItem(SETTINGS_KEY))); }
  catch (e) { return { descanso: 90 }; }
}
export function saveSettings(s) { localStorage.setItem(SETTINGS_KEY, JSON.stringify(s)); }

// UI-only state, rebuilt on load: which exercise cards are expanded and
// which one shows its per-set WM/BW/remove tools.
let openIdx = new Set();
let toolsIdx = null;
let finishArmed = false;
let discardArmed = false;
let tickTimer = null;
let onExit = () => {};

// ── numbers: shown with a decimal comma, stored as numbers ──
function fmtNum(v) { return v === '' || v == null ? '' : String(v).replace('.', ','); }
function parseNum(v) {
  const n = parseFloat(String(v).replace(',', '.'));
  return isNaN(n) ? '' : n;
}

// ── starting ──

// Opening a day that already has this treino logged edits that log (every
// set checked, no clock or rest timer); otherwise the treino starts live
// from the same pre-fill the desktop uses.
export function startSession(treino, date = todayStr()) {
  const entry = loadData()[date] || {};
  const editing = !!(entry.academia && entry.academiaTreino === treino);
  const grupoOf = new Map();
  getTreinoGroups(treino).forEach((g, i) => g.forEach(t => { if (!grupoOf.has(t.exercicioId)) grupoOf.set(t.exercicioId, i); }));

  let items;
  if (entry.academiaTreino === treino && entry.treinoLog) {
    items = entry.treinoLog.map(l => ({
      exercicioId: l.exercicioId,
      grupo: grupoOf.get(l.exercicioId),
      sets: l.sets.map(s => ({ peso: s.peso ?? '', reps: s.reps ?? '', aquecimento: !!s.aquecimento, corporal: !!s.corporal, done: true })),
    }));
  } else {
    items = prefillTreino(treino, date).map(({ ex, sets, grupo }) => ({
      exercicioId: ex.id,
      grupo,
      sets: (sets.length ? sets : [{ peso: '', reps: '', aquecimento: false }])
        .map(s => ({ peso: s.peso ?? '', reps: s.reps ?? '', aquecimento: !!s.aquecimento, corporal: !!s.corporal, done: false })),
    }));
  }
  const draft = { date, treino, mode: editing ? 'edit' : 'live', startedAt: Date.now(), items, rest: null };
  saveDraft(draft);
  resetUi(draft);
  return draft;
}

function resetUi(draft) {
  openIdx = new Set();
  const cur = currentIdx(draft);
  if (cur !== -1) openIdx.add(cur);
  toolsIdx = null; finishArmed = false; discardArmed = false;
}

// ── derived ──
function isFinished(item) { return item.sets.length > 0 && item.sets.every(s => s.done); }
function currentIdx(draft) { return draft.items.findIndex(i => !isFinished(i)); }
export function draftProgress(draft) {
  return { done: draft.items.filter(isFinished).length, total: draft.items.length };
}

function fmtClock(ms) {
  const t = Math.max(0, Math.round(ms / 1000));
  const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60;
  const mm = h ? String(m).padStart(2, '0') : String(m);
  return (h ? h + ':' : '') + mm + ':' + String(s).padStart(2, '0');
}

function summary(item, unidade) {
  const work = item.sets.filter(s => !s.aquecimento);
  if (work.length === 0) return item.sets.length + ' aq';
  const top = work.reduce((a, s) => (s.corporal ? a : (parseNum(s.peso) || 0) > (parseNum(a.peso) || 0) ? s : a), work[0]);
  const load = top.corporal ? 'BW' : (top.peso === '' ? '?' : fmtNum(top.peso) + (unidade === 'pos' ? ' pos' : ' kg'));
  return work.length + ' × ' + load;
}

// ── rendering ──
const ICON = {
  back: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>',
  check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg>',
  dots: '<svg viewBox="0 0 24 24" aria-hidden="true" style="fill:currentColor;stroke:none"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>',
  trash: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M5 7l1 13h12l1-13M9 7V4h6v3"/></svg>',
};

function setRowHtml(s, i, si, workNo, unidade, isNext, showTools) {
  const isPos = unidade === 'pos';
  const numCls = 'num' + (s.done ? ' done' : isNext ? ' next' : '');
  return `
    <div class="set-grid">
      <span class="tag${s.aquecimento ? ' wm' : ''}">${s.aquecimento ? 'AQ' : workNo}</span>
      <input class="${numCls}" inputmode="decimal" enterkeyhint="next" aria-label="${isPos ? 'Posição' : 'Peso'}"
        data-field="peso" data-i="${i}" data-s="${si}" value="${s.corporal ? 'BW' : fmtNum(s.peso)}" ${s.corporal ? 'disabled' : ''} placeholder="${isPos ? 'pos' : 'kg'}">
      <input class="${numCls}" inputmode="numeric" enterkeyhint="done" aria-label="Repetições"
        data-field="reps" data-i="${i}" data-s="${si}" value="${fmtNum(s.reps)}" placeholder="reps">
      <button type="button" class="chk${s.done ? ' done' : ''}" data-action="check" data-i="${i}" data-s="${si}" aria-label="${s.done ? 'Série concluída' : 'Concluir série'}" aria-pressed="${s.done}">${ICON.check}</button>
      ${showTools ? `
      <div class="set-tools">
        <button type="button" class="flag-btn${s.aquecimento ? ' active' : ''}" data-action="toggle-wm" data-i="${i}" data-s="${si}" aria-pressed="${s.aquecimento}">AQ</button>
        ${isPos ? '' : `<button type="button" class="flag-btn${s.corporal ? ' active' : ''}" data-action="toggle-bw" data-i="${i}" data-s="${si}" aria-pressed="${s.corporal}">BW</button>`}
        <button type="button" class="flag-btn del" data-action="remove-set" data-i="${i}" data-s="${si}" aria-label="Remover série">${ICON.trash}</button>
      </div>` : ''}
    </div>`;
}

function exerciseHtml(draft, item, i, exById, isCurrent) {
  const ex = exById.get(item.exercicioId);
  const nome = ex ? ex.nome : 'Exercício removido';
  const unidade = unidadeFor(ex);
  const finished = isFinished(item);
  const doneCount = item.sets.filter(s => s.done).length;

  if (!openIdx.has(i)) {
    return `
      <div class="ex${finished ? ' finished' : ''}">
        <button type="button" class="ex-mini" data-action="open" data-i="${i}">
          <span class="ring">${finished ? ICON.check : doneCount ? doneCount + '/' + item.sets.length : ''}</span>
          <span class="n">${nome}</span>
          <span class="r">${summary(item, unidade)}</span>
        </button>
      </div>`;
  }

  const nextSi = item.sets.findIndex(s => !s.done);
  const showTools = toolsIdx === i;
  let workNo = 0;
  const rows = item.sets.map((s, si) => {
    if (!s.aquecimento) workNo++;
    return setRowHtml(s, i, si, workNo, unidade, isCurrent && si === nextSi, showTools);
  }).join('');

  return `
    <div class="ex open${finished ? ' finished' : ''}">
      <div class="ex-top">
        <button type="button" class="ex-tap" data-action="close" data-i="${i}">
          <h2>${nome}</h2>
          <div class="meta">${doneCount} de ${item.sets.length} séries${unidade === 'pos' ? ' · posição' : ''}</div>
        </button>
        <button type="button" class="icon-btn${showTools ? ' on' : ''}" data-action="tools" data-i="${i}" aria-label="Editar séries" aria-pressed="${showTools}">${ICON.dots}</button>
      </div>
      <div class="ex-body">
        <div class="set-grid set-head"><span>Série</span><span>${unidade === 'pos' ? 'pos' : 'kg'}</span><span>Reps</span><span></span></div>
        ${rows}
        <button type="button" class="dashed-btn" data-action="add-set" data-i="${i}">+ Série</button>
        ${showTools ? `<button type="button" class="btn-text" data-action="remove-ex" data-i="${i}">Remover exercício</button>` : ''}
      </div>
    </div>`;
}

const GROUP_LABEL = { 2: 'Bi-set', 3: 'Tri-set' };

function exercisesHtml(draft) {
  const exById = new Map(loadExercises().map(e => [e.id, e]));
  const cur = currentIdx(draft);
  let html = '';
  for (let i = 0; i < draft.items.length;) {
    const g = draft.items[i].grupo;
    let j = i + 1;
    while (g != null && j < draft.items.length && draft.items[j].grupo === g) j++;
    const cards = [];
    for (let k = i; k < j; k++) cards.push(exerciseHtml(draft, draft.items[k], k, exById, k === cur));
    html += j - i > 1
      ? `<div class="group"><div class="group-label">${GROUP_LABEL[j - i] || 'Circuito'}</div>${cards.join('')}</div>`
      : cards[0];
    i = j;
  }
  return html || '<div class="empty">Este treino não tem exercícios cadastrados.</div>';
}

function addExerciseHtml(draft) {
  const used = new Set(draft.items.map(i => i.exercicioId));
  const options = loadExercises().filter(e => !used.has(e.id));
  if (options.length === 0) return '';
  return `
    <div class="add-ex">
      <select class="select" id="add-ex-select" aria-label="Adicionar exercício">
        <option value="">Adicionar exercício…</option>
        ${options.map(e => `<option value="${e.id}">${e.nome}</option>`).join('')}
      </select>
      <button type="button" class="btn-secondary" data-action="add-ex">Adicionar</button>
    </div>`;
}

function uncheckedWithValues(draft) {
  return draft.items.reduce((n, it) => n + it.sets.filter(s => !s.done && (s.corporal || s.peso !== '')).length, 0);
}

export function renderSession(root) {
  const draft = loadDraft();
  if (!draft) return false;
  const { done, total } = draftProgress(draft);
  const isToday = draft.date === todayStr();
  const editing = draft.mode === 'edit';
  const showClock = isToday && !editing;
  const pending = uncheckedWithValues(draft);
  const finishLabel = finishArmed
    ? (pending ? `Confirmar — ${pending} série${pending > 1 ? 's' : ''} não marcada${pending > 1 ? 's' : ''} fica${pending > 1 ? 'm' : ''} de fora` : 'Toque de novo para salvar')
    : editing ? 'Salvar alterações' : 'Finalizar treino';
  const discardLabel = editing
    ? (discardArmed ? 'Toque de novo para cancelar' : 'Cancelar edição')
    : (discardArmed ? 'Toque de novo para descartar' : 'Descartar treino');

  root.innerHTML = `
    <header class="sess-head">
      <button type="button" class="icon-btn" data-action="exit" aria-label="Voltar">${ICON.back}</button>
      <div class="sess-title">
        <b>Treino ${draft.treino}</b>
        <span>${editing ? 'Editando · ' : ''}${isToday ? '' : fmtDate(draft.date) + ' · '}${done} de ${total} exercícios</span>
      </div>
      ${showClock ? `<div class="elapsed" id="elapsed">${fmtClock(Date.now() - draft.startedAt)}</div>` : ''}
    </header>
    <div class="progress"><i style="width:${total ? Math.round(done / total * 100) : 0}%"></i></div>
    ${exercisesHtml(draft)}
    <div class="sess-foot">
      ${addExerciseHtml(draft)}
      <button type="button" class="btn-primary" data-action="finish">${finishLabel}</button>
      <button type="button" class="btn-text${discardArmed ? ' armed' : ''}" data-action="discard">${discardLabel}</button>
    </div>
    <div id="rest-slot"></div>`;
  renderRest(draft);
  startTicking();
  return true;
}

// ── rest timer ──
// Lives in the draft as an absolute end time, so it survives a reload or
// the app being killed; the tick only repaints.
function renderRest(draft) {
  const slot = document.getElementById('rest-slot');
  if (!slot) return;
  const r = draft.rest;
  if (!r) { slot.innerHTML = ''; return; }
  const left = r.endsAt - Date.now();
  if (left <= -REST_OVER_MS) { draft.rest = null; saveDraft(draft); slot.innerHTML = ''; return; }
  const over = left <= 0;
  const pct = over ? 0 : Math.round(left / r.total * 100);
  slot.innerHTML = `
    <div class="rest${over ? ' over' : ''}" role="timer" aria-live="off">
      <div class="grow">
        <div class="row"><span class="lbl">${over ? 'Descanso acabou' : 'Descanso'}</span><span class="clock">${over ? 'Bora!' : fmtClock(left)}</span></div>
        <div class="bar"><i style="width:${pct}%"></i></div>
      </div>
      ${over ? '' : `<button type="button" data-action="rest-add">+30s</button>
      <button type="button" class="go" data-action="rest-skip">Pular</button>`}
    </div>`;
}

function startTicking() {
  if (tickTimer) return;
  tickTimer = setInterval(() => {
    const draft = loadDraft();
    if (!draft || !document.getElementById('rest-slot')) { stopTicking(); return; }
    const el = document.getElementById('elapsed');
    if (el) el.textContent = fmtClock(Date.now() - draft.startedAt);
    renderRest(draft);
  }, 500);
}

export function stopTicking() { clearInterval(tickTimer); tickTimer = null; }

function startRest(draft) {
  const total = loadSettings().descanso * 1000;
  draft.rest = { endsAt: Date.now() + total, total };
}

// ── finishing ──
function finish(draft) {
  const treinoLog = draft.items.map(it => ({
    exercicioId: it.exercicioId,
    sets: it.sets
      .filter(s => s.done && (s.corporal || s.peso !== ''))
      .map(s => ({
        peso: s.corporal ? null : parseNum(s.peso),
        reps: parseInt(s.reps) || null,
        aquecimento: !!s.aquecimento,
        corporal: !!s.corporal,
      })),
  })).filter(e => e.sets.length > 0);

  if (treinoLog.length === 0) { showToast('Nenhuma série marcada ainda.', true); return false; }

  const data = loadData();
  data[draft.date] = { ...(data[draft.date] || {}), academia: true, academiaTreino: draft.treino, treinoLog };
  saveData(data);
  markSavedOnPhone(draft.date);
  clearDraft();
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
  showToast(draft.mode === 'edit' ? 'Alterações salvas' : 'Treino ' + draft.treino + ' salvo!');
  return true;
}

// ── events ──
export function initSession(root, exit) {
  onExit = exit;

  // Typing updates the draft in place without a re-render, so the
  // keyboard and cursor stay put.
  root.addEventListener('input', e => {
    const inp = e.target.closest('input[data-field]');
    if (!inp) return;
    const draft = loadDraft();
    if (!draft) return;
    const set = draft.items[+inp.dataset.i]?.sets[+inp.dataset.s];
    if (!set) return;
    set[inp.dataset.field] = inp.dataset.field === 'reps' ? (parseInt(inp.value) || '') : parseNum(inp.value);
    saveDraft(draft);
  });

  root.addEventListener('click', e => {
    const btn = e.target.closest('[data-action]');
    if (!btn || !document.getElementById('rest-slot')) return;
    const draft = loadDraft();
    if (!draft) return;
    const a = btn.dataset.action;
    const i = +btn.dataset.i, si = +btn.dataset.s;
    const item = draft.items[i];
    if (a !== 'finish') finishArmed = false;
    if (a !== 'discard') discardArmed = false;

    if (a === 'exit') { stopTicking(); onExit(); return; }
    else if (a === 'open') { openIdx.add(i); }
    else if (a === 'close') { openIdx.delete(i); if (toolsIdx === i) toolsIdx = null; }
    else if (a === 'tools') { toolsIdx = toolsIdx === i ? null : i; }
    else if (a === 'check') {
      const s = item.sets[si];
      if (!s.done && !s.corporal && s.peso === '') { showToast('Preencha o peso antes.', true); return; }
      const wasCur = currentIdx(draft);
      s.done = !s.done;
      if (s.done) {
        if (draft.mode !== 'edit') startRest(draft);
        // Finishing the current exercise folds it and opens the next one.
        if (isFinished(item) && wasCur === i) {
          openIdx.delete(i);
          const next = currentIdx(draft);
          if (next !== -1) openIdx.add(next);
        }
      }
    }
    else if (a === 'add-set') {
      const last = item.sets[item.sets.length - 1];
      item.sets.push(last ? { ...last, aquecimento: false, done: false } : { peso: '', reps: '', aquecimento: false, corporal: false, done: false });
    }
    else if (a === 'remove-set') { item.sets.splice(si, 1); }
    else if (a === 'toggle-wm') { item.sets[si].aquecimento = !item.sets[si].aquecimento; }
    else if (a === 'toggle-bw') {
      const s = item.sets[si];
      s.corporal = !s.corporal;
      if (s.corporal) s.peso = '';
    }
    else if (a === 'remove-ex') {
      draft.items.splice(i, 1);
      toolsIdx = null;
      openIdx = new Set([...openIdx].filter(x => x !== i).map(x => (x > i ? x - 1 : x)));
    }
    else if (a === 'add-ex') {
      const id = Number(document.getElementById('add-ex-select').value);
      if (!id) return;
      draft.items.push({ exercicioId: id, grupo: null, sets: [{ peso: '', reps: '', aquecimento: false, corporal: false, done: false }] });
      openIdx.add(draft.items.length - 1);
    }
    else if (a === 'rest-add') { if (draft.rest) { draft.rest.endsAt += 30000; draft.rest.total += 30000; } }
    else if (a === 'rest-skip') { draft.rest = null; }
    else if (a === 'finish') {
      if (!finishArmed) { finishArmed = true; renderSession(root); return; }
      finishArmed = false;
      if (finish(draft)) { stopTicking(); onExit(); }
      return;
    }
    else if (a === 'discard') {
      if (!discardArmed) { discardArmed = true; renderSession(root); return; }
      discardArmed = false;
      clearDraft(); stopTicking(); showToast(draft.mode === 'edit' ? 'Edição cancelada' : 'Treino descartado'); onExit();
      return;
    }
    else return;

    saveDraft(draft);
    renderSession(root);
  });
}

// Called when the app opens onto an existing draft.
export function resumeUi() {
  const draft = loadDraft();
  if (draft) resetUi(draft);
}
