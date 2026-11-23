import { loadData, saveData, loadExercises, loadTherapy, saveTherapy } from '../core/storage.js';
import { fmtBRL } from '../core/format.js';
import { ACTIVITY_START, activityStarted, therapyDates } from '../activities/defs.js';
import { todayStr, fmtDate, weekdayOf, offsetDate } from '../core/dates.js';
import { activeWorkoutDays, suggestedNextTreino, prefillTreino, unidadeFor, treinoCheatSheet } from '../workouts/logic.js';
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
  ['natacao','academia','tenis','volei','ensaio'].forEach(k => {
    document.getElementById('card-'+k).classList.toggle('done', !!entry[k]);
  });
  document.getElementById('card-terapia').classList.toggle('done', therapyDates().has(currentDate));
  ['volei','ensaio','terapia'].forEach(k => {
    const locked = !activityStarted(k, currentDate);
    const card = document.getElementById('card-'+k);
    card.classList.toggle('locked', locked);
    card.title = locked ? 'Registrado a partir de ' + fmtDate(ACTIVITY_START[k]) : '';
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
  if (!activityStarted(k, currentDate)) return;
  const data = loadData();
  if (!data[currentDate]) data[currentDate] = {};
  data[currentDate][k] = !data[currentDate][k];
  saveData(data); renderCards();
  const labels = { natacao: 'Natação', academia: 'Academia', tenis: 'Tênis de mesa', volei: 'Vôlei', ensaio: 'Ensaio' };
  showToast(data[currentDate][k] ? '✓ '+labels[k]+' registrado!' : 'Desmarcado');
}

// Terapia lives in the Registros therapy ledger: marking adds a session on
// this date at the last registered cost (editable in Registros), unmarking
// removes that date's session.
export function toggleTherapy() {
  if (!activityStarted('terapia', currentDate)) return;
  const records = loadTherapy();
  const existing = records.filter(r => r.date === currentDate);
  if (existing.length) {
    if (existing.some(r => r.notas) && !confirm('Esta sessão tem notas no Registros. Remover mesmo assim?')) return;
    saveTherapy(records.filter(r => r.date !== currentDate));
    renderCards();
    showToast('Desmarcado');
    return;
  }
  const lastCost = [...records]
    .filter(r => r.custo != null)
    .sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id)
    .pop()?.custo ?? null;
  records.push({ id: Date.now(), date: currentDate, custo: lastCost, notas: '' });
  saveTherapy(records);
  renderCards();
  showToast('✓ Terapia registrada' + (lastCost != null ? ' (' + fmtBRL(lastCost) + ')' : '') + '!');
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

function wlogSetRowHtml(s, unidade) {
  const corporal = !!s.corporal;
  const warmup = !!s.aquecimento;
  const isPos = unidade === 'pos';
  return `
    <div class="wlog-row">
      <input type="number" class="trade-input wlog-peso" placeholder="${isPos ? 'pos' : 'kg'}" step="1" min="${isPos ? '1' : '0'}" value="${corporal ? '' : (s.peso ?? '')}" ${corporal ? 'disabled' : ''}>
      <input type="number" class="trade-input wlog-reps" placeholder="reps" min="0" step="1" value="${s.reps ?? ''}">
      <div class="wlog-flags">
        <button type="button" class="wlog-flag-btn wlog-btn-wm${warmup ? ' active' : ''}" data-action="wlog-toggle-wm" title="Aquecimento">WM</button>
        ${isPos ? '' : `<button type="button" class="wlog-flag-btn wlog-btn-bw${corporal ? ' active' : ''}" data-action="wlog-toggle-bw" title="Peso corporal">BW</button>`}
      </div>
      <button type="button" class="trade-row-del" data-action="wlog-remove-set" title="Remover"><i class="ti ti-trash"></i></button>
    </div>`;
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
// meant for pasting into WhatsApp before heading to the gym — exactly
// what the log panel will pre-fill (prefillTreino): every template
// exercise, warm-ups on an "aq:" line, then working sets.

export function exportLastWorkout() {
  const nextTreino = suggestedNextTreino(todayStr());
  if (!nextTreino) { showToast('Nenhum treino cadastrado no plano atual.', true); return; }

  const text = treinoCheatSheet(nextTreino);
  if (!text) { showToast('Treino ' + nextTreino + ' não tem exercícios cadastrados.', true); return; }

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
