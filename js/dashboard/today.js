import { loadData, saveData, loadWorkoutDays, loadWorkoutPlans } from '../core/storage.js';
import { todayStr, fmtDate, weekdayOf, offsetDate } from '../core/dates.js';
import { showToast } from '../core/toast.js';
import { dueReminders } from '../registros/payments.js';

export let currentDate = todayStr();
let editField = null;
let notesTimer = null;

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
  document.getElementById('academia-badge').textContent = entry.academia && entry.academiaTreino ? entry.academiaTreino : '';
  document.getElementById('notes-area').value = entry.notes || '';
  document.getElementById('notes-hint').textContent = 'Salvo automaticamente';
  renderDueReminders();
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

function activeWorkoutDays() {
  const plan = loadWorkoutPlans().find(p => !p.arquivado);
  if (!plan) return [];
  return loadWorkoutDays().filter(d => d.planoId === plan.id);
}

// Marking gym done asks which workout day (A/B/...) was performed, unlike
// the plain toggles for natação/tênis — unmarking is still a simple toggle.
export function toggleGym() {
  const data = loadData();
  if (!data[currentDate]) data[currentDate] = {};
  const entry = data[currentDate];
  if (entry.academia) {
    entry.academia = false;
    entry.academiaTreino = null;
    saveData(data); renderCards(); closeGymPicker();
    showToast('Desmarcado');
    return;
  }
  const days = activeWorkoutDays();
  if (days.length === 0) {
    entry.academia = true;
    saveData(data); renderCards();
    showToast('✓ Academia registrada!');
    return;
  }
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
    data[currentDate].academia = true;
    data[currentDate].academiaTreino = btn.dataset.nome;
    saveData(data); renderCards(); closeGymPicker();
    showToast('✓ Academia ('+btn.dataset.nome+') registrada!');
  });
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
