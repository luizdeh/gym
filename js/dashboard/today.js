import { loadData, saveData, loadWorkoutDays, loadWorkoutPlans, loadExercises, loadEquipamentos } from '../core/storage.js';
import { todayStr, fmtDate, weekdayOf, offsetDate } from '../core/dates.js';
import { showToast } from '../core/toast.js';
import { dueReminders } from '../registros/payments.js';

export let currentDate = todayStr();
let editField = null;
let notesTimer = null;
let workoutLogOpen = false;

export function renderCards() {
  const data  = loadData();
  const entry = data[currentDate] || {};
  const isToday = currentDate === todayStr();

  document.getElementById('date-label').textContent    = isToday ? 'Hoje — ' + fmtDate(currentDate) : fmtDate(currentDate);
  document.getElementById('weekday-label').textContent = weekdayOf(currentDate);
  document.getElementById('btn-next').disabled         = currentDate >= todayStr();

  ['sono','humor','ansiedade'].forEach(k => {
    document.getElementById('val-'+k).textContent = entry[k] != null ? entry[k] : '—';
  });
  ['natacao','academia','tenis'].forEach(k => {
    document.getElementById('card-'+k).classList.toggle('done', !!entry[k]);
  });
  const holidayBtn = document.getElementById('btn-feriado');
  holidayBtn.classList.toggle('active', !!entry.feriado);
  holidayBtn.setAttribute('aria-pressed', entry.feriado ? 'true' : 'false');
  document.getElementById('academia-badge').textContent = entry.academia
    ? (entry.academiaTreino || '')
    : (suggestedNextTreino(currentDate) || '');
  document.getElementById('notes-area').value = entry.notes || '';
  document.getElementById('notes-hint').textContent = 'Salvo automaticamente';
  renderDueReminders();
  renderWorkoutLogToggle();
}

function renderDueReminders() {
  const el = document.getElementById('due-reminders');
  if (!el) return;
  const items = dueReminders();
  if (items.length === 0) { el.innerHTML = ''; return; }
  el.innerHTML = items.map(({ p, days, stage, tag }) => {
    const label = stage === 'overdue' ? `Atrasado ${-days}d` : stage === 'due' ? 'Vence hoje' : `Vence em ${days}d`;
    return `
      <div class="due-item due-item-${stage}" onclick="goToPayment(${p.id})" role="button" tabindex="0">
        <div class="due-item-left">
          <i class="ti ti-calendar-due"></i>
          <span class="due-item-name">${p.nome}</span>
        </div>
        <span class="due-item-tag">${tag ? tag.nome : ''}</span>
        <span class="due-item-label">${label}</span>
      </div>`;
  }).join('');
}

export function changeDate(n) {
  const next = offsetDate(currentDate, n);
  if (next > todayStr()) return;
  currentDate = next; renderCards(); closeEdit();
}

export function toggleActivity(k) {
  const data = loadData();
  if (!data[currentDate]) data[currentDate] = {};
  data[currentDate][k] = !data[currentDate][k];
  saveData(data); renderCards();
  const labels = { natacao: 'Natação', academia: 'Academia', tenis: 'Tênis de mesa' };
  showToast(data[currentDate][k] ? '✓ '+labels[k]+' registrada!' : 'Desmarcado');
}

// Holidays only matter for the swim goal (pool closed): see expectedSwimSessions.
export function toggleHoliday() {
  const data = loadData();
  if (!data[currentDate]) data[currentDate] = {};
  if (data[currentDate].feriado) delete data[currentDate].feriado;
  else data[currentDate].feriado = true;
  saveData(data); renderCards();
  showToast(data[currentDate].feriado ? '✓ Feriado marcado' : 'Desmarcado');
}

function activeWorkoutDays() {
  const plan = loadWorkoutPlans().find(p => !p.arquivado);
  if (!plan) return [];
  return loadWorkoutDays().filter(d => d.planoId === plan.id);
}

// Rotation logic: replay gym history in chronological order, removing
// each logged treino from an "owed" set (starts as the full roster).
// The instant owed empties (a full cycle just completed), it resets to
// the full roster for the next cycle. Whatever's left in owed at the
// end, in plan order, is "next" to do. Processing forward (not backward)
// is what makes this correct: scanning backward and stopping once N
// *distinct* names are seen doesn't track real cycle boundaries, so
// A,B,C,A (a clean second lap starting over) wrongly looked like "A,C,B
// just completed a cycle" and re-suggested A instead of B.
// Still matches the skip case: A, then C (skip B) leaves B owed; doing
// A, C, B completes the cycle and wraps back to A.
function suggestedNextTreino(excludeDate) {
  const order = activeWorkoutDays().map(d => d.nome);
  if (order.length === 0) return null;
  const data = loadData();
  const history = Object.keys(data)
    .filter(d => d !== excludeDate && data[d]?.academia && data[d]?.academiaTreino)
    .sort(); // chronological, oldest first

  let owed = new Set(order);
  for (const d of history) {
    const nome = data[d].academiaTreino;
    if (!owed.has(nome)) continue; // stale name (plan changed) or already done this cycle
    owed.delete(nome);
    if (owed.size === 0) owed = new Set(order);
  }
  const next = order.find(nome => owed.has(nome));
  return next !== undefined ? next : order[0];
}

// Marking gym done uses the suggested next treino automatically (one
// click, no picker) — unmarking is a simple toggle. The edit pencil on
// the card opens the picker to override the suggestion (e.g. skipped a
// treino for injury and want to log something else).
export function toggleGym() {
  const data = loadData();
  if (!data[currentDate]) data[currentDate] = {};
  const entry = data[currentDate];
  if (entry.academia) {
    entry.academia = false;
    entry.academiaTreino = null;
    entry.treinoLog = null;
    saveData(data); renderCards(); closeGymPicker();
    showToast('Desmarcado');
    return;
  }
  const nome = suggestedNextTreino(currentDate);
  entry.academia = true;
  entry.academiaTreino = nome;
  saveData(data); renderCards();
  showToast(nome ? '✓ Academia ('+nome+') registrada!' : '✓ Academia registrada!');
}

export function editGymPick() {
  const days = activeWorkoutDays();
  if (days.length === 0) { showToast('Nenhum treino cadastrado no plano atual.', true); return; }
  openGymPicker(days);
}

function openGymPicker(days) {
  const el = document.getElementById('gym-treino-picker');
  if (!el) return;
  el.innerHTML = days.map(d => `<button type="button" class="gym-treino-option" data-action="pick" data-nome="${d.nome.replace(/"/g, '&quot;')}">${d.nome}</button>`).join('')
    + `<button type="button" class="gym-treino-option gym-treino-cancel" data-action="cancel">Cancelar</button>`;
  el.style.display = '';
}

function closeGymPicker() {
  const el = document.getElementById('gym-treino-picker');
  if (el) { el.style.display = 'none'; el.innerHTML = ''; }
}

export function initGymPicker() {
  const el = document.getElementById('gym-treino-picker');
  if (!el) return;
  el.addEventListener('click', e => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    if (btn.dataset.action === 'cancel') { closeGymPicker(); return; }
    const data = loadData();
    if (!data[currentDate]) data[currentDate] = {};
    if (data[currentDate].academiaTreino !== btn.dataset.nome) data[currentDate].treinoLog = null;
    data[currentDate].academia = true;
    data[currentDate].academiaTreino = btn.dataset.nome;
    saveData(data); renderCards(); closeGymPicker();
    showToast('✓ Academia ('+btn.dataset.nome+') registrada!');
  });
}

// ═══ WORKOUT SET LOG ═══
// Per-set weight/reps for the day's chosen Treino, including extra
// warmup sets beyond the template. Only meaningful once a Treino is
// picked for the day (entry.academia + entry.academiaTreino); applies
// going forward only, nothing retroactive to days logged before this.

function getTreinoTemplate(nome) {
  const plan = loadWorkoutPlans().find(p => !p.arquivado);
  if (!plan || !nome) return [];
  const day = loadWorkoutDays().find(d => d.planoId === plan.id && d.nome === nome);
  if (!day || !day.exercicios || day.exercicios.length === 0) return [];
  const groups = Array.isArray(day.exercicios[0]) ? day.exercicios : day.exercicios.map(x => [x]);
  return groups.flat();
}

// ═══ PRE-FILL ═══
// What the log panel and the clipboard cheat sheet both start from, per
// template entry of a Treino, using only that same Treino's history (no
// cross-Treino fallback — Treino A's heavy squat shouldn't seed C's light
// one). Working sets: count from the template, weight/reps from the last
// session of this Treino that logged the exercise, else pesoInicial +
// template reps. Warm-ups: aquecimento 'auto' generates a 40/60/80% ramp
// off the first working weight (kg exercises only — pin positions and BW
// don't scale); otherwise last session's warm-ups are copied. 'so'
// entries are warm-up only (copied, or 3 empty WM rows the first time).

const AUTO_WARMUP = [[0.4, 8], [0.6, 5], [0.8, 3]];

function roundToPlate(kg) {
  return Math.round(kg / 2.5) * 2.5;
}

function lastSetsInTreino(data, nome, exercicioId, beforeDate) {
  const dates = Object.keys(data)
    .filter(d => (!beforeDate || d < beforeDate) && data[d]?.academiaTreino === nome && data[d]?.treinoLog)
    .sort().reverse();
  for (const d of dates) {
    const l = data[d].treinoLog.find(x => x.exercicioId === exercicioId);
    if (l && l.sets && l.sets.length) return l.sets;
  }
  return [];
}

function prefillTreino(nome, beforeDate) {
  const data = loadData();
  const exercises = loadExercises();
  const seen = new Set();
  return getTreinoTemplate(nome).map(t => {
    const ex = exercises.find(e => e.id === t.exercicioId);
    if (!ex || seen.has(ex.id)) return null;
    seen.add(ex.id);
    const last = lastSetsInTreino(data, nome, ex.id, beforeDate);
    const lastWarm = last.filter(s => s.aquecimento).map(s => ({ ...s }));
    const lastWork = last.filter(s => !s.aquecimento);

    if (t.aquecimento === 'so') {
      // Every set of a warm-up-only entry is a warm-up, even if WM was left off when logging.
      const sets = last.length ? last.map(s => ({ ...s, aquecimento: true }))
        : Array.from({ length: 3 }, () => ({ peso: '', reps: '', aquecimento: true }));
      return { ex, sets };
    }

    const working = Array.from({ length: t.series }, (_, i) => {
      const s = lastWork[i] || lastWork[lastWork.length - 1];
      if (s) return { peso: s.peso, reps: s.reps, corporal: !!s.corporal, aquecimento: false };
      return { peso: t.pesoInicial ?? '', reps: t.repeticoes, aquecimento: false };
    });

    let warmups = lastWarm;
    const top = working[0];
    if (t.aquecimento === 'auto' && unidadeFor(ex) === 'kg' && top && !top.corporal && typeof top.peso === 'number') {
      warmups = AUTO_WARMUP.map(([pct, reps]) => ({ peso: roundToPlate(top.peso * pct), reps, aquecimento: true }));
    }
    return { ex, sets: [...warmups, ...working] };
  }).filter(Boolean);
}

function wlogSetRowHtml(s, unidade) {
  const corporal = !!s.corporal;
  const warmup = !!s.aquecimento;
  const isPos = unidade === 'pos';
  return `
    <div class="wlog-row">
      <input type="number" class="trade-input wlog-peso" placeholder="${isPos ? 'pos' : 'kg'}" step="${isPos ? '1' : '0.5'}" min="${isPos ? '1' : '0'}" value="${corporal ? '' : (s.peso ?? '')}" ${corporal ? 'disabled' : ''}>
      <input type="number" class="trade-input wlog-reps" placeholder="reps" min="0" step="1" value="${s.reps ?? ''}">
      <div class="wlog-flags">
        <button type="button" class="wlog-flag-btn wlog-btn-wm${warmup ? ' active' : ''}" data-action="wlog-toggle-wm" title="Aquecimento">WM</button>
        ${isPos ? '' : `<button type="button" class="wlog-flag-btn wlog-btn-bw${corporal ? ' active' : ''}" data-action="wlog-toggle-bw" title="Peso corporal">BW</button>`}
      </div>
      <button type="button" class="trade-row-del" data-action="wlog-remove-set" title="Remover"><i class="ti ti-trash"></i></button>
    </div>`;
}

function unidadeFor(ex) {
  if (!ex || !ex.equipamentoId) return 'kg';
  const eq = loadEquipamentos().find(q => q.id === ex.equipamentoId);
  return eq && eq.unidade === 'pos' ? 'pos' : 'kg';
}

function wlogExerciseBlockHtml(ex, sets) {
  const unidade = unidadeFor(ex);
  return `
    <div class="wlog-exercise" data-exercicio-id="${ex.id}" data-unidade="${unidade}">
      <div class="wlog-exercise-header">
        <div class="wlog-exercise-name">${ex.nome}</div>
        <button type="button" class="wlog-exercise-del" data-action="wlog-remove-exercise" title="Remover exercício"><i class="ti ti-x"></i></button>
      </div>
      <div class="wlog-sets">${sets.map(s => wlogSetRowHtml(s, unidade)).join('')}</div>
      <button type="button" class="wlog-add-set" data-action="wlog-add-set">+ Série</button>
    </div>`;
}

function wlogAddExerciseHtml(usedIds) {
  const options = loadExercises().filter(e => !usedIds.includes(e.id));
  if (options.length === 0) return '';
  return `
    <div class="wlog-add-exercise" id="wlog-add-exercise">
      <select class="trade-input" id="wlog-exercise-select">
        <option value="">Adicionar exercício...</option>
        ${options.map(e => `<option value="${e.id}">${e.nome}</option>`).join('')}
      </select>
      <button type="button" class="wlog-add-set" data-action="wlog-add-exercise">+ Exercício</button>
    </div>`;
}

function refreshWlogExerciseOptions() {
  const panelEl = document.getElementById('workout-log-panel');
  const usedIds = Array.from(panelEl.querySelectorAll('.wlog-exercise')).map(el => Number(el.dataset.exercicioId));
  const existing = document.getElementById('wlog-add-exercise');
  const html = wlogAddExerciseHtml(usedIds);
  if (existing) existing.outerHTML = html || '<div id="wlog-add-exercise" style="display:none"></div>';
}

// Once the day has a saved log, only what was saved is shown — re-filling
// template exercises you deliberately removed would let a second Salvar
// record sets you never did.
function buildWorkoutLogPanel() {
  const entry = loadData()[currentDate] || {};
  const exercises = loadExercises();
  const items = entry.treinoLog
    ? entry.treinoLog.map(l => ({ ex: exercises.find(e => e.id === l.exercicioId), sets: l.sets })).filter(i => i.ex)
    : prefillTreino(entry.academiaTreino, currentDate);
  const ids = items.map(i => i.ex.id);

  const panelEl = document.getElementById('workout-log-panel');

  const blocksHtml = items.map(({ ex, sets }) =>
    wlogExerciseBlockHtml(ex, sets.length ? sets : [{ peso: '', reps: '', aquecimento: false }])
  ).join('');

  panelEl.innerHTML = (blocksHtml || `<div class="ledger-empty">Este treino não tem exercícios cadastrados.</div>`)
    + wlogAddExerciseHtml(ids) + `
    <div class="btn-row">
      <button class="btn-save" data-action="wlog-save">Salvar</button>
      <button class="btn-cancel" data-action="wlog-close">Fechar</button>
    </div>`;
}

function readWorkoutLog() {
  return Array.from(document.querySelectorAll('#workout-log-panel .wlog-exercise')).map(exEl => {
    const exercicioId = Number(exEl.dataset.exercicioId);
    const sets = Array.from(exEl.querySelectorAll('.wlog-row'))
      .map(rowEl => {
        const corporal = rowEl.querySelector('.wlog-btn-bw')?.classList.contains('active') || false;
        const pesoRaw = parseFloat(rowEl.querySelector('.wlog-peso').value);
        return {
          peso: corporal ? null : (isNaN(pesoRaw) ? null : pesoRaw),
          reps: parseInt(rowEl.querySelector('.wlog-reps').value) || null,
          aquecimento: rowEl.querySelector('.wlog-btn-wm').classList.contains('active'),
          corporal,
        };
      })
      .filter(s => s.corporal || s.peso != null);
    return { exercicioId, sets };
  }).filter(e => e.sets.length > 0);
}

function closeWorkoutLogPanel() {
  workoutLogOpen = false;
  const panelEl = document.getElementById('workout-log-panel');
  if (panelEl) { panelEl.style.display = 'none'; panelEl.innerHTML = ''; }
}

export function toggleWorkoutLog() {
  workoutLogOpen = !workoutLogOpen;
  const panelEl = document.getElementById('workout-log-panel');
  if (!panelEl) return;
  if (workoutLogOpen) { buildWorkoutLogPanel(); panelEl.style.display = ''; }
  else { panelEl.style.display = 'none'; panelEl.innerHTML = ''; }
}

function renderWorkoutLogToggle() {
  const toggleEl = document.getElementById('workout-log-toggle');
  if (!toggleEl) return;
  const entry = loadData()[currentDate] || {};
  const show = !!(entry.academia && entry.academiaTreino);
  toggleEl.style.display = show ? '' : 'none';
  if (!show) closeWorkoutLogPanel();
}

export function initWorkoutLog() {
  const panelEl = document.getElementById('workout-log-panel');
  if (!panelEl) return;
  panelEl.addEventListener('click', e => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    if (btn.dataset.action === 'wlog-add-set') {
      const exEl = btn.closest('.wlog-exercise');
      exEl.querySelector('.wlog-sets')
        .insertAdjacentHTML('beforeend', wlogSetRowHtml({ peso: '', reps: '', aquecimento: false }, exEl.dataset.unidade));
    } else if (btn.dataset.action === 'wlog-remove-set') {
      btn.closest('.wlog-row').remove();
    } else if (btn.dataset.action === 'wlog-toggle-wm') {
      btn.classList.toggle('active');
    } else if (btn.dataset.action === 'wlog-toggle-bw') {
      const isActive = btn.classList.toggle('active');
      const pesoInput = btn.closest('.wlog-row').querySelector('.wlog-peso');
      pesoInput.disabled = isActive;
      if (isActive) pesoInput.value = '';
    } else if (btn.dataset.action === 'wlog-remove-exercise') {
      btn.closest('.wlog-exercise').remove();
      refreshWlogExerciseOptions();
    } else if (btn.dataset.action === 'wlog-add-exercise') {
      const select = document.getElementById('wlog-exercise-select');
      const exId = Number(select.value);
      if (!exId) return;
      const ex = loadExercises().find(e => e.id === exId);
      if (!ex) return;
      document.getElementById('wlog-add-exercise')
        .insertAdjacentHTML('beforebegin', wlogExerciseBlockHtml(ex, [{ peso: '', reps: '', aquecimento: false }]));
      refreshWlogExerciseOptions();
    } else if (btn.dataset.action === 'wlog-close') {
      closeWorkoutLogPanel();
    } else if (btn.dataset.action === 'wlog-save') {
      const data = loadData();
      if (!data[currentDate]) data[currentDate] = {};
      data[currentDate].treinoLog = readWorkoutLog();
      saveData(data);
      showToast('Séries salvas!');
      closeWorkoutLogPanel();
    }
  });
}

// ═══ NEXT WORKOUT EXPORT ═══
// Plain-text cheat sheet for the Treino you're about to do next,
// meant for pasting into WhatsApp before heading to the gym. Main
// section = exactly what the log panel will pre-fill (prefillTreino):
// every template exercise, warm-ups on an "aq:" line, then working
// sets. Below it, a one-time reminder of any exercise that was
// in the most recently logged workout's template but didn't actually
// get logged that day (e.g. skipped for time) — pulling that
// exercise's last-known working sets so you know what to aim to beat.
// This reminder only ever looks at the single most recent workout; it
// doesn't chain further back once that workout has been superseded.

function wlogWorkingSets(sets) {
  return (sets || []).filter(s => !s.aquecimento);
}

function fmtWlogSet(s) {
  return (s.corporal ? 'BW' : s.peso) + 'x' + s.reps;
}

function fmtPrefillSet(s) {
  return (s.corporal ? 'BW' : (s.peso === '' || s.peso == null ? '?' : s.peso)) + 'x' + (s.reps || '?');
}

function prefillExportBlock(ex, sets) {
  const warm = sets.filter(s => s.aquecimento && (s.corporal || (s.peso !== '' && s.peso != null)));
  const work = sets.filter(s => !s.aquecimento);
  const lines = [];
  if (warm.length) lines.push('aq: ' + warm.map(fmtPrefillSet).join(' · '));
  work.forEach(s => lines.push(fmtPrefillSet(s)));
  if (lines.length === 0) lines.push('aq: (sem histórico)');
  return ex.nome + '\n' + lines.join('\n');
}

function exerciseExportBlock(ex, sets) {
  const lines = wlogWorkingSets(sets).map(fmtWlogSet);
  if (lines.length === 0) return '';
  return ex.nome + '\n' + lines.join('\n');
}

export function exportLastWorkout() {
  const data = loadData();
  const exercises = loadExercises();
  const loggedDates = Object.keys(data)
    .filter(d => data[d]?.academia && data[d]?.academiaTreino && data[d]?.treinoLog?.length)
    .sort();

  const nextTreino = suggestedNextTreino(todayStr());
  if (!nextTreino) { showToast('Nenhum treino cadastrado no plano atual.', true); return; }

  const mainBlocks = prefillTreino(nextTreino).map(({ ex, sets }) => prefillExportBlock(ex, sets));
  if (mainBlocks.length === 0) { showToast('Treino ' + nextTreino + ' não tem exercícios cadastrados.', true); return; }

  let text = 'Treino ' + nextTreino + '\n\n' + mainBlocks.join('\n\n');

  const lastDate = loggedDates[loggedDates.length - 1];
  const lastEntry = lastDate ? data[lastDate] : null;
  const template = lastEntry ? getTreinoTemplate(lastEntry.academiaTreino) : [];
  const loggedIds = lastEntry ? lastEntry.treinoLog.map(l => l.exercicioId) : [];
  const skipped = lastEntry && lastEntry.academiaTreino !== nextTreino
    ? template.filter(t => !loggedIds.includes(t.exercicioId))
    : [];

  if (skipped.length > 0) {
    const priorDates = loggedDates.filter(d => d < lastDate).sort().reverse();
    const skippedBlocks = skipped
      .map(t => {
        const ex = exercises.find(e => e.id === t.exercicioId);
        if (!ex) return '';
        for (const d of priorDates) {
          const priorEntry = data[d].treinoLog.find(l => l.exercicioId === t.exercicioId);
          if (!priorEntry) continue;
          const block = exerciseExportBlock(ex, priorEntry.sets);
          if (block) return block;
        }
        return '';
      })
      .filter(Boolean);

    if (skippedBlocks.length > 0) {
      text += '\n\n---\nFicou para trás (Treino ' + lastEntry.academiaTreino + ')\n\n' + skippedBlocks.join('\n\n');
    }
  }

  navigator.clipboard.writeText(text)
    .then(() => showToast('Copiado!'))
    .catch(() => showToast('Erro ao copiar.', true));
}

export function updVal(k) {
  const v = parseFloat(document.getElementById('r-'+k).value);
  document.getElementById('rv-'+k).textContent = k==='sono' ? v+'h' : v;
}

export function openEdit(field) {
  editField = field;
  const entry = (loadData()[currentDate]) || {};
  ['sono','humor','ansiedade'].forEach(k => {
    document.getElementById('edit-'+k+'-block').style.display = k===field ? '' : 'none';
    document.getElementById('card-'+k).classList.toggle('editing', k===field);
  });
  const defaults = {sono:7,humor:5,ansiedade:5};
  const v = entry[field] != null ? entry[field] : defaults[field];
  document.getElementById('r-'+field).value = v; updVal(field);
  document.getElementById('edit-title').textContent = {sono:'Horas de sono',humor:'Humor',ansiedade:'Ansiedade'}[field];
  document.getElementById('edit-panel').style.display = '';
}

export function closeEdit() {
  document.getElementById('edit-panel').style.display = 'none';
  ['sono','humor','ansiedade'].forEach(k => document.getElementById('card-'+k).classList.remove('editing'));
  editField = null;
}

export function saveEntry() {
  const data = loadData();
  if (!data[currentDate]) data[currentDate] = {};
  const v = parseFloat(document.getElementById('r-'+editField).value);
  data[currentDate][editField] = editField==='sono' ? v : parseInt(v);
  saveData(data); closeEdit(); renderCards(); showToast('Salvo!');
}

export function initNotesAutosave() {
  document.getElementById('notes-area').addEventListener('input', () => {
    clearTimeout(notesTimer);
    document.getElementById('notes-hint').textContent = 'Salvando...';
    notesTimer = setTimeout(() => {
      const data = loadData();
      if (!data[currentDate]) data[currentDate] = {};
      data[currentDate].notes = document.getElementById('notes-area').value;
      saveData(data);
      document.getElementById('notes-hint').textContent = 'Salvo';
    }, 800);
  });
}
